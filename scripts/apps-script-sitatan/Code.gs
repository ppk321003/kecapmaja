const SITATAN_USERS_SPREADSHEET_ID = '1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938';
const SITATAN_MASTER_CONFIG_SPREADSHEET_ID = '1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ';
const SITATAN_SK_SPREADSHEET_FALLBACK_ID = '11gtkh70Qg1ggvDNl1uXtjlh051eJ3KLe4YkCODr6TPo';
const SITATAN_SK_MASTER_SPREADSHEET_ID = '1G9E1CxP_ohSgc7mRl0GY_xPmvKGxylQh3asKM4aWwL8';
const BAPP_BAST_BAP_SPREADSHEET_ID = '1eIXs4Y7X9rMf_3dngJCkVrcWIvnWDI_fazXX_i85F7o';
const BAPP_BAST_BAP_SHEET_NAME = 'Sheet1';
const EDOCUMENT_MASTER_ORGANIK_SPREADSHEET_ID = '1Sj1r_LrYmiUi9ABtjABHGC2bp5GqhVXcjBD9mGCvvtM';
const BAPP_BAST_BAP_NUMBER_COLUMNS = { BAPP: 4, BAST: 6, BAP: 8 };
const SITATAN_PULSA_CONFIG_COLUMN = 27;
const EDOCUMENT_CONFIG_COLUMNS = {
  entrikegiatan: 4,
  daftarhadir: 8,
  dokpengadaan: 9,
  kak: 10,
  kuiperjadin: 11,
  kuitranport: 12,
  lembur: 13,
  spjhonor: 14,
  sk: 15,
  super: 16,
  tandaterima: 17,
  spjtranslok: 18,
  uh: 19,
  generatespj: 22,
  siapmeeting: 33,
};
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

