import { useState, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSatkerConfigContext } from '@/contexts/SatkerConfigContext';
import { 
  AnggotaMaster, 
  RekapDashboard, 
  LimitAnggota, 
  UsulPinjaman, 
  UsulPerubahan,
  UsulPengambilan,
  NIPInfo
} from '@/types/sikostik';
import { parseIndonesianNumber, roundToThousand } from '@/lib/parseNumber';

// Re-export for convenience
export { roundToThousand };

// Default fallback untuk compatibility
const SIKOSTIK_SPREADSHEET_ID = "1cBuo9tAtpGvKuThvotIQqd9HDvJfF2Hun61oGYhRtHk";
const ORGANIK_SPREADSHEET_ID = "1Sj1r_LrYmiUi9ABtjABHGC2bp5GqhVXcjBD9mGCvvtM";

// Helper to parse numbers from spreadsheet
const parseNum = (value: any): number => parseIndonesianNumber(value);

// Utility: parse NIP untuk menghitung masa pensiun
export const parseNIP = (nip: string): NIPInfo | null => {
  if (!nip || nip.length < 16) return null;
  
  try {
    // Format NIP: YYYYMMDD XXXXXX X XXX
    // First 8 digits = birth date (YYYYMMDD)
    const birthYear = parseInt(nip.substring(0, 4));
    const birthMonth = parseInt(nip.substring(4, 6)) - 1;
    const birthDay = parseInt(nip.substring(6, 8));
    
    const birthDate = new Date(birthYear, birthMonth, birthDay);
    
    // Retirement age is 58 years
    const retirementDate = new Date(birthDate);
    retirementDate.setFullYear(retirementDate.getFullYear() + 58);
    
    const now = new Date();
    const monthsRemaining = Math.max(0, 
      (retirementDate.getFullYear() - now.getFullYear()) * 12 + 
      (retirementDate.getMonth() - now.getMonth())
    );
    
    return {
      birthDate,
      retirementDate,
      remainingWorkMonths: monthsRemaining,
      isNearRetirement: monthsRemaining <= 36
    };
  } catch {
    return null;
  }
};

export const formatNIP = (nip: string): string => {
  if (!nip) return '-';
  // Format: XXXXXXXX XXXXXX X XXX
  if (nip.length === 18) {
    return `${nip.slice(0, 8)} ${nip.slice(8, 14)} ${nip.slice(14, 15)} ${nip.slice(15)}`;
  }
  return nip;
};

export const getRetirementStatusText = (months: number): string => {
  if (months <= 0) return 'Sudah Pensiun';
  if (months <= 12) return `${months} bulan`;
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  if (remainingMonths === 0) return `${years} tahun`;
  return `${years} tahun ${remainingMonths} bulan`;
};

// Period utilities
export const getCurrentPeriod = () => {
  const now = new Date();
  return {
    bulan: now.getMonth() + 1,
    tahun: now.getFullYear()
  };
};

export const bulanOptions = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' }
];

export const getTahunOptions = () => {
  const currentYear = new Date().getFullYear();
  return [
    { value: currentYear - 1, label: (currentYear - 1).toString() },
    { value: currentYear, label: currentYear.toString() },
    { value: currentYear + 1, label: (currentYear + 1).toString() }
  ];
};

export const formatPeriode = (bulan: number, tahun: number): string => {
  const bulanName = bulanOptions.find(b => b.value === bulan)?.label || '';
  return `${bulanName} ${tahun}`;
};

export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value || 0);
};

