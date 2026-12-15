const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "X-File-Name",
};

interface BankDokumenRequest {
  action: string;
  username?: string;
  password?: string;
  sessionToken?: string;
  uploadSessionId?: string;
  offset?: number;
  chunkBase64?: string;
  driveFileId?: string;
  documentId?: string;
  originalFileName?: string;
  fileSize?: number;
  title?: string;
  documentType?: string;
  spm?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

const PUBLIC_ACTIONS = new Set([
  "login",
  "logout",
  "list",
  "initUpload",
  "uploadChunk",
  "uploadStatus",
  "finalizeUpload",
  "editMetadata",
  "softDelete",
  "restore",
  "authorizePreview",
]);

class BankDokumenError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "BankDokumenError";
    this.status = status;
  }
}

function statusForCode(code: string): number {
  if (code === "UNAUTHORIZED" || code === "INVALID_CREDENTIALS" || code === "SESSION_EXPIRED") return 401;
  if (code === "FORBIDDEN") return 403;
  if (code === "NOT_FOUND") return 404;
  if (
    code === "INVALID_INPUT"
    || code === "INVALID_REQUEST"
    || code === "INVALID_ACTION"
    || code === "INVALID_HEADERS"
    || code === "INVALID_STATE"
    || code === "UNSUPPORTED_FILE"
    || code === "FILE_TOO_LARGE"
    || code === "UPLOAD_MISMATCH"
  ) return 400;
  if (code === "LOGIN_RATE_LIMITED") return 429;
  if (code === "UPLOAD_SESSION_EXPIRED") return 410;
  if (code === "SERVER_NOT_CONFIGURED" || code === "SHEET_NOT_FOUND") return 503;
  return 500;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

async function callAppsScript(payload: object): Promise<Record<string, unknown>> {
  const webAppUrl = Deno.env.get("BANK_DOKUMEN_APPS_SCRIPT_URL");
  const bridgeSecret = Deno.env.get("BANK_DOKUMEN_BRIDGE_SECRET");
  if (!webAppUrl || !bridgeSecret) {
    throw new BankDokumenError("Layanan Bank Dokumen belum dikonfigurasi.", 503);
  }

  const response = await fetch(webAppUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, bridgeSecret }),
    redirect: "follow",
  });
  if (!response.ok) {
    console.error(`[Bank Dokumen] Apps Script returned HTTP ${response.status}`);
    throw new BankDokumenError("Tidak dapat menghubungi layanan Google Apps Script.", 502);
  }

  let result: Record<string, unknown>;
  try {
    result = await response.json();
  } catch {
    throw new BankDokumenError("Respons Apps Script tidak dapat dibaca.", 502);
  }
  if (result.ok !== true) {
    const code = typeof result.code === "string" ? result.code : "INTERNAL_ERROR";
    const message = typeof result.error === "string" ? result.error : "Permintaan dokumen gagal.";
    throw new BankDokumenError(message, statusForCode(code));
  }
  return result;
}

async function handleDownload(request: BankDokumenRequest): Promise<Response> {
  if (!request.sessionToken || !request.documentId) {
    throw new BankDokumenError("Sesi dan ID dokumen wajib tersedia.", 400);
  }

  const authorization = await callAppsScript({
    action: "authorizeDownload",
    sessionToken: request.sessionToken,
    documentId: request.documentId,
  });
  const fileId = String(authorization.driveFileId || "");
  const accessToken = String(authorization.accessToken || "");
  if (!fileId || !accessToken) {
    throw new BankDokumenError("Google Drive tidak mengembalikan informasi unduhan.", 502);
  }

  const driveResponse = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!driveResponse.ok || !driveResponse.body) {
    console.error(`[Bank Dokumen] Drive download returned HTTP ${driveResponse.status}`);
    throw new BankDokumenError("File tidak dapat diunduh dari Google Drive.", 502);
  }

  const fileName = String(authorization.fileName || "dokumen");
  const headers: Record<string, string> = {
    ...corsHeaders,
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    "X-File-Name": encodeURIComponent(fileName),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const contentLength = driveResponse.headers.get("Content-Length");
  if (contentLength) headers["Content-Length"] = contentLength;
  return new Response(driveResponse.body, {
    status: 200,
    headers,
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Metode tidak diizinkan." }, 405);
  }

  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > 5 * 1024 * 1024) {
    return jsonResponse({ error: "Permintaan metadata terlalu besar." }, 413);
  }

  try {
    const body = await request.json() as BankDokumenRequest;
    if (!body || typeof body.action !== "string") {
      throw new BankDokumenError("Operasi dokumen tidak valid.", 400);
    }
    if (body.action === "uploadChunk") {
      if (typeof body.chunkBase64 !== "string" || body.chunkBase64.length > 4 * 1024 * 1024) {
        throw new BankDokumenError("Bagian file upload tidak valid atau terlalu besar.", 400);
      }
    } else if (contentLength > 1024 * 1024) {
      throw new BankDokumenError("Permintaan metadata terlalu besar.", 413);
    }
    if (body.action === "download") return await handleDownload(body);
    if (body.action === "authorizePreview") {
      const result = await callAppsScript(body);
      const previewUrl = typeof result.previewUrl === "string" ? result.previewUrl : "";
      if (!previewUrl) {
        throw new BankDokumenError("URL pratinjau Google Drive tidak tersedia.", 502);
      }
      return jsonResponse({ ok: true, previewUrl });
    }
    if (!PUBLIC_ACTIONS.has(body.action)) {
      throw new BankDokumenError("Operasi dokumen tidak diizinkan.", 400);
    }

    const result = await callAppsScript(body);
    return jsonResponse(result);
  } catch (error) {
    if (error instanceof BankDokumenError) {
      return jsonResponse({ ok: false, error: error.message }, error.status);
    }
    console.error("[Bank Dokumen] Request failed:", error);
    return jsonResponse({ ok: false, error: "Permintaan Bank Dokumen gagal diproses." }, 500);
  }
});
