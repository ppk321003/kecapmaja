import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FileText,
  BarChart3,
  Users,
  Download,
  CalendarDays,
  Sparkles,
  Lightbulb,
  Cpu,
  ShieldCheck,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Cake, Heart, ChevronLeft, ChevronRight } from "lucide-react";
import { readSheetValues } from "@/lib/sheets-read";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { useMasterOrganikProfile } from "@/hooks/use-master-organik-profile";

const DEFAULT_MASTER_ORGANIK_SHEET_ID = "1Sj1r_LrYmiUi9ABtjABHGC2bp5GqhVXcjBD9mGCvvtM"; // Fallback satker 3210

interface Pegawai {
  nip: string;
  nama: string;
  tanggal_lahir: string;
  umur: number;
  jabatan: string;
  pangkat: string;
}

export default function Home() {
  const [ultahPegawai, setUltahPegawai] = useState<Pegawai[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const { user } = useAuth();
  const { data: masterProfile } = useMasterOrganikProfile();
  const satkerContext = useSatkerConfigContext();
  const satkerNama = useMemo(() => satkerContext?.getUserSatkerConfig()?.satker_nama || 'BPS', [satkerContext]);
  const formattedDate = useMemo(() => new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date()), []);
  const displayName = masterProfile?.name?.trim() || user?.role || "Pengguna";
  
  // Get satker-specific organik sheet ID
  const masterOrganikSheetId = satkerContext?.getUserSatkerSheetId('masterorganik') || DEFAULT_MASTER_ORGANIK_SHEET_ID;

  // Fungsi untuk extract tanggal lahir dari NIP
  const extractTanggalLahirFromNIP = (nip: string): string | null => {
    try {
      const normalizedNIP = nip.replace(/\s+/g, "");
      const tanggalLahirStr = normalizedNIP.substring(0, 8);
      if (tanggalLahirStr.length === 8) {
        const tahun = tanggalLahirStr.substring(0, 4);
        const bulan = tanggalLahirStr.substring(4, 6);
        const tanggal = tanggalLahirStr.substring(6, 8);
        return `${tahun}-${bulan}-${tanggal}`;
      }
      return null;
    } catch (error) {
      console.error('Error extract tanggal lahir dari NIP:', error);
      return null;
    }
  };

  // Fungsi untuk menghitung umur
  const hitungUmur = (tanggalLahir: string): number => {
    const today = new Date();
    const birthDate = new Date(tanggalLahir);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    
    return age;
  };

  // Fungsi untuk cek apakah hari ini ulang tahun
  const isHariIniUlangTahun = (tanggalLahir: string): boolean => {
    const today = new Date();
    const birthDate = new Date(tanggalLahir);
    
    return today.getMonth() === birthDate.getMonth() && 
           today.getDate() === birthDate.getDate();
  };

  // Fetch data pegawai dari Google Sheets (satker-specific)
  const fetchPegawaiBerulangTahun = async () => {
    try {
      setLoading(true);
      console.log('[Home] Fetching birthday data from satker sheet:', {
        user_satker: user?.satker,
        masterOrganikSheetId: masterOrganikSheetId?.substring(0, 30) + '...'
      });
      
      // Dibaca langsung dari Google Sheets (tanpa Supabase)
      const data = await readSheetValues({
        spreadsheetId: masterOrganikSheetId,
        range: "MASTER.ORGANIK",
      });

      const rows = data.values || [];
      if (rows.length <= 1) {
        console.log('Tidak ada data pegawai');
        return [];
      }

      // Skip header row
      const pegawaiData = rows.slice(1);
      const pegawaiUltah: Pegawai[] = [];
      
      // Cari semua pegawai yang berulang tahun hari ini
      for (const row of pegawaiData) {
        const nip = row[2] || row[1]; // Kolom NIP (index 2) atau NIP BPS (index 1)
        const nama = row[3] || "";
        const jabatan = row[4] || "";
        const pangkat = row[7] || "";

        if (nip && nama) {
          const tanggalLahir = extractTanggalLahirFromNIP(nip.toString());
          
          if (tanggalLahir && isHariIniUlangTahun(tanggalLahir)) {
            const umur = hitungUmur(tanggalLahir);
            
            const pegawai: Pegawai = {
              nip: nip.toString(),
              nama: nama.toString(),
              tanggal_lahir: tanggalLahir,
              umur: umur,
              jabatan: jabatan.toString(),
              pangkat: pangkat.toString()
            };
            
            pegawaiUltah.push(pegawai);
          }
        }
      }
      
      return pegawaiUltah;
    } catch (error: any) {
      console.error('Error fetch data pegawai:', error);
      toast({
        title: "Error",
        description: "Gagal memuat data ulang tahun pegawai",
        variant: "destructive"
      });
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Cek ulang tahun saat component mount atau satker berubah
  useEffect(() => {
    const checkUltahPegawai = async () => {
      const pegawaiUltah = await fetchPegawaiBerulangTahun();
      if (pegawaiUltah.length > 0) {
        setUltahPegawai(pegawaiUltah);
        setShowDialog(true);
        
        if (pegawaiUltah.length === 1) {
          toast({
            title: "Selamat Ulang Tahun! 🎉",
            description: `Semoga ${pegawaiUltah[0].nama} senantiasa diberikan kesehatan dan kebahagiaan`,
          });
        } else {
          toast({
            title: "Selamat Ulang Tahun! 🎉",
            description: `Ada ${pegawaiUltah.length} pegawai yang berulang tahun hari ini`,
          });
        }
      }
    };

    checkUltahPegawai();
  }, [masterOrganikSheetId]);

  // Fungsi untuk navigasi
  const nextPegawai = () => {
    setCurrentIndex((prev) => (prev + 1) % ultahPegawai.length);
  };

  const prevPegawai = () => {
    setCurrentIndex((prev) => (prev - 1 + ultahPegawai.length) % ultahPegawai.length);
  };

  // Fungsi untuk mendapatkan ucapan berdasarkan umur
  const getUcapanUltah = (umur: number, nama: string, jabatan: string) => {
    const ucapanUmum = [
      `Selamat ulang tahun yang ke-${umur} tahun, ${nama}! Semoga senantiasa diberikan kesehatan, kebahagiaan, dan kesuksesan dalam menjalankan tugas sebagai ${jabatan}.`,
      `Di usia yang ke-${umur} tahun ini, semoga ${nama} semakin bijaksana dan inspiratif bagi rekan-rekan di ${satkerNama}.`,
      `Semoga di usia ${umur} tahun ini, ${nama} menjadi pribadi yang lebih baik dan profesional dalam mengabdi untuk negara.`
    ];

    if (umur >= 50) {
      return [
        `Selamat ulang tahun ke-${umur} tahun! Semoga pengalaman dan kebijaksanaan yang dimiliki ${nama} semakin membawa manfaat bagi ${satkerNama}.`,
        `Di usia emas ${umur} tahun, semoga ${nama} senantiasa diberikan kesehatan dan semangat dalam mengabdi untuk statistik Indonesia.`,
        `Terima kasih atas dedikasi dan pengabdian selama ini. Selamat merayakan ${umur} tahun kehidupan yang penuh makna, ${nama}.`
      ];
    } else if (umur >= 40) {
      return [
        `Selamat ulang tahun ke-${umur} tahun! Semoga di usia yang penuh kematangan ini, ${nama} semakin banyak kontribusi berharga untuk BPS.`,
        `Di usia ${umur} tahun, semoga ${nama} semakin produktif dan inspiratif dalam memajukan statistik di ${satkerNama}.`,
        `Semoga di usia yang semakin dewasa ini, ${nama} senantiasa diberikan kemudahan dalam setiap tugas dan tanggung jawab.`
      ];
    } else {
      return ucapanUmum;
    }
  };

  const getRandomUcapan = (umur: number, nama: string, jabatan: string) => {
    const ucapanList = getUcapanUltah(umur, nama, jabatan);
    return ucapanList[Math.floor(Math.random() * ucapanList.length)];
  };

  // Format NIP untuk display
  const formatNIP = (nip: string) => {
    return nip.toString().replace(/(\d{8}) (\d{6}) (\d) (\d{3})/, '$1 $2 $3 $4');
  };

  const currentPegawai = ultahPegawai[currentIndex];

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden space-y-8">
      {/* Dialog Ulang Tahun */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-md bg-gradient-to-br from-pink-50 to-red-50 border-pink-200">
          <DialogHeader>
            <div className="flex justify-between items-center mb-4">
              {ultahPegawai.length > 1 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={prevPegawai}
                  className="h-8 w-8"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              )}
              
              <div className="relative">
                <Cake className="h-16 w-16 text-pink-500" />
                <Heart className="h-6 w-6 text-red-500 absolute -top-1 -right-1 animate-pulse" />
              </div>

              {ultahPegawai.length > 1 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={nextPegawai}
                  className="h-8 w-8"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              )}
            </div>

            <DialogTitle className="text-center text-2xl text-pink-700">
              🎉 Selamat Ulang Tahun! 🎉
            </DialogTitle>
            
            {ultahPegawai.length > 1 && (
              <div className="text-center text-sm text-pink-600">
                {currentIndex + 1} dari {ultahPegawai.length} pegawai
              </div>
            )}
          </DialogHeader>
          
          <DialogDescription className="text-center space-y-4">
            {currentPegawai && (
              <>
                <div className="bg-white rounded-lg p-4 shadow-sm border">
                  <h3 className="font-semibold text-lg text-gray-900 mb-2">
                    {currentPegawai.nama}
                  </h3>
                  <p className="text-sm text-gray-600 mb-1">
                    NIP: {formatNIP(currentPegawai.nip)}
                  </p>
                  <p className="text-sm text-gray-600 mb-1">
                    Jabatan: {currentPegawai.jabatan}
                  </p>
                  <p className="text-sm text-gray-600 mb-1">
                    Pangkat: {currentPegawai.pangkat}
                  </p>
                  <p className="text-sm text-gray-600">
                    Umur: <span className="font-semibold text-pink-600">{currentPegawai.umur} tahun</span>
                  </p>
                </div>
                
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-gray-700 text-justify leading-relaxed italic">
                    "{getRandomUcapan(currentPegawai.umur, currentPegawai.nama, currentPegawai.jabatan)}"
                  </p>
                </div>

                <div className="flex flex-col space-y-2 text-xs text-gray-500">
                  <p>💝 Semoga hari ini penuh kebahagiaan dan keceriaan</p>
                  <p>🌟 Terus berkarya untuk {satkerNama}</p>
                  <p>🎂 Panjang umur dan sehat selalu</p>
                </div>

                {/* Indicator dots untuk multiple pegawai */}
                {ultahPegawai.length > 1 && (
                  <div className="flex justify-center space-x-2 mt-4">
                    {ultahPegawai.map((_, index) => (
                      <button
                        key={index}
                        onClick={() => setCurrentIndex(index)}
                        className={`h-2 w-2 rounded-full transition-colors ${
                          index === currentIndex ? 'bg-pink-500' : 'bg-pink-300'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </DialogDescription>
          
          <div className="flex justify-center mt-4">
            <Button 
              onClick={() => setShowDialog(false)}
              className="bg-pink-500 hover:bg-pink-600 text-white"
            >
              Tutup & Lanjutkan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="space-y-0">
        <section
          className="relative overflow-hidden rounded-b-[2rem] border border-primary-foreground/20 px-6 py-5 text-primary-foreground shadow-[0_18px_48px_-24px_hsl(var(--primary)/0.78)] md:px-8"
          style={{ background: "var(--gradient-header)" }}
        >
          <div className="pointer-events-none absolute inset-0 opacity-70 [background-image:linear-gradient(rgba(125,211,252,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(125,211,252,.08)_1px,transparent_1px)] [background-size:28px_28px]" />
          <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full border border-cyan-200/20 bg-cyan-300/10 blur-[1px]" />
          <div className="pointer-events-none absolute -right-7 -top-12 h-32 w-32 rounded-full border border-cyan-100/25 shadow-[0_0_45px_rgba(34,211,238,.22)]" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-px w-full bg-gradient-to-r from-transparent via-cyan-200/70 to-transparent" />

          <div className="relative flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-md">
                <Sparkles className="h-4 w-4" />
              </div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em]">
                Selamat Datang
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-primary-foreground/90">
              <CalendarDays className="h-4 w-4" />
              <span>{formattedDate}</span>
            </div>
          </div>
          <div className="relative mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div>
              <p className="text-2xl font-bold tracking-tight text-white">{displayName}</p>
            </div>
            <div className="text-right">
              <h1 className="text-2xl font-bold tracking-[0.08em] text-white">KECAP MAJA</h1>
              <p className="text-sm text-cyan-50/80">
                Kerja Efisien, Cepat, Akurat, Profesional - Maju, Aman Jeung Amanah
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Introduction */}
      <section className="prose max-w-none">
        <Card className="dashboard-futuristic-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-2xl">
              <span className="dashboard-futuristic-heading-icon">
                <Lightbulb className="h-5 w-5" />
              </span>
              Tentang Kecap Maja
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-foreground">
            <p className="text-justify leading-relaxed">
              💡 KECAP MAJA adalah sistem administrasi digital terpadu yang dirancang untuk mentransformasi pengelolaan kegiatan menjadi lebih efisien, transparan, dan andal. Sistem ini menghadirkan beragam fitur canggih, seperti pembuatan dokumen otomatis, entri data mitra statistik, rekap honorarium yang terintegrasi, serta pemantauan batas SBML secara real-time. Dengan dukungan teknologi ini, proses administrasi tidak hanya menjadi lebih cepat dan terukur, tetapi juga meminimalisir kesalahan, sehingga menciptakan standar kerja yang lebih profesional.
            </p>
            <p className="text-justify leading-relaxed">
              Berdiri di atas semangat Maju Aman jeung Amanah, KECAP MAJA tidak sekadar menjadi alat bantu, melainkan juga pendorong terwujudnya budaya kerja yang unggul di lingkungan {satkerNama}. Setiap aktivitas administrasi kini dapat dijalankan dengan prinsip efisiensi, ketepatan, kecepatan, dan profesionalisme, mendukung terciptanya tata kelola yang akuntabel dan berorientasi pada kualitas.
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Features Grid */}
      <section>
        <div className="mb-6 flex items-center gap-3">
          <span className="dashboard-futuristic-heading-icon">
            <Cpu className="h-5 w-5" />
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Fitur Utama</h2>
          <span className="dashboard-futuristic-heading-rule" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="dashboard-futuristic-card dashboard-futuristic-feature-card">
            <CardHeader>
              <FileText className="dashboard-futuristic-feature-icon mb-2 h-10 w-10" />
              <CardTitle>Administrasi SPK & BAST</CardTitle>
              <CardDescription>
                Pembuatan dan pengelolaan Surat Perjanjian Kerja serta Berita Acara Serah Terima secara digital
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="dashboard-futuristic-card dashboard-futuristic-feature-card">
            <CardHeader>
              <BarChart3 className="dashboard-futuristic-feature-icon mb-2 h-10 w-10" />
              <CardTitle>Dashboard Monitoring</CardTitle>
              <CardDescription>
                Visualisasi data target dan realisasi kegiatan mitra statistik secara real-time
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="dashboard-futuristic-card dashboard-futuristic-feature-card">
            <CardHeader>
              <Users className="dashboard-futuristic-feature-icon mb-2 h-10 w-10" />
              <CardTitle>Block Tanggal</CardTitle>
              <CardDescription>
                Fitur tagging yang digunakan untuk mencatat, mengunci, dan memvalidasi tanggal perjalanan dinas bagi pegawai organik maupun mitra statistik
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="dashboard-futuristic-card dashboard-futuristic-feature-card">
            <CardHeader>
              <Download className="dashboard-futuristic-feature-icon mb-2 h-10 w-10" />
              <CardTitle>e-Dokumen</CardTitle>
              <CardDescription>
                Pengelolaan dan penyusunan dokumen administrasi secara otomatis dan terintegrasi
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      {/* Benefits Section */}
      <section>
        <Card className="dashboard-futuristic-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-2xl">
              <span className="dashboard-futuristic-heading-icon">
                <ShieldCheck className="h-5 w-5" />
              </span>
              Manfaat KECAP MAJA
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-foreground">
              <li className="dashboard-futuristic-benefit-item">
                <span className="dashboard-futuristic-benefit-bullet" aria-hidden="true">•</span>
                <span><strong>Efisiensi Administrasi:</strong> Mengurangi pekerjaan manual melalui otomatisasi dalam pembuatan dan pengelolaan dokumen</span>
              </li>
              <li className="dashboard-futuristic-benefit-item">
                <span className="dashboard-futuristic-benefit-bullet" aria-hidden="true">•</span>
                <span><strong>Transparansi Data:</strong> Menyajikan informasi target dan realisasi kegiatan secara terbuka dan mudah diakses</span>
              </li>
              <li className="dashboard-futuristic-benefit-item">
                <span className="dashboard-futuristic-benefit-bullet" aria-hidden="true">•</span>
                <span><strong>Tata Kelola Terstruktur:</strong> Setiap proses administrasi tercatat rapi dengan alur kerja yang jelas dan terdokumentasi</span>
              </li>
              <li className="dashboard-futuristic-benefit-item">
                <span className="dashboard-futuristic-benefit-bullet" aria-hidden="true">•</span>
                <span><strong>Kemudahan Monitoring:</strong> Menyediakan dashboard interaktif untuk memantau perkembangan kegiatan secara real-time</span>
              </li>
              <li className="dashboard-futuristic-benefit-item">
                <span className="dashboard-futuristic-benefit-bullet" aria-hidden="true">•</span>
                <span><strong>Otomasi Pelaporan:</strong> Menghasilkan laporan dan dokumen administrasi secara otomatis, cepat, dan akurat</span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </section>

      {/* Footer Info */}
      <section className="text-center py-6">
        <p className="text-sm text-muted-foreground">
          © 2025 Badan Pusat Statistik {satkerNama}. All rights reserved.
        </p>
      </section>
    </div>
  );
}