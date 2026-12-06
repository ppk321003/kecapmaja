// @ts-ignore - Deno imports and types
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// @ts-ignore - Deno types
declare const Deno: any;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Max-Age': '86400',
};

interface SheetOperation {
  spreadsheetId: string;
  operation: 'read' | 'append' | 'update' | 'batch-update' | 'delete' | 'update-sisa-anggaran' | 'health' | 'metadata' | 'sitatan-authenticate' | 'sitatan-reserve-number' | 'sitatan-download-template' | 'sitatan-ensure-bast-columns' | 'bapp-bast-bap-reserve-number' | 'bapp-bast-bap-download-template' | 'bapp-bast-bap-create-google-doc';
  range?: string;
  values?: any[][];
  rowIndex?: number;
  sheetName?: string;
  sessionToken?: string;
  valueInputOption?: 'RAW' | 'USER_ENTERED';
  username?: string;
  password?: string;
  year?: number;
  letterType?: string;
  documentType?: string;
  docxBase64?: string;
  fileName?: string;
  letterId?: string;
  archiveCode?: string;
  archiveSubcode?: string;
  bulan?: number;
  tahun?: number;
  unmatchedItems?: any[];
  rpdUpdates?: any[];
  updates?: Array<{ range: string; values: any[][] }>;
  module?: 'sitatan';
  satker?: string;
}

const SITATAN_SPREADSHEET_ID = '1IvL9Dq6ITKUYMb6r1l6zkZYoaR4F1a0rKEe-0HtaCo0';
const SITATAN_USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const MASTER_CONFIG_SPREADSHEET_ID = '1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ';
const BAPP_BAST_BAP_SPREADSHEET_ID = '1eIXs4Y7X9rMf_3dngJCkVrcWIvnWDI_fazXX_i85F7o';
const BAPP_BAST_BAP_TEMPLATE_ID = '1_WQ9IDEtfKnV8saQTmeB6NSn2fEp-NJWWzxlGbBU-no';
const SITATAN_CONFIG_CACHE_TTL_MS = 60_000;
const SITATAN_TYPES = [
  'Surat Keputusan',
  'Surat Perintah/Surat Tugas',
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Keterangan',
  'Surat Pengantar',
  'Laporan',
  'Formulir Permintaan',
  'Serah Terima BMN / Persediaan',
];
const SITATAN_BAST_TYPE = 'Serah Terima BMN / Persediaan';
const SITATAN_BAST_REQUIRED_COLUMN_COUNT = 40;
const SITATAN_ARCHIVE_TYPES = new Set([
  'Surat Perintah/Surat Tugas',
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Keterangan',
  'Surat Pengantar',
  'Formulir Permintaan',
  SITATAN_BAST_TYPE,
]);
const SITATAN_GENERAL_SEQUENCE_TYPES = new Set([
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Keterangan',
  'Surat Pengantar',
  'Formulir Permintaan',
  SITATAN_BAST_TYPE,
]);
const SITATAN_BAST_TEMPLATE_IDS: Record<string, string> = {
  Persediaan: '1SGnVu_iaMADN0utwIo79dr7QAeg8vD8j9Lu8INSWGEo',
  BMN: '1ZWgSN30dmYeTrVK4RPadmpaj0sVWV3BYui44Ysr-F7k',
};
const SITATAN_TEMPLATE_IDS: Record<string, string> = {
  'Surat Keputusan': '1XKR_PWsAOjwpomZ_MJ0Yiq6oqgtwmqTGgTV12CfxtzI',
  'Surat Perintah/Surat Tugas': '1FoekMR9FbNqc-4STMCKBLS8ucEQLruMetV79oonGURA',
  'Surat Dinas': '1vuSK5x5-bZVXFrRmEDC5d61bd2l73dwqpOoX6d-Ybk4',
  'Nota Dinas/Memorandum': '1NtFy7ReehHbrJNu0SFlImuJvslAJQ5-8oJGHNggtdcI',
  'Surat Undangan Intern': '1c6gNAfqCg2T8NQUbTnaqAt-foNpwE7glMGB80CnrSwo',
  'Surat Undangan Ekstern': '1FU6IAYGhOYuUlB4RcJrTtao1w6hXUB5QLObC7jzmU7M',
  'Surat Keterangan': '1cFyqxp8KaGCtkDKrVE1I3Qc2guWFbNnIoiFPTCml4Ec',
  'Surat Pengantar': '17jf2Ddz2s1PKBWe9P7Id6cml31xlOLRoDWxvJWe0oHU',
  Laporan: '1S3z3D8elcHYEWu9S8BXAbu8b--CfSnNcvN3O6OApxFA',
};

function normalizeSitatanArchiveSubcode(value: string): string {
  const subcode = value.trim();
  return /^\d{1,3}$/.test(subcode) ? subcode.padStart(3, '0') : subcode;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasNonEmptyStrings(value: unknown, fields: string[]): boolean {
  return isRecord(value)
    && fields.every((field) => typeof value[field] === 'string' && value[field].trim().length > 0);
}

function isValidBastFormData(formType: string, value: unknown): boolean {
  if (!isRecord(value) || value.formType !== formType) return false;
  if (formType === 'Persediaan') {
    const form = value.persediaan;
    return isRecord(form)
      && hasNonEmptyStrings(form, [
        'pihak1Nama', 'pihak1Jabatan', 'pihak1Nip',
        'pihak2Nama', 'pihak2Jabatan', 'pihak2Nip',
      ])
      && Array.isArray(form.items)
      && form.items.length > 0
      && form.items.every((item) => hasNonEmptyStrings(item, ['namaBarang', 'kodeBarang', 'satuan', 'volume']));
  }
  if (formType === 'BMN') {
    const form = value.bmn;
    return isRecord(form)
      && hasNonEmptyStrings(form, ['pihak2Nama', 'pihak2Nip', 'pihak2Jabatan'])
      && Array.isArray(form.items)
      && form.items.length > 0
      && form.items.every((item) => hasNonEmptyStrings(item, [
        'jenisBarang', 'merk', 'type', 'tahunPerolehan', 'nup',
      ]));
  }
  return false;
}

async function getAccessToken(scope = 'https://www.googleapis.com/auth/spreadsheets') {
  console.log('Getting access token...');
  
  let privateKey: string;
  let serviceAccountEmail: string;
  
  // Try to parse as JSON first (if full service account JSON is provided)
  const googlePrivateKeyEnv = Deno.env.get('GOOGLE_PRIVATE_KEY');
  const googleServiceAccountEmailEnv = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  
  try {
    // Check if GOOGLE_PRIVATE_KEY contains full JSON
    if (googlePrivateKeyEnv?.includes('"type"')) {
      console.log('Parsing full service account JSON from GOOGLE_PRIVATE_KEY');
      const serviceAccount = JSON.parse(googlePrivateKeyEnv);
      privateKey = serviceAccount.private_key.replace(/\\n/g, '\n');
      serviceAccountEmail = serviceAccount.client_email;
    } else if (googleServiceAccountEmailEnv?.includes('"type"')) {
      console.log('Parsing full service account JSON from GOOGLE_SERVICE_ACCOUNT_EMAIL');
      const serviceAccount = JSON.parse(googleServiceAccountEmailEnv);
      privateKey = serviceAccount.private_key.replace(/\\n/g, '\n');
      serviceAccountEmail = serviceAccount.client_email;
    } else {
      // Individual fields provided
      console.log('Using individual credential fields');
      privateKey = googlePrivateKeyEnv?.replace(/\\n/g, '\n') || '';
      serviceAccountEmail = googleServiceAccountEmailEnv || '';
    }
  } catch (e) {
    console.error('Error parsing credentials:', e);
    // Fall back to individual fields
    privateKey = googlePrivateKeyEnv?.replace(/\\n/g, '\n') || '';
    serviceAccountEmail = googleServiceAccountEmailEnv || '';
  }

  console.log('Service account email:', serviceAccountEmail);
  console.log('Private key exists:', !!privateKey);
  console.log('Private key length:', privateKey?.length || 0);

  if (!privateKey || !serviceAccountEmail) {
    console.error('Missing Google credentials');
    throw new Error('Missing Google credentials');
  }

  const now = Math.floor(Date.now() / 1000);
  const expiry = now + 3600;

  const header = {
    alg: 'RS256',
    typ: 'JWT',
  };

  const payload = {
    iss: serviceAccountEmail,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    exp: expiry,
    iat: now,
  };

  // Create JWT manually
  const encodedHeader = btoa(JSON.stringify(header))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  
  const encodedPayload = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const unsignedToken = `${encodedHeader}.${encodedPayload}`;

  console.log('Importing private key...');
  
  // Import the private key
  const pemHeader = '-----BEGIN PRIVATE KEY-----';
  const pemFooter = '-----END PRIVATE KEY-----';
  const pemContents = privateKey
    .replace(pemHeader, '')
    .replace(pemFooter, '')
    .replace(/\s/g, '');
  
  const binaryDer = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));

  const key = await crypto.subtle.importKey(
    'pkcs8',
    binaryDer,
    {
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256',
    },
    false,
    ['sign']
  );

  console.log('Signing JWT...');
  const encoder = new TextEncoder();
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    encoder.encode(unsignedToken)
  );

  const encodedSignature = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const jwt = `${unsignedToken}.${encodedSignature}`;

  console.log('Requesting access token from Google...');
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });

  const tokenData = await tokenResponse.json();
  console.log('Token response status:', tokenResponse.status);
  
  if (!tokenResponse.ok) {
    console.error('Token error:', tokenData);
    throw new Error(`Failed to get access token: ${JSON.stringify(tokenData)}`);
  }
  
  console.log('Access token obtained successfully');
  return tokenData.access_token;
}

async function getSheetIdByName(spreadsheetId: string, accessToken: string, sheetName: string): Promise<number> {
  console.log(`Getting sheet ID for sheet name: ${sheetName}`);
  try {
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const data = await response.json();
    
    if (!data.sheets) {
      console.warn('No sheets found in spreadsheet, defaulting to sheet ID 0');
      return 0;
    }
    
    const sheet = data.sheets.find((s: any) => s.properties.title === sheetName);
    if (!sheet) {
      console.warn(`Sheet "${sheetName}" not found, defaulting to sheet ID 0. Available sheets:`, data.sheets.map((s: any) => s.properties.title));
      return 0;
    }
    
    const sheetId = sheet.properties.sheetId;
    console.log(`Found sheet "${sheetName}" with ID: ${sheetId}`);
    return sheetId;
  } catch (error) {
    console.error('Error getting sheet ID:', error);
    console.warn('Defaulting to sheet ID 0');
    return 0;
  }
}

