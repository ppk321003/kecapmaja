import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BriefcaseBusiness, Building2, CalendarDays, Clock3, Search, Users } from "lucide-react";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { Layout } from "@/components/Layout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useMasterOrganikProfile } from "@/hooks/use-master-organik-profile";
import { matchesAccountIdentity, normalizeIdentity } from "@/lib/master-organik";
import { readSheetValues } from "@/lib/sheets-read";

const TAMU_SPREADSHEET_ID = "1Q9kPlXg18BvAtnbM-cpoQ0xud1zC3rpA6CDa3EZcRGY";
const TAMU_SHEET_NAME = "Sheet1";
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

interface TamuEntry {
  id: string;
  name: string;
  origin: string;
  purpose: string;
  queue: string;
  date: string;
  timestamp: number;
}

function parseVisitorDate(value: string): { date: string; timestamp: number } {
  const dateParts = value.trim().match(/^(\d{1,2}):(\d{2}),\s*(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dateParts) {
    const parsedDate = new Date(
      Number(dateParts[5]),
      Number(dateParts[4]) - 1,
      Number(dateParts[3]),
      Number(dateParts[1]),
      Number(dateParts[2]),
    );
    return {
      date: format(parsedDate, "d MMMM yyyy 'pukul' HH:mm", { locale: id }),
      timestamp: parsedDate.getTime(),
    };
  }

  const parsedDate = new Date(value);
  if (value && !Number.isNaN(parsedDate.getTime())) {
    return {
      date: format(parsedDate, "d MMMM yyyy 'pukul' HH:mm", { locale: id }),
      timestamp: parsedDate.getTime(),
    };
  }

  return { date: "", timestamp: 0 };
}

export default function TamuSaya() {
  const { user } = useAuth();
  const { data: masterProfile, isLoading: isProfileLoading, error: profileError } = useMasterOrganikProfile();
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  const tamuQuery = useQuery({
    queryKey: ["tamu-saya", user?.satker, user?.username, masterProfile?.name],
    enabled: user?.satker === "3210" && Boolean(masterProfile?.name),
    queryFn: async (): Promise<TamuEntry[]> => {
      if (!user?.username || !masterProfile?.name) {
        throw new Error("Identitas akun pada Master Organik tidak tersedia.");
      }

      const { values } = await readSheetValues({
        spreadsheetId: TAMU_SPREADSHEET_ID,
        range: TAMU_SHEET_NAME,
        preferSupabase: true,
      });

      return values.slice(1).flatMap((row, index) => {
        const name = String(row[1] ?? "").trim();
        const destination = String(row[5] ?? "").trim();
        const normalizedDestination = normalizeIdentity(destination).replace(/\s+/g, " ");
        const normalizedName = normalizeIdentity(masterProfile.name).replace(/\s+/g, " ");
        const matchesName = Boolean(normalizedName) && normalizedDestination === normalizedName;
        if (!name || (!matchesAccountIdentity(destination, user.username) && !matchesName)) return [];

        const { date, timestamp } = parseVisitorDate(String(row[0] ?? ""));
        return [{
          id: `etamu-${index + 2}-${String(row[12] ?? "").trim()}`,
          name,
          origin: String(row[2] ?? "").trim(),
          purpose: String(row[4] ?? "").trim(),
          queue: String(row[12] ?? "").trim(),
          date,
          timestamp,
        }];
      }).sort((a, b) => b.timestamp - a.timestamp);
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const visitors = useMemo(() => {
    const query = normalizeIdentity(search);
    return (tamuQuery.data ?? []).filter((visitor) =>
      !query || normalizeIdentity(`${visitor.name} ${visitor.origin} ${visitor.purpose}`).includes(query),
    );
  }, [search, tamuQuery.data]);
  const overview = useMemo(() => {
    const monthlyCounts = Array.from({ length: 12 }, () => 0);
    let yearTotal = 0;
    const serviceCounts = new Map<string, { label: string; count: number }>();

    for (const visitor of tamuQuery.data ?? []) {
      if (visitor.timestamp > 0) {
        const visitorDate = new Date(visitor.timestamp);
        if (visitorDate.getFullYear() === currentYear) {
          monthlyCounts[visitorDate.getMonth()] += 1;
          yearTotal += 1;
        }
      }

      const services = new Set(
        visitor.purpose
          .split(";")
          .map((service) => service.trim())
          .filter(Boolean)
          .map((service) => service.toLocaleLowerCase("id").startsWith("lainnya") ? "Lainnya" : service),
      );
      for (const label of services) {
        const key = normalizeIdentity(label).replace(/\s+/g, " ");
        const existing = serviceCounts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          serviceCounts.set(key, { label, count: 1 });
        }
      }
    }

    return {
      monthlyCounts,
      yearTotal,
      currentMonthTotal: monthlyCounts[currentMonth],
      services: Array.from(serviceCounts.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "id"))
        .slice(0, 5),
    };
  }, [currentMonth, currentYear, tamuQuery.data]);
  const monthlyMax = Math.max(1, ...overview.monthlyCounts);
  const serviceMax = Math.max(1, ...overview.services.map((service) => service.count));
  const pageCount = Math.max(1, Math.ceil(visitors.length / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const pageVisitors = visitors.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pageNumbers = Array.from(
    { length: Math.min(5, pageCount) },
    (_, index) => Math.max(1, Math.min(pageCount - 4, safePage - 2)) + index,
  );

  return (
    <Layout>
      <div className="w-full space-y-6 p-4 md:p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-primary">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Tamu Saya</h1>
            <p className="text-sm text-muted-foreground">
              Tamu yang memilih {masterProfile?.name || user?.username} sebagai tujuan kunjungan.
            </p>
          </div>
        </div>

        {user?.satker !== "3210" && (
          <Alert>
            <AlertDescription>Tamu Saya tersedia untuk satker 3210.</AlertDescription>
          </Alert>
        )}
        {profileError && (
          <Alert variant="destructive">
            <AlertDescription>Gagal memuat identitas Master Organik. Silakan coba muat ulang halaman.</AlertDescription>
          </Alert>
        )}
        {user?.satker === "3210" && !isProfileLoading && !profileError && !masterProfile?.name && (
          <Alert variant="destructive">
            <AlertDescription>
              Nama akun tidak ditemukan di Master Organik, sehingga tujuan kunjungan tidak dapat dicocokkan.
            </AlertDescription>
          </Alert>
        )}
        {tamuQuery.isError && (
          <Alert variant="destructive">
            <AlertDescription>Gagal memuat data e-Tamu. Silakan coba muat ulang halaman.</AlertDescription>
          </Alert>
        )}

        {user?.satker === "3210"
          && !isProfileLoading
          && !profileError
          && masterProfile?.name
          && !tamuQuery.isLoading
          && !tamuQuery.isError && (
            <section className="grid gap-4 lg:grid-cols-2" aria-label="Ringkasan tamu">
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                  <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
                      Ringkasan bulanan
                    </CardTitle>
                    <CardDescription>Jumlah kunjungan selama {currentYear}</CardDescription>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-2xl font-bold tabular-nums">{overview.yearTotal.toLocaleString("id-ID")}</p>
                    <p className="text-xs text-muted-foreground">tahun ini</p>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 rounded-lg bg-primary/5 px-3 py-2 text-sm">
                    <span className="text-muted-foreground">Bulan ini: </span>
                    <span className="font-semibold">{overview.currentMonthTotal.toLocaleString("id-ID")} kunjungan</span>
                  </div>
                  <div className="grid grid-cols-6 gap-x-2 gap-y-4 sm:grid-cols-12" aria-label={`Kunjungan bulanan tahun ${currentYear}`}>
                    {overview.monthlyCounts.map((count, month) => (
                      <div
                        key={MONTH_LABELS[month]}
                        className="flex min-w-0 flex-col items-center gap-1.5"
                        title={`${MONTH_LABELS[month]}: ${count} kunjungan`}
                      >
                        <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
                        <div className="flex h-16 w-full items-end rounded-md bg-muted/60 p-1">
                          <div
                            className={`w-full rounded-sm transition-all ${month === currentMonth ? "bg-primary" : "bg-primary/55"}`}
                            style={{ height: count ? `${Math.max(10, (count / monthlyMax) * 100)}%` : "4px" }}
                          />
                        </div>
                        <span className={`text-[11px] ${month === currentMonth ? "font-semibold text-primary" : "text-muted-foreground"}`}>
                          {MONTH_LABELS[month]}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BriefcaseBusiness className="h-5 w-5 text-primary" aria-hidden="true" />
                    Jenis layanan
                  </CardTitle>
                  <CardDescription>
                    Kepentingan yang dipilih tamu. Satu kunjungan dapat mencakup beberapa layanan.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {overview.services.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">Belum ada data layanan.</p>
                  ) : (
                    <div className="space-y-4">
                      {overview.services.map((service, index) => (
                        <div key={service.label} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="min-w-0 truncate font-medium" title={service.label}>{service.label}</span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              {service.count.toLocaleString("id-ID")}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full ${index === 0 ? "bg-primary" : "bg-primary/55"}`}
                              style={{ width: `${(service.count / serviceMax) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          )}

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari nama, asal, atau kepentingan"
            className="pl-9"
            aria-label="Cari tamu"
          />
        </div>

        {isProfileLoading || tamuQuery.isLoading ? (
          <Card><CardContent className="py-10 text-center text-muted-foreground">Memuat daftar tamu...</CardContent></Card>
        ) : user?.satker !== "3210" || profileError || !masterProfile?.name || tamuQuery.isError ? null : visitors.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              <Users className="h-8 w-8 text-muted-foreground/50" />
              <p className="font-medium">Belum ada tamu yang memilih Anda sebagai tujuan kunjungan.</p>
              <p className="text-sm text-muted-foreground">
                Data dicocokkan berdasarkan nama tujuan pada Master Organik.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {pageVisitors.map((visitor) => (
              <Card key={visitor.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Users className="mt-1 h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0 space-y-1">
                      <p className="break-words font-medium [overflow-wrap:anywhere]">{visitor.name}</p>
                      <p className="flex items-center gap-1 break-words text-sm text-muted-foreground">
                        <Building2 className="h-4 w-4 shrink-0" />
                        {visitor.origin || "Asal tidak tersedia"}
                      </p>
                      {visitor.purpose && (
                        <p className="break-words text-sm text-muted-foreground">{visitor.purpose}</p>
                      )}
                      {visitor.date && (
                        <p className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Clock3 className="h-4 w-4 shrink-0" />
                          {visitor.date}
                        </p>
                      )}
                    </div>
                  </div>
                  {visitor.queue && <Badge variant="secondary">Antrian {visitor.queue}</Badge>}
                </CardContent>
              </Card>
            ))}

            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Menampilkan {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, visitors.length)} dari {visitors.length} tamu
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                <Select
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="w-24" aria-label="Jumlah tamu per halaman">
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
