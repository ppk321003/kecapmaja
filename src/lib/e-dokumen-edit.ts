import { supabase } from '@/integrations/supabase/client';

export interface DocumentEditState {
  rowNumber: number;
  values: unknown[];
}

const DATABASE_SPREADSHEET_ID = '1G9E1CxP_ohSgc7mRl0GY_xPmvKGxylQh3asKM4aWwL8';
const sourceRows = new Map<string, Promise<unknown[][]>>();

export function getDocumentEditState(state: unknown): DocumentEditState | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = (state as Record<string, unknown>).documentEdit;
  if (!candidate || typeof candidate !== 'object') return null;

  const rowNumber = Number((candidate as Record<string, unknown>).rowNumber);
  const values = (candidate as Record<string, unknown>).values;
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || !Array.isArray(values)) return null;
  return { rowNumber, values };
}

export function sheetColumnName(columnNumber: number): string {
  let number = Math.max(1, Math.floor(columnNumber));
  let label = '';
  while (number > 0) {
    const remainder = (number - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    number = Math.floor((number - 1) / 26);
  }
  return label;
}

export function sheetRowRange(sheetName: string, rowNumber: number, valueCount: number): string {
  const endColumn = sheetColumnName(Math.max(1, valueCount));
  return `${sheetName}!A${rowNumber}:${endColumn}${rowNumber}`;
}

export function parseSheetDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value ?? '').trim();
  if (!text) return null;

  const gvizDate = text.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})\)$/i);
  if (gvizDate) return new Date(Number(gvizDate[1]), Number(gvizDate[2]), Number(gvizDate[3]));

  const isoDate = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoDate) return new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));

  const slashDate = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashDate) return new Date(Number(slashDate[3]), Number(slashDate[2]) - 1, Number(slashDate[1]));

  const monthNames: Record<string, number> = {
    januari: 0, jan: 0,
    februari: 1, feb: 1,
    maret: 2, mar: 2,
    april: 3, apr: 3,
    mei: 4,
    juni: 5, jun: 5,
    juli: 6, jul: 6,
    agustus: 7, agu: 7, agt: 7, aug: 7,
    september: 8, sep: 8,
    oktober: 9, okt: 9, oct: 9,
    november: 10, nov: 10,
    desember: 11, des: 11, dec: 11,
  };
  const indonesianDate = text.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i);
  if (indonesianDate) {
    const month = monthNames[indonesianDate[2]];
    if (month !== undefined) return new Date(Number(indonesianDate[3]), month, Number(indonesianDate[1]));
  }

  const fallback = new Date(text);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

const normalizeName = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');

export function findOptionIdByName(options: Array<{ id: string; name: string }>, savedName: unknown): string {
  const target = normalizeName(savedName);
  if (!target) return '';
  const found = options.find((option) => {
    const fullName = normalizeName(option.name);
    const displayName = normalizeName(option.name.split(' - ').slice(1).join(' - '));
    return fullName === target || displayName === target;
  });
  return found?.id ?? '';
}

export function includeStoredOptions<T extends { id: string; name: string }>(
  options: T[],
  savedNames: unknown[],
  legacyPrefix: string,
): T[] {
  const result = [...options];
  savedNames.map((name) => String(name ?? '').trim()).filter(Boolean).forEach((name, index) => {
    if (!findOptionIdByName(result, name)) {
      result.push({ id: `${legacyPrefix}-${index}`, name } as T);
    }
  });
  return result;
}

export async function resolveDatabaseCodeByName(
  sheetName: string,
  savedName: unknown,
  displayNameColumn: 2 | 3,
): Promise<string> {
  const target = normalizeName(savedName);
  if (!target) return '';

  let rowsPromise = sourceRows.get(sheetName);
  if (!rowsPromise) {
    rowsPromise = (async () => {
      const { data, error } = await supabase.functions.invoke<{ values?: unknown[][] }>('google-sheets', {
        body: { spreadsheetId: DATABASE_SPREADSHEET_ID, operation: 'read', range: sheetName },
      });
      if (error) throw error;
      return data?.values ?? [];
    })();
    sourceRows.set(sheetName, rowsPromise);
  }

  const rows = await rowsPromise;
  const row = rows.slice(1).find((candidate) => normalizeName(candidate[displayNameColumn]) === target);
  return String(row?.[1] ?? savedName ?? '').trim();
}

export function splitSavedNames(value: unknown): string[] {
  return String(value ?? '').split('|').map((name) => name.trim()).filter(Boolean);
}