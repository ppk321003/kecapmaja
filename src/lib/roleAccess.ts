export function isPpkOrAdministrator(role: string | null | undefined): boolean {
  return role === 'Pejabat Pembuat Komitmen' || role === 'Administrator';
}
