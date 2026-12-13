import type { SitatanSKDetails } from './sitatan-sk';

export const SITATAN_HEADERS = [
  'id_surat',
  'tahun',
  'jenis_surat',
  'nomor_urut',
  'nomor_surat',
  'tanggal_surat',
  'isi_surat',
  'surat_sisip',
  'kode_arsip',
  'subkode_arsip',
  'sifat',
  'perihal',
  'kepada',
  'dari',
  'organik',
  'mitra',
  'tanggal_mulai',
  'tanggal_selesai',
  'tempat_tujuan',
  'pembebanan_biaya',
  'e_sign',
  'catatan',
  'pembuat',
  'dibuat_pada',
  'status_dokumen',
  'url_dokumen',
  'id_surat_asal',
  'status_naskah',
  'alasan_pembatalan',
  'dibatalkan_oleh',
  'dibatalkan_pada',
] as const;

export const SITATAN_SK_HEADERS = [
  'jenis_sk',
  'id_sk_induk',
  'id_sk_penetapan',
  'urutan_perubahan',
  'alasan_perubahan',
  'cakupan_perubahan',
  'status_sk',
] as const;

export const SITATAN_BAST_HEADERS = [
  'jenis_bast',
  'data_bast',
] as const;

export const SITATAN_BAST_TYPE = 'Serah Terima BMN / Persediaan' as const;

export const SITATAN_BAST_FORM_TYPES = ['Persediaan', 'BMN'] as const;
export type SitatanBastFormType = (typeof SITATAN_BAST_FORM_TYPES)[number];

export const SITATAN_TYPES = [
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
] as const;

export type SitatanType = (typeof SITATAN_TYPES)[number];

export const SITATAN_TEMPLATE_TYPES = new Set<SitatanType>(
  SITATAN_TYPES.filter((type) => type !== 'Formulir Permintaan'),
);

export interface SitatanBastPersediaanItem {
  namaBarang: string;
  kodeBarang: string;
  satuan: string;
  volume: string;
}

export interface SitatanBastBMNItem {
  jenisBarang: string;
  merk: string;
  type: string;
  tahunPerolehan: string;
  nup: string;
}

export interface SitatanBastPersediaanData {
  pihak1Nama: string;
  pihak1Jabatan: string;
  pihak1Nip: string;
  pihak2Nama: string;
  pihak2Jabatan: string;
  pihak2Nip: string;
  items: SitatanBastPersediaanItem[];
}

export interface SitatanBastBMNData {
  pihak2Nama: string;
  pihak2Nip: string;
  pihak2Jabatan: string;
  items: SitatanBastBMNItem[];
}

export interface SitatanBastFormData {
  formType: SitatanBastFormType;
  persediaan: SitatanBastPersediaanData;
  bmn: SitatanBastBMNData;
}

