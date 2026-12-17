export interface MasterOrganikProfile {
  nipBps: string;
  nip: string;
  name: string;
  jabatan: string;
  kecamatan: string;
  golongan: string;
  pangkat: string;
  noHp: string;
  pendidikan: string;
  foto: string;
  email: string;
}

export function normalizeIdentity(value: unknown): string {
  return String(value ?? "").trim().toLocaleLowerCase();
}

export function usernameFromEmail(value: unknown): string {
  const email = normalizeIdentity(value);
  const separator = email.indexOf("@");
  return separator > 0 ? email.slice(0, separator) : "";
}

export function buildMasterOrganikNames(
  nameValues: string[][],
  emailValues: string[][],
): Map<string, string> {
  if (normalizeIdentity(nameValues[0]?.[0]) !== "nama") {
    throw new Error("Header Nama tidak ditemukan pada kolom D Master Organik.");
  }
  if (normalizeIdentity(emailValues[0]?.[0]) !== "email") {
    throw new Error("Header Email tidak ditemukan pada kolom W Master Organik.");
  }

  const candidates = new Map<string, Map<string, string>>();
  emailValues.slice(1).forEach((row, index) => {
    const username = usernameFromEmail(row[0]);
    const name = String(nameValues[index + 1]?.[0] ?? "").trim();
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

export function matchesAccountIdentity(value: unknown, username: string): boolean {
  const identity = normalizeIdentity(value);
  const account = normalizeIdentity(username);
  if (!identity || !account) return false;
  return identity === account || usernameFromEmail(identity) === account;
}

function assertHeaderRow(
  values: string[][],
  columnIndex: number,
  expectedHeader: string,
): void {
  const actual = normalizeIdentity(values[0]?.[columnIndex]);
  if (actual !== normalizeIdentity(expectedHeader)) {
    throw new Error(
      `Header Master Organik kolom ${expectedHeader} tidak ditemukan; periksa struktur sheet.`,
    );
  }
}

export function findMasterOrganikProfile(
  identityRows: string[][],
  educationRows: string[][],
  photoEmailRows: string[][],
  username: string,
): MasterOrganikProfile | null {
  assertHeaderRow(identityRows, 1, "NIP BPS");
  assertHeaderRow(identityRows, 2, "NIP");
  assertHeaderRow(identityRows, 3, "Nama");
  assertHeaderRow(identityRows, 4, "Jabatan");
  assertHeaderRow(identityRows, 5, "Kecamatan");
  assertHeaderRow(identityRows, 6, "Gol.Akhir");
  assertHeaderRow(identityRows, 7, "Pangkat");
  assertHeaderRow(identityRows, 8, "No. HP");
  assertHeaderRow(educationRows, 0, "pendidikan");
  assertHeaderRow(photoEmailRows, 0, "Foto");
  assertHeaderRow(photoEmailRows, 1, "Email");

  const matchingIndexes = photoEmailRows
    .slice(1)
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => usernameFromEmail(row[1]) === normalizeIdentity(username))
    .map(({ index }) => index + 1);

  if (matchingIndexes.length === 0) return null;
  if (matchingIndexes.length > 1) {
    throw new Error("Email akun ditemukan lebih dari sekali di Master Organik.");
  }

  const dataIndex = matchingIndexes[0];
  const identity = identityRows[dataIndex] ?? [];
  const education = educationRows[dataIndex] ?? [];
  const photoAndEmail = photoEmailRows[dataIndex] ?? [];
  const rawPhoto = String(photoAndEmail[0] ?? "").trim();
  const driveFileId = rawPhoto.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1];
  const foto = driveFileId
    ? `https://lh3.googleusercontent.com/d/${driveFileId}`
    : rawPhoto.startsWith("http")
      ? rawPhoto
      : "";

  return {
    nipBps: String(identity[1] ?? "").trim(),
    nip: String(identity[2] ?? "").trim(),
    name: String(identity[3] ?? "").trim(),
    jabatan: String(identity[4] ?? "").trim(),
    kecamatan: String(identity[5] ?? "").trim(),
    golongan: String(identity[6] ?? "").trim(),
    pangkat: String(identity[7] ?? "").trim(),
    noHp: String(identity[8] ?? "").trim(),
    pendidikan: String(education[0] ?? "").trim(),
    foto,
    email: String(photoAndEmail[1] ?? "").trim(),
  };
}
