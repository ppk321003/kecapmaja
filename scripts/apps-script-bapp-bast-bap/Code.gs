const BAPP_AUTOMATION_CONFIG = Object.freeze({
  spreadsheetId: '1eIXs4Y7X9rMf_3dngJCkVrcWIvnWDI_fazXX_i85F7o',
  sheetName: 'Sheet1',
  templateId: '1_WQ9IDEtfKnV8saQTmeB6NSn2fEp-NJWWzxlGbBU-no',
  outputFolderId: '1AizjRWCIM7wLRUmDuWQEH3fCL4UHwwq3',
  timeZone: 'Asia/Jakarta',
  firstDataRow: 2,
  linkColumn: 37,
  statusColumn: 38,
  statusHeader: 'Status Generator',
  maxRowsPerRun: 5,
});

const BAPP_REQUIRED_HEADERS = [
  'ID',
  'Nomor BAPP',
  'Tanggal BAPP',
  'Nomor BAST',
  'Tanggal BAST',
  'Nomor BAP',
  'Tanggal BAP',
  'Metode Pemilihan',
  'Paket Pengadaan',
  'Nomor Surat Jalan',
  'Nomor Invoice',
  'Tanggal Invoice',
  'Nomor Kwitansi',
  'Tanggal Kwitansi',
  'Tanggal Pengiriman',
  'Nama Penerima Barang',
  'NIP Penerima/Pemeriksa',
  'Jabatan Penerima/Pemeriksa',
  'Nama Pejabat BPS',
  'NIP Pejabat BPS',
  'Jabatan Pejabat BPS',
  'Nama Penyedia',
  'Penanggung Jawab Penyedia',
  'Jabatan Penanggung Jawab Penyedia',
  'NIK/NPWP Penyedia',
  'Alamat Penyedia',
  'Rincian Barang (JSON)',
  'Potongan/Diskon',
  'Ongkos Kirim/Biaya Layanan Tambahan',
];

const BAPP_MONTHS = [
  'januari', 'februari', 'maret', 'april', 'mei', 'juni',
  'juli', 'agustus', 'september', 'oktober', 'november', 'desember',
];

const BAPP_WEEKDAYS = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu',
];

function installBappBastBapAutomation() {
  const sheet = getBappSheet_();
  validateHeaders_(sheet);

  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'processBappBastBapRows')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));

  // Sheet API writes do not fire onEdit, so a clock trigger checks for new rows.
  ScriptApp.newTrigger('processBappBastBapRows')
    .timeBased()
    .everyMinutes(1)
    .create();
}

function processBappBastBapRows() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;

  try {
    const sheet = getBappSheet_();
    const headerMap = validateHeaders_(sheet);
    const lastRow = sheet.getLastRow();
    if (lastRow < BAPP_AUTOMATION_CONFIG.firstDataRow) return;

    const rows = sheet
      .getRange(1, 1, lastRow, BAPP_AUTOMATION_CONFIG.statusColumn)
      .getValues();
    let processedCount = 0;

    for (let index = BAPP_AUTOMATION_CONFIG.firstDataRow - 1; index < rows.length; index += 1) {
      if (processedCount >= BAPP_AUTOMATION_CONFIG.maxRowsPerRun) break;

      const row = rows[index];
      const sheetRow = index + 1;
      const link = String(row[BAPP_AUTOMATION_CONFIG.linkColumn - 1] || '').trim();
      const status = String(row[BAPP_AUTOMATION_CONFIG.statusColumn - 1] || '').trim();

      if (isAlreadyGenerated_(link, status)) {
        if (link && status.toLowerCase() !== 'generated') {
          sheet.getRange(sheetRow, BAPP_AUTOMATION_CONFIG.statusColumn).setValue('Generated');
        }
        continue;
      }

      if (/^error:/i.test(status)) continue;
      if (isRecentProcessingStatus_(status)) continue;
      if (row.slice(0, BAPP_AUTOMATION_CONFIG.linkColumn - 1).every(isBlank_)) continue;

      processedCount += 1;
      sheet.getRange(sheetRow, BAPP_AUTOMATION_CONFIG.statusColumn)
        .setValue(`Processing:${Date.now()}`);
      SpreadsheetApp.flush();

      try {
        const record = parseRecord_(row, headerMap);
        const documentUrl = createOrRecoverDocument_(record);
        sheet.getRange(sheetRow, BAPP_AUTOMATION_CONFIG.linkColumn).setValue(documentUrl);
        sheet.getRange(sheetRow, BAPP_AUTOMATION_CONFIG.statusColumn).setValue('Generated');
        SpreadsheetApp.flush();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const statusMessage = `Error: ${message}`.slice(0, 450);
        sheet.getRange(sheetRow, BAPP_AUTOMATION_CONFIG.statusColumn).setValue(statusMessage);
        console.error(`BAPP generator failed on row ${sheetRow}: ${message}`);
      }
    }
  } finally {
    lock.releaseLock();
  }
}

function getBappSheet_() {
  const spreadsheet = SpreadsheetApp.openById(BAPP_AUTOMATION_CONFIG.spreadsheetId);
  const sheet = spreadsheet.getSheetByName(BAPP_AUTOMATION_CONFIG.sheetName);
  if (!sheet) throw new Error(`Sheet "${BAPP_AUTOMATION_CONFIG.sheetName}" tidak ditemukan.`);
  return sheet;
}

function validateHeaders_(sheet) {
  const headers = sheet
    .getRange(1, 1, 1, BAPP_AUTOMATION_CONFIG.statusColumn)
    .getDisplayValues()[0]
    .map((value) => String(value || '').trim());

  if (headers[BAPP_AUTOMATION_CONFIG.linkColumn - 1] !== 'Link Google Doc') {
    throw new Error('Kolom AK harus memiliki header "Link Google Doc".');
  }

  if (!headers[BAPP_AUTOMATION_CONFIG.statusColumn - 1]) {
    sheet.getRange(1, BAPP_AUTOMATION_CONFIG.statusColumn)
      .setValue(BAPP_AUTOMATION_CONFIG.statusHeader);
  }

  const headerMap = Object.create(null);
  headers.forEach((header, index) => {
    if (header) headerMap[header] = index;
  });
  const missing = BAPP_REQUIRED_HEADERS.filter((header) => headerMap[header] === undefined);
  if (missing.length) {
    throw new Error(`Header Sheet1 tidak lengkap: ${missing.join(', ')}.`);
  }
  return headerMap;
}

function parseRecord_(row, headerMap) {
  const value = (header) => row[headerMap[header]];
  const stringValue = (header) => String(value(header) === null ? '' : value(header) || '').trim();
  const moneyValue = (header) => {
    const amount = Number(value(header) || 0);
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new Error(`Nilai "${header}" harus berupa bilangan bulat nonnegatif.`);
    }
    return amount;
  };

  let items;
  try {
    items = JSON.parse(String(value('Rincian Barang (JSON)') || ''));
  } catch (error) {
    throw new Error('Rincian Barang (JSON) tidak dapat dibaca.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Rincian barang kosong.');
  }
  items = items.map((item, index) => {
    const quantity = Number(item && item.quantity);
    const unitPrice = Number(item && item.unitPrice);
    if (
      !item
      || typeof item.name !== 'string'
      || typeof item.specification !== 'string'
      || typeof item.unit !== 'string'
      || !Number.isSafeInteger(quantity)
      || quantity <= 0
      || !Number.isSafeInteger(unitPrice)
      || unitPrice < 0
    ) {
      throw new Error(`Rincian barang ke-${index + 1} tidak valid.`);
    }
    return {
      name: item.name.trim(),
      specification: item.specification.trim(),
      quantity,
      unit: item.unit.trim(),
      unitPrice,
    };
  });

  const products = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const discount = moneyValue('Potongan/Diskon');
  const additionalCost = moneyValue('Ongkos Kirim/Biaya Layanan Tambahan');
  const payment = products - discount + additionalCost;
  if (
    !Number.isSafeInteger(products)
    || !Number.isSafeInteger(quantity)
    || !Number.isSafeInteger(payment)
    || payment < 0
  ) {
    throw new Error('Total pembayaran atau jumlah barang tidak valid.');
  }

  const dateParts = {
    bapp: getDateParts_(value('Tanggal BAPP')),
    bast: getDateParts_(value('Tanggal BAST')),
    bap: getDateParts_(value('Tanggal BAP')),
    delivery: getDateParts_(value('Tanggal Pengiriman')),
    invoice: getDateParts_(value('Tanggal Invoice')),
    receipt: getDateParts_(value('Tanggal Kwitansi')),
  };

  const numbers = {
    bapp: stringValue('Nomor BAPP'),
    bast: stringValue('Nomor BAST'),
    bap: stringValue('Nomor BAP'),
  };
  if (!numbers.bapp || !numbers.bast || !numbers.bap) {
    throw new Error('Nomor BAPP, BAST, dan BAP harus terisi.');
  }

  const placeholders = {
    'no-bapp': numbers.bapp,
    'no-bast': numbers.bast,
    'no-bap': numbers.bap,
    'metode pemilihan': stringValue('Metode Pemilihan'),
    paket: stringValue('Paket Pengadaan'),
    'hari-bapp': dateParts.bapp.dayName,
    'tanggal-bapp huruf': dateParts.bapp.dateWords,
    'tanggal-bapp': dateParts.bapp.dateLong,
    'hari-bast': dateParts.bast.dayName,
    'tanggal-bast huruf': dateParts.bast.dateWords,
    'tanggal-bast': dateParts.bast.dateLong,
    'hari-bayar': dateParts.bap.dayName,
    'tanggal-bayar-huruf': dateParts.bap.dateWords,
    'tanggal-kirim': dateParts.delivery.dateLong,
    'no-jalan': stringValue('Nomor Surat Jalan'),
    'no-inv': stringValue('Nomor Invoice'),
    tanggal: dateParts.invoice.dateLong,
    'nomor-kui': stringValue('Nomor Kwitansi'),
    'tanggal-kui': dateParts.receipt.dateLong,
    penerima: stringValue('Nama Penerima Barang'),
    'jab-penerima': stringValue('Jabatan Penerima/Pemeriksa'),
    'nip-penerima': stringValue('NIP Penerima/Pemeriksa'),
    pihak1: stringValue('Nama Pejabat BPS'),
    nip1: stringValue('NIP Pejabat BPS'),
    jabatan1: stringValue('Jabatan Pejabat BPS'),
    pihak2: stringValue('Penanggung Jawab Penyedia'),
    jabatan2: stringValue('Jabatan Penanggung Jawab Penyedia'),
    'nik-npwp2': stringValue('NIK/NPWP Penyedia'),
    alamat2: stringValue('Alamat Penyedia'),
    usahapihak2: stringValue('Nama Penyedia'),
    bank2: '',
    rekening2: '',
    'nama-rekening2': '',
    'jml-barang': String(quantity),
    'terbilang-jml-barang': numberToWords_(quantity),
    total: formatRupiah_(payment),
    'terbilang-total': `${numberToWords_(payment)} rupiah`,
    diskon: formatRupiah_(discount),
    ongkos: formatRupiah_(additionalCost),
    'harga-produk': formatRupiah_(products),
  };

  return {
    rowId: stringValue('ID'),
    numbers,
    items,
    placeholders,
    totals: { products, payment, quantity, discount, additionalCost },
  };
}

function createOrRecoverDocument_(record) {
  if (!record.rowId) throw new Error('ID rekam data kosong.');

  const safeNumber = sanitizeFilePart_(record.numbers.bapp);
  const safeId = sanitizeFilePart_(record.rowId);
  const fileName = `BAPP_BAST_BAP_${safeNumber}_${safeId}`;
  const completionMarker = `BAPP_BAST_BAP_ROW:${record.rowId}:GENERATED`;
  const folder = DriveApp.getFolderById(BAPP_AUTOMATION_CONFIG.outputFolderId);
  const existingFiles = folder.getFilesByName(fileName);

  if (existingFiles.hasNext()) {
    const existing = existingFiles.next();
    if (existing.getDescription() === completionMarker) return existing.getUrl();
    existing.setTrashed(true);
  }

  const template = DriveApp.getFileById(BAPP_AUTOMATION_CONFIG.templateId);
  const outputFile = template.makeCopy(fileName, folder);
  let document;
  try {
    document = DocumentApp.openById(outputFile.getId());
    const body = document.getBody();

    replaceLiteral_(body, '<<terbilang-<<jml-barang>>', record.placeholders['terbilang-jml-barang']);
    replaceLiteral_(body, '<<item>', '<<spesifikasi>>');
    expandItemRows_(body, record.items);
    replacePaymentComponents_(body, record.placeholders);

    Object.keys(record.placeholders).forEach((key) => {
      replaceLiteral_(body, `<<${key}>>`, record.placeholders[key]);
    });

    if (body.getText().indexOf('<<') >= 0 || body.getText().indexOf('>>') >= 0) {
      throw new Error('Masih ada placeholder yang belum terisi pada template Google Docs.');
    }

    document.saveAndClose();
    document = null;
    outputFile.setDescription(completionMarker);
    return outputFile.getUrl();
  } catch (error) {
    if (document) {
      try {
        document.saveAndClose();
      } catch (closeError) {
        console.error(`Could not close partial document ${outputFile.getId()}: ${closeError}`);
      }
    }
    outputFile.setTrashed(true);
    throw error;
  }
}

function expandItemRows_(body, items) {
  let expandedTableCount = 0;
  const tables = body.getTables();

  tables.forEach((table) => {
    for (let rowIndex = 0; rowIndex < table.getNumRows(); rowIndex += 1) {
      const templateRow = table.getRow(rowIndex);
      if (getTableRowText_(templateRow).indexOf('<<barang>>') < 0) continue;

      expandedTableCount += 1;
      for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
        table.insertTableRow(rowIndex + itemIndex, templateRow.copy());
        const itemRow = table.getRow(rowIndex + itemIndex);
        const item = items[itemIndex];
        const values = {
          no: String(itemIndex + 1),
          barang: item.name,
          spesifikasi: item.specification,
          jumlah: String(item.quantity),
          'jml-barang': String(item.quantity),
          satuan: item.unit,
          harga: formatRupiah_(item.unitPrice),
          'harga-item': formatRupiah_(item.unitPrice),
          'total-item': formatRupiah_(item.quantity * item.unitPrice),
          'total-barang': formatRupiah_(item.quantity * item.unitPrice),
        };
        for (let cellIndex = 0; cellIndex < itemRow.getNumCells(); cellIndex += 1) {
          const cell = itemRow.getCell(cellIndex);
          Object.keys(values).forEach((key) => {
            replaceLiteral_(cell, `<<${key}>>`, values[key]);
            if (key === 'harga-item') {
              replaceLiteral_(cell, '<harga-item>>', values[key]);
            }
          });
        }
      }

      table.removeRow(rowIndex + items.length);
      rowIndex += items.length - 1;
    }
  });

  if (expandedTableCount < 2) {
    throw new Error('Baris barang untuk BAPP dan BAST tidak ditemukan pada template.');
  }
}

function getTableRowText_(row) {
  const parts = [];
  for (let index = 0; index < row.getNumCells(); index += 1) {
    parts.push(row.getCell(index).getText());
  }
  return parts.join(' ');
}

function replacePaymentComponents_(body, placeholders) {
  const paragraphs = [];
  collectParagraphs_(body, paragraphs);
  const components = [
    { label: 'Potongan / Diskon', amount: placeholders.diskon },
    { label: 'Ongkos kirim / layanan tambahan', amount: placeholders.ongkos },
  ];

  paragraphs.forEach((paragraph) => {
    const paragraphText = paragraph.getText().toLocaleLowerCase('id');
    components.forEach((component) => {
      if (paragraphText.indexOf(component.label.toLocaleLowerCase('id')) >= 0) {
        replaceLiteral_(paragraph, 'Rp0,00', component.amount);
      }
    });
  });
}

function collectParagraphs_(element, result) {
  const type = element.getType();
  if (
    type === DocumentApp.ElementType.PARAGRAPH
    || type === DocumentApp.ElementType.LIST_ITEM
  ) {
    result.push(element);
    return;
  }

  if (type === DocumentApp.ElementType.TABLE) {
    const table = element.asTable();
    for (let rowIndex = 0; rowIndex < table.getNumRows(); rowIndex += 1) {
      collectParagraphs_(table.getRow(rowIndex), result);
    }
    return;
  }

  if (type === DocumentApp.ElementType.TABLE_ROW) {
    const row = element.asTableRow();
    for (let cellIndex = 0; cellIndex < row.getNumCells(); cellIndex += 1) {
      collectParagraphs_(row.getCell(cellIndex), result);
    }
    return;
  }

  if (type === DocumentApp.ElementType.TABLE_CELL || type === DocumentApp.ElementType.BODY_SECTION) {
    for (let index = 0; index < element.getNumChildren(); index += 1) {
      collectParagraphs_(element.getChild(index), result);
    }
  }
}

function replaceLiteral_(container, search, replacement) {
  if (!search) return;
  const pattern = escapeRegex_(search);
  let match = container.findText(pattern);
  while (match) {
    const text = match.getElement().asText();
    const start = match.getStartOffset();
    const end = match.getEndOffsetInclusive();
    const attributes = text.getAttributes(start);
    const replacementText = String(replacement || '');
    text.deleteText(start, end);
    if (replacementText) {
      text.insertText(start, replacementText);
      text.setAttributes(start, start + replacementText.length - 1, attributes);
    }
    match = container.findText(pattern, match);
  }
}

function getDateParts_(value) {
  const date = parseDate_(value);
  const day = Number(Utilities.formatDate(date, BAPP_AUTOMATION_CONFIG.timeZone, 'd'));
  const month = Number(Utilities.formatDate(date, BAPP_AUTOMATION_CONFIG.timeZone, 'M'));
  const year = Number(Utilities.formatDate(date, BAPP_AUTOMATION_CONFIG.timeZone, 'yyyy'));
  const weekday = Number(Utilities.formatDate(date, BAPP_AUTOMATION_CONFIG.timeZone, 'u')) % 7;

  return {
    dayName: BAPP_WEEKDAYS[weekday],
    dateLong: `${day} ${BAPP_MONTHS[month - 1]} ${year}`,
    dateWords: `${numberToWords_(day)} bulan ${BAPP_MONTHS[month - 1]} tahun ${numberToWords_(year)}`,
  };
}

function parseDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value;

  const text = String(value || '').trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    return makeValidatedDate_(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (match) {
    return makeValidatedDate_(Number(match[3]), Number(match[2]), Number(match[1]));
  }

  throw new Error(`Tanggal "${text}" tidak valid.`);
}

function makeValidatedDate_(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error('Tanggal dokumen tidak valid.');
  }
  return date;
}

function numberToWords_(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value >= 1000000000000000) {
    throw new Error('Angka untuk terbilang tidak valid.');
  }
  if (value === 0) return 'nol';

  const small = [
    'nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam',
    'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas',
  ];
  const spell = (number) => {
    if (number < 12) return small[number];
    if (number < 20) return `${spell(number - 10)} belas`;
    if (number < 100) {
      const remainder = number % 10;
      return `${spell(Math.floor(number / 10))} puluh${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 200) return `seratus${number > 100 ? ` ${spell(number - 100)}` : ''}`;
    if (number < 1000) {
      const remainder = number % 100;
      return `${spell(Math.floor(number / 100))} ratus${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 2000) return `seribu${number > 1000 ? ` ${spell(number - 1000)}` : ''}`;
    if (number < 1000000) {
      const remainder = number % 1000;
      return `${spell(Math.floor(number / 1000))} ribu${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 1000000000) {
      const remainder = number % 1000000;
      return `${spell(Math.floor(number / 1000000))} juta${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 1000000000000) {
      const remainder = number % 1000000000;
      return `${spell(Math.floor(number / 1000000000))} miliar${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    const remainder = number % 1000000000000;
    return `${spell(Math.floor(number / 1000000000000))} triliun${remainder ? ` ${spell(remainder)}` : ''}`;
  };

  return spell(value);
}

function formatRupiah_(value) {
  const digits = String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp${digits}`;
}

function sanitizeFilePart_(value) {
  return String(value)
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 100) || 'tanpa-nomor';
}

function escapeRegex_(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isBlank_(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

function isAlreadyGenerated_(link, status) {
  return Boolean(String(link || '').trim()) || String(status || '').trim().toLowerCase() === 'generated';
}

function isRecentProcessingStatus_(status) {
  const match = /^Processing:(\d+)$/.exec(status);
  if (!match) return false;
  return Date.now() - Number(match[1]) < 15 * 60 * 1000;
}
