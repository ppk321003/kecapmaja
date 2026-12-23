import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, FileText, Layers3, Loader2, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { Layout } from "@/components/Layout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { useMasterOrganikProfile } from "@/hooks/use-master-organik-profile";
import { useToast } from "@/hooks/use-toast";
import { readSheetValues } from "@/lib/sheets-read";
import { invokeSiapMeetingAppsScript } from "@/lib/e-dokumen-sheets";
import { matchesAccountIdentity, normalizeIdentity } from "@/lib/master-organik";
import { BAPP_BAST_BAP_SHEET_NAME, BAPP_BAST_BAP_SPREADSHEET_ID } from "@/lib/bapp-bast-bap";
import { parseSitatanRows, SITATAN_TEMPLATE_TYPES } from "@/lib/sitatan";
import { downloadSitatanTemplate } from "@/lib/sitatan-template-download";
import type { SitatanRecord } from "@/lib/sitatan";
import { parseSKGeneratorRows, SK_SHEET_NAME, SK_SPREADSHEET_ID } from "@/lib/sitatan-sk";
import type { SKGeneratorRecord } from "@/lib/sitatan-sk";
import type { EDocumentSheetModule } from "@/lib/e-dokumen-sheets";

interface DocumentEntry {
  id: string;
  title: string;
  source: string;
  status: string;
  date: string;
  dateTimestamp: number;
  footer?: string;
  href: string;
  externalUrl?: string;
  sitatanRecord?: SitatanRecord;
  sitatanSKDownloadUrl?: string;
}

interface DocumentSource {
  id: string;
  title: string;
  sheetId: string;
  sheetName: string;
  module?: EDocumentSheetModule;
  creatorHeaders: string[];
  titleHeaders: string[];
  dateHeaders: string[];
  linkHeaders: string[];
  dateColumnIndex?: number;
}

interface SourceResult {
  source: DocumentSource;
  documents: DocumentEntry[];
  hasCreatorHeader: boolean;
}

interface SiapMeeting {
  id?: string;
  name?: string;
  start?: string;
  number?: string;
  organizer?: string;
  generatedFileUrl?: string;
  generatedAt?: string;
}

const CREATOR_HEADERS = [
  "Dibuat Oleh",
  "Nama Pembuat Daftar",
  "Pembuat Daftar",
  "Pembuat daftar",
  "Username Pembuat",
  "Dicatat Oleh",
  "Dibuat_Oleh",
  "Dicatat_Oleh",
];

const TITLE_HEADERS = [
  "Paket Pengadaan",
  "Nama Paket Pengadaan",
  "Nama Kegiatan",
  "Nama Kegiatan-1",
  "Kegiatan",
  "Jenis Kerangka Acuan Kerja",
  "Jenis Surat Pernyataan",
  "no_sk",
  "Tentang",
  "Tujuan",
  "Nomor BAPP",
  "Nomor BAST",
  "Nomor BAP",
  "Id",
];

const LINK_HEADERS = ["Link Google Doc", "Link", "Link Dokumen", "URL"];
const INDONESIAN_MONTHS = [
  "januari", "februari", "maret", "april", "mei", "juni",
  "juli", "agustus", "september", "oktober", "november", "desember",
];

function normalizedHeader(value: unknown): string {
  return normalizeIdentity(value).replace(/[\s_-]+/g, "");
}

