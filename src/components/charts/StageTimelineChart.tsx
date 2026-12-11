import { useState } from 'react';
import type { NormalizedPlan, StageNode } from '@/types/plan';
import { formatBytes, formatDuration } from '@/parser/units';
import { getStateDotColor } from '@/utils/colors';

interface StageTimelineChartProps {
  plan: NormalizedPlan;
  onSelectStage?: (stageId: string) => void;
}

export function StageTimelineChart({ plan, onSelectStage }: StageTimelineChartProps) {
  const [hoveredStage, setHoveredStage] = useState<StageNode | null>(null);

  const stagesWithTime = plan.stages.filter(
    (s) => s.wallStartMs !== null && s.wallEndMs !== null
  );

  const queryStart =
    plan.meta.createTimeMs ??
    (stagesWithTime.length > 0 ? Math.min(...stagesWithTime.map((s) => s.wallStartMs!)) : null);
  const queryEnd =
    plan.meta.endTimeMs ??
    (stagesWithTime.length > 0 ? Math.max(...stagesWithTime.map((s) => s.wallEndMs!)) : null);

  if (queryStart === null || queryEnd === null || queryEnd <= queryStart) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 text-xs text-slate-400">
        Wall-clock stage timestamps are not available in this JSON export.
      </div>
    );
  }

  const totalSpanMs = Math.max(1, queryEnd - queryStart);
  const execStartMs = plan.meta.executionStartTimeMs;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Stage Wall-Clock Timeline (Critical Path)
          </h3>
          <p className="text-xs text-slate-400">
            Active execution windows derived from task start/end timestamps across{' '}
            {formatDuration(totalSpanMs)} total elapsed time.
          </p>
        </div>
        {hoveredStage && (
          <div className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-mono text-slate-200">
            Stage {hoveredStage.shortId} ({hoveredStage.state}) • Wall{' '}
            {formatDuration(hoveredStage.wallDurationMs)} • CPU{' '}
            {formatDuration(hoveredStage.totalCpuMs)} • Peak{' '}
            {formatBytes(hoveredStage.peakUserMemoryBytes)}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        {/* Planning / Dispatch overhead bar */}
        {execStartMs !== null && execStartMs > queryStart && (
          <div className="grid grid-cols-[120px_1fr_90px] items-center gap-3 text-xs">
            <div className="font-mono text-slate-400">Queue + Plan</div>
            <div className="relative h-5 rounded bg-slate-900/90 border border-slate-800/80">
              <div
                className="absolute top-1 bottom-1 rounded bg-violet-500/80"
                style={{
                  left: '0%',
                  width: `${Math.max(0.6, ((execStartMs - queryStart) / totalSpanMs) * 100)}%`,
                }}
              />
            </div>
            <div className="text-right font-mono text-[11px] text-slate-400">
              {formatDuration(execStartMs - queryStart)}
            </div>
          </div>
        )}

        {plan.stages.map((st) => {
          const hasWindow = st.wallStartMs !== null && st.wallEndMs !== null;
          const leftPct = hasWindow
            ? Math.max(0, ((st.wallStartMs! - queryStart) / totalSpanMs) * 100)
            : 0;
          const widthPct = hasWindow
            ? Math.max(0.8, ((st.wallEndMs! - st.wallStartMs!) / totalSpanMs) * 100)
            : 0;

          return (
            <div
              key={st.stageId}
              onMouseEnter={() => setHoveredStage(st)}
              onMouseLeave={() => setHoveredStage(null)}
              onClick={() => onSelectStage?.(st.stageId)}
              className="grid grid-cols-[120px_1fr_90px] items-center gap-3 rounded px-1 py-0.5 text-xs hover:bg-slate-800/40 cursor-pointer"
            >
              <div className="flex items-center gap-2 font-mono">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: getStateDotColor(st.state) }}
                />
                <span className="text-slate-200 font-medium">Stage {st.shortId}</span>
                <span className="text-[10px] text-slate-500">{st.totalTasks}t</span>
              </div>

              <div className="relative h-5 rounded bg-slate-900/90 border border-slate-800/80 overflow-hidden">
                {hasWindow ? (
                  <div
                    className="absolute top-1 bottom-1 rounded transition-opacity"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      backgroundColor: getStateDotColor(st.state),
                      opacity: 0.85,
                    }}
                  />
                ) : (
                  <div className="flex h-full items-center px-2 text-[10px] text-slate-500">
                    No tasks scheduled ({st.state})
                  </div>
                )}
              </div>

              <div className="text-right font-mono text-[11px] text-slate-300">
                {hasWindow ? formatDuration(st.wallDurationMs) : '-'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Time axis */}
      <div className="mt-2 grid grid-cols-[120px_1fr_90px] gap-3 text-[10px] font-mono text-slate-500">
        <div />
        <div className="flex justify-between">
          <span>0s</span>
          <span>{formatDuration(totalSpanMs * 0.25)}</span>
          <span>{formatDuration(totalSpanMs * 0.5)}</span>
          <span>{formatDuration(totalSpanMs * 0.75)}</span>
          <span>{formatDuration(totalSpanMs)}</span>
        </div>
        <div />
      </div>
    </div>
  );
}
