import { HoloChatWidget } from '@/components/HoloChatWidget';
import { Navigate, useLocation } from 'react-router-dom';

export default function KajaChat() {
  const { pathname } = useLocation();

  if (pathname === '/kaja-chat') return <Navigate to="/kaja-chat/" replace />;

  return (
    <main className="mx-auto h-[100dvh] w-full max-w-[430px] overflow-hidden bg-background shadow-xl">
      <HoloChatWidget standalone />
    </main>
  );
}
