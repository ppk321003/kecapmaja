import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.75.0';
import { getAccessToken, readGoogleSheetValues } from '../_shared/portalGoogleSheets.ts';

declare const Deno: {
  env: {
    get(name: string): string | undefined;
  };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const GEMINI_API_KEY_ENV_NAMES = [
  'GEMINI_API_KEY',
  'GEMINI_API_KEY_2',
  'GEMINI_API_KEY_3',
  'GEMINI_API_KEY_4',
  'GEMINI_API_KEY_5',
  'GEMINI_API_KEY_6',
  'GEMINI_API_KEY_7',
  'GEMINI_API_KEY_8',
] as const;
const GEMINI_PROVIDER_NAMES = [
  'gemini',
  'gemini2',
  'gemini3',
  'gemini4',
  'gemini5',
  'gemini6',
  'gemini7',
  'gemini8',
] as const;
type GeminiProvider = typeof GEMINI_PROVIDER_NAMES[number];
const OTHER_PROVIDERS = [
  'nvidia',
  'cloudflare',
  'groq',
  'kilo',
  'anyapi',
  'openrouter',
  'openrouter2',
] as const;
type OtherProvider = typeof OTHER_PROVIDERS[number];
type Provider = GeminiProvider | OtherProvider;
type HistoricalProvider = Provider | 'sambanova';

function getConfiguredProviders(): Provider[] {
  return [
    ...GEMINI_PROVIDER_NAMES.filter((_, index) => Boolean(Deno.env.get(GEMINI_API_KEY_ENV_NAMES[index])?.trim())),
    ...OTHER_PROVIDERS,
  ];
}

interface MonitoringRequest {
  username?: string;
  password?: string;
  rangeDays?: number;
}

interface UsageRow {
  provider: HistoricalProvider;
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

interface ChatActivityRow {
  username: string;
  requested_at: string;
  user_message: string | null;
  assistant_answer: string | null;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

async function digest(value: string, key: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(value)),
  );
  return Array.from(signature, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function checkAuthRateLimit(
  username: string,
  request: Request,
  serviceRoleKey: string,
  recordAttempt: boolean,
): Promise<boolean> {
  const ip = request.headers.get('cf-connecting-ip')
    || request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || 'unknown';
  const [subjectHash, ipHash] = await Promise.all([
    digest(`subject:${username.toLowerCase()}`, serviceRoleKey),
    digest(`ip:${ip}`, serviceRoleKey),
  ]);
  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    serviceRoleKey,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.rpc('ai_monitoring_check_auth_rate_limit', {
    p_subject_hash: subjectHash,
    p_ip_hash: ipHash,
    p_record_attempt: recordAttempt,
  });
  if (error) throw new Error('Tidak dapat memeriksa batas percobaan autentikasi.');
  return data === true;
}

async function verifyAdministrator(username: string, password: string): Promise<boolean> {
  const accessToken = await getAccessToken();
  const rows = await readGoogleSheetValues(USERS_SPREADSHEET_ID, 'user!A:G', accessToken);
  const userRow = rows.slice(1).find((row) =>
    (row[0] ?? '').trim().toLowerCase() === username.trim().toLowerCase()
    && (row[1] ?? '').trim() === password
    && (row[2] ?? '').trim() === 'Administrator',
  );
  return Boolean(userRow);
}

function summarizeProvider(
  provider: Provider,
  rows: UsageRow[],
  quota: Record<string, unknown>,
) {
  const providerRows = rows.filter((row) => row.provider === provider);
  const latest = providerRows[0] ?? null;
  return {
    provider,
    attempts: providerRows.length,
    succeeded: providerRows.filter((row) => row.succeeded).length,
    failed: providerRows.filter((row) => !row.succeeded).length,
    rateLimited: providerRows.filter((row) => row.error_category === 'rate_limit').length,
    inputTokens: providerRows.reduce((total, row) => total + (row.input_tokens ?? 0), 0),
    outputTokens: providerRows.reduce((total, row) => total + (row.output_tokens ?? 0), 0),
    latestAttemptAt: latest?.requested_at ?? null,
    latestSuccessAt: providerRows.find((row) => row.succeeded)?.requested_at ?? null,
    latestStatus: latest
      ? latest.succeeded
        ? 'available'
        : latest.error_category === 'rate_limit'
          ? 'limit'
          : 'error'
      : 'no_data',
    quota,
    latestRateLimit: latest ? {
      limitRequests: latest.reported_limit_requests,
      remainingRequests: latest.reported_remaining_requests,
      resetRequestsSeconds: latest.reported_reset_requests_seconds,
      limitRequestsDay: latest.reported_limit_requests_day,
      remainingRequestsDay: latest.reported_remaining_requests_day,
      resetRequestsDaySeconds: latest.reported_reset_requests_day_seconds,
      observedAt: latest.requested_at,
    } : null,
  };
}

async function getOpenRouterQuota(apiKey: string): Promise<Record<string, unknown>> {
  const response = await fetch('https://openrouter.ai/api/v1/key', {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    return { source: 'provider_api', status: 'unavailable', httpStatus: response.status };
  }
  const payload: unknown = await response.json();
  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : {};
  const freeRequests = isRecord(data.free_model_daily_requests)
    ? data.free_model_daily_requests
    : {};
  return {
    source: 'provider_api',
    status: 'available',
    fetchedAt: new Date().toISOString(),
    usage: finiteNumber(data.usage),
    usageDaily: finiteNumber(data.usage_daily),
    usageWeekly: finiteNumber(data.usage_weekly),
    usageMonthly: finiteNumber(data.usage_monthly),
    limit: finiteNumber(data.limit),
    limitRemaining: finiteNumber(data.limit_remaining),
    freeRequestsUsed: finiteNumber(freeRequests.used),
    freeRequestsLimit: finiteNumber(freeRequests.limit),
    freeRequestsRemaining: finiteNumber(freeRequests.remaining),
    limitReset: typeof data.limit_reset === 'string' ? data.limit_reset : null,
  };
}

async function loadMonitoringData(rangeDays: number) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Konfigurasi server monitoring belum tersedia.');
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const since = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000).toISOString();
  const chatActivitySince = new Date(
    Date.now() - 24 * 60 * 60 * 1000,
  ).toISOString();
  const [usageResult, chatActivityResult] = await Promise.all([
    client
      .from('ai_provider_usage')
      .select(
        'provider,model,requested_at,succeeded,http_status,latency_ms,input_tokens,output_tokens,total_tokens,error_category,reported_limit_requests,reported_remaining_requests,reported_reset_requests_seconds,reported_limit_requests_day,reported_remaining_requests_day,reported_reset_requests_day_seconds',
      )
      .gte('requested_at', since)
      .order('requested_at', { ascending: false })
      .limit(5000),
    client
      .from('ai_chat_activity')
      .select('username,requested_at,user_message,assistant_answer')
      .gte('requested_at', chatActivitySince)
      .order('requested_at', { ascending: false })
      .limit(1000),
  ]);
  if (usageResult.error) throw new Error('Data pemakaian AI tidak dapat dimuat.');
  if (chatActivityResult.error) throw new Error('Aktivitas chat Kaja tidak dapat dimuat.');

  const rows = (usageResult.data ?? []) as UsageRow[];
  const chatActivity = (chatActivityResult.data ?? []) as ChatActivityRow[];
  const openRouterKey = Deno.env.get('OPENROUTER_API_KEY')?.trim() ?? '';
  const openRouterKey2 = Deno.env.get('OPENROUTER_API_KEY_2')?.trim() ?? '';
  let openRouterQuota: Record<string, unknown> = {
    source: 'provider_api',
    status: 'not_configured',
  };
  if (openRouterKey) {
    try {
      openRouterQuota = await getOpenRouterQuota(openRouterKey);
    } catch {
      openRouterQuota = {
        source: 'provider_api',
        status: 'unavailable',
        message: 'Status kuota OpenRouter belum dapat diambil.',
      };
    }
  }
  let openRouterQuota2: Record<string, unknown> = {
    source: 'provider_api',
    status: 'not_configured',
  };
  if (openRouterKey2) {
    try {
      openRouterQuota2 = await getOpenRouterQuota(openRouterKey2);
    } catch {
      openRouterQuota2 = {
        source: 'provider_api',
        status: 'unavailable',
        message: 'Status kuota OpenRouter cadangan belum dapat diambil.',
      };
    }
  }

  const quotaByProvider: Record<Provider, Record<string, unknown>> = {
    openrouter: openRouterQuota,
    openrouter2: openRouterQuota2,
    cloudflare: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota Neurons resmi tidak tersedia dari endpoint yang dipakai Kaja.',
    },
    gemini: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini2: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 2 cadangan hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini3: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 3 hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini4: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 4 hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini5: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 5 hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini6: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 6 hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini7: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 7 hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    gemini8: {
      source: 'kaja_logs',
      status: 'not_available',
      message: 'Kuota proyek Gemini 8 hanya ditampilkan sebagai error limit dari pemakaian Kaja.',
    },
    groq: {
      source: 'last_provider_response',
      status: rows.some((row) => row.provider === 'groq' && (
        row.reported_limit_requests !== null || row.reported_limit_requests_day !== null
      )) ? 'available' : 'no_data',
      message: 'Nilai diambil dari header rate-limit Groq jika dikirim oleh respons provider.',
    },
    kilo: {
      source: 'kilo_gateway_docs',
      status: 'not_available',
      message: 'Kuota model gratis Kilo untuk akses anonim berbasis IP; angka dan sisa kuota tidak tersedia pada respons yang diuji.',
    },
    anyapi: {
      source: 'anyapi_free_model',
      status: 'not_available',
      message: 'Batas model gratis AnyAPI dipakai bersama; kuota harian tidak tersedia dari endpoint Kaja.',
    },
    nvidia: {
      source: 'nvidia_trial',
      status: 'no_data',
      message: 'NVIDIA NIM memakai API trial; kuota dan limit tersedia pada detail respons atau dashboard akun NVIDIA.',
    },
  };

  return {
    rangeDays,
    loadedAt: new Date().toISOString(),
    limitedRows: rows.length === 5000,
    providers: getConfiguredProviders().map((provider) => summarizeProvider(
      provider,
      rows,
      quotaByProvider[provider],
    )),
    events: rows.slice(0, 100),
    chatActivity,
  };
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  let body: MonitoringRequest;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Permintaan tidak valid.' }, 400);
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rangeDays = body.rangeDays ?? 7;
  if (!username || !password || ![1, 7, 30].includes(rangeDays)) {
    return jsonResponse({ error: 'Username, password, dan periode yang valid wajib diisi.' }, 400);
  }

  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!serviceRoleKey) return jsonResponse({ error: 'Layanan monitoring belum dikonfigurasi.' }, 503);

  try {
    if (!await checkAuthRateLimit(username, request, serviceRoleKey, false)) {
      return jsonResponse({ error: 'Terlalu banyak percobaan. Coba lagi setelah beberapa saat.' }, 429);
    }
    if (!await verifyAdministrator(username, password)) {
      if (!await checkAuthRateLimit(username, request, serviceRoleKey, true)) {
        return jsonResponse({ error: 'Terlalu banyak percobaan. Coba lagi setelah beberapa saat.' }, 429);
      }
      return jsonResponse({ error: 'Kredensial tidak valid atau akun bukan Administrator.' }, 401);
    }
    return jsonResponse(await loadMonitoringData(rangeDays));
  } catch (error) {
    console.error('[ai-monitoring] Gagal memuat data:', error);
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Data monitoring tidak dapat dimuat.',
    }, 500);
  }
});