function testKarierkuPakGeneratorConnection() {
  const properties = PropertiesService.getScriptProperties();
  const generatorUrl = String(properties.getProperty('KARIERKU_PAK_GENERATOR_URL') || '').trim();
  const generatorToken = String(properties.getProperty('KARIERKU_PAK_GENERATOR_TOKEN') || '').trim();
  if (!generatorUrl || !generatorToken) {
    throw new Error('Properti generator PAK belum dikonfigurasi.');
  }
  const response = UrlFetchApp.fetch(generatorUrl, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      token: generatorToken,
      action: 'generate-monthly-pak',
      record: { Key: '__CONNECTION_TEST__' },
    }),
    muteHttpExceptions: true,
  });
  return {
    status: response.getResponseCode(),
    body: response.getContentText(),
  };
}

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
  if (
    operation === 'karierku-authenticate'
    || operation === 'karierku-pak-monthly'
    || operation === 'karierku-pak-legacy-read'
  ) {
    return karierkuInvoke(request);
  }
  if (operation === 'sitatan-authenticate') return authenticateSitatan_(request);

  const user = requireSitatanUser_(String(request.sessionToken || ''));
  if (operation === 'bapp-bast-bap-download-template') return downloadBappBastBapTemplate_(request, user);
  if (operation === 'bapp-bast-bap-reserve-number') return reserveBappBastBapNumber_(request, user);
  if (operation === 'siap-meeting') return invokeSiapMeeting_(request, user);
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
  if (
    !config.sitatanSpreadsheetId
    && (!config.pulsaSpreadsheetId || !config.pulsaConfigHeaderValid)
  ) {
    throw new Error('Satker belum memiliki spreadsheet Sitatan atau Pulsa pada konfigurasi.');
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

  const blob = exportWordTemplateBlob_(DriveApp.getFileById(templateId), letterType);
  return {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

function exportWordTemplateBlob_(file, templateLabel) {
  const docxMimeType = MimeType.MICROSOFT_WORD;
  const fileMimeType = file.getMimeType();
  let blob;

  if (fileMimeType === MimeType.GOOGLE_DOCS) {
    const exportUrl = 'https://www.googleapis.com/drive/v3/files/'
      + encodeURIComponent(file.getId())
      + '/export?mimeType='
      + encodeURIComponent(docxMimeType);
    const response = UrlFetchApp.fetch(exportUrl, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true,
    });
    if (response.getResponseCode() !== 200) {
      throw new Error(
        'Gagal mengekspor template ' + templateLabel + ' (HTTP ' + response.getResponseCode() + '): '
        + response.getContentText().slice(0, 200),
      );
    }
    blob = response.getBlob();
  } else if (fileMimeType === docxMimeType) {
    blob = file.getBlob();
  } else {
    blob = file.getAs(docxMimeType);
  }

  const contentType = String(blob.getContentType() || '').split(';')[0].trim();
  if (contentType !== docxMimeType) {
    throw new Error('Template ' + templateLabel + ' harus berupa Google Docs atau file Word (.docx).');
  }
  return blob;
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
  if (module === 'pulsa') {
    if (
      accessType !== 'read'
      || !config.pulsaSpreadsheetId
      || !config.pulsaConfigHeaderValid
      || spreadsheetId !== config.pulsaSpreadsheetId
    ) {
      throw new Error('Spreadsheet pulsa tidak diizinkan untuk sesi Satker ini.');
    }
    return { config, isSitatanSheet: false, isSKSheet: false, isSKMasterSheet: false };
  }
  const isEDocumentMasterRead = module === 'edokumen-master'
    && accessType === 'read'
    && (
      spreadsheetId === SITATAN_SK_MASTER_SPREADSHEET_ID
      || spreadsheetId === EDOCUMENT_MASTER_ORGANIK_SPREADSHEET_ID
    );
  const isBappSheet = module === 'bapp'
    && user.satker === '3210'
    && spreadsheetId === BAPP_BAST_BAP_SPREADSHEET_ID;
  const configuredEDocumentId = config.edocumentSpreadsheetIds
    ? config.edocumentSpreadsheetIds[module]
    : '';
  const isEDocumentSheet = Boolean(configuredEDocumentId) && spreadsheetId === configuredEDocumentId;
  const isConfiguredEDocumentId = config.edocumentSpreadsheetIds
    && Object.keys(config.edocumentSpreadsheetIds).some((key) =>
      config.edocumentSpreadsheetIds[key] && config.edocumentSpreadsheetIds[key] === spreadsheetId,
    );

  if (isEDocumentMasterRead) {
    return { config, isSitatanSheet: false, isSKSheet: false, isSKMasterSheet: false };
  }

  if (isBappSheet || (isEDocumentSheet && module !== 'siapmeeting')) {
    if (!spreadsheetId || (accessType === 'write' && module === 'siapmeeting')) {
      throw new Error('Spreadsheet e-dokumen tidak diizinkan untuk sesi ini.');
    }
    return { config, isSitatanSheet: false, isSKSheet: false, isSKMasterSheet: false };
  }

  if (isConfiguredEDocumentId && !module && accessType === 'read') {
    return { config, isSitatanSheet: false, isSKSheet: false, isSKMasterSheet: false };
  }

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
      const cachedConfig = JSON.parse(cached);
      if (
        Object.prototype.hasOwnProperty.call(cachedConfig, 'pulsaSpreadsheetId')
        && Object.prototype.hasOwnProperty.call(cachedConfig, 'pulsaConfigHeaderValid')
      ) {
        return cachedConfig;
      }
      cache.remove(cacheKey);
    } catch (error) {
      cache.remove(cacheKey);
    }
  }

  const configSheet = SpreadsheetApp.openById(SITATAN_MASTER_CONFIG_SPREADSHEET_ID)
    .getSheetByName('satker_config');
  if (!configSheet) throw new Error('Sheet konfigurasi Satker tidak ditemukan.');
  const lastRow = configSheet.getLastRow();
  if (lastRow < 2) throw new Error('Konfigurasi Satker belum tersedia.');
  const rows = configSheet.getRange(1, 1, lastRow, 34).getDisplayValues();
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
    pulsaSpreadsheetId: extractSpreadsheetId_(row[SITATAN_PULSA_CONFIG_COLUMN]),
    pulsaConfigHeaderValid:
      String(rows[0][SITATAN_PULSA_CONFIG_COLUMN] || '').trim().toLowerCase() === 'pulsa_id',
    skSpreadsheetId: extractSpreadsheetId_(row[15])
      || (satker === '3210' ? SITATAN_SK_SPREADSHEET_FALLBACK_ID : ''),
    configRowNumber: rows.findIndex((configRow) => configRow === row) + 1,
    edocumentSpreadsheetIds: Object.keys(EDOCUMENT_CONFIG_COLUMNS).reduce((ids, module) => {
      ids[module] = extractSpreadsheetId_(row[EDOCUMENT_CONFIG_COLUMNS[module]]);
      return ids;
    }, {}),
  };
  if (satker === '3210') {
    Object.assign(config.edocumentSpreadsheetIds, {
      entrikegiatan: config.edocumentSpreadsheetIds.entrikegiatan || '1ShNjmKUkkg00aAc2yNduv4kAJ8OO58lb2UfaBX8P_BA',
      daftarhadir: config.edocumentSpreadsheetIds.daftarhadir || '11a8c8cBJrgqS4ZKKvClvq_6DYsFI8R22Aka1NTxYkF0',
      dokpengadaan: config.edocumentSpreadsheetIds.dokpengadaan || '1Paf4pvIXyJnCGcl21XunXIGdSafhN-0Apz9aE3bOXhg',
      kak: config.edocumentSpreadsheetIds.kak || '1B2EBK1JY92us3IycEJNxDla3gxJu_GjeQsz_ef8YJdc',
      kuiperjadin: config.edocumentSpreadsheetIds.kuiperjadin || '10Rc_YT8xv_gOnuuRWAQyVEkxfgTOWiTH5lQt3guNAa0',
      kuitranport: config.edocumentSpreadsheetIds.kuitranport || '1K0tEfeN45iwyq8yOqaCyZc1p3CLnAotQ6Iuu5NFilkI',
      lembur: config.edocumentSpreadsheetIds.lembur || '1gOIlK84nhv9Hwy_3HGyR7JwD-CXEZ-iXaM5imTgtT3o',
      spjhonor: config.edocumentSpreadsheetIds.spjhonor || '1rsHaC6FPCJd-VHWmV3AGGJTxDSB03xOw8jqFqzBtHXM',
      sk: config.edocumentSpreadsheetIds.sk || SITATAN_SK_SPREADSHEET_FALLBACK_ID,
      super: config.edocumentSpreadsheetIds.super || '1rGIK4xt2CiKyfuJaZe0rhyz57j_8iFDlzwRBbXnW4xo',
      tandaterima: config.edocumentSpreadsheetIds.tandaterima || '1TbViG1lxButPEZ9rgU0aWBXWYN_8fyj3DRUqDyXawx8',
      spjtranslok: config.edocumentSpreadsheetIds.spjtranslok || '1n6b-fTij3TPpCIQRRbcqRO-CpgvpCIavvDM7Xn3Q5vc',
      uh: config.edocumentSpreadsheetIds.uh || '1-cJGkEqcBDzQ1n8RgdxByEHRk3ZG9Iax8YDhwi3kPIg',
    });
  }
  cache.put(cacheKey, JSON.stringify(config), 60);
  return config;
}

function reserveBappBastBapNumber_(request, user) {
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  const documentType = String(request.documentType || '').trim();
  const year = Number(request.year);
  const column = BAPP_BAST_BAP_NUMBER_COLUMNS[documentType];
  if (
    user.satker !== '3210'
    || spreadsheetId !== BAPP_BAST_BAP_SPREADSHEET_ID
    || !column
    || !Number.isInteger(year)
    || year < 1900
    || year > 9999
  ) {
    throw new Error('Permintaan nomor BAPP/BAST/BAP tidak valid.');
  }

  authorizeSitatanSpreadsheet_(spreadsheetId, 'bapp', user, 'write');
  const propertyKey = `BAPP_SEQUENCE_${documentType}_${year}`;
  const properties = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(BAPP_BAST_BAP_SHEET_NAME);
    if (!sheet) throw new Error(`Tab "${BAPP_BAST_BAP_SHEET_NAME}" tidak ditemukan.`);
    const lastRow = sheet.getLastRow();
    const values = lastRow > 1
      ? sheet.getRange(2, column, lastRow - 1, 1).getDisplayValues()
      : [];
    const pattern = new RegExp(`^(\\d+)/${documentType}/3210/${year}$`);
    const sheetMaximum = values.reduce((maximum, row) => {
      const match = String(row[0] || '').trim().match(pattern);
      return match ? Math.max(maximum, Number.parseInt(match[1], 10)) : maximum;
    }, 0);
    const previousMaximum = Number(properties.getProperty(propertyKey) || 0);
    const serial = Math.max(sheetMaximum, previousMaximum) + 1;
    properties.setProperty(propertyKey, String(serial));
    return { serial };
  } finally {
    lock.releaseLock();
  }
}

