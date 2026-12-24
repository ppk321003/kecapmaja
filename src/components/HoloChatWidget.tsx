import { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Send, Smile, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useMasterOrganikProfile } from '@/hooks/use-master-organik-profile';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  isWelcome?: boolean;
}

interface UpcomingBirthday {
  name: string;
  date: string;
}

interface UpcomingBirthdaysResponse {
  birthdays: UpcomingBirthday[];
  rangeLabel: string;
}

interface PersistedChatState {
  messages: Message[];
  input: string;
  open: boolean;
}

function isPersistedMessage(value: unknown): value is Message {
  return typeof value === 'object'
    && value !== null
    && 'role' in value
    && (value.role === 'user' || value.role === 'assistant')
    && 'content' in value
    && typeof value.content === 'string'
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
    && typeof value.open === 'boolean';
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

function loadPersistedChatState(storageKey: string): {
  state: PersistedChatState;
  error: Error | null;
} {
  const initialState: PersistedChatState = {
    messages: [createWelcomeMessage()],
    input: '',
    open: false,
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

export function HoloChatWidget() {
  const { user } = useAuth();
  const { data: masterProfile } = useMasterOrganikProfile();
  const displayName = masterProfile?.name?.trim() || user?.username?.trim() || '';
  const chatStorageKey = `simaja_kaja_chat_${encodeURIComponent(user?.username ?? 'anonymous')}`;
  const [initialChat] = useState(() => loadPersistedChatState(chatStorageKey));
  const [open, setOpen] = useState(initialChat.state.open);
  const [messages, setMessages] = useState<Message[]>(initialChat.state.messages);
  const [input, setInput] = useState(initialChat.state.input);
  const [busy, setBusy] = useState(false);
  const [allowKiloForNonSensitive, setAllowKiloForNonSensitive] = useState(false);
  const [allowAnyApiForNonSensitive, setAllowAnyApiForNonSensitive] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const persistenceWarningShownRef = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (initialChat.error) {
      toast.error('Riwayat chat Kaja tidak dapat dimuat dari browser ini.');
    }
  }, [initialChat.error]);

  useEffect(() => {
    try {
      localStorage.setItem(chatStorageKey, JSON.stringify({ messages, input, open }));
      persistenceWarningShownRef.current = false;
    } catch (error) {
      console.error('[Kaja] Gagal menyimpan riwayat chat di browser:', error);
      if (!persistenceWarningShownRef.current) {
        toast.error('Riwayat chat Kaja tidak dapat disimpan di browser ini.');
        persistenceWarningShownRef.current = true;
      }
    }
  }, [chatStorageKey, messages, input, open]);

  useEffect(() => {
    if (open && !busy) inputRef.current?.focus();
  }, [busy, open]);

  const sendMessage = async (text = input) => {
    const message = text.trim();
    if (!message || busy) return;
    const allowKiloForThisMessage = allowKiloForNonSensitive;
    const allowAnyApiForThisMessage = allowAnyApiForNonSensitive;
    setAllowKiloForNonSensitive(false);
    setAllowAnyApiForNonSensitive(false);
    setInput('');
    setBusy(true);
    setMessages((current) => [...current, { role: 'user', content: message }]);

    try {
      if (isEmployeeBirthdayQuery(message)) {
        const sessionToken = user?.sitatanEdgeSessionToken;
        if (!sessionToken) {
          throw new Error('Sesi untuk memeriksa Master Organik belum siap. Keluar lalu masuk kembali untuk memperbaruinya.');
        }

        const { error: activityError } = await supabase.functions.invoke('ai-chat', {
          body: { action: 'record-activity', sessionToken },
        });
        if (activityError) {
          console.warn('[Kaja] Aktivitas chat tidak dapat dicatat:', activityError);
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
        return;
      }

      const { data, error } = await supabase.functions.invoke('ai-chat', {
        body: {
          message,
          sessionToken: user?.sitatanEdgeSessionToken,
          history: messages.filter((item) => !item.isWelcome),
          allowKiloForNonSensitive: allowKiloForThisMessage,
          allowAnyApiForNonSensitive: allowAnyApiForThisMessage,
        },
      });
      if (error) throw new Error(await getChatErrorMessage(error));
      if (!data || typeof data.answer !== 'string') {
        throw new Error(typeof data?.error === 'string' ? data.error : 'Chatbot belum dapat dijalankan.');
      }
      setMessages((current) => [...current, { role: 'assistant', content: data.answer }]);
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
    setMessages([createWelcomeMessage()]);
    setInput('');
    setAllowKiloForNonSensitive(false);
    setAllowAnyApiForNonSensitive(false);
  };

  if (!open) {
    return (
      <div className="fixed bottom-5 right-5 z-[70]">
        <Button
          type="button"
          size="icon"
          className="h-12 w-12 rounded-full shadow-xl"
          onClick={() => setOpen(true)}
          aria-label="Buka Si Kaja"
        >
          <Bot className="h-6 w-6" />
        </Button>
      </div>
    );
  }

  return (
    <section
      className="fixed bottom-5 right-5 z-[70] flex h-[520px] max-h-[calc(100vh-40px)] w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl"
      aria-label="Chat Si Kaja"
    >
      <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-primary-foreground/15">
          <img
            src="/icons/icon-192.png"
            alt=""
            className="h-full w-full scale-[1.9] translate-y-[5px] object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Si Kaja</p>
          <p className="text-xs opacity-90">Asisten virtual Kecap Maja</p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={reset} disabled={busy} aria-label="Reset percakapan">
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Tutup chat">
          <X className="h-5 w-5" />
        </Button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 ${message.role === 'user' ? 'text-sm bg-primary text-primary-foreground' : index === 0 ? 'text-xs border bg-muted/40' : 'text-sm border bg-muted/40'}`}>
            {message.isWelcome ? (
              <span className="inline-flex items-center gap-1">
                Halo{displayName ? ` ${displayName},` : ''} Punya pertanyaan atau butuh bantuan? Kaja siap membantu melalui chat ini.
                <Smile className="h-4 w-4 shrink-0" aria-hidden="true" />
              </span>
            ) : message.role === 'assistant' ? renderAssistantContent(message.content) : message.content}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-muted-foreground">Asisten sedang mencari jawaban...</p>}
        <div ref={endRef} />
      </div>

      <div className="border-t px-3 pt-2">
        <div className="mb-2 space-y-1">
          <div className="flex items-start gap-2">
            <Checkbox
              id="kaja-kilo-pilot-consent"
              checked={allowKiloForNonSensitive}
              onCheckedChange={(checked) => setAllowKiloForNonSensitive(checked === true)}
              disabled={busy}
              className="mt-0.5"
            />
            <label htmlFor="kaja-kilo-pilot-consent" className="cursor-pointer text-xs leading-4">
              Saya setuju mengirim pesan ini ke Kilo AI terlebih dahulu dan memastikan isinya tidak memuat data pribadi atau rahasia.
            </label>
          </div>
          <p className="pl-6 text-[11px] leading-4 text-muted-foreground">
            Kilo hanya menerima pesan ini, tanpa riwayat atau basis pengetahuan Kaja. Provider dapat mencatat atau memakai prompt untuk peningkatan; kuota gratis berbagi IP dan bisa habis. Jika gagal, Kaja beralih ke provider cadangan tanpa mencoba ulang Kilo.{' '}
            <a href="https://kilo.ai/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Ketentuan Kilo
            </a>
          </p>
        </div>
        <div className="mb-2 space-y-1">
          <div className="flex items-start gap-2">
            <Checkbox
              id="kaja-anyapi-pilot-consent"
              checked={allowAnyApiForNonSensitive}
              onCheckedChange={(checked) => setAllowAnyApiForNonSensitive(checked === true)}
              disabled={busy}
              className="mt-0.5"
            />
            <label htmlFor="kaja-anyapi-pilot-consent" className="cursor-pointer text-xs leading-4">
              Saya setuju mengirim pesan ini ke AnyAPI (Nemotron) dan memastikan isinya tidak memuat data pribadi atau rahasia.
            </label>
          </div>
          <p className="pl-6 text-[11px] leading-4 text-muted-foreground">
            AnyAPI hanya menerima pesan terbaru, tanpa riwayat atau basis pengetahuan Kaja. Pesan diteruskan ke provider model yang kebijakan retensi/pelatihannya dapat berbeda; kuota gratis dipakai bersama dan tidak memiliki SLA. Jika gagal, Kaja beralih ke provider cadangan.{' '}
            <a href="https://anyapi.ai/terms-of-service" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Ketentuan AnyAPI
            </a>
            {' · '}
            <a href="https://anyapi.ai/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Privasi AnyAPI
            </a>
          </p>
        </div>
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
            maxLength={2000}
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
