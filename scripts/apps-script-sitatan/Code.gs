const SITATAN_USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const SITATAN_MASTER_CONFIG_SPREADSHEET_ID = '1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ';
const SITATAN_SK_SPREADSHEET_FALLBACK_ID = '11gtkh70Qg1ggvDNl1uXtjlh051eJ3KLe4YkCODr6TPo';
const SITATAN_SK_MASTER_SPREADSHEET_ID = '1G9E1CxP_ohSgc7mRl0GY_xPmvKGxylQh3asKM4aWwL8';
const SITATAN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SITATAN_LOGIN_LIMIT = 5;
const SITATAN_LOGIN_WINDOW_SECONDS = 900;
const SITATAN_SESSION_SECRET_PROPERTY = 'SITATAN_SESSION_SECRET';
const SITATAN_SESSION_PREFIX = 'sitatan1';
const SITATAN_BAST_REQUIRED_COLUMN_COUNT = 40;
const SITATAN_BAST_TYPE = 'Serah Terima BMN / Persediaan';
const SITATAN_BAST_TEMPLATE_IDS = {
  Persediaan: '1SGnVu_iaMADN0utwIo79dr7QAeg8vD8j9Lu8INSWGEo',
  BMN: '1ZWgSN30dmYeTrVK4RPadmpaj0sVWV3BYui44Ysr-F7k',
};
const SITATAN_TEMPLATE_IDS = {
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
  SITATAN_BAST_TYPE,
];
const SITATAN_ARCHIVE_TYPES = [
  'Surat Perintah/Surat Tugas',
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Keterangan',
  'Surat Pengantar',
  'Formulir Permintaan',
  SITATAN_BAST_TYPE,
];
const SITATAN_GENERAL_SEQUENCE_TYPES = [
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Keterangan',
  'Surat Pengantar',
  'Formulir Permintaan',
  SITATAN_BAST_TYPE,
];
const SITATAN_MIGRATED_HIGH_WATER = {
  '3210:2026:general': 25,
  '3210:2026:Laporan': 2,
  '3210:2026:Surat Keputusan': 42,
  '3210:2026:Surat Perintah/Surat Tugas': 5,
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Bridge')
    .setTitle('Sitatan')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function sitatanInvoke(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    throw new Error('Permintaan Sitatan tidak valid.');
  }

  const operation = String(request.operation || '');
  if (operation === 'sitatan-authenticate') return authenticateSitatan_(request);

  const user = requireSitatanUser_(String(request.sessionToken || ''));
  if (operation === 'sitatan-reserve-number') return reserveSitatanNumber_(request, user);
  if (operation === 'sitatan-ensure-bast-columns') return ensureSitatanBastColumns_(request, user);
  if (operation === 'sitatan-download-template') return downloadSitatanTemplate_(request, user);
  if (operation === 'read') return readSitatanValues_(request, user);
  if (operation === 'append') return appendSitatanValues_(request, user);
  if (operation === 'update') return updateSitatanValues_(request, user);
  if (operation === 'batch-update') return batchUpdateSitatanValues_(request, user);

  throw new Error('Operasi Sitatan tidak dikenal.');
}

function authenticateSitatan_(request) {
  const username = String(request.username || '').trim().toLowerCase();
  const password = String(request.password || '');
  const satker = String(request.satker || '').trim();
  if (!username || !password || !satker || username.length > 100 || password.length > 256) {
    throw new Error('Username, password, dan Satker wajib diisi.');
  }

  const rateLimitKey = getSitatanLoginRateLimitKey_(username);
  recordSitatanLoginAttempt_(rateLimitKey);
  const matchingUsers = findSitatanUsers_(username);
  const userRow = matchingUsers.find((row) =>
    String(row[1] || '').trim() === password
    && String(row[5] || '').trim() === satker,
  );
  if (matchingUsers.length !== 1 || !userRow) {
    throw new Error('Akun tidak berwenang menggunakan Sitatan untuk Satker ini.');
  }

  const user = {
    username: String(userRow[0] || '').trim(),
    role: String(userRow[2] || '').trim(),
    satker,
  };
  const config = getSitatanConfig_(satker);
  if (!config.sitatanSpreadsheetId) {
    throw new Error('Satker belum memiliki ID Sitatan pada konfigurasi.');
  }

  CacheService.getScriptCache().remove(rateLimitKey);
  return { sessionToken: createSitatanSessionToken_(user) };
}

