import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FilePlus2,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Person, PersonMultiSelect, PersonSingleSelect } from "@/components/PersonMultiSelect";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import {
  useAkun,
  useJenis,
  useKegiatan,
  useKomponen,
  useKRO,
  useMitraStatistik,
  useOrganikBPS,
  usePrograms,
  useRO,
} from "@/hooks/use-database";
import { useToast } from "@/hooks/use-toast";
import { readSheetValues } from "@/lib/sheets-read";
import {
  ArchiveClassification,
  requiresArchiveCode,
  parseArchiveRows,
} from "@/lib/sitatan";
import {
  EDocumentPackageDraft,
  EDocumentPackageResultRef,
  EDocumentPackageResultRefs,
  invokeEDocumentPackage,
  updateEDocumentPackageResults,
} from "@/lib/e-dokumen-sheets";
import {
  PackageSubmissionContext,
  preparePackageDocument,
  submitPackageDocument,
  supportsPackageDocument,
  validatePackageDocument,
} from "@/lib/e-dokumen-package-submit";
import { SITATAN_BAST_TYPE, SITATAN_TYPES } from "@/lib/sitatan";

type PackageFieldType = "text" | "date" | "number" | "textarea" | "repeatable-textarea" | "select" | "rows";
type PackageFieldSource =
  | "program"
  | "kegiatan"
  | "kro"
  | "ro"
  | "komponen"
  | "akun"
  | "jenis"
  | "organik-multi"
  | "mitra-multi"
  | "organik-single"
  | "mitra-single"
  | "shared-person"
  | "shared-organik"
  | "shared-mitra"
  | "archive-code"
  | "archive-subcode";

interface PackageFieldDefinition {
  key: string;
  label: string;
  type?: PackageFieldType;
  placeholder?: string;
  source?: PackageFieldSource;
  options?: string[];
  columns?: PackageFieldDefinition[];
  visibleWhen?: { key: string; value: string; scope?: "shared" | "instance" };
  required?: boolean;
  minRows?: number;
}

interface PackageDocumentDefinition {
  key: string;
  title: string;
  group: string;
  fields: PackageFieldDefinition[];
}

interface PackageDocumentInstance {
  id: string;
  documentType: string;
  values: Record<string, string>;
}

interface PackagePayload {
  version: 1;
  title: string;
  shared: Record<string, string>;
  documents: PackageDocumentInstance[];
}

const field = (
  key: string,
  label: string,
  type: PackageFieldType = "text",
  placeholder?: string,
  options?: string[],
  source?: PackageFieldSource,
  visibleWhen?: PackageFieldDefinition["visibleWhen"],
  required = false,
): PackageFieldDefinition => ({ key, label, type, placeholder, options, source, visibleWhen, required });

const rowsField = (
  key: string,
  label: string,
  columns: PackageFieldDefinition[],
  minRows = 0,
): PackageFieldDefinition => ({ key, label, type: "rows", columns, minRows, required: minRows > 0 });

