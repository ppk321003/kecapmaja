const SENSUS_KBLI_SPREADSHEET_ID = '1hWGq4d762YKO2nD9j9I-Ohub7yJbSFMIA3y0H_WWgvM';
const SENSUS_KBLI_SHEET_NAME = 'Sheet1';
const SENSUS_KBLI_USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const SENSUS_KBLI_MASTER_CONFIG_SPREADSHEET_ID = '1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ';
const SENSUS_KBLI_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SENSUS_KBLI_LOGIN_LIMIT = 5;
const SENSUS_KBLI_LOGIN_WINDOW_SECONDS = 900;
const SENSUS_KBLI_SESSION_SECRET_PROPERTY = 'SENSUS_KBLI_SESSION_SECRET';
const SENSUS_KBLI_ALLOWED_SATKER = '3210';
const SENSUS_KBLI_VERIFIED_PREFIX = 'Terverifikasi - ';
const SENSUS_KBLI_FINAL_HEADERS = ['KBLI Final', 'Judul KBLI Final'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Bridge')
    .setTitle('Kalkulator KBLI')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function sensusKbliAuthenticate(request) {
  const username = String(request && request.username || '').trim();
  const password = String(request && request.password || '');
  if (!username || !password || username.length > 100 || password.length > 256) {
    throw new Error('Username atau password SIMAJA tidak valid.');
  }

  const rateLimitKey = getSensusKbliLoginRateLimitKey_(username);
  recordSensusKbliLoginAttempt_(rateLimitKey);
  const matchingUsers = findSensusKbliUsers_(username);
  if (matchingUsers.length !== 1 || String(matchingUsers[0][1] || '').trim() !== password) {
    throw new Error('Username atau password SIMAJA tidak valid.');
  }

  const user = authorizeSensusKbliUser_(matchingUsers[0]);
  CacheService.getScriptCache().remove(rateLimitKey);
  return { sessionToken: createSensusKbliSessionToken_(user.username) };
}

function sensusKbliRead(request) {
  requireSensusKbliUser_(request);
  const sheet = getSensusKbliSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return { headers: [], rows: [] };

  const values = sheet.getRange(1, 1, lastRow, 27).getDisplayValues();
  return {
    headers: values[0] || [],
    rows: values.slice(1).map((row, index) => ({
      rowNumber: index + 2,
      values: row,
    })),
  };
}

function sensusKbliUpdate(request) {
  const user = requireSensusKbliUser_(request);
  const rowNumber = Number(request && request.rowNumber);
  const finalKbliCode = String(request && request.finalKbliCode || '').trim();
  const finalKbliTitle = String(request && request.finalKbliTitle || '').trim();
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris sheet tidak valid.');
  }
  if (!finalKbliCode || finalKbliCode.length > 100 || !finalKbliTitle || finalKbliTitle.length > 500) {
    throw new Error('Kode dan judul KBLI final wajib diisi dengan panjang yang valid.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSensusKbliSheet_();
    if (rowNumber > sheet.getLastRow()) {
      throw new Error('Baris sheet sudah tidak tersedia. Muat ulang data.');
    }

    const currentStatus = String(sheet.getRange(rowNumber, 25).getDisplayValue() || '').trim();
    if (currentStatus.toLowerCase().indexOf(SENSUS_KBLI_VERIFIED_PREFIX.toLowerCase()) === 0) {
      throw new Error('Data ini sudah diverifikasi. Muat ulang daftar terbaru.');
    }

    const status = `${SENSUS_KBLI_VERIFIED_PREFIX}${user.username}`;
    sheet.getRange(rowNumber, 25, 1, 3).setValues([[
      status,
      finalKbliCode,
      finalKbliTitle,
    ]]);
    SpreadsheetApp.flush();
    return { rowNumber, status, finalKbliCode, finalKbliTitle };
  } finally {
    lock.releaseLock();
  }
}

function sensusKbliUpdateHeaders(request) {
  requireSensusKbliUser_(request);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSensusKbliSheet_();
    sheet.getRange(1, 26, 1, 2).setValues([SENSUS_KBLI_FINAL_HEADERS]);
    SpreadsheetApp.flush();
    return { headers: SENSUS_KBLI_FINAL_HEADERS };
  } finally {
    lock.releaseLock();
  }
}