function readSitatanValues_(request, user) {
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, request.module, user, 'read');
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const parsed = parseSitatanRange_(String(request.range || 'Sheet1'));
  const sheet = spreadsheet.getSheetByName(parsed.sheetName);
  if (!sheet) throw new Error(`Tab "${parsed.sheetName}" tidak ditemukan.`);

  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  const startRow = parsed.startRow || 1;
  const startColumn = parsed.startColumn || 1;
  const endRow = Math.min(parsed.endRow || lastRow, lastRow);
  const endColumn = Math.min(parsed.endColumn || lastColumn, lastColumn);
  if (lastRow < 1 || lastColumn < 1 || startRow > endRow || startColumn > endColumn) {
    return { values: [] };
  }

  const values = sheet.getRange(
    startRow,
    startColumn,
    endRow - startRow + 1,
    endColumn - startColumn + 1,
  ).getDisplayValues();
  return { values };
}

function appendSitatanValues_(request, user) {
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, request.module, user, 'write');
  const values = validateSitatanValues_(request.values);
  const parsed = parseSitatanRange_(String(request.range || 'Sheet1'));
  if (!parsed.startColumn || (parsed.endColumn && values[0].length > parsed.endColumn - parsed.startColumn + 1)) {
    throw new Error('Rentang append Sitatan tidak sesuai dengan data.');
  }
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const sheet = spreadsheet.getSheetByName(parsed.sheetName);
  if (!sheet) throw new Error(`Tab "${parsed.sheetName}" tidak ditemukan.`);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const startRow = sheet.getLastRow() + 1;
    const writeRange = sheet.getRange(startRow, parsed.startColumn, values.length, values[0].length);
    writeRange.setValues(values);
    SpreadsheetApp.flush();
    return {
      updates: {
        updatedRange: `${formatSitatanSheetName_(parsed.sheetName)}!${columnNumberToLetters_(parsed.startColumn)}${startRow}:${columnNumberToLetters_(parsed.startColumn + values[0].length - 1)}${startRow + values.length - 1}`,
        updatedRows: values.length,
        updatedColumns: values[0].length,
        updatedCells: values.length * values[0].length,
      },
    };
  } finally {
    lock.releaseLock();
  }
}

function updateSitatanValues_(request, user) {
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, request.module, user, 'write');
  const values = validateSitatanValues_(request.values);
  const range = getSitatanWriteRange_(spreadsheetId, String(request.range || 'Sheet1'), values);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    range.setValues(values);
    SpreadsheetApp.flush();
    return {
      updatedRange: String(request.range || 'Sheet1'),
      updatedRows: values.length,
      updatedColumns: values[0].length,
      updatedCells: values.length * values[0].length,
    };
  } finally {
    lock.releaseLock();
  }
}

function batchUpdateSitatanValues_(request, user) {
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, request.module, user, 'write');
  if (!Array.isArray(request.updates) || request.updates.length === 0) {
    throw new Error('Permintaan batch-update Sitatan tidak berisi perubahan.');
  }

  const updates = request.updates.map((update) => {
    if (!update || typeof update.range !== 'string') {
      throw new Error('Rentang batch-update Sitatan tidak valid.');
    }
    const values = validateSitatanValues_(update.values);
    return {
      range: update.range,
      values,
      target: getSitatanWriteRange_(spreadsheetId, update.range, values),
    };
  });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let totalUpdatedCells = 0;
    updates.forEach((update) => {
      update.target.setValues(update.values);
      totalUpdatedCells += update.values.length * update.values[0].length;
    });
    SpreadsheetApp.flush();
    return {
      ok: true,
      chunks: 1,
      totalUpdates: updates.length,
      totalUpdatedCells,
    };
  } finally {
    lock.releaseLock();
  }
}

