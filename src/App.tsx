import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { SatkerConfigProvider } from "./contexts/SatkerConfigContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { NotificationsProvider } from "./contexts/NotificationsContext";
import { KuitansiProvider } from "./contexts/KuitansiContext";
import { KuitansiStoreProvider } from "./contexts/KuitansiStoreContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PwaManifestSwitcher } from "./components/PwaManifestSwitcher";
import { Layout } from "./components/Layout";
import Login from "./pages/Login";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import KalenderKerja from "./pages/KalenderKerja";
import PlottingMitra from "./pages/PlottingMitra";
import AkiToBendahara from "./pages/AkiToBendahara";
import BlockTanggal from "./pages/BlockTanggal";
import LaporSupervisi from "./pages/LaporSupervisi";
import Pengadaan from "./pages/Pengadaan";
import SPKBast from "./pages/SPKBast";
import BuatEDokumen from "./pages/e-dokumen/BuatEDokumen";
import PaketEDokumen from "./pages/e-dokumen/PaketEDokumen";
import DownloadEDokumen from "./pages/e-dokumen/DownloadEDokumen";
import PlaceholderEDokumen from "./pages/e-dokumen/PlaceholderEDokumen";
import KerangkaAcuanKerja from "./pages/e-dokumen/kak";
import DaftarHadir from "./pages/e-dokumen/daftar-hadir";
import DokumenPengadaan from "./pages/e-dokumen/dokumen-pengadaan";
import BappBastBap from "./pages/e-dokumen/bapp-bast-bap";
import KuitansiPerjalananDinas from "./pages/e-dokumen/kuitansi-perjalanan";
import KuitansiTransportLokal from "./pages/e-dokumen/kuitansi-transport";
import LemburLaporan from "./pages/e-dokumen/lembur-laporan";
import SPJHonor from "./pages/e-dokumen/spj-honor";
import GenerateSPJHonorMitra from "./pages/e-dokumen/generate-spj-honor-mitra";
import SuratKeputusan from "./pages/e-dokumen/surat-keputusan";
import SuratPernyataan from "./pages/e-dokumen/surat-pernyataan";
import TandaTerima from "./pages/e-dokumen/tanda-terima";
import TransportLokal from "./pages/e-dokumen/transport-lokal";
import UangHarianTransport from "./pages/e-dokumen/uang-harian-transport";
import EntriTarget from "./pages/spk-bast/EntriTarget";
//import CekSBML from "./pages/spk-bast/CekSBML";
import RekapSPK from "./pages/spk-bast/RekapSPK";
import EntriSBML from "./pages/spk-bast/EntriSBML";
import EntriPengelola from "./pages/EntriPengelola";
import DownloadSPKBAST from "./pages/spk-bast/DownloadSPKBAST";
import DownloadRawData from "./pages/DownloadRawData";
import Pedoman from "./pages/Pedoman";
import KarierKu from "./pages/KarierKu";
import Linkers from "./pages/Linkers";
import ManajemenPulsa from "./pages/ManajemenPulsa";
import NotFound from "./pages/NotFound";
import UsulanPencairan from "./pages/UsulanPencairan";
import UserManagement from "./pages/UserManagement";
import GantiPassword from "./pages/GantiPassword";
import Sikostik28 from "./pages/Sikostik28";
import CetakKuitansi from "./pages/CetakKuitansi";
import BuatKuitansi from "./pages/BuatKuitansi";
import DetailKuitansi from "./pages/DetailKuitansi";
import EditKuitansi from "./pages/EditKuitansi";
import LayananUmum from "./pages/LayananUmum";
import ETamu from "./pages/ETamu";
import KonfirmasiKepka2026 from "./pages/konfirmasikepka2026";
import MitraSE2026 from "./pages/mitraSE2026";
import Mitra2027 from "./pages/Mitra2027";
import SensusEkonomiPetugas from "./pages/sensusEkonomiPetugas";
import SensusEkonomiPelatihan from "./pages/sensusEkonomiPelatihan";
import MonitoringLapangan from "./pages/sensusEkonomi2026/MonitoringLapangan";
import MonitoringLapanganDash from "./pages/sensusEkonomi2026/MonitoringLapanganDash";
import VerifikasiAkhir from "./pages/sensusEkonomi2026/VerifikasiAkhir";
import OutlierSE26 from "./pages/sensusEkonomi2026/OutlierSE26";
import CekInfrastruktur from "./pages/sensusEkonomi2026/CekInfrastruktur";
import NilaiTambahBruto from "./pages/sensusEkonomi2026/NilaiTambahBruto";
import KalkulatorKBLI from "./pages/sensusEkonomi2026/KalkulatorKBLI";
import OlahCepatMakro from "./pages/OlahCepatMakro";
import BahanRevisiAnggaran from "./components/bahanrevisi/BahanRevisiAnggaran";
import BookAula from "./pages/BookAula";
import SuratDisposisi from "./pages/SuratDisposisi";
import Sitatan from "./pages/Sitatan";
import PortalMitra from "./pages/PortalMitra";
import SiapMeeting from "./pages/e-dokumen/SiapMeeting";
import TugasSaya from "./pages/TugasSaya";
import Dokumenku from "./pages/Dokumenku";
import TamuSaya from "./pages/TamuSaya";
import KarierSaya from "./pages/KarierSaya";
import BankDokumen from "./pages/BankDokumen";
import AiMonitoring from "./pages/AiMonitoring";
import DashboardAnnouncements from "./pages/DashboardAnnouncements";
import KajaChat from "./pages/KajaChat";
import { isPpkOrAdministrator } from '@/lib/roleAccess';

