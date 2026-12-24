import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Zap, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useSatkerConfigContext } from '@/contexts/SatkerConfigContext';
import { supabase } from '@/integrations/supabase/client';
import { readSheetValues } from '@/lib/sheets-read';
import { isSpkDeleted } from '@/lib/spk-bast-audit';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isPpkOrAdministrator } from '@/lib/roleAccess';

export default function GenerateSPKBAST() {
  const { user } = useAuth();
  const { toast } = useToast();
  const satkerConfig = useSatkerConfigContext();
  const [isLoading, setIsLoading] = useState(false);
  const [spreadsheetId, setSpreadsheetId] = useState<string>('');
  const [folderId, setFolderId] = useState<string>('');
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [periodeList, setPeriodeList] = useState<Array<{ periode: string; count: number; total: number }>>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [selectedPeriode, setSelectedPeriode] = useState<string>('ALL');

  useEffect(() => {
    const id = satkerConfig?.getUserSatkerSheetId('entrikegiatan') || '';
    const outputFolderId = satkerConfig?.getUserSatkerSheetId('spkoutput') || '';
    setSpreadsheetId(id);
    setFolderId(outputFolderId);
    if (id) {
      console.log('📊 Spreadsheet ID dari config:', id.substring(0, 20) + '...');
    }
    if (outputFolderId) {
      console.log('📊 Output folder ID dari config:', outputFolderId.substring(0, 20) + '...');
    }
  }, [satkerConfig, user?.satker]);

  const normalizeCell = (value: unknown): string =>
    String(value ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

  const findHeaderIndex = (headers: unknown[], expected: string[]): number => {
    const normalizedHeaders = headers.map(normalizeCell);
    return normalizedHeaders.findIndex(header =>
      expected.some(name => header === normalizeCell(name))
    );
  };

  const findPeriodColumnIndex = (headers: unknown[], rows: string[][]): number => {
    const headerIndex = findHeaderIndex(headers, ['Periode (Bulan) SPK', 'Periode']);
    if (headerIndex >= 0) return headerIndex;

    const periodPattern = /^[\p{L}.]+\s+\d{4}$/u;
    let bestIndex = -1;
    let bestMatches = 0;
    const columnCount = Math.max(headers.length, ...rows.slice(1, 101).map(row => row.length));

    for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
      const matches = rows.slice(1, 101).reduce((count, row) =>
        count + (periodPattern.test(String(row[columnIndex] ?? '').trim()) ? 1 : 0), 0);
      if (matches > bestMatches) {
        bestIndex = columnIndex;
        bestMatches = matches;
      }
    }

    return bestIndex;
  };

  const handleGenerate = async () => {
    if (!spreadsheetId) {
      toast({
        title: "❌ Error",
        description: `ID spreadsheet Entri Kegiatan untuk satker ${user?.satker || '(tidak diketahui)'} tidak ditemukan. Periksa kolom entrikegiatan_sheet_id (kolom E) pada satker_config.`,
        variant: "destructive"
      });
      return;
    }

    setLoadingPreview(true);
    try {
      const rangesToTry = ["Sheet1!A:Z", "", "OUTPUT!A:Z"];
      let rows: string[][] = [];
      let headerRow: string[] = [];
      let periodColumnIndex = -1;
      let missingHeaders: string[] = [];
      const readErrors: string[] = [];

      for (const range of rangesToTry) {
        try {
          const sheetResponse = await readSheetValues({
            spreadsheetId,
            range
          });
          const candidateRows = sheetResponse?.values || [];
          if (candidateRows.length <= 1) continue;

          const candidateHeaders = candidateRows[0] || [];
          const candidatePeriodIndex = findPeriodColumnIndex(candidateHeaders, candidateRows);
          const hasStatus = findHeaderIndex(candidateHeaders, ['Status']) >= 0;
          const hasKeterangan = findHeaderIndex(candidateHeaders, ['Keterangan']) >= 0;
          const hasPeriode = candidatePeriodIndex >= 0;
          if (hasStatus && hasKeterangan && hasPeriode) {
            rows = candidateRows;
            headerRow = candidateHeaders;
            periodColumnIndex = candidatePeriodIndex;
            break;
          }

          if (!headerRow.length) {
            headerRow = candidateHeaders;
            missingHeaders = [
              ...(!hasStatus ? ['Status'] : []),
              ...(!hasKeterangan ? ['Keterangan'] : []),
              ...(!hasPeriode ? ['Periode (Bulan) SPK'] : [])
            ];
          }
        } catch (error) {
          readErrors.push(`${range}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }

      if (rows.length === 0 && headerRow.length > 0) {
        throw new Error(
          `Header wajib tidak ditemukan pada spreadsheet satker ${user?.satker || '(tidak diketahui)'}: ${missingHeaders.join(', ')}. Header terbaca: ${headerRow.filter(Boolean).join(' | ')}`
        );
      }
      if (rows.length === 0 && readErrors.length > 0) {
        throw new Error(`Gagal membaca spreadsheet satker ${user?.satker || '(tidak diketahui)'}. ${readErrors.join('; ')}`);
      }
      if (rows.length === 0) {
        toast({
          title: "ℹ️ Info",
          description: `Tidak ada baris data pada spreadsheet Entri Kegiatan satker ${user?.satker || '(tidak diketahui)'}. Periksa kembali ID pada kolom entrikegiatan_sheet_id.`,
          variant: "default"
        });
        return;
      }

      const statusIdx = findHeaderIndex(headerRow, ['Status']);
      const keteranganIdx = findHeaderIndex(headerRow, ['Keterangan']);

      // Hitung total kegiatan dan kegiatan yang sudah "Kirim ke PPK" per periode
      const periodeMap = new Map<string, number>();
      const totalMap = new Map<string, number>();

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (isSpkDeleted(row[25])) continue;
        const status = normalizeCell(row[statusIdx]);
        const keterangan = normalizeCell(row[keteranganIdx]);
        const periode = row[periodColumnIndex]?.toString().trim() || '';
        if (!periode) continue;
        if (status === 'generated') continue;

        totalMap.set(periode, (totalMap.get(periode) || 0) + 1);
        if (keterangan === 'kirim ke ppk') {
          periodeMap.set(periode, (periodeMap.get(periode) || 0) + 1);
        }
      }

      if (periodeMap.size === 0) {
        toast({
          title: "ℹ️ Info",
          description: `Tidak ada data 'Kirim ke PPK' pada spreadsheet satker ${user?.satker || '(tidak diketahui)'}. Spreadsheet yang dibaca berasal dari kolom entrikegiatan_sheet_id; pastikan ID pada satker_config mengarah ke sheet Entri Kegiatan yang benar dan nilai kolom Keterangan tepat 'Kirim ke PPK'.`,
          variant: "default"
        });
        return;
      }

      // Convert to array and sort by periode (reverse)
      const periodeArray = Array.from(periodeMap.entries())
        .map(([periode, count]) => ({ periode, count, total: totalMap.get(periode) || count }))
        .sort((a, b) => b.periode.localeCompare(a.periode));

      setPeriodeList(periodeArray);
      setSelectedPeriode('ALL');
      setShowConfirmation(true);
    } catch (error) {
      console.error('Error:', error);
      toast({
        title: "❌ Error",
        description: error instanceof Error ? error.message : "Terjadi kesalahan saat memproses",
        variant: "destructive"
      });
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmGenerate = async () => {
    setIsLoading(true);
    setShowConfirmation(false);
    
    try {
      // Call Supabase Edge Function to trigger Apps Script
      const satkerConfigData = satkerConfig?.getUserSatkerConfig();
      const templateSpkId = satkerConfigData?.template_spk_id;
      const satkerId = satkerConfigData?.satker_id;
      const masterMitraSheetId = satkerConfigData?.masterorganik_sheet_id;
      
      console.log('[GenerateSPKBAST] Generation started:', {
        spreadsheetId: spreadsheetId?.substring(0, 20) + '...',
        folderId: folderId?.substring(0, 20) + '...',
        satkerConfigData: satkerConfigData ? { satker_id: satkerConfigData.satker_id, satker_nama: satkerConfigData.satker_nama } : null,
        templateSpkId: templateSpkId ? templateSpkId.substring(0, 30) + '...' : 'NOT_PROVIDED',
        templateSpkIdLength: templateSpkId?.length || 0,
        satkerId: satkerId || 'NOT_PROVIDED',
        masterMitraSheetId: masterMitraSheetId ? masterMitraSheetId.substring(0, 30) + '...' : 'NOT_PROVIDED'
      });
      
      const body: Record<string, string> = {
        spreadsheetId: spreadsheetId,
        folderId: folderId
      };
      if (templateSpkId && templateSpkId.trim()) {
        body.templateSpkId = templateSpkId;
        console.log('✅ templateSpkId added to request body');
      } else {
        console.warn('⚠️ templateSpkId is empty or not provided - will use default template');
      }
      if (satkerId && satkerId.trim()) {
        body.satkerId = satkerId;
        console.log('✅ satkerId added to request body:', satkerId);
      } else {
        console.warn('⚠️ satkerId is empty or not provided - will use default 3210');
      }
      if (masterMitraSheetId && masterMitraSheetId.trim()) {
        body.masterMitraSheetId = masterMitraSheetId;
        console.log('✅ masterMitraSheetId added to request body');
      } else {
        console.warn('⚠️ masterMitraSheetId is empty or not provided - master data may fallback to default sheet');
      }
      if (selectedPeriode && selectedPeriode !== 'ALL') {
        body.periode = selectedPeriode;
        console.log('✅ periode added to request body:', selectedPeriode);
      }

      const { data, error } = await supabase.functions.invoke("generate-spk-bast", {
        body
      });

      if (error) {
        console.error('Error from Supabase function:', error);
        toast({
          title: "⚠️ Warning",
          description: "Tidak dapat menghubungi server. Proses mungkin tetap berjalan di background. Cek Google Drive Anda dalam 5-10 menit.",
          variant: "default"
        });
        setIsLoading(false);
        return;
      }

      console.log('✅ Generation triggered via Supabase:', data);
      
      // Tampilkan success message
      toast({
        title: "✅ Generating Started",
        description: "Proses generation SPK & BAST dimulai. Harap tunggu beberapa menit dan cek Google Drive Anda untuk hasil dokumen di folder periode.",
        variant: "default"
      });
      
      setIsLoading(false);
    } catch (error) {
      console.error('Error calling generation:', error);
      
      // Still show a success message as the process might have started
      toast({
        title: "✅ Request Sent",
        description: "Proses generation telah dikirim. Cek Google Drive Anda dalam 5-10 menit untuk hasil dokumen.",
        variant: "default"
      });
      setIsLoading(false);
    }
  };

  // Rincian yang ditampilkan mengikuti pilihan periode
  const visiblePeriodeList = selectedPeriode === 'ALL'
    ? periodeList
    : periodeList.filter((item) => item.periode === selectedPeriode);
  const totalKirimPPK = visiblePeriodeList.reduce((sum, item) => sum + item.count, 0);
  const totalKegiatan = visiblePeriodeList.reduce((sum, item) => sum + item.total, 0);
  const hasMismatch = totalKirimPPK !== totalKegiatan;

  // Only show for PPK and Administrator
  if (!isPpkOrAdministrator(user?.role)) {
    return null;
  }

  return (
    <>
      <Button
        onClick={handleGenerate}
        disabled={isLoading || loadingPreview}
        variant="default"
        className="bg-green-600 hover:bg-green-700 text-white inline-flex items-center gap-2 px-4 py-2 text-sm font-medium"
      >
        <Zap className="h-4 w-4" />
        {isLoading ? "Generating..." : loadingPreview ? "Loading..." : "Generate"}
      </Button>

      {/* Confirmation Dialog */}
      <Dialog open={showConfirmation} onOpenChange={setShowConfirmation}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <Zap className="h-5 w-5" />
              Konfirmasi Generate SPK & BAST
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <Alert className="bg-green-50 border-green-200">
              <AlertDescription className="text-green-800 font-semibold">
                ✓ Data siap untuk di-generate
              </AlertDescription>
            </Alert>

            {periodeList.length > 1 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Pilih periode yang akan di-generate:</p>
                <Select value={selectedPeriode} onValueChange={setSelectedPeriode}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih periode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Periode ({periodeList.length} bulan)</SelectItem>
                    {periodeList.map((item) => (
                      <SelectItem key={item.periode} value={item.periode}>
                        {item.periode} saja ({item.count} data)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-sm font-medium">Rincian per periode:</p>
              <div className="bg-gray-50 p-4 rounded-lg space-y-3 max-h-56 overflow-y-auto">
                {visiblePeriodeList.map((item) => (
                  <div key={item.periode} className="space-y-1">
                    <div className="flex justify-between items-center text-sm">
                      <span className="font-medium text-gray-700">{item.periode}</span>
                      <span className="bg-green-100 text-green-800 font-semibold px-3 py-1 rounded-full text-xs">
                        {item.count} data
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-gray-600">
                      <span>Jumlah kegiatan</span>
                      <strong>{item.total}</strong>
                    </div>
                    <div className="flex justify-between text-xs text-gray-600">
                      <span>Sudah kirim ke PPK</span>
                      <strong className={item.count !== item.total ? "text-amber-700" : "text-green-700"}>
                        {item.count}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-600">
                Total: <strong>{totalKirimPPK} dokumen</strong> akan dibuat dari <strong>{totalKegiatan} kegiatan</strong>
              </p>
            </div>

            {hasMismatch && (
              <Alert className="bg-amber-50 border-amber-300">
                <AlertCircle className="h-4 w-4 text-amber-700" />
                <AlertDescription className="text-amber-800 text-sm">
                  <strong>⚠️ Perhatian:</strong> Terdapat <strong>{totalKegiatan - totalKirimPPK}</strong> dari{" "}
                  <strong>{totalKegiatan}</strong> kegiatan yang belum berstatus "Kirim ke PPK". Hanya kegiatan yang
                  sudah dikirim ke PPK yang akan dibuatkan dokumen SPK & BAST.
                </AlertDescription>
              </Alert>
            )}

            <Alert className="bg-blue-50 border-blue-200">
              <AlertDescription className="text-blue-800 text-sm">
                <strong>ℹ️ Catatan:</strong> Proses generation memakan waktu beberapa menit tergantung jumlah data. Harap jangan keluar aplikasi sampai selesai. Cek Google Drive Anda dalam 5-10 menit.
              </AlertDescription>
            </Alert>
          </div>


          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowConfirmation(false)}
              disabled={isLoading}
            >
              Batal
            </Button>
            <Button
              variant="default"
              className="bg-green-600 hover:bg-green-700"
              onClick={handleConfirmGenerate}
              disabled={isLoading}
            >
              {isLoading ? "Generating..." : "Ya, Generate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
