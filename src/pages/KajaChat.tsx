import { HoloChatWidget } from '@/components/HoloChatWidget';
import { Navigate, useLocation } from 'react-router-dom';

export default function KajaChat() {
  const { pathname } = useLocation();

  if (pathname === '/kaja-chat') return <Navigate to="/kaja-chat/" replace />;

  return (
    <main className="min-h-[100dvh] bg-background">
      <HoloChatWidget standalone />
    </main>
  );
}
