import {
  ArrowUpRight,
  Banknote,
  Bike,
  Briefcase,
  CalendarCheck,
  Car,
  Clock,
  FileCheck,
  FileSignature,
  FileSpreadsheet,
  FilePlus2,
  FileText,
  Receipt,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function BuatEDokumen() {
  const navigate = useNavigate();

  const eDokumenMenuItems = [
    { title: "Siap Meeting", url: "/e-dokumen/siap-meeting", icon: CalendarCheck, description: "Rekam meeting dan buat Daftar Hadir, KENDIS, D-RIIL, serta Lampiran LHP secara otomatis" },
    { title: "Daftar Hadir (Tabel Rekap)", url: "/e-dokumen/daftar-hadir", icon: Users, description: "Buat daftar hadir kegiatan dalam format tabel rekap" },
    { title: "Dokumen Pengadaan", url: "/e-dokumen/dokumen-pengadaan", icon: Briefcase, description: "Buat dokumen pengadaan barang dan jasa" },
    { title: "BAPP, BAST, dan BAP Pengadaan", url: "/e-dokumen/bapp-bast-bap", icon: FileCheck, description: "Buat berita acara pemeriksaan, serah terima, dan pembayaran secara otomatis" },
    { title: "Generate SPJ Honor Mitra", url: "/e-dokumen/generate-spj-honor-mitra", icon: Zap, description: "Generate SPJ honor mitra secara otomatis hasil entri dari SPK dan BAST", bosNotice: true },
    { title: "Kerangka Acuan Kerja (KAK)", url: "/e-dokumen/kak", icon: FileText, description: "Buat Kerangka Acuan Kerja / Spesifikasi Teknis kegiatan" },
    { title: "Kuitansi Perjalanan Dinas", url: "/e-dokumen/kuitansi-perjalanan", icon: Car, description: "Kuitansi Perjalanan Dinas Luar Kota / Dalam Kota > 8 Jam", bosNotice: true },
    { title: "Kuitansi Transport Lokal", url: "/e-dokumen/kuitansi-transport", icon: Bike, description: "Buat kuitansi transport lokal", bosNotice: true },
    { title: "Lembur & Laporan", url: "/e-dokumen/lembur-laporan", icon: Clock, description: "Buat dokumen lembur dan laporan" },
    { title: "SPJ Honor (Tabel Rekap)", url: "/e-dokumen/spj-honor", icon: FileSpreadsheet, description: "Buat SPJ Honor dalam format tabel rekap", bosNotice: true },
    { title: "Surat Keputusan", url: "/sitatan", icon: FileCheck, description: "Buat Surat Keputusan melalui Sitatan" },
    { title: "Surat Pernyataan", url: "/e-dokumen/surat-pernyataan", icon: FileSignature, description: "Buat Surat Pernyataan" },
    { title: "Tanda Terima (Tabel Rekap)", url: "/e-dokumen/tanda-terima", icon: Receipt, description: "Buat tanda terima dalam format tabel rekap" },
    { title: "Transport Lokal (Tabel Rekap)", url: "/e-dokumen/transport-lokal", icon: Bike, description: "Buat transport lokal dalam format tabel rekap", bosNotice: true },
    { title: "Uang Harian dan Transport Lokal (Tabel Rekap)", url: "/e-dokumen/uang-harian-transport", icon: Banknote, description: "Buat uang harian dan transport lokal dalam format tabel rekap", bosNotice: true },
  ].sort((a, b) => a.title.localeCompare(b.title, "id", { sensitivity: "base" }));

  return (
    <main className="w-full space-y-8 pb-12">
      <header className="dashboard-futuristic-card relative w-full rounded-2xl border p-5 shadow-lg sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="dashboard-futuristic-heading-icon h-12 w-12">
              <FilePlus2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Pusat e-Dokumen
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Buat <span className="text-primary">e-Dokumen</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Pilih jenis dokumen yang ingin Anda buat. Semua template telah disesuaikan dengan standar formal pemerintahan.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 self-start rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 sm:self-center">
            <span className="dashboard-futuristic-feature-icon h-10 w-10">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-xl font-bold leading-none text-foreground">
                {eDokumenMenuItems.length}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">template tersedia</span>
            </span>
          </div>
        </div>
      </header>

      <section aria-labelledby="edokumen-list-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Pilih layanan
            </p>
            <h2 id="edokumen-list-heading" className="mt-1 text-xl font-semibold tracking-tight">
              Semua template dokumen
            </h2>
          </div>
          <span className="rounded-full border border-border bg-card/70 px-3 py-1 text-xs text-muted-foreground">
            Siap digunakan
          </span>
        </div>

      <ul className="grid w-full gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {eDokumenMenuItems.map((item) => {
          const Icon = item.icon;

          return (
            <li key={item.url} className="h-full">
              <button
                type="button"
                onClick={() => navigate(item.url)}
                className="dashboard-futuristic-card group flex h-full min-h-40 w-full flex-col rounded-xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="mb-3 flex w-full items-start justify-between gap-3">
                  <span className="dashboard-futuristic-feature-icon h-10 w-10">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground transition-all group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary">
                    <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </span>
                </span>
                <span className="block font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
                  {item.title}
                </span>
                <span className="mt-2 block flex-1 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </span>
                  {item.bosNotice && (
                    <span className="mt-2 flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-red-700 dark:text-red-400">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Utamakan menggunakan aplikasi BOS / Gunakan jika BOS sedang bermasalah</span>
                    </span>
                  )}
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors group-hover:text-primary">
                  Buka formulir
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      </section>
    </main>
  );
}