function downloadBappBastBapTemplate_(request, user) {
  const spreadsheetId = String(request.spreadsheetId || '').trim();
  authorizeSitatanSpreadsheet_(spreadsheetId, 'bapp', user, 'read');
  if (spreadsheetId !== BAPP_BAST_BAP_SPREADSHEET_ID || user.satker !== '3210') {
    throw new Error('Permintaan template BAPP/BAST/BAP tidak valid.');
  }
  const templateId = '1_WQ9IDEtfKnV8saQTmeB6NSn2fEp-NJWWzxlGbBU-no';
  const file = DriveApp.getFileById(templateId);
  const blob = exportWordTemplateBlob_(file, 'BAPP/BAST/BAP');
  const bytes = blob.getBytes();
  if (!bytes.length || bytes.length > 2000000) {
    throw new Error('Template BAPP/BAST/BAP kosong atau melewati batas ukuran.');
  }
  return {
    base64: Utilities.base64Encode(bytes),
    contentType: MimeType.MICROSOFT_WORD,
    name: file.getName(),
  };
}

function invokeSiapMeeting_(request, user) {
  const action = String(request.action || '').trim();
  const properties = PropertiesService.getScriptProperties();
  const url = String(properties.getProperty('SIAP_MEETING_APPS_SCRIPT_URL') || '').trim();
  const token = String(properties.getProperty('SIAP_MEETING_GAS_TOKEN') || '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url) || !token) {
    throw new Error('Integrasi Apps Script Siap Meeting belum dikonfigurasi.');
  }

  const config = getSitatanConfig_(user.satker);
  const requestedSheetId = String(request.spreadsheetId || '').trim();
  if (action !== 'ensure-database' && (
    !config.edocumentSpreadsheetIds.siapmeeting
    || requestedSheetId !== config.edocumentSpreadsheetIds.siapmeeting
  )) {
    throw new Error('Spreadsheet Siap Meeting tidak diizinkan untuk Satker ini.');
  }

  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      token,
      action,
      satker: user.satker,
      databaseSheetId: requestedSheetId,
      payload: request.payload || {},
    }),
    muteHttpExceptions: true,
  });
  const responseText = response.getContentText();
  let result;
  try {
    result = JSON.parse(responseText);
  } catch (error) {
    throw new Error('Apps Script Siap Meeting mengembalikan respons yang tidak valid.');
  }
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300 || !result || result.error) {
    throw new Error(result && result.error
      ? String(result.error)
      : 'Apps Script Siap Meeting gagal memproses permintaan.');
  }

  if (action === 'ensure-database') {
    const spreadsheetId = String(result.spreadsheetId || '').trim();
    if (!spreadsheetId || !config.configRowNumber) {
      throw new Error('ID spreadsheet Siap Meeting tidak dapat disimpan ke konfigurasi Satker.');
    }
    const configSheet = SpreadsheetApp.openById(SITATAN_MASTER_CONFIG_SPREADSHEET_ID)
      .getSheetByName('satker_config');
    if (!configSheet) throw new Error('Sheet konfigurasi Satker tidak ditemukan.');
    configSheet.getRange(config.configRowNumber, 34).setValue(spreadsheetId);
    CacheService.getScriptCache().remove(`SITATAN_CONFIG_${user.satker}`);
  }
  return result;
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
  if (
    !config.sitatanSpreadsheetId
    && (!config.pulsaSpreadsheetId || !config.pulsaConfigHeaderValid)
  ) {
    throw new Error('Satker belum memiliki spreadsheet Sitatan atau Pulsa pada konfigurasi.');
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

const KARIERKU_PAK_SPREADSHEET_ID = '16bW5Jj-WWQ9hOhhHX96B1a9SSawGJvfgn3SCosWMD80';

const KARIERKU_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const KARIERKU_SESSION_SECRET_PROPERTY = 'KARIERKU_SESSION_SECRET';
const KARIERKU_SESSION_PREFIX = 'karierku1';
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

function karierkuInvoke(request) {
  if (!request || typeof request !== 'object') throw new Error('Permintaan KarierKu tidak valid.');
  const operation = String(request.operation || '');
  if (operation === 'karierku-authenticate') return authenticateKarierku_(request);
  const user = requireKarierkuUser_(String(request.sessionToken || ''));
  if (operation === 'karierku-pak-monthly') return handleKarierkuPakMonthly_(request, user);
  if (operation === 'karierku-pak-legacy-read') return readKarierkuLegacyPak_(request, user);
  throw new Error('Operasi KarierKu tidak dikenal.');
}

function authenticateKarierku_(request) {
  const username = String(request.username || '').trim().toLowerCase();
  const password = String(request.password || '');
  const satker = String(request.satker || '').trim();
  if (!username || !password || !satker) throw new Error('Username, password, dan Satker wajib diisi.');
  const matchingUsers = findSitatanUsers_(username);
  const userRow = matchingUsers.find((row) =>
    String(row[1] || '').trim() === password
    && String(row[5] || '').trim() === satker,
  );
  if (!userRow) throw new Error('Akun tidak berwenang menggunakan KarierKu untuk Satker ini.');
  const user = { username: String(userRow[0] || '').trim(), role: String(userRow[2] || '').trim(), satker };
  return { sessionToken: createKarierkuSessionToken_(user) };
}

function createKarierkuSessionToken_(user) {
  const payload = Utilities.base64EncodeWebSafe(JSON.stringify({
    purpose: 'karierku',
    username: user.username,
    role: user.role,
    satker: user.satker,
    expiresAt: Date.now() + KARIERKU_SESSION_TTL_MS,
  })).replace(/=+$/, '');
  const signature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(payload, getKarierkuSessionSecret_()),
  ).replace(/=+$/, '');
  return `${KARIERKU_SESSION_PREFIX}.${payload}.${signature}`;
}

