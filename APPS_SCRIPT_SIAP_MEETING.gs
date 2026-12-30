/**
 * SIAP MEETING - Google Apps Script Web App
 *
 * Deploy as a Web App:
 * 1. Add Script Property SIAP_MEETING_GAS_TOKEN with the same shared token
 *    configured in Supabase secret SIAP_MEETING_GAS_TOKEN.
 * 2. Optional Script Properties:
 *    SIAP_MEETING_TEMPLATE_ID
 *    SIAP_MEETING_OUTPUT_FOLDER_ID
 * 3. Deploy as the owner account. Database and output files remain accessible
 *    to the owner's Google Drive account.
 */

var SIAP_MEETING_TEMPLATE_ID = '1mSPkx092LmH24esQNHjoljyCU-oHplWpSCLNu1WK0_U';
var SIAP_MEETING_OUTPUT_FOLDER_ID = '1L7yw3fhUDPqaO1YRfFto_kKNgkAjsw8R';
var SIAP_MEETING_HEADERS = [
  'ID',
  'Satker',
  'Nama Kegiatan',
  'Nomor',
  'Mulai',
  'Selesai',
  'Tempat',
  'Penanggung Jawab',
  'JSON',
  'Revision',
  'Updated At',
];

function doGet(event) {
  return siapMeetingJson_({ ok: true, service: 'siap-meeting' });
}

function doPost(event) {
  try {
    var body = event && event.postData && event.postData.contents
      ? JSON.parse(event.postData.contents)
      : null;
    if (!body || typeof body !== 'object') {
      throw new Error('Permintaan Siap Meeting tidak valid.');
    }

    var expectedToken = PropertiesService.getScriptProperties().getProperty('SIAP_MEETING_GAS_TOKEN');
    if (!expectedToken || body.token !== expectedToken) {
      throw new Error('Akses tidak sah ke layanan Siap Meeting.');
    }

    var action = String(body.action || '');
    var satker = String(body.satker || '').trim();
    var databaseSheetId = String(body.databaseSheetId || '').trim();
    var payload = body.payload || {};

    if (!satker) {
      throw new Error('Satker wajib diisi.');
    }

    if (action === 'ensure-database') {
      return siapMeetingJson_(ensureSiapMeetingDatabase_(satker));
    }

    if (!databaseSheetId) {
      throw new Error('Satker dan database sheet Siap Meeting wajib diisi.');
    }

    if (action === 'list') {
      return siapMeetingJson_({ ok: true, meetings: listSiapMeetings_(databaseSheetId, satker) });
    }

    if (action === 'save') {
      var meeting = payload.meeting;
      if (!meeting || typeof meeting !== 'object') {
        throw new Error('Data meeting wajib diisi.');
      }
      return siapMeetingJson_(saveSiapMeeting_(databaseSheetId, satker, meeting));
    }

    if (action === 'delete') {
      var id = String(payload.id || '');
      var rowNumber = Number(payload.rowNumber || 0);
      if (!id) {
        throw new Error('ID meeting wajib diisi.');
      }
      deleteSiapMeeting_(databaseSheetId, satker, id, rowNumber);
      return siapMeetingJson_({ ok: true });
    }

    if (action === 'generate') {
      var generatedMeeting = payload.meeting;
      if (!generatedMeeting || typeof generatedMeeting !== 'object') {
        throw new Error('Data meeting untuk generate wajib diisi.');
      }
      return siapMeetingJson_(generateSiapMeeting_(generatedMeeting));
    }

    throw new Error('Aksi Siap Meeting tidak dikenal.');
  } catch (error) {
    console.error('[SIAP MEETING] Web App failed:', error);
    return siapMeetingJson_({
      ok: false,
      error: error && error.message ? String(error.message) : 'Siap Meeting gagal diproses.',
    });
  }
}

function ensureSiapMeetingDatabase_(satker) {
  var properties = PropertiesService.getScriptProperties();
  var databaseName = 'SIAP MEETING - ' + satker;
  var folderId = String(properties.getProperty('SIAP_MEETING_DATABASE_FOLDER_ID') || '').trim();
  var spreadsheet;

  if (folderId) {
    var folder = DriveApp.getFolderById(folderId);
    var matches = folder.getFilesByName(databaseName);
    if (matches.hasNext()) {
      spreadsheet = SpreadsheetApp.openById(matches.next().getId());
    } else {
      spreadsheet = SpreadsheetApp.create(databaseName);
      var createdFile = DriveApp.getFileById(spreadsheet.getId());
      folder.addFile(createdFile);
      DriveApp.getRootFolder().removeFile(createdFile);
    }
  } else {
    var files = DriveApp.getFilesByName(databaseName);
    if (files.hasNext()) {
      spreadsheet = SpreadsheetApp.openById(files.next().getId());
    } else {
      spreadsheet = SpreadsheetApp.create(databaseName);
    }
  }

  var sheet = ensureSiapMeetingSheet_(spreadsheet.getId());
  return {
    ok: true,
    spreadsheetId: spreadsheet.getId(),
    name: spreadsheet.getName(),
    webViewLink: 'https://docs.google.com/spreadsheets/d/' + spreadsheet.getId() + '/edit',
  };
}

function ensureSiapMeetingSheet_(spreadsheetId) {
  var spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  var sheet = spreadsheet.getSheetByName('Sheet1') || spreadsheet.insertSheet('Sheet1');
  var firstRow = sheet.getRange(1, 1, 1, SIAP_MEETING_HEADERS.length).getValues()[0];
  if (String(firstRow[0]).trim() !== SIAP_MEETING_HEADERS[0]) {
    sheet.getRange(1, 1, 1, SIAP_MEETING_HEADERS.length).setValues([SIAP_MEETING_HEADERS]);
  }
  return sheet;
}

function listSiapMeetings_(spreadsheetId, satker) {
  var sheet = ensureSiapMeetingSheet_(spreadsheetId);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, SIAP_MEETING_HEADERS.length).getValues();
  var meetings = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (String(row[1]).trim() !== satker || !row[0]) continue;
    try {
      var meeting = JSON.parse(String(row[8] || '{}'));
      meeting.id = meeting.id || String(row[0]);
      meeting.revision = Number(row[9] || meeting.revision || 0);
      meeting.__rowNumber = i + 2;
      meetings.push(meeting);
    } catch (error) {
      console.error('[SIAP MEETING] Invalid JSON at row ' + (i + 2), error);
    }
  }
  return meetings.sort(function (a, b) {
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
}

function saveSiapMeeting_(spreadsheetId, satker, meeting) {
  var sheet = ensureSiapMeetingSheet_(spreadsheetId);
  var id = String(meeting.id || '').trim();
  var revision = Number(meeting.revision || 0);
  if (!id) throw new Error('ID meeting tidak valid.');
  if (!String(meeting.name || '').trim()) throw new Error('Nama kegiatan wajib diisi.');

  var lastRow = sheet.getLastRow();
  var values = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, SIAP_MEETING_HEADERS.length).getValues()
    : [];

  var targetRow = 0;
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim() === id && String(values[i][1]).trim() === satker) {
      targetRow = i + 2;
      break;
    }
  }

  if (targetRow) {
    var storedRevision = Number(values[targetRow - 2][9] || 0);
    if (storedRevision !== revision) {
      throw new Error('Data meeting berubah. Muat ulang sebelum menyimpan.');
    }
  }

  meeting.revision = targetRow ? revision + 1 : revision + 1;
  meeting.updatedAt = new Date().toISOString();
  meeting.__rowNumber = targetRow || lastRow + 1;
  meeting.satker = satker;

  var row = [
    id,
    satker,
    String(meeting.name || '').trim(),
    String(meeting.number || '').trim(),
    String(meeting.start || '').trim(),
    String(meeting.end || '').trim(),
    String(meeting.venue || meeting.location || '').trim(),
    String(meeting.responsible || '').trim(),
    JSON.stringify(meeting),
    meeting.revision,
    meeting.updatedAt,
  ];

  if (targetRow) {
    sheet.getRange(targetRow, 1, 1, SIAP_MEETING_HEADERS.length).setValues([row]);
  } else {
    sheet.appendRow(row);
    targetRow = sheet.getLastRow();
  }
  meeting.__rowNumber = targetRow;
  return { ok: true, revision: meeting.revision, meeting: meeting };
}

function deleteSiapMeeting_(spreadsheetId, satker, id, rowNumber) {
  var sheet = ensureSiapMeetingSheet_(spreadsheetId);
  var lastRow = sheet.getLastRow();
  var targetRow = rowNumber > 1 && rowNumber <= lastRow ? rowNumber : 0;

  if (targetRow) {
    var row = sheet.getRange(targetRow, 1, 1, SIAP_MEETING_HEADERS.length).getValues()[0];
    if (String(row[0]).trim() === id && String(row[1]).trim() === satker) {
      sheet.deleteRow(targetRow);
      return;
    }
  }

  if (lastRow >= 2) {
    var values = sheet.getRange(2, 1, lastRow - 1, SIAP_MEETING_HEADERS.length).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0]).trim() === id && String(values[i][1]).trim() === satker) {
        sheet.deleteRow(i + 2);
        return;
      }
    }
  }
  throw new Error('Meeting tidak ditemukan.');
}

function generateSiapMeeting_(meeting) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return generateSiapMeetingLocked_(meeting);
  } finally {
    lock.releaseLock();
  }
}

function generateSiapMeetingLocked_(meeting) {
  var meetingId = String(meeting.id || '').trim();
  if (!meetingId) throw new Error('ID meeting wajib diisi untuk membuat dokumen.');
  var properties = PropertiesService.getScriptProperties();
  var folderId = String(properties.getProperty('SIAP_MEETING_OUTPUT_FOLDER_ID') || SIAP_MEETING_OUTPUT_FOLDER_ID).trim();
  if (!folderId) throw new Error('Folder output Siap Meeting belum dikonfigurasi.');
  var documents = Array.isArray(meeting.documents) ? meeting.documents : ['Daftar Hadir'];
  var selected = {};
  for (var i = 0; i < documents.length; i++) selected[documents[i]] = true;

  if ((selected['Daftar Hadir'] || selected['Lampiran LHP'])
      && (!String(meeting.organizer || '').trim() || !String(meeting.organizerNip || '').trim())) {
    throw new Error('Nama dan NIP Pembuat Daftar wajib diisi.');
  }
  if (selected['KENDIS']
      && (!String(meeting.responsible || '').trim() || !String(meeting.responsibleNip || '').trim())) {
    throw new Error('Nama dan NIP Kepala Kantor/Penanggung jawab wajib diisi.');
  }
  if (selected['D-RIIL']
      && (!String(meeting.ppk || '').trim() || !String(meeting.ppkNip || '').trim())) {
    throw new Error('Nama dan NIP Pejabat Pembuat Komitmen wajib diisi.');
  }

  var folder = DriveApp.getFolderById(folderId);
  var safeName = String(meeting.name || 'Siap Meeting')
    .replace(/[\\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  var dateLabel = String(meeting.start || '').trim();
  var outputName = safeName + (dateLabel ? ' - ' + dateLabel : '');
  var markerName = outputName + ' [SIM-' + meetingId + ']';
  var propertyKey = 'SIAP_MEETING_FILE_' + meetingId.replace(/[^A-Za-z0-9_-]/g, '_');
  var spreadsheetId = String(properties.getProperty(propertyKey) || meeting.generatedFileId || '').trim();
  var spreadsheet;
  if (spreadsheetId) {
    spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  } else {
    var matchingFiles = folder.getFilesByName(markerName);
    if (matchingFiles.hasNext()) {
      var matchingFile = matchingFiles.next();
      spreadsheet = SpreadsheetApp.openById(matchingFile.getId());
    } else {
      spreadsheet = SpreadsheetApp.create(markerName);
      var newFile = DriveApp.getFileById(spreadsheet.getId());
      folder.addFile(newFile);
      DriveApp.getRootFolder().removeFile(newFile);
    }
    properties.setProperty(propertyKey, spreadsheet.getId());
  }
  var copied = DriveApp.getFileById(spreadsheet.getId());

  var sheet1 = spreadsheet.getSheets()[0];
  sheet1.setName('DAFTAR HADIR');
  if (selected['Daftar Hadir']) buildDaftarHadirSheet_(sheet1, meeting);
  else spreadsheet.deleteSheet(sheet1);

  if (selected['Undangan']) {
    var undanganSheet = spreadsheet.getSheetByName('undangan') || spreadsheet.insertSheet('undangan');
    buildUndanganSheet_(undanganSheet, meeting);
  }
  if (selected['KENDIS']) {
    var kendisSheet = spreadsheet.getSheetByName('KENDIS') || spreadsheet.insertSheet('KENDIS');
    buildKendisSheet_(kendisSheet, meeting);
  }
  if (selected['D-RIIL']) {
    var driilSheet = spreadsheet.getSheetByName('D-RIIL') || spreadsheet.insertSheet('D-RIIL');
    buildDriilSheet_(driilSheet, meeting);
  }
  if (selected['Lampiran LHP']) {
    var lampSheet = spreadsheet.getSheetByName('LAMP LHP') || spreadsheet.insertSheet('LAMP LHP');
    buildLampLhpSheet_(lampSheet, meeting);
  }

  var preferred = selected['Daftar Hadir'] ? 'DAFTAR HADIR'
    : selected['Undangan'] ? 'undangan'
    : selected['KENDIS'] ? 'KENDIS'
    : selected['D-RIIL'] ? 'D-RIIL'
    : selected['Lampiran LHP'] ? 'LAMP LHP'
    : '';
  if (preferred) {
    var active = spreadsheet.getSheetByName(preferred);
    if (active) spreadsheet.setActiveSheet(active);
  }

  SpreadsheetApp.flush();
  copied.setName(outputName);
  return {
    ok: true,
    id: copied.getId(),
    name: copied.getName(),
    webViewLink: 'https://docs.google.com/spreadsheets/d/' + copied.getId() + '/edit',
  };
}

function resetSheet_(sheet) {
  sheet.clear();
  sheet.getDataRange().breakApart();
  sheet.setFrozenRows(0);
  sheet.setFrozenColumns(0);
  return sheet;
}

function configureColumns_(sheet, widths) {
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }
  var extraColumns = sheet.getMaxColumns() - widths.length;
  if (extraColumns > 0) sheet.deleteColumns(widths.length + 1, extraColumns);
}

function styleBase_(sheet, rowCount, columnCount) {
  sheet.getRange(1, 1, rowCount, columnCount)
    .setFontFamily('Calibri')
    .setFontSize(10);
}

function styleTitle_(sheet, rangeA1, fontSize) {
  var range = sheet.getRange(rangeA1);
  range.setFontFamily('Calibri');
  range.setFontSize(fontSize || 12);
  range.setFontWeight('bold');
  range.setHorizontalAlignment('center');
  range.setVerticalAlignment('bottom');
  range.setWrap(true);
  return range;
}

function styleTable_(sheet, startRow, rowCount, columnCount) {
  if (rowCount < 1) return;
  var range = sheet.getRange(startRow, 1, rowCount, columnCount);
  range.setFontFamily('Calibri');
  range.setFontSize(10);
  range.setVerticalAlignment('middle');
  range.setWrap(true);
  range.setBorder(true, true, true, true, true, true);
}

function styleHeader_(sheet, rangeA1) {
  sheet.getRange(rangeA1)
    .setBackground('#d3d3d3')
    .setFontFamily('Calibri')
    .setFontSize(10)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
}

function signatoryDetails_(name, nip) {
  var cleanName = String(name || '').trim();
  var cleanNip = String(nip || '').trim();
  return cleanName + (cleanNip ? '\nNIP. ' + cleanNip : '');
}

function setSignatoryText_(range, prefix, name, nip) {
  var cleanName = String(name || '').trim();
  var text = prefix + signatoryDetails_(cleanName, nip);
  if (!cleanName) {
    range.setValue(prefix.trim());
    return;
  }
  var nameStyle = SpreadsheetApp.newTextStyle()
    .setBold(true)
    .setUnderline(true)
    .build();
  var richText = SpreadsheetApp.newRichTextValue()
    .setText(text)
    .setTextStyle(prefix.length, prefix.length + cleanName.length, nameStyle)
    .build();
  range.setRichTextValue(richText);
}

function buildDaftarHadirSheet_(sheet, meeting) {
  resetSheet_(sheet);
  sheet.setName('DAFTAR HADIR');
  sheet.setHiddenGridlines(true);
  configureColumns_(sheet, [34, 178, 148, 173, 32, 114, 32, 114]);

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var startRow = 9;
  var footerRow = startRow + participants.length + 1;
  styleBase_(sheet, footerRow, 8);
  var satkerTitle = formatSatkerTitle_(meeting.satkerName || meeting.satker || '');
  sheet.getRange('A1:H1').merge();
  styleTitle_(sheet, 'A1:H1', 12);
  sheet.getRange('A1').setValue(
    'DAFTAR HADIR ' + String(meeting.name || '').trim().toUpperCase() + '\n' + satkerTitle
  );

  sheet.getRange('B3').setValue('Tempat');
  sheet.getRange('B4').setValue('Hari / Tanggal');
  sheet.getRange('B5').setValue('Waktu');
  sheet.getRange('C3').setValue(formatMetadataValue_(formatSatkerDisplay_(meeting.venue || meeting.location || '')));
  sheet.getRange('C4').setValue(formatMetadataValue_(formatIndonesianDate_(meeting.start)));
  sheet.getRange('C5').setValue(formatMetadataValue_(meeting.time));
  sheet.getRange('C3:C5').setHorizontalAlignment('left');

  sheet.getRange('A8').setValue('No');
  sheet.getRange('B8').setValue('Nama Petugas');
  sheet.getRange('C8').setValue('Asal Kecamatan');
  sheet.getRange('D8').setValue('Jabatan');
  sheet.getRange('E8:H8').merge();
  sheet.getRange('E8').setValue('Tanda Tangan');
  styleTable_(sheet, 8, 1, 8);
  styleHeader_(sheet, 'A8:H8');
  sheet.setRowHeight(8, 27);

  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 4).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
    ]]);
  }
  if (participants.length) {
    styleTable_(sheet, startRow, participants.length, 8);
    sheet.setRowHeights(startRow, participants.length, 21);
  }

  for (var n = 0; n < participants.length; n++) {
    var r = startRow + n;
    if ((n + 1) % 2 === 1) {
      sheet.getRange(r, 5).setValue(n + 1);
      sheet.getRange(r, 6).setValue('....................');
    } else {
      sheet.getRange(r, 7).setValue(n + 1);
      sheet.getRange(r, 8).setValue('....................');
    }
  }

  sheet.getRange(footerRow, 6, 1, 3).merge();
  sheet.getRange(footerRow, 6).setValue(
    formatCityDate_(meeting.start) + '\nPembuat Daftar\n\n\n\n'
    + signatoryDetails_(meeting.organizer, meeting.organizerNip)
  );
  sheet.getRange(footerRow, 6).setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(footerRow, 120);
}

