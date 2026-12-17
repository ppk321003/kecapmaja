import {
  createSensusKbliAppsScriptBridge,
  type AppsScriptBridgeAction,
} from "@/lib/apps-script-bridge";

export const SENSUS_KBLI_APPS_SCRIPT_URL = String(
  import.meta.env.VITE_SENSUS_KBLI_APPS_SCRIPT_URL || "",
).trim();

export async function invokeSensusKbliAppsScript<T>(
  action: AppsScriptBridgeAction,
  payload: Record<string, unknown>,
): Promise<T> {
  if (!SENSUS_KBLI_APPS_SCRIPT_URL) {
    throw new Error("VITE_SENSUS_KBLI_APPS_SCRIPT_URL belum dikonfigurasi.");
  }

  const bridge = createSensusKbliAppsScriptBridge(SENSUS_KBLI_APPS_SCRIPT_URL);
  try {
    await bridge.ready;
    return await bridge.invoke<T>(action, payload);
  } finally {
    bridge.dispose();
  }
}