function getKarierkuSessionSecret_() {
  const properties = PropertiesService.getScriptProperties();
  let secret = properties.getProperty(KARIERKU_SESSION_SECRET_PROPERTY);
  if (!secret) {
    secret = Utilities.base64EncodeWebSafe(Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      `${Date.now()}-${Math.random()}-karierku`,
    ));
    properties.setProperty(KARIERKU_SESSION_SECRET_PROPERTY, secret);
  }
  return secret;
}

function verifyKarierkuSessionToken_(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== KARIERKU_SESSION_PREFIX) {
    throw new Error('Sesi KarierKu tidak valid. Keluar lalu masuk kembali.');
  }
  const signature = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(parts[1], getKarierkuSessionSecret_()),
  ).replace(/=+$/, '');
  if (parts[2] !== signature) throw new Error('Sesi KarierKu tidak valid. Keluar lalu masuk kembali.');
  let payload;
  try {
    payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString('UTF-8'));
  } catch (error) {
    throw new Error('Sesi KarierKu tidak valid. Keluar lalu masuk kembali.');
  }
  if (payload.purpose !== 'karierku' || !payload.username || !payload.satker || Date.now() > payload.expiresAt) {
    throw new Error('Sesi KarierKu kedaluwarsa. Keluar lalu masuk kembali.');
  }
  return payload;
}

function requireKarierkuUser_(token) {
  const session = verifyKarierkuSessionToken_(token);
  const matchingUsers = findSitatanUsers_(session.username);
  const userRow = matchingUsers.find((row) => String(row[5] || '').trim() === session.satker);
  if (!userRow) throw new Error('Pengguna sesi tidak lagi terdaftar untuk Satker ini.');
  return {
    username: String(userRow[0] || '').trim(),
    role: String(userRow[2] || '').trim(),
    satker: session.satker,
  };
}

function getMasterOrganikIdForSatker_(satker) {
  const sheet = SpreadsheetApp.openById(SITATAN_MASTER_CONFIG_SPREADSHEET_ID).getSheetByName('satker_config');
  if (!sheet) throw new Error('Sheet konfigurasi Satker tidak ditemukan.');
  const rows = sheet.getRange(1, 1, sheet.getLastRow(), 33).getDisplayValues();
  const row = rows.slice(1).find((item) => String(item[0] || '').trim() === satker);
  if (!row) throw new Error('Konfigurasi Master Organik Satker tidak ditemukan.');
  return extractSpreadsheetId_(String(row[6] || '').trim());
}

function parseKarierkuNumber_(value) {
  const text = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.');
  const number = Number(text);
  return Number.isFinite(number) ? number : 0;
}

function parseKarierkuNumberStrict_(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function parseKarierkuDate_(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30 + Math.floor(value)));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), iso:
      `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}` };
  }
  const text = String(value ?? '').trim();
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const numeric = text.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
  let year; let month; let day;
  if (iso) {
    year = Number(iso[1]); month = Number(iso[2]); day = Number(iso[3]);
  } else if (numeric) {
    day = Number(numeric[1]); month = Number(numeric[2]); year = Number(numeric[3]);
  } else {
    const named = text.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
    const months = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 };
    if (!named || !months[named[2]]) return null;
    day = Number(named[1]); month = months[named[2]]; year = Number(named[3]);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  return { year, month, day, iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
}

function firstPakMonthAfterMasterDate_(date) {
  let year = date.year;
  let month = date.day <= 2 ? date.month : date.month + 1;
  if (month > 12) { month = 1; year += 1; }
  return { year, month };
}

function roundPakNumber_(value) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function ensurePakHistorySheet_() {
  const spreadsheet = SpreadsheetApp.openById(KARIERKU_PAK_SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName(KARIERKU_PAK_HISTORY_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(KARIERKU_PAK_HISTORY_SHEET);
  }
  const currentHeaders = sheet.getRange(1, 1, 1, Math.max(sheet.getMaxColumns(), KARIERKU_PAK_HISTORY_HEADERS.length))
    .getDisplayValues()[0]
    .slice(0, KARIERKU_PAK_HISTORY_HEADERS.length);
  if (currentHeaders.every((value) => !value)) {
    sheet.getRange(1, 1, 1, KARIERKU_PAK_HISTORY_HEADERS.length).setValues([KARIERKU_PAK_HISTORY_HEADERS]);
    return;
  }
  if (KARIERKU_PAK_HISTORY_HEADERS.some((header, index) => String(currentHeaders[index] || '').trim() !== header)) {
    throw new Error(`Header tab ${KARIERKU_PAK_HISTORY_SHEET} tidak sesuai dengan skema KarierKu PAK Bulanan.`);
  }
}

function readPakHistoryRecords_() {
  ensurePakHistorySheet_();
  const sheet = SpreadsheetApp.openById(KARIERKU_PAK_SPREADSHEET_ID).getSheetByName(KARIERKU_PAK_HISTORY_SHEET);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, KARIERKU_PAK_HISTORY_HEADERS.length).getDisplayValues();
  return values.map((row, index) => {
    const record = { rowIndex: index + 2 };
    KARIERKU_PAK_HISTORY_HEADERS.forEach((header, columnIndex) => { record[header] = row[columnIndex] ?? ''; });
    return record;
  });
}

function writePakHistoryRecord_(record, rowIndex) {
  ensurePakHistorySheet_();
  const sheet = SpreadsheetApp.openById(KARIERKU_PAK_SPREADSHEET_ID).getSheetByName(KARIERKU_PAK_HISTORY_SHEET);
  const row = KARIERKU_PAK_HISTORY_HEADERS.map((header) => record[header] ?? '');
  if (rowIndex) {
    sheet.getRange(rowIndex, 1, 1, KARIERKU_PAK_HISTORY_HEADERS.length).setValues([row]);
    return rowIndex;
  }
  sheet.appendRow(row);
  return sheet.getLastRow();
}

function getKarierkuCoefficient_(job, category, grade) {
  if (category === 'Reguler') return 0;
  const normalizedJob = String(job || '').toLowerCase();
  const coefficients = [
    ['ahli pertama', 12.5], ['ahli muda', 25], ['ahli madya', 37.5], ['ahli utama', 50],
    ['terampil', 5], ['mahir', 12.5], ['penyelia', 25], ['fungsional umum', 5],
  ];
  for (const item of coefficients) if (normalizedJob.includes(item[0])) return item[1];
  const normalizedGrade = String(grade || '').toLowerCase();
  if (category === 'Keahlian') {
    if (normalizedGrade.includes('iv/c') || normalizedGrade.includes('iv/d')) return 50;
    if (normalizedGrade.includes('iv/a') || normalizedGrade.includes('iv/b')) return 37.5;
    if (normalizedGrade.includes('iii/c') || normalizedGrade.includes('iii/d')) return 25;
  } else if (category === 'Keterampilan') {
    if (normalizedGrade.includes('iii/c') || normalizedGrade.includes('iii/d')) return 25;
    if (normalizedGrade.includes('ii/')) return 5;
  }
  return 12.5;
}

