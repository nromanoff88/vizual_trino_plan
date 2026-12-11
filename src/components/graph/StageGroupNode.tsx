import { AlertTriangle, ChevronUp, Flame, Maximize2 } from 'lucide-react';
import { type NodeProps, type Node } from '@xyflow/react';
import type { StageGroupNodeData } from '@/utils/graphLayout';
import { getStateBadgeClass } from '@/utils/colors';
import { formatBytes, formatDuration, formatPercent } from '@/parser/units';

export function StageGroupNode({ data, selected }: NodeProps<Node<StageGroupNodeData>>) {
  const {
    stage,
    heatStyle,
    metricLabel,
    metricFormatted,
    metricShare,
    hasOomOrFail,
    hasSkew,
    onToggleCollapse,
    onInspectStage,
  } = data;

  return (
    <div
      className="h-full w-full rounded-xl transition-shadow"
      style={{
        backgroundColor: 'rgba(13, 19, 34, 0.72)',
        border: `1.5px solid ${selected ? '#38bdf8' : heatStyle.borderColor}`,
        boxShadow: selected ? '0 0 0 2px rgba(56, 189, 248, 0.35)' : heatStyle.glowShadow,
      }}
    >
      {/* Header bar */}
      <div
        onClick={() => onInspectStage(stage.stageId)}
        className="nodrag flex h-[54px] items-center justify-between gap-2 rounded-t-[10px] border-b border-slate-800/90 bg-[#11192b] px-3 cursor-pointer hover:bg-[#162138]"
      >
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          <span className="font-mono text-xs font-bold text-slate-100 whitespace-nowrap">
            Stage {stage.shortId}
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase whitespace-nowrap ${getStateBadgeClass(stage.state)}`}
          >
            {stage.state}
          </span>
          <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
            {stage.totalTasks}t
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasOomOrFail && (
            <span className="flex items-center gap-1 rounded bg-rose-950/90 border border-rose-600/70 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200 whitespace-nowrap">
              <Flame className="h-3 w-3 text-rose-400" />
              FAIL
            </span>
          )}
          {hasSkew && (
            <span className="flex items-center gap-1 rounded bg-amber-950/90 border border-amber-600/60 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
              <AlertTriangle className="h-3 w-3 text-amber-400" />
              {stage.skew.maxSkewRatio.toFixed(1)}x Skew
            </span>
          )}

          <div
            className={`rounded border px-2 py-0.5 text-[11px] font-mono whitespace-nowrap ${heatStyle.badgeClass}`}
            title={`CPU: ${formatDuration(stage.totalCpuMs)} | Peak Mem: ${formatBytes(stage.peakUserMemoryBytes)}`}
          >
            {metricLabel}: <span className="font-semibold">{metricFormatted}</span>
            {metricShare > 0 ? ` (${formatPercent(metricShare)})` : ''}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectStage(stage.stageId);
            }}
            title="Inspect Stage details & task skew"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(stage.stageId);
            }}
            title="Collapse Stage"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
