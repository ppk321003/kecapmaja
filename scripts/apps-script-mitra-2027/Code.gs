const MITRA2027_SPREADSHEET_ID = '15txzji3eK-gxqqP9RPwvaQuEcF9ve4xtkMukfaAAlig';
const MITRA2027_SHEET_NAME = 'GABUNG-2026';
const MITRA2027_ELIGIBLE_SHEET_NAME = 'Eligible';
const MITRA2027_INVITATIONS_SHEET_NAME = 'Undangan';
const MITRA2027_USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const MITRA2027_COLUMN_COUNT = 51;
const MITRA2027_STATUS_COLUMN = 49;
const MITRA2027_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MITRA2027_LOGIN_LIMIT = 5;
const MITRA2027_LOGIN_WINDOW_SECONDS = 900;
const MITRA2027_SESSION_SECRET_PROPERTY = 'MITRA2027_SESSION_SECRET';
const MITRA2027_ALLOWED_POSITIONS = [
  'Mitra Pendataan',
  'Mitra (Pendataan dan Pengolahan)',
  'Mitra Pengolahan',
];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Bridge')
    .setTitle('Mitra 2027')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function mitra2027Authenticate(request) {
  const username = String(request && request.username || '').trim();
  const password = String(request && request.password || '');
  if (!username || !password || username.length > 100 || password.length > 256) {
    throw new Error('Username atau password SIMAJA tidak valid.');
  }

  const rateLimitKey = getMitra2027LoginRateLimitKey_(username);
  recordMitra2027LoginAttempt_(rateLimitKey);
  const usersSheet = SpreadsheetApp.openById(MITRA2027_USERS_SPREADSHEET_ID).getSheetByName('user');
  if (!usersSheet) throw new Error('Sheet user tidak ditemukan.');
  const lastRow = usersSheet.getLastRow();
  if (lastRow < 2) throw new Error('Daftar pengguna belum dikonfigurasi.');

  const matchingUsers = usersSheet.getRange(2, 1, lastRow - 1, 8).getDisplayValues()
    .filter((row) => String(row[0] || '').trim().toLowerCase() === username.toLowerCase());
  if (matchingUsers.length !== 1 || String(matchingUsers[0][1] || '').trim() !== password) {
    throw new Error('Username atau password SIMAJA tidak valid.');
  }

  const user = authorizeMitra2027User_(matchingUsers[0]);
  CacheService.getScriptCache().remove(rateLimitKey);
  return { sessionToken: createMitra2027SessionToken_(user.username) };
}

function mitra2027Read(request) {
  const user = requireMitra2027User_(request);
  const sheet = SpreadsheetApp.openById(MITRA2027_SPREADSHEET_ID)
    .getSheetByName(MITRA2027_SHEET_NAME);
  if (!sheet) throw new Error('Sheet GABUNG-2026 tidak ditemukan.');

  const eligibleNames = getMitra2027EligibleNames_();
  const lastRow = sheet.getLastRow();
  const values = lastRow > 0
    ? sheet.getRange(1, 1, lastRow, MITRA2027_COLUMN_COUNT).getDisplayValues()
    : [];
  const invitations = getMitra2027Invitations_(user, values.slice(1));
  if (lastRow < 1) {
    return {
      headers: [],
      rows: [],
      eligibleRowNumbers: [],
      unmatchedEligible: [],
      invitations,
    };
  }

  const headers = values[0];
  const rows = [];
  const eligibleRowNumbers = [];
  const matchedEligibleRowNumbers = new Set();

  for (let index = 1; index < values.length; index += 1) {
    const row = values[index];
    if (user.allowedKecamatan !== null
      && !user.allowedKecamatan.includes(normalizeMitra2027Kecamatan_(row[7]))) {
      continue;
    }
    const matchedEligibleRecords = getMitra2027EligibleMatches_(row, eligibleNames);
    if (matchedEligibleRecords.length > 0) {
      eligibleRowNumbers.push(index + 1);
      matchedEligibleRecords.forEach((record) => matchedEligibleRowNumbers.add(record.rowNumber));
    }
    rows.push({ rowNumber: index + 1, values: row });
  }

  const unmatchedEligible = eligibleNames.records
    .filter((record) => !matchedEligibleRowNumbers.has(record.rowNumber)
      && (user.allowedKecamatan === null
        || user.allowedKecamatan.includes(record.kecamatan)))
    .map((record) => ({
      rowNumber: record.rowNumber,
      name: record.displayName,
      kecamatan: record.displayKecamatan,
      desa: record.displayDesa,
    }));

  return { headers, rows, eligibleRowNumbers, unmatchedEligible, invitations };
}

