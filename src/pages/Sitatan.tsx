import { useCallback, useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { Person, PersonMultiSelect } from '@/components/PersonMultiSelect';
import { SuratKeputusanFields } from '@/components/sitatan/SuratKeputusanFields';
import { SerahTerimaFields } from '@/components/sitatan/SerahTerimaFields';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useSatkerConfigContext } from '@/contexts/SatkerConfigContext';
import { useMitraStatistik, useOrganikBPS } from '@/hooks/use-database';
import { useToast } from '@/hooks/use-toast';
import { readSheetValues } from '@/lib/sheets-read';
import { supabase } from '@/integrations/supabase/client';
import { generateNextDocumentId, getNextSequenceNumberFromSheet, monthlyPrefix } from '@/utils/document-id';
import {
  ArchiveClassification,
  SITATAN_BAST_HEADERS,
  SITATAN_BAST_TYPE,
  SITATAN_HEADERS,
  SITATAN_TYPES,
  emptySitatanBastFormData,
  SitatanDraft,
  SitatanRecord,
  SitatanType,
  SITATAN_SK_HEADERS,
  formatSitatanNumber,
  getSitatanUnitCode,
  isSitatanType,
  normalizeArchiveSubcode,
  SitatanBastFormData,
  parseArchiveRows,
  parseSitatanRows,
  requiresUnitCode,
  requiresArchiveCode,
} from '@/lib/sitatan';
import {
  getSitatanBastDatePlaceholders,
  renderSitatanDocxTemplate,
} from '@/lib/sitatan-template';
import {
  SKGeneratorRecord,
  SKMasterActivity,
  SK_LINK_HEADER,
  SK_MASTER_SPREADSHEET_ID,
  SK_SHEET_NAME,
  SK_SPREADSHEET_ID,
  SitatanSKDetails,
  emptySitatanSKDetails,
  formatSKActivities,
  formatSKDate,
  hasDuplicateSKActivityNames,
  parseSKGeneratorRows,
  parseSKMasterActivities,
} from '@/lib/sitatan-sk';

const TASK_ORDER_TYPE: SitatanType = 'Surat Perintah/Surat Tugas';
const TASK_ORDER_ARCHIVE = { archiveCode: 'KP', archiveSubcode: '650' } as const;
const ARCHIVE_SELECTOR_TYPES = new Set<SitatanType>([
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Keterangan',
  'Surat Pengantar',
  'Formulir Permintaan',
  SITATAN_BAST_TYPE,
]);
const TEMPLATE_TYPES = new Set<SitatanType>(SITATAN_TYPES.filter((type) => type !== 'Formulir Permintaan'));
const NATURE_REQUIRED_TYPES = new Set<SitatanType>([
  TASK_ORDER_TYPE,
  'Surat Dinas',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
]);
const SUBJECT_REQUIRED_TYPES = new Set<SitatanType>([
  TASK_ORDER_TYPE,
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
]);
const RECIPIENT_REQUIRED_TYPES = new Set<SitatanType>([
  'Surat Dinas',
  'Nota Dinas/Memorandum',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Pengantar',
  'Formulir Permintaan',
]);
const RECIPIENT_NOTES_LAYOUT_TYPES = new Set<SitatanType>([
  'Surat Dinas',
  'Surat Undangan Intern',
  'Surat Undangan Ekstern',
  'Surat Pengantar',
  'Formulir Permintaan',
]);

type SitatanSortColumn = 'type' | 'subject' | 'number' | 'date' | 'recipient';
type SitatanSortDirection = 'asc' | 'desc';

const archiveDefaultsForType = (type: SitatanType) =>
  type === TASK_ORDER_TYPE
    ? TASK_ORDER_ARCHIVE
    : { archiveCode: '', archiveSubcode: '' };

const today = () => format(new Date(), 'yyyy-MM-dd');
const currentYear = () => format(new Date(), 'yyyy');

const emptyDraft = (type: SitatanType = 'Surat Dinas'): SitatanDraft => ({
  type,
  body: '',
  insert: false,
  date: today(),
  ...archiveDefaultsForType(type),
  nature: '',
  subject: '',
  recipient: '',
  sender: '',
  organik: '',
  mitra: '',
  startDate: '',
  endDate: '',
  destination: '',
  costBearer: '',
  eSign: false,
  notes: '',
  documentUrl: '',
  skDetails: emptySitatanSKDetails(),
  skAction: 'Penetapan',
  parentSKId: '',
  rootSKId: '',
  changeNumber: 0,
  changeReason: '',
  changeScope: '',
  skStatus: '',
  bastFormData: type === SITATAN_BAST_TYPE ? emptySitatanBastFormData() : null,
});

function displayDate(value: string): string {
  if (!value) return '—';
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? value : format(parsed, 'd MMMM yyyy', { locale: id });
}

function joinBastItemNames(names: string[]): string {
  const items = names.map((name) => name.trim()).filter(Boolean);
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} dan ${items[items.length - 1]}`;
}

function formatBastNaskahDinas(formData: SitatanBastFormData | null): string {
  if (!formData) return 'Serah Terima';
  const formType = formData.formType === 'BMN' ? 'BMN' : 'Persediaan';
  if (formData.formType === 'BMN') {
    const itemTypes = joinBastItemNames(formData.bmn.items.map((item) => item.jenisBarang));
    return `Serah Terima ${formType}${itemTypes ? ` ${itemTypes}` : ''}`;
  }
  const itemNames = joinBastItemNames(formData.persediaan.items.map((item) => item.namaBarang));
  return `Serah Terima ${formType}${itemNames ? ` ${itemNames}` : ''}`;
}

function getSitatanNaskahDinas(record: SitatanRecord): string {
  if (record.type === SITATAN_BAST_TYPE) {
    return formatBastNaskahDinas(record.bastFormData);
  }
  return record.subject || record.body || 'Tanpa perihal';
}

function compareSitatanRecords(
  a: SitatanRecord,
  b: SitatanRecord,
  column: SitatanSortColumn,
): number {
  if (column === 'date') {
    const aDate = Date.parse(a.date);
    const bDate = Date.parse(b.date);
    if (Number.isFinite(aDate) && Number.isFinite(bDate)) return aDate - bDate;
    return a.date.localeCompare(b.date, 'id', { numeric: true, sensitivity: 'base' });
  }

  const getValue = (record: SitatanRecord) => {
    switch (column) {
      case 'type':
        return record.type;
      case 'subject':
        return getSitatanNaskahDinas(record);
      case 'number':
        return record.number;
      case 'recipient':
        return record.recipient;
    }
  };

  return getValue(a).localeCompare(getValue(b), 'id', { numeric: true, sensitivity: 'base' });
}

function checkedValue(value: boolean): string {
  return value ? 'Ya' : '';
}

function parsePeopleSelection(value: string): string[] {
  return [...new Set(value.split(/[;\r\n]+/).map((person) => person.trim()).filter(Boolean))];
}

function uniquePeople(options: Person[]): Person[] {
  return [...new Map(options.map((option) => [option.id, option])).values()];
}

function preserveSelectedPeople(options: Person[], selected: string[]): Person[] {
  const optionIds = new Set(options.map((option) => option.id));
  return [
    ...options,
    ...selected
      .filter((person) => !optionIds.has(person))
      .map((person) => ({ id: person, name: person })),
  ];
}

function createSheetRow(
  draft: SitatanDraft,
  record: Pick<SitatanRecord, 'id' | 'year' | 'serial' | 'number' | 'date' | 'creator' | 'createdAt' | 'sourceId'>,
): string[] {
  const documentUrl = draft.documentUrl.trim();
  const row: string[] = [
    record.id,
    record.year,
    draft.type,
    record.serial,
    record.number,
    record.date,
    draft.body.trim(),
    checkedValue(draft.insert),
    draft.archiveCode,
    normalizeArchiveSubcode(draft.archiveSubcode),
    draft.nature,
    draft.type === SITATAN_BAST_TYPE
      ? formatBastNaskahDinas(draft.bastFormData)
      : draft.subject.trim(),
    draft.recipient.trim(),
    draft.sender.trim(),
    draft.organik.trim(),
    draft.mitra.trim(),
    draft.startDate,
    draft.endDate,
    draft.destination.trim(),
    draft.costBearer.trim(),
    checkedValue(draft.eSign),
    draft.notes.trim(),
    record.creator,
    record.createdAt,
    documentUrl ? 'Lihat' : 'belum upload',
    documentUrl,
    record.sourceId,
    'Aktif',
    '',
    '',
    '',
  ];
  if (draft.type === 'Surat Keputusan') {
    row.push(
      draft.skAction,
      draft.parentSKId,
      draft.rootSKId,
      String(draft.changeNumber),
      draft.changeReason.trim(),
      draft.changeScope,
      draft.skStatus,
    );
  }
  if (draft.type === SITATAN_BAST_TYPE) {
    row.push(...SITATAN_SK_HEADERS.map(() => ''));
    row.push(
      draft.bastFormData?.formType ?? '',
      draft.bastFormData ? JSON.stringify(draft.bastFormData) : '',
    );
  }
  return row;
}

function sitatanDraftForRegistry(draft: SitatanDraft): SitatanDraft {
  if (draft.type !== 'Surat Keputusan') return draft;
  return {
    ...draft,
    body: draft.skDetails.tentang.trim(),
    organik: draft.skDetails.organik.join('; '),
    mitra: draft.skDetails.mitra.join('; '),
  };
}

function createSKGeneratorRow(
  draft: SitatanDraft,
  record: Pick<SitatanRecord, 'id' | 'number' | 'date' | 'creator'>,
  sequence: string | number,
  generatorId: string,
): string[] {
  const details = draft.skDetails;
  const noSK = record.number.trim();
  return [
    String(sequence),
    generatorId,
    /^\d+$/.test(noSK) ? noSK.padStart(3, '0') : noSK,
    details.tentang.trim(),
    details.menimbang1.trim(),
    details.menimbang2.trim(),
    details.menimbang3.trim(),
    details.menimbang4.trim(),
    details.kesatu.trim(),
    formatSKActivities(details.kegiatan),
    `${formatSKDate(draft.startDate)} | ${formatSKDate(draft.endDate)}`,
    formatSKDate(record.date),
    details.organik.join(' | '),
    details.mitra.join(' | '),
    details.pembuatDaftar,
    '',
    '',
    record.id,
  ];
}

async function writeSKNumberAsText(
  spreadsheetId: string,
  sessionToken: string,
  rowIndex: number,
  number: string,
): Promise<void> {
  const noSK = number.trim();
  const formattedNoSK = /^\d+$/.test(noSK) ? noSK.padStart(3, '0') : noSK;
  await writeSheet({
    spreadsheetId,
    operation: 'update',
    range: `${SK_SHEET_NAME}!C${rowIndex}`,
    values: [[`'${formattedNoSK}`]],
    valueInputOption: 'USER_ENTERED',
  }, sessionToken);
}

