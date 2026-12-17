import { getAccessToken, readGoogleSheetValues } from '../_shared/portalGoogleSheets.ts';

declare const Deno: {
  env: {
    get(name: string): string | undefined;
  };
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const KNOWLEDGE_SPREADSHEET_ID = '1Boawqtrpt88ABh2V0VpHOH6zsCDcT0RYjj2SUKMqZkU';

interface ChatRequest {
  message?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  username?: string;
  role?: string;
  satker?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function readSheetTitles(accessToken: string): Promise<string[]> {
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${KNOWLEDGE_SPREADSHEET_ID}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) throw new Error(`Google Sheets metadata failed (${response.status}).`);
  const data = await response.json();
  return (data.sheets ?? [])
    .map((sheet: { properties?: { title?: string } }) => sheet.properties?.title)
    .filter((title: unknown): title is string => typeof title === 'string');
}

async function loadKnowledge(accessToken: string | null): Promise<string> {
  let titles: string[] = [];
  try {
    titles = await readPublicSheetTitles();
  } catch {
    titles = await readSheetTitles(accessToken);
  }
  const sections: string[] = [];

  for (const title of titles) {
    try {
      let rows: string[][] = [];
      try {
        rows = await readPublicSheetValues(title);
      } catch {
        if (!accessToken) throw new Error(`Sheet ${title} tidak dapat dibaca.`);
        rows = await readGoogleSheetValues(KNOWLEDGE_SPREADSHEET_ID, title, accessToken);
      }
      if (!rows.length) continue;
      const text = rows
        .slice(0, 500)
        .map((row) => row.join(' | '))
        .filter((row) => row.trim())
        .join('\n');
      if (text) sections.push(`[Sheet: ${title}]\n${text}`);
    } catch (error) {
      console.warn(`Skipping sheet ${title}:`, error);
    }
  }

  return sections.join('\n\n').slice(0, 120000);
}

async function readPublicSheetTitles(): Promise<string[]> {
  const response = await fetch(
    `https://docs.google.com/spreadsheets/d/${KNOWLEDGE_SPREADSHEET_ID}/edit`,
    { headers: { Accept: 'text/html' } },
  );
  if (!response.ok) throw new Error(`Google Sheet page failed (${response.status}).`);
  const html = await response.text();
  const titleMatches = [...html.matchAll(/\{"name":"((?:[^"\\]|\\.)+)"/g)];
  const titles = titleMatches
    .map((match) => match[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))))
    .filter((title, index, all) => title && all.indexOf(title) === index);
  if (titles.length) return titles;
  return ['Sheet1'];
}

async function readPublicSheetValues(title: string): Promise<string[][]> {
  const params = new URLSearchParams({ tqx: 'out:json', headers: '0', tq: 'select *', sheet: title });
  const response = await fetch(
    `https://docs.google.com/spreadsheets/d/${KNOWLEDGE_SPREADSHEET_ID}/gviz/tq?${params.toString()}`,
  );
  if (!response.ok) throw new Error(`Google Sheet read failed (${response.status}).`);
  const text = await response.text();
  const match = text.match(/setResponse\(([\s\S]*)\)\s*;?\s*$/);
  if (!match) throw new Error('Google Sheet response is invalid.');
  const parsed = JSON.parse(match[1]);
  if (parsed.status === 'error') throw new Error('Google Sheet denied public read.');
  const colCount = parsed?.table?.cols?.length ?? 0;
  return (parsed?.table?.rows ?? []).map((row: { c?: Array<{ v?: unknown; f?: unknown } | null> }) =>
    Array.from({ length: colCount }, (_, index) => {
      const cell = row.c?.[index];
      const value = cell?.f ?? cell?.v;
      return value === null || value === undefined ? '' : String(value);
    }),
  );
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  let body: ChatRequest;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Permintaan tidak valid.' }, 400);
  }

  const message = body.message?.trim();
  if (!message) return jsonResponse({ error: 'Pesan wajib diisi.' }, 400);
  if (message.length > 2000) return jsonResponse({ error: 'Pesan terlalu panjang.' }, 400);

  const apiKey = Deno.env.get('OPENROUTER_API_KEY')?.trim();
  if (!apiKey) return jsonResponse({ error: 'OPENROUTER_API_KEY belum dikonfigurasi.' }, 503);

  try {
    let accessToken: string | null = null;
    try {
      accessToken = await getAccessToken();
    } catch (error) {
      console.warn('Google service account fallback tidak tersedia:', error);
    }
    const knowledge = await loadKnowledge(accessToken);

    const messages = [
      {
        role: 'system',
        content:
          'Anda adalah Asisten Kecap Maja, asisten virtual untuk aplikasi Kecap Maja. Jawab hanya dari data/basis pengetahuan yang diberikan. '
          + 'Jika informasi tidak ditemukan, katakan belum ditemukan dan sarankan pengguna memeriksa menu terkait. '
          + 'Jangan menjalankan kode, mengubah file, mengubah database, mengirim pesan, atau mengungkap secret. '
          + 'Gunakan bahasa Indonesia yang ringkas dan profesional.',
      },
      {
        role: 'system',
        content: `Konteks user: ${body.username ?? 'tidak diketahui'}; role: ${body.role ?? 'tidak diketahui'}; satker: ${body.satker ?? 'tidak diketahui'}.`,
      },
      {
        role: 'system',
        content: knowledge
          ? `Basis pengetahuan Google Sheets:\n${knowledge}`
          : 'Tidak ada data basis pengetahuan yang dapat dibaca.',
      },
      ...(body.history ?? [])
        .filter((item) => item && (item.role === 'user' || item.role === 'assistant'))
        .slice(-8)
        .map((item) => ({ role: item.role, content: item.content.slice(0, 2000) })),
      { role: 'user', content: message },
    ];

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://simaaja.id',
        'X-Title': 'Asisten Kecap Maja',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages,
        temperature: 0.2,
        max_tokens: 700,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      const detail = data?.error?.message ?? data?.error?.code ?? 'OpenRouter menolak permintaan.';
      return jsonResponse({ error: String(detail) }, 502);
    }

    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return jsonResponse({ error: 'Model tidak menghasilkan jawaban.' }, 502);
    }
    return jsonResponse({ answer: answer.trim() });
  } catch (error) {
    console.error(error);
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Layanan chatbot gagal dijalankan.',
    }, 500);
  }
});