function getMitra2027Invitations_(user, candidateRows) {
  const sheet = SpreadsheetApp.openById(MITRA2027_SPREADSHEET_ID)
    .getSheetByName(MITRA2027_INVITATIONS_SHEET_NAME);
  if (!sheet) throw new Error('Sheet Undangan tidak ditemukan.');

  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return { headers: [], rows: [], updatedAt: '' };

  const columnCount = Math.max(sheet.getLastColumn(), 15);
  const values = sheet.getRange(1, 1, lastRow, columnCount).getDisplayValues();
  const headerIndex = values.slice(0, 12).findIndex((row) =>
    row.some((cell) => String(cell || '').trim() === 'ID Undangan'));
  if (headerIndex < 0) throw new Error('Header tabel tidak ditemukan pada sheet Undangan.');

  const headers = values[headerIndex].map((cell) => String(cell || '').trim());
  const requiredHeaders = [
    'No',
    'ID Undangan',
    'Nama Lengkap',
    'Email',
    'Kecamatan',
    'Formasi Posisi',
    'Status Undangan',
    'Batas Respon',
    'Waktu Keputusan',
    'Tujuan Pindah',
    'Referensi Transfer',
    'Keterangan/Alasan',
  ];
  if (requiredHeaders.some((header) => !headers.includes(header))) {
    throw new Error('Struktur kolom sheet Undangan berubah. Periksa kembali header tabel.');
  }

  const emailIndex = headers.indexOf('Email');
  const nameIndex = headers.indexOf('Nama Lengkap');
  const candidatesByEmail = new Map();
  if (user.allowedKecamatan !== null) {
    candidateRows.forEach((row) => {
      const email = normalizeMitra2027Email_(row[21]);
      const name = normalizeMitra2027Name_(row[0]);
      if (!email || !name) return;

      if (!candidatesByEmail.has(email)) candidatesByEmail.set(email, []);
      candidatesByEmail.get(email).push({
        name,
        kecamatan: normalizeMitra2027Kecamatan_(row[7]) || '-',
      });
    });
  }

  let allowedKecamatan = user.allowedKecamatan === null
    ? null
    : new Set(user.allowedKecamatan);
  if (allowedKecamatan) allowedKecamatan.add('-');
  const rows = [];
  for (let index = headerIndex + 1; index < values.length; index += 1) {
    const row = values[index];
    if (!row.some((cell) => String(cell || '').trim())) continue;

    if (allowedKecamatan !== null) {
      const email = normalizeMitra2027Email_(row[emailIndex]);
      const name = normalizeMitra2027Name_(row[nameIndex]);
      const emailMatches = candidatesByEmail.get(email) || [];
      if (!email || !emailMatches.length) continue;

      const locations = new Set(emailMatches.map((candidate) => candidate.kecamatan));
      const authorizedMatches = locations.size === 1
        ? emailMatches
        : emailMatches.filter((candidate) => candidate.name === name);
      if (!authorizedMatches.length
        || authorizedMatches.some((candidate) => !allowedKecamatan.has(candidate.kecamatan))) continue;
    }

    rows.push({ rowNumber: index + 1, values: row });
  }

  const updatedAtRow = values.slice(0, headerIndex).find((row) =>
    String(row[0] || '').trim().toLowerCase() === 'waktu ekspor');
  return {
    headers,
    rows,
    updatedAt: updatedAtRow ? String(updatedAtRow[1] || '').trim() : '',
  };
}

