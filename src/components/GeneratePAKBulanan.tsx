import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, RefreshCw, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Karyawan } from '@/types';
import { KonversiCalculator } from '@/components/KonversiPredikat';

const PAK_SPREADSHEET_ID = '16bW5Jj-WWQ9hOhhHX96B1a9SSawGJvfgn3SCosWMD80';
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

type SheetRecord = Record<string, unknown> & { rowIndex?: number; sourceRowIndex?: number };

interface GeneratePAKBulananProps {
  karyawan: Karyawan;
}

function isSheetRecord(value: unknown): value is SheetRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? '').trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function rounded(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function formatInputNumber(value: number): string {
  return String(rounded(value));
}

function sourcePeriod(record: SheetRecord): { duration: number } | null {
  const type = String(record['Jenis Periode'] ?? '').trim();
  const semester = parseNumber(record.Semester);
  if (type === 'Tahunan') return { duration: 12 };
  if (type !== 'Semester') return null;
  return semester === 1
    ? { duration: 6 }
    : semester === 2
      ? { duration: 6 }
      : null;
}

function sourceCoversMonth(record: SheetRecord, year: number, month: number): boolean {
  if (parseNumber(record.Tahun) !== year) return false;
  const period = sourcePeriod(record);
  if (!period) return false;
  if (period.duration === 12) return true;
  const semester = parseNumber(record.Semester);
  return semester === 1 ? month <= 6 : month >= 7;
}

function getSourceNumber(record: SheetRecord, ...keys: string[]): number {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== '') return parseNumber(record[key]);
  }
  return 0;
}

const GeneratePAKBulanan: React.FC<GeneratePAKBulananProps> = ({ karyawan }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [sources, setSources] = useState<SheetRecord[]>([]);
  const [history, setHistory] = useState<SheetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [selectedSourceRow, setSelectedSourceRow] = useState<number | null>(null);
  const [predikat, setPredikat] = useState('Baik');
  const [nilaiSkp, setNilaiSkp] = useState('95');
  const [akPeriodeIni, setAkPeriodeIni] = useState('0');

  const eligibleSources = useMemo(
    () => sources.filter((source) => sourceCoversMonth(source, year, month)),
    [sources, year, month],
  );
  const existingRecord = useMemo(
    () => history.find((record) => record.Key === `${karyawan.nip}|${year}|${String(month).padStart(2, '0')}`),
    [history, karyawan.nip, year, month],
  );
  const selectedSource = useMemo(
    () => eligibleSources.find((source) => source.sourceRowIndex === selectedSourceRow)
      ?? eligibleSources.find((source) => source.sourceRowIndex === Number(existingRecord?.Source_Row))
      ?? eligibleSources[0],
    [eligibleSources, existingRecord, selectedSourceRow],
  );
  const isGenerated = existingRecord?.Status === 'Generated';

  const loadRecords = useCallback(async () => {
    if (!user?.karierkuToken) {
      setSources([]);
      setHistory([]);
      setLoading(false);
      setLoadError('Sesi PAK belum tersedia. Silakan keluar lalu masuk kembali untuk mengaktifkan layanan ini.');
      return;
    }

    setLoading(true);
    setLoadError('');
    setSources([]);
    setHistory([]);
    try {
      const { data, error } = await supabase.functions.invoke('google-sheets', {
        body: {
          spreadsheetId: PAK_SPREADSHEET_ID,
          operation: 'karierku-pak-monthly',
          action: 'list',
          nip: karyawan.nip,
          sessionToken: user.karierkuToken,
        },
      });
      if (error) throw error;
      if (!Array.isArray(data?.sources) || !Array.isArray(data?.history)) {
        throw new Error('Respons data PAK bulanan tidak sesuai format.');
      }
      setSources(data.sources);
      setHistory(data.history);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal memuat data PAK bulanan.';
      setLoadError(message);
      console.error('[GeneratePAKBulanan] Gagal memuat data:', error);
    } finally {
      setLoading(false);
    }
  }, [karyawan.nip, user?.karierkuToken]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    if (existingRecord?.Source_Row && eligibleSources.some(
      (source) => source.sourceRowIndex === Number(existingRecord.Source_Row),
    )) {
      setSelectedSourceRow(Number(existingRecord.Source_Row));
      return;
    }
    setSelectedSourceRow(Number(eligibleSources[0]?.sourceRowIndex) || null);
  }, [eligibleSources, existingRecord]);

  useEffect(() => {
    if (!selectedSource) return;
    if (existingRecord && Number(existingRecord.Source_Row) === selectedSource.sourceRowIndex) {
      setPredikat(String(existingRecord.Predikat_Kinerja || 'Baik'));
      setNilaiSkp(formatInputNumber(parseNumber(existingRecord.Nilai_SKP)));
      setAkPeriodeIni(formatInputNumber(parseNumber(existingRecord.AK_Periode_Ini)));
      return;
    }
    const period = sourcePeriod(selectedSource);
    if (!period) return;
    const sourceAk = getSourceNumber(selectedSource, 'AK Periode Ini', 'AK Konversi');
    const rawSkp = selectedSource['Nilai SKP'];
    setPredikat(String(selectedSource['Predikat Kinerja'] || 'Baik'));
    setNilaiSkp(formatInputNumber(rawSkp === undefined || rawSkp === '' ? 95 : parseNumber(rawSkp)));
    setAkPeriodeIni(formatInputNumber(sourceAk / period.duration));
  }, [existingRecord, month, selectedSource]);

  const computed = useMemo(() => {
    if (!selectedSource) return null;
    const period = sourcePeriod(selectedSource);
    if (!period) return null;
    const semester = parseNumber(selectedSource.Semester);
    const monthOffset = period.duration === 12
      ? month - 1
      : month - (semester === 1 ? 1 : 7);
    const sourceAk = getSourceNumber(selectedSource, 'AK Periode Ini', 'AK Konversi');
    const akSebelumnya = rounded(
      getSourceNumber(selectedSource, 'AK Sebelumnya')
      + (sourceAk / period.duration) * monthOffset,
    );
    const monthlyAk = parseNumber(akPeriodeIni);
    const total = rounded(akSebelumnya + monthlyAk);
    const kebutuhanPangkat = getSourceNumber(selectedSource, 'Kebutuhan Pangkat (AK)', 'Kebutuhan Pangkat AK');
    const kebutuhanJabatan = getSourceNumber(selectedSource, 'Kebutuhan Jabatan (AK)', 'Kebutuhan Jabatan AK');
    const selisihPangkat = rounded(kebutuhanPangkat - total);
    const selisihJabatan = rounded(kebutuhanJabatan - total);
    const kurlebPangkat = Math.max(0, selisihPangkat);
    const kurlebJabatan = Math.max(0, selisihJabatan);
    const coefficient = KonversiCalculator.getKoefisien(karyawan.jabatan, karyawan.kategori, karyawan.golongan);
    const estimasiBulan = KonversiCalculator.calculateEstimasiBulan(kurlebPangkat, predikat, coefficient);
    const analysis = KonversiCalculator.generateAnalisis(
      karyawan,
      predikat,
      monthlyAk,
      total,
      kebutuhanPangkat,
      kebutuhanJabatan,
      estimasiBulan,
    );
    return {
      akSebelumnya,
      monthlyAk,
      total,
      kebutuhanPangkat,
      kebutuhanJabatan,
      selisihPangkat,
      selisihJabatan,
      kurlebPangkat,
      kurlebJabatan,
      estimasiBulan,
      ...analysis,
    };
  }, [akPeriodeIni, karyawan, month, predikat, selectedSource]);

  const invokeMonthlyOperation = async (action: 'save' | 'generate', extra: Record<string, unknown>) => {
    if (!user?.karierkuToken) throw new Error('Sesi PAK tidak tersedia. Silakan masuk kembali.');
    const { data, error } = await supabase.functions.invoke('google-sheets', {
      body: {
        spreadsheetId: PAK_SPREADSHEET_ID,
        operation: 'karierku-pak-monthly',
        action,
        nip: karyawan.nip,
        sessionToken: user.karierkuToken,
        ...extra,
      },
    });
    if (error) throw error;
    return data;
  };

  const saveDraft = async (): Promise<SheetRecord | null> => {
    if (!selectedSource) {
      toast({ title: 'Sumber belum tersedia', description: 'Pilih data semester/tahunan yang sesuai dengan bulan PAK.', variant: 'destructive' });
      return null;
    }
    const skpValue = Number(nilaiSkp.replace(',', '.'));
    const akValue = Number(akPeriodeIni.replace(',', '.'));
    if (
      !nilaiSkp.trim()
      || !akPeriodeIni.trim()
      || !Number.isFinite(skpValue)
      || skpValue < 0
      || !Number.isFinite(akValue)
      || akValue < 0
    ) {
      toast({ title: 'Nilai tidak valid', description: 'Nilai SKP dan AK bulan ini harus berupa angka nol atau lebih.', variant: 'destructive' });
      return null;
    }

    setSaving(true);
    try {
      const result = await invokeMonthlyOperation('save', {
        sourceRowIndex: selectedSource.sourceRowIndex,
        year,
        month,
        predikatKinerja: predikat,
        nilaiSkp: skpValue,
        akPeriodeIni: akValue,
      });
      if (!isSheetRecord(result?.record) || typeof result.record.Key !== 'string') {
        throw new Error('Respons penyimpanan PAK bulanan tidak memuat rekaman yang valid.');
      }
      const savedRecord = result.record;
      setHistory((current) => [
        ...current.filter((record) => record.Key !== savedRecord.Key),
        savedRecord,
      ]);
      toast({ title: 'Draft tersimpan', description: 'Snapshot bulanan tersimpan tanpa mengubah data sumber.' });
      return savedRecord;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menyimpan draft PAK.';
      toast({ title: 'Gagal menyimpan', description: message, variant: 'destructive' });
      console.error('[GeneratePAKBulanan] Gagal menyimpan draft:', error);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const generateDocument = async () => {
    if (!selectedSource || !computed) return;
    setGenerating(true);
    try {
      const savedRecord = await saveDraft();
      if (!savedRecord) return;
      const result = await invokeMonthlyOperation('generate', { key: savedRecord.Key });
      if (!isSheetRecord(result?.record) || typeof result.record.Key !== 'string') {
        throw new Error('Respons pembuatan dokumen tidak memuat rekaman yang valid.');
      }
      const generatedRecord = result.record;
      setHistory((current) => [
        ...current.filter((record) => record.Key !== generatedRecord.Key),
        generatedRecord,
      ]);
      toast({ title: 'PAK berhasil dibuat', description: 'Google Docs tersimpan di Drive dan tautannya tercatat pada riwayat bulanan.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal membuat Google Docs PAK.';
      toast({ title: 'Gagal membuat dokumen', description: message, variant: 'destructive' });
      console.error('[GeneratePAKBulanan] Gagal membuat dokumen:', error);
      await loadRecords();
    } finally {
      setGenerating(false);
    }
  };

  const sourceLabel = (record: SheetRecord) => {
    const type = String(record['Jenis Periode'] || 'Semester');
    const period = type === 'Tahunan' ? 'Tahunan' : `Semester ${record.Semester}`;
    return `${period} ${record.Tahun} · AK ${getSourceNumber(record, 'AK Periode Ini', 'AK Konversi').toFixed(3)} · baris ${record.sourceRowIndex}`;
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generate PAK Bulanan — {karyawan.nama}
          </CardTitle>
          <CardDescription>
            Nilai awal diprorata dari data semester/tahunan. Perubahan disimpan sebagai snapshot bulanan dan tidak mengubah data sumber.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {loadError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {loadError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="pak-month">Bulan PAK</Label>
              <Select value={String(month)} onValueChange={(value) => setMonth(Number(value))}>
                <SelectTrigger id="pak-month"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MONTHS.map((name, index) => (
                    <SelectItem key={name} value={String(index + 1)}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pak-year">Tahun</Label>
              <Input
                id="pak-year"
                type="number"
                min={1900}
                max={2200}
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pak-source">Sumber data</Label>
              <Select
                value={selectedSource ? String(selectedSource.sourceRowIndex) : ''}
                onValueChange={(value) => setSelectedSourceRow(Number(value))}
                disabled={eligibleSources.length === 0 || loading || Boolean(isGenerated)}
              >
                <SelectTrigger id="pak-source"><SelectValue placeholder="Pilih data sumber" /></SelectTrigger>
                <SelectContent>
                  {eligibleSources.map((source) => (
                    <SelectItem key={String(source.sourceRowIndex)} value={String(source.sourceRowIndex)}>
                      {sourceLabel(source)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!loading && eligibleSources.length === 0 && (
            <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
              Tidak ada data semester/tahunan untuk {MONTHS[month - 1]} {year}. Pilih tahun/bulan yang tercakup oleh data sumber.
            </div>
          )}

          {selectedSource && computed && (
            <>
              {existingRecord && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm">
                  <span>Riwayat periode ini:</span>
                  <Badge variant={isGenerated ? 'default' : existingRecord.Status === 'Error' ? 'destructive' : 'secondary'}>
                    {String(existingRecord.Status || 'Draft')}
                  </Badge>
                  {existingRecord.Link_Dokumen && (
                    <a
                      className="inline-flex items-center gap-1 text-primary underline"
                      href={String(existingRecord.Link_Dokumen)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Buka dokumen <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {existingRecord.Error_Message && (
                    <span className="w-full text-destructive">{String(existingRecord.Error_Message)}</span>
                  )}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="pak-predikat">Predikat Kinerja</Label>
                  <Select value={predikat} onValueChange={setPredikat} disabled={Boolean(isGenerated)}>
                    <SelectTrigger id="pak-predikat"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].map((value) => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pak-skp">Nilai SKP</Label>
                  <Input
                    id="pak-skp"
                    type="number"
                    min={0}
                    step="any"
                    value={nilaiSkp}
                    onChange={(event) => setNilaiSkp(event.target.value)}
                    disabled={Boolean(isGenerated)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pak-ak-month">AK bulan ini</Label>
                  <Input
                    id="pak-ak-month"
                    type="number"
                    min={0}
                    step="0.001"
                    value={akPeriodeIni}
                    onChange={(event) => setAkPeriodeIni(event.target.value)}
                    disabled={Boolean(isGenerated)}
                  />
                </div>
              </div>

              <div className="grid gap-3 rounded-lg border bg-muted/20 p-4 text-sm sm:grid-cols-4">
                <div><span className="text-muted-foreground">AK Sebelumnya</span><div className="font-semibold">{computed.akSebelumnya.toFixed(3)}</div></div>
                <div><span className="text-muted-foreground">Total Kumulatif</span><div className="font-semibold">{computed.total.toFixed(3)}</div></div>
                <div><span className="text-muted-foreground">Status Kenaikan</span><div className="font-semibold">{computed.statusKenaikan}</div></div>
                <div><span className="text-muted-foreground">Rekomendasi</span><div className="font-semibold">{computed.rekomendasi}</div></div>
              </div>
              <p className="text-xs text-muted-foreground">
                Angka ditampilkan hingga 3 desimal. Untuk sumber semester, AK bulanan = AK sumber ÷ 6; untuk sumber tahunan, AK sumber ÷ 12.
              </p>
            </>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => void loadRecords()} disabled={loading || saving || generating}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Muat ulang
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void saveDraft()}
              disabled={!selectedSource || Boolean(isGenerated) || loading || saving || generating}
            >
              <Save className="mr-2 h-4 w-4" />
              {saving ? 'Menyimpan…' : 'Simpan Draft'}
            </Button>
            <Button
              type="button"
              onClick={() => void generateDocument()}
              disabled={!selectedSource || Boolean(isGenerated) || loading || saving || generating}
            >
              <FileText className="mr-2 h-4 w-4" />
              {generating ? 'Membuat dokumen…' : 'Buat Google Docs'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat PAK Bulanan</CardTitle>
          <CardDescription>Nilai, status, dan tautan dokumen tersimpan terpisah dari konversi semester/tahunan.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Memuat riwayat…</p>
          ) : history.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Belum ada riwayat PAK bulanan.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Periode</TableHead>
                    <TableHead>Sumber</TableHead>
                    <TableHead>Predikat</TableHead>
                    <TableHead>AK Bulan Ini</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dokumen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...history]
                    .sort((left, right) => (
                      Number(right.Tahun) - Number(left.Tahun) || Number(right.Bulan) - Number(left.Bulan)
                    ))
                    .map((record) => (
                      <TableRow key={String(record.Key)}>
                        <TableCell>{MONTHS[parseNumber(record.Bulan) - 1]} {String(record.Tahun ?? '')}</TableCell>
                        <TableCell>{String(record.Source_Jenis_Periode ?? '')} {String(record.Source_Tahun ?? '')}{record.Source_Semester ? ` / S${String(record.Source_Semester)}` : ''}</TableCell>
                        <TableCell>{String(record.Predikat_Kinerja ?? '')}</TableCell>
                        <TableCell>{parseNumber(record.AK_Periode_Ini).toFixed(3)}</TableCell>
                        <TableCell>
                          <Badge variant={record.Status === 'Generated' ? 'default' : record.Status === 'Error' ? 'destructive' : 'secondary'}>
                            {String(record.Status || 'Draft')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {record.Link_Dokumen ? (
                            <a className="inline-flex items-center gap-1 text-primary underline" href={String(record.Link_Dokumen)} target="_blank" rel="noreferrer">
                              Buka <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default GeneratePAKBulanan;