function getKarierkuKebutuhanPangkat_(golongan, kategori, jabatan) {
  if (kategori === 'Reguler') return 0;
  const requirements = kategori === 'Keahlian'
    ? { 'III/a': 50, 'III/b': 50, 'III/c': 100, 'III/d': 100, 'IV/a': 150, 'IV/b': 150, 'IV/c': 150, 'IV/d': 200 }
    : { 'II/a': 15, 'II/b': 20, 'II/c': 20, 'II/d': 20, 'III/a': 50, 'III/b': 50, 'III/c': 100 };
  return requirements[golongan] || 0;
}

function getKarierkuKebutuhanJabatan_(jabatan, kategori, golongan) {
  if (kategori === 'Reguler') return 0;
  const job = String(jabatan || '').toLowerCase();
  if (kategori === 'Keahlian') {
    if (job.includes('ahli pertama')) return 100;
    if (job.includes('ahli muda')) return 200;
    if (job.includes('ahli madya')) return 450;
    return 0;
  }
  if (job.includes('terampil')) return 60;
  if (job.includes('mahir')) return 100;
  if (job.includes('penyelia')) return 0;
  return 0;
}

function getKarierkuPakAnalysis_(category, job, grade, predikat, currentAk, total, kebutuhanPangkat, kebutuhanJabatan, estimasiBulan) {
  if (category === 'Reguler') {
    return { statusKenaikan: 'Reguler', jenisKenaikan: 'Reguler', rekomendasi: 'Kenaikan berdasarkan masa kerja', pertimbanganKhusus: 'Kategori Reguler' };
  }
  let statusKenaikan = 'Butuh Waktu';
  let jenisKenaikan = 'Reguler';
  let rekomendasi = 'Pertahankan kinerja saat ini';
  if (total >= kebutuhanPangkat && kebutuhanPangkat > 0) {
    statusKenaikan = 'Bisa Usul Pangkat'; jenisKenaikan = 'Pangkat'; rekomendasi = 'Segera usulkan kenaikan pangkat';
  } else if (total >= kebutuhanJabatan && kebutuhanJabatan > 0) {
    statusKenaikan = 'Bisa Usul Jenjang'; jenisKenaikan = 'Jenjang'; rekomendasi = 'Segera usulkan kenaikan jenjang jabatan';
  } else if (estimasiBulan <= 6) {
    statusKenaikan = 'Estimasi 6 Bulan'; rekomendasi = 'Tingkatkan kinerja untuk mempercepat kenaikan';
  } else if (estimasiBulan <= 12) {
    statusKenaikan = 'Estimasi 1 Tahun'; rekomendasi = 'Tingkatkan kinerja untuk mempercepat kenaikan';
  }
  const pertimbanganKhusus = predikat === 'Sangat Baik'
    ? 'Predikat sangat baik - berpeluang mendapatkan penilaian istimewa'
    : predikat === 'Kurang'
      ? 'Perlu peningkatan kinerja signifikan'
      : `AK diperoleh periode ini: ${currentAk}, Total kumulatif: ${total}`;
  return { statusKenaikan, jenisKenaikan, rekomendasi, pertimbanganKhusus };
}

function readHeaderValues_(sheet) {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn < 1) return [];
  return sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0].map((value) => String(value || '').trim());
}

function headerIndex_(headers, names) {
  for (const name of names) {
    const index = headers.findIndex((header) => String(header || '').trim().toLowerCase() === String(name).trim().toLowerCase());
    if (index >= 0) return index;
  }
  return -1;
}

