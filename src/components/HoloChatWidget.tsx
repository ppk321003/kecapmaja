import { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Send, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_PROMPTS = [
  'Bagaimana cara mengetahui angka kredit Anda?',
  'Bagaimana cara membuat SPK dan BAST?',
  'Bagaimana cara membuat e-Dokumen?',
];

export function HoloChatWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Halo! Saya Asisten Kecap Maja. Saya siap membantu Anda menggunakan aplikasi, mencari panduan, dan menemukan informasi yang tersedia. Apa yang ingin Anda cari?',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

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
          username: user?.username,
          role: user?.role,
          satker: user?.satker,
        },
      });
      if (error) throw error;
      if (!data || typeof data.answer !== 'string') {
        throw new Error(typeof data?.error === 'string' ? data.error : 'Chatbot belum dapat dijalankan.');
      }
      setMessages((current) => [...current, { role: 'assistant', content: data.answer }]);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '';
      const displayMessage = errorMessage.includes('Failed to send a request to the Edge Function')
        ? 'Fitur ini masih dalam pengembangan. Silakan coba kembali setelah layanan aktif.'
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
      <div className="fixed bottom-5 right-5 z-[70] flex items-end gap-3">
        <div className="hidden rounded-lg border bg-card px-3 py-2 text-xs shadow-lg sm:block">
          <span className="block font-semibold text-foreground">Asisten Kecap Maja</span>
          <span className="text-muted-foreground">Klik untuk chat</span>
        </div>
        <Button
          type="button"
          size="icon"
          className="h-12 w-12 rounded-full shadow-xl"
          onClick={() => setOpen(true)}
          aria-label="Buka Asisten Kecap Maja"
        >
          <Bot className="h-6 w-6" />
        </Button>
      </div>
    );
  }

  return (
    <section
      className="fixed bottom-5 right-5 z-[70] flex h-[520px] max-h-[calc(100vh-40px)] w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl"
      aria-label="Chat Asisten Kecap Maja"
    >
      <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/15">
          <Bot className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Asisten Kecap Maja</p>
          <p className="text-xs opacity-90">Asisten virtual aplikasi Kecap Maja</p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={reset} aria-label="Reset percakapan">
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Tutup chat">
          <X className="h-5 w-5" />
        </Button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${message.role === 'user' ? 'bg-primary text-primary-foreground' : 'border bg-muted/40'}`}>
              {message.content}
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
