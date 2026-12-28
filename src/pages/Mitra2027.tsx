import { useState, useMemo, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { createMitra2027AppsScriptBridge } from "@/lib/apps-script-bridge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Loader2, Eye, RefreshCw, Users, CheckCircle2, XCircle, Clock, ChevronLeft, ChevronRight, Ban, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { isPpkOrAdministrator } from '@/lib/roleAccess';

const WhatsAppIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
    <path
      fill="#25D366"
      d="M16.02 3C9.383 3 4 8.383 4 15.02c0 2.316.66 4.57 1.91 6.52L4 29l7.65-1.86a11.96 11.96 0 0 0 4.37.83h.01C22.657 27.97 28 22.587 28 15.95 28 12.74 26.75 9.72 24.48 7.45A11.93 11.93 0 0 0 16.02 3z"
    />
    <path
      fill="#FFFFFF"
      d="M22.57 19.27c-.27-.14-1.6-.79-1.85-.88-.25-.09-.43-.14-.61.14-.18.27-.7.88-.86 1.06-.16.18-.32.2-.59.07-.27-.14-1.14-.42-2.17-1.34-.8-.71-1.34-1.6-1.5-1.86-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.48.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.48-.07-.14-.61-1.47-.84-2.01-.22-.53-.45-.46-.61-.47h-.52c-.18 0-.48.07-.73.34-.25.27-.95.93-.95 2.27s.97 2.63 1.11 2.81c.14.18 1.91 2.92 4.63 4.09.65.28 1.15.45 1.54.57.65.21 1.24.18 1.71.11.52-.08 1.6-.65 1.83-1.28.23-.63.23-1.17.16-1.28-.07-.11-.25-.18-.52-.32z"
    />
  </svg>
);

type Row = string[];
type RowWithMeta = Row & { __sheetRowNum: number; __eligible: boolean };

const APPS_SCRIPT_URL = String(import.meta.env.VITE_MITRA_2027_APPS_SCRIPT_URL || "").trim();

const colIdx = (letter: string): number => {
  let n = 0;
  for (let i = 0; i < letter.length; i++) {
    n = n * 26 + (letter.charCodeAt(i) - 64);
  }
  return n - 1;
};

const COL = {
  nama: colIdx("A"),
  posisi: colIdx("B"),
  alamatKecamatan: colIdx("H"),
  alamatDesa: colIdx("I"),
  umur: colIdx("K"),
  jenisKelamin: colIdx("L"),
  pendidikan: colIdx("N"),
  noTelp: colIdx("T"),
  sobatId: colIdx("U"),
  aksiPJ: colIdx("AW"),
  waktuAksi: colIdx("AX"),
  posisiBaru: colIdx("AY"),
};

const INVITATION_COLUMNS = [
  "ID Undangan",
  "Nama Lengkap",
  "Kecamatan",
  "Formasi Posisi",
  "Status Undangan",
  "Batas Respon",
  "Waktu Keputusan",
] as const;
const INVITATION_SORT_COLUMNS = ["No", ...INVITATION_COLUMNS] as const;

const INVITATION_STATUS = {
  canceled: "DIBATALKAN SATKER",
  accepted: "DITERIMA (LOLOS)",
  rejected: "DITOLAK KANDIDAT",
  pending: "MENUNGGU RESPON",
} as const;

const AKSI_OPTIONS = [
  { value: "belum", label: "Belum" },
  { value: "Ditawarkan", label: "Ditawarkan" },
  { value: "Tidak Ditawarkan", label: "Tidak Ditawarkan" },
] as const;

const POSISI_BARU_OPTIONS = [
  { value: "Mitra Pendataan", label: "Mitra Pendataan", className: "bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-200" },
  { value: "Mitra (Pendataan dan Pengolahan)", label: "Mitra (Pendataan dan Pengolahan)", className: "bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200" },
  { value: "Mitra Pengolahan", label: "Mitra Pengolahan", className: "bg-violet-100 text-violet-800 border-violet-300 hover:bg-violet-200" },
] as const;

// Target penawaran Mitra 2027. Batas penerimaan adalah Ideal ditambah cadangan 10%.
const IDEAL_TARGET_BY_KECAMATAN: Record<string, number> = {
  argapura: 18,
  banjaran: 13,
  kasokandel: 20,
  sindang: 10,
  palasah: 19,
  dawuan: 19,
  bantarujeg: 18,
  jatitujuh: 16,
  kadipaten: 20,
  lemahsugih: 25,
  maja: 25,
  ligung: 28,
  panyingkiran: 18,
  cingambul: 20,
  jatiwangi: 30,
  kertajati: 16,
  sindangwangi: 14,
  cikijing: 26,
  leuwimunding: 22,
  rajagaluh: 21,
  sumberjaya: 22,
  cigasong: 14,
  malausma: 17,
  talaga: 31,
  majalengka: 43,
  sukahaji: 20,
};

const IDEAL_LIMIT_BY_KECAMATAN: Record<string, number> = {
  jatitujuh: 17,
  cigasong: 16,
  lemahsugih: 27,
};

const getIdealTarget = (kecamatan: string): number =>
  IDEAL_TARGET_BY_KECAMATAN[normalizeKey(kecamatan)] || 0;

const getIdealLimit = (kecamatan: string): number => {
  const key = normalizeKey(kecamatan);
  const fixedLimit = IDEAL_LIMIT_BY_KECAMATAN[key];
  if (fixedLimit !== undefined) return fixedLimit;
  const ideal = getIdealTarget(kecamatan);
  return ideal > 0 ? Math.round(ideal * 1.1) : 0;
};

const normalizeKecamatanName = (raw: string): string => {
  if (!raw) return "";
  return raw.replace(/^\(\d+\)\s*/i, "").trim();
};

const normalizeKey = (value: string): string =>
  normalizeKecamatanName(value).toLowerCase().replace(/\s+/g, " ").trim();

const isInvitationAccepted = (status: string): boolean =>
  status.trim().toLocaleUpperCase("id") === INVITATION_STATUS.accepted;

const getInvitationProgressCount = (canceled: number, accepted: number): number =>
  canceled + accepted;

const normalizeRoleKey = (value: string): string =>
  value.toLowerCase().replace(/\s+/g, " ").trim();

const getAllowedKecamatanFromRole = (roleRaw: string): string[] | null => {
  const role = (roleRaw || "").trim();
  if (!role) return [];
  if (isPpkOrAdministrator(role)) return null; // all
  const lower = role.toLowerCase();
  const marker = "pj kecamatan";
  const idx = lower.indexOf(marker);
  if (idx === -1) return null; // role lain: lihat semua, tidak edit
  const after = role.slice(idx + marker.length).trim();
  if (!after) return [];
  const parts = after
    .split(/\s+dan\s+|,|&|\//i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.map((p) => normalizeRoleKey(p));
};

const canUserEditKecamatan = (userRole: string | undefined, kecamatanRaw: string): boolean => {
  if (isPpkOrAdministrator(userRole)) return true;
  const allowed = getAllowedKecamatanFromRole(userRole || "");
  if (!Array.isArray(allowed) || allowed.length === 0) return false;
  const kecKey = normalizeRoleKey(normalizeKecamatanName(kecamatanRaw || ""));
  return allowed.includes(kecKey);
};

const statusLabel = (value: string): "Ditawarkan" | "Tidak Ditawarkan" | "Belum" => {
  const v = (value || "").trim();
  if (v === "Ditawarkan") return "Ditawarkan";
  if (v === "Tidak Ditawarkan") return "Tidak Ditawarkan";
  return "Belum";
};

type SortKey = "nama" | "alamat" | "umur" | "pendidikan";
type SortDir = "asc" | "desc";
type MonSortKey = "label" | "total" | "ditawarkan" | "tidakDitawarkan" | "belum" | "ideal" | "batas" | "progres";
type InvitationMonitorSortKey =
  | "label"
  | "batas"
  | "ditawarkan"
  | "total"
  | "canceled"
  | "accepted"
  | "rejected"
  | "pending"
  | "progress";
type InvitationSortKey = typeof INVITATION_SORT_COLUMNS[number];

const parseInvitationDateValue = (value: string): number | null => {
  const localDate = value.trim().match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (localDate) {
    const [, day, month, year, hour = "0", minute = "0", second = "0"] = localDate;
    const timestamp = Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    );
    const date = new Date(timestamp);
    if (
      date.getUTCFullYear() === Number(year)
      && date.getUTCMonth() === Number(month) - 1
      && date.getUTCDate() === Number(day)
    ) {
      return timestamp;
    }
  }

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
};

const compareInvitationValues = (left: string, right: string, column: InvitationSortKey): number => {
  const leftValue = left.trim();
  const rightValue = right.trim();
  if (!leftValue || !rightValue) {
    if (!leftValue && !rightValue) return 0;
    return leftValue ? -1 : 1;
  }

  if (column === "Batas Respon" || column === "Waktu Keputusan") {
    const leftDate = parseInvitationDateValue(leftValue);
    const rightDate = parseInvitationDateValue(rightValue);
    if (leftDate !== null && rightDate !== null) return leftDate - rightDate;
  }

  return leftValue.localeCompare(rightValue, "id", { numeric: true, sensitivity: "base" });
};

interface Mitra2027ReadResult {
  headers: string[];
  rows: Array<{ rowNumber: number; values: string[] }>;
  eligibleRowNumbers?: number[];
  invitations?: {
    headers: string[];
    rows: Array<{ rowNumber: number; values: string[] }>;
    updatedAt: string;
  };
  unmatchedEligible?: Array<{
    rowNumber: number;
    name: string;
    kecamatan: string;
    desa: string;
  }>;
}

