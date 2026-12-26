import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link as LinkIcon, Search, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Download as DownloadIcon, Pencil, Files, Clock3, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable } from "@/components/DataTable";
import { useDocumentData } from "@/hooks/use-document-data";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { toast } from "@/components/ui/use-toast";
import {
  BAPP_BAST_BAP_SHEET_NAME,
  BAPP_BAST_BAP_SPREADSHEET_ID,
  buildBappBastBapTemplatePlaceholders,
  parseBappBastBapSheetRow,
} from "@/lib/bapp-bast-bap";
import { renderBappBastBapTemplate } from "@/lib/bapp-bast-bap-template";
import { fetchBappBastBapTemplate, invokeSiapMeetingAppsScript } from "@/lib/e-dokumen-sheets";
import type { EDocumentSheetModule } from "@/lib/e-dokumen-sheets";

// Set Indonesian Timezone
const indonesianOptions = {
  timeZone: 'Asia/Jakarta',
  weekday: 'long' as const,
  year: 'numeric' as const,
  month: 'long' as const,
  day: 'numeric' as const,
  hour: '2-digit' as const,
  minute: '2-digit' as const,
  second: '2-digit' as const
};
const BAPP_BAST_BAP_LINK_HEADER = 'Link Google Doc';

interface SiapMeetingDownload {
  id?: string;
  name?: string;
  start?: string;
  number?: string;
  organizer?: string;
  generatedFileUrl?: string;
  generatedAt?: string;
}

interface SiapMeetingListResponse {
  error?: string;
  meetings?: SiapMeetingDownload[];
}

const formatIndonesianDateTime = (value: unknown): string => {
  const rawValue = String(value ?? '').trim();
  const date = new Date(rawValue);
  if (!rawValue || Number.isNaN(date.getTime())) return rawValue || '-';

  const timeParts = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = timeParts.find((part) => part.type === 'hour')?.value ?? '00';
  const minute = timeParts.find((part) => part.type === 'minute')?.value ?? '00';
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);

  return `${hour}:${minute} - ${datePart}`;
};

const formatMeetingDate = (value: unknown): string => {
  const rawValue = String(value ?? '').trim();
  const match = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : rawValue || '-';
};

// Helper function to check if link is valid
const isValidLink = (value: any): boolean => {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && (trimmed.startsWith('http://') || trimmed.startsWith('https://'));
};

// Render function for Link column
const renderLinkColumn = (value: any) => {
  if (!isValidLink(value)) {
    return <span className="text-gray-400 text-sm">Link belum tersedia</span>;
  }
  
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a href={value} target="_blank" rel="noreferrer" className="flex justify-center">
          <LinkIcon className="h-5 w-5 text-primary hover:text-primary/80" />
        </a>
      </TooltipTrigger>
      <TooltipContent>
        <p>Buka dokumen</p>
      </TooltipContent>
    </Tooltip>
  );
};

