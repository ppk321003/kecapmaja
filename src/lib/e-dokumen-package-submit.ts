import { format, isValid, parseISO } from "date-fns";
import { id } from "date-fns/locale";
import {
  readEDocumentSheetValues,
  invokeSiapMeetingAppsScript,
  writeEDocumentSheetValues,
  type EDocumentSheetModule,
} from "@/lib/e-dokumen-sheets";
import type { EDocumentPackageResultRef } from "@/lib/e-dokumen-sheets";
import { getStoredSitatanSessionToken, invokeSitatanAppsScript } from "@/lib/sitatan-apps-script";
import {
  BAPP_BAST_BAP_HEADERS,
  BAPP_BAST_BAP_SHEET_NAME,
  BAPP_BAST_BAP_SPREADSHEET_ID,
  calculateBappBastBapTotals,
  type BappBastBapFormData,
  type BappBastBapItem,
  type BappBastBapNumbers,
} from "@/lib/bapp-bast-bap";
import {
  emptySitatanBastFormData,
  SITATAN_BAST_HEADERS,
  SITATAN_BAST_TYPE,
  SITATAN_HEADERS,
  SITATAN_SK_HEADERS,
  formatSitatanNumber,
  getSitatanUnitCode,
  isSitatanType,
  normalizeArchiveSubcode,
  requiresArchiveCode,
  requiresUnitCode,
  type SitatanBastFormData,
  type SitatanType,
} from "@/lib/sitatan";
import { readSheetValues } from "@/lib/sheets-read";
import { generateNextDocumentId, getNextSequenceNumberFromSheet, monthlyPrefix } from "@/utils/document-id";

export interface PackageDocumentInstance {
  id: string;
  documentType: string;
  values: Record<string, string>;
}

export interface PackageOption {
  id: string;
  name: string;
  nip?: string;
  jabatan?: string;
  kecamatan?: string;
  pekerjaan?: string;
  nik?: string;
}

export interface PackageSubmissionContext {
  shared: Record<string, string>;
  targets: Partial<Record<EDocumentSheetModule, string>>;
  sitatanSpreadsheetId?: string;
  siapMeetingSpreadsheetId?: string;
  siapMeetingSessionToken?: string;
  satkerName?: string;
  satker: string;
  username: string;
  organik: PackageOption[];
  mitra: PackageOption[];
  programs: PackageOption[];
  kegiatan: PackageOption[];
  kro: PackageOption[];
  ro: PackageOption[];
  komponen: PackageOption[];
  akun: PackageOption[];
  jenis: PackageOption[];
}

interface PackageRowConfig {
  module: EDocumentSheetModule;
  sheet: string;
  range: string;
  idColumn: string;
  sequenceColumn: string;
  idPrefix: string;
}

const ROW_CONFIGS: Record<string, PackageRowConfig> = {
  "daftar-hadir": {
    module: "daftarhadir",
    sheet: "DaftarHadir",
    range: "DaftarHadir!A:P",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "dh",
  },
  "lembur-laporan": {
    module: "lembur",
    sheet: "Lembur",
    range: "Lembur!A:L",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "lmbr",
  },
  "surat-pernyataan": {
    module: "super",
    sheet: "SuratPernyataan",
    range: "SuratPernyataan!A:H",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "super",
  },
  "tanda-terima": {
    module: "tandaterima",
    sheet: "TandaTerima",
    range: "TandaTerima!A:BA",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "tt",
  },
  "transport-lokal": {
    module: "spjtranslok",
    sheet: "TransportLokal",
    range: "TransportLokal!A:O",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "trl",
  },
  "uang-harian-transport": {
    module: "uh",
    sheet: "UangHarianTransport",
    range: "UangHarianTransport!A:R",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "uht",
  },
  "spj-honor": {
    module: "spjhonor",
    sheet: "SPJHonor",
    range: "SPJHonor!A:Q",
    idColumn: "A",
    sequenceColumn: "B",
    idPrefix: "spj",
  },
  "dokumen-pengadaan": {
    module: "dokpengadaan",
    sheet: "DokumenPengadaan",
    range: "DokumenPengadaan!A:AM",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "pbj",
  },
  kak: {
    module: "kak",
    sheet: "KerangkaAcuanKerja",
    range: "KerangkaAcuanKerja!A:ZZ",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "kak",
  },
  "kuitansi-perjalanan": {
    module: "kuiperjadin",
    sheet: "KuitansiPerjalananDinas",
    range: "KuitansiPerjalananDinas!A:BC",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "kui",
  },
  "kuitansi-transport": {
    module: "kuitranport",
    sheet: "KuitansiTransportLokal",
    range: "KuitansiTransportLokal!A:X",
    idColumn: "B",
    sequenceColumn: "A",
    idPrefix: "ku",
  },
  "bapp-bast-bap": {
    module: "bapp",
    sheet: BAPP_BAST_BAP_SHEET_NAME,
    range: `${BAPP_BAST_BAP_SHEET_NAME}!A:AK`,
    idColumn: "A",
    sequenceColumn: "A",
    idPrefix: "bapp",
  },
};

const DOKUMEN_PENGADAAN_HEADERS = [
  "No", "Id", "Kode Kegiatan", "Nama Paket Pengadaan", "Jenis Pengadaan",
  "Tanggal Mulai Pelaksanaan", "Tanggal Selesai Pelaksanaan", "Spesifikasi Teknis",
  "Volume", "Satuan", "Nilai Pagu Anggaran", "Harga Perkiraan Sendiri",
  "Harga Penawaran", "Total Harga Penawaran", "Harga Satuan Setelah Nego",
  "Total Harga Satuan Setelah Nego", "Selisih", "Metode Pengadaan",
  "Bentuk/Bukti Kontrak", "Jenis Kontrak", "Cara Pembayaran", "Uang Muka",
  "PPh", "PPN", "Nomor Formulir Permintaan", "Tanggal Formulir Permintaan",
  "Tanggal Kerangka Acuan Kerja (KAK)", "Nomor Kertas Kerja Penyusunan HPS",
  "Penyedia Barang/Jasa", "Nama Perwakilan Penyedia", "Jabatan", "Alamat Penyedia",
  "Bank Penyedia", "No Rek Penyedia", "Atas Nama Rekening", "NPWP Penyedia",
  "Nomor Surat Penawaran", "Nomor Surat Permohonan Pembayaran", "Nomor Invoice Pembayaran",
] as const;
const CREATOR_HEADERS = ["Pembuat Daftar", "Username Pembuat"] as const;

export function supportsPackageDocument(documentType: string): boolean {
  if (Object.prototype.hasOwnProperty.call(ROW_CONFIGS, documentType)) return true;
  if (documentType === "siap-meeting") return true;
  if (!documentType.startsWith("sitatan:")) return false;
  const sitatanType = documentType.slice("sitatan:".length);
  return isSitatanType(sitatanType)
    && sitatanType !== "Surat Keputusan";
}

async function reserveBappNumber(type: "BAPP" | "BAST" | "BAP", date: string): Promise<string> {
  const year = Number(date.slice(0, 4));
  const { serial } = await invokeSitatanAppsScript<{ serial: number }>({
    operation: "bapp-bast-bap-reserve-number",
    spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
    sessionToken: getStoredSitatanSessionToken(),
    documentType: type,
    year,
  });
  if (!Number.isSafeInteger(serial) || serial < 1) {
    throw new Error(`Nomor ${type} tidak berhasil diperoleh.`);
  }
  return `${String(serial).padStart(2, "0")}/${type}/3210/${year}`;
}

async function ensurePackageHeaders(
  documentType: string,
  spreadsheetId: string,
  module: EDocumentSheetModule,
): Promise<void> {
  if (documentType === "bapp-bast-bap") {
    const range = `${BAPP_BAST_BAP_SHEET_NAME}!A1:AK1`;
    const { values } = await readEDocumentSheetValues({
      spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
      range,
      module: "bapp",
    });
    const existing = [...(values[0] ?? [])];
    while (existing.length > 0 && !String(existing[existing.length - 1] ?? "").trim()) existing.pop();
    if (existing.length === 0) {
      await writeEDocumentSheetValues({
        spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
        module: "bapp",
        operation: "update",
        range,
        values: [[...BAPP_BAST_BAP_HEADERS]],
      });
      return;
    }
    const matchesHeaders = (expected: readonly string[]) =>
      existing.length === expected.length && expected.every((header, index) => existing[index] === header);
    const withLegacyInspectionHeader = (headers: readonly string[]) => {
      const legacyHeaders = [...headers];
      legacyHeaders[28] = "Hasil Pemeriksaan (JSON)";
      return legacyHeaders;
    };
    const updateHeaders = async (headerRange: string, headers: string[]) =>
      writeEDocumentSheetValues({
        operation: "update",
        module: "bapp",
        spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
        range: headerRange,
        values: [headers],
      });
    const headersWithoutLink = BAPP_BAST_BAP_HEADERS.slice(0, -1);
    const headersWithoutRecipientNipAndLink = BAPP_BAST_BAP_HEADERS.slice(0, -2);
    if (matchesHeaders(withLegacyInspectionHeader(headersWithoutLink))) {
      await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AC1`, [BAPP_BAST_BAP_HEADERS[28]]);
      await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AK1`, [BAPP_BAST_BAP_HEADERS[36]]);
      return;
    }
    if (matchesHeaders(headersWithoutLink)) {
      await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AK1`, [BAPP_BAST_BAP_HEADERS[36]]);
      return;
    }
    if (matchesHeaders(withLegacyInspectionHeader(headersWithoutRecipientNipAndLink))) {
      await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AC1`, [BAPP_BAST_BAP_HEADERS[28]]);
      await updateHeaders(
        `${BAPP_BAST_BAP_SHEET_NAME}!AJ1:AK1`,
        [...BAPP_BAST_BAP_HEADERS.slice(-2)],
      );
      return;
    }
    if (matchesHeaders(headersWithoutRecipientNipAndLink)) {
      await updateHeaders(
        `${BAPP_BAST_BAP_SHEET_NAME}!AJ1:AK1`,
        [...BAPP_BAST_BAP_HEADERS.slice(-2)],
      );
      return;
    }
    if (!matchesHeaders(BAPP_BAST_BAP_HEADERS)) {
      throw new Error("Header Sheet1 tidak sesuai. Periksa header sebelum menyimpan agar data lama tidak tertimpa.");
    }
    return;
  }

  if (documentType === "dokumen-pengadaan") {
    const range = "DokumenPengadaan!A1:AM1";
    const { values } = await readEDocumentSheetValues({ spreadsheetId, range, module });
    const existing = [...(values[0] ?? [])];
    while (existing.length > 0 && !String(existing[existing.length - 1] ?? "").trim()) existing.pop();

    if (existing.length === 0) {
      await writeEDocumentSheetValues({
        spreadsheetId,
        module,
        operation: "update",
        range,
        values: [[...DOKUMEN_PENGADAAN_HEADERS]],
      });
      return;
    }

    const headersMatch = existing.length === DOKUMEN_PENGADAAN_HEADERS.length
      && DOKUMEN_PENGADAAN_HEADERS.every((header, index) => existing[index] === header);
    if (!headersMatch) {
      throw new Error("Header DokumenPengadaan!A:AM tidak sesuai. Periksa header sebelum menyimpan agar kolom lain tidak tertimpa.");
    }
    return;
  }

  if (documentType === "kuitansi-perjalanan") {
    const range = "KuitansiPerjalananDinas!BB1:BC1";
    const { values } = await readEDocumentSheetValues({ spreadsheetId, range, module });
    const existing = values[0] ?? [];
    if (CREATOR_HEADERS.every((header, index) => existing[index] === header)) return;
    if (existing.some((header) => String(header ?? "").trim())) {
      throw new Error("Kolom metadata pembuat Kuitansi Perjalanan Dinas sudah digunakan dengan header lain.");
    }
    await writeEDocumentSheetValues({
      spreadsheetId,
      module,
      operation: "update",
      range,
      values: [[...CREATOR_HEADERS]],
    });
  }
}