function mitra2027Update(request) {
  const user = requireMitra2027User_(request);
  if (!user.canEdit) {
    throw new Error('Peran Anda hanya memiliki akses lihat data Mitra 2027.');
  }
  const rowNumber = Number(request && request.rowNumber);
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris sheet tidak valid.');
  }

  const status = String(request.status || '');
  if (!['', 'Ditawarkan', 'Tidak Ditawarkan'].includes(status)) {
    throw new Error('Status penawaran tidak valid.');
  }

  const position = status === 'Ditawarkan' ? String(request.position || '').trim() : '';
  if (status === 'Ditawarkan' && !MITRA2027_ALLOWED_POSITIONS.includes(position)) {
    throw new Error('Posisi mitra tidak valid.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(MITRA2027_SPREADSHEET_ID)
      .getSheetByName(MITRA2027_SHEET_NAME);
    if (!sheet) throw new Error('Sheet GABUNG-2026 tidak ditemukan.');
    if (rowNumber > sheet.getLastRow()) throw new Error('Baris sheet sudah tidak tersedia. Muat ulang data.');

    const kecamatan = sheet.getRange(rowNumber, 8).getDisplayValue();
    if (user.allowedKecamatan !== null
      && !user.allowedKecamatan.includes(normalizeMitra2027Kecamatan_(kecamatan))) {
      throw new Error('Anda tidak memiliki kewenangan mengubah data kecamatan ini.');
    }

    const rowValues = sheet.getRange(rowNumber, 1, 1, MITRA2027_COLUMN_COUNT).getDisplayValues()[0];
    const eligibleNames = getMitra2027EligibleNames_();
    if (status === 'Ditawarkan' && !isMitra2027EligibleRow_(rowValues, eligibleNames)) {
      throw new Error('Mitra tidak termasuk dalam daftar Eligible.');
    }

    const waktuAksi = status
      ? `${user.role} - ${Utilities.formatDate(new Date(), 'Asia/Jakarta', 'HH:mm; dd/MM/yyyy')} WIB`
      : '';
    sheet.getRange(rowNumber, MITRA2027_STATUS_COLUMN, 1, 3)
      .setValues([[status, waktuAksi, position]]);
    SpreadsheetApp.flush();

    return { rowNumber, status, waktuAksi, position };
  } finally {
    lock.releaseLock();
  }
}

function getMitra2027EligibleNames_() {
  const sheet = SpreadsheetApp.openById(MITRA2027_SPREADSHEET_ID)
    .getSheetByName(MITRA2027_ELIGIBLE_SHEET_NAME);
  if (!sheet) throw new Error('Sheet Eligible tidak ditemukan.');

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { names: {}, emails: {}, locations: {}, records: [] };

  const values = sheet.getRange(2, 1, lastRow - 1, 16).getDisplayValues();
  const names = {};
  const emails = {};
  const locations = {};
  const records = [];

  values.forEach((row, index) => {
    const name = normalizeMitra2027Name_(row[2]);
    if (!name) return;

    const email = normalizeMitra2027Email_(row[9]);
    const kecamatan = normalizeMitra2027Kecamatan_(row[6]);
    const desa = normalizeMitra2027Desa_(row[7]);
    const record = {
      rowNumber: index + 2,
      name,
      email,
      kecamatan,
      desa,
      displayName: String(row[2] || '').trim(),
      displayKecamatan: String(row[6] || '').trim(),
      displayDesa: String(row[7] || '').trim(),
    };
    records.push(record);
    names[name] = true;
    if (email) {
      if (!emails[email]) emails[email] = [];
      emails[email].push(record);
    }

    if (kecamatan && desa) {
      const key = `${name}|${kecamatan}|${desa}`;
      if (!locations[key]) locations[key] = [];
      locations[key].push(record);
    }
  });

  return { names, emails, locations, records };
}

function getMitra2027EligibleMatches_(row, eligible) {
  const email = normalizeMitra2027Email_(row[21]);
  if (email && eligible.emails[email]) return eligible.emails[email];

  const name = normalizeMitra2027Name_(row[0]);
  if (!name || !eligible.names[name]) return [];

  const kecamatan = normalizeMitra2027Kecamatan_(row[7]);
  const desa = normalizeMitra2027Desa_(row[8]);
  return kecamatan && desa
    ? eligible.locations[`${name}|${kecamatan}|${desa}`] || []
    : [];
}

function isMitra2027EligibleRow_(row, eligible) {
  return getMitra2027EligibleMatches_(row, eligible).length > 0;
}

function normalizeMitra2027Name_(value) {
  return normalizeMitra2027Text_(value).replace(/\s+/g, ' ').toUpperCase();
}

