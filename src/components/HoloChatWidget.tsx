import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Send, Smile, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterOrganikProfile } from '@/hooks/use-master-organik-profile';
import { KajaStatsChart } from '@/components/KajaStatsChart';
import { isKajaStatsChartPayload } from '@/components/KajaStatsChartTypes';
import type { KajaStatsChartPayload } from '@/components/KajaStatsChartTypes';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  chart?: KajaStatsChartPayload;
  isWelcome?: boolean;
}

type GeminiProviderName =
  | 'gemini'
  | 'gemini2'
  | 'gemini3'
  | 'gemini4'
  | 'gemini5'
  | 'gemini6'
  | 'gemini7'
  | 'gemini8';

interface UpcomingBirthday {
  name: string;
  date: string;
}

interface UpcomingBirthdaysResponse {
  birthdays: UpcomingBirthday[];
  rangeLabel: string;
}

interface PendingChatActivity {
  id: string;
  username: string;
  userMessage: string;
  assistantAnswer: string;
  attempts: number;
  warningShown: boolean;
}

interface PersistedChatState {
  messages: Message[];
  input: string;
  open: boolean;
  geminiProvider?: GeminiProviderName | null;
}

interface KajaPosition {
  x: number;
  y: number;
}

const KAJA_POSITION_STORAGE_KEY = 'simaja_kaja_position';
const KAJA_FAB_SIZE = 60;
const KAJA_EDGE_MARGIN = 20;

function isGeminiProviderName(value: unknown): value is GeminiProviderName {
  return typeof value === 'string'
    && /^gemini(?:[2-8])?$/.test(value);
}

function isPersistedMessage(value: unknown): value is Message {
  return typeof value === 'object'
    && value !== null
    && 'role' in value
    && (value.role === 'user' || value.role === 'assistant')
    && 'content' in value
    && typeof value.content === 'string'
    && (!('chart' in value) || isKajaStatsChartPayload(value.chart))
    && (!('isWelcome' in value) || typeof value.isWelcome === 'boolean');
}

function isPersistedChatState(value: unknown): value is PersistedChatState {
  return typeof value === 'object'
    && value !== null
    && 'messages' in value
    && Array.isArray(value.messages)
    && value.messages.every(isPersistedMessage)
    && 'input' in value
    && typeof value.input === 'string'
    && 'open' in value
    && typeof value.open === 'boolean'
    && (!('geminiProvider' in value)
      || value.geminiProvider === null
      || isGeminiProviderName(value.geminiProvider));
}

function isEmployeeBirthdayQuery(message: string): boolean {
  const asksAboutBirthdays = /\b(?:ulang\s*tahun|ultah)\b/i.test(message);
  const asksWho = /\b(?:siapa|siapakah|pegawai|karyawan)\b/i.test(message);
  const asksUpcoming = /\b(?:akan|terdekat|dekat|bulan ini|minggu ini|hari ini)\b/i.test(message);
  return asksAboutBirthdays && (asksWho || asksUpcoming);
}

function createWelcomeMessage(): Message {
  return { role: 'assistant', content: '', isWelcome: true };
}

