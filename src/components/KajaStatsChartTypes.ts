export interface KajaStatsChartSeries {
  key: string;
  label: string;
}

export interface KajaStatsChartPayload {
  kind: 'line' | 'bar';
  title: string;
  categoryLabel: string;
  valueLabel: string;
  sourceLabel: string;
  series: KajaStatsChartSeries[];
  data: Array<{ label: string; [key: string]: string | number }>;
}

export function isKajaStatsChartPayload(value: unknown): value is KajaStatsChartPayload {
  if (typeof value !== 'object' || value === null) return false;
  if (
    !('kind' in value)
    || (value.kind !== 'line' && value.kind !== 'bar')
    || !('title' in value)
    || typeof value.title !== 'string'
    || !('categoryLabel' in value)
    || typeof value.categoryLabel !== 'string'
    || !('valueLabel' in value)
    || typeof value.valueLabel !== 'string'
    || !('sourceLabel' in value)
    || typeof value.sourceLabel !== 'string'
    || !('series' in value)
    || !Array.isArray(value.series)
    || value.series.length === 0
    || value.series.length > 8
    || !('data' in value)
    || !Array.isArray(value.data)
    || value.data.length === 0
    || value.data.length > 40
  ) {
    return false;
  }

  const seriesKeys = new Set<string>();
  for (const item of value.series) {
    if (
      typeof item !== 'object'
      || item === null
      || !('key' in item)
      || typeof item.key !== 'string'
      || !/^[a-z0-9_]+$/.test(item.key)
      || seriesKeys.has(item.key)
      || !('label' in item)
      || typeof item.label !== 'string'
      || item.label.length > 160
    ) {
      return false;
    }
    seriesKeys.add(item.key);
  }

  return value.data.every((point) => {
    if (
      typeof point !== 'object'
      || point === null
      || !('label' in point)
      || typeof point.label !== 'string'
      || point.label.length > 160
    ) {
      return false;
    }
    return Object.entries(point).every(([key, item]) =>
      key === 'label'
        ? typeof item === 'string'
        : seriesKeys.has(key) && typeof item === 'number' && Number.isFinite(item)
    );
  });
}