export const emptySitatanBastFormData = (
  formType: SitatanBastFormType = 'Persediaan',
): SitatanBastFormData => ({
  formType,
  persediaan: {
    pihak1Nama: '',
    pihak1Jabatan: '',
    pihak1Nip: '',
    pihak2Nama: '',
    pihak2Jabatan: '',
    pihak2Nip: '',
    items: [{ namaBarang: '', kodeBarang: '', satuan: '', volume: '' }],
  },
  bmn: {
    pihak2Nama: '',
    pihak2Nip: '',
    pihak2Jabatan: '',
    items: [{ jenisBarang: '', merk: '', type: '', tahunPerolehan: '', nup: '' }],
  },
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSitatanBastFormType(value: unknown): value is SitatanBastFormType {
  return SITATAN_BAST_FORM_TYPES.some((formType) => formType === value);
}

function isSitatanBastFormData(
  value: unknown,
  formType: string,
): value is SitatanBastFormData {
  if (!isRecord(value) || !isSitatanBastFormType(formType) || value.formType !== formType) {
    return false;
  }
  const persediaan = value.persediaan;
  const bmn = value.bmn;
  if (
    !isRecord(persediaan)
    || typeof persediaan.pihak1Nama !== 'string'
    || typeof persediaan.pihak1Jabatan !== 'string'
    || typeof persediaan.pihak1Nip !== 'string'
    || typeof persediaan.pihak2Nama !== 'string'
    || typeof persediaan.pihak2Jabatan !== 'string'
    || typeof persediaan.pihak2Nip !== 'string'
    || !Array.isArray(persediaan.items)
    || !persediaan.items.length
    || !persediaan.items.every((item) => isRecord(item)
      && typeof item.namaBarang === 'string'
      && typeof item.kodeBarang === 'string'
      && typeof item.satuan === 'string'
      && typeof item.volume === 'string')
    || !isRecord(bmn)
    || typeof bmn.pihak2Nama !== 'string'
    || typeof bmn.pihak2Nip !== 'string'
    || typeof bmn.pihak2Jabatan !== 'string'
    || !Array.isArray(bmn.items)
    || !bmn.items.length
    || !bmn.items.every((item) => isRecord(item)
      && typeof item.jenisBarang === 'string'
      && typeof item.merk === 'string'
      && typeof item.type === 'string'
      && typeof item.tahunPerolehan === 'string'
      && typeof item.nup === 'string')
  ) {
    return false;
  }
  return true;
}

export function parseSitatanBastFormData(
  formTypeValue: string,
  dataValue: string,
): SitatanBastFormData {
  let value: unknown;
  try {
    value = JSON.parse(dataValue);
  } catch {
    throw new Error('Data formulir Serah Terima pada DARI_WEB tidak valid.');
  }

  if (!isSitatanBastFormData(value, formTypeValue)) {
    throw new Error('Struktur data formulir Serah Terima pada DARI_WEB tidak sesuai.');
  }

  return value;
}

export function isSitatanType(value: string): value is SitatanType {
  return (SITATAN_TYPES as readonly string[]).includes(value);
}

export interface ArchiveClassification {
  id: string;
  code: string;
  classification: string;
  subcode: string;
  subclassification: string;
  prefix: string;
}

export interface SitatanRecord {
  id: string;
  year: string;
  type: SitatanType;
  serial: string;
  number: string;
  date: string;
  body: string;
  insert: boolean;
  archiveCode: string;
  archiveSubcode: string;
  nature: string;
  subject: string;
  recipient: string;
  sender: string;
  organik: string;
  mitra: string;
  startDate: string;
  endDate: string;
  destination: string;
  costBearer: string;
  eSign: boolean;
  notes: string;
  creator: string;
  createdAt: string;
  documentStatus: string;
  documentUrl: string;
  sourceId: string;
  status: string;
  cancellationReason: string;
  cancelledBy: string;
  cancelledAt: string;
  skAction: 'Penetapan' | 'Perubahan' | '';
  parentSKId: string;
  rootSKId: string;
  changeNumber: number;
  changeReason: string;
  changeScope: 'Sebagian' | 'Seluruh' | '';
  skStatus: string;
  bastFormData: SitatanBastFormData | null;
  rowIndex: number;
}

export interface SitatanDraft {
  type: SitatanType;
  body: string;
  insert: boolean;
  date: string;
  archiveCode: string;
  archiveSubcode: string;
  nature: string;
  subject: string;
  recipient: string;
  sender: string;
  organik: string;
  mitra: string;
  startDate: string;
  endDate: string;
  destination: string;
  costBearer: string;
  eSign: boolean;
  notes: string;
  documentUrl: string;
  skDetails: SitatanSKDetails;
  skAction: 'Penetapan' | 'Perubahan';
  parentSKId: string;
  rootSKId: string;
  changeNumber: number;
  changeReason: string;
  changeScope: 'Sebagian' | 'Seluruh' | '';
  skStatus: string;
  bastFormData: SitatanBastFormData | null;
}

interface NumberRule {
  prefix: string;
  prefixFromNature?: boolean;
  padding: number;
  includeUnit: boolean;
  includeArchive: boolean;
  includeYear: boolean;
}

const NATURE_NUMBER_PREFIXES: Record<string, string> = {
  Biasa: 'B',
  Terbatas: 'T',
  Rahasia: 'R',
};

const NUMBER_RULES: Record<SitatanType, NumberRule> = {
  'Surat Keputusan': { prefix: '', padding: 3, includeUnit: false, includeArchive: false, includeYear: false },
  'Surat Perintah/Surat Tugas': { prefix: '', prefixFromNature: true, padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  'Surat Dinas': { prefix: '', prefixFromNature: true, padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  'Nota Dinas/Memorandum': { prefix: 'Nomor', padding: 0, includeUnit: true, includeArchive: true, includeYear: true },
  'Surat Undangan Intern': { prefix: '', prefixFromNature: true, padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  'Surat Undangan Ekstern': { prefix: '', prefixFromNature: true, padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  'Surat Keterangan': { prefix: '', padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  'Surat Pengantar': { prefix: '', padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  'Laporan': { prefix: '', padding: 3, includeUnit: false, includeArchive: false, includeYear: false },
  'Formulir Permintaan': { prefix: 'B-', padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
  [SITATAN_BAST_TYPE]: { prefix: '', padding: 3, includeUnit: true, includeArchive: true, includeYear: true },
};

export const requiresUnitCode = (type: SitatanType): boolean =>
  NUMBER_RULES[type].includeUnit;

export function getSitatanUnitCode(satkerCode: string): string {
  const normalizedSatkerCode = satkerCode.trim();
  if (!/^\d{4}$/.test(normalizedSatkerCode)) {
    throw new Error('Kode Satker untuk nomor surat harus terdiri dari 4 angka.');
  }
  return `${normalizedSatkerCode}00`;
}

export function normalizeArchiveSubcode(value: string): string {
  const subcode = value.trim();
  return /^\d{1,3}$/.test(subcode) ? subcode.padStart(3, '0') : subcode;
}

export const requiresArchiveCode = (type: SitatanType): boolean =>
  NUMBER_RULES[type].includeArchive;

export function formatSitatanNumber(
  type: SitatanType,
  serial: number,
  year: string,
  unitCode: string,
  code: string,
  subcode: string,
  nature: string,
): string {
  const rule = NUMBER_RULES[type];
  const serialText = String(serial).padStart(rule.padding, '0');
  let prefix = rule.prefix;
  if (rule.prefixFromNature) {
    const naturePrefix = NATURE_NUMBER_PREFIXES[nature];
    if (!naturePrefix) throw new Error('Sifat surat wajib dipilih untuk membuat nomor surat.');
    prefix = `${naturePrefix}-`;
  }
  const parts = [`${prefix}${serialText}`];

  if (rule.includeUnit) {
    if (!/^\d{6}$/.test(unitCode)) throw new Error('Kode unit untuk nomor surat tidak valid.');
    parts.push(unitCode);
  }
  if (rule.includeArchive) {
    if (!code || !subcode) throw new Error('Kode dan subkode arsip wajib dipilih untuk jenis surat ini.');
    parts.push(`${code}.${normalizeArchiveSubcode(subcode)}`);
  }
  if (rule.includeYear) parts.push(year);

  return parts.join('/');
}

const isChecked = (value: string | undefined): boolean =>
  ['1', 'true', 'ya', 'yes', 'y'].includes((value ?? '').trim().toLowerCase());

export function parseSitatanRows(values: string[][]): SitatanRecord[] {
  const headers = values[0]?.slice(0, SITATAN_HEADERS.length).map((value) => value.trim().toLowerCase()) ?? [];
  if (SITATAN_HEADERS.some((header, index) => headers[index] !== header)) {
    throw new Error('Header tab DARI_WEB tidak sesuai dengan struktur Sitatan yang disepakati.');
  }
  const skHeaders = values[0]?.slice(
    SITATAN_HEADERS.length,
    SITATAN_HEADERS.length + SITATAN_SK_HEADERS.length,
  ).map((value) => value.trim().toLowerCase()) ?? [];
  const hasSKMetadataHeaders = skHeaders.some(Boolean);
  if (hasSKMetadataHeaders && SITATAN_SK_HEADERS.some((header, index) => skHeaders[index] !== header)) {
    throw new Error('Header metadata Surat Keputusan pada kolom AF:AL tidak sesuai.');
  }
  const bastHeaders = values[0]?.slice(
    SITATAN_HEADERS.length + SITATAN_SK_HEADERS.length,
    SITATAN_HEADERS.length + SITATAN_SK_HEADERS.length + SITATAN_BAST_HEADERS.length,
  ).map((value) => value.trim().toLowerCase()) ?? [];
  const hasBastMetadataHeaders = bastHeaders.some(Boolean);
  if (hasBastMetadataHeaders && SITATAN_BAST_HEADERS.some((header, index) => bastHeaders[index] !== header)) {
    throw new Error('Header metadata Serah Terima pada kolom AM:AN tidak sesuai.');
  }

  return values.slice(1).flatMap((row, index) => {
    const id = row[0]?.trim();
    const type = row[2]?.trim();
    if (!id || !type || !isSitatanType(type)) return [];
    if (type === SITATAN_BAST_TYPE && !hasBastMetadataHeaders) {
      throw new Error('Header metadata Serah Terima pada kolom AM:AN belum tersedia.');
    }
    const skActionValue = hasSKMetadataHeaders ? row[31]?.trim() : '';
    const status = row[27]?.trim() || 'Aktif';
    const bastFormData = type === SITATAN_BAST_TYPE
      ? parseSitatanBastFormData(row[38]?.trim() ?? '', row[39]?.trim() ?? '')
      : null;

    return [{
      id,
      year: row[1]?.trim() ?? '',
      type,
      serial: row[3]?.trim() ?? '',
      number: row[4]?.trim() ?? '',
      date: row[5]?.trim() ?? '',
      body: row[6]?.trim() ?? '',
      insert: isChecked(row[7]),
      archiveCode: row[8]?.trim() ?? '',
      archiveSubcode: normalizeArchiveSubcode(row[9]?.trim() ?? ''),
      nature: row[10]?.trim() ?? '',
      subject: row[11]?.trim() ?? '',
      recipient: row[12]?.trim() ?? '',
      sender: row[13]?.trim() ?? '',
      organik: row[14]?.trim() ?? '',
      mitra: row[15]?.trim() ?? '',
      startDate: row[16]?.trim() ?? '',
      endDate: row[17]?.trim() ?? '',
      destination: row[18]?.trim() ?? '',
      costBearer: row[19]?.trim() ?? '',
      eSign: isChecked(row[20]),
      notes: row[21]?.trim() ?? '',
      creator: row[22]?.trim() ?? '',
      createdAt: row[23]?.trim() ?? '',
      documentStatus: row[24]?.trim() ?? '',
      documentUrl: row[25]?.trim() ?? '',
      sourceId: row[26]?.trim() ?? '',
      status,
      cancellationReason: row[28]?.trim() ?? '',
      cancelledBy: row[29]?.trim() ?? '',
      cancelledAt: row[30]?.trim() ?? '',
      skAction: type === 'Surat Keputusan'
        ? skActionValue === 'Perubahan' ? 'Perubahan' : 'Penetapan'
        : '',
      parentSKId: hasSKMetadataHeaders ? row[32]?.trim() ?? '' : '',
      rootSKId: hasSKMetadataHeaders
        ? row[33]?.trim() || (type === 'Surat Keputusan' ? id : '')
        : type === 'Surat Keputusan' ? id : '',
      changeNumber: hasSKMetadataHeaders ? Number(row[34]) || 0 : 0,
      changeReason: hasSKMetadataHeaders ? row[35]?.trim() ?? '' : '',
      changeScope: hasSKMetadataHeaders && (row[36]?.trim() === 'Sebagian' || row[36]?.trim() === 'Seluruh')
        ? row[36].trim() as 'Sebagian' | 'Seluruh'
        : '',
      skStatus: type === 'Surat Keputusan'
        ? hasSKMetadataHeaders ? row[37]?.trim() || (status.toLocaleLowerCase('id') === 'batal' ? 'Dibatalkan' : 'Berlaku')
          : status.toLocaleLowerCase('id') === 'batal' ? 'Dibatalkan' : 'Berlaku'
        : '',
      bastFormData,
      rowIndex: index + 2,
    }];
  });
}

export function parseArchiveRows(values: string[][]): ArchiveClassification[] {
  const headers = values[0]?.slice(0, 6).map((value) => value.trim().toLowerCase()) ?? [];
  const expected = ['id', 'kode', 'klasifikasi', 'subkode', 'subklasifikasi', 'prefix'];
  if (expected.some((header, index) => headers[index] !== header)) {
    throw new Error('Header tab master_arsip harus berisi id, kode, klasifikasi, subkode, subklasifikasi, prefix.');
  }

  return values.slice(1).flatMap((row) => {
    const id = row[0]?.trim();
    const code = row[1]?.trim();
    const subcode = normalizeArchiveSubcode(row[3]?.trim() ?? '');
    if (!id || !code || !subcode) return [];
    return [{
      id,
      code,
      classification: row[2]?.trim() ?? '',
      subcode,
      subclassification: row[4]?.trim() ?? '',
      prefix: row[5]?.trim() ?? '',
    }];
  });
}
