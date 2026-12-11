import type { PercentileDistribution } from '@/types/plan';
import { formatCompactNumber } from '@/parser/units';

interface DistributionChartProps {
  name: string;
  dist: PercentileDistribution;
}

function formatMetricVal(name: string, val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-';
  const lower = name.toLowerCase();
  if (lower.includes('(s)') || lower.includes('time')) {
    if (val < 1) return `${(val * 1000).toFixed(0)}ms`;
    return `${val.toFixed(2)}s`;
  }
  if (lower.includes('bytes') || lower.includes('memory')) {
    if (val >= 1024 ** 3) return `${(val / 1024 ** 3).toFixed(2)} GB`;
    if (val >= 1024 ** 2) return `${(val / 1024 ** 2).toFixed(1)} MB`;
    if (val >= 1024) return `${(val / 1024).toFixed(1)} KB`;
    return `${Math.round(val)} B`;
  }
  return formatCompactNumber(val);
}

export function DistributionChart({ name, dist }: DistributionChartProps) {
  const min = dist.min ?? 0;
  const max = dist.max ?? 0;
  const p25 = dist.p25 ?? min;
  const p50 = dist.p50 ?? p25;
  const p75 = dist.p75 ?? p50;
  const p95 = dist.p95 ?? p75;
  const p99 = dist.p99 ?? p95;

  const span = Math.max(1e-9, max - min);
  const pct = (v: number) => Math.min(100, Math.max(0, ((v - min) / span) * 100));

  const skew = p50 > 0 ? max / p50 : 0;

  return (
    <div className="rounded-lg border border-slate-800/90 bg-[#0b111e] p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-slate-200" title={name}>
          {name}
        </span>
        <div className="flex items-center gap-2 text-[10px] font-mono">
          {skew >= 3 && (
            <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-amber-300 border border-amber-700/50">
              max/p50 {skew.toFixed(1)}x
            </span>
          )}
          {dist.total !== null && (
            <span className="text-slate-400" title="Number of driver/operator samples">
              n={formatCompactNumber(dist.total)}
            </span>
          )}
        </div>
      </div>

      {/* Horizontal Box & Whisker Plot */}
      <div className="relative my-2 h-5 flex items-center">
        {/* Track */}
        <div className="absolute inset-x-0 h-1 rounded bg-slate-800" />
        {/* Whisker min -> max */}
        <div
          className="absolute h-0.5 bg-slate-500"
          style={{ left: `${pct(min)}%`, width: `${Math.max(0.5, pct(max) - pct(min))}%` }}
        />
        {/* p75 -> p95 tail */}
        <div
          className="absolute h-2 rounded-r bg-amber-500/35 border-y border-r border-amber-500/50"
          style={{ left: `${pct(p75)}%`, width: `${Math.max(0.5, pct(p95) - pct(p75))}%` }}
        />
        {/* IQR Box p25 -> p75 */}
        <div
          className="absolute h-3.5 rounded bg-sky-500/35 border border-sky-400/70"
          style={{ left: `${pct(p25)}%`, width: `${Math.max(1, pct(p75) - pct(p25))}%` }}
        />
        {/* Median p50 line */}
        <div
          className="absolute h-4 w-0.5 bg-sky-200"
          style={{ left: `${pct(p50)}%` }}
          title={`p50: ${formatMetricVal(name, p50)}`}
        />
        {/* p99 dot */}
        <div
          className="absolute h-2 w-2 -translate-x-1 rounded-full bg-rose-400"
          style={{ left: `${pct(p99)}%` }}
          title={`p99: ${formatMetricVal(name, p99)}`}
        />
      </div>

      <div className="grid grid-cols-5 gap-1 text-[10px] font-mono text-slate-400">
        <div>
          <span className="text-slate-500">min </span>
          {formatMetricVal(name, dist.min)}
        </div>
        <div>
          <span className="text-slate-500">p50 </span>
          <span className="text-sky-300">{formatMetricVal(name, dist.p50)}</span>
        </div>
        <div>
          <span className="text-slate-500">p90 </span>
          {formatMetricVal(name, dist.p90)}
        </div>
        <div>
          <span className="text-slate-500">p99 </span>
          <span className="text-amber-300">{formatMetricVal(name, dist.p99)}</span>
        </div>
        <div className="text-right">
          <span className="text-slate-500">max </span>
          <span className="text-slate-200">{formatMetricVal(name, dist.max)}</span>
        </div>
      </div>
    </div>
  );
}
