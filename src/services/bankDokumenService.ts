import { supabase } from '@/integrations/supabase/client';

export const BANK_DOKUMEN_TYPES = ['Surat Keputusan', 'SPM', 'Angka Kredit', 'Lainnya'] as const;
export const BANK_DOKUMEN_SPM_CATEGORIES = [
  'UP',
  'GUP Isi',
  'GUP Nihil',
  'TUP',
  'PTUP',
  'LS Gaji Induk',
  'LS Belanja Pegawai',
  'LS PPNPN',
  'LS',
  'LS Kontraktual',
  'LS Non Kontraktual',
] as const;
export const BANK_DOKUMEN_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png';
export const BANK_DOKUMEN_MAX_FILE_SIZE = 150 * 1024 * 1024;

const CHUNK_SIZE = 3 * 1024 * 1024;
const MAX_CHUNK_RETRIES = 3;

const MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export type BankDokumenType = typeof BANK_DOKUMEN_TYPES[number];

export interface BankDokumenSPMFields {
  category: string;
  nomorSPM: string;
  tanggalSPM: string;
  nilaiSPM: number | '';
  nomorSP2D: string;
  tanggalSP2D: string;
}

export interface BankDokumenMetadata {
  title: string;
  spmCategory?: string;
  nomorSPM?: string;
  tanggalSPM?: string;
  nilaiSPM?: number;
  nomorSP2D?: string;
  tanggalSP2D?: string;
}

export interface BankDokumenRecord {
  documentId: string;
  documentType: BankDokumenType;
  spmCategory: string;
  title: string;
  originalFileName: string;
  nomorSPM: string;
  tanggalSPM: string;
  nilaiSPM: string | number;
  nomorSP2D: string;
  tanggalSP2D: string;
  driveFileId: string;
  driveFolderId: string;
  mimeType: string;
  fileSize: number;
  uploader: string;
  uploadedAt: string;
  status: 'Aktif' | 'Dihapus';
}

interface ApiResponse<T> {
  ok: true;
  [key: string]: unknown;
}

function mimeTypeForFile(fileName: string): string {
  const extension = fileName.split('.').pop()?.toLowerCase() || '';
  const mimeType = MIME_TYPES[extension];
  if (!mimeType) throw new Error('Format file tidak diizinkan.');
  return mimeType;
}

async function invokeBankDokumen<T>(
  action: string,
  sessionToken: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<ApiResponse<T>>('bank-dokumen', {
    body: { action, sessionToken, ...payload },
  });
  if (error) {
    const response = error.context instanceof Response ? error.context : null;
    const errorPayload = response
      ? await response.clone().json().catch(() => null) as { error?: string } | null
      : null;
    throw new Error(errorPayload?.error || error.message);
  }
  if (!data || data.ok !== true) throw new Error('Respons layanan Bank Dokumen tidak valid.');
  return data as T;
}

export async function listBankDokumen(sessionToken: string): Promise<BankDokumenRecord[]> {
  const result = await invokeBankDokumen<{ records: BankDokumenRecord[] }>('list', sessionToken);
  return result.records;
}

export async function editBankDokumenMetadata(
  sessionToken: string,
  documentId: string,
  metadata: BankDokumenMetadata,
): Promise<BankDokumenRecord> {
  const result = await invokeBankDokumen<{ record: BankDokumenRecord }>(
    'editMetadata',
    sessionToken,
    { documentId, metadata },
  );
  return result.record;
}

export async function setBankDokumenDeleted(
  sessionToken: string,
  documentId: string,
  restore: boolean,
): Promise<BankDokumenRecord> {
  const result = await invokeBankDokumen<{ record: BankDokumenRecord }>(
    restore ? 'restore' : 'softDelete',
    sessionToken,
    { documentId },
  );
  return result.record;
}

export async function downloadBankDokumen(
  sessionToken: string,
  documentId: string,
): Promise<{ blob: Blob; fileName: string }> {
  const { data, error, response } = await supabase.functions.invoke<Blob>('bank-dokumen', {
    body: { action: 'download', sessionToken, documentId },
  });
  if (error) {
    const errorResponse = error.context instanceof Response ? error.context : null;
    const errorPayload = errorResponse
      ? await errorResponse.clone().json().catch(() => null) as { error?: string } | null
      : null;
    throw new Error(errorPayload?.error || error.message);
  }
  if (!(data instanceof Blob)) throw new Error('File unduhan tidak valid.');

  const encodedName = response?.headers.get('X-File-Name');
  let fileName = 'dokumen';
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName);
    } catch {
      fileName = encodedName;
    }
  }
  return { blob: data, fileName };
}

