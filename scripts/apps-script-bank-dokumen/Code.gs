const BANK_DOKUMEN_HEADERS = [
  'ID Dokumen',
  'Jenis Dokumen',
  'Kategori SPM',
  'Nama/Judul Dokumen',
  'Nama File Asli',
  'Nomor SPM',
  'Tanggal SPM',
  'Nilai SPM',
  'Nomor SP2D',
  'Tanggal SP2D',
  'Drive File ID',
  'Drive Folder ID',
  'MIME Type',
  'Ukuran File (bytes)',
  'Diunggah Oleh',
  'Waktu Upload',
  'Status',
];

const BANK_DOKUMEN_TYPES = ['Surat Keputusan', 'SPM', 'Angka Kredit', 'Lainnya'];
const BANK_DOKUMEN_SPM_CATEGORIES = [
  'UP',
  'GUP Isi',
  'GUP Nihil',
  'TUP',
  'PTUP',
  'LS Gaji Induk',
  'LS Belanja Pegawai',
  'LS PPNPN',
  'LS',
  'LS Kontraktual',
  'LS Non Kontraktual',
];
const BANK_DOKUMEN_FILE_TYPES = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};
const BANK_DOKUMEN_MAX_FILE_SIZE = 150 * 1024 * 1024;
const BANK_DOKUMEN_UPLOAD_CHUNK_SIZE = 3 * 1024 * 1024;
const BANK_DOKUMEN_SESSION_TTL_SECONDS = 21600;
const BANK_DOKUMEN_TIME_ZONE = 'Asia/Jakarta';
const BANK_DOKUMEN_MASTER_CONFIG_SPREADSHEET_ID = '1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ';
const BANK_DOKUMEN_SATKER_CONFIG_SHEET_NAME = 'satker_config';
const BANK_DOKUMEN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function doPost(event) {
  try {
    if (!event || !event.postData || !event.postData.contents) {
      throw bankDokumenError_('INVALID_REQUEST', 'Permintaan tidak berisi data.');
    }

    const request = JSON.parse(event.postData.contents);
    requireBridgeSecret_(request.bridgeSecret);
    const result = dispatchBankDokumenRequest_(request);
    return bankDokumenJson_({ ok: true, ...result });
  } catch (error) {
    const code = error && error.code ? error.code : 'INTERNAL_ERROR';
    const message = error && error.message ? error.message : 'Terjadi kesalahan pada layanan dokumen.';
    console.error(`[Bank Dokumen] ${code}: ${message}`);
    return bankDokumenJson_({ ok: false, code, error: message });
  }
}

function dispatchBankDokumenRequest_(request) {
  switch (request.action) {
    case 'login':
      return loginBankDokumen_(request.username, request.password);
    case 'logout':
      return logoutBankDokumen_(request.sessionToken);
    case 'list': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return { records: listBankDokumen_(user) };
    }
    case 'initUpload': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return beginBankDokumenUpload_(request, user);
    }
    case 'uploadChunk': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return uploadBankDokumenChunk_(request, user);
    }
    case 'uploadStatus': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return getBankDokumenUploadStatus_(request, user);
    }
    case 'finalizeUpload': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return finalizeBankDokumenUpload_(request, user);
    }
    case 'editMetadata': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return { record: editBankDokumenMetadata_(request, user) };
    }
    case 'softDelete': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return { record: setBankDokumenStatus_(request.documentId, user, 'Dihapus') };
    }
    case 'restore': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return { record: setBankDokumenStatus_(request.documentId, user, 'Aktif') };
    }
    case 'authorizeDownload': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return authorizeBankDokumenDownload_(request.documentId, user);
    }
    case 'authorizePreview': {
      const user = requireBankDokumenSession_(request.sessionToken);
      return authorizeBankDokumenPreview_(request.documentId, user);
    }
    default:
      throw bankDokumenError_('INVALID_ACTION', 'Operasi dokumen tidak dikenali.');
  }
}

function getBankDokumenConfig_() {
  const properties = PropertiesService.getScriptProperties();
  const config = {
    usersSpreadsheetId: properties.getProperty('BANK_DOKUMEN_USERS_SPREADSHEET_ID'),
    bridgeSecret: properties.getProperty('BANK_DOKUMEN_BRIDGE_SECRET'),
  };
  const missing = Object.keys(config).filter((key) => !config[key]);
  if (missing.length) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', `Properti Apps Script belum lengkap: ${missing.join(', ')}.`);
  }
  return config;
}

