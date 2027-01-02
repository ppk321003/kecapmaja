import { FormEvent, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';

type ProviderName =
  | 'gemini'
  | 'gemini2'
  | 'gemini3'
  | 'gemini4'
  | 'gemini5'
  | 'gemini6'
  | 'gemini7'
  | 'gemini8'
  | 'nvidia'
  | 'cloudflare'
  | 'groq'
  | 'kilo'
  | 'anyapi'
  | 'openrouter'
  | 'openrouter2';
type HistoricalProviderName = ProviderName | 'sambanova';
type ProviderStatus = 'available' | 'limit' | 'error' | 'no_data';

interface ProviderSummary {
  provider: ProviderName;
  attempts: number;
  succeeded: number;
  failed: number;
  rateLimited: number;
  inputTokens: number;
  outputTokens: number;
  latestAttemptAt: string | null;
  latestSuccessAt: string | null;
  latestStatus: ProviderStatus;
  quota: {
    source: string;
    status: string;
    message?: string;
    fetchedAt?: string;
    usageDaily?: number | null;
    usageWeekly?: number | null;
    usageMonthly?: number | null;
    limitRemaining?: number | null;
    freeRequestsRemaining?: number | null;
    freeRequestsLimit?: number | null;
  };
  latestRateLimit: {
    limitRequests: number | null;
    remainingRequests: number | null;
    resetRequestsSeconds: number | null;
    limitRequestsDay: number | null;
    remainingRequestsDay: number | null;
    resetRequestsDaySeconds: number | null;
    observedAt: string;
  } | null;
}

interface UsageEvent {
  provider: HistoricalProviderName;
  model: string;
  requested_at: string;
  succeeded: boolean;
  http_status: number | null;
  latency_ms: number;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  error_category: string | null;
  reported_limit_requests: number | null;
  reported_remaining_requests: number | null;
  reported_reset_requests_seconds: number | null;
  reported_limit_requests_day: number | null;
  reported_remaining_requests_day: number | null;
  reported_reset_requests_day_seconds: number | null;
}

interface ChatActivity {
  username: string;
  requested_at: string;
  user_message: string | null;
  assistant_answer: string | null;
}

interface MonitoringData {
  rangeDays: number;
  loadedAt: string;
  limitedRows: boolean;
  providers: ProviderSummary[];
  events: UsageEvent[];
  chatActivity: ChatActivity[];
}

const providerLabels: Record<ProviderName, string> = {
  gemini: 'Gemini 1',
  gemini2: 'Gemini 2',
  gemini3: 'Gemini 3',
  gemini4: 'Gemini 4',
  gemini5: 'Gemini 5',
  gemini6: 'Gemini 6',
  gemini7: 'Gemini 7',
  gemini8: 'Gemini 8',
  nvidia: 'NVIDIA NIM',
  cloudflare: 'Cloudflare Workers AI',
  groq: 'Groq',
  kilo: 'Kilo AI (pilot)',
  anyapi: 'AnyAPI Nemotron (pilot)',
  openrouter: 'OpenRouter',
  openrouter2: 'OpenRouter Cadangan',
};
const historicalProviderLabels: Record<HistoricalProviderName, string> = {
  ...providerLabels,
  sambanova: 'SambaNova (riwayat)',
};

const statusLabels: Record<ProviderStatus, string> = {
  available: 'Terakhir berhasil',
  limit: 'Limit terdeteksi',
  error: 'Gangguan terakhir',
  no_data: 'Belum ada data',
};

const numberFormatter = new Intl.NumberFormat('id-ID');
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatDate(value: string | null): string {
  return value ? dateFormatter.format(new Date(value)) : '—';
}

function formatQuota(provider: ProviderSummary): string {
  if ((provider.provider === 'openrouter' || provider.provider === 'openrouter2') && provider.quota.status === 'available') {
    const remaining = provider.quota.limitRemaining;
    const freeRemaining = provider.quota.freeRequestsRemaining;
    const parts: string[] = [];
    if (typeof remaining === 'number') parts.push(`Sisa batas key: $${remaining.toFixed(2)}`);
    if (typeof freeRemaining === 'number') {
      parts.push(`Model gratis: ${numberFormatter.format(freeRemaining)} / ${numberFormatter.format(provider.quota.freeRequestsLimit ?? 0)} request`);
    }
    return parts.length ? parts.join(' · ') : 'Kuota provider tersedia';
  }

  const rateLimit = provider.latestRateLimit;
  if (provider.provider === 'groq' && rateLimit) {
    const parts: string[] = [];
    if (rateLimit.remainingRequests !== null && rateLimit.limitRequests !== null) {
      parts.push(`Menit ini: ${rateLimit.remainingRequests}/${rateLimit.limitRequests}`);
    }
    if (rateLimit.remainingRequestsDay !== null && rateLimit.limitRequestsDay !== null) {
      parts.push(`Hari ini: ${rateLimit.remainingRequestsDay}/${rateLimit.limitRequestsDay}`);
    }
    if (parts.length) return `${parts.join(' · ')} (data terakhir ${formatDate(rateLimit.observedAt)})`;
  }

  return provider.quota.message ?? 'Sisa kuota resmi tidak tersedia dari endpoint Kaja.';
}

interface MonitoringPaginationProps {
  page: number;
  pageCount: number;
  pageSize: number;
  totalItems: number;
  itemLabel: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

function MonitoringPagination({
  page,
  pageCount,
  pageSize,
  totalItems,
  itemLabel,
  onPageChange,
  onPageSizeChange,
}: MonitoringPaginationProps) {
  if (totalItems === 0) return null;

  const firstItem = (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalItems);

  return (
    <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        Menampilkan {numberFormatter.format(firstItem)}–{numberFormatter.format(lastItem)} dari {numberFormatter.format(totalItems)} {itemLabel}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <Select
          value={String(pageSize)}
          onValueChange={(value) => onPageSizeChange(Number(value))}
        >
          <SelectTrigger className="w-28" aria-label={`${itemLabel} per halaman`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="10">10 / halaman</SelectItem>
            <SelectItem value="20">20 / halaman</SelectItem>
            <SelectItem value="50">50 / halaman</SelectItem>
          </SelectContent>
        </Select>
        {pageCount > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              Halaman {page} dari {pageCount}
            </span>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    aria-disabled={page === 1}
                    className={page === 1 ? 'pointer-events-none opacity-50' : ''}
                    onClick={(event) => {
                      event.preventDefault();
                      onPageChange(Math.max(1, page - 1));
                    }}
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    href="#"
                    aria-disabled={page === pageCount}
                    className={page === pageCount ? 'pointer-events-none opacity-50' : ''}
                    onClick={(event) => {
                      event.preventDefault();
                      onPageChange(Math.min(pageCount, page + 1));
                    }}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AiMonitoring() {
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [rangeDays, setRangeDays] = useState('7');
  const [data, setData] = useState<MonitoringData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsPageSize, setEventsPageSize] = useState(10);
  const [chatActivityPage, setChatActivityPage] = useState(1);
  const [chatActivityPageSize, setChatActivityPageSize] = useState(10);

  const loadData = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.username || !password) {
      setErrorMessage('Masukkan password Administrator untuk memuat data.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    try {
      const { data: result, error } = await supabase.functions.invoke<MonitoringData & { error?: string }>(
        'ai-monitoring',
        {
          body: {
            username: user.username,
            password,
            rangeDays: Number(rangeDays),
          },
        },
      );
      if (error) throw error;
      if (
        !result
        || !Array.isArray(result.providers)
        || !Array.isArray(result.events)
        || !Array.isArray(result.chatActivity)
      ) {
        throw new Error(result?.error || 'Respons monitoring tidak valid.');
      }
      setEventsPage(1);
      setChatActivityPage(1);
      setData(result);
    } catch (error) {
      let message = error instanceof Error ? error.message : 'Data monitoring tidak dapat dimuat.';
      if (error instanceof Error && 'context' in error) {
        const context = (error as Error & { context?: unknown }).context;
        if (context instanceof Response) {
          const responseBody = await context.clone().json().catch(() => null) as { error?: string } | null;
          if (typeof responseBody?.error === 'string') message = responseBody.error;
        }
      }
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const providerCounts = data?.providers.reduce(
    (counts, provider) => ({
      requests: counts.requests + provider.attempts,
      failed: counts.failed + provider.failed,
      rateLimited: counts.rateLimited + provider.rateLimited,
    }),
    { requests: 0, failed: 0, rateLimited: 0 },
  );
  const eventsPageCount = Math.max(1, Math.ceil((data?.events.length ?? 0) / eventsPageSize));
  const safeEventsPage = Math.min(eventsPage, eventsPageCount);
  const paginatedEvents = data?.events.slice(
    (safeEventsPage - 1) * eventsPageSize,
    safeEventsPage * eventsPageSize,
  ) ?? [];
  const chatActivityPageCount = Math.max(1, Math.ceil((data?.chatActivity.length ?? 0) / chatActivityPageSize));
  const safeChatActivityPage = Math.min(chatActivityPage, chatActivityPageCount);
  const paginatedChatActivity = data?.chatActivity.slice(
    (safeChatActivityPage - 1) * chatActivityPageSize,
    safeChatActivityPage * chatActivityPageSize,
  ) ?? [];

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Activity className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monitoring AI</h1>
          <p className="text-sm text-muted-foreground">
            Percakapan Kaja dibagi bergiliran di antara Gemini yang dikonfigurasi; jika terkena limit, Gemini berikutnya dicoba sebelum provider lain.
          </p>
        </div>
      </div>

      <Card className="w-full min-w-0">
        <CardHeader>
          <CardTitle>Verifikasi Administrator</CardTitle>
          <CardDescription>
            Password diverifikasi di server dan tidak disimpan di browser setelah halaman ditutup.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={loadData}
            className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] lg:items-end"
          >
            <div className="min-w-0 space-y-2">
              <Label htmlFor="ai-monitoring-password">Password</Label>
              <Input
                id="ai-monitoring-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="ai-monitoring-range">Rentang data</Label>
              <Select value={rangeDays} onValueChange={setRangeDays}>
                <SelectTrigger id="ai-monitoring-range">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">24 jam terakhir</SelectItem>
                  <SelectItem value="7">7 hari terakhir</SelectItem>
                  <SelectItem value="30">30 hari terakhir</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full lg:w-auto" disabled={loading || !password}>
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Memuat...' : data ? 'Muat ulang data' : 'Verifikasi & muat data'}
            </Button>
          </form>
          {errorMessage && (
            <p className="mt-3 text-sm text-destructive" role="alert">{errorMessage}</p>
          )}
        </CardContent>
      </Card>

      {data && providerCounts && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Card className="w-full min-w-0">
              <CardHeader className="pb-2"><CardDescription>Total percobaan provider</CardDescription></CardHeader>
              <CardContent className="text-2xl font-semibold">{numberFormatter.format(providerCounts.requests)}</CardContent>
            </Card>
            <Card className="w-full min-w-0">
              <CardHeader className="pb-2"><CardDescription>Gagal</CardDescription></CardHeader>
              <CardContent className="text-2xl font-semibold">{numberFormatter.format(providerCounts.failed)}</CardContent>
            </Card>
            <Card className="w-full min-w-0">
              <CardHeader className="pb-2"><CardDescription>Terkena limit</CardDescription></CardHeader>
              <CardContent className="text-2xl font-semibold">{numberFormatter.format(providerCounts.rateLimited)}</CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.providers.map((provider) => (
              <Card key={provider.provider} className="w-full min-w-0">
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div className="min-w-0">
                    <CardTitle className="text-lg">{providerLabels[provider.provider]}</CardTitle>
                    <CardDescription>
                      {numberFormatter.format(provider.attempts)} percobaan · {numberFormatter.format(provider.succeeded)} berhasil · {numberFormatter.format(provider.failed)} gagal
                    </CardDescription>
                  </div>
                  <Badge className="shrink-0" variant={provider.latestStatus === 'available' ? 'default' : provider.latestStatus === 'no_data' ? 'secondary' : 'destructive'}>
                    {statusLabels[provider.latestStatus]}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>{formatQuota(provider)}</p>
                  <p className="text-muted-foreground">
                    Token tercatat: {numberFormatter.format(provider.inputTokens)} masuk / {numberFormatter.format(provider.outputTokens)} keluar
                  </p>
                  <p className="text-muted-foreground">
                    Terakhir dicoba: {formatDate(provider.latestAttemptAt)}
                    {provider.latestSuccessAt ? ` · Berhasil: ${formatDate(provider.latestSuccessAt)}` : ''}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="w-full min-w-0">
            <CardHeader>
              <CardTitle>Percobaan terbaru</CardTitle>
              <CardDescription>
                Menampilkan hingga 100 catatan metadata terbaru dalam rentang yang dipilih. Isi percakapan tidak dicatat.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.limitedRows && (
                <p className="mb-3 text-sm text-muted-foreground">
                  Hasil dibatasi 5.000 catatan; pilih rentang waktu yang lebih pendek untuk ringkasan lengkap.
                </p>
              )}
              {data.events.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Belum ada catatan. Pemantauan mulai berjalan setelah perubahan backend dan migrasi database diterapkan.
                </p>
              ) : (
                <div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Waktu</TableHead>
                          <TableHead>Provider</TableHead>
                          <TableHead>Hasil</TableHead>
                          <TableHead>Durasi</TableHead>
                          <TableHead>Token masuk/keluar</TableHead>
                          <TableHead>Sisa request provider</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedEvents.map((event, index) => (
                          <TableRow key={`${event.requested_at}-${event.provider}-${(safeEventsPage - 1) * eventsPageSize + index}`}>
                            <TableCell className="whitespace-nowrap">{formatDate(event.requested_at)}</TableCell>
                            <TableCell>
                              <div>{historicalProviderLabels[event.provider]}</div>
                              <div className="text-xs text-muted-foreground">{event.model}</div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={event.succeeded ? 'default' : 'destructive'}>
                                {event.succeeded ? 'Berhasil' : `${event.error_category ?? 'Gagal'}${event.http_status ? ` (${event.http_status})` : ''}`}
                              </Badge>
                            </TableCell>
                            <TableCell>{numberFormatter.format(event.latency_ms)} ms</TableCell>
                            <TableCell>
                              {event.input_tokens ?? '—'} / {event.output_tokens ?? '—'}
                            </TableCell>
                            <TableCell>
                              {event.reported_remaining_requests_day !== null
                                ? `${event.reported_remaining_requests_day}/${event.reported_limit_requests_day ?? '—'} hari`
                                : event.reported_remaining_requests !== null
                                  ? `${event.reported_remaining_requests}/${event.reported_limit_requests ?? '—'} menit`
                                  : '—'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <MonitoringPagination
                    page={safeEventsPage}
                    pageCount={eventsPageCount}
                    pageSize={eventsPageSize}
                    totalItems={data.events.length}
                    itemLabel="percobaan"
                    onPageChange={setEventsPage}
                    onPageSizeChange={(pageSize) => {
                      setEventsPageSize(pageSize);
                      setEventsPage(1);
                    }}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="w-full min-w-0">
            <CardHeader>
              <CardTitle>Aktivitas chat Kaja</CardTitle>
              <CardDescription>
                Hanya sesi dengan identitas terverifikasi yang dicatat. Isi percakapan tersimpan utuh sesuai pesan yang dikirim dan dijawab, lalu dihapus setelah 1 hari.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.chatActivity.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Belum ada aktivitas chat terverifikasi dalam rentang ini.
                </p>
              ) : (
                <div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Pengguna</TableHead>
                          <TableHead>Waktu</TableHead>
                          <TableHead>Pertanyaan pengguna</TableHead>
                          <TableHead>Jawaban Kaja</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedChatActivity.map((activity, index) => (
                          <TableRow key={`${activity.requested_at}-${activity.username}-${(safeChatActivityPage - 1) * chatActivityPageSize + index}`}>
                            <TableCell className="whitespace-nowrap">{activity.username}</TableCell>
                            <TableCell className="whitespace-nowrap">{formatDate(activity.requested_at)}</TableCell>
                            <TableCell className="max-w-xs whitespace-pre-wrap break-words text-sm">{activity.user_message?.trim() || '—'}</TableCell>
                            <TableCell className="max-w-md whitespace-pre-wrap break-words text-sm">{activity.assistant_answer?.trim() || '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <MonitoringPagination
                    page={safeChatActivityPage}
                    pageCount={chatActivityPageCount}
                    pageSize={chatActivityPageSize}
                    totalItems={data.chatActivity.length}
                    itemLabel="aktivitas"
                    onPageChange={setChatActivityPage}
                    onPageSizeChange={(pageSize) => {
                      setChatActivityPageSize(pageSize);
                      setChatActivityPage(1);
                    }}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            Data dimuat: {formatDate(data.loadedAt)}. Catatan pemakaian dimulai setelah backend dan migrasi diterapkan; provider yang tidak menyediakan kuota lewat API ditandai sebagai tidak tersedia.
          </p>
        </>
      )}
    </div>
  );
}
