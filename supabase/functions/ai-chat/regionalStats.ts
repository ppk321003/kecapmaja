export interface RegionalStatsSheetSpec {
  title: string;
  indicator: string;
  englishName: string;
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
    englishName: 'Human Development Index (HDI)',
    range: 'A4:Y32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ipm', 'pembangunan manusia', 'hdi', 'human development index'],
    columnGroups: [
      { start: 2, end: 16, label: 'IPM data menurut Sensus Penduduk 2010' },
      { start: 18, label: 'IPM data menurut Sensus Penduduk 2020 Long Form' },
    ],
  },
  {
    title: 'UHH',
    indicator: 'Usia Harapan Hidup (UHH)',
    englishName: 'Life Expectancy at Birth',
    range: 'A4:Y32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['uhh', 'usia harapan hidup', 'angka harapan hidup', 'life expectancy', 'life expectancy at birth'],
    columnGroups: [
      { start: 2, end: 16, label: 'UHH data menurut Sensus Penduduk 2010' },
      { start: 18, label: 'UHH data menurut Sensus Penduduk 2020 Long Form' },
    ],
  },
  {
    title: 'EYS',
    indicator: 'Harapan Lama Sekolah (HLS)',
    englishName: 'Expected Years of Schooling (EYS)',
    range: 'A4:S32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['eys', 'hls', 'harapan lama sekolah', 'expected years of schooling', 'pendidikan'],
  },
  {
    title: 'MYS',
    indicator: 'Rata-rata Lama Sekolah (RLS)',
    englishName: 'Mean Years of Schooling (MYS)',
    range: 'A4:S32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['rls', 'rata-rata lama sekolah', 'mys', 'mean years of schooling', 'pendidikan'],
  },
  {
    title: 'PPP',
    indicator: 'Pengeluaran per Kapita Disesuaikan (PPP), dalam ribu rupiah',
    englishName: 'Adjusted Per Capita Expenditure (purchasing-power-parity adjusted)',
    range: 'A4:S32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ppp', 'pengeluaran per kapita', 'daya beli', 'adjusted per capita expenditure', 'adjusted expenditure per capita', 'purchasing power parity'],
  },
  {
    title: 'IPG',
    indicator: 'Indeks Pembangunan Gender (IPG)',
    englishName: 'Gender Development Index (GDI)',
    range: 'A4:W32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ipg', 'pembangunan gender', 'gender', 'gdi', 'gender development index'],
    columnGroups: [
      { start: 2, end: 16, label: 'IPG data menurut seri utama' },
      { start: 17, label: 'IPG data menurut SP2020-LF' },
    ],
  },
  {
    title: 'IDG',
    indicator: 'Indeks Pemberdayaan Gender (IDG)',
    englishName: 'Gender Empowerment Index (GEI)',
    range: 'A4:P32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['idg', 'pemberdayaan gender', 'gender', 'gei', 'gender empowerment index'],
  },
  {
    title: 'IKG',
    indicator: 'Indeks Ketimpangan Gender (IKG)',
    englishName: 'Gender Inequality Index (GII)',
    range: 'A4:I32',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['ikg', 'ketimpangan gender', 'gender', 'gii', 'gender inequality index'],
  },
  {
    title: 'PDDK-MISKIN',
    indicator: 'Jumlah Penduduk Miskin, dalam ribu jiwa',
    englishName: 'Number of People in Poverty',
    range: 'A3:Z32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['jumlah penduduk miskin', 'penduduk miskin', 'kemiskinan', 'miskin', 'number of poor people', 'poor population'],
  },
  {
    title: 'PERSEN_MISKIN(P0)',
    indicator: 'Persentase Penduduk Miskin (P0), dalam persen',
    englishName: 'Poverty Headcount Index (P0)',
    range: 'A3:Z32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['persentase penduduk miskin', 'p0', 'kemiskinan', 'miskin', 'poverty headcount index', 'poverty headcount ratio'],
  },
  {
    title: 'KEDALAMAN_MISKIN(P1)',
    indicator: 'Indeks Kedalaman Kemiskinan (P1)',
    englishName: 'Poverty Gap Index (P1)',
    range: 'A3:W32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['p1', 'kedalaman kemiskinan', 'kemiskinan', 'miskin', 'poverty gap index'],
  },
  {
    title: 'KEPARAHAN_MISKIN (P2)',
    indicator: 'Indeks Keparahan Kemiskinan (P2)',
    englishName: 'Poverty Severity Index (P2)',
    range: 'A3:W32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['p2', 'keparahan kemiskinan', 'kemiskinan', 'miskin', 'poverty severity index'],
  },
  {
    title: 'GK',
    indicator: 'Garis Kemiskinan, rupiah per kapita per bulan',
    englishName: 'Poverty Line',
    range: 'A3:W32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['gk', 'garis kemiskinan', 'kemiskinan', 'miskin', 'poverty line'],
  },
  {
    title: 'KEMISKINAN EKSTRI',
    indicator: 'Jumlah Penduduk Miskin Ekstrem, dalam ribu jiwa',
    englishName: 'Number of People in Extreme Poverty',
    range: 'A1:C33',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['kemiskinan ekstrem', 'miskin ekstrem', 'ekstrem', 'number of people in extreme poverty', 'extreme poor population'],
    columnGroups: [
      { start: 1, end: 2, label: 'Jumlah Penduduk Miskin Ekstrem, ribu jiwa' },
    ],
  },
  {
    title: '%Ekstrem',
    indicator: 'Persentase Penduduk Miskin Ekstrem, dalam persen',
    englishName: 'Extreme Poverty Rate',
    range: 'A1:C33',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['persentase penduduk miskin ekstrem', 'kemiskinan ekstrem', 'miskin ekstrem', 'ekstrem', 'extreme poverty rate'],
    columnGroups: [
      { start: 1, end: 2, label: 'Persentase Penduduk Miskin Ekstrem, persen' },
    ],
  },
  {
    title: 'Gini Ratio',
    indicator: 'Gini Ratio',
    englishName: 'Gini Coefficient',
    range: 'A3:U32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['gini', 'ketimpangan pendapatan', 'gini coefficient', 'income inequality'],
  },
  {
    title: 'LPE',
    indicator: 'Laju Pertumbuhan Ekonomi (LPE), persen',
    englishName: 'Economic Growth Rate',
    range: 'A3:P32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['lpe', 'laju pertumbuhan ekonomi', 'pertumbuhan ekonomi', 'ekonomi', 'economic growth rate'],
  },
  {
    title: 'TPT',
    indicator: 'Tingkat Pengangguran Terbuka (TPT), persen',
    englishName: 'Open Unemployment Rate',
    range: 'A3:J31',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['tpt', 'pengangguran', 'tingkat pengangguran', 'tenaga kerja', 'open unemployment rate', 'unemployment rate'],
  },
  {
    title: 'TPAK',
    indicator: 'Tingkat Partisipasi Angkatan Kerja (TPAK), persen',
    englishName: 'Labor Force Participation Rate (LFPR)',
    range: 'A3:J31',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['tpak', 'angkatan kerja', 'partisipasi angkatan kerja', 'tenaga kerja', 'lfpr', 'labor force participation rate'],
  },
  {
    title: 'LAJU PDRB',
    indicator: 'Laju PDRB atas dasar harga konstan 2010, persen',
    englishName: 'Gross Regional Domestic Product (GRDP) Growth at Constant 2010 Prices',
    range: 'A3:N31',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['pdrb', 'laju pdrb', 'pertumbuhan ekonomi', 'ekonomi', 'grdp', 'gross regional domestic product', 'grdp growth', 'gross regional domestic product growth'],
  },
  {
    title: 'INFLASI',
    indicator: 'Inflasi Tahunan, persen',
    englishName: 'Annual Inflation Rate',
    range: 'A2:O10',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['inflasi', 'inflation', 'inflation rate'],
  },
  {
    title: 'APS',
    indicator: 'Angka Partisipasi Sekolah (APS), persen',
    englishName: 'School Enrollment / Participation Rate',
    range: 'A3:BI32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['aps', 'angka partisipasi sekolah', 'partisipasi sekolah', 'pendidikan', 'school enrollment rate', 'school participation rate', 'school attendance rate'],
    fillForwardHeaderRows: [0, 1],
  },
  {
    title: 'APK',
    indicator: 'Angka Partisipasi Kasar (APK), persen',
    englishName: 'Gross Enrollment Ratio (GER)',
    range: 'A3:BI32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['apk', 'angka partisipasi kasar', 'pendidikan', 'ger', 'gross enrollment ratio'],
    fillForwardHeaderRows: [0, 1],
  },
  {
    title: 'APM',
    indicator: 'Angka Partisipasi Murni (APM), persen',
    englishName: 'Net Enrollment Ratio (NER)',
    range: 'A3:BI32',
    dynamicYearColumns: true,
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['apm', 'angka partisipasi murni', 'pendidikan', 'ner', 'net enrollment ratio'],
    fillForwardHeaderRows: [0, 1],
  },
  {
    title: 'TFR-AKB-AKI',
    indicator: 'Angka Kelahiran Total (TFR), Angka Kematian Bayi (AKB), dan Angka Kematian Ibu (AKI) di Provinsi Jawa Barat',
    englishName: 'Total Fertility Rate (TFR), Infant Mortality Rate (IMR), and Maternal Mortality Ratio (MMR)',
    range: 'A5:N11',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0, 1],
    valueStartColumn: 2,
    keywords: ['tfr', 'akb', 'aki', 'kelahiran', 'kematian bayi', 'kematian ibu', 'fertilitas', 'total fertility rate', 'imr', 'infant mortality rate', 'mmr', 'maternal mortality ratio'],
  },
  {
    title: 'INDEKS KEBAHAGIAAN',
    indicator: 'Indeks Kebahagiaan',
    englishName: 'Happiness Index',
    range: 'A3:F40',
    headerRows: 1,
    labelColumns: [1],
    valueStartColumn: 2,
    keywords: ['indeks kebahagiaan', 'kebahagiaan', 'bahagia', 'happiness index'],
  },
  {
    title: 'INDEKS PERILAKU ANTI KORUPSI (IPAK)',
    indicator: 'Indeks Perilaku Anti Korupsi (IPAK), tingkat nasional',
    englishName: 'Anti-Corruption Behavior Index',
    range: 'A5:I10',
    dynamicYearColumns: true,
    headerRows: 1,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['ipak', 'anti korupsi', 'antikorupsi', 'korupsi', 'anti-corruption behavior index', 'anti corruption behavior index'],
  },
  {
    title: 'AKB',
    indicator: 'Angka Kematian Bayi (AKB/IMR), hasil LF SP2020',
    englishName: 'Infant Mortality Rate (IMR)',
    range: 'A3:B555',
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['akb', 'angka kematian bayi', 'kematian bayi', 'kesehatan', 'imr', 'infant mortality rate'],
  },
  {
    title: 'TFR',
    indicator: 'Angka Kelahiran Total (TFR), hasil LF SP2020',
    englishName: 'Total Fertility Rate (TFR)',
    range: 'B3:C555',
    headerRows: 2,
    labelColumns: [0],
    valueStartColumn: 1,
    keywords: ['tfr', 'angka kelahiran total', 'kelahiran', 'fertilitas', 'total fertility rate'],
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

export function getMostRelevantRegionalStatsSheets(query: string): RegionalStatsSheetSpec[] {
  const normalizedQuery = normalizeText(query);
  const queryTokens = new Set(normalizedQuery.match(/[\p{L}\p{N}]+/gu) ?? []);
  const matches = getRelevantRegionalStatsSheets(query)
    .map((sheet) => {
      const score = Math.max(0, ...sheet.keywords.map((keyword) => {
        const normalizedKeyword = normalizeText(keyword);
        const matchesKeyword = normalizedKeyword.includes(' ')
          ? normalizedQuery.includes(normalizedKeyword)
          : queryTokens.has(normalizedKeyword);
        if (!matchesKeyword) return 0;
        if (/^[a-z]{1,5}\d{0,2}$/i.test(normalizedKeyword)) return 100;
        const wordCount = normalizedKeyword.split(' ').length;
        return wordCount > 1 ? 20 + wordCount : 1;
      }));
      return { sheet, score };
    })
    .filter((match) => match.score > 0);
  const bestScore = Math.max(0, ...matches.map((match) => match.score));
  return matches
    .filter((match) => match.score === bestScore)
    .map((match) => match.sheet);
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

  if (!formattedRows.length) return '';
  return `[Padanan istilah BPS] ${spec.englishName} = ${spec.indicator}\n${formattedRows.join('\n')}`;
}
