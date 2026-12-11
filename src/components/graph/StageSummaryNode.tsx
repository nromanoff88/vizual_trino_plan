import { AlertTriangle, ChevronDown, Flame } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { StageSummaryNodeData } from '@/utils/graphLayout';
import { getStateBadgeClass } from '@/utils/colors';
import { formatBytes, formatCompactNumber, formatDuration, formatPercent } from '@/parser/units';

export function StageSummaryNode({ data, selected }: NodeProps<Node<StageSummaryNodeData>>) {
  const {
    stage,
    heatStyle,
    metricLabel,
    metricFormatted,
    metricShare,
    hasOomOrFail,
    hasSkew,
    direction,
    onToggleExpand,
    onInspectStage,
  } = data;

  const targetPos = direction === 'BT' ? Position.Bottom : Position.Top;
  const sourcePos = direction === 'BT' ? Position.Top : Position.Bottom;
  const barPct = Math.round(heatStyle.intensity * 100);

  return (
    <div
      onClick={() => onInspectStage(stage.stageId)}
      className="w-[304px] rounded-xl p-3 cursor-pointer transition-all"
      style={{
        backgroundColor: heatStyle.bgTint,
        border: `1.5px solid ${selected ? '#38bdf8' : heatStyle.borderColor}`,
        boxShadow: selected ? '0 0 0 2px rgba(56, 189, 248, 0.38)' : heatStyle.glowShadow,
      }}
    >
      <Handle type="target" position={targetPos} className="!bg-slate-500 !border-slate-900 !w-2.5 !h-2.5" />
      <Handle type="source" position={sourcePos} className="!bg-sky-400 !border-slate-900 !w-2.5 !h-2.5" />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-100">Stage {stage.shortId}</span>
          <span
            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${getStateBadgeClass(stage.state)}`}
          >
            {stage.state}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasOomOrFail && <Flame className="h-3.5 w-3.5 text-rose-400" />}
          {hasSkew && <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />}
          {stage.planNodeIds.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(stage.stageId);
              }}
              title="Expand stage operators"
              className="nodrag flex items-center gap-1 rounded border border-slate-700 bg-slate-900/90 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-sky-500/60 hover:text-sky-200 cursor-pointer"
            >
              <span>{stage.planNodeIds.length} ops</span>
              <ChevronDown className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Primary heatmap metric bar */}
      <div className="mt-2.5">
        <div className="flex items-baseline justify-between text-[11px]">
          <span className="text-slate-400">{metricLabel}</span>
          <span className="font-mono font-semibold text-slate-100">
            {metricFormatted}
            {metricShare > 0 && (
              <span className="ml-1 text-[10px] text-slate-400">({formatPercent(metricShare)})</span>
            )}
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${Math.max(barPct > 0 ? 4 : 0, barPct)}%`, backgroundColor: heatStyle.barColor }}
          />
        </div>
      </div>

      {/* Mini stats grid */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2 text-[10px] font-mono">
        <div>
          <div className="text-slate-500">Tasks</div>
          <div className="text-slate-200">
            {stage.totalTasks}
            {stage.failedTasks > 0 && <span className="text-rose-400"> ({stage.failedTasks}f)</span>}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Peak Mem</div>
          <div className="text-slate-200">{formatBytes(stage.peakUserMemoryBytes)}</div>
        </div>
        <div>
          <div className="text-slate-500">Out Rows</div>
          <div className="text-slate-200">{formatCompactNumber(stage.outputPositions)}</div>
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-500">
        <span>CPU: {formatDuration(stage.totalCpuMs)}</span>
        <span>Wall: {stage.wallDurationMs > 0 ? formatDuration(stage.wallDurationMs) : '-'}</span>
      </div>
    </div>
  );
}