const directDocumentDefinitions: PackageDocumentDefinition[] = [
  {
    key: "siap-meeting",
    title: "Siap Meeting",
    group: "Rapat dan kegiatan",
    fields: [
      field("number", "Nomor kegiatan"),
      field("venue", "Tempat kegiatan"),
      field("address", "Alamat tempat"),
      field("location", "Lokasi", "select", undefined, ["Kantor", "Luar Kantor"]),
      field("time", "Waktu"),
      field("responsible", "Penanggung jawab", "select", undefined, undefined, "organik-single"),
      field("organizer", "Ketua penyelenggara", "select", undefined, undefined, "organik-single"),
      field("ppk", "Pejabat Pembuat Komitmen", "select", undefined, undefined, "organik-single"),
      field("notes", "Catatan", "textarea"),
    ],
  },
  {
    key: "daftar-hadir",
    title: "Daftar Hadir (Tabel Rekap)",
    group: "Rapat dan kegiatan",
    fields: [
      field("jenis", "Jenis kegiatan", "select", undefined, ["Pelatihan", "Briefing", "Rapat Persiapan", "Rapat Evaluasi"]),
    ],
  },
  {
    key: "dokumen-pengadaan",
    title: "Dokumen Pengadaan",
    group: "Pengadaan dan kontrak",
    fields: [
      field("kodeKegiatan", "Kode kegiatan"),
      field("namaPaket", "Nama paket"),
      field("jenisPengadaan", "Jenis pengadaan", "select", undefined, ["Barang", "Konstruksi", "Jasa Lainnya", "Konsultansi"]),
      field("tanggalMulai", "Tanggal mulai", "date"),
      field("tanggalSelesai", "Tanggal selesai", "date"),
      field("spesifikasiTeknis", "Spesifikasi teknis", "textarea"),
      field("volume", "Volume"),
      field("satuan", "Satuan"),
      field("nilaiPaguAnggaran", "Nilai pagu anggaran", "number"),
      field("hargaSatuanAwal", "Harga satuan awal (HPS)", "number"),
      field("hargaPenawaranPenyedia", "Harga penawaran penyedia", "number"),
      field("subtotalPenawaran", "Subtotal penawaran", "number"),
      field("hargaSatuanSetelahNego", "Harga satuan setelah negosiasi", "number"),
      field("subtotalNegosiasi", "Subtotal negosiasi", "number"),
      field("selisihNegosiasi", "Selisih negosiasi", "number"),
      field("metodePengadaan", "Metode pengadaan", "select", undefined, ["E Purchasing", "Pengadaan Langsung", "Penunjukan Langsung", "Tender Cepat", "Tender", "Seleksi", "Dikecualikan"]),
      field("bentukKontrak", "Bentuk/bukti kontrak", "select", undefined, ["Bukti Pembelian/Pembayaran", "Kuitansi", "Surat Perintah Kerja (SPK)", "Surat Perjanjian", "Surat Pesanan"]),
      field("jenisKontrak", "Jenis kontrak", "select", undefined, ["Lumpsum", "Harga Satuan", "Gabungan Lumpsum dan Harga Satuan", "Terima Jadi (Turnkey)", "Kontrak Payung"]),
      field("caraPembayaran", "Cara pembayaran", "select", undefined, ["Sekaligus", "Bertahap", "Sesuai Progress"]),
      field("uangMuka", "Uang muka"),
      field("pphPersentase", "PPh (%)", "number"),
      field("ppnPersentase", "PPN (%)", "number"),
      field("nomorFormulirPermintaan", "Nomor formulir permintaan"),
      field("tanggalFormulirPermintaan", "Tanggal formulir permintaan", "date"),
      field("tanggalKak", "Tanggal KAK", "date"),
      field("nomorKertasKerjaHPS", "Nomor kertas kerja HPS"),
      field("namaPenyedia", "Nama penyedia"),
      field("namaPerwakilan", "Nama perwakilan penyedia"),
      field("jabatan", "Jabatan perwakilan"),
      field("alamatPenyedia", "Alamat penyedia", "textarea"),
      field("namaBank", "Bank penyedia"),
      field("nomorRekening", "Nomor rekening"),
      field("atasNamaRekening", "Atas nama rekening"),
      field("npwpPenyedia", "NPWP penyedia"),
      field("nomorSuratPenawaranHarga", "Nomor surat penawaran"),
      field("nomorSuratPermintaanPembayaran", "Nomor surat permohonan pembayaran"),
      field("nomorInvoice", "Nomor invoice"),
    ],
  },
  {
    key: "bapp-bast-bap",
    title: "BAPP, BAST, dan BAP Pengadaan",
    group: "Pengadaan dan kontrak",
    fields: [
      field("procurementMethod", "Metode pemilihan", "select", undefined, [
        "E-Purchasing", "Pengadaan Langsung", "Penunjukan Langsung", "Tender Cepat", "Tender", "Seleksi", "Dikecualikan",
      ]),
      field("packageName", "Nama paket"),
      field("bappDate", "Tanggal pemeriksaan", "date"),
      field("bastDate", "Tanggal serah terima", "date"),
      field("bapDate", "Tanggal pembayaran", "date"),
      field("deliveryDate", "Tanggal pengiriman", "date"),
      field("invoiceDate", "Tanggal invoice", "date"),
      field("receiptDate", "Tanggal kwitansi", "date"),
      field("deliveryOrderNumber", "Nomor surat jalan"),
      field("invoiceNumber", "Nomor invoice"),
      field("receiptNumber", "Nomor kwitansi"),
      field("recipientOrganikId", "Penerima/pemeriksa dari master Organik", "select", undefined, undefined, "organik-single"),
      field("recipientName", "Nama penerima/pemeriksa"),
      field("recipientNip", "NIP/NIK penerima/pemeriksa"),
      field("recipientTitle", "Jabatan penerima/pemeriksa"),
      field("bpsOfficerOrganikId", "Pejabat BPS dari master Organik", "select", undefined, undefined, "organik-single"),
      field("bpsOfficerName", "Nama pejabat BPS"),
      field("bpsOfficerNip", "NIP pejabat BPS"),
      field("bpsOfficerTitle", "Jabatan pejabat BPS"),
      field("supplierName", "Nama penyedia"),
      field("supplierRepresentative", "Penanggung jawab penyedia"),
      field("supplierRepresentativeTitle", "Jabatan penanggung jawab"),
      field("supplierIdentityNumber", "NIK/NPWP penyedia"),
      field("supplierAddress", "Alamat penyedia", "textarea"),
      rowsField("items", "Rincian barang/jasa", [
        field("name", "Nama barang/jasa"),
        field("specification", "Spesifikasi", "textarea"),
        field("quantity", "Jumlah", "number"),
        field("unit", "Satuan"),
        field("unitPrice", "Harga satuan", "number"),
      ]),
      field("discount", "Potongan/diskon", "number"),
      field("additionalCost", "Biaya tambahan", "number"),
    ],
  },
  {
    key: "kak",
    title: "Kerangka Acuan Kerja (KAK)",
    group: "Perencanaan dan pembiayaan",
    fields: [
      field("jenisKak", "Jenis KAK", "select", undefined, ["Belanja Bahan", "Belanja Honor", "Belanja Modal", "Belanja Paket Meeting", "Belanja Perjalanan Dinas"]),
      field(
        "jenisPaketMeeting",
        "Jenis paket meeting",
        "select",
        undefined,
        ["Halfday", "Fullday", "Fullboard"],
        undefined,
        { key: "jenisKak", value: "Belanja Paket Meeting" },
      ),
      field("paguAnggaran", "Pagu anggaran", "number"),
      field("tanggalPengajuanKAK", "Tanggal pengajuan KAK", "date"),
      field(
        "jumlahGelombang",
        "Jumlah gelombang",
        "number",
        undefined,
        undefined,
        undefined,
        { key: "jenisKak", value: "Belanja Paket Meeting" },
      ),
      rowsField("rincianKegiatan", "Rincian kegiatan", [
        field("namaKegiatan", "Nama kegiatan", "text", undefined, undefined, undefined, undefined, true),
        field("volume", "Volume", "number", undefined, undefined, undefined, undefined, true),
        field("satuan", "Satuan", "select", undefined, ["BLN", "BS", "Desa", "Dok", "Liter", "Lmbr", "M2", "OB", "OH", "OJP", "OK", "OP", "Paket", "Pasar", "RT", "SET", "SLS", "Stel", "Tahun", "Segmen"], undefined, undefined, true),
        field("hargaSatuan", "Harga satuan", "number", undefined, undefined, undefined, undefined, true),
      ], 1),
      {
        ...rowsField("tanggalGelombang", "Tanggal gelombang", [
        field("startDate", "Tanggal mulai", "date"),
        field("endDate", "Tanggal selesai", "date"),
        ]),
        visibleWhen: { key: "jenisKak", value: "Belanja Paket Meeting" },
      },
    ],
  },
  {
    key: "kuitansi-perjalanan",
    title: "Kuitansi Perjalanan Dinas",
    group: "Perjalanan dan transportasi",
    fields: [
      field("jenisPerjalanan", "Jenis perjalanan", "select", undefined, ["Dalam Kota", "Luar Kota"]),
      field("nomorSuratTugas", "Nomor surat tugas"),
      field("tanggalSuratTugas", "Tanggal surat tugas", "date"),
      field("namaPelaksana", "Nama pelaksana", "select", undefined, undefined, "organik-single"),
      field("tujuanPerjalanan", "Tujuan perjalanan"),
      field("kabupatenKota", "Kabupaten/kota tujuan", "text", undefined, undefined, undefined, { key: "jenisPerjalanan", value: "Luar Kota" }),
      field("namaTempatTujuan", "Nama tempat tujuan", "text", undefined, undefined, undefined, { key: "jenisPerjalanan", value: "Luar Kota" }),
      field("tanggalBerangkat", "Tanggal berangkat", "date", undefined, undefined, undefined, { key: "jenisPerjalanan", value: "Luar Kota" }),
      field("tanggalKembali", "Tanggal kembali", "date", undefined, undefined, undefined, { key: "jenisPerjalanan", value: "Luar Kota" }),
      field("tanggalPengajuan", "Tanggal pengajuan", "date"),
      field("biayaTransport", "Biaya transport", "number"),
      field("biayaBBM", "Biaya BBM/tol", "number"),
      field("biayaPenginapan", "Biaya penginapan", "number"),
      rowsField("rincianKecamatan", "Rincian kecamatan", [
        field("kecamatan", "Kecamatan", "select", undefined, [
          "Lemahsugih", "Bantarujeg", "Malausma", "Cikijing", "Cingambul", "Talaga", "Banjaran",
          "Argapura", "Maja", "Majalengka", "Cigasong", "Sukahaji", "Sindang", "Rajagaluh",
          "Sindangwangi", "Leuwimunding", "Palasah", "Jatiwangi", "Dawuan", "Kasokandel",
          "Panyingkiran", "Kadipaten", "Kertajati", "Jatitujuh", "Ligung", "Sumberjaya",
        ]),
        field("tanggalBerangkat", "Tanggal berangkat", "date"),
        field("tanggalKembali", "Tanggal kembali", "date"),
      ]),
    ],
  },
  {
    key: "kuitansi-transport",
    title: "Kuitansi Transport Lokal",
    group: "Perjalanan dan transportasi",
    fields: [
      field("nomorSuratTugas", "Nomor surat tugas"),
      field("tanggalSuratTugas", "Tanggal surat tugas", "date"),
      field("tujuanPelaksanaan", "Tujuan pelaksanaan"),
      field("tanggalSpj", "Tanggal SPJ", "date"),
      rowsField("transportDetails", "Rincian peserta transport", [
        field("personId", "Nama peserta", "text", undefined, undefined, "shared-person"),
        field("dariKecamatan", "Kecamatan asal", "select", undefined, [
          "Lemahsugih", "Bantarujeg", "Malausma", "Cikijing", "Cingambul", "Talaga", "Banjaran",
          "Argapura", "Maja", "Majalengka", "Cigasong", "Sukahaji", "Sindang", "Rajagaluh",
          "Sindangwangi", "Leuwimunding", "Palasah", "Jatiwangi", "Dawuan", "Kasokandel",
          "Panyingkiran", "Kadipaten", "Kertajati", "Jatitujuh", "Ligung", "Sumberjaya",
        ]),
        field("kecamatanTujuan", "Kecamatan tujuan", "select", undefined, [
          "Lemahsugih", "Bantarujeg", "Malausma", "Cikijing", "Cingambul", "Talaga", "Banjaran",
          "Argapura", "Maja", "Majalengka", "Cigasong", "Sukahaji", "Sindang", "Rajagaluh",
          "Sindangwangi", "Leuwimunding", "Palasah", "Jatiwangi", "Dawuan", "Kasokandel",
          "Panyingkiran", "Kadipaten", "Kertajati", "Jatitujuh", "Ligung", "Sumberjaya",
        ]),
        field("tanggalPelaksanaan", "Tanggal pelaksanaan", "date"),
        field("rate", "Tarif", "number"),
      ]),
    ],
  },
  {
    key: "lembur-laporan",
    title: "Lembur & Laporan",
    group: "Rapat dan kegiatan",
    fields: [
      field("nomorSuratTugasLembur", "Nomor surat tugas lembur"),
      field("tanggalSuratTugasLembur", "Tanggal surat tugas lembur", "date"),
      field("tujuanPelaksanaan", "Tujuan pelaksanaan"),
      field("tanggalPelaksanaan", "Tanggal pelaksanaan", "date"),
      field("uraianKegiatan", "Uraian kegiatan", "repeatable-textarea"),
      field("outputHasil", "Output hasil", "repeatable-textarea"),
    ],
  },
  {
    key: "spj-honor",
    title: "SPJ Honor (Tabel Rekap)",
    group: "Perencanaan dan pembiayaan",
    fields: [
      field("jenis", "Jenis honor", "select", undefined, undefined, "jenis"),
      field("tanggalSpj", "Tanggal SPJ", "date"),
      rowsField("rincianHonor", "Rincian honor", [
        field("personId", "Nama penerima", "text", undefined, undefined, "shared-person"),
        field("honorPerOrang", "Honor per orang", "number"),
        field("kehadiran", "Kehadiran", "number"),
        field("pph21", "PPh 21", "number"),
      ]),
    ],
  },
  {
    key: "surat-pernyataan",
    title: "Surat Pernyataan",
    group: "Surat dan pernyataan",
    fields: [
      field("jenisSuratPernyataan", "Jenis surat pernyataan", "select", undefined, ["Tidak Menggunakan Kendaraan Dinas", "Fasilitas Kantor Tidak Memenuhi"]),
      field("tanggalSuratPernyataan", "Tanggal surat pernyataan", "date"),
    ],
  },
  {
    key: "tanda-terima",
    title: "Tanda Terima (Tabel Rekap)",
    group: "Surat dan pernyataan",
    fields: [
      field("tanggalPembuatanDaftar", "Tanggal pembuatan daftar", "date"),
      rowsField("daftarItem", "Daftar barang", [
        field("namaItem", "Nama barang"),
        field("banyaknya", "Banyaknya", "number"),
        field("satuan", "Satuan"),
      ]),
    ],
  },
  {
    key: "transport-lokal",
    title: "Transport Lokal (Tabel Rekap)",
    group: "Perjalanan dan transportasi",
    fields: [
      field("tanggalSpj", "Tanggal SPJ", "date"),
      rowsField("organikDetails", "Rincian peserta Organik", [
        field("nama", "Nama peserta", "text", undefined, undefined, "shared-organik"),
        field("kecamatan", "Kecamatan", "select", undefined, [
          "Lemahsugih", "Bantarujeg", "Malausma", "Cikijing", "Cingambul", "Talaga", "Banjaran",
          "Argapura", "Maja", "Majalengka", "Cigasong", "Sukahaji", "Sindang", "Rajagaluh",
          "Sindangwangi", "Leuwimunding", "Palasah", "Jatiwangi", "Dawuan", "Kasokandel",
          "Panyingkiran", "Kadipaten", "Kertajati", "Jatitujuh", "Ligung", "Sumberjaya",
        ]),
        field("tanggal", "Tanggal pelaksanaan", "date"),
        field("tarif", "Tarif", "number"),
      ]),
      rowsField("mitraDetails", "Rincian peserta Mitra", [
        field("nama", "Nama peserta", "text", undefined, undefined, "shared-mitra"),
        field("kecamatan", "Kecamatan", "select", undefined, [
          "Lemahsugih", "Bantarujeg", "Malausma", "Cikijing", "Cingambul", "Talaga", "Banjaran",
          "Argapura", "Maja", "Majalengka", "Cigasong", "Sukahaji", "Sindang", "Rajagaluh",
          "Sindangwangi", "Leuwimunding", "Palasah", "Jatiwangi", "Dawuan", "Kasokandel",
          "Panyingkiran", "Kadipaten", "Kertajati", "Jatitujuh", "Ligung", "Sumberjaya",
        ]),
        field("tanggal", "Tanggal pelaksanaan", "date"),
        field("tarif", "Tarif", "number"),
      ]),
    ],
  },
  {
    key: "uang-harian-transport",
    title: "Uang Harian dan Transport Lokal (Tabel Rekap)",
    group: "Perjalanan dan transportasi",
    fields: [
      field("jenis", "Jenis kegiatan", "select", undefined, ["Fullday", "Fullboard"]),
      field("trainingCenter", "Tempat pelatihan", "select", undefined, ["BPS Kabupaten Majalengka", "RM. Majalengka", "Fitra Hotel", "Garden Hotel", "Horison Ultima", "Achiera Hotel"]),
      field("tanggalMulai", "Tanggal mulai", "date"),
      field("tanggalSelesai", "Tanggal selesai", "date"),
      field("tanggalSpj", "Tanggal SPJ", "date"),
    ],
  },
];