const queryClient = new QueryClient();

const MonitoringLapanganAccessGate = () => {
  const { user } = useAuth();
  const isPPK = isPpkOrAdministrator(user?.role);

  if (isPPK) {
    return (
      <Layout>
        <MonitoringLapangan />
      </Layout>
    );
  }

  return <Navigate to="/monitoringlapangandash" replace />;
};

const AdministratorOnly = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  return user?.role === "Administrator" ? <>{children}</> : <Navigate to="/" replace />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
        <PwaManifestSwitcher />
        <SatkerConfigProvider>
          <KuitansiStoreProvider>
            <KuitansiProvider>
              <NotificationsProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
            <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/kaja-chat/login" element={<Login />} />
            <Route path="/kaja-chat/*" element={<ProtectedRoute><KajaChat /></ProtectedRoute>} />
            <Route path="/portal-mitra" element={<PortalMitra />} />
            <Route path="/tugas-saya" element={<ProtectedRoute><TugasSaya /></ProtectedRoute>} />
            <Route path="/dokumenku" element={<ProtectedRoute><Dokumenku /></ProtectedRoute>} />
            <Route path="/tamu-saya" element={<ProtectedRoute><TamuSaya /></ProtectedRoute>} />
            <Route path="/karier-saya" element={<ProtectedRoute><Layout><KarierSaya /></Layout></ProtectedRoute>} />
            <Route path="/" element={<ProtectedRoute><Layout><Home /></Layout></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
            <Route path="/kalender-kerja" element={<ProtectedRoute><Layout><KalenderKerja /></Layout></ProtectedRoute>} />
            <Route path="/book-aula" element={<ProtectedRoute><Layout><BookAula /></Layout></ProtectedRoute>} />
            <Route path="/surat-disposisi" element={<ProtectedRoute><Layout><SuratDisposisi /></Layout></ProtectedRoute>} />
            <Route path="/sitatan" element={<ProtectedRoute><Layout><Sitatan /></Layout></ProtectedRoute>} />
            <Route path="/bank-dokumen" element={<ProtectedRoute><Layout><BankDokumen /></Layout></ProtectedRoute>} />
            <Route path="/plotting-mitra" element={<ProtectedRoute><Layout><PlottingMitra /></Layout></ProtectedRoute>} />
            <Route path="/usulan-pencairan" element={<ProtectedRoute><Layout><UsulanPencairan /></Layout></ProtectedRoute>} />
            <Route path="/aki-to-bendahara" element={<ProtectedRoute><Layout><AkiToBendahara /></Layout></ProtectedRoute>} />
            <Route path="/BlockTanggal" element={<ProtectedRoute><Layout><BlockTanggal /></Layout></ProtectedRoute>} />
            <Route path="/lapor-supervisi" element={<ProtectedRoute><Layout><LaporSupervisi /></Layout></ProtectedRoute>} />
            <Route path="/KarierKu" element={<ProtectedRoute><Layout><KarierKu /></Layout></ProtectedRoute>} />             
            <Route path="/Pengadaan" element={<ProtectedRoute><Layout><Pengadaan /></Layout></ProtectedRoute>} />
            <Route path="/spk-bast" element={<ProtectedRoute><Layout><SPKBast /></Layout></ProtectedRoute>} />
            <Route path="/e-dokumen/buat" element={<ProtectedRoute><Layout><BuatEDokumen /></Layout></ProtectedRoute>} />
            <Route path="/e-dokumen/paket" element={<ProtectedRoute><Layout><PaketEDokumen /></Layout></ProtectedRoute>} />
            <Route path="/e-dokumen/download" element={<ProtectedRoute><Layout><DownloadEDokumen /></Layout></ProtectedRoute>} />
            <Route path="/e-dokumen/daftar-hadir" element={<ProtectedRoute><DaftarHadir /></ProtectedRoute>} />
            <Route path="/e-dokumen/dokumen-pengadaan" element={<ProtectedRoute><DokumenPengadaan /></ProtectedRoute>} />
            <Route path="/e-dokumen/bapp-bast-bap" element={<ProtectedRoute><BappBastBap /></ProtectedRoute>} />
            <Route path="/e-dokumen/kak" element={<ProtectedRoute><KerangkaAcuanKerja /></ProtectedRoute>} />
            <Route path="/e-dokumen/kuitansi-perjalanan" element={<ProtectedRoute><KuitansiPerjalananDinas /></ProtectedRoute>} />
            <Route path="/e-dokumen/kuitansi-transport" element={<ProtectedRoute><KuitansiTransportLokal /></ProtectedRoute>} />
            <Route path="/e-dokumen/lembur-laporan" element={<ProtectedRoute><LemburLaporan /></ProtectedRoute>} />
            <Route path="/e-dokumen/spj-honor" element={<ProtectedRoute><SPJHonor /></ProtectedRoute>} />
            <Route path="/e-dokumen/generate-spj-honor-mitra" element={<ProtectedRoute><Layout><GenerateSPJHonorMitra /></Layout></ProtectedRoute>} />
            <Route path="/e-dokumen/surat-keputusan" element={<ProtectedRoute><SuratKeputusan /></ProtectedRoute>} />
            <Route path="/e-dokumen/surat-pernyataan" element={<ProtectedRoute><SuratPernyataan /></ProtectedRoute>} />
            <Route path="/e-dokumen/tanda-terima" element={<ProtectedRoute><TandaTerima /></ProtectedRoute>} />
            <Route path="/e-dokumen/transport-lokal" element={<ProtectedRoute><TransportLokal /></ProtectedRoute>} />
            <Route path="/e-dokumen/uang-harian-transport" element={<ProtectedRoute><UangHarianTransport /></ProtectedRoute>} />
            <Route path="/e-dokumen/siap-meeting" element={<ProtectedRoute><Layout><SiapMeeting /></Layout></ProtectedRoute>} />
            <Route path="/spk-bast/entri-target" element={<ProtectedRoute><Layout><EntriTarget /></Layout></ProtectedRoute>} />
            <Route path="/spk-bast/rekap-spk" element={<ProtectedRoute><Layout><RekapSPK /></Layout></ProtectedRoute>} />            
            <Route path="/spk-bast/entri-sbml" element={<ProtectedRoute><Layout><EntriSBML /></Layout></ProtectedRoute>} />
            <Route path="/entri-pengelola" element={<ProtectedRoute><Layout><EntriPengelola /></Layout></ProtectedRoute>} />
            <Route path="/spk-bast/download-spk-bast" element={<ProtectedRoute><Layout><DownloadSPKBAST /></Layout></ProtectedRoute>} />
            <Route path="/download-raw-data" element={<ProtectedRoute><Layout><DownloadRawData /></Layout></ProtectedRoute>} />
            <Route path="/pedoman" element={<ProtectedRoute><Layout><Pedoman /></Layout></ProtectedRoute>} />
            <Route path="/linkers" element={<ProtectedRoute><Layout><Linkers /></Layout></ProtectedRoute>} />
            <Route path="/monitoring-pulsa" element={<ProtectedRoute><Layout><ManajemenPulsa /></Layout></ProtectedRoute>} />
            <Route path="/user-management" element={<ProtectedRoute><Layout><UserManagement /></Layout></ProtectedRoute>} />
            <Route path="/monitoring-ai" element={<ProtectedRoute><AdministratorOnly><Layout><AiMonitoring /></Layout></AdministratorOnly></ProtectedRoute>} />
            <Route path="/pengumuman-dashboard" element={<ProtectedRoute><AdministratorOnly><Layout><DashboardAnnouncements /></Layout></AdministratorOnly></ProtectedRoute>} />
            <Route path="/ganti-password" element={<ProtectedRoute><Layout><GantiPassword /></Layout></ProtectedRoute>} />
            <Route path="/sikostik28" element={<ProtectedRoute><Layout><Sikostik28 /></Layout></ProtectedRoute>} />
            <Route path="/cetak-kuitansi" element={<ProtectedRoute><Layout><CetakKuitansi /></Layout></ProtectedRoute>} />
            <Route path="/buat-kuitansi" element={<ProtectedRoute><Layout><BuatKuitansi /></Layout></ProtectedRoute>} />
            <Route path="/detail-kuitansi/:id" element={<ProtectedRoute><Layout><DetailKuitansi /></Layout></ProtectedRoute>} />
            <Route path="/edit-kuitansi/:id" element={<ProtectedRoute><Layout><EditKuitansi /></Layout></ProtectedRoute>} />
            <Route path="/bahan-revisi-anggaran" element={<ProtectedRoute><Layout><BahanRevisiAnggaran /></Layout></ProtectedRoute>} />
            <Route path="/layanan-umum" element={<LayananUmum />} />
            <Route path="/e-tamu" element={<ETamu />} />
            <Route path="/mitra-tambahan-2026" element={<ProtectedRoute><Layout><KonfirmasiKepka2026 /></Layout></ProtectedRoute>} />
            <Route path="/mitra-se2026" element={<ProtectedRoute><Layout><MitraSE2026 /></Layout></ProtectedRoute>} />
            <Route path="/mitra-2027" element={<ProtectedRoute><Layout><Mitra2027 /></Layout></ProtectedRoute>} />
            <Route path="/mitra-tambahan" element={<ProtectedRoute><Layout><KonfirmasiKepka2026 /></Layout></ProtectedRoute>} />
            <Route path="/konfirmasi-kepka-2026" element={<ProtectedRoute><Layout><KonfirmasiKepka2026 /></Layout></ProtectedRoute>} />
            <Route path="/konfirmasikepka2026" element={<ProtectedRoute><Layout><KonfirmasiKepka2026 /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/petugas" element={<ProtectedRoute><Layout><SensusEkonomiPetugas /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/pelatihan" element={<ProtectedRoute><Layout><SensusEkonomiPelatihan /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/verifikasi-akhir" element={<ProtectedRoute><Layout><VerifikasiAkhir /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/outlier" element={<ProtectedRoute><Layout><OutlierSE26 /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/cek-infrastruktur" element={<ProtectedRoute><Layout><CekInfrastruktur /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/nilai-tambah-bruto" element={<ProtectedRoute><Layout><NilaiTambahBruto /></Layout></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/kalkulator-kbli" element={<ProtectedRoute><Layout><KalkulatorKBLI /></Layout></ProtectedRoute>} />
            <Route path="/olah-cepat-makro" element={<ProtectedRoute><Layout><OlahCepatMakro /></Layout></ProtectedRoute>} />
            <Route path="/monitoringlapangandash" element={<ProtectedRoute><Layout><MonitoringLapanganDash /></Layout></ProtectedRoute>} />
            <Route path="/monitoringlapangan" element={<ProtectedRoute><MonitoringLapanganAccessGate /></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/monitoring-lapangan" element={<ProtectedRoute><MonitoringLapanganAccessGate /></ProtectedRoute>} />
            <Route path="/sensus-ekonomi-2026/monitoring-lapangan-dash" element={<ProtectedRoute><Layout><MonitoringLapanganDash /></Layout></ProtectedRoute>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<ProtectedRoute><Layout><NotFound /></Layout></ProtectedRoute>} />
          </Routes>
            </TooltipProvider>
            </NotificationsProvider>
            </KuitansiProvider>
          </KuitansiStoreProvider>
        </SatkerConfigProvider>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
