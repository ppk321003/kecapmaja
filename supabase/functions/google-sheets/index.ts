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
  operation: 'read' | 'append' | 'update' | 'batch-update' | 'delete' | 'update-sisa-anggaran' | 'health' | 'metadata' | 'sitatan-authenticate' | 'karierku-authenticate' | 'karierku-pak-monthly' | 'sitatan-reserve-number' | 'sitatan-download-template' | 'sitatan-ensure-bast-columns' | 'bapp-bast-bap-reserve-number' | 'bapp-bast-bap-download-template' | 'bapp-bast-bap-create-google-doc' | 'sitatan-upcoming-birthdays' | 'siap-meeting' | 'edokumen-package';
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
  action?: 'list' | 'save' | 'delete' | 'backfill-save' | 'generate' | 'ensure-database' | 'draft-list' | 'draft-get' | 'draft-create' | 'draft-save' | 'draft-results';
  payload?: Record<string, unknown>;
  nip?: string;
  sourceRowIndex?: number;
  sourceType?: 'conversion' | 'master';
  month?: number;
  backfillForYear?: number;
  backfillForMonth?: number;
  predikatKinerja?: string;
  key?: string;
}

const SITATAN_SPREADSHEET_ID = '1IvL9Dq6ITKUYMb6r1l6zkZYoaR4F1a0rKEe-0HtaCo0';
const SITATAN_USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const MASTER_CONFIG_SPREADSHEET_ID = '1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ';
const BAPP_BAST_BAP_SPREADSHEET_ID = '1eIXs4Y7X9rMf_3dngJCkVrcWIvnWDI_fazXX_i85F7o';
const BAPP_BAST_BAP_TEMPLATE_ID = '1_WQ9IDEtfKnV8saQTmeB6NSn2fEp-NJWWzxlGbBU-no';
const KARIERKU_PAK_SPREADSHEET_ID = '16bW5Jj-WWQ9hOhhHX96B1a9SSawGJvfgn3SCosWMD80';
const KARIERKU_PAK_HISTORY_SHEET = 'pak_bulanan';
const KARIERKU_PAK_HISTORY_HEADERS = [
  'Key', 'Tahun', 'Bulan', 'NIP', 'Nama', 'Source_Row', 'Source_Jenis_Periode', 'Source_Tahun',
  'Source_Semester', 'Nomor_Karpeg', 'Tempat_Lahir', 'Tanggal_Lahir', 'Jenis_Kelamin', 'Pangkat',
  'Golongan', 'TMT_Pangkat', 'Jabatan', 'TMT_Jabatan', 'Predikat_Kinerja', 'Nilai_SKP',
  'AK_Konversi', 'Tanggal_Penetapan', 'Kebutuhan_Pangkat_AK', 'Kebutuhan_Jabatan_AK',
  'AK_Sebelumnya', 'AK_Periode_Ini', 'Total_Kumulatif', 'Selisih_Pangkat', 'Selisih_Jabatan',
  'Kurleb_Pangkat', 'Kurleb_Jabatan', 'Status_Kenaikan', 'Jenis_Kenaikan', 'Estimasi_Bulan',
  'Rekomendasi', 'Pertimbangan_Khusus', 'Status', 'Catatan', 'Link_Dokumen', 'Google_Doc_ID',
  'Last_Update', 'Updated_By', 'Error_Message', 'Source_Type', 'Master_Snapshot_Date',
];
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
  masterOrganikBySatker: Map<string, string>;
  siapMeetingBySatker: Map<string, string>;
  configRowsBySatker: Map<string, number[]>;
};

let sitatanSheetConfigCache: { expiresAt: number; config: SitatanSheetConfig } | null = null;

async function getSitatanSheetConfig(accessToken: string): Promise<SitatanSheetConfig> {
  if (sitatanSheetConfigCache && sitatanSheetConfigCache.expiresAt > Date.now()) {
    return sitatanSheetConfigCache.config;
  }

  const range = encodeURIComponent('satker_config!A:AH');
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
  const masterOrganikBySatker = new Map<string, string>();
  const siapMeetingBySatker = new Map<string, string>();
  const configRowsBySatker = new Map<string, number[]>();
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const satker = String(row[0] ?? '').trim();
    const rawSheetId = String(row[32] ?? '').trim();
    if (!satker) continue;
    configRowsBySatker.set(
      satker,
      [...(configRowsBySatker.get(satker) ?? []), rowIndex + 1],
    );
    const rawMasterOrganikId = String(row[6] ?? '').trim();
    if (rawMasterOrganikId) {
      masterOrganikBySatker.set(
        satker,
        rawMasterOrganikId.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? rawMasterOrganikId,
      );
    }
    const rawSiapMeetingId = String(row[33] ?? '').trim();
    if (rawSiapMeetingId) {
      siapMeetingBySatker.set(
        satker,
        rawSiapMeetingId.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? rawSiapMeetingId,
      );
    }
    if (!rawSheetId) continue;
    const sheetId = rawSheetId.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? rawSheetId;
    bySatker.set(satker, sheetId);
    satkersBySheetId.set(sheetId, [...(satkersBySheetId.get(sheetId) ?? []), satker]);
  }

  const config = {
    bySatker,
    satkersBySheetId,
    masterOrganikBySatker,
    siapMeetingBySatker,
    configRowsBySatker,
  };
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
  const encodedPayload = encodeBase64Url(new TextEncoder().encode(JSON.stringify({
    ...payload,
    purpose: 'sitatan',
  })));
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
    if (payload?.purpose !== undefined && payload.purpose !== 'sitatan') return null;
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

type KarierkuSession = { username: string; role: string; satker: string };

async function signKarierkuSession(payload: KarierkuSession & { expiresAt: number }): Promise<string> {
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!secret) throw new Error('Supabase service key is unavailable for KarierKu session signing.');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const encodedPayload = encodeBase64Url(new TextEncoder().encode(JSON.stringify({
    ...payload,
    purpose: 'karierku',
  })));
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encodedPayload));
  return `${encodedPayload}.${encodeBase64Url(new Uint8Array(signature))}`;
}

async function verifyKarierkuSession(token: string): Promise<KarierkuSession | null> {
  try {
    const [encodedPayload, encodedSignature, extra] = token.split('.');
    if (!encodedPayload || !encodedSignature || extra) return null;
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!secret) throw new Error('Supabase service key is unavailable for KarierKu session validation.');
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
    if (
      payload?.purpose !== 'karierku'
      || typeof payload?.expiresAt !== 'number'
      || payload.expiresAt <= Date.now()
      || typeof payload?.username !== 'string'
      || !payload.username.trim()
      || typeof payload?.role !== 'string'
      || !payload.role.trim()
      || typeof payload?.satker !== 'string'
      || !payload.satker.trim()
    ) return null;
    return { username: payload.username, role: payload.role, satker: payload.satker };
  } catch (error) {
    console.warn('[KarierKu] Session validation failed:', error);
    return null;
  }
}

function getHeaderIndex(headers: unknown[], ...names: string[]): number {
  const normalized = headers.map((header) => String(header ?? '').trim().toLowerCase());
  return names.map((name) => normalized.indexOf(name.toLowerCase())).find((index) => index >= 0) ?? -1;
}

function getJakartaDateParts(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'numeric',
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  return { year: part('year'), month: part('month'), day: part('day') };
}

function getBirthdayFromNip(value: unknown): { year: number; month: number; day: number } | null {
  const birthDateText = String(value ?? '').replace(/\D/g, '').slice(0, 8);
  if (!/^\d{8}$/.test(birthDateText)) return null;
  const year = Number(birthDateText.slice(0, 4));
  const month = Number(birthDateText.slice(4, 6));
  const day = Number(birthDateText.slice(6, 8));
  const birthDate = new Date(Date.UTC(year, month - 1, day));
  if (
    birthDate.getUTCFullYear() !== year
    || birthDate.getUTCMonth() !== month - 1
    || birthDate.getUTCDate() !== day
  ) return null;
  return { year, month, day };
}

function getSheetValue(headers: unknown[], row: unknown[], ...names: string[]): unknown {
  const index = getHeaderIndex(headers, ...names);
  return index < 0 ? '' : row[index] ?? '';
}

function parsePakNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? '').trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function parsePakNumberStrict(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

interface PakDate {
  year: number;
  month: number;
  day: number;
  iso: string;
}

function parsePakDate(value: unknown): PakDate | null {
  let year: number;
  let month: number;
  let day: number;

  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000);
    year = date.getUTCFullYear();
    month = date.getUTCMonth() + 1;
    day = date.getUTCDate();
  } else {
    const text = String(value ?? '').trim();
    const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    const numericMatch = text.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
    const monthNames: Record<string, number> = {
      januari: 1, jan: 1,
      februari: 2, feb: 2,
      maret: 3, mar: 3,
      april: 4, apr: 4,
      mei: 5,
      juni: 6, jun: 6,
      juli: 7, jul: 7,
      agustus: 8, agu: 8, aug: 8,
      september: 9, sep: 9,
      oktober: 10, okt: 10, oct: 10,
      november: 11, nov: 11,
      desember: 12, des: 12, dec: 12,
    };
    const namedMatch = text.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);

    if (isoMatch) {
      year = Number(isoMatch[1]);
      month = Number(isoMatch[2]);
      day = Number(isoMatch[3]);
    } else if (numericMatch) {
      day = Number(numericMatch[1]);
      month = Number(numericMatch[2]);
      year = Number(numericMatch[3]);
    } else if (namedMatch && monthNames[namedMatch[2]]) {
      day = Number(namedMatch[1]);
      month = monthNames[namedMatch[2]];
      year = Number(namedMatch[3]);
    } else {
      return null;
    }
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isInteger(year)
    || !Number.isInteger(month)
    || !Number.isInteger(day)
    || date.getUTCFullYear() !== year
    || date.getUTCMonth() + 1 !== month
    || date.getUTCDate() !== day
  ) return null;

  return {
    year,
    month,
    day,
    iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

function getKarierkuNipIdentity(nip: unknown): { tanggalLahir: string; jenisKelamin: string } | null {
  const value = String(nip ?? '').replace(/\s/g, '');
  if (!/^\d{18}$/.test(value)) return null;

  const birthDate = parsePakDate(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`);
  const genderCode = value.charAt(14);
  if (!birthDate || (genderCode !== '1' && genderCode !== '2')) return null;

  return {
    tanggalLahir: birthDate.iso,
    jenisKelamin: genderCode === '1' ? 'Laki-laki' : 'Perempuan',
  };
}

function firstPakMonthAfterMasterDate(date: PakDate): { year: number; month: number } {
  let year = date.year;
  let month = date.day <= 2 ? date.month : date.month + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return { year, month };
}

function roundPakNumber(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function columnLetter(columnNumber: number): string {
  let value = columnNumber;
  let result = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

async function ensurePakHistorySheet(accessToken: string): Promise<void> {
  const spreadsheetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${KARIERKU_PAK_SPREADSHEET_ID}`;
  const headers = { Authorization: `Bearer ${accessToken}` };
  const readMetadata = async () => await fetchGoogleSheetsWithRetry(
    `${spreadsheetUrl}?fields=sheets.properties`,
    { headers },
    'Read KarierKu PAK spreadsheet metadata',
    3,
  );
  const hasSheet = (metadata: any) => (metadata.sheets || []).some(
    (sheet: any) => sheet.properties?.title === KARIERKU_PAK_HISTORY_SHEET,
  );

  let metadata = await readMetadata();
  if (!hasSheet(metadata)) {
    try {
      await fetchGoogleSheetsWithRetry(
        `${spreadsheetUrl}:batchUpdate`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: [{
              addSheet: {
                properties: {
                  title: KARIERKU_PAK_HISTORY_SHEET,
                  gridProperties: { columnCount: KARIERKU_PAK_HISTORY_HEADERS.length, rowCount: 1000 },
                },
              },
            }],
          }),
        },
        'Create monthly PAK history sheet',
        1,
      );
    } catch (error) {
      metadata = await readMetadata();
      if (!hasSheet(metadata)) throw error;
    }
  }

  const range = `${KARIERKU_PAK_HISTORY_SHEET}!A1:${columnLetter(KARIERKU_PAK_HISTORY_HEADERS.length)}1`;
  const encodedRange = encodeURIComponent(range);
  const headerData = await fetchGoogleSheetsWithRetry(
    `${spreadsheetUrl}/values/${encodedRange}`,
    { headers },
    'Read monthly PAK history headers',
    3,
  );
  const currentHeaders: unknown[] = headerData.values?.[0] ?? [];
  if (currentHeaders.length === 0) {
    await fetchGoogleSheetsWithRetry(
      `${spreadsheetUrl}/values/${encodedRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [KARIERKU_PAK_HISTORY_HEADERS] }),
      },
      'Initialize monthly PAK history headers',
      3,
    );
    return;
  }
  const isPreviousSchema = currentHeaders.length === KARIERKU_PAK_HISTORY_HEADERS.length - 2
    && currentHeaders.every((header, index) => header === KARIERKU_PAK_HISTORY_HEADERS[index]);
  if (isPreviousSchema) {
    const sheet = (metadata.sheets || []).find(
      (item: any) => item.properties?.title === KARIERKU_PAK_HISTORY_SHEET,
    );
    const sheetId = sheet?.properties?.sheetId;
    const currentColumnCount = sheet?.properties?.gridProperties?.columnCount;
    if (!Number.isInteger(sheetId) || !Number.isInteger(currentColumnCount)) {
      throw new Error('Tidak dapat membaca dimensi tab riwayat PAK bulanan.');
    }
    if (currentColumnCount < KARIERKU_PAK_HISTORY_HEADERS.length) {
      await fetchGoogleSheetsWithRetry(
        `${spreadsheetUrl}:batchUpdate`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: [{
              appendDimension: {
                sheetId,
                dimension: 'COLUMNS',
                length: KARIERKU_PAK_HISTORY_HEADERS.length - currentColumnCount,
              },
            }],
          }),
        },
        'Expand monthly PAK history columns',
        3,
      );
    }
    await fetchGoogleSheetsWithRetry(
      `${spreadsheetUrl}/values/${encodedRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [KARIERKU_PAK_HISTORY_HEADERS] }),
      },
      'Add monthly PAK source audit columns',
      3,
    );
    return;
  }
  if (
    currentHeaders.length !== KARIERKU_PAK_HISTORY_HEADERS.length
    || KARIERKU_PAK_HISTORY_HEADERS.some((header, index) => currentHeaders[index] !== header)
  ) {
    throw new Error(`Header sheet ${KARIERKU_PAK_HISTORY_SHEET} tidak sesuai dengan skema KarierKu PAK Bulanan.`);
  }
}

function pakHistoryRecord(headers: unknown[], row: unknown[], rowIndex: number): Record<string, unknown> {
  const record: Record<string, unknown> = { rowIndex };
  headers.forEach((header, index) => {
    record[String(header)] = row[index] ?? '';
  });
  return record;
}

async function readPakHistory(accessToken: string): Promise<unknown[][]> {
  await ensurePakHistorySheet(accessToken);
  const range = encodeURIComponent(`${KARIERKU_PAK_HISTORY_SHEET}!A:${columnLetter(KARIERKU_PAK_HISTORY_HEADERS.length)}`);
  const data = await fetchGoogleSheetsWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${KARIERKU_PAK_SPREADSHEET_ID}/values/${range}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
    'Read monthly PAK history',
    3,
  );
  return Array.isArray(data.values) ? data.values : [];
}

