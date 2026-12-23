import { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Send, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_PROMPTS = [
  'Bagaimana membuat Surat Dinas atau Formulir Permintaan di Sitatan?',
  'Bagaimana mencari dokumen di Bank Dokumen?',
  'Apa saja yang bisa dilakukan di KarierKu?',
  'Bagaimana memeriksa sisa SBML mitra?',
];

function renderAssistantContent(content: string) {
  return content.split(/(\*\*[^*\n]+\*\*)/g).map((part, index) => (
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part
  ));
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
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Halo! Ada pertanyaan?',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (open && !busy) inputRef.current?.focus();
  }, [busy, open]);

  const sendMessage = async (text = input) => {
    const message = text.trim();
    if (!message || busy) return;
    setInput('');
    setBusy(true);
    setMessages((current) => [...current, { role: 'user', content: message }]);

    try {
      const { data, error } = await supabase.functions.invoke('ai-chat', {
        body: {
          message,
          history: messages,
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
    setMessages([
      {
        role: 'assistant',
        content: 'Percakapan telah dibersihkan. Silakan ajukan pertanyaan baru.',
      },
    ]);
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
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/15">
          <Bot className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Si Kaja</p>
          <p className="text-xs opacity-90">Asisten virtual aplikasi Kecap Maja</p>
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
            {message.role === 'assistant' ? renderAssistantContent(message.content) : message.content}
            </div>
          </div>
        ))}
        {messages.length <= 1 && (
          <div className="space-y-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendMessage(prompt)}
                className="block w-full rounded-lg border px-3 py-2 text-left text-xs hover:bg-muted"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
        {busy && <p className="text-xs text-muted-foreground">Asisten sedang mencari jawaban...</p>}
        <div ref={endRef} />
      </div>

      <form
        className="flex gap-2 border-t p-3"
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
    </section>
  );
}