function required(values: Record<string, string>, key: string, label: string): string {
  const value = values[key]?.trim();
  if (!value) throw new Error(`${label} wajib diisi.`);
  return value;
}

function formatDate(value: string | undefined, label: string, pattern = "d MMMM yyyy"): string {
  if (!value) return "";
  const date = parseISO(value);
  if (!isValid(date)) throw new Error(`Format tanggal ${label} tidak valid.`);
  return format(date, pattern, { locale: id });
}

function splitLines(value: string | undefined): string[] {
  const text = value ?? "";
  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) {
      return parsed.map((line) => line.trim()).filter(Boolean);
    }
  } catch {
    // Older package drafts store these entries as newline-separated text.
  }
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function parseCurrency(value: string | undefined): number {
  return Number((value ?? "").replace(/[^\d]/g, "")) || 0;
}

function readRows(value: string | undefined): Record<string, string>[] {
  if (!value) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Data rincian berulang tidak valid.");
  }
  if (!Array.isArray(parsed) || !parsed.every((row) =>
    typeof row === "object" && row !== null && !Array.isArray(row)
      && Object.values(row).every((cell) => typeof cell === "string")
  )) {
    throw new Error("Struktur data rincian berulang tidak valid.");
  }
  return parsed as Record<string, string>[];
}

function selectedNames(value: string | undefined, options: PackageOption[]): string[] {
  const byId = new Map(options.map((option) => [option.id, option.name]));
  return (value ?? "").split(/\r?\n/).map((idValue) => idValue.trim())
    .filter(Boolean)
    .map((idValue) => byId.get(idValue) ?? idValue);
}

function personName(value: string, context: PackageSubmissionContext): string {
  const [type, personId] = value.split(":", 2);
  const options = type === "mitra" ? context.mitra : context.organik;
  return options.find((person) => person.id === personId)?.name ?? "";
}

function namedPeople(rows: Record<string, string>[], options: PackageOption[]): string {
  const byId = new Map(options.map((option) => [option.id, option.name]));
  return rows.map((row) => byId.get(row.nama ?? "") ?? "").filter(Boolean).join(" | ");
}

function optionName(value: string | undefined, options: PackageOption[]): string {
  if (!value) return "";
  return options.find((option) => option.id === value)?.name
    ?.split(" - ").slice(1).join(" - ") || options.find((option) => option.id === value)?.name || value;
}

function requiredOptionName(
  source: Record<string, string>,
  key: string,
  label: string,
  options: PackageOption[],
): string {
  return optionName(required(source, key, label), options);
}

function bappFormFromDocument(document: PackageDocumentInstance): BappBastBapFormData {
  const values = document.values;
  const items: BappBastBapItem[] = readRows(values.items).map((item, index) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(unitPrice) || unitPrice < 0) {
      throw new Error(`Rincian barang BAPP/BAST/BAP ${index + 1} memiliki jumlah atau harga yang tidak valid.`);
    }
    return {
      name: item.name?.trim() ?? "",
      specification: item.specification?.trim() ?? "",
      quantity,
      unit: item.unit?.trim() ?? "",
      unitPrice,
    };
  });
  return {
    bappDate: required(values, "bappDate", "Tanggal BAPP"),
    bastDate: required(values, "bastDate", "Tanggal BAST"),
    bapDate: required(values, "bapDate", "Tanggal BAP"),
    deliveryDate: required(values, "deliveryDate", "Tanggal pengiriman"),
    invoiceDate: required(values, "invoiceDate", "Tanggal invoice"),
    receiptDate: required(values, "receiptDate", "Tanggal kwitansi"),
    procurementMethod: required(values, "procurementMethod", "Metode pemilihan"),
    packageName: required(values, "packageName", "Nama paket"),
    deliveryOrderNumber: required(values, "deliveryOrderNumber", "Nomor surat jalan"),
    invoiceNumber: required(values, "invoiceNumber", "Nomor invoice"),
    receiptNumber: required(values, "receiptNumber", "Nomor kwitansi"),
    recipientName: required(values, "recipientName", "Nama penerima/pemeriksa"),
    recipientNip: required(values, "recipientNip", "NIP/NIK penerima/pemeriksa"),
    recipientTitle: required(values, "recipientTitle", "Jabatan penerima/pemeriksa"),
    bpsOfficerName: required(values, "bpsOfficerName", "Nama pejabat BPS"),
    bpsOfficerNip: required(values, "bpsOfficerNip", "NIP pejabat BPS"),
    bpsOfficerTitle: required(values, "bpsOfficerTitle", "Jabatan pejabat BPS"),
    supplierName: required(values, "supplierName", "Nama penyedia"),
    supplierRepresentative: required(values, "supplierRepresentative", "Penanggung jawab penyedia"),
    supplierRepresentativeTitle: required(values, "supplierRepresentativeTitle", "Jabatan penanggung jawab penyedia"),
    supplierIdentityNumber: required(values, "supplierIdentityNumber", "NIK/NPWP penyedia"),
    supplierAddress: required(values, "supplierAddress", "Alamat penyedia"),
    items,
    discount: parseCurrency(values.discount),
    additionalCost: parseCurrency(values.additionalCost),
  };
}

function bappNumbersFromMetadata(metadata: Record<string, unknown> | undefined): BappBastBapNumbers {
  const numbers = metadata?.numbers;
  if (
    !numbers
    || typeof numbers !== "object"
    || !("bapp" in numbers)
    || !("bast" in numbers)
    || !("bap" in numbers)
    || typeof numbers.bapp !== "string"
    || typeof numbers.bast !== "string"
    || typeof numbers.bap !== "string"
  ) {
    throw new Error("Nomor BAPP/BAST/BAP belum tersimpan untuk pengiriman.");
  }
  return { bapp: numbers.bapp, bast: numbers.bast, bap: numbers.bap };
}

interface KuitansiTransportRows {
  kuitansi: { spreadsheetId: string; row: unknown[]; id: string; module: EDocumentSheetModule; range: string; idColumn: string };
  transport: { spreadsheetId: string; row: unknown[]; id: string; module: EDocumentSheetModule; range: string; idColumn: string };
}