function reserveSitatanNumber_(request, user) {
  const config = getSitatanConfig_(user.satker);
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  const year = Number(request.year);
  const letterType = String(request.letterType || '');
  const archiveCode = String(request.archiveCode || '').trim();
  const archiveSubcode = normalizeSitatanArchiveSubcode_(String(request.archiveSubcode || ''));
  const currentYear = Number(Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy'));
  const usesArchive = SITATAN_ARCHIVE_TYPES.indexOf(letterType) !== -1;

  if (
    spreadsheetId !== config.sitatanSpreadsheetId
    || !Number.isInteger(year)
    || year < 2026
    || year !== currentYear
    || SITATAN_TYPES.indexOf(letterType) === -1
    || (usesArchive && (!archiveCode || !archiveSubcode))
    || (!usesArchive && (archiveCode || archiveSubcode))
  ) {
    throw new Error('Permintaan reservasi nomor Sitatan tidak valid.');
  }

  const sequenceGroup = getSitatanSequenceGroup_(letterType);
  const sequenceKey = `SITATAN_SEQUENCE_${user.satker}_${year}_${sequenceGroup}`;
  const properties = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheetMaximum = getSitatanSheetMaximumSerial_(config.sitatanSpreadsheetId, year, letterType);
    const migratedMaximum = Number(SITATAN_MIGRATED_HIGH_WATER[`${user.satker}:${year}:${sequenceGroup}`] || 0);
    const storedMaximum = Number(properties.getProperty(sequenceKey) || 0);
    const serial = Math.max(sheetMaximum, migratedMaximum, storedMaximum) + 1;
    properties.setProperty(sequenceKey, String(serial));
    return { serial };
  } finally {
    lock.releaseLock();
  }
}

function getSitatanSheetMaximumSerial_(spreadsheetId, year, letterType) {
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const sheet = spreadsheet.getSheetByName('DARI_WEB');
  if (!sheet) throw new Error('Tab DARI_WEB tidak ditemukan.');
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return 0;

  const rows = sheet.getRange(1, 2, lastRow, 9).getDisplayValues();
  const header = rows[0].map((value) => String(value || '').trim().toLowerCase());
  if (
    header[0] !== 'tahun'
    || header[1] !== 'jenis_surat'
    || header[2] !== 'nomor_urut'
    || header[7] !== 'kode_arsip'
    || header[8] !== 'subkode_arsip'
  ) {
    throw new Error('Header kolom nomor pada DARI_WEB tidak sesuai.');
  }

  const sequenceTypes = getSitatanSequenceTypes_(letterType);
  let maximum = 0;
  rows.slice(1).forEach((row) => {
    if (String(row[0] || '').trim() !== String(year)) return;
    if (sequenceTypes.indexOf(String(row[1] || '').trim()) === -1) return;
    const serial = Number.parseInt(String(row[2] || '').trim(), 10);
    if (Number.isSafeInteger(serial) && serial > maximum) maximum = serial;
  });
  return maximum;
}

function ensureSitatanBastColumns_(request, user) {
  const config = getSitatanConfig_(user.satker);
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, request.module, user, 'write');
  if (spreadsheetId !== config.sitatanSpreadsheetId || request.module !== 'sitatan') {
    throw new Error('Sesi Sitatan diperlukan untuk menyiapkan kolom Serah Terima.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('DARI_WEB');
    if (!sheet) throw new Error('Tab DARI_WEB tidak ditemukan.');
    const currentColumnCount = sheet.getMaxColumns();
    if (currentColumnCount < SITATAN_BAST_REQUIRED_COLUMN_COUNT) {
      sheet.insertColumnsAfter(
        currentColumnCount,
        SITATAN_BAST_REQUIRED_COLUMN_COUNT - currentColumnCount,
      );
      SpreadsheetApp.flush();
    }
    return { columnCount: Math.max(currentColumnCount, SITATAN_BAST_REQUIRED_COLUMN_COUNT) };
  } finally {
    lock.releaseLock();
  }
}

