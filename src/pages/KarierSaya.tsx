import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Briefcase, FileText, TrendingUp } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import GeneratePAKBulanan from "@/components/GeneratePAKBulanan";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { DEFAULT_MASTER_ORGANIK_SHEET_ID } from "@/hooks/use-master-organik-profile";
import { readSheetValues } from "@/lib/sheets-read";
import { matchesAccountIdentity, normalizeIdentity } from "@/lib/master-organik";
import {
  DokumenSKCard,
  EmployeeDashboard,
  mapMasterOrganikRowToKaryawan,
} from "@/pages/KarierKu";
import type { Karyawan } from "@/pages/KarierKu";

async function fetchKaryawanSaya(spreadsheetId: string, username: string): Promise<Karyawan | null> {
  const { values: emailRows } = await readSheetValues({
    spreadsheetId,
    range: "MASTER.ORGANIK!W:W",
    preferSupabase: true,
  });
  if (normalizeIdentity(emailRows[0]?.[0]) !== "email") {
    throw new Error("Header Email tidak ditemukan di kolom W Master Organik.");
  }

  const matchingRows = emailRows
    .slice(1)
    .map((row, index) => ({ row, sheetRow: index + 2 }))
    .filter(({ row }) => matchesAccountIdentity(row[0], username));
  if (matchingRows.length > 1) {
    throw new Error("Email akun ditemukan lebih dari sekali di Master Organik.");
  }
  if (matchingRows.length === 0) return null;

  const { values } = await readSheetValues({
    spreadsheetId,
    range: `'MASTER.ORGANIK'!A${matchingRows[0].sheetRow}:V${matchingRows[0].sheetRow}`,
    preferSupabase: true,
  });
  const row = values[0] ?? [];
  if (!row[2] || !row[3]) {
    throw new Error("Baris Master Organik akun ini tidak memiliki NIP atau nama lengkap.");
  }

  return mapMasterOrganikRowToKaryawan(row);
}

export default function KarierSaya() {
  const { user } = useAuth();
  const satkerContext = useSatkerConfigContext();
  const [activeTab, setActiveTab] = useState("dashboard");
  const configuredSheetId = satkerContext?.getUserSatkerSheetId("masterorganik") ?? "";
  const spreadsheetId = configuredSheetId || (
    user?.satker === "3210" ? DEFAULT_MASTER_ORGANIK_SHEET_ID : ""
  );
  const hasIdentity = Boolean(user?.username);
  const isConfigLoading = Boolean(satkerContext?.isLoading);
  const karyawanQuery = useQuery({
    queryKey: ["karier-saya", spreadsheetId, user?.username],
    enabled: !isConfigLoading && Boolean(spreadsheetId && hasIdentity),
    queryFn: async () => {
      if (!spreadsheetId || !user?.username) {
        throw new Error("Sheet Master Organik atau identitas akun tidak tersedia.");
      }
      return fetchKaryawanSaya(spreadsheetId, user.username);
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const karyawan = karyawanQuery.data;
  const queryError = karyawanQuery.error instanceof Error
    ? karyawanQuery.error.message
    : "Data karier tidak dapat dimuat dari Master Organik.";

  return (
    <div className="w-full space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-primary">
          <TrendingUp className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Karier Saya</h1>
          <p className="text-sm text-muted-foreground">
            Informasi jabatan, angka kredit, dan dokumen SK Anda.
          </p>
        </div>
      </div>

      {!isConfigLoading && !spreadsheetId && (
        <Alert variant="destructive">
          <AlertTitle>Master Organik belum dikonfigurasi</AlertTitle>
          <AlertDescription>
            Data karier belum dapat dimuat untuk Satker {user?.satker || "akun ini"}.
          </AlertDescription>
        </Alert>
      )}
      {!isConfigLoading && spreadsheetId && !hasIdentity && (
        <Alert variant="destructive">
          <AlertTitle>Identitas akun tidak tersedia</AlertTitle>
          <AlertDescription>
            Data karier tidak dapat dicocokkan tanpa username akun.
          </AlertDescription>
        </Alert>
      )}

      {karyawanQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat Karier Saya</AlertTitle>
          <AlertDescription>{queryError}</AlertDescription>
        </Alert>
      )}

      {isConfigLoading || (spreadsheetId && hasIdentity && karyawanQuery.isLoading) ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Memuat data karier Anda...
          </CardContent>
        </Card>
      ) : !spreadsheetId || !hasIdentity || karyawanQuery.isError ? null : !karyawan ? (
        <Card>
          <CardHeader>
            <CardTitle>Data karier belum ditemukan</CardTitle>
            <CardDescription>
              Email akun {user?.username} belum cocok dengan email pada kolom W Master Organik.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full max-w-2xl grid-cols-3">
            <TabsTrigger value="dashboard" className="flex items-center gap-2">
              <Award className="h-4 w-4" />
              Ringkasan karier
            </TabsTrigger>
            <TabsTrigger value="dokumen" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Dokumen SK
            </TabsTrigger>
            <TabsTrigger value="layanan" className="flex items-center gap-2">
              <Briefcase className="h-4 w-4" />
              Layanan Karir
            </TabsTrigger>
          </TabsList>
          <TabsContent value="dashboard">
            <EmployeeDashboard karyawan={karyawan} />
          </TabsContent>
          <TabsContent value="dokumen">
            <DokumenSKCard karyawan={karyawan} />
          </TabsContent>
          <TabsContent value="layanan">
            <GeneratePAKBulanan karyawan={karyawan} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