function kuitansiTransportRows(
  document: PackageDocumentInstance,
  identity: Pick<EDocumentPackageResultRef, "documentId" | "sequenceNumber" | "metadata">,
  context: PackageSubmissionContext,
): KuitansiTransportRows {
  const kuitansi = identity.metadata?.kuitansi;
  const transport = identity.metadata?.transport;
  if (
    !kuitansi || typeof kuitansi !== "object" || Array.isArray(kuitansi)
    || !transport || typeof transport !== "object" || Array.isArray(transport)
  ) {
    throw new Error("Identitas kedua keluaran Kuitansi Transport belum tersimpan.");
  }
  const kuitansiIdentity = kuitansi as Record<string, unknown>;
  const transportIdentity = transport as Record<string, unknown>;
  if (
    typeof kuitansiIdentity.spreadsheetId !== "string"
    || typeof kuitansiIdentity.sequenceNumber !== "number"
    || typeof transportIdentity.spreadsheetId !== "string"
    || typeof transportIdentity.sequenceNumber !== "number"
    || typeof transportIdentity.documentId !== "string"
  ) {
    throw new Error("Identitas kedua keluaran Kuitansi Transport tidak valid.");
  }
  if (!context.targets.kuitranport || !context.targets.spjtranslok) {
    throw new Error("Spreadsheet Kuitansi Transport dan Transport Lokal harus dikonfigurasi.");
  }
  if (
    context.targets.kuitranport !== kuitansiIdentity.spreadsheetId
    || context.targets.spjtranslok !== transportIdentity.spreadsheetId
  ) {
    throw new Error("Konfigurasi spreadsheet berubah sejak identitas Kuitansi Transport disiapkan. Muat ulang draft sebelum melanjutkan.");
  }

  const values = document.values;
  const details = readRows(values.transportDetails);
  if (details.length === 0) throw new Error("Tambahkan minimal satu rincian peserta transport.");
  const normalized = details.map((detail, index) => {
    const name = personName(detail.personId ?? "", context);
    const rate = Number(detail.rate);
    if (
      !name
      || !detail.dariKecamatan?.trim()
      || !detail.kecamatanTujuan?.trim()
      || !detail.tanggalPelaksanaan
      || !/^\d+$/.test(detail.rate ?? "")
      || !Number.isSafeInteger(rate)
    ) {
      throw new Error(`Rincian peserta transport ${index + 1} belum lengkap atau tidak valid.`);
    }
    return { ...detail, name, rate };
  });
  const seen = new Set<string>();
  for (const detail of normalized) {
    const key = `${detail.name}|${detail.tanggalPelaksanaan}`;
    if (seen.has(key)) throw new Error("Satu orang tidak boleh memiliki perjalanan di tanggal yang sama.");
    seen.add(key);
  }

  const shared = context.shared;
  const program = requiredOptionName(shared, "program", "Program", context.programs);
  const kegiatan = requiredOptionName(shared, "kegiatan", "Kegiatan", context.kegiatan);
  const kro = requiredOptionName(shared, "kro", "KRO", context.kro);
  const ro = requiredOptionName(shared, "ro", "RO", context.ro);
  const komponen = requiredOptionName(shared, "komponen", "Komponen", context.komponen);
  const akun = requiredOptionName(shared, "akun", "Akun", context.akun);
  const creatorName = optionName(required(shared, "creator", "Pembuat daftar"), context.organik);
  const activityName = required(values, "tujuanPelaksanaan", "Tujuan pelaksanaan");
  const tanggalSuratTugas = formatDate(required(values, "tanggalSuratTugas", "Tanggal surat tugas"), "surat tugas");
  const tanggalSpj = formatDate(required(values, "tanggalSpj", "Tanggal SPJ"), "SPJ");
  const organikDetails = normalized.filter((detail) => detail.personId.startsWith("organik:"));
  const mitraDetails = normalized.filter((detail) => detail.personId.startsWith("mitra:"));
  const organikNames = organikDetails.map((detail) => detail.name).join(" | ");
  const mitraNames = mitraDetails.map((detail) => detail.name).join(" | ");
  const grandTotal = normalized.reduce((sum, detail) => sum + detail.rate, 0);
  const kuitansiId = String(identity.documentId ?? "");
  const kuitansiSequence = identity.sequenceNumber ?? 0;
  const transportId = transportIdentity.documentId;
  const transportSequence = transportIdentity.sequenceNumber;
  const kuitansiSheetId = kuitansiIdentity.spreadsheetId;
  const transportSheetId = transportIdentity.spreadsheetId;

  return {
    kuitansi: {
      spreadsheetId: kuitansiSheetId,
      module: "kuitranport",
      range: "KuitansiTransportLokal!A:X",
      idColumn: "B",
      id: kuitansiId,
      row: [
        kuitansiSequence,
        kuitansiId,
        activityName,
        required(values, "nomorSuratTugas", "Nomor surat tugas"),
        tanggalSuratTugas,
        program,
        kegiatan,
        kro,
        ro,
        komponen,
        akun,
        tanggalSpj,
        creatorName,
        organikNames,
        organikDetails.map((detail) => detail.dariKecamatan).join(" | "),
        organikDetails.map((detail) => detail.kecamatanTujuan).join(" | "),
        organikDetails.map((detail) => detail.rate).join(" | "),
        organikDetails.map((detail) => formatDate(detail.tanggalPelaksanaan, "pelaksanaan")).join(" | "),
        mitraNames,
        mitraDetails.map((detail) => detail.dariKecamatan).join(" | "),
        mitraDetails.map((detail) => detail.kecamatanTujuan).join(" | "),
        mitraDetails.map((detail) => detail.rate).join(" | "),
        mitraDetails.map((detail) => formatDate(detail.tanggalPelaksanaan, "pelaksanaan")).join(" | "),
        String(grandTotal),
      ],
    },
    transport: {
      spreadsheetId: transportSheetId,
      module: "spjtranslok",
      range: "TransportLokal!A:O",
      idColumn: "B",
      id: transportId,
      row: [
        transportSequence,
        transportId,
        activityName,
        activityName,
        program,
        kegiatan,
        kro,
        ro,
        komponen,
        akun,
        tanggalSpj,
        creatorName,
        organikNames,
        mitraNames,
        normalized.map((detail) =>
          `${detail.name} - ${detail.kecamatanTujuan} - ${formatDate(detail.tanggalPelaksanaan, "pelaksanaan")} - Rp ${detail.rate.toLocaleString("id-ID")}`
        ).join(" | "),
      ],
    },
  };
}

interface PackageMeetingParticipant {
  id: string;
  name: string;
  role: string;
  identity: string;
  unit: string;
  address: string;
  note: string;
  transport: number;
}

interface PackageMeeting {
  id: string;
  revision: number;
  name: string;
  number: string;
  start: string;
  end: string;
  venue: string;
  address: string;
  location: string;
  time: string;
  responsible: string;
  responsibleNip: string;
  organizer: string;
  organizerNip: string;
  ppk: string;
  ppkNip: string;
  notes: string;
  invitationAttachment: string;
  participants: PackageMeetingParticipant[];
  documents: string[];
  satker: string;
  satkerName: string;
  generatedFileId?: string;
  generatedFileName?: string;
  generatedFileUrl?: string;
  generatedAt?: string;
  updatedAt?: string;
}