function getBankDokumenSatkerConfig_(satkerId) {
  const normalizedSatkerId = String(satkerId || '').trim();
  if (!normalizedSatkerId) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', 'Satker pengguna tidak ditemukan.');
  }

  const sheet = SpreadsheetApp.openById(BANK_DOKUMEN_MASTER_CONFIG_SPREADSHEET_ID)
    .getSheetByName(BANK_DOKUMEN_SATKER_CONFIG_SHEET_NAME);
  if (!sheet) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', 'Sheet satker_config tidak ditemukan.');
  }

  const headers = sheet.getRange(1, 1, 1, 36).getDisplayValues()[0]
    .map((value) => String(value || '').trim());
  if (headers[34] !== 'bank_dokumen' || headers[35] !== 'output_bank_dokumen') {
    throw bankDokumenError_(
      'SERVER_NOT_CONFIGURED',
      'Header kolom AI/AJ pada satker_config harus bernama bank_dokumen dan output_bank_dokumen.'
    );
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', `Konfigurasi Bank Dokumen untuk Satker ${normalizedSatkerId} belum tersedia.`);
  }
  const satkerIds = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  const matchingRows = [];
  satkerIds.forEach((row, index) => {
    if (String(row[0] || '').trim() === normalizedSatkerId) matchingRows.push(index + 2);
  });
  if (matchingRows.length !== 1) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', `Konfigurasi Bank Dokumen untuk Satker ${normalizedSatkerId} tidak ditemukan atau duplikat.`);
  }

  const values = sheet.getRange(matchingRows[0], 35, 1, 2).getDisplayValues()[0]
    .map((value) => String(value || '').trim());
  if (!values[0] || !values[1]) {
    throw bankDokumenError_(
      'SERVER_NOT_CONFIGURED',
      `Isi kolom AI (bank_dokumen) dan AJ (output_bank_dokumen) pada satker_config untuk Satker ${normalizedSatkerId}.`
    );
  }
  return {
    spreadsheetId: normalizeBankDokumenSpreadsheetId_(values[0]),
    rootFolderId: normalizeBankDokumenFolderId_(values[1]),
  };
}

