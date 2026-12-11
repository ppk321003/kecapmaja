import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function GantiPassword() {
  const { user, changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi password baru belum sama");
      return;
    }
    if (newPassword === currentPassword) {
      toast.error("Password baru harus berbeda dari password lama");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      if (result === "invalid-current-password") {
        toast.error("Password lama tidak sesuai");
        return;
      }

      toast.success("Password berhasil diperbarui");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      console.error("[GantiPassword] Gagal memperbarui password:", error);
      toast.error("Password gagal diperbarui. Silakan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:p-6 lg:p-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-6 py-8 text-white shadow-xl sm:px-10 sm:py-10">
        <div className="pointer-events-none absolute -right-14 -top-20 h-64 w-64 rounded-full bg-blue-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-56 w-56 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide text-blue-100">
              <ShieldCheck className="h-4 w-4" />
              KEAMANAN AKUN
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Ganti Password</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100/85 sm:text-base">
              Perbarui password akun Anda dengan aman. Password lama akan diminta untuk memastikan perubahan dilakukan oleh Anda.
            </p>
          </div>
          <div className="flex h-20 w-20 shrink-0 items-center justify-center self-start rounded-2xl border border-white/15 bg-white/10 shadow-inner sm:h-24 sm:w-24 sm:self-center">
            <KeyRound className="h-10 w-10 text-blue-100 sm:h-12 sm:w-12" strokeWidth={1.5} />
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(250px,0.8fr)]">
        <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm">
          <CardHeader className="border-b bg-muted/20 px-6 py-5 sm:px-8">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-primary/10 p-2.5 text-primary">
                <LockKeyhole className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <CardTitle className="text-xl">Ubah password akun</CardTitle>
                <CardDescription>
                  Akun yang akan diperbarui: <span className="font-semibold text-foreground">{user?.username}</span>
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-6 py-6 sm:px-8 sm:py-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="current-password">Password lama</Label>
                <div className="relative">
                  <Input
                    id="current-password"
                    type={showPasswords ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    placeholder="Masukkan password yang digunakan saat ini"
                    required
                    disabled={isSubmitting}
                    className="h-11 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((visible) => !visible)}
                    aria-label={showPasswords ? "Sembunyikan password" : "Tampilkan password"}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="new-password">Password baru</Label>
                  <Input
                    id="new-password"
                    type={showPasswords ? "text" : "password"}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="Masukkan password baru"
                    required
                    disabled={isSubmitting}
                    className="h-11"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Ulangi password baru</Label>
                  <Input
                    id="confirm-password"
                    type={showPasswords ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Ketik ulang password baru"
                    required
                    disabled={isSubmitting}
                    aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
                    className="h-11"
                  />
                  {confirmPassword.length > 0 && (
                    <p className={`flex items-center gap-1.5 text-xs ${passwordsMatch ? "text-emerald-600" : "text-destructive"}`}>
                      {passwordsMatch ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                      {passwordsMatch ? "Password sudah cocok" : "Password belum cocok"}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-5 text-muted-foreground">
                  Pastikan password baru diingat dan tidak dibagikan kepada orang lain.
                </p>
                <Button
                  type="submit"
                  disabled={isSubmitting || !currentPassword || !newPassword || !confirmPassword || !passwordsMatch}
                  className="h-11 shrink-0 px-5"
                >
                  {isSubmitting ? "Menyimpan..." : "Simpan password"}
                  {!isSubmitting && <KeyRound className="h-4 w-4" />}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <aside className="space-y-4">
          <Card className="rounded-2xl border-emerald-200/70 bg-emerald-50/60 shadow-sm dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <CardContent className="flex gap-3 p-5">
              <div className="rounded-full bg-emerald-100 p-2 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-emerald-950 dark:text-emerald-100">Perubahan untuk akun sendiri</h2>
                <p className="mt-1 text-sm leading-5 text-emerald-900/75 dark:text-emerald-200/75">
                  Form ini hanya memperbarui password akun yang sedang Anda gunakan.
                </p>
              </div>
            </CardContent>
          </Card>
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold">Langkah penggantian</h2>
            <ol className="mt-4 space-y-4">
              {[
                "Masukkan password lama untuk verifikasi.",
                "Buat password baru, lalu ketik ulang.",
                "Simpan setelah kedua password baru cocok.",
              ].map((step, index) => (
                <li key={step} className="flex gap-3 text-sm text-muted-foreground">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 leading-5">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
