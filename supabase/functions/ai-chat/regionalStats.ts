export interface RegionalStatsSheetSpec {
  title: string;
  indicator: string;
  range: string;
  headerRows: number;
  labelColumns: number[];
  valueStartColumn: number;
  keywords: string[];
  dynamicYearColumns?: boolean;
  fillForwardHeaderRows?: number[];
  columnGroups?: Array<{ start: number; end?: number; label: string }>;
}

export const REGIONAL_STATS_SPREADSHEET_ID = '1SnIcg7w5LW2-o58ZVIMjKU7uW6Xi3mRCUQ4yj5mVgmE';

export const REGIONAL_STATS_SHEETS: RegionalStatsSheetSpec[] = [
  {
    title: 'IPM',
    indicator: 'Indeks Pembangunan Manusia (IPM)',
    range: 'A4:Y32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ipm', 'pembangunan manusia'],
    columnGroups: [
      { start: 2, end: 16, label: 'IPM data menurut Sensus Penduduk 2010' },
      { start: 18, label: 'IPM data menurut Sensus Penduduk 2020 Long Form' },
    ],
  },
  {
    title: 'UHH',
    indicator: 'Usia Harapan Hidup (UHH)',
    range: 'A4:Y32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['uhh', 'usia harapan hidup', 'angka harapan hidup'],
    columnGroups: [
      { start: 2, end: 16, label: 'UHH data menurut Sensus Penduduk 2010' },
      { start: 18, label: 'UHH data menurut Sensus Penduduk 2020 Long Form' },
    ],
  },
  {
    title: 'EYS',
    indicator: 'Harapan Lama Sekolah (HLS)',
    range: 'A4:S32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['hls', 'harapan lama sekolah', 'pendidikan'],
  },
  {
    title: 'MYS',
    indicator: 'Rata-rata Lama Sekolah (RLS)',
    range: 'A4:S32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['rls', 'rata-rata lama sekolah', 'pendidikan'],
  },
  {
    title: 'PPP',
    indicator: 'Pengeluaran per Kapita Disesuaikan (PPP), dalam ribu rupiah',
    range: 'A4:S32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ppp', 'pengeluaran per kapita', 'daya beli'],
  },
  {
    title: 'IPG',
    indicator: 'Indeks Pembangunan Gender (IPG)',
    range: 'A4:W32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ipg', 'pembangunan gender', 'gender'],
    columnGroups: [
      { start: 2, end: 16, label: 'IPG data menurut seri utama' },
      { start: 17, label: 'IPG data menurut SP2020-LF' },
    ],
  },
  {
    title: 'IDG',
    indicator: 'Indeks Pemberdayaan Gender (IDG)',
    range: 'A4:P32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['idg', 'pemberdayaan gender', 'gender'],
  },
  {
    title: 'IKG',
    indicator: 'Indeks Ketimpangan Gender (IKG)',
    range: 'A4:I32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ikg', 'ketimpangan gender', 'gender'],
  },
  {
    title: 'PDDK-MISKIN',
    indicator: 'Jumlah Penduduk Miskin, dalam ribu jiwa',
    range: 'A3:Z32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['jumlah penduduk miskin', 'penduduk miskin', 'kemiskinan', 'miskin'],
  },
  {
    title: 'PERSEN_MISKIN(P0)',
    indicator: 'Persentase Penduduk Miskin (P0), dalam persen',
    range: 'A3:Z32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['persentase penduduk miskin', 'p0', 'kemiskinan', 'miskin'],
  },
  {
    title: 'KEDALAMAN_MISKIN(P1)',
    indicator: 'Indeks Kedalaman Kemiskinan (P1)',
    range: 'A3:W32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['p1', 'kedalaman kemiskinan', 'kemiskinan', 'miskin'],
  },
  {
    title: 'KEPARAHAN_MISKIN (P2)',
    indicator: 'Indeks Keparahan Kemiskinan (P2)',
    range: 'A3:W32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['p2', 'keparahan kemiskinan', 'kemiskinan', 'miskin'],
  },
  {
    title: 'GK',
    indicator: 'Garis Kemiskinan, rupiah per kapita per bulan',
    range: 'A3:W32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['garis kemiskinan', 'kemiskinan', 'miskin'],
  },
  {
    title: 'KEMISKINAN EKSTRI',
    indicator: 'Jumlah Penduduk Miskin Ekstrem, dalam ribu jiwa',
    range: 'A1:C33',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['kemiskinan ekstrem', 'miskin ekstrem', 'ekstrem'],
    columnGroups: [
      { start: 1, end: 2, label: 'Jumlah Penduduk Miskin Ekstrem, ribu jiwa' },
    ],
  },
  {
    title: '%Ekstrem',
    indicator: 'Persentase Penduduk Miskin Ekstrem, dalam persen',
    range: 'A1:C33',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['persentase penduduk miskin ekstrem', 'kemiskinan ekstrem', 'miskin ekstrem', 'ekstrem'],
    columnGroups: [
      { start: 1, end: 2, label: 'Persentase Penduduk Miskin Ekstrem, persen' },
    ],
  },
  {
    title: 'Gini Ratio',
    indicator: 'Gini Ratio',
    range: 'A3:U32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['gini', 'ketimpangan pendapatan'],
  },
  {
    title: 'LPE',
    indicator: 'Laju Pertumbuhan Ekonomi (LPE), persen',
    range: 'A3:P32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['lpe', 'laju pertumbuhan ekonomi', 'pertumbuhan ekonomi', 'ekonomi'],
  },
  {
    title: 'TPT',
    indicator: 'Tingkat Pengangguran Terbuka (TPT), persen',
    range: 'A3:J31',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['tpt', 'pengangguran', 'tingkat pengangguran', 'tenaga kerja'],
  },
  {
    title: 'TPAK',
    indicator: 'Tingkat Partisipasi Angkatan Kerja (TPAK), persen',
    range: 'A3:J31',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['tpak', 'angkatan kerja', 'partisipasi angkatan kerja', 'tenaga kerja'],
  },
  {
    title: 'LAJU PDRB',
    indicator: 'Laju PDRB atas dasar harga konstan 2010, persen',
    range: 'A3:N31',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['pdrb', 'laju pdrb', 'pertumbuhan ekonomi', 'ekonomi'],
  },
  {
    title: 'INFLASI',
    indicator: 'Inflasi Tahunan, persen',
    range: 'A2:O10',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['inflasi'],
  },
  {
    title: 'APS',
    indicator: 'Angka Partisipasi Sekolah (APS), persen',
    range: 'A3:BI32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['aps', 'angka partisipasi sekolah', 'partisipasi sekolah', 'pendidikan'],
    fillForwardHeaderRows: [0, 1],
  },
  {
    title: 'APK',
    indicator: 'Angka Partisipasi Kasar (APK), persen',
    range: 'A3:BI32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['apk', 'angka partisipasi kasar', 'pendidikan'],
    fillForwardHeaderRows: [0, 1],
  },
  {
    title: 'APM',
    indicator: 'Angka Partisipasi Murni (APM), persen',
    range: 'A3:BI32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['apm', 'angka partisipasi murni', 'pendidikan'],
    fillForwardHeaderRows: [0, 1],
  },
  {
    title: 'TFR-AKB-AKI',
    indicator: 'Indikator fertilitas dan kematian di Provinsi Jawa Barat',
    range: 'A5:N11',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['tfr', 'akb', 'aki', 'kelahiran', 'kematian bayi', 'kematian ibu', 'fertilitas'],
  },
  {
    title: 'INDEKS KEBAHAGIAAN',
    indicator: 'Indeks Kebahagiaan',
    range: 'A3:F40',
    headerRows: 1,
    labelColumns: [1],
    valueStartColumn: 2,
    keywords: ['indeks kebahagiaan', 'kebahagiaan', 'bahagia'],
  },
  {
    title: 'INDEKS PERILAKU ANTI KORUPSI (IPAK)',
    indicator: 'Indeks Perilaku Anti Korupsi (IPAK), tingkat nasional',
    range: 'A5:I10',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['ipak', 'anti korupsi', 'antikorupsi', 'korupsi'],
  },
  {
    title: 'AKB',
    indicator: 'Angka Kematian Bayi (AKB/IMR), hasil LF SP2020',
    range: 'A3:B555',
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['akb', 'angka kematian bayi', 'kematian bayi', 'kesehatan'],
  },
  {
    title: 'TFR',
    indicator: 'Angka Kelahiran Total (TFR), hasil LF SP2020',
    range: 'B3:C555',
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['tfr', 'angka kelahiran total', 'kelahiran', 'fertilitas'],
  },
];

export function getRegionalStatsReadRange(spec: RegionalStatsSheetSpec): string {
  if (!spec.dynamicYearColumns) return spec.range;
  const [start, end] = spec.range.split(':');
  const endRow = end?.match(/\d+$/)?.[0];
  if (!start || !endRow) throw new Error(`Invalid statistics range: ${spec.range}`);
  return `${start}:ZZ${endRow}`;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

function parseYear(value: string): string | null {
  const compact = value.trim().replace(/\s+/g, '');
  return /^(19|20)\d{2}$/.test(compact) ? compact : null;
}

function isHeaderNoise(value: string): boolean {
  const text = value.trim();
  return !text
    || /^\[\d+\]$/.test(text)
    || /^\d+(?:[.,]\d+)?$/.test(text)
    || /^(kode|kab\/kota|kabupaten\/kota|wilayah provinsi|wilayah jawa barat|provinsi\/kabupaten\/kota|tahun|dimensi|indikator|parameter)$/i.test(text);
}

function cleanValue(value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (!text || text === '-' || text.startsWith('#') || text.includes('\uFFFD')) return '';
  return text;
}

export function getRelevantRegionalStatsSheets(query: string): RegionalStatsSheetSpec[] {
  const normalizedQuery = normalizeText(query);
  const queryTokens = new Set(normalizedQuery.match(/[\p{L}\p{N}]+/gu) ?? []);
  if (queryTokens.has('komponen')) return [];
  return REGIONAL_STATS_SHEETS.filter((sheet) =>
    sheet.keywords.some((keyword) => {
      const normalizedKeyword = normalizeText(keyword);
      return normalizedKeyword.includes(' ')
        ? normalizedQuery.includes(normalizedKeyword)
        : queryTokens.has(normalizedKeyword);
    })
  );
}

export function formatRegionalStatsSheet(
  spec: RegionalStatsSheetSpec,
  rows: string[][],
): string {
  const headerRows = rows.slice(0, spec.headerRows);
  const minimumYearCount = spec.dynamicYearColumns ? 1 : 2;
  const yearRow = headerRows.find(
    (row) => row.filter((value) => parseYear(value) !== null).length >= minimumYearCount,
  );
  const yearByColumn = new Map<number, string>();
  yearRow?.forEach((value, column) => {
    const year = parseYear(value);
    if (year) yearByColumn.set(column, year);
  });

  const filledHeaders = headerRows.map((row, rowIndex) => {
    if (!spec.fillForwardHeaderRows?.includes(rowIndex)) return row;
    let lastValue = '';
    return row.map((value, column) => {
      if (column < spec.valueStartColumn) return value;
      const text = value.trim();
      if (text && !parseYear(text) && !isHeaderNoise(text)) lastValue = text;
      return text || lastValue;
    });
  });

  const columnGroups = new Map<number, string>();
  const maxColumnCount = Math.max(0, ...rows.map((row) => row.length));
  for (let column = spec.valueStartColumn; column < maxColumnCount; column += 1) {
    const explicitGroup = spec.columnGroups?.find(
      (group) => column >= group.start && (group.end === undefined || column <= group.end),
    );
    if (explicitGroup) {
      columnGroups.set(column, explicitGroup.label);
      continue;
    }

    const parts = filledHeaders
      .map((row, rowIndex) => {
        if (rowIndex === headerRows.indexOf(yearRow ?? [])) return '';
        const value = row[column]?.trim() ?? '';
        if (isHeaderNoise(value) || parseYear(value)) return '';
        if (value === 'L') return 'Laki-laki';
        if (value === 'P') return 'Perempuan';
        return value;
      })
      .filter(Boolean);
    if (parts.length) columnGroups.set(column, parts.join(' / '));
  }

  const formattedRows: string[] = [];
  for (const row of rows.slice(spec.headerRows)) {
    const locationParts = spec.labelColumns
      .map((column) => cleanValue(row[column]))
      .filter((value) => value && !/^\d+(?:[.,]\d+)?$/.test(value) && !/^\[\d+\]$/.test(value));
    if (!locationParts.length) continue;

    const groupedValues = new Map<string, string[]>();
    for (let column = spec.valueStartColumn; column < row.length; column += 1) {
      const value = cleanValue(row[column]);
      if (!value) continue;
      const year = yearByColumn.get(column);
      if (spec.dynamicYearColumns && !year) continue;
      const group = columnGroups.get(column) || spec.indicator;
      const entry = year ? `${year}: ${value}` : value;
      const values = groupedValues.get(group) ?? [];
      values.push(entry);
      groupedValues.set(group, values);
    }

    for (const [group, values] of groupedValues) {
      if (!values.length) continue;
      formattedRows.push(
        `[Sumber BPS; rilis 2025-2026 terverifikasi] ${spec.indicator}; wilayah/indikator: ${locationParts.join(' / ')}; ${group}: ${values.join(', ')}`,
      );
    }
  }

  return formattedRows.join('\n');
}
