import { createSitatanAppsScriptBridge } from "@/lib/apps-script-bridge";

export const SITATAN_APPS_SCRIPT_URL = String(
  import.meta.env.VITE_SITATAN_APPS_SCRIPT_URL || "",
).trim();

export const isSitatanAppsScriptSessionToken = (token?: string): boolean =>
  Boolean(token?.startsWith("sitatan1."));

export function getStoredSitatanSessionToken(): string {
  const storedUser = localStorage.getItem("simaja_user");
  if (!storedUser) throw new Error("Sesi aplikasi tidak ditemukan. Keluar lalu masuk kembali.");

  const user = JSON.parse(storedUser) as { sitatanToken?: unknown };
  if (typeof user.sitatanToken !== "string" || !isSitatanAppsScriptSessionToken(user.sitatanToken)) {
    throw new Error("Sesi Apps Script tidak tersedia. Keluar lalu masuk kembali.");
  }
  return user.sitatanToken;
}

export async function invokeSitatanAppsScript<T>(
  payload: Record<string, unknown>,
): Promise<T> {
  if (!SITATAN_APPS_SCRIPT_URL) {
    throw new Error("VITE_SITATAN_APPS_SCRIPT_URL belum dikonfigurasi.");
  }

  const bridge = createSitatanAppsScriptBridge(SITATAN_APPS_SCRIPT_URL);
  try {
    await bridge.ready;
    return await bridge.invoke<T>("invoke", payload);
  } finally {
    bridge.dispose();
  }
}