function loadKajaPosition(): KajaPosition | null {
  try {
    const saved = localStorage.getItem(KAJA_POSITION_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Partial<KajaPosition>;
    if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return null;
    return {
      x: Math.max(KAJA_EDGE_MARGIN, Math.min(window.innerWidth - KAJA_FAB_SIZE - KAJA_EDGE_MARGIN, parsed.x)),
      y: Math.max(KAJA_EDGE_MARGIN, Math.min(window.innerHeight - KAJA_FAB_SIZE - KAJA_EDGE_MARGIN, parsed.y)),
    };
  } catch {
    return null;
  }
}

function loadPersistedChatState(storageKey: string): {
  state: PersistedChatState;
  error: Error | null;
} {
  const initialState: PersistedChatState = {
    messages: [createWelcomeMessage()],
    input: '',
    open: false,
    geminiProvider: null,
  };

  try {
    const storedState = localStorage.getItem(storageKey);
    if (!storedState) return { state: initialState, error: null };

    const parsed: unknown = JSON.parse(storedState);
    if (!isPersistedChatState(parsed)) {
      throw new Error('Format riwayat chat Kaja tidak valid.');
    }
    return { state: parsed, error: null };
  } catch (error) {
    console.error('[Kaja] Gagal memuat riwayat chat dari browser:', error);
    return {
      state: initialState,
      error: error instanceof Error ? error : new Error('Riwayat chat Kaja tidak dapat dibaca.'),
    };
  }
}

function isUpcomingBirthday(value: unknown): value is UpcomingBirthday {
  return typeof value === 'object'
    && value !== null
    && 'name' in value
    && typeof value.name === 'string'
    && 'date' in value
    && typeof value.date === 'string';
}

function renderAssistantContent(content: string) {
  return content.split(/(\*\*[^*\n]+\*\*|https?:\/\/[^\s<>()]+)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }

    if (/^https?:\/\//i.test(part)) {
      const trailingPunctuation = part.match(/[.,!?;:]+$/)?.[0] ?? '';
      const href = part.slice(0, part.length - trailingPunctuation.length);
      return (
        <span key={index}>
          <a
            href={href}
            className="break-all text-primary underline underline-offset-2"
          >
            {href}
          </a>
          {trailingPunctuation}
        </span>
      );
    }

    return part;
  });
}

async function getChatErrorMessage(error: unknown): Promise<string> {
  if (
    typeof error === 'object'
    && error !== null
    && 'context' in error
    && error.context instanceof Response
  ) {
    const payload: unknown = await error.context.clone().json().catch(() => null);
    if (
      typeof payload === 'object'
      && payload !== null
      && 'error' in payload
      && typeof payload.error === 'string'
    ) {
      return payload.error;
    }
  }
  return error instanceof Error ? error.message : 'Layanan chatbot sedang tidak tersedia.';
}

