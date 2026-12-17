import { readSheetValues } from '@/lib/sheets-read';
import { buildMasterOrganikNames } from '@/lib/master-organik';

export async function fetchMasterOrganikNames(spreadsheetId: string): Promise<Map<string, string>> {
  const [namesResult, emailsResult] = await Promise.all([
    readSheetValues({ spreadsheetId, range: 'MASTER.ORGANIK!D:D' }),
    readSheetValues({ spreadsheetId, range: 'MASTER.ORGANIK!W:W' }),
  ]);
  return buildMasterOrganikNames(namesResult.values, emailsResult.values);
}
