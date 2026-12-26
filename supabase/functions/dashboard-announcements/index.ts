const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const allowedIcons = new Set([
  "info",
  "megaphone",
  "bell",
  "alert",
  "calendar",
  "sparkles",
  "check",
]);

const allowedColorSchemes = new Set(["theme", "yellow", "red"]);
const allowedActivationModes = new Set(["manual", "monthly_day", "date_range"]);

type AnnouncementColorScheme = "theme" | "yellow" | "red";
type AnnouncementActivationMode = "manual" | "monthly_day" | "date_range";

interface Announcement {
  id: string;
  message: string;
  icon_key: string;
  is_active: boolean;
  sort_order: number;
  activation_mode: AnnouncementActivationMode;
  activation_day_of_month: number | null;
  activation_start_date: string | null;
  activation_end_date: string | null;
  created_at: string;
  updated_at: string;
}

interface AnnouncementSettings {
  color_scheme: AnnouncementColorScheme;
}

interface AnnouncementRequest {
  action?: string;
  sessionToken?: string;
  settings?: {
    color_scheme?: string;
  };
  announcement?: {
    id?: string;
    message?: string;
    icon_key?: string;
    is_active?: boolean;
    sort_order?: number;
    activation_mode?: string;
    activation_day_of_month?: number | null;
    activation_start_date?: string | null;
    activation_end_date?: string | null;
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function verifyAdminSession(token: string): Promise<boolean> {
  try {
    const [encodedPayload, encodedSignature, extra] = token.split(".");
    if (!encodedPayload || !encodedSignature || extra) return false;

    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
    if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is unavailable.");

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(encodedSignature),
      new TextEncoder().encode(encodedPayload),
    );
    if (!valid) return false;

    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedPayload)));
    return (
      (payload?.purpose === undefined || payload.purpose === "sitatan")
      && typeof payload?.expiresAt === "number"
      && payload.expiresAt > Date.now()
      && typeof payload?.username === "string"
      && payload.username.trim().length > 0
      && typeof payload?.satker === "string"
      && payload.satker.trim().length > 0
      && payload?.role === "Administrator"
    );
  } catch (error) {
    console.warn("[dashboard-announcements] Session validation failed:", error);
    return false;
  }
}

async function restRequest(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase configuration is unavailable.");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", serviceRoleKey);
  headers.set("Authorization", `Bearer ${serviceRoleKey}`);
  headers.set("Content-Type", "application/json");

  return fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers,
  });
}

async function readAnnouncements(): Promise<Announcement[]> {
  const response = await restRequest(
    "dashboard_announcements?select=id,message,icon_key,is_active,sort_order,activation_mode,activation_day_of_month,activation_start_date,activation_end_date,created_at,updated_at&order=sort_order.asc,created_at.asc",
  );
  if (!response.ok) {
    throw new Error(`Failed to load announcements (${response.status}).`);
  }
  return await response.json() as Announcement[];
}

async function readSettings(): Promise<AnnouncementSettings> {
  const response = await restRequest(
    "dashboard_announcement_settings?id=eq.global&select=color_scheme",
  );
  if (!response.ok) {
    throw new Error(`Failed to load announcement settings (${response.status}).`);
  }

  const rows = await response.json() as AnnouncementSettings[];
  const settings = rows[0];
  if (!settings || !allowedColorSchemes.has(settings.color_scheme)) {
    throw new Error("Announcement color settings are missing or invalid.");
  }
  return settings;
}