export const useSikostikData = () => {
  const satkerContext = useSatkerConfigContext();
  
  // Dapatkan sheet ID berdasarkan satker user (reactive setelah satkerConfig dimuat)
  const userSheetId = useMemo(() => {
    return satkerContext?.getUserSatkerSheetId('tagging') || SIKOSTIK_SPREADSHEET_ID;
  }, [satkerContext?.configs]);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSheet = useCallback(async (sheetName: string, spreadsheetId?: string) => {
    spreadsheetId = spreadsheetId || userSheetId;
    try {
      const { data, error } = await supabase.functions.invoke("google-sheets", {
        body: {
          spreadsheetId: spreadsheetId,
          operation: "read",
          range: sheetName
        }
      });

      if (error) throw error;
      
      const rows = data?.values || [];
      if (rows.length <= 1) return [];
      
      const headers = rows[0];
      return rows.slice(1).map((row: any[]) => {
        const obj: any = {};
        headers.forEach((header: string, index: number) => {
          // Normalize header to camelCase (supports: snake_case, "Title Case", kebab-case, and existing camelCase)
          const raw = String(header ?? '').trim();
          const underscored = raw
            .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toLowerCase();
          const key = underscored.replace(/_([a-z0-9])/g, (_, ch) => String(ch).toUpperCase());

          obj[key] = row[index] ?? '';
        });
        return obj;
      });
    } catch (err: any) {
      console.error(`Error fetching ${sheetName}:`, err);
      throw err;
    }
  }, [userSheetId]);

  const fetchAnggotaMaster = useCallback(async (): Promise<AnggotaMaster[]> => {
    setLoading(true);
    setError(null);
    try {
      // Fetch anggota data from anggota_master (central SIKOSTIK spreadsheet)
      const anggotaData = await fetchSheet('anggota_master', SIKOSTIK_SPREADSHEET_ID);
      
      // Fetch foto data from MASTER.ORGANIK
      let fotoMap: Record<string, string> = {};
      try {
        console.log('Fetching foto from MASTER.ORGANIK...');
        const organisasiData = await fetchSheet('MASTER.ORGANIK', ORGANIK_SPREADSHEET_ID);
        
        console.log('✓ Successfully fetched MASTER.ORGANIK with', organisasiData.length, 'rows');
        
        fotoMap = organisasiData.reduce((acc: Record<string, string>, row: any) => {
          const nip = (row.nip || row['NIP'] || row.nipbps || row['NIP BPS'] || '').trim();
          let foto = row.foto || row['Foto'] || '';
          
          // Convert Google Drive URL to viewable format
          if (foto && foto.includes('drive.google.com/file/d/')) {
            const fileIdMatch = foto.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
            if (fileIdMatch) {
              const fileId = fileIdMatch[1];
              foto = `https://lh3.googleusercontent.com/d/${fileId}`;
            }
          }
          
          if (nip && foto) {
            acc[nip] = foto;
            console.log(`✓ Added to fotoMap: ${nip} -> ${foto.substring(0, 50)}...`);
          }
          return acc;
        }, {});
        
        console.log('✓ FotoMap created with', Object.keys(fotoMap).length, 'entries');
      } catch (err) {
        console.warn('Exception fetching MASTER.ORGANIK:', err);
        console.log('Using empty fotoMap');
      }
      
      return anggotaData.map((row: any) => {
        const nip = (row.nip || row['NIP'] || '').trim();
        const foto = fotoMap[nip] || '';

        return {
          id: row.id || row.kodeAnggota || '',
          kodeAnggota: row.kodeAnggota || row.kode || '',
          nama: row.nama || '',
          nip: row.nip || '',
          status: row.status === 'Aktif' ? 'Aktif' : 'Tidak Aktif',
          tanggalBergabung: row.tanggalBergabung || row.tglBergabung || '',
          foto: foto
        };
      });
    } catch (err: any) {
      console.error('Error fetching anggota master:', err);
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet]);

  // Helper to map a raw sheet row to a RekapDashboard object
  const mapRowToRekap = useCallback((row: any, index: number): RekapDashboard => ({
    no: index + 1,
    // IMPORTANT: beberapa baris rekap_dashboard kadang kosong di `anggota_id` tapi terisi di `kode_anggota`.
    // Kalau kita fallback ke `id` (RD001, RD002, ...) maka pencocokan anggota gagal dan nilai jadi 0.
    anggotaId: String(row.anggotaId || row.kodeAnggota || row.id || '').trim(),
    kodeAnggota: String(row.kodeAnggota || '').trim(),
    nama: String(row.nama || '').trim(),
    nip: String(row.nip || '').trim(),
    status: row.status === 'Aktif' ? 'Aktif' : 'Tidak Aktif',
    periodeBulan: parseInt(row.periodeBulan || row.bulan || 0),
    periodeTahun: parseInt(row.periodeTahun || row.tahun || 0),
    saldoPiutang: parseNum(row.saldoPiutang),
    // Simpanan BULANAN dari kolom K-O
    simpananPokok: parseNum(row.simpananPokok),
    simpananWajib: parseNum(row.simpananWajib),
    simpananSukarela: parseNum(row.simpananSukarela),
    simpananLebaran: parseNum(row.simpananLebaran),
    simpananLainnya: parseNum(row.simpananLainnya),
    // Total Simpanan KUMULATIF = sum(Z:AD)
    saldoAkhirbulanPokok: parseNum(row.saldoAkhirbulanPokok),
    saldoAkhirbulanWajib: parseNum(row.saldoAkhirbulanWajib),
    saldoAkhirbulanSukarela: parseNum(row.saldoAkhirbulanSukarela),
    saldoAkhirbulanLebaran: parseNum(row.saldoAkhirbulanLebaran),
    saldoAkhirbulanLainlain: parseNum(row.saldoAkhirbulanLainlain),
    totalSimpanan: parseNum(row.saldoAkhirbulanPokok) +
                   parseNum(row.saldoAkhirbulanWajib) +
                   parseNum(row.saldoAkhirbulanSukarela) +
                   parseNum(row.saldoAkhirbulanLebaran) +
                   parseNum(row.saldoAkhirbulanLainlain),
    totalSimpananBulanan: parseNum(row.simpananPokok) +
                          parseNum(row.simpananWajib) +
                          parseNum(row.simpananSukarela) +
                          parseNum(row.simpananLebaran) +
                          parseNum(row.simpananLainnya),
    pinjamanBulanIni: parseNum(row.pinjamanBulanIni),
    pengambilanPokok: parseNum(row.pengambilanPokok),
    pengambilanWajib: parseNum(row.pengambilanWajib),
    pengambilanSukarela: parseNum(row.pengambilanSukarela),
    pengambilanLebaran: parseNum(row.pengambilanLebaran),
    pengambilanLainnya: parseNum(row.pengambilanLainnya),
    totalPengambilan: parseNum(row.totalPengambilan),
    biayaOperasional: parseNum(row.biayaOperasional),
    cicilanPokok: parseNum(row.cicilanPokok),
    createdAt: row.createdAt || '',
    updatedAt: row.updatedAt || ''
  }), []);

  const fetchRekapDashboard = useCallback(async (bulan?: number, tahun?: number): Promise<RekapDashboard[]> => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheet('rekap_dashboard', SIKOSTIK_SPREADSHEET_ID);
      try {
        console.log(`fetchRekapDashboard: fetched ${data.length} rows (bulan=${bulan}, tahun=${tahun})`);
        if (data.length > 0) console.log('sample keys ->', Object.keys(data[0]).slice(0, 20));
      } catch (e) { /* ignore */ }
      const period = { bulan: bulan || getCurrentPeriod().bulan, tahun: tahun || getCurrentPeriod().tahun };
      return data
        .filter((row: any) => {
          const rowBulan = parseInt(row.periodeBulan || row.bulan || 0);
          const rowTahun = parseInt(row.periodeTahun || row.tahun || 0);
          return rowBulan === period.bulan && rowTahun === period.tahun;
        })
        .map((row: any, index: number) => mapRowToRekap(row, index));
    } catch (err: any) {
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet, mapRowToRekap]);

  const fetchAnnualReportData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rekapRows, pinjamanRows, pengambilanRows, perubahanRows, anggotaRows] = await Promise.all([
        fetchSheet('rekap_dashboard', SIKOSTIK_SPREADSHEET_ID),
        fetchSheet('usul_pinjaman', SIKOSTIK_SPREADSHEET_ID),
        fetchSheet('usul_pengambilan', SIKOSTIK_SPREADSHEET_ID),
        fetchSheet('usul_perubahan', SIKOSTIK_SPREADSHEET_ID),
        fetchSheet('anggota_master', SIKOSTIK_SPREADSHEET_ID),
      ]);

      const normalizeRow = (row: Record<string, unknown>) => {
        const normalized: Record<string, unknown> = Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
            key.replace(/[^a-z0-9]/gi, '').toLowerCase(),
            value,
          ]),
        );
        const get = (...keys: string[]): unknown => {
          for (const key of keys) {
            const value = normalized[key.replace(/[^a-z0-9]/gi, '').toLowerCase()];
            if (value !== undefined && value !== null && value !== '') return value;
          }
          return '';
        };
        const getText = (...keys: string[]) => String(get(...keys) ?? '');
        return { get, getText };
      };

      const usulPinjaman = pinjamanRows.map((row: Record<string, unknown>) => {
        const { get, getText } = normalizeRow(row);
        const rawStatus = getText('status');
        return {
          id: getText('id'),
          anggotaId: getText('anggotaId'),
          nama: getText('nama'),
          nip: getText('nip'),
          jumlahPinjaman: parseNum(get('jumlahPinjaman', 'jumlah')),
          jangkaWaktu: parseInt(getText('jangkaWaktu') || '0', 10),
          cicilanPokok: parseNum(get('cicilanPokok')),
          tujuanPinjaman: getText('tujuanPinjaman', 'tujuan'),
          tanggalUsul: getText('tanggalUsul', 'tanggal'),
          status: rawStatus === 'Disetujui' || rawStatus === 'Ditolak' ? rawStatus : 'Proses',
          keterangan: getText('keterangan'),
        };
      }).filter((item: UsulPinjaman) => item.nama && item.nip);

      const usulPengambilan = pengambilanRows.map((row: Record<string, unknown>) => {
        const { get, getText } = normalizeRow(row);
        const rawJenis = getText('jenisPengambilan');
        const rawStatus = getText('status');
        const jenisPengambilan: UsulPengambilan['jenisPengambilan'] =
          rawJenis === 'Wajib' || rawJenis === 'Lebaran' || rawJenis === 'Lainnya' ? rawJenis : 'Sukarela';
        return {
          id: getText('id'),
          anggotaId: getText('anggotaId'),
          nama: getText('nama'),
          nip: getText('nip'),
          jenisPengambilan,
          jumlahPengambilan: parseNum(get('jumlahPengambilan', 'jumlah')),
          alasanPengambilan: getText('alasanPengambilan', 'alasan'),
          tanggalUsul: getText('tanggalUsul', 'tanggal'),
          status: rawStatus === 'Disetujui' || rawStatus === 'Ditolak' ? rawStatus : 'Proses',
          keterangan: getText('keterangan'),
        };
      }).filter((item: UsulPengambilan) => item.nama && item.nip);

      const usulPerubahan = perubahanRows.map((row: Record<string, unknown>) => {
        const { get, getText } = normalizeRow(row);
        const rawStatus = getText('status');
        return {
          id: getText('id'),
          anggotaId: getText('anggotaId'),
          nama: getText('nama'),
          nip: getText('nip'),
          jenisPerubahan: getText('jenisPerubahan'),
          nilaiLama: parseNum(get('nilaiLama')),
          nilaiBaru: parseNum(get('nilaiBaru')),
          alasanPerubahan: getText('alasanPerubahan', 'alasan'),
          tanggalUsul: getText('tanggalUsul', 'tanggal'),
          status: rawStatus === 'Disetujui' || rawStatus === 'Ditolak' ? rawStatus : 'Menunggu',
          keterangan: getText('keterangan'),
        };
      }).filter((item: UsulPerubahan) => item.nama && item.nip);

      const anggota = anggotaRows.map((row: Record<string, unknown>) => {
        const { getText } = normalizeRow(row);
        return {
          id: getText('id', 'kodeAnggota', 'kode'),
          kodeAnggota: getText('kodeAnggota', 'kode'),
          nama: getText('nama'),
          nip: getText('nip'),
          status: getText('status') === 'Aktif' ? 'Aktif' : 'Tidak Aktif',
          tanggalBergabung: getText('tanggalBergabung', 'tglBergabung'),
        };
      }).filter((item: AnggotaMaster) => item.nama || item.nip);

      return {
        rekap: rekapRows.map((row: Record<string, unknown>, index: number) => mapRowToRekap(row, index))
          .filter((row: RekapDashboard) => row.periodeTahun >= 2000 && row.periodeBulan >= 1 && row.periodeBulan <= 12),
        usulPinjaman,
        usulPengambilan,
        usulPerubahan,
        anggota,
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data laporan tahunan');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchSheet, mapRowToRekap]);

  /**
   * Ambil rekap TERBARU per anggota dari semua periode yang tersedia.
   * Dipakai di FormPengajuanPerubahan agar Nilai Saat Ini tidak 0
   * meskipun rekap bulan ini belum di-input.
   */
  const fetchLatestRekapPerAnggota = useCallback(async (): Promise<RekapDashboard[]> => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheet('rekap_dashboard', SIKOSTIK_SPREADSHEET_ID);

      const normalizeId = (v: unknown) => String(v ?? '').trim();
      const getRowPeriod = (row: any) => {
        const bulan = Number.parseInt(row?.periodeBulan ?? row?.bulan ?? '', 10);
        const tahun = Number.parseInt(row?.periodeTahun ?? row?.tahun ?? '', 10);
        if (Number.isFinite(bulan) && bulan >= 1 && bulan <= 12 && Number.isFinite(tahun) && tahun >= 2000) {
          return tahun * 12 + bulan;
        }

        const ts = Date.parse(row?.updatedAt || row?.createdAt || '');
        if (!Number.isNaN(ts)) {
          const d = new Date(ts);
          return d.getFullYear() * 12 + (d.getMonth() + 1);
        }

        return -1;
      };

      const getRowTs = (row: any) => Date.parse(row?.updatedAt || row?.createdAt || '') || 0;

      // Anggap baris "bermakna" untuk potongan bulanan jika ada nilai di K-O, R, atau biaya operasional.
      // Ini mencegah baris template/periode baru (semua 0) menimpa nilai real sehingga UI tampil 0.
      const hasMonthlyDeductions = (row: any) => {
        const sum =
          parseNum(row?.simpananPokok) +
          parseNum(row?.simpananWajib) +
          parseNum(row?.simpananSukarela) +
          parseNum(row?.simpananLebaran) +
          parseNum(row?.simpananLainnya) +
          parseNum(row?.cicilanPokok) +
          parseNum(row?.biayaOperasional);
        return sum > 0;
      };

      const pickNewer = (existing: { row: any; period: number; ts: number } | undefined, candidate: { row: any; period: number; ts: number }) => {
        if (!existing) return candidate;
        const isBetterPeriod = candidate.period > existing.period || (existing.period < 0 && candidate.period >= 0);
        const isSamePeriodNewer = candidate.period === existing.period && candidate.ts > existing.ts;
        return (isBetterPeriod || isSamePeriodNewer) ? candidate : existing;
      };

      // Simpan 2 versi:
      // 1) latestAny: baris terbaru secara periode (untuk fallback)
      // 2) latestWithDeductions: baris terbaru yang punya potongan bulanan (untuk Nilai Saat Ini/Total Potongan)
      const latestAny = new Map<string, { row: any; period: number; ts: number }>();
      const latestWithDeductions = new Map<string, { row: any; period: number; ts: number }>();

      data.forEach((row: any) => {
        const anggotaId = normalizeId(row?.anggotaId || row?.kodeAnggota || row?.id);
        if (!anggotaId) return;

        const period = getRowPeriod(row);
        const ts = getRowTs(row);
        const candidate = { row, period, ts };

        latestAny.set(anggotaId, pickNewer(latestAny.get(anggotaId), candidate));
        if (hasMonthlyDeductions(row)) {
          latestWithDeductions.set(anggotaId, pickNewer(latestWithDeductions.get(anggotaId), candidate));
        }
      });

      const anggotaIds = Array.from(latestAny.keys());
      return anggotaIds.map((anggotaId, index) => {
        const chosen = latestWithDeductions.get(anggotaId) ?? latestAny.get(anggotaId)!;
        return mapRowToRekap(chosen.row, index);
      });
    } catch (err: any) {
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet, mapRowToRekap]);

  const fetchLimitAnggota = useCallback(async (): Promise<LimitAnggota[]> => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheet('rekap_dashboard', SIKOSTIK_SPREADSHEET_ID);

      const normalizeId = (v: unknown) => String(v ?? '').trim();
      const getRowPeriod = (row: any) => {
        const bulan = Number.parseInt(row?.periodeBulan ?? row?.bulan ?? '', 10);
        const tahun = Number.parseInt(row?.periodeTahun ?? row?.tahun ?? '', 10);
        if (Number.isFinite(bulan) && bulan >= 1 && bulan <= 12 && Number.isFinite(tahun) && tahun >= 2000) {
          return tahun * 12 + bulan;
        }

        const ts = Date.parse(row?.updatedAt || row?.createdAt || '');
        if (!Number.isNaN(ts)) {
          const d = new Date(ts);
          return d.getFullYear() * 12 + (d.getMonth() + 1);
        }

        return -1;
      };

      const getRowTs = (row: any) => Date.parse(row?.updatedAt || row?.createdAt || '') || 0;

      const hasMonthlyDeductions = (row: any) => {
        const sum =
          parseNum(row?.simpananPokok) +
          parseNum(row?.simpananWajib) +
          parseNum(row?.simpananSukarela) +
          parseNum(row?.simpananLebaran) +
          parseNum(row?.simpananLainnya) +
          parseNum(row?.cicilanPokok) +
          parseNum(row?.biayaOperasional);
        return sum > 0;
      };

      const pickNewer = (existing: { row: any; period: number; ts: number } | undefined, candidate: { row: any; period: number; ts: number }) => {
        if (!existing) return candidate;
        const isBetterPeriod = candidate.period > existing.period || (existing.period < 0 && candidate.period >= 0);
        const isSamePeriodNewer = candidate.period === existing.period && candidate.ts > existing.ts;
        return (isBetterPeriod || isSamePeriodNewer) ? candidate : existing;
      };

      // latestAny: untuk saldo piutang & saldo akhir bulan (Z:AD)
      const latestAny = new Map<string, { row: any; period: number; ts: number }>();
      // latestWithDeductions: untuk cicilan saat ini (kolom R) agar tidak tertimpa baris template semua 0
      const latestWithDeductions = new Map<string, { row: any; period: number; ts: number }>();

      data.forEach((row: any) => {
        const anggotaId = normalizeId(row?.anggotaId || row?.kodeAnggota || row?.id);
        if (!anggotaId) return;

        const period = getRowPeriod(row);
        const ts = getRowTs(row);
        const candidate = { row, period, ts };

        latestAny.set(anggotaId, pickNewer(latestAny.get(anggotaId), candidate));
        if (hasMonthlyDeductions(row)) {
          latestWithDeductions.set(anggotaId, pickNewer(latestWithDeductions.get(anggotaId), candidate));
        }
      });

      const limitMap = new Map<string, LimitAnggota>();

      latestAny.forEach(({ row }, anggotaId) => {
        // Total Simpanan = sum(Z:AD) = saldo_akhirbulan_pokok + wajib + sukarela + lebaran + lainlain
        const totalSimpanan =
          parseNum(row.saldoAkhirbulanPokok) +
          parseNum(row.saldoAkhirbulanWajib) +
          parseNum(row.saldoAkhirbulanSukarela) +
          parseNum(row.saldoAkhirbulanLebaran) +
          parseNum(row.saldoAkhirbulanLainlain);

        // Saldo Piutang dari kolom J
        const saldoPiutang = parseNum(row.saldoPiutang);

        // Limit Pinjaman = Total Simpanan × 1.3 (sesuai aturan Sikostik28)
        const limitPinjaman = Math.max(0, totalSimpanan * 1.3);
        // Sisa Limit = (Total Simpanan × 1.3) - Saldo Piutang
        const sisaLimit = Math.max(0, limitPinjaman - saldoPiutang);

        // Cicilan Saat Ini dari kolom R (cicilan_pokok) — ambil dari baris yang punya potongan bulanan jika tersedia
        const rowForCicilan = latestWithDeductions.get(anggotaId)?.row ?? row;
        const cicilanPokok = parseNum(rowForCicilan.cicilanPokok);

        limitMap.set(anggotaId, {
          anggotaId,
          nama: row.nama || '',
          nip: row.nip || '',
          totalSimpanan,
          totalPinjamanKumulatif: saldoPiutang,
          saldoPiutang,
          limitPinjaman,
          sisaLimit,
          cicilanPokok,
        });
      });

      return Array.from(limitMap.values());
    } catch (err: any) {
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet]);

  const fetchUsulPinjaman = useCallback(async (): Promise<UsulPinjaman[]> => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheet('usul_pinjaman', SIKOSTIK_SPREADSHEET_ID);
      return data
        .map((row: any) => ({
          id: row.id || row['ID'] || '',
          anggotaId: row.anggotaId || row['anggota_id'] || row['Anggota ID'] || '',
          nama: row.nama || row['Nama'] || '',
          nip: row.nip || row['NIP'] || '',
          jumlahPinjaman: parseNum(row.jumlahPinjaman || row['jumlah_pinjaman'] || row['Jumlah Pinjaman']),
          jangkaWaktu: parseInt(row.jangkaWaktu || row['jangka_waktu'] || row['Jangka Waktu'] || 0),
          cicilanPokok: parseNum(row.cicilanPokok || row['cicilan_pokok'] || row['Cicilan Pokok']),
          tujuanPinjaman: row.tujuanPinjaman || row['tujuan_pinjaman'] || row['Tujuan Pinjaman'] || '',
          tanggalUsul: row.tanggalUsul || row['tanggal_usul'] || row['Tanggal Usul'] || '',
          status: row.status || row['Status'] || 'Proses',
          keterangan: '' // Sheet usul_pinjaman doesn't have keterangan column
        }))
        .filter(item => item.nama && item.nip); // Filter out empty rows
    } catch (err: any) {
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet]);

  const fetchUsulPerubahan = useCallback(async (): Promise<UsulPerubahan[]> => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheet('usul_perubahan', SIKOSTIK_SPREADSHEET_ID);
      return data.map((row: any) => ({
        id: row.id || '',
        anggotaId: row.anggotaId || '',
        nama: row.nama || '',
        nip: row.nip || '',
        jenisPerubahan: row.jenisPerubahan || '',
        nilaiLama: parseNum(row.nilaiLama),
        nilaiBaru: parseNum(row.nilaiBaru),
        alasanPerubahan: row.alasanPerubahan || '',
        tanggalUsul: row.tanggalUsul || '',
        status: row.status || 'Menunggu',
        keterangan: row.keterangan || ''
      }));
    } catch (err: any) {
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet]);

  const appendToSheet = useCallback(async (sheetName: string, values: any[][]) => {
    try {
      console.log(`Appending to sheet ${sheetName}:`, values);
      
      const { data, error } = await supabase.functions.invoke("google-sheets", {
        body: {
          spreadsheetId: SIKOSTIK_SPREADSHEET_ID,
          operation: "append",
          range: sheetName,
          values
        }
      });

      if (error) {
        console.error(`Error response from google-sheets function:`, error);
        throw new Error(error.message || 'Unknown error from google-sheets function');
      }
      
      console.log(`Successfully appended to sheet ${sheetName}:`, data);
      return data;
    } catch (err: any) {
      console.error(`Error appending to ${sheetName}:`, err);
      throw err;
    }
  }, []);

  const submitUsulPinjaman = useCallback(async (data: {
    anggotaId: string;
    nama: string;
    nip: string;
    jumlahPinjaman: number;
    jangkaWaktu: number;
    cicilanPokok: number;
    tujuanPinjaman: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const id = `UP-${Date.now()}`;
      const tanggalUsul = new Date().toISOString().split('T')[0];
      // Sheet usul_pinjaman has 10 columns: id, anggotaId, nama, nip, jumlahPinjaman, jangkaWaktu, cicilanPokok, tujuanPinjaman, tanggalUsul, status
      const values = [[
        String(id),
        String(data.anggotaId),
        String(data.nama),
        String(data.nip),
        String(data.jumlahPinjaman),
        String(data.jangkaWaktu),
        String(data.cicilanPokok),
        String(data.tujuanPinjaman),
        String(tanggalUsul),
        'Proses'
      ]];
      
      console.log('submitUsulPinjaman values:', values[0]);
      console.log('submitUsulPinjaman values count:', values[0].length);
      
      await appendToSheet('usul_pinjaman', values);
      return { success: true, id };
    } catch (err: any) {
      console.error('submitUsulPinjaman error:', err);
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [appendToSheet]);

  const submitUsulPerubahan = useCallback(async (data: {
    anggotaId: string;
    nama: string;
    nip: string;
    jenisPerubahan: string;
    nilaiLama: number;
    nilaiBaru: number;
    alasanPerubahan: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const id = `UB-${Date.now()}`;
      const tanggalUsul = new Date().toISOString().split('T')[0];
      const values = [[
        String(id),
        String(data.anggotaId),
        String(data.nama),
        String(data.nip),
        String(data.jenisPerubahan),
        String(data.nilaiLama),
        String(data.nilaiBaru),
        String(data.alasanPerubahan),
        String(tanggalUsul),
        'Menunggu',
        ''
      ]];
      
      console.log('submitUsulPerubahan values:', values[0]);
      
      await appendToSheet('usul_perubahan', values);
      return { success: true, id };
    } catch (err: any) {
      console.error('submitUsulPerubahan error:', err);
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [appendToSheet]);

  const fetchUsulPengambilan = useCallback(async (): Promise<UsulPengambilan[]> => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSheet('usul_pengambilan', SIKOSTIK_SPREADSHEET_ID);
      console.log('Raw usul_pengambilan data from sheet:', data);
      
      if (data && data.length > 0) {
        console.log('First row object:', data[0]);
        console.log('First row keys:', Object.keys(data[0]));
      }
      
      const mapped = data
        .map((row: any, idx: number) => {
          // Create a normalized version of the row object
          // Google Sheets might use lowercase keys, so try multiple formats
          const normalizedRow: any = {};
          
          // Try to find and map each field from various possible key formats
          for (const [key, value] of Object.entries(row)) {
            const lowerKey = String(key).toLowerCase().trim();
            normalizedRow[lowerKey] = value;
          }
          
          if (idx === 0) {
            console.log('Normalized row 0:', normalizedRow);
          }
          
          // Extract values with multiple fallback attempts
          const getId = () => row.ID || row.id || normalizedRow['id'] || '';
          const getAnggotaId = () => row['Anggota ID'] || row['anggota id'] || row.anggotaId || normalizedRow['anggota id'] || '';
          const getNama = () => row.Nama || row.nama || normalizedRow['nama'] || '';
          const getNip = () => row.NIP || row.nip || normalizedRow['nip'] || '';
          const getJenisPengambilan = () => row['Jenis Pengambilan'] || row['jenis pengambilan'] || row.jenisPengambilan || normalizedRow['jenis pengambilan'] || 'Sukarela';
          
          // Critical: Jumlah field
          const getJumlah = () => {
            const candidates = [
              row.Jumlah,
              row.jumlah,
              row['Jumlah'],
              normalizedRow['jumlah'],
              normalizedRow['jumlah pengambilan']
            ];
            for (const val of candidates) {
              if (val !== undefined && val !== null && val !== '') {
                const parsed = typeof val === 'string' ? parseNum(val) : val;
                if (parsed > 0 || val !== '') {
                  if (idx === 0) console.log('Found Jumlah:', val, '→', parsed);
                  return parsed;
                }
              }
            }
            if (idx === 0) console.log('No Jumlah found in candidates');
            return 0;
          };
          
          // Critical: Alasan field
          const getAlasan = () => {
            const candidates = [
              row.Alasan,
              row.alasan,
              row['Alasan'],
              normalizedRow['alasan'],
              normalizedRow['alasan pengambilan']
            ];
            for (const val of candidates) {
              if (val !== undefined && val !== null && val !== '') {
                if (idx === 0) console.log('Found Alasan:', val);
                return String(val);
              }
            }
            if (idx === 0) console.log('No Alasan found');
            return '';
          };
          
          // Critical: Tanggal Usul field
          const getTanggal = () => {
            const candidates = [
              row['Tanggal Usul'],
              row['tanggal usul'],
              row.tanggalUsul,
              row['Tanggal'],
              normalizedRow['tanggal usul']
            ];
            for (const val of candidates) {
              if (val !== undefined && val !== null && val !== '') {
                if (idx === 0) console.log('Found Tanggal:', val);
                return String(val);
              }
            }
            if (idx === 0) console.log('No Tanggal found');
            return '';
          };
          
          const getStatus = () => row.Status || row.status || normalizedRow['status'] || 'Proses';
          const getKeterangan = () => row.Keterangan || row.keterangan || normalizedRow['keterangan'] || '';
          
          const result = {
            id: getId(),
            anggotaId: getAnggotaId(),
            nama: getNama(),
            nip: getNip(),
            jenisPengambilan: getJenisPengambilan(),
            jumlahPengambilan: getJumlah(),
            alasanPengambilan: getAlasan(),
            tanggalUsul: getTanggal(),
            status: getStatus(),
            keterangan: getKeterangan()
          };
          
          if (idx === 0) {
            console.log('Final mapped result row 0:', result);
          }
          
          return result;
        })
        .filter(item => {
          const valid = item.nama && item.nip;
          return valid;
        });
      
      console.log('Total mapped items:', mapped.length, 'Final data:', mapped);
      return mapped;
    } catch (err: any) {
      console.error('fetchUsulPengambilan error:', err);
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [fetchSheet]);

  const submitUsulPengambilan = useCallback(async (data: {
    anggotaId: string;
    nama: string;
    nip: string;
    jenisPengambilan: 'Wajib' | 'Sukarela' | 'Lebaran' | 'Lainnya';
    jumlahPengambilan: number;
    alasanPengambilan: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const id = `UPG-${Date.now()}`;
      const tanggalUsul = new Date().toISOString().split('T')[0];
      const values = [[
        String(id),
        String(data.anggotaId),
        String(data.nama),
        String(data.nip),
        String(data.jenisPengambilan),
        String(data.jumlahPengambilan),
        String(data.alasanPengambilan),
        String(tanggalUsul),
        'Proses'
      ]];
      
      console.log('submitUsulPengambilan values:', values[0]);
      await appendToSheet('usul_pengambilan', values);
      return { success: true, id };
    } catch (err: any) {
      console.error('submitUsulPengambilan error:', err);
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [appendToSheet]);

  // Update proposal status (Approve/Reject)
  const updateProposalStatus = useCallback(async (
    sheetName: string,
    proposalId: string,
    newStatus: string,
    statusColumnIndex: number = 9 // Default: column J (index 9)
  ): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      // Fetch all data to find the row
      const allData = await fetchSheet(sheetName, SIKOSTIK_SPREADSHEET_ID);
      
      // Find the row with matching id
      const rowIndex = allData.findIndex((row: any) => {
        const rowId = row.id || row.ID || Object.values(row)[0];
        return String(rowId).trim() === String(proposalId).trim();
      });
      
      if (rowIndex === -1) {
        throw new Error(`Proposal with ID ${proposalId} not found`);
      }
      
      // Row number in sheets is rowIndex + 2 (header is row 1, data starts at row 2)
      const sheetRowNumber = rowIndex + 2;
      const columnLetter = String.fromCharCode(65 + statusColumnIndex); // A=65
      const range = `${sheetName}!${columnLetter}${sheetRowNumber}`;
      
      console.log(`Updating ${sheetName} row ${sheetRowNumber} (${range}) with status: ${newStatus}`);
      
      // Update the status
      const { error } = await supabase.functions.invoke("google-sheets", {
        body: {
          spreadsheetId: SIKOSTIK_SPREADSHEET_ID,
          operation: "update",
          range: range,
          values: [[newStatus]]
        }
      });
      
      if (error) {
        throw new Error(error.message || 'Failed to update proposal');
      }
      
      return true;
    } catch (err: any) {
      console.error(`Error updating ${sheetName} status:`, err);
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [fetchSheet]);

  // Specific update functions for each proposal type
  const updateUsulPinjamanStatus = useCallback(async (
    proposalId: string,
    newStatus: 'Disetujui' | 'Ditolak'
  ): Promise<boolean> => {
    return updateProposalStatus('usul_pinjaman', proposalId, newStatus, 9); // Column J
  }, [updateProposalStatus]);

  const updateUsulPerubahanStatus = useCallback(async (
    proposalId: string,
    newStatus: 'Disetujui' | 'Ditolak'
  ): Promise<boolean> => {
    return updateProposalStatus('usul_perubahan', proposalId, newStatus, 9); // Column J
  }, [updateProposalStatus]);

  const updateUsulPengambilanStatus = useCallback(async (
    proposalId: string,
    newStatus: 'Disetujui' | 'Ditolak'
  ): Promise<boolean> => {
    return updateProposalStatus('usul_pengambilan', proposalId, newStatus, 8); // Column I
  }, [updateProposalStatus]);

  return {
    loading,
    error,
    fetchAnggotaMaster,
    fetchRekapDashboard,
    fetchAnnualReportData,
    fetchLatestRekapPerAnggota,
    fetchLimitAnggota,
    fetchUsulPinjaman,
    fetchUsulPerubahan,
    fetchUsulPengambilan,
    submitUsulPinjaman,
    submitUsulPerubahan,
    submitUsulPengambilan,
    updateUsulPinjamanStatus,
    updateUsulPerubahanStatus,
    updateUsulPengambilanStatus,
    userSheetId
  };
  
};
