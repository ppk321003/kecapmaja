import { useQuery } from '@tanstack/react-query';
import { fetchAppsScriptSheetRows } from '@/hooks/use-google-sheets-data';
import { supabase } from '@/integrations/supabase/client';
import { readSheetValues } from '@/lib/sheets-read';

const MASTER_CONFIG_SPREADSHEET_ID = "1CBpS-rhb5pSSHFoleUoRa8D8CGeMh61tCoF82S0W0cQ";
const CONFIG_SHEET_NAME = 'satker_config';

export interface SatkerConfig {
  satker_id: string;
  satker_nama: string;
  pencairan_sheet_id: string;
  pengadaan_sheet_id: string;
  entrikegiatan_sheet_id: string;
  tagging_sheet_id: string;
  masterorganik_sheet_id: string;
  perjalanan_sheet_id?: string;
  daftarhadir_sheet_id?: string;
  dokpengadaan_sheet_id?: string;
  kak_sheet_id?: string;
  kuiperjadin_sheet_id?: string;
  kuitranport_sheet_id?: string;
  lembur_sheet_id?: string;
  spjhonor_sheet_id?: string;
  sk_sheet_id?: string;
  super_sheet_id?: string;
  tandaterima_sheet_id?: string;
  spjtranslok_sheet_id?: string;
  uh_sheet_id?: string;
  linkers_sheet_id?: string;
  kecaptobendahara_sheet_id?: string;
  generatespj_sheet_id?: string;
  kuitansi_sheet_id?: string;
  bahanrevisi_sheet_id?: string;
  spkoutput_folder_id?: string;
  template_spk_id?: string;
  pulsa_id?: string;
  kalender_sheet_id?: string;
  plotting_sheet_id?: string;
  aula_sheet_id?: string;
  suratdisposisi_sheet_id?: string;
  sitatan_sheet_id?: string;
  siapmeeting_sheet_id?: string;
  bank_dokumen_sheet_id?: string;
  output_bank_dokumen_folder_id?: string;
}

/**
 * Hook untuk membaca Master Config Sheet dan mendapatkan sheet IDs per satker
 */
export function useSatkerConfig(enabled = true) {
  return useQuery({
    queryKey: ['satker-config'],
    enabled,
    queryFn: async (): Promise<SatkerConfig[]> => {
      let rows: string[][] = [];

      try {
        // Dibaca langsung dari Google Sheets (tanpa Supabase)
        const data = await readSheetValues({
          spreadsheetId: MASTER_CONFIG_SPREADSHEET_ID,
          range: `${CONFIG_SHEET_NAME}!A:AJ`,
        });
        rows = Array.isArray(data?.values) ? data.values : [];
      } catch (readError) {
        console.warn('[useSatkerConfig] Edge Function read failed, trying Apps Script fallback', readError);
      }
      
      if (rows.length <= 1) {
        // Coba dua format sheet name: 'satker_config' dan 'Sheet1' (default Google Sheets)
        const sheetNames = [CONFIG_SHEET_NAME, 'Sheet1'];
        for (const sheetName of sheetNames) {
          try {
            const candidateRows = await fetchAppsScriptSheetRows(MASTER_CONFIG_SPREADSHEET_ID, sheetName);
            if (candidateRows.length > 1) {
              rows = candidateRows;
              console.log(`[useSatkerConfig] Successfully read from sheet: ${sheetName}`);
              break;
            }
          } catch (fallbackError) {
            console.log(`[useSatkerConfig] Failed to read from ${sheetName}, trying next...`);
            if (sheetName === 'Sheet1') throw fallbackError;
          }
        }
      }

      if (rows.length <= 1) {
        console.warn('No satker config data found');
        return [];
      }

      // Skip header row (index 0) dan map ke SatkerConfig[]
      const configs: SatkerConfig[] = rows.slice(1)
        .filter((row: string[]) => row[0]?.trim()) // Filter empty rows
        .map((row: string[]) => ({
          satker_id: row[0]?.trim() || '',
          satker_nama: row[1]?.trim() || '',
          pencairan_sheet_id: row[2]?.trim() || '',
          pengadaan_sheet_id: row[3]?.trim() || '',
          entrikegiatan_sheet_id: row[4]?.trim() || '',
          tagging_sheet_id: row[5]?.trim() || '',
          masterorganik_sheet_id: row[6]?.trim() || '',
          perjalanan_sheet_id: row[7]?.trim() || '',
          daftarhadir_sheet_id: row[8]?.trim() || '',
          dokpengadaan_sheet_id: row[9]?.trim() || '',
          kak_sheet_id: row[10]?.trim() || '',
          kuiperjadin_sheet_id: row[11]?.trim() || '',
          kuitranport_sheet_id: row[12]?.trim() || '',
          lembur_sheet_id: row[13]?.trim() || '',
          spjhonor_sheet_id: row[14]?.trim() || '',
          sk_sheet_id: row[15]?.trim() || '',
          super_sheet_id: row[16]?.trim() || '',
          tandaterima_sheet_id: row[17]?.trim() || '',
          spjtranslok_sheet_id: row[18]?.trim() || '',
          uh_sheet_id: row[19]?.trim() || '',
          linkers_sheet_id: row[20]?.trim() || '',
          kecaptobendahara_sheet_id: row[21]?.trim() || '',
          generatespj_sheet_id: row[22]?.trim() || '',
          kuitansi_sheet_id: row[23]?.trim() || '',
          bahanrevisi_sheet_id: row[24]?.trim() || '',
          spkoutput_folder_id: row[25]?.trim() || '',
          template_spk_id: row[26]?.trim() || '',
          pulsa_id: row[27]?.trim() || '',
          kalender_sheet_id: row[28]?.trim() || '',
          aula_sheet_id: row[30]?.trim() || '',
          suratdisposisi_sheet_id: row[31]?.trim() || '',
          sitatan_sheet_id: extractSheetId(row[32]),
          siapmeeting_sheet_id: extractSheetId(row[33]),
          plotting_sheet_id: extractSheetId(row[29]),
          bank_dokumen_sheet_id: extractSheetId(row[34]),
          output_bank_dokumen_folder_id: extractDriveFolderId(row[35]),
        }));

      console.log('[useSatkerConfig] Loaded satker configs:', configs.map(c => ({
        satker_id: c.satker_id,
        satker_nama: c.satker_nama,
        pencairan_sheet_id: c.pencairan_sheet_id?.substring(0, 15) + '...',
        masterorganik_sheet_id: c.masterorganik_sheet_id?.substring(0, 15) + '...'
      })));
      console.log('[useSatkerConfig] Available satker IDs:', configs.map(c => c.satker_id).join(', '));
      return configs;
    },
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
    gcTime: 1000 * 60 * 60 * 2, // Keep in memory for 2 hours
  });
}

