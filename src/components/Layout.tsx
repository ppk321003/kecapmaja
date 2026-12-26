import { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  ChevronDown,
  Bell,
  FileText,
  Home,
  LogOut,
  Settings,
  TrendingUp,
  UserRound,
  Users,
} from "lucide-react";
import { ThemeSelector } from "@/components/ThemeSelector";
import { useNotifications } from "@/hooks/use-notifications";
import { useNotificationsContext } from "@/contexts/NotificationsContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useMasterOrganikProfile } from "@/hooks/use-master-organik-profile";
import { HoloChatWidget } from "@/components/HoloChatWidget";
import { DashboardAnnouncementBar } from "@/components/DashboardAnnouncementBar";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const { unreadCount } = useNotificationsContext();
  const [profileOpen, setProfileOpen] = useState(false);
  const {
    data: masterProfile,
    isLoading: isProfileLoading,
    isError: isProfileError,
    spreadsheetAvailable,
  } = useMasterOrganikProfile();
  const accountDisplayName = masterProfile?.name || user?.username || "";
  useNotifications(); // Initialize notifications polling
  const isAuthenticated = !!user;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        {isAuthenticated && <AppSidebar />}
        <div className="min-w-0 flex-1 flex flex-col overflow-x-clip">
          <header className="h-16 border-b bg-card flex items-center justify-between px-6 sticky top-0 z-40" style={{ background: "var(--gradient-header)" }}>
            <div className="flex items-center">
              {isAuthenticated && <SidebarTrigger className="text-primary-foreground hover:bg-primary-foreground/10" />}
              <h1 className="ml-4 text-lg font-semibold text-primary-foreground">
                Sistem Administrasi Digital Terpadu untuk Kinerja yang Efisien dan Akurat
              </h1>
            </div>
            <div className="flex items-center gap-4">
              <ThemeSelector />
              {isAuthenticated && (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        className="h-auto min-h-10 gap-2 rounded-full border-primary-foreground/30 bg-background/90 px-2 py-1 text-foreground hover:bg-background"
                        aria-label={`Menu akun ${accountDisplayName}`}
                      >
                        <Avatar className="h-7 w-7 bg-primary">
                          {masterProfile?.foto && (
                            <AvatarImage
                              src={masterProfile.foto}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          )}
                          <AvatarFallback className="bg-primary text-primary-foreground">
                            <UserRound className="h-4 w-4" />
                          </AvatarFallback>
                        </Avatar>
                        <span className="max-w-[min(20rem,45vw)] whitespace-normal break-words text-left text-sm font-medium leading-tight">
                          {accountDisplayName}
                        </span>
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={8} className="w-56">
                      <DropdownMenuLabel className="max-w-64 whitespace-normal break-words">
                        {accountDisplayName}
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
                        <UserRound className="mr-2 h-4 w-4" />
                        Profil
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/tugas-saya">
                          <Bell className="mr-2 h-4 w-4" />
                          <span>Tugas Saya</span>
                          {unreadCount > 0 && (
                            <span className="ml-auto rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-semibold leading-none text-destructive-foreground">
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                          )}
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/dokumenku">
                          <FileText className="mr-2 h-4 w-4" />
                          Dokumen Saya
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/tamu-saya">
                          <Users className="mr-2 h-4 w-4" />
                          Tamu Saya
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/karier-saya">
                          <TrendingUp className="mr-2 h-4 w-4" />
                          Karier Saya
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/ganti-password">
                          <Settings className="mr-2 h-4 w-4" />
                          Pengaturan
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/">
                          <Home className="mr-2 h-4 w-4" />
                          Beranda
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={logout}
                        className="text-destructive focus:text-destructive"
                      >
                        <LogOut className="mr-2 h-4 w-4" />
                        Keluar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
                    <DialogContent className="max-w-xl">
                      <DialogHeader>
                        <DialogTitle>Profil</DialogTitle>
                        <DialogDescription>Informasi akun dan data kepegawaian dari Master Organik.</DialogDescription>
                      </DialogHeader>
                      <div className="flex items-center gap-4 rounded-lg border p-4">
                        <Avatar className="h-24 w-[72px] shrink-0 rounded-md">
                          {masterProfile?.foto && (
                            <AvatarImage src={masterProfile.foto} alt="" className="object-cover" />
                          )}
                          <AvatarFallback className="rounded-md">
                            <UserRound className="h-7 w-7" />
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-lg font-semibold">
                            {masterProfile?.name || user?.username}
                          </p>
                          <p className="text-sm text-muted-foreground">{user?.role}</p>
                          <p className="text-xs text-muted-foreground">
                            Akun: {user?.username} · Satker: {user?.satker || "—"}
                          </p>
                        </div>
                      </div>
                      {isProfileLoading ? (
                        <p className="text-sm text-muted-foreground">Memuat data Master Organik...</p>
                      ) : isProfileError ? (
                        <p role="alert" className="text-sm text-destructive">
                          Data profil gagal dimuat dari Master Organik.
                        </p>
                      ) : !spreadsheetAvailable ? (
                        <p className="text-sm text-muted-foreground">
                          Sheet Master Organik belum dikonfigurasi untuk satuan kerja akun ini.
                        </p>
                      ) : !masterProfile ? (
                        <p className="text-sm text-muted-foreground">
                          Email akun {user?.username} belum ditemukan pada kolom W Master Organik.
                        </p>
                      ) : (
                        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                          {[
                            ["Email", masterProfile.email],
                            ["NIP BPS", masterProfile.nipBps],
                            ["NIP", masterProfile.nip],
                            ["Jabatan", masterProfile.jabatan],
                            ["Kecamatan", masterProfile.kecamatan],
                            ["Pangkat", masterProfile.pangkat],
                            ["Golongan", masterProfile.golongan],
                            ["Pendidikan", masterProfile.pendidikan],
                            ["No. HP", masterProfile.noHp],
                          ].map(([label, value]) => (
                            <div key={label}>
                              <dt className="text-muted-foreground">{label}</dt>
                              <dd className="font-medium">{value || "—"}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </DialogContent>
                  </Dialog>
                </>
              )}
            </div>
          </header>
          <div className="sticky top-16 z-30 w-full max-w-full overflow-hidden">
            <DashboardAnnouncementBar showAllAnnouncements={location.pathname === "/"} />
          </div>
          <main className="min-w-0 flex-1 overflow-x-hidden p-6 bg-background">{children}</main>
        </div>
      </div>
      {isAuthenticated && <HoloChatWidget />}
    </SidebarProvider>
  );
}
