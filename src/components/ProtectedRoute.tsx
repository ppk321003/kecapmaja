import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const isPml = String(user?.role || '').toLowerCase().startsWith('pml ');
  const pmlAllowedPaths = [
    '/monitoringlapangandash',
    '/sensus-ekonomi-2026/monitoring-lapangan-dash',
    '/sensus-ekonomi-2026/verifikasi-akhir',
    '/sensus-ekonomi-2026/outlier',
    '/sensus-ekonomi-2026/cek-infrastruktur',
    '/bank-dokumen',
    '/kaja-chat',
    '/kaja-chat/',
  ];

  if (!isAuthenticated) {
    const isKajaChatPath =
      location.pathname === '/kaja-chat' || location.pathname.startsWith('/kaja-chat/');
    const loginPath = isKajaChatPath ? '/kaja-chat/login' : '/login';
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (isPml && !pmlAllowedPaths.includes(location.pathname)) {
    return <Navigate to="/sensus-ekonomi-2026/verifikasi-akhir" replace />;
  }

  return <>{children}</>;
}