function normalizeBankDokumenSpreadsheetId_(value) {
  const text = String(value || '').trim();
  const match = text.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/)
    || text.match(/^([A-Za-z0-9_-]+)(?:[?#].*)?$/);
  if (!match) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', 'ID spreadsheet pada kolom AI tidak valid.');
  }
  return match[1];
}

function normalizeBankDokumenFolderId_(value) {
  const text = String(value || '').trim();
  const match = text.match(/\/folders\/([A-Za-z0-9_-]+)/)
    || text.match(/^([A-Za-z0-9_-]+)(?:[?#].*)?$/);
  if (!match) {
    throw bankDokumenError_(
      'SERVER_NOT_CONFIGURED',
      'ID folder pada kolom AJ tidak valid. Isi ID folder atau URL folder Google Drive.'
    );
  }
  return match[1];
}

function requireBridgeSecret_(receivedSecret) {
  const expectedSecret = PropertiesService.getScriptProperties()
    .getProperty('BANK_DOKUMEN_BRIDGE_SECRET');
  if (!expectedSecret || typeof receivedSecret !== 'string' || receivedSecret !== expectedSecret) {
    throw bankDokumenError_('UNAUTHORIZED', 'Akses layanan tidak diizinkan.');
  }
}

function loginBankDokumen_(username, password) {
  const normalizedUsername = String(username || '').trim();
  const normalizedPassword = String(password || '').trim();
  if (!normalizedUsername || !normalizedPassword) {
    throw bankDokumenError_('INVALID_CREDENTIALS', 'Username atau password tidak valid.');
  }

  const cache = CacheService.getScriptCache();
  const rateLimitKey = getLoginRateLimitKey_(normalizedUsername);
  const attempts = Number(cache.get(rateLimitKey) || 0);
  if (attempts >= 5) {
    throw bankDokumenError_('LOGIN_RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.');
  }

  const config = getBankDokumenConfig_();
  const userSheet = SpreadsheetApp.openById(config.usersSpreadsheetId).getSheetByName('user');
  if (!userSheet) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', 'Sheet akun pengguna tidak ditemukan.');
  }

  const lastRow = userSheet.getLastRow();
  const rows = lastRow < 2 ? [] : userSheet.getRange(2, 1, lastRow - 1, 6).getDisplayValues();
  const matchingUser = rows.find((row) =>
    String(row[0] || '').trim().toLowerCase() === normalizedUsername.toLowerCase()
    && String(row[1] || '').trim() === normalizedPassword
  );

  if (!matchingUser) {
    cache.put(rateLimitKey, String(attempts + 1), 900);
    throw bankDokumenError_('INVALID_CREDENTIALS', 'Username atau password tidak valid.');
  }

  const satkerId = String(matchingUser[5] || '').trim();
  if (!satkerId) {
    throw bankDokumenError_('SERVER_NOT_CONFIGURED', 'Satker pengguna belum diatur pada kolom F sheet user.');
  }
  getBankDokumenSatkerConfig_(satkerId);

  cache.remove(rateLimitKey);
  const canonicalUsername = String(matchingUser[0] || '').trim();
  const sessionToken = `${Utilities.getUuid()}-${Utilities.getUuid()}`;
  cache.put(
    getSessionCacheKey_(sessionToken),
    JSON.stringify({ username: canonicalUsername, satkerId }),
    BANK_DOKUMEN_SESSION_TTL_SECONDS
  );
  return { sessionToken, username: canonicalUsername };
}

function logoutBankDokumen_(sessionToken) {
  if (typeof sessionToken === 'string' && sessionToken) {
    CacheService.getScriptCache().remove(getSessionCacheKey_(sessionToken));
  }
  return { loggedOut: true };
}

function requireBankDokumenSession_(sessionToken) {
  if (typeof sessionToken !== 'string' || !sessionToken) {
    throw bankDokumenError_('SESSION_EXPIRED', 'Sesi Bank Dokumen tidak tersedia. Silakan masuk kembali.');
  }

  const cache = CacheService.getScriptCache();
  const cacheKey = getSessionCacheKey_(sessionToken);
  const serializedUser = cache.get(cacheKey);
  if (!serializedUser) {
    throw bankDokumenError_('SESSION_EXPIRED', 'Sesi Bank Dokumen telah berakhir. Silakan masuk kembali.');
  }

  let user;
  try {
    user = JSON.parse(serializedUser);
  } catch (error) {
    cache.remove(cacheKey);
    throw bankDokumenError_('SESSION_EXPIRED', 'Sesi Bank Dokumen tidak valid. Silakan masuk kembali.');
  }

  if (!user.username || !user.satkerId) {
    cache.remove(cacheKey);
    throw bankDokumenError_('SESSION_EXPIRED', 'Sesi Bank Dokumen tidak valid. Silakan masuk kembali.');
  }

  cache.put(cacheKey, serializedUser, BANK_DOKUMEN_SESSION_TTL_SECONDS);
  return user;
}

function getSessionCacheKey_(sessionToken) {
  return `bank_dokumen_session_${sessionToken}`;
}

function getLoginRateLimitKey_(username) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    username.toLowerCase(),
    Utilities.Charset.UTF_8
  );
  return `bank_dokumen_login_${Utilities.base64EncodeWebSafe(digest).slice(0, 40)}`;
}

function getBankDokumenSheet_(user) {
  const config = getBankDokumenSatkerConfig_(user.satkerId);
  const sheet = SpreadsheetApp.openById(config.spreadsheetId).getSheetByName('Sheet1');
  if (!sheet) {
    throw bankDokumenError_('SHEET_NOT_FOUND', 'Tab Sheet1 tidak ditemukan pada spreadsheet pencatatan.');
  }
  return { sheet, headerMap: validateBankDokumenHeaders_(sheet) };
}

function validateBankDokumenHeaders_(sheet) {
  const lastColumn = sheet.getLastColumn();
  const headers = lastColumn < 1
    ? []
    : sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0].map((value) => String(value || '').trim());
  const headerMap = {};
  headers.forEach((header, index) => {
    if (header) headerMap[header] = index;
  });
  const missing = BANK_DOKUMEN_HEADERS.filter((header) => headerMap[header] === undefined);
  if (missing.length) {
    throw bankDokumenError_('INVALID_HEADERS', `Header Sheet1 tidak cocok. Kolom yang belum ada: ${missing.join(', ')}.`);
  }
  return headerMap;
}

function listBankDokumen_(user) {
  const { sheet, headerMap } = getBankDokumenSheet_(user);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  return rows
    .map((row, index) => bankDokumenRecordFromRow_(row, headerMap, index + 2))
    .filter((record) => record.documentId)
    .filter((record) => record.status !== 'Dihapus' || sameBankDokumenUser_(record.uploader, user.username))
    .sort((left, right) => String(right.uploadedAt).localeCompare(String(left.uploadedAt)))
    .map(publicBankDokumenRecord_);
}