export function HoloChatWidget({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;
  const { data: masterProfile } = useMasterOrganikProfile();
  const displayName = masterProfile?.name?.trim() || user?.username?.trim() || '';
  const chatStorageKey = `simaja_kaja_chat_${encodeURIComponent(user?.username ?? 'anonymous')}`;
  const [initialChat] = useState(() => loadPersistedChatState(chatStorageKey));
  const [open, setOpen] = useState(standalone || initialChat.state.open);
  const [messages, setMessages] = useState<Message[]>(initialChat.state.messages);
  const [input, setInput] = useState(initialChat.state.input);
  const geminiProviderRef = useRef<GeminiProviderName | null>(initialChat.state.geminiProvider ?? null);
  const [busy, setBusy] = useState(false);
  const [kajaPosition, setKajaPosition] = useState<KajaPosition | null>(() => loadKajaPosition());
  const kajaDragRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const kajaDragMovedRef = useRef(false);
  const kajaWrapperRef = useRef<HTMLDivElement | null>(null);
  const CHAT_WIDTH = 360;
  const CHAT_HEIGHT = 520;
  const CHAT_EDGE_MARGIN = 20;
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const persistenceWarningShownRef = useRef(false);
  const pendingChatActivitiesRef = useRef<PendingChatActivity[]>([]);
  const flushingChatActivitiesRef = useRef(false);
  const chatActivityRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatActivityWarningShownRef = useRef(false);
  const flushChatActivitiesRef = useRef<() => void>(() => undefined);

  const flushPendingChatActivities = async () => {
    if (flushingChatActivitiesRef.current) return;

    flushingChatActivitiesRef.current = true;
    let activeActivity: PendingChatActivity | null = null;
    try {
      while (pendingChatActivitiesRef.current.length > 0) {
        const currentUser = userRef.current;
        const sessionToken = currentUser?.sitatanEdgeSessionToken;
        const username = currentUser?.username.trim();
        if (!sessionToken || !username) break;
        const activityIndex = pendingChatActivitiesRef.current.findIndex(
          (item) => item.username.toLowerCase() === username.toLowerCase(),
        );
        if (activityIndex < 0) break;
        const activity = pendingChatActivitiesRef.current[activityIndex];
        activeActivity = activity;

        const { data, error } = await supabase.functions.invoke<{ recorded?: boolean }>('ai-chat', {
          body: {
            action: 'record-activity',
            activityId: activity.id,
            username: activity.username,
            sessionToken,
            userMessage: activity.userMessage,
            assistantAnswer: activity.assistantAnswer,
          },
        });
        if (error) throw new Error(await getChatErrorMessage(error));
        if (data?.recorded !== true) {
          throw new Error('Layanan belum mengonfirmasi penyimpanan aktivitas Kaja.');
        }
        pendingChatActivitiesRef.current.splice(
          pendingChatActivitiesRef.current.indexOf(activity),
          1,
        );
        activeActivity = null;
      }
      chatActivityWarningShownRef.current = false;
    } catch (error) {
      console.error('[Kaja] Aktivitas chat belum dapat dicatat:', error);
      const activity = activeActivity;
      if (!activity) return;
      activity.attempts += 1;
      if (activity.attempts <= 3) {
        if (chatActivityRetryTimerRef.current === null) {
          const delay = 1000 * (2 ** (activity.attempts - 1));
          chatActivityRetryTimerRef.current = setTimeout(() => {
            chatActivityRetryTimerRef.current = null;
            flushChatActivitiesRef.current();
          }, delay);
        }
      } else if (!activity.warningShown) {
        activity.warningShown = true;
        toast.error('Jawaban Kaja terkirim, tetapi aktivitas belum dapat dicatat. Hubungi Admin jika masalah berlanjut.');
      }
    } finally {
      flushingChatActivitiesRef.current = false;
    }
  };
  flushChatActivitiesRef.current = () => {
    void flushPendingChatActivities();
  };

  const queueChatActivity = (userMessage: string, assistantAnswer: string) => {
    const username = userRef.current?.username.trim();
    if (!username) {
      console.error('[Kaja] Aktivitas chat tidak dapat diantrekan tanpa identitas pengguna.');
      return;
    }

    let id: string;
    try {
      id = crypto.randomUUID();
    } catch (error) {
      console.error('[Kaja] ID aktivitas tidak dapat dibuat:', error);
      toast.error('Jawaban Kaja terkirim, tetapi aktivitas belum dapat dicatat.');
      return;
    }

    pendingChatActivitiesRef.current.push({
      id,
      username,
      userMessage,
      assistantAnswer,
      attempts: 0,
      warningShown: false,
    });

    const currentUser = userRef.current;
    if (
      !currentUser?.sitatanEdgeSessionToken
      && !currentUser?.sitatanEdgeSessionPending
      && !chatActivityWarningShownRef.current
    ) {
      chatActivityWarningShownRef.current = true;
      toast.error('Jawaban Kaja terkirim, tetapi sesi pencatatan belum siap. Coba masuk kembali atau hubungi Admin.');
    }
    flushChatActivitiesRef.current();
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (user?.sitatanEdgeSessionToken) {
      chatActivityWarningShownRef.current = false;
      pendingChatActivitiesRef.current.forEach((activity) => {
        activity.attempts = 0;
        activity.warningShown = false;
      });
      flushChatActivitiesRef.current();
    }
  }, [user?.username, user?.sitatanEdgeSessionToken]);

  useEffect(() => () => {
    if (chatActivityRetryTimerRef.current !== null) {
      clearTimeout(chatActivityRetryTimerRef.current);
    }
  }, []);

  useEffect(() => {
    if (initialChat.error) {
      toast.error('Riwayat chat Kaja tidak dapat dimuat dari browser ini.');
    }
  }, [initialChat.error]);

  useEffect(() => {
    try {
      localStorage.setItem(chatStorageKey, JSON.stringify({
        messages,
        input,
        open: standalone ? initialChat.state.open : open,
        geminiProvider: geminiProviderRef.current,
      }));
      persistenceWarningShownRef.current = false;
    } catch (error) {
      console.error('[Kaja] Gagal menyimpan riwayat chat di browser:', error);
      if (!persistenceWarningShownRef.current) {
        toast.error('Riwayat chat Kaja tidak dapat disimpan di browser ini.');
        persistenceWarningShownRef.current = true;
      }
    }
  }, [chatStorageKey, messages, input, open, standalone, initialChat.state.open]);

  useEffect(() => {
    if (open && !busy) inputRef.current?.focus();
  }, [busy, open]);

  useEffect(() => {
    let dragFrame: number | null = null;
    let pendingPosition: { x: number; y: number } | null = null;

    const handlePointerMove = (event: PointerEvent) => {
      const drag = kajaDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      event.preventDefault();
      kajaDragMovedRef.current = true;
      const wrapper = kajaWrapperRef.current;
      if (!wrapper) return;
      wrapper.classList.add('kaja-dragging');
      const x = Math.max(
        KAJA_EDGE_MARGIN,
        Math.min(window.innerWidth - KAJA_FAB_SIZE - KAJA_EDGE_MARGIN, event.clientX - drag.offsetX),
      );
      const y = Math.max(
        KAJA_EDGE_MARGIN,
        Math.min(window.innerHeight - KAJA_FAB_SIZE - KAJA_EDGE_MARGIN, event.clientY - drag.offsetY),
      );
      pendingPosition = { x, y };
      if (dragFrame !== null) return;
      dragFrame = window.requestAnimationFrame(() => {
        dragFrame = null;
        if (!pendingPosition || !kajaWrapperRef.current) return;
        const wrapperElement = kajaWrapperRef.current;
        wrapperElement.style.setProperty('left', `${pendingPosition.x}px`, 'important');
        wrapperElement.style.setProperty('top', `${pendingPosition.y}px`, 'important');
        wrapperElement.style.setProperty('right', 'auto', 'important');
        wrapperElement.style.setProperty('bottom', 'auto', 'important');
        wrapperElement.style.transform = 'translate3d(0,0,0)';
        pendingPosition = null;
      });
    };

    const finishPointerDrag = (event: PointerEvent) => {
      if (kajaDragRef.current?.pointerId !== event.pointerId) return;
      kajaDragRef.current = null;
      const wrapper = kajaWrapperRef.current;
      if (wrapper) {
        wrapper.classList.remove('kaja-dragging');
        const rect = wrapper.getBoundingClientRect();
        const next = { x: rect.left, y: rect.top };
        setKajaPosition(next);
        localStorage.setItem(KAJA_POSITION_STORAGE_KEY, JSON.stringify(next));
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finishPointerDrag);
    window.addEventListener('pointercancel', finishPointerDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishPointerDrag);
      window.removeEventListener('pointercancel', finishPointerDrag);
    };
  }, []);

  const sendMessage = async (text = input) => {
    const message = text.trim();
    if (!message || busy) return;
    setInput('');
    setBusy(true);
    setMessages((current) => [...current, { role: 'user', content: message }]);

    try {
      if (isEmployeeBirthdayQuery(message)) {
        const sessionToken = user?.sitatanEdgeSessionToken;
        if (!sessionToken) {
          throw new Error('Sesi untuk memeriksa Master Organik belum siap. Keluar lalu masuk kembali untuk memperbaruinya.');
        }

        const { data, error } = await supabase.functions.invoke<UpcomingBirthdaysResponse>('google-sheets', {
          body: {
            operation: 'sitatan-upcoming-birthdays',
            spreadsheetId: '',
            sessionToken,
          },
        });
        if (error) throw new Error(await getChatErrorMessage(error));
        if (
          !data
          || typeof data.rangeLabel !== 'string'
          || !Array.isArray(data.birthdays)
          || !data.birthdays.every(isUpcomingBirthday)
        ) {
          throw new Error('Data ulang tahun dari Master Organik tidak valid.');
        }

        const upcomingBirthdays = data.birthdays.slice(0, 3);
        const answer = upcomingBirthdays.length
          ? `Tiga ulang tahun terdekat di Master Organik Satker Anda dalam 12 bulan ke depan (${data.rangeLabel}):\n${upcomingBirthdays.map((birthday) => `• ${birthday.name}: ${birthday.date}`).join('\n')}`
          : `Tidak ada pegawai di Master Organik Satker Anda yang berulang tahun dalam 12 bulan ke depan (${data.rangeLabel}).`;
        setMessages((current) => [...current, { role: 'assistant', content: answer }]);
        queueChatActivity(message, answer);
        return;
      }

      const { data, error } = await supabase.functions.invoke<{
        answer?: string;
        error?: string;
        chart?: unknown;
        geminiProvider?: string;
      }>('ai-chat', {
        body: {
          message,
          geminiProvider: geminiProviderRef.current,
          history: messages
            .filter((item) => !item.isWelcome)
            .map(({ role, content }) => ({ role, content })),
        },
      });
      if (error) throw new Error(await getChatErrorMessage(error));
      if (!data || typeof data.answer !== 'string') {
        throw new Error(typeof data?.error === 'string' ? data.error : 'Chatbot belum dapat dijalankan.');
      }
      if (data.geminiProvider !== undefined && !isGeminiProviderName(data.geminiProvider)) {
        throw new Error('Penyedia Gemini untuk percakapan ini tidak valid.');
      }
      if (isGeminiProviderName(data.geminiProvider)) {
        geminiProviderRef.current = data.geminiProvider;
      }
      if (data.chart !== undefined && data.chart !== null && !isKajaStatsChartPayload(data.chart)) {
        throw new Error('Data grafik dari Kaja tidak valid.');
      }
      setMessages((current) => [...current, {
        role: 'assistant',
        content: data.answer,
        ...(isKajaStatsChartPayload(data.chart) ? { chart: data.chart } : {}),
      }]);
      queueChatActivity(message, data.answer);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '';
      const displayMessage = errorMessage.includes('Failed to send a request to the Edge Function')
        ? 'Layanan Asisten tidak dapat dihubungi. Coba lagi beberapa saat atau hubungi pengelola aplikasi.'
        : errorMessage.includes('OPENROUTER_API_KEY')
          || errorMessage.toLowerCase().includes('missing authentication header')
          ? 'Autentikasi layanan AI belum benar. Pengelola perlu memeriksa secret OPENROUTER_API_KEY di Supabase Edge Functions.'
        : errorMessage || 'Layanan chatbot sedang tidak tersedia.';
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: displayMessage,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    geminiProviderRef.current = null;
    setMessages([createWelcomeMessage()]);
    setInput('');
  };

  const getChatPanelPosition = (): { left: number; top: number } => {
    const position = kajaPosition
      ?? {
        x: window.innerWidth - KAJA_FAB_SIZE - CHAT_EDGE_MARGIN,
        y: window.innerHeight - KAJA_FAB_SIZE - CHAT_EDGE_MARGIN,
      };
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const iconRight = position.x + KAJA_FAB_SIZE;
    const iconBottom = position.y + KAJA_FAB_SIZE;

    let left = iconRight - CHAT_WIDTH;
    if (left < CHAT_EDGE_MARGIN) left = position.x - CHAT_WIDTH - 12;
    if (left < CHAT_EDGE_MARGIN) left = CHAT_EDGE_MARGIN;
    left = Math.min(left, viewportWidth - CHAT_WIDTH - CHAT_EDGE_MARGIN);

    let top = iconBottom - CHAT_HEIGHT;
    if (top < CHAT_EDGE_MARGIN) top = position.y + KAJA_FAB_SIZE + 12;
    top = Math.min(top, viewportHeight - CHAT_HEIGHT - CHAT_EDGE_MARGIN);
    top = Math.max(CHAT_EDGE_MARGIN, top);

    return { left, top };
  };

  const tooltipOnRight = (kajaPosition?.x ?? window.innerWidth - KAJA_FAB_SIZE - CHAT_EDGE_MARGIN)
    < window.innerWidth / 2;

  if (!open) {
    return (
      <div
        ref={kajaWrapperRef}
        className="group fixed z-[70]"
        style={kajaPosition
          ? { left: kajaPosition.x, top: kajaPosition.y, bottom: 'auto', right: 'auto' }
          : { bottom: 20, right: 20 }}
      >
        <span
          role="tooltip"
          aria-hidden="true"
          className={`pointer-events-none absolute w-max max-w-[calc(100vw-2rem)] scale-95 rounded-[22px] border border-sky-200/80 bg-white px-4 py-3 text-left text-xs text-slate-700 opacity-0 shadow-[0_16px_45px_rgba(14,165,233,0.22)] transition-all duration-200 group-hover:scale-100 group-hover:opacity-100 group-focus-within:scale-100 group-focus-within:opacity-100 ${
            tooltipOnRight
              ? 'left-full top-1/2 ml-3 -translate-y-1/2 group-hover:translate-y-[-50%] group-focus-within:translate-y-[-50%]'
              : 'bottom-full right-2 mb-3 -translate-y-1 group-hover:translate-y-0 group-focus-within:translate-y-0'
          }`}
        >
          <span className="block font-semibold text-slate-900">Si Kaja (Asisten Kecap Maja)</span>
          <span className="mt-0.5 block text-sky-700">Klik untuk chat</span>
          <span
            className={`absolute h-3 w-3 rotate-45 border-sky-200/80 bg-white ${
              tooltipOnRight
                ? '-left-1.5 top-1/2 -translate-y-1/2 border-b border-l'
                : '-bottom-1.5 right-5 border-b border-r'
            }`}
          />
        </span>
        <Button
          type="button"
          size="icon"
          className="kaja-fab kaja-fab-draggable relative h-[60px] w-[60px] touch-none select-none cursor-grab rounded-full bg-transparent p-0 text-primary-foreground"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            kajaDragMovedRef.current = false;
            const rect = event.currentTarget.getBoundingClientRect();
            kajaDragRef.current = {
              pointerId: event.pointerId,
              offsetX: event.clientX - rect.left,
              offsetY: event.clientY - rect.top,
            };
          }}
          onClick={(event) => {
            if (kajaDragMovedRef.current) {
              event.preventDefault();
              kajaDragMovedRef.current = false;
              return;
            }
            setOpen(true);
          }}
          aria-label="Si Kaja (Asisten Kecap Maja). Klik untuk chat"
        >
          <span className="kaja-orbit absolute inset-[-7px] rounded-full" aria-hidden="true" />
          <img
            src="/icons/kaja-robot.svg"
            alt=""
            className="kaja-avatar relative h-full w-full object-contain"
          />
          <span aria-hidden="true" className="absolute right-1 top-1 flex h-3.5 w-3.5">
            <span className="kaja-presence-ripple absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
            <span className="kaja-presence-dot relative m-auto inline-flex h-3 w-3 rounded-full border-2 border-primary" />
          </span>
        </Button>
      </div>
    );
  }

  return (
    <section
      className={standalone
        ? 'flex h-[100dvh] w-full flex-col overflow-hidden bg-card'
        : 'fixed z-[70] flex h-[520px] max-h-[calc(100vh-40px)] w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl'}
      style={standalone ? undefined : getChatPanelPosition()}
      aria-label="Chat Si Kaja"
    >
      <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-sky-50/95">
          <img
            src="/icons/kaja-robot.svg"
            alt="Si Kaja"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{standalone ? 'Kaja Chat' : 'Si Kaja'}</p>
          <p className="text-xs opacity-90">Asisten virtual Kecap Maja</p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={reset} disabled={busy} aria-label="Reset percakapan">
          <RotateCcw className="h-4 w-4" />
        </Button>
        {!standalone && (
          <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Tutup chat">
            <X className="h-5 w-5" />
          </Button>
        )}
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`${message.chart ? 'w-[96%]' : 'max-w-[88%]'} whitespace-pre-wrap rounded-2xl px-3 py-2 ${message.role === 'user' ? 'text-sm bg-primary text-primary-foreground' : index === 0 ? 'text-xs border bg-muted/40' : 'text-sm border bg-muted/40'}`}>
            {message.isWelcome ? (
              <span className="inline-flex items-center gap-1">
                Halo{displayName ? ` ${displayName},` : ''} Punya pertanyaan atau butuh bantuan? Kaja siap membantu melalui chat ini.
                <Smile className="h-4 w-4 shrink-0" aria-hidden="true" />
              </span>
            ) : message.role === 'assistant' ? (
              <>
                {renderAssistantContent(message.content)}
                {message.chart && <KajaStatsChart chart={message.chart} />}
              </>
            ) : message.content}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-muted-foreground">Kaja sedang mencari jawaban...</p>}
        <div ref={endRef} />
      </div>

      <div className="border-t px-3 pt-2">
        <form
          className="flex gap-2 pb-3"
          onSubmit={(event) => {
            event.preventDefault();
            void sendMessage();
          }}
        >
          <Input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ketik pertanyaan Anda..."
            disabled={busy}
          />
          <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Kirim pesan">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </section>
  );
}
