import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Building2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Shuffle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import {
  normalizeIdentity,
  usernameFromEmail,
} from "@/lib/master-organik";
import { invokeSensusKbliAppsScript } from "@/lib/sensus-kbli-apps-script";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SPREADSHEET_ID = "1hWGq4d762YKO2nD9j9I-Ohub7yJbSFMIA3y0H_WWgvM";
const SHEET_NAME = "Sheet1";
const EXPECTED_FINAL_HEADERS = ["KBLI Final", "Judul KBLI Final"] as const;
const VERIFIED_PREFIX = "Terverifikasi - ";
const KBLI_SECTION_RANGES = [
  { start: 1, end: 3, section: "A" },
  { start: 5, end: 9, section: "B" },
  { start: 10, end: 33, section: "C" },
  { start: 35, end: 35, section: "D" },
  { start: 36, end: 39, section: "E" },
  { start: 41, end: 43, section: "F" },
  { start: 45, end: 47, section: "G" },
  { start: 49, end: 53, section: "H" },
  { start: 55, end: 56, section: "I" },
  { start: 58, end: 63, section: "J" },
  { start: 64, end: 66, section: "K" },
  { start: 68, end: 68, section: "L" },
  { start: 69, end: 75, section: "M" },
  { start: 77, end: 82, section: "N" },
  { start: 84, end: 84, section: "O" },
  { start: 85, end: 85, section: "P" },
  { start: 86, end: 88, section: "Q" },
  { start: 90, end: 93, section: "R" },
  { start: 94, end: 96, section: "S" },
  { start: 97, end: 98, section: "T" },
  { start: 99, end: 99, section: "U" },
] as const;

interface KbliSuggestion {
  code: string;
  title: string;
}

interface KbliRecord {
  rowNumber: number;
  assignmentId: string;
  businessName: string;
  commercialName: string;
  originalCategory: string;
  staffKbliCode: string;
  staffKbliTitle: string;
  mainActivity: string;
  product: string;
  suggestions: KbliSuggestion[];
  verificationStatus: string;
  finalKbliCode: string;
  finalKbliTitle: string;
}

interface KbliSheetData {
  headers: string[];
  records: KbliRecord[];
}

const cellText = (row: string[], index: number): string =>
  String(row[index] ?? "").trim();

const getSafeHttpUrl = (value: string): string | null => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

const isVerified = (status: string): boolean =>
  status.trim().toLowerCase().startsWith(VERIFIED_PREFIX.toLowerCase());

const getKbliSection = (code: string): string | null => {
  const digits = code.replace(/\D/g, "");
  if (digits.length < 2) return null;

  const division = Number(digits.slice(0, 2));
  return KBLI_SECTION_RANGES.find(
    (range) => division >= range.start && division <= range.end,
  )?.section ?? null;
};

const shuffleRecords = (records: KbliRecord[]): KbliRecord[] => {
  const shuffled = [...records];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
};

const fetchKbliSheet = async (sessionToken: string): Promise<KbliSheetData> => {
  const data = await invokeSensusKbliAppsScript<{
    headers: string[];
    rows: Array<{ rowNumber: number; values: string[] }>;
  }>("read", { sessionToken });
  if (!Array.isArray(data.headers) || !Array.isArray(data.rows)) {
    throw new Error("Apps Script mengembalikan format data Kalkulator KBLI yang tidak valid.");
  }

  const records = data.rows.map(({ rowNumber, values }): KbliRecord => {
    if (!Number.isInteger(rowNumber) || rowNumber < 2 || !Array.isArray(values)) {
      throw new Error("Apps Script mengembalikan nomor baris Kalkulator KBLI yang tidak valid.");
    }
    return {
      rowNumber,
      assignmentId: cellText(values, 0),
      businessName: cellText(values, 2),
      commercialName: cellText(values, 3),
      originalCategory: cellText(values, 6),
      staffKbliCode: cellText(values, 7),
      staffKbliTitle: cellText(values, 8),
      mainActivity: cellText(values, 11),
      product: cellText(values, 12),
      suggestions: Array.from({ length: 5 }, (_, suggestionIndex) => ({
        code: cellText(values, 13 + suggestionIndex * 2),
        title: cellText(values, 14 + suggestionIndex * 2),
      })),
      verificationStatus: cellText(values, 24),
      finalKbliCode: cellText(values, 25),
      finalKbliTitle: cellText(values, 26),
    };
  }).filter((record) =>
    record.assignmentId
    || record.businessName
    || record.commercialName
    || record.staffKbliCode
    || record.mainActivity
  );

  return { headers: data.headers, records };
};