function bankDokumenRecordFromRow_(row, headerMap, rowNumber) {
  const cell = (header) => row[headerMap[header]];
  const text = (header) => {
    const value = cell(header);
    if (value instanceof Date) {
      return Utilities.formatDate(value, BANK_DOKUMEN_TIME_ZONE, 'yyyy-MM-dd HH:mm:ss');
    }
    return value === null || value === undefined ? '' : String(value);
  };
  const date = (header) => {
    const value = cell(header);
    if (value instanceof Date) {
      return Utilities.formatDate(value, BANK_DOKUMEN_TIME_ZONE, 'yyyy-MM-dd');
    }
    return value === null || value === undefined ? '' : String(value);
  };
  const amountValue = cell('Nilai SPM');
  const amountText = amountValue === null || amountValue === undefined ? '' : String(amountValue);
  const amountDigits = amountText.replace(/[^\d-]/g, '');
  const amount = typeof amountValue === 'number'
    ? amountValue
    : (amountDigits ? Number(amountDigits) : '');

  return {
    documentId: text('ID Dokumen'),
    documentType: text('Jenis Dokumen'),
    spmCategory: text('Kategori SPM'),
    title: text('Nama/Judul Dokumen'),
    originalFileName: text('Nama File Asli'),
    nomorSPM: text('Nomor SPM'),
    tanggalSPM: date('Tanggal SPM'),
    nilaiSPM: amount,
    nomorSP2D: text('Nomor SP2D'),
    tanggalSP2D: date('Tanggal SP2D'),
    driveFileId: text('Drive File ID'),
    driveFolderId: text('Drive Folder ID'),
    mimeType: text('MIME Type'),
    fileSize: Number(cell('Ukuran File (bytes)') || 0),
    uploader: text('Diunggah Oleh'),
    uploadedAt: text('Waktu Upload'),
    status: text('Status') || 'Aktif',
    rowNumber,
  };
}

function beginBankDokumenUpload_(request, user) {
  const upload = validateBankDokumenUpload_(request);
  const timestamp = new Date();
  const year = Utilities.formatDate(timestamp, BANK_DOKUMEN_TIME_ZONE, 'yyyy');
  const monthNumber = Number(Utilities.formatDate(timestamp, BANK_DOKUMEN_TIME_ZONE, 'M'));
  const monthFolderName = `${String(monthNumber).padStart(2, '0')} - ${BANK_DOKUMEN_MONTHS[monthNumber - 1]}`;
  const satkerConfig = getBankDokumenSatkerConfig_(user.satkerId);
  const rootFolder = DriveApp.getFolderById(satkerConfig.rootFolderId);
  const typeFolder = findOrCreateBankDokumenFolder_(rootFolder, upload.documentType);
  const yearFolder = findOrCreateBankDokumenFolder_(typeFolder, year);
  const monthFolder = findOrCreateBankDokumenFolder_(yearFolder, monthFolderName);

  const documentId = Utilities.getUuid();
  const uploadSessionId = Utilities.getUuid();
  const uploadUrl = createDriveResumableSession_(
    upload.driveFileName,
    upload.mimeType,
    upload.fileSize,
    monthFolder.getId()
  );
  const session = {
    username: user.username,
    satkerId: user.satkerId,
    documentId,
    uploadUrl,
    parentFolderId: monthFolder.getId(),
    driveFileName: upload.driveFileName,
    mimeType: upload.mimeType,
    fileSize: upload.fileSize,
    record: upload.record,
  };
  CacheService.getScriptCache().put(
    `bank_dokumen_upload_${uploadSessionId}`,
    JSON.stringify(session),
    BANK_DOKUMEN_SESSION_TTL_SECONDS
  );

  return { uploadSessionId, documentId };
}