async function writePakHistoryRow(
  accessToken: string,
  rowIndex: number | null,
  row: unknown[],
): Promise<number> {
  const spreadsheetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${KARIERKU_PAK_SPREADSHEET_ID}`;
  const lastColumn = columnLetter(KARIERKU_PAK_HISTORY_HEADERS.length);
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  if (rowIndex) {
    const range = encodeURIComponent(`${KARIERKU_PAK_HISTORY_SHEET}!A${rowIndex}:${lastColumn}${rowIndex}`);
    await fetchGoogleSheetsWithRetry(
      `${spreadsheetUrl}/values/${range}?valueInputOption=RAW`,
      { method: 'PUT', headers, body: JSON.stringify({ values: [row] }) },
      'Update monthly PAK history',
      3,
    );
    return rowIndex;
  }

  const range = encodeURIComponent(`${KARIERKU_PAK_HISTORY_SHEET}!A:${lastColumn}`);
  const data = await fetchGoogleSheetsWithRetry(
    `${spreadsheetUrl}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: 'POST', headers, body: JSON.stringify({ values: [row] }) },
    'Append monthly PAK history',
    3,
  );
  const updatedRange = String(data.updates?.updatedRange ?? '');
  const appendedRow = Number(updatedRange.match(/![A-Z]+(\d+):/)?.[1]);
  if (!Number.isInteger(appendedRow) || appendedRow < 2) {
    throw new Error('Google Sheets tidak mengembalikan nomor baris riwayat PAK bulanan.');
  }
  return appendedRow;
}

function getKarierkuCoefficient(jabatan: string, kategori: string, golongan: string): number {
  if (kategori === 'Reguler') return 0;
  const job = jabatan.toLowerCase();
  const jobCoefficients: Record<string, number> = {
    'ahli pertama': 12.5,
    'ahli muda': 25,
    'ahli madya': 37.5,
    'ahli utama': 50,
    terampil: 5,
    mahir: 12.5,
    penyelia: 25,
    'fungsional umum': 5,
  };
  for (const [title, coefficient] of Object.entries(jobCoefficients)) {
    if (job.includes(title)) return coefficient;
  }
  const grade = golongan.toLowerCase();
  if (kategori === 'Keahlian') {
    if (grade.includes('iv/c') || grade.includes('iv/d')) return 50;
    if (grade.includes('iv/a') || grade.includes('iv/b')) return 37.5;
    if (grade.includes('iii/c') || grade.includes('iii/d')) return 25;
    if (grade.includes('iii/a') || grade.includes('iii/b')) return 12.5;
  } else if (kategori === 'Keterampilan') {
    if (grade.includes('iii/c') || grade.includes('iii/d')) return 25;
    if (grade.includes('iii/a') || grade.includes('iii/b')) return 12.5;
    if (grade.includes('ii/')) return 5;
  }
  return 12.5;
}

function getKarierkuKebutuhanJabatan(
  jabatan: string,
  kategori: string,
  golongan: string,
  tmtPns: string,
  tmtPangkat: string,
): number {
  if (kategori === 'Reguler') return 0;
  const normalizedJob = jabatan.toLowerCase();
  if (kategori === 'Keahlian') {
    const requirements: Record<string, number> = {
      'ahli pertama': 100,
      'ahli muda': 200,
      'ahli madya': 450,
      'ahli utama': 0,
    };
    for (const [title, requirement] of Object.entries(requirements)) {
      if (normalizedJob.includes(title)) return requirement;
    }
    return 0;
  }

  if (
    normalizedJob.includes('terampil')
    && golongan === 'II/c'
    && tmtPns
    && tmtPangkat
  ) {
    const pnsDate = parsePakDate(tmtPns);
    const pangkatDate = parsePakDate(tmtPangkat);
    if (pnsDate?.iso && pnsDate.iso === pangkatDate?.iso) return 40;
  }

  const requirements: Record<string, number> = {
    terampil: 60,
    mahir: 100,
    penyelia: 0,
  };
  for (const [title, requirement] of Object.entries(requirements)) {
    if (normalizedJob.includes(title)) return requirement;
  }
  return 0;
}

function getKarierkuKebutuhanPangkat(
  golongan: string,
  kategori: string,
  jabatan: string,
  tmtPns: string,
  tmtPangkat: string,
): number {
  if (kategori === 'Reguler') return 0;
  const requirements = kategori === 'Keahlian'
    ? { 'III/a': 50, 'III/b': 50, 'III/c': 100, 'III/d': 100, 'IV/a': 150, 'IV/b': 150, 'IV/c': 150, 'IV/d': 200 }
    : { 'II/a': 15, 'II/b': 20, 'II/c': 20, 'II/d': 20, 'III/a': 50, 'III/b': 50, 'III/c': 100 };
  let requirement = requirements[golongan as keyof typeof requirements] || 0;
  const normalizedJob = jabatan.toLowerCase();
  const normalizedGrade = golongan.toLowerCase();
  const simultaneousTransitions = [
    ['ahli pertama', 'iii/b'],
    ['ahli muda', 'iii/d'],
    ['ahli madya', 'iv/c'],
    ['terampil', 'ii/d'],
    ['mahir', 'iii/b'],
  ];
  if (simultaneousTransitions.some(([job, grade]) => normalizedJob.includes(job) && normalizedGrade === grade)) {
    requirement = getKarierkuKebutuhanJabatan(jabatan, kategori, golongan, tmtPns, tmtPangkat);
  }
  return requirement;
}

function getKarierkuPakAnalysis(
  kategori: string,
  jabatan: string,
  golongan: string,
  predikat: string,
  akPeriodeIni: number,
  totalKumulatif: number,
  kebutuhanPangkat: number,
  kebutuhanJabatan: number,
  estimasiBulan: number,
): {
  statusKenaikan: string;
  jenisKenaikan: string;
  rekomendasi: string;
  pertimbanganKhusus: string;
} {
  if (kategori === 'Reguler') {
    return {
      statusKenaikan: 'Reguler',
      jenisKenaikan: 'Reguler',
      rekomendasi: 'Kenaikan berdasarkan masa kerja',
      pertimbanganKhusus: 'Kategori Reguler',
    };
  }

  const normalizedJob = jabatan.toLowerCase();
  const normalizedGrade = golongan.toLowerCase();
  const promoteTogether = (
    (normalizedJob.includes('ahli muda') && normalizedGrade === 'iii/d')
    || (normalizedJob.includes('mahir') && normalizedGrade === 'iii/b')
  ) && totalKumulatif >= (
    normalizedJob.includes('ahli muda') ? 200 : 100
  );
  let statusKenaikan = 'Butuh Waktu';
  let jenisKenaikan = 'Reguler';
  let rekomendasi = 'Pertahankan kinerja saat ini';
  if (promoteTogether) {
    statusKenaikan = 'Bisa Usul Jenjang & Pangkat';
    jenisKenaikan = 'Jenjang & Pangkat';
    rekomendasi = 'Segera usulkan kenaikan jenjang jabatan dan pangkat bersamaan';
  } else if (totalKumulatif >= kebutuhanPangkat && kebutuhanPangkat > 0) {
    statusKenaikan = 'Bisa Usul Pangkat';
    jenisKenaikan = 'Pangkat';
    rekomendasi = 'Segera usulkan kenaikan pangkat';
  } else if (totalKumulatif >= kebutuhanJabatan && kebutuhanJabatan > 0) {
    statusKenaikan = 'Bisa Usul Jenjang';
    jenisKenaikan = 'Jenjang';
    rekomendasi = 'Segera usulkan kenaikan jenjang jabatan';
  } else if (estimasiBulan <= 6) {
    statusKenaikan = 'Estimasi 6 Bulan';
    rekomendasi = 'Tingkatkan kinerja untuk mempercepat kenaikan';
  } else if (estimasiBulan <= 12) {
    statusKenaikan = 'Estimasi 1 Tahun';
    rekomendasi = 'Tingkatkan kinerja untuk mempercepat kenaikan';
  }

  let pertimbanganKhusus = '';
  if (promoteTogether) {
    pertimbanganKhusus = `Memenuhi syarat kenaikan jenjang dan pangkat bersamaan (${totalKumulatif} AK)`;
  } else if (predikat === 'Sangat Baik') {
    pertimbanganKhusus = 'Predikat sangat baik - berpeluang mendapatkan penilaian istimewa';
  } else if (predikat === 'Kurang') {
    pertimbanganKhusus = 'Perlu peningkatan kinerja signifikan';
  } else {
    pertimbanganKhusus = `AK diperoleh periode ini: ${akPeriodeIni}, Total kumulatif: ${totalKumulatif}`;
  }
  return { statusKenaikan, jenisKenaikan, rekomendasi, pertimbanganKhusus };
}