const SITATAN_NATURE_TYPES = new Set([
  "Surat Perintah/Surat Tugas",
  "Surat Dinas",
  "Surat Undangan Intern",
  "Surat Undangan Ekstern",
]);

const sitatanDocumentDefinitions: PackageDocumentDefinition[] = SITATAN_TYPES.map((type) => ({
  key: `sitatan:${type}`,
  title: type,
  group: "Sitatan",
  fields: [
    field("content", "Isi surat", "textarea"),
    field("subject", "Perihal"),
    field("recipient", "Kepada", "textarea"),
    field("sender", "Dari"),
    ...(requiresArchiveCode(type) ? [
      field("archiveCode", "Kode arsip", "select", undefined, undefined, "archive-code"),
      field("archiveSubcode", "Subkode arsip", "select", undefined, undefined, "archive-subcode"),
    ] : []),
    ...(SITATAN_NATURE_TYPES.has(type) ? [
      field("nature", "Sifat surat", "select", undefined, ["Biasa", "Terbatas", "Rahasia"]),
    ] : []),
    field("destination", "Tempat/tujuan"),
    field("costBearer", "Pembebanan biaya"),
    field("notes", "Catatan", "textarea"),
    field("insert", "Gunakan tanggal yang diisi", "select", undefined, ["Ya", "Tidak"]),
    field("eSign", "Tanda tangan elektronik", "select", undefined, ["Ya", "Tidak"]),
    ...(type === "Surat Keputusan" ? [
      field("skAction", "Jenis SK", "select", undefined, ["Penetapan", "Perubahan"]),
      field("skDetails", "Rincian SK sesuai format Sitatan", "textarea"),
      field("changeReason", "Alasan perubahan"),
      field("changeScope", "Cakupan perubahan", "select", undefined, ["Sebagian", "Seluruh"]),
    ] : []),
    ...(type === "Serah Terima BMN / Persediaan" ? [
      field("formType", "Jenis formulir", "select", undefined, ["Persediaan", "BMN"]),
      rowsField("partyDetails", "Data para pihak", [
        field("personId", "Pilih dari master Organik", "text", undefined, undefined, "organik-single"),
        field("nama", "Nama"),
        field("jabatan", "Jabatan"),
        field("nip", "NIP"),
      ]),
      rowsField("items", "Barang", [
        field("namaBarang", "Nama barang", "text", undefined, undefined, undefined, { key: "formType", value: "Persediaan" }),
        field("kodeBarang", "Kode barang", "text", undefined, undefined, undefined, { key: "formType", value: "Persediaan" }),
        field("satuan", "Satuan", "text", undefined, undefined, undefined, { key: "formType", value: "Persediaan" }),
        field("volume", "Volume", "text", undefined, undefined, undefined, { key: "formType", value: "Persediaan" }),
        field("jenisBarang", "Jenis barang", "text", undefined, undefined, undefined, { key: "formType", value: "BMN" }),
        field("merk", "Merk", "text", undefined, undefined, undefined, { key: "formType", value: "BMN" }),
        field("type", "Type", "text", undefined, undefined, undefined, { key: "formType", value: "BMN" }),
        field("tahunPerolehan", "Tahun perolehan", "text", undefined, undefined, undefined, { key: "formType", value: "BMN" }),
        field("nup", "NUP", "text", undefined, undefined, undefined, { key: "formType", value: "BMN" }),
      ]),
    ] : []),
  ],
}));

const DOCUMENT_DEFINITIONS = [
  ...directDocumentDefinitions,
  ...sitatanDocumentDefinitions,
];

const SHARED_FIELDS: PackageFieldDefinition[] = [
  field("activityName", "Nama kegiatan"),
  field("activityDetail", "Detail kegiatan", "textarea"),
  field("documentDate", "Tanggal pengajuan/daftar", "date"),
  field("program", "Program", "select", undefined, undefined, "program"),
  field("kegiatan", "Kegiatan", "select", undefined, undefined, "kegiatan"),
  field("kro", "KRO", "select", undefined, undefined, "kro"),
  field("ro", "RO", "select", undefined, undefined, "ro"),
  field("komponen", "Komponen", "select", undefined, undefined, "komponen"),
  field("akun", "Akun", "select", undefined, undefined, "akun"),
  field("organik", "Nama Organik BPS", "select", undefined, undefined, "organik-multi"),
  field("mitra", "Nama Mitra Statistik", "select", undefined, undefined, "mitra-multi"),
  field("creator", "Pembuat daftar", "select", undefined, undefined, "organik-single"),
  field("startDate", "Tanggal mulai kegiatan", "date"),
  field("endDate", "Tanggal akhir kegiatan", "date"),
];

const CONDITIONAL_SHARED_FIELD_KEYS = new Set([
  "program",
  "kegiatan",
  "kro",
  "ro",
  "komponen",
  "akun",
  "organik",
  "mitra",
  "startDate",
  "endDate",
]);

const BUDGET_SHARED_DOCUMENT_TYPES = new Set([
  "daftar-hadir",
  "kak",
  "kuitansi-perjalanan",
  "kuitansi-transport",
  "transport-lokal",
  "uang-harian-transport",
  "spj-honor",
]);

const ORGANIK_SHARED_DOCUMENT_TYPES = new Set([
  "siap-meeting",
  "daftar-hadir",
  "kuitansi-transport",
  "lembur-laporan",
  "spj-honor",
  "surat-pernyataan",
  "tanda-terima",
  "transport-lokal",
  "uang-harian-transport",
]);

const MITRA_SHARED_DOCUMENT_TYPES = new Set([
  "siap-meeting",
  "daftar-hadir",
  "kuitansi-transport",
  "spj-honor",
  "surat-pernyataan",
  "tanda-terima",
  "transport-lokal",
  "uang-harian-transport",
]);

const SHARED_DATE_DOCUMENT_TYPES = new Set([
  "siap-meeting",
  "daftar-hadir",
  "kak",
  "uang-harian-transport",
]);

function sharedFieldIsUsed(fieldKey: string, documentType: string): boolean {
  if (BUDGET_SHARED_DOCUMENT_TYPES.has(documentType)) {
    if (["program", "kegiatan", "kro", "ro", "komponen", "akun"].includes(fieldKey)) return true;
  }
  if (fieldKey === "organik") {
    return ORGANIK_SHARED_DOCUMENT_TYPES.has(documentType) || documentType.startsWith("sitatan:");
  }
  if (fieldKey === "mitra") {
    return MITRA_SHARED_DOCUMENT_TYPES.has(documentType) || documentType.startsWith("sitatan:");
  }
  if (fieldKey === "startDate" || fieldKey === "endDate") {
    return SHARED_DATE_DOCUMENT_TYPES.has(documentType) || documentType.startsWith("sitatan:");
  }
  return false;
}

function visibleSharedFields(documents: PackageDocumentInstance[]): PackageFieldDefinition[] {
  return SHARED_FIELDS.filter((definition) =>
    !CONDITIONAL_SHARED_FIELD_KEYS.has(definition.key)
    || documents.some((document) => sharedFieldIsUsed(definition.key, document.documentType))
  );
}

function getAutomaticPackageTitle(payload: PackagePayload): string {
  const activityName = payload.shared.activityName?.trim();
  if (activityName) return activityName;
  const documentTitles = [...new Set(payload.documents.map((document) =>
    DOCUMENT_DEFINITIONS.find((definition) => definition.key === document.documentType)?.title
      ?? document.documentType
  ))];
  return documentTitles.length > 0
    ? `Paket e-Dokumen - ${documentTitles.join(", ")}`
    : "Paket e-Dokumen";
}

const emptyPayload = (): PackagePayload => ({
  version: 1,
  title: "",
  shared: {},
  documents: [],
});

function createDocumentInstance(
  documentType: string,
  shared: Record<string, string> = {},
): PackageDocumentInstance {
  const organik = splitIds(shared.organik);
  const mitra = splitIds(shared.mitra);
  const selectedPeople = [
    ...organik.map((personId) => ({ personId: `organik:${personId}` })),
    ...mitra.map((personId) => ({ personId: `mitra:${personId}` })),
  ];
  const values: Record<string, string> = {};

  if (documentType.startsWith("sitatan:")) {
    values.insert = "Tidak";
    values.eSign = "Tidak";
    if (documentType === `sitatan:${SITATAN_BAST_TYPE}`) {
      values.formType = "Persediaan";
      values.partyDetails = JSON.stringify([{}, {}]);
      values.items = JSON.stringify([{}]);
    }
    if (documentType === "sitatan:Surat Perintah/Surat Tugas") {
      values.archiveCode = "KP";
      values.archiveSubcode = "650";
    }
  } else if (documentType === "kuitansi-transport") {
    values.transportDetails = JSON.stringify(selectedPeople);
  } else if (documentType === "kak") {
    values.rincianKegiatan = JSON.stringify([{}]);
  } else if (documentType === "spj-honor") {
    values.rincianHonor = JSON.stringify(selectedPeople);
  } else if (documentType === "transport-lokal") {
    values.organikDetails = JSON.stringify(organik.map((nama) => ({ nama })));
    values.mitraDetails = JSON.stringify(mitra.map((nama) => ({ nama })));
  }

  return { id: crypto.randomUUID(), documentType, values };
}