function validateBankDokumenUpload_(request) {
  const documentType = String(request.documentType || '').trim();
  const originalFileName = String(request.originalFileName || '').trim();
  const title = String(request.title || '').trim();
  const fileSize = Number(request.fileSize);

  if (!BANK_DOKUMEN_TYPES.includes(documentType)) {
    throw bankDokumenError_('INVALID_INPUT', 'Jenis dokumen tidak valid.');
  }
  if (!originalFileName || /[\u0000-\u001f]/.test(originalFileName)) {
    throw bankDokumenError_('INVALID_INPUT', 'Nama file tidak valid.');
  }
  if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
    throw bankDokumenError_('INVALID_INPUT', 'Ukuran file tidak valid.');
  }
  if (fileSize > BANK_DOKUMEN_MAX_FILE_SIZE) {
    throw bankDokumenError_('FILE_TOO_LARGE', 'Ukuran file melebihi batas 150 MB.');
  }

  const extension = getBankDokumenExtension_(originalFileName);
  const mimeType = BANK_DOKUMEN_FILE_TYPES[extension];
  if (!mimeType) {
    throw bankDokumenError_('UNSUPPORTED_FILE', 'Format file tidak diizinkan.');
  }

  const record = {
    documentType,
    spmCategory: '',
    title: title || originalFileName,
    originalFileName,
    nomorSPM: '',
    tanggalSPM: '',
    nilaiSPM: '',
    nomorSP2D: '',
    tanggalSP2D: '',
  };

  if (documentType === 'Lainnya') {
    if (!title) throw bankDokumenError_('INVALID_INPUT', 'Nama/judul berkas wajib diisi untuk jenis Lainnya.');
    record.title = title;
  } else if (documentType !== 'SPM' && title) {
    record.title = title;
  }

  if (documentType === 'SPM') {
    const spm = request.spm || {};
    record.spmCategory = String(spm.category || '').trim();
    record.nomorSPM = String(spm.nomorSPM || '').trim();
    record.tanggalSPM = validateBankDokumenDate_(spm.tanggalSPM, 'Tanggal SPM');
    record.nomorSP2D = String(spm.nomorSP2D || '').trim();
    record.tanggalSP2D = validateBankDokumenDate_(spm.tanggalSP2D, 'Tanggal SP2D');
    if (spm.nilaiSPM === '' || spm.nilaiSPM === null || spm.nilaiSPM === undefined) {
      throw bankDokumenError_('INVALID_INPUT', 'Nilai SPM wajib diisi.');
    }
    record.nilaiSPM = Number(spm.nilaiSPM);

    if (!BANK_DOKUMEN_SPM_CATEGORIES.includes(record.spmCategory)) {
      throw bankDokumenError_('INVALID_INPUT', 'Kategori SPM tidak valid.');
    }
    if (!record.nomorSPM || !record.nomorSP2D) {
      throw bankDokumenError_('INVALID_INPUT', 'Nomor SPM dan Nomor SP2D wajib diisi.');
    }
    if (!Number.isFinite(record.nilaiSPM) || record.nilaiSPM < 0) {
      throw bankDokumenError_('INVALID_INPUT', 'Nilai SPM harus berupa angka nol atau lebih.');
    }
  }

  const driveBaseName = documentType === 'Lainnya' ? sanitizeBankDokumenFileName_(title) : sanitizeBankDokumenFileName_(originalFileName);
  const driveFileName = documentType === 'Lainnya'
    ? ensureBankDokumenExtension_(driveBaseName, extension)
    : driveBaseName;

  return { documentType, originalFileName, fileSize, mimeType, driveFileName, record };
}

function validateBankDokumenDate_(value, label) {
  const date = String(value || '').trim();
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!parsedDate || isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw bankDokumenError_('INVALID_INPUT', `${label} wajib diisi dengan tanggal yang valid.`);
  }
  return date;
}

function getBankDokumenExtension_(fileName) {
  const match = String(fileName).toLowerCase().match(/(\.[^.]+)$/);
  return match ? match[1] : '';
}

function sanitizeBankDokumenFileName_(fileName) {
  const sanitized = String(fileName || '')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .trim();
  if (!sanitized || sanitized === '.' || sanitized === '..') {
    throw bankDokumenError_('INVALID_INPUT', 'Nama file tidak valid.');
  }
  return sanitized.slice(0, 180);
}

function ensureBankDokumenExtension_(fileName, extension) {
  return fileName.toLowerCase().endsWith(extension) ? fileName : `${fileName}${extension}`;
}

function findOrCreateBankDokumenFolder_(parent, folderName) {
  const matchingFolders = parent.getFoldersByName(folderName);
  return matchingFolders.hasNext() ? matchingFolders.next() : parent.createFolder(folderName);
}

function createDriveResumableSession_(fileName, mimeType, fileSize, parentFolderId) {
  const token = ScriptApp.getOAuthToken();
  const response = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
    {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify({
        name: fileName,
        mimeType,
        parents: [parentFolderId],
      }),
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(fileSize),
      },
      muteHttpExceptions: true,
    }
  );

  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw bankDokumenError_('DRIVE_ERROR', `Google Drive gagal menyiapkan upload (${status}).`);
  }
  const headers = response.getHeaders();
  const uploadUrl = headers.Location || headers.location;
  if (!uploadUrl) {
    throw bankDokumenError_('DRIVE_ERROR', 'Google Drive tidak mengembalikan alamat upload.');
  }
  return uploadUrl;
}