function draftFromRecord(record: SitatanRecord, skRecord?: SKGeneratorRecord): SitatanDraft {
  const skDetails = skRecord?.details ?? {
    ...emptySitatanSKDetails(),
    tentang: record.body,
    organik: parsePeopleSelection(record.organik),
    mitra: parsePeopleSelection(record.mitra),
  };
  return {
    type: record.type,
    body: record.type === 'Surat Keputusan' ? skDetails.tentang : record.body,
    insert: record.insert,
    date: record.date,
    archiveCode: record.archiveCode,
    archiveSubcode: record.archiveSubcode,
    nature: record.nature || 'Biasa',
    subject: record.subject,
    recipient: record.recipient,
    sender: record.sender,
    organik: record.organik,
    mitra: record.mitra,
    startDate: skRecord?.startDate || record.startDate,
    endDate: skRecord?.endDate || record.endDate,
    destination: record.destination,
    costBearer: record.costBearer,
    eSign: record.eSign,
    notes: record.notes,
    documentUrl: record.documentUrl,
    skDetails,
    skAction: record.skAction || 'Penetapan',
    parentSKId: record.parentSKId,
    rootSKId: record.rootSKId || (record.type === 'Surat Keputusan' ? record.id : ''),
    changeNumber: record.changeNumber,
    changeReason: record.changeReason,
    changeScope: record.changeScope,
    skStatus: record.skStatus,
    bastFormData: record.bastFormData
      ?? (record.type === SITATAN_BAST_TYPE ? emptySitatanBastFormData() : null),
  };
}

async function writeSheet(body: Record<string, unknown>, sessionToken: string): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke('google-sheets', {
    body: { ...body, sessionToken },
  });
  if (error) await throwFunctionError(error);
  if (data?.error) throw new Error(String(data.error));
  return data;
}

async function throwFunctionError(error: unknown): Promise<never> {
  if (error instanceof Error) {
    const context = (error as Error & { context?: unknown }).context;
    if (context instanceof Response) {
      const responseBody = await context.clone().text();
      if (responseBody) {
        let payload: unknown;
        try {
          payload = JSON.parse(responseBody);
        } catch {
          throw new Error(responseBody);
        }
        if (
          typeof payload === 'object'
          && payload !== null
          && 'error' in payload
          && typeof payload.error === 'string'
        ) {
          throw new Error(payload.error);
        }
        throw new Error(responseBody);
      }
    }
    throw error;
  }
  throw new Error('Terjadi kesalahan saat menghubungi Edge Function.');
}

async function ensureSitatanBastHeaders(spreadsheetId: string, sessionToken: string): Promise<void> {
  await writeSheet({
    spreadsheetId,
    operation: 'sitatan-ensure-bast-columns',
    module: 'sitatan',
  }, sessionToken);

  let values: string[][];
  try {
    ({ values } = await readSheetValues({
      spreadsheetId,
      range: 'DARI_WEB!AM:AN',
      preferSupabase: true,
      sessionToken,
      module: 'sitatan',
    }));
  } catch (error) {
    await throwFunctionError(error);
  }
  const headers = values[0] ?? [];
  if (SITATAN_BAST_HEADERS.every((header, index) => headers[index]?.trim().toLowerCase() === header)) {
    return;
  }
  if (headers.some((header) => header.trim())) {
    throw new Error('Kolom AM:AN pada DARI_WEB sudah digunakan. Periksa header sebelum mengaktifkan metadata Serah Terima.');
  }
  if (values.slice(1).some((row) => row.some((value) => value.trim()))) {
    throw new Error('Kolom AM:AN DARI_WEB berisi data tanpa header; periksa isi kolom sebelum menambahkan metadata Serah Terima.');
  }

  await writeSheet({
    spreadsheetId,
    operation: 'update',
    range: 'DARI_WEB!AM1:AN1',
    values: [[...SITATAN_BAST_HEADERS]],
    valueInputOption: 'RAW',
    module: 'sitatan',
  }, sessionToken);
}

async function ensureSitatanSKHeaders(spreadsheetId: string, sessionToken: string): Promise<void> {
  const { values } = await readSheetValues({
    spreadsheetId,
    range: 'DARI_WEB!AF:AL',
    preferSupabase: true,
    sessionToken,
    module: 'sitatan',
  });
  const headers = values[0] ?? [];
  if (SITATAN_SK_HEADERS.every((header, index) => headers[index]?.trim().toLowerCase() === header)) {
    return;
  }
  if (headers.some((header) => header.trim())) {
    throw new Error('Kolom AF:AL pada DARI_WEB sudah digunakan. Periksa header sebelum mengaktifkan metadata SK.');
  }
  if (values.slice(1).some((row) => row.some((value) => value.trim()))) {
    throw new Error('Kolom AF:AL DARI_WEB berisi data tanpa header; periksa isi kolom sebelum menambahkan metadata SK.');
  }

  await writeSheet({
    spreadsheetId,
    operation: 'update',
    range: 'DARI_WEB!AF1:AL1',
    values: [[...SITATAN_SK_HEADERS]],
    valueInputOption: 'RAW',
    module: 'sitatan',
  }, sessionToken);
}

async function updateSKParentStatus(
  spreadsheetId: string,
  sessionToken: string,
  parent: SitatanRecord,
  status: 'Berlaku' | 'Diubah sebagian' | 'Digantikan',
): Promise<void> {
  await writeSheet({
    spreadsheetId,
    operation: 'update',
    range: `DARI_WEB!AL${parent.rowIndex}`,
    values: [[status]],
    valueInputOption: 'RAW',
    module: 'sitatan',
  }, sessionToken);
}