function downloadSitatanTemplate_(request, user) {
  const config = getSitatanConfig_(user.satker);
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, request.module, user, 'read');
  const rowIndex = Number(request.rowIndex);
  const letterId = String(request.letterId || '');
  const letterType = String(request.letterType || '');
  if (
    spreadsheetId !== config.sitatanSpreadsheetId
    || !Number.isInteger(rowIndex)
    || rowIndex < 2
    || !letterId
    || SITATAN_TYPES.indexOf(letterType) === -1
    || (letterType !== SITATAN_BAST_TYPE && !SITATAN_TEMPLATE_IDS[letterType])
  ) {
    throw new Error('Permintaan unduh template Sitatan tidak valid.');
  }

  const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('DARI_WEB');
  if (!sheet) throw new Error('Tab DARI_WEB tidak ditemukan.');
  const rowWidth = Math.min(sheet.getMaxColumns(), SITATAN_BAST_REQUIRED_COLUMN_COUNT);
  const savedRow = sheet.getRange(rowIndex, 1, 1, rowWidth).getDisplayValues()[0];
  if (String(savedRow[0] || '').trim() !== letterId || String(savedRow[2] || '').trim() !== letterType) {
    throw new Error('Data surat berubah atau tidak ditemukan. Muat ulang daftar Sitatan.');
  }

  let templateId = SITATAN_TEMPLATE_IDS[letterType];
  if (letterType === SITATAN_BAST_TYPE) {
    const formType = String(savedRow[38] || '').trim();
    let formData;
    try {
      formData = JSON.parse(String(savedRow[39] || ''));
    } catch (error) {
      throw new Error('Data formulir Serah Terima pada spreadsheet tidak valid.');
    }
    if (!isValidSitatanBastFormData_(formType, formData)) {
      throw new Error('Data formulir Serah Terima belum lengkap atau tidak sesuai.');
    }
    templateId = SITATAN_BAST_TEMPLATE_IDS[formType];
  }
  if (!templateId) throw new Error(`Template ${letterType} tidak dikonfigurasi.`);

  const blob = DriveApp.getFileById(templateId).getAs(MimeType.MICROSOFT_WORD);
  return {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

function isValidSitatanBastFormData_(formType, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.formType !== formType) return false;
  if (formType === 'Persediaan') {
    const form = value.persediaan;
    return isRecord_(form)
      && hasNonEmptyStrings_(form, [
        'pihak1Nama', 'pihak1Jabatan', 'pihak1Nip',
        'pihak2Nama', 'pihak2Jabatan', 'pihak2Nip',
      ])
      && Array.isArray(form.items)
      && form.items.length > 0
      && form.items.every((item) =>
        hasNonEmptyStrings_(item, ['namaBarang', 'kodeBarang', 'satuan', 'volume']),
      );
  }
  if (formType === 'BMN') {
    const form = value.bmn;
    return isRecord_(form)
      && hasNonEmptyStrings_(form, ['pihak2Nama', 'pihak2Nip', 'pihak2Jabatan'])
      && Array.isArray(form.items)
      && form.items.length > 0
      && form.items.every((item) =>
        hasNonEmptyStrings_(item, ['jenisBarang', 'merk', 'type', 'tahunPerolehan', 'nup']),
      );
  }
  return false;
}