function parseDocumentDate(value: string): Date | null {
  const dateValue = value.trim();
  if (!dateValue) return null;

  const gvizDate = dateValue.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})/);
  if (gvizDate) {
    return new Date(Number(gvizDate[1]), Number(gvizDate[2]), Number(gvizDate[3]));
  }

  if (/^\d{4}-\d{1,2}-\d{1,2}T/.test(dateValue)) {
    const parsedDateTime = new Date(dateValue);
    if (!Number.isNaN(parsedDateTime.getTime())) return parsedDateTime;
  }

  const isoDate = dateValue.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoDate) {
    return new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  }

  const numericDate = dateValue.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (numericDate) {
    return new Date(Number(numericDate[3]), Number(numericDate[2]) - 1, Number(numericDate[1]));
  }

  const indonesianDate = dateValue.toLocaleLowerCase("id").match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (indonesianDate) {
    const monthIndex = INDONESIAN_MONTHS.indexOf(indonesianDate[2]);
    if (monthIndex >= 0) {
      return new Date(Number(indonesianDate[3]), monthIndex, Number(indonesianDate[1]));
    }
  }

  const sheetSerial = Number(dateValue);
  if (/^\d{4,5}(?:\.\d+)?$/.test(dateValue) && sheetSerial >= 20000 && sheetSerial <= 100000) {
    return new Date(1899, 11, 30 + Math.floor(sheetSerial));
  }

  const parsedDate = new Date(dateValue);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function formatDocumentDate(value: string): { label: string; timestamp: number } {
  const parsedDate = parseDocumentDate(value);
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    return { label: value, timestamp: 0 };
  }
  return {
    label: format(parsedDate, "d MMMM yyyy", { locale: id }),
    timestamp: parsedDate.getTime(),
  };
}