async function saveSettings(
  input: AnnouncementRequest["settings"],
): Promise<AnnouncementSettings> {
  const colorScheme = input?.color_scheme;
  if (typeof colorScheme !== "string" || !allowedColorSchemes.has(colorScheme)) {
    throw new Error("Warna running text tidak valid.");
  }

  const response = await restRequest(
    "dashboard_announcement_settings?id=eq.global",
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ color_scheme: colorScheme }),
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to save announcement settings (${response.status}).`);
  }

  const rows = await response.json() as AnnouncementSettings[];
  if (!rows[0]) throw new Error("Announcement settings were not saved.");
  return rows[0];
}

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isAnnouncementActivationMode(value: string): value is AnnouncementActivationMode {
  return allowedActivationModes.has(value);
}

function validateAnnouncement(input: AnnouncementRequest["announcement"]): {
  message: string;
  icon_key: string;
  is_active: boolean;
  sort_order: number;
  activation_mode: AnnouncementActivationMode;
  activation_day_of_month: number | null;
  activation_start_date: string | null;
  activation_end_date: string | null;
} {
  const message = typeof input?.message === "string" ? input.message.trim() : "";
  const iconKey = typeof input?.icon_key === "string" ? input.icon_key : "";
  const isActive = input?.is_active === true;
  const sortOrder = typeof input?.sort_order === "number"
    && Number.isFinite(input.sort_order)
    ? Math.max(0, Math.floor(input.sort_order))
    : 0;
  const activationMode = input?.activation_mode ?? "manual";

  if (!message || message.length > 500) {
    throw new Error("Pengumuman harus diisi dan maksimal 500 karakter.");
  }
  if (!allowedIcons.has(iconKey)) {
    throw new Error("Icon pengumuman tidak valid.");
  }
  if (!isAnnouncementActivationMode(activationMode)) {
    throw new Error("Mode aktivasi pengumuman tidak valid.");
  }

  let activationDay: number | null = null;
  let activationStartDate: string | null = null;
  let activationEndDate: string | null = null;
  if (activationMode === "monthly_day") {
    const day = input?.activation_day_of_month;
    if (typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > 31) {
      throw new Error("Tanggal berulang harus diisi antara 1 dan 31.");
    }
    activationDay = day;
  } else if (activationMode === "date_range") {
    const startDate = input?.activation_start_date;
    const endDate = input?.activation_end_date;
    if (!isCalendarDate(startDate) || !isCalendarDate(endDate) || startDate > endDate) {
      throw new Error("Rentang tanggal tidak valid.");
    }
    activationStartDate = startDate;
    activationEndDate = endDate;
  }

  return {
    message,
    icon_key: iconKey,
    is_active: activationMode === "manual" ? isActive : true,
    sort_order: sortOrder,
    activation_mode: activationMode,
    activation_day_of_month: activationDay,
    activation_start_date: activationStartDate,
    activation_end_date: activationEndDate,
  };
}

async function saveAnnouncement(
  input: AnnouncementRequest["announcement"],
): Promise<Announcement> {
  const values = validateAnnouncement(input);
  const id = typeof input?.id === "string" ? input.id.trim() : "";
  const response = id
    ? await restRequest(
      `dashboard_announcements?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(values),
      },
    )
    : await restRequest("dashboard_announcements", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(values),
    });

  if (!response.ok) {
    throw new Error(`Failed to save announcement (${response.status}).`);
  }
  const rows = await response.json() as Announcement[];
  if (!rows[0]) throw new Error("Announcement was not saved.");
  return rows[0];
}

async function deleteAnnouncement(id: string): Promise<void> {
  const normalizedId = id.trim();
  if (!normalizedId) throw new Error("Announcement ID is required.");
  const response = await restRequest(
    `dashboard_announcements?id=eq.${encodeURIComponent(normalizedId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    throw new Error(`Failed to delete announcement (${response.status}).`);
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const body = await request.json() as AnnouncementRequest;
    if (body.action === "list") {
      const [announcements, settings] = await Promise.all([
        readAnnouncements(),
        readSettings(),
      ]);
      return jsonResponse({ announcements, settings });
    }

    if (body.action !== "save" && body.action !== "delete" && body.action !== "save_settings") {
      return jsonResponse({ error: "Action not allowed." }, 400);
    }
    if (!body.sessionToken || !await verifyAdminSession(body.sessionToken)) {
      return jsonResponse({ error: "Administrator session is required." }, 403);
    }

    if (body.action === "save") {
      return jsonResponse({ announcement: await saveAnnouncement(body.announcement) });
    }

    if (body.action === "save_settings") {
      return jsonResponse({ settings: await saveSettings(body.settings) });
    }

    const id = typeof body.announcement?.id === "string"
      ? body.announcement.id
      : "";
    await deleteAnnouncement(id);
    return jsonResponse({ deleted: true });
  } catch (error) {
    console.error("[dashboard-announcements] Request failed:", error);
    return jsonResponse({
      error: error instanceof Error ? error.message : "Request failed.",
    }, 500);
  }
});
