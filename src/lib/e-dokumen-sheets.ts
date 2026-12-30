import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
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

export interface EDocumentPackageDraft {
  id: string;
  satker_id: string;
  owner_username: string;
  status: "draft" | "submitting" | "partial" | "completed";
  payload: Record<string, unknown>;
  result_refs: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface EDocumentPackageResultRef {
  status: "pending" | "saved" | "failed";
  documentId?: string;
  sequenceNumber?: number;
  metadata?: Record<string, unknown>;
  message?: string;
  updatedAt: string;
}

export type EDocumentPackageResultRefs = Record<string, EDocumentPackageResultRef>;

export type EDocumentPackageAction =
  | "draft-list"
  | "draft-get"
  | "draft-create"
  | "draft-save"
  | "draft-results";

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
  satker: string;
  sessionToken: string;
  spreadsheetId?: string;
  payload?: Record<string, unknown>;
}): Promise<T> {
  const { sessionToken, ...meetingRequest } = request;
  const { data, error } = await supabase.functions.invoke<T>("google-sheets", {
    body: {
      operation: "siap-meeting",
      ...meetingRequest,
      sessionToken,
    },
  });
  if (error instanceof FunctionsHttpError) {
    const responseText = await error.context.text();
    let responseError = "";
    try {
      const response = JSON.parse(responseText) as { error?: unknown };
      if (typeof response.error === "string") responseError = response.error;
    } catch {
      responseError = "";
    }
    throw new Error(responseError || responseText || error.message);
  }
  if (error) throw error;

  const response = data as { error?: unknown } | null;
  if (response && typeof response.error === "string") throw new Error(response.error);
  return data as T;
}

export async function invokeEDocumentPackage<T>(request: {
  action: EDocumentPackageAction;
  sessionToken: string;
  payload?: Record<string, unknown>;
}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>("google-sheets", {
    body: {
      operation: "edokumen-package",
      spreadsheetId: "",
      action: request.action,
      sessionToken: request.sessionToken,
      payload: request.payload || {},
    },
  });
  if (error instanceof FunctionsHttpError) {
    const responseText = await error.context.text();
    let responseError = "";
    try {
      const response = JSON.parse(responseText) as { error?: unknown };
      if (typeof response.error === "string") responseError = response.error;
    } catch {
      responseError = "";
    }
    throw new Error(responseError || responseText || error.message);
  }
  if (error) throw error;

  const response = data as { error?: unknown } | null;
  if (response && typeof response.error === "string") throw new Error(response.error);
  return data as T;
}

export async function updateEDocumentPackageResults(request: {
  packageId: string;
  sessionToken: string;
  resultRefs: EDocumentPackageResultRefs;
  status: EDocumentPackageDraft["status"];
}): Promise<{ draft: EDocumentPackageDraft }> {
  return invokeEDocumentPackage({
    action: "draft-results",
    sessionToken: request.sessionToken,
    payload: {
      packageId: request.packageId,
      resultRefs: request.resultRefs,
      status: request.status,
    },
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