function googleDocsDocxUrl(documentUrl: string): string {
  const documentId = documentUrl.match(/docs\.google\.com\/document\/d\/([^/?#]+)/i)?.[1];
  return documentId ? `https://docs.google.com/document/d/${documentId}/export?format=docx` : documentUrl;
}

function getHeaderValue(
  row: Record<string, unknown>,
  candidates: string[],
): string {
  const keys = new Map(
    Object.keys(row).map((key) => [normalizedHeader(key), key]),
  );
  for (const candidate of candidates) {
    const key = keys.get(normalizedHeader(candidate));
    const value = key ? String(row[key] ?? "").trim() : "";
    if (value) return value;
  }
  return "";
}

function matchesCreator(value: string, username: string, fullName: string): boolean {
  return matchesAccountIdentity(value, username)
    || (Boolean(fullName)
      && normalizeIdentity(value).replace(/\s+/g, " ") === normalizeIdentity(fullName).replace(/\s+/g, " "));
}

function isSoftDeleted(row: Record<string, unknown>): boolean {
  const marker = getHeaderValue(row, ["Soft Delete", "Is Deleted", "Deleted", "Dihapus", "Dihapus Pada"]);
  const status = normalizeIdentity(getHeaderValue(row, ["Status"]));
  return /^(true|1|yes|ya|deleted|dihapus)$/.test(normalizeIdentity(marker))
    || status.includes("deleted")
    || status.includes("dihapus");
}

function mapSheetRowsToDocuments(
  values: string[][],
  source: DocumentSource,
  username: string,
  fullName: string,
): SourceResult {
  const headers = values[0] ?? [];
  const creatorHeaderSet = new Set(source.creatorHeaders.map(normalizedHeader));
  const creatorHeaders = headers.filter((header) => creatorHeaderSet.has(normalizedHeader(header)));
  if (creatorHeaders.length === 0) {
    return { source, documents: [], hasCreatorHeader: false };
  }

  const documents = values.slice(1).flatMap((rawRow, index) => {
    const row = Object.fromEntries(headers.map((header, columnIndex) => [
      header,
      rawRow[columnIndex] ?? "",
    ]));
    if (isSoftDeleted(row)) return [];
    const belongsToUser = creatorHeaders.some((header) => {
      const creator = String(row[header] ?? "").trim();
      return Boolean(creator) && matchesCreator(creator, username, fullName);
    });
    if (!belongsToUser) return [];

    const id = getHeaderValue(row, ["Id", "ID", "Nomor BAPP", "Nomor"])
      || `${source.id}-${index + 2}`;
    const title = getHeaderValue(row, source.titleHeaders) || `${source.title} ${id}`;
    const dateValue = getHeaderValue(row, source.dateHeaders)
      || (source.dateColumnIndex === undefined ? "" : String(rawRow[source.dateColumnIndex] ?? "").trim());
    const { label: date, timestamp: dateTimestamp } = formatDocumentDate(dateValue);
    const externalUrl = getHeaderValue(row, source.linkHeaders);

    return [{
      id,
      title,
      source: source.title,
      status: getHeaderValue(row, ["Status"]) || "Tersimpan",
      date,
      dateTimestamp,
      href: "/e-dokumen/download",
      ...(externalUrl.startsWith("http") ? { externalUrl } : {}),
    }];
  });

  return { source, documents, hasCreatorHeader: true };
}

function buildDocumentSources(
  satkerContext: ReturnType<typeof useSatkerConfigContext>,
  satker: string | undefined,
): DocumentSource[] {
  const configuredOr3210Fallback = (
    module: Parameters<NonNullable<typeof satkerContext>["getUserSatkerSheetId"]>[0],
    fallback: string,
  ) => satkerContext?.getUserSatkerSheetId(module)
    || (satker === "3210" ? fallback : "");

  return [
    {
      id: "bapp-bast-bap",
      title: "BAPP, BAST, dan BAP Pengadaan",
      sheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
      sheetName: BAPP_BAST_BAP_SHEET_NAME,
      module: "bapp",
      creatorHeaders: ["Dibuat Oleh"],
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Waktu Dibuat"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "daftar-hadir",
      title: "Daftar Hadir",
      sheetId: configuredOr3210Fallback("daftarhadir", "11a8c8cBJrgqS4ZKKvClvq_6DYsFI8R22Aka1NTxYkF0"),
      sheetName: "DaftarHadir",
      module: "daftarhadir",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Mulai"],
      linkHeaders: LINK_HEADERS,
      dateColumnIndex: 11,
    },
    {
      id: "dokumen-pengadaan",
      title: "Dokumen Pengadaan",
      sheetId: configuredOr3210Fallback("dokpengadaan", "1Paf4pvIXyJnCGcl21XunXIGdSafhN-0Apz9aE3bOXhg"),
      sheetName: "OlahDokumenPengadaan",
      module: "dokpengadaan",
      creatorHeaders: ["PPK", "PBJ"],
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Mulai Pelaksanaan"],
      linkHeaders: LINK_HEADERS,
      dateColumnIndex: 5,
    },
    {
      id: "kak",
      title: "Kerangka Acuan Kerja",
      sheetId: configuredOr3210Fallback("kak", "1B2EBK1JY92us3IycEJNxDla3gxJu_GjeQsz_ef8YJdc"),
      sheetName: "KerangkaAcuanKerja",
      module: "kak",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Pengajuan KAK"],
      linkHeaders: LINK_HEADERS,
      dateColumnIndex: 11,
    },
    {
      id: "kuitansi-perjalanan-dinas",
      title: "Kuitansi Perjalanan Dinas",
      sheetId: configuredOr3210Fallback("kuiperjadin", "10Rc_YT8xv_gOnuuRWAQyVEkxfgTOWiTH5lQt3guNAa0"),
      sheetName: "KuitansiPerjalananDinas",
      module: "kuiperjadin",
      creatorHeaders: ["Pelaksana Perjalanan Dinas", ...CREATOR_HEADERS],
      titleHeaders: ["Tujuan Pelaksanaan Perjalanan Dinas", ...TITLE_HEADERS],
      dateHeaders: ["Tanggal Berangkat"],
      linkHeaders: LINK_HEADERS,
      dateColumnIndex: 8,
    },
    {
      id: "kuitansi-transport-lokal",
      title: "Kuitansi Transport Lokal",
      sheetId: configuredOr3210Fallback("kuitranport", "1K0tEfeN45iwyq8yOqaCyZc1p3CLnAotQ6Iuu5NFilkI"),
      sheetName: "KuitansiTransportLokal",
      module: "kuitranport",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Pengajuan"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "lembur-laporan",
      title: "Lembur & Laporan",
      sheetId: configuredOr3210Fallback("lembur", "1gOIlK84nhv9Hwy_3HGyR7JwD-CXEZ-iXaM5imTgtT3o"),
      sheetName: "Lembur",
      module: "lembur",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Pelaksanaan"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "spj-honor",
      title: "SPJ Honor",
      sheetId: configuredOr3210Fallback("spjhonor", "1rsHaC6FPCJd-VHWmV3AGGJTxDSB03xOw8jqFqzBtHXM"),
      sheetName: "SPJHonor",
      module: "spjhonor",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal (SPJ)", "Tanggal SPJ"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "surat-keputusan",
      title: "Surat Keputusan",
      sheetId: configuredOr3210Fallback("sk", "11gtkh70Qg1ggvDNl1uXtjlh051eJ3KLe4YkCODr6TPo"),
      sheetName: "SuratKeputusan",
      module: "sk",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Surat Keputusan", "Tanggal SK"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "surat-pernyataan",
      title: "Surat Pernyataan",
      sheetId: configuredOr3210Fallback("super", "1rGIK4xt2CiKyfuJaZe0rhyz57j_8iFDlzwRBbXnW4xo"),
      sheetName: "SuratPernyataan",
      module: "super",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Surat Pernyataan", "tanggal"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "tanda-terima",
      title: "Tanda Terima",
      sheetId: configuredOr3210Fallback("tandaterima", "1TbViG1lxButPEZ9rgU0aWBXWYN_8fyj3DRUqDyXawx8"),
      sheetName: "TandaTerima",
      module: "tandaterima",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal Pembuatan Daftar"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "transport-lokal",
      title: "Transport Lokal",
      sheetId: configuredOr3210Fallback("spjtranslok", "1n6b-fTij3TPpCIQRRbcqRO-CpgvpCIavvDM7Xn3Q5vc"),
      sheetName: "TransportLokal",
      module: "spjtranslok",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal SPJ", "Tanggal"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "uang-harian-transport",
      title: "Uang Harian dan Transport Lokal",
      sheetId: configuredOr3210Fallback("uh", "1-cJGkEqcBDzQ1n8RgdxByEHRk3ZG9Iax8YDhwi3kPIg"),
      sheetName: "UangHarianTransport",
      module: "uh",
      creatorHeaders: CREATOR_HEADERS,
      titleHeaders: TITLE_HEADERS,
      dateHeaders: ["Tanggal (SPJ)", "Tanggal SPJ"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "surat",
      title: "Surat",
      sheetId: configuredOr3210Fallback("suratdisposisi", ""),
      sheetName: "Surat",
      creatorHeaders: ["Dicatat Oleh", "Dicatat_Oleh"],
      titleHeaders: ["Perihal", "Nomor Surat"],
      dateHeaders: ["Dicatat_Pada"],
      linkHeaders: LINK_HEADERS,
    },
    {
      id: "disposisi",
      title: "Disposisi",
      sheetId: configuredOr3210Fallback("suratdisposisi", ""),
      sheetName: "Disposisi",
      creatorHeaders: ["Dibuat Oleh", "Dibuat_Oleh"],
      titleHeaders: ["Instruksi", "ID Surat"],
      dateHeaders: ["Tanggal_Disposisi"],
      linkHeaders: LINK_HEADERS,
    },
  ];
}

export default function Dokumenku() {
  const { user } = useAuth();
  const { toast } = useToast();
  const satkerContext = useSatkerConfigContext();
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [downloadingSitatanId, setDownloadingSitatanId] = useState<string | null>(null);
  const {
    data: masterProfile,
    isLoading: isProfileLoading,
    error: profileError,
  } = useMasterOrganikProfile();
  const sources = useMemo(
    () => buildDocumentSources(satkerContext, user?.satker),
    [satkerContext, user?.satker],
  );
  const hasProtectedSources = sources.some((source) => Boolean(source.module && source.sheetId));

  const sourceQueries = useQueries({
    queries: sources.map((source) => ({
      queryKey: [
        "dokumenku-source",
        source.id,
        source.sheetId,
        source.sheetName,
        source.creatorHeaders,
        source.titleHeaders,
        source.dateHeaders,
        source.dateColumnIndex,
        user?.username,
        Boolean(!source.module || user?.sitatanToken),
        masterProfile?.name,
      ],
      enabled: Boolean(source.sheetId && user?.username && (!source.module || user?.sitatanToken)),
      queryFn: async (): Promise<SourceResult> => {
        const { values } = await readSheetValues({
          spreadsheetId: source.sheetId,
          range: source.sheetName,
          ...(source.module
            ? {
                module: source.module,
                sessionToken: user?.sitatanToken,
                noFallback: true,
              }
            : {}),
        });
        return mapSheetRowsToDocuments(values, source, user?.username ?? "", masterProfile?.name ?? "");
      },
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    })),
  });

  const sitatanSpreadsheetId = satkerContext?.getUserSatkerSheetId("sitatan") ?? "";
  const sitatanQuery = useQuery({
    queryKey: ["dokumenku-sitatan", sitatanSpreadsheetId, user?.satker, user?.username],
    enabled: Boolean(sitatanSpreadsheetId && user?.sitatanToken && user?.username),
    queryFn: async (): Promise<SitatanRecord[]> => {
      if (!sitatanSpreadsheetId || !user?.sitatanToken) {
        throw new Error("ID spreadsheet atau sesi Sitatan tidak tersedia.");
      }

      const { values } = await readSheetValues({
        spreadsheetId: sitatanSpreadsheetId,
        range: "DARI_WEB!A:AN",
        sessionToken: user.sitatanToken,
        module: "sitatan",
      });

      return parseSitatanRows(values)
        .filter((record) => matchesCreator(record.creator, user.username, masterProfile?.name ?? ""));
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const sitatanRecords = useMemo(() => sitatanQuery.data ?? [], [sitatanQuery.data]);
  const sitatanSKSpreadsheetId = satkerContext?.getUserSatkerSheetId("sk")
    || (user?.satker === "3210" ? SK_SPREADSHEET_ID : "");
  const sitatanSKQuery = useQuery({
    queryKey: ["dokumenku-sitatan-sk", sitatanSKSpreadsheetId, user?.satker, user?.username],
    enabled: Boolean(
      sitatanRecords.some((record) => record.type === "Surat Keputusan")
      && sitatanSKSpreadsheetId
      && user?.sitatanToken,
    ),
    queryFn: async (): Promise<SKGeneratorRecord[]> => {
      if (!sitatanSKSpreadsheetId || !user?.sitatanToken) {
        throw new Error("Spreadsheet generator SK atau sesi Sitatan tidak tersedia.");
      }

      const { values } = await readSheetValues({
        spreadsheetId: sitatanSKSpreadsheetId,
        range: `${SK_SHEET_NAME}!A:R`,
        sessionToken: user.sitatanToken,
      });
      return parseSKGeneratorRows(values);
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const sitatanDocuments = useMemo(() => {
    const skRecordsBySitatanId = new Map(
      (sitatanSKQuery.data ?? []).map((record) => [record.sitatanId, record]),
    );
    return sitatanRecords.map((record) => {
      const { label: date, timestamp: dateTimestamp } = formatDocumentDate(record.date);
      const generatedSK = record.type === "Surat Keputusan"
        ? skRecordsBySitatanId.get(record.id)
        : undefined;
      const documentFileUrl = record.type === "Surat Keputusan"
        ? generatedSK?.documentUrl || record.documentUrl
        : record.documentUrl;
      const hasDocumentFileUrl = /^https?:\/\//i.test(documentFileUrl);
      return {
        id: record.id,
        title: record.body || record.subject || record.type,
        source: `Sitatan · ${record.type}`,
        status: record.status || record.documentStatus || "Tersimpan",
        date,
        dateTimestamp,
        footer: `Sitatan · ${record.type}${record.number ? ` · ${record.number}` : ""}${date ? ` - ${date}` : ""}`,
        href: "/sitatan",
        sitatanRecord: record,
        ...(record.type === "Surat Keputusan" && hasDocumentFileUrl
          ? { sitatanSKDownloadUrl: googleDocsDocxUrl(documentFileUrl) }
          : {}),
        ...(hasDocumentFileUrl ? { externalUrl: documentFileUrl } : {}),
      };
    });
  }, [sitatanSKQuery.data, sitatanRecords]);

  const siapMeetingSheetId = satkerContext?.getUserSatkerSheetId("siapmeeting") ?? "";
  const needsSiapMeetingSession = Boolean(siapMeetingSheetId);
  const needsSitatanSession = hasProtectedSources || Boolean(siapMeetingSheetId);
  const siapMeetingQuery = useQuery({
    queryKey: [
      "dokumenku-siap-meeting",
      siapMeetingSheetId,
      user?.satker,
      user?.username,
      Boolean(user?.sitatanEdgeSessionToken),
      masterProfile?.name,
    ],
    enabled: Boolean(
      siapMeetingSheetId
      && user?.satker
      && user?.username
      && user?.sitatanEdgeSessionToken,
    ),
    queryFn: async (): Promise<DocumentEntry[]> => {
      const sessionToken = user?.sitatanEdgeSessionToken;
      const satker = user?.satker;
      if (!sessionToken || !satker) throw new Error("Sesi Siap Meeting tidak tersedia.");
      const data = await invokeSiapMeetingAppsScript<{ error?: string; meetings?: SiapMeeting[] }>({
        spreadsheetId: siapMeetingSheetId,
        action: "list",
        satker,
        sessionToken,
        payload: {},
      });
      if (data?.error) throw new Error(data.error);
      if (!Array.isArray(data?.meetings)) {
        throw new Error("Daftar Siap Meeting tidak memiliki format yang valid.");
      }

      return data.meetings
        .filter((meeting) => Boolean(meeting.generatedFileUrl))
        .filter((meeting) => matchesCreator(meeting.organizer ?? "", user?.username ?? "", masterProfile?.name ?? ""))
        .map((meeting, index) => {
          const { label: date, timestamp: dateTimestamp } = formatDocumentDate(meeting.generatedAt || "");
          return {
            id: meeting.id || `siap-meeting-${index}`,
            title: meeting.name || meeting.number || "Siap Meeting",
            source: "Siap Meeting",
            status: "Generated",
            date,
            dateTimestamp,
            href: "/e-dokumen/download",
            ...(meeting.generatedFileUrl ? { externalUrl: meeting.generatedFileUrl } : {}),
          };
        });
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const allDocuments = useMemo(() => [
    ...sourceQueries.flatMap((query) => query.data?.documents ?? []),
    ...(siapMeetingQuery.data ?? []),
    ...sitatanDocuments,
  ], [siapMeetingQuery.data, sitatanDocuments, sourceQueries]);
  const documents = useMemo(() => {
    const query = normalizeIdentity(search);
    return allDocuments
      .filter((document) => !query || normalizeIdentity(
        `${document.title} ${document.source} ${document.status}`,
      ).includes(query))
      .sort((a, b) => b.dateTimestamp - a.dateTimestamp);
  }, [allDocuments, search]);
  const documentTypeSummary = useMemo(() => {
    const counts = new Map<string, number>();
    allDocuments.forEach((document) => {
      counts.set(document.source, (counts.get(document.source) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "id"));
  }, [allDocuments]);
  const pageCount = Math.max(1, Math.ceil(documents.length / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const paginatedDocuments = documents.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pageNumbers = Array.from(
    { length: Math.min(5, pageCount) },
    (_, index) => Math.max(1, Math.min(pageCount - 4, safePage - 2)) + index,
  );

  const missingCreatorSources = sourceQueries.flatMap((query) =>
    query.data && !query.data.hasCreatorHeader ? [query.data.source.title] : [],
  );
  const unconfiguredSources = [
    ...sources.filter((source) => !source.sheetId).map((source) => source.title),
    ...(!sitatanSpreadsheetId ? ["Sitatan"] : []),
    ...(sitatanRecords.some((record) => record.type === "Surat Keputusan") && !sitatanSKSpreadsheetId
      ? ["Generator SK Sitatan"]
      : []),
  ];
  const failedSources = sourceQueries.flatMap((query, index) =>
    query.isError ? [sources[index]?.title ?? "Sumber dokumen"] : [],
  );
  const isLoading = isProfileLoading
    || sourceQueries.some((query) => query.isLoading)
    || siapMeetingQuery.isLoading
    || sitatanQuery.isLoading
    || sitatanSKQuery.isLoading
    || Boolean(user?.sitatanSessionPending && needsSitatanSession)
    || Boolean(user?.sitatanEdgeSessionPending && needsSiapMeetingSession);
  const errorSources = [
    ...failedSources,
    ...(siapMeetingQuery.isError ? ["Siap Meeting"] : []),
    ...(sitatanQuery.isError ? ["Sitatan"] : []),
    ...(sitatanSKQuery.isError ? ["Generator SK Sitatan"] : []),
    ...(needsSitatanSession && !user?.sitatanToken && !user?.sitatanSessionPending
      ? ["Sesi Sitatan"]
      : []),
    ...(needsSiapMeetingSession
      && !user?.sitatanEdgeSessionToken
      && !user?.sitatanEdgeSessionPending
      ? ["Sesi Siap Meeting"]
      : []),
    ...(profileError ? ["Master Organik"] : []),
  ];

  const handleSitatanDownload = async (record: SitatanRecord) => {
    if (!user?.sitatanToken) {
      toast({
        title: "Sesi Sitatan tidak tersedia",
        description: "Keluar dari KECAP MAJA lalu masuk kembali sebelum mengunduh template.",
        variant: "destructive",
      });
      return;
    }
    if (!record.number || !record.date) {
      toast({
        title: "Data surat belum lengkap",
        description: "Nomor dan tanggal surat harus tersedia untuk mengisi template.",
        variant: "destructive",
      });
      return;
    }

    setDownloadingSitatanId(record.id);
    try {
      await downloadSitatanTemplate(record, sitatanSpreadsheetId, user.sitatanToken);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Terjadi kesalahan saat mengunduh template.";
      console.error("[Dokumen Saya] Gagal mengunduh template Sitatan:", error);
      toast({ title: "Gagal mengunduh template", description: message, variant: "destructive" });
    } finally {
      setDownloadingSitatanId(null);
    }
  };

  return (
    <Layout>
      <div className="w-full space-y-6 p-4 md:p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-primary">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Dokumen Saya</h1>
            <p className="text-sm text-muted-foreground">
              Dokumen yang pembuatnya cocok dengan username atau nama {masterProfile?.name || user?.username}.
            </p>
          </div>
        </div>

        <Card className="overflow-hidden border-primary/15 bg-gradient-to-r from-primary/[0.06] via-background to-sky-500/[0.06] shadow-sm">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Dokumen diajukan</p>
                <p className="text-2xl font-bold leading-tight">{allDocuments.length}</p>
              </div>
            </div>
            <div className="min-w-0 flex-1 sm:max-w-[75%]">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Layers3 className="h-3.5 w-3.5" />
                {documentTypeSummary.length} jenis dokumen
              </div>
              {documentTypeSummary.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {documentTypeSummary.map(([type, count]) => (
                    <Badge key={type} variant="secondary" className="max-w-full gap-1 font-normal">
                      <span className="truncate">{type}</span>
                      <span className="font-semibold">{count}</span>
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Belum ada dokumen tercatat.</p>
              )}
            </div>
          </CardContent>
        </Card>

        {errorSources.length > 0 && (
          <Alert variant="destructive">
            <AlertDescription>
              Gagal memuat sumber berikut: {errorSources.join(", ")}. Silakan coba muat ulang halaman.
            </AlertDescription>
          </Alert>
        )}

        {missingCreatorSources.length > 0 && (
          <Alert>
            <AlertDescription>
              Belum dapat mencocokkan pembuat karena header kolom pembuat tidak ditemukan pada:
              {" "}{missingCreatorSources.join(", ")}.
            </AlertDescription>
          </Alert>
        )}
        {(unconfiguredSources.length > 0 || !siapMeetingSheetId) && (
          <Alert>
            <AlertDescription>
              Sheet belum dikonfigurasi untuk:
              {" "}{[
                ...unconfiguredSources,
                ...(!siapMeetingSheetId ? ["Siap Meeting"] : []),
              ].join(", ")}.
            </AlertDescription>
          </Alert>
        )}

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari nama, modul, atau status"
            className="pl-9"
            aria-label="Cari dokumen"
          />
        </div>

        {isLoading ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              {user?.sitatanSessionPending
                ? "Menyiapkan sesi Sitatan dan memuat dokumen..."
                : user?.sitatanEdgeSessionPending
                  ? "Menyiapkan sesi Siap Meeting dan memuat dokumen..."
                : "Memuat dokumen..."}
            </CardContent>
          </Card>
        ) : documents.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              <FileText className="h-8 w-8 text-muted-foreground/50" />
              <p className="font-medium">Belum ada dokumen yang cocok dengan akun ini.</p>
              <p className="text-sm text-muted-foreground">
                Data lama tanpa kolom pembuat tidak bisa dipastikan sebagai dokumen milik Anda.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {paginatedDocuments.map((document) => (
              <Card key={`${document.source}-${document.id}`}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <FileText className="mt-1 h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0 space-y-1">
                      <p className="max-w-4xl whitespace-normal font-medium [overflow-wrap:anywhere]">
                        {document.title}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {document.footer || `${document.source} · ${document.date || "Tanggal tidak tersedia"}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:ml-auto">
                    <Badge variant="secondary" className="capitalize">{document.status}</Badge>
                    {document.sitatanRecord ? (
                      <div className="flex items-center gap-1">
                        {document.sitatanRecord.type === "Surat Keputusan" ? (
                          document.sitatanSKDownloadUrl ? (
                            <Button
                              asChild
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-primary transition-colors hover:bg-primary/10 hover:text-primary"
                            >
                              <a
                                href={document.sitatanSKDownloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Unduh Surat Keputusan"
                                title="Unduh Surat Keputusan (.docx)"
                              >
                                <Download className="h-4 w-4" />
                              </a>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-muted-foreground"
                              aria-label="Dokumen Surat Keputusan belum tersedia"
                              title="Dokumen Surat Keputusan dari sheet generator belum tersedia"
                              disabled
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          )
                        ) : SITATAN_TEMPLATE_TYPES.has(document.sitatanRecord.type) ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0 text-primary transition-colors hover:bg-primary/10 hover:text-primary"
                            aria-label={user?.sitatanSessionPending
                              ? "Menyiapkan sesi Sitatan"
                              : `Unduh template ${document.sitatanRecord.type}`}
                            title={user?.sitatanSessionPending
                              ? "Sesi Sitatan sedang disiapkan"
                              : `Unduh template ${document.sitatanRecord.type} (.docx)`}
                            disabled={!user?.sitatanToken || downloadingSitatanId !== null}
                            onClick={() => {
                              const record = document.sitatanRecord;
                              if (record) void handleSitatanDownload(record);
                            }}
                          >
                            {user?.sitatanSessionPending
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <Download className="h-4 w-4" />}
                          </Button>
                        ) : (
                          <Badge variant="destructive">BOS</Badge>
                        )}
                        {document.externalUrl && (
                          <Button asChild size="sm" variant="outline">
                            <a href={document.externalUrl} target="_blank" rel="noreferrer">
                              Buka
                              <ExternalLink className="ml-2 h-4 w-4" />
                            </a>
                          </Button>
                        )}
                      </div>
                    ) : document.externalUrl ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={document.externalUrl} target="_blank" rel="noreferrer">
                          Buka
                          <ExternalLink className="ml-2 h-4 w-4" />
                        </a>
                      </Button>
                    ) : (
                      <Button asChild size="sm" variant="outline">
                        <Link to={document.href}>
                          Buka
                          <ExternalLink className="ml-2 h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Menampilkan {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, documents.length)} dari {documents.length} dokumen
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                <Select
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="w-24" aria-label="Jumlah dokumen per halaman">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 / halaman</SelectItem>
                    <SelectItem value="20">20 / halaman</SelectItem>
                    <SelectItem value="50">50 / halaman</SelectItem>
                  </SelectContent>
                </Select>
                {pageCount > 1 && (
                  <Pagination className="mx-0 w-auto">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          aria-disabled={safePage === 1}
                          className={safePage === 1 ? "pointer-events-none opacity-50" : ""}
                          onClick={(event) => {
                            event.preventDefault();
                            setCurrentPage((page) => Math.max(1, Math.min(page, pageCount) - 1));
                          }}
                        />
                      </PaginationItem>
                      {pageNumbers.map((pageNumber) => (
                        <PaginationItem key={pageNumber}>
                          <PaginationLink
                            href="#"
                            size="icon"
                            isActive={pageNumber === safePage}
                            onClick={(event) => {
                              event.preventDefault();
                              setCurrentPage(pageNumber);
                            }}
                          >
                            {pageNumber}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          aria-disabled={safePage === pageCount}
                          className={safePage === pageCount ? "pointer-events-none opacity-50" : ""}
                          onClick={(event) => {
                            event.preventDefault();
                            setCurrentPage((page) => Math.min(pageCount, Math.min(page, pageCount) + 1));
                          }}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
