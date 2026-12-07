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
import { FunctionsHttpError } from '@supabase/supabase-js';

const PAK_SPREADSHEET_ID = '16bW5Jj-WWQ9hOhhHX96B1a9SSawGJvfgn3SCosWMD80';
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const PREDICATE_FACTORS: Record<string, number> = {
  'Sangat Baik': 1.5,
  Baik: 1,
  Cukup: 0.75,
  Kurang: 0.5,
};

type SheetRecord = Record<string, unknown> & {
  rowIndex?: number;
  sourceRowIndex?: number;
  sourceType?: 'conversion' | 'master';
  firstPakYear?: number;
  firstPakMonth?: number;
  fallbackError?: string;
};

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

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function rounded(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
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

function getYearOpeningBalance(source: SheetRecord, sources: SheetRecord[]): number | null {
  const year = parseNumber(source.Tahun);
  const period = String(source['Jenis Periode'] ?? '').trim();
  const semester = parseNumber(source.Semester);
  const openingValue = period === 'Semester' && semester === 2
    ? sources.find((record) =>
      parseNumber(record.Tahun) === year
      && String(record['Jenis Periode'] ?? '').trim() === 'Semester'
      && parseNumber(record.Semester) === 1,
    )?.['AK Sebelumnya']
    : source['AK Sebelumnya'];
  return parseFiniteNumber(openingValue);
}

function getMasterSnapshotBalance(master: SheetRecord): number | null {
  const match = String(master.Master_Snapshot_Date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const balance = parseFiniteNumber(master.AK_Kumulatif);
  if (!match || balance === null) return null;
  return balance;
}

function getFirstPakPeriod(master: SheetRecord): { year: number; month: number } | null {
  const year = Number(master.firstPakYear);
  const month = Number(master.firstPakMonth);
  return Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12
    ? { year, month }
    : null;
}

function isBeforeFirstPakMonth(master: SheetRecord, year: number, month: number): boolean {
  const firstPakPeriod = getFirstPakPeriod(master);
  return Boolean(
    firstPakPeriod
    && year === firstPakPeriod.year
    && month < firstPakPeriod.month,
  );
}

function isMasterAvailableForPeriod(master: SheetRecord, year: number, month: number): boolean {
  const firstPakPeriod = getFirstPakPeriod(master);
  return Boolean(
    firstPakPeriod
    && (
      year > firstPakPeriod.year
      || (year === firstPakPeriod.year && month >= firstPakPeriod.month)
    ),
  );
}

function getMasterPeriodMonthCount(master: SheetRecord, year: number, month: number): number {
  const firstPakPeriod = getFirstPakPeriod(master);
  if (!firstPakPeriod || year < firstPakPeriod.year) return month;
  return year === firstPakPeriod.year
    ? Math.max(0, month - firstPakPeriod.month + 1)
    : month;
}

function getMasterYearOpeningBalance(
  master: SheetRecord,
  year: number,
  monthlyAk: number,
  history: SheetRecord[],
  nip: string,
): number | null {
  const snapshotBalance = getMasterSnapshotBalance(master);
  const firstPakYear = Number(master.firstPakYear);
  const firstPakMonth = Number(master.firstPakMonth);
  if (
    snapshotBalance === null
    || !Number.isInteger(firstPakYear)
    || !Number.isInteger(firstPakMonth)
    || year < firstPakYear
  ) return null;
  if (year === firstPakYear) return snapshotBalance;

  const priorYearEnd = history
    .filter((record) =>
      record.Source_Type === 'master'
      && record.Status === 'Generated'
      && Number(record.Bulan) === 12
      && Number(record.Tahun) < year
      && String(record.Key ?? '').startsWith(`${nip}|`),
    )
    .sort((left, right) => Number(right.Tahun) - Number(left.Tahun))[0];
  if (priorYearEnd) {
    const recordedBalance = parseFiniteNumber(priorYearEnd.Total_Kumulatif);
    if (recordedBalance !== null) {
      return rounded(recordedBalance + monthlyAk * Math.max(0, year - Number(priorYearEnd.Tahun) - 1) * 12);
    }
  }

  const monthsBeforeYear = (year - firstPakYear) * 12 - firstPakMonth + 1;
  return rounded(snapshotBalance + monthlyAk * monthsBeforeYear);
}

function getPakPeriodRangeLabel(
  source: SheetRecord,
  masterSource: SheetRecord | null,
  year: number,
  month: number,
): string {
  const endMonth = MONTHS[month - 1];
  const periodAnchor = source.sourceType === 'master' ? source : masterSource;
  const firstPakPeriod = periodAnchor ? getFirstPakPeriod(periodAnchor) : null;
  if (!firstPakPeriod || year < firstPakPeriod.year) return `Januari–${endMonth} ${year}`;
  const startMonth = year > firstPakPeriod.year ? 1 : firstPakPeriod.month;
  const startName = MONTHS[startMonth - 1];
  return startMonth === month
    ? `${startName} ${year}`
    : `${startName} ${year}–${endMonth} ${year}`;
}

const GeneratePAKBulanan: React.FC<GeneratePAKBulananProps> = ({ karyawan }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [sources, setSources] = useState<SheetRecord[]>([]);
  const [masterSource, setMasterSource] = useState<SheetRecord | null>(null);
  const [history, setHistory] = useState<SheetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [year, setYear] = useState(() => {
    const now = new Date();
    return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  });
  const [month, setMonth] = useState(() => new Date().getMonth() || 12);
  const [selectedSourceRow, setSelectedSourceRow] = useState<number | null>(null);
  const [predikat, setPredikat] = useState('Baik');

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const availableMonths = useMemo(
    () => MONTHS.map((_, index) => index + 1).filter((value) =>
      year < currentYear || (year === currentYear && value < currentMonth),
    ),
    [currentMonth, currentYear, year],
  );
  const selectedMonthAvailable = availableMonths.includes(month);
  const beforeMasterStart = Boolean(
    masterSource && isBeforeFirstPakMonth(masterSource, year, month),
  );
  const eligibleSources = useMemo(
    () => beforeMasterStart
      ? []
      : sources.filter((source) => sourceCoversMonth(source, year, month)),
    [beforeMasterStart, sources, year, month],
  );
  const existingRecord = useMemo(
    () => history.find((record) => record.Key === `${karyawan.nip}|${year}|${String(month).padStart(2, '0')}`),
    [history, karyawan.nip, year, month],
  );
  const fallbackAvailable = Boolean(
    masterSource
    && !masterSource.fallbackError
    && isMasterAvailableForPeriod(masterSource, year, month),
  );
  const selectedSource = useMemo(() => {
    if (eligibleSources.length > 0) {
      return eligibleSources.find((source) => source.sourceRowIndex === selectedSourceRow)
        ?? eligibleSources.find((source) =>
          existingRecord?.Source_Type !== 'master'
          && source.sourceRowIndex === Number(existingRecord?.Source_Row),
        )
        ?? eligibleSources[0];
    }
    if (existingRecord?.Source_Type === 'master' && fallbackAvailable && masterSource) return masterSource;
    return fallbackAvailable && masterSource ? masterSource : null;
  }, [eligibleSources, existingRecord, fallbackAvailable, masterSource, selectedSourceRow]);
  const isGenerated = existingRecord?.Status === 'Generated';
  const selectedPakPeriod = selectedMonthAvailable ? `${MONTHS[month - 1]} ${year}` : '';
  const selectedAkLabel = selectedPakPeriod ? `AK s.d. ${selectedPakPeriod}` : 'AK s.d. bulan terpilih';

  const estimatedMonthlyAk = useMemo(() => {
    if (!['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].includes(predikat)) return 0;
    const coefficient = KonversiCalculator.getKoefisien(
      selectedSource ? String(selectedSource.Jabatan || karyawan.jabatan) : karyawan.jabatan,
      selectedSource ? String(selectedSource.Kategori || karyawan.kategori) : karyawan.kategori,
      selectedSource ? String(selectedSource.Golongan || karyawan.golongan) : karyawan.golongan,
    );
    const predicateFactor = PREDICATE_FACTORS[predikat];
    if (predicateFactor === undefined) return 0;
    return predicateFactor * coefficient / 12;
  }, [karyawan, predikat, selectedSource]);
  const periodAnchor = selectedSource?.sourceType === 'master' ? selectedSource : masterSource;
  const masterPeriodMonthCount = periodAnchor && isMasterAvailableForPeriod(periodAnchor, year, month)
    ? getMasterPeriodMonthCount(periodAnchor, year, month)
    : month;
  const akPeriodeIni = rounded(estimatedMonthlyAk * masterPeriodMonthCount);
  const openingBalance = useMemo(() => {
    if (!selectedSource) return null;
    return selectedSource.sourceType === 'master'
      ? getMasterYearOpeningBalance(selectedSource, year, estimatedMonthlyAk, history, karyawan.nip)
      : getYearOpeningBalance(selectedSource, sources);
  }, [estimatedMonthlyAk, history, karyawan.nip, selectedSource, sources, year]);
  const openingBalanceError = selectedSource && openingBalance === null
    ? selectedSource.sourceType === 'master'
      ? 'Saldo awal tahun tidak dapat dihitung dari tanggal dan AK snapshot Master.Organik.'
      : 'Data pembuka tahun tidak tersedia. Untuk sumber Semester 2, diperlukan sumber Semester 1 pada tahun yang sama.'
    : '';

  const loadRecords = useCallback(async () => {
    if (!user?.karierkuToken) {
      setSources([]);
      setHistory([]);
      setMasterSource(null);
      setLoading(false);
      setLoadError('Sesi PAK belum tersedia. Silakan keluar lalu masuk kembali untuk mengaktifkan layanan ini.');
      return;
    }

    setLoading(true);
    setLoadError('');
    setSources([]);
    setHistory([]);
    setMasterSource(null);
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
      setSources(data.sources.map((source: SheetRecord) => ({ ...source, sourceType: 'conversion' })));
      setHistory(data.history);
      setMasterSource(isSheetRecord(data.masterSource) ? { ...data.masterSource, sourceType: 'master' } : null);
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
    if (existingRecord && (
      (selectedSource.sourceType === 'master' && existingRecord.Source_Type === 'master')
      || (selectedSource.sourceType !== 'master'
        && existingRecord.Source_Type !== 'master'
        && Number(existingRecord.Source_Row) === selectedSource.sourceRowIndex)
    )) {
      setPredikat(String(existingRecord.Predikat_Kinerja || 'Baik'));
      return;
    }
    if (selectedSource.sourceType === 'master') {
      setPredikat('');
      return;
    }
    setPredikat(String(selectedSource['Predikat Kinerja'] || 'Baik'));
  }, [existingRecord, month, selectedSource]);

  const computed = useMemo(() => {
    if (
      !selectedSource
      || !selectedMonthAvailable
      || openingBalance === null
      || !['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].includes(predikat)
    ) return null;
    const akSebelumnya = openingBalance;
    const periodAk = akPeriodeIni;
    const total = rounded(akSebelumnya + periodAk);
    const kebutuhanPangkat = getSourceNumber(
      selectedSource,
      'Kebutuhan_Pangkat_AK',
      'Kebutuhan Pangkat (AK)',
      'Kebutuhan Pangkat AK',
    );
    const kebutuhanJabatan = getSourceNumber(
      selectedSource,
      'Kebutuhan_Jabatan_AK',
      'Kebutuhan Jabatan (AK)',
      'Kebutuhan Jabatan AK',
    );
    const selisihPangkat = rounded(kebutuhanPangkat - total);
    const selisihJabatan = rounded(kebutuhanJabatan - total);
    const kurlebPangkat = Math.max(0, selisihPangkat);
    const kurlebJabatan = Math.max(0, selisihJabatan);
    const coefficient = KonversiCalculator.getKoefisien(
      String(selectedSource.Jabatan || karyawan.jabatan),
      String(selectedSource.Kategori || karyawan.kategori),
      String(selectedSource.Golongan || karyawan.golongan),
    );
    const estimasiBulan = KonversiCalculator.calculateEstimasiBulan(kurlebPangkat, predikat, coefficient);
    const analysis = KonversiCalculator.generateAnalisis(
      karyawan,
      predikat,
      periodAk,
      total,
      kebutuhanPangkat,
      kebutuhanJabatan,
      estimasiBulan,
    );
    return {
      akSebelumnya,
      monthlyAk: periodAk,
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
  }, [akPeriodeIni, karyawan, openingBalance, predikat, selectedMonthAvailable, selectedSource]);

  const invokeMonthlyOperation = async (action: 'save' | 'backfill-save' | 'generate', extra: Record<string, unknown>) => {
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
    if (error instanceof FunctionsHttpError) {
      const responseText = await error.context.text();
      let responseError = '';
      try {
        const responseBody: unknown = JSON.parse(responseText);
        if (isSheetRecord(responseBody) && typeof responseBody.error === 'string') {
          responseError = responseBody.error;
        }
      } catch {
        responseError = '';
      }
      throw new Error(responseError || responseText || error.message);
    }
    if (error) throw error;
    return data;
  };

  const saveDraft = async (): Promise<SheetRecord | null> => {
    if (!selectedMonthAvailable) {
      toast({ title: 'Bulan belum selesai', description: 'Pilih bulan yang sudah terlewati untuk membuat PAK.', variant: 'destructive' });
      return null;
    }
    if (!selectedSource) {
      toast({ title: 'Sumber belum tersedia', description: 'Tidak ada data konversi yang mencakup bulan ini dan saldo Master Organik belum dapat digunakan.', variant: 'destructive' });
      return null;
    }
    if (!computed || openingBalanceError || !['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].includes(predikat)) {
      toast({
        title: 'Data PAK belum lengkap',
        description: openingBalanceError || 'Pilih predikat kinerja agar AK periode dapat dihitung.',
        variant: 'destructive',
      });
      return null;
    }

    setSaving(true);
    try {
      const result = await invokeMonthlyOperation('save', {
        sourceType: selectedSource.sourceType || 'conversion',
        sourceRowIndex: selectedSource.sourceRowIndex,
        year,
        month,
        predikatKinerja: predikat,
      });
      if (!isSheetRecord(result?.record) || typeof result.record.Key !== 'string') {
        throw new Error('Respons penyimpanan PAK bulanan tidak memuat rekaman yang valid.');
      }
      const savedRecord = result.record;
      setHistory((current) => [
        ...current.filter((record) => record.Key !== savedRecord.Key),
        savedRecord,
      ]);
      toast({
        title: existingRecord?.Status === 'Generated' ? 'Pembuatan ulang disiapkan' : 'Draft tersimpan',
        description: existingRecord?.Status === 'Generated'
          ? 'Tautan dokumen saat ini tetap aktif sampai dokumen terbaru berhasil dibuat.'
          : 'Snapshot bulanan tersimpan tanpa mengubah data sumber.',
      });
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
      const autoGeneratedRecords: SheetRecord[] = [];
      if (selectedSource.sourceType === 'master') {
        const firstPakYear = Number(selectedSource.firstPakYear);
        for (let backfillYear = firstPakYear; backfillYear < year; backfillYear += 1) {
          const backfillKey = `${karyawan.nip}|${backfillYear}|12`;
          const alreadyGenerated = history.find((record) =>
            record.Key === backfillKey && record.Status === 'Generated',
          );
          if (alreadyGenerated) continue;

          const backfillSaveResult = await invokeMonthlyOperation('backfill-save', {
            sourceType: 'master',
            sourceRowIndex: selectedSource.sourceRowIndex,
            year: backfillYear,
            month: 12,
            backfillForYear: year,
            backfillForMonth: month,
            predikatKinerja: predikat,
          });
          if (!isSheetRecord(backfillSaveResult?.record) || typeof backfillSaveResult.record.Key !== 'string') {
            throw new Error(`Respons penyimpanan PAK Desember ${backfillYear} tidak memuat rekaman yang valid.`);
          }
          const backfillDraft = backfillSaveResult.record;
          setHistory((current) => [
            ...current.filter((record) => record.Key !== backfillDraft.Key),
            backfillDraft,
          ]);

          const backfillResult = await invokeMonthlyOperation('generate', { key: backfillDraft.Key });
          if (!isSheetRecord(backfillResult?.record) || typeof backfillResult.record.Key !== 'string') {
            throw new Error(`Respons pembuatan PAK Desember ${backfillYear} tidak memuat rekaman yang valid.`);
          }
          const backfillRecord = backfillResult.record;
          autoGeneratedRecords.push(backfillRecord);
          setHistory((current) => [
            ...current.filter((record) => record.Key !== backfillRecord.Key),
            backfillRecord,
          ]);
        }
      }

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
      toast({
        title: existingRecord?.Status === 'Generated' ? 'PAK berhasil dibuat ulang' : 'PAK berhasil dibuat',
        description: autoGeneratedRecords.length > 0
          ? `Dokumen untuk ${autoGeneratedRecords.map((record) => `${MONTHS[parseNumber(record.Bulan) - 1]} ${record.Tahun}`).join(', ')} dan periode pilihan berhasil dibuat.`
          : existingRecord?.Status === 'Generated'
          ? 'Tautan riwayat kini mengarah ke dokumen terbaru.'
          : 'Google Docs tersimpan di Drive dan tautannya tercatat pada riwayat bulanan.',
      });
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
    if (record.sourceType === 'master') {
      return `Saldo Master.Organik per ${String(record.Master_Snapshot_Date)} · AK ${parseNumber(record.AK_Kumulatif).toFixed(3)}`;
    }
    const type = String(record['Jenis Periode'] || 'Semester');
    const period = type === 'Tahunan' ? 'Tahunan' : `Semester ${record.Semester}`;
    return `${period} ${record.Tahun} · AK ${getSourceNumber(record, 'AK Periode Ini', 'AK Konversi').toFixed(3)} · baris ${record.sourceRowIndex}`;
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Generate PAK Bulanan — {karyawan.nama}
            </CardTitle>
            <CardDescription>
              AK periode dihitung otomatis dari saldo awal sumber hingga bulan terpilih dengan estimasi predikat kinerja.
            </CardDescription>
          </div>
          <div className="w-full space-y-2 sm:w-80 sm:shrink-0">
            <Label htmlFor="pak-source">Sumber data</Label>
            <Select
              value={!selectedSource ? '' : selectedSource.sourceType === 'master' ? 'master' : String(selectedSource.sourceRowIndex)}
              onValueChange={(value) => setSelectedSourceRow(value === 'master' ? -1 : Number(value))}
              disabled={loading || Boolean(isGenerated) || !selectedMonthAvailable}
            >
              <SelectTrigger id="pak-source"><SelectValue placeholder="Pilih data sumber" /></SelectTrigger>
              <SelectContent>
                {eligibleSources.map((source) => (
                  <SelectItem key={String(source.sourceRowIndex)} value={String(source.sourceRowIndex)}>
                    {sourceLabel(source)}
                  </SelectItem>
                ))}
                {eligibleSources.length === 0 && selectedSource?.sourceType === 'master' && masterSource && (
                  <SelectItem value="master">{sourceLabel(masterSource)}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {loadError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {loadError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="pak-month">Bulan PAK</Label>
              <Select
                value={selectedMonthAvailable ? String(month) : ''}
                onValueChange={(value) => setMonth(Number(value))}
                disabled={availableMonths.length === 0}
              >
                <SelectTrigger id="pak-month">
                  <SelectValue placeholder={availableMonths.length === 0 ? 'Belum ada bulan selesai' : 'Pilih bulan'} />
                </SelectTrigger>
                <SelectContent>
                  {availableMonths.map((value) => (
                    <SelectItem key={MONTHS[value - 1]} value={String(value)}>{MONTHS[value - 1]}</SelectItem>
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
                max={currentYear}
                value={year}
                onChange={(event) => {
                  const enteredYear = Number(event.target.value);
                  if (!Number.isInteger(enteredYear)) return;
                  const nextYear = Math.min(enteredYear, currentYear);
                  const latestAvailableMonth = nextYear < currentYear ? 12 : currentMonth - 1;
                  setYear(nextYear);
                  setMonth((currentMonthValue) => {
                    if (latestAvailableMonth < 1) return 0;
                    return currentMonthValue < 1
                      ? latestAvailableMonth
                      : Math.min(currentMonthValue, latestAvailableMonth);
                  });
                }}
              />
            </div>
            {selectedMonthAvailable && selectedSource && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="pak-predikat">Predikat Kinerja</Label>
                  <Select
                    value={predikat}
                    onValueChange={setPredikat}
                    disabled={Boolean(isGenerated)}
                  >
                    <SelectTrigger id="pak-predikat"><SelectValue placeholder="Pilih predikat" /></SelectTrigger>
                    <SelectContent>
                      {['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].map((value) => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pak-ak-month">{selectedAkLabel}</Label>
                  <Input
                    id="pak-ak-month"
                    type="number"
                    min={0}
                    step="0.001"
                    value={['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].includes(predikat) ? akPeriodeIni : ''}
                    readOnly
                  />
                </div>
              </>
            )}
          </div>

          {!selectedMonthAvailable && (
            <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
              Belum ada bulan yang selesai untuk tahun {year}. Pilih tahun sebelumnya atau tunggu sampai bulan berjalan berakhir.
            </div>
          )}

          {selectedMonthAvailable && !loading && beforeMasterStart && (
            <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
              Snapshot Master.Organik sudah mencakup periode ini. Penghitungan PAK baru dapat dimulai pada {MONTHS[Number(masterSource?.firstPakMonth) - 1]} {masterSource?.firstPakYear}.
            </div>
          )}

          {selectedMonthAvailable && !loading && eligibleSources.length === 0 && !fallbackAvailable && !beforeMasterStart && (
            <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
              {masterSource?.fallbackError
                ? `Saldo Master.Organik tidak dapat digunakan: ${masterSource.fallbackError}`
                : masterSource
                  ? `Tidak ada data semester/tahunan untuk ${MONTHS[month - 1]} ${year}. Saldo Master.Organik mulai dapat digunakan pada ${MONTHS[Number(masterSource.firstPakMonth) - 1]} ${masterSource.firstPakYear}.`
                  : `Tidak ada data semester/tahunan untuk ${MONTHS[month - 1]} ${year} dan saldo Master.Organik tidak tersedia.`}
            </div>
          )}

          {selectedMonthAvailable && openingBalanceError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {openingBalanceError}
            </div>
          )}

          {selectedMonthAvailable && selectedSource && (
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

              {computed && (
                <div className="grid gap-3 rounded-lg border bg-muted/20 p-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <span className="text-muted-foreground">{selectedAkLabel}</span>
                    <div className="font-semibold">{computed.monthlyAk.toFixed(3)}</div>
                  </div>
                  <div><span className="text-muted-foreground">AK Sebelumnya</span><div className="font-semibold">{computed.akSebelumnya.toFixed(3)}</div></div>
                  <div><span className="text-muted-foreground">Total Kumulatif</span><div className="font-semibold">{computed.total.toFixed(3)}</div></div>
                  <div><span className="text-muted-foreground">Status Kenaikan</span><div className="font-semibold">{computed.statusKenaikan}</div></div>
                  <div><span className="text-muted-foreground">Rekomendasi</span><div className="font-semibold">{computed.rekomendasi}</div></div>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                AK {getPakPeriodRangeLabel(selectedSource, masterSource, year, month)} = estimasi AK bulanan × {masterPeriodMonthCount} bulan.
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
              disabled={!selectedMonthAvailable || !selectedSource || !computed || Boolean(isGenerated) || loading || saving || generating}
            >
              <Save className="mr-2 h-4 w-4" />
              {saving ? 'Menyimpan…' : 'Simpan Draft'}
            </Button>
            <Button
              type="button"
              onClick={() => void generateDocument()}
              disabled={!selectedMonthAvailable || !selectedSource || !computed || loading || saving || generating}
            >
              <FileText className="mr-2 h-4 w-4" />
              {generating
                ? isGenerated ? 'Membuat ulang dokumen…' : 'Membuat dokumen…'
                : isGenerated ? 'Buat Ulang Google Docs' : 'Buat Google Docs'}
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
                    <TableHead>AK Periode</TableHead>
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
