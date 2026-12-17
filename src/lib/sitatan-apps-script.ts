import { createSitatanAppsScriptBridge } from "@/lib/apps-script-bridge";

export const SITATAN_APPS_SCRIPT_URL = String(
  import.meta.env.VITE_SITATAN_APPS_SCRIPT_URL || "",
).trim();

export const isSitatanAppsScriptSessionToken = (token?: string): boolean =>
  Boolean(token?.startsWith("sitatan1."));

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
