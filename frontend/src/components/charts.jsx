import { useId, useMemo, useState } from 'react';
import { classNames } from '../utils/format';

const PALETTE = ['#c9a227', '#395e8c', '#15803d', '#b91c1c', '#0ea5e9', '#7c3aed', '#ea580c', '#0891b2'];

function buildPoints(values, width, height, pad) {
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  return values.map((value, index) => ({
    x: pad + index * stepX,
    y: height - pad - (value / max) * (height - pad * 2),
    value,
  }));
}

export function LineChart({
  data = [],
  height = 240,
  color = '#c9a227',
  formatValue = (value) => value,
  formatLabel = (value) => value,
  className = '',
}) {
  const gradientId = useId();
  const width = 640;
  const pad = 28;
  const [hover, setHover] = useState(null);

  const values = data.map((item) => Number(item.value) || 0);
  const points = useMemo(() => buildPoints(values, width, height, pad), [values, height]);
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const areaPath = points.length
    ? `${linePath} L${points[points.length - 1].x},${height - pad} L${points[0].x},${height - pad} Z`
    : '';

  if (!data.length) {
    return <div className={classNames('flex h-40 items-center justify-center text-sm text-navy-400 dark:text-navy-500', className)}>No data available</div>;
  }

  return (
    <div className={classNames('w-full', className)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Line chart"
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
          <line
            key={ratio}
            x1={pad}
            x2={width - pad}
            y1={pad + ratio * (height - pad * 2)}
            y2={pad + ratio * (height - pad * 2)}
            className="stroke-navy-100 dark:stroke-navy-800"
            strokeWidth="1"
          />
        ))}
        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((point, index) => (
          <g key={data[index]?.label ?? index}>
            <circle
              cx={point.x}
              cy={point.y}
              r={hover === index ? 5 : 3}
              fill={color}
              className="transition-all"
            />
            <rect
              x={point.x - 14}
              y={pad}
              width="28"
              height={height - pad * 2}
              fill="transparent"
              onMouseEnter={() => setHover(index)}
            />
          </g>
        ))}
        {points.map((point, index) => (
          <text
            key={`label-${data[index]?.label ?? index}`}
            x={point.x}
            y={height - 6}
            textAnchor="middle"
            className="fill-navy-400 text-[10px] dark:fill-navy-500"
          >
            {formatLabel(data[index]?.label)}
          </text>
        ))}
      </svg>
      {hover !== null && data[hover] && (
        <p className="mt-2 text-center text-xs font-semibold text-navy-700 dark:text-navy-200">
          {formatLabel(data[hover].label)}: {formatValue(data[hover].value)}
        </p>
      )}
    </div>
  );
}

export function BarChart({
  data = [],
  height = 240,
  color = '#395e8c',
  formatValue = (value) => value,
  className = '',
}) {
  const max = Math.max(1, ...data.map((item) => Number(item.value) || 0));
  if (!data.length) {
    return <div className={classNames('flex h-40 items-center justify-center text-sm text-navy-400 dark:text-navy-500', className)}>No data available</div>;
  }
  return (
    <div className={classNames('w-full', className)}>
      <div className="flex items-end gap-2 sm:gap-3" style={{ height }}>
        {data.map((item) => {
          const value = Number(item.value) || 0;
          const pct = (value / max) * 100;
          return (
            <div key={item.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span className="text-[10px] font-semibold text-navy-500 opacity-0 transition group-hover:opacity-100 dark:text-navy-300">
                {formatValue(value)}
              </span>
              <div
                className="w-full rounded-t-md transition group-hover:opacity-80"
                style={{ height: `${Math.max(2, pct)}%`, backgroundColor: item.color || color }}
                title={`${item.label}: ${formatValue(value)}`}
              />
              <span className="w-full truncate text-center text-[10px] font-medium text-navy-400 dark:text-navy-500">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DonutChart({ data = [], size = 200, thickness = 26, className = '', centerLabel, centerValue }) {
  const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  if (!data.length || total === 0) {
    return <div className={classNames('flex h-40 items-center justify-center text-sm text-navy-400 dark:text-navy-500', className)}>No data available</div>;
  }

  return (
    <div className={classNames('flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6', className)}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="shrink-0 -rotate-90" role="img" aria-label="Donut chart">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness} className="stroke-navy-100 dark:stroke-navy-800" />
        {data.map((item, index) => {
          const value = Number(item.value) || 0;
          const length = (value / total) * circumference;
          const dash = `${length} ${circumference - length}`;
          const dashOffset = -offset;
          offset += length;
          return (
            <circle
              key={item.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={thickness}
              stroke={item.color || PALETTE[index % PALETTE.length]}
              strokeDasharray={dash}
              strokeDashoffset={dashOffset}
              strokeLinecap="butt"
            />
          );
        })}
      </svg>
      <div className="w-full space-y-2">
        {centerValue !== undefined && (
          <div className="mb-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{centerLabel}</p>
            <p className="text-xl font-bold text-navy-900 dark:text-white">{centerValue}</p>
          </div>
        )}
        {data.map((item, index) => {
          const value = Number(item.value) || 0;
          const pct = total > 0 ? Math.round((value / total) * 100) : 0;
          return (
            <div key={item.label} className="flex items-center gap-2 text-xs">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color || PALETTE[index % PALETTE.length] }} />
              <span className="min-w-0 flex-1 truncate text-navy-600 dark:text-navy-300">{item.label}</span>
              <span className="font-semibold text-navy-800 dark:text-navy-100">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ProgressBar({ value = 0, max = 100, tone = 'navy', className = '', label }) {
  const pct = Math.min(100, Math.max(0, (Number(value) / Math.max(1, Number(max))) * 100));
  const tones = {
    navy: 'bg-navy-700',
    gold: 'bg-gold-500',
    green: 'bg-emerald-500',
    red: 'bg-red-500',
    sky: 'bg-sky-500',
  };
  return (
    <div className={className}>
      {label && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-navy-600 dark:text-navy-300">{label}</span>
          <span className="font-semibold text-navy-800 dark:text-navy-100">{Math.round(pct)}%</span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-navy-100 dark:bg-navy-800">
        <div className={classNames('h-full rounded-full transition-all', tones[tone] || tones.navy)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export { PALETTE };
