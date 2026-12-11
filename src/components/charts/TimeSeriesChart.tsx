import { useState } from 'react';
import type { CpuWallTimeSeries } from '@/types/plan';

interface TimeSeriesChartProps {
  title?: string;
  series: CpuWallTimeSeries;
}

export function TimeSeriesChart({ title = 'CPU & Scheduled Time Over Time', series }: TimeSeriesChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const count = Math.max(series.cpuNanosBuckets.length, series.wallNanosBuckets.length);
  if (count === 0) {
    return null;
  }

  const width = 460;
  const height = 148;
  const padL = 40;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const bucketNs = series.bucketWidthSeconds * 1e9;
  // Convert nanos per bucket into effective concurrent cores (cpuSec / bucketSec)
  const cpuCores = Array.from({ length: count }, (_, i) => (series.cpuNanosBuckets[i] ?? 0) / bucketNs);
  const wallCores = Array.from({ length: count }, (_, i) => (series.wallNanosBuckets[i] ?? 0) / bucketNs);

  const maxVal = Math.max(0.1, ...cpuCores, ...wallCores);
  const xAt = (i: number) => (count === 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW);
  const yAt = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const buildPath = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`).join(' ');

  const buildArea = (vals: number[]) => {
    if (vals.length === 0) return '';
    const line = buildPath(vals);
    return `${line} L ${xAt(vals.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  };

  const formatTimeLabel = (bucketIndex: number) => {
    const epochMs = (series.startTimeEpochSeconds + bucketIndex * series.bucketWidthSeconds) * 1000;
    const d = new Date(epochMs);
    return d.toISOString().slice(11, 19);
  };

  const hoverX = hoverIdx !== null ? xAt(hoverIdx) : null;

  return (
    <div className="rounded-lg border border-slate-800 bg-[#0b111e] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-200">{title}</span>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            CPU cores
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Scheduled cores
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            {series.bucketWidthSeconds}s buckets
          </span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const norm = Math.min(1, Math.max(0, (relX - padL) / plotW));
            const idx = Math.min(count - 1, Math.max(0, Math.round(norm * (count - 1))));
            setHoverIdx(idx);
          }}
        >
          {/* Horizontal grid lines */}
          {[0, 0.5, 1].map((frac) => {
            const y = padT + plotH * (1 - frac);
            const label = (maxVal * frac).toFixed(maxVal >= 10 ? 0 : 1);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="#1e293b"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[9px]"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Scheduled area & line */}
          <path d={buildArea(wallCores)} fill="rgba(245, 158, 11, 0.12)" />
          <path d={buildPath(wallCores)} fill="none" stroke="#f59e0b" strokeWidth={1.6} />

          {/* CPU area & line */}
          <path d={buildArea(cpuCores)} fill="rgba(56, 189, 248, 0.18)" />
          <path d={buildPath(cpuCores)} fill="none" stroke="#38bdf8" strokeWidth={1.8} />

          {/* X axis labels */}
          <text x={padL} y={height - 6} textAnchor="start" className="fill-slate-500 font-mono text-[9px]">
            {formatTimeLabel(0)}
          </text>
          {count > 2 && (
            <text
              x={padL + plotW / 2}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[9px]"
            >
              {formatTimeLabel(Math.floor(count / 2))}
            </text>
          )}
          <text
            x={padL + plotW}
            y={height - 6}
            textAnchor="end"
            className="fill-slate-500 font-mono text-[9px]"
          >
            {formatTimeLabel(count - 1)}
          </text>

          {/* Hover crosshair */}
          {hoverIdx !== null && hoverX !== null && (
            <g>
              <line
                x1={hoverX}
                y1={padT}
                x2={hoverX}
                y2={padT + plotH}
                stroke="#64748b"
                strokeWidth={1}
                strokeDasharray="2 2"
              />
              <circle cx={hoverX} cy={yAt(wallCores[hoverIdx])} r={3} fill="#f59e0b" />
              <circle cx={hoverX} cy={yAt(cpuCores[hoverIdx])} r={3} fill="#38bdf8" />
            </g>
          )}
        </svg>

        {hoverIdx !== null && (
          <div className="mt-1.5 flex items-center justify-between rounded bg-slate-900/90 px-2.5 py-1 text-[11px] font-mono text-slate-300 border border-slate-800">
            <span className="text-slate-400">UTC {formatTimeLabel(hoverIdx)}</span>
            <span className="text-sky-300">CPU: {cpuCores[hoverIdx].toFixed(2)} cores</span>
            <span className="text-amber-300">Sched: {wallCores[hoverIdx].toFixed(2)} cores</span>
          </div>
        )}
      </div>
    </div>
  );
}
