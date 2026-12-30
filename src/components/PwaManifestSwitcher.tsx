import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const MAIN_APP_TITLE = 'KECAP MAJA - Kerja Efisien, Cepat, Akurat, Profesional - Maju Aman Jeung Amanah';

export function PwaManifestSwitcher() {
  const { pathname } = useLocation();

  useEffect(() => {
    const isKajaChat =
      window.location.hostname === 'kaja-chat.vercel.app' ||
      pathname === '/kaja-chat' ||
      pathname.startsWith('/kaja-chat/');
    const manifest = document.getElementById('app-manifest') as HTMLLinkElement | null;
    const touchIcon = document.getElementById('app-touch-icon') as HTMLLinkElement | null;
    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

    if (manifest) manifest.href = isKajaChat ? '/kaja-chat/manifest.webmanifest' : '/manifest.webmanifest';
    if (touchIcon) touchIcon.href = isKajaChat ? '/icons/kaja-robot.svg' : '/icons/apple-touch-icon.png';
    if (themeColor) themeColor.content = isKajaChat ? '#0b5aa7' : '#6A82A4';
    document.title = isKajaChat ? 'Kaja Chat' : MAIN_APP_TITLE;
  }, [pathname]);

  return null;
}