function sensusKbliReadMasterOrganik(request) {
  const user = requireSensusKbliUser_(request);
  const configSpreadsheet = SpreadsheetApp.openById(SENSUS_KBLI_MASTER_CONFIG_SPREADSHEET_ID);
  const configSheet = configSpreadsheet.getSheetByName('satker_config')
    || configSpreadsheet.getSheetByName('Sheet1');
  if (!configSheet) throw new Error('Sheet konfigurasi Satker tidak ditemukan.');

  const configLastRow = configSheet.getLastRow();
  if (configLastRow < 2) throw new Error('Konfigurasi Satker belum tersedia.');
  const configRows = configSheet.getRange(1, 1, configLastRow, 7).getDisplayValues();
  const satkerConfig = configRows.slice(1).find(
    (row) => String(row[0] || '').trim() === user.satker,
  );
  const masterOrganikSheetId = String(satkerConfig && satkerConfig[6] || '').trim();
  if (!masterOrganikSheetId) {
    throw new Error(`Sheet Master Organik Satker ${user.satker} belum dikonfigurasi.`);
  }

  const masterSpreadsheet = SpreadsheetApp.openById(masterOrganikSheetId);
  const masterSheet = masterSpreadsheet.getSheetByName('MASTER.ORGANIK');
  if (!masterSheet) throw new Error('Tab MASTER.ORGANIK tidak ditemukan.');
  const lastRow = masterSheet.getLastRow();
  if (lastRow < 1) throw new Error('Sheet MASTER.ORGANIK belum berisi header.');

  const nameValues = masterSheet.getRange(1, 4, lastRow, 1).getDisplayValues();
  const emailValues = masterSheet.getRange(1, 23, lastRow, 1).getDisplayValues();
  if (String(nameValues[0] && nameValues[0][0] || '').trim().toLowerCase() !== 'nama') {
    throw new Error('Header Nama tidak ditemukan pada kolom D Master Organik.');
  }
  if (String(emailValues[0] && emailValues[0][0] || '').trim().toLowerCase() !== 'email') {
    throw new Error('Header Email tidak ditemukan pada kolom W Master Organik.');
  }

  const candidates = new Map();
  emailValues.slice(1).forEach((row, index) => {
    const email = String(row[0] || '').trim().toLowerCase();
    const separator = email.indexOf('@');
    const username = separator > 0 ? email.slice(0, separator) : '';
    const name = String(nameValues[index + 1] && nameValues[index + 1][0] || '').trim();
    if (!username || !name) return;
    const names = candidates.get(username) || new Map();
    names.set(name.toLowerCase(), name);
    candidates.set(username, names);
  });

  return {
    entries: Array.from(candidates.entries())
      .filter((entry) => entry[1].size === 1)
      .map((entry) => ({
        username: entry[0],
        name: Array.from(entry[1].values())[0],
      })),
  };
}

function getSensusKbliSheet_() {
  const sheet = SpreadsheetApp.openById(SENSUS_KBLI_SPREADSHEET_ID)
    .getSheetByName(SENSUS_KBLI_SHEET_NAME);
  if (!sheet) throw new Error('Sheet Kalkulator KBLI tidak ditemukan.');
  return sheet;
}

function findSensusKbliUsers_(username) {
  const usersSheet = SpreadsheetApp.openById(SENSUS_KBLI_USERS_SPREADSHEET_ID)
    .getSheetByName('user');
  if (!usersSheet) throw new Error('Sheet user tidak ditemukan.');
  const lastRow = usersSheet.getLastRow();
  if (lastRow < 2) throw new Error('Daftar pengguna belum dikonfigurasi.');

  return usersSheet.getRange(2, 1, lastRow - 1, 8).getDisplayValues()
    .filter((row) => String(row[0] || '').trim().toLowerCase() === username.toLowerCase());
}

function authorizeSensusKbliUser_(row) {
  const username = String(row[0] || '').trim();
  const satker = String(row[5] || '').trim();
  if (satker !== SENSUS_KBLI_ALLOWED_SATKER) {
    throw new Error('Kalkulator KBLI hanya tersedia untuk Satker 3210.');
  }
  return { username, satker };
}

function requireSensusKbliUser_(request) {
  const tokenUsername = verifySensusKbliSessionToken_(
    String(request && request.sessionToken || ''),
  );
  const matchingUsers = findSensusKbliUsers_(tokenUsername);
  if (matchingUsers.length !== 1) {
    throw new Error('Pengguna sesi tidak lagi tersedia. Silakan masuk kembali.');
  }
  return authorizeSensusKbliUser_(matchingUsers[0]);
}

function getSensusKbliLoginRateLimitKey_(username) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    username.toLowerCase(),
  );
  return `SENSUS_KBLI_LOGIN_${Utilities.base64EncodeWebSafe(digest)}`;
}

function recordSensusKbliLoginAttempt_(key) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const cache = CacheService.getScriptCache();
    const attempts = Number(cache.get(key) || 0);
    if (attempts >= SENSUS_KBLI_LOGIN_LIMIT) {
      throw new Error('Terlalu banyak percobaan login. Coba kembali dalam 15 menit.');
    }
    cache.put(key, String(attempts + 1), SENSUS_KBLI_LOGIN_WINDOW_SECONDS);
  } finally {
    lock.releaseLock();
  }
}

function createSensusKbliSessionToken_(username) {
  const payload = Utilities.base64EncodeWebSafe(JSON.stringify({
    username,
    expiresAt: Date.now() + SENSUS_KBLI_SESSION_TTL_MS,
  }));
  const signature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(payload, getSensusKbliSessionSecret_()),
  );
  return `${payload}.${signature}`;
}

function verifySensusKbliSessionToken_(token) {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Sesi Kalkulator KBLI tidak valid. Silakan masuk kembali.');
  }

  const expectedSignature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(parts[0], getSensusKbliSessionSecret_()),
  );
  if (!constantTimeSensusKbliEqual_(parts[1], expectedSignature)) {
    throw new Error('Sesi Kalkulator KBLI tidak valid. Silakan masuk kembali.');
  }

  let payload;
  try {
    payload = JSON.parse(
      Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString(),
    );
  } catch {
    throw new Error('Sesi Kalkulator KBLI tidak valid. Silakan masuk kembali.');
  }

  if (
    !payload
    || typeof payload.username !== 'string'
    || !payload.username
    || !Number.isFinite(payload.expiresAt)
    || Date.now() > payload.expiresAt
  ) {
    throw new Error('Sesi Kalkulator KBLI kedaluwarsa. Silakan masuk kembali.');
  }
  return payload.username;
}

function constantTimeSensusKbliEqual_(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function getSensusKbliSessionSecret_() {
  const properties = PropertiesService.getScriptProperties();
  let secret = properties.getProperty(SENSUS_KBLI_SESSION_SECRET_PROPERTY);
  if (!secret) {
    secret = `${Utilities.getUuid()}${Utilities.getUuid()}`;
    properties.setProperty(SENSUS_KBLI_SESSION_SECRET_PROPERTY, secret);
  }
  return secret;
}
