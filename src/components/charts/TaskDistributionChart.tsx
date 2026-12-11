import { useState } from 'react';
import type { TaskSummary } from '@/types/plan';
import { formatBytes, formatCompactNumber, formatDuration } from '@/parser/units';

export type TaskChartMetric = 'peakMemory' | 'cpu' | 'elapsed' | 'inputRows' | 'gc';

interface TaskDistributionChartProps {
  tasks: TaskSummary[];
  selectedTaskId?: string | null;
  onSelectTask?: (taskId: string) => void;
}

const METRIC_META: Record<
  TaskChartMetric,
  { label: string; getValue: (t: TaskSummary) => number; format: (v: number) => string }
> = {
  peakMemory: {
    label: 'Peak Memory',
    getValue: (t) => t.peakMemoryBytes,
    format: formatBytes,
  },
  cpu: {
    label: 'CPU Time',
    getValue: (t) => t.cpuMs,
    format: formatDuration,
  },
  elapsed: {
    label: 'Elapsed',
    getValue: (t) => t.elapsedMs,
    format: formatDuration,
  },
  inputRows: {
    label: 'Input Rows',
    getValue: (t) => t.processedInputPositions,
    format: formatCompactNumber,
  },
  gc: {
    label: 'Full GC Time',
    getValue: (t) => t.fullGcMs,
    format: formatDuration,
  },
};

export function TaskDistributionChart({
  tasks,
  selectedTaskId,
  onSelectTask,
}: TaskDistributionChartProps) {
  const [metric, setMetric] = useState<TaskChartMetric>('peakMemory');
  const [hovered, setHovered] = useState<TaskSummary | null>(null);

  if (tasks.length === 0) {
    return null;
  }

  const meta = METRIC_META[metric];
  const sorted = [...tasks].sort((a, b) => meta.getValue(b) - meta.getValue(a));
  const vals = sorted.map(meta.getValue);
  const maxVal = Math.max(1, ...vals);
  const midIdx = Math.floor(vals.length / 2);
  const medianVal = vals[midIdx] ?? 0;

  const width = 460;
  const height = 144;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 18;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const barStep = plotW / sorted.length;
  const barW = Math.max(2, Math.min(18, barStep - 1.5));

  const medianY = padT + plotH - (medianVal / maxVal) * plotH;

  return (
    <div className="rounded-lg border border-slate-800 bg-[#0b111e] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-200">
          Task Distribution ({tasks.length} tasks)
        </span>
        <div className="flex flex-wrap gap-1">
          {(Object.keys(METRIC_META) as TaskChartMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                metric === m
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {METRIC_META[m].label}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full select-none"
        onMouseLeave={() => setHovered(null)}
      >
        {sorted.map((t, idx) => {
          const val = meta.getValue(t);
          const barH = Math.max(2, (val / maxVal) * plotH);
          const x = padL + idx * barStep + (barStep - barW) / 2;
          const y = padT + plotH - barH;
          const isFailed = t.state === 'FAILED';
          const isOutlier = medianVal > 0 && val >= medianVal * 2.0;
          const isSelected = selectedTaskId === t.taskId || hovered?.taskId === t.taskId;

          let fill = '#38bdf8';
          if (isFailed) fill = '#f43f5e';
          else if (isOutlier) fill = '#f59e0b';
          else if (t.state === 'ABORTED') fill = '#64748b';

          return (
            <rect
              key={t.taskId}
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={1.5}
              fill={fill}
              opacity={isSelected ? 1 : 0.85}
              stroke={isSelected ? '#f8fafc' : 'none'}
              strokeWidth={isSelected ? 1 : 0}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(t)}
              onClick={() => onSelectTask?.(t.taskId)}
            />
          );
        })}

        {/* Median line */}
        <line
          x1={padL}
          y1={medianY}
          x2={padL + plotW}
          y2={medianY}
          stroke="#94a3b8"
          strokeDasharray="4 3"
          strokeWidth={1}
        />
        <text x={padL + plotW} y={Math.max(10, medianY - 4)} textAnchor="end" className="fill-slate-400 font-mono text-[9px]">
          median {meta.format(medianVal)}
        </text>
      </svg>

      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
        {hovered ? (
          <>
            <span className="text-slate-200">
              Task {hovered.shortTaskId} ({hovered.state})
            </span>
            <span className="text-sky-300">{meta.format(meta.getValue(hovered))}</span>
            <span className="truncate max-w-[160px] text-slate-500">{hovered.nodeId}</span>
          </>
        ) : (
          <>
            <span>Max: {meta.format(maxVal)}</span>
            <span>
              <span className="inline-block h-2 w-2 rounded-full bg-rose-500 mr-1" />
              Failed
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500 ml-2.5 mr-1" />
              &ge;2x Median
            </span>
          </>
        )}
      </div>
    </div>
  );
}