function finalizeBankDokumenUpload_(request, user) {
  const uploadSessionId = String(request.uploadSessionId || '');
  const fileId = String(request.driveFileId || '');
  if (!uploadSessionId || !fileId) {
    throw bankDokumenError_('INVALID_INPUT', 'Sesi upload atau ID file tidak tersedia.');
  }

  const session = getBankDokumenUploadSession_(uploadSessionId, user);

  const { sheet, headerMap } = getBankDokumenSheet_(user);
  const existing = findBankDokumenRecord_(sheet, headerMap, session.documentId);
  if (existing) return { record: publicBankDokumenRecord_(existing.record) };

  const uploadedFile = getDriveFileMetadata_(fileId);
  const parents = uploadedFile.parents || [];
  if (
    uploadedFile.trashed
    || uploadedFile.name !== session.driveFileName
    || !parents.includes(session.parentFolderId)
    || Number(uploadedFile.size) !== session.fileSize
    || uploadedFile.mimeType !== session.mimeType
  ) {
    throw bankDokumenError_('UPLOAD_MISMATCH', 'Berkas yang diterima tidak sesuai dengan data upload.');
  }

  const timestamp = Utilities.formatDate(new Date(), BANK_DOKUMEN_TIME_ZONE, 'yyyy-MM-dd HH:mm:ss');
  const record = {
    documentId: session.documentId,
    documentType: session.record.documentType,
    spmCategory: session.record.spmCategory,
    title: session.record.title,
    originalFileName: session.record.originalFileName,
    nomorSPM: session.record.nomorSPM,
    tanggalSPM: session.record.tanggalSPM,
    nilaiSPM: session.record.nilaiSPM,
    nomorSP2D: session.record.nomorSP2D,
    tanggalSP2D: session.record.tanggalSP2D,
    driveFileId: fileId,
    driveFolderId: session.parentFolderId,
    mimeType: session.mimeType,
    fileSize: session.fileSize,
    uploader: user.username,
    uploadedAt: timestamp,
    status: 'Aktif',
  };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const repeated = findBankDokumenRecord_(sheet, headerMap, session.documentId);
    if (repeated) return { record: publicBankDokumenRecord_(repeated.record) };
    const values = bankDokumenRecordToRow_(record, headerMap, sheet.getLastColumn());
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, values.length).setValues([values]);
  } finally {
    lock.releaseLock();
  }

  return { record };
}

function getBankDokumenUploadSession_(uploadSessionId, user) {
  if (!uploadSessionId) {
    throw bankDokumenError_('INVALID_INPUT', 'Sesi upload tidak tersedia.');
  }
  const serializedSession = CacheService.getScriptCache().get(`bank_dokumen_upload_${uploadSessionId}`);
  if (!serializedSession) {
    throw bankDokumenError_('UPLOAD_SESSION_EXPIRED', 'Sesi upload telah berakhir. Silakan unggah ulang.');
  }
  const session = JSON.parse(serializedSession);
  if (!sameBankDokumenUser_(session.username, user.username) || session.satkerId !== user.satkerId) {
    throw bankDokumenError_('FORBIDDEN', 'Sesi upload ini bukan milik Anda.');
  }
  return session;
}

function uploadBankDokumenChunk_(request, user) {
  const session = getBankDokumenUploadSession_(String(request.uploadSessionId || ''), user);
  const offset = Number(request.offset);
  const chunkBase64 = String(request.chunkBase64 || '');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= session.fileSize) {
    throw bankDokumenError_('INVALID_INPUT', 'Posisi bagian upload tidak valid.');
  }
  if (
    !chunkBase64
    || chunkBase64.length > Math.ceil(BANK_DOKUMEN_UPLOAD_CHUNK_SIZE / 3) * 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(chunkBase64)
  ) {
    throw bankDokumenError_('INVALID_INPUT', 'Data bagian upload tidak valid.');
  }
  const bytes = Utilities.base64Decode(chunkBase64);
  if (
    bytes.length > BANK_DOKUMEN_UPLOAD_CHUNK_SIZE
    || offset + bytes.length > session.fileSize
  ) {
    throw bankDokumenError_('INVALID_INPUT', 'Ukuran bagian upload tidak valid.');
  }

  const response = UrlFetchApp.fetch(session.uploadUrl, {
    method: 'put',
    contentType: session.mimeType,
    payload: bytes,
    headers: {
      Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
      'Content-Range': `bytes ${offset}-${offset + bytes.length - 1}/${session.fileSize}`,
    },
    followRedirects: false,
    muteHttpExceptions: true,
  });
  return parseDriveResumableUploadResponse_(response, session.fileSize);
}

function getBankDokumenUploadStatus_(request, user) {
  const session = getBankDokumenUploadSession_(String(request.uploadSessionId || ''), user);
  const response = UrlFetchApp.fetch(session.uploadUrl, {
    method: 'put',
    contentType: 'application/octet-stream',
    payload: '',
    headers: {
      Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
      'Content-Range': `bytes */${session.fileSize}`,
    },
    followRedirects: false,
    muteHttpExceptions: true,
  });
  return parseDriveResumableUploadResponse_(response, session.fileSize);
}

function parseDriveResumableUploadResponse_(response, fileSize) {
  const status = response.getResponseCode();
  if (status === 308) {
    const headers = response.getHeaders();
    const range = String(headers.Range || headers.range || '').match(/bytes=0-(\d+)/);
    return { nextOffset: range ? Number(range[1]) + 1 : 0 };
  }
  if (status === 200 || status === 201) {
    let uploadedFile;
    try {
      uploadedFile = JSON.parse(response.getContentText());
    } catch (error) {
      throw bankDokumenError_('DRIVE_ERROR', 'Google Drive mengembalikan respons upload yang tidak valid.');
    }
    if (!uploadedFile.id) {
      throw bankDokumenError_('DRIVE_ERROR', 'Google Drive tidak mengembalikan ID file.');
    }
    return { nextOffset: fileSize, fileId: uploadedFile.id };
  }
  throw bankDokumenError_('DRIVE_ERROR', `Google Drive gagal menerima bagian upload (${status}).`);
}