const getFinalSelection = (
  record: KbliRecord,
  choice: string,
  manualCode: string,
  manualTitle: string,
): KbliSuggestion | null => {
  if (choice === "keep") {
    return { code: record.staffKbliCode, title: record.staffKbliTitle };
  }
  if (choice === "custom") {
    return { code: manualCode.trim(), title: manualTitle.trim() };
  }

  const match = choice.match(/^suggestion-(\d)$/);
  if (!match) return null;
  return record.suggestions[Number(match[1])] ?? null;
};

export default function KalkulatorKBLI() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("calculator");
  const [selectedRowNumber, setSelectedRowNumber] = useState<number | null>(null);
  const [choice, setChoice] = useState("keep");
  const [manualCode, setManualCode] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [isPickingSample, setIsPickingSample] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRenamingHeaders, setIsRenamingHeaders] = useState(false);

  const sheetQuery = useQuery({
    queryKey: ["kbli-review-sheet", SPREADSHEET_ID, SHEET_NAME, user?.username],
    enabled: Boolean(user?.sensusKbliSessionToken),
    queryFn: () => {
      if (!user?.sensusKbliSessionToken) {
        throw new Error("Sesi Apps Script Kalkulator KBLI tidak tersedia. Silakan masuk kembali.");
      }
      return fetchKbliSheet(user.sensusKbliSessionToken);
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const sheetData = sheetQuery.data;
  const records = useMemo(() => sheetData?.records ?? [], [sheetData?.records]);
  const masterOrganikNamesQuery = useQuery({
    queryKey: ["kbli-verifier-master-organik", user?.satker, user?.username],
    enabled: Boolean(user?.sensusKbliSessionToken),
    queryFn: async () => {
      const sessionToken = user?.sensusKbliSessionToken;
      if (!sessionToken) {
        throw new Error("Sesi Apps Script Kalkulator KBLI tidak tersedia. Silakan masuk kembali.");
      }
      const result = await invokeSensusKbliAppsScript<{
        entries: Array<{ username: string; name: string }>;
      }>("readMasterOrganik", { sessionToken });
      if (!Array.isArray(result.entries)) {
        throw new Error("Apps Script mengembalikan data Master Organik yang tidak valid.");
      }
      return new Map(result.entries.flatMap((entry) =>
        typeof entry?.username === "string" && entry.username
          && typeof entry.name === "string" && entry.name
          ? [[normalizeIdentity(entry.username), entry.name] as const]
          : [],
      ));
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const masterOrganikNames = masterOrganikNamesQuery.data;
  const headersAreCurrent = EXPECTED_FINAL_HEADERS.every(
    (header, index) => sheetData?.headers[25 + index]?.trim() === header,
  );
  const pendingCount = records.filter(
    (record) => !isVerified(record.verificationStatus),
  ).length;
  const selectedRecord = records.find(
    (record) => record.rowNumber === selectedRowNumber,
  ) ?? null;
  const assignmentUrl = selectedRecord
    ? getSafeHttpUrl(selectedRecord.assignmentId)
    : null;
  const finalSelection = selectedRecord
    ? getFinalSelection(selectedRecord, choice, manualCode, manualTitle)
    : null;
  const canSave = Boolean(
    selectedRecord
    && finalSelection?.code
    && finalSelection.title
    && !isVerified(selectedRecord.verificationStatus)
    && headersAreCurrent
    && user?.username
    && user?.sensusKbliSessionToken,
  );

  const selectRecord = (record: KbliRecord) => {
    setSelectedRowNumber(record.rowNumber);
    setChoice("keep");
    setManualCode("");
    setManualTitle("");
  };

  const pickRandomSample = async () => {
    setIsPickingSample(true);
    try {
      const result = await sheetQuery.refetch();
      if (result.error) throw result.error;
      const candidates = shuffleRecords((result.data?.records ?? []).filter(
        (record) => !isVerified(record.verificationStatus),
      ));
      if (candidates.length === 0) {
        setSelectedRowNumber(null);
        toast({
          title: "Tidak ada sampel yang tersedia",
          description: "Semua data sudah diverifikasi.",
        });
        return;
      }
      selectRecord(candidates[0]);
    } catch (error) {
      toast({
        title: "Gagal mengambil sampel terbaru",
        description: error instanceof Error ? error.message : "Google Sheets tidak dapat dimuat.",
        variant: "destructive",
      });
    } finally {
      setIsPickingSample(false);
    }
  };

  const renameFinalHeaders = async () => {
    setIsRenamingHeaders(true);
    try {
      if (!user?.sensusKbliSessionToken) {
        throw new Error("Sesi Apps Script tidak tersedia. Silakan masuk kembali.");
      }
      await invokeSensusKbliAppsScript("updateHeaders", {
        sessionToken: user.sensusKbliSessionToken,
      });
      toast({
        title: "Header berhasil diperbarui",
        description: "Kolom Z dan AA sekarang sesuai dengan hasil verifikasi KBLI.",
      });
      await sheetQuery.refetch();
    } catch (error) {
      toast({
        title: "Gagal memperbarui header",
        description: error instanceof Error ? error.message : "Google Sheets tidak dapat diperbarui.",
        variant: "destructive",
      });
    } finally {
      setIsRenamingHeaders(false);
    }
  };

  const saveVerification = async () => {
    if (!selectedRecord || !finalSelection) {
      toast({
        title: "Pilih data dan hasil verifikasi",
        description: "Pilih satu data serta keputusan KBLI sebelum menyimpan.",
        variant: "destructive",
      });
      return;
    }
    if (!user?.username) {
      toast({
        title: "Sesi pengguna tidak tersedia",
        description: "Silakan masuk kembali sebelum menyimpan verifikasi.",
        variant: "destructive",
      });
      return;
    }
    if (!user.sensusKbliSessionToken) {
      toast({
        title: "Sesi Apps Script tidak tersedia",
        description: "Silakan masuk kembali sebelum menyimpan verifikasi.",
        variant: "destructive",
      });
      return;
    }
    if (!finalSelection.code || !finalSelection.title) {
      toast({
        title: "Kode dan judul KBLI wajib diisi",
        description: "Lengkapi pasangan kode dan judul sebelum menyimpan.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      await invokeSensusKbliAppsScript("update", {
        sessionToken: user.sensusKbliSessionToken,
        rowNumber: selectedRecord.rowNumber,
        finalKbliCode: finalSelection.code,
        finalKbliTitle: finalSelection.title,
      });

      const savedRowNumber = selectedRecord.rowNumber;
      setSelectedRowNumber(null);
      setChoice("keep");
      toast({
        title: "Verifikasi tersimpan",
        description: `Baris ${savedRowNumber} diperbarui oleh ${user.username}. Memuat sampel berikutnya.`,
      });
      await pickRandomSample();
    } catch (error) {
      toast({
        title: "Gagal menyimpan verifikasi",
        description: error instanceof Error ? error.message : "Google Sheets tidak dapat diperbarui.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const monitoringRows = useMemo(() => {
    const byCategory = new Map<string, {
      category: string;
      total: number;
      verified: number;
      categoryKept: number;
      categoryChanged: number;
    }>();
    for (const record of records) {
      const category = record.originalCategory || "Tidak diketahui";
      const current = byCategory.get(category) ?? {
        category,
        total: 0,
        verified: 0,
        categoryKept: 0,
        categoryChanged: 0,
      };
      current.total += 1;
      if (isVerified(record.verificationStatus)) {
        current.verified += 1;
        const sourceCategory = category.trim().toUpperCase();
        const destinationCategory = getKbliSection(record.finalKbliCode);
        const sourceCategoryIsKnown = KBLI_SECTION_RANGES.some(
          (range) => range.section === sourceCategory,
        );

        if (sourceCategoryIsKnown && destinationCategory) {
          if (sourceCategory === destinationCategory) current.categoryKept += 1;
          else current.categoryChanged += 1;
        }
      }
      byCategory.set(category, current);
    }
    return [...byCategory.values()].sort((a, b) => a.category.localeCompare(b.category, "id"));
  }, [records]);

  const verifierCategories = useMemo(() => {
    const categories = new Set(
      records.map((record) => record.originalCategory.trim().toUpperCase() || "Tidak diketahui"),
    );
    return [...categories].sort((a, b) => {
      if (a === "Tidak diketahui") return 1;
      if (b === "Tidak diketahui") return -1;
      return a.localeCompare(b, "id");
    });
  }, [records]);

  const verifierRows = useMemo(() => {
    const byVerifier = new Map<string, {
      username: string;
      displayName: string;
      count: number;
      categoryCounts: Map<string, number>;
    }>();
    for (const record of records) {
      if (!isVerified(record.verificationStatus)) continue;
      const verifier = record.verificationStatus
        .slice(VERIFIED_PREFIX.length)
        .trim() || "Nama tidak tercatat";
      const username = normalizeIdentity(verifier);
      const displayName = masterOrganikNames?.get(username)
        || masterOrganikNames?.get(usernameFromEmail(username))
        || verifier;
      const category = record.originalCategory.trim().toUpperCase() || "Tidak diketahui";
      const current = byVerifier.get(verifier) ?? {
        username: verifier,
        displayName,
        count: 0,
        categoryCounts: new Map<string, number>(),
      };
      current.count += 1;
      current.categoryCounts.set(category, (current.categoryCounts.get(category) ?? 0) + 1);
      byVerifier.set(verifier, current);
    }
    return [...byVerifier.values()]
      .sort((a, b) => b.count - a.count || a.username.localeCompare(b.username, "id"));
  }, [masterOrganikNames, records]);

  const rekapRows = useMemo(() => {
    const byKbli = new Map<string, { code: string; title: string; count: number }>();
    for (const record of records) {
      if (!isVerified(record.verificationStatus) || !record.finalKbliCode) continue;
      const key = `${record.finalKbliCode}\u0000${record.finalKbliTitle}`;
      const current = byKbli.get(key) ?? {
        code: record.finalKbliCode,
        title: record.finalKbliTitle,
        count: 0,
      };
      current.count += 1;
      byKbli.set(key, current);
    }
    return [...byKbli.values()].sort(
      (a, b) => b.count - a.count || a.code.localeCompare(b.code, "id"),
    );
  }, [records]);

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden border-slate-200 shadow-sm">
        <CardHeader className="bg-gradient-to-r from-sky-50 via-white to-white">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-xl text-slate-900">Kalkulator KBLI</CardTitle>
              <CardDescription className="mt-1 max-w-3xl leading-relaxed">
                Verifikasi isian KBLI petugas menggunakan data sumber dan saran GenAI.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="px-3 py-1">
              {pendingCount.toLocaleString("id-ID")} belum diverifikasi
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {!user?.sensusKbliSessionToken && user?.sensusKbliSessionPending && (
        <Alert>
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertTitle>Menyiapkan sesi</AlertTitle>
          <AlertDescription>Kalkulator KBLI akan siap setelah koneksi selesai.</AlertDescription>
        </Alert>
      )}

      {!user?.sensusKbliSessionToken && !user?.sensusKbliSessionPending && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Sesi Kalkulator KBLI belum tersedia</AlertTitle>
          <AlertDescription>
            {user?.sensusKbliSessionError || "Keluar lalu masuk kembali. Jika masalah berlanjut, hubungi pengelola aplikasi."}
          </AlertDescription>
        </Alert>
      )}

      {sheetData && !headersAreCurrent && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-950">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Header keluaran perlu diperbarui</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>Kolom Z dan AA perlu diberi nama “KBLI Final” dan “Judul KBLI Final”.</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRenamingHeaders}
              onClick={renameFinalHeaders}
            >
              {isRenamingHeaders && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Perbarui header
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {sheetQuery.error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Data tidak dapat dimuat</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>
              {sheetQuery.error instanceof Error
                ? sheetQuery.error.message
                : "Google Sheets tidak dapat diakses."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => void sheetQuery.refetch()}>
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {activeTab === "monitoring" && masterOrganikNamesQuery.error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Nama Master Organik tidak dapat dimuat</AlertTitle>
          <AlertDescription>
            Username tetap ditampilkan. {masterOrganikNamesQuery.error instanceof Error
              ? masterOrganikNamesQuery.error.message
              : "Periksa akses spreadsheet Master Organik."}
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1.5">
          <TabsTrigger value="calculator" className="rounded-lg py-2.5 text-xs sm:text-sm">
            Kalkulator KBLI
          </TabsTrigger>
          <TabsTrigger value="monitoring" className="rounded-lg py-2.5 text-xs sm:text-sm">
            Monitoring
          </TabsTrigger>
          <TabsTrigger value="rekap" className="rounded-lg py-2.5 text-xs sm:text-sm">
            Rekap KBLI
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calculator" className="space-y-5">
          <Card className="overflow-hidden border-sky-200 bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50 shadow-sm">
            <CardContent className="flex justify-center p-4 sm:p-5">
              <Button
                type="button"
                size="lg"
                className="h-12 rounded-xl px-8 text-base font-semibold shadow-md shadow-sky-900/15 focus-visible:ring-4 focus-visible:ring-sky-200"
                disabled={sheetQuery.isFetching || isPickingSample}
                onClick={() => void pickRandomSample()}
              >
                {isPickingSample || (sheetQuery.isFetching && !sheetData)
                  ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  : <Shuffle className="mr-2 h-4 w-4" />}
                Pilih sampel acak
              </Button>
            </CardContent>
          </Card>

          {selectedRecord ? (
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-sky-50 via-white to-white px-5 py-5 sm:px-6 sm:py-6">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="flex min-w-0 flex-col items-center gap-3">
                    <div className="hidden shrink-0 rounded-2xl bg-sky-100 p-3 text-sky-700 sm:block">
                      <Building2 className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 text-center">
                      <div className="text-xs font-bold uppercase tracking-[0.12em] text-sky-700">
                        Usaha yang diverifikasi
                      </div>
                      <CardTitle className="mt-1 text-2xl font-bold leading-tight tracking-tight text-slate-950 sm:text-3xl">
                        {selectedRecord.businessName || "Usaha tanpa nama"}
                      </CardTitle>
                      <CardDescription className="mt-2 space-y-1 text-center">
                        <span className="block break-words text-sm font-semibold text-slate-700 sm:text-base">
                          {selectedRecord.commercialName || "Nama komersial tidak tersedia"}
                        </span>
                        {assignmentUrl && (
                          <a
                            href={assignmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-900 hover:underline"
                          >
                            Buka link assignment
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                      </CardDescription>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 pt-5">
                <section aria-label="Informasi usaha" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <InfoField label="Nama Usaha" value={selectedRecord.businessName} />
                  <InfoField label="Nama Komersial" value={selectedRecord.commercialName} />
                  <div className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border bg-white p-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Kategori Asal
                      </div>
                      <div className="mt-1 break-words text-sm font-medium text-slate-900">
                        {selectedRecord.originalCategory || "—"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        KBLI Isian Petugas
                      </div>
                      <div className="mt-1 break-words text-sm font-medium text-slate-900">
                        {selectedRecord.staffKbliCode || "—"}
                      </div>
                    </div>
                  </div>
                  <InfoField label="Judul KBLI Asal" value={selectedRecord.staffKbliTitle} />
                  <InfoField label="Kegiatan Utama" value={selectedRecord.mainActivity} />
                  <InfoField label="Produk" value={selectedRecord.product} />
                </section>

                <section className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">Konfirmasi KBLI</h3>
                      <p className="text-sm text-slate-600">
                        Pilih satu keputusan dari kartu berikut.
                      </p>
                    </div>
                  </div>

                  <RadioGroup
                    value={choice}
                    onValueChange={setChoice}
                    className="grid gap-3 md:grid-cols-2"
                  >
                    <ChoiceCard
                      value="keep"
                      selectedValue={choice}
                      title="Sudah benar"
                      subtitle="Pertahankan isian petugas"
                      description={`${selectedRecord.staffKbliCode || "Kode kosong"} · ${selectedRecord.staffKbliTitle || "Judul kosong"}`}
                      tone="emerald"
                    />
                    {selectedRecord.suggestions.map((suggestion, index) => (
                      <ChoiceCard
                        key={`suggestion-${index}`}
                        value={`suggestion-${index}`}
                        selectedValue={choice}
                        title={`Saran ${index + 1} GenAI`}
                        subtitle="Saran KBLI"
                        description={`${suggestion.code || "Kode kosong"} · ${suggestion.title || "Judul kosong"}`}
                        disabled={!suggestion.code || !suggestion.title}
                        tone="sky"
                      />
                    ))}
                    <ChoiceCard
                      value="custom"
                      selectedValue={choice}
                      title="Isian bebas"
                      subtitle="Masukkan pilihan sendiri"
                      description="Isi kode KBLI dan nama Kegiatan Utama."
                      tone="amber"
                    />
                  </RadioGroup>
                </section>

                {choice === "custom" && (
                  <div className="grid gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="manual-kbli-code">Kode KBLI</Label>
                        <Input
                          id="manual-kbli-code"
                          value={manualCode}
                          onChange={(event) => setManualCode(event.target.value)}
                          placeholder="Masukkan kode KBLI"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="manual-kbli-title">Nama Kegiatan Utama</Label>
                        <Input
                          id="manual-kbli-title"
                          value={manualTitle}
                          onChange={(event) => setManualTitle(event.target.value)}
                          placeholder="Masukkan nama Kegiatan Utama"
                        />
                      </div>
                    </div>
                    <Button
                      type="button"
                      onClick={() => void saveVerification()}
                      disabled={!canSave || isSaving}
                    >
                      {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Simpan verifikasi
                    </Button>
                  </div>
                )}

                {choice !== "custom" && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      onClick={() => void saveVerification()}
                      disabled={!canSave || isSaving}
                    >
                      {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Simpan verifikasi
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed border-slate-300 shadow-sm">
              <CardContent className="flex min-h-44 flex-col items-center justify-center gap-2 text-center">
                <Search className="h-8 w-8 text-slate-400" />
                <h3 className="font-semibold text-slate-800">Belum ada data dipilih</h3>
                <p className="max-w-md text-sm text-slate-500">
                  Cari usaha tertentu atau ambil sampel acak. Hanya satu data yang akan dibuka untuk Anda.
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="monitoring" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Total data" value={records.length} />
            <MetricCard label="Terverifikasi" value={records.length - pendingCount} tone="emerald" />
            <MetricCard label="Belum diverifikasi" value={pendingCount} tone="amber" />
            <MetricCard label="Petugas verifikator" value={verifierRows.length} tone="sky" />
          </div>
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="space-y-1 border-b bg-gradient-to-r from-sky-50 via-white to-white">
              <CardTitle className="text-lg font-semibold text-slate-900">Monitoring per petugas</CardTitle>
              <CardDescription>Jumlah verifikasi setiap petugas berdasarkan kategori asal.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {sheetQuery.isPending ? (
                <LoadingState />
              ) : (
                <div className="overflow-x-auto">
                  <Table className="border-collapse">
                    <TableHeader className="bg-slate-100">
                      <TableRow className="bg-slate-100 hover:bg-slate-100">
                        <TableHead className="border border-slate-300 bg-slate-100 py-3 text-xs font-bold tracking-wide text-slate-800">
                          Petugas verifikator
                        </TableHead>
                        <TableHead className="w-20 min-w-20 max-w-20 whitespace-normal break-words border border-slate-300 bg-slate-100 px-2 py-3 text-center text-xs font-bold leading-tight tracking-wide text-slate-800">
                          Jumlah verifikasi
                        </TableHead>
                        {verifierCategories.map((category) => (
                          <TableHead
                            key={category}
                            className="w-20 min-w-20 max-w-20 whitespace-normal break-words border border-slate-300 bg-slate-100 px-2 py-3 text-center text-xs font-bold leading-tight tracking-wide text-slate-800"
                          >
                            {category}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {verifierRows.map((row) => (
                        <TableRow key={row.username} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                          <TableCell className="border border-slate-200 font-semibold text-slate-800">
                            {row.displayName || row.username}
                          </TableCell>
                          <TableCell className="w-20 min-w-20 max-w-20 border border-slate-200 bg-emerald-50/50 text-right font-semibold text-emerald-700">
                            {row.count.toLocaleString("id-ID")}
                          </TableCell>
                          {verifierCategories.map((category) => (
                            <TableCell key={category} className="w-20 min-w-20 max-w-20 border border-slate-200 text-right tabular-nums text-slate-700">
                              {(row.categoryCounts.get(category) ?? 0).toLocaleString("id-ID")}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                      {verifierRows.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={2 + verifierCategories.length} className="py-8 text-center text-slate-500">
                            Belum ada data verifikasi yang mencatat nama petugas di kolom Y.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b bg-gradient-to-r from-sky-50 via-white to-white">
              <div>
                <CardTitle className="text-lg font-semibold text-slate-900">Monitoring per kategori asal</CardTitle>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sheetQuery.isFetching}
                onClick={() => void sheetQuery.refetch()}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${sheetQuery.isFetching ? "animate-spin" : ""}`} />
                Perbarui
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {sheetQuery.isPending ? (
                <LoadingState />
              ) : (
                <div className="overflow-x-auto">
                  <Table className="border-collapse">
                    <TableHeader className="bg-slate-100">
                      <TableRow className="bg-slate-100 hover:bg-slate-100">
                        <TableHead className="border border-slate-300 bg-slate-100 py-3 text-xs font-bold tracking-wide text-slate-800">
                          Kategori Asal
                        </TableHead>
                        <TableHead className="border border-slate-300 bg-slate-100 py-3 text-right text-xs font-bold tracking-wide text-slate-800">
                          Total
                        </TableHead>
                        <TableHead className="border border-slate-300 bg-slate-100 py-3 text-right text-xs font-bold tracking-wide text-slate-800">
                          Terverifikasi
                        </TableHead>
                        <TableHead className="min-w-32 border border-slate-300 bg-slate-100 py-3 text-right text-xs font-bold tracking-wide text-slate-800">
                          Kategori Tetap
                        </TableHead>
                        <TableHead className="min-w-32 border border-slate-300 bg-slate-100 py-3 text-right text-xs font-bold tracking-wide text-slate-800">
                          Kategori Berubah
                        </TableHead>
                        <TableHead className="border border-slate-300 bg-slate-100 py-3 text-right text-xs font-bold tracking-wide text-slate-800">
                          Belum
                        </TableHead>
                        <TableHead className="min-w-40 border border-slate-300 bg-slate-100 py-3 text-xs font-bold tracking-wide text-slate-800">
                          Progres
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monitoringRows.map((row) => {
                        const pending = row.total - row.verified;
                        const progress = row.total ? Math.round((row.verified / row.total) * 100) : 0;
                        return (
                          <TableRow key={row.category} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                            <TableCell className="border border-slate-200 font-semibold text-slate-800">
                              {row.category}
                            </TableCell>
                            <TableCell className="border border-slate-200 text-right tabular-nums">
                              {row.total.toLocaleString("id-ID")}
                            </TableCell>
                            <TableCell className="border border-slate-200 bg-emerald-50/50 text-right font-semibold tabular-nums text-emerald-700">
                              {row.verified.toLocaleString("id-ID")}
                            </TableCell>
                            <TableCell className="border border-slate-200 text-right tabular-nums text-emerald-700">
                              {row.categoryKept.toLocaleString("id-ID")}
                            </TableCell>
                            <TableCell className="border border-slate-200 text-right tabular-nums text-amber-700">
                              {row.categoryChanged.toLocaleString("id-ID")}
                            </TableCell>
                            <TableCell className="border border-slate-200 text-right tabular-nums text-amber-700">
                              {pending.toLocaleString("id-ID")}
                            </TableCell>
                            <TableCell className="border border-slate-200">
                              <div className="flex items-center gap-2">
                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                                </div>
                                <span className="w-12 text-right text-xs text-slate-600">{progress}%</span>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {monitoringRows.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                            Belum ada data untuk ditampilkan.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rekap" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard
              label="KBLI final terisi"
              value={records.filter((record) => isVerified(record.verificationStatus) && record.finalKbliCode).length}
            />
            <MetricCard label="Kode KBLI unik" value={rekapRows.length} tone="sky" />
            <MetricCard label="Belum diverifikasi" value={pendingCount} tone="amber" />
          </div>
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-base">Rekap hasil KBLI final</CardTitle>
                <CardDescription className="mt-1">
                  Ringkasan kode dan judul final dari baris yang sudah terverifikasi.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sheetQuery.isFetching}
                onClick={() => void sheetQuery.refetch()}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${sheetQuery.isFetching ? "animate-spin" : ""}`} />
                Perbarui
              </Button>
            </CardHeader>
            <CardContent>
              {sheetQuery.isPending ? (
                <LoadingState />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Kode KBLI Final</TableHead>
                        <TableHead>Judul KBLI Final</TableHead>
                        <TableHead className="text-right">Jumlah usaha</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rekapRows.map((row) => (
                        <TableRow key={`${row.code}-${row.title}`}>
                          <TableCell className="font-semibold">{row.code}</TableCell>
                          <TableCell>{row.title || "—"}</TableCell>
                          <TableCell className="text-right">{row.count.toLocaleString("id-ID")}</TableCell>
                        </TableRow>
                      ))}
                      {rekapRows.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={3} className="py-8 text-center text-slate-500">
                            Belum ada hasil verifikasi KBLI.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border bg-white p-3">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 break-words text-sm font-medium text-slate-900">{value || "—"}</div>
    </div>
  );
}

function ChoiceCard({
  value,
  selectedValue,
  title,
  subtitle,
  description,
  disabled = false,
  tone,
}: {
  value: string;
  selectedValue: string;
  title: string;
  subtitle: string;
  description: string;
  disabled?: boolean;
  tone: "emerald" | "sky" | "amber";
}) {
  const id = `kbli-choice-${value}`;
  const selected = selectedValue === value;
  const colors = {
    emerald: selected ? "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-200" : "hover:border-emerald-200",
    sky: selected ? "border-sky-400 bg-sky-50 ring-1 ring-sky-200" : "hover:border-sky-200",
    amber: selected ? "border-amber-400 bg-amber-50 ring-1 ring-amber-200" : "hover:border-amber-200",
  };

  return (
    <Label
      htmlFor={id}
      className={`flex min-h-24 cursor-pointer items-start gap-3 rounded-xl border bg-white p-4 shadow-sm transition-all ${
        colors[tone]
      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
    >
      <RadioGroupItem id={id} value={value} disabled={disabled} className="mt-1" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-900">{title}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            {subtitle}
          </span>
        </span>
        <span className="mt-2 block break-words text-sm font-normal leading-relaxed text-slate-600">
          {description}
        </span>
      </span>
    </Label>
  );
}

function MetricCard({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: number;
  tone?: "slate" | "emerald" | "amber" | "sky";
}) {
  const tones = {
    slate: "border-slate-200 bg-white text-slate-900",
    emerald: "border-emerald-200 bg-emerald-50/60 text-emerald-800",
    amber: "border-amber-200 bg-amber-50/60 text-amber-800",
    sky: "border-sky-200 bg-sky-50/60 text-sky-800",
  };
  return (
    <Card className={tones[tone]}>
      <CardContent className="p-4">
        <div className="text-sm text-slate-600">{label}</div>
        <div className="mt-1 text-2xl font-bold">{value.toLocaleString("id-ID")}</div>
      </CardContent>
    </Card>
  );
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
      <Loader2 className="h-4 w-4 animate-spin" />
      Memuat ringkasan terbaru...
    </div>
  );
}