function splitIds(value: string | undefined): string[] {
  return (value ?? "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function joinIds(value: string[]): string {
  return value.join("\n");
}

function repeatableTextareaValues(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) {
      return parsed.length > 0 ? parsed : [""];
    }
  } catch {
    // Older drafts store repeatable entries as newline-separated text.
  }

  const legacyValues = value.split(/\r?\n/).filter((item) => item.trim());
  return legacyValues.length > 0 ? legacyValues : [""];
}

function isPackageFieldVisible(
  definition: PackageFieldDefinition,
  shared: Record<string, string>,
  instance: Record<string, string>,
): boolean {
  if (!definition.visibleWhen) return true;
  const values = definition.visibleWhen.scope === "shared" ? shared : instance;
  return values[definition.visibleWhen.key] === definition.visibleWhen.value;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === "object"
    && value !== null
    && !Array.isArray(value)
    && Object.values(value).every((item) => typeof item === "string");
}

function isPackageResultRef(value: unknown): value is EDocumentPackageResultRef {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const result = value as Record<string, unknown>;
  return (result.status === "pending" || result.status === "saved" || result.status === "failed")
    && typeof result.updatedAt === "string"
    && (result.documentId === undefined || typeof result.documentId === "string")
    && (result.sequenceNumber === undefined || typeof result.sequenceNumber === "number")
    && (result.message === undefined || typeof result.message === "string");
}

function readPackageResultRefs(value: unknown): EDocumentPackageResultRefs {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, result]) => isPackageResultRef(result)),
  ) as EDocumentPackageResultRefs;
}