function getDriveFileMetadata_(fileId) {
  const token = ScriptApp.getOAuthToken();
  const response = UrlFetchApp.fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents,trashed`,
    {
      headers: { Authorization: `Bearer ${token}` },
      muteHttpExceptions: true,
    }
  );
  if (response.getResponseCode() !== 200) {
    throw bankDokumenError_('DRIVE_ERROR', 'Berkas tidak ditemukan atau tidak dapat diverifikasi di Google Drive.');
  }
  return JSON.parse(response.getContentText());
}

function bankDokumenRecordToRow_(record, headerMap, columnCount) {
  const row = new Array(columnCount).fill('');
  const values = {
    'ID Dokumen': record.documentId,
    'Jenis Dokumen': record.documentType,
    'Kategori SPM': record.spmCategory,
    'Nama/Judul Dokumen': record.title,
    'Nama File Asli': record.originalFileName,
    'Nomor SPM': record.nomorSPM,
    'Tanggal SPM': record.tanggalSPM,
    'Nilai SPM': record.nilaiSPM,
    'Nomor SP2D': record.nomorSP2D,
    'Tanggal SP2D': record.tanggalSP2D,
    'Drive File ID': record.driveFileId,
    'Drive Folder ID': record.driveFolderId,
    'MIME Type': record.mimeType,
    'Ukuran File (bytes)': record.fileSize,
    'Diunggah Oleh': record.uploader,
    'Waktu Upload': record.uploadedAt,
    Status: record.status,
  };

  Object.keys(values).forEach((header) => {
    const value = values[header];
    row[headerMap[header]] = typeof value === 'string' ? safeBankDokumenCell_(value) : value;
  });
  return row;
}

function safeBankDokumenCell_(value) {
  return /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
}

function findBankDokumenRecord_(sheet, headerMap, documentId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const idColumn = headerMap['ID Dokumen'] + 1;
  const ids = sheet.getRange(2, idColumn, lastRow - 1, 1).getDisplayValues();
  const index = ids.findIndex((row) => row[0] === documentId);
  if (index < 0) return null;
  const rowNumber = index + 2;
  const row = sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getValues()[0];
  return { rowNumber, row, record: bankDokumenRecordFromRow_(row, headerMap, rowNumber) };
}

function editBankDokumenMetadata_(request, user) {
  const documentId = String(request.documentId || '');
  if (!documentId) throw bankDokumenError_('INVALID_INPUT', 'ID dokumen tidak tersedia.');

  const { sheet, headerMap } = getBankDokumenSheet_(user);
  const found = findBankDokumenRecord_(sheet, headerMap, documentId);
  if (!found) throw bankDokumenError_('NOT_FOUND', 'Dokumen tidak ditemukan.');
  if (!sameBankDokumenUser_(found.record.uploader, user.username)) {
    throw bankDokumenError_('FORBIDDEN', 'Hanya pengunggah yang dapat mengubah metadata dokumen ini.');
  }
  if (found.record.status === 'Dihapus') {
    throw bankDokumenError_('INVALID_STATE', 'Pulihkan dokumen sebelum mengubah metadata.');
  }

  const metadata = request.metadata || {};
  const updated = { ...found.record };
  updated.title = String(metadata.title || '').trim();
  if (!updated.title) throw bankDokumenError_('INVALID_INPUT', 'Nama/judul dokumen wajib diisi.');

  if (updated.documentType === 'SPM') {
    updated.spmCategory = String(metadata.spmCategory || '').trim();
    updated.nomorSPM = String(metadata.nomorSPM || '').trim();
    updated.tanggalSPM = validateBankDokumenDate_(metadata.tanggalSPM, 'Tanggal SPM');
    if (metadata.nilaiSPM === '' || metadata.nilaiSPM === null || metadata.nilaiSPM === undefined) {
      throw bankDokumenError_('INVALID_INPUT', 'Nilai SPM wajib diisi.');
    }
    updated.nilaiSPM = Number(metadata.nilaiSPM);
    updated.nomorSP2D = String(metadata.nomorSP2D || '').trim();
    updated.tanggalSP2D = validateBankDokumenDate_(metadata.tanggalSP2D, 'Tanggal SP2D');

    if (!BANK_DOKUMEN_SPM_CATEGORIES.includes(updated.spmCategory)) {
      throw bankDokumenError_('INVALID_INPUT', 'Kategori SPM tidak valid.');
    }
    if (!updated.nomorSPM || !updated.nomorSP2D) {
      throw bankDokumenError_('INVALID_INPUT', 'Nomor SPM dan Nomor SP2D wajib diisi.');
    }
    if (!Number.isFinite(updated.nilaiSPM) || updated.nilaiSPM < 0) {
      throw bankDokumenError_('INVALID_INPUT', 'Nilai SPM harus berupa angka nol atau lebih.');
    }
  }

  const updates = {
    'Nama/Judul Dokumen': updated.title,
    'Kategori SPM': updated.spmCategory,
    'Nomor SPM': updated.nomorSPM,
    'Tanggal SPM': updated.tanggalSPM,
    'Nilai SPM': updated.nilaiSPM,
    'Nomor SP2D': updated.nomorSP2D,
    'Tanggal SP2D': updated.tanggalSP2D,
  };
  Object.keys(updates).forEach((header) => {
    const value = updates[header];
    sheet.getRange(found.rowNumber, headerMap[header] + 1)
      .setValue(typeof value === 'string' ? safeBankDokumenCell_(value) : value);
  });

  return publicBankDokumenRecord_(updated);
}

function setBankDokumenStatus_(documentId, user, status) {
  const id = String(documentId || '');
  if (!id) throw bankDokumenError_('INVALID_INPUT', 'ID dokumen tidak tersedia.');
  const { sheet, headerMap } = getBankDokumenSheet_(user);
  const found = findBankDokumenRecord_(sheet, headerMap, id);
  if (!found) throw bankDokumenError_('NOT_FOUND', 'Dokumen tidak ditemukan.');
  if (!sameBankDokumenUser_(found.record.uploader, user.username)) {
    throw bankDokumenError_('FORBIDDEN', 'Hanya pengunggah yang dapat mengubah status dokumen ini.');
  }
  if (status === 'Dihapus' && found.record.status === 'Dihapus') {
    throw bankDokumenError_('INVALID_STATE', 'Dokumen sudah dihapus.');
  }
  if (status === 'Aktif' && found.record.status !== 'Dihapus') {
    throw bankDokumenError_('INVALID_STATE', 'Dokumen tidak sedang dihapus.');
  }

  sheet.getRange(found.rowNumber, headerMap.Status + 1).setValue(status);
  return publicBankDokumenRecord_({ ...found.record, status });
}

function authorizeBankDokumenDownload_(documentId, user) {
  const id = String(documentId || '');
  if (!id) throw bankDokumenError_('INVALID_INPUT', 'ID dokumen tidak tersedia.');
  const { sheet, headerMap } = getBankDokumenSheet_(user);
  const found = findBankDokumenRecord_(sheet, headerMap, id);
  if (!found) throw bankDokumenError_('NOT_FOUND', 'Dokumen tidak ditemukan.');
  if (found.record.status !== 'Aktif') {
    throw bankDokumenError_('NOT_FOUND', 'Dokumen tidak tersedia.');
  }

  const file = getDriveFileMetadata_(found.record.driveFileId);
  if (file.trashed || !(file.parents || []).includes(found.record.driveFolderId)) {
    throw bankDokumenError_('NOT_FOUND', 'File tidak tersedia di Google Drive.');
  }
  return {
    driveFileId: found.record.driveFileId,
    fileName: file.name,
    mimeType: file.mimeType || found.record.mimeType || 'application/octet-stream',
    accessToken: ScriptApp.getOAuthToken(),
  };
}

function authorizeBankDokumenPreview_(documentId, user) {
  const id = String(documentId || '');
  if (!id) throw bankDokumenError_('INVALID_INPUT', 'ID dokumen tidak tersedia.');
  const { sheet, headerMap } = getBankDokumenSheet_(user);
  const found = findBankDokumenRecord_(sheet, headerMap, id);
  if (!found) throw bankDokumenError_('NOT_FOUND', 'Dokumen tidak ditemukan.');
  if (found.record.status !== 'Aktif') {
    throw bankDokumenError_('NOT_FOUND', 'Dokumen tidak tersedia.');
  }

  const file = getDriveFileMetadata_(found.record.driveFileId);
  if (file.trashed || !(file.parents || []).includes(found.record.driveFolderId)) {
    throw bankDokumenError_('NOT_FOUND', 'File tidak tersedia di Google Drive.');
  }
  return {
    previewUrl: `https://drive.google.com/file/d/${encodeURIComponent(found.record.driveFileId)}/preview`,
  };
}

function sameBankDokumenUser_(left, right) {
  return String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
}

function publicBankDokumenRecord_(record) {
  const publicRecord = { ...record };
  delete publicRecord.rowNumber;
  return publicRecord;
}

function bankDokumenError_(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function bankDokumenJson_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
