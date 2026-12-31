"use client";

export const CHART_COLORS = {
  brand: "#1178b3",
  ochre: "#b45309",
  moss: "#12805c",
  rose: "#c08497",
  muted: "#8b9cb0",
  line: "#dce9f4",
  paper: "#f7fbfe",
  ink: "#2d3d57",
  label: "#627288",
} as const;

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
  hint?: string;
}

export interface LineSeries {
  label: string;
  color: string;
  values: number[];
}

const FALLBACK_COLORS = [CHART_COLORS.brand, CHART_COLORS.ochre, CHART_COLORS.moss, CHART_COLORS.rose, CHART_COLORS.muted];

function colorAt(index: number, color?: string): string {
  return color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

export function DonutChart({
  data,
  size = 184,
  thickness = 26,
  centerLabel,
  centerValue,
}: {
  data: ChartDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = data.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  let offset = 0;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-full w-full -rotate-90"
        role="img"
        aria-label={`Grafik lingkaran: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`}
      >
        <circle cx={center} cy={center} r={radius} fill="none" stroke={CHART_COLORS.paper} strokeWidth={thickness} />
        {total > 0
          ? data.map((item, index) => {
              const value = Math.max(0, item.value);
              if (value <= 0) return null;
              const dash = (value / total) * circumference;
              const circle = (
                <circle
                  key={`${item.label}-${index}`}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={colorAt(index, item.color)}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return circle;
            })
          : null}
      </svg>
      {centerValue || centerLabel ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {centerValue ? (
            <p className="font-sans text-lg leading-none font-semibold tracking-tight text-ink tabular-nums">{centerValue}</p>
          ) : null}
          {centerLabel ? <p className="mt-1 text-[0.65rem] leading-tight font-medium text-muted">{centerLabel}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export function DonutLegend({
  data,
  formatValue = (value) => String(value),
}: {
  data: ChartDatum[];
  formatValue?: (value: number) => string;
}) {
  const total = data.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  return (
    <div className="space-y-2.5">
      {data.map((item, index) => {
        const percent = total > 0 ? Math.round((Math.max(0, item.value) / total) * 100) : 0;
        return (
          <div key={`${item.label}-${index}`} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: colorAt(index, item.color) }}
              />
              <span className="truncate text-ink-2">{item.label}</span>
            </span>
            <span className="shrink-0 font-medium text-ink tabular-nums">
              {formatValue(item.value)} <span className="font-normal text-muted">({percent}%)</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function LineAreaChart({
  labels,
  series,
  height = 220,
  formatAxis = (value) => String(value),
  formatValue,
}: {
  labels: string[];
  series: LineSeries[];
  height?: number;
  formatAxis?: (value: number) => string;
  formatValue?: (value: number) => string;
}) {
  const width = 600;
  const left = 66;
  const right = 16;
  const top = 14;
  const bottom = 30;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const count = Math.max(labels.length, ...series.map((item) => item.values.length), 1);
  const values = series.flatMap((item) => item.values);
  const maxValue = Math.max(...values, 0);
  const max = maxValue > 0 ? maxValue : 1;
  const stepX = count > 1 ? plotWidth / (count - 1) : 0;
  const xAt = (index: number) => (count > 1 ? left + index * stepX : left + plotWidth / 2);
  const yAt = (value: number) => top + plotHeight - (Math.max(0, value) / max) * plotHeight;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const valueLabel = formatValue ?? formatAxis;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full overflow-visible"
      role="img"
      aria-label={`Grafik tren ${series.map((item) => item.label).join(" dan ")}`}
    >
      {ticks.map((tick) => {
        const y = top + plotHeight - tick * plotHeight;
        return (
          <g key={tick}>
            <line
              x1={left}
              y1={y}
              x2={width - right}
              y2={y}
              stroke={CHART_COLORS.line}
              strokeWidth={1}
              strokeDasharray={tick === 0 ? undefined : "3 5"}
            />
            <text x={left - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill={CHART_COLORS.label}>
              {formatAxis(max * tick)}
            </text>
          </g>
        );
      })}
      {labels.map((label, index) => (
        <text key={`${label}-${index}`} x={xAt(index)} y={height - 8} textAnchor="middle" fontSize="10" fill={CHART_COLORS.label}>
          {label}
        </text>
      ))}
      {series.map((item) => {
        const coords = item.values.map((value, index) => [xAt(index), yAt(value)] as const);
        const line = coords
          .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
          .join(" ");
        const area =
          coords.length > 0
            ? `${line} L ${coords[coords.length - 1][0].toFixed(1)} ${(top + plotHeight).toFixed(1)} L ${coords[0][0].toFixed(1)} ${(top + plotHeight).toFixed(1)} Z`
            : "";
        return (
          <g key={item.label}>
            {area ? <path d={area} fill={item.color} fillOpacity={0.08} /> : null}
            {line ? (
              <path d={line} fill="none" stroke={item.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            ) : null}
            {coords.map(([x, y], index) => (
              <circle key={index} cx={x} cy={y} r={3.4} fill="#ffffff" stroke={item.color} strokeWidth={2}>
                <title>{`${labels[index] ?? ""} · ${item.label}: ${valueLabel(item.values[index] ?? 0)}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function BarChart({
  data,
  height = 220,
  integerAxis = false,
  formatAxis = (value) => String(value),
  formatValue,
}: {
  data: ChartDatum[];
  height?: number;
  integerAxis?: boolean;
  formatAxis?: (value: number) => string;
  formatValue?: (value: number) => string;
}) {
  const width = 600;
  const left = 52;
  const right = 16;
  const top = 20;
  const bottom = 30;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(...data.map((item) => item.value), 0);
  const rawMax = maxValue > 0 ? maxValue : 1;
  const tickStep = integerAxis ? Math.max(1, Math.ceil(rawMax / 4)) : 0;
  const max = integerAxis ? Math.max(tickStep, Math.ceil(rawMax / tickStep) * tickStep) : rawMax;
  const ticks = integerAxis
    ? Array.from({ length: Math.floor(max / tickStep) + 1 }, (_, index) => index * tickStep)
    : [0, 0.25, 0.5, 0.75, 1].map((tick) => tick * max);
  const slot = plotWidth / Math.max(data.length, 1);
  const barWidth = Math.min(46, slot * 0.56);
  const baseline = top + plotHeight;
  const yAt = (value: number) => baseline - (Math.max(0, value) / max) * plotHeight;
  const valueLabel = formatValue ?? formatAxis;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Grafik batang: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`}
    >
      {ticks.map((tick) => {
        const y = baseline - (tick / max) * plotHeight;
        return (
          <g key={tick}>
            <line
              x1={left}
              y1={y}
              x2={width - right}
              y2={y}
              stroke={CHART_COLORS.line}
              strokeWidth={1}
              strokeDasharray={tick === 0 ? undefined : "3 5"}
            />
            <text x={left - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill={CHART_COLORS.label}>
              {formatAxis(tick)}
            </text>
          </g>
        );
      })}
      {data.map((item, index) => {
        const value = Math.max(0, item.value);
        const barHeight = value > 0 ? Math.max(3, baseline - yAt(value)) : 0;
        const x = left + slot * index + (slot - barWidth) / 2;
        return (
          <g key={`${item.label}-${index}`}>
            {barHeight > 0 ? (
              <rect
                x={x}
                y={baseline - barHeight}
                width={barWidth}
                height={barHeight}
                rx={Math.min(8, barHeight / 2)}
                fill={colorAt(index, item.color)}
              >
                <title>{`${item.label}: ${valueLabel(value)}`}</title>
              </rect>
            ) : null}
            <text
              x={x + barWidth / 2}
              y={Math.max(top + 8, baseline - barHeight - 6)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill={CHART_COLORS.ink}
            >
              {formatAxis(value)}
            </text>
            <text x={left + slot * index + slot / 2} y={height - 8} textAnchor="middle" fontSize="10" fill={CHART_COLORS.label}>
              {item.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function HorizontalBars({
  data,
  formatValue = (value) => String(value),
  emptyLabel = "Belum ada data",
}: {
  data: ChartDatum[];
  formatValue?: (value: number) => string;
  emptyLabel?: string;
}) {
  const max = Math.max(...data.map((item) => item.value), 0);
  if (data.length === 0) {
    return <p className="py-8 text-center text-xs text-muted">{emptyLabel}</p>;
  }
  return (
    <div className="space-y-3.5">
      {data.map((item, index) => {
        const percent = max > 0 ? (Math.max(0, item.value) / max) * 100 : 0;
        return (
          <div key={`${item.label}-${index}`}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate font-medium text-ink-2">{item.label}</span>
              <span className="shrink-0 font-medium text-ink tabular-nums">{item.hint ?? formatValue(item.value)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper">
              <div
                className="h-full rounded-full"
                style={{ width: `${percent}%`, backgroundColor: colorAt(index, item.color) }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