interface Mitra2027UpdateResult {
  rowNumber: number;
  status: string;
  waktuAksi: string;
  position: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isMitra2027InvitationData = (value: unknown): value is NonNullable<Mitra2027ReadResult["invitations"]> => {
  if (!isRecord(value)) return false;
  const { headers, rows, updatedAt } = value;
  return Array.isArray(headers)
    && headers.every((header: unknown) => typeof header === "string")
    && Array.isArray(rows)
    && rows.every((row: unknown) => isRecord(row)
      && typeof row.rowNumber === "number"
      && Number.isInteger(row.rowNumber)
      && Array.isArray(row.values)
      && row.values.every((cell: unknown) => typeof cell === "string"))
    && typeof updatedAt === "string";
};

const isMitra2027ReadResult = (value: unknown): value is Mitra2027ReadResult => {
  if (!isRecord(value)) return false;
  const { headers, rows, eligibleRowNumbers, unmatchedEligible, invitations } = value;
  return Array.isArray(headers)
    && headers.every((header: unknown) => typeof header === "string")
    && Array.isArray(rows)
    && rows.every((row: unknown) => isRecord(row)
      && typeof row.rowNumber === "number"
      && Number.isInteger(row.rowNumber)
      && Array.isArray(row.values)
      && row.values.every((cell: unknown) => typeof cell === "string"))
    && (eligibleRowNumbers === undefined
      || (Array.isArray(eligibleRowNumbers)
        && eligibleRowNumbers.every((rowNumber: unknown) => typeof rowNumber === "number"
          && Number.isInteger(rowNumber))))
    && (unmatchedEligible === undefined
      || (Array.isArray(unmatchedEligible)
        && unmatchedEligible.every((record: unknown) => isRecord(record)
          && typeof record.rowNumber === "number"
          && Number.isInteger(record.rowNumber)
          && typeof record.name === "string"
          && typeof record.kecamatan === "string"
          && typeof record.desa === "string")))
    && (invitations === undefined || isMitra2027InvitationData(invitations));
};

const isMitra2027UpdateResult = (value: unknown): value is Mitra2027UpdateResult =>
  isRecord(value)
  && typeof value.rowNumber === "number"
  && Number.isInteger(value.rowNumber)
  && typeof value.status === "string"
  && typeof value.waktuAksi === "string"
  && typeof value.position === "string";

const formatAlamat = (kecamatan: string, desa: string) => {
  const kec = normalizeKecamatanName(kecamatan || "") || (kecamatan || "").trim();
  const des = (desa || "").trim();
  if (kec && des) return `${kec}, ${des}`;
  return kec || des || "";
};

const normalizePhone = (raw: string) => (raw || "").replace(/[^\d+]/g, "");

const toWaHref = (raw: string) => {
  const cleaned = normalizePhone(raw);
  let digits = cleaned.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  // if starts with 62 keep, if other country code keep as-is
  return `https://wa.me/${digits}`;
};

export default function Mitra2027() {
  const { user } = useAuth();
  const bridgeRef = useRef<ReturnType<typeof createMitra2027AppsScriptBridge> | null>(null);
  const [rows, setRows] = useState<RowWithMeta[]>([]);
  const [invitations, setInvitations] = useState<NonNullable<Mitra2027ReadResult["invitations"]> | null>(null);
  const [unmatchedEligible, setUnmatchedEligible] = useState<NonNullable<Mitra2027ReadResult["unmatchedEligible"]>>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filterKec, setFilterKec] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterEligible, setFilterEligible] = useState<"all" | "eligible" | "notEligible">("all");
  const [filterPendidikan, setFilterPendidikan] = useState<string>("all");
  const [detailRow, setDetailRow] = useState<RowWithMeta | null>(null);
  const [savingRow, setSavingRow] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [didSetDefaultKec, setDidSetDefaultKec] = useState(false);
  const [posisiDialogRow, setPosisiDialogRow] = useState<RowWithMeta | null>(null);
  const [selectedPosisiBaru, setSelectedPosisiBaru] = useState<string>("");
  const [revertConfirm, setRevertConfirm] = useState<{
    row: RowWithMeta;
    target: "belum" | "Tidak Ditawarkan";
  } | null>(null);
  const [monSortKey, setMonSortKey] = useState<MonSortKey>("label");
  const [monSortDir, setMonSortDir] = useState<SortDir>("asc");
  const [invitationMonitorSortKey, setInvitationMonitorSortKey] =
    useState<InvitationMonitorSortKey>("progress");
  const [invitationMonitorSortDir, setInvitationMonitorSortDir] = useState<SortDir>("desc");
  const [invitationSearch, setInvitationSearch] = useState("");
  const [invitationKecamatanFilter, setInvitationKecamatanFilter] = useState("all");
  const [invitationStatusFilter, setInvitationStatusFilter] = useState("all");
  const [invitationPage, setInvitationPage] = useState(1);
  const [invitationPageSize, setInvitationPageSize] = useState(10);
  const [invitationSortKey, setInvitationSortKey] = useState<InvitationSortKey | null>(null);
  const [invitationSortDir, setInvitationSortDir] = useState<SortDir>("asc");

  const userRole = user?.role || "";
  const canEditAny = useMemo(() => {
    if (isPpkOrAdministrator(userRole)) return true;
    const allowed = getAllowedKecamatanFromRole(userRole);
    return Array.isArray(allowed) && allowed.length > 0;
  }, [userRole]);

  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      const bridge = bridgeRef.current;
      if (!bridge) throw new Error("Koneksi Apps Script Mitra 2027 belum siap.");
      const data = await bridge.invoke<Mitra2027ReadResult>("read", {
        sessionToken: user?.mitra2027SessionToken || "",
      });
      if (!isMitra2027ReadResult(data)) {
        throw new Error("Apps Script mengembalikan format data Mitra 2027 yang tidak valid.");
      }
      setInvitations(data.invitations || null);
      if (data.headers.length === 0) {
        setHeaders([]);
        setRows([]);
        setUnmatchedEligible(data.unmatchedEligible || []);
        return;
      }
      const hdr = data.headers.map((h) => String(h ?? ""));
      const eligibleRowNumbers = data.eligibleRowNumbers
        ? new Set(data.eligibleRowNumbers)
        : null;
      const dataRows = data.rows.map(({ rowNumber, values }) => {
        const arr = values.map((c) => String(c ?? "")) as RowWithMeta;
        arr.__sheetRowNum = rowNumber;
        arr.__eligible = eligibleRowNumbers ? eligibleRowNumbers.has(rowNumber) : true;
        return arr as RowWithMeta;
      });
      setHeaders(hdr);
      setRows(dataRows);
      setUnmatchedEligible(data.unmatchedEligible || []);
    } catch (e: unknown) {
      console.error("Gagal memuat data Mitra 2027:", e);
      setError(e instanceof Error ? e.message : "Gagal memuat data dari Google Sheets.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (user?.mitra2027SessionPending) {
      setError("");
      setLoading(true);
      return;
    }
    if (!APPS_SCRIPT_URL) {
      setError("VITE_MITRA_2027_APPS_SCRIPT_URL belum dikonfigurasi.");
      setLoading(false);
      return;
    }
    if (!user?.mitra2027SessionToken) {
      setError(user?.mitra2027SessionError || "Sesi Mitra 2027 belum tersedia. Keluar lalu masuk kembali.");
      setLoading(false);
      return;
    }

    let bridge: ReturnType<typeof createMitra2027AppsScriptBridge>;
    try {
      bridge = createMitra2027AppsScriptBridge(APPS_SCRIPT_URL);
    } catch (error) {
      setError(error instanceof Error ? error.message : "URL Apps Script Mitra 2027 tidak valid.");
      setLoading(false);
      return;
    }

    bridgeRef.current = bridge;
    void bridge.ready
      .then(() => {
        if (!cancelled) void fetchData();
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setError(error instanceof Error ? error.message : "Tidak dapat terhubung ke Apps Script.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (bridgeRef.current === bridge) bridgeRef.current = null;
      bridge.dispose();
    };
    // fetchData is intentionally invoked after the bridge handshake.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    user?.username,
    user?.mitra2027SessionError,
    user?.mitra2027SessionPending,
    user?.mitra2027SessionToken,
  ]);

  const kecamatanOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      const raw = (r[COL.alamatKecamatan] || "").trim();
      if (!raw) continue;
      const key = normalizeKey(raw);
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, normalizeKecamatanName(raw) || raw);
      }
    }
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "id"));
  }, [rows]);

  const pendidikanOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const v = (r[COL.pendidikan] || "").trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [rows]);

  const myKecamatanKeys = useMemo(() => {
    const allowed = getAllowedKecamatanFromRole(userRole);
    if (!Array.isArray(allowed)) return [] as string[];
    return kecamatanOptions.filter((k) => canUserEditKecamatan(userRole, k.label)).map((k) => k.key);
  }, [userRole, kecamatanOptions]);

  useEffect(() => {
    if (didSetDefaultKec || loading) return;
    const allowed = getAllowedKecamatanFromRole(userRole);
    if (Array.isArray(allowed) && allowed.length > 0) {
      if (myKecamatanKeys.length === 1) setFilterKec(myKecamatanKeys[0]);
      else if (myKecamatanKeys.length > 1) setFilterKec("__mine__");
    }
    setDidSetDefaultKec(true);
  }, [didSetDefaultKec, loading, userRole, myKecamatanKeys]);

  const monitoring = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        total: number;
        ditawarkan: number;
        tidakDitawarkan: number;
        belum: number;
        ideal: number;
        batas: number;
      }
    >();
    for (const r of rows) {
      if (!r.__eligible) continue;
      const rawKec = (r[COL.alamatKecamatan] || "").trim();
      const key = normalizeKey(rawKec) || "(tanpa kecamatan)";
      const label = normalizeKecamatanName(rawKec) || "(Tanpa Kecamatan)";
      if (!map.has(key)) {
        map.set(key, {
          key,
          label,
          total: 0,
          ditawarkan: 0,
          tidakDitawarkan: 0,
          belum: 0,
          ideal: getIdealTarget(label),
          batas: getIdealLimit(label),
        });
      }
      const item = map.get(key)!;
      item.total += 1;
      const st = statusLabel(r[COL.aksiPJ] || "");
      if (st === "Ditawarkan") item.ditawarkan += 1;
      else if (st === "Tidak Ditawarkan") item.tidakDitawarkan += 1;
      else item.belum += 1;
    }
    const list = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, "id"));
    const totals = list.reduce(
      (acc, it) => {
        acc.total += it.total;
        acc.ditawarkan += it.ditawarkan;
        acc.tidakDitawarkan += it.tidakDitawarkan;
        acc.belum += it.belum;
        acc.ideal += it.ideal;
        acc.batas += it.batas;
        return acc;
      },
      { total: 0, ditawarkan: 0, tidakDitawarkan: 0, belum: 0, ideal: 0, batas: 0 }
    );
    return { list, totals };
  }, [rows]);

  const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);

  const sortedMonitoringList = useMemo(() => {
    const arr = [...monitoring.list];
    const dir = monSortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      switch (monSortKey) {
        case "label":
          av = a.label;
          bv = b.label;
          return dir * String(av).localeCompare(String(bv), "id", { sensitivity: "base" });
        case "total":
          av = a.total; bv = b.total; break;
        case "ditawarkan":
          av = a.ditawarkan; bv = b.ditawarkan; break;
        case "tidakDitawarkan":
          av = a.tidakDitawarkan; bv = b.tidakDitawarkan; break;
        case "belum":
          av = a.belum; bv = b.belum; break;
        case "ideal":
          av = a.ideal; bv = b.ideal; break;
        case "batas":
          av = a.batas; bv = b.batas; break;
        case "progres":
          av = pct(a.ditawarkan, a.batas);
          bv = pct(b.ditawarkan, b.batas);
          break;
      }
      const diff = (Number(av) - Number(bv)) * dir;
      if (diff !== 0) return diff;
      return a.label.localeCompare(b.label, "id", { sensitivity: "base" });
    });
    return arr;
  }, [monitoring.list, monSortKey, monSortDir]);

  const toggleMonSort = (key: MonSortKey) => {
    if (monSortKey === key) {
      setMonSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setMonSortKey(key);
      setMonSortDir(key === "label" ? "asc" : "desc");
    }
  };

  const renderMonSortIcon = (key: MonSortKey) => {
    if (monSortKey !== key) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    return monSortDir === "asc"
      ? <ArrowUp className="h-3.5 w-3.5 text-slate-700" />
      : <ArrowDown className="h-3.5 w-3.5 text-slate-700" />;
  };

  const penawaranTarget = useMemo(() => {
    let items = monitoring.list;
    if (filterKec === "__mine__") {
      const mineSet = new Set(myKecamatanKeys);
      items = items.filter((item) => mineSet.has(item.key));
    } else if (filterKec !== "all") {
      items = items.filter((item) => item.key === filterKec);
    }
    const targetTotals = items.reduce(
      (acc, item) => {
        acc.ideal += item.ideal;
        acc.ditawarkan += item.ditawarkan;
        acc.batas += item.batas;
        return acc;
      },
      { ideal: 0, ditawarkan: 0, batas: 0 }
    );
    return targetTotals;
  }, [monitoring.list, filterKec, myKecamatanKeys]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const mineSet = new Set(myKecamatanKeys);
    const filtered = rows.filter((r) => {
      const kecRaw = r[COL.alamatKecamatan] || "";
      const kecKey = normalizeKey(kecRaw);
      if (filterKec === "__mine__") {
        if (!mineSet.has(kecKey)) return false;
      } else if (filterKec !== "all" && kecKey !== filterKec) {
        return false;
      }
      const st = statusLabel(r[COL.aksiPJ] || "");
      if (filterStatus === "belum" && st !== "Belum") return false;
      if (filterStatus === "Ditawarkan" && st !== "Ditawarkan") return false;
      if (filterStatus === "Tidak Ditawarkan" && st !== "Tidak Ditawarkan") return false;

      const pendidikan = (r[COL.pendidikan] || "").trim();
      if (filterPendidikan !== "all" && pendidikan !== filterPendidikan) return false;
      if (filterEligible === "eligible" && !r.__eligible) return false;
      if (filterEligible === "notEligible" && r.__eligible) return false;

      if (!q) return true;
      const hay = [
        r[COL.nama],
        r[COL.sobatId],
        kecRaw,
        normalizeKecamatanName(kecRaw),
        r[COL.alamatDesa],
        r[COL.posisi],
        r[COL.posisiBaru],
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (!sortKey) return filtered;

    const dir = sortDir === "asc" ? 1 : -1;
    const getVal = (r: RowWithMeta) => {
      switch (sortKey) {
        case "nama":
          return (r[COL.nama] || "").trim();
        case "alamat":
          return formatAlamat(r[COL.alamatKecamatan] || "", r[COL.alamatDesa] || "");
        case "pendidikan":
          return (r[COL.pendidikan] || "").trim();
        case "umur":
          return (r[COL.umur] || "").trim();
        default:
          return "";
      }
    };

    return [...filtered].sort((a, b) => {
      if (sortKey === "umur") {
        const na = parseFloat(getVal(a).replace(",", "."));
        const nb = parseFloat(getVal(b).replace(",", "."));
        const aNum = Number.isFinite(na);
        const bNum = Number.isFinite(nb);
        if (aNum && bNum && na !== nb) return (na - nb) * dir;
        if (aNum !== bNum) return (aNum ? -1 : 1) * dir;
      }
      const va = getVal(a).toLocaleLowerCase("id");
      const vb = getVal(b).toLocaleLowerCase("id");
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
  }, [rows, search, filterKec, filterStatus, filterPendidikan, filterEligible, myKecamatanKeys, sortKey, sortDir]);

  useEffect(() => {
    setPage(1);
  }, [search, filterKec, filterStatus, filterPendidikan, filterEligible, pageSize, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEnd = Math.min(filteredRows.length, safePage * pageSize);
  const pagedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, safePage, pageSize]
  );

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const invitationStatusIndex = invitations?.headers.indexOf("Status Undangan") ?? -1;
  const invitationKecamatanIndex = invitations?.headers.indexOf("Kecamatan") ?? -1;
  const invitationKecamatanOptions = useMemo(() => {
    if (!invitations || invitationKecamatanIndex < 0) return [];
    return Array.from(new Set(invitations.rows
      .map((row) => (row.values[invitationKecamatanIndex] || "").trim() || "-")))
      .sort((a, b) => a.localeCompare(b, "id"));
  }, [invitations, invitationKecamatanIndex]);

  const invitationStatusOptions = useMemo(() => {
    if (!invitations || invitationStatusIndex < 0) return [];
    return Array.from(new Set(invitations.rows
      .map((row) => (row.values[invitationStatusIndex] || "").trim())
      .filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, "id"));
  }, [invitations, invitationStatusIndex]);

  const invitationStatusCounts = useMemo(() => {
    if (!invitations || invitationStatusIndex < 0) return { accepted: 0, pending: 0 };
    return invitations.rows.reduce(
      (counts, row) => {
        const status = (row.values[invitationStatusIndex] || "").trim();
        if (isInvitationAccepted(status)) counts.accepted += 1;
        if (status.toLocaleUpperCase("id") === INVITATION_STATUS.pending) counts.pending += 1;
        return counts;
      },
      { accepted: 0, pending: 0 },
    );
  }, [invitations, invitationStatusIndex]);

  const invitationMonitoring = useMemo(() => {
    type KecamatanInvitationStats = {
      key: string;
      label: string;
      total: number;
      ideal: number;
      batas: number;
      ditawarkan: number;
      canceled: number;
      accepted: number;
      rejected: number;
      pending: number;
    };
    const emptyTotals = {
      total: 0,
      ideal: 0,
      batas: 0,
      ditawarkan: 0,
      canceled: 0,
      accepted: 0,
      rejected: 0,
      pending: 0,
    };
    const map = new Map<string, KecamatanInvitationStats>();
    if (!invitations || invitationKecamatanIndex < 0) {
      return { list: [], totals: emptyTotals };
    }
    const penawaranByKecamatan = new Map<
      string,
      { batas: number; ditawarkan: number }
    >();
    monitoring.list.forEach((item) => {
      const normalizedItemKey = normalizeKey(item.label);
      penawaranByKecamatan.set(normalizedItemKey, {
        batas: item.batas,
        ditawarkan: item.ditawarkan,
      });
    });

    invitations.rows.forEach((row) => {
      const rawKecamatan = (row.values[invitationKecamatanIndex] || "").trim();
      const key = normalizeKey(rawKecamatan) || "-";
      const label = normalizeKecamatanName(rawKecamatan) || "-";
      if (!map.has(key)) {
        const penawaran = penawaranByKecamatan.get(normalizeKey(label))
          ?? {
            batas: getIdealLimit(label),
            ditawarkan: 0,
          };
        map.set(key, {
          ...emptyTotals,
          key,
          label,
          ideal: getIdealTarget(label),
          batas: penawaran.batas,
          ditawarkan: penawaran.ditawarkan,
        });
      }

      const item = map.get(key)!;
      item.total += 1;
      const status = (row.values[invitationStatusIndex] || "").trim().toLocaleUpperCase("id");
      switch (status) {
        case INVITATION_STATUS.canceled:
          item.canceled += 1;
          break;
        case INVITATION_STATUS.accepted:
          item.accepted += 1;
          break;
        case INVITATION_STATUS.rejected:
          item.rejected += 1;
          break;
        case INVITATION_STATUS.pending:
          item.pending += 1;
          break;
      }
    });

    const list = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, "id"));
    const totals = list.reduce(
      (acc, item) => {
        acc.total += item.total;
        acc.ideal += item.ideal;
        acc.batas += item.batas;
        acc.ditawarkan += item.ditawarkan;
        acc.canceled += item.canceled;
        acc.accepted += item.accepted;
        acc.rejected += item.rejected;
        acc.pending += item.pending;
        return acc;
      },
      { ...emptyTotals },
    );
    return { list, totals };
  }, [invitations, invitationKecamatanIndex, invitationStatusIndex, monitoring.list]);

  const invitationMonitoringList = invitationMonitoring.list;
  const sortedInvitationMonitoringList = useMemo(() => {
    const direction = invitationMonitorSortDir === "asc" ? 1 : -1;
    return [...invitationMonitoringList].sort((a, b) => {
      if (invitationMonitorSortKey === "label") {
        const labelOrder = a.label.localeCompare(b.label, "id", { sensitivity: "base" });
        return direction * labelOrder || a.label.localeCompare(b.label, "id");
      }

      const value = (item: (typeof invitationMonitoringList)[number]) => {
        switch (invitationMonitorSortKey) {
          case "total": return item.total;
          case "progress": return pct(item.accepted, item.batas);
          case "batas": return item.batas;
          case "ditawarkan": return item.ditawarkan;
          case "canceled": return item.canceled;
          case "accepted": return item.accepted;
          case "rejected": return item.rejected;
          case "pending": return item.pending;
        }
      };
      const difference = (value(a) - value(b)) * direction;
      return difference || a.label.localeCompare(b.label, "id", { sensitivity: "base" });
    });
  }, [invitationMonitoringList, invitationMonitorSortDir, invitationMonitorSortKey]);

  const toggleInvitationMonitorSort = (key: InvitationMonitorSortKey) => {
    if (invitationMonitorSortKey === key) {
      setInvitationMonitorSortDir((direction) => (direction === "asc" ? "desc" : "asc"));
    } else {
      setInvitationMonitorSortKey(key);
      setInvitationMonitorSortDir(key === "label" ? "asc" : "desc");
    }
  };

  const renderInvitationMonitorSortIcon = (key: InvitationMonitorSortKey) => {
    if (invitationMonitorSortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 shrink-0 text-slate-400" />;
    }
    return invitationMonitorSortDir === "asc"
      ? <ArrowUp className="h-3 w-3 shrink-0 text-slate-700" />
      : <ArrowDown className="h-3 w-3 shrink-0 text-slate-700" />;
  };

  const toggleInvitationSort = (key: InvitationSortKey) => {
    if (invitationSortKey === key) {
      setInvitationSortDir((direction) => (direction === "asc" ? "desc" : "asc"));
    } else {
      setInvitationSortKey(key);
      setInvitationSortDir("asc");
    }
  };

  const renderInvitationSortIcon = (key: InvitationSortKey) => {
    if (invitationSortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 shrink-0 text-slate-400" />;
    }
    return invitationSortDir === "asc"
      ? <ArrowUp className="h-3 w-3 shrink-0 text-slate-700" />
      : <ArrowDown className="h-3 w-3 shrink-0 text-slate-700" />;
  };

  const filteredInvitations = useMemo(() => {
    if (!invitations) return [];
    const query = invitationSearch.trim().toLocaleLowerCase("id");
    return invitations.rows.filter((row) => {
      const status = invitationStatusIndex >= 0
        ? (row.values[invitationStatusIndex] || "").trim()
        : "";
      if (invitationStatusFilter !== "all" && status !== invitationStatusFilter) return false;
      const kecamatan = invitationKecamatanIndex >= 0
        ? ((row.values[invitationKecamatanIndex] || "").trim() || "-")
        : "-";
      if (invitationKecamatanFilter !== "all" && kecamatan !== invitationKecamatanFilter) return false;
      if (!query) return true;

      const searchValues = INVITATION_COLUMNS
        .map((header) => invitations.headers.indexOf(header))
        .filter((index) => index >= 0)
        .map((index) => row.values[index] || "");
      return searchValues.join(" ").toLocaleLowerCase("id").includes(query);
    });
  }, [
    invitations,
    invitationSearch,
    invitationKecamatanFilter,
    invitationKecamatanIndex,
    invitationStatusFilter,
    invitationStatusIndex,
  ]);

  const sortedInvitations = useMemo(() => {
    if (!invitationSortKey || !invitations) return filteredInvitations;
    const columnIndex = invitations.headers.indexOf(invitationSortKey);
    const direction = invitationSortDir === "asc" ? 1 : -1;
    return [...filteredInvitations].sort((left, right) => {
      const comparison = compareInvitationValues(
        columnIndex >= 0 ? left.values[columnIndex] || "" : "",
        columnIndex >= 0 ? right.values[columnIndex] || "" : "",
        invitationSortKey,
      );
      return comparison === 0
        ? left.rowNumber - right.rowNumber
        : direction * comparison;
    });
  }, [filteredInvitations, invitations, invitationSortDir, invitationSortKey]);

  const invitationTotalPages = Math.max(1, Math.ceil(filteredInvitations.length / invitationPageSize));
  const safeInvitationPage = Math.min(invitationPage, invitationTotalPages);
  const invitationPageStart = filteredInvitations.length === 0
    ? 0
    : (safeInvitationPage - 1) * invitationPageSize + 1;
  const invitationPageEnd = Math.min(filteredInvitations.length, safeInvitationPage * invitationPageSize);
  const pagedInvitations = useMemo(
    () => sortedInvitations.slice(
      (safeInvitationPage - 1) * invitationPageSize,
      safeInvitationPage * invitationPageSize,
    ),
    [sortedInvitations, safeInvitationPage, invitationPageSize],
  );

  useEffect(() => {
    setInvitationPage(1);
  }, [
    invitationSearch,
    invitationKecamatanFilter,
    invitationStatusFilter,
    invitationPageSize,
    invitationSortKey,
    invitationSortDir,
  ]);

  useEffect(() => {
    if (invitationPage !== safeInvitationPage) setInvitationPage(safeInvitationPage);
  }, [invitationPage, safeInvitationPage]);

  const updateAksiPJ = async (
    row: RowWithMeta,
    newValue: "belum" | "Ditawarkan" | "Tidak Ditawarkan",
    posisiBaruArg?: string
  ) => {
    const kecRaw = row[COL.alamatKecamatan] || "";
    if (!canUserEditKecamatan(userRole, kecRaw)) {
      window.alert("Anda tidak memiliki kewenangan mengubah data kecamatan ini.");
      return;
    }
    if (newValue === "Ditawarkan" && !row.__eligible) {
      window.alert("Mitra ini tidak termasuk dalam daftar Eligible dan tidak dapat ditawarkan.");
      return;
    }
    const sheetRow = row.__sheetRowNum;
    if (!sheetRow) return;

    const aksiValue = newValue === "belum" ? "" : newValue;
    const posisiBaruValue = newValue === "Ditawarkan" ? (posisiBaruArg ?? row[COL.posisiBaru] ?? "").trim() : "";
    if (newValue === "Ditawarkan" && !posisiBaruValue) {
      window.alert("Pilih Posisi Baru terlebih dahulu.");
      return;
    }

    const prevAksi = row[COL.aksiPJ] || "";
    const prevWaktu = row[COL.waktuAksi] || "";
    const prevPosisiBaru = row[COL.posisiBaru] || "";

    setSavingRow(sheetRow);
    try {
      const bridge = bridgeRef.current;
      if (!bridge) throw new Error("Koneksi Apps Script Mitra 2027 belum siap.");
      const result = await bridge.invoke<Mitra2027UpdateResult>("update", {
        sessionToken: user?.mitra2027SessionToken || "",
        rowNumber: sheetRow,
        status: aksiValue,
        position: posisiBaruValue,
      });
      if (!isMitra2027UpdateResult(result)) {
        throw new Error("Apps Script mengembalikan konfirmasi perubahan yang tidak valid.");
      }
      const waktuValue = result.waktuAksi;
      setRows((prev) =>
        prev.map((r) => {
          if (r.__sheetRowNum !== sheetRow) return r;
          const copy = [...r] as RowWithMeta;
          copy.__sheetRowNum = r.__sheetRowNum;
          copy[COL.aksiPJ] = aksiValue;
          copy[COL.waktuAksi] = waktuValue;
          copy[COL.posisiBaru] = posisiBaruValue;
          return copy;
        })
      );
      setPosisiDialogRow(null);
      setSelectedPosisiBaru("");
      setRevertConfirm(null);
    } catch (e: unknown) {
      console.error("Gagal menyimpan Aksi PJ:", e);
      // rollback
      setRows((prev) =>
        prev.map((r) => {
          if (r.__sheetRowNum !== sheetRow) return r;
          const copy = [...r] as RowWithMeta;
          copy.__sheetRowNum = r.__sheetRowNum;
          copy[COL.aksiPJ] = prevAksi;
          copy[COL.waktuAksi] = prevWaktu;
          copy[COL.posisiBaru] = prevPosisiBaru;
          return copy;
        })
      );
      const detail = e instanceof Error ? e.message : "Gagal menyimpan perubahan ke Google Sheets.";
      window.alert(detail);
    } finally {
      setSavingRow(null);
    }
  };

  const handleAksiChange = (row: RowWithMeta, val: "belum" | "Ditawarkan" | "Tidak Ditawarkan") => {
    const current = statusLabel(row[COL.aksiPJ] || "");
    if (val === "Ditawarkan") {
      setPosisiDialogRow(row);
      setSelectedPosisiBaru((row[COL.posisiBaru] || "").trim());
      return;
    }
    if (val === "Tidak Ditawarkan") {
      setRevertConfirm({ row, target: "Tidak Ditawarkan" });
      return;
    }
    if (current === "Ditawarkan" && val === "belum") {
      setRevertConfirm({ row, target: "belum" });
      return;
    }
    void updateAksiPJ(row, val);
  };

  const targetProgressColor = (offered: number, ideal: number, limit: number) => {
    if (offered > limit) return "bg-red-500";
    if (offered === ideal) return "bg-sky-500";
    if (offered > ideal) return "bg-green-500";
    return "bg-amber-500";
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-slate-700" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-slate-700" />
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mitra 2027</h1>
          <p className="text-slate-600">
            Halaman ini digunakan untuk pengelolaan rekrutmen Mitra 2027 berdasarkan database awal 2026,
            mencakup pemantauan progres penawaran per kecamatan serta penetapan Aksi PJ Kecamatan.
          </p>
        </div>
        <Button variant="outline" onClick={fetchData} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          Muat Ulang
        </Button>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-red-700">{error}</CardContent>
        </Card>
      )}

      <Tabs defaultValue="penawaran" className="space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="penawaran">Penawaran</TabsTrigger>
          <TabsTrigger value="monitoring-penawaran">Monitoring Penawaran</TabsTrigger>
          <TabsTrigger value="undangan">Undangan</TabsTrigger>
          <TabsTrigger value="monitoring-undangan">Monitoring Undangan</TabsTrigger>
        </TabsList>

        <TabsContent value="monitoring-penawaran" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Users className="h-5 w-5" /> Monitoring Progres per Kecamatan
              </CardTitle>
              <CardDescription>
                Progres penawaran dihitung dari keputusan <strong>Ditawarkan</strong> dan <strong>Tidak Ditawarkan</strong> terhadap total mitra per kecamatan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-7 gap-3">
                <div className="rounded-lg border p-3 bg-slate-50">
                  <div className="text-xs text-slate-500">Total</div>
                  <div className="text-xl font-semibold">{monitoring.totals.total}</div>
                </div>
                <div className="rounded-lg border p-3 bg-indigo-50 border-indigo-200">
                  <div className="text-xs text-indigo-700">Target Ideal</div>
                  <div className="text-xl font-semibold text-indigo-800">{monitoring.totals.ideal}</div>
                </div>
                <div className="rounded-lg border p-3 bg-violet-50 border-violet-200">
                  <div className="text-xs text-violet-700">Ideal+Cadangan</div>
                  <div className="text-xl font-semibold text-violet-800">{monitoring.totals.batas}</div>
                </div>
                <div className="rounded-lg border p-3 bg-green-50 border-green-200">
                  <div className="text-xs text-green-700 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Ditawarkan</div>
                  <div className="text-xl font-semibold text-green-800">{monitoring.totals.ditawarkan}</div>
                </div>
                <div className="rounded-lg border p-3 bg-red-50 border-red-200">
                  <div className="text-xs text-red-700 flex items-center gap-1"><XCircle className="h-3 w-3" /> Tidak Ditawarkan</div>
                  <div className="text-xl font-semibold text-red-800">{monitoring.totals.tidakDitawarkan}</div>
                </div>
                <div className="rounded-lg border p-3 bg-amber-50 border-amber-200">
                  <div className="text-xs text-amber-700 flex items-center gap-1"><Clock className="h-3 w-3" /> Belum</div>
                  <div className="text-xl font-semibold text-amber-800">{monitoring.totals.belum}</div>
                </div>
                <div className="rounded-lg border p-3 bg-blue-50 border-blue-200">
                  <div className="text-xs text-blue-700">Progres Penawaran</div>
                  {(() => {
                    const percent = pct(monitoring.totals.ditawarkan, monitoring.totals.batas);
                    return (
                      <>
                        <div className="text-xl font-semibold text-blue-800">{percent}%</div>
                        <div className="mt-2 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${targetProgressColor(monitoring.totals.ditawarkan, monitoring.totals.ideal, monitoring.totals.batas)}`}
                            style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-600 mt-1 leading-snug">
                          {monitoring.totals.ditawarkan} dari batas {monitoring.totals.batas}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="overflow-x-auto border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-100 hover:bg-slate-100 border-b border-slate-200">
                      <TableHead className="h-12 py-3 px-4 w-[56px] text-center font-semibold text-slate-700 whitespace-nowrap">No</TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("label")} className="inline-flex items-center gap-1.5 hover:text-slate-900">
                          Kecamatan {renderMonSortIcon("label")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 text-right font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("total")} className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 w-full">
                          Total {renderMonSortIcon("total")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 text-right font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("ditawarkan")} className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 w-full">
                          Ditawarkan {renderMonSortIcon("ditawarkan")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 text-right font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("tidakDitawarkan")} className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 w-full">
                          Tidak Ditawarkan {renderMonSortIcon("tidakDitawarkan")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 text-right font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("belum")} className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 w-full">
                          Belum {renderMonSortIcon("belum")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 text-right font-semibold text-indigo-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("ideal")} className="inline-flex items-center justify-end gap-1.5 hover:text-indigo-900 w-full">
                          Ideal {renderMonSortIcon("ideal")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 text-right font-semibold text-violet-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleMonSort("batas")} className="inline-flex items-center justify-end gap-1.5 hover:text-violet-900 w-full">
                          <span className="text-right leading-tight">Ideal +<br />Cadangan (10%)</span>
                          {renderMonSortIcon("batas")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap min-w-[220px]">
                        <button type="button" onClick={() => toggleMonSort("progres")} className="inline-flex items-center gap-1.5 hover:text-slate-900">
                          Progres Penawaran {renderMonSortIcon("progres")}
                        </button>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monitoring.list.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center text-slate-500 py-10">
                          {loading ? "Memuat data..." : "Tidak ada data."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      <>
                        {sortedMonitoringList.map((m, idx) => {
                          const percent = pct(m.ditawarkan, m.batas);
                          return (
                            <TableRow key={m.key} className="hover:bg-slate-50/70">
                              <TableCell className="text-center text-slate-600 font-medium py-2">{idx + 1}</TableCell>
                              <TableCell className="font-medium py-2">{m.label}</TableCell>
                              <TableCell className="text-right py-2">{m.total}</TableCell>
                              <TableCell className="text-right text-green-700 font-medium py-2">{m.ditawarkan}</TableCell>
                              <TableCell className="text-right text-red-700 py-2">{m.tidakDitawarkan}</TableCell>
                              <TableCell className="text-right text-amber-700 py-2">{m.belum}</TableCell>
                              <TableCell className="text-right text-indigo-700 font-medium py-2">{m.ideal || "-"}</TableCell>
                              <TableCell className="text-right text-violet-700 font-medium py-2">{m.batas || "-"}</TableCell>
                              <TableCell className="py-2">
                                <div className="flex items-center gap-3">
                                  <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all ${targetProgressColor(m.ditawarkan, m.ideal, m.batas)}`}
                                      style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                                    />
                                  </div>
                                  <span className="text-sm font-semibold text-slate-700 w-14 text-right tabular-nums">{percent}%</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  {m.ditawarkan} ditawarkan | batas {m.batas} | ideal {m.ideal}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                        {(() => {
                          const totalPercent = pct(monitoring.totals.ditawarkan, monitoring.totals.batas);
                          return (
                            <TableRow className="bg-slate-100/80 font-semibold border-t-2 border-slate-300 hover:bg-slate-100">
                              <TableCell className="text-center text-slate-700 py-2"></TableCell>
                              <TableCell className="text-slate-900 py-2">Jumlah</TableCell>
                              <TableCell className="text-right text-slate-900 py-2">{monitoring.totals.total}</TableCell>
                              <TableCell className="text-right text-green-700 py-2">{monitoring.totals.ditawarkan}</TableCell>
                              <TableCell className="text-right text-red-700 py-2">{monitoring.totals.tidakDitawarkan}</TableCell>
                              <TableCell className="text-right text-amber-700 py-2">{monitoring.totals.belum}</TableCell>
                              <TableCell className="text-right text-indigo-700 py-2">{monitoring.totals.ideal}</TableCell>
                              <TableCell className="text-right text-violet-700 py-2">{monitoring.totals.batas}</TableCell>
                              <TableCell className="py-2">
                                <div className="flex items-center gap-3">
                                  <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all ${targetProgressColor(monitoring.totals.ditawarkan, monitoring.totals.ideal, monitoring.totals.batas)}`}
                                      style={{ width: `${Math.min(100, Math.max(0, totalPercent))}%` }}
                                    />
                                  </div>
                                  <span className="text-sm font-semibold text-slate-900 w-14 text-right tabular-nums">{totalPercent}%</span>
                                </div>
                                <div className="text-[11px] text-slate-600 mt-1">
                                  {monitoring.totals.ditawarkan} ditawarkan | batas {monitoring.totals.batas} | ideal {monitoring.totals.ideal}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })()}
                      </>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monitoring-undangan" className="space-y-4">
          <Card className="shadow-sm">
            <CardHeader className="space-y-1 px-3 py-2.5">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" /> Monitoring Penerimaan Undangan per Kecamatan
              </CardTitle>
              <CardDescription className="text-xs leading-tight">
                Progres = <strong>DITERIMA (LOLOS) / Ideal + Cadangan (10%)</strong>.
                Status undangan lainnya dirinci pada kolom masing-masing.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 px-3 pb-3 pt-0">
              {!invitations ? (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  Data Undangan belum tersedia dari Apps Script. Terapkan deployment Apps Script terbaru
                  untuk membaca sheet Undangan.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-md border bg-slate-50 px-2 py-1.5">
                      <div className="text-[10px] leading-tight text-slate-500">Total Undangan</div>
                      <div className="text-lg font-semibold leading-tight tabular-nums">{invitationMonitoring.totals.total}</div>
                    </div>
                    <div className="rounded-md border border-green-200 bg-green-50 px-2 py-1.5">
                      <div className="flex items-center gap-1 text-[10px] leading-tight text-green-700">
                        <CheckCircle2 className="h-3 w-3" /> Sudah Diterima
                      </div>
                      <div className="text-lg font-semibold leading-tight tabular-nums text-green-800">
                        {invitationMonitoring.totals.accepted}
                      </div>
                    </div>
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5">
                      <div className="flex items-center gap-1 text-[10px] leading-tight text-amber-700">
                        <Clock className="h-3 w-3" /> Belum/Tidak Diterima
                      </div>
                      <div className="text-lg font-semibold leading-tight tabular-nums text-amber-800">
                        {invitationMonitoring.totals.total - invitationMonitoring.totals.accepted}
                      </div>
                    </div>
                    <div className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1.5">
                      <div className="text-[10px] leading-tight text-blue-700">Progres Penerimaan</div>
                      <div className="text-lg font-semibold leading-tight tabular-nums text-blue-800">
                        {pct(invitationMonitoring.totals.accepted, invitationMonitoring.totals.batas)}%
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-green-500 transition-all"
                          style={{
                            width: `${Math.min(100, pct(
                              invitationMonitoring.totals.accepted,
                              invitationMonitoring.totals.batas,
                            ))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-md border">
                    <Table className="table-fixed text-xs">
                      <TableHeader>
                        <TableRow className="h-auto bg-slate-50 hover:bg-slate-50">
                          <TableHead className="w-8 px-1 py-1 text-center text-[10px] leading-tight">No</TableHead>
                          {([
                            ["label", "Kecamatan", "w-[110px] text-left"],
                            ["batas", "Ideal + Cadangan (10%)", "w-[105px] text-right"],
                            ["ditawarkan", "Ditawarkan", "w-[78px] text-right"],
                            ["total", "Total Undangan", "w-[58px] text-right"],
                            ["canceled", "DIBATALKAN SATKER", "w-[88px] text-right"],
                            ["accepted", "DITERIMA (LOLOS)", "w-[88px] text-right"],
                            ["rejected", "DITOLAK KANDIDAT", "w-[88px] text-right"],
                            ["pending", "MENUNGGU RESPON", "w-[88px] text-right"],
                            ["progress", "Progres Penerimaan", "w-[140px] text-left"],
                          ] as const).map(([key, label, alignment]) => (
                            <TableHead
                              key={key}
                              className={`${alignment} whitespace-normal px-1.5 py-1 text-[9px] leading-tight`}
                              aria-sort={invitationMonitorSortKey === key
                                ? invitationMonitorSortDir === "asc" ? "ascending" : "descending"
                                : "none"}
                            >
                              <button
                                type="button"
                                onClick={() => toggleInvitationMonitorSort(key)}
                                className={`inline-flex w-full items-center gap-1 hover:text-slate-900 ${
                                  alignment.includes("right") ? "justify-end" : "justify-start"
                                }`}
                              >
                                <span>{label}</span> {renderInvitationMonitorSortIcon(key)}
                              </button>
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedInvitationMonitoringList.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={10} className="py-8 text-center text-slate-500">
                              {loading ? "Memuat data..." : "Tidak ada data undangan."}
                            </TableCell>
                          </TableRow>
                        ) : (
                          <>
                            {sortedInvitationMonitoringList.map((item, index) => {
                              const percent = pct(item.accepted, item.batas);
                              return (
                                <TableRow key={item.key}>
                                  <TableCell className="px-1 py-1 text-center tabular-nums text-slate-600">{index + 1}</TableCell>
                                  <TableCell className="px-2 py-1 font-medium">{item.label}</TableCell>
                                  <TableCell className="px-1.5 py-1 text-right tabular-nums text-violet-700">{item.batas}</TableCell>
                                  <TableCell className="px-1.5 py-1 text-right font-medium tabular-nums text-green-700">{item.ditawarkan}</TableCell>
                                  <TableCell className="px-1.5 py-1 text-right tabular-nums">{item.total}</TableCell>
                                  <TableCell className="px-1.5 py-1 text-right tabular-nums">{item.canceled}</TableCell>
                                  <TableCell className="px-1.5 py-1 text-right font-medium tabular-nums text-green-700">
                                    {item.accepted}
                                  </TableCell>
                                  <TableCell className="px-1.5 py-1 text-right tabular-nums">{item.rejected}</TableCell>
                                  <TableCell className="px-1.5 py-1 text-right tabular-nums">{item.pending}</TableCell>
                                  <TableCell className="px-2 py-1">
                                    <div className="flex items-center gap-1.5">
                                      <div
                                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"
                                        role="progressbar"
                                        aria-label={`Undangan diproses di Kecamatan ${item.label}`}
                                        aria-valuemin={0}
                                        aria-valuemax={item.batas}
                                        aria-valuenow={item.accepted}
                                      >
                                        <div
                                          className="h-full rounded-full bg-green-500 transition-all"
                                          style={{ width: `${percent}%` }}
                                        />
                                      </div>
                                      <span className="w-12 text-right text-xs font-semibold tabular-nums text-slate-700">
                                        {percent}%
                                      </span>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                            <TableRow className="h-auto border-t border-slate-300 bg-slate-100/80 font-semibold">
                              <TableCell />
                              <TableCell className="px-2 py-1">Jumlah</TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums text-violet-700">
                                {invitationMonitoring.totals.batas}
                              </TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums text-green-700">
                                {invitationMonitoring.totals.ditawarkan}
                              </TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums">
                                {invitationMonitoring.totals.total}
                              </TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums">
                                {invitationMonitoring.totals.canceled}
                              </TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums text-green-700">
                                {invitationMonitoring.totals.accepted}
                              </TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums">
                                {invitationMonitoring.totals.rejected}
                              </TableCell>
                              <TableCell className="px-1.5 py-1 text-right tabular-nums">
                                {invitationMonitoring.totals.pending}
                              </TableCell>
                              <TableCell className="px-2 py-1 text-xs text-slate-700">
                                {pct(invitationMonitoring.totals.accepted, invitationMonitoring.totals.batas)}%
                                {" selesai diproses"}
                              </TableCell>
                            </TableRow>
                          </>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="undangan" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Daftar Undangan</CardTitle>
              <CardDescription>
                Riwayat undangan dibaca dari sheet Undangan. Data PJ Kecamatan dibatasi ke wilayahnya
                berdasarkan email kandidat di GABUNG-2026; nama membantu jika email cocok di beberapa kecamatan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!invitations ? (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  Data Undangan belum tersedia dari Apps Script. Terapkan deployment Apps Script terbaru
                  untuk membaca sheet Undangan.
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border bg-slate-50 p-3">
                      <div className="text-xs text-slate-500">Undangan diberikan</div>
                      <div className="text-xl font-semibold tabular-nums">{invitations.rows.length}</div>
                    </div>
                    <div className="rounded-lg border bg-slate-50 p-3">
                      <div className="text-xs text-slate-500">Undangan diterima</div>
                      <div className="text-xl font-semibold tabular-nums">{invitationStatusCounts.accepted}</div>
                    </div>
                    <div className="rounded-lg border bg-slate-50 p-3">
                      <div className="text-xs text-slate-500">Undangan menunggu</div>
                      <div className="text-xl font-semibold tabular-nums">{invitationStatusCounts.pending}</div>
                    </div>
                    <div className="rounded-lg border bg-slate-50 p-3">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5" /> Waktu pembaruan sheet
                      </div>
                      <div className="mt-1 text-sm font-semibold">
                        {invitations.updatedAt || "Tidak tercantum di sheet"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 md:flex-row">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={invitationSearch}
                        onChange={(event) => setInvitationSearch(event.target.value)}
                        placeholder="Cari ID, nama, kecamatan, posisi, atau status..."
                        className="pl-9"
                      />
                    </div>
                    <Select value={invitationKecamatanFilter} onValueChange={setInvitationKecamatanFilter}>
                      <SelectTrigger className="w-full md:w-56">
                        <SelectValue placeholder="Semua kecamatan" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Semua kecamatan</SelectItem>
                        {invitationKecamatanOptions.map((kecamatan) => (
                          <SelectItem key={kecamatan} value={kecamatan}>{kecamatan}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={invitationStatusFilter} onValueChange={setInvitationStatusFilter}>
                      <SelectTrigger className="w-full md:w-64">
                        <SelectValue placeholder="Semua status undangan" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Semua status undangan</SelectItem>
                        {invitationStatusOptions.map((status) => (
                          <SelectItem key={status} value={status}>{status}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-2 text-sm text-slate-600 md:flex-row md:items-center md:justify-between">
                    <div>
                      Menampilkan <strong>{invitationPageStart}-{invitationPageEnd}</strong> dari{" "}
                      <strong>{filteredInvitations.length}</strong> undangan
                      {filteredInvitations.length !== invitations.rows.length
                        && <> (difilter dari <strong>{invitations.rows.length}</strong> total)</>}.
                    </div>
                    <div className="flex items-center gap-2">
                      <span>Baris per halaman:</span>
                      <Select
                        value={String(invitationPageSize)}
                        onValueChange={(value) => setInvitationPageSize(Number(value))}
                      >
                        <SelectTrigger className="h-8 w-[80px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="20">20</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                          <SelectItem value="100">100</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-b border-slate-200 bg-slate-100 hover:bg-slate-100">
                          {INVITATION_SORT_COLUMNS.map((column) => (
                            <TableHead
                              key={column}
                              className={`whitespace-nowrap px-4 py-3 font-semibold text-slate-700 ${
                                column === "No" ? "text-center" : ""
                              }`}
                              aria-sort={invitationSortKey === column
                                ? invitationSortDir === "asc" ? "ascending" : "descending"
                                : "none"}
                            >
                              <button
                                type="button"
                                onClick={() => toggleInvitationSort(column)}
                                className={`inline-flex items-center gap-1.5 hover:text-slate-900 ${
                                  column === "No" ? "justify-center" : ""
                                }`}
                              >
                                {column}
                                {renderInvitationSortIcon(column)}
                              </button>
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loading ? (
                          <TableRow>
                            <TableCell colSpan={INVITATION_COLUMNS.length + 1} className="py-10 text-center text-slate-500">
                              Memuat data undangan...
                            </TableCell>
                          </TableRow>
                        ) : pagedInvitations.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={INVITATION_COLUMNS.length + 1} className="py-10 text-center text-slate-500">
                              Tidak ada data undangan yang sesuai.
                            </TableCell>
                          </TableRow>
                        ) : (
                          pagedInvitations.map((row) => {
                            return (
                              <TableRow key={row.rowNumber} className="align-top">
                                <TableCell className="px-4 py-3 text-center tabular-nums">
                                  {row.values[invitations.headers.indexOf("No")] || "-"}
                                </TableCell>
                                {INVITATION_COLUMNS.map((column) => {
                                  const value = row.values[invitations.headers.indexOf(column)] || "";
                                  return (
                                    <TableCell key={column} className="max-w-[280px] px-4 py-3">
                                      {column === "Status Undangan" && value
                                        ? <Badge variant="outline" className="whitespace-nowrap">{value}</Badge>
                                        : <span className="whitespace-pre-wrap">{value || "-"}</span>}
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="text-sm text-slate-600">
                      Halaman <strong>{safeInvitationPage}</strong> dari <strong>{invitationTotalPages}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setInvitationPage((current) => Math.max(1, current - 1))}
                        disabled={safeInvitationPage <= 1 || loading}
                      >
                        <ChevronLeft className="mr-1 h-4 w-4" /> Sebelumnya
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setInvitationPage((current) => Math.min(invitationTotalPages, current + 1))}
                        disabled={safeInvitationPage >= invitationTotalPages || loading}
                      >
                        Berikutnya <ChevronRight className="ml-1 h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="penawaran" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Detail Mitra Kepka 2026</CardTitle>
              <CardDescription>
                {canEditAny
                  ? "Silakan tentukan Aksi PJ Kecamatan untuk mencatat keputusan penawaran. Setiap perubahan akan tersimpan beserta jejak waktu secara otomatis."
                  : "Anda memiliki akses lihat. Perubahan Aksi PJ Kecamatan hanya dapat dilakukan oleh PJ Kecamatan terkait, PPK, atau Administrator."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {unmatchedEligible.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="border-amber-400 bg-amber-100 text-amber-900">
                      Perlu cek manual: {unmatchedEligible.length}
                    </Badge>
                    <span className="text-sm">
                      Nama di sheet Eligible belum cocok dengan baris GABUNG-2026 dan tidak otomatis dianggap eligible.
                    </span>
                  </div>
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium">Tampilkan daftar nama dan lokasi</summary>
                    <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
                      {unmatchedEligible.map((record) => (
                        <li key={record.rowNumber} className="flex flex-wrap gap-x-2">
                          <span className="font-medium">{record.name || "(Nama kosong)"}</span>
                          <span>{formatAlamat(record.kecamatan, record.desa) || "(Lokasi kosong)"}</span>
                          <span className="text-amber-800">Baris Eligible {record.rowNumber}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              )}
              {penawaranTarget.ideal > 0 && (
                (() => {
                  const offered = penawaranTarget.ditawarkan;
                  const scale = Math.max(penawaranTarget.batas, offered, 1);
                  const idealPosition = (penawaranTarget.ideal / scale) * 100;
                  const limitPosition = (penawaranTarget.batas / scale) * 100;
                  const isOverLimit = offered > penawaranTarget.batas;
                  const isAtIdeal = offered === penawaranTarget.ideal;
                  const isWithinTolerance = offered > penawaranTarget.ideal && offered <= penawaranTarget.batas;
                  const barColor = targetProgressColor(offered, penawaranTarget.ideal, penawaranTarget.batas);
                  const statusText = isOverLimit
                    ? `Melampaui batas +${offered - penawaranTarget.batas}`
                    : isAtIdeal
                      ? "Target ideal terpenuhi"
                      : isWithinTolerance
                        ? `Cadangan +${offered - penawaranTarget.ideal}`
                        : `Di bawah target -${penawaranTarget.ideal - offered}`;
                  const statusColor = isOverLimit
                    ? "text-red-700"
                    : isAtIdeal
                      ? "text-sky-700"
                      : isWithinTolerance
                        ? "text-green-700"
                        : "text-amber-700";
                  return (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-white p-3 md:flex-nowrap md:p-4">
                      <div className="shrink-0 text-sm font-medium text-slate-700">
                        Ditawarkan <span className="font-bold tabular-nums text-slate-900">{offered}</span>
                      </div>
                      <div className="relative min-w-[140px] flex-1">
                        <div
                          className="h-3 w-full overflow-hidden rounded-full bg-slate-100"
                          role="progressbar"
                          aria-label="Jumlah mitra ditawarkan terhadap target kecamatan"
                          aria-valuenow={offered}
                          aria-valuemin={0}
                          aria-valuemax={penawaranTarget.batas}
                        >
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.min(100, (offered / scale) * 100)}%` }}
                          />
                        </div>
                        <span
                          className="absolute -top-1 h-5 w-0.5 bg-indigo-700"
                          style={{ left: `${idealPosition}%` }}
                          title={`Target Ideal: ${penawaranTarget.ideal}`}
                        />
                        <span
                          className="absolute -top-1 h-5 w-0.5 bg-violet-700"
                          style={{ left: `${limitPosition}%` }}
                          title={`Batas +10%: ${penawaranTarget.batas}`}
                        />
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="text-indigo-700">Ideal {penawaranTarget.ideal}</span>
                        <span className="text-violet-700">Batas {penawaranTarget.batas}</span>
                        <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                      </div>
                    </div>
                  );
                })()
              )}
              <div className="space-y-3">
                <div className="flex flex-col md:flex-row md:flex-wrap gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama, SOBAT ID, kecamatan, desa, posisi baru..."
                      className="pl-9"
                    />
                  </div>
                  <Select value={filterKec} onValueChange={setFilterKec}>
                    <SelectTrigger className="w-full md:w-56">
                      <SelectValue placeholder="Semua Kecamatan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Kecamatan</SelectItem>
                      {myKecamatanKeys.length > 1 && (
                        <SelectItem value="__mine__">Kecamatan Saya</SelectItem>
                      )}
                      {kecamatanOptions.map((k) => (
                        <SelectItem key={k.key} value={k.key}>
                          {k.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-full md:w-52">
                      <SelectValue placeholder="Semua Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Status Aksi PJ Kecamatan</SelectItem>
                      <SelectItem value="belum">Belum</SelectItem>
                      <SelectItem value="Ditawarkan">Ditawarkan</SelectItem>
                      <SelectItem value="Tidak Ditawarkan">Tidak Ditawarkan</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={filterPendidikan} onValueChange={setFilterPendidikan}>
                    <SelectTrigger className="w-full md:w-52">
                      <SelectValue placeholder="Semua Pendidikan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Pendidikan</SelectItem>
                      {pendidikanOptions.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={filterEligible} onValueChange={(value) => setFilterEligible(value as "all" | "eligible" | "notEligible")}>
                    <SelectTrigger className="w-full md:w-48">
                      <SelectValue placeholder="Semua Eligible" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Eligible</SelectItem>
                      <SelectItem value="eligible">Eligible</SelectItem>
                      <SelectItem value="notEligible">Tidak Eligible</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-slate-600">Filter cepat:</span>
                  <Button
                    type="button"
                    variant={filterStatus === "belum" ? "default" : "outline"}
                    size="sm"
                    className={filterStatus === "belum" ? "bg-amber-600 hover:bg-amber-700 text-white" : ""}
                    onClick={() => setFilterStatus("belum")}
                  >
                    Belum diproses
                  </Button>
                  <Button
                    type="button"
                    variant={filterStatus === "all" ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => setFilterStatus("all")}
                  >
                    Semua status
                  </Button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 text-sm text-slate-600">
                <div>
                  Menampilkan <strong>{filteredRows.length === 0 ? 0 : pageStart}-{pageEnd}</strong> dari <strong>{filteredRows.length}</strong> data
                  {filteredRows.length !== rows.length && <> (difilter dari <strong>{rows.length}</strong> total)</>}.
                </div>
                <div className="flex items-center gap-2">
                  <span>Baris per halaman:</span>
                  <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                    <SelectTrigger className="h-8 w-[80px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="overflow-x-auto border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-100 hover:bg-slate-100 border-b border-slate-200">
                      <TableHead className="h-12 py-3 px-4 w-[56px] text-center font-semibold text-slate-700 whitespace-nowrap">No</TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleSort("nama")} className="inline-flex items-center gap-1.5 hover:text-slate-900">
                          Nama Lengkap {renderSortIcon("nama")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">Posisi</TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleSort("alamat")} className="inline-flex items-center gap-1.5 hover:text-slate-900">
                          Alamat {renderSortIcon("alamat")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap text-center">
                        <button type="button" onClick={() => toggleSort("umur")} className="inline-flex items-center justify-center gap-1.5 hover:text-slate-900 w-full">
                          Umur {renderSortIcon("umur")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap text-center">JK</TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                        <button type="button" onClick={() => toggleSort("pendidikan")} className="inline-flex items-center gap-1.5 hover:text-slate-900">
                          Pendidikan {renderSortIcon("pendidikan")}
                        </button>
                      </TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">No Telp</TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">Aksi PJ Kecamatan</TableHead>
                      <TableHead className="h-12 py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">Posisi Baru</TableHead>
                      <TableHead className="h-12 py-3 px-4 w-[70px] font-semibold text-slate-700 whitespace-nowrap">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                          <div className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat data...</div>
                        </TableCell>
                      </TableRow>
                    ) : filteredRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                          Tidak ada data yang sesuai filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pagedRows.map((r, idx) => {
                        const st = statusLabel(r[COL.aksiPJ] || "");
                        const kecRaw = r[COL.alamatKecamatan] || "";
                        const editable = canUserEditKecamatan(userRole, kecRaw);
                        const isSaving = savingRow === r.__sheetRowNum;
                        const selectValue = st === "Belum" ? "belum" : st;
                        return (
                          <TableRow key={`${r.__sheetRowNum}-${r[COL.sobatId] || ""}`}>
                            <TableCell className="text-center text-slate-600 font-medium">{pageStart + idx}</TableCell>
                            <TableCell className="py-3">
                              <div className="leading-snug">
                                <div className="flex items-center gap-2">
                                  <div className="font-medium text-slate-900">{r[COL.nama] || "-"}</div>
                                  {r.__eligible ? (
                                    <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700">
                                      Eligible
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="border-slate-300 bg-slate-100 text-slate-600">
                                      Tidak Eligible
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">{(r[COL.sobatId] || "").trim() || "-"}</div>
                              </div>
                            </TableCell>
                            <TableCell className="py-3">{r[COL.posisi] || "-"}</TableCell>
                            <TableCell className="py-3">
                              {(() => {
                                const kec = (r[COL.alamatKecamatan] || "").trim();
                                const desa = (r[COL.alamatDesa] || "").trim();
                                if (!kec && !desa) return "-";
                                return (
                                  <div className="leading-snug">
                                    <div className="text-slate-900">{kec || "-"}</div>
                                    <div className="text-xs text-slate-500 mt-0.5">{desa || "-"}</div>
                                  </div>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="py-3 text-center">{r[COL.umur] || "-"}</TableCell>
                            <TableCell className="py-3 text-center">{r[COL.jenisKelamin] || "-"}</TableCell>
                            <TableCell className="py-3">{r[COL.pendidikan] || "-"}</TableCell>
                            <TableCell className="whitespace-nowrap py-3">
                              {(() => {
                                const phone = (r[COL.noTelp] || "").trim();
                                if (!phone) return "-";
                                const waHref = toWaHref(phone);
                                return (
                                  <div className="flex items-center gap-2">
                                    <span>{phone}</span>
                                    {waHref && (
                                      <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:opacity-90 transition-opacity"
                                        title={`WhatsApp ${phone}`}
                                      >
                                        <WhatsAppIcon className="h-6 w-6" />
                                        <span className="sr-only">WhatsApp</span>
                                      </a>
                                    )}
                                  </div>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="min-w-[210px]">
                              <div className="flex items-center gap-2">
                                <Select
                                  value={selectValue}
                                  onValueChange={(val) => handleAksiChange(r, val as "belum" | "Ditawarkan" | "Tidak Ditawarkan")}
                                  disabled={!editable || isSaving}
                                >
                                  <SelectTrigger className="h-8">
                                    <SelectValue placeholder="Belum" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {AKSI_OPTIONS.map((opt) => (
                                      <SelectItem key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                {isSaving && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
                                {!editable && (
                                  <Badge
                                    variant="outline"
                                    className="p-1 border-amber-300 bg-amber-50 text-red-600 shadow-sm"
                                    title="Akses hanya baca"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    <span className="sr-only">Akses hanya baca</span>
                                  </Badge>
                                )}
                              </div>
                              {r[COL.waktuAksi] && (
                                <div className="text-[11px] text-slate-500 mt-1 leading-snug">{r[COL.waktuAksi]}</div>
                              )}
                            </TableCell>
                            <TableCell className="py-3">
                              {(() => {
                                const pb = (r[COL.posisiBaru] || "").trim();
                                const stNow = statusLabel(r[COL.aksiPJ] || "");
                                if (stNow === "Ditawarkan" && editable) {
                                  return (
                                    <button
                                      type="button"
                                      className="text-left hover:underline underline-offset-2"
                                      onClick={() => {
                                        setPosisiDialogRow(r);
                                        setSelectedPosisiBaru(pb);
                                      }}
                                      title="Pilih/ubah Posisi Baru"
                                    >
                                      {pb ? <span className="font-medium text-slate-800">{pb}</span> : <span className="text-amber-700">Pilih posisi</span>}
                                    </button>
                                  );
                                }
                                if (stNow === "Tidak Ditawarkan") {
                                  return (
                                    <span title="Tidak Ditawarkan">
                                      <XCircle className="h-5 w-5 text-red-600" aria-label="Tidak Ditawarkan" />
                                    </span>
                                  );
                                }
                                return pb ? <span className="font-medium text-slate-800">{pb}</span> : "-";
                              })()}
                            </TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon" onClick={() => setDetailRow(r)} title="Lihat detail">
                                <Eye className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="text-sm text-slate-600">
                  Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1 || loading}
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" /> Sebelumnya
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages || loading}
                  >
                    Berikutnya <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!revertConfirm} onOpenChange={(open) => !open && setRevertConfirm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Konfirmasi Perubahan Status</DialogTitle>
            <DialogDescription className="text-sm text-slate-600">
              {revertConfirm?.target === "Tidak Ditawarkan" ? (
                <>
                  <span className="block">Apakah Anda yakin ingin menetapkan status <strong>Tidak Ditawarkan</strong>?</span>
                  <span className="block mt-1">Mitra ini tidak akan dapat mengikuti kegiatan di tahun 2027.</span>
                </>
              ) : (
                <span className="block">
                  Apakah Anda yakin ingin mengubah status dari <strong>Ditawarkan</strong> menjadi <strong>Belum</strong>? Posisi Baru dan Waktu Aksi akan dikosongkan.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          {revertConfirm && (
            <div className={`rounded-md border px-3 py-2 text-sm ${revertConfirm.target === "Tidak Ditawarkan" ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
              <div className="font-medium">{revertConfirm.row[COL.nama] || "-"}</div>
              <div className={revertConfirm.target === "Tidak Ditawarkan" ? "text-red-800" : "text-amber-800"}>
                SOBAT ID: {revertConfirm.row[COL.sobatId] || "-"}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevertConfirm(null)}
              disabled={revertConfirm ? savingRow === revertConfirm.row.__sheetRowNum : false}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={revertConfirm?.target === "Tidak Ditawarkan" ? "destructive" : "default"}
              className={revertConfirm?.target === "belum" ? "bg-amber-600 hover:bg-amber-700 text-white" : ""}
              onClick={() => {
                if (revertConfirm) void updateAksiPJ(revertConfirm.row, revertConfirm.target);
              }}
              disabled={revertConfirm ? savingRow === revertConfirm.row.__sheetRowNum : false}
            >
              {revertConfirm && savingRow === revertConfirm.row.__sheetRowNum ? (
                <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...</span>
              ) : revertConfirm?.target === "Tidak Ditawarkan" ? (
                "Ya, Tetapkan Tidak Ditawarkan"
              ) : (
                "Ya, Ubah ke Belum"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!posisiDialogRow}
        onOpenChange={(open) => {
          if (!open) {
            setPosisiDialogRow(null);
            setSelectedPosisiBaru("");
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pilih Posisi Baru</DialogTitle>
            <DialogDescription>
              {posisiDialogRow
                ? `Tentukan Posisi Baru untuk ${posisiDialogRow[COL.nama] || "-"} (SOBAT ID: ${posisiDialogRow[COL.sobatId] || "-"}) saat ditawarkan.`
                : "Pilih posisi baru untuk mitra yang ditawarkan."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {POSISI_BARU_OPTIONS.map((opt) => {
              const selected = selectedPosisiBaru === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSelectedPosisiBaru(opt.value)}
                  aria-pressed={selected}
                  className={`min-h-[48px] rounded-2xl border px-3 py-2 text-sm font-medium text-center leading-snug transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-1 ${
                    selected
                      ? "bg-blue-600 text-white border-blue-600 ring-2 ring-blue-300 ring-offset-1 shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPosisiDialogRow(null);
                setSelectedPosisiBaru("");
              }}
              disabled={savingRow === posisiDialogRow?.__sheetRowNum}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (posisiDialogRow) void updateAksiPJ(posisiDialogRow, "Ditawarkan", selectedPosisiBaru);
              }}
              disabled={!selectedPosisiBaru || (posisiDialogRow ? savingRow === posisiDialogRow.__sheetRowNum : false)}
            >
              {posisiDialogRow && savingRow === posisiDialogRow.__sheetRowNum ? (
                <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...</span>
              ) : (
                "Simpan"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detailRow} onOpenChange={(open) => !open && setDetailRow(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detail Data Mitra</DialogTitle>
            <DialogDescription>
              {detailRow ? `${detailRow[COL.nama] || "-"} (SOBAT ID: ${detailRow[COL.sobatId] || "-"})` : ""}
            </DialogDescription>
          </DialogHeader>
          {detailRow && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {(headers.length ? headers : Array.from({ length: detailRow.length }, (_, i) => `Kolom ${i + 1}`)).map(
                (h, idx) => {
                  const label = h || `Kolom ${idx + 1}`;
                  const value = detailRow[idx] ?? "";
                  return (
                    <div key={`${label}-${idx}`} className="border-b border-slate-100 py-1.5">
                      <div className="text-xs font-medium text-slate-500">{label}</div>
                      <div className="text-slate-900 break-words whitespace-pre-wrap">{value || "-"}</div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
