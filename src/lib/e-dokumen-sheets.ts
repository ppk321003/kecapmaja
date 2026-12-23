import { getStoredSitatanSessionToken, invokeSitatanAppsScript } from "@/lib/sitatan-apps-script";

export type EDocumentSheetModule =
  | "bapp"
  | "entrikegiatan"
  | "edokumen-master"
  | "daftarhadir"
  | "dokpengadaan"
  | "kak"
  | "kuiperjadin"
  | "kuitranport"
  | "lembur"
  | "spjhonor"
  | "sk"
  | "super"
  | "tandaterima"
  | "spjtranslok"
  | "uh"
  | "generatespj";

interface EDocumentSheetRequest {
  spreadsheetId: string;
  range: string;
  module: EDocumentSheetModule;
  values?: unknown[][];
  operation?: "read" | "append" | "update";
}

export async function readEDocumentSheetValues(
  request: Omit<EDocumentSheetRequest, "values" | "operation">,
): Promise<{ values: string[][] }> {
  return invokeSitatanAppsScript({
    operation: "read",
    ...request,
    sessionToken: getStoredSitatanSessionToken(),
  });
}

export async function writeEDocumentSheetValues(
  request: Omit<EDocumentSheetRequest, "operation"> & {
    operation: "append" | "update";
    values: unknown[][];
  },
): Promise<Record<string, unknown>> {
  return invokeSitatanAppsScript({
    ...request,
    sessionToken: getStoredSitatanSessionToken(),
  });
}

export async function invokeSiapMeetingAppsScript<T>(request: {
  action: "list" | "save" | "delete" | "generate" | "ensure-database";
  spreadsheetId?: string;
  sessionToken?: string;
  payload?: Record<string, unknown>;
}): Promise<T> {
  const { sessionToken, ...appsScriptRequest } = request;
  return invokeSitatanAppsScript({
    operation: "siap-meeting",
    ...appsScriptRequest,
    sessionToken: sessionToken ?? getStoredSitatanSessionToken(),
  });
}

export async function fetchBappBastBapTemplate(): Promise<Blob> {
  const response = await invokeSitatanAppsScript<{
    base64?: string;
    contentType?: string;
  }>({
    operation: "bapp-bast-bap-download-template",
    spreadsheetId: "1eIXs4Y7X9rMf_3dngJCkVrcWIvnWDI_fazXX_i85F7o",
    sessionToken: getStoredSitatanSessionToken(),
  });
  if (typeof response.base64 !== "string" || !response.base64) {
    throw new Error("Apps Script tidak mengembalikan template BAPP/BAST/BAP.");
  }

  const bytes = Uint8Array.from(atob(response.base64), (character) => character.charCodeAt(0));
  return new Blob([bytes], {
    type: response.contentType || "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