export async function getBankDokumenPreviewUrl(
  sessionToken: string,
  documentId: string,
): Promise<string> {
  const result = await invokeBankDokumen<{ previewUrl: string }>(
    'authorizePreview',
    sessionToken,
    { documentId },
  );
  return result.previewUrl;
}

interface UploadSession {
  uploadSessionId: string;
}

interface UploadChunkResult {
  nextOffset: number;
  fileId?: string;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

async function sendUploadChunk(
  sessionToken: string,
  uploadSessionId: string,
  file: File,
  offset: number,
  endExclusive: number,
): Promise<UploadChunkResult> {
  const chunk = await file.slice(offset, endExclusive).arrayBuffer();
  return invokeBankDokumen<UploadChunkResult>('uploadChunk', sessionToken, {
    uploadSessionId,
    offset,
    chunkBase64: encodeBase64(new Uint8Array(chunk)),
  });
}

async function queryUploadOffset(
  sessionToken: string,
  uploadSessionId: string,
): Promise<UploadChunkResult> {
  return invokeBankDokumen<UploadChunkResult>('uploadStatus', sessionToken, { uploadSessionId });
}

async function uploadResumableFile(
  sessionToken: string,
  uploadSessionId: string,
  file: File,
  onProgress: (progress: number) => void,
): Promise<string> {
  let offset = 0;
  let retries = 0;
  onProgress(0);

  while (offset < file.size) {
    const endExclusive = Math.min(offset + CHUNK_SIZE, file.size);
    try {
      const result = await sendUploadChunk(sessionToken, uploadSessionId, file, offset, endExclusive);
      if (result.fileId) {
        onProgress(100);
        return result.fileId;
      }
      if (!Number.isSafeInteger(result.nextOffset) || result.nextOffset <= offset || result.nextOffset > file.size) {
        throw new Error('Google Drive tidak menerima bagian upload.');
      }
      offset = result.nextOffset;
      onProgress(Math.min(99, Math.round((offset / file.size) * 100)));
      retries = 0;
    } catch (error) {
      retries += 1;
      if (retries > MAX_CHUNK_RETRIES) throw error;
      const result = await queryUploadOffset(sessionToken, uploadSessionId);
      if (result.fileId) {
        onProgress(100);
        return result.fileId;
      }
      if (!Number.isSafeInteger(result.nextOffset) || result.nextOffset < 0 || result.nextOffset > file.size) {
        throw new Error('Status upload dari Google Drive tidak valid.');
      }
      offset = result.nextOffset;
      onProgress(Math.min(99, Math.round((offset / file.size) * 100)));
    }
  }

  throw new Error('Upload selesai tanpa konfirmasi dari Google Drive.');
}

export async function uploadBankDokumen(
  sessionToken: string,
  file: File,
  input: {
    documentType: BankDokumenType;
    title?: string;
    spm?: BankDokumenSPMFields;
  },
  onProgress: (progress: number) => void,
): Promise<BankDokumenRecord> {
  if (file.size > BANK_DOKUMEN_MAX_FILE_SIZE) throw new Error('Ukuran file maksimal 150 MB.');
  if (file.size <= 0) throw new Error('File kosong tidak dapat diunggah.');

  const sessionResult = await invokeBankDokumen<UploadSession>('initUpload', sessionToken, {
    documentType: input.documentType,
    title: input.title || '',
    originalFileName: file.name,
    fileSize: file.size,
    mimeType: mimeTypeForFile(file.name),
    spm: input.spm,
  });

  const driveFileId = await uploadResumableFile(
    sessionToken,
    sessionResult.uploadSessionId,
    file,
    onProgress,
  );
  const result = await invokeBankDokumen<{ record: BankDokumenRecord }>(
    'finalizeUpload',
    sessionToken,
    {
      uploadSessionId: sessionResult.uploadSessionId,
      driveFileId,
    },
  );
  return result.record;
}