async function saveSKGeneratorRow(
  spreadsheetId: string,
  sessionToken: string,
  draft: SitatanDraft,
  record: Pick<SitatanRecord, 'id' | 'number' | 'date' | 'creator'>,
): Promise<void> {
  const { values } = await readSheetValues({
    spreadsheetId,
    range: `${SK_SHEET_NAME}!A:R`,
    preferSupabase: true,
    sessionToken,
  });
  if (!values[0]) throw new Error('Tab SuratKeputusan belum memiliki baris header.');

  const rows = parseSKGeneratorRows(values);
  if (!values[0][17]?.trim()) {
    await writeSheet({
      spreadsheetId,
      operation: 'update',
      range: `${SK_SHEET_NAME}!R1`,
      values: [[SK_LINK_HEADER]],
      valueInputOption: 'RAW',
    }, sessionToken);
  }

  const existing = rows.find((row) => row.sitatanId === record.id);
  if (existing) {
    const existingRow = values[existing.rowIndex - 1] ?? [];
    const rowData = createSKGeneratorRow(
      draft,
      record,
      existingRow[0] ?? '',
      existing.generatorId,
    );
    await writeSheet({
      spreadsheetId,
      operation: 'update',
      range: `${SK_SHEET_NAME}!A${existing.rowIndex}:R${existing.rowIndex}`,
      values: [rowData],
      valueInputOption: 'RAW',
    }, sessionToken);
    await writeSKNumberAsText(spreadsheetId, sessionToken, existing.rowIndex, record.number);
    return;
  }

  const [sequence, generatorId] = await Promise.all([
    getNextSequenceNumberFromSheet({ spreadsheetId, sheetName: SK_SHEET_NAME, column: 'A' }),
    generateNextDocumentId({
      spreadsheetId,
      sheetName: SK_SHEET_NAME,
      prefix: monthlyPrefix('sk'),
      column: 'B',
    }),
  ]);
  const rowData = createSKGeneratorRow(draft, record, sequence, generatorId);
  const appendResult = await writeSheet({
    spreadsheetId,
    operation: 'append',
    range: `${SK_SHEET_NAME}!A:R`,
    values: [rowData],
    valueInputOption: 'RAW',
  }, sessionToken);
  if (!appendResult || typeof appendResult !== 'object' || !('updates' in appendResult)) {
    throw new Error('Nomor SK tersimpan di generator, tetapi posisi baris hasil append tidak dapat dipastikan.');
  }
  const updates = appendResult.updates;
  if (!updates || typeof updates !== 'object' || !('updatedRange' in updates)
    || typeof updates.updatedRange !== 'string') {
    throw new Error('Nomor SK tersimpan di generator, tetapi posisi baris hasil append tidak dapat dipastikan.');
  }
  const appendedRow = updates.updatedRange.match(/!A(\d+):R\d+$/);
  if (!appendedRow) {
    throw new Error('Nomor SK tersimpan di generator, tetapi posisi baris hasil append tidak dapat dipastikan.');
  }
  await writeSKNumberAsText(spreadsheetId, sessionToken, Number(appendedRow[1]), record.number);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function googleDocsDocxUrl(documentUrl: string): string {
  const documentId = documentUrl.match(/docs\.google\.com\/document\/d\/([^/?#]+)/i)?.[1];
  return documentId
    ? `https://docs.google.com/document/d/${documentId}/export?format=docx`
    : documentUrl;
}

export default function Sitatan() {
  const { user } = useAuth();
  const satkerConfig = useSatkerConfigContext();
  const { data: organikData, loading: organikLoading, error: organikError } = useOrganikBPS();
  const { data: mitraData, loading: mitraLoading, error: mitraError } = useMitraStatistik();
  const { toast } = useToast();
  const [records, setRecords] = useState<SitatanRecord[]>([]);
  const [archives, setArchives] = useState<ArchiveClassification[]>([]);
  const [skGeneratorRows, setSkGeneratorRows] = useState<SKGeneratorRecord[]>([]);
  const [skGeneratorError, setSkGeneratorError] = useState('');
  const [skMasterActivities, setSkMasterActivities] = useState<SKMasterActivity[]>([]);
  const [skMasterLoading, setSkMasterLoading] = useState(false);
  const [skMasterError, setSkMasterError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [downloadingRecordId, setDownloadingRecordId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [historyRecordId, setHistoryRecordId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SitatanDraft>(emptyDraft());
  const [editing, setEditing] = useState<SitatanRecord | null>(null);
  const [sourceId, setSourceId] = useState('');
  const [cancelTarget, setCancelTarget] = useState<SitatanRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState(currentYear());
  const [filterType, setFilterType] = useState('all');
  const [showCancelled, setShowCancelled] = useState(false);
  const [sortColumn, setSortColumn] = useState<SitatanSortColumn | null>(null);
  const [sortDirection, setSortDirection] = useState<SitatanSortDirection>('asc');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const sitatanSpreadsheetId = satkerConfig?.getUserSatkerSheetId('sitatan') || '';
  const skSpreadsheetId = satkerConfig?.getUserSatkerSheetId('sk')
    || (user?.satker === '3210' ? SK_SPREADSHEET_ID : '');

  const loadData = useCallback(async (): Promise<boolean> => {
    if (satkerConfig?.isLoading) return false;
    setIsLoading(true);
    setLoadError('');
    setRecords([]);
    setArchives([]);
    setSkGeneratorRows([]);
    if (!user?.satker) {
      const message = 'Satker pengguna tidak ditemukan.';
      setLoadError(message);
      setIsLoading(false);
      return false;
    }
    if (!sitatanSpreadsheetId) {
      const message = satkerConfig?.error
        ? `Gagal membaca konfigurasi Satker: ${satkerConfig.error.message}`
        : `ID spreadsheet Sitatan belum dikonfigurasi untuk Satker ${user.satker} pada satker_config kolom AG (sitatan_sheet).`;
      setLoadError(message);
      setIsLoading(false);
      return false;
    }
    if (!user.sitatanToken) {
      const message = 'Sesi Sitatan tidak tersedia. Keluar dari KECAP MAJA lalu masuk kembali, dan pastikan akun Sitatan terdaftar untuk Satker ini.';
      setLoadError(message);
      setIsLoading(false);
      return false;
    }
    try {
      const [letterResult, archiveResult] = await Promise.all([
        readSheetValues({
          spreadsheetId: sitatanSpreadsheetId,
          range: 'DARI_WEB!A:AN',
          preferSupabase: true,
          sessionToken: user.sitatanToken,
          module: 'sitatan',
        }),
        readSheetValues({
          spreadsheetId: sitatanSpreadsheetId,
          range: 'master_arsip!A:F',
          preferSupabase: true,
          sessionToken: user.sitatanToken,
          module: 'sitatan',
        }),
      ]);
      setRecords(parseSitatanRows(letterResult.values));
      setArchives(parseArchiveRows(archiveResult.values));
      if (!skSpreadsheetId) {
        setSkGeneratorRows([]);
        setSkGeneratorError(`Spreadsheet generator SK belum dikonfigurasi untuk Satker ${user.satker}.`);
      } else {
        try {
          const skResult = await readSheetValues({
            spreadsheetId: skSpreadsheetId,
            range: `${SK_SHEET_NAME}!A:R`,
            preferSupabase: true,
            sessionToken: user.sitatanToken,
          });
          setSkGeneratorRows(parseSKGeneratorRows(skResult.values));
          setSkGeneratorError('');
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Tidak dapat membaca data detail Surat Keputusan.';
          console.error('[Sitatan] Gagal memuat detail Surat Keputusan:', error);
          setSkGeneratorRows([]);
          setSkGeneratorError(message);
        }
      }
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Tidak dapat membaca spreadsheet Sitatan.';
      console.error('[Sitatan] Gagal memuat data:', error);
      setLoadError(message);
      toast({ title: 'Gagal memuat Sitatan', description: message, variant: 'destructive' });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [satkerConfig?.isLoading, sitatanSpreadsheetId, skSpreadsheetId, toast, user?.satker, user?.sitatanToken]);

  useEffect(() => {
    let active = true;
    setSkMasterLoading(true);
    setSkMasterError('');
    void readSheetValues({
      spreadsheetId: SK_MASTER_SPREADSHEET_ID,
      range: 'Sheet1!A:F',
      preferSupabase: true,
      sessionToken: user?.sitatanToken,
    }).then(({ values }) => {
      if (active) setSkMasterActivities(parseSKMasterActivities(values));
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'Tidak dapat membaca master kegiatan.';
      console.error('[Sitatan] Gagal memuat master kegiatan SK:', error);
      if (active) setSkMasterError(message);
    }).finally(() => {
      if (active) setSkMasterLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.sitatanToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const yearOptions = useMemo(() => {
    const years = new Set(records.map((record) => record.year).filter(Boolean));
    years.add(currentYear());
    years.add('2027');
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [records]);

  const archiveGroups = useMemo(() => {
    const groups = new Map<string, string>();
    for (const archive of archives) {
      if (!groups.has(archive.code)) groups.set(archive.code, archive.classification);
    }
    return [...groups.entries()].map(([code, classification]) => ({
      value: code,
      label: `[${code}] ${classification}`,
    }));
  }, [archives]);

  const organikOptions = useMemo(() => uniquePeople(organikData
    .filter((person) => person.name.trim())
    .map((person) => {
      const name = person.name.trim();
      const identifier = person.nip.trim();
      const value = identifier ? `${name} [${identifier}]` : name;
      return {
        id: value,
        name: value,
        jabatan: person.jabatan,
        kecamatan: person.kecamatan,
      };
    })), [organikData]);

  const mitraOptions = useMemo(() => uniquePeople(mitraData
    .filter((person) => person.name.trim())
    .map((person) => {
      const name = person.name.trim();
      const identifier = person.nik.trim();
      const value = identifier ? `${name} [${identifier}]` : name;
      return {
        id: value,
        name: value,
        jabatan: person.pekerjaan,
        kecamatan: person.kecamatan,
      };
    })), [mitraData]);

  const skOrganikOptions = useMemo(() => uniquePeople(organikData
    .filter((person) => person.name.trim())
    .map((person) => ({
      id: person.name.trim(),
      name: person.name.trim(),
      jabatan: person.jabatan,
      kecamatan: person.kecamatan,
    }))), [organikData]);

  const skMitraOptions = useMemo(() => uniquePeople(mitraData
    .filter((person) => person.name.trim())
    .map((person) => ({
      id: person.name.trim(),
      name: person.name.trim(),
      jabatan: person.pekerjaan,
      kecamatan: person.kecamatan,
    }))), [mitraData]);

  const skGeneratorBySitatanId = useMemo(
    () => new Map(skGeneratorRows.map((row) => [row.sitatanId, row])),
    [skGeneratorRows],
  );
  const skRecords = useMemo(
    () => records.filter((record) => record.type === 'Surat Keputusan'),
    [records],
  );
  const availableSKParents = useMemo(() => {
    const recordsWithActiveChildren = new Set(skRecords
      .filter((record) => record.status.toLocaleLowerCase('id') !== 'batal')
      .map((record) => record.parentSKId)
      .filter(Boolean));
    return skRecords.filter((record) =>
      record.status.toLocaleLowerCase('id') !== 'batal'
      && record.skStatus !== 'Digantikan'
      && !recordsWithActiveChildren.has(record.id)
      && skGeneratorBySitatanId.has(record.id));
  }, [skGeneratorBySitatanId, skRecords]);
  const historyRecords = useMemo(() => {
    if (!historyRecordId) return [];
    const selected = skRecords.find((record) => record.id === historyRecordId);
    if (!selected) return [];
    const rootId = selected.rootSKId || selected.id;
    return skRecords
      .filter((record) => (record.rootSKId || record.id) === rootId)
      .sort((a, b) => a.changeNumber - b.changeNumber || a.rowIndex - b.rowIndex);
  }, [historyRecordId, skRecords]);

  const selectedOrganik = useMemo(() => parsePeopleSelection(draft.organik), [draft.organik]);
  const selectedMitra = useMemo(() => parsePeopleSelection(draft.mitra), [draft.mitra]);
  const organikSelectOptions = useMemo(
    () => preserveSelectedPeople(organikOptions, selectedOrganik),
    [organikOptions, selectedOrganik],
  );
  const mitraSelectOptions = useMemo(
    () => preserveSelectedPeople(mitraOptions, selectedMitra),
    [mitraOptions, selectedMitra],
  );

  const subcodeOptions = useMemo(() => archives
    .filter((archive) => archive.code === draft.archiveCode)
    .map((archive) => ({
      value: archive.subcode,
      label: `${archive.prefix}[${archive.subcode}] ${archive.subclassification}`,
    })), [archives, draft.archiveCode]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id');
    const filtered = [...records]
      .filter((record) => record.year === filterYear)
      .filter((record) => filterType === 'all' || record.type === filterType)
      .filter((record) => showCancelled || record.status.toLocaleLowerCase('id') !== 'batal')
      .filter((record) => !query || [
        record.number,
        record.subject,
        record.body,
        record.recipient,
        record.creator,
      ].some((value) => value.toLocaleLowerCase('id').includes(query)));

    return filtered.sort((a, b) => {
      if (!sortColumn) return b.rowIndex - a.rowIndex;
      const comparison = compareSitatanRecords(a, b, sortColumn);
      const directedComparison = sortDirection === 'asc' ? comparison : -comparison;
      return directedComparison || b.rowIndex - a.rowIndex;
    });
  }, [filterType, filterYear, records, search, showCancelled, sortColumn, sortDirection]);
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const activePage = Math.min(currentPage, pageCount);
  const pageStartIndex = (activePage - 1) * pageSize;
  const displayedRecords = filteredRecords.slice(pageStartIndex, pageStartIndex + pageSize);

  const handleSort = (column: SitatanSortColumn) => {
    if (sortColumn === column) {
      setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const sortableHeader = (
    label: string,
    column: SitatanSortColumn,
    className: string,
  ) => {
    const isActive = sortColumn === column;
    return (
      <th
        aria-sort={isActive ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}
        className={className}
      >
        <button type="button" className="inline-flex items-center gap-1" onClick={() => handleSort(column)}>
          {label}
          {isActive
            ? sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
            : <ArrowUpDown className="h-3 w-3" />}
        </button>
      </th>
    );
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [filterType, filterYear, search, showCancelled]);

  const openNew = () => {
    setEditing(null);
    setSourceId('');
    setDraft(emptyDraft());
    setDialogOpen(true);
  };

  const openEdit = (record: SitatanRecord) => {
    setEditing(record);
    setSourceId(record.sourceId);
    const recordDraft = draftFromRecord(record, skGeneratorBySitatanId.get(record.id));
    if (record.type === 'Surat Keputusan' && record.status.toLocaleLowerCase('id') === 'batal') {
      recordDraft.skStatus = 'Berlaku';
    }
    setDraft(recordDraft);
    setDialogOpen(true);
  };

  const openDuplicate = (record: SitatanRecord) => {
    if (record.type === 'Surat Keputusan') {
      openSKAmendment(record);
      return;
    }
    setEditing(null);
    setSourceId(record.id);
    setDraft({
      ...draftFromRecord(record, skGeneratorBySitatanId.get(record.id)),
      documentUrl: '',
    });
    setDialogOpen(true);
  };

  const openSKAmendment = (record: SitatanRecord) => {
    const generatorRecord = skGeneratorBySitatanId.get(record.id);
    if (!generatorRecord) {
      toast({
        title: 'Detail SK tidak tersedia',
        description: 'SK ini belum memiliki data lengkap pada sheet generator, sehingga belum dapat dijadikan dasar perubahan.',
        variant: 'destructive',
      });
      return;
    }

    const rootSKId = record.rootSKId || record.id;
    const changeNumber = Math.max(
      0,
      ...skRecords
        .filter((item) => (item.rootSKId || item.id) === rootSKId)
        .map((item) => item.changeNumber),
    ) + 1;
    const inheritedDraft = draftFromRecord(record, generatorRecord);
    setEditing(null);
    setSourceId('');
    setDraft({
      ...inheritedDraft,
      insert: false,
      date: today(),
      documentUrl: '',
      skAction: 'Perubahan',
      parentSKId: record.id,
      rootSKId,
      changeNumber,
      changeReason: '',
      changeScope: 'Sebagian',
      skStatus: 'Berlaku',
    });
    setFilterYear(currentYear());
    setFilterType('Surat Keputusan');
    setDialogOpen(true);
  };

  const selectSKParent = (parentId: string) => {
    const parent = availableSKParents.find((record) => record.id === parentId);
    const generatorRecord = parent && skGeneratorBySitatanId.get(parent.id);
    if (!parent || !generatorRecord) {
      setDraft((current) => ({ ...current, parentSKId: '', rootSKId: '', changeNumber: 0 }));
      return;
    }

    const inheritedDraft = draftFromRecord(parent, generatorRecord);
    const rootSKId = parent.rootSKId || parent.id;
    const changeNumber = Math.max(
      0,
      ...skRecords
        .filter((item) => (item.rootSKId || item.id) === rootSKId)
        .map((item) => item.changeNumber),
    ) + 1;
    setDraft((current) => ({
      ...current,
      body: inheritedDraft.body,
      organik: inheritedDraft.organik,
      mitra: inheritedDraft.mitra,
      startDate: inheritedDraft.startDate,
      endDate: inheritedDraft.endDate,
      skDetails: inheritedDraft.skDetails,
      insert: false,
      date: today(),
      documentUrl: '',
      parentSKId: parent.id,
      rootSKId,
      changeNumber,
      skStatus: 'Berlaku',
    }));
  };

  const updateSKDetails = (patch: Partial<SitatanSKDetails>) => {
    setDraft((current) => ({
      ...current,
      body: patch.tentang ?? current.body,
      skDetails: { ...current.skDetails, ...patch },
    }));
  };

  const downloadTemplate = async (record: SitatanRecord) => {
    if (!user?.sitatanToken) {
      toast({
        title: 'Sesi Sitatan tidak tersedia',
        description: 'Keluar dari KECAP MAJA lalu masuk kembali sebelum mengunduh template.',
        variant: 'destructive',
      });
      return;
    }
    if (!record.number || !record.date) {
      toast({
        title: 'Data surat belum lengkap',
        description: 'Nomor dan tanggal surat harus tersedia untuk mengisi template.',
        variant: 'destructive',
      });
      return;
    }

    setDownloadingRecordId(record.id);
    try {
      const { data, error } = await supabase.functions.invoke<Blob>('google-sheets', {
        body: {
          operation: 'sitatan-download-template',
          spreadsheetId: sitatanSpreadsheetId,
          sessionToken: user.sitatanToken,
          module: 'sitatan',
          rowIndex: record.rowIndex,
          letterId: record.id,
          letterType: record.type,
        },
      });
      if (error) throw error;
      if (!(data instanceof Blob) || data.size === 0) {
        throw new Error('Template Word yang diterima kosong atau formatnya tidak sesuai.');
      }

      const placeholders: Record<string, string> = {
        Nomor: record.number,
        Tanggal: displayDate(record.date),
        isi_surat: record.body,
        tempat_tujuan: record.destination,
        tanggal_mulai: record.startDate ? displayDate(record.startDate) : '',
        tanggal_selesai: record.endDate ? displayDate(record.endDate) : '',
        perihal: record.subject,
        kepada: record.recipient,
        sifat: record.nature,
      };
      let bast: { formData: SitatanBastFormData } | undefined;
      if (record.type === SITATAN_BAST_TYPE) {
        if (!record.bastFormData) {
          throw new Error('Data formulir Serah Terima belum tersedia pada spreadsheet.');
        }
        const bastDate = getSitatanBastDatePlaceholders(record.date);
        Object.assign(placeholders, {
          hari: bastDate.hari,
          'tanggal huruf': bastDate['tanggal huruf'],
          tanggal: bastDate.tanggal,
        });
        if (record.bastFormData.formType === 'Persediaan') {
          Object.assign(placeholders, {
            pihak1: record.bastFormData.persediaan.pihak1Nama,
            jabatan1: record.bastFormData.persediaan.pihak1Jabatan,
            nip1: record.bastFormData.persediaan.pihak1Nip,
            pihak2: record.bastFormData.persediaan.pihak2Nama,
            jabatan2: record.bastFormData.persediaan.pihak2Jabatan,
            nip2: record.bastFormData.persediaan.pihak2Nip,
          });
        } else {
          Object.assign(placeholders, {
            pihak2: record.bastFormData.bmn.pihak2Nama,
            nip2: record.bastFormData.bmn.pihak2Nip,
            jabatan2: record.bastFormData.bmn.pihak2Jabatan,
          });
        }
        bast = { formData: record.bastFormData };
      }
      const documentBlob = await renderSitatanDocxTemplate(data, placeholders, bast);
      const downloadUrl = URL.createObjectURL(documentBlob);
      const link = document.createElement('a');
      const fileName = `${record.type}_${record.number}`
        .replace(/[<>:"/\\|?*]/g, '-');
      link.href = downloadUrl;
      link.download = `${fileName}.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat mengunduh template.';
      console.error('[Sitatan] Gagal mengunduh template:', error);
      toast({ title: 'Gagal mengunduh template', description: message, variant: 'destructive' });
    } finally {
      setDownloadingRecordId(null);
    }
  };

  const saveDraft = async () => {
    if (!user?.username || !user.sitatanToken) {
      toast({
        title: 'Sesi Sitatan tidak tersedia',
        description: 'Keluar dari KECAP MAJA lalu masuk kembali, dan pastikan akun Sitatan terdaftar untuk Satker ini.',
        variant: 'destructive',
      });
      return;
    }
    if (!sitatanSpreadsheetId) {
      toast({
        title: 'Spreadsheet Sitatan belum dikonfigurasi',
        description: `Isi ID pada satker_config kolom AG (sitatan_sheet) untuk Satker ${user.satker}.`,
        variant: 'destructive',
      });
      return;
    }
    if (draft.type === 'Surat Keputusan' && !skSpreadsheetId) {
      toast({
        title: 'Spreadsheet generator SK belum dikonfigurasi',
        description: `Isi ID pada satker_config untuk modul SK pada Satker ${user.satker}.`,
        variant: 'destructive',
      });
      return;
    }
    if (draft.type !== 'Surat Keputusan' && draft.type !== SITATAN_BAST_TYPE && !draft.body.trim()) {
      toast({ title: 'Isi Surat wajib diisi', variant: 'destructive' });
      return;
    }
    if (draft.type === SITATAN_BAST_TYPE) {
      const bastData = draft.bastFormData;
      if (!bastData) {
        toast({ title: 'Data Serah Terima belum lengkap', description: 'Pilih formulir dan lengkapi data barang.', variant: 'destructive' });
        return;
      }
      const requiredFields = bastData.formType === 'Persediaan'
        ? [
          bastData.persediaan.pihak1Nama,
          bastData.persediaan.pihak1Jabatan,
          bastData.persediaan.pihak1Nip,
          bastData.persediaan.pihak2Nama,
          bastData.persediaan.pihak2Jabatan,
          bastData.persediaan.pihak2Nip,
          ...bastData.persediaan.items.flatMap((item) => [
            item.namaBarang, item.kodeBarang, item.satuan, item.volume,
          ]),
        ]
        : [
          bastData.bmn.pihak2Nama,
          bastData.bmn.pihak2Nip,
          bastData.bmn.pihak2Jabatan,
          ...bastData.bmn.items.flatMap((item) => [
            item.jenisBarang, item.merk, item.type, item.tahunPerolehan, item.nup,
          ]),
        ];
      if (requiredFields.some((value) => !value.trim())) {
        toast({
          title: 'Lengkapi data Serah Terima',
          description: 'Seluruh data pihak dan kolom barang pada formulir terpilih wajib diisi.',
          variant: 'destructive',
        });
        return;
      }
    }
    if (draft.type === 'Surat Keputusan') {
      const details = draft.skDetails;
      if (!details.tentang.trim()) {
        toast({ title: 'Tentang wajib diisi', variant: 'destructive' });
        return;
      }
      if (!details.menimbang1.trim()) {
        toast({ title: 'Menimbang kesatu wajib diisi', variant: 'destructive' });
        return;
      }
      if (!details.menimbang2.trim()) {
        toast({ title: 'Menimbang kedua wajib diisi', variant: 'destructive' });
        return;
      }
      if (!details.kesatu.trim()) {
        toast({ title: 'Memutuskan Kesatu wajib diisi', variant: 'destructive' });
        return;
      }
      if (!details.kegiatan.length || details.kegiatan.some((activity) =>
        !activity.namaKegiatan.trim()
        || !activity.bebanAnggaran.trim()
        || !activity.harga.trim()
        || !activity.satuan.trim())) {
        toast({
          title: 'Lengkapi kegiatan dan pembebanan',
          description: 'Setiap kegiatan harus memiliki nama, beban anggaran, harga, dan satuan.',
          variant: 'destructive',
        });
        return;
      }
      if (hasDuplicateSKActivityNames(details.kegiatan)) {
        toast({
          title: 'Nama kegiatan tidak boleh duplikat',
          description: 'Pilih kegiatan yang berbeda pada setiap baris.',
          variant: 'destructive',
        });
        return;
      }
      if (!draft.startDate || !draft.endDate || draft.endDate < draft.startDate) {
        toast({
          title: 'Tanggal kegiatan tidak valid',
          description: 'Tanggal mulai dan tanggal selesai wajib diisi; tanggal selesai tidak boleh lebih awal.',
          variant: 'destructive',
        });
        return;
      }
      if (!draft.date || (draft.skAction === 'Penetapan' && draft.date > draft.startDate)) {
        toast({
          title: 'Tanggal SK tidak valid',
          description: 'Untuk SK Penetapan, Tanggal Mulai Kegiatan harus sama atau setelah tanggal SK.',
          variant: 'destructive',
        });
        return;
      }
      if (!details.organik.length && !details.mitra.length) {
        toast({
          title: 'Pilih minimal satu personel',
          description: 'Pilih minimal satu orang dari Organik atau Mitra Statistik.',
          variant: 'destructive',
        });
        return;
      }
      if (!details.pembuatDaftar) {
        toast({
          title: 'Pembuat Daftar wajib dipilih',
          description: 'Pilih Pembuat Daftar dari master Organik.',
          variant: 'destructive',
        });
        return;
      }
      if (draft.skAction === 'Perubahan') {
        const parent = records.find((record) => record.id === draft.parentSKId);
        const parentIsEligible = parent
          && parent.type === 'Surat Keputusan'
          && parent.status.toLocaleLowerCase('id') !== 'batal'
          && parent.skStatus !== 'Digantikan'
          && (Boolean(editing) || availableSKParents.some((record) => record.id === parent.id));
        if (!parentIsEligible) {
          toast({
            title: 'Pilih SK induk yang masih dapat diubah',
            description: 'Perubahan hanya dapat dibuat dari SK aktif terakhir dalam riwayat.',
            variant: 'destructive',
          });
          return;
        }
        if (!draft.changeReason.trim()) {
          toast({ title: 'Alasan perubahan wajib diisi', variant: 'destructive' });
          return;
        }
        if (draft.changeScope !== 'Sebagian' && draft.changeScope !== 'Seluruh') {
          toast({ title: 'Pilih cakupan perubahan', variant: 'destructive' });
          return;
        }
      }
    }
    if (requiresArchiveCode(draft.type) && (!draft.archiveCode || !draft.archiveSubcode)) {
      toast({ title: 'Pilih klasifikasi arsip', description: 'Kode dan subkode arsip diperlukan untuk nomor surat ini.', variant: 'destructive' });
      return;
    }
    if (NATURE_REQUIRED_TYPES.has(draft.type) && !draft.nature) {
      toast({ title: 'Sifat surat wajib dipilih', variant: 'destructive' });
      return;
    }
    if (SUBJECT_REQUIRED_TYPES.has(draft.type) && !draft.subject.trim()) {
      toast({ title: 'Perihal wajib diisi', variant: 'destructive' });
      return;
    }
    if (RECIPIENT_REQUIRED_TYPES.has(draft.type) && !draft.recipient.trim()) {
      toast({ title: 'Kepada wajib diisi', variant: 'destructive' });
      return;
    }
    if (draft.type === 'Nota Dinas/Memorandum' && !draft.sender.trim()) {
      toast({ title: 'Dari wajib diisi', variant: 'destructive' });
      return;
    }
    if (draft.type === TASK_ORDER_TYPE && (!draft.startDate || !draft.endDate || !draft.destination.trim())) {
      toast({ title: 'Lengkapi tanggal dan tempat tujuan', description: 'Surat Perintah/Surat Tugas memerlukan tanggal mulai, tanggal selesai, dan tempat tujuan.', variant: 'destructive' });
      return;
    }
    if (draft.insert) {
      const manualDate = parseISO(draft.date);
      const validDate = !Number.isNaN(manualDate.getTime()) && format(manualDate, 'yyyy-MM-dd') === draft.date;
      const withinCurrentYear = draft.date >= `${currentYear()}-01-01` && draft.date <= today();
      const unchangedExistingDate = Boolean(editing && draft.date === editing.date);
      if (!validDate || (!withinCurrentYear && !unchangedExistingDate)) {
        toast({
          title: 'Tanggal Surat Sisip tidak valid',
          description: `Pilih tanggal dalam tahun berjalan (${currentYear()}) yang tidak melewati hari ini.`,
          variant: 'destructive',
        });
        return;
      }
    }
    if (draft.documentUrl.trim() && !isHttpUrl(draft.documentUrl.trim())) {
      toast({ title: 'Tautan dokumen tidak valid', description: 'Gunakan tautan yang diawali http:// atau https://.', variant: 'destructive' });
      return;
    }

    const registryDraft = sitatanDraftForRegistry(draft);
    let registryCommitted = false;
    setIsSaving(true);
    try {
      if (registryDraft.type === 'Surat Keputusan') {
        await ensureSitatanSKHeaders(sitatanSpreadsheetId, user.sitatanToken);
      }
      if (registryDraft.type === SITATAN_BAST_TYPE) {
        await ensureSitatanBastHeaders(sitatanSpreadsheetId, user.sitatanToken);
      }

      if (editing) {
        const record = {
          id: editing.id,
          year: editing.year,
          serial: editing.serial,
          number: editing.number,
          date: draft.insert ? draft.date : editing.date,
          creator: editing.creator,
          createdAt: editing.createdAt,
          sourceId: editing.sourceId,
        };
        const updateRow = createSheetRow(registryDraft, record);
        const updates = [
          { range: `DARI_WEB!F${editing.rowIndex}:F${editing.rowIndex}`, values: [[updateRow[5]]] },
          { range: `DARI_WEB!G${editing.rowIndex}:V${editing.rowIndex}`, values: [updateRow.slice(6, 22)] },
          { range: `DARI_WEB!Y${editing.rowIndex}:Z${editing.rowIndex}`, values: [updateRow.slice(24, 26)] },
        ];
        if (registryDraft.type === 'Surat Keputusan') {
          updates.push({
            range: `DARI_WEB!AF${editing.rowIndex}:AL${editing.rowIndex}`,
            values: [updateRow.slice(31, 38)],
          });
        }
        if (registryDraft.type === SITATAN_BAST_TYPE) {
          updates.push({
            range: `DARI_WEB!AM${editing.rowIndex}:AN${editing.rowIndex}`,
            values: [updateRow.slice(38, 40)],
          });
        }
        if (editing.status.toLocaleLowerCase('id') === 'batal') {
          updates.push({
            range: `DARI_WEB!AB${editing.rowIndex}:AB${editing.rowIndex}`,
            values: [[updateRow[27]]],
          });
        }
        await writeSheet({
          spreadsheetId: sitatanSpreadsheetId,
          operation: 'batch-update',
          updates,
          module: 'sitatan',
        }, user.sitatanToken);
        registryCommitted = true;
        if (registryDraft.type === 'Surat Keputusan') {
          await saveSKGeneratorRow(skSpreadsheetId, user.sitatanToken, registryDraft, record);
          if (registryDraft.skAction === 'Perubahan') {
            const parent = records.find((item) => item.id === registryDraft.parentSKId);
            if (!parent) throw new Error('SK induk tidak ditemukan untuk memperbarui status riwayat.');
            await updateSKParentStatus(
              sitatanSpreadsheetId,
              user.sitatanToken,
              parent,
              registryDraft.changeScope === 'Seluruh' ? 'Digantikan' : 'Diubah sebagian',
            );
          }
        }
      } else {
        const unitCode = requiresUnitCode(registryDraft.type)
          ? getSitatanUnitCode(user.satker)
          : '';
        const year = currentYear();
        const { data: reservation, error: reservationError } = await supabase.functions.invoke('google-sheets', {
          body: {
            operation: 'sitatan-reserve-number',
            spreadsheetId: sitatanSpreadsheetId,
            sessionToken: user.sitatanToken,
            module: 'sitatan',
            year: Number(year),
            letterType: registryDraft.type,
            archiveCode: requiresArchiveCode(registryDraft.type) ? registryDraft.archiveCode : '',
            archiveSubcode: requiresArchiveCode(registryDraft.type) ? registryDraft.archiveSubcode : '',
          },
        });
        if (reservationError) await throwFunctionError(reservationError);
        if (typeof reservation?.serial !== 'number' || !Number.isSafeInteger(reservation.serial) || reservation.serial < 1) {
          throw new Error('Backend tidak mengembalikan nomor Sitatan yang valid.');
        }
        const serial = reservation.serial;
        const number = formatSitatanNumber(
          registryDraft.type,
          serial,
          year,
          unitCode,
          registryDraft.archiveCode,
          registryDraft.archiveSubcode,
          registryDraft.nature,
        );
        const record = {
          id: crypto.randomUUID(),
          year,
          serial: String(serial),
          number,
          date: registryDraft.insert ? registryDraft.date : today(),
          creator: user.username,
          createdAt: new Date().toISOString(),
          sourceId,
        };
        let recordDraft = registryDraft;
        if (registryDraft.type === 'Surat Keputusan') {
          if (registryDraft.skAction === 'Perubahan') {
            const parent = records.find((item) => item.id === registryDraft.parentSKId);
            if (!parent) throw new Error('SK induk tidak ditemukan; perubahan tidak dapat disimpan.');
            const rootSKId = parent.rootSKId || parent.id;
            const changeNumber = Math.max(
              0,
              ...skRecords
                .filter((item) => (item.rootSKId || item.id) === rootSKId)
                .map((item) => item.changeNumber),
            ) + 1;
            recordDraft = {
              ...registryDraft,
              rootSKId,
              changeNumber,
              skStatus: 'Berlaku',
            };
          } else {
            recordDraft = {
              ...registryDraft,
              parentSKId: '',
              rootSKId: record.id,
              changeNumber: 0,
              changeReason: '',
              changeScope: '',
              skStatus: 'Berlaku',
            };
          }
        }
        const row = createSheetRow(recordDraft, record);
        const expectedColumns = SITATAN_HEADERS.length
          + (registryDraft.type === 'Surat Keputusan' || registryDraft.type === SITATAN_BAST_TYPE
            ? SITATAN_SK_HEADERS.length
            : 0)
          + (registryDraft.type === SITATAN_BAST_TYPE ? SITATAN_BAST_HEADERS.length : 0);
        if (row.length !== expectedColumns) {
          throw new Error('Struktur data surat tidak sesuai dengan header spreadsheet.');
        }
        try {
          await writeSheet({
            spreadsheetId: sitatanSpreadsheetId,
            operation: 'append',
            range: registryDraft.type === SITATAN_BAST_TYPE
              ? 'DARI_WEB!A:AN'
              : registryDraft.type === 'Surat Keputusan' ? 'DARI_WEB!A:AL' : 'DARI_WEB!A:AE',
            values: [row],
            module: 'sitatan',
          }, user.sitatanToken);
          registryCommitted = true;
        } catch (error) {
          const detail = error instanceof Error ? ` ${error.message}` : '';
          throw new Error(`Nomor ${number} sudah dicadangkan dan tidak akan digunakan ulang, tetapi hasil simpan perlu diperiksa sebelum mencoba lagi.${detail}`);
        }
        if (registryDraft.type === 'Surat Keputusan') {
          try {
            await saveSKGeneratorRow(skSpreadsheetId, user.sitatanToken, recordDraft, record);
            if (recordDraft.skAction === 'Perubahan') {
              const parent = records.find((item) => item.id === recordDraft.parentSKId);
              if (!parent) throw new Error('SK induk tidak ditemukan untuk memperbarui status riwayat.');
              await updateSKParentStatus(
                sitatanSpreadsheetId,
                user.sitatanToken,
                parent,
                recordDraft.changeScope === 'Seluruh' ? 'Digantikan' : 'Diubah sebagian',
              );
            }
          } catch (error) {
            const detail = error instanceof Error ? error.message : 'Kesalahan tidak diketahui.';
            let savedRecord: SitatanRecord | undefined;
            try {
              await loadData();
              const { values } = await readSheetValues({
                spreadsheetId: sitatanSpreadsheetId,
                range: 'DARI_WEB!A:AN',
                preferSupabase: true,
                sessionToken: user.sitatanToken,
                module: 'sitatan',
              });
              savedRecord = parseSitatanRows(values).find((item) => item.id === record.id);
            } catch (refreshError) {
              console.error('[Sitatan] Gagal memeriksa nomor SK yang sudah tersimpan:', refreshError);
            }

            if (savedRecord) {
              setEditing(savedRecord);
              setSourceId(savedRecord.sourceId);
              setDraft(recordDraft);
              setFilterYear(savedRecord.year);
              setFilterType(savedRecord.type);
              toast({
                title: 'Nomor tersimpan, detail SK belum tersinkron',
                description: `${detail} Data form dipertahankan; simpan kembali untuk mencoba sinkronisasi tanpa membuat nomor baru.`,
                variant: 'destructive',
              });
            } else {
              setDialogOpen(false);
              setEditing(null);
              setSourceId('');
              toast({
                title: 'Nomor mungkin sudah tersimpan',
                description: `Nomor ${number} telah dicadangkan. Detail SK gagal disimpan: ${detail} Jangan kirim ulang sebelum memeriksa daftar SiTaTaN.`,
                variant: 'destructive',
              });
            }
            return;
          }
        }
        setFilterYear(year);
        setFilterType(registryDraft.type);
      }

      const refreshed = await loadData();
      setDialogOpen(false);
      setEditing(null);
      setSourceId('');
      if (refreshed) {
        toast({
          title: isEditingCancelled ? 'Surat diaktifkan kembali' : editing ? 'Surat diperbarui' : 'Surat tersimpan',
          description: isEditingCancelled
            ? `Perubahan disimpan dan surat aktif kembali dengan nomor ${editing?.number}.`
            : editing ? 'Perubahan berhasil disimpan.' : 'Nomor resmi telah ditetapkan dan dicatat.',
        });
      } else {
        toast({
          title: 'Data tersimpan, daftar belum diperbarui',
          description: 'Jangan simpan ulang. Muat kembali halaman untuk memeriksa surat yang sudah tersimpan.',
          variant: 'destructive',
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan surat.';
      console.error('[Sitatan] Gagal menyimpan surat:', error);
      toast({
        title: registryCommitted && registryDraft.type === 'Surat Keputusan'
          ? 'Data SiTaTaN tersimpan, sinkronisasi detail SK gagal'
          : 'Gagal menyimpan surat',
        description: registryCommitted && registryDraft.type === 'Surat Keputusan'
          ? `${message} Data form tetap terbuka; simpan kembali untuk mencoba sinkronisasi tanpa mengubah nomor.`
          : message,
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const cancelLetter = async () => {
    if (!cancelTarget || !user?.username || !user.sitatanToken || !cancelReason.trim()) return;
    let cancellationCommitted = false;
    setIsSaving(true);
    try {
      if (cancelTarget.type === 'Surat Keputusan') {
        await ensureSitatanSKHeaders(sitatanSpreadsheetId, user.sitatanToken);
      }
      const updates = [{
        range: `DARI_WEB!AB${cancelTarget.rowIndex}:AE${cancelTarget.rowIndex}`,
        values: [['Batal', cancelReason.trim(), user.username, new Date().toISOString()]],
      }];
      if (cancelTarget.type === 'Surat Keputusan') {
        updates.push({
          range: `DARI_WEB!AL${cancelTarget.rowIndex}:AL${cancelTarget.rowIndex}`,
          values: [['Dibatalkan']],
        });
      }
      await writeSheet({
        spreadsheetId: sitatanSpreadsheetId,
        operation: 'batch-update',
        updates,
        module: 'sitatan',
      }, user.sitatanToken);
      cancellationCommitted = true;
      if (cancelTarget.type === 'Surat Keputusan' && cancelTarget.parentSKId) {
        const parent = records.find((record) => record.id === cancelTarget.parentSKId);
        if (!parent) throw new Error('SK induk tidak ditemukan untuk memulihkan status riwayat.');
        await updateSKParentStatus(sitatanSpreadsheetId, user.sitatanToken, parent, 'Berlaku');
      }
      const refreshed = await loadData();
      setCancelTarget(null);
      setCancelReason('');
      if (refreshed) {
        toast({ title: 'Nomor dibatalkan', description: 'Surat tetap tersimpan dan nomor tidak akan digunakan ulang.' });
      } else {
        toast({
          title: 'Pembatalan tersimpan, daftar belum diperbarui',
          description: 'Jangan ulangi pembatalan. Muat kembali halaman untuk memeriksa status surat.',
          variant: 'destructive',
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat membatalkan surat.';
      console.error('[Sitatan] Gagal membatalkan surat:', error);
      if (cancellationCommitted) {
        await loadData();
        toast({
          title: 'Pembatalan tersimpan, status riwayat perlu diperiksa',
          description: `${message} Muat ulang halaman sebelum melanjutkan perubahan SK.`,
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Gagal membatalkan surat', description: message, variant: 'destructive' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const isEditingCancelled = editing?.status.toLocaleLowerCase('id') === 'batal';
  const canManage = (record: SitatanRecord) =>
    record.creator === user?.username || user?.role.toLocaleLowerCase('id').includes('admin') === true;
  const amendmentParent = draft.skAction === 'Perubahan'
    ? skRecords.find((record) => record.id === draft.parentSKId)
    : undefined;
  const amendmentParentDetails = amendmentParent
    ? skGeneratorBySitatanId.get(amendmentParent.id)
    : undefined;
  const amendmentDifferences = amendmentParentDetails ? [
    ['Tentang', amendmentParentDetails.details.tentang, draft.skDetails.tentang],
    ['Menimbang kesatu', amendmentParentDetails.details.menimbang1, draft.skDetails.menimbang1],
    ['Menimbang kedua', amendmentParentDetails.details.menimbang2, draft.skDetails.menimbang2],
    ['Menimbang ketiga', amendmentParentDetails.details.menimbang3, draft.skDetails.menimbang3],
    ['Menimbang keempat', amendmentParentDetails.details.menimbang4, draft.skDetails.menimbang4],
    ['Memutuskan kesatu', amendmentParentDetails.details.kesatu, draft.skDetails.kesatu],
    ['Kegiatan dan pembebanan', formatSKActivities(amendmentParentDetails.details.kegiatan), formatSKActivities(draft.skDetails.kegiatan)],
    ['Jangka waktu', `${amendmentParentDetails.startDate} – ${amendmentParentDetails.endDate}`, `${draft.startDate} – ${draft.endDate}`],
    ['Organik', amendmentParentDetails.details.organik.join('; '), draft.skDetails.organik.join('; ')],
    ['Mitra Statistik', amendmentParentDetails.details.mitra.join('; '), draft.skDetails.mitra.join('; ')],
    ['Pembuat daftar', amendmentParentDetails.details.pembuatDaftar, draft.skDetails.pembuatDaftar],
  ].filter(([, previous, current]) => previous.trim() !== current.trim()) : [];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><FileText className="h-6 w-6" /> Sitatan</h1>
          <p className="text-sm text-muted-foreground">Sistem Pencatatan Tata Naskah (Si Tatan) merupakan salah satu upaya dalam mendukung Reformasi Birokrasi BPS, dimana salah satu langkah implementasi RB yang disarankan oleh KemenPAN-RB di BPS adalah dengan mengarsipkan dokumen naskah dinas.</p>
        </div>
        <Button onClick={openNew}>
          <Plus className="mr-2 h-4 w-4" /> Tambah
        </Button>
      </div>

      {loadError && (
        <Alert variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}
      {!loadError && !user?.sitatanToken && (
        <Alert>
          <AlertDescription>
            Sesi login ini belum memiliki token Sitatan. Keluar dari KECAP MAJA lalu masuk kembali, dan pastikan akun Sitatan terdaftar untuk Satker ini.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Daftar Surat Keluar</CardTitle>
          <CardDescription>Nomor resmi dibuat saat surat pertama kali disimpan. Nomor yang dibatalkan tetap tercatat.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select value={filterYear} onValueChange={setFilterYear}>
              <SelectTrigger aria-label="Filter tahun"><SelectValue placeholder="Tahun" /></SelectTrigger>
              <SelectContent>
                {yearOptions.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger aria-label="Filter jenis surat"><SelectValue placeholder="Jenis surat" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua jenis surat</SelectItem>
                {SITATAN_TYPES.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nomor, perihal, penerima..." className="pl-9" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="sitatan-show-cancelled"
              checked={showCancelled}
              onCheckedChange={(checked) => setShowCancelled(checked === true)}
              aria-label="Tampilkan Status Batal"
            />
            <Label htmlFor="sitatan-show-cancelled" className="cursor-pointer text-xs text-muted-foreground">
              Tampilkan Status Batal
            </Label>
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Memuat daftar Sitatan...</p>
          ) : filteredRecords.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Belum ada surat untuk filter ini.</p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border shadow-sm">
                <table className="w-full min-w-[1100px] table-fixed text-sm">
                  <thead className="bg-primary/10">
                    <tr className="border-b border-primary/20 text-left text-xs font-semibold uppercase tracking-wide text-foreground">
                      <th className="w-14 rounded-tl-lg p-3 text-center">No.</th>
                      {sortableHeader('Jenis Surat', 'type', 'w-[120px] p-3')}
                      {sortableHeader('Naskah Dinas', 'subject', 'w-[32%] p-3')}
                      {sortableHeader('Nomor', 'number', 'w-[15%] p-3')}
                      {sortableHeader('Tanggal', 'date', 'w-[14%] p-3')}
                      {sortableHeader('Kepada', 'recipient', 'w-[11%] p-3')}
                      <th className="w-[190px] rounded-tr-lg p-3 text-left">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedRecords.map((record, index) => {
                      const isCancelled = record.status.toLocaleLowerCase('id') === 'batal';
                      const generatedSK = record.type === 'Surat Keputusan'
                        ? skGeneratorBySitatanId.get(record.id)
                        : undefined;
                      const parentSK = record.parentSKId
                        ? skRecords.find((item) => item.id === record.parentSKId)
                        : undefined;
                      const canAmendSK = availableSKParents.some((item) => item.id === record.id);
                      const hasActiveSKChild = skRecords.some((item) =>
                        item.parentSKId === record.id && item.status.toLocaleLowerCase('id') !== 'batal');
                      const hasActiveSiblingSK = Boolean(record.parentSKId) && skRecords.some((item) =>
                        item.id !== record.id
                        && item.parentSKId === record.parentSKId
                        && item.status.toLocaleLowerCase('id') !== 'batal');
                      const canReactivateSK = !hasActiveSKChild && !hasActiveSiblingSK;
                      return (
                        <tr
                          key={record.id}
                          className={`border-b border-border/70 align-top transition-colors hover:bg-primary/5 ${isCancelled ? 'bg-muted/40 text-muted-foreground' : 'even:bg-muted/20'}`}
                        >
                          <td className="p-3 text-center text-xs tabular-nums text-muted-foreground">
                            {pageStartIndex + index + 1}
                          </td>
                          <td className="max-w-[120px] whitespace-normal break-words p-3">
                            {record.type}
                            {record.type === 'Surat Keputusan' && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                <Badge variant="outline">
                                  {record.skAction === 'Perubahan'
                                    ? `Perubahan ke-${record.changeNumber}`
                                    : 'Penetapan'}
                                </Badge>
                                {record.skStatus && record.skStatus !== 'Berlaku' && (
                                  <Badge variant={record.skStatus === 'Digantikan' ? 'secondary' : 'outline'}>
                                    {record.skStatus}
                                  </Badge>
                                )}
                                {parentSK && (
                                  <span className="basis-full text-xs text-muted-foreground">
                                    Induk: {parentSK.number}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="font-medium">{getSitatanNaskahDinas(record)}</div>
                            {record.eSign && <Badge variant="outline" className="mt-2">e-sign</Badge>}
                            {isCancelled && (
                              <div className="mt-2">
                                <Badge variant="destructive">Batal</Badge>
                                {record.cancellationReason && (
                                  <div className="mt-1 max-w-[220px] text-xs">{record.cancellationReason}</div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap p-3 font-medium">{record.number || '—'}</td>
                          <td className="whitespace-nowrap p-3">
                            <div>{displayDate(record.date)}</div>
                            <div className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                              ({record.creator || '—'})
                            </div>
                          </td>
                          <td className="max-w-[260px] whitespace-pre-wrap p-3">{record.recipient || '—'}</td>
                          <td className="whitespace-nowrap p-2 text-left">
                            {record.type === 'Surat Keputusan' ? (
                              <div className="flex flex-col items-start gap-1">
                                <div className="flex items-center justify-start gap-0.5">
                                  {generatedSK?.documentUrl && isHttpUrl(generatedSK.documentUrl) ? (
                                    <Button
                                      asChild
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 text-primary transition-colors hover:bg-primary/10 hover:text-primary"
                                    >
                                      <a
                                        href={googleDocsDocxUrl(generatedSK.documentUrl)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label="Unduh Surat Keputusan"
                                        title="Unduh Surat Keputusan (.docx)"
                                      >
                                        <Download className="h-4 w-4" />
                                      </a>
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 text-muted-foreground"
                                      aria-label="Dokumen Surat Keputusan belum tersedia"
                                      title="Dokumen Surat Keputusan dari kolom Q belum tersedia"
                                      disabled
                                    >
                                      <Download className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {generatedSK?.documentUrl && isHttpUrl(generatedSK.documentUrl) ? (
                                    <Button
                                      asChild
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 text-primary transition-colors hover:bg-primary/10 hover:text-primary"
                                    >
                                      <a
                                        href={generatedSK.documentUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        aria-label="Buka Dokumen SK"
                                        title="Buka Dokumen SK"
                                      >
                                        <ExternalLink className="h-4 w-4" />
                                      </a>
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 text-muted-foreground"
                                      aria-label="Dokumen Surat Keputusan belum tersedia"
                                      title="Dokumen SK belum tersedia"
                                      disabled
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {canManage(record) && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label={isCancelled ? 'Edit dan aktifkan kembali SK' : 'Edit SK'}
                                      title={isCancelled
                                        ? canReactivateSK ? 'Edit dan aktifkan kembali' : 'Tidak dapat diaktifkan kembali selama ada versi SK aktif'
                                        : canAmendSK ? 'Edit SK pada nomor yang sama' : 'Hanya SK terbaru yang dapat diedit langsung'}
                                      disabled={!user?.sitatanToken || (isCancelled ? !canReactivateSK : !canAmendSK)}
                                      onClick={() => openEdit(record)}
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                                <div className="flex items-center justify-start gap-0.5">
                                  {canManage(record) && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label="Buat SK Perubahan"
                                      title={isCancelled
                                        ? 'Aktifkan kembali SK sebelum membuat perubahan'
                                        : canAmendSK ? 'Buat SK Perubahan' : 'Perubahan hanya dapat dibuat dari SK terbaru'}
                                      disabled={!user?.sitatanToken || isCancelled || !canAmendSK}
                                      onClick={() => openSKAmendment(record)}
                                    >
                                      <Plus className="h-4 w-4" />
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    aria-label="Lihat riwayat SK"
                                    title="Lihat riwayat SK"
                                    onClick={() => setHistoryRecordId(record.id)}
                                  >
                                    <History className="h-4 w-4" />
                                  </Button>
                                  {canManage(record) && !isCancelled && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label="Batalkan nomor"
                                      title={hasActiveSKChild
                                        ? 'SK induk tidak dapat dibatalkan sebelum versi perubahan dibatalkan'
                                        : 'Batalkan nomor'}
                                      disabled={!user?.sitatanToken || hasActiveSKChild}
                                      onClick={() => {
                                        setCancelTarget(record);
                                        setCancelReason('');
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col items-start gap-1">
                                <div className="flex items-center justify-start gap-0.5">
                                  {TEMPLATE_TYPES.has(record.type) ? (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 text-primary transition-colors hover:bg-primary/10 hover:text-primary"
                                      aria-label={`Unduh template ${record.type}`}
                                      title={`Unduh template ${record.type} (.docx)`}
                                      disabled={!user?.sitatanToken || downloadingRecordId !== null}
                                      onClick={() => void downloadTemplate(record)}
                                    >
                                      <Download className="h-4 w-4" />
                                    </Button>
                                  ) : (
                                    <div
                                      role="note"
                                      aria-label="BOS"
                                      title="BOS"
                                      className="inline-flex items-center rounded-md bg-red-100 px-1.5 py-1 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-300"
                                    >
                                      <span>BOS</span>
                                    </div>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    aria-label="Duplikasi surat"
                                    title="Duplikasi"
                                    onClick={() => openDuplicate(record)}
                                  >
                                    <Copy className="h-4 w-4" />
                                  </Button>
                                  {canManage(record) && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label={isCancelled ? 'Edit dan aktifkan kembali surat' : 'Edit surat'}
                                      title={isCancelled ? 'Edit dan aktifkan kembali' : 'Edit'}
                                      onClick={() => openEdit(record)}
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {canManage(record) && !isCancelled && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label="Batalkan nomor"
                                      title="Batalkan nomor"
                                      disabled={!user?.sitatanToken}
                                      onClick={() => {
                                        setCancelTarget(record);
                                        setCancelReason('');
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Label htmlFor="sitatan-page-size" className="whitespace-nowrap text-xs font-normal">
                  Baris per halaman
                </Label>
                <Select
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger id="sitatan-page-size" aria-label="Baris per halaman" className="h-8 w-[72px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                  </SelectContent>
                </Select>
                <span className="whitespace-nowrap">
                  {filteredRecords.length === 0
                    ? '0 data'
                    : `${pageStartIndex + 1}–${Math.min(pageStartIndex + pageSize, filteredRecords.length)} dari ${filteredRecords.length}`}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0"
                  aria-label="Halaman sebelumnya"
                  disabled={activePage <= 1}
                  onClick={() => setCurrentPage(activePage - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-[100px] text-center text-xs text-muted-foreground">
                  Halaman {activePage} dari {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0"
                  aria-label="Halaman berikutnya"
                  disabled={activePage >= pageCount}
                  onClick={() => setCurrentPage(activePage + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(open) => {
        if (!isSaving) setDialogOpen(open);
      }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {draft.type === 'Surat Keputusan'
                ? editing
                  ? isEditingCancelled ? 'Edit dan Aktifkan Kembali Surat Keputusan' : 'Edit Surat Keputusan'
                  : sourceId ? 'Duplikasi Surat Keputusan' : 'Tambah Surat Keputusan'
                : editing
                  ? isEditingCancelled ? 'Edit dan Aktifkan Kembali Surat Keluar' : 'Edit Surat Keluar'
                  : sourceId ? 'Duplikasi Surat Keluar' : 'Tambah Surat Keluar'}
            </DialogTitle>
            <DialogDescription>
              {!user?.sitatanToken
                ? 'Sesi Sitatan belum tersedia. Keluar dari KECAP MAJA lalu masuk kembali untuk mengaktifkan penyimpanan.'
                : 'Tanggal biasanya diisi otomatis; Surat Sisip dapat memakai tanggal manual. Nomor resmi baru ditetapkan saat disimpan.'}
            </DialogDescription>
          </DialogHeader>
          {draft.type === 'Surat Keputusan' && skGeneratorError && (
            <Alert variant="destructive">
              <AlertDescription>
                Detail Surat Keputusan pada sheet generator belum dapat dibaca: {skGeneratorError}
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Jenis Surat</Label>
              <Select
                value={draft.type}
                disabled={Boolean(editing)}
                onValueChange={(value) => {
                  if (!isSitatanType(value)) return;
                  setDraft((current) => ({
                    ...current,
                    type: value,
                    skAction: 'Penetapan',
                    parentSKId: '',
                    rootSKId: '',
                    changeNumber: 0,
                    changeReason: '',
                    changeScope: '',
                    skStatus: '',
                    bastFormData: value === SITATAN_BAST_TYPE ? emptySitatanBastFormData() : null,
                    notes: value === 'Nota Dinas/Memorandum' ? '' : current.notes,
                    ...archiveDefaultsForType(value),
                    nature: '',
                    subject: '',
                    recipient: '',
                    sender: '',
                    organik: '',
                    mitra: '',
                    startDate: '',
                    endDate: '',
                    destination: '',
                    costBearer: '',
                    eSign: false,
                    skDetails: emptySitatanSKDetails(),
                  }));
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SITATAN_TYPES.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {draft.type === 'Surat Keputusan' && (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4 sm:col-span-2">
                <div className="space-y-2">
                  <Label>Jenis SK</Label>
                  <Select
                    value={draft.skAction}
                    disabled={Boolean(editing) || (draft.skAction === 'Perubahan' && Boolean(draft.parentSKId))}
                    onValueChange={(value) => {
                      if (value !== 'Penetapan' && value !== 'Perubahan') return;
                      setDraft((current) => ({
                        ...current,
                        skAction: value,
                        parentSKId: '',
                        rootSKId: '',
                        changeNumber: 0,
                        changeReason: '',
                        changeScope: value === 'Perubahan' ? 'Sebagian' : '',
                        skStatus: value === 'Penetapan' ? 'Berlaku' : '',
                      }));
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Pilih jenis SK" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Penetapan">Penetapan Baru</SelectItem>
                      <SelectItem value="Perubahan">Perubahan atas SK</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Nomor resmi tetap dibuat oleh Sitatan saat disimpan.
                  </p>
                </div>

                {draft.skAction === 'Perubahan' && (
                  <>
                    <div className="space-y-2">
                      <Label>SK yang diubah <span className="text-destructive">*</span></Label>
                      <Combobox
                        options={availableSKParents.map((record) => ({
                          value: record.id,
                          label: `${record.number} — ${record.skAction === 'Perubahan' ? `Perubahan ke-${record.changeNumber}` : 'Penetapan'} — ${record.body || 'Tanpa Tentang'}`,
                        }))}
                        value={draft.parentSKId}
                        onValueChange={selectSKParent}
                        placeholder="Pilih SK terakhir dalam riwayat"
                        searchPlaceholder="Cari nomor atau Tentang SK..."
                        emptyText="Tidak ada SK yang dapat dijadikan induk."
                        disabled={Boolean(editing)}
                      />
                      {availableSKParents.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                          Belum ada SK aktif dengan detail lengkap yang dapat diubah.
                        </p>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Alasan perubahan <span className="text-destructive">*</span></Label>
                        <Textarea
                          value={draft.changeReason}
                          onChange={(event) => setDraft((current) => ({ ...current, changeReason: event.target.value }))}
                          placeholder="Jelaskan alasan perubahan SK"
                          rows={3}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Cakupan perubahan <span className="text-destructive">*</span></Label>
                        <Select
                          value={draft.changeScope}
                          onValueChange={(value) => {
                            if (value === 'Sebagian' || value === 'Seluruh') {
                              setDraft((current) => ({ ...current, changeScope: value }));
                            }
                          }}
                        >
                          <SelectTrigger><SelectValue placeholder="Pilih cakupan perubahan" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Sebagian">Sebagian ketentuan</SelectItem>
                            <SelectItem value="Seluruh">Seluruh SK digantikan</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          Pilih “Seluruh” hanya jika SK induk tidak lagi berlaku sama sekali.
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
              <div className="flex min-h-10 items-center gap-2">
                <Checkbox
                  id="sitatan-sisip"
                  checked={draft.insert}
                  onCheckedChange={(checked) => setDraft((current) => ({ ...current, insert: checked === true }))}
                />
                <Label htmlFor="sitatan-sisip" className="font-semibold italic text-amber-700 dark:text-amber-400">
                  Apakah termasuk Surat Sisip?
                </Label>
              </div>
              {draft.insert && (
                <div className="space-y-2">
                  <Label htmlFor="sitatan-date">Tanggal Surat <span className="text-destructive">*</span></Label>
                  <Input
                    id="sitatan-date"
                    type="date"
                    required
                    min={`${currentYear()}-01-01`}
                    max={today()}
                    value={draft.date}
                    onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))}
                  />
                </div>
              )}
            </div>

            {draft.type === 'Surat Keputusan' ? (
              <SuratKeputusanFields
                details={draft.skDetails}
                skAction={draft.skAction}
                onDetailsChange={updateSKDetails}
                startDate={draft.startDate}
                endDate={draft.endDate}
                date={draft.date}
                isInsert={draft.insert}
                onStartDateChange={(startDate) => setDraft((current) => ({ ...current, startDate }))}
                onEndDateChange={(endDate) => setDraft((current) => ({ ...current, endDate }))}
                onDateChange={(date) => setDraft((current) => ({ ...current, date }))}
                organikOptions={skOrganikOptions}
                mitraOptions={skMitraOptions}
                organikLoading={organikLoading}
                mitraLoading={mitraLoading}
                organikError={organikError ?? ''}
                mitraError={mitraError ?? ''}
                masterActivities={skMasterActivities}
                masterLoading={skMasterLoading}
                masterError={skMasterError}
              />
            ) : draft.type === SITATAN_BAST_TYPE ? (
              <SerahTerimaFields
                data={draft.bastFormData ?? emptySitatanBastFormData()}
                onChange={(bastFormData) => setDraft((current) => ({ ...current, bastFormData }))}
                organikPeople={organikData ?? []}
                organikLoading={organikLoading}
                organikError={organikError ?? ''}
              />
            ) : (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="sitatan-body">Isi Surat <span className="text-destructive">*</span></Label>
                <Textarea id="sitatan-body" value={draft.body} onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))} placeholder="Isi Surat..." rows={3} />
              </div>
            )}

            {draft.type === 'Surat Keputusan'
              && draft.skAction === 'Perubahan'
              && amendmentParent
              && amendmentParentDetails && (
                <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50/60 p-4 sm:col-span-2 dark:bg-amber-950/20">
                  <div>
                    <p className="font-semibold">Perbandingan dengan SK {amendmentParent.number}</p>
                    <p className="text-xs text-muted-foreground">
                      Periksa perbedaan berikut. SK induk tetap tersimpan sebagai versi sebelumnya.
                    </p>
                  </div>
                  {amendmentDifferences.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada perubahan dibanding SK induk.</p>
                  ) : (
                    <div className="max-h-64 space-y-3 overflow-y-auto">
                      {amendmentDifferences.map(([label, previous, current]) => (
                        <div key={label} className="grid gap-2 rounded-md border bg-background p-3 sm:grid-cols-2">
                          <p className="text-sm font-medium sm:col-span-2">{label}</p>
                          <div>
                            <p className="mb-1 text-xs font-medium text-muted-foreground">Sebelumnya</p>
                            <p className="whitespace-pre-wrap break-words text-xs">{previous || '—'}</p>
                          </div>
                          <div>
                            <p className="mb-1 text-xs font-medium text-primary">Perubahan</p>
                            <p className="whitespace-pre-wrap break-words text-xs">{current || '—'}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            {ARCHIVE_SELECTOR_TYPES.has(draft.type) && (
              <>
                <div className="space-y-2">
                  <Label>Kode Arsip <span className="text-destructive">*</span></Label>
                  <Combobox
                    options={archiveGroups}
                    value={draft.archiveCode}
                    onValueChange={(archiveCode) => setDraft((current) => ({ ...current, archiveCode, archiveSubcode: '' }))}
                    placeholder="Pilih kode arsip"
                    searchPlaceholder="Cari kode atau klasifikasi..."
                    emptyText="Kode arsip tidak ditemukan."
                  />
                </div>
                <div className="space-y-2">
                  <Label>Subkode / Klasifikasi <span className="text-destructive">*</span></Label>
                  <Combobox
                    options={subcodeOptions}
                    value={draft.archiveSubcode}
                    onValueChange={(archiveSubcode) => setDraft((current) => ({ ...current, archiveSubcode }))}
                    disabled={!draft.archiveCode}
                    placeholder="Pilih subkode"
                    searchPlaceholder="Cari subkode atau uraian..."
                    emptyText="Subkode tidak ditemukan."
                  />
                </div>
              </>
            )}

            {NATURE_REQUIRED_TYPES.has(draft.type) && draft.type !== TASK_ORDER_TYPE && (
              <div className="space-y-2">
                <Label>Sifat <span className="text-destructive">*</span></Label>
                <Select value={draft.nature} onValueChange={(nature) => setDraft((current) => ({ ...current, nature }))}>
                  <SelectTrigger><SelectValue placeholder="Pilih sifat surat" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Biasa">Biasa</SelectItem>
                    <SelectItem value="Terbatas">Terbatas</SelectItem>
                    <SelectItem value="Rahasia">Rahasia</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {draft.type === TASK_ORDER_TYPE && (
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Organik</Label>
                  <PersonMultiSelect
                    options={organikSelectOptions}
                    value={selectedOrganik}
                    onValueChange={(organik) => setDraft((current) => ({ ...current, organik: organik.join('; ') }))}
                    placeholder={organikLoading ? 'Memuat daftar Organik...' : 'Pilih Organik'}
                    loading={organikLoading}
                    type="organik"
                  />
                  {organikError && <p className="text-sm text-destructive">Gagal memuat master Organik: {organikError}</p>}
                  {!organikLoading && !organikError && organikOptions.length === 0 && <p className="text-sm text-muted-foreground">Master Organik belum berisi pilihan.</p>}
                </div>
                <div className="space-y-2">
                  <Label>Mitra</Label>
                  <PersonMultiSelect
                    options={mitraSelectOptions}
                    value={selectedMitra}
                    onValueChange={(mitra) => setDraft((current) => ({ ...current, mitra: mitra.join('; ') }))}
                    placeholder={mitraLoading ? 'Memuat daftar Mitra...' : 'Pilih Mitra'}
                    loading={mitraLoading}
                    type="mitra"
                  />
                  {mitraError && <p className="text-sm text-destructive">Gagal memuat master Mitra: {mitraError}</p>}
                  {!mitraLoading && !mitraError && mitraOptions.length === 0 && <p className="text-sm text-muted-foreground">Master Mitra belum berisi pilihan.</p>}
                </div>
                <div className="space-y-2">
                  <Label>Sifat <span className="text-destructive">*</span></Label>
                  <Select value={draft.nature} onValueChange={(nature) => setDraft((current) => ({ ...current, nature }))}>
                    <SelectTrigger><SelectValue placeholder="Pilih sifat surat" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Biasa">Biasa</SelectItem>
                      <SelectItem value="Terbatas">Terbatas</SelectItem>
                      <SelectItem value="Rahasia">Rahasia</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sitatan-subject">Perihal <span className="text-destructive">*</span></Label>
                  <Input id="sitatan-subject" value={draft.subject} onChange={(event) => setDraft((current) => ({ ...current, subject: event.target.value }))} placeholder="Perihal surat" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sitatan-start">Tanggal Mulai <span className="text-destructive">*</span></Label>
                  <Input id="sitatan-start" type="date" required value={draft.startDate} onChange={(event) => setDraft((current) => ({ ...current, startDate: event.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sitatan-end">Tanggal Selesai <span className="text-destructive">*</span></Label>
                  <Input id="sitatan-end" type="date" required value={draft.endDate} onChange={(event) => setDraft((current) => ({ ...current, endDate: event.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sitatan-destination">Tempat Tujuan <span className="text-destructive">*</span></Label>
                  <Input id="sitatan-destination" required value={draft.destination} onChange={(event) => setDraft((current) => ({ ...current, destination: event.target.value }))} placeholder="Tempat Tujuan..." />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sitatan-cost">Pembebanan Biaya</Label>
                  <Input id="sitatan-cost" value={draft.costBearer} onChange={(event) => setDraft((current) => ({ ...current, costBearer: event.target.value }))} placeholder="Pembebanan Biaya (opsional)" />
                </div>
              </div>
            )}

            {SUBJECT_REQUIRED_TYPES.has(draft.type) && draft.type !== TASK_ORDER_TYPE && (
              <div className="space-y-2">
                <Label htmlFor="sitatan-subject">Perihal <span className="text-destructive">*</span></Label>
                <Input id="sitatan-subject" value={draft.subject} onChange={(event) => setDraft((current) => ({ ...current, subject: event.target.value }))} placeholder="Perihal surat" />
              </div>
            )}
            {RECIPIENT_REQUIRED_TYPES.has(draft.type) && (
              <div className="space-y-2">
                <Label htmlFor="sitatan-recipient">Kepada <span className="text-destructive">*</span></Label>
                <Input id="sitatan-recipient" value={draft.recipient} onChange={(event) => setDraft((current) => ({ ...current, recipient: event.target.value }))} placeholder="Nama atau instansi penerima" />
              </div>
            )}
            {draft.type === 'Nota Dinas/Memorandum' && (
              <div className="space-y-2">
                <Label htmlFor="sitatan-sender">Dari <span className="text-destructive">*</span></Label>
                <Input id="sitatan-sender" value={draft.sender} onChange={(event) => setDraft((current) => ({ ...current, sender: event.target.value }))} placeholder="Asal atau unit pengirim" />
              </div>
            )}
            {draft.type !== 'Nota Dinas/Memorandum' && draft.type !== 'Surat Keputusan' && (
              <>
                {RECIPIENT_NOTES_LAYOUT_TYPES.has(draft.type) ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="sitatan-notes" className="leading-5">Catatan</Label>
                      <div className="flex items-center gap-2">
                        <Checkbox id="sitatan-esign" checked={draft.eSign} onCheckedChange={(checked) => setDraft((current) => ({ ...current, eSign: checked === true }))} />
                        <Label htmlFor="sitatan-esign" className="whitespace-nowrap text-xs">Gunakan eTTD / e-sign</Label>
                      </div>
                    </div>
                    <Textarea id="sitatan-notes" value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Catatan (opsional)..." rows={1} className="h-10 min-h-0 resize-y" />
                  </div>
                ) : (
                  <>
                    <div className="flex min-h-10 items-center gap-2">
                      <Checkbox id="sitatan-esign" checked={draft.eSign} onCheckedChange={(checked) => setDraft((current) => ({ ...current, eSign: checked === true }))} />
                      <Label htmlFor="sitatan-esign">Apakah menggunakan eTTD / e-sign?</Label>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="sitatan-notes">Catatan</Label>
                      <Textarea id="sitatan-notes" value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Catatan (opsional)..." rows={1} className="h-10 min-h-0 resize-y" />
                    </div>
                  </>
                )}
              </>
            )}
            {editing && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="sitatan-url">Tautan Dokumen (opsional)</Label>
                <Input id="sitatan-url" type="url" value={draft.documentUrl} onChange={(event) => setDraft((current) => ({ ...current, documentUrl: event.target.value }))} placeholder="https://..." />
              </div>
            )}

            <div className="rounded-md bg-muted p-3 text-sm text-muted-foreground sm:col-span-2">
              {draft.insert ? (
                <>Tanggal surat manual: <strong className="text-foreground">{displayDate(draft.date)}</strong>. Pilih tanggal dalam tahun berjalan, tidak melewati hari ini.</>
              ) : editing ? (
                <>Tanggal surat yang tersimpan (<strong className="text-foreground">{displayDate(editing.date)}</strong>) dipertahankan.</>
              ) : (
                <>Tanggal surat: <strong className="text-foreground">{displayDate(today())}</strong>. Tanggal diisi otomatis.</>
              )}
              {' '}({user?.username || 'akun tidak diketahui'}).
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" disabled={isSaving} onClick={() => setDialogOpen(false)}><X className="mr-2 h-4 w-4" /> Batal</Button>
            <Button
              disabled={isSaving}
              onClick={() => void saveDraft()}
            >
              {isSaving
                ? 'Menyimpan...'
                : isEditingCancelled
                  ? 'Simpan dan Aktifkan Kembali'
                  : editing ? 'Simpan Perubahan' : 'Simpan dan Tetapkan Nomor'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(historyRecordId)} onOpenChange={(open) => {
        if (!open) setHistoryRecordId(null);
      }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Riwayat Surat Keputusan</DialogTitle>
            <DialogDescription>
              Setiap perubahan menjadi nomor dan record baru. Versi sebelumnya tetap tersimpan.
            </DialogDescription>
          </DialogHeader>
          {historyRecords.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Riwayat SK tidak ditemukan.</p>
          ) : (
            <div className="space-y-3">
              {historyRecords.map((record, index) => {
                const generatorRecord = skGeneratorBySitatanId.get(record.id);
                const isCancelled = record.status.toLocaleLowerCase('id') === 'batal';
                return (
                  <div key={record.id} className="relative rounded-lg border p-4">
                    {index < historyRecords.length - 1 && (
                      <div className="absolute -bottom-4 left-6 z-10 h-4 border-l border-border" />
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{record.number}</span>
                      <Badge variant="outline">
                        {record.skAction === 'Perubahan' ? `Perubahan ke-${record.changeNumber}` : 'Penetapan'}
                      </Badge>
                      <Badge variant={isCancelled ? 'destructive' : record.skStatus === 'Digantikan' ? 'secondary' : 'outline'}>
                        {isCancelled ? 'Batal' : record.skStatus || 'Berlaku'}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{displayDate(record.date)}</span>
                    </div>
                    <p className="mt-2 text-sm font-medium">{generatorRecord?.details.tentang || record.body || 'Tanpa Tentang'}</p>
                    {record.skAction === 'Perubahan' && (
                      <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                        <p><span className="font-medium">Induk:</span> {skRecords.find((item) => item.id === record.parentSKId)?.number || '—'}</p>
                        <p><span className="font-medium">Cakupan:</span> {record.changeScope || '—'}</p>
                        <p className="sm:col-span-2"><span className="font-medium">Alasan:</span> {record.changeReason || '—'}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => {
        if (!open && !isSaving) {
          setCancelTarget(null);
          setCancelReason('');
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan Nomor Surat</DialogTitle>
            <DialogDescription>
              Nomor {cancelTarget?.number} akan tetap tersimpan dan tidak dapat digunakan ulang.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="sitatan-cancel-reason">Alasan Pembatalan</Label>
            <Textarea id="sitatan-cancel-reason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={isSaving} onClick={() => setCancelTarget(null)}>Kembali</Button>
            <Button variant="destructive" disabled={isSaving || !cancelReason.trim()} onClick={() => void cancelLetter()}>
              {isSaving ? 'Membatalkan...' : 'Batalkan Nomor'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
