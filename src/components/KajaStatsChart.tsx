import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { KajaStatsChartPayload } from './KajaStatsChartTypes';

const SERIES_COLORS = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#0891b2', '#db2777', '#4f46e5', '#65a30d'];
const numberFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

export function KajaStatsChart({ chart }: { chart: KajaStatsChartPayload }) {
  const chartHeight = chart.kind === 'bar'
    ? Math.max(260, chart.data.length * 24)
    : 240;

  return (
    <figure className="mt-3 min-w-0 w-full rounded-lg border bg-background p-2">
      <figcaption className="mb-1 text-xs font-semibold">{chart.title}</figcaption>
      <p className="mb-2 text-[10px] text-muted-foreground">
        {chart.categoryLabel} • {chart.valueLabel}
      </p>
      <div className="min-w-0 w-full" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          {chart.kind === 'line' ? (
            <LineChart data={chart.data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis
                width={54}
                tick={{ fontSize: 10 }}
                tickFormatter={(value: number) => numberFormatter.format(value)}
              />
              <Tooltip
                labelFormatter={(label) => `${chart.categoryLabel}: ${label}`}
                formatter={(value, name) => [
                  typeof value === 'number' ? numberFormatter.format(value) : value,
                  chart.series.find((item) => item.key === String(name))?.label ?? String(name),
                ]}
              />
              {chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: 10 }} />}
              {chart.series.map((item, index) => (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={SERIES_COLORS[index % SERIES_COLORS.length]}
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  activeDot={{ r: 4 }}
                  connectNulls
                />
              ))}
            </LineChart>
          ) : (
            <BarChart data={chart.data} layout="vertical" margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                type="number"
                tick={{ fontSize: 10 }}
                tickFormatter={(value: number) => numberFormatter.format(value)}
              />
              <YAxis dataKey="label" type="category" width={88} tick={{ fontSize: 9 }} />
              <Tooltip
                labelFormatter={(label) => `${chart.categoryLabel}: ${label}`}
                formatter={(value, name) => [
                  typeof value === 'number' ? numberFormatter.format(value) : value,
                  chart.series.find((item) => item.key === String(name))?.label ?? String(name),
                ]}
              />
              {chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: 10 }} />}
              {chart.series.map((item, index) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  fill={SERIES_COLORS[index % SERIES_COLORS.length]}
                  maxBarSize={18}
                  radius={[0, 4, 4, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">{chart.sourceLabel}</p>
    </figure>
  );
}
