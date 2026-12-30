import type { RegionalStatsSheetSpec } from './regionalStats.ts';

export interface RegionalStatsChartSeries {
  key: string;
  label: string;
}

export interface RegionalStatsChartPoint {
  label: string;
  [key: string]: string | number;
}

export interface RegionalStatsChart {
  kind: 'line' | 'bar';
  title: string;
  categoryLabel: string;
  valueLabel: string;
  sourceLabel: string;
  series: RegionalStatsChartSeries[];
  data: RegionalStatsChartPoint[];
}

export interface RegionalStatsChartResult {
  answer: string;
  chart: RegionalStatsChart | null;
}

interface RegionRow {
  label: string;
  normalized: string;
  base: string;
  row: string[];
  isCity: boolean;
  isRegency: boolean;
  isProvince: boolean;
}

interface ChartSeriesColumns {
  key: string;
  label: string;
  yearColumns: Map<number, number>;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function parseYear(value: string): number | null {
  const compact = value.trim().replace(/\s+/g, '');
  if (!/^(19|20)\d{2}$/.test(compact)) return null;
  return Number(compact);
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

function parseChartNumber(value: string, spec: RegionalStatsSheetSpec): number | null {
  let normalized = value.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^[+-]?\d[\d.,]*$/.test(normalized)) return null;

  const isPovertyLine = /garis kemiskinan/i.test(spec.indicator);
  const hasComma = normalized.includes(',');
  const hasDot = normalized.includes('.');
  if (hasComma && hasDot) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (isPovertyLine && /^[+-]?\d{1,3}(?:[.,]\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/[.,]/g, '');
  } else if (hasComma && !isPovertyLine) {
    normalized = normalized.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function isNumericLabel(value: string): boolean {
  return /^\d+(?:[.,]\d+)?$/.test(value) || /^\[\d+\]$/.test(value);
}

function containsPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}

function isAllRegionsQuery(query: string): boolean {
  return /\b(?:semua|seluruh|tiap|per)\s+(?:(?:kabupaten|kab)\s+kota|(?:kabupaten|kab)|wilayah)\b/.test(query);
}

function extractExplicitYears(query: string): number[] {
  return [...query.matchAll(/\b(?:19|20)\d{2}\b/g)]
    .map((match) => Number(match[0]))
    .filter((year, index, years) => years.indexOf(year) === index);
}

function extractRecentYearCount(query: string): number | null {
  const match = query.match(/\b(\d{1,2})\s+tahun\s+terakhir\b/i);
  if (!match) return null;
  const count = Number(match[1]);
  return Number.isInteger(count) && count > 0 ? Math.min(count, 40) : null;
}

function getRegionRows(spec: RegionalStatsSheetSpec, rows: string[][]): RegionRow[] {
  return rows.slice(spec.headerRows).flatMap((row) => {
    const labels = spec.labelColumns
      .map((column) => cleanValue(row[column]))
      .filter((value) => value && !isNumericLabel(value));
    if (!labels.length) return [];

    const label = labels
      .map((value) => value.replace(/^\s*\d+\s*[,.)-]\s*/, '').trim())
      .filter(Boolean)
      .join(' / ');
    if (!label) return [];
    const normalized = normalizeText(label);
    const base = normalized.replace(/^(?:provinsi|kabupaten|kab|kota)\s+/, '');
    return [{
      label,
      normalized,
      base,
      row,
      isCity: normalized.startsWith('kota '),
      isRegency: normalized.startsWith('kabupaten ') || normalized.startsWith('kab '),
      isProvince: normalized === 'jawa barat' || normalized === 'provinsi jawa barat'
        || normalized.startsWith('provinsi '),
    }];
  });
}

function matchesRegionQuery(query: string, region: RegionRow): boolean {
  if (!region.base) return false;
  const cityMention = containsPhrase(query, `kota ${region.base}`);
  const regencyMention = containsPhrase(query, `kabupaten ${region.base}`)
    || containsPhrase(query, `kab ${region.base}`);
  const baseMention = containsPhrase(query, region.base);

  if (region.isCity) return cityMention || (baseMention && !regencyMention);
  if (region.isRegency) return regencyMention || (baseMention && !cityMention);
  return containsPhrase(query, region.normalized) || (baseMention && !cityMention);
}

function hasAmbiguousMunicipality(matches: RegionRow[], query: string): boolean {
  const byBase = new Map<string, RegionRow[]>();
  for (const region of matches) {
    const list = byBase.get(region.base) ?? [];
    list.push(region);
    byBase.set(region.base, list);
  }

  for (const [base, regions] of byBase) {
    if (regions.length < 2) continue;
    const hasCity = regions.some((region) => region.isCity);
    const hasRegency = regions.some((region) => !region.isCity && !region.isProvince);
    if (
      hasCity
      && hasRegency
      && !(containsPhrase(query, `kota ${base}`)
        && (containsPhrase(query, `kabupaten ${base}`) || containsPhrase(query, `kab ${base}`)))
    ) {
      return true;
    }
  }
  return false;
}

function getFilledHeaders(spec: RegionalStatsSheetSpec, rows: string[][]): string[][] {
  return rows.slice(0, spec.headerRows).map((row, rowIndex) => {
    if (!spec.fillForwardHeaderRows?.includes(rowIndex)) return row;
    let lastValue = '';
    return row.map((value, column) => {
      if (column < spec.valueStartColumn) return value;
      const text = value.trim();
      if (text && !parseYear(text) && !isHeaderNoise(text)) lastValue = text;
      return text || lastValue;
    });
  });
}

function getSeriesLabel(
  spec: RegionalStatsSheetSpec,
  headers: string[][],
  yearRowIndex: number,
  column: number,
): string {
  const explicitGroup = spec.columnGroups?.find(
    (group) => column >= group.start && (group.end === undefined || column <= group.end),
  );
  if (explicitGroup) return explicitGroup.label;

  const parts = headers
    .map((row, rowIndex) => {
      if (rowIndex === yearRowIndex) return '';
      const value = row[column]?.trim() ?? '';
      if (isHeaderNoise(value) || parseYear(value) !== null) return '';
      if (value === 'L') return 'Laki-laki';
      if (value === 'P') return 'Perempuan';
      return value;
    })
    .filter(Boolean);
  return parts.join(' / ') || spec.indicator;
}

function getChartSeries(
  spec: RegionalStatsSheetSpec,
  rows: string[][],
  headers: string[][],
  yearRowIndex: number,
): { series: ChartSeriesColumns[]; error: string | null } {
  const yearByColumn = new Map<number, number>();
  headers[yearRowIndex]?.forEach((value, column) => {
    const year = parseYear(value);
    if (year !== null) yearByColumn.set(column, year);
  });

  const seriesByLabel = new Map<string, ChartSeriesColumns>();
  const maxColumnCount = Math.max(0, ...rows.map((row) => row.length));
  for (let column = spec.valueStartColumn; column < maxColumnCount; column += 1) {
    const year = yearByColumn.get(column);
    if (year === undefined) continue;
    const label = getSeriesLabel(spec, headers, yearRowIndex, column);
    let series = seriesByLabel.get(label);
    if (!series) {
      series = {
        key: `series_${seriesByLabel.size + 1}`,
        label,
        yearColumns: new Map(),
      };
      seriesByLabel.set(label, series);
    }
    if (series.yearColumns.has(year)) {
      return { series: [], error: `Kolom seri "${label}" memiliki tahun ${year} lebih dari satu kali.` };
    }
    series.yearColumns.set(year, column);
  }

  return { series: [...seriesByLabel.values()], error: null };
}

function buildPoint(
  spec: RegionalStatsSheetSpec,
  label: string,
  row: string[],
  series: ChartSeriesColumns[],
  year: number,
): RegionalStatsChartPoint {
  const point: RegionalStatsChartPoint = { label };
  for (const item of series) {
    const column = item.yearColumns.get(year);
    if (column === undefined) continue;
    const value = cleanValue(row[column]);
    if (!value) continue;
    const numericValue = parseChartNumber(value, spec);
    if (numericValue !== null) point[item.key] = numericValue;
  }
  return point;
}

function hasSeriesValue(point: RegionalStatsChartPoint, series: RegionalStatsChartSeries[]): boolean {
  return series.some((item) => typeof point[item.key] === 'number');
}

function getValueLabel(indicator: string): string {
  const unit = indicator.match(/,\s*(.+)$/)?.[1]?.trim();
  return unit || 'Nilai indeks';
}

function clarification(answer: string): RegionalStatsChartResult {
  return { answer, chart: null };
}

export function isRegionalStatsChartRequest(query: string): boolean {
  return /\b(?:grafik\w*|chart|diagram|plot)\b/i.test(query);
}

export function buildRegionalStatsChart(
  spec: RegionalStatsSheetSpec,
  rows: string[][],
  rawQuery: string,
): RegionalStatsChartResult {
  if (!spec.dynamicYearColumns) {
    return clarification('Grafik saat ini tersedia untuk tabel statistik yang memiliki kolom tahun. Sebutkan indikator deret tahunan, misalnya IPM atau TPT.');
  }

  const query = normalizeText(rawQuery);
  const headers = getFilledHeaders(spec, rows);
  const yearRowIndex = headers.findIndex(
    (row) => row.filter((value) => parseYear(value) !== null).length > 0,
  );
  if (yearRowIndex < 0) {
    return clarification(`Saya belum menemukan header tahun pada tabel ${spec.indicator}. Pastikan tabel memiliki kolom tahun yang jelas.`);
  }

  const { series, error } = getChartSeries(spec, rows, headers, yearRowIndex);
  if (error) return clarification(`${error} Saya belum membuat grafik agar nilainya tidak keliru.`);
  if (!series.length) {
    return clarification(`Belum ada data tahun yang dapat digrafikkan untuk ${spec.indicator}.`);
  }
  if (series.length > 8) {
    return clarification('Tabel memiliki terlalu banyak seri untuk satu grafik. Pilih wilayah atau kelompok data yang lebih spesifik.');
  }

  const allRegions = isAllRegionsQuery(query);
  const comparisonIntent = allRegions
    || /\b(?:bandingkan|perbandingan|komparasi|versus|vs)\b/.test(query);
  const regionRows = getRegionRows(spec, rows);
  const matches = regionRows.filter((region) => matchesRegionQuery(query, region));
  if (!allRegions && hasAmbiguousMunicipality(matches, query)) {
    return clarification('Nama wilayah masih ambigu. Sebutkan “Kabupaten” atau “Kota” secara lengkap, misalnya Kabupaten Bogor atau Kota Bogor.');
  }

  const listsMultipleRegions = /\b(?:dan|serta|dengan|versus|vs)\b/.test(query);
  const isComparison = comparisonIntent || (matches.length > 1 && listsMultipleRegions);
  let selectedRegions: RegionRow[];
  if (allRegions) {
    selectedRegions = regionRows.filter((region) => !region.isProvince);
  } else if (isComparison) {
    selectedRegions = matches;
  } else if (matches.length === 1) {
    selectedRegions = matches;
  } else if (matches.length > 1) {
    return clarification('Saya menemukan lebih dari satu wilayah. Sebutkan nama Kabupaten/Kota yang lengkap atau minta perbandingan wilayah.');
  } else {
    return clarification('Sebutkan wilayah untuk grafik tren, atau tulis “bandingkan ...” dan nama wilayah yang ingin dibandingkan.');
  }

  if (isComparison && selectedRegions.length < 2) {
    return clarification('Untuk grafik perbandingan, sebutkan minimal dua wilayah atau minta perbandingan seluruh Kabupaten/Kota.');
  }
  if (!selectedRegions.length) {
    return clarification('Tabel ini belum memiliki data beberapa Kabupaten/Kota untuk dibuat grafik perbandingan.');
  }
  if (selectedRegions.length > 40) {
    return clarification('Jumlah wilayah terlalu banyak untuk satu grafik. Batasi wilayah atau pilih beberapa Kabupaten/Kota.');
  }

  const years = [...new Set(series.flatMap((item) => [...item.yearColumns.keys()]))].sort((a, b) => a - b);
  const explicitYears = extractExplicitYears(rawQuery);
  const isLineChart = !isComparison && selectedRegions.length === 1;
  let selectedYears: number[];
  if (isLineChart) {
    const recentYearCount = extractRecentYearCount(rawQuery);
    if (recentYearCount) {
      selectedYears = years.slice(-recentYearCount);
    } else if (explicitYears.length >= 2) {
      const firstYear = Math.min(...explicitYears);
      const lastYear = Math.max(...explicitYears);
      selectedYears = years.filter((year) => year >= firstYear && year <= lastYear);
    } else if (explicitYears.length === 1) {
      selectedYears = years.filter((year) => year === explicitYears[0]);
    } else {
      selectedYears = years;
    }
  } else {
    const targetYear = explicitYears.length
      ? Math.max(...explicitYears)
      : years[years.length - 1];
    selectedYears = years.includes(targetYear) ? [targetYear] : [];
  }

  if (!selectedYears.length) {
    return clarification('Tahun yang diminta tidak tersedia pada tabel. Periksa kembali tahun atau rentang tahun yang disebutkan.');
  }

  const chartSeries = series.map(({ key, label }) => ({ key, label }));
  const data = isLineChart
    ? selectedYears.map((year) => buildPoint(spec, String(year), selectedRegions[0].row, series, year))
      .filter((point) => hasSeriesValue(point, chartSeries))
    : selectedRegions.map((region) => buildPoint(spec, region.label, region.row, series, selectedYears[0]))
      .filter((point) => hasSeriesValue(point, chartSeries));
  const visibleSeries = chartSeries.filter((item) => data.some((point) => typeof point[item.key] === 'number'));
  if (!data.length || !visibleSeries.length) {
    return clarification('Tidak ada nilai numerik yang cukup untuk membuat grafik dari pilihan wilayah dan tahun tersebut.');
  }

  const yearDescription = selectedYears.length > 1
    ? `${selectedYears[0]}-${selectedYears[selectedYears.length - 1]}`
    : String(selectedYears[0]);
  const selectedRegionLabels = selectedRegions.map((region) => region.label);
  const title = isLineChart
    ? `${spec.indicator} - ${selectedRegionLabels[0]}`
    : `${spec.indicator} - perbandingan wilayah ${yearDescription}`;
  const answer = isLineChart
    ? `Berikut grafik tren ${spec.indicator} untuk ${selectedRegionLabels[0]} (${yearDescription}).`
    : `Berikut grafik perbandingan ${spec.indicator} untuk ${selectedRegions.length} wilayah pada tahun ${yearDescription}.`;

  return {
    answer,
    chart: {
      kind: isLineChart ? 'line' : 'bar',
      title,
      categoryLabel: isLineChart ? 'Tahun' : 'Wilayah',
      valueLabel: getValueLabel(spec.indicator),
      sourceLabel: `Sumber: BPS, tab ${spec.title}.`,
      series: visibleSeries,
      data,
    },
  };
}