/**
 * Helper function untuk mendapatkan specific sheet ID berdasarkan satker_id dan module type
 */
export function getSheetIdBySatkerAndModule(
  configs: SatkerConfig[] | undefined,
  satker_id: string,
  module: 'pencairan' | 'pengadaan' | 'entrikegiatan' | 'tagging' | 'masterorganik' | 'perjalanan' | 'daftarhadir' | 'dokpengadaan' | 'kak' | 'kuiperjadin' | 'kuitranport' | 'lembur' | 'spjhonor' | 'sk' | 'super' | 'tandaterima' | 'spjtranslok' | 'uh' | 'linkers' | 'kecaptobendahara' | 'kuitansi' | 'bahanrevisi' | 'spkoutput' | 'pulsa' | 'aula' | 'suratdisposisi' | 'sitatan' | 'siapmeeting' | 'bank_dokumen' | 'output_bank_dokumen'
): string | null {
  if (!configs) {
    console.warn(`[getSheetIdBySatkerAndModule] Configs is undefined, cannot find satker ${satker_id}`);
    return null;
  }

  const config = configs.find(c => c.satker_id === satker_id);
  if (!config) {
    console.warn(`[getSheetIdBySatkerAndModule] Config not found for satker: ${satker_id}. Available satkers: ${configs.map(c => c.satker_id).join(', ')}`);
    return null;
  }

  const moduleKeyMap: Record<string, keyof SatkerConfig> = {
    pencairan: 'pencairan_sheet_id',
    pengadaan: 'pengadaan_sheet_id',
    entrikegiatan: 'entrikegiatan_sheet_id',
    tagging: 'tagging_sheet_id',
    masterorganik: 'masterorganik_sheet_id',
    perjalanan: 'perjalanan_sheet_id',
    daftarhadir: 'daftarhadir_sheet_id',
    dokpengadaan: 'dokpengadaan_sheet_id',
    kak: 'kak_sheet_id',
    kuiperjadin: 'kuiperjadin_sheet_id',
    kuitranport: 'kuitranport_sheet_id',
    lembur: 'lembur_sheet_id',
    spjhonor: 'spjhonor_sheet_id',
    sk: 'sk_sheet_id',
    super: 'super_sheet_id',
    tandaterima: 'tandaterima_sheet_id',
    spjtranslok: 'spjtranslok_sheet_id',
    uh: 'uh_sheet_id',
    linkers: 'linkers_sheet_id',
    kecaptobendahara: 'kecaptobendahara_sheet_id',
    kuitansi: 'kuitansi_sheet_id',
    bahanrevisi: 'bahanrevisi_sheet_id',
    spkoutput: 'spkoutput_folder_id',
    pulsa: 'pulsa_id',
    aula: 'aula_sheet_id',
    suratdisposisi: 'suratdisposisi_sheet_id',
    sitatan: 'sitatan_sheet_id',
    siapmeeting: 'siapmeeting_sheet_id',
    bank_dokumen: 'bank_dokumen_sheet_id',
    output_bank_dokumen: 'output_bank_dokumen_folder_id',
  };

  const sheetId = config[moduleKeyMap[module]];
  if (!sheetId) {
    console.warn(`[getSheetIdBySatkerAndModule] Sheet ID not found for satker ${satker_id}, module ${module}`);
    return null;
  }

  return sheetId;
}

/** Ambil ID spreadsheet dari ID mentah atau link Google Sheets */
export function extractSheetId(v?: string): string {
  const t = (v ?? '').trim();
  if (!t) return '';
  const m = t.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
    || t.match(/^([a-zA-Z0-9_-]+)(?:[?#].*)?$/);
  return m ? m[1] : t;
}

/** Ambil ID folder Drive dari ID mentah atau link folder */
export function extractDriveFolderId(v?: string): string {
  const t = (v ?? '').trim();
  if (!t) return '';
  const m = t.match(/\/folders\/([a-zA-Z0-9_-]+)/)
    || t.match(/^([a-zA-Z0-9_-]+)(?:[?#].*)?$/);
  return m ? m[1] : '';
}