function normalizeMitra2027Email_(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeMitra2027Text_(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeMitra2027Desa_(value) {
  return normalizeMitra2027Text_(value).replace(/^\(\d+\)\s*/, '');
}

function requireMitra2027User_(request) {
  const tokenUsername = verifyMitra2027SessionToken_(String(request && request.sessionToken || ''));
  const usersSheet = SpreadsheetApp.openById(MITRA2027_USERS_SPREADSHEET_ID).getSheetByName('user');
  if (!usersSheet) throw new Error('Sheet user tidak ditemukan.');
  const lastRow = usersSheet.getLastRow();
  if (lastRow < 2) throw new Error('Daftar pengguna belum dikonfigurasi.');

  const matchingUsers = usersSheet.getRange(2, 1, lastRow - 1, 8).getDisplayValues()
    .filter((row) => String(row[0] || '').trim().toLowerCase() === tokenUsername.toLowerCase());
  if (matchingUsers.length !== 1) {
    throw new Error('Pengguna sesi tidak lagi tersedia. Silakan masuk kembali.');
  }
  return authorizeMitra2027User_(matchingUsers[0]);
}

function authorizeMitra2027User_(row) {
  const username = String(row[0] || '').trim();
  const role = String(row[2] || '').trim();
  const satker = String(row[5] || '').trim();
  if (satker !== '3210') throw new Error('Mitra 2027 hanya tersedia untuk Satker 3210.');

  const allowedKecamatan = getMitra2027AllowedKecamatan_(role);
  const normalizedRole = role.toLowerCase();
  const canEdit = normalizedRole === 'pejabat pembuat komitmen'
    || normalizedRole === 'administrator'
    || normalizedRole.indexOf('pj kecamatan') >= 0;

  return { username, role, allowedKecamatan, canEdit };
}

function getMitra2027LoginRateLimitKey_(username) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    username.toLowerCase(),
  );
  return `MITRA2027_LOGIN_${Utilities.base64EncodeWebSafe(digest)}`;
}

function recordMitra2027LoginAttempt_(key) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const cache = CacheService.getScriptCache();
    const attempts = Number(cache.get(key) || 0);
    if (attempts >= MITRA2027_LOGIN_LIMIT) {
      throw new Error('Terlalu banyak percobaan login. Coba kembali dalam 15 menit.');
    }
    cache.put(key, String(attempts + 1), MITRA2027_LOGIN_WINDOW_SECONDS);
  } finally {
    lock.releaseLock();
  }
}

function createMitra2027SessionToken_(username) {
  const payload = Utilities.base64EncodeWebSafe(JSON.stringify({
    username,
    expiresAt: Date.now() + MITRA2027_SESSION_TTL_MS,
  }));
  const signature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(payload, getMitra2027SessionSecret_()),
  );
  return `${payload}.${signature}`;
}

function verifyMitra2027SessionToken_(token) {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Sesi Mitra tidak tersedia. Silakan keluar dan masuk kembali.');
  }

  const expectedSignature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(parts[0], getMitra2027SessionSecret_()),
  );
  if (!constantTimeStringEquals_(parts[1], expectedSignature)) {
    throw new Error('Sesi Mitra tidak valid. Silakan masuk kembali.');
  }

  let payload;
  try {
    payload = JSON.parse(
      Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString(),
    );
  } catch (error) {
    throw new Error('Sesi Mitra tidak valid. Silakan masuk kembali.');
  }
  if (
    !payload
    || typeof payload.username !== 'string'
    || typeof payload.expiresAt !== 'number'
    || payload.expiresAt <= Date.now()
  ) {
    throw new Error('Sesi Mitra sudah berakhir. Silakan masuk kembali.');
  }
  return payload.username;
}

function getMitra2027SessionSecret_() {
  const properties = PropertiesService.getScriptProperties();
  let secret = properties.getProperty(MITRA2027_SESSION_SECRET_PROPERTY);
  if (secret) return secret;

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    secret = properties.getProperty(MITRA2027_SESSION_SECRET_PROPERTY);
    if (!secret) {
      secret = `${Utilities.getUuid()}${Utilities.getUuid()}`;
      properties.setProperty(MITRA2027_SESSION_SECRET_PROPERTY, secret);
    }
    return secret;
  } finally {
    lock.releaseLock();
  }
}

function constantTimeStringEquals_(left, right) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

function getMitra2027AllowedKecamatan_(role) {
  const normalizedRole = String(role || '').trim().toLowerCase();
  if (normalizedRole === 'pejabat pembuat komitmen' || normalizedRole === 'administrator') return null;

  const marker = 'pj kecamatan';
  const markerIndex = normalizedRole.indexOf(marker);
  if (markerIndex < 0) return null;

  return role.slice(markerIndex + marker.length).trim()
    .split(/\s+dan\s+|,|&|\//i)
    .map(normalizeMitra2027Kecamatan_)
    .filter(Boolean);
}

function normalizeMitra2027Kecamatan_(value) {
  return String(value || '')
    .replace(/^\(\d+\)\s*/i, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