const EDOKUMEN_PACKAGE_MAX_JSON_BYTES = 1024 * 1024;
const EDOKUMEN_PACKAGE_STATUSES = new Set(['draft', 'submitting', 'partial', 'completed']);

function edokumenPackageResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isAdministratorSession(session: { role: string }): boolean {
  return session.role.trim().toLocaleLowerCase('id') === 'administrator';
}

function isValidPackageId(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function invokeEDocumentPackageStore(
  sessionToken: string,
  action: string | undefined,
  payload: Record<string, unknown> | undefined,
): Promise<Response> {
  const session = await verifySitatanSession(sessionToken);
  if (!session) {
    return edokumenPackageResponse({ error: 'Sesi aplikasi tidak valid atau telah berakhir. Silakan masuk kembali.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Penyimpanan draft Paket e-Dokumen belum dikonfigurasi.');
  }

  const isAdministrator = isAdministratorSession(session);
  const restUrl = `${supabaseUrl}/rest/v1/edokumen_package_drafts`;
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
  const packageId = payload?.packageId;
  const requestJson = async (url: string, init: RequestInit = {}) => {
    const response = await fetch(url, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    });
    const text = await response.text();
    if (!response.ok) {
      console.error('[Paket e-Dokumen] Penyimpanan draft gagal:', response.status);
      throw new Error(`Supabase gagal menyimpan draft Paket e-Dokumen (HTTP ${response.status}).`);
    }
    return text ? JSON.parse(text) as unknown : null;
  };
  const validateObjectSize = (value: unknown): value is Record<string, unknown> =>
    isRecord(value)
    && new TextEncoder().encode(JSON.stringify(value)).length <= EDOKUMEN_PACKAGE_MAX_JSON_BYTES;

  if (action === 'draft-list') {
    const query = new URLSearchParams({
      select: 'id,satker_id,owner_username,status,payload,result_refs,created_at,updated_at',
      order: 'updated_at.desc',
      limit: '500',
    });
    if (!isAdministrator) query.set('satker_id', `eq.${session.satker}`);
    const rows = await requestJson(`${restUrl}?${query.toString()}`);
    return edokumenPackageResponse({ drafts: rows });
  }

  if (action === 'draft-create') {
    const draft = payload?.draft;
    if (!validateObjectSize(draft)) {
      return edokumenPackageResponse({ error: 'Isi draft tidak valid atau melebihi batas 1 MB.' }, 400);
    }
    const rows = await requestJson(restUrl, {
      method: 'POST',
      body: JSON.stringify({
        satker_id: session.satker,
        owner_username: session.username,
        status: 'draft',
        payload: draft,
        result_refs: {},
      }),
    });
    const created = Array.isArray(rows) ? rows[0] : null;
    if (!isRecord(created) || typeof created.id !== 'string') {
      throw new Error('Supabase tidak mengembalikan ID draft Paket e-Dokumen.');
    }
    return edokumenPackageResponse({ draft: created }, 201);
  }

  if (!isValidPackageId(packageId)) {
    return edokumenPackageResponse({ error: 'ID draft Paket e-Dokumen tidak valid.' }, 400);
  }

  const query = new URLSearchParams({
    id: `eq.${packageId}`,
    select: 'id,satker_id,owner_username,status,payload,result_refs,created_at,updated_at',
    limit: '1',
  });
  if (!isAdministrator) query.set('satker_id', `eq.${session.satker}`);

  if (action === 'draft-get') {
    const rows = await requestJson(`${restUrl}?${query.toString()}`);
    const draft = Array.isArray(rows) ? rows[0] : null;
    return draft
      ? edokumenPackageResponse({ draft })
      : edokumenPackageResponse({ error: 'Draft tidak ditemukan atau bukan milik Satker yang dapat Anda lihat.' }, 404);
  }

  if (action === 'draft-save' || action === 'draft-results') {
    const ownerQuery = new URLSearchParams(query);
    ownerQuery.set('owner_username', `eq.${session.username}`);
    const isResultsUpdate = action === 'draft-results';
    const updateValue = isResultsUpdate ? payload?.resultRefs : payload?.draft;
    if (!validateObjectSize(updateValue)) {
      return edokumenPackageResponse({ error: 'Data draft atau referensi hasil tidak valid atau melebihi batas 1 MB.' }, 400);
    }

    const status = isResultsUpdate ? payload?.status : undefined;
    if (isResultsUpdate && (typeof status !== 'string' || !EDOKUMEN_PACKAGE_STATUSES.has(status))) {
      return edokumenPackageResponse({ error: 'Status Paket e-Dokumen tidak valid.' }, 400);
    }

    const rows = await requestJson(`${restUrl}?${ownerQuery.toString()}`, {
      method: 'PATCH',
      body: JSON.stringify({
        ...(isResultsUpdate
          ? { result_refs: updateValue, status }
          : { payload: updateValue }),
        updated_at: new Date().toISOString(),
      }),
    });
    const updated = Array.isArray(rows) ? rows[0] : null;
    return updated
      ? edokumenPackageResponse({ draft: updated })
      : edokumenPackageResponse({ error: 'Hanya pemilik draft yang dapat mengubah atau melanjutkannya.' }, 403);
  }

  return edokumenPackageResponse({ error: 'Aksi Paket e-Dokumen tidak dikenal.' }, 400);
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
      action,
      nip,
      sourceRowIndex,
      sourceType,
      month,
      backfillForYear,
      backfillForMonth,
      predikatKinerja,
      key,
      payload,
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

    if (operation === 'edokumen-package') {
      if (req.method !== 'POST') {
        return edokumenPackageResponse({ error: 'Metode permintaan Paket e-Dokumen tidak didukung.' }, 405);
      }
      return await invokeEDocumentPackageStore(sessionToken || '', action, payload);
    }
    
    if (!spreadsheetId
      && operation !== 'sitatan-authenticate'
      && operation !== 'karierku-authenticate'
      && operation !== 'sitatan-upcoming-birthdays'
      && !(operation === 'siap-meeting' && action === 'ensure-database')) {
      return new Response(JSON.stringify({ error: 'Missing required field: spreadsheetId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'siap-meeting') {
      if (!satker?.trim() || !action) {
        return new Response(JSON.stringify({ error: 'Satker dan aksi Siap Meeting wajib diisi.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (!['list', 'save', 'delete', 'generate', 'ensure-database'].includes(action)) {
        return new Response(JSON.stringify({ error: 'Aksi Siap Meeting tidak dikenal.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const session = await verifySitatanSession(sessionToken || '');
      if (!session || session.satker !== satker.trim()) {
        return new Response(JSON.stringify({ error: 'Sesi login tidak valid untuk Satker ini. Silakan masuk kembali.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const appsScriptUrl = Deno.env.get('SIAP_MEETING_APPS_SCRIPT_URL')?.trim() ?? '';
      const sharedToken = Deno.env.get('SIAP_MEETING_GAS_TOKEN') ?? '';
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(appsScriptUrl) || !sharedToken) {
        return new Response(JSON.stringify({
          error: 'Integrasi Siap Meeting belum dikonfigurasi. Publikasikan Web App Google Apps Script dan atur URL serta token integrasi.',
        }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      try {
        const accessToken = await getAccessToken();
        const sitatanConfig = await getSitatanSheetConfig(accessToken);
        const configRows = sitatanConfig.configRowsBySatker.get(session.satker) ?? [];
        if (configRows.length !== 1) {
          throw new Error('Konfigurasi Satker Siap Meeting tidak ditemukan atau tidak unik.');
        }

        const configuredSheetId = sitatanConfig.siapMeetingBySatker.get(session.satker) ?? '';
        if (
          action !== 'ensure-database'
          && (!configuredSheetId || spreadsheetId !== configuredSheetId)
        ) {
          return new Response(JSON.stringify({ error: 'Spreadsheet Siap Meeting tidak diizinkan untuk Satker ini.' }), {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        if (
          action === 'ensure-database'
          && spreadsheetId
          && configuredSheetId
          && spreadsheetId !== configuredSheetId
        ) {
          return new Response(JSON.stringify({ error: 'Spreadsheet Siap Meeting tidak diizinkan untuk Satker ini.' }), {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const appsScriptResponse = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: sharedToken,
            action,
            satker: satker.trim(),
            databaseSheetId: spreadsheetId,
            payload: payload || {},
          }),
          redirect: 'follow',
        });
        const text = await appsScriptResponse.text();
        let result: Record<string, unknown> | null = null;
        try {
          const parsed: unknown = JSON.parse(text);
          if (isRecord(parsed)) result = parsed;
        } catch {
          result = null;
        }
        if (!appsScriptResponse.ok || !result || result.error) {
          throw new Error(typeof result?.error === 'string'
            ? result.error
            : 'Google Apps Script Siap Meeting tidak mengembalikan hasil.');
        }
        if (action === 'ensure-database') {
          const createdSpreadsheetId = String(result.spreadsheetId ?? '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(createdSpreadsheetId)) {
            throw new Error('Apps Script Siap Meeting tidak mengembalikan ID spreadsheet yang valid.');
          }
          const configRow = configRows[0];
          const configRange = encodeURIComponent(`satker_config!AH${configRow}`);
          await fetchGoogleSheetsWithRetry(
            `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_CONFIG_SPREADSHEET_ID}/values/${configRange}?valueInputOption=RAW`,
            {
              method: 'PUT',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ values: [[createdSpreadsheetId]] }),
            },
            'Save Siap Meeting spreadsheet configuration',
            3,
          );
          sitatanSheetConfigCache = null;
        }
        return new Response(JSON.stringify(result), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Gagal memproses Siap Meeting.';
        console.error('[SIAP MEETING] Apps Script request failed:', error);
        return new Response(JSON.stringify({ error: message }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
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
      const appsScriptContentType = appsScriptResponse.headers.get('content-type')?.split(';')[0].trim() ?? '';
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

    if (operation === 'sitatan-upcoming-birthdays') {
      const session = await verifySitatanSession(sessionToken || '');
      if (!session) {
        return new Response(JSON.stringify({ error: 'Sesi login tidak valid. Keluar lalu masuk kembali.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const configRows = sitatanConfig.configRowsBySatker.get(session.satker) ?? [];
      const masterOrganikId = sitatanConfig.masterOrganikBySatker.get(session.satker);
      if (configRows.length !== 1 || !masterOrganikId) {
        return new Response(JSON.stringify({ error: 'Master Organik untuk Satker akun ini belum dikonfigurasi dengan benar.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const masterRange = encodeURIComponent('MASTER.ORGANIK!A:D');
      const masterData = await fetchGoogleSheetsWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${masterOrganikId}/values/${masterRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Read upcoming employee birthdays',
        3,
      );
      const rows: unknown[][] = Array.isArray(masterData.values) ? masterData.values : [];
      const headers = rows[0] ?? [];
      const nipIndex = getHeaderIndex(headers, 'NIP', 'NIP_BPS');
      const nameIndex = getHeaderIndex(headers, 'Nama');
      if (nipIndex < 0 || nameIndex < 0) {
        throw new Error('Header NIP atau Nama tidak ditemukan di Master Organik Satker.');
      }

      const today = getJakartaDateParts();
      const rangeStart = Date.UTC(today.year, today.month - 1, today.day);
      const endYear = today.year + 1;
      const endDay = Math.min(
        today.day,
        new Date(Date.UTC(endYear, today.month, 0)).getUTCDate(),
      );
      const rangeEnd = Date.UTC(endYear, today.month - 1, endDay);
      const dateFormatter = new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
        year: 'numeric',
      });
      const upcomingBirthdays = rows.slice(1)
        .map((row) => {
          const name = String(row[nameIndex] ?? '').trim();
          const birthDate = getBirthdayFromNip(row[nipIndex]);
          if (!name || !birthDate) return null;
          let occurrence = new Date(Date.UTC(today.year, birthDate.month - 1, birthDate.day));
          if (
            occurrence.getUTCMonth() !== birthDate.month - 1
            || occurrence.getUTCDate() !== birthDate.day
            || occurrence.getTime() < rangeStart
          ) {
            occurrence = new Date(Date.UTC(today.year + 1, birthDate.month - 1, birthDate.day));
          }
          if (
            occurrence.getUTCMonth() !== birthDate.month - 1
            || occurrence.getUTCDate() !== birthDate.day
            || occurrence.getTime() < rangeStart
            || occurrence.getTime() > rangeEnd
          ) return null;
          return {
            name,
            timestamp: occurrence.getTime(),
            date: dateFormatter.format(occurrence),
          };
        })
        .filter((birthday): birthday is { name: string; timestamp: number; date: string } => birthday !== null)
        .sort((left, right) => left.timestamp - right.timestamp || left.name.localeCompare(right.name, 'id'));

      return new Response(JSON.stringify({
        birthdays: upcomingBirthdays.map(({ name, date }) => ({ name, date })),
        rangeLabel: `${dateFormatter.format(new Date(rangeStart))}–${dateFormatter.format(new Date(rangeEnd))}`,
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (operation === 'karierku-authenticate') {
      const normalizedUsername = (username || '').trim().toLowerCase();
      const requestedSatker = (satker || '').trim();
      if (!normalizedUsername || !password || !requestedSatker) {
        return new Response(JSON.stringify({ error: 'Username, password, dan Satker wajib diisi.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const usersRange = encodeURIComponent('user!A:F');
      const usersData = await fetchGoogleSheetsWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${SITATAN_USERS_SPREADSHEET_ID}/values/${usersRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Validate KarierKu user',
        3,
      );
      const userRow = (usersData.values || []).slice(1).find((row: string[]) =>
        (row[0] || '').trim().toLowerCase() === normalizedUsername
        && (row[1] || '').trim() === password
        && (row[5] || '').trim() === requestedSatker,
      );
      if (!userRow) {
        return new Response(JSON.stringify({ error: 'Akun tidak berwenang menggunakan KarierKu untuk Satker ini.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const issuedToken = await signKarierkuSession({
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

    if (operation === 'karierku-pak-monthly') {
      if (spreadsheetId !== KARIERKU_PAK_SPREADSHEET_ID) {
        return new Response(JSON.stringify({ error: 'Spreadsheet PAK KarierKu tidak valid.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const karierkuSession = await verifyKarierkuSession(sessionToken || '');
      if (!karierkuSession) {
        return new Response(JSON.stringify({ error: 'Sesi KarierKu tidak valid atau kedaluwarsa. Silakan keluar dan masuk kembali.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (!nip?.trim()) {
        return new Response(JSON.stringify({ error: 'NIP karyawan wajib diisi.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const masterOrganikId = sitatanConfig.masterOrganikBySatker.get(karierkuSession.satker);
      if (!masterOrganikId) {
        return new Response(JSON.stringify({ error: 'Satker pengguna belum memiliki spreadsheet Master Organik.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const masterRange = encodeURIComponent('MASTER.ORGANIK!A:V');
      const masterData = await fetchGoogleSheetsWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${masterOrganikId}/values/${masterRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Verify KarierKu employee Satker',
        3,
      );
      const masterRows: unknown[][] = Array.isArray(masterData.values) ? masterData.values : [];
      const masterHeaders = masterRows[0] ?? [];
      const masterNipIndex = getHeaderIndex(masterHeaders, 'NIP');
      // The existing Master Organik layout stores NIP in column C.
      const employeeNipColumn = masterNipIndex >= 0 ? masterNipIndex : 2;
      const masterEmployeeRowIndex = masterRows.findIndex((row, index) =>
        index > 0 && String(row[employeeNipColumn] ?? '').trim() === nip.trim(),
      );
      const employeeRow = masterRows[masterEmployeeRowIndex];
      if (!employeeRow) {
        return new Response(JSON.stringify({ error: 'NIP karyawan tidak ditemukan pada Satker pengguna.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const masterColumn = (fallback: number, ...names: string[]) => {
        const index = getHeaderIndex(masterHeaders, ...names);
        return employeeRow[index >= 0 ? index : fallback];
      };
      const masterTmtPangkatValue = employeeRow[17] ?? '';
      const masterTmtJabatanValue = employeeRow[16] ?? '';
      const masterTmtPangkat = parsePakDate(masterTmtPangkatValue)?.iso ?? masterTmtPangkatValue;
      const masterTmtJabatan = parsePakDate(masterTmtJabatanValue)?.iso ?? masterTmtJabatanValue;
      const masterJob = String(masterColumn(4, 'Jabatan') ?? '').trim();
      const masterGrade = String(masterColumn(6, 'Golongan', 'Gol.Akhir') ?? '').trim();
      const masterCategoryValue = String(masterColumn(11, 'Kategori', 'Kategori Jabatan') ?? '').trim();
      const normalizedMasterJob = masterJob.toLowerCase();
      const masterCategory = masterCategoryValue || (
        normalizedMasterJob.includes('ahli')
          ? 'Keahlian'
          : ['terampil', 'mahir', 'penyelia'].some((title) => normalizedMasterJob.includes(title))
            ? 'Keterampilan'
            : 'Reguler'
      );
      const masterSnapshot = parsePakDate(masterColumn(12, 'TglPenghitunganAkTerakhir', 'Tanggal Penghitungan AK Terakhir'));
      const masterAkRaw = masterColumn(13, 'AK Kumulatif', 'AK_Kumulatif', 'Angka Kredit Kumulatif');
      const masterAk = parsePakNumberStrict(masterAkRaw);
      let masterFallbackError = '';
      if (!masterSnapshot) {
        masterFallbackError = 'tanggal hitung AK terakhir di kolom M tidak valid atau kosong.';
      } else if (masterAk === null || masterAk < 0) {
        masterFallbackError = 'saldo AK kumulatif di kolom N tidak valid atau kosong.';
      }
      const masterFirstPakMonth = masterSnapshot ? firstPakMonthAfterMasterDate(masterSnapshot) : null;
      const nipText = nip.trim();
      const tmtPns = /^\d{8}(\d{6})\d/.test(nipText)
        ? `${nipText.slice(8, 12)}-${nipText.slice(12, 14)}-01`
        : '';
      const masterSource: Record<string, unknown> = {
        NIP: nipText,
        Nama: masterColumn(3, 'Nama') ?? '',
        Jabatan: masterJob,
        Golongan: masterGrade,
        Pangkat: masterColumn(7, 'Pangkat') ?? '',
        Kategori: masterCategory,
        AK_Kumulatif: masterAk ?? 0,
        Master_Snapshot_Date: masterSnapshot?.iso ?? '',
        TMT_Pangkat: masterTmtPangkat,
        TMT_Jabatan: masterTmtJabatan,
        TMT_PNS: tmtPns,
        Nomor_Karpeg: masterColumn(15, 'Karpeg', 'Nomor Karpeg') ?? '',
        Tempat_Lahir: masterColumn(14, 'Tempat Lahir') ?? '',
        Kebutuhan_Pangkat_AK: getKarierkuKebutuhanPangkat(
          masterGrade,
          masterCategory,
          masterJob,
          tmtPns,
          String(masterTmtPangkat),
        ),
        Kebutuhan_Jabatan_AK: getKarierkuKebutuhanJabatan(
          masterJob,
          masterCategory,
          masterGrade,
          tmtPns,
          String(masterTmtPangkat),
        ),
        fallbackError: masterFallbackError,
        ...(!masterSnapshot || !masterFirstPakMonth
          ? {}
          : { firstPakYear: masterFirstPakMonth.year, firstPakMonth: masterFirstPakMonth.month }),
        sourceRowIndex: masterEmployeeRowIndex + 1,
      };

      const sourceRange = encodeURIComponent('konversi_predikat!A:AZ');
      const sourceData = await fetchGoogleSheetsWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${KARIERKU_PAK_SPREADSHEET_ID}/values/${sourceRange}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        'Read KarierKu source conversion data',
        3,
      );
      const sourceRows: unknown[][] = Array.isArray(sourceData.values) ? sourceData.values : [];
      const sourceHeaders = sourceRows[0] ?? [];
      const sourceNipIndex = getHeaderIndex(sourceHeaders, 'NIP');
      if (sourceNipIndex < 0) {
        throw new Error('Kolom NIP tidak ditemukan pada sheet konversi_predikat.');
      }
      const sourceRecords = sourceRows.slice(1)
        .map((row, index) => {
          const record: Record<string, unknown> = { sourceRowIndex: index + 2 };
          sourceHeaders.forEach((header, columnIndex) => {
            record[String(header ?? '').trim()] = row[columnIndex] ?? '';
          });
          return record;
        })
        .filter((record) => String(record.NIP ?? '').trim() === nip.trim());

      const historyRows = await readPakHistory(accessToken);
      const historyHeaders = historyRows[0] ?? KARIERKU_PAK_HISTORY_HEADERS;
      const historyRecords = historyRows.slice(1)
        .map((row, index) => pakHistoryRecord(historyHeaders, row, index + 2))
        .filter((record) => String(record.NIP ?? '').trim() === nip.trim());

      if (action === 'list') {
        return new Response(JSON.stringify({ sources: sourceRecords, history: historyRecords, masterSource }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'save' || action === 'backfill-save') {
        const targetYear = Number(year);
        const targetMonth = Number(month);
        const targetSourceRowIndex = Number(sourceRowIndex);
        const targetPredikat = String(predikatKinerja ?? '');
        const targetSourceType = sourceType === 'master' ? 'master' : sourceType === 'conversion' ? 'conversion' : '';
        if (
          !targetSourceType
          || (action === 'backfill-save' && targetSourceType !== 'master')
          || !Number.isInteger(targetSourceRowIndex)
          || targetSourceRowIndex < 2
          || !Number.isInteger(targetMonth)
          || targetMonth < 1
          || targetMonth > 12
          || !Number.isInteger(targetYear)
          || targetYear < 1900
          || targetYear > 2200
          || !['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].includes(targetPredikat)
        ) {
          return new Response(JSON.stringify({ error: 'Data PAK bulanan tidak valid.' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        let sourceRow: unknown[] | null = null;
        let sourcePeriod = '';
        let sourceYear = targetYear;
        let sourceSemester = 0;
        let akSebelumnya = 0;
        let kebutuhanPangkat = 0;
        let kebutuhanJabatan = 0;
        let category = masterCategory;
        let job = masterJob;
        let grade = masterGrade;
        let sourceName: unknown = masterSource.Nama;
        let sourceKarpeg: unknown = masterSource.Nomor_Karpeg;
        let sourceTempatLahir: unknown = masterSource.Tempat_Lahir;
        let sourceTanggalLahir: unknown = '';
        let sourceJenisKelamin: unknown = '';
        let sourcePangkat: unknown = masterSource.Pangkat;
        let sourceTmtPangkat: unknown = masterTmtPangkat;
        let sourceTmtJabatan: unknown = masterTmtJabatan;
        let masterSnapshotDate = '';
        let masterFirstPakMonth: { year: number; month: number } | null = null;

        if (targetSourceType === 'conversion') {
          sourceRow = sourceRows[targetSourceRowIndex - 1] ?? null;
          if (!sourceRow || String(sourceRow[sourceNipIndex] ?? '').trim() !== nip.trim()) {
            return new Response(JSON.stringify({ error: 'Sumber semester/tahunan tidak cocok dengan NIP karyawan.' }), {
              status: 403,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          sourceYear = parsePakNumber(getSheetValue(sourceHeaders, sourceRow, 'Tahun'));
          sourcePeriod = String(getSheetValue(sourceHeaders, sourceRow, 'Jenis Periode') ?? '').trim();
          sourceSemester = parsePakNumber(getSheetValue(sourceHeaders, sourceRow, 'Semester'));
          if (sourceYear !== targetYear) {
            return new Response(JSON.stringify({ error: 'Tahun bulan PAK harus sama dengan tahun data sumber.' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (
            sourcePeriod === 'Semester'
            && !((sourceSemester === 1 && targetMonth <= 6) || (sourceSemester === 2 && targetMonth >= 7))
          ) {
            return new Response(JSON.stringify({ error: 'Bulan yang dipilih berada di luar semester sumber.' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (sourcePeriod !== 'Semester' && sourcePeriod !== 'Tahunan') {
            return new Response(JSON.stringify({ error: 'Jenis periode sumber harus Semester atau Tahunan.' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (masterSnapshot) {
            masterFirstPakMonth = firstPakMonthAfterMasterDate(masterSnapshot);
            if (targetYear >= masterFirstPakMonth.year) {
              if (
                targetYear === masterFirstPakMonth.year
                && targetMonth < masterFirstPakMonth.month
              ) {
                return new Response(JSON.stringify({
                  error: `Penghitungan PAK baru dapat dimulai pada ${masterFirstPakMonth.month}/${masterFirstPakMonth.year} berdasarkan snapshot Master.Organik.`,
                }), {
                  status: 400,
                  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
              }
              masterSnapshotDate = masterSnapshot.iso;
            }
          }
          let openingAkValue: unknown;
          if (sourcePeriod === 'Semester' && sourceSemester === 2) {
            const firstSemester = sourceRecords.find((record) =>
              parsePakNumber(record.Tahun) === targetYear
              && String(record['Jenis Periode'] ?? '').trim() === 'Semester'
              && parsePakNumber(record.Semester) === 1,
            );
            if (!firstSemester) {
              return new Response(JSON.stringify({
                error: `Data Semester 1 tahun ${targetYear} diperlukan untuk menentukan saldo AK awal tahun.`,
              }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              });
            }
            openingAkValue = firstSemester['AK Sebelumnya'];
          } else {
            openingAkValue = getSheetValue(sourceHeaders, sourceRow, 'AK Sebelumnya');
          }
          const openingAk = parsePakNumberStrict(openingAkValue);
          if (openingAk === null || openingAk < 0) {
            return new Response(JSON.stringify({ error: 'Saldo AK awal tahun pada data sumber tidak valid.' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          akSebelumnya = openingAk;
          kebutuhanPangkat = parsePakNumber(getSheetValue(sourceHeaders, sourceRow, 'Kebutuhan Pangkat (AK)', 'Kebutuhan Pangkat AK'));
          kebutuhanJabatan = parsePakNumber(getSheetValue(sourceHeaders, sourceRow, 'Kebutuhan Jabatan (AK)', 'Kebutuhan Jabatan AK'));
          category = String(getSheetValue(sourceHeaders, sourceRow, 'Kategori') || masterCategory);
          job = String(getSheetValue(sourceHeaders, sourceRow, 'Jabatan') ?? '');
          grade = String(getSheetValue(sourceHeaders, sourceRow, 'Golongan') ?? '');
          sourceName = getSheetValue(sourceHeaders, sourceRow, 'Nama') || sourceName;
          sourceKarpeg = getSheetValue(sourceHeaders, sourceRow, 'Nomor Karpeg', 'Karpeg');
          sourceTempatLahir = getSheetValue(sourceHeaders, sourceRow, 'Tempat Lahir');
          sourceTanggalLahir = getSheetValue(sourceHeaders, sourceRow, 'Tanggal Lahir');
          sourceJenisKelamin = getSheetValue(sourceHeaders, sourceRow, 'Jenis Kelamin');
          sourcePangkat = getSheetValue(sourceHeaders, sourceRow, 'Pangkat');
        } else {
          const conversionCoversMonth = (checkYear: number, checkMonth: number) => sourceRecords.some((record) => {
            const recordYear = parsePakNumber(record.Tahun);
            const recordType = String(record['Jenis Periode'] ?? '').trim();
            const recordSemester = parsePakNumber(record.Semester);
            return recordYear === checkYear && (
              recordType === 'Tahunan'
              || (recordType === 'Semester'
                && ((recordSemester === 1 && checkMonth <= 6) || (recordSemester === 2 && checkMonth >= 7)))
            );
          });
          const parentYear = Number(backfillForYear);
          const parentMonth = Number(backfillForMonth);
          const isMasterBackfill = action === 'backfill-save'
            && targetMonth === 12
            && Number.isInteger(parentYear)
            && Number.isInteger(parentMonth)
            && parentMonth >= 1
            && parentMonth <= 12
            && (parentYear > targetYear || (parentYear === targetYear && parentMonth > targetMonth))
            && !conversionCoversMonth(parentYear, parentMonth);
          if (action === 'backfill-save' && !isMasterBackfill) {
            return new Response(JSON.stringify({ error: 'Periode pengisian otomatis Master tidak valid.' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (conversionCoversMonth(targetYear, targetMonth) && !isMasterBackfill) {
            return new Response(JSON.stringify({ error: 'Data konversi tersedia untuk bulan ini dan harus digunakan sebelum saldo Master.Organik.' }), {
              status: 409,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (masterFallbackError || !masterSnapshot || masterAk === null || masterAk < 0) {
            return new Response(JSON.stringify({ error: `Saldo Master.Organik tidak dapat digunakan: ${masterFallbackError || 'tanggal atau saldo tidak valid.'}` }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (targetSourceRowIndex !== masterEmployeeRowIndex + 1) {
            return new Response(JSON.stringify({ error: 'Baris saldo Master.Organik tidak cocok dengan NIP karyawan.' }), {
              status: 403,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          const firstPakMonth = firstPakMonthAfterMasterDate(masterSnapshot);
          if (
            targetYear < firstPakMonth.year
            || (targetYear === firstPakMonth.year && targetMonth < firstPakMonth.month)
          ) {
            return new Response(JSON.stringify({
              error: `Saldo Master.Organik per ${masterSnapshot.iso} baru dapat dipakai mulai ${firstPakMonth.month}/${firstPakMonth.year}.`,
            }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          masterFirstPakMonth = firstPakMonth;
          sourcePeriod = 'Master';
          sourceSemester = 0;
          kebutuhanPangkat = Number(masterSource.Kebutuhan_Pangkat_AK);
          kebutuhanJabatan = Number(masterSource.Kebutuhan_Jabatan_AK);
          masterSnapshotDate = masterSnapshot.iso;
        }

        const historyKey = `${nip.trim()}|${targetYear}|${String(targetMonth).padStart(2, '0')}`;
        const matchingHistory = historyRecords.find((record) => record.Key === historyKey);

        const coefficient = getKarierkuCoefficient(job, category, grade);
        const predicateFactor: Record<string, number> = {
          'Sangat Baik': 1.5,
          Baik: 1,
          Cukup: 0.75,
          Kurang: 0.5,
        };
        const akPerMonth = (predicateFactor[targetPredikat] * coefficient) / 12;
        let periodMonthCount = targetMonth;
        if (
          masterFirstPakMonth
          && targetYear === masterFirstPakMonth.year
        ) {
          periodMonthCount = targetMonth - masterFirstPakMonth.month + 1;
        }
        if (targetSourceType === 'master') {
          if (!masterSnapshot || !masterFirstPakMonth || masterAk === null) {
            throw new Error('Snapshot saldo Master Organik tidak tersedia untuk menghitung AK tahun berjalan.');
          }
          if (!Number.isInteger(periodMonthCount) || periodMonthCount < 1) {
            return new Response(JSON.stringify({
              error: 'Bulan PAK harus berada pada atau setelah bulan akrual pertama dari snapshot Master Organik.',
            }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
          if (targetYear === masterFirstPakMonth.year) {
            akSebelumnya = masterAk;
          } else {
            const priorYearEndKey = `${nip.trim()}|${targetYear - 1}|12`;
            const priorYearEnd = historyRecords
              .find((record) =>
                record.Key === priorYearEndKey
                && record.Source_Type === 'master'
                && record.Status === 'Generated',
              );
            const recordedBalance = parsePakNumberStrict(priorYearEnd?.Total_Kumulatif);
            const monthsBeforeYear = (targetYear - masterFirstPakMonth.year) * 12
              - masterFirstPakMonth.month + 1;
            akSebelumnya = recordedBalance ?? roundPakNumber(masterAk + akPerMonth * monthsBeforeYear);
          }
        }
        const currentAk = roundPakNumber(akPerMonth * periodMonthCount);
        const totalKumulatif = roundPakNumber(akSebelumnya + currentAk);
        const selisihPangkat = roundPakNumber(kebutuhanPangkat - totalKumulatif);
        const selisihJabatan = roundPakNumber(kebutuhanJabatan - totalKumulatif);
        const kurlebPangkat = roundPakNumber(Math.max(0, selisihPangkat));
        const kurlebJabatan = roundPakNumber(Math.max(0, selisihJabatan));
        const estimasiBulan = akPerMonth > 0 ? Math.ceil(kurlebPangkat / akPerMonth) : 0;
        const analysis = getKarierkuPakAnalysis(
          category,
          job,
          grade,
          targetPredikat,
          currentAk,
          totalKumulatif,
          kebutuhanPangkat,
          kebutuhanJabatan,
          estimasiBulan,
        );
        const monthNames = [
          'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
          'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
        ];
        const previousUpdateTime = Date.parse(String(matchingHistory?.Last_Update ?? ''));
        const now = new Date(Math.max(
          Date.now(),
          Number.isFinite(previousUpdateTime) ? previousUpdateTime + 1 : 0,
        )).toISOString();
        const nipIdentity = getKarierkuNipIdentity(nip);
        const record: Record<string, unknown> = {
          Key: historyKey,
          Tahun: targetYear,
          Bulan: targetMonth,
          NIP: nip.trim(),
          Nama: sourceName,
          Source_Row: targetSourceRowIndex,
          Source_Type: targetSourceType,
          Source_Jenis_Periode: sourcePeriod,
          Source_Tahun: sourceYear,
          Source_Semester: sourceSemester,
          Nomor_Karpeg: sourceKarpeg,
          Tempat_Lahir: sourceTempatLahir,
          Tanggal_Lahir: nipIdentity?.tanggalLahir ?? sourceTanggalLahir,
          Jenis_Kelamin: nipIdentity?.jenisKelamin ?? sourceJenisKelamin,
          Pangkat: sourcePangkat,
          Golongan: grade,
          TMT_Pangkat: sourceTmtPangkat,
          Jabatan: job,
          TMT_Jabatan: sourceTmtJabatan,
          Predikat_Kinerja: targetPredikat,
          Nilai_SKP: '',
          AK_Konversi: currentAk,
          Tanggal_Penetapan: `2 ${monthNames[targetMonth % 12]} ${targetMonth === 12 ? targetYear + 1 : targetYear}`,
          Kebutuhan_Pangkat_AK: kebutuhanPangkat,
          Kebutuhan_Jabatan_AK: kebutuhanJabatan,
          AK_Sebelumnya: akSebelumnya,
          AK_Periode_Ini: currentAk,
          Total_Kumulatif: totalKumulatif,
          Selisih_Pangkat: selisihPangkat,
          Selisih_Jabatan: selisihJabatan,
          Kurleb_Pangkat: kurlebPangkat,
          Kurleb_Jabatan: kurlebJabatan,
          Status_Kenaikan: analysis.statusKenaikan,
          Jenis_Kenaikan: analysis.jenisKenaikan,
          Estimasi_Bulan: estimasiBulan,
          Rekomendasi: analysis.rekomendasi,
          Pertimbangan_Khusus: analysis.pertimbanganKhusus,
          Status: matchingHistory?.Status === 'Generated' ? 'Generated' : 'Draft',
          Catatan: '',
          Link_Dokumen: matchingHistory?.Link_Dokumen ?? '',
          Google_Doc_ID: matchingHistory?.Google_Doc_ID ?? '',
          Last_Update: now,
          Updated_By: karierkuSession.username,
          Error_Message: '',
          Master_Snapshot_Date: masterSnapshotDate,
        };
        const historyRow = KARIERKU_PAK_HISTORY_HEADERS.map((header) => record[header] ?? '');
        const rowIndex = await writePakHistoryRow(
          accessToken,
          matchingHistory ? Number(matchingHistory.rowIndex) : null,
          historyRow,
        );
        return new Response(JSON.stringify({ record: { ...record, rowIndex } }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'generate') {
        const targetRecord = historyRecords.find((record) => record.Key === key);
        if (!targetRecord) {
          return new Response(JSON.stringify({ error: 'Draft PAK bulanan tidak ditemukan.' }), {
            status: 404,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        const appsScriptUrl = Deno.env.get('KARIERKU_PAK_APPS_SCRIPT_URL')?.trim() ?? '';
        const sharedToken = Deno.env.get('KARIERKU_PAK_GAS_TOKEN') ?? '';
        if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(appsScriptUrl) || !sharedToken) {
          return new Response(JSON.stringify({
            error: 'Integrasi Google Docs PAK belum dikonfigurasi. Publikasikan Web App Apps Script dan atur URL serta token integrasinya.',
          }), {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        try {
          const appsScriptResponse = await fetch(appsScriptUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: sharedToken,
              action: 'generate-monthly-pak',
              record: {
                ...targetRecord,
                Generation_Revision: String(targetRecord.Last_Update ?? targetRecord.Key),
              },
            }),
            redirect: 'follow',
          });
          const appsScriptText = await appsScriptResponse.text();
          let createdFile: Record<string, unknown> | null = null;
          try {
            const parsed: unknown = JSON.parse(appsScriptText);
            if (isRecord(parsed)) createdFile = parsed;
          } catch {
            // Apps Script may redirect to an HTML error page if the Web App is not publicly callable.
          }
          if (!appsScriptResponse.ok || typeof createdFile?.id !== 'string' || createdFile.error) {
            console.error('[KarierKu PAK] Apps Script returned no document:', {
              status: appsScriptResponse.status,
              contentType: appsScriptContentType,
              hasJsonResponse: createdFile !== null,
            });
            throw new Error(
              typeof createdFile?.error === 'string'
                ? createdFile.error
                : `Google Apps Script tidak mengembalikan ID dokumen (HTTP ${appsScriptResponse.status}${appsScriptContentType ? `, ${appsScriptContentType}` : ''}). Pastikan URL Web App memakai deployment aktif dan aksesnya diizinkan.`,
            );
          }

          const docId = String(createdFile.id);
          const webViewLink = typeof createdFile.webViewLink === 'string'
            ? createdFile.webViewLink
            : `https://docs.google.com/document/d/${docId}/edit`;
          const updatedRecord = {
            ...targetRecord,
            Status: 'Generated',
            Link_Dokumen: webViewLink,
            Google_Doc_ID: docId,
            Updated_By: karierkuSession.username,
            Error_Message: '',
          };
          await writePakHistoryRow(
            accessToken,
            Number(targetRecord.rowIndex),
            KARIERKU_PAK_HISTORY_HEADERS.map((header) => updatedRecord[header] ?? ''),
          );
          return new Response(JSON.stringify({ record: updatedRecord }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          const failedRecord = {
            ...targetRecord,
            Status: 'Error',
            Error_Message: errorMessage,
            Updated_By: karierkuSession.username,
          };
          await writePakHistoryRow(
            accessToken,
            Number(targetRecord.rowIndex),
            KARIERKU_PAK_HISTORY_HEADERS.map((header) => failedRecord[header] ?? ''),
          );
          throw error;
        }
      }

      return new Response(JSON.stringify({ error: 'Aksi PAK bulanan tidak dikenal.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const requestedRanges = [
      range,
      ...(Array.isArray(body?.updates) ? body.updates.map((update: { range?: string }) => update?.range) : []),
    ];
    const touchesPakHistory = requestedRanges.some((requestedRange) => {
      const normalizedRange = String(requestedRange || '').replace(/'/g, '').trim().toLowerCase();
      return normalizedRange === KARIERKU_PAK_HISTORY_SHEET
        || normalizedRange.startsWith(`${KARIERKU_PAK_HISTORY_SHEET}!`);
    });
    if (
      spreadsheetId === KARIERKU_PAK_SPREADSHEET_ID
      && touchesPakHistory
    ) {
      return new Response(JSON.stringify({ error: 'Riwayat PAK bulanan hanya dapat diakses melalui layanan KarierKu yang memeriksa Satker.' }), {
        status: 403,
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