function packageMeetingFromDocument(
  document: PackageDocumentInstance,
  id: string,
  context: PackageSubmissionContext,
): PackageMeeting {
  if (!context.satker || !context.siapMeetingSpreadsheetId || !context.siapMeetingSessionToken) {
    throw new Error("Satker, database Siap Meeting, dan sesi aplikasi harus tersedia.");
  }
  const values = document.values;
  const shared = context.shared;
  const resolveSignatory = (key: string, label: string) => {
    const personId = required(values, key, label);
    const person = context.organik.find((candidate) => candidate.id === personId);
    if (!person?.name.trim() || !person.nip?.trim()) {
      throw new Error(`${label} harus dipilih dari master Organik yang memiliki NIP.`);
    }
    return { name: person.name, nip: person.nip };
  };
  const responsible = resolveSignatory("responsible", "Penanggung jawab");
  const organizer = resolveSignatory("organizer", "Ketua penyelenggara");
  const ppk = resolveSignatory("ppk", "Pejabat Pembuat Komitmen");
  const participants: PackageMeetingParticipant[] = [];
  const participantIds = new Set<string>();
  for (const personId of (shared.organik ?? "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean)) {
    if (participantIds.has(`organik:${personId}`)) continue;
    participantIds.add(`organik:${personId}`);
    const person = context.organik.find((candidate) => candidate.id === personId);
    if (!person?.name.trim()) throw new Error("Peserta Organik terpilih tidak ditemukan pada master.");
    participants.push({
      id: `organik:${person.id}`,
      name: person.name,
      role: person.jabatan ?? "",
      identity: person.nip ?? "",
      unit: context.satkerName || "Organik BPS",
      address: person.kecamatan ?? "",
      note: "",
      transport: 0,
    });
  }
  for (const personId of (shared.mitra ?? "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean)) {
    if (participantIds.has(`mitra:${personId}`)) continue;
    participantIds.add(`mitra:${personId}`);
    const person = context.mitra.find((candidate) => candidate.id === personId);
    if (!person?.name.trim()) throw new Error("Peserta Mitra terpilih tidak ditemukan pada master.");
    participants.push({
      id: `mitra:${person.id}`,
      name: person.name,
      role: person.pekerjaan ?? "",
      identity: person.nik ?? "",
      unit: "Mitra Statistik",
      address: person.kecamatan ?? "",
      note: "",
      transport: 0,
    });
  }
  if (participants.length === 0) throw new Error("Pilih minimal satu peserta Organik atau Mitra pada data bersama.");

  const name = required(shared, "activityName", "Nama kegiatan");
  const start = required(shared, "startDate", "Tanggal pelaksanaan");
  formatDate(start, "pelaksanaan", "yyyy-MM-dd");
  return {
    id,
    revision: 0,
    name,
    number: values.number?.trim() ?? "",
    start,
    end: shared.endDate?.trim() ?? "",
    venue: values.venue?.trim() ?? "",
    address: values.address?.trim() ?? "",
    location: values.location?.trim() || "Kantor",
    time: values.time?.trim() ?? "",
    responsible: responsible.name,
    responsibleNip: responsible.nip,
    organizer: organizer.name,
    organizerNip: organizer.nip,
    ppk: ppk.name,
    ppkNip: ppk.nip,
    notes: values.notes?.trim() ?? "",
    invitationAttachment: name.trim() ? `Surat Undangan ${name.trim()}` : "Surat Undangan Rapat",
    participants,
    documents: ["Daftar Hadir", "Undangan", "KENDIS", "D-RIIL", "Lampiran LHP"],
    satker: context.satker,
    satkerName: context.satkerName || context.satker,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matchesPackageMeeting(existing: unknown, candidate: PackageMeeting): boolean {
  if (!isRecord(existing) || existing.id !== candidate.id) return false;
  const fields: Array<keyof PackageMeeting> = [
    "name", "number", "start", "end", "venue", "address", "location", "time",
    "responsible", "responsibleNip", "organizer", "organizerNip", "ppk", "ppkNip",
    "notes", "invitationAttachment", "participants", "documents", "satker", "satkerName",
  ];
  return fields.every((fieldName) =>
    JSON.stringify(existing[fieldName]) === JSON.stringify(candidate[fieldName])
  );
}

const SITATAN_TASK_ORDER: SitatanType = "Surat Perintah/Surat Tugas";
const SITATAN_NATURE_REQUIRED = new Set<SitatanType>([
  SITATAN_TASK_ORDER,
  "Surat Dinas",
  "Surat Undangan Intern",
  "Surat Undangan Ekstern",
]);
const SITATAN_SUBJECT_REQUIRED = new Set<SitatanType>([
  SITATAN_TASK_ORDER,
  "Surat Dinas",
  "Nota Dinas/Memorandum",
  "Surat Undangan Intern",
  "Surat Undangan Ekstern",
]);
const SITATAN_RECIPIENT_REQUIRED = new Set<SitatanType>([
  "Surat Dinas",
  "Nota Dinas/Memorandum",
  "Surat Undangan Intern",
  "Surat Undangan Ekstern",
  "Surat Pengantar",
  "Formulir Permintaan",
]);

interface SitatanPackageIdentity {
  spreadsheetId: string;
  year: string;
  serial: number;
  number: string;
  date: string;
  createdAt: string;
}

function sitatanTypeFromDocument(document: PackageDocumentInstance): SitatanType {
  const type = document.documentType.slice("sitatan:".length);
  if (
    !document.documentType.startsWith("sitatan:")
    || !isSitatanType(type)
    || type === "Surat Keputusan"
  ) {
    throw new Error(`Jenis Sitatan "${type}" belum didukung oleh adapter paket.`);
  }
  return type;
}

function sitatanIdentityFromMetadata(metadata: Record<string, unknown> | undefined): SitatanPackageIdentity {
  const value = metadata?.sitatan;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Identitas nomor Sitatan belum tersimpan untuk pengiriman.");
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.year !== "string"
    || typeof record.spreadsheetId !== "string"
    || typeof record.serial !== "number"
    || typeof record.number !== "string"
    || typeof record.date !== "string"
    || typeof record.createdAt !== "string"
  ) {
    throw new Error("Identitas nomor Sitatan tidak valid.");
  }
  return {
    spreadsheetId: record.spreadsheetId,
    year: record.year,
    serial: record.serial,
    number: record.number,
    date: record.date,
    createdAt: record.createdAt,
  };
}

async function readSitatanPackageRows(
  spreadsheetId: string,
  sessionToken: string,
  includeBastColumns = false,
): Promise<string[][]> {
  const { values } = await readSheetValues({
    spreadsheetId,
    range: includeBastColumns ? "DARI_WEB!A:AN" : "DARI_WEB!A:AE",
    sessionToken,
    module: "sitatan",
  });
  const headers = values[0]?.slice(0, SITATAN_HEADERS.length).map((header) => header.trim().toLowerCase()) ?? [];
  if (SITATAN_HEADERS.some((header, index) => headers[index] !== header)) {
    throw new Error("Header tab DARI_WEB tidak sesuai dengan struktur Sitatan yang disepakati.");
  }
  return values;
}

async function ensureSitatanBastPackageHeaders(
  spreadsheetId: string,
  sessionToken: string,
): Promise<void> {
  await invokeSitatanAppsScript({
    operation: "sitatan-ensure-bast-columns",
    spreadsheetId,
    sessionToken,
    module: "sitatan",
  });
  const { values } = await readSheetValues({
    spreadsheetId,
    range: "DARI_WEB!AM:AN",
    sessionToken,
    module: "sitatan",
  });
  const headers = values[0] ?? [];
  if (SITATAN_BAST_HEADERS.every((header, index) =>
    headers[index]?.trim().toLowerCase() === header
  )) return;
  if (headers.some((header) => header.trim())) {
    throw new Error("Kolom AM:AN pada DARI_WEB sudah digunakan. Periksa header sebelum menyimpan Serah Terima.");
  }
  if (values.slice(1).some((row) => row.some((value) => value.trim()))) {
    throw new Error("Kolom AM:AN DARI_WEB berisi data tanpa header; periksa isi kolom sebelum menyimpan Serah Terima.");
  }
  await invokeSitatanAppsScript({
    spreadsheetId,
    operation: "update",
    range: "DARI_WEB!AM1:AN1",
    values: [[...SITATAN_BAST_HEADERS]],
    valueInputOption: "RAW",
    module: "sitatan",
    sessionToken,
  });
}

function sitatanBastDataFromDocument(
  document: PackageDocumentInstance,
  context: PackageSubmissionContext,
): SitatanBastFormData {
  const formType = document.values.formType;
  if (formType !== "Persediaan" && formType !== "BMN") {
    throw new Error("Pilih jenis formulir Serah Terima.");
  }

  const parties = readRows(document.values.partyDetails);
  const expectedPartyCount = formType === "Persediaan" ? 2 : 1;
  if (parties.length !== expectedPartyCount) {
    throw new Error(
      formType === "Persediaan"
        ? "Serah Terima Persediaan memerlukan tepat dua pihak."
        : "Serah Terima BMN memerlukan tepat satu pihak kedua.",
    );
  }
  const resolveParty = (row: Record<string, string>, label: string) => {
    const person = context.organik.find((option) => option.id === row.personId?.trim());
    const party = {
      nama: row.nama?.trim() || person?.name.trim() || "",
      jabatan: row.jabatan?.trim() || person?.jabatan?.trim() || "",
      nip: row.nip?.trim() || person?.nip?.trim() || "",
    };
    if (!party.nama || !party.jabatan || !party.nip) {
      throw new Error(`Lengkapi nama, jabatan, dan NIP ${label}.`);
    }
    return party;
  };
  const items = readRows(document.values.items);
  if (!items.length) throw new Error("Tambahkan minimal satu barang Serah Terima.");
  const defaults = emptySitatanBastFormData(formType);

  if (formType === "Persediaan") {
    const [pihak1, pihak2] = parties.map((party, index) =>
      resolveParty(party, index === 0 ? "pihak pertama" : "pihak kedua")
    );
    return {
      formType,
      persediaan: {
        pihak1Nama: pihak1.nama,
        pihak1Jabatan: pihak1.jabatan,
        pihak1Nip: pihak1.nip,
        pihak2Nama: pihak2.nama,
        pihak2Jabatan: pihak2.jabatan,
        pihak2Nip: pihak2.nip,
        items: items.map((item, index) => ({
          namaBarang: required(item, "namaBarang", `Nama barang ${index + 1}`),
          kodeBarang: required(item, "kodeBarang", `Kode barang ${index + 1}`),
          satuan: required(item, "satuan", `Satuan barang ${index + 1}`),
          volume: required(item, "volume", `Volume barang ${index + 1}`),
        })),
      },
      bmn: defaults.bmn,
    };
  }

  const pihak2 = resolveParty(parties[0], "pihak kedua");
  return {
    formType,
    persediaan: defaults.persediaan,
    bmn: {
      pihak2Nama: pihak2.nama,
      pihak2Nip: pihak2.nip,
      pihak2Jabatan: pihak2.jabatan,
      items: items.map((item, index) => ({
        jenisBarang: required(item, "jenisBarang", `Jenis barang ${index + 1}`),
        merk: required(item, "merk", `Merk barang ${index + 1}`),
        type: required(item, "type", `Type barang ${index + 1}`),
        tahunPerolehan: required(item, "tahunPerolehan", `Tahun perolehan barang ${index + 1}`),
        nup: required(item, "nup", `NUP barang ${index + 1}`),
      })),
    },
  };
}

function sitatanBastSubject(formData: SitatanBastFormData): string {
  const names = formData.formType === "BMN"
    ? formData.bmn.items.map((item) => item.jenisBarang.trim()).filter(Boolean)
    : formData.persediaan.items.map((item) => item.namaBarang.trim()).filter(Boolean);
  const joinedNames = names.length < 2
    ? names[0] ?? ""
    : `${names.slice(0, -1).join(", ")} dan ${names[names.length - 1]}`;
  return `Serah Terima ${formData.formType}${joinedNames ? ` ${joinedNames}` : ""}`;
}

function sitatanPackageRow(
  document: PackageDocumentInstance,
  identity: Pick<EDocumentPackageResultRef, "documentId" | "metadata">,
  context: PackageSubmissionContext,
): string[] {
  const type = sitatanTypeFromDocument(document);
  const values = document.values;
  const identityData = sitatanIdentityFromMetadata(identity.metadata);
  if (
    !context.sitatanSpreadsheetId
    || identityData.spreadsheetId !== context.sitatanSpreadsheetId
  ) {
    throw new Error("Konfigurasi spreadsheet Sitatan berubah sejak nomor dicadangkan. Muat ulang draft sebelum melanjutkan.");
  }
  const insert = values.insert === "Ya";
  const bastData = type === SITATAN_BAST_TYPE
    ? sitatanBastDataFromDocument(document, context)
    : undefined;
  const archiveCode = values.archiveCode?.trim() ?? "";
  const archiveSubcode = values.archiveSubcode?.trim() ?? "";
  const effectiveArchiveCode = type === SITATAN_TASK_ORDER && !archiveCode ? "KP" : archiveCode;
  const effectiveArchiveSubcode = type === SITATAN_TASK_ORDER && !archiveSubcode ? "650" : archiveSubcode;
  const nature = values.nature?.trim() ?? "";
  const body = type === SITATAN_BAST_TYPE ? "" : required(values, "content", "Isi Surat");
  const subject = values.subject?.trim() ?? "";
  const recipient = values.recipient?.trim() ?? "";
  if (SITATAN_NATURE_REQUIRED.has(type) && !nature) throw new Error("Sifat surat wajib dipilih.");
  if (SITATAN_SUBJECT_REQUIRED.has(type) && !subject) throw new Error("Perihal wajib diisi.");
  if (SITATAN_RECIPIENT_REQUIRED.has(type) && !recipient) throw new Error("Kepada wajib diisi.");
  if (type === "Nota Dinas/Memorandum" && !values.sender?.trim()) throw new Error("Dari wajib diisi.");
  if (requiresArchiveCode(type) && (!effectiveArchiveCode || !effectiveArchiveSubcode)) {
    throw new Error("Kode dan subkode arsip wajib dipilih.");
  }
  const startDate = context.shared.startDate?.trim() ?? "";
  const endDate = context.shared.endDate?.trim() ?? "";
  const destination = values.destination?.trim() ?? "";
  if (type === SITATAN_TASK_ORDER && (!startDate || !endDate || !destination)) {
    throw new Error("Surat Perintah/Surat Tugas memerlukan tanggal mulai, tanggal selesai, dan tempat tujuan.");
  }
  if (type === SITATAN_TASK_ORDER && endDate < startDate) {
    throw new Error("Tanggal selesai kegiatan tidak boleh sebelum tanggal mulai.");
  }
  if (insert) {
    const enteredDate = required(context.shared, "documentDate", "Tanggal surat sisip");
    const dateObject = parseISO(enteredDate);
    const today = format(new Date(), "yyyy-MM-dd");
    if (
      !isValid(dateObject)
      || format(dateObject, "yyyy-MM-dd") !== enteredDate
      || enteredDate < `${identityData.year}-01-01`
      || enteredDate > today
    ) {
      throw new Error("Tanggal Surat Sisip harus valid, berada pada tahun berjalan, dan tidak melewati hari ini.");
    }
    if (enteredDate !== identityData.date) {
      throw new Error("Tanggal surat berubah setelah nomor dicadangkan. Batalkan dan buat draft baru agar nomor konsisten.");
    }
  }
  const row = [
    identity.documentId ?? "",
    identityData.year,
    type,
    String(identityData.serial),
    identityData.number,
    identityData.date,
    body.trim(),
    insert ? "Ya" : "",
    requiresArchiveCode(type) ? effectiveArchiveCode : "",
    requiresArchiveCode(type) ? normalizeArchiveSubcode(effectiveArchiveSubcode) : "",
    nature,
    bastData ? sitatanBastSubject(bastData) : subject,
    recipient,
    values.sender?.trim() ?? "",
    selectedNames(context.shared.organik, context.organik).join("; "),
    selectedNames(context.shared.mitra, context.mitra).join("; "),
    startDate,
    endDate,
    destination,
    values.costBearer?.trim() ?? "",
    values.eSign === "Ya" ? "Ya" : "",
    values.notes?.trim() ?? "",
    context.username,
    identityData.createdAt,
    "belum upload",
    "",
    "",
    "Aktif",
    "",
    "",
    "",
  ];
  if (bastData) {
    row.push(...SITATAN_SK_HEADERS.map(() => ""), bastData.formType, JSON.stringify(bastData));
  }
  return row;
}

function rowsForDocument(
  document: PackageDocumentInstance,
  identity: Pick<EDocumentPackageResultRef, "documentId" | "sequenceNumber" | "metadata">,
  context: PackageSubmissionContext,
): unknown[] {
  const { values } = document;
  const { shared } = context;
  const organikNames = selectedNames(shared.organik, context.organik).join(" | ");
  const mitraNames = selectedNames(shared.mitra, context.mitra).join(" | ");
  const creator = document.documentType.startsWith("sitatan:")
    || document.documentType === "bapp-bast-bap"
    ? context.username
    : optionName(required(shared, "creator", "Pembuat daftar"), context.organik);
  const activityName = shared.activityName?.trim() ?? "";
  const activityDetail = shared.activityDetail?.trim() ?? "";
  const sequenceNumber = identity.sequenceNumber ?? "";
  const documentId = identity.documentId ?? "";

  switch (document.documentType) {
    case "daftar-hadir":
      return [
        sequenceNumber,
        documentId,
        required({ ...shared, ...values }, "activityName", "Nama kegiatan"),
        activityDetail,
        required(values, "jenis", "Jenis kegiatan"),
        requiredOptionName(shared, "program", "Program", context.programs),
        requiredOptionName(shared, "kegiatan", "Kegiatan", context.kegiatan),
        requiredOptionName(shared, "kro", "KRO", context.kro),
        requiredOptionName(shared, "ro", "RO", context.ro),
        requiredOptionName(shared, "komponen", "Komponen", context.komponen),
        requiredOptionName(shared, "akun", "Akun", context.akun),
        formatDate(required(shared, "startDate", "Tanggal mulai kegiatan"), "mulai", "dd MMMM yyyy"),
        formatDate(required(shared, "endDate", "Tanggal akhir kegiatan"), "selesai", "dd MMMM yyyy"),
        creator,
        organikNames,
        mitraNames,
      ];
    case "lembur-laporan": {
      const workItems = splitLines(values.uraianKegiatan);
      const outputs = splitLines(values.outputHasil);
      if (workItems.length === 0) throw new Error("Minimal satu uraian kegiatan wajib diisi.");
      if (outputs.length === 0) throw new Error("Minimal satu output hasil wajib diisi.");
      if (!organikNames) throw new Error("Pilih minimal satu Organik BPS pada bagian data bersama.");
      return [
        sequenceNumber,
        documentId,
        required(values, "nomorSuratTugasLembur", "Nomor surat tugas lembur"),
        formatDate(required(values, "tanggalSuratTugasLembur", "Tanggal surat tugas lembur"), "surat tugas"),
        required(values, "tujuanPelaksanaan", "Tujuan pelaksanaan"),
        organikNames,
        formatDate(required(values, "tanggalPelaksanaan", "Tanggal pelaksanaan"), "pelaksanaan"),
        workItems.join(" | "),
        outputs.join(" | "),
        creator,
        "",
        "",
      ];
    }
    case "surat-pernyataan":
      if (!organikNames && !mitraNames) {
        throw new Error("Pilih minimal satu Organik BPS atau Mitra Statistik pada bagian data bersama.");
      }
      if (values.jenisSuratPernyataan === "Fasilitas Kantor Tidak Memenuhi" && selectedNames(shared.organik, context.organik).length !== 1) {
        throw new Error("Untuk 'Fasilitas Kantor Tidak Memenuhi' harus dipilih tepat satu Organik BPS.");
      }
      return [
        sequenceNumber,
        documentId,
        required(values, "jenisSuratPernyataan", "Jenis surat pernyataan"),
        organikNames,
        mitraNames,
        required(shared, "activityName", "Nama kegiatan"),
        formatDate(required(values, "tanggalSuratPernyataan", "Tanggal surat pernyataan"), "surat pernyataan"),
        creator,
      ];
    case "tanda-terima": {
      const items = readRows(values.daftarItem);
      if (items.length === 0 || items.length > 15) {
        throw new Error("Tanda Terima memerlukan 1 sampai 15 rincian barang.");
      }
      if (!organikNames && !mitraNames) {
        throw new Error("Pilih penerima Organik atau Mitra pada bagian data bersama.");
      }
      const itemCells: string[] = [];
      for (let index = 0; index < 15; index += 1) {
        const item = items[index];
        if (!item) {
          itemCells.push("", "", "");
          continue;
        }
        if (!item.namaItem?.trim() || !item.banyaknya?.trim() || !item.satuan?.trim()) {
          throw new Error(`Rincian barang ${index + 1} belum lengkap.`);
        }
        itemCells.push(item.namaItem, item.banyaknya, item.satuan);
      }
      return [
        sequenceNumber,
        documentId,
        required(shared, "activityName", "Nama kegiatan"),
        activityDetail,
        formatDate(
          required({ ...shared, ...values, tanggalPembuatanDaftar: values.tanggalPembuatanDaftar || shared.documentDate }, "tanggalPembuatanDaftar", "Tanggal pembuatan daftar"),
          "pembuatan daftar",
        ),
        creator,
        organikNames,
        mitraNames,
        ...itemCells,
      ];
    }
    case "transport-lokal": {
      const organikDetails = readRows(values.organikDetails);
      const mitraDetails = readRows(values.mitraDetails);
      if (organikDetails.length + mitraDetails.length === 0) {
        throw new Error("Pilih peserta Organik atau Mitra pada bagian data bersama.");
      }
      const summaries = [
        ...organikDetails.map((row) => ({
          ...row,
          nama: context.organik.find((person) => person.id === row.nama)?.name ?? "",
        })),
        ...mitraDetails.map((row) => ({
          ...row,
          nama: context.mitra.find((person) => person.id === row.nama)?.name ?? "",
        })),
      ];
      if (summaries.some((row) => !row.nama || !row.kecamatan || !row.tanggal || !row.tarif)) {
        throw new Error("Lengkapi kecamatan, tanggal, dan tarif untuk setiap peserta transport.");
      }
      return [
        sequenceNumber,
        documentId,
        required(shared, "activityName", "Nama kegiatan"),
        activityDetail,
        requiredOptionName(shared, "program", "Program", context.programs),
        requiredOptionName(shared, "kegiatan", "Kegiatan", context.kegiatan),
        requiredOptionName(shared, "kro", "KRO", context.kro),
        requiredOptionName(shared, "ro", "RO", context.ro),
        requiredOptionName(shared, "komponen", "Komponen", context.komponen),
        requiredOptionName(shared, "akun", "Akun", context.akun),
        formatDate(values.tanggalSpj, "SPJ"),
        creator,
        namedPeople(organikDetails, context.organik),
        namedPeople(mitraDetails, context.mitra),
        summaries.map((row) =>
          `${row.nama} - ${row.kecamatan} - ${formatDate(row.tanggal, "pelaksanaan")} - Rp ${Number(row.tarif).toLocaleString("id-ID")}`
        ).join(" | "),
      ];
    }
    case "uang-harian-transport":
      if (!organikNames || !mitraNames) {
        throw new Error("Uang Harian dan Transport memerlukan peserta Organik dan Mitra pada bagian data bersama.");
      }
      return [
        sequenceNumber,
        documentId,
        required(shared, "activityName", "Nama kegiatan"),
        activityDetail,
        required(values, "jenis", "Jenis kegiatan"),
        requiredOptionName(shared, "program", "Program", context.programs),
        requiredOptionName(shared, "kegiatan", "Kegiatan", context.kegiatan),
        requiredOptionName(shared, "kro", "KRO", context.kro),
        requiredOptionName(shared, "ro", "RO", context.ro),
        requiredOptionName(shared, "komponen", "Komponen", context.komponen),
        requiredOptionName(shared, "akun", "Akun", context.akun),
        required(values, "trainingCenter", "Tempat pelatihan"),
        formatDate(required({ ...shared, ...values, tanggalMulai: values.tanggalMulai || shared.startDate }, "tanggalMulai", "Tanggal mulai"), "mulai"),
        formatDate(required({ ...shared, ...values, tanggalSelesai: values.tanggalSelesai || shared.endDate }, "tanggalSelesai", "Tanggal selesai"), "selesai"),
        formatDate(required({ ...shared, ...values, tanggalSpj: values.tanggalSpj || shared.documentDate }, "tanggalSpj", "Tanggal SPJ"), "SPJ"),
        creator,
        organikNames,
        mitraNames,
      ];
    case "spj-honor": {
      const details = readRows(values.rincianHonor);
      if (details.length === 0) throw new Error("Tambahkan rincian honor minimal satu orang.");
      const lineItems = details.map((detail, index) => {
        const name = personName(detail.personId ?? "", context);
        if (!detail.honorPerOrang?.trim() || !detail.kehadiran?.trim() || !detail.pph21?.trim()) {
          throw new Error(`Rincian honor ${index + 1} belum lengkap.`);
        }
        const amount = Number(detail.honorPerOrang);
        const attendance = Number(detail.kehadiran);
        const taxPercent = Number(detail.pph21);
        if (!name || !Number.isFinite(amount) || !Number.isFinite(attendance) || !Number.isFinite(taxPercent)) {
          throw new Error(`Rincian honor ${index + 1} belum lengkap.`);
        }
        const total = Math.max(0, amount * attendance * (1 - taxPercent / 100));
        return {
          detail,
          name,
          total,
          type: detail.personId.startsWith("mitra:") ? "mitra" : "organik",
          summary: `${name}: ${total.toLocaleString("id-ID")} (${attendance}x${amount.toLocaleString("id-ID")} - PPh ${taxPercent}%)`,
        };
      });
      return [
        documentId,
        required(shared, "activityName", "Nama kegiatan"),
        activityDetail,
        optionName(values.jenis, context.jenis),
        requiredOptionName(shared, "program", "Program", context.programs),
        requiredOptionName(shared, "kegiatan", "Kegiatan", context.kegiatan),
        requiredOptionName(shared, "kro", "KRO", context.kro),
        requiredOptionName(shared, "ro", "RO", context.ro),
        requiredOptionName(shared, "komponen", "Komponen", context.komponen),
        requiredOptionName(shared, "akun", "Akun", context.akun),
        formatDate(values.tanggalSpj || shared.documentDate, "SPJ"),
        creator,
        lineItems.filter((item) => item.type === "organik").map((item) => item.name).join(" | "),
        lineItems.filter((item) => item.type === "mitra").map((item) => item.name).join(" | "),
        lineItems.map((item) => item.summary).join(" | "),
        "",
        "",
      ];
    }
    case "dokumen-pengadaan": {
      const requiredFields: Array<[string, string]> = [
        ["namaPaket", "Nama paket pengadaan"],
        ["kodeKegiatan", "Kode kegiatan"],
        ["jenisPengadaan", "Jenis pengadaan"],
        ["tanggalMulai", "Tanggal mulai"],
        ["tanggalSelesai", "Tanggal selesai"],
        ["volume", "Volume"],
        ["satuan", "Satuan"],
        ["nilaiPaguAnggaran", "Nilai pagu anggaran"],
        ["hargaSatuanAwal", "Harga satuan awal (HPS)"],
        ["hargaPenawaranPenyedia", "Harga penawaran penyedia"],
        ["hargaSatuanSetelahNego", "Harga satuan setelah negosiasi"],
        ["metodePengadaan", "Metode pengadaan"],
        ["bentukKontrak", "Bentuk/bukti kontrak"],
        ["jenisKontrak", "Jenis kontrak"],
        ["caraPembayaran", "Cara pembayaran"],
      ];
      for (const [key, label] of requiredFields) required(values, key, label);
      const subtotalNego = parseCurrency(values.subtotalNegosiasi);
      if (subtotalNego > parseCurrency(values.nilaiPaguAnggaran)) {
        throw new Error("Subtotal negosiasi tidak boleh melebihi nilai pagu anggaran.");
      }
      return [
        sequenceNumber,
        documentId,
        values.kodeKegiatan,
        values.namaPaket,
        values.jenisPengadaan,
        formatDate(values.tanggalMulai, "mulai pelaksanaan"),
        formatDate(values.tanggalSelesai, "selesai pelaksanaan"),
        values.spesifikasiTeknis ?? "",
        values.volume,
        values.satuan,
        parseCurrency(values.nilaiPaguAnggaran),
        parseCurrency(values.hargaSatuanAwal),
        parseCurrency(values.hargaPenawaranPenyedia),
        parseCurrency(values.subtotalPenawaran),
        parseCurrency(values.hargaSatuanSetelahNego),
        subtotalNego,
        parseCurrency(values.selisihNegosiasi),
        values.metodePengadaan,
        values.bentukKontrak,
        values.jenisKontrak,
        values.caraPembayaran,
        values.uangMuka ?? "",
        values.pphPersentase ?? "",
        values.ppnPersentase ?? "",
        values.nomorFormulirPermintaan ?? "",
        formatDate(values.tanggalFormulirPermintaan, "formulir permintaan"),
        formatDate(values.tanggalKak, "KAK"),
        values.nomorKertasKerjaHPS ?? "",
        values.namaPenyedia ?? "",
        values.namaPerwakilan ?? "",
        values.jabatan ?? "",
        values.alamatPenyedia ?? "",
        values.namaBank ?? "",
        values.nomorRekening ? `'${values.nomorRekening}` : "",
        values.atasNamaRekening ?? "",
        values.npwpPenyedia ?? "",
        values.nomorSuratPenawaranHarga ?? "",
        values.nomorSuratPermintaanPembayaran ?? "",
        values.nomorInvoice ?? "",
      ];
    }
    case "kak": {
      const activities = readRows(values.rincianKegiatan);
      if (activities.length === 0 || activities.length > 15) {
        throw new Error("KAK memerlukan 1 sampai 15 rincian kegiatan.");
      }
      const activityCells: string[] = [];
      for (let index = 0; index < 15; index += 1) {
        const activity = activities[index];
        if (!activity) {
          activityCells.push("", "", "", "");
          continue;
        }
        if (!activity.namaKegiatan?.trim() || !activity.volume?.trim() || !activity.satuan?.trim() || !activity.hargaSatuan?.trim()) {
          throw new Error(`Rincian kegiatan KAK ${index + 1} belum lengkap.`);
        }
        activityCells.push(activity.namaKegiatan, activity.volume, activity.satuan, activity.hargaSatuan);
      }
      const waveCount = values.jenisKak === "Belanja Paket Meeting" ? Number(values.jumlahGelombang) : 0;
      if (values.jenisKak === "Belanja Paket Meeting" && (!Number.isInteger(waveCount) || waveCount < 1 || waveCount > 15)) {
        throw new Error("Jumlah gelombang paket meeting harus antara 1 sampai 15.");
      }
      const waves = readRows(values.tanggalGelombang);
      if (waveCount > 0 && waves.length < waveCount) {
        throw new Error("Tanggal seluruh gelombang paket meeting wajib diisi.");
      }
      const waveCells: string[] = [];
      for (let index = 0; index < 15; index += 1) {
        const wave = index < waveCount ? waves[index] : undefined;
        if (wave && (!wave.startDate || !wave.endDate)) {
          throw new Error(`Tanggal gelombang ${index + 1} belum lengkap.`);
        }
        waveCells.push(
          wave ? formatDate(wave.startDate, `mulai gelombang ${index + 1}`) : "",
          wave ? formatDate(wave.endDate, `selesai gelombang ${index + 1}`) : "",
        );
      }
      const jenisKak = required(values, "jenisKak", "Jenis KAK");
      if (values.jenisKak === "Belanja Paket Meeting") required(values, "jenisPaketMeeting", "Jenis paket meeting");
      const startDate = required(shared, "startDate", "Tanggal mulai kegiatan");
      const endDate = required(shared, "endDate", "Tanggal akhir kegiatan");
      const submissionDate = required(values, "tanggalPengajuanKAK", "Tanggal pengajuan KAK");
      if (submissionDate > startDate) {
        throw new Error("Tanggal pengajuan KAK harus sebelum tanggal mulai kegiatan.");
      }
      if (startDate > endDate) {
        throw new Error("Tanggal akhir kegiatan harus setelah atau sama dengan tanggal mulai.");
      }
      const budgetName = (key: string, options: PackageOption[]) =>
        requiredOptionName(shared, key, key, options);
      return [
        sequenceNumber,
        documentId,
        jenisKak,
        values.jenisPaketMeeting ?? "",
        budgetName("program", context.programs),
        budgetName("kegiatan", context.kegiatan),
        budgetName("kro", context.kro),
        budgetName("ro", context.ro),
        budgetName("komponen", context.komponen),
        budgetName("akun", context.akun),
        required(values, "paguAnggaran", "Pagu anggaran"),
        formatDate(submissionDate, "pengajuan KAK"),
        formatDate(startDate, "mulai kegiatan"),
        formatDate(endDate, "akhir kegiatan"),
        creator,
        ...activityCells,
        values.jumlahGelombang ?? "",
        ...waveCells,
        "",
        "",
        "",
      ];
    }
    case "kuitansi-perjalanan": {
      const type = required(values, "jenisPerjalanan", "Jenis perjalanan");
      const localDetails = readRows(values.rincianKecamatan);
      if (type === "Dalam Kota" && (localDetails.length === 0 || localDetails.length > 10)) {
        throw new Error("Perjalanan Dalam Kota memerlukan 1 sampai 10 rincian kecamatan.");
      }
      if (type === "Luar Kota") {
        for (const [key, label] of [
          ["kabupatenKota", "Kabupaten/kota tujuan"],
          ["namaTempatTujuan", "Nama tempat tujuan"],
          ["tanggalBerangkat", "Tanggal berangkat"],
          ["tanggalKembali", "Tanggal kembali"],
        ]) required(values, key, label);
      }
      const subdistrictCells: string[] = [];
      for (let index = 0; index < 10; index += 1) {
        const detail = localDetails[index];
        if (!detail) {
          subdistrictCells.push("", "", "");
          continue;
        }
        if (!detail.kecamatan || !detail.tanggalBerangkat || !detail.tanggalKembali) {
          throw new Error(`Rincian kecamatan ${index + 1} belum lengkap.`);
        }
        if (detail.tanggalBerangkat > detail.tanggalKembali) {
          throw new Error(`Tanggal kembali harus setelah tanggal berangkat pada kecamatan ${index + 1}.`);
        }
        subdistrictCells.push(
          detail.kecamatan,
          formatDate(detail.tanggalBerangkat, `berangkat kecamatan ${index + 1}`),
          formatDate(detail.tanggalKembali, `kembali kecamatan ${index + 1}`),
        );
      }
      if (values.tanggalBerangkat && values.tanggalKembali && values.tanggalBerangkat > values.tanggalKembali) {
        throw new Error("Tanggal kembali harus setelah tanggal berangkat.");
      }
      const tanggalBerangkat = values.tanggalBerangkat
        ? formatDate(values.tanggalBerangkat, "berangkat")
        : "";
      const tanggalKembali = values.tanggalKembali
        ? formatDate(values.tanggalKembali, "kembali")
        : "";
      const tanggalSuratTugas = formatDate(required(values, "tanggalSuratTugas", "Tanggal surat tugas"), "surat tugas");
      const tanggalPengajuan = formatDate(
        required({ ...shared, ...values, tanggalPengajuan: values.tanggalPengajuan || shared.documentDate }, "tanggalPengajuan", "Tanggal pengajuan"),
        "pengajuan",
      );
      const executor = context.organik.find((person) => person.id === values.namaPelaksana)?.name
        ?? required(values, "namaPelaksana", "Nama pelaksana");
      const budgetName = (key: string, label: string, options: PackageOption[]) =>
        requiredOptionName(shared, key, label, options);
      return [
        sequenceNumber,
        documentId,
        required(values, "nomorSuratTugas", "Nomor surat tugas"),
        tanggalSuratTugas,
        executor,
        required(values, "tujuanPerjalanan", "Tujuan perjalanan"),
        type === "Luar Kota" ? required(values, "kabupatenKota", "Kabupaten/kota tujuan") : "",
        type === "Luar Kota" ? required(values, "namaTempatTujuan", "Nama tempat tujuan") : "",
        tanggalBerangkat,
        tanggalKembali,
        tanggalPengajuan,
        budgetName("program", "Program", context.programs),
        budgetName("kegiatan", "Kegiatan", context.kegiatan),
        budgetName("kro", "KRO", context.kro),
        budgetName("ro", "RO", context.ro),
        budgetName("komponen", "Komponen", context.komponen),
        budgetName("akun", "Akun", context.akun),
        parseCurrency(values.biayaTransport),
        parseCurrency(values.biayaBBM),
        parseCurrency(values.biayaPenginapan),
        type,
        ...subdistrictCells,
        "",
        "",
        creator,
        context.username,
      ];
    }
    case "kuitansi-transport":
      return kuitansiTransportRows(document, identity, context).kuitansi.row;
    case "bapp-bast-bap": {
      const form = bappFormFromDocument(document);
      if (form.items.length === 0) throw new Error("Tambahkan minimal satu rincian barang/jasa.");
      for (const [index, item] of form.items.entries()) {
        if (!item.name || !item.specification || !item.unit) {
          throw new Error(`Lengkapi nama, spesifikasi, dan satuan barang ${index + 1}.`);
        }
      }
      if (!Number.isSafeInteger(form.discount) || form.discount < 0 || form.discount > form.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)) {
        throw new Error("Potongan/diskon tidak boleh melebihi harga produk.");
      }
      if (!Number.isSafeInteger(form.additionalCost) || form.additionalCost < 0) {
        throw new Error("Biaya tambahan tidak valid.");
      }
      const totals = calculateBappBastBapTotals(form);
      const numbers = bappNumbersFromMetadata(identity.metadata);
      return [
        documentId,
        typeof identity.metadata?.createdAt === "string" ? identity.metadata.createdAt : new Date().toISOString(),
        context.username,
        numbers.bapp,
        form.bappDate,
        numbers.bast,
        form.bastDate,
        numbers.bap,
        form.bapDate,
        form.procurementMethod,
        form.packageName.trim(),
        form.deliveryOrderNumber.trim(),
        form.invoiceNumber.trim(),
        form.invoiceDate,
        form.receiptNumber.trim(),
        form.receiptDate,
        form.deliveryDate,
        form.recipientName.trim(),
        form.recipientTitle.trim(),
        form.bpsOfficerName.trim(),
        form.bpsOfficerNip.trim(),
        form.bpsOfficerTitle.trim(),
        form.supplierName.trim(),
        form.supplierRepresentative.trim(),
        form.supplierRepresentativeTitle.trim(),
        form.supplierIdentityNumber.trim(),
        form.supplierAddress.trim(),
        JSON.stringify(form.items),
        "",
        String(totals.products),
        String(form.discount),
        String(form.additionalCost),
        String(totals.payment),
        totals.paymentWords,
        "Data tersimpan",
        form.recipientNip.trim(),
        "",
      ];
    }
    default:
      if (document.documentType.startsWith("sitatan:")) {
        return sitatanPackageRow(document, identity, context);
      }
      throw new Error(`Adapter untuk dokumen "${document.documentType}" belum tersedia.`);
  }
}

export function validatePackageDocument(
  document: PackageDocumentInstance,
  context: PackageSubmissionContext,
): void {
  if (document.documentType === "siap-meeting") {
    packageMeetingFromDocument(document, "validasi", context);
    return;
  }
  if (document.documentType.startsWith("sitatan:")) {
    if (!context.sitatanSpreadsheetId || !context.satker) {
      throw new Error("Spreadsheet Sitatan dan Satker harus tersedia sebelum pengiriman.");
    }
    const today = format(new Date(), "yyyy-MM-dd");
    const year = format(new Date(), "yyyy");
    const date = document.values.insert === "Ya" ? context.shared.documentDate ?? "" : today;
    rowsForDocument(document, {
      documentId: "",
      sequenceNumber: 0,
      metadata: {
        sitatan: {
          spreadsheetId: context.sitatanSpreadsheetId,
          year,
          serial: 0,
          number: "validasi",
          date,
          createdAt: new Date().toISOString(),
        },
      },
    }, context);
    return;
  }
  rowsForDocument(document, {
    documentId: "",
    sequenceNumber: 0,
    metadata: document.documentType === "bapp-bast-bap"
      ? { numbers: { bapp: "00/BAPP/3210/2000", bast: "00/BAST/3210/2000", bap: "00/BAP/3210/2000" } }
      : document.documentType === "kuitansi-transport"
        ? {
          kuitansi: { spreadsheetId: context.targets.kuitranport ?? "", sequenceNumber: 0 },
          transport: {
            spreadsheetId: context.targets.spjtranslok ?? "",
            documentId: "trl-000000",
            sequenceNumber: 0,
          },
        }
      : undefined,
  }, context);
}

async function prepareSitatanPackageDocument(
  document: PackageDocumentInstance,
  context: PackageSubmissionContext,
): Promise<EDocumentPackageResultRef> {
  const type = sitatanTypeFromDocument(document);
  const spreadsheetId = context.sitatanSpreadsheetId;
  if (!spreadsheetId || !context.satker) {
    throw new Error("Spreadsheet Sitatan dan Satker harus tersedia sebelum pengiriman.");
  }
  const sessionToken = getStoredSitatanSessionToken();
  if (type === SITATAN_BAST_TYPE) {
    await ensureSitatanBastPackageHeaders(spreadsheetId, sessionToken);
  }
  await readSitatanPackageRows(spreadsheetId, sessionToken);

  const year = format(new Date(), "yyyy");
  const insert = document.values.insert === "Ya";
  const date = insert
    ? required(context.shared, "documentDate", "Tanggal surat sisip")
    : format(new Date(), "yyyy-MM-dd");
  const archiveCode = document.values.archiveCode?.trim()
    || (type === SITATAN_TASK_ORDER ? "KP" : "");
  const archiveSubcode = normalizeArchiveSubcode(
    document.values.archiveSubcode?.trim()
      || (type === SITATAN_TASK_ORDER ? "650" : ""),
  );
  const unitCode = requiresUnitCode(type) ? getSitatanUnitCode(context.satker) : "";
  const reservation = await invokeSitatanAppsScript<{ serial?: number }>({
    operation: "sitatan-reserve-number",
    spreadsheetId,
    sessionToken,
    module: "sitatan",
    year: Number(year),
    letterType: type,
    archiveCode: requiresArchiveCode(type) ? archiveCode : "",
    archiveSubcode: requiresArchiveCode(type) ? archiveSubcode : "",
  });
  if (
    typeof reservation?.serial !== "number"
    || !Number.isSafeInteger(reservation.serial)
    || reservation.serial < 1
  ) {
    throw new Error("Backend tidak mengembalikan nomor Sitatan yang valid.");
  }
  const serial = reservation.serial;
  const number = formatSitatanNumber(
    type,
    serial,
    year,
    unitCode,
    archiveCode,
    archiveSubcode,
    document.values.nature?.trim() ?? "",
  );
  const identity: SitatanPackageIdentity = {
    spreadsheetId,
    year,
    serial,
    number,
    date,
    createdAt: new Date().toISOString(),
  };
  return {
    status: "pending",
    documentId: crypto.randomUUID(),
    sequenceNumber: serial,
    metadata: { sitatan: identity },
    updatedAt: new Date().toISOString(),
  };
}

async function submitSitatanPackageDocument(
  document: PackageDocumentInstance,
  identity: EDocumentPackageResultRef,
  context: PackageSubmissionContext,
): Promise<{ documentId: string; sequenceNumber: number; alreadyPresent: boolean }> {
  if (!identity.documentId || typeof identity.sequenceNumber !== "number") {
    throw new Error("Identitas dokumen Sitatan belum tersimpan; simpan draft sebelum mengirim ulang.");
  }
  const type = sitatanTypeFromDocument(document);
  const identityData = sitatanIdentityFromMetadata(identity.metadata);
  if (!context.sitatanSpreadsheetId || identityData.spreadsheetId !== context.sitatanSpreadsheetId) {
    throw new Error("Konfigurasi spreadsheet Sitatan berubah sejak nomor dicadangkan. Muat ulang draft sebelum melanjutkan.");
  }
  const row = sitatanPackageRow(document, identity, context);
  const sessionToken = getStoredSitatanSessionToken();
  if (type === SITATAN_BAST_TYPE) {
    await ensureSitatanBastPackageHeaders(identityData.spreadsheetId, sessionToken);
  }
  const existingRows = await readSitatanPackageRows(
    identityData.spreadsheetId,
    sessionToken,
    type === SITATAN_BAST_TYPE,
  );
  const matches = existingRows.slice(1).filter((existing) => String(existing[0] ?? "").trim() === identity.documentId);
  if (matches.length > 1) {
    throw new Error(`ID Sitatan ${identity.documentId} ditemukan lebih dari sekali; periksa DARI_WEB sebelum retry.`);
  }
  if (matches.length === 1) {
    if (
      type === SITATAN_BAST_TYPE
      && (
        matches[0][38] !== row[38]
        || matches[0][39] !== row[39]
      )
    ) {
      throw new Error(`ID Serah Terima ${identity.documentId} sudah ada dengan data berbeda; periksa DARI_WEB sebelum retry.`);
    }
    return {
      documentId: identity.documentId,
      sequenceNumber: identity.sequenceNumber,
      alreadyPresent: true,
    };
  }
  await invokeSitatanAppsScript({
    spreadsheetId: identityData.spreadsheetId,
    operation: "append",
    range: type === SITATAN_BAST_TYPE ? "DARI_WEB!A:AN" : "DARI_WEB!A:AE",
    values: [row],
    valueInputOption: "RAW",
    module: "sitatan",
    sessionToken,
  });
  return {
    documentId: identity.documentId,
    sequenceNumber: identity.sequenceNumber,
    alreadyPresent: false,
  };
}

export async function preparePackageDocument(
  document: PackageDocumentInstance,
  context: PackageSubmissionContext,
  existing?: EDocumentPackageResultRef,
): Promise<EDocumentPackageResultRef> {
  if (document.documentType === "siap-meeting") {
    if (existing?.documentId && typeof existing.sequenceNumber === "number") {
      const savedSpreadsheetId = existing.metadata?.siapMeetingSpreadsheetId;
      if (savedSpreadsheetId !== context.siapMeetingSpreadsheetId) {
        throw new Error("Database Siap Meeting berubah sejak identitas disiapkan. Muat ulang draft sebelum melanjutkan.");
      }
      return existing;
    }
    const documentId = crypto.randomUUID();
    packageMeetingFromDocument(document, documentId, context);
    return {
      status: "pending",
      documentId,
      sequenceNumber: 0,
      metadata: { siapMeetingSpreadsheetId: context.siapMeetingSpreadsheetId },
      updatedAt: new Date().toISOString(),
    };
  }
  if (document.documentType.startsWith("sitatan:")) {
    if (existing?.documentId && typeof existing.sequenceNumber === "number") {
      const identity = sitatanIdentityFromMetadata(existing.metadata);
      if (identity.spreadsheetId !== context.sitatanSpreadsheetId) {
        throw new Error("Konfigurasi spreadsheet Sitatan berubah sejak nomor dicadangkan. Muat ulang draft sebelum melanjutkan.");
      }
      return existing;
    }
    return prepareSitatanPackageDocument(document, context);
  }
  const config = ROW_CONFIGS[document.documentType];
  if (!config) throw new Error(`Adapter untuk dokumen "${document.documentType}" belum tersedia.`);
  const spreadsheetId = document.documentType === "bapp-bast-bap"
    ? BAPP_BAST_BAP_SPREADSHEET_ID
    : context.targets[config.module];
  if (!spreadsheetId) throw new Error(`Spreadsheet modul ${config.module} belum dikonfigurasi untuk Satker ini.`);
  if (existing?.documentId && typeof existing.sequenceNumber === "number") return existing;

  if (document.documentType === "kuitansi-transport") {
    const transportSpreadsheetId = context.targets.spjtranslok;
    if (!transportSpreadsheetId) throw new Error("Spreadsheet modul Transport Lokal belum dikonfigurasi untuk Satker ini.");
    const [kuitansiSequenceNumber, kuitansiId, transportSequenceNumber, transportId] = await Promise.all([
      getNextSequenceNumberFromSheet({
        spreadsheetId,
        sheetName: config.sheet,
        column: config.sequenceColumn,
        module: config.module,
      }),
      generateNextDocumentId({
        spreadsheetId,
        sheetName: config.sheet,
        prefix: monthlyPrefix(config.idPrefix),
        column: config.idColumn,
        module: config.module,
      }),
      getNextSequenceNumberFromSheet({
        spreadsheetId: transportSpreadsheetId,
        sheetName: "TransportLokal",
        column: "A",
        module: "spjtranslok",
      }),
      generateNextDocumentId({
        spreadsheetId: transportSpreadsheetId,
        sheetName: "TransportLokal",
        prefix: monthlyPrefix("trl"),
        column: "B",
        module: "spjtranslok",
      }),
    ]);
    return {
      status: "pending",
      documentId: kuitansiId,
      sequenceNumber: kuitansiSequenceNumber,
      metadata: {
        kuitansi: { spreadsheetId, sequenceNumber: kuitansiSequenceNumber },
        transport: {
          spreadsheetId: transportSpreadsheetId,
          documentId: transportId,
          sequenceNumber: transportSequenceNumber,
        },
      },
      updatedAt: new Date().toISOString(),
    };
  }

  if (document.documentType === "bapp-bast-bap") {
    const form = bappFormFromDocument(document);
    const [bapp, bast, bap] = await Promise.all([
      reserveBappNumber("BAPP", form.bappDate),
      reserveBappNumber("BAST", form.bastDate),
      reserveBappNumber("BAP", form.bapDate),
    ]);
    return {
      status: "pending",
      documentId: crypto.randomUUID(),
      sequenceNumber: 0,
      metadata: {
        numbers: { bapp, bast, bap },
        createdAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    };
  }

  const [sequenceNumber, documentId] = await Promise.all([
    getNextSequenceNumberFromSheet({
      spreadsheetId,
      sheetName: config.sheet,
      column: config.sequenceColumn,
      module: config.module,
    }),
    generateNextDocumentId({
      spreadsheetId,
      sheetName: config.sheet,
      prefix: monthlyPrefix(config.idPrefix),
      column: config.idColumn,
      module: config.module,
    }),
  ]);
  return {
    status: "pending",
    documentId,
    sequenceNumber,
    updatedAt: new Date().toISOString(),
  };
}

async function submitSiapMeetingPackageDocument(
  document: PackageDocumentInstance,
  identity: EDocumentPackageResultRef,
  context: PackageSubmissionContext,
): Promise<{ documentId: string; sequenceNumber: number; alreadyPresent: boolean; metadata: Record<string, unknown> }> {
  const spreadsheetId = context.siapMeetingSpreadsheetId;
  const sessionToken = context.siapMeetingSessionToken;
  if (!identity.documentId || !spreadsheetId || !sessionToken || !context.satker) {
    throw new Error("Identitas, database, dan sesi Siap Meeting harus tersedia.");
  }
  if (identity.metadata?.siapMeetingSpreadsheetId !== spreadsheetId) {
    throw new Error("Database Siap Meeting berubah sejak identitas disiapkan. Muat ulang draft sebelum melanjutkan.");
  }

  const candidate = packageMeetingFromDocument(document, identity.documentId, context);
  const listed = await invokeSiapMeetingAppsScript<{ meetings?: unknown[] }>({
    action: "list",
    satker: context.satker,
    sessionToken,
    spreadsheetId,
  });
  const matches = (Array.isArray(listed.meetings) ? listed.meetings : [])
    .filter((meeting) => isRecord(meeting) && meeting.id === identity.documentId);
  if (matches.length > 1) {
    throw new Error(`ID meeting ${identity.documentId} ditemukan lebih dari sekali; periksa database Siap Meeting.`);
  }

  let savedMeeting: Record<string, unknown>;
  const alreadyPresent = matches.length === 1;
  if (alreadyPresent) {
    const existing = matches[0];
    if (!matchesPackageMeeting(existing, candidate)) {
      throw new Error("ID meeting yang sama sudah dipakai oleh data berbeda. Data tidak ditimpa.");
    }
    savedMeeting = existing as Record<string, unknown>;
  } else {
    const saved = await invokeSiapMeetingAppsScript<{ meeting?: unknown }>({
      action: "save",
      satker: context.satker,
      sessionToken,
      spreadsheetId,
      payload: { meeting: candidate },
    });
    if (!isRecord(saved.meeting) || saved.meeting.id !== identity.documentId) {
      throw new Error("Apps Script tidak mengembalikan meeting yang tersimpan.");
    }
    savedMeeting = saved.meeting;
  }

  let outputId = typeof savedMeeting.generatedFileId === "string" ? savedMeeting.generatedFileId : "";
  let outputName = typeof savedMeeting.generatedFileName === "string" ? savedMeeting.generatedFileName : "";
  let outputUrl = typeof savedMeeting.generatedFileUrl === "string" ? savedMeeting.generatedFileUrl : "";
  if (!outputId || !outputName || !outputUrl) {
    const generated = await invokeSiapMeetingAppsScript<{
      id?: unknown;
      name?: unknown;
      webViewLink?: unknown;
    }>({
      action: "generate",
      satker: context.satker,
      sessionToken,
      spreadsheetId,
      payload: { meeting: savedMeeting },
    });
    if (
      typeof generated.id !== "string"
      || typeof generated.name !== "string"
      || typeof generated.webViewLink !== "string"
    ) {
      throw new Error("Apps Script tidak mengembalikan tautan hasil Siap Meeting yang lengkap.");
    }
    outputId = generated.id;
    outputName = generated.name;
    outputUrl = generated.webViewLink;
    const revision = Number(savedMeeting.revision);
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw new Error("Versi meeting tidak valid untuk merekam tautan hasil.");
    }
    const recorded = await invokeSiapMeetingAppsScript<{ meeting?: unknown }>({
      action: "save",
      satker: context.satker,
      sessionToken,
      spreadsheetId,
      payload: {
        meeting: {
          ...savedMeeting,
          generatedFileId: outputId,
          generatedFileName: outputName,
          generatedFileUrl: outputUrl,
          generatedAt: new Date().toISOString(),
        },
      },
    });
    if (!isRecord(recorded.meeting) || recorded.meeting.id !== identity.documentId) {
      throw new Error("Tautan dokumen dibuat tetapi tidak berhasil direkam pada meeting.");
    }
  }

  return {
    documentId: identity.documentId,
    sequenceNumber: identity.sequenceNumber ?? 0,
    alreadyPresent,
    metadata: {
      ...identity.metadata,
      generatedOutput: { id: outputId, name: outputName, url: outputUrl },
    },
  };
}

export async function submitPackageDocument(
  document: PackageDocumentInstance,
  identity: EDocumentPackageResultRef,
  context: PackageSubmissionContext,
): Promise<{ documentId: string; sequenceNumber: number; alreadyPresent: boolean; metadata?: Record<string, unknown> }> {
  if (document.documentType === "siap-meeting") {
    return submitSiapMeetingPackageDocument(document, identity, context);
  }
  if (document.documentType.startsWith("sitatan:")) {
    return submitSitatanPackageDocument(document, identity, context);
  }
  const config = ROW_CONFIGS[document.documentType];
  if (!config) throw new Error(`Adapter untuk dokumen "${document.documentType}" belum tersedia.`);
  const spreadsheetId = document.documentType === "bapp-bast-bap"
    ? BAPP_BAST_BAP_SPREADSHEET_ID
    : context.targets[config.module];
  if (!spreadsheetId) throw new Error(`Spreadsheet modul ${config.module} belum dikonfigurasi untuk Satker ini.`);
  if (!identity.documentId || typeof identity.sequenceNumber !== "number") {
    throw new Error("Identitas dokumen belum tersimpan; simpan draft sebelum mengirim ulang.");
  }

  if (document.documentType === "kuitansi-transport") {
    const { kuitansi, transport } = kuitansiTransportRows(document, identity, context);
    const readIds = async (target: typeof kuitansi) => {
      const { values } = await readEDocumentSheetValues({
        spreadsheetId: target.spreadsheetId,
        range: `${target.range.split("!")[0]}!${target.idColumn}:${target.idColumn}`,
        module: target.module,
      });
      const matchingRows = values.filter((row) => String(row[0] ?? "").trim() === target.id);
      if (matchingRows.length > 1) {
        throw new Error(`ID ${target.id} ditemukan lebih dari sekali; periksa sheet sebelum retry.`);
      }
      return matchingRows.length === 1;
    };
    const [kuitansiPresent, transportPresent] = await Promise.all([readIds(kuitansi), readIds(transport)]);
    if (!kuitansiPresent) {
      await writeEDocumentSheetValues({
        spreadsheetId: kuitansi.spreadsheetId,
        module: kuitansi.module,
        operation: "append",
        range: kuitansi.range,
        values: [kuitansi.row],
      });
    }
    if (!transportPresent) {
      await writeEDocumentSheetValues({
        spreadsheetId: transport.spreadsheetId,
        module: transport.module,
        operation: "append",
        range: transport.range,
        values: [transport.row],
      });
    }
    return {
      documentId: identity.documentId,
      sequenceNumber: identity.sequenceNumber,
      alreadyPresent: kuitansiPresent && transportPresent,
    };
  }

  await ensurePackageHeaders(document.documentType, spreadsheetId, config.module);
  const { values: existingIds } = await readEDocumentSheetValues({
    spreadsheetId,
    range: `${config.sheet}!${config.idColumn}:${config.idColumn}`,
    module: config.module,
  });
  const matches = existingIds.filter((row) => String(row[0] ?? "").trim() === identity.documentId);
  if (matches.length > 1) throw new Error(`ID ${identity.documentId} ditemukan lebih dari sekali; periksa sheet sebelum retry.`);
  if (matches.length === 1) {
    return {
      documentId: identity.documentId,
      sequenceNumber: identity.sequenceNumber,
      alreadyPresent: true,
    };
  }

  const row = rowsForDocument(document, identity, context);
  await writeEDocumentSheetValues({
    spreadsheetId,
    module: config.module,
    operation: "append",
    range: config.range,
    values: [row],
  });
  return {
    documentId: identity.documentId,
    sequenceNumber: identity.sequenceNumber,
    alreadyPresent: false,
  };
}
