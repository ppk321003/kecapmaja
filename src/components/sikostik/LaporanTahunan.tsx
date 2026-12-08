import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  FileText,
  HandCoins,
  Printer,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useSikostikData, formatCurrency } from '@/hooks/use-sikostik-data';
import { AnggotaMaster, RekapDashboard, UsulPengambilan, UsulPerubahan, UsulPinjaman } from '@/types/sikostik';

type AnnualReportData = {
  rekap: RekapDashboard[];
  usulPinjaman: UsulPinjaman[];
  usulPengambilan: UsulPengambilan[];
  usulPerubahan: UsulPerubahan[];
  anggota: AnggotaMaster[];
};

const monthLabels = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];
const monthNames = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const chartConfig = {
  simpanan: { label: 'Simpanan masuk', color: '#2563eb' },
  pinjaman: { label: 'Pinjaman disalurkan', color: '#16a34a' },
  pengambilan: { label: 'Pengambilan', color: '#d97706' },
  cicilan: { label: 'Cicilan pokok', color: '#0f766e' },
  biaya: { label: 'Biaya operasional', color: '#9333ea' },
};

const getYearMonthFromDate = (value: string): { year: number; month: number } | null => {
  const raw = String(value || '').trim();
  if (!raw) return null;

  const isoDate = raw.match(/^(\d{4})[-/](\d{1,2})/);
  if (isoDate) return { year: Number(isoDate[1]), month: Number(isoDate[2]) };

  const localDate = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (localDate) return { year: Number(localDate[3]), month: Number(localDate[2]) };

  if (/^\d{5}$/.test(raw)) {
    const serial = Number(raw);
    const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  }

  const parsedDate = new Date(raw);
  return Number.isNaN(parsedDate.getTime())
    ? null
    : { year: parsedDate.getFullYear(), month: parsedDate.getMonth() + 1 };
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const getMemberKey = (member: {
  nip?: string;
  anggotaId?: string;
  kodeAnggota?: string;
  id?: string;
  nama?: string;
}) => (
  member.nip || member.anggotaId || member.kodeAnggota || member.id || member.nama || ''
).trim().toLocaleLowerCase('id-ID');

const StatCard = ({
  label,
  value,
  description,
  icon: Icon,
}: {
  label: string;
  value: string;
  description: string;
  icon: typeof Users;
}) => (
  <Card>
    <CardContent className="flex items-start justify-between gap-4 p-5">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-xl font-bold tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="rounded-lg bg-primary/10 p-3 text-primary">
        <Icon className="h-5 w-5" />
      </div>
    </CardContent>
  </Card>
);

export const LaporanTahunan = () => {
  const { fetchAnnualReportData } = useSikostikData();
  const [reportData, setReportData] = useState<AnnualReportData>({
    rekap: [],
    usulPinjaman: [],
    usulPengambilan: [],
    usulPerubahan: [],
    anggota: [],
  });
  const [selectedYear, setSelectedYear] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAnnualReportData();
      const years = [...new Set(data.rekap.map((row) => row.periodeTahun))].sort((a, b) => Number(b) - Number(a));
      setReportData(data);
      setSelectedYear((current) => years.includes(Number(current)) ? current : String(years[0] || ''));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Gagal memuat data laporan tahunan');
    } finally {
      setIsLoading(false);
    }
  }, [fetchAnnualReportData]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const years = useMemo(
    () => [...new Set(reportData.rekap.map((row) => row.periodeTahun))].sort((a, b) => b - a),
    [reportData.rekap],
  );
  const year = Number(selectedYear);

  const selectedData = useMemo(() => {
    const rekap = reportData.rekap.filter((row) => row.periodeTahun === year);
    const monthly = monthLabels.map((label, index) => {
      const monthRows = rekap.filter((row) => row.periodeBulan === index + 1);
      return {
        month: label,
        simpanan: sum(monthRows.map((row) => row.totalSimpananBulanan)),
        pinjaman: sum(monthRows.map((row) => row.pinjamanBulanIni)),
        pengambilan: sum(monthRows.map((row) => row.totalPengambilan)),
        cicilan: sum(monthRows.map((row) => row.cicilanPokok)),
        biaya: sum(monthRows.map((row) => row.biayaOperasional)),
        hasData: monthRows.length > 0,
      };
    });

    const latestByMember = new Map<string, RekapDashboard>();
    rekap.forEach((row) => {
      const memberId = getMemberKey(row);
      if (!memberId) return;
      const previous = latestByMember.get(memberId);
      if (!previous || row.periodeBulan >= previous.periodeBulan) {
        latestByMember.set(memberId, row);
      }
    });
    const latestRows = [...latestByMember.values()];
    const savingsCategories = [
      { name: 'Pokok', value: sum(latestRows.map((row) => row.saldoAkhirbulanPokok)) },
      { name: 'Wajib', value: sum(latestRows.map((row) => row.saldoAkhirbulanWajib)) },
      { name: 'Sukarela', value: sum(latestRows.map((row) => row.saldoAkhirbulanSukarela)) },
      { name: 'Lebaran', value: sum(latestRows.map((row) => row.saldoAkhirbulanLebaran)) },
      { name: 'Lainnya', value: sum(latestRows.map((row) => row.saldoAkhirbulanLainlain)) },
    ];

    const annualSavingsByCategory = [
      { name: 'Pokok', value: sum(rekap.map((row) => row.simpananPokok)) },
      { name: 'Wajib', value: sum(rekap.map((row) => row.simpananWajib)) },
      { name: 'Sukarela', value: sum(rekap.map((row) => row.simpananSukarela)) },
      { name: 'Lebaran', value: sum(rekap.map((row) => row.simpananLebaran)) },
      { name: 'Lainnya', value: sum(rekap.map((row) => row.simpananLainnya)) },
    ];

    const masterByMember = new Map(
      reportData.anggota
        .map((member) => [getMemberKey(member), member] as const)
        .filter(([key]) => key),
    );
    const newMembersByKey = new Map<string, { name: string; month: number; basis: string }>();
    reportData.anggota.forEach((member) => {
      const key = getMemberKey(member);
      const joined = getYearMonthFromDate(member.tanggalBergabung);
      if (key && joined?.year === year && joined.month > 1 && joined.month <= 12) {
        newMembersByKey.set(key, {
          name: member.nama || member.nip || 'Nama tidak tersedia',
          month: joined.month,
          basis: 'Tanggal bergabung',
        });
      }
    });

    const firstSeenByMember = new Map<string, { row: RekapDashboard; year: number; month: number }>();
    reportData.rekap.forEach((row) => {
      const key = getMemberKey(row);
      if (!key) return;
      const previous = firstSeenByMember.get(key);
      if (!previous || row.periodeTahun * 12 + row.periodeBulan < previous.year * 12 + previous.month) {
        firstSeenByMember.set(key, { row, year: row.periodeTahun, month: row.periodeBulan });
      }
    });
    firstSeenByMember.forEach(({ row, year: firstYear, month }, key) => {
      if (firstYear !== year || month === 1 || newMembersByKey.has(key)) return;
      const masterMember = masterByMember.get(key);
      if (masterMember && getYearMonthFromDate(masterMember.tanggalBergabung)) return;
      newMembersByKey.set(key, {
        name: masterMember?.nama || row.nama || row.nip || 'Nama tidak tersedia',
        month,
        basis: 'Pertama kali tercatat di rekap',
      });
    });
    const newMembers = [...newMembersByKey.values()]
      .sort((a, b) => a.month - b.month || a.name.localeCompare(b.name, 'id'));

    const recordsByMember = new Map<string, Map<number, RekapDashboard>>();
    reportData.rekap.forEach((row) => {
      const key = getMemberKey(row);
      if (!key) return;
      const periods = recordsByMember.get(key) || new Map<number, RekapDashboard>();
      periods.set(row.periodeTahun * 12 + row.periodeBulan, row);
      recordsByMember.set(key, periods);
    });
    const zeroSavings = (row: RekapDashboard) => [
      row.saldoAkhirbulanPokok,
      row.saldoAkhirbulanWajib,
      row.saldoAkhirbulanSukarela,
      row.saldoAkhirbulanLebaran,
      row.saldoAkhirbulanLainlain,
    ].every((balance) => Math.abs(balance) < 1);
    const exitIndicators: Array<{
      name: string;
      month: number;
      withdrawal: number;
    }> = [];
    recordsByMember.forEach((periods) => {
      const orderedPeriods = [...periods.keys()].sort((a, b) => a - b);
      for (const period of orderedPeriods) {
        const current = periods.get(period);
        if (!current || current.periodeTahun !== year) continue;
        const previous = periods.get(period - 1);
        if (
          previous &&
          previous.totalSimpanan > 0 &&
          zeroSavings(current) &&
          current.totalPengambilan > 0
        ) {
          let debtCleared = false;
          for (let laterPeriod = period; laterPeriod <= year * 12 + 12; laterPeriod++) {
            const row = periods.get(laterPeriod);
            if (!row || !zeroSavings(row)) break;
            if (Math.abs(row.saldoPiutang) < 1) {
              debtCleared = true;
              break;
            }
          }
          if (debtCleared) {
            exitIndicators.push({
              name: current.nama || current.nip || 'Nama tidak tersedia',
              month: current.periodeBulan,
              withdrawal: current.totalPengambilan,
            });
            break;
          }
        }
      }
    });
    exitIndicators.sort((a, b) => a.month - b.month || a.name.localeCompare(b.name, 'id'));

    const monthlyWithMovements = monthly.map((month, index) => ({
      ...month,
      newMembers: newMembers.filter((member) => member.month === index + 1).length,
      exitIndicators: exitIndicators.filter((member) => member.month === index + 1).length,
    }));
    const peakSavingsMonth = monthly
      .filter((month) => month.hasData)
      .reduce<(typeof monthly)[number] | null>((peak, month) => !peak || month.simpanan > peak.simpanan ? month : peak, null);
    const peakLoansMonth = monthly
      .filter((month) => month.hasData)
      .reduce<(typeof monthly)[number] | null>((peak, month) => !peak || month.pinjaman > peak.pinjaman ? month : peak, null);
    const peakInstallmentsMonth = monthly
      .filter((month) => month.hasData)
      .reduce<(typeof monthly)[number] | null>((peak, month) => !peak || month.cicilan > peak.cicilan ? month : peak, null);

    const yearOfRequest = (date: string) => getYearMonthFromDate(date)?.year === year;
    const pinjaman = reportData.usulPinjaman.filter((item) => yearOfRequest(item.tanggalUsul));
    const pengambilan = reportData.usulPengambilan.filter((item) => yearOfRequest(item.tanggalUsul));
    const perubahan = reportData.usulPerubahan.filter((item) => yearOfRequest(item.tanggalUsul));

    return {
      monthly: monthlyWithMovements,
      latestRows,
      savingsCategories,
      annualSavingsByCategory,
      newMembers,
      exitIndicators,
      availableMonthCount: monthly.filter((month) => month.hasData).length,
      recordedMembers: latestRows.length,
      latestSavings: sum(latestRows.map((row) => row.totalSimpanan)),
      latestReceivables: sum(latestRows.map((row) => row.saldoPiutang)),
      annualSavings: sum(monthly.map((month) => month.simpanan)),
      annualLoans: sum(monthly.map((month) => month.pinjaman)),
      annualWithdrawals: sum(monthly.map((month) => month.pengambilan)),
      annualInstallments: sum(monthly.map((month) => month.cicilan)),
      annualOperatingCosts: sum(monthly.map((month) => month.biaya)),
      peakSavingsMonth,
      peakLoansMonth,
      peakInstallmentsMonth,
      proposals: [
        { name: 'Pinjaman', items: pinjaman },
        { name: 'Pengambilan', items: pengambilan },
        { name: 'Perubahan', items: perubahan },
      ],
    };
  }, [reportData, year]);

  const proposalCounts = useMemo(() => selectedData.proposals.map(({ name, items }) => ({
    name,
    total: items.length,
    proses: items.filter((item) => ['Proses', 'Menunggu'].includes(item.status)).length,
    disetujui: items.filter((item) => item.status === 'Disetujui').length,
    ditolak: items.filter((item) => item.status === 'Ditolak').length,
  })), [selectedData.proposals]);
  const topSavingsType = [...selectedData.annualSavingsByCategory]
    .sort((a, b) => b.value - a.value)[0];

  return (
    <div className="sikostik-annual-report space-y-6">
      <style>{`
        @media print {
          @page { margin: 14mm; }
          body * { visibility: hidden !important; }
          [data-sidebar], header, .sikostik-annual-controls { display: none !important; }
          .sikostik-annual-report,
          .sikostik-annual-report * { visibility: visible !important; }
          .sikostik-annual-report { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; padding: 0 !important; }
          .sikostik-annual-report .print-break-inside-avoid { break-inside: avoid; }
          .sikostik-annual-report .recharts-responsive-container { min-height: 240px; }
        }
      `}</style>

      <div className="sikostik-annual-controls flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Laporan Tahunan Sikostik28</h2>
          <p className="text-sm text-muted-foreground">
            Ringkasan simpanan, pinjaman, pengambilan, dan usulan berdasarkan data yang tersedia.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedYear} onValueChange={setSelectedYear} disabled={years.length === 0}>
            <SelectTrigger className="w-[150px]" aria-label="Pilih tahun laporan">
              <SelectValue placeholder="Pilih tahun" />
            </SelectTrigger>
            <SelectContent>
              {years.map((availableYear) => (
                <SelectItem key={availableYear} value={String(availableYear)}>{availableYear}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => void loadData()} disabled={isLoading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            Muat ulang
          </Button>
          <Button onClick={() => window.print()} disabled={isLoading || years.length === 0}>
            <Printer className="mr-2 h-4 w-4" />
            Cetak / Simpan PDF
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[...Array(4)].map((_, index) => <Skeleton key={index} className="h-32" />)}
          </div>
          <Skeleton className="h-80 w-full" />
        </div>
      ) : years.length === 0 ? (
        <Alert>
          <FileText className="h-4 w-4" />
          <AlertDescription>
            Belum ada data rekap dengan tahun dan bulan yang valid untuk ditampilkan.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Card className="print-break-inside-avoid">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Ringkasan Otomatis Tahun Buku {year}</CardTitle>
              <CardDescription>
                Angka transaksi dijumlahkan dari bulan yang memiliki data. Posisi saldo memakai catatan terakhir tiap anggota pada tahun terpilih.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm leading-relaxed">
              <p>
                Pada Tahun Buku {year}, data rekap tersedia untuk {selectedData.availableMonthCount} dari 12 bulan.
                Tercatat simpanan masuk sebesar <strong>{formatCurrency(selectedData.annualSavings)}</strong>,
                pinjaman disalurkan sebesar <strong>{formatCurrency(selectedData.annualLoans)}</strong>,
                pengambilan sebesar <strong>{formatCurrency(selectedData.annualWithdrawals)}</strong>,
                cicilan pokok sebesar <strong>{formatCurrency(selectedData.annualInstallments)}</strong>,
                dan biaya operasional sebesar <strong>{formatCurrency(selectedData.annualOperatingCosts)}</strong>.
              </p>
              <p>
                Berdasarkan catatan terakhir tiap anggota yang tersedia pada tahun tersebut, tercatat {selectedData.recordedMembers} anggota,
                dengan total saldo simpanan {formatCurrency(selectedData.latestSavings)} dan saldo piutang {formatCurrency(selectedData.latestReceivables)}.
                Ringkasan ini dibuat dari angka Sikostik dan tidak mencakup narasi RAT yang tidak tersimpan sebagai data.
              </p>
              <p>
                Tercatat {selectedData.newMembers.length} anggota baru atau pertama kali tercatat dan {selectedData.exitIndicators.length} anggota dengan indikasi pengurangan.
                {selectedData.peakSavingsMonth && (
                  <> Simpanan masuk tertinggi terjadi pada {monthNames[monthLabels.indexOf(selectedData.peakSavingsMonth.month)]} ({formatCurrency(selectedData.peakSavingsMonth.simpanan)}).</>
                )}
                {selectedData.peakLoansMonth && (
                  <> Penyaluran pinjaman tertinggi terjadi pada {monthNames[monthLabels.indexOf(selectedData.peakLoansMonth.month)]} ({formatCurrency(selectedData.peakLoansMonth.pinjaman)}).</>
                )}
                {selectedData.peakInstallmentsMonth && (
                  <> Cicilan pokok tertinggi tercatat pada {monthNames[monthLabels.indexOf(selectedData.peakInstallmentsMonth.month)]} ({formatCurrency(selectedData.peakInstallmentsMonth.cicilan)}).</>
                )}
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label={`Anggota Tercatat di Tahun ${year}`}
              value={selectedData.recordedMembers.toLocaleString('id-ID')}
              description="Berdasarkan catatan terakhir tiap anggota"
              icon={Users}
            />
            <StatCard
              label="Simpanan masuk"
              value={formatCurrency(selectedData.annualSavings)}
              description="Akumulasi bulan yang tersedia"
              icon={TrendingUp}
            />
            <StatCard
              label="Pinjaman disalurkan"
              value={formatCurrency(selectedData.annualLoans)}
              description="Akumulasi bulanan"
              icon={HandCoins}
            />
            <StatCard
              label="Cicilan pokok"
              value={formatCurrency(selectedData.annualInstallments)}
              description="Akumulasi cicilan pokok bulanan"
              icon={TrendingUp}
            />
            <StatCard
              label="Saldo piutang terakhir"
              value={formatCurrency(selectedData.latestReceivables)}
              description="Posisi catatan terakhir per anggota"
              icon={FileText}
            />
            <Card>
              <CardContent className="p-5">
                <p className="text-sm text-muted-foreground">Mutasi anggota</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Anggota baru</p>
                    <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {selectedData.newMembers.length.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Pengurangan</p>
                    <p className="text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      {selectedData.exitIndicators.length.toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Baru berdasarkan tanggal bergabung/rekap pertama; pengurangan terindikasi dari saldo.</p>
              </CardContent>
            </Card>
          </div>

          <Card className="print-break-inside-avoid">
            <CardHeader>
              <CardTitle>Sorotan Tahun Buku {year}</CardTitle>
              <CardDescription>Ringkasan otomatis dari nilai transaksi yang tercatat.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Simpanan masuk tertinggi</p>
                <p className="mt-1 font-semibold">
                  {selectedData.peakSavingsMonth
                    ? `${monthNames[monthLabels.indexOf(selectedData.peakSavingsMonth.month)]} · ${formatCurrency(selectedData.peakSavingsMonth.simpanan)}`
                    : 'Belum ada data'}
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Pinjaman tertinggi</p>
                <p className="mt-1 font-semibold">
                  {selectedData.peakLoansMonth
                    ? `${monthNames[monthLabels.indexOf(selectedData.peakLoansMonth.month)]} · ${formatCurrency(selectedData.peakLoansMonth.pinjaman)}`
                    : 'Belum ada data'}
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Simpanan masuk terbanyak</p>
                <p className="mt-1 font-semibold">
                  {topSavingsType ? `${topSavingsType.name} · ${formatCurrency(topSavingsType.value)}` : 'Belum ada data'}
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Cicilan pokok tertinggi</p>
                <p className="mt-1 font-semibold">
                  {selectedData.peakInstallmentsMonth
                    ? `${monthNames[monthLabels.indexOf(selectedData.peakInstallmentsMonth.month)]} · ${formatCurrency(selectedData.peakInstallmentsMonth.cicilan)}`
                    : 'Belum ada data'}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="print-break-inside-avoid">
            <CardHeader>
              <CardTitle>Mutasi Anggota Tahun Buku {year}</CardTitle>
              <CardDescription>
                Data anggota Januari tidak dihitung sebagai anggota baru. Selain itu, tanggal bergabung digunakan; jika tanggal tidak tersedia, digunakan bulan pertama kali tercatat pada rekap.
                Pengurangan ditandai saat ada pengambilan yang mengosongkan simpanan setelah periode sebelumnya bersaldo; piutang boleh mencapai nol pada bulan berikutnya, tetapi harus tercatat pada tahun yang sama.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 xl:grid-cols-2">
              <div>
                <h3 className="mb-3 font-semibold">Anggota baru / pertama tercatat ({selectedData.newMembers.length})</h3>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left">
                        <th className="p-3 font-medium">Bulan</th>
                        <th className="p-3 font-medium">Nama</th>
                        <th className="p-3 font-medium">Dasar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedData.newMembers.length ? selectedData.newMembers.map((member, index) => (
                        <tr key={`${member.name}-${member.month}-${index}`} className={index < selectedData.newMembers.length - 1 ? 'border-b' : ''}>
                          <td className="p-3">{monthNames[member.month - 1]}</td>
                          <td className="p-3">{member.name}</td>
                          <td className="p-3 text-muted-foreground">{member.basis}</td>
                        </tr>
                      )) : (
                        <tr><td className="p-3 text-muted-foreground" colSpan={3}>Tidak ada data penambahan anggota pada tahun ini.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <h3 className="mb-3 font-semibold">Pengurangan terindikasi ({selectedData.exitIndicators.length})</h3>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left">
                        <th className="p-3 font-medium">Bulan Keluar</th>
                        <th className="p-3 font-medium">Nama Anggota</th>
                        <th className="p-3 text-right font-medium">Pengembalian</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedData.exitIndicators.length ? selectedData.exitIndicators.map((member, index) => (
                        <tr key={`${member.name}-${member.month}-${index}`} className={index < selectedData.exitIndicators.length - 1 ? 'border-b' : ''}>
                          <td className="p-3">{monthNames[member.month - 1]}</td>
                          <td className="p-3">{member.name}</td>
                          <td className="p-3 text-right tabular-nums">{formatCurrency(member.withdrawal)}</td>
                        </tr>
                      )) : (
                        <tr><td className="p-3 text-muted-foreground" colSpan={3}>Tidak ada pengurangan yang memenuhi kriteria pada tahun ini.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card className="print-break-inside-avoid xl:col-span-2">
              <CardHeader>
                <CardTitle>Perkembangan Transaksi Bulanan</CardTitle>
                <CardDescription>Nilai dari bulan yang memiliki data rekap.</CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="h-[360px] w-full">
                  <BarChart data={selectedData.monthly} accessibilityLayer>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(Number(value))}
                    />
                    <Tooltip content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="rounded-lg border bg-background p-3 shadow-md">
                          <p className="mb-2 font-medium">{label} {year}</p>
                          {payload.map((item) => (
                            <p key={String(item.dataKey)} className="text-sm text-muted-foreground">
                              {item.name}: {formatCurrency(Number(item.value))}
                            </p>
                          ))}
                        </div>
                      );
                    }} />
                    <Legend />
                    <Bar dataKey="simpanan" name="Simpanan masuk" fill="var(--color-simpanan)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="pinjaman" name="Pinjaman disalurkan" fill="var(--color-pinjaman)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="pengambilan" name="Pengambilan" fill="var(--color-pengambilan)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="cicilan" name="Cicilan pokok" fill="var(--color-cicilan)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="biaya" name="Biaya operasional" fill="var(--color-biaya)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="print-break-inside-avoid">
              <CardHeader>
                <CardTitle>Simpanan Masuk per Jenis</CardTitle>
                <CardDescription>Akumulasi simpanan pokok, wajib, sukarela, lebaran, dan lainnya pada tahun terpilih.</CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer
                  config={{
                    simpanan: { label: 'Simpanan masuk', color: '#16a34a' },
                  }}
                  className="h-[300px] w-full"
                >
                  <BarChart data={selectedData.annualSavingsByCategory} layout="vertical" accessibilityLayer>
                    <CartesianGrid horizontal={false} />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(Number(value))}
                    />
                    <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={90} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Bar dataKey="value" name="Simpanan masuk" fill="var(--color-simpanan)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="print-break-inside-avoid">
              <CardHeader>
                <CardTitle>Komposisi Saldo Simpanan</CardTitle>
                <CardDescription>
                  Posisi saldo dari catatan terakhir tiap anggota pada Tahun Buku {year}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer
                  config={{
                    saldo: { label: 'Saldo', color: '#2563eb' },
                  }}
                  className="h-[300px] w-full"
                >
                  <BarChart data={selectedData.savingsCategories} layout="vertical" accessibilityLayer>
                    <CartesianGrid horizontal={false} />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(Number(value))}
                    />
                    <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={90} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                    <Bar dataKey="value" name="Saldo" fill="var(--color-saldo)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="print-break-inside-avoid">
            <CardHeader>
              <CardTitle>Ringkasan per Bulan</CardTitle>
              <CardDescription>
                Data yang tidak tersedia pada bulan tertentu tidak dihitung sebagai nilai transaksi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full min-w-[1000px] text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50 text-left">
                      <th className="p-3 font-medium">Bulan</th>
                      <th className="p-3 text-right font-medium">Simpanan masuk</th>
                      <th className="p-3 text-right font-medium">Pinjaman</th>
                      <th className="p-3 text-right font-medium">Pengambilan</th>
                      <th className="p-3 text-right font-medium">Cicilan pokok</th>
                      <th className="p-3 text-right font-medium">Biaya operasional</th>
                      <th className="p-3 text-right font-medium">Anggota baru</th>
                      <th className="p-3 text-right font-medium">Keluar terindikasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedData.monthly.map((month, index) => (
                      <tr key={month.month} className={index < selectedData.monthly.length - 1 ? 'border-b' : ''}>
                        <td className="p-3">{monthLabels[index]} {month.hasData ? '' : '(tanpa data)'}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(month.simpanan)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(month.pinjaman)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(month.pengambilan)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(month.cicilan)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(month.biaya)}</td>
                        <td className="p-3 text-right tabular-nums">{month.newMembers}</td>
                        <td className="p-3 text-right tabular-nums">{month.exitIndicators}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="print-break-inside-avoid">
            <CardHeader>
              <CardTitle>Rekap Usulan</CardTitle>
              <CardDescription>
                Dihitung dari tanggal usulan yang dapat dikenali dan sesuai tahun terpilih.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full min-w-[600px] text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50 text-left">
                      <th className="p-3 font-medium">Jenis usulan</th>
                      <th className="p-3 text-right font-medium">Total</th>
                      <th className="p-3 text-right font-medium">Proses / Menunggu</th>
                      <th className="p-3 text-right font-medium">Disetujui</th>
                      <th className="p-3 text-right font-medium">Ditolak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposalCounts.map((proposal, index) => (
                      <tr key={proposal.name} className={index < proposalCounts.length - 1 ? 'border-b' : ''}>
                        <td className="p-3">{proposal.name}</td>
                        <td className="p-3 text-right tabular-nums">{proposal.total}</td>
                        <td className="p-3 text-right tabular-nums">{proposal.proses}</td>
                        <td className="p-3 text-right tabular-nums">{proposal.disetujui}</td>
                        <td className="p-3 text-right tabular-nums">{proposal.ditolak}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