// Normalize values for consistent matching
// Handles ALL case variations (GG, gg, Gg, gG, BMA, bma, etc.) + extra spaces/special chars
function normalizeForMatching(value: any): string {
  if (!value) return '';
  
  let str = String(value)
    .replace(/^'+/, '')   // Strip leading apostrophes (Google Sheets text prefix)
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\s_-]+/g, '_');
  
  // Normalize sub_komponen to 3 digits (pad with zeros)
  if (/^\d+(_|$)/.test(str)) {
    const parts = str.split('_');
    parts[0] = parts[0].padStart(3, '0');
    return parts.join('_');
  }
  
  // Handle pure numeric strings
  if (/^\d+$/.test(str)) {
    return str.padStart(3, '0');
  }
  
  // Strip kode prefix like "000081. " or "81. "
  const withoutPrefix = str.replace(/^\d+\.\s*/, '');
  
  return withoutPrefix.trim();
}

// Generate deterministic ID dari 7-field composite key
// Format: "054.01.GG_2886_2886.EBA_2886.EBA.994_051_WA_524111_PERJALANAN_ADMINISTRASI_BMN"
// PENTING: Gunakan RAW values (bukan normalized) untuk ID generation
function generateDeterministicId(
  program: string,
  kegiatan: string,
  rincian: string,
  komponen: string,
  subkomp: string,
  akun: string,
  uraian: string
): string {
  // Clean uraian: uppercase, keep only alphanumeric + space, replace space with underscore
  const cleanedUraian = (uraian || '')
    .substring(0, 100) // Limit to 100 chars
    .replace(/[^\w\s]/g, '') // Remove special chars
    .replace(/\s+/g, '_') // Replace spaces with underscore
    .toUpperCase();
  
  const id = [
    program || 'UNKNOWN',
    kegiatan || 'UNKNOWN',
    rincian || 'UNKNOWN',
    komponen || 'UNKNOWN',
    subkomp || 'UNKNOWN',
    akun || 'UNKNOWN',
    cleanedUraian || 'UNKNOWN',
  ].join('_');
  
  return id;
}

// Normalize sub_komponen value to 3-digit format with text prefix
// Handles both plain numbers (051) and with program suffix (051_GG)
function normalizeSubKomponenValue(value: any): string {
  if (!value) return '';
  
  const str = String(value).trim();
  
  // If it already has program suffix like "051_GG", keep it as-is
  // Don't add quote prefix - Google Sheets will handle format properly
  if (str.includes('_')) {
    console.log(`[normalizeSubKomponenValue] Special case with program suffix: ${str}`);
    return str;
  }
  
  // If it's just digits, pad to 3 (e.g., "1" → "001", "51" → "051")
  if (/^\d+$/.test(str)) {
    const padded = str.padStart(3, '0');
    console.log(`[normalizeSubKomponenValue] Digit normalization: ${str} → ${padded}`);
    return padded;
  }
  
  // If it has format like "52.0A", normalize the numeric part to 3 digits
  const match = str.match(/^(\d+)(\..*)?$/);
  if (match) {
    const numPart = match[1].padStart(3, '0');
    const suffix = match[2] || '';
    const result = `${numPart}${suffix}`;
    console.log(`[normalizeSubKomponenValue] Format normalization: ${str} → ${result}`);
    return result;
  }
  
  // For other formats, keep as-is
  console.log(`[normalizeSubKomponenValue] Unknown format, keeping as-is: ${str}`);
  return str;
}

// Convert column index (0-based) to column letter (A, B, C, ..., Z, AA, AB, etc.)
function indexToColumnLetter(index: number): string {
  let result = '';
  index = index + 1; // Convert to 1-based for column letters
  while (index > 0) {
    index--; // Adjust for 0-based calculation
    result = String.fromCharCode(65 + (index % 26)) + result;
    index = Math.floor(index / 26);
  }
  return result;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isRateLimited = (status: number, data: any): boolean => {
  if (status === 429) return true;
  const reason = data?.error?.details?.find((d: any) => d?.reason)?.reason;
  return reason === 'RATE_LIMIT_EXCEEDED';
};

const isTransientGoogleError = (status: number, data: any): boolean => {
  if (isRateLimited(status, data)) return true;
  if ([500, 502, 503, 504].includes(status)) return true;
  const reason = data?.error?.details?.find((d: any) => d?.reason)?.reason;
  return ['backendError', 'internalError', 'unavailable'].includes(reason);
};

async function fetchGoogleSheetsWithRetry(
  url: string,
  init: RequestInit,
  context: string,
  maxRetries = 5
): Promise<any> {
  let lastError: any = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, init);
    const data = await response.json().catch(() => ({}));

    if (response.ok) {
      return data;
    }

    lastError = data;

    if (isTransientGoogleError(response.status, data) && attempt < maxRetries) {
      const baseDelayMs = 1000;
      const backoffMs = Math.min(baseDelayMs * 2 ** attempt, 10000);
      const jitterMs = Math.floor(Math.random() * 300);
      const waitMs = backoffMs + jitterMs;
      console.warn(`⚠️ ${context} rate limited (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${waitMs}ms`);
      await sleep(waitMs);
      continue;
    }

    throw new Error(`${context} failed: ${JSON.stringify(data)}`);
  }

  throw new Error(`${context} failed after retries: ${JSON.stringify(lastError)}`);
}

type SitatanSheetConfig = {
  bySatker: Map<string, string>;
  satkersBySheetId: Map<string, string[]>;
};

let sitatanSheetConfigCache: { expiresAt: number; config: SitatanSheetConfig } | null = null;

async function getSitatanSheetConfig(accessToken: string): Promise<SitatanSheetConfig> {
  if (sitatanSheetConfigCache && sitatanSheetConfigCache.expiresAt > Date.now()) {
    return sitatanSheetConfigCache.config;
  }

  const range = encodeURIComponent('satker_config!A:AG');
  const data = await fetchGoogleSheetsWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_CONFIG_SPREADSHEET_ID}/values/${range}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
    'Read Sitatan Satker configuration',
    3,
  );
  const rows: unknown[][] = Array.isArray(data.values) ? data.values : [];
  if (String(rows[0]?.[32] ?? '').trim().toLowerCase() !== 'sitatan_sheet') {
    throw new Error('Header kolom AG pada satker_config harus bernama sitatan_sheet.');
  }

  const bySatker = new Map<string, string>();
  const satkersBySheetId = new Map<string, string[]>();
  for (const row of rows.slice(1)) {
    const satker = String(row[0] ?? '').trim();
    const rawSheetId = String(row[32] ?? '').trim();
    if (!satker || !rawSheetId) continue;
    const sheetId = rawSheetId.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? rawSheetId;
    bySatker.set(satker, sheetId);
    satkersBySheetId.set(sheetId, [...(satkersBySheetId.get(sheetId) ?? []), satker]);
  }

  const config = { bySatker, satkersBySheetId };
  sitatanSheetConfigCache = { expiresAt: Date.now() + SITATAN_CONFIG_CACHE_TTL_MS, config };
  return config;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return buffer;
}

async function signSitatanSession(payload: {
  username: string;
  role: string;
  satker: string;
  expiresAt: number;
}): Promise<string> {
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!secret) throw new Error('Supabase service key is unavailable for Sitatan session signing.');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const encodedPayload = encodeBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encodedPayload));
  return `${encodedPayload}.${encodeBase64Url(new Uint8Array(signature))}`;
}

async function verifySitatanSession(token: string): Promise<{ username: string; role: string; satker: string } | null> {
  try {
    const [encodedPayload, encodedSignature, extra] = token.split('.');
    if (!encodedPayload || !encodedSignature || extra) return null;
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!secret) throw new Error('Supabase service key is unavailable for Sitatan session validation.');
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      decodeBase64Url(encodedSignature),
      new TextEncoder().encode(encodedPayload),
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedPayload)));
    if (typeof payload?.expiresAt !== 'number' || payload.expiresAt <= Date.now()) return null;
    if (
      typeof payload?.satker !== 'string'
      || !payload.satker.trim()
      || typeof payload?.username !== 'string'
      || !payload.username.trim()
      || typeof payload?.role !== 'string'
      || !payload.role.trim()
    ) return null;
    return { username: payload.username, role: payload.role, satker: payload.satker };
  } catch (error) {
    console.warn('[Sitatan] Session validation failed:', error);
    return null;
  }
}