function isRecord_(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasNonEmptyStrings_(value, fields) {
  return isRecord_(value)
    && fields.every((field) => typeof value[field] === 'string' && value[field].trim().length > 0);
}

function authorizeSitatanSpreadsheet_(spreadsheetId, module, user, accessType) {
  const config = getSitatanConfig_(user.satker);
  const isSitatanSheet = spreadsheetId === config.sitatanSpreadsheetId;
  const isSKSheet = Boolean(config.skSpreadsheetId) && spreadsheetId === config.skSpreadsheetId;
  const isSKMasterSheet = spreadsheetId === SITATAN_SK_MASTER_SPREADSHEET_ID;
  if (
    !spreadsheetId
    || (module === 'sitatan' && !isSitatanSheet && !isSKSheet && !isSKMasterSheet)
    || (!isSitatanSheet && !isSKSheet && !isSKMasterSheet)
    || (accessType === 'write' && isSKMasterSheet)
  ) {
    throw new Error('Spreadsheet tidak diizinkan untuk sesi Sitatan ini.');
  }
  return { config, isSitatanSheet, isSKSheet, isSKMasterSheet };
}

function getSitatanConfig_(satker) {
  const cache = CacheService.getScriptCache();
  const cacheKey = `SITATAN_CONFIG_${satker}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (error) {
      cache.remove(cacheKey);
    }
  }

  const configSheet = SpreadsheetApp.openById(SITATAN_MASTER_CONFIG_SPREADSHEET_ID)
    .getSheetByName('satker_config');
  if (!configSheet) throw new Error('Sheet konfigurasi Satker tidak ditemukan.');
  const lastRow = configSheet.getLastRow();
  if (lastRow < 2) throw new Error('Konfigurasi Satker belum tersedia.');
  const rows = configSheet.getRange(1, 1, lastRow, 33).getDisplayValues();
  if (String(rows[0][32] || '').trim().toLowerCase() !== 'sitatan_sheet') {
    throw new Error('Header kolom AG pada satker_config harus bernama sitatan_sheet.');
  }

  const matchingRows = rows.slice(1).filter((row) => String(row[0] || '').trim() === satker);
  if (matchingRows.length !== 1) {
    throw new Error('Konfigurasi Satker untuk Sitatan tidak ditemukan atau tidak unik.');
  }
  const row = matchingRows[0];
  const config = {
    sitatanSpreadsheetId: extractSpreadsheetId_(row[32]),
    skSpreadsheetId: extractSpreadsheetId_(row[15])
      || (satker === '3210' ? SITATAN_SK_SPREADSHEET_FALLBACK_ID : ''),
  };
  cache.put(cacheKey, JSON.stringify(config), 60);
  return config;
}

function extractSpreadsheetId_(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : raw;
}

function findSitatanUsers_(username) {
  const userSheet = SpreadsheetApp.openById(SITATAN_USERS_SPREADSHEET_ID).getSheetByName('user');
  if (!userSheet) throw new Error('Sheet user tidak ditemukan.');
  const lastRow = userSheet.getLastRow();
  if (lastRow < 2) throw new Error('Daftar pengguna belum dikonfigurasi.');
  return userSheet.getRange(2, 1, lastRow - 1, 6).getDisplayValues()
    .filter((row) => String(row[0] || '').trim().toLowerCase() === username.toLowerCase());
}

function requireSitatanUser_(token) {
  const session = verifySitatanSessionToken_(token);
  const matchingUsers = findSitatanUsers_(session.username);
  const userRow = matchingUsers.find((row) => String(row[5] || '').trim() === session.satker);
  if (matchingUsers.length !== 1 || !userRow) {
    throw new Error('Pengguna sesi tidak lagi terdaftar untuk Satker ini. Silakan masuk kembali.');
  }
  const config = getSitatanConfig_(session.satker);
  if (!config.sitatanSpreadsheetId) {
    throw new Error('Satker belum memiliki ID Sitatan pada konfigurasi.');
  }
  return {
    username: String(userRow[0] || '').trim(),
    role: String(userRow[2] || '').trim(),
    satker: session.satker,
  };
}

function createSitatanSessionToken_(user) {
  const payload = Utilities.base64EncodeWebSafe(JSON.stringify({
    purpose: 'sitatan',
    username: user.username,
    role: user.role,
    satker: user.satker,
    expiresAt: Date.now() + SITATAN_SESSION_TTL_MS,
  })).replace(/=+$/, '');
  const signature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(payload, getSitatanSessionSecret_()),
  ).replace(/=+$/, '');
  return `${SITATAN_SESSION_PREFIX}.${payload}.${signature}`;
}

function verifySitatanSessionToken_(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== SITATAN_SESSION_PREFIX || !parts[1] || !parts[2]) {
    throw new Error('Sesi Sitatan tidak valid. Keluar lalu masuk kembali.');
  }
  const expectedSignature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(parts[1], getSitatanSessionSecret_()),
  ).replace(/=+$/, '');
  if (!constantTimeSitatanEqual_(parts[2], expectedSignature)) {
    throw new Error('Sesi Sitatan tidak valid. Keluar lalu masuk kembali.');
  }

  let payload;
  try {
    payload = JSON.parse(
      Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString('UTF-8'),
    );
  } catch (error) {
    throw new Error('Sesi Sitatan tidak valid. Keluar lalu masuk kembali.');
  }
  if (
    !payload
    || payload.purpose !== 'sitatan'
    || typeof payload.username !== 'string'
    || !payload.username
    || typeof payload.satker !== 'string'
    || !payload.satker
    || !Number.isFinite(payload.expiresAt)
    || Date.now() > payload.expiresAt
  ) {
    throw new Error('Sesi Sitatan kedaluwarsa. Keluar lalu masuk kembali.');
  }
  return payload;
}

function getSitatanSessionSecret_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const properties = PropertiesService.getScriptProperties();
    let secret = properties.getProperty(SITATAN_SESSION_SECRET_PROPERTY);
    if (!secret) {
      secret = `${Utilities.getUuid()}${Utilities.getUuid()}`;
      properties.setProperty(SITATAN_SESSION_SECRET_PROPERTY, secret);
    }
    return secret;
  } finally {
    lock.releaseLock();
  }
}

function getSitatanLoginRateLimitKey_(username) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    username.toLowerCase(),
  );
  return `SITATAN_LOGIN_${Utilities.base64EncodeWebSafe(digest)}`;
}

function recordSitatanLoginAttempt_(key) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const cache = CacheService.getScriptCache();
    const attempts = Number(cache.get(key) || 0);
    if (attempts >= SITATAN_LOGIN_LIMIT) {
      throw new Error('Terlalu banyak percobaan login. Coba kembali dalam 15 menit.');
    }
    cache.put(key, String(attempts + 1), SITATAN_LOGIN_WINDOW_SECONDS);
  } finally {
    lock.releaseLock();
  }
}

function constantTimeSitatanEqual_(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function normalizeSitatanArchiveSubcode_(value) {
  const subcode = value.trim();
  return /^\d{1,3}$/.test(subcode) ? subcode.padStart(3, '0') : subcode;
}

function getSitatanSequenceGroup_(letterType) {
  if (letterType === 'Surat Perintah/Surat Tugas') return letterType;
  if (letterType === 'Surat Keputusan' || letterType === 'Laporan') return letterType;
  return 'general';
}

function getSitatanSequenceTypes_(letterType) {
  return getSitatanSequenceGroup_(letterType) === 'general'
    ? SITATAN_GENERAL_SEQUENCE_TYPES
    : [letterType];
}

function validateSitatanValues_(values) {
  if (!Array.isArray(values) || values.length === 0 || !Array.isArray(values[0]) || values[0].length === 0) {
    throw new Error('Data perubahan Sitatan kosong atau tidak valid.');
  }
  const width = values[0].length;
  if (!values.every((row) => Array.isArray(row) && row.length === width)) {
    throw new Error('Jumlah kolom data Sitatan tidak konsisten.');
  }
  return values.map((row) => row.map((value) => value === null || value === undefined ? '' : value));
}

function parseSitatanRange_(range) {
  const raw = String(range || '').trim();
  if (!raw) throw new Error('Rentang spreadsheet Sitatan wajib diisi.');
  const bangIndex = raw.lastIndexOf('!');
  let sheetName;
  let cellPart;
  if (bangIndex === -1) {
    sheetName = raw;
    cellPart = '';
  } else {
    sheetName = raw.slice(0, bangIndex).trim();
    cellPart = raw.slice(bangIndex + 1).trim();
    if (
      (sheetName.startsWith("'") && sheetName.endsWith("'"))
      || (sheetName.startsWith('"') && sheetName.endsWith('"'))
    ) {
      sheetName = sheetName.slice(1, -1).replace(/''/g, "'");
    }
  }
  if (!sheetName || !/^[^!]+$/.test(sheetName)) {
    throw new Error('Nama tab pada rentang Sitatan tidak valid.');
  }
  if (!cellPart) return { sheetName };

  const parts = cellPart.split(':');
  if (parts.length > 2) throw new Error('Format rentang Sitatan tidak valid.');
  const start = parseSitatanCell_(parts[0]);
  const end = parseSitatanCell_(parts[1] || parts[0]);
  return {
    sheetName,
    startColumn: start.column,
    startRow: start.row,
    endColumn: end.column,
    endRow: end.row,
  };
}

function parseSitatanCell_(cell) {
  const match = String(cell || '').match(/^([A-Za-z]*)(\d*)$/);
  if (!match || (!match[1] && !match[2])) throw new Error('Format sel pada rentang Sitatan tidak valid.');
  let column = null;
  if (match[1]) {
    column = 0;
    for (let index = 0; index < match[1].length; index += 1) {
      column = column * 26 + match[1].toUpperCase().charCodeAt(index) - 64;
    }
  }
  const row = match[2] ? Number(match[2]) : null;
  if (row !== null && (!Number.isInteger(row) || row < 1)) {
    throw new Error('Nomor baris pada rentang Sitatan tidak valid.');
  }
  return { column, row };
}

function getSitatanWriteRange_(spreadsheetId, range, values) {
  const parsed = parseSitatanRange_(range);
  if (!parsed.startColumn || !parsed.startRow) {
    throw new Error('Rentang update Sitatan harus menyertakan kolom dan baris awal.');
  }
  const endColumn = parsed.endColumn || parsed.startColumn;
  const endRow = parsed.endRow || parsed.startRow;
  if (
    parsed.startColumn + values[0].length - 1 > endColumn
    || parsed.startRow + values.length - 1 > endRow
  ) {
    throw new Error('Data update Sitatan melewati rentang yang diizinkan.');
  }
  const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(parsed.sheetName);
  if (!sheet) throw new Error(`Tab "${parsed.sheetName}" tidak ditemukan.`);
  return sheet.getRange(parsed.startRow, parsed.startColumn, values.length, values[0].length);
}

function columnNumberToLetters_(columnNumber) {
  let result = '';
  let current = columnNumber;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    current = Math.floor((current - 1) / 26);
  }
  return result;
}

function formatSitatanSheetName_(sheetName) {
  return /^[A-Za-z0-9_]+$/.test(sheetName) ? sheetName : `'${sheetName.replace(/'/g, "''")}'`;
}