const DownloadDokumen = () => {
  const [activeTab, setActiveTab] = useState("daftar-hadir");
  const [searchTerm, setSearchTerm] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [downloadingBappId, setDownloadingBappId] = useState<string | null>(null);
  const { user } = useAuth();
  const satkerContext = useSatkerConfigContext();
  const navigate = useNavigate();

  const generateBappDocument = async (row: Record<string, unknown>) => {
    const record = parseBappBastBapSheetRow(row);
    const template = await fetchBappBastBapTemplate();
    if (template.size === 0) {
      throw new Error('Template BAPP/BAST/BAP kosong atau tidak dapat dibaca.');
    }

    const documentBlob = await renderBappBastBapTemplate(
      template,
      buildBappBastBapTemplatePlaceholders(record.form, record.numbers, record.totals),
      record.form,
    );
    const fileName = `BAPP_BAST_BAP_${record.numbers.bapp.replace(/[<>:"/\\|?*]/g, '-')}`;
    return { record, documentBlob, fileName };
  };

  const downloadBappDocument = async (row: Record<string, unknown>) => {
    const rowId = String(row.ID ?? row['Nomor BAPP'] ?? '');
    setDownloadingBappId(rowId);
    try {
      const { record, documentBlob, fileName } = await generateBappDocument(row);
      const objectUrl = URL.createObjectURL(documentBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${fileName}.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      toast({
        title: 'Dokumen berhasil diunduh',
        description: `${record.numbers.bapp} • ${record.numbers.bast} • ${record.numbers.bap}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Dokumen tidak dapat dibuat.';
      console.error('[BAPP/BAST/BAP] Gagal mengunduh dokumen:', error);
      toast({ title: 'Gagal mengunduh dokumen', description: message, variant: 'destructive' });
    } finally {
      setDownloadingBappId(null);
    }
  };

  const openBappGoogleDoc = (row: Record<string, unknown>) => {
    const existingUrl = String(row[BAPP_BAST_BAP_LINK_HEADER] ?? '').trim();
    if (isValidLink(existingUrl)) {
      window.open(existingUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    const status = String(row['Status Generator'] ?? row['Generated'] ?? '').trim();
    const hasError = /^Error:/i.test(status);
    toast({
      title: hasError ? 'Google Doc gagal dibuat' : 'Google Doc sedang diproses',
      description: hasError
        ? status
        : status.toLowerCase() === 'generated'
          ? 'Status Generated sudah tercatat, tetapi tautan AK belum tersedia. Muat ulang daftar atau hubungi admin.'
          : 'Apps Script memeriksa antrean otomatis. Daftar ini diperbarui berkala; coba buka lagi setelah status Generated.',
      ...(hasError ? { variant: 'destructive' as const } : {}),
    });
  };

  // Mapping of document IDs to form URLs and display names
  const documentFormMap = {
    "daftar-hadir": { url: "/e-dokumen/daftar-hadir", name: "Daftar Hadir" },
    "dokumen-pengadaan": { url: "/e-dokumen/dokumen-pengadaan", name: "Dokumen Pengadaan" },
    "kerangka-acuan-kerja": { url: "/e-dokumen/kak", name: "Kerangka Acuan Kerja" },
    "kuitansi-perjalanan-dinas": { url: "/e-dokumen/kuitansi-perjalanan", name: "Kuitansi Perjalanan Dinas" },
    "kuitansi-transport-lokal": { url: "/e-dokumen/kuitansi-transport", name: "Kuitansi Transport Lokal" },
    "lembur-laporan": { url: "/e-dokumen/lembur-laporan", name: "Lembur & Laporan" },
    "spj-honor": { url: "/e-dokumen/spj-honor", name: "SPJ Honor" },
    "SuratKeputusan": { url: "/e-dokumen/surat-keputusan", name: "Surat Keputusan" },
    "surat-pernyataan": { url: "/e-dokumen/surat-pernyataan", name: "Surat Pernyataan" },
    "tanda-terima": { url: "/e-dokumen/tanda-terima", name: "Tanda Terima" },
    "transport-lokal": { url: "/e-dokumen/transport-lokal", name: "Transport Lokal" },
    "uang-harian-transport": { url: "/e-dokumen/uang-harian-transport", name: "Uang Harian dan Transport Lokal" }
  };

  const buildEditAction = (documentId: string, label: string) => ({
    key: "Aksi",
    header: "Aksi",
    render: (_value: unknown, row: Record<string, unknown>) => (
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Edit ${label} ${String(row.Id ?? '')}`}
        title="Edit data"
        onClick={() => {
          const rowNumber = Number(row.__rowNumber);
          const values = row.__rawRow;
          const destination = documentFormMap[documentId as keyof typeof documentFormMap];
          if (!destination || !Number.isInteger(rowNumber) || !Array.isArray(values)) {
            toast({ title: "Tidak dapat membuka data", description: "Nomor baris sumber tidak tersedia.", variant: "destructive" });
            return;
          }
          navigate(destination.url, { state: { documentEdit: { rowNumber, values } } });
        }}
      >
        <Pencil className="h-4 w-4" />
      </Button>
    ),
  });

  // Get sheet IDs from satker config
  const satkerConfig = (satkerContext?.getUserSatkerConfig() || {}) as Record<string, any>;
  const siapMeetingSheetId = satkerContext?.getUserSatkerSheetId('siapmeeting') || '';
  const siapMeetingQuery = useQuery({
    queryKey: ['download-siap-meeting', siapMeetingSheetId, user?.satker, Boolean(user?.sitatanEdgeSessionToken)],
    enabled: activeTab === 'siap-meeting' && Boolean(
      siapMeetingSheetId
      && user?.satker
      && user?.sitatanEdgeSessionToken,
    ),
    queryFn: async () => {
      const satker = user?.satker;
      const sessionToken = user?.sitatanEdgeSessionToken;
      if (!satker || !sessionToken) throw new Error('Sesi Siap Meeting tidak tersedia.');
      const data = await invokeSiapMeetingAppsScript<SiapMeetingListResponse>({
        spreadsheetId: siapMeetingSheetId,
        action: 'list',
        satker,
        sessionToken,
        payload: {},
      });
      if (!data) throw new Error('Apps Script tidak mengembalikan daftar Siap Meeting.');
      if (data.error) throw new Error(data.error);
      if (!Array.isArray(data.meetings)) throw new Error('Daftar Siap Meeting tidak memiliki format yang valid.');
      return data.meetings.filter((meeting) => Boolean(meeting.generatedFileUrl));
    },
    staleTime: 0,
    refetchInterval: activeTab === 'siap-meeting' ? 60_000 : false,
  });

  const sheetIds = {
    daftarhadir_sheet_id: satkerConfig?.daftarhadir_sheet_id || "1STp5KR6OJBGuyvp-ohkrhS_QEoTREaaA59W7AkQ4Nak",
    dokpengadaan_sheet_id: satkerConfig?.dokpengadaan_sheet_id || "1Paf4pvIXyJnCGcl21XunXIGdSafhN-0Apz9aE3bOXhg",
    kak_sheet_id: satkerConfig?.kak_sheet_id || "1B2EBK1JY92us3IycEJNxDla3gxJu_GjeQsz_ef8YJdc",
    kuiperjadin_sheet_id: satkerConfig?.kuiperjadin_sheet_id || "10Rc_YT8xv_gOnuuRWAQyVEkxfgTOWiTH5lQt3guNAa0",
    kuitranport_sheet_id: satkerConfig?.kuitranport_sheet_id || "1K0tEfeN45iwyq8yOqaCyZc1p3CLnAotQ6Iuu5NFilkI",
    lembur_sheet_id: satkerConfig?.lembur_sheet_id || "1gOIlK84nhv9Hwy_3HGyR7JwD-CXEZ-iXaM5imTgtT3o",
    spjhonor_sheet_id: satkerConfig?.spjhonor_sheet_id || "1rsHaC6FPCJd-VHWmV3AGGJTxDSB03xOw8jqFqzBtHXM",
    sk_sheet_id: satkerConfig?.sk_sheet_id || "11gtkh70Qg1ggvDNl1uXtjlh051eJ3KLe4YkCODr6TPo",
    super_sheet_id: satkerConfig?.super_sheet_id || "1rGIK4xt2CiKyfuJaZe0rhyz57j_8iFDlzwRBbXnW4xo",
    tandaterima_sheet_id: satkerConfig?.tandaterima_sheet_id || "1TbViG1lxButPEZ9rgU0aWBXWYN_8fyj3DRUqDyXawx8",
    spjtranslok_sheet_id: satkerConfig?.spjtranslok_sheet_id || "1n6b-fTij3TPpCIQRRbcqRO-CpgvpCIavvDM7Xn3Q5vc",
    uh_sheet_id: satkerConfig?.uh_sheet_id || "1-cJGkEqcBDzQ1n8RgdxByEHRk3ZG9Iax8YDhwi3kPIg"
  };

  // Data for each table with sheet IDs - sorted alphabetically
  const documents = ([{
    id: "bapp-bast-bap",
    title: "BAPP, BAST, dan BAP Pengadaan",
    sheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
    sheetName: BAPP_BAST_BAP_SHEET_NAME,
    module: "bapp",
    searchFields: ["Nomor BAPP", "Nomor BAST", "Nomor BAP", "Paket Pengadaan", "Nama Penyedia", "Dibuat Oleh"],
    columns: [{
      key: "Nomor BAPP",
      header: "Nomor BAPP"
    }, {
      key: "Nomor BAST",
      header: "Nomor BAST"
    }, {
      key: "Nomor BAP",
      header: "Nomor BAP"
    }, {
      key: "Paket Pengadaan",
      header: "Paket Pengadaan"
    }, {
      key: "Nama Penyedia",
      header: "Nama Penyedia"
    }, {
      key: "Waktu Dibuat",
    header: "Waktu Dibuat",
    render: (value) => formatIndonesianDateTime(value),
    }, {
      key: "Dibuat Oleh",
      header: "Dibuat Oleh"
    }, {
      key: "Aksi",
      header: "Aksi",
      render: (_value, row) => (
      <div className="flex items-center justify-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Unduh BAPP, BAST, dan BAP ${row?.['Nomor BAPP'] ?? ''}`}
          title={downloadingBappId === String(row?.ID ?? row?.['Nomor BAPP'] ?? '') ? 'Menyiapkan dokumen' : 'Unduh dokumen'}
          disabled={downloadingBappId !== null}
          onClick={() => void downloadBappDocument(row)}
        >
          <DownloadIcon className="h-4 w-4" />
        </Button>
        {isValidLink(String(row?.[BAPP_BAST_BAP_LINK_HEADER] ?? '')) ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Buka Google Doc BAPP, BAST, dan BAP ${row?.['Nomor BAPP'] ?? ''}`}
            title="Buka Google Doc"
            disabled={downloadingBappId !== null}
            onClick={() => void openBappGoogleDoc(row)}
          >
            <LinkIcon className="h-4 w-4" />
          </Button>
        ) : (
          <span className="whitespace-nowrap px-2 text-xs text-muted-foreground">
            Link belum tersedia
          </span>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Edit BAPP, BAST, dan BAP ${row?.['Nomor BAPP'] ?? ''}`}
          title="Edit data"
          disabled={downloadingBappId !== null}
          onClick={() => navigate('/e-dokumen/bapp-bast-bap', { state: { bappBastBapRow: row } })}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
      )
    }]
  }, {
    id: "daftar-hadir",
    title: "Daftar Hadir",
    sheetId: sheetIds.daftarhadir_sheet_id,
    sheetName: "DaftarHadir",
    module: "daftarhadir",
    searchFields: ["Jenis", "Nama Kegiatan", "Pembuat Daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Jenis",
      header: "Jenis"
    }, {
      key: "Nama Kegiatan",
      header: "Nama Kegiatan"
    }, {
      key: "Pembuat Daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }, buildEditAction("daftar-hadir", "Daftar Hadir")]
  }, {
    id: "dokumen-pengadaan",
    title: "Dokumen Pengadaan",
    sheetId: sheetIds.dokpengadaan_sheet_id,
    sheetName: "OlahDokumenPengadaan",
    module: "dokpengadaan",
    searchFields: ["Nama Paket Pengadaan", "Kode Kegiatan", "Penyedia Barang/Jasa"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Nama Paket Pengadaan",
      header: "Nama Paket Pengadaan"
    }, {
      key: "Kode Kegiatan",
      header: "Kode Kegiatan"
    }, {
      key: "Penyedia Barang/Jasa",
      header: "Penyedia Barang/Jasa"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }, buildEditAction("kerangka-acuan-kerja", "KAK")]
  }, {
    id: "kerangka-acuan-kerja",
    title: "Kerangka Acuan Kerja",
    sheetId: sheetIds.kak_sheet_id,
    sheetName: "KerangkaAcuanKerja",
    module: "kak",
    searchFields: ["Jenis Kerangka Acuan Kerja", "Nama Kegiatan-1", "Nama Pembuat Daftar"],
    columns: [{
      key: "Id",
      header: "Id"
    }, {
      key: "Jenis Kerangka Acuan Kerja",
      header: "Jenis Kerangka Acuan Kerja"
    }, {
      key: "Nama Kegiatan-1",
      header: "Nama Kegiatan"
    }, {
      key: "Nama Pembuat Daftar",
      header: "Nama Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }, buildEditAction("kuitansi-perjalanan-dinas", "Kuitansi Perjalanan Dinas")]
  }, {
    id: "kuitansi-perjalanan-dinas",
    title: "Kuitansi Perjalanan Dinas",
    sheetId: sheetIds.kuiperjadin_sheet_id,
    sheetName: "KuitansiPerjalananDinas",
    module: "kuiperjadin",
    searchFields: ["Pelaksana Perjalanan Dinas", "Tujuan Pelaksanaan Perjalanan Dinas", "Jenis Perjalanan Dinas", "Pembuat Daftar", "Username Pembuat"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Jenis Perjalanan Dinas",
      header: "Jenis Perjalanan Dinas"
    }, {
      key: "Nomor Surat Tugas",
      header: "Nomor Surat Tugas"
    }, {
      key: "Tujuan Pelaksanaan Perjalanan Dinas",
      header: "Tujuan Pelaksanaan Perjalanan Dinas"
    }, {
      key: "Pelaksana Perjalanan Dinas",
      header: "Pelaksana Perjalanan Dinas"
    }, {
      key: "Pembuat Daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }, buildEditAction("kuitansi-transport-lokal", "Kuitansi Transport Lokal")]
  }, {
    id: "kuitansi-transport-lokal",
    title: "Kuitansi Transport Lokal",
    sheetId: sheetIds.kuitranport_sheet_id,
    sheetName: "KuitansiTransportLokal",
    module: "kuitranport",
    searchFields: ["Tujuan", "Pembuat daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Tujuan",
      header: "Tujuan Kegiatan"
    },{
      key: "Tanggal Pengajuan",
      header: "Tanggal Pengajuan",
      render: (value) => {
        // Handle jika value adalah string Date(...)
        if (typeof value === 'string' && value.startsWith('Date(')) {
          // Ekstrak parameter dari Date(2025,7,21)
          const match = value.match(/Date\((\d+),(\d+),(\d+)\)/);
          if (match) {
            const year = parseInt(match[1]);
            const month = parseInt(match[2]); // 0-based (0=Januari, 1=Februari, ...)
            const day = parseInt(match[3]);
            
            // Array nama bulan dalam Bahasa Indonesia
            const monthNames = [
              'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
              'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
            ];
            
            return `${day} ${monthNames[month]} ${year}`;
          }
        }
        
        // Fallback untuk format lain atau nilai null
        return value || '-';
      }
    }, {
      key: "Pembuat daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "lembur-laporan",
    title: "Lembur & Laporan",
    sheetId: sheetIds.lembur_sheet_id,
    sheetName: "Lembur",
    module: "lembur",
    searchFields: ["Kegiatan", "Pembuat daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Kegiatan",
      header: "Kegiatan"
    }, {
      key: "Tanggal Surat Tugas Lembur",
      header: "Tanggal Surat Tugas Lembur",
      render: (value) => {
        // Handle jika value adalah string Date(...)
        if (typeof value === 'string' && value.startsWith('Date(')) {
          // Ekstrak parameter dari Date(2025,7,21)
          const match = value.match(/Date\((\d+),(\d+),(\d+)\)/);
          if (match) {
            const year = parseInt(match[1]);
            const month = parseInt(match[2]); // 0-based (0=Januari, 1=Februari, ...)
            const day = parseInt(match[3]);
            
            // Array nama bulan dalam Bahasa Indonesia
            const monthNames = [
              'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
              'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
            ];
            
            return `${day} ${monthNames[month]} ${year}`;
          }
        }
        
        // Fallback untuk format lain atau nilai null
        return value || '-';
      }
    }, {
      key: "Pembuat daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "spj-honor",
    title: "SPJ Honor",
    sheetId: sheetIds.spjhonor_sheet_id,
    sheetName: "SPJHonor",
    module: "spjhonor",
    searchFields: ["Nama Kegiatan", "Jenis", "Detil", "Pembuat Daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Nama Kegiatan",
      header: "Nama Kegiatan"
    }, {
      key: "Jenis",
      header: "Jenis"
    }, {
      key: "Detil",
      header: "Detil"
    }, {
      key: "Pembuat Daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "SuratKeputusan", 
    title: "Surat Keputusan",
    sheetId: sheetIds.sk_sheet_id,
    sheetName: "SuratKeputusan",
    module: "sk",
    searchFields: ["no_sk", "tentang", "Pembuat daftar"],
    columns: [{
      key: "Id",
      header: "Id"
    }, {
      key: "no_sk",
      header: "Nomor SK"
    }, {
      key: "tentang",
      header: "Tentang"
    }, {
      key: "Pembuat daftar",
      header: "Pembuat daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "surat-pernyataan",
    title: "Surat Pernyataan",
    sheetId: sheetIds.super_sheet_id,
    sheetName: "SuratPernyataan",
    module: "super",
    searchFields: ["Jenis Surat Pernyataan", "kegiatan", "Organik", "Mitra Statistik", "Pembuat daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Jenis Surat Pernyataan",
      header: "Jenis Surat Pernyataan"
    }, {
      key: "kegiatan",
      header: "Kegiatan"
    }, {
      key: "Organik",
      header: "Nama Organik"
    },  {
      key: "Mitra Statistik",
      header: "Mitra Statistik"
    }, {
      key: "Pembuat daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "tanda-terima",
    title: "Tanda Terima",
    sheetId: sheetIds.tandaterima_sheet_id,
    sheetName: "TandaTerima",
    module: "tandaterima",
    searchFields: ["Nama Kegiatan", "Detail Kegiatan", "Pembuat Daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Nama Kegiatan",
      header: "Nama Kegiatan"
    }, {
      key: "Detail Kegiatan",
      header: "Detail Kegiatan"
    }, {
      key: "Pembuat Daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "transport-lokal",
    title: "Transport Lokal",
    sheetId: sheetIds.spjtranslok_sheet_id,
    sheetName: "TransportLokal",
    module: "spjtranslok",
    searchFields: ["Nama Kegiatan", "Detil", "Pembuat Daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Nama Kegiatan",
      header: "Nama Kegiatan"
    }, {
      key: "Detil",
      header: "Detil"
    }, {
      key: "Pembuat Daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }, {
    id: "uang-harian-transport",
    title: "Uang Harian dan Transport Lokal",
    sheetId: sheetIds.uh_sheet_id,
    sheetName: "UangHarianTransport",
    module: "uh",
    searchFields: ["Nama Kegiatan", "Detil", "Jenis", "Pembuat Daftar"],
    columns: [{
      key: "Id",
      header: "ID"
    }, {
      key: "Nama Kegiatan",
      header: "Nama Kegiatan"
    }, {
      key: "Detil",
      header: "Detil"
    }, {
      key: "Jenis",
      header: "Jenis"
    }, {
      key: "Pembuat Daftar",
      header: "Pembuat Daftar"
    }, {
      key: "Link",
      header: "Link",
      render: renderLinkColumn
    }]
  }] satisfies Array<{ module: EDocumentSheetModule } & Record<string, unknown>>)
    .sort((a, b) => a.title.localeCompare(b.title));

  // No action column: use documents as defined (keep Link column from original definitions)
  const documentsNoActions = documents.map(doc => ({
    ...doc,
    columns: doc.columns // keep original columns, without 'Aksi'
  }));

  // Get the active document
  const activeDocument = documentsNoActions.find(doc => doc.id === activeTab) || documentsNoActions[0];

  // Fetch data for the active document
  const {
    data,
    isLoading,
    isError
  } = useDocumentData({
    sheetId: activeDocument.sheetId,
    sheetName: activeDocument.sheetName,
    module: activeDocument.module,
    refetchInterval: activeDocument.id === 'bapp-bast-bap' ? 60000 : false,
  });

  // Filter data based on search term and sort by latest (descending)
  const filteredData = useMemo(() => {
    let filtered = data;
    
    if (!filtered) return [];
    
    // Apply search filter
    if (searchTerm) {
      const lowercasedSearch = searchTerm.toLowerCase();
      filtered = filtered.filter(item => 
        activeDocument.searchFields.some(field => {
          const value = item[field];
          return value && String(value).toLowerCase().includes(lowercasedSearch);
        })
      );
    }

    if (activeDocument.id === 'bapp-bast-bap') {
      return [...filtered].sort((a, b) =>
        String(b['Waktu Dibuat'] ?? '').localeCompare(String(a['Waktu Dibuat'] ?? '')),
      );
    }

    // Sort by ID descending (latest first)
    // Extract YYYYMM and sequence from formatted IDs (e.g., pbj-2601001 -> YYYYMM: 2601, SEQ: 001)
    return filtered.sort((a, b) => {
      const extractSortKey = (id: string) => {
        if (!id) return { yyyymm: 0, seq: 0 };
        
        // Split by dash and get the numeric part
        const parts = id.split('-');
        const numericPart = parts[1] || '';
        
        if (!numericPart || numericPart.length < 4) {
          return { yyyymm: 0, seq: 0 };
        }
        
        // Extract YYYYMM (first 4 digits) and sequence (remaining digits)
        const yyyymm = parseInt(numericPart.substring(0, 4)) || 0;
        const seq = parseInt(numericPart.substring(4)) || 0;
        
        return { yyyymm, seq };
      };
      
      const aKey = extractSortKey(a.Id);
      const bKey = extractSortKey(b.Id);
      
      // Sort by YYYYMM descending first (newer dates first)
      if (bKey.yyyymm !== aKey.yyyymm) {
        return bKey.yyyymm - aKey.yyyymm;
      }
      
      // Then sort by sequence descending (higher sequence first)
      return bKey.seq - aKey.seq;
    });
  }, [data, searchTerm, activeDocument.id, activeDocument.searchFields]);

  const filteredMeetingData = useMemo(() => {
    const meetings = siapMeetingQuery.data || [];
    const lowercasedSearch = searchTerm.toLowerCase();
    return meetings
      .filter((meeting) => !searchTerm || [
        meeting.name,
        meeting.start,
        meeting.organizer,
        meeting.number,
      ].some((value) => value && value.toLowerCase().includes(lowercasedSearch)))
      .sort((a, b) => String(b.generatedAt || '').localeCompare(String(a.generatedAt || '')))
      .map((meeting) => ({
        'Nama Kegiatan': meeting.name || '-',
        'Tanggal Pelaksanaan': formatMeetingDate(meeting.start),
        'Pembuat Daftar': meeting.organizer || '-',
        'Nomor Surat Tugas': meeting.number || '-',
        'Waktu Dibuat': formatIndonesianDateTime(meeting.generatedAt),
        Link: meeting.generatedFileUrl || '',
      }));
  }, [searchTerm, siapMeetingQuery.data]);

  const currentFilteredData = activeTab === 'siap-meeting' ? filteredMeetingData : filteredData;

  // Pagination logic
  const paginatedData = useMemo(() => {
    if (!currentFilteredData) return [];
    
    if (pageSize === 0) return currentFilteredData; // Show all data
    
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return currentFilteredData.slice(startIndex, endIndex);
  }, [currentFilteredData, currentPage, pageSize]);

  const totalPages = Math.ceil((currentFilteredData?.length || 0) / (pageSize || 1));
  const totalItems = currentFilteredData?.length || 0;
  const isActiveTabLoading = activeTab === 'siap-meeting' ? siapMeetingQuery.isLoading : isLoading;

  // Reset pagination when data changes
  const handleTabChange = (value) => {
    setSearchTerm("");
    setCurrentPage(1);
    setActiveTab(value);
  };

  const handlePageSizeChange = (value) => {
    setPageSize(parseInt(value));
    setCurrentPage(1);
  };

  // Pagination handlers
  const goToFirstPage = () => setCurrentPage(1);
  const goToPreviousPage = () => setCurrentPage(prev => Math.max(prev - 1, 1));
  const goToNextPage = () => setCurrentPage(prev => Math.min(prev + 1, totalPages));
  const goToLastPage = () => setCurrentPage(totalPages);
  const downloadTabs = [
    ...documentsNoActions.map(({ id, title }) => ({ id, title })),
    { id: 'siap-meeting', title: 'Siap Meeting' },
  ].sort((a, b) => a.title.localeCompare(b.title, 'id', { sensitivity: 'base' }));

  return (
    <div className="space-y-6 pb-12">
      <header className="dashboard-futuristic-card relative w-full rounded-2xl border p-5 shadow-lg sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="dashboard-futuristic-heading-icon h-12 w-12">
              <DownloadIcon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Pusat e-Dokumen
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Unduh <span className="text-primary">e-Dokumen</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Temukan arsip dokumen yang sudah dibuat, lalu buka atau unduh kembali dengan mudah.
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:w-auto">
            <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <span className="dashboard-futuristic-feature-icon h-10 w-10">
                <Files className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xl font-bold leading-none text-foreground">
                  {documentsNoActions.length + 1}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">jenis dokumen</span>
              </span>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 px-4 py-3">
              <span className="dashboard-futuristic-feature-icon h-10 w-10">
                <Clock3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-foreground">Waktu server</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {new Date().toLocaleString('id-ID', indonesianOptions)}
                </span>
              </span>
            </div>
          </div>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Arsip digital</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">Dokumen siap diunduh</h2>
          </div>
          <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-muted-foreground" aria-live="polite">
            {isActiveTabLoading ? 'Memuat dokumen...' : `${totalItems} dokumen ditemukan`}
          </span>
        </div>

        <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-center gap-1.5 rounded-2xl border border-primary/15 bg-muted/50 p-2 shadow-inner">
          {downloadTabs.map(doc => (
            <TabsTrigger 
              key={doc.id} 
              value={doc.id} 
              className="min-w-0 max-w-56 whitespace-normal rounded-lg border border-transparent px-3 py-2 text-center text-xs font-medium leading-tight transition-all hover:border-primary/20 hover:bg-primary/5 data-[state=active]:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-sm sm:text-sm"
            >
              {doc.title}
            </TabsTrigger>
          ))}
        </TabsList>
        
        {documentsNoActions.map(doc => (
          <TabsContent key={doc.id} value={doc.id} className="mt-0 space-y-4">
            {/* Search and Page Size Controls */}
            <div className="dashboard-futuristic-card flex flex-col gap-4 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder={`Cari ${doc.title.toLowerCase()}...`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-sm text-muted-foreground whitespace-nowrap">Tampilkan:</span>
                <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 baris</SelectItem>
                    <SelectItem value="20">20 baris</SelectItem>
                    <SelectItem value="50">50 baris</SelectItem>
                    <SelectItem value="100">100 baris</SelectItem>
                    <SelectItem value="0">Semua</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Data Table */}
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : isError ? (
              <div className="text-center p-8">
                <p className="text-destructive">Gagal memuat data. Silakan coba lagi.</p>
              </div>
            ) : (
              <>
                <DataTable 
                  title={doc.title} 
                  columns={doc.id === 'bapp-bast-bap'
                    ? doc.columns
                    : doc.columns.filter((column: any) =>
                        column.key !== 'Aksi'
                        || doc.id === 'kuitansi-transport-lokal')}
                  data={paginatedData || []}
                />
                
                {/* Pagination Controls */}
                {pageSize > 0 && totalItems > 0 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t">
                    <div className="text-sm text-muted-foreground">
                      Menampilkan {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalItems)} dari {totalItems} data
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={goToFirstPage}
                        disabled={currentPage === 1}
                        className="flex items-center gap-1"
                      >
                        <ChevronsLeft className="h-4 w-4" />
                        Awal
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={goToPreviousPage}
                        disabled={currentPage === 1}
                        className="flex items-center gap-1"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Sebelumnya
                      </Button>
                      
                      <span className="text-sm text-muted-foreground mx-2">
                        Halaman {currentPage} dari {totalPages}
                      </span>
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={goToNextPage}
                        disabled={currentPage === totalPages}
                        className="flex items-center gap-1"
                      >
                        Selanjutnya
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={goToLastPage}
                        disabled={currentPage === totalPages}
                        className="flex items-center gap-1"
                      >
                        Akhir
                        <ChevronsRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </TabsContent>
        ))}

        <TabsContent value="siap-meeting" className="mt-0 space-y-4">
          <div className="dashboard-futuristic-card flex flex-col gap-4 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Cari Siap Meeting..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-sm text-muted-foreground whitespace-nowrap">Tampilkan:</span>
              <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 baris</SelectItem>
                  <SelectItem value="20">20 baris</SelectItem>
                  <SelectItem value="50">50 baris</SelectItem>
                  <SelectItem value="100">100 baris</SelectItem>
                  <SelectItem value="0">Semua</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {!siapMeetingSheetId ? (
            <div className="text-center p-8">
              <p className="text-destructive">Database Siap Meeting belum dikonfigurasi untuk satker ini.</p>
            </div>
          ) : !user?.sitatanEdgeSessionToken ? (
            <div className="text-center p-8">
              <p className="text-destructive">
                {user?.sitatanEdgeSessionPending
                  ? 'Sedang menyiapkan sesi Siap Meeting...'
                  : user?.sitatanEdgeSessionError
                    ? `${user.sitatanEdgeSessionError} Silakan keluar lalu masuk kembali.`
                    : 'Sesi Siap Meeting tidak tersedia. Silakan keluar lalu masuk kembali.'}
              </p>
            </div>
          ) : siapMeetingQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : siapMeetingQuery.isError ? (
            <div className="text-center p-8">
              <p className="text-destructive">Gagal memuat data Siap Meeting. Silakan coba lagi.</p>
            </div>
          ) : (
            <>
              <DataTable
                title="Siap Meeting"
                columns={[{
                  key: 'Nama Kegiatan',
                  header: 'Nama Kegiatan',
                }, {
                  key: 'Tanggal Pelaksanaan',
                  header: 'Tanggal Pelaksanaan',
                }, {
                  key: 'Pembuat Daftar',
                  header: 'Pembuat Daftar',
                }, {
                  key: 'Nomor Surat Tugas',
                  header: 'Nomor Surat Tugas',
                }, {
                  key: 'Waktu Dibuat',
                  header: 'Waktu Dibuat',
                }, {
                  key: 'Link',
                  header: 'Link',
                  render: renderLinkColumn,
                }]}
                data={paginatedData}
              />
              {pageSize > 0 && totalItems > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t">
                  <div className="text-sm text-muted-foreground">
                    Menampilkan {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalItems)} dari {totalItems} data
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={goToFirstPage} disabled={currentPage === 1}>
                      <ChevronsLeft className="h-4 w-4" />Awal
                    </Button>
                    <Button variant="outline" size="sm" onClick={goToPreviousPage} disabled={currentPage === 1}>
                      <ChevronLeft className="h-4 w-4" />Sebelumnya
                    </Button>
                    <span className="text-sm text-muted-foreground mx-2">
                      Halaman {currentPage} dari {totalPages}
                    </span>
                    <Button variant="outline" size="sm" onClick={goToNextPage} disabled={currentPage === totalPages}>
                      Selanjutnya<ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={goToLastPage} disabled={currentPage === totalPages}>
                      Akhir<ChevronsRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default DownloadDokumen;