export const BAPP_BAST_BAP_SPREADSHEET_ID = '1eIXs4Y7X9rMf_3dngJCkVrcWIvnWDI_fazXX_i85F7o';
export const BAPP_BAST_BAP_TEMPLATE_ID = '1_WQ9IDEtfKnV8saQTmeB6NSn2fEp-NJWWzxlGbBU-no';
export const BAPP_BAST_BAP_SHEET_NAME = 'Sheet1';

export const BAPP_BAST_BAP_HEADERS = [
  'ID',
  'Waktu Dibuat',
  'Dibuat Oleh',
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
  'Pemeriksaan BAPP (Legacy JSON)',
  'Harga Produk',
  'Potongan/Diskon',
  'Ongkos Kirim/Biaya Layanan Tambahan',
  'Total Pembayaran',
  'Terbilang Total',
  'Status',
  'NIP Penerima/Pemeriksa',
  'Link Google Doc',
] as const;

export interface BappBastBapItem {
  name: string;
  specification: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface BappBastBapFormData {
  bappDate: string;
  bastDate: string;
  bapDate: string;
  deliveryDate: string;
  invoiceDate: string;
  receiptDate: string;
  procurementMethod: string;
  packageName: string;
  deliveryOrderNumber: string;
  invoiceNumber: string;
  receiptNumber: string;
  recipientName: string;
  recipientNip: string;
  recipientTitle: string;
  bpsOfficerName: string;
  bpsOfficerNip: string;
  bpsOfficerTitle: string;
  supplierName: string;
  supplierRepresentative: string;
  supplierRepresentativeTitle: string;
  supplierIdentityNumber: string;
  supplierAddress: string;
  items: BappBastBapItem[];
  discount: number;
  additionalCost: number;
}

export interface BappBastBapNumbers {
  bapp: string;
  bast: string;
  bap: string;
}

export interface BappBastBapTotals {
  products: number;
  payment: number;
  paymentWords: string;
  quantity: number;
  quantityWords: string;
}

export interface BappBastBapDocumentRecord {
  form: BappBastBapFormData;
  numbers: BappBastBapNumbers;
  totals: BappBastBapTotals;
}

export function calculateBappBastBapTotals(form: BappBastBapFormData): BappBastBapTotals {
  const products = form.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const quantity = form.items.reduce((sum, item) => sum + item.quantity, 0);
  const payment = products - form.discount + form.additionalCost;
  if (
    !Number.isSafeInteger(products)
    || !Number.isSafeInteger(quantity)
    || !Number.isSafeInteger(payment)
    || payment < 0
  ) {
    throw new Error('Total BAPP/BAST/BAP tidak valid.');
  }
  return {
    products,
    payment,
    paymentWords: `${numberToIndonesianWords(payment)} rupiah`,
    quantity,
    quantityWords: numberToIndonesianWords(quantity),
  };
}

export function buildBappBastBapTemplatePlaceholders(
  form: BappBastBapFormData,
  numbers: BappBastBapNumbers,
  totals: BappBastBapTotals,
): Record<string, string> {
  const bappDate = getBappDateParts(form.bappDate);
  const bastDate = getBappDateParts(form.bastDate);
  const bapDate = getBappDateParts(form.bapDate);
  const deliveryDate = getBappDateParts(form.deliveryDate);
  const invoiceDate = getBappDateParts(form.invoiceDate);
  const receiptDate = getBappDateParts(form.receiptDate);

  return {
    'no-bapp': numbers.bapp,
    'no-bast': numbers.bast,
    'no-bap': numbers.bap,
    'metode pemilihan': form.procurementMethod,
    paket: form.packageName.trim(),
    'hari-bapp': bappDate.dayName,
    'tanggal-bapp huruf': bappDate.dateWords,
    'tanggal-bapp': bappDate.dateLong,
    'hari-bast': bastDate.dayName,
    'tanggal-bast huruf': bastDate.dateWords,
    'tanggal-bast': bastDate.dateLong,
    'hari-bayar': bapDate.dayName,
    'tanggal-bayar-huruf': bapDate.dateWords,
    'tanggal-kirim': deliveryDate.dateLong,
    'no-jalan': form.deliveryOrderNumber.trim(),
    'no-inv': form.invoiceNumber.trim(),
    tanggal: invoiceDate.dateLong,
    'nomor-kui': form.receiptNumber.trim(),
    'tanggal-kui': receiptDate.dateLong,
    penerima: form.recipientName.trim(),
    'jab-penerima': form.recipientTitle.trim(),
    'nip-penerima': form.recipientNip.trim(),
    pihak1: form.bpsOfficerName.trim(),
    nip1: form.bpsOfficerNip.trim(),
    jabatan1: form.bpsOfficerTitle.trim(),
    pihak2: form.supplierRepresentative.trim(),
    jabatan2: form.supplierRepresentativeTitle.trim(),
    'nik-npwp2': form.supplierIdentityNumber.trim(),
    alamat2: form.supplierAddress.trim(),
    usahapihak2: form.supplierName.trim(),
    bank2: '',
    rekening2: '',
    'nama-rekening2': '',
    'jml-barang': String(totals.quantity),
    'terbilang-jml-barang': totals.quantityWords,
    total: formatRupiah(totals.payment),
    'terbilang-total': totals.paymentWords,
    diskon: formatRupiah(form.discount),
    ongkos: formatRupiah(form.additionalCost),
    'harga-produk': formatRupiah(totals.products),
  };
}

function parseSheetItems(value: unknown): BappBastBapItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(value ?? ''));
  } catch {
    throw new Error('Rincian barang pada rekam data tidak dapat dibaca.');
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Rekam data tidak memiliki rincian barang.');
  }
  return parsed.map((item) => {
    const candidate = item as Partial<BappBastBapItem> | null;
    if (
      !candidate
      || typeof candidate.name !== 'string'
      || typeof candidate.specification !== 'string'
      || typeof candidate.unit !== 'string'
      || !Number.isSafeInteger(candidate.quantity)
      || (candidate.quantity ?? 0) <= 0
      || !Number.isSafeInteger(candidate.unitPrice)
      || (candidate.unitPrice ?? -1) < 0
    ) {
      throw new Error('Rincian barang pada rekam data tidak valid.');
    }
    return {
      name: candidate.name,
      specification: candidate.specification,
      quantity: candidate.quantity!,
      unit: candidate.unit,
      unitPrice: candidate.unitPrice!,
    };
  });
}

export function parseBappBastBapSheetRow(row: Record<string, unknown>): BappBastBapDocumentRecord {
  const stringValue = (key: string) => String(row[key] ?? '').trim();
  const numberValue = (key: string) => {
    const value = Number(row[key]);
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`Nilai "${key}" pada rekam data tidak valid.`);
    }
    return value;
  };
  const form: BappBastBapFormData = {
    bappDate: stringValue('Tanggal BAPP'),
    bastDate: stringValue('Tanggal BAST'),
    bapDate: stringValue('Tanggal BAP'),
    deliveryDate: stringValue('Tanggal Pengiriman'),
    invoiceDate: stringValue('Tanggal Invoice'),
    receiptDate: stringValue('Tanggal Kwitansi'),
    procurementMethod: stringValue('Metode Pemilihan'),
    packageName: stringValue('Paket Pengadaan'),
    deliveryOrderNumber: stringValue('Nomor Surat Jalan'),
    invoiceNumber: stringValue('Nomor Invoice'),
    receiptNumber: stringValue('Nomor Kwitansi'),
    recipientName: stringValue('Nama Penerima Barang'),
    recipientNip: stringValue('NIP Penerima/Pemeriksa'),
    recipientTitle: stringValue('Jabatan Penerima/Pemeriksa'),
    bpsOfficerName: stringValue('Nama Pejabat BPS'),
    bpsOfficerNip: stringValue('NIP Pejabat BPS'),
    bpsOfficerTitle: stringValue('Jabatan Pejabat BPS'),
    supplierName: stringValue('Nama Penyedia'),
    supplierRepresentative: stringValue('Penanggung Jawab Penyedia'),
    supplierRepresentativeTitle: stringValue('Jabatan Penanggung Jawab Penyedia'),
    supplierIdentityNumber: stringValue('NIK/NPWP Penyedia'),
    supplierAddress: stringValue('Alamat Penyedia'),
    items: parseSheetItems(row['Rincian Barang (JSON)']),
    discount: numberValue('Potongan/Diskon'),
    additionalCost: numberValue('Ongkos Kirim/Biaya Layanan Tambahan'),
  };
  const numbers: BappBastBapNumbers = {
    bapp: stringValue('Nomor BAPP'),
    bast: stringValue('Nomor BAST'),
    bap: stringValue('Nomor BAP'),
  };
  if (!numbers.bapp || !numbers.bast || !numbers.bap) {
    throw new Error('Nomor BAPP, BAST, dan BAP pada rekam data tidak lengkap.');
  }
  return {
    form,
    numbers,
    totals: calculateBappBastBapTotals(form),
  };
}

export function numberToIndonesianWords(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0 || value >= 1_000_000_000_000_000) {
    throw new Error('Nilai pembayaran harus bilangan bulat positif yang valid.');
  }
  if (value === 0) return 'nol';

  const underTwenty = [
    'nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam',
    'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas',
  ];
  const spell = (number: number): string => {
    if (number < 12) return underTwenty[number];
    if (number < 20) return `${spell(number - 10)} belas`;
    if (number < 100) {
      const remainder = number % 10;
      return `${spell(Math.floor(number / 10))} puluh${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 200) return `seratus${number > 100 ? ` ${spell(number - 100)}` : ''}`;
    if (number < 1_000) {
      const remainder = number % 100;
      return `${spell(Math.floor(number / 100))} ratus${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 2_000) return `seribu${number > 1_000 ? ` ${spell(number - 1_000)}` : ''}`;
    if (number < 1_000_000) {
      const remainder = number % 1_000;
      return `${spell(Math.floor(number / 1_000))} ribu${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 1_000_000_000) {
      const remainder = number % 1_000_000;
      return `${spell(Math.floor(number / 1_000_000))} juta${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    if (number < 1_000_000_000_000) {
      const remainder = number % 1_000_000_000;
      return `${spell(Math.floor(number / 1_000_000_000))} miliar${remainder ? ` ${spell(remainder)}` : ''}`;
    }
    const remainder = number % 1_000_000_000_000;
    return `${spell(Math.floor(number / 1_000_000_000_000))} triliun${remainder ? ` ${spell(remainder)}` : ''}`;
  };

  return spell(value);
}

export function formatRupiah(value: number): string {
  return `Rp${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)}`;
}

export function getJakartaDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getBappDateParts(value: string): {
  dayName: string;
  dateLong: string;
  dateWords: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('Tanggal dokumen tidak valid.');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error('Tanggal dokumen tidak valid.');
  }
  const options = { timeZone: 'Asia/Jakarta' };
  const dayName = new Intl.DateTimeFormat('id-ID', { ...options, weekday: 'long' }).format(date);
  const dayNumber = Number(new Intl.DateTimeFormat('id-ID', { ...options, day: 'numeric' }).format(date));
  const monthName = new Intl.DateTimeFormat('id-ID', { ...options, month: 'long' }).format(date).toLowerCase();
  const yearNumber = Number(new Intl.DateTimeFormat('id-ID', { ...options, year: 'numeric' }).format(date));
  return {
    dayName: dayName.charAt(0).toLocaleUpperCase('id') + dayName.slice(1),
    dateLong: new Intl.DateTimeFormat('id-ID', {
      ...options,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date),
    dateWords: `${numberToIndonesianWords(dayNumber)} bulan ${monthName} tahun ${numberToIndonesianWords(yearNumber)}`,
  };
}
