export type AppsScriptBridgeAction =
  | "authenticate"
  | "read"
  | "update"
  | "updateHeaders"
  | "readMasterOrganik"
  | "invoke";

export type Mitra2027BridgeAction = Extract<
  AppsScriptBridgeAction,
  "authenticate" | "read" | "update"
>;

type BridgePendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timeoutId: number;
};

const PARENT_SOURCE = "kecapmaja-mitra2027";
const BRIDGE_SOURCE = "mitra2027-apps-script";
const READY_TIMEOUT_MS = 20_000;
const INIT_RETRY_INTERVAL_MS = 250;
const REQUEST_TIMEOUT_MS = 45_000;

interface BridgeProtocol {
  parentSource: string;
  bridgeSource: string;
  serviceName: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isGoogleAppsScriptOrigin = (origin: string): boolean => {
  try {
    const hostname = new URL(origin).hostname;
    return hostname === "script.google.com"
      || hostname === "script.googleusercontent.com"
      || hostname.endsWith(".script.googleusercontent.com")
      || hostname.endsWith("-script.googleusercontent.com");
  } catch {
    return false;
  }
};

function createAppsScriptBridge(url: string, protocol: BridgeProtocol) {
  let deploymentUrl: URL;
  try {
    deploymentUrl = new URL(url);
  } catch {
    throw new Error(`URL Apps Script ${protocol.serviceName} tidak valid.`);
  }

  if (
    deploymentUrl.protocol !== "https:"
    || deploymentUrl.hostname !== "script.google.com"
    || !/^\/macros\/s\/[^/]+\/exec$/.test(deploymentUrl.pathname)
  ) {
    throw new Error(
      `Gunakan URL deployment Apps Script ${protocol.serviceName} yang berakhiran /exec.`,
    );
  }

  const iframe = document.createElement("iframe");
  iframe.title = `Google Sheets bridge ${protocol.serviceName}`;
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";

  const pendingRequests = new Map<string, BridgePendingRequest>();
  const bridgeFrames = new Set<Window>();
  let bridgeOrigin: string | null = null;
  let bridgeFrame: Window | null = null;
  let disposed = false;
  let readyTimeoutId = 0;
  let initRetryTimeoutId = 0;
  let readyTimedOut = false;
  let resolveReady!: () => void;
  let rejectReady!: (error: Error) => void;

  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const onMessage = (event: MessageEvent<unknown>) => {
    const sourceFrame = Array.from(bridgeFrames).find((frame) => frame === event.source);
    if (!sourceFrame || !isGoogleAppsScriptOrigin(event.origin)) return;
    if (!isRecord(event.data) || event.data.source !== protocol.bridgeSource) return;

    if (event.data.type === "ready") {
      if (bridgeFrame || readyTimedOut) return;
      bridgeFrame = sourceFrame;
      bridgeOrigin = event.origin;
      window.clearTimeout(readyTimeoutId);
      window.clearTimeout(initRetryTimeoutId);
      resolveReady();
      return;
    }

    if (event.data.type !== "response" || typeof event.data.requestId !== "string") return;
    const pending = pendingRequests.get(event.data.requestId);
    if (!pending) return;

    window.clearTimeout(pending.timeoutId);
    pendingRequests.delete(event.data.requestId);
    if (event.data.ok === true) {
      pending.resolve(event.data.result);
    } else {
      pending.reject(new Error(
        typeof event.data.error === "string" ? event.data.error : "Apps Script gagal memproses permintaan.",
      ));
    }
  };

  const getBridgeFrames = (): Window[] => {
    const leaves: Window[] = [];
    const visit = (frame: Window) => {
      if (frame.length === 0) {
        leaves.push(frame);
        return;
      }
      for (let index = 0; index < frame.length; index += 1) {
        visit(frame.frames[index]);
      }
    };

    if (iframe.contentWindow) visit(iframe.contentWindow);
    return leaves;
  };

  const sendInit = () => {
    if (disposed || bridgeFrame || readyTimedOut) return;
    for (const frame of getBridgeFrames()) {
      bridgeFrames.add(frame);
      frame.postMessage({ source: protocol.parentSource, type: "init" }, "*");
    }
    initRetryTimeoutId = window.setTimeout(sendInit, INIT_RETRY_INTERVAL_MS);
  };

  const onFrameLoad = () => {
    window.clearTimeout(initRetryTimeoutId);
    sendInit();
  };

  window.addEventListener("message", onMessage);
  iframe.addEventListener("load", onFrameLoad);
  iframe.src = deploymentUrl.href;
  document.body.appendChild(iframe);

  readyTimeoutId = window.setTimeout(() => {
    readyTimedOut = true;
    window.clearTimeout(initRetryTimeoutId);
    rejectReady(new Error(
      "Tidak dapat terhubung ke Apps Script. Pastikan Web App aktif dan dapat diakses dari aplikasi.",
    ));
  }, READY_TIMEOUT_MS);

  return {
    ready,

    async invoke<T>(action: AppsScriptBridgeAction, payload: Record<string, unknown>): Promise<T> {
      await ready;
      const targetFrame = bridgeFrame;
      const targetOrigin = bridgeOrigin;
      if (disposed || !targetOrigin || !targetFrame) {
        throw new Error("Koneksi Apps Script sudah ditutup.");
      }

      const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      return new Promise<T>((resolve, reject) => {
        const timeoutId = window.setTimeout(() => {
          pendingRequests.delete(requestId);
          reject(new Error("Apps Script tidak merespons. Coba muat ulang halaman."));
        }, REQUEST_TIMEOUT_MS);

        pendingRequests.set(requestId, {
          resolve: (value) => resolve(value as T),
          reject,
          timeoutId,
        });

        targetFrame.postMessage({
          source: protocol.parentSource,
          type: "request",
          requestId,
          action,
          payload,
        }, targetOrigin);
      });
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      window.clearTimeout(readyTimeoutId);
      window.clearTimeout(initRetryTimeoutId);
      window.removeEventListener("message", onMessage);
      iframe.removeEventListener("load", onFrameLoad);
      iframe.remove();
      bridgeFrames.clear();

      const error = new Error("Koneksi Apps Script ditutup.");
      if (!bridgeOrigin) rejectReady(error);
      pendingRequests.forEach((pending) => {
        window.clearTimeout(pending.timeoutId);
        pending.reject(error);
      });
      pendingRequests.clear();
    },
  };
}

export function createMitra2027AppsScriptBridge(url: string) {
  return createAppsScriptBridge(url, {
    parentSource: PARENT_SOURCE,
    bridgeSource: BRIDGE_SOURCE,
    serviceName: "Mitra 2027",
  });
}

export function createSensusKbliAppsScriptBridge(url: string) {
  return createAppsScriptBridge(url, {
    parentSource: "kecapmaja-sensus-kbli",
    bridgeSource: "sensus-kbli-apps-script",
    serviceName: "Sensus KBLI",
  });
}

export function createSitatanAppsScriptBridge(url: string) {
  return createAppsScriptBridge(url, {
    parentSource: "kecapmaja-sitatan",
    bridgeSource: "sitatan-apps-script",
    serviceName: "Sitatan",
  });
}

export function createKarierkuAppsScriptBridge(url: string) {
  return createAppsScriptBridge(url, {
    parentSource: "kecapmaja-sitatan",
    bridgeSource: "sitatan-apps-script",
    serviceName: "KarierKu PAK",
  });
}
