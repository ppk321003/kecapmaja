import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import simajaLogo from '@/assets/simaja-logo.png';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const success = await login(username, password);
    
    if (success) {
      toast({
        title: "Login berhasil",
        description: "Selamat datang di aplikasi KECAP MAJA"
      });
      const from = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
      const defaultPath = window.location.hostname === 'kaja-chat.vercel.app' ? '/kaja-chat/' : '/';
      navigate(from?.pathname ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : defaultPath);
    } else {
      toast({
        title: "Login gagal",
        description: "Username atau password salah",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary to-accent p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4 py-0 mx-0 px-0 my-0">
          <div className="flex justify-center my-0 py-[30px] mx-[36px]">
            <img src={simajaLogo} alt="SIMAJA Logo" className="w-full max-w-md h-auto" />
          </div>
          
          <CardDescription className="text-center text-base text-stone-900">
            Masukkan username dan password Anda
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input 
                id="username" 
                type="text" 
                value={username} 
                onChange={e => setUsername(e.target.value)} 
                required 
                disabled={isLoading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password" 
                type="password" 
                value={password} 
                onChange={e => setPassword(e.target.value)} 
                required 
                disabled={isLoading}
              />
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memverifikasi...
                </>
              ) : (
                'Login'
              )}
            </Button>
          </form>
          <div className="mt-6 space-y-2 border-t pt-4 text-center">
            <p className="text-sm text-muted-foreground">
              Mitra dapat memeriksa status penugasan dan rekapitulasi sementara honor melalui Portal Mitra Statistik tanpa perlu login.
            </p>
            <Link
              to="/portal-mitra"
              className="inline-flex min-h-11 items-center justify-center font-medium text-primary underline-offset-4 hover:underline"
            >
              Buka Portal Mitra Statistik
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