function handleKarierkuPakMonthly_(request, user) {
  if (String(request.spreadsheetId || '').trim() !== KARIERKU_PAK_SPREADSHEET_ID) {
    throw new Error('Spreadsheet PAK KarierKu tidak valid.');
  }
  const nip = String(request.nip || '').trim();
  if (!nip) throw new Error('NIP karyawan wajib diisi.');
  const masterId = getMasterOrganikIdForSatker_(user.satker);
  if (!masterId) throw new Error('Satker pengguna belum memiliki spreadsheet Master Organik.');

  const masterSpreadsheet = SpreadsheetApp.openById(masterId);
  const masterSheet = masterSpreadsheet.getSheetByName('MASTER.ORGANIK');
  if (!masterSheet) throw new Error('Tab MASTER.ORGANIK tidak ditemukan.');
  const masterHeaders = readHeaderValues_(masterSheet);
  const masterRows = masterSheet.getRange(1, 1, masterSheet.getLastRow(), masterHeaders.length).getDisplayValues();
  const nipIndex = headerIndex_(masterHeaders, ['NIP']) >= 0 ? headerIndex_(masterHeaders, ['NIP']) : 2;
  const employeeRowIndex = masterRows.findIndex((row, index) => index > 0 && String(row[nipIndex] || '').trim() === nip);
  if (employeeRowIndex < 0) throw new Error('NIP karyawan tidak ditemukan pada Satker pengguna.');
  const employeeRow = masterRows[employeeRowIndex];
  const masterValue = (fallback, names) => {
    const index = headerIndex_(masterHeaders, names);
    return employeeRow[index >= 0 ? index : fallback] ?? '';
  };
  const masterJob = String(masterValue(4, ['Jabatan']) || '').trim();
  const masterGrade = String(masterValue(6, ['Golongan', 'Gol.Akhir']) || '').trim();
  const masterCategoryValue = String(masterValue(11, ['Kategori', 'Kategori Jabatan']) || '').trim();
  const masterCategory = masterCategoryValue || (
    masterJob.toLowerCase().includes('ahli') ? 'Keahlian'
      : ['terampil', 'mahir', 'penyelia'].some((title) => masterJob.toLowerCase().includes(title)) ? 'Keterampilan'
        : 'Reguler'
  );
  const masterSnapshot = parseKarierkuDate_(masterValue(12, ['TglPenghitunganAkTerakhir', 'Tanggal Penghitungan AK Terakhir']));
  const masterAk = parseKarierkuNumberStrict_(masterValue(13, ['AK Kumulatif', 'AK_Kumulatif', 'Angka Kredit Kumulatif']));
  const masterFallbackError = !masterSnapshot
    ? 'tanggal hitung AK terakhir di kolom M tidak valid atau kosong.'
    : (!masterAk || masterAk < 0 ? 'saldo AK kumulatif di kolom N tidak valid atau kosong.' : '');
  const firstPak = masterSnapshot ? firstPakMonthAfterMasterDate_(masterSnapshot) : null;
  const nipText = nip.replace(/\s/g, '');
  const tmtPns = /^\d{8}\d{10}$/.test(nipText) ? `${nipText.slice(8, 12)}-${nipText.slice(12, 14)}-01` : '';
  const masterSource = {
    NIP: nip,
    Nama: String(masterValue(3, ['Nama']) || '').trim(),
    Jabatan: masterJob,
    Golongan: masterGrade,
    Pangkat: String(masterValue(7, ['Pangkat']) || '').trim(),
    Kategori: masterCategory,
    AK_Kumulatif: masterAk ?? 0,
    Master_Snapshot_Date: masterSnapshot ? masterSnapshot.iso : '',
    TMT_Pangkat: parseKarierkuDate_(masterValue(17, ['tmtPangkat', 'TMT Pangkat']))?.iso || '',
    TMT_Jabatan: parseKarierkuDate_(masterValue(16, ['tmtJabatan', 'TMT Jabatan']))?.iso || '',
    TMT_PNS: tmtPns,
    Nomor_Karpeg: String(masterValue(15, ['Karpeg', 'Nomor Karpeg']) || '').trim(),
    Tempat_Lahir: String(masterValue(14, ['Tempat Lahir']) || '').trim(),
    Kebutuhan_Pangkat_AK: getKarierkuKebutuhanPangkat_(masterGrade, masterCategory, masterJob),
    Kebutuhan_Jabatan_AK: getKarierkuKebutuhanJabatan_(masterJob, masterCategory, masterGrade),
    fallbackError: masterFallbackError,
    sourceRowIndex: employeeRowIndex + 1,
    ...(firstPak ? { firstPakYear: firstPak.year, firstPakMonth: firstPak.month } : {}),
  };

  const pakSpreadsheet = SpreadsheetApp.openById(KARIERKU_PAK_SPREADSHEET_ID);
  const sourceSheet = pakSpreadsheet.getSheetByName('konversi_predikat');
  if (!sourceSheet) throw new Error('Tab konversi_predikat tidak ditemukan.');
  const sourceHeaders = readHeaderValues_(sourceSheet);
  const sourceNipIndex = headerIndex_(sourceHeaders, ['NIP']);
  if (sourceNipIndex < 0) throw new Error('Kolom NIP tidak ditemukan pada sheet konversi_predikat.');
  const sourceValues = sourceSheet.getRange(1, 1, sourceSheet.getLastRow(), sourceHeaders.length).getDisplayValues();
  const sourceRecords = sourceValues.slice(1).map((row, index) => {
    const record = { sourceRowIndex: index + 2 };
    sourceHeaders.forEach((header, columnIndex) => { record[header] = row[columnIndex] ?? ''; });
    return record;
  }).filter((record) => String(record.NIP || '').trim() === nip);

  const historyRecords = readPakHistoryRecords_().filter((record) => String(record.NIP || '').trim() === nip);
  const action = String(request.action || 'list');
  if (action === 'list') {
    return { sources: sourceRecords, history: historyRecords, masterSource };
  }
  if (action === 'save' || action === 'backfill-save') {
    return saveKarierkuPakRecord_(request, user, sourceRecords, historyRecords, masterSource, masterSnapshot, masterAk);
  }
  if (action === 'generate') {
    return generateKarierkuPakDocument_(request, historyRecords, user);
  }
  throw new Error('Aksi PAK bulanan tidak dikenal.');
}

function getNipKarierkuIdentity_(nip) {
  const value = String(nip || '').replace(/\s/g, '');
  if (!/^\d{18}$/.test(value)) return null;
  const birthDate = parseKarierkuDate_(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`);
  const genderCode = value.charAt(14);
  if (!birthDate || (genderCode !== '1' && genderCode !== '2')) return null;
  return { tanggalLahir: birthDate.iso, jenisKelamin: genderCode === '1' ? 'Laki-laki' : 'Perempuan' };
}

function saveKarierkuPakRecord_(request, user, sourceRecords, historyRecords, masterSource, masterSnapshot, masterAk) {
  const nip = String(request.nip || '').trim();
  const year = Number(request.year);
  const month = Number(request.month);
  const predikat = String(request.predikatKinerja || '');
  const sourceType = request.sourceType === 'master' ? 'master' : 'conversion';
  const sourceRowIndex = Number(request.sourceRowIndex);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12 ||
      !['Sangat Baik', 'Baik', 'Cukup', 'Kurang'].includes(predikat) ||
      !Number.isInteger(sourceRowIndex) || sourceRowIndex < 2) {
    throw new Error('Data PAK bulanan tidak valid.');
  }

  let sourceRow = null;
  let sourcePeriod = '';
  let sourceYear = year;
  let sourceSemester = 0;
  let akSebelumnya = 0;
  let category = String(masterSource.Kategori || 'Reguler');
  let job = String(masterSource.Jabatan || '');
  let grade = String(masterSource.Golongan || '');
  let sourceName = String(masterSource.Nama || '');
  let sourceKarpeg = String(masterSource.Nomor_Karpeg || '');
  let sourceTempatLahir = String(masterSource.Tempat_Lahir || '');
  let sourceTanggalLahir = '';
  let sourceJenisKelamin = '';
  let sourcePangkat = String(masterSource.Pangkat || '');
  let sourceTmtPangkat = String(masterSource.TMT_Pangkat || '');
  let sourceTmtJabatan = String(masterSource.TMT_Jabatan || '');
  let kebutuhanPangkat = Number(masterSource.Kebutuhan_Pangkat_AK || 0);
  let kebutuhanJabatan = Number(masterSource.Kebutuhan_Jabatan_AK || 0);
  let masterSnapshotDate = '';
  let periodMonthCount = month;

  if (sourceType === 'conversion') {
    const pakSpreadsheet = SpreadsheetApp.openById(KARIERKU_PAK_SPREADSHEET_ID);
    const sourceSheet = pakSpreadsheet.getSheetByName('konversi_predikat');
    const headers = readHeaderValues_(sourceSheet);
    const rows = sourceSheet.getRange(1, 1, sourceSheet.getLastRow(), headers.length).getDisplayValues();
    sourceRow = rows[sourceRowIndex - 1] || null;
    const nipIndex = headerIndex_(headers, ['NIP']);
    if (!sourceRow || String(sourceRow[nipIndex] || '').trim() !== nip) {
      throw new Error('Sumber semester/tahunan tidak cocok dengan NIP karyawan.');
    }
    const get = (names) => {
      const index = headerIndex_(headers, names);
      return index >= 0 ? sourceRow[index] : '';
    };
    sourceYear = parseKarierkuNumber_(get(['Tahun']));
    sourcePeriod = String(get(['Jenis Periode']) || '').trim();
    sourceSemester = parseKarierkuNumber_(get(['Semester']));
    if (sourceYear !== year) throw new Error('Tahun bulan PAK harus sama dengan tahun data sumber.');
    if (sourcePeriod === 'Semester' && !((sourceSemester === 1 && month <= 6) || (sourceSemester === 2 && month >= 7))) {
      throw new Error('Bulan yang dipilih berada di luar semester sumber.');
    }
    if (sourcePeriod !== 'Semester' && sourcePeriod !== 'Tahunan') throw new Error('Jenis periode sumber harus Semester atau Tahunan.');
    if (masterSnapshot) {
      const firstPak = firstPakMonthAfterMasterDate_(masterSnapshot);
      if (year >= firstPak.year && (year > firstPak.year || month >= firstPak.month)) masterSnapshotDate = masterSnapshot.iso;
      if (year === firstPak.year && month < firstPak.month) {
        throw new Error(`Penghitungan PAK baru dapat dimulai pada ${firstPak.month}/${firstPak.year} berdasarkan snapshot Master.Organik.`);
      }
    }
    let openingValue = get(['AK Sebelumnya']);
    if (sourcePeriod === 'Semester' && sourceSemester === 2) {
      const semester1 = sourceRecords.find((record) =>
        parseKarierkuNumber_(record.Tahun) === year
        && String(record['Jenis Periode'] || '').trim() === 'Semester'
        && parseKarierkuNumber_(record.Semester) === 1,
      );
      if (!semester1) throw new Error(`Data Semester 1 tahun ${year} diperlukan untuk menentukan saldo AK awal tahun.`);
      openingValue = semester1['AK Sebelumnya'];
    }
    const opening = parseKarierkuNumberStrict_(openingValue);
    if (opening === null || opening < 0) throw new Error('Saldo AK awal tahun pada data sumber tidak valid.');
    akSebelumnya = opening;
    kebutuhanPangkat = parseKarierkuNumber_(get(['Kebutuhan Pangkat (AK)', 'Kebutuhan Pangkat AK']));
    kebutuhanJabatan = parseKarierkuNumber_(get(['Kebutuhan Jabatan (AK)', 'Kebutuhan Jabatan AK']));
    category = String(get(['Kategori']) || category);
    job = String(get(['Jabatan']) || job);
    grade = String(get(['Golongan']) || grade);
    sourceName = String(get(['Nama']) || sourceName);
    sourceKarpeg = String(get(['Nomor Karpeg', 'Karpeg']) || sourceKarpeg);
    sourceTempatLahir = String(get(['Tempat Lahir']) || sourceTempatLahir);
    sourceTanggalLahir = String(get(['Tanggal Lahir']) || '');
    sourceJenisKelamin = String(get(['Jenis Kelamin']) || '');
    sourcePangkat = String(get(['Pangkat']) || sourcePangkat);
  } else {
    if (!masterSnapshot || !masterAk || masterAk < 0) throw new Error('Saldo Master.Organik tidak dapat digunakan: tanggal atau saldo tidak valid.');
    const firstPak = firstPakMonthAfterMasterDate_(masterSnapshot);
    if (year < firstPak.year || (year === firstPak.year && month < firstPak.month)) {
      throw new Error(`Saldo Master.Organik per ${masterSnapshot.iso} baru dapat dipakai mulai ${firstPak.month}/${firstPak.year}.`);
    }
    if (year === firstPak.year) {
      akSebelumnya = masterAk;
      periodMonthCount = month - firstPak.month + 1;
    } else {
      const prior = historyRecords.find((record) =>
        String(record.Key) === `${nip}|${year - 1}|12`
        && String(record.Source_Type) === 'master'
        && String(record.Status) === 'Generated',
      );
      akSebelumnya = prior
        ? parseKarierkuNumber_(prior.Total_Kumulatif)
        : masterAk;
      periodMonthCount = month;
    }
    sourcePeriod = 'Master';
    masterSnapshotDate = masterSnapshot.iso;
  }

  const coefficient = getKarierkuCoefficient_(job, category, grade);
  const predicateFactor = { 'Sangat Baik': 1.5, Baik: 1, Cukup: 0.75, Kurang: 0.5 };
  const akPerMonth = (predicateFactor[predikat] * coefficient) / 12;
  const currentAk = roundPakNumber_(akPerMonth * periodMonthCount);
  const total = roundPakNumber_(akSebelumnya + currentAk);
  const selisihPangkat = roundPakNumber_(kebutuhanPangkat - total);
  const selisihJabatan = roundPakNumber_(kebutuhanJabatan - total);
  const kurlebPangkat = roundPakNumber_(Math.max(0, selisihPangkat));
  const kurlebJabatan = roundPakNumber_(Math.max(0, selisihJabatan));
  const estimasiBulan = akPerMonth > 0 ? Math.ceil(kurlebPangkat / akPerMonth) : 0;
  const analysis = getKarierkuPakAnalysis_(category, job, grade, predikat, currentAk, total, kebutuhanPangkat, kebutuhanJabatan, estimasiBulan);
  const monthKey = String(month).padStart(2, '0');
  const historyKey = `${nip}|${year}|${monthKey}`;
  const matchingHistory = historyRecords.find((record) => String(record.Key) === historyKey);
  const nipIdentity = getNipKarierkuIdentity_(nip);
  const monthNames = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const record = {
    Key: historyKey, Tahun: year, Bulan: month, NIP: nip, Nama: sourceName,
    Source_Row: sourceRowIndex, Source_Type: sourceType, Source_Jenis_Periode: sourcePeriod,
    Source_Tahun: sourceYear, Source_Semester: sourceSemester,
    Nomor_Karpeg: sourceKarpeg, Tempat_Lahir: sourceTempatLahir,
    Tanggal_Lahir: nipIdentity ? nipIdentity.tanggalLahir : sourceTanggalLahir,
    Jenis_Kelamin: nipIdentity ? nipIdentity.jenisKelamin : sourceJenisKelamin,
    Pangkat: sourcePangkat, Golongan: grade, TMT_Pangkat: sourceTmtPangkat,
    Jabatan: job, TMT_Jabatan: sourceTmtJabatan, Predikat_Kinerja: predikat,
    Nilai_SKP: '', AK_Konversi: currentAk,
    Tanggal_Penetapan: `2 ${monthNames[month % 12]} ${month === 12 ? year + 1 : year}`,
    Kebutuhan_Pangkat_AK: kebutuhanPangkat, Kebutuhan_Jabatan_AK: kebutuhanJabatan,
    AK_Sebelumnya: akSebelumnya, AK_Periode_Ini: currentAk, Total_Kumulatif: total,
    Selisih_Pangkat: selisihPangkat, Selisih_Jabatan: selisihJabatan,
    Kurleb_Pangkat: kurlebPangkat, Kurleb_Jabatan: kurlebJabatan,
    Status_Kenaikan: analysis.statusKenaikan, Jenis_Kenaikan: analysis.jenisKenaikan,
    Estimasi_Bulan: estimasiBulan, Rekomendasi: analysis.rekomendasi,
    Pertimbangan_Khusus: analysis.pertimbanganKhusus,
    Status: matchingHistory && String(matchingHistory.Status) === 'Generated' ? 'Generated' : 'Draft',
    Catatan: '', Link_Dokumen: matchingHistory ? matchingHistory.Link_Dokumen || '' : '',
    Google_Doc_ID: matchingHistory ? matchingHistory.Google_Doc_ID || '' : '',
    Last_Update: new Date().toISOString(), Updated_By: user.username,
    Error_Message: '', Source_Type: sourceType, Master_Snapshot_Date: masterSnapshotDate,
  };
  const rowIndex = writePakHistoryRecord_(record, matchingHistory ? Number(matchingHistory.rowIndex) : null);
  return { record: { ...record, rowIndex } };
}

function formatKarierkuIndonesianDate_(value) {
  const date = parseKarierkuDate_(value);
  if (!date) return String(value || '');
  const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  return `${date.day} ${months[date.month - 1]} ${date.year}`;
}

function formatKarierkuNumber_(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return number.toFixed(3).replace(/\.?0+$/, '').replace('.', ',');
}

function testKarierkuPakDriveAccess() {
  const templateId = '1HAk0Uc4LVgSCkIsEbKYXeNaEhyxqGCfYEu_Jqjka-J0';
  const folderId = '1ZAKE4or-16MVD_J3jHNVNdBtCH415NCP';
  const template = DriveApp.getFileById(templateId);
  const folder = DriveApp.getFolderById(folderId);
  const document = DocumentApp.openById(templateId);
  return {
    templateName: template.getName(),
    templateUrl: template.getUrl(),
    folderName: folder.getName(),
    documentTextLength: document.getBody().getText().length,
  };
}

function getKarierkuMonthlyPeriod_(record) {
  const year = Number(record.Tahun);
  const month = Number(record.Bulan);
  const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  let startMonth = 1;
  const firstYear = Number(record.Source_Type) === 0 ? 0 : 0;
  if (record.Master_Snapshot_Date) {
    const snapshot = parseKarierkuDate_(record.Master_Snapshot_Date);
    if (snapshot && Number(year) === snapshot.year) startMonth = firstPakMonthAfterMasterDate_(snapshot).month;
  }
  return `${months[startMonth - 1]} ${year} - ${months[month - 1]} ${year}`;
}

function generateKarierkuPakDocument_(request, historyRecords, user) {
  const key = String(request.key || '');
  const target = historyRecords.find((record) => String(record.Key) === key);
  if (!target) throw new Error('Draft PAK bulanan tidak ditemukan.');
  const properties = PropertiesService.getScriptProperties();
  const generatorUrl = String(properties.getProperty('KARIERKU_PAK_GENERATOR_URL') || '').trim();
  const generatorToken = String(properties.getProperty('KARIERKU_PAK_GENERATOR_TOKEN') || '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(generatorUrl) || !generatorToken) {
    throw new Error('Integrasi generator PAK standalone belum dikonfigurasi.');
  }

  const response = UrlFetchApp.fetch(generatorUrl, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      token: generatorToken,
      action: 'generate-monthly-pak',
      record: { ...target, Generation_Revision: String(target.Last_Update || target.Key) },
    }),
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  let generated;
  try {
    generated = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error(`Generator PAK mengembalikan respons tidak valid (HTTP ${status}).`);
  }
  if (status !== 200 || generated.error || !generated.id) {
    throw new Error(generated.error || `Generator PAK gagal (HTTP ${status}).`);
  }

  const updated = {
    ...target,
    Status: 'Generated',
    Link_Dokumen: generated.webViewLink || `https://docs.google.com/document/d/${generated.id}/edit`,
    Google_Doc_ID: generated.id,
    Updated_By: user.username,
    Error_Message: '',
  };
  writePakHistoryRecord_(updated, Number(target.rowIndex));
  return { record: updated };
}

function readKarierkuLegacyPak_(request, user) {
  if (String(request.spreadsheetId || '').trim() !== KARIERKU_PAK_SPREADSHEET_ID) {
    throw new Error('Spreadsheet PAK KarierKu tidak valid.');
  }
  const spreadsheet = SpreadsheetApp.openById(KARIERKU_PAK_SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName('olah');
  if (!sheet) throw new Error('Tab olah PAK tidak ditemukan.');
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return { values: [] };
  const lastColumn = sheet.getLastColumn();
  return { values: sheet.getRange(1, 1, lastRow, lastColumn).getDisplayValues() };
}
