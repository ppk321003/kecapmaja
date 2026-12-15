import { readSheetValues } from '@/lib/sheets-read';
import { normalizeIdentity, usernameFromEmail } from '@/lib/master-organik';

export async function fetchMasterOrganikNames(spreadsheetId: string): Promise<Map<string, string>> {
  const [namesResult, emailsResult] = await Promise.all([
    readSheetValues({ spreadsheetId, range: 'MASTER.ORGANIK!D:D' }),
    readSheetValues({ spreadsheetId, range: 'MASTER.ORGANIK!W:W' }),
  ]);
  if (normalizeIdentity(namesResult.values[0]?.[0]) !== 'nama') {
    throw new Error('Header Nama tidak ditemukan pada kolom D Master Organik.');
  }
  if (normalizeIdentity(emailsResult.values[0]?.[0]) !== 'email') {
    throw new Error('Header Email tidak ditemukan pada kolom W Master Organik.');
  }

  const candidates = new Map<string, Map<string, string>>();
  emailsResult.values.slice(1).forEach((row, index) => {
    const username = usernameFromEmail(row[0]);
    const name = String(namesResult.values[index + 1]?.[0] ?? '').trim();
    if (!username || !name) return;
    const names = candidates.get(username) ?? new Map<string, string>();
    names.set(normalizeIdentity(name), name);
    candidates.set(username, names);
  });

  return new Map(
    [...candidates.entries()].flatMap(([username, names]) =>
      names.size === 1 ? [[username, [...names.values()][0]] as const] : [],
    ),
  );
}
