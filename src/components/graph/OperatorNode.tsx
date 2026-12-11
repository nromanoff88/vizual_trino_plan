import {
  AlertTriangle,
  ArrowDownUp,
  Cpu,
  Database,
  Filter,
  GitMerge,
  Layers,
  Network,
  Sparkles,
} from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { OperatorNodeData } from '@/utils/graphLayout';
import { getPlanNodeDoc } from '@/utils/operatorDocs';
import { formatBytes, formatCompactNumber, formatDuration, formatPercent } from '@/parser/units';

function getOperatorIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('scan')) return <Database className="h-3.5 w-3.5 text-emerald-400 shrink-0" />;
  if (lower.includes('join')) return <GitMerge className="h-3.5 w-3.5 text-violet-400 shrink-0" />;
  if (lower.includes('remote') || lower.includes('exchange'))
    return <Network className="h-3.5 w-3.5 text-sky-400 shrink-0" />;
  if (lower.includes('filter')) return <Filter className="h-3.5 w-3.5 text-amber-400 shrink-0" />;
  if (lower.includes('sort') || lower.includes('topn') || lower.includes('ranking'))
    return <ArrowDownUp className="h-3.5 w-3.5 text-rose-400 shrink-0" />;
  if (lower.includes('dynamicfilter'))
    return <Sparkles className="h-3.5 w-3.5 text-cyan-400 shrink-0" />;
  if (lower.includes('aggregate') || lower.includes('window'))
    return <Layers className="h-3.5 w-3.5 text-indigo-400 shrink-0" />;
  return <Cpu className="h-3.5 w-3.5 text-slate-400 shrink-0" />;
}

function getDescriptorPreview(name: string, descriptor: Record<string, unknown>, details: string[]): string {
  if (descriptor.table) {
    return String(descriptor.table);
  }
  if (descriptor.sourceFragmentIds) {
    return `from stages ${String(descriptor.sourceFragmentIds)}`;
  }
  if (descriptor.filterPredicate) {
    return String(descriptor.filterPredicate);
  }
  if (descriptor.criteria) {
    return `${descriptor.type ? `${String(descriptor.type)} ` : ''}${String(descriptor.criteria)}`;
  }
  if (descriptor.partitionBy) {
    return `by ${String(descriptor.partitionBy)}`;
  }
  if (details.length > 0) {
    return details[0];
  }
  if (name === 'Output') return 'Query Result';
  return '';
}

export function OperatorNode({ data, selected }: NodeProps<Node<OperatorNodeData>>) {
  const {
    planNode,
    heatStyle,
    metricLabel,
    metricFormatted,
    metricShare,
    isSearchMatch,
    isActiveSearchMatch,
    direction,
    onInspectNode,
  } = data;

  const targetPos = direction === 'BT' ? Position.Bottom : Position.Top;
  const sourcePos = direction === 'BT' ? Position.Top : Position.Bottom;
  const preview = getDescriptorPreview(planNode.name, planNode.descriptor, planNode.details);
  const barPct = Math.round(heatStyle.intensity * 100);

  let border = selected ? '#38bdf8' : heatStyle.borderColor;
  let shadow = selected ? '0 0 0 2px rgba(56, 189, 248, 0.45)' : heatStyle.glowShadow;
  if (isActiveSearchMatch) {
    border = '#facc15';
    shadow = '0 0 0 2px rgba(250, 204, 21, 0.65), 0 0 20px rgba(250, 204, 21, 0.35)';
  } else if (isSearchMatch) {
    border = '#fde047';
  }

  const hasExplosion = planNode.rowAmplification >= 5 && planNode.outputPositions >= 100_000;
  const hasSkew = planNode.driverSkewRatio >= 2.5 && planNode.inputPositions >= 10_000;
  const nodeDoc = getPlanNodeDoc(planNode.name);

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onInspectNode(planNode.globalKey);
      }}
      className="nodrag w-[256px] rounded-lg px-2.5 py-2 cursor-pointer transition-all"
      style={{
        backgroundColor: heatStyle.bgTint,
        border: `1.5px solid ${border}`,
        boxShadow: shadow,
      }}
    >
      <Handle type="target" position={targetPos} className="!bg-slate-500 !border-slate-900 !w-2 !h-2" />
      <Handle type="source" position={sourcePos} className="!bg-sky-400 !border-slate-900 !w-2 !h-2" />

      {/* Header */}
      <div className="flex items-center justify-between gap-1.5">
        <div
          className="flex items-center gap-1.5 min-w-0"
          title={`${planNode.name} (${nodeDoc.category}) — ${nodeDoc.summary.en}`}
        >
          {getOperatorIcon(planNode.name)}
          <span className="truncate text-xs font-semibold text-slate-100">
            {planNode.name}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {(hasExplosion || hasSkew) && (
            <AlertTriangle className="h-3 w-3 text-amber-400" />
          )}
          <span className="rounded bg-slate-900/90 px-1 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-800">
            #{planNode.nodeId}
          </span>
        </div>
      </div>

      {/* Descriptor preview */}
      <div className="mt-1 h-4 truncate font-mono text-[10px] text-slate-400" title={preview}>
        {preview || <span className="text-slate-600 italic">{planNode.operators.map((o) => o.operatorType).join(', ') || 'Plan node'}</span>}
      </div>

      {/* Heatmap metric bar */}
      <div className="mt-1.5">
        <div className="flex items-baseline justify-between text-[10px]">
          <span className="text-slate-400">{metricLabel}</span>
          <span className="font-mono font-semibold text-slate-100">
            {metricFormatted}
            {metricShare > 0 && (
              <span className="ml-1 text-slate-400">({formatPercent(metricShare)})</span>
            )}
          </span>
        </div>
        <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(barPct > 0 ? 5 : 0, barPct)}%`, backgroundColor: heatStyle.barColor }}
          />
        </div>
      </div>

      {/* Compact telemetry footer */}
      <div className="mt-2 flex items-center justify-between border-t border-slate-800/70 pt-1.5 font-mono text-[10px] text-slate-400">
        <span>CPU {formatDuration(planNode.totalCpuMs)}</span>
        <span>Mem {formatBytes(planNode.peakUserMemoryBytes)}</span>
        <span>Out {formatCompactNumber(planNode.outputPositions)}</span>
      </div>
    </div>
  );
}