function getGeneratedPackageOutput(result?: EDocumentPackageResultRef): string | undefined {
  const output = result?.metadata?.generatedOutput;
  if (typeof output !== "object" || output === null || Array.isArray(output)) return undefined;
  const record = output as Record<string, unknown>;
  if (typeof record.url !== "string") return undefined;
  try {
    const url = new URL(record.url);
    if (url.protocol !== "https:" || url.hostname !== "docs.google.com") return undefined;
    if (!url.pathname.startsWith("/spreadsheets/d/")) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function readPackageRows(value: string): Record<string, string>[] | null {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every(isStringRecord) ? parsed : null;
  } catch {
    return null;
  }
}

function syncRowsToSelectedPeople(
  value: string,
  selectedRows: Record<string, string>[],
  personKey: string,
): string {
  const currentRows = readPackageRows(value);
  if (!currentRows) return value;
  const currentByPerson = new Map(currentRows.map((row) => [row[personKey], row]));
  return JSON.stringify(selectedRows.map((selectedRow) => ({
    ...(currentByPerson.get(selectedRow[personKey]) ?? {}),
    ...selectedRow,
  })));
}

function syncDocumentParticipants(
  document: PackageDocumentInstance,
  shared: Record<string, string>,
): PackageDocumentInstance {
  const organikRows = splitIds(shared.organik).map((nama) => ({ nama }));
  const mitraRows = splitIds(shared.mitra).map((nama) => ({ nama }));
  const mixedRows = [
    ...splitIds(shared.organik).map((personId) => ({ personId: `organik:${personId}` })),
    ...splitIds(shared.mitra).map((personId) => ({ personId: `mitra:${personId}` })),
  ];
  const values = { ...document.values };

  if (document.documentType === "kuitansi-transport") {
    values.transportDetails = syncRowsToSelectedPeople(values.transportDetails ?? "", mixedRows, "personId");
  } else if (document.documentType === "spj-honor") {
    values.rincianHonor = syncRowsToSelectedPeople(values.rincianHonor ?? "", mixedRows, "personId");
  } else if (document.documentType === "transport-lokal") {
    values.organikDetails = syncRowsToSelectedPeople(values.organikDetails ?? "", organikRows, "nama");
    values.mitraDetails = syncRowsToSelectedPeople(values.mitraDetails ?? "", mitraRows, "nama");
  }

  return { ...document, values };
}

function normalizePackagePayload(value: unknown): PackagePayload {
  const draft = typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const shared = isStringRecord(draft.shared) ? { ...draft.shared } : {};
  const documents = Array.isArray(draft.documents)
    ? draft.documents.filter((document): document is PackageDocumentInstance => {
      if (typeof document !== "object" || document === null || Array.isArray(document)) return false;
      const entry = document as Record<string, unknown>;
      return typeof entry.id === "string"
        && typeof entry.documentType === "string"
        && isStringRecord(entry.values);
    })
    : [];
  const organikIds = new Set(splitIds(shared.organik ?? ""));
  const mitraIds = new Set(splitIds(shared.mitra ?? ""));
  const collectSelectedIds = (target: Set<string>, selection: string | undefined) => {
    splitIds(selection ?? "").forEach((id) => target.add(id));
  };

  for (const document of documents) {
    collectSelectedIds(organikIds, document.values.organik);
    collectSelectedIds(organikIds, document.values.organikBPS);
    collectSelectedIds(organikIds, document.values.organikParticipants);
    collectSelectedIds(mitraIds, document.values.mitra);
    collectSelectedIds(mitraIds, document.values.mitraStatistik);
    collectSelectedIds(mitraIds, document.values.mitraParticipants);

    for (const row of [
      ...(readPackageRows(document.values.transportDetails ?? "") ?? []),
      ...(readPackageRows(document.values.rincianHonor ?? "") ?? []),
    ]) {
      const [type, personId] = (row.personId ?? "").split(":", 2);
      if (personId && type === "organik") organikIds.add(personId);
      if (personId && type === "mitra") mitraIds.add(personId);
    }
    for (const row of readPackageRows(document.values.organikDetails ?? "") ?? []) {
      collectSelectedIds(organikIds, row.nama);
    }
    for (const row of readPackageRows(document.values.mitraDetails ?? "") ?? []) {
      collectSelectedIds(mitraIds, row.nama);
    }
  }

  shared.organik = joinIds([...organikIds]);
  shared.mitra = joinIds([...mitraIds]);

  return {
    version: 1,
    title: typeof draft.title === "string" ? draft.title : "",
    shared,
    documents: documents.map((document) => syncDocumentParticipants(document, shared)),
  };
}

function FieldInput({
  definition,
  value,
  disabled,
  idPrefix,
  shared,
  instanceValues,
  organikOptions,
  mitraOptions,
  organikLoading,
  mitraLoading,
  jenisOptions,
  sourceOptions,
  sourceLoading,
  masterError,
  onChange,
}: {
  definition: PackageFieldDefinition;
  value: string;
  disabled: boolean;
  idPrefix: string;
  shared: Record<string, string>;
  instanceValues?: Record<string, string>;
  organikOptions: Person[];
  mitraOptions: Person[];
  organikLoading: boolean;
  mitraLoading: boolean;
  jenisOptions: Array<{ id: string; name: string }>;
  sourceOptions: Array<{ id: string; name: string }>;
  sourceLoading: boolean;
  masterError?: string;
  onChange: (value: string) => void;
}) {
  const id = `package-${idPrefix}-${definition.key}`;
  const ids = splitIds(value);
  let control: ReactNode;

  switch (definition.source) {
    case "program":
    case "kegiatan":
    case "kro":
    case "ro":
    case "komponen":
    case "akun":
    case "archive-code":
    case "archive-subcode":
      {
        const parentMissing = (definition.source === "kegiatan" && !shared.program)
          || (definition.source === "kro" && !shared.kegiatan)
          || (definition.source === "ro" && !shared.kro)
          || (definition.source === "komponen" && !shared.ro)
          || (definition.source === "akun" && !shared.komponen)
          || (definition.source === "archive-subcode" && !instanceValues?.archiveCode);
        control = (
          <Select value={value} onValueChange={onChange} disabled={disabled || sourceLoading || parentMissing}>
            <SelectTrigger id={id}>
              <SelectValue placeholder={sourceLoading ? "Memuat..." : `Pilih ${definition.label}`} />
            </SelectTrigger>
            <SelectContent>
              {sourceOptions.map((option) => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}
            </SelectContent>
          </Select>
        );
      }
      break;
    case "organik-multi":
    case "mitra-multi": {
      const type = definition.source === "organik-multi" ? "organik" : "mitra";
      const options = type === "organik" ? organikOptions : mitraOptions;
      const isLoading = type === "organik" ? organikLoading : mitraLoading;
      const selectedNames = options.filter((person) => ids.includes(person.id)).map((person) => person.name);
      control = disabled
        ? <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{selectedNames.join(", ") || ids.join(", ") || "—"}</p>
        : <PersonMultiSelect
          value={ids}
          onValueChange={(nextIds) => onChange(joinIds(nextIds))}
          options={options}
          loading={isLoading}
          type={type}
          placeholder={`Pilih ${type === "organik" ? "Organik BPS" : "Mitra Statistik"}`}
        />;
      break;
    }
    case "organik-single": {
      const selectedName = organikOptions.find((person) => person.id === value)?.name ?? "";
      control = disabled
        ? <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{selectedName || value || "—"}</p>
        : <PersonSingleSelect
          value={value}
          onValueChange={onChange}
          options={organikOptions}
          loading={organikLoading}
          placeholder="Pilih pembuat daftar"
        />;
      break;
    }
    case "mitra-single": {
      const selectedName = mitraOptions.find((person) => person.id === value)?.name ?? "";
      control = disabled
        ? <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{selectedName || value || "—"}</p>
        : <PersonSingleSelect
          value={value}
          onValueChange={onChange}
          options={mitraOptions}
          loading={mitraLoading}
          placeholder="Pilih Mitra Statistik"
        />;
      break;
    }
    case "shared-person": {
        const [type, personId] = value.split(":", 2);
        const people = type === "mitra" ? mitraOptions : organikOptions;
        const selectedName = people.find((person) => person.id === personId)?.name;
        control = (
          <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
            {selectedName || value || "Pilih nama di bagian Paket e-Dokumen yang akan dibuat"}
          </p>
        );
        break;
    }
    case "shared-organik":
    case "shared-mitra": {
        const people = definition.source === "shared-organik" ? organikOptions : mitraOptions;
        const selectedName = people.find((person) => person.id === value)?.name;
        control = (
          <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
            {selectedName || value || "Pilih nama di bagian Paket e-Dokumen yang akan dibuat"}
          </p>
        );
        break;
    }
    case "jenis":
      control = (
        <Select value={value} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger id={id}><SelectValue placeholder="Pilih jenis" /></SelectTrigger>
          <SelectContent>
            {jenisOptions.map((option) => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}
          </SelectContent>
        </Select>
      );
      break;
    default:
      if (definition.type === "rows") {
        control = (
          <PackageRowsInput
            definition={definition}
            value={value}
            disabled={disabled}
            idPrefix={idPrefix}
            shared={shared}
            parentValues={instanceValues ?? {}}
            organikOptions={organikOptions}
            mitraOptions={mitraOptions}
            organikLoading={organikLoading}
            mitraLoading={mitraLoading}
            jenisOptions={jenisOptions}
            onChange={onChange}
          />
        );
      } else if (definition.type === "select") {
        control = (
          <Select value={value} onValueChange={onChange} disabled={disabled}>
            <SelectTrigger id={id}><SelectValue placeholder={definition.placeholder ?? `Pilih ${definition.label.toLocaleLowerCase("id")}`} /></SelectTrigger>
            <SelectContent>
              {(definition.options ?? []).map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
            </SelectContent>
          </Select>
        );
      } else if (definition.type === "textarea") {
        control = (
          <Textarea
            id={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={definition.placeholder}
            disabled={disabled}
            rows={3}
          />
        );
      } else if (definition.type === "repeatable-textarea") {
        const entries = repeatableTextareaValues(value);
        control = (
          <div className="space-y-2">
            {entries.map((entry, index) => (
              <div key={index} className="flex items-start gap-2">
                <Textarea
                  id={index === 0 ? id : `${id}-${index}`}
                  aria-label={`${definition.label} ${index + 1}`}
                  value={entry}
                  onChange={(event) => {
                    const nextEntries = [...entries];
                    nextEntries[index] = event.target.value;
                    onChange(JSON.stringify(nextEntries));
                  }}
                  placeholder={`${definition.label} #${index + 1}`}
                  disabled={disabled}
                  rows={3}
                />
                {entries.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${definition.label.toLocaleLowerCase("id")} ${index + 1}`}
                    disabled={disabled}
                    onClick={() => {
                      const nextEntries = entries.filter((_, entryIndex) => entryIndex !== index);
                      onChange(JSON.stringify(nextEntries));
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => onChange(JSON.stringify([...entries, ""]))}
            >
              <Plus className="mr-2 h-4 w-4" /> Tambah {definition.label.toLocaleLowerCase("id")}
            </Button>
          </div>
        );
      } else {
        control = (
          <Input
            id={id}
            type={definition.type ?? "text"}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={definition.placeholder}
            disabled={disabled}
          />
        );
      }
  }

  return (
    <div className={`space-y-2 ${definition.type === "rows" || definition.type === "repeatable-textarea" ? "md:col-span-2" : ""}`}>
      <Label htmlFor={id}>
        {definition.label}
        {definition.required && <span className="ml-1 text-destructive" aria-label="wajib diisi">*</span>}
      </Label>
      {control}
      {masterError && <p className="text-xs text-destructive">{masterError}</p>}
    </div>
  );
}

function PackageRowsInput({
  definition,
  value,
  disabled,
  idPrefix,
  shared,
  parentValues,
  organikOptions,
  mitraOptions,
  organikLoading,
  mitraLoading,
  jenisOptions,
  onChange,
}: {
  definition: PackageFieldDefinition;
  value: string;
  disabled: boolean;
  idPrefix: string;
  shared: Record<string, string>;
  parentValues: Record<string, string>;
  organikOptions: Person[];
  mitraOptions: Person[];
  organikLoading: boolean;
  mitraLoading: boolean;
  jenisOptions: Array<{ id: string; name: string }>;
  onChange: (value: string) => void;
}) {
  const parsedRows = readPackageRows(value);
  if (parsedRows === null) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-destructive">Struktur isian berulang tidak valid. Perbaiki JSON di bawah sebelum menyimpan.</p>
        <Textarea value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} rows={4} />
      </div>
    );
  }
  const minRows = definition.minRows ?? 0;
  const rows = [
    ...parsedRows,
    ...Array.from({ length: Math.max(0, minRows - parsedRows.length) }, () => ({})),
  ];

  const updateCell = (rowIndex: number, key: string, cellValue: string) => {
    onChange(JSON.stringify(rows.map((row, index) => index === rowIndex ? { ...row, [key]: cellValue } : row)));
  };
  const appendRow = () => onChange(JSON.stringify([...rows, {}]));
  const removeRow = (rowIndex: number) => {
    if (rowIndex < minRows) return;
    onChange(JSON.stringify(rows.filter((_, index) => index !== rowIndex)));
  };

  return (
    <div className="space-y-3">
      {rows.map((row, rowIndex) => (
        <div key={`${idPrefix}-${definition.key}-${rowIndex}`} className="rounded-md border bg-background p-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Baris {rowIndex + 1}{rowIndex < minRows ? " · wajib" : ""}
            </span>
            {rowIndex >= minRows && (
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => removeRow(rowIndex)}>
                Hapus
              </Button>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(definition.columns ?? []).filter((column) =>
              isPackageFieldVisible(column, shared, parentValues)
            ).map((column) => (
              <FieldInput
                key={`${rowIndex}-${column.key}`}
                definition={column}
                value={row[column.key] ?? ""}
                disabled={disabled}
                idPrefix={`${idPrefix}-${definition.key}-${rowIndex}`}
                shared={shared}
                instanceValues={row}
                organikOptions={organikOptions}
                mitraOptions={mitraOptions}
                organikLoading={organikLoading}
                mitraLoading={mitraLoading}
                jenisOptions={jenisOptions}
                sourceOptions={[]}
                sourceLoading={
                  column.source === "organik-single" ? organikLoading
                    : column.source === "shared-person"
                      || column.source === "shared-organik"
                      || column.source === "shared-mitra" ? false
                      : mitraLoading
                }
                onChange={(cellValue) => updateCell(rowIndex, column.key, cellValue)}
              />
            ))}
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={appendRow}>
        <Plus className="mr-2 h-4 w-4" /> Tambah baris
      </Button>
    </div>
  );
}

type PackageStatusFilter = "all" | EDocumentPackageDraft["status"];
type PackageDraftSortKey = "title" | "status" | "owner" | "satker" | "updated";

function packageDraftTitle(draft: EDocumentPackageDraft): string {
  const draftPayload = draft.payload as Partial<PackagePayload>;
  const title = draftPayload.title?.trim();
  if (title) return title;
  const activityName = draftPayload.shared?.activityName?.trim();
  if (activityName) return activityName;
  return getAutomaticPackageTitle({
    version: 1,
    title: "",
    shared: draftPayload.shared ?? {},
    documents: draftPayload.documents ?? [],
  });
}

function packageDraftDocuments(draft: EDocumentPackageDraft): string {
  const draftPayload = draft.payload as Partial<PackagePayload>;
  const titles = [...new Set((draftPayload.documents ?? []).map((document) =>
    DOCUMENT_DEFINITIONS.find((definition) => definition.key === document.documentType)?.title
      ?? document.documentType
  ))];
  return titles.join(", ") || "Belum ada dokumen";
}

function packageStatusLabel(status: EDocumentPackageDraft["status"]): string {
  switch (status) {
    case "submitting": return "Sedang dikirim";
    case "partial": return "Tersimpan sebagian";
    case "completed": return "Selesai";
    default: return "Draft";
  }
}

function PackageDraftList({
  drafts,
  loading,
  isAdministrator,
  activeDraftId,
  onOpenDraft,
}: {
  drafts: EDocumentPackageDraft[];
  loading: boolean;
  isAdministrator: boolean;
  activeDraftId: string | null;
  onOpenDraft: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PackageStatusFilter>("all");
  const [sortKey, setSortKey] = useState<PackageDraftSortKey>("updated");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const filteredDrafts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return drafts.filter((draft) => {
      if (statusFilter !== "all" && draft.status !== statusFilter) return false;
      if (!query) return true;
      const draftPayload = draft.payload as Partial<PackagePayload>;
      const searchableText = [
        packageDraftTitle(draft),
        packageDraftDocuments(draft),
        packageStatusLabel(draft.status),
        draft.owner_username,
        draft.satker_id,
        draftPayload.shared?.activityName,
        draftPayload.shared?.activityDetail,
      ].join(" ").toLocaleLowerCase("id");
      return searchableText.includes(query);
    });
  }, [drafts, search, statusFilter]);

  const sortedDrafts = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    return [...filteredDrafts].sort((left, right) => {
      if (sortKey === "updated") {
        const leftDate = Date.parse(left.updated_at);
        const rightDate = Date.parse(right.updated_at);
        return ((Number.isNaN(leftDate) ? 0 : leftDate) - (Number.isNaN(rightDate) ? 0 : rightDate)) * direction;
      }
      const leftValue = sortKey === "title" ? packageDraftTitle(left)
        : sortKey === "status" ? packageStatusLabel(left.status)
          : sortKey === "owner" ? left.owner_username
            : left.satker_id;
      const rightValue = sortKey === "title" ? packageDraftTitle(right)
        : sortKey === "status" ? packageStatusLabel(right.status)
          : sortKey === "owner" ? right.owner_username
            : right.satker_id;
      return String(leftValue ?? "").localeCompare(String(rightValue ?? ""), "id", {
        numeric: true,
        sensitivity: "base",
      }) * direction;
    });
  }, [filteredDrafts, sortDirection, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedDrafts.length / pageSize));
  const paginatedDrafts = sortedDrafts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  const handleSort = (key: PackageDraftSortKey) => {
    if (sortKey === key) {
      setSortDirection((current) => current === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDirection(key === "updated" ? "desc" : "asc");
    }
    setCurrentPage(1);
  };

  const renderSortButton = (label: string, key: PackageDraftSortKey) => (
    <Button type="button" variant="ghost" size="sm" className="-ml-3 h-8 gap-1 px-3" onClick={() => handleSort(key)}>
      {label}
      {sortKey !== key
        ? <ArrowUpDown className="h-3.5 w-3.5" />
        : sortDirection === "asc"
          ? <ArrowUp className="h-3.5 w-3.5" />
          : <ArrowDown className="h-3.5 w-3.5" />}
    </Button>
  );

  const columnCount = isAdministrator ? 7 : 6;
  const firstItem = sortedDrafts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastItem = Math.min(currentPage * pageSize, sortedDrafts.length);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Draft Satker dan Paket Terbuat</CardTitle>
        <CardDescription>
          Cari paket, urutkan kolom, atau saring berdasarkan status.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              aria-label="Cari paket"
              className="pl-9"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari nama kegiatan, dokumen, pemilik..."
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value as PackageStatusFilter);
              setCurrentPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter status paket" className="w-full sm:w-56">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="submitting">Sedang dikirim</SelectItem>
              <SelectItem value="partial">Tersimpan sebagian</SelectItem>
              <SelectItem value="completed">Selesai</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value));
              setCurrentPage(1);
            }}
          >
            <SelectTrigger aria-label="Jumlah paket per halaman" className="w-full sm:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10 per halaman</SelectItem>
              <SelectItem value="25">25 per halaman</SelectItem>
              <SelectItem value="50">50 per halaman</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="w-full overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{renderSortButton("Nama paket", "title")}</TableHead>
                <TableHead>Dokumen</TableHead>
                <TableHead>{renderSortButton("Status", "status")}</TableHead>
                <TableHead>{renderSortButton("Pemilik", "owner")}</TableHead>
                {isAdministrator && <TableHead>{renderSortButton("Satker", "satker")}</TableHead>}
                <TableHead>{renderSortButton("Terakhir diubah", "updated")}</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columnCount} className="h-24 text-center text-muted-foreground">
                    Memuat paket...
                  </TableCell>
                </TableRow>
              ) : paginatedDrafts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columnCount} className="h-24 text-center text-muted-foreground">
                    {drafts.length === 0 ? "Belum ada paket." : "Tidak ada paket yang cocok dengan pencarian atau filter."}
                  </TableCell>
                </TableRow>
              ) : paginatedDrafts.map((draft) => (
                <TableRow key={draft.id} data-state={draft.id === activeDraftId ? "selected" : undefined}>
                  <TableCell className="min-w-56 font-medium">{packageDraftTitle(draft)}</TableCell>
                  <TableCell className="min-w-48">{packageDraftDocuments(draft)}</TableCell>
                  <TableCell><Badge variant={draft.status === "partial" ? "destructive" : "outline"}>{packageStatusLabel(draft.status)}</Badge></TableCell>
                  <TableCell>{draft.owner_username || "-"}</TableCell>
                  {isAdministrator && <TableCell>{draft.satker_id || "-"}</TableCell>}
                  <TableCell className="whitespace-nowrap">{new Date(draft.updated_at).toLocaleString("id-ID")}</TableCell>
                  <TableCell>
                    <Button type="button" variant="outline" size="sm" onClick={() => onOpenDraft(draft.id)}>
                      Buka
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-muted-foreground">
            Menampilkan {firstItem}–{lastItem} dari {sortedDrafts.length} paket
          </p>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Halaman pertama"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(1)}
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Halaman sebelumnya"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-24 text-center text-sm">Halaman {currentPage} dari {totalPages}</span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Halaman berikutnya"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Halaman terakhir"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function PaketEDokumen() {
  const { user } = useAuth();
  const { toast } = useToast();
  const satkerContext = useSatkerConfigContext();
  const sessionToken = user?.sitatanEdgeSessionToken ?? "";
  const { data: organikOptions, loading: organikLoading, error: organikError } = useOrganikBPS();
  const { data: mitraOptions, loading: mitraLoading, error: mitraError } = useMitraStatistik();
  const { data: jenisOptions } = useJenis();
  const [drafts, setDrafts] = useState<EDocumentPackageDraft[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [ownerUsername, setOwnerUsername] = useState("");
  const [status, setStatus] = useState<EDocumentPackageDraft["status"]>("draft");
  const [payload, setPayload] = useState<PackagePayload>(emptyPayload);
  const [resultRefs, setResultRefs] = useState<EDocumentPackageResultRefs>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<"buat" | "paket">("buat");
  const { data: programs, loading: programsLoading, error: programError } = usePrograms();
  const { data: kegiatan, loading: kegiatanLoading, error: kegiatanError } = useKegiatan(payload.shared.program || null);
  const { data: kro, loading: kroLoading, error: kroError } = useKRO(payload.shared.kegiatan || null);
  const { data: ro, loading: roLoading, error: roError } = useRO(payload.shared.kro || null);
  const { data: komponen, loading: komponenLoading, error: komponenError } = useKomponen();
  const { data: akun, loading: akunLoading, error: akunError } = useAkun();
  const sitatanSpreadsheetId = satkerContext?.getUserSatkerSheetId("sitatan") ?? "";
  const [archives, setArchives] = useState<ArchiveClassification[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState("");

  const currentUserOwnsDraft = useMemo(
    () => !draftId || ownerUsername.toLocaleLowerCase("id") === user?.username.toLocaleLowerCase("id"),
    [draftId, ownerUsername, user?.username],
  );
  const isReadOnly = Boolean(draftId && !currentUserOwnsDraft);
  const isContentLocked = isReadOnly || Object.values(resultRefs).some((result) =>
    result.status === "saved" || Boolean(result.documentId),
  );
  const unsupportedDocumentTypes = [...new Set(
    payload.documents
      .map((document) => document.documentType)
      .filter((documentType) => !supportsPackageDocument(documentType)),
  )];
  const unsupportedDocumentNames = unsupportedDocumentTypes.map((documentType) =>
    DOCUMENT_DEFINITIONS.find((definition) => definition.key === documentType)?.title ?? documentType
  );
  const visibleSharedFieldDefinitions = useMemo(
    () => visibleSharedFields(payload.documents),
    [payload.documents],
  );
  const masterErrorFor = (source?: PackageFieldSource): string | undefined => {
    if (source === "organik-multi" || source === "organik-single") return organikError?.message;
    if (source === "mitra-multi" || source === "mitra-single") return mitraError?.message;
    if (source === "archive-code" || source === "archive-subcode") return archiveError || undefined;
    if (source === "program") return programError?.message;
    if (source === "kegiatan") return kegiatanError?.message;
    if (source === "kro") return kroError?.message;
    if (source === "ro") return roError?.message;
    if (source === "komponen") return komponenError?.message;
    if (source === "akun") return akunError?.message;
    return undefined;
  };
  const sourceOptionsFor = (
    source?: PackageFieldSource,
    instanceValues?: Record<string, string>,
  ): Array<{ id: string; name: string }> => {
    if (source === "program") return programs;
    if (source === "kegiatan") return kegiatan;
    if (source === "kro") return kro;
    if (source === "ro") return ro;
    if (source === "komponen") return komponen;
    if (source === "akun") return akun;
    if (source === "jenis") return jenisOptions;
    if (source === "archive-code") {
      return [...new Map(archives.map((archive) => [archive.code, {
        id: archive.code,
        name: `${archive.code} - ${archive.classification}`,
      }])).values()];
    }
    if (source === "archive-subcode") {
      return archives
        .filter((archive) => archive.code === instanceValues?.archiveCode)
        .map((archive) => ({ id: archive.subcode, name: `${archive.subcode} - ${archive.subclassification}` }));
    }
    return [];
  };
  const sourceLoadingFor = (source?: PackageFieldSource): boolean => {
    if (source === "program") return programsLoading;
    if (source === "kegiatan") return kegiatanLoading;
    if (source === "kro") return kroLoading;
    if (source === "ro") return roLoading;
    if (source === "komponen") return komponenLoading;
    if (source === "akun") return akunLoading;
    if (source === "organik-multi" || source === "organik-single") return organikLoading;
    if (source === "mitra-multi" || source === "mitra-single") return mitraLoading;
    if (source === "archive-code" || source === "archive-subcode") return archiveLoading;
    return false;
  };

  const refreshDrafts = useCallback(async () => {
    if (!sessionToken) return;
    setLoading(true);
    try {
      const response = await invokeEDocumentPackage<{ drafts: EDocumentPackageDraft[] }>({
        action: "draft-list",
        sessionToken,
      });
      setDrafts(response.drafts);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal memuat daftar draft.";
      toast({ title: "Draft tidak dapat dimuat", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [sessionToken, toast]);

  useEffect(() => {
    void refreshDrafts();
  }, [refreshDrafts]);

  useEffect(() => {
    if (user?.sitatanSessionPending) return;
    if (!sitatanSpreadsheetId) {
      setArchiveError(user?.satker
        ? `Spreadsheet Sitatan belum dikonfigurasi untuk Satker ${user.satker}.`
        : "Satker pengguna tidak ditemukan.");
      return;
    }
    if (!user?.sitatanToken) {
      setArchiveError(user?.sitatanSessionError || "Sesi Sitatan belum siap. Silakan masuk kembali.");
      return;
    }
    let active = true;
    setArchiveLoading(true);
    setArchiveError("");
    void readSheetValues({
      spreadsheetId: sitatanSpreadsheetId,
      range: "master_arsip!A:F",
      sessionToken: user.sitatanToken,
      module: "sitatan",
    }).then(({ values }) => {
      if (active) setArchives(parseArchiveRows(values));
    }).catch((error: unknown) => {
      if (!active) return;
      const message = error instanceof Error ? error.message : "Master arsip gagal dimuat.";
      setArchiveError(message);
    }).finally(() => {
      if (active) setArchiveLoading(false);
    });
    return () => {
      active = false;
    };
  }, [sitatanSpreadsheetId, user?.satker, user?.sitatanSessionError, user?.sitatanSessionPending, user?.sitatanToken]);

  const startNewDraft = () => {
    setDraftId(null);
    setOwnerUsername(user?.username ?? "");
    setStatus("draft");
    setPayload(emptyPayload());
    setResultRefs({});
    setActiveTab("buat");
  };

  const openDraft = async (id: string) => {
    if (!sessionToken) return;
    setLoading(true);
    try {
      const response = await invokeEDocumentPackage<{ draft: EDocumentPackageDraft }>({
        action: "draft-get",
        sessionToken,
        payload: { packageId: id },
      });
      const draft = response.draft;
      setDraftId(draft.id);
      setOwnerUsername(draft.owner_username);
      setStatus(draft.status);
      setResultRefs(readPackageResultRefs(draft.result_refs));
      setPayload(normalizePackagePayload(draft.payload));
      setActiveTab("buat");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal membuka draft.";
      toast({ title: "Draft tidak dapat dibuka", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const saveDraft = async (notify = true): Promise<EDocumentPackageDraft | null> => {
    if (!sessionToken || isContentLocked || (submitting && notify)) return null;
    if (payload.documents.length === 0) {
      if (notify) toast({ title: "Pilih dokumen", description: "Checklist minimal satu dokumen sebelum menyimpan draft." });
      return null;
    }
    setSaving(true);
    try {
      const draftPayload = {
        ...payload,
        title: getAutomaticPackageTitle(payload),
      };
      const response = draftId
        ? await invokeEDocumentPackage<{ draft: EDocumentPackageDraft }>({
          action: "draft-save",
          sessionToken,
          payload: { packageId: draftId, draft: draftPayload },
        })
        : await invokeEDocumentPackage<{ draft: EDocumentPackageDraft }>({
          action: "draft-create",
          sessionToken,
          payload: { draft: draftPayload },
        });
      setDraftId(response.draft.id);
      setOwnerUsername(response.draft.owner_username);
      setStatus(response.draft.status);
      setPayload(draftPayload);
      await refreshDrafts();
      if (notify) toast({ title: "Draft tersimpan", description: "Draft Paket e-Dokumen dapat dilanjutkan kembali." });
      return response.draft;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Draft gagal disimpan.";
      toast({ title: "Draft gagal disimpan", description: message, variant: "destructive" });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const submitDocuments = async () => {
    if (!sessionToken || isReadOnly || submitting || payload.documents.length === 0) return;
    if (unsupportedDocumentTypes.length > 0) {
      toast({
        title: "Adapter dokumen belum lengkap",
        description: "Paket belum dikirim. Ada jenis dokumen terpilih yang adapter sheet-nya belum tersedia.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      let activeDraftId = draftId;
      if (!activeDraftId || !isContentLocked) {
        const savedDraft = await saveDraft(false);
        if (!savedDraft) return;
        activeDraftId = savedDraft.id;
      }
      if (!activeDraftId) throw new Error("Draft belum tersimpan; dokumen tidak dikirim.");

      const context: PackageSubmissionContext = {
        shared: payload.shared,
        targets: {
          daftarhadir: satkerContext?.getUserSatkerSheetId("daftarhadir") ?? undefined,
          dokpengadaan: satkerContext?.getUserSatkerSheetId("dokpengadaan") ?? undefined,
          kak: satkerContext?.getUserSatkerSheetId("kak") ?? undefined,
          kuiperjadin: satkerContext?.getUserSatkerSheetId("kuiperjadin") ?? undefined,
          kuitranport: satkerContext?.getUserSatkerSheetId("kuitranport") ?? undefined,
          lembur: satkerContext?.getUserSatkerSheetId("lembur") ?? undefined,
          super: satkerContext?.getUserSatkerSheetId("super") ?? undefined,
          tandaterima: satkerContext?.getUserSatkerSheetId("tandaterima") ?? undefined,
          spjtranslok: satkerContext?.getUserSatkerSheetId("spjtranslok") ?? undefined,
          uh: satkerContext?.getUserSatkerSheetId("uh") ?? undefined,
          spjhonor: satkerContext?.getUserSatkerSheetId("spjhonor") ?? undefined,
        },
        sitatanSpreadsheetId: satkerContext?.getUserSatkerSheetId("sitatan") ?? undefined,
        siapMeetingSpreadsheetId: satkerContext?.getUserSatkerSheetId("siapmeeting") ?? undefined,
        siapMeetingSessionToken: user?.sitatanEdgeSessionToken ?? undefined,
        satkerName: satkerContext?.getUserSatkerConfig()?.satker_nama ?? "",
        satker: user?.satker ?? "",
        username: user?.username ?? "",
        organik: organikOptions,
        mitra: mitraOptions,
        programs,
        kegiatan,
        kro,
        ro,
        komponen,
        akun,
        jenis: jenisOptions,
      };
      let latestResults = { ...resultRefs };
      const persistResults = async (next: EDocumentPackageResultRefs, nextStatus: EDocumentPackageDraft["status"]) => {
        const response = await updateEDocumentPackageResults({
          packageId: activeDraftId,
          sessionToken,
          resultRefs: next,
          status: nextStatus,
        });
        latestResults = next;
        setResultRefs(next);
        setStatus(response.draft.status);
      };

      for (const document of payload.documents) {
        if (latestResults[document.id]?.status === "saved") continue;

        try {
          validatePackageDocument(document, context);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Validasi dokumen gagal.";
          const next = {
            ...latestResults,
            [document.id]: { status: "failed" as const, message, updatedAt: new Date().toISOString() },
          };
          await persistResults(next, "partial");
          continue;
        }

        let identity: EDocumentPackageResultRef;
        try {
          identity = await preparePackageDocument(document, context, latestResults[document.id]);
          const next = {
            ...latestResults,
            [document.id]: { ...identity, status: "pending" as const, updatedAt: new Date().toISOString() },
          };
          await persistResults(next, "submitting");
        } catch (error) {
          const message = error instanceof Error ? error.message : "Identitas dokumen gagal disiapkan.";
          const next = {
            ...latestResults,
            [document.id]: { ...latestResults[document.id], status: "failed" as const, message, updatedAt: new Date().toISOString() },
          };
          await persistResults(next, "partial");
          continue;
        }

        try {
          const submission = await submitPackageDocument(document, identity, context);
          const next = {
            ...latestResults,
            [document.id]: {
              ...identity,
              ...(submission.metadata ? { metadata: submission.metadata } : {}),
              status: "saved" as const,
              message: undefined,
              updatedAt: new Date().toISOString(),
            },
          };
          await persistResults(next, "submitting");
        } catch (error) {
          const message = error instanceof Error ? error.message : "Penyimpanan dokumen gagal.";
          const next = {
            ...latestResults,
            [document.id]: { ...identity, status: "failed" as const, message, updatedAt: new Date().toISOString() },
          };
          await persistResults(next, "partial");
        }
      }

      const completed = payload.documents.every((document) => latestResults[document.id]?.status === "saved");
      await persistResults(latestResults, completed ? "completed" : "partial");
      await refreshDrafts();
      toast({
        title: completed ? "Paket berhasil disimpan" : "Paket tersimpan sebagian",
        description: completed
          ? "Semua dokumen terpilih sudah tercatat di sheet masing-masing."
          : "Dokumen berhasil tetap tersimpan. Periksa status formulir yang gagal lalu coba lagi.",
        variant: completed ? "default" : "destructive",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Pengiriman paket gagal.";
      toast({ title: "Paket belum dapat dikirim", description: message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleDocument = (documentType: string, checked: boolean) => {
    if (isContentLocked || submitting) return;
    if (
      checked
      && documentType === "kuitansi-transport"
      && payload.documents.some((document) => document.documentType === "transport-lokal")
    ) {
      toast({
        title: "Transport Lokal sudah dipilih",
        description: "Hapus formulir Transport Lokal mandiri terlebih dahulu. Kuitansi Transport akan membuat keluaran Transport Lokal secara otomatis.",
        variant: "destructive",
      });
      return;
    }
    if (!checked) {
      const removedInstanceIds = new Set(
        payload.documents
          .filter((document) => document.documentType === documentType)
          .map((document) => document.id),
      );
      setResultRefs((currentResults) => Object.fromEntries(
        Object.entries(currentResults).filter(([instanceId]) => !removedInstanceIds.has(instanceId)),
      ));
    }
    setPayload((current) => {
      const existing = current.documents.filter((document) => document.documentType === documentType);
      if (checked && existing.length === 0) {
        return {
          ...current,
          documents: [...current.documents, createDocumentInstance(documentType, current.shared)],
        };
      }
      if (!checked) {
        return {
          ...current,
          documents: current.documents.filter((document) => document.documentType !== documentType),
        };
      }
      return current;
    });
  };

  const addInstance = (documentType: string) => {
    if (isContentLocked || submitting) return;
    setPayload((current) => ({
      ...current,
      documents: [...current.documents, createDocumentInstance(documentType, current.shared)],
    }));
  };

  const removeInstance = (instanceId: string) => {
    if (isContentLocked || submitting) return;
    setResultRefs((current) => {
      const next = { ...current };
      delete next[instanceId];
      return next;
    });
    setPayload((current) => ({
      ...current,
      documents: current.documents.filter((document) => document.id !== instanceId),
    }));
  };

  const updateShared = (key: string, value: string) => {
    setPayload((current) => {
      const shared = { ...current.shared, [key]: value };
      if (key === "program") {
        shared.kegiatan = "";
        shared.kro = "";
        shared.ro = "";
        shared.komponen = "";
        shared.akun = "";
      } else if (key === "kegiatan") {
        shared.kro = "";
        shared.ro = "";
        shared.komponen = "";
        shared.akun = "";
      } else if (key === "kro") {
        shared.ro = "";
        shared.komponen = "";
        shared.akun = "";
      } else if (key === "ro") {
        shared.komponen = "";
        shared.akun = "";
      } else if (key === "komponen") {
        shared.akun = "";
      }
      const documents = key === "organik" || key === "mitra"
        ? current.documents.map((document) => syncDocumentParticipants(document, shared))
        : current.documents;
      return { ...current, shared, documents };
    });
  };

  const updateDocumentValue = (instanceId: string, key: string, value: string) => {
    const selectedPerson = key === "recipientOrganikId" || key === "bpsOfficerOrganikId"
      ? organikOptions.find((person) => person.id === value)
      : undefined;
    setPayload((current) => ({
      ...current,
      documents: current.documents.map((document) => {
        if (document.id !== instanceId) return document;
        const values = {
          ...document.values,
          [key]: value,
          ...(key === "recipientOrganikId" && selectedPerson
            ? {
              recipientName: selectedPerson.name,
              recipientNip: selectedPerson.nip,
              recipientTitle: selectedPerson.jabatan,
            }
            : {}),
          ...(key === "bpsOfficerOrganikId" && selectedPerson
            ? {
              bpsOfficerName: selectedPerson.name,
              bpsOfficerNip: selectedPerson.nip,
              bpsOfficerTitle: selectedPerson.jabatan,
            }
            : {}),
          ...(key === "archiveCode" ? { archiveSubcode: "" } : {}),
          ...(key === "jenisKak" && value !== "Belanja Paket Meeting"
            ? { jenisPaketMeeting: "", jumlahGelombang: "", tanggalGelombang: "[]" }
            : {}),
          ...(key === "jenisPerjalanan" && value !== "Luar Kota"
            ? { kabupatenKota: "", namaTempatTujuan: "", tanggalBerangkat: "", tanggalKembali: "" }
            : {}),
        };
        if (key === "formType" && document.documentType === `sitatan:${SITATAN_BAST_TYPE}`) {
          const partyRows = readPackageRows(document.values.partyDetails ?? "") ?? [];
          const partyCount = value === "BMN" ? 1 : 2;
          values.partyDetails = JSON.stringify([
            ...partyRows.slice(0, partyCount),
            ...Array.from({ length: Math.max(0, partyCount - partyRows.length) }, () => ({})),
          ]);
        }
        return { ...document, values };
      }),
    }));
  };

  return (
    <main className="w-full space-y-6 pb-12">
      <header className="dashboard-futuristic-card rounded-2xl border p-5 shadow-lg sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="dashboard-futuristic-heading-icon h-12 w-12">
              <FilePlus2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">e-Dokumen</p>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Paket e-Dokumen</h1>
                {draftId && <Badge variant="outline">{status}</Badge>}
              </div>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                Pilih beberapa dokumen, isi data bersama sekali, lalu simpan sebagai draft untuk dilanjutkan.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={startNewDraft} disabled={loading || submitting}>
              <Plus className="mr-2 h-4 w-4" /> {activeTab === "buat" ? "Draft baru" : "Paket baru"}
            </Button>
            {activeTab === "buat" && (
              <>
                <Button type="button" variant="outline" onClick={() => void saveDraft()} disabled={saving || loading || isContentLocked || submitting || !sessionToken}>
                  <Save className="mr-2 h-4 w-4" /> {saving ? "Menyimpan..." : "Simpan draft"}
                </Button>
                <Button
                  type="button"
                  onClick={() => void submitDocuments()}
                  disabled={saving || loading || submitting || isReadOnly || !sessionToken || payload.documents.length === 0 || unsupportedDocumentTypes.length > 0}
                >
                  <Check className="mr-2 h-4 w-4" /> {submitting ? "Mengirim..." : "Kirim dokumen"}
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {!sessionToken && (
        <Card>
          <CardContent className="p-5 text-sm text-destructive">
            Sesi e-Dokumen belum siap. Silakan muat ulang halaman atau masuk kembali.
          </CardContent>
        </Card>
      )}

      {isReadOnly && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Draft ini hanya dapat dilihat. Pemilik: <strong>{ownerUsername}</strong>.
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={(value) => {
        if (value === "buat" || value === "paket") setActiveTab(value);
      }} className="space-y-6">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="buat">Buat Paket</TabsTrigger>
          <TabsTrigger value="paket">Paket Terbuat</TabsTrigger>
        </TabsList>
        <TabsContent value="buat" className="mt-0 space-y-6">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Paket e-Dokumen yang akan dibuat</CardTitle>
              <CardDescription>
                Pilih nama Organik dan Mitra sekali untuk digunakan bersama; jabatan atau peran khusus tetap diisi pada formulir terkait.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {visibleSharedFieldDefinitions.map((definition) => (
                <FieldInput
                  key={definition.key}
                  definition={definition}
                  value={payload.shared[definition.key] ?? ""}
                  disabled={isContentLocked}
                  idPrefix="shared"
                  shared={payload.shared}
                  organikOptions={organikOptions}
                  mitraOptions={mitraOptions}
                  organikLoading={organikLoading}
                  mitraLoading={mitraLoading}
                  jenisOptions={jenisOptions}
                  sourceOptions={sourceOptionsFor(definition.source, payload.shared)}
                  sourceLoading={sourceLoadingFor(definition.source)}
                  masterError={masterErrorFor(definition.source)}
                  onChange={(value) => updateShared(definition.key, value)}
                />
              ))}
            </CardContent>
          </Card>

          {DOCUMENT_DEFINITIONS.filter((definition) =>
            payload.documents.some((document) => document.documentType === definition.key)
          ).map((definition) => {
            const instances = payload.documents.filter((item) => item.documentType === definition.key);
            return (
              <Card key={definition.key}>
                <CardHeader>
                  <CardTitle>{definition.title}</CardTitle>
                  {instances.length > 1 && (
                    <CardDescription>{instances.length} formulir dipilih</CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {instances.map((instance, index) => {
                    const generatedOutput = getGeneratedPackageOutput(resultRefs[instance.id]);
                    return (
                      <div key={instance.id} className="rounded-md border bg-muted/20 p-4">
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold">
                              {instances.length > 1 ? `Formulir ${index + 1}` : definition.title}
                            </h4>
                            {resultRefs[instance.id] && (
                              <Badge variant={resultRefs[instance.id].status === "failed" ? "destructive" : "outline"}>
                                {resultRefs[instance.id].status === "saved"
                                  ? "Tersimpan"
                                  : resultRefs[instance.id].status === "failed" ? "Gagal" : "Menunggu"}
                              </Badge>
                            )}
                            {generatedOutput && (
                              <a
                                href={generatedOutput}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm text-primary underline-offset-4 hover:underline"
                              >
                                Buka hasil Siap Meeting
                              </a>
                            )}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isContentLocked}
                            onClick={() => removeInstance(instance.id)}
                          >
                            Hapus
                          </Button>
                        </div>
                        {resultRefs[instance.id]?.status === "failed" && resultRefs[instance.id]?.message && (
                          <p className="mb-4 text-xs text-destructive" role="alert">
                            {resultRefs[instance.id]?.message}
                          </p>
                        )}
                        <div className="grid gap-4 md:grid-cols-2">
                          {definition.fields.filter((definitionField) =>
                            isPackageFieldVisible(definitionField, payload.shared, instance.values)
                          ).map((definitionField) => (
                            <FieldInput
                              key={`${instance.id}-${definitionField.key}`}
                              definition={definitionField}
                              value={instance.values[definitionField.key] ?? ""}
                              disabled={isContentLocked}
                              idPrefix={instance.id}
                              shared={payload.shared}
                              instanceValues={instance.values}
                              organikOptions={organikOptions}
                              mitraOptions={mitraOptions}
                              organikLoading={organikLoading}
                              mitraLoading={mitraLoading}
                              jenisOptions={jenisOptions}
                              sourceOptions={sourceOptionsFor(definitionField.source, instance.values)}
                              sourceLoading={sourceLoadingFor(definitionField.source)}
                              masterError={masterErrorFor(definitionField.source)}
                              onChange={(value) => updateDocumentValue(instance.id, definitionField.key, value)}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isContentLocked}
                    onClick={() => addInstance(definition.key)}
                  >
                    <Plus className="mr-2 h-4 w-4" /> Tambah formulir sejenis
                  </Button>
                </CardContent>
              </Card>
            );
          })}

          {unsupportedDocumentNames.length > 0 && (
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardContent className="flex gap-3 p-4 text-sm text-muted-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                {`Adapter pengiriman belum tersedia untuk: ${unsupportedDocumentNames.join(", ")}. Pilihan ini masih dapat disimpan sebagai draft, tetapi paket belum dapat dikirim.`}
              </CardContent>
            </Card>
          )}
            </div>

            <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pilih dokumen</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {DOCUMENT_DEFINITIONS
                .filter((definition) =>
                  user?.role === "Administrator" || !definition.key.startsWith("sitatan:")
                )
                .map((definition) => {
                  const selected = payload.documents.some((document) => document.documentType === definition.key);
                  const includedByTransportReceipt = definition.key === "transport-lokal"
                    && payload.documents.some((document) => document.documentType === "kuitansi-transport");
                  return (
                    <div key={definition.key} className="flex items-start gap-2">
                      <Checkbox
                        id={`check-${definition.key}`}
                        checked={selected || includedByTransportReceipt}
                        disabled={isContentLocked || includedByTransportReceipt}
                        onCheckedChange={(checked) => toggleDocument(definition.key, checked === true)}
                      />
                      <Label htmlFor={`check-${definition.key}`} className="cursor-pointer text-sm leading-5">
                        {definition.title}
                        {includedByTransportReceipt && (
                          <span className="ml-1 text-xs text-muted-foreground">(otomatis)</span>
                        )}
                      </Label>
                    </div>
                  );
                })}
            </CardContent>
          </Card>
            </aside>
          </div>
        </TabsContent>
        <TabsContent value="paket" className="mt-0">
          <PackageDraftList
            drafts={drafts}
            loading={loading}
            isAdministrator={user?.role === "Administrator"}
            activeDraftId={draftId}
            onOpenDraft={(id) => void openDraft(id)}
          />
        </TabsContent>
      </Tabs>
    </main>
  );
}