serve(async (req: Request) => {
  console.log('Google Sheets function invoked');
  
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const body = await req.json();
    const { operation: opForLog, spreadsheetId: ssForLog, range: rangeForLog } = body || {};
    console.log('Request:', JSON.stringify({ operation: opForLog, spreadsheetId: ssForLog, range: rangeForLog }));
    
    const {
      spreadsheetId,
      operation,
      range,
      values,
      rowIndex,
      sheetName,
      sessionToken,
      username,
      password,
      year,
      letterType,
      letterId,
      archiveCode,
      archiveSubcode,
      module,
      satker,
      documentType,
      docxBase64,
      fileName,
    }: SheetOperation = body;
    
    // Health check endpoint - no credentials needed
    if (operation === 'health') {
      return new Response(JSON.stringify({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        hasGoogleCredentials: !!(Deno.env.get('GOOGLE_PRIVATE_KEY') && Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL'))
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    // Validate required fields for non-health operations
    if (!operation) {
      return new Response(JSON.stringify({ error: 'Missing required field: operation' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    if (!spreadsheetId && operation !== 'sitatan-authenticate') {
      return new Response(JSON.stringify({ error: 'Missing required field: spreadsheetId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'bapp-bast-bap-create-google-doc') {
      if (
        spreadsheetId !== BAPP_BAST_BAP_SPREADSHEET_ID
        || typeof docxBase64 !== 'string'
        || docxBase64.length === 0
        || docxBase64.length > 3_000_000
        || docxBase64.length % 4 !== 0
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(docxBase64)
        || typeof fileName !== 'string'
        || !fileName.trim()
      ) {
        return new Response(JSON.stringify({ error: 'Data dokumen BAPP/BAST/BAP tidak valid untuk disimpan ke Drive.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (!await verifySitatanSession(sessionToken || '')) {
        return new Response(JSON.stringify({ error: 'Sesi login tidak valid atau kedaluwarsa. Silakan keluar dan masuk kembali.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const docxBytes = Uint8Array.from(atob(docxBase64), (character) => character.charCodeAt(0));
      if (docxBytes.length === 0 || docxBytes.length > 2_000_000) {
        return new Response(JSON.stringify({ error: 'Ukuran dokumen BAPP/BAST/BAP melewati batas unggahan.' }), {
          status: 413,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const appsScriptUrl = Deno.env.get('BAPP_BAST_BAP_APPS_SCRIPT_URL')?.trim() ?? '';
      const sharedToken = Deno.env.get('BAPP_BAST_BAP_GAS_TOKEN') ?? '';
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(appsScriptUrl) || !sharedToken) {
        return new Response(JSON.stringify({
          error: 'Integrasi Google Doc belum dikonfigurasi. Publikasikan Web App Google Apps Script, lalu atur URL dan token integrasinya.',
        }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const appsScriptResponse = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: sharedToken,
          fileName: fileName.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 180),
          docxBase64,
        }),
        redirect: 'follow',
      });
      const appsScriptText = await appsScriptResponse.text();
      let createdFile: Record<string, unknown> | null = null;
      try {
        const parsed: unknown = JSON.parse(appsScriptText);
        if (isRecord(parsed)) createdFile = parsed;
      } catch {
        // Apps Script may redirect to a Google error page when its Web App is not publicly callable.
      }

      if (!appsScriptResponse.ok || typeof createdFile?.id !== 'string' || createdFile.error) {
        const scriptError = typeof createdFile?.error === 'string' ? createdFile.error : '';
        console.error('[BAPP/BAST/BAP] Google Apps Script creation failed:', {
          status: appsScriptResponse.status,
          error: scriptError || 'Non-JSON or incomplete Apps Script response',
        });
        throw new Error(scriptError || 'Google Apps Script tidak mengembalikan hasil. Pastikan Web App sudah dipublikasikan dan aksesnya diatur sesuai petunjuk.');
      }

      const createdId = String(createdFile.id);
      const webViewLink = typeof createdFile.webViewLink === 'string'
        ? createdFile.webViewLink
        : `https://docs.google.com/document/d/${createdId}/edit`;
      return new Response(JSON.stringify({
        id: createdId,
        name: typeof createdFile.name === 'string' ? createdFile.name : fileName.trim(),
        webViewLink,
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    // Check for required environment variables before processing any real operations
    const googlePrivateKeyEnv = Deno.env.get('GOOGLE_PRIVATE_KEY');
    const googleServiceAccountEmailEnv = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL');
    
    if (!googlePrivateKeyEnv || !googleServiceAccountEmailEnv) {
      const errorMsg = 'Missing required environment variables: GOOGLE_PRIVATE_KEY and/or GOOGLE_SERVICE_ACCOUNT_EMAIL';
      console.error(errorMsg);
      return new Response(JSON.stringify({ error: errorMsg }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const tokenScope = operation === 'bapp-bast-bap-download-template'
      || operation === 'sitatan-download-template'
      ? 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.readonly'
      : undefined;
    const accessToken = await getAccessToken(tokenScope);
    const sitatanConfig = await getSitatanSheetConfig(accessToken);

    if (operation === 'sitatan-authenticate') {
      const normalizedUsername = (username || '').trim().toLowerCase();
      const requestedSatker = (satker || '').trim();
      if (!normalizedUsername || !password || !requestedSatker) {
        return new Response(JSON.stringify({ error: 'Username, password, dan Satker wajib diisi.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (!sitatanConfig.bySatker.has(requestedSatker)) {
        return new Response(JSON.stringify({ error: 'Satker belum memiliki ID Sitatan pada konfigurasi.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const usersRange = encodeURIComponent('user!A:F');
      const usersData = await fetchGoogleSheetsWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${SITATAN_USERS_SPREADSHEET_ID}/values/${usersRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Validate Sitatan user',
        3,
      );
      const userRow = (usersData.values || []).slice(1).find((row: string[]) =>
        (row[0] || '').trim().toLowerCase() === normalizedUsername
        && (row[1] || '').trim() === password
        && (row[5] || '').trim() === requestedSatker,
      );
      if (!userRow) {
        return new Response(JSON.stringify({ error: 'Akun tidak berwenang menggunakan Sitatan untuk Satker ini.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const issuedToken = await signSitatanSession({
        username: (userRow[0] || '').trim(),
        role: (userRow[2] || '').trim(),
        satker: requestedSatker,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      });
      return new Response(JSON.stringify({ sessionToken: issuedToken }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let sitatanSession: { username: string; role: string; satker: string } | null = null;
    const configuredSatkers = sitatanConfig.satkersBySheetId.get(spreadsheetId) ?? [];
    if (
      module === 'sitatan'
      || configuredSatkers.length > 0
      || spreadsheetId === SITATAN_SPREADSHEET_ID
    ) {
      sitatanSession = await verifySitatanSession(sessionToken || '');
      if (!sitatanSession) {
        return new Response(JSON.stringify({ error: 'Sesi Sitatan tidak valid atau telah kedaluwarsa. Silakan masuk kembali.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const authorizedSpreadsheetId = sitatanConfig.bySatker.get(sitatanSession.satker);
      if (!authorizedSpreadsheetId || authorizedSpreadsheetId !== spreadsheetId) {
        return new Response(JSON.stringify({ error: 'Spreadsheet Sitatan tidak sesuai dengan Satker pada sesi login.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    if (operation === 'sitatan-reserve-number') {
      const usesArchiveType = typeof letterType === 'string' && SITATAN_ARCHIVE_TYPES.has(letterType);
      const sequenceTypes = letterType === 'Surat Perintah/Surat Tugas'
        ? [letterType]
        : typeof letterType === 'string' && SITATAN_GENERAL_SEQUENCE_TYPES.has(letterType)
          ? [...SITATAN_GENERAL_SEQUENCE_TYPES]
          : [letterType];
      const normalizedArchiveCode = archiveCode?.trim() ?? '';
      const normalizedArchiveSubcode = normalizeSitatanArchiveSubcode(archiveSubcode ?? '');
      const currentJakartaYear = Number(new Intl.DateTimeFormat('en', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
      }).format(new Date()));
      if (
        !sitatanSession
        || typeof year !== 'number'
        || !Number.isInteger(year)
        || year < 2026
        || year !== currentJakartaYear
        || typeof letterType !== 'string'
        || !SITATAN_TYPES.some((type) => type === letterType)
        || (usesArchiveType && (!normalizedArchiveCode || !normalizedArchiveSubcode))
        || (!usesArchiveType && (normalizedArchiveCode || normalizedArchiveSubcode))
      ) {
        return new Response(JSON.stringify({ error: 'Permintaan reservasi nomor Sitatan tidak valid.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const sequenceRange = encodeURIComponent('DARI_WEB!B:J');
      const sequenceData = await fetchGoogleSheetsWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${sequenceRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Read Sitatan number series',
        3,
      );
      const sequenceRows: unknown[][] = Array.isArray(sequenceData.values) ? sequenceData.values : [];
      const sequenceHeaders = sequenceRows[0]?.map((value) => String(value).trim().toLowerCase()) ?? [];
      if (
        sequenceHeaders[0] !== 'tahun'
        || sequenceHeaders[1] !== 'jenis_surat'
        || sequenceHeaders[2] !== 'nomor_urut'
        || sequenceHeaders[7] !== 'kode_arsip'
        || sequenceHeaders[8] !== 'subkode_arsip'
      ) {
        throw new Error('Header kolom nomor pada DARI_WEB tidak sesuai.');
      }
      let highestSerial = 0;
      for (const row of sequenceRows.slice(1)) {
        if (String(row[0] ?? '').trim() !== String(year)) continue;
        if (!sequenceTypes.includes(String(row[1] ?? '').trim())) continue;
        const serial = Number.parseInt(String(row[2] ?? '').trim(), 10);
        if (Number.isSafeInteger(serial) && serial > highestSerial) highestSerial = serial;
      }

      const supabaseUrl = Deno.env.get('SUPABASE_URL');
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Supabase service configuration is unavailable for Sitatan number reservation.');
      }
      const reservationResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/sitatan_reserve_number_by_series`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_year: year,
          p_letter_type: letterType,
          p_archive_code: normalizedArchiveCode || null,
          p_archive_subcode: normalizedArchiveSubcode || null,
          p_satker_id: sitatanSession.satker,
          p_minimum_next_serial: highestSerial + 1,
          p_reserved_by: sitatanSession.username,
        }),
      });
      const reservationResult = await reservationResponse.json().catch(() => null);
      if (
        !reservationResponse.ok
        || typeof reservationResult !== 'number'
        || !Number.isInteger(reservationResult)
        || reservationResult < 1
      ) {
        console.error('[Sitatan] Number reservation failed:', reservationResult);
        throw new Error('Tidak dapat memperoleh nomor Sitatan yang unik. Silakan coba kembali.');
      }
      return new Response(JSON.stringify({ serial: reservationResult }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;

    if (operation === 'bapp-bast-bap-reserve-number') {
      const validTypes = ['BAPP', 'BAST', 'BAP'];
      const numberColumns: Record<string, string> = { BAPP: 'D', BAST: 'F', BAP: 'H' };
      if (
        spreadsheetId !== BAPP_BAST_BAP_SPREADSHEET_ID
        || !documentType
        || !validTypes.includes(documentType)
        || !Number.isInteger(year)
        || (year ?? 0) < 1900
        || (year ?? 0) > 9999
      ) {
        return new Response(JSON.stringify({ error: 'Permintaan nomor BAPP/BAST/BAP tidak valid.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const numberRange = encodeURIComponent(`Sheet1!${numberColumns[documentType]}2:${numberColumns[documentType]}`);
      const numberData = await fetchGoogleSheetsWithRetry(
        `${baseUrl}/values/${numberRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Read BAPP/BAST/BAP number series',
        3,
      );
      const numberPattern = new RegExp(`^(\\d+)\\/${documentType}\\/3210\\/${year}$`);
      let highestSerial = 0;
      for (const row of numberData.values ?? []) {
        const match = String(row[0] ?? '').trim().match(numberPattern);
        if (!match) continue;
        const serial = Number.parseInt(match[1], 10);
        if (Number.isSafeInteger(serial) && serial > highestSerial) highestSerial = serial;
      }

      const supabaseUrl = Deno.env.get('SUPABASE_URL');
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Supabase service configuration is unavailable for BAPP/BAST/BAP number reservation.');
      }
      const reservationResponse = await fetch(
        `${supabaseUrl}/rest/v1/rpc/edokumen_bapp_bast_bap_reserve_number`,
        {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_document_type: documentType,
            p_year: year,
            p_minimum_next_serial: highestSerial + 1,
          }),
        },
      );
      const reservationResult = await reservationResponse.json().catch(() => null);
      if (
        !reservationResponse.ok
        || typeof reservationResult !== 'number'
        || !Number.isInteger(reservationResult)
        || reservationResult < 1
      ) {
        console.error('[BAPP/BAST/BAP] Number reservation failed:', reservationResult);
        throw new Error(`Tidak dapat memperoleh nomor ${documentType} yang unik. Silakan coba kembali.`);
      }
      return new Response(JSON.stringify({ serial: reservationResult }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'bapp-bast-bap-download-template') {
      if (spreadsheetId !== BAPP_BAST_BAP_SPREADSHEET_ID) {
        return new Response(JSON.stringify({ error: 'Permintaan template BAPP/BAST/BAP tidak valid.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const templateResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files/${BAPP_BAST_BAP_TEMPLATE_ID}/export?mimeType=application%2Fvnd.openxmlformats-officedocument.wordprocessingml.document`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const templateContentType = templateResponse.headers.get('content-type')?.split(';')[0].trim();
      if (
        !templateResponse.ok
        || templateContentType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        console.error('[BAPP/BAST/BAP] Template export failed:', {
          status: templateResponse.status,
          contentType: templateContentType,
        });
        throw new Error('Template BAPP/BAST/BAP tidak dapat diunduh. Pastikan file dibagikan kepada akun layanan Google yang dikonfigurasi.');
      }
      return new Response(await templateResponse.arrayBuffer(), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (operation === 'sitatan-ensure-bast-columns') {
      if (!sitatanSession || module !== 'sitatan') {
        return new Response(JSON.stringify({ error: 'Sesi Sitatan diperlukan untuk menyiapkan kolom Serah Terima.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const spreadsheetData = await fetchGoogleSheetsWithRetry(
        `${baseUrl}?fields=sheets.properties`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Read Sitatan sheet dimensions',
        3,
      );
      const bastSheet = spreadsheetData.sheets?.find(
        (sheet: any) => sheet.properties?.title === 'DARI_WEB',
      );
      const sheetId = bastSheet?.properties?.sheetId;
      const currentColumnCount = bastSheet?.properties?.gridProperties?.columnCount;
      if (!Number.isInteger(sheetId) || !Number.isInteger(currentColumnCount)) {
        throw new Error('Tidak dapat membaca dimensi tab DARI_WEB untuk menyiapkan kolom Serah Terima.');
      }

      if (currentColumnCount < SITATAN_BAST_REQUIRED_COLUMN_COUNT) {
        await fetchGoogleSheetsWithRetry(
          `${baseUrl}:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              requests: [{
                appendDimension: {
                  sheetId,
                  dimension: 'COLUMNS',
                  length: SITATAN_BAST_REQUIRED_COLUMN_COUNT - currentColumnCount,
                },
              }],
            }),
          },
          'Expand Sitatan DARI_WEB columns',
          3,
        );
      }

      return new Response(JSON.stringify({
        columnCount: Math.max(currentColumnCount, SITATAN_BAST_REQUIRED_COLUMN_COUNT),
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'sitatan-download-template') {
      if (
        !sitatanSession
        || !Number.isInteger(rowIndex)
        || (rowIndex ?? 0) < 2
        || !letterId
        || !letterType
        || !SITATAN_TYPES.some((type) => type === letterType)
        || (letterType !== SITATAN_BAST_TYPE && !SITATAN_TEMPLATE_IDS[letterType])
      ) {
        return new Response(JSON.stringify({ error: 'Permintaan unduh template Sitatan tidak valid.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const rowRange = encodeURIComponent(`DARI_WEB!A${rowIndex}:AN${rowIndex}`);
      const rowData = await fetchGoogleSheetsWithRetry(
        `${baseUrl}/values/${rowRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Verify Sitatan template row',
        3,
      );
      const savedRow: unknown[] | undefined = Array.isArray(rowData.values?.[0]) ? rowData.values[0] : undefined;
      if (
        !savedRow
        || String(savedRow[0] ?? '').trim() !== letterId
        || String(savedRow[2] ?? '').trim() !== letterType
      ) {
        return new Response(JSON.stringify({ error: 'Data surat berubah atau tidak ditemukan. Muat ulang daftar Sitatan.' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      let templateId = SITATAN_TEMPLATE_IDS[letterType];
      if (letterType === SITATAN_BAST_TYPE) {
        const formType = String(savedRow[38] ?? '').trim();
        let formData: unknown;
        try {
          formData = JSON.parse(String(savedRow[39] ?? ''));
        } catch {
          return new Response(JSON.stringify({ error: 'Data formulir Serah Terima pada spreadsheet tidak valid.' }), {
            status: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        if (!isValidBastFormData(formType, formData)) {
          return new Response(JSON.stringify({ error: 'Data formulir Serah Terima belum lengkap atau tidak sesuai.' }), {
            status: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        templateId = SITATAN_BAST_TEMPLATE_IDS[formType];
      }
      if (!templateId) throw new Error(`Template ${letterType} tidak dikonfigurasi.`);
      const docxMimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      const templateResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files/${templateId}/export?mimeType=${encodeURIComponent(docxMimeType)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const templateContentType = templateResponse.headers.get('content-type')?.split(';')[0].trim();
      if (
        !templateResponse.ok
        || templateContentType !== docxMimeType
      ) {
        const errorText = await templateResponse.text();
        let providerMessage = '';
        try {
          const errorBody: unknown = JSON.parse(errorText);
          if (isRecord(errorBody) && isRecord(errorBody.error) && typeof errorBody.error.message === 'string') {
            providerMessage = errorBody.error.message;
          }
        } catch {
          providerMessage = '';
        }
        console.error('[Sitatan] Template export failed:', {
          letterType,
          status: templateResponse.status,
          contentType: templateContentType,
          providerMessage,
        });
        throw new Error(
          `Template ${letterType} gagal diekspor dari Google Drive (${templateResponse.status})`
          + `${providerMessage ? `: ${providerMessage}` : '.'} `
          + 'Pastikan file template dibagikan kepada akun layanan Google yang dikonfigurasi.',
        );
      }

      return new Response(await templateResponse.arrayBuffer(), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (operation === 'metadata') {
      const response = await fetch(`${baseUrl}?fields=sheets.properties`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const text = await response.text();
      return new Response(text, {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'read') {
      console.log(`Reading range: ${range || 'Sheet1'}`);
      const encodedRange = encodeURIComponent(range || 'Sheet1');
      const renderOption = (body as any)?.valueRenderOption;
      const readQuery = renderOption ? `?valueRenderOption=${encodeURIComponent(renderOption)}` : '';
      const data = await fetchGoogleSheetsWithRetry(
        `${baseUrl}/values/${encodedRange}${readQuery}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        `Read ${range || 'Sheet1'}`,
        3
      );

      const text = JSON.stringify(data);
      console.log(`Read response for ${range || 'Sheet1'}: ${text.length} bytes`);
      return new Response(text, {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'append') {
      console.log(`Appending to range: ${range || 'Sheet1'}`);
      console.log(`Append row count: ${Array.isArray(values) ? values.length : 0}`);

      const encodedAppendRange = encodeURIComponent(range || 'Sheet1');
      const valueInputOption = body.valueInputOption === 'RAW' || body.valueInputOption === 'USER_ENTERED'
        ? body.valueInputOption
        : module === 'sitatan' || spreadsheetId === SITATAN_SPREADSHEET_ID ? 'RAW' : 'USER_ENTERED';
      const data = await fetchGoogleSheetsWithRetry(
        `${baseUrl}/values/${encodedAppendRange}:append?valueInputOption=${valueInputOption}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values }),
        },
        'Append'
      );

      console.log('✅ Append succeeded');
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'update') {
      // Support both rowIndex-based update and direct range update
      let updateRange = range || 'Sheet1';

      if (rowIndex !== undefined) {
        // Legacy support: if rowIndex is provided, use it with Sheet name
        const sheetName = range?.split('!')[0] || 'Sheet1';
        updateRange = `${sheetName}!A${rowIndex}`;
      }

      console.log(`Updating range: ${updateRange}`);
      console.log(`Update row count: ${Array.isArray(values) ? values.length : 0}`);

      const encodedUpdateRange = encodeURIComponent(updateRange);
      const valueInputOption = body.valueInputOption === 'RAW' || body.valueInputOption === 'USER_ENTERED'
        ? body.valueInputOption
        : module === 'sitatan' || spreadsheetId === SITATAN_SPREADSHEET_ID ? 'RAW' : 'USER_ENTERED';
      const data = await fetchGoogleSheetsWithRetry(
        `${baseUrl}/values/${encodedUpdateRange}?valueInputOption=${valueInputOption}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values }),
        },
        'Update'
      );

      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'batch-update') {
      const updates = Array.isArray(body.updates) ? body.updates : [];

      if (updates.length === 0) {
        return new Response(JSON.stringify({ error: 'Missing required field: updates[]' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const chunkSize = 200;
      let totalChunks = 0;
      let totalUpdatedCells = 0;

      for (let i = 0; i < updates.length; i += chunkSize) {
        const chunk = updates.slice(i, i + chunkSize);
        totalChunks += 1;

        const data = await fetchGoogleSheetsWithRetry(
          `${baseUrl}/values:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              valueInputOption: body.valueInputOption === 'RAW' || body.valueInputOption === 'USER_ENTERED'
                ? body.valueInputOption
                : module === 'sitatan' || spreadsheetId === SITATAN_SPREADSHEET_ID ? 'RAW' : 'USER_ENTERED',
              data: chunk,
            }),
          },
          `Batch update chunk ${totalChunks}`
        );

        totalUpdatedCells += Number(data?.totalUpdatedCells || 0);

        // Small pause to reduce chance of burst limit
        if (i + chunkSize < updates.length) {
          await sleep(250);
        }
      }

      return new Response(JSON.stringify({
        ok: true,
        chunks: totalChunks,
        totalUpdates: updates.length,
        totalUpdatedCells,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'delete' && rowIndex !== undefined) {
      console.log(`Deleting row ${rowIndex}`);
      
      // Get the correct sheet ID based on the sheet name
      const sheetId = sheetName 
        ? await getSheetIdByName(spreadsheetId, accessToken, sheetName)
        : 0; // Default to first sheet if no sheet name provided
      
      console.log(`Using sheet ID: ${sheetId}`);
      
      const response = await fetch(
        `${baseUrl}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: [{
              deleteDimension: {
                range: {
                  sheetId: sheetId,
                  dimension: 'ROWS',
                  startIndex: rowIndex - 1,
                  endIndex: rowIndex,
                },
              },
            }],
          }),
        }
      );
      const data = await response.json();
      console.log('Delete response:', JSON.stringify(data));
      
      if (!response.ok) {
        console.error('Delete failed:', data);
        throw new Error(`Delete failed: ${JSON.stringify(data)}`);
      }
      
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'update-sisa-anggaran') {
      console.log('🔄 Updating sisa_anggaran values...');
      
      try {
        const { values: itemsToUpdate, bulan, tahun, rpdUpdates, unmatchedItems } = body;
        
        console.log('📦 Request body keys:', Object.keys(body).join(', '));
        console.log('📦 Destructured values:');
        console.log('   - itemsToUpdate:', typeof itemsToUpdate, 'isArray:', Array.isArray(itemsToUpdate), 'length:', Array.isArray(itemsToUpdate) ? itemsToUpdate.length : 'N/A');
        console.log('   - bulan:', bulan, 'tahun:', tahun);
        console.log('   - rpdUpdates:', typeof rpdUpdates, 'isArray:', Array.isArray(rpdUpdates), 'length:', Array.isArray(rpdUpdates) ? rpdUpdates.length : 'N/A');
        console.log('   - unmatchedItems:', typeof unmatchedItems, 'isArray:', Array.isArray(unmatchedItems), 'length:', Array.isArray(unmatchedItems) ? unmatchedItems.length : 'N/A');
        
        if (!itemsToUpdate || !Array.isArray(itemsToUpdate)) {
          const errorMsg = `Invalid itemsToUpdate: ${!itemsToUpdate ? 'null/undefined' : `not array, type=${typeof itemsToUpdate}`}. Body keys: ${Object.keys(body).join(', ')}`;
          console.error('❌ ' + errorMsg);
          return new Response(JSON.stringify({ error: errorMsg, receivedKeys: Object.keys(body) }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const monthStr = String(bulan).padStart(2, '0');
        
        console.log(`Processing ${itemsToUpdate.length} items for bulan=${bulan}, tahun=${tahun}`);
        console.log('Strategy: Create new monthly sheet and append items there');

        // Create versioned sheet name: budget_items_jan_2026, budget_items_feb_2026, etc.
        const bulanNames = ['', 'jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
        const bulanName = bulanNames[bulan] || String(bulan).padStart(2, '0');
        const versionedSheetName = `budget_items_${bulanName}_${tahun}`;
        
        console.log(`📅 Creating/using versioned sheet: ${versionedSheetName}`);

        // Read budget_items sheet to get header structure
        const mainSheetName = 'budget_items';
        const readResponse = await fetch(
          `${baseUrl}/values/${mainSheetName}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        
        if (!readResponse.ok) {
          throw new Error(`Failed to read main sheet: ${readResponse.status}`);
        }
        
        const readData = await readResponse.json();
        
        if (!readData.values || readData.values.length < 2) {
          throw new Error('Budget items sheet is empty or not found');
        }

        const headers = readData.values[0];
        const headerIndexes: { [key: string]: number } = {};
        headers.forEach((header: string, index: number) => {
          headerIndexes[header.toLowerCase()] = index;
        });

        console.log('📊 Sheet headers found:', headers.length, 'columns');
        
        const subKomponenIndex = headerIndexes['sub_komponen'];
        
        if (subKomponenIndex === undefined) {
          console.warn('⚠️  sub_komponen column not found, will skip normalization');
        }

        // SIMPLIFIED: Trust frontend matching - just prepare rows to INSERT
        // Frontend already correctly matched these 609 items to existing budget items
        // We just need to format them as sheet rows
        const rowsToInsert: any[] = [];
        let normalizedCount = 0;

        console.log(`📝 Preparing ${itemsToUpdate.length} items to INSERT into ${mainSheetName}`);
        itemsToUpdate.forEach((item: any, idx: number) => {
          const newRow = new Array(headers.length).fill('');
          
          // Map all columns from item to row
          headers.forEach((header: string, colIndex: number) => {
            const headerLower = header.toLowerCase();
            
            // Copy column values from item where available
            if (headerLower === 'id') newRow[colIndex] = item.id || '';
            else if (headerLower === 'program_pembebanan') newRow[colIndex] = item.program_pembebanan || '';
            else if (headerLower === 'kegiatan') newRow[colIndex] = item.kegiatan || '';
            else if (headerLower === 'rincian_output') newRow[colIndex] = item.rincian_output || '';
            else if (headerLower === 'komponen_output') newRow[colIndex] = item.komponen_output || '';
            else if (headerLower === 'sub_komponen') {
              // Will normalize below
              if (item.sub_komponen !== undefined && item.sub_komponen !== null && item.sub_komponen !== '') {
                try {
                  const normalizedValue = normalizeSubKomponenValue(item.sub_komponen);
                  newRow[colIndex] = `'${normalizedValue}`;
                  if (newRow[colIndex] !== item.sub_komponen && normalizedValue) {
                    normalizedCount++;
                  }
                } catch (e) {
                  console.warn('Error normalizing sub_komponen for item:', item.uraian, e);
                  newRow[colIndex] = item.sub_komponen || '';
                }
              } else {
                newRow[colIndex] = item.sub_komponen || '';
              }
            } else if (headerLower === 'akun') newRow[colIndex] = item.akun || '';
            else if (headerLower === 'uraian') newRow[colIndex] = item.uraian || '';
            else if (headerLower === 'volume_semula') newRow[colIndex] = item.volume_semula !== undefined ? item.volume_semula : 0;
            else if (headerLower === 'satuan_semula') newRow[colIndex] = item.satuan_semula || '';
            else if (headerLower === 'harga_satuan_semula') newRow[colIndex] = item.harga_satuan_semula !== undefined ? item.harga_satuan_semula : 0;
            else if (headerLower === 'jumlah_semula') newRow[colIndex] = item.jumlah_semula !== undefined ? item.jumlah_semula : 0;
            else if (headerLower === 'volume_menjadi') newRow[colIndex] = item.volume_menjadi !== undefined ? item.volume_menjadi : 1;
            else if (headerLower === 'satuan_menjadi') newRow[colIndex] = item.satuan_menjadi || '';
            else if (headerLower === 'harga_satuan_menjadi') newRow[colIndex] = item.harga_satuan_menjadi !== undefined ? item.harga_satuan_menjadi : 0;
            else if (headerLower === 'jumlah_menjadi') newRow[colIndex] = item.jumlah_menjadi !== undefined ? item.jumlah_menjadi : 0;
            else if (headerLower === 'selisih') newRow[colIndex] = item.selisih !== undefined ? item.selisih : 0;
            else if (headerLower === 'sisa_anggaran') newRow[colIndex] = item.sisa_anggaran !== undefined ? item.sisa_anggaran : 0;
            else if (headerLower === 'blokir') newRow[colIndex] = item.blokir !== undefined ? item.blokir : 0;
            else if (headerLower === 'status') newRow[colIndex] = item.status || 'updated';
            else if (headerLower === 'approved_by') newRow[colIndex] = item.approved_by || '';
            else if (headerLower === 'approved_date') newRow[colIndex] = item.approved_date || '';
            else if (headerLower === 'rejected_date') newRow[colIndex] = item.rejected_date || '';
            else if (headerLower === 'submitted_by') newRow[colIndex] = item.submitted_by || 'import';
            else if (headerLower === 'submitted_date') newRow[colIndex] = item.submitted_date || '';
            else if (headerLower === 'updated_date') newRow[colIndex] = item.updated_date !== undefined ? item.updated_date : new Date().toISOString();
            else if (headerLower === 'notes') newRow[colIndex] = item.notes || '';
            else if (headerLower === 'catatan_ppk') newRow[colIndex] = item.catatan_ppk || '';
          });
          
          rowsToInsert.push(newRow);
          
          if ((idx + 1) % 100 === 0) {
            console.log(`Prepared ${idx + 1}/${itemsToUpdate.length} rows...`);
          }
        });

        console.log(`✅ Prepared ${rowsToInsert.length} rows for INSERT`);
        console.log(`✅ Sub_komponen normalized: ${normalizedCount} items`);
        
        if (rowsToInsert.length > 0) {
          console.log('📋 Sample row [0] (first 10 cols):', rowsToInsert[0].slice(0, 10));
        }

        // Get unmatched items from body
        const unmatchedItemsArg = (body.unmatchedItems || []) as any[];

        // Step 3: Ensure versioned sheet exists and ALWAYS has header
        console.log(`📋 Ensuring ${versionedSheetName} exists and has header...`);

        let versionedSheetExists = false;
        let versionedSheetHasHeader = false;

        try {
          const headerCheckResponse = await fetch(
            `${baseUrl}/values/${versionedSheetName}!1:1`,
            {
              headers: { Authorization: `Bearer ${accessToken}` },
            }
          );

          if (headerCheckResponse.ok) {
            versionedSheetExists = true;
            const headerCheckData = await headerCheckResponse.json();
            versionedSheetHasHeader = Array.isArray(headerCheckData.values?.[0]) && headerCheckData.values[0].length > 0;
            console.log(`✓ ${versionedSheetName} exists (${versionedSheetHasHeader ? 'header found' : 'header missing'})`);
          } else {
            console.log(`ℹ️ ${versionedSheetName} does not exist yet (status ${headerCheckResponse.status})`);
          }
        } catch (err) {
          console.log(`⚠️ Could not verify ${versionedSheetName}, will attempt create/repair`);
        }

        // Create sheet if it doesn't exist
        if (!versionedSheetExists) {
          console.log(`📊 Creating new sheet: ${versionedSheetName}`);
          try {
            const createSheetResponse = await fetch(
              `${baseUrl.replace('/values', '')}:batchUpdate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  requests: [
                    {
                      addSheet: {
                        properties: {
                          title: versionedSheetName,
                          gridProperties: {
                            rowCount: 1000,
                            columnCount: headers.length,
                          },
                        },
                      },
                    },
                  ],
                }),
              }
            );

            const createResult = await createSheetResponse.json();
            if (createSheetResponse.ok && createResult.replies && createResult.replies[0]) {
              console.log(`✅ Created sheet: ${versionedSheetName}`);
              versionedSheetExists = true;
              versionedSheetHasHeader = false;
            } else {
              const errorMsg = createResult?.error?.message || 'Unknown error';
              console.warn(`⚠️ Failed to create sheet:`, errorMsg);
              console.warn(`Response:`, createResult);
            }
          } catch (error) {
            console.warn(`⚠️ Error creating sheet:`, error);
          }
        }

        // Insert/repair header when missing (including pre-existing empty sheet)
        if (versionedSheetExists && !versionedSheetHasHeader) {
          try {
            const endColumnLetter = indexToColumnLetter(headers.length - 1);
            const headerInsertResponse = await fetch(
              `${baseUrl}/values/${versionedSheetName}!A1:${endColumnLetter}1?valueInputOption=USER_ENTERED`,
              {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  values: [headers],
                  majorDimension: 'ROWS',
                }),
              }
            );

            if (headerInsertResponse.ok) {
              console.log(`✅ Header row ensured for ${versionedSheetName}`);
              versionedSheetHasHeader = true;
            } else {
              const headerError = await headerInsertResponse.json();
              console.warn(`⚠️ Failed to ensure header:`, headerError.error?.message);
            }
          } catch (headerError) {
            console.warn(`⚠️ Error ensuring header:`, headerError);
          }
        }

        // Step 4: APPEND matched + unmatched items to VERSIONED sheet (for historical record)
        let appendCountMatched = rowsToInsert.length;
        const appendErrors: string[] = [];

        const rowsToInsertVersioned = [...rowsToInsert];
        if (unmatchedItemsArg.length > 0) {
          console.log(`📦 Including ${unmatchedItemsArg.length} unmatched items into ${versionedSheetName}`);

          unmatchedItemsArg.forEach((unmatchedItem: any) => {
            const unmatchedRow = new Array(headers.length).fill('');

            headers.forEach((header: string, colIndex: number) => {
              const headerLower = header.toLowerCase();

              if (headerLower === 'id') unmatchedRow[colIndex] = unmatchedItem.id || '';
              else if (headerLower === 'program_pembebanan') unmatchedRow[colIndex] = unmatchedItem.program_pembebanan || '';
              else if (headerLower === 'kegiatan') unmatchedRow[colIndex] = unmatchedItem.kegiatan || '';
              else if (headerLower === 'rincian_output') unmatchedRow[colIndex] = unmatchedItem.rincian_output || '';
              else if (headerLower === 'komponen_output') unmatchedRow[colIndex] = unmatchedItem.komponen_output || '';
              else if (headerLower === 'sub_komponen') {
                const normalized = normalizeSubKomponenValue(unmatchedItem.sub_komponen || '');
                unmatchedRow[colIndex] = normalized ? `'${normalized}` : '';
              }
              else if (headerLower === 'akun') unmatchedRow[colIndex] = unmatchedItem.akun || '';
              else if (headerLower === 'uraian') unmatchedRow[colIndex] = unmatchedItem.uraian || '';
              else if (headerLower === 'volume_semula') unmatchedRow[colIndex] = unmatchedItem.volume_semula !== undefined ? unmatchedItem.volume_semula : 0;
              else if (headerLower === 'satuan_semula') unmatchedRow[colIndex] = unmatchedItem.satuan_semula || '';
              else if (headerLower === 'harga_satuan_semula') unmatchedRow[colIndex] = unmatchedItem.harga_satuan_semula !== undefined ? unmatchedItem.harga_satuan_semula : 0;
              else if (headerLower === 'jumlah_semula') unmatchedRow[colIndex] = unmatchedItem.jumlah_semula !== undefined ? unmatchedItem.jumlah_semula : 0;
              else if (headerLower === 'volume_menjadi') unmatchedRow[colIndex] = unmatchedItem.volume_menjadi !== undefined ? unmatchedItem.volume_menjadi : 1;
              else if (headerLower === 'satuan_menjadi') unmatchedRow[colIndex] = unmatchedItem.satuan_menjadi || '';
              else if (headerLower === 'harga_satuan_menjadi') unmatchedRow[colIndex] = unmatchedItem.harga_satuan_menjadi !== undefined ? unmatchedItem.harga_satuan_menjadi : 0;
              else if (headerLower === 'jumlah_menjadi') unmatchedRow[colIndex] = unmatchedItem.jumlah_menjadi !== undefined ? unmatchedItem.jumlah_menjadi : 0;
              else if (headerLower === 'selisih') unmatchedRow[colIndex] = unmatchedItem.selisih !== undefined ? unmatchedItem.selisih : 0;
              else if (headerLower === 'sisa_anggaran') unmatchedRow[colIndex] = unmatchedItem.sisa_anggaran !== undefined ? unmatchedItem.sisa_anggaran : 0;
              else if (headerLower === 'blokir') unmatchedRow[colIndex] = unmatchedItem.blokir !== undefined ? unmatchedItem.blokir : 0;
              else if (headerLower === 'status') unmatchedRow[colIndex] = 'UNMATCHED';
              else if (headerLower === 'approved_by') unmatchedRow[colIndex] = '';
              else if (headerLower === 'approved_date') unmatchedRow[colIndex] = '';
              else if (headerLower === 'rejected_date') unmatchedRow[colIndex] = '';
              else if (headerLower === 'submitted_by') unmatchedRow[colIndex] = 'import';
              else if (headerLower === 'submitted_date') unmatchedRow[colIndex] = unmatchedItem.submitted_date || new Date().toISOString();
              else if (headerLower === 'updated_date') unmatchedRow[colIndex] = new Date().toISOString();
              else if (headerLower === 'notes') unmatchedRow[colIndex] = unmatchedItem.notes || 'Import unmatched - perlu review manual';
              else if (headerLower === 'catatan_ppk') unmatchedRow[colIndex] = unmatchedItem.catatan_ppk || '';
            });

            rowsToInsertVersioned.push(unmatchedRow);
          });
        }

        console.log(`📥 Step 1: Appending ${rowsToInsertVersioned.length} items (matched+unmatched) to ${versionedSheetName}...`);
        
        try {
          if (rowsToInsertVersioned.length > 0) {
            const appendResponse = await fetch(
              `${baseUrl}/values/${versionedSheetName}:append?valueInputOption=USER_ENTERED`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  values: rowsToInsertVersioned,
                }),
              }
            );
            
            const appendResult = await appendResponse.json();
            if (appendResponse.ok) {
              appendCountMatched = rowsToInsertVersioned.length;
              console.log(`✅ Appended ${appendCountMatched} items to ${versionedSheetName}`);
            } else {
              const errorMsg = appendResult?.error?.message || 'Unknown error';
              console.warn(`⚠️ Failed to append to versioned sheet:`, errorMsg);
              appendErrors.push(`Versioned sheet append: ${errorMsg}`);
            }
          }
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          console.error('❌ Error appending to versioned sheet:', errorMsg);
          appendErrors.push(`Versioned sheet error: ${errorMsg}`);
        }

        // Step 4a: UPDATE main sheet budget_items (DON'T APPEND - ONLY UPDATE existing rows)
        console.log(`🔄 Step 2: Updating existing rows in main ${mainSheetName} sheet (DO NOT ADD NEW ROWS)...`);
        
        let updateCountMain = 0;
        try {
          // Build row map of main sheet for matching
          const mainRowMap = new Map<string, {rowIndex: number, data: any[]}>();
          const sisaAnggaranIndex = headerIndexes['sisa_anggaran'];
          
          for (let rowIndex = 1; rowIndex < readData.values.length; rowIndex++) {
            const sheetRow = readData.values[rowIndex];
            const sheetKey = [
              normalizeForMatching(sheetRow[headerIndexes['program_pembebanan']]),
              normalizeForMatching(sheetRow[headerIndexes['kegiatan']]),
              normalizeForMatching(sheetRow[headerIndexes['rincian_output']]),
              normalizeForMatching(sheetRow[headerIndexes['komponen_output']]),
              normalizeForMatching(sheetRow[headerIndexes['sub_komponen']]),
              normalizeForMatching(sheetRow[headerIndexes['akun']]),
              normalizeForMatching(sheetRow[headerIndexes['uraian']]),
            ].join('|');
            

            mainRowMap.set(sheetKey, { rowIndex: rowIndex + 1, data: sheetRow });
          }
          
          console.log(`📊 Built row map with ${mainRowMap.size} entries from main sheet`);
          
          // Prepare batch updates for sisa_anggaran column
          const updateBatches: any[] = [];
          let updateCount = 0;
          
          for (const item of itemsToUpdate) {
            const normalizedSubKomponen = normalizeSubKomponenValue(item.sub_komponen || '');
            const itemKey = [
              normalizeForMatching(item.program_pembebanan || item.program),
              normalizeForMatching(item.kegiatan),
              normalizeForMatching(item.rincian_output),
              normalizeForMatching(item.komponen_output),
              normalizeForMatching(normalizedSubKomponen),
              normalizeForMatching(item.akun),
              normalizeForMatching(item.uraian),
            ].join('|');
            
            const foundMatch = mainRowMap.get(itemKey);
            if (foundMatch && sisaAnggaranIndex !== undefined) {
              // Prepare batch update for sisa_anggaran column
              const columnLetter = indexToColumnLetter(sisaAnggaranIndex);
              updateBatches.push({
                range: `${mainSheetName}!${columnLetter}${foundMatch.rowIndex}`,
                values: [[item.sisa_anggaran !== undefined ? item.sisa_anggaran : 0]],
              });
              updateCount++;
            }
          }
          
          console.log(`📝 Prepared ${updateCount} batch updates for sisa_anggaran in ${mainSheetName}`);
          
          // Send batch updates
          if (updateBatches.length > 0) {
            const batchUpdateResponse = await fetch(
              `${baseUrl}/values:batchUpdate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  data: updateBatches,
                  valueInputOption: 'RAW',
                }),
              }
            );
            
            if (batchUpdateResponse.ok) {
              console.log(`✅ Updated ${updateCount} items' sisa_anggaran in ${mainSheetName}`);
            } else {
              const batchError = await batchUpdateResponse.json();
              console.warn(`⚠️ Failed to update main sheet:`, batchError.error?.message);
              appendErrors.push(`Main sheet update: ${batchError.error?.message}`);
            }
          }
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          console.warn(`⚠️ Error updating main sheet:`, errorMsg);
          appendErrors.push(`Main update error: ${errorMsg}`);
        }

        // Step 4b: APPEND unmatched items to separate unmatched sheet
        let appendCountUnmatched = 0;
        const unmatchedSheetName = `budget_items_unmatched_${bulanName}_${tahun}`;

        console.log(`\n📋 STEP 3: UNMATCHED ITEMS PROCESSING`);
        console.log(`  unmatchedItemsArg.length: ${unmatchedItemsArg?.length || 0}`);

        if (unmatchedItemsArg.length > 0) {
          console.log(`📥 Processing ${unmatchedItemsArg.length} unmatched items → sheet: ${unmatchedSheetName}...`);

          try {
            let unmatchedSheetExists = false;
            let unmatchedSheetHasHeader = false;

            // Check existence + header
            const unmatchedHeaderCheckResponse = await fetch(
              `${baseUrl}/values/${unmatchedSheetName}!1:1`,
              {
                headers: { Authorization: `Bearer ${accessToken}` },
              }
            );

            if (unmatchedHeaderCheckResponse.ok) {
              unmatchedSheetExists = true;
              const unmatchedHeaderData = await unmatchedHeaderCheckResponse.json();
              unmatchedSheetHasHeader = Array.isArray(unmatchedHeaderData.values?.[0]) && unmatchedHeaderData.values[0].length > 0;
              console.log(`✓ ${unmatchedSheetName} exists (${unmatchedSheetHasHeader ? 'header found' : 'header missing'})`);
            } else {
              console.log(`ℹ️ ${unmatchedSheetName} does not exist yet (status ${unmatchedHeaderCheckResponse.status})`);
            }

            // Create sheet if missing
            if (!unmatchedSheetExists) {
              const createUnmatchedSheetResponse = await fetch(
                `${baseUrl.replace('/values', '')}:batchUpdate`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    requests: [
                      {
                        addSheet: {
                          properties: {
                            title: unmatchedSheetName,
                            gridProperties: {
                              rowCount: 1000,
                              columnCount: headers.length,
                            },
                          },
                        },
                      },
                    ],
                  }),
                }
              );

              const createUnmatchedResult = await createUnmatchedSheetResponse.json();
              if (createUnmatchedSheetResponse.ok && createUnmatchedResult.replies && createUnmatchedResult.replies[0]) {
                console.log(`✅ Created sheet: ${unmatchedSheetName}`);
                unmatchedSheetExists = true;
                unmatchedSheetHasHeader = false;
              } else {
                throw new Error(createUnmatchedResult?.error?.message || 'Failed to create unmatched sheet');
              }
            }

            // Ensure header
            if (unmatchedSheetExists && !unmatchedSheetHasHeader) {
              const endColumnLetter = indexToColumnLetter(headers.length - 1);
              const unmatchedHeaderInsertResponse = await fetch(
                `${baseUrl}/values/${unmatchedSheetName}!A1:${endColumnLetter}1?valueInputOption=USER_ENTERED`,
                {
                  method: 'PUT',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    values: [headers],
                    majorDimension: 'ROWS',
                  }),
                }
              );

              if (unmatchedHeaderInsertResponse.ok) {
                unmatchedSheetHasHeader = true;
                console.log(`✅ Header ensured for ${unmatchedSheetName}`);
              } else {
                const headerErr = await unmatchedHeaderInsertResponse.json();
                throw new Error(headerErr?.error?.message || 'Failed to ensure unmatched header');
              }
            }

            // Build unmatched data rows (without header)
            const unmatchedRows: any[][] = unmatchedItemsArg.map((unmatchedItem: any) => {
              const unmatchedRow = new Array(headers.length).fill('');

              headers.forEach((header: string, colIndex: number) => {
                const headerLower = header.toLowerCase();

                if (headerLower === 'id') unmatchedRow[colIndex] = unmatchedItem.id || '';
                else if (headerLower === 'program_pembebanan') unmatchedRow[colIndex] = unmatchedItem.program_pembebanan || '';
                else if (headerLower === 'kegiatan') unmatchedRow[colIndex] = unmatchedItem.kegiatan || '';
                else if (headerLower === 'rincian_output') unmatchedRow[colIndex] = unmatchedItem.rincian_output || '';
                else if (headerLower === 'komponen_output') unmatchedRow[colIndex] = unmatchedItem.komponen_output || '';
                else if (headerLower === 'sub_komponen') {
                  const normalized = normalizeSubKomponenValue(unmatchedItem.sub_komponen || '');
                  unmatchedRow[colIndex] = normalized ? `'${normalized}` : '';
                }
                else if (headerLower === 'akun') unmatchedRow[colIndex] = unmatchedItem.akun || '';
                else if (headerLower === 'uraian') unmatchedRow[colIndex] = unmatchedItem.uraian || '';
                else if (headerLower === 'volume_semula') unmatchedRow[colIndex] = unmatchedItem.volume_semula !== undefined ? unmatchedItem.volume_semula : 0;
                else if (headerLower === 'satuan_semula') unmatchedRow[colIndex] = unmatchedItem.satuan_semula || '';
                else if (headerLower === 'harga_satuan_semula') unmatchedRow[colIndex] = unmatchedItem.harga_satuan_semula !== undefined ? unmatchedItem.harga_satuan_semula : 0;
                else if (headerLower === 'jumlah_semula') unmatchedRow[colIndex] = unmatchedItem.jumlah_semula !== undefined ? unmatchedItem.jumlah_semula : 0;
                else if (headerLower === 'volume_menjadi') unmatchedRow[colIndex] = unmatchedItem.volume_menjadi !== undefined ? unmatchedItem.volume_menjadi : 1;
                else if (headerLower === 'satuan_menjadi') unmatchedRow[colIndex] = unmatchedItem.satuan_menjadi || '';
                else if (headerLower === 'harga_satuan_menjadi') unmatchedRow[colIndex] = unmatchedItem.harga_satuan_menjadi !== undefined ? unmatchedItem.harga_satuan_menjadi : 0;
                else if (headerLower === 'jumlah_menjadi') unmatchedRow[colIndex] = unmatchedItem.jumlah_menjadi !== undefined ? unmatchedItem.jumlah_menjadi : 0;
                else if (headerLower === 'selisih') unmatchedRow[colIndex] = unmatchedItem.selisih !== undefined ? unmatchedItem.selisih : 0;
                else if (headerLower === 'sisa_anggaran') unmatchedRow[colIndex] = unmatchedItem.sisa_anggaran !== undefined ? unmatchedItem.sisa_anggaran : 0;
                else if (headerLower === 'blokir') unmatchedRow[colIndex] = unmatchedItem.blokir !== undefined ? unmatchedItem.blokir : 0;
                else if (headerLower === 'status') unmatchedRow[colIndex] = 'UNMATCHED';
                else if (headerLower === 'approved_by') unmatchedRow[colIndex] = '';
                else if (headerLower === 'approved_date') unmatchedRow[colIndex] = '';
                else if (headerLower === 'rejected_date') unmatchedRow[colIndex] = '';
                else if (headerLower === 'submitted_by') unmatchedRow[colIndex] = 'system';
                else if (headerLower === 'submitted_date') unmatchedRow[colIndex] = new Date().toISOString();
                else if (headerLower === 'updated_date') unmatchedRow[colIndex] = new Date().toISOString();
                else if (headerLower === 'notes') unmatchedRow[colIndex] = 'Item tidak ditemukan di budget_items utama - perlu pengecekan/persetujuan manual';
                else if (headerLower === 'catatan_ppk') unmatchedRow[colIndex] = 'Menunggu review PPK';
              });

              return unmatchedRow;
            });

            if (unmatchedRows.length > 0) {
              const unmatchedAppendResponse = await fetch(
                `${baseUrl}/values/${unmatchedSheetName}:append?valueInputOption=USER_ENTERED`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    values: unmatchedRows,
                  }),
                }
              );

              const unmatchedAppendResult = await unmatchedAppendResponse.json();
              if (unmatchedAppendResponse.ok) {
                appendCountUnmatched = unmatchedRows.length;
                console.log(`✅ Appended ${appendCountUnmatched} unmatched items to ${unmatchedSheetName}`);
              } else {
                const errorMsg = unmatchedAppendResult?.error?.message || 'Unknown error';
                appendErrors.push(`Unmatched items append: ${errorMsg}`);
                console.warn(`⚠️ Failed to append unmatched items: ${errorMsg}`);
              }
            }
          } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            appendErrors.push(`Unmatched error: ${errorMsg}`);
            console.error(`❌ EXCEPTION in unmatched processing: ${errorMsg}`);
          }
        } else {
          console.log(`ℹ️ No unmatched items to process (unmatchedItemsArg.length = 0)`);
        }

        // Step 4c: REMOVED - No longer appending unmatched items to main budget_items sheet
        // Unmatched items only go to versioned sheet and separate unmatched sheet
        // This prevents pagu inflation from accumulating "New" items each upload cycle
        console.log(`ℹ️ Step 4c: SKIPPED - Unmatched items NOT appended to main ${mainSheetName} (inflation prevention)`);
        console.log(`   Unmatched items are in: ${versionedSheetName} and ${unmatchedSheetName}`);

        // Step 5: Update rpd_items dengan bulan updates dan auto-calc total_rpd + sisa_anggaran
        let rpdUpdateCount = 0;
        let rpdCreateCount = 0;
        const rpdUpdateErrors: string[] = [];
        
        // Prepare RPD updates (deduplicated) for matched + unmatched items
        const bulanColumnMap: { [key: number]: string } = {
          1: 'I', 2: 'J', 3: 'K', 4: 'L', 5: 'M', 6: 'N',
          7: 'O', 8: 'P', 9: 'Q', 10: 'R', 11: 'S', 12: 'T'
        };

        const incomingRpdUpdates = Array.isArray(body.rpdUpdates) ? body.rpdUpdates : [];
        const rpdUpdateMap = new Map<string, any>();

        const upsertRpdUpdate = (candidate: any) => {
          const itemId = candidate?.item?.id;
          const bulanColumnLetter = candidate?.bulanColumn || bulanColumnMap[bulan];
          const periodeIni = Number(candidate?.periodeIni ?? 0);

          if (!itemId || !bulanColumnLetter) return;

          const key = `${itemId}|${bulanColumnLetter}`;
          const existing = rpdUpdateMap.get(key);

          if (existing) {
            // Accumulative dedupe: merge fragmented rows for the same budget item & month
            existing.periodeIni = Number(existing.periodeIni ?? 0) + periodeIni;
            // Keep the most complete item payload
            if (!existing.item && candidate.item) {
              existing.item = candidate.item;
            }
            rpdUpdateMap.set(key, existing);
            return;
          }

          rpdUpdateMap.set(key, {
            item: candidate.item,
            bulanColumn: bulanColumnLetter,
            periodeIni,
            bulan,
          });
        };

        // 1) Start from explicit rpdUpdates sent by frontend
        incomingRpdUpdates.forEach((update: any) => upsertRpdUpdate(update));

        // 2) Also add unmatched items to RPD so their realization values are recorded
        console.log(`📦 Adding ${unmatchedItemsArg.length} unmatched items to RPD updates...`);
        unmatchedItemsArg.forEach((unmatchedItem: any) => {
          const itemId = unmatchedItem.id || [
            unmatchedItem.program_pembebanan || unmatchedItem.program || '',
            unmatchedItem.kegiatan || '',
            unmatchedItem.rincian_output || '',
            unmatchedItem.komponen_output || '',
            unmatchedItem.sub_komponen || '',
            unmatchedItem.akun || '',
            unmatchedItem.uraian || '',
          ].join('|');

          upsertRpdUpdate({
            item: {
              id: itemId,
              program_pembebanan: unmatchedItem.program_pembebanan || unmatchedItem.program || '',
              kegiatan: unmatchedItem.kegiatan || '',
              komponen_output: unmatchedItem.komponen_output || '',
              sub_komponen: unmatchedItem.sub_komponen || '',
              akun: unmatchedItem.akun || '',
              uraian: unmatchedItem.uraian || '',
              jumlah_menjadi: unmatchedItem.jumlah_menjadi ?? unmatchedItem.pagu ?? 0,
            },
            bulanColumn: bulanColumnMap[bulan],
            periodeIni: Number(unmatchedItem.periodeIni ?? 0),
            bulan,
          });
        });
        console.log(`✅ RPD update map now has ${rpdUpdateMap.size} entries (matched + unmatched)`);

        const allRpdUpdates = Array.from(rpdUpdateMap.values());
      
      if (allRpdUpdates.length > 0) {
        console.log(`🔄 Step 5: Updating rpd_items with ${allRpdUpdates.length} monthly values (including ${unmatchedItemsArg.length} unmatched items)...`);
        
        try {
          // Read rpd_items sheet
          const rpdReadResponse = await fetch(
            `${baseUrl}/values/rpd_items`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          
          if (!rpdReadResponse.ok) {
            console.warn(`⚠️ Could not read rpd_items sheet, will create new ones if needed`);
          } 
          
          const rpdData = await rpdReadResponse.json();
          const rpdUpdateBatches: any[] = [];
          const rpdCreateRows: any[] = [];
          
          // Extract existing RPD item IDs
          const existingRpdIds = new Set<string>();
          const rpdRowMap = new Map<string, number>(); // ID -> row index (0-based)
          let rpdDataStartIndex = 1; // Assume header at row 0
          
          if (rpdData.values && rpdData.values.length > 0) {
            console.log(`📊 RPD sheet has ${rpdData.values.length} rows`);
            
            // Check if first row is header
            const firstRow = rpdData.values[0];
            let idIndex = 0;
            
            if (Array.isArray(firstRow) && firstRow.length > 0) {
              const firstCell = String(firstRow[0]).toLowerCase().trim();
              if (firstCell === 'id' || isNaN(parseFloat(firstCell))) {
                console.log(`📊 Header row detected`);
                rpdDataStartIndex = 1;
                // Find id column
                for (let i = 0; i < firstRow.length; i++) {
                  if (String(firstRow[i]).toLowerCase().trim() === 'id') {
                    idIndex = i;
                    break;
                  }
                }
              } else {
                console.log(`📊 No header row, treating as data`);
                rpdDataStartIndex = 0;
                idIndex = 0;
              }
            }
            
            // Build map of existing IDs
            for (let i = rpdDataStartIndex; i < rpdData.values.length; i++) {
              const row = rpdData.values[i];
              if (row && row.length > idIndex) {
                const rowId = String(row[idIndex] || '').trim();
                if (rowId) {
                  existingRpdIds.add(rowId);
                  rpdRowMap.set(rowId, i);
                }
              }
            }
            
            console.log(`📊 Found ${existingRpdIds.size} existing RPD items`);
          } else {
            console.log(`📊 RPD sheet is empty, will insert header and create all items`);
            
            // Insert header row first
            const headerRow = [
              'id', 'program_pembebanan', 'kegiatan', 'komponen_output', 'sub_komponen', 'akun', 'uraian',
              'total_pagu', 'jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
              'total_rpd', 'sisa_anggaran', 'status', 'modified_by', 'modified_date'
            ];
            
            try {
              const headerResponse = await fetch(
                `${baseUrl}/values/rpd_items`,
                {
                  method: 'PUT',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    values: [headerRow],
                    majorDimension: 'ROWS',
                  }),
                }
              );
              
              if (headerResponse.ok) {
                console.log(`✅ RPD header row created`);
                rpdDataStartIndex = 1; // Header at row 1, data starts at row 2
              } else {
                console.warn(`⚠️ Failed to create RPD header row`);
              }
            } catch (err) {
              console.warn(`⚠️ Error creating RPD header:`, err);
            }
          }
          
          // Process each rpd update (both matched and unmatched)
          for (const rpdUpdate of allRpdUpdates) {
            const itemId = rpdUpdate.item.id;
            const bulanColumnLetter = rpdUpdate.bulanColumn; // 'I', 'J', etc.
            const periodeIni = rpdUpdate.periodeIni;  // Column 24: Monthly realization value (Periode Ini)
            const bulanNum = rpdUpdate.bulan; // 1-12
            const budgetItem = rpdUpdate.item;
            
            // VALIDASI: Pastikan bulanColumnLetter valid - kalau tidak valid, skip item ini
            if (!bulanColumnLetter || typeof bulanColumnLetter !== 'string' || !['I','J','K','L','M','N','O','P','Q','R','S','T'].includes(bulanColumnLetter)) {
              const errorMsg = `⚠️ Invalid bulanColumn for item ${itemId}: "${bulanColumnLetter}" (bulan: ${bulanNum}). Item SKIPPED!`;
              console.error(`  ❌ ${errorMsg}`);
              rpdUpdateErrors.push(errorMsg);
              continue; // Skip item dengan column yang invalid
            }
            
            console.log(`  🔄 Processing: ${itemId}, bulan ${bulanNum}, periodeIni value ${periodeIni}`);
            
            if (existingRpdIds.has(itemId)) {
              // Item exists - update it
              const rpdRowIndex = rpdRowMap.get(itemId)! + 1; // Convert to 1-indexed for sheets
              
              console.log(`  ✓ Updating existing item at row ${rpdRowIndex}`);
              
              rpdUpdateBatches.push({
                range: `rpd_items!${bulanColumnLetter}${rpdRowIndex}`,
                values: [[periodeIni]],
              });
              
              rpdUpdateBatches.push({
                range: `rpd_items!U${rpdRowIndex}`,
                values: [[`=SUM(I${rpdRowIndex}:T${rpdRowIndex})` ]],
              });
              
              rpdUpdateBatches.push({
                range: `rpd_items!V${rpdRowIndex}`,
                values: [[`=H${rpdRowIndex}-U${rpdRowIndex}`]],
              });
              
              rpdUpdateCount++;
            } else {
              // New item - create it
              console.log(`  + Creating new RPD item`);
              
              // Build row: [id, program, kegiatan, komponen, sub_komponen, akun, uraian, total_pagu, jan-dec, total_rpd, sisa_anggaran, status, modified_by, modified_date]
              const normalizedSubKomponen = normalizeSubKomponenValue(budgetItem.sub_komponen || '');
              const rpdRow = [
                itemId,
                budgetItem.program_pembebanan || '',
                budgetItem.kegiatan || '',
                budgetItem.komponen_output || '',
                `'${normalizedSubKomponen}`, // Force sub_komponen as text with single quote
                budgetItem.akun || '',
                budgetItem.uraian || '',
                Number(budgetItem.jumlah_menjadi ?? budgetItem.total_pagu ?? 0), // total_pagu must not come from sisa_anggaran
              ];
              
              // Add 12 month columns (initially 0, filling in the one with data)
              for (let m = 1; m <= 12; m++) {
                rpdRow.push(m === bulanNum ? periodeIni : 0);
              }
              
              // Calculate the future row number when this will be appended
              // If rpd_items has header at row 1 and current data up to row N,
              // new rows will be appended starting at row N+1
              // Row number in sheet = rpdCreateRows.length + rpdDataStartIndex + 1
              const futureRowNum = rpdCreateRows.length + rpdDataStartIndex + 1;
              
              console.log(`  📍 Calculated future row number: ${futureRowNum} (createRows.length=${rpdCreateRows.length}, dataStartIndex=${rpdDataStartIndex})`);
              
              // total_rpd + sisa_anggaran + status + modified_by + modified_date
              rpdRow.push(
                `=SUM(I${futureRowNum}:T${futureRowNum})`, // total_rpd
                `=H${futureRowNum}-U${futureRowNum}`, // sisa_anggaran
                'new', // status
                '', // modified_by
                new Date().toISOString() // modified_date
              );
              
              rpdCreateRows.push(rpdRow);
              rpdCreateCount++;
            }
          }
          
          console.log(`📊 RPD Processing: ${rpdUpdateCount} updates, ${rpdCreateCount} creates from ${body.rpdUpdates.length} items`);
          
          // Send batch updates if any
          if (rpdUpdateBatches.length > 0) {
            console.log(`📤 Sending ${rpdUpdateBatches.length} RPD update batches...`);
            
            const rpdBatchResponse = await fetch(
              `${baseUrl}/values:batchUpdate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  data: rpdUpdateBatches,
                  valueInputOption: 'USER_ENTERED',
                }),
              }
            );
            
            const rpdBatchResult = await rpdBatchResponse.json();
            if (!rpdBatchResponse.ok) {
              const errorMsg = rpdBatchResult?.error?.message || 'Unknown error';
              console.warn(`⚠️ RPD batch update failed:`, errorMsg);
              rpdUpdateErrors.push(`RPD batch update failed: ${errorMsg}`);
            } else {
              console.log(`✅ RPD batch updates sent successfully`);
            }
          }
          
          // Append new RPD items if any
          if (rpdCreateRows.length > 0) {
            console.log(`📤 Appending ${rpdCreateRows.length} new RPD items...`);
            
            const rpdAppendResponse = await fetch(
              `${baseUrl}/values/rpd_items:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  values: rpdCreateRows,
                }),
              }
            );
            
            const rpdAppendResult = await rpdAppendResponse.json();
            if (!rpdAppendResponse.ok) {
              const errorMsg = rpdAppendResult?.error?.message || 'Unknown error';
              console.warn(`⚠️ RPD append failed:`, errorMsg);
              rpdUpdateErrors.push(`RPD item creation failed: ${errorMsg}`);
            } else {
              console.log(`✅ RPD items appended successfully: ${rpdCreateCount} items`);
            }
          }
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          console.warn(`⚠️ RPD operation error (non-blocking):`, errorMsg);
          rpdUpdateErrors.push(`${errorMsg}`);
        }
      }
      
      console.log(`✅ RPD Step 5 complete: ${rpdUpdateCount} updated, ${rpdCreateCount} created`);
      
      const auditSummaryFromClient = body.auditSummary || {};
      const matchedPeriodeIni = Number(auditSummaryFromClient.totalPeriodeIniMatched ?? 0);
      const unmatchedPeriodeIni = Number(auditSummaryFromClient.totalPeriodeIniUnmatched ?? 0);
      const combinedPeriodeIni = Number(auditSummaryFromClient.totalPeriodeIniCSV ?? (matchedPeriodeIni + unmatchedPeriodeIni));

      const unmatchedByKegiatan = unmatchedItemsArg.reduce((acc: Record<string, number>, item: any) => {
        const key = String(item?.kegiatan || 'UNKNOWN');
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});

      const topUnmatchedItems = [...unmatchedItemsArg]
        .sort((a: any, b: any) => (Number(b?.periodeIni || 0) - Number(a?.periodeIni || 0)))
        .slice(0, 10)
        .map((item: any) => ({
          program_pembebanan: item?.program_pembebanan || '',
          kegiatan: item?.kegiatan || '',
          akun: item?.akun || '',
          uraian: item?.uraian || '',
          periode_ini: Number(item?.periodeIni || 0),
        }));

      // Return success - all data (matched and unmatched) is now appended to budget_items
      const successResponse = {
        success: true,
        matched_appended: appendCountMatched,
        unmatched_appended: appendCountUnmatched,
        total_matched: rowsToInsert.length,
        total_unmatched: unmatchedItemsArg.length,
        total_appended: appendCountMatched + appendCountUnmatched,
        rpd_updated: rpdUpdateCount,
        rpd_created: rpdCreateCount,
        total_requested: itemsToUpdate.length,
        total_processed: appendCountMatched + appendCountUnmatched,
        bulan,
        tahun,
        errors: appendErrors.length > 0 ? appendErrors.slice(0, 10) : undefined,
        rpd_errors: rpdUpdateErrors.length > 0 ? rpdUpdateErrors.slice(0, 10) : undefined,
        audit: {
          bulan,
          tahun,
          versioned_sheet: versionedSheetName,
          unmatched_sheet: unmatchedSheetName,
          matched_count: rowsToInsert.length,
          unmatched_count: unmatchedItemsArg.length,
          matched_periode_ini: matchedPeriodeIni,
          unmatched_periode_ini: unmatchedPeriodeIni,
          combined_periode_ini: combinedPeriodeIni,
          rpd_update_payload_count: incomingRpdUpdates.length,
          rpd_update_deduped_count: allRpdUpdates.length,
          unmatched_by_kegiatan: unmatchedByKegiatan,
          top_unmatched_items: topUnmatchedItems,
        },
      };

      // No more background async operations - everything is complete now
      console.log(`✅ All operations complete: ${appendCountMatched} matched + ${appendCountUnmatched} unmatched = ${appendCountMatched + appendCountUnmatched} total rows appended to ${mainSheetName}`);

      return new Response(JSON.stringify(successResponse), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
      } catch (operationError) {
        const errorMsg = operationError instanceof Error ? operationError.message : String(operationError);
        console.error(`❌ Error in update-sisa-anggaran operation:`, errorMsg);
        console.error('Stack:', operationError instanceof Error ? operationError.stack : 'N/A');
        return new Response(JSON.stringify({
          error: errorMsg,
          operation: 'update-sisa-anggaran',
          timestamp: new Date().toISOString(),
        }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    console.error('Invalid operation:', operation);
    return new Response(JSON.stringify({ error: 'Invalid operation' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    console.error('Error in google-sheets function:', errorMessage);
    console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