function buildUndanganSheet_(sheet, meeting) {
  resetSheet_(sheet);
  sheet.setName('undangan');
  sheet.setHiddenGridlines(true);
  configureColumns_(sheet, [34, 178, 148, 221]);

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var startRow = 7;
  var lastRow = Math.max(startRow + participants.length - 1, 6);
  styleBase_(sheet, lastRow, 4);

  sheet.getRange('D1').setValue(
    'Lampiran: ' + String(meeting.invitationAttachment || 'Surat Undangan Rapat').trim()
  );
  sheet.getRange('D2').setValue('Nomor: ' + String(meeting.number || '').trim());
  sheet.getRange('D1:D2').setHorizontalAlignment('right');

  sheet.getRange('A4:D4').merge();
  styleTitle_(sheet, 'A4:D4', 12);
  sheet.getRange('A4').setValue(
    'DAFTAR UNDANGAN\nPESERTA ' + String(meeting.name || '').trim().toUpperCase()
    + '\n' + formatSatkerTitle_(meeting.satkerName || meeting.satker || '')
  );

  sheet.getRange('A6').setValue('No');
  sheet.getRange('B6').setValue('Nama Petugas');
  sheet.getRange('C6').setValue('Asal Kecamatan');
  sheet.getRange('D6').setValue('Jabatan');
  styleTable_(sheet, 6, 1, 4);
  styleHeader_(sheet, 'A6:D6');
  sheet.setRowHeight(6, 27);

  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    sheet.getRange(startRow + i, 1, 1, 4).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
    ]]);
  }
  if (participants.length) {
    styleTable_(sheet, startRow, participants.length, 4);
    sheet.setRowHeights(startRow, participants.length, 21);
  }
}

function buildKendisSheet_(sheet, meeting) {
  resetSheet_(sheet);
  sheet.setName('KENDIS');
  sheet.setHiddenGridlines(true);
  configureColumns_(sheet, [34, 178, 173, 173, 159, 32, 114, 32, 114]);

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var startRow = 8;
  var footerDateRow = startRow + participants.length + 1;
  var footerSignatureRow = footerDateRow + 1;
  styleBase_(sheet, footerSignatureRow, 9);

  sheet.getRange('A1:I1').merge();
  styleTitle_(sheet, 'A1:I1', 13);
  sheet.getRange('A1').setValue('DAFTAR PERNYATAAN TIDAK MENGGUNAKAN KENDARAAN DINAS');

  sheet.getRange('A3:I3').merge();
  sheet.getRange('A3').setValue(
    'Yang bertanda tangan di bawah ini menyatakan bahwa dalam melaksanakan perjalanan dinas untuk mengikuti '
    + String(meeting.name || '').trim()
    + ' sesuai dengan Surat Tugas yang berlaku, benar-benar tidak menggunakan kendaraan dinas.'
  );
  sheet.getRange('A3:I3').setFontFamily('Calibri').setFontSize(12).setWrap(true).setVerticalAlignment('bottom');

  sheet.getRange('A5:I5').merge();
  sheet.getRange('A5').setValue(
    'Apabila di kemudian hari terdapat kekeliruan dalam pertanggungjawaban Surat Perjalanan Dinas (SPD) '
    + 'yang mengakibatkan kerugian negara, kami bersedia mempertanggungjawabkannya sesuai dengan ketentuan '
    + 'peraturan perundang-undangan yang berlaku serta mengembalikan biaya transport yang telah diterima ke kas negara.'
  );
  sheet.getRange('A5:I5').setFontFamily('Calibri').setFontSize(12).setFontStyle('italic')
    .setWrap(true).setVerticalAlignment('bottom');

  sheet.getRange('A7').setValue('No');
  sheet.getRange('B7').setValue('Nama Petugas');
  sheet.getRange('C7').setValue('Asal Kecamatan');
  sheet.getRange('D7').setValue('Jabatan');
  sheet.getRange('E7').setValue('Nomor Surat Tugas');
  sheet.getRange('F7:I7').merge();
  sheet.getRange('F7').setValue('Tanda Tangan');
  styleTable_(sheet, 7, 1, 9);
  styleHeader_(sheet, 'A7:I7');
  sheet.setRowHeight(7, 27);

  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 5).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
      String(meeting.number || '').trim(),
    ]]);
  }
  if (participants.length) {
    styleTable_(sheet, startRow, participants.length, 9);
    sheet.setRowHeights(startRow, participants.length, 25);
  }
  for (var n = 0; n < participants.length; n++) {
    var signatureRow = startRow + n;
    var sequence = n + 1;
    if (sequence % 2 === 1) {
      sheet.getRange(signatureRow, 6).setValue(sequence);
      sheet.getRange(signatureRow, 7).setValue('....................');
    } else {
      sheet.getRange(signatureRow, 8).setValue(sequence);
      sheet.getRange(signatureRow, 9).setValue('....................');
    }
  }

  sheet.getRange(footerDateRow, 6, 1, 4).merge();
  sheet.getRange(footerDateRow, 6).setValue(formatCityDate_(meeting.start));
  sheet.getRange(footerDateRow, 6).setHorizontalAlignment('right').setVerticalAlignment('middle');
  sheet.getRange(footerSignatureRow, 6, 1, 4).merge();
  setSignatoryText_(
    sheet.getRange(footerSignatureRow, 6),
    'Mengetahui,\nKepala ' + formatSatkerDisplay_(meeting.satkerName || meeting.satker)
      .replace(/^BPS Kab\s+/i, 'BPS Kabupaten ')
      .replace(/^BPS Prov\s+/i, 'BPS Provinsi ') + '\n\n\n\n\n',
      meeting.responsible,
      meeting.responsibleNip
  );
  sheet.getRange(footerSignatureRow, 6).setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(footerSignatureRow, 175);
}

function buildDriilSheet_(sheet, meeting) {
  resetSheet_(sheet);
  sheet.setName('D-RIIL');
  sheet.setHiddenGridlines(true);
  configureColumns_(sheet, [34, 178, 173, 173, 159, 86, 114, 114, 114, 114]);

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var totalRow = 8 + participants.length;
  var footerDateRow = totalRow + 2;
  var footerSignatureRow = footerDateRow + 1;
  styleBase_(sheet, footerSignatureRow, 10);

  sheet.getRange('A1:F1').merge();
  styleTitle_(sheet, 'A1:F1', 11);
  sheet.getRange('A1').setValue('DAFTAR PENGELUARAN RIIL PERJALANAN DINAS');

  sheet.getRange('A3:F3').merge();
  sheet.getRange('A3').setValue(
    'Yang bertanda tangan di bawah ini menyatakan bahwa biaya transport yang tercantum pada daftar ini benar-benar telah dikeluarkan '
    + 'dalam rangka mengikuti ' + String(meeting.name || '').trim()
    + ' dan tidak dapat diperoleh bukti pengeluaran yang sah.'
  );
  sheet.getRange('A3:F3').setFontFamily('Calibri').setFontSize(11).setWrap(true).setVerticalAlignment('bottom');

  sheet.getRange('A5:F5').merge();
  sheet.getRange('A5').setValue(
    'Apabila di kemudian hari terdapat kelebihan pembayaran, kami bersedia menyetorkan kelebihan tersebut '
    + 'ke Kas Negara sesuai ketentuan yang berlaku.'
  );
  sheet.getRange('A5:F5').setFontFamily('Calibri').setFontSize(11).setFontStyle('italic')
    .setWrap(true).setVerticalAlignment('bottom');

  sheet.getRange('A7').setValue('No');
  sheet.getRange('B7').setValue('Nama Petugas');
  sheet.getRange('C7').setValue('Asal Kecamatan');
  sheet.getRange('D7').setValue('Jabatan');
  sheet.getRange('E7').setValue('Nomor Surat Tugas');
  sheet.getRange('F7').setValue('Transport Pulang -Pergi (Rp)');
  styleTable_(sheet, 7, 1, 6);
  styleHeader_(sheet, 'A7:F7');
  sheet.setRowHeight(7, 63);

  var total = 0;
  sheet.getRange(8, 6, participants.length + 1, 1).setNumberFormat('@');
  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var transport = Number(p.transport || 0);
    total += transport;
    var row = 8 + i;
    sheet.getRange(row, 1, 1, 6).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
      String(meeting.number || '').trim(),
      formatRupiah_(transport),
    ]]);
  }
  if (participants.length) {
    styleTable_(sheet, 8, participants.length, 6);
    sheet.setRowHeights(8, participants.length, 28);
  }

  sheet.getRange(totalRow, 1, 1, 5).merge();
  sheet.getRange(totalRow, 1).setValue('Jumlah');
  sheet.getRange(totalRow, 1).setFontWeight('bold').setHorizontalAlignment('right');
  sheet.getRange(totalRow, 6).setValue(formatRupiah_(total));
  sheet.getRange(totalRow, 1, 1, 6).setBorder(true, true, true, true, true, true)
    .setFontFamily('Calibri').setFontSize(10).setVerticalAlignment('middle');
  sheet.getRange(8, 6, totalRow - 7, 1).setHorizontalAlignment('right');
  sheet.setRowHeight(totalRow, 28);

  sheet.getRange(footerDateRow, 4, 1, 3).merge();
  sheet.getRange(footerDateRow, 4).setValue(formatCityDate_(meeting.start));
  sheet.getRange(footerDateRow, 4).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.getRange(footerSignatureRow, 4, 1, 3).merge();
  setSignatoryText_(
    sheet.getRange(footerSignatureRow, 4),
    'Mengetahui,\na.n. Kuasa Pengguna Anggaran\nPejabat Pembuat Komitmen\n\n\n\n\n',
    meeting.ppk,
    meeting.ppkNip
  );
  sheet.getRange(footerSignatureRow, 4).setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(footerSignatureRow, 175);
}

function buildLampLhpSheet_(sheet, meeting) {
  resetSheet_(sheet);
  sheet.setName('LAMP LHP');
  sheet.setHiddenGridlines(true);
  configureColumns_(sheet, [34, 178, 173, 173, 32, 114, 32, 114]);

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var startRow = 8;
  var footerRow = startRow + participants.length + 1;
  styleBase_(sheet, footerRow, 8);

  sheet.getRange('A1:H1').merge();
  styleTitle_(sheet, 'A1:H1', 12);
  sheet.getRange('A1').setValue(
    'DAFTAR NAMA PELAKSANA PERJALANAN DINAS\n'
    + String(meeting.name || '').toUpperCase() + '\n'
    + formatSatkerTitle_(meeting.satkerName || meeting.satker || '')
  );

  sheet.getRange('B3').setValue('Tempat');
  sheet.getRange('C3').setValue(formatMetadataValue_(formatSatkerDisplay_(meeting.venue || meeting.location || '')));
  sheet.getRange('B4').setValue('Hari / Tanggal');
  sheet.getRange('C4').setValue(formatMetadataValue_(formatIndonesianDate_(meeting.start)));
  sheet.getRange('B5').setValue('Waktu');
  sheet.getRange('C5').setValue(formatMetadataValue_(meeting.time));
  sheet.getRange('C3:C5').setHorizontalAlignment('left');

  sheet.getRange('A7').setValue('No');
  sheet.getRange('B7').setValue('Nama Petugas');
  sheet.getRange('C7').setValue('Asal Kecamatan');
  sheet.getRange('D7').setValue('Jabatan');
  sheet.getRange('E7:H7').merge();
  sheet.getRange('E7').setValue('Tanda Tangan');
  styleTable_(sheet, 7, 1, 8);
  styleHeader_(sheet, 'A7:H7');
  sheet.setRowHeight(7, 27);

  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 4).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
    ]]);
  }
  if (participants.length) {
    styleTable_(sheet, startRow, participants.length, 8);
    sheet.setRowHeights(startRow, participants.length, 21);
  }
  for (var n = 0; n < participants.length; n++) {
    var signatureRow = startRow + n;
    var sequence = n + 1;
    if (sequence % 2 === 1) {
      sheet.getRange(signatureRow, 5).setValue(sequence);
      sheet.getRange(signatureRow, 6).setValue('....................');
    } else {
      sheet.getRange(signatureRow, 7).setValue(sequence);
      sheet.getRange(signatureRow, 8).setValue('....................');
    }
  }

  sheet.getRange(footerRow, 6, 1, 3).merge();
  sheet.getRange(footerRow, 6).setValue(
    formatCityDate_(meeting.start) + '\nPembuat Daftar\n\n\n\n'
    + signatoryDetails_(meeting.organizer, meeting.organizerNip)
  );
  sheet.getRange(footerRow, 6).setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sheet.setRowHeight(footerRow, 120);
}

function fillDaftarHadir_(spreadsheet, meeting) {
  var sheet = spreadsheet.getSheetByName('DAFTAR HADIR');
  if (!sheet) return;

  var satkerTitle = formatSatkerTitle_(meeting.satkerName || meeting.satker || '');
  sheet.getRange('A1').setValue(
    ('DAFTAR HADIR RAPAT/PERTEMUAN - ' + String(meeting.name || '').toUpperCase() + '\n' + satkerTitle).slice(0, 500)
  );
  sheet.getRange('C2').setValue(formatMetadataValue_(formatSatkerDisplay_(meeting.satkerName || meeting.venue || meeting.location || '')));
  sheet.getRange('C3').setValue(formatMetadataValue_(formatIndonesianDate_(meeting.start)));
  sheet.getRange('C4').setValue(formatMetadataValue_(meeting.time));
  sheet.getRange('C2:C4').setHorizontalAlignment('left');

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var startRow = 9;
  var lastRow = 65;
  sheet.getRange(startRow, 1, lastRow - startRow + 1, 8).clearContent();
  sheet.getRange(startRow, 1, lastRow - startRow + 1, 8).setBorder(true, true, true, true, true, true);

  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 4).setValues([[
      i + 1, String(p.name || '').trim(), String(p.address || p.unit || '').trim(), String(p.role || '').trim(),
    ]]);
  }
  for (var n = 0; n < lastRow - startRow + 1; n++) {
    var signatureRow = startRow + n;
    var sequence = n + 1;
    if (sequence % 2 === 1) {
      sheet.getRange(signatureRow, 5).setValue(sequence);
      sheet.getRange(signatureRow, 6).setValue('....................');
    } else {
      sheet.getRange(signatureRow, 7).setValue(sequence);
      sheet.getRange(signatureRow, 8).setValue('....................');
    }
  }
}

function fillMeetingSheet_(spreadsheet, sheetName, meeting, title) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) return;

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var firstAddress = participants.length ? String(participants[0].address || '').trim() : '';
  var addressCode = firstAddress || String(meeting.address || '').trim();

  if (sheetName === 'KENDIS') {
    replaceMergedText_(sheet, 'A1:I1',
      'DAFTAR PERNYATAAN TIDAK MENGGUNAKAN KENDARAAN DINAS'
    );
    replaceMergedText_(sheet, 'A3:I5',
      'Yang bertanda tangan di bawah ini menyatakan bahwa dalam melaksanakan perjalanan dinas untuk mengikuti '
      + String(meeting.name || '').trim()
      + ' sesuai dengan Surat Tugas yang berlaku, benar-benar tidak menggunakan kendaraan dinas.'
    );
    fillKendisRows_(sheet, meeting, 8, 57);
  }

  if (sheetName === 'D-RIIL') {
    replaceMergedText_(sheet, 'A1:I1',
      'DAFTAR PENGELUARAN RIIL PERJALANAN DINAS'
    );
    replaceMergedText_(sheet, 'A3:I5',
      'Yang bertanda tangan di bawah ini menyatakan bahwa biaya transport yang tercantum pada daftar ini benar-benar telah dikeluarkan '
      + 'dalam rangka mengikuti ' + String(meeting.name || '').trim()
      + ' dan tidak dapat diperoleh bukti pengeluaran yang sah.'
    );
    fillDriilRows_(sheet, meeting, 8, 57);
  }
}

function fillLampLhp_(spreadsheet, meeting) {
  var sheet = spreadsheet.getSheetByName('LAMP LHP');
  if (!sheet) return;

  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var addressCode = participants.length ? String(participants[0].address || '').trim() : String(meeting.address || '').trim();
  replaceMergedText_(sheet, 'A1:H3',
    'DAFTAR NAMA PELAKSANA PERJALANAN DINAS\n'
    + String(meeting.name || '').toUpperCase() + '\n'
    + formatSatkerTitle_(meeting.satkerName || meeting.satker || '')
    + (addressCode ? ' ' + addressCode : '')
  );
  sheet.getRange('A4:C7').clearContent();
  sheet.getRange('B4').setValue('Tempat');
  sheet.getRange('C4').setValue(formatMetadataValue_(formatSatkerDisplay_(meeting.venue || meeting.location || '')));
  sheet.getRange('B5').setValue('Hari / Tanggal');
  sheet.getRange('C5').setValue(formatMetadataValue_(formatIndonesianDate_(meeting.start)));
  sheet.getRange('B6').setValue('Waktu');
  sheet.getRange('C6').setValue(formatMetadataValue_(meeting.time));
  sheet.getRange('C4:C6').setHorizontalAlignment('left');
  sheet.getRange('A7:D7').clearContent();
  sheet.getRange('A7').setValue('No');
  sheet.getRange('B7').setValue('Nama Petugas');
  sheet.getRange('C7').setValue('Asal Kecamatan');
  sheet.getRange('D7').setValue('Jabatan');
  sheet.getRange('E7:I7').breakApart();
  sheet.getRange('E7:I7').merge();
  sheet.getRange('E7').setValue('Tanda Tangan');
  fillLampRows_(sheet, meeting, 8, 57);
}

function replaceMergedText_(sheet, rangeA1, text) {
  var range = sheet.getRange(rangeA1);
  range.breakApart();
  range.merge();
  range.clearContent();
  range.setValue(text);
  range.setWrap(true);
  range.setHorizontalAlignment('center');
  range.setVerticalAlignment('middle');
}

function clearTemplateRows_(sheet, startRow, lastRow, columnCount) {
  sheet.getRange(startRow, 1, lastRow - startRow + 1, columnCount).clearContent();
  sheet.getRange(startRow, 1, lastRow - startRow + 1, columnCount).setBorder(true, true, true, true, true, true);
}

function setAlternatingSignature_(sheet, startRow, lastRow) {
  for (var n = 0; n < lastRow - startRow + 1; n++) {
    var row = startRow + n;
    var sequence = n + 1;
    if (sequence % 2 === 1) {
      sheet.getRange(row, 6).setValue(sequence);
      sheet.getRange(row, 7).setValue('....................');
    } else {
      sheet.getRange(row, 8).setValue(sequence);
      sheet.getRange(row, 9).setValue('....................');
    }
  }
}

function fillKendisRows_(sheet, meeting, startRow, lastRow) {
  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  clearTemplateRows_(sheet, startRow, 100, 9);
  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 5).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
      String(meeting.number || '').trim(),
    ]]);
  }
  setAlternatingSignature_(sheet, startRow, lastRow);
}

function fillDriilRows_(sheet, meeting, startRow, lastRow) {
  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  sheet.getRange(8, 1, 93, 10).clearContent();
  sheet.getRange(8, 6, 56, 1).setNumberFormat('@');
  var total = 0;
  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    var transport = Number(p.transport || 0);
    total += transport;
    sheet.getRange(row, 6).setNumberFormat('@');
    sheet.getRange(row, 1, 1, 6).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
      String(meeting.number || '').trim(),
      transport ? formatRupiah_(transport) : '',
    ]]);
  }
  sheet.getRange(63, 6).setNumberFormat('@');
  sheet.getRange(63, 6).setValue(formatRupiah_(total));
  sheet.getRange(8, 6, 56, 1).setHorizontalAlignment('right');
  sheet.getRange(64, 3).setValue(formatIndonesianLongDate_(meeting.start));
  sheet.getRange(65, 3).setValue('Mengetahui,\na.n. Kuasa Pengguna Anggaran\nPejabat Pembuat Komitmen');
  sheet.getRange(68, 3).setValue(signatoryDetails_(meeting.ppk, meeting.ppkNip));
}

function fillLampRows_(sheet, meeting, startRow, lastRow) {
  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  sheet.getRange(8, 1, 93, 8).clearContent();
  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 4).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
    ]]);
  }
  for (var n = 0; n < lastRow - startRow + 1; n++) {
    var signatureRow = startRow + n;
    var sequence = n + 1;
    if (sequence % 2 === 1) {
      sheet.getRange(signatureRow, 5).setValue(sequence);
      sheet.getRange(signatureRow, 6).setValue('....................');
    } else {
      sheet.getRange(signatureRow, 7).setValue(sequence);
      sheet.getRange(signatureRow, 8).setValue('....................');
    }
  }
}

function fillParticipantRows_(sheet, meeting, startRow) {
  var participants = Array.isArray(meeting.participants) ? meeting.participants : [];
  var lastRow = Math.max(startRow + participants.length - 1, startRow + 7);
  sheet.getRange(startRow, 1, lastRow - startRow + 1, 8).clearContent();
  for (var i = 0; i < participants.length; i++) {
    var p = participants[i];
    var row = startRow + i;
    sheet.getRange(row, 1, 1, 8).setValues([[
      i + 1,
      String(p.name || '').trim(),
      String(p.address || p.unit || '').trim(),
      String(p.role || '').trim(),
      String(p.identity || '').trim(),
      String(p.unit || '').trim(),
      String(p.note || '').trim(),
      '',
    ]]);
  }
  sheet.getRange(startRow, 1, lastRow - startRow + 1, 8).setBorder(true, true, true, true, true, true);
}

function hideSheetIfExists_(spreadsheet, sheetName) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (sheet) sheet.hideSheet();
}

function formatMeetingDate_(date) {
  return String(date || '').trim();
}

function formatMetadataValue_(value) {
  var text = String(value || '').trim();
  return text ? ': ' + text : '';
}

function formatCityDate_(value) {
  var text = String(value || '').trim();
  var parts = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return text;
  var months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return 'Majalengka, ' + Number(parts[3]) + ' ' + months[Number(parts[2]) - 1] + ' ' + parts[1];
}

function formatIndonesianDate_(value) {
  var text = String(value || '').trim();
  if (!text) return '';
  var parts = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return text;
  var date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  var weekdays = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return weekdays[date.getDay()] + ', ' + date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear();
}

function formatIndonesianLongDate_(value) {
  var text = String(value || '').trim();
  var parts = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return text;
  var months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return 'Majalengka, ' + Number(parts[3]) + ' ' + months[Number(parts[2]) - 1] + ' ' + parts[1];
}

function formatSatkerDisplay_(value) {
  return String(value || '')
    .replace(/^BPS\s+Kab\.\s*/i, 'BPS Kab ')
    .replace(/^BPS\s+Prov\.\s*/i, 'BPS Prov ');
}

function formatSatkerTitle_(value) {
  var text = String(value || '').trim();
  if (!text) return '';
  var match = text.match(/^BPS\s+(Kab(?:upaten|\.)?|Prov(?:insi|\.)?)\s+(.+)$/i);
  if (!match) return text;
  var type = /^Kab/i.test(match[1]) ? 'KABUPATEN' : 'PROVINSI';
  return 'BADAN PUSAT STATISTIK ' + type + ' ' + match[2].toUpperCase();
}

function formatRupiah_(value) {
  var number = Number(value || 0);
  if (!Number.isFinite(number)) return '';
  var integer = Math.max(0, Math.round(number));
  var raw = String(integer);
  var result = '';
  while (raw.length > 3) {
    result = '.' + raw.slice(-3) + result;
    raw = raw.slice(0, -3);
  }
  return raw + result;
}

function siapMeetingJson_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
