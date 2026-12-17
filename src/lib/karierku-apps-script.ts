import { createKarierkuAppsScriptBridge } from "@/lib/apps-script-bridge";

export const KARIERKU_APPS_SCRIPT_URL = String(
  import.meta.env.VITE_KARIERKU_APPS_SCRIPT_URL
  || import.meta.env.VITE_SITATAN_APPS_SCRIPT_URL
  || "",
).trim();

export const isKarierkuAppsScriptSessionToken = (token?: string): boolean =>
  Boolean(token?.startsWith("karierku1."));

export async function invokeKarierkuAppsScript<T>(
  payload: Record<string, unknown>,
): Promise<T> {
  if (!KARIERKU_APPS_SCRIPT_URL) {
    throw new Error("VITE_KARIERKU_APPS_SCRIPT_URL belum dikonfigurasi.");
  }

  const bridge = createKarierkuAppsScriptBridge(KARIERKU_APPS_SCRIPT_URL);
  try {
    await bridge.ready;
    return await bridge.invoke<T>("invoke", payload);
  } finally {
    bridge.dispose();
  }
}
