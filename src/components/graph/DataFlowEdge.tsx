import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { DataFlowEdgeData } from '@/utils/graphLayout';

export function DataFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<Edge<DataFlowEdgeData>>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const strokeWidth = data?.strokeWidth ?? 1.8;
  const isInterStage = data?.isInterStage ?? false;
  const isHot = data?.isHot ?? false;

  let strokeColor = isInterStage ? '#38bdf8' : '#475569';
  if (isHot) strokeColor = '#fb923c';
  if (selected) strokeColor = '#facc15';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeOpacity: isInterStage ? 0.85 : 0.65,
        }}
      />
      {(data?.label || data?.partitioning) && (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
            className="pointer-events-none nodrag nopan absolute rounded border border-slate-700/80 bg-[#0b111e]/95 px-1.5 py-0.5 font-mono text-[9px] text-slate-300 shadow-sm whitespace-nowrap"
          >
            {data.label && <span className={isHot ? 'text-orange-300 font-semibold' : ''}>{data.label}</span>}
            {data.partitioning && (
              <span className="ml-1 text-sky-400">
                {data.label ? `• ${data.partitioning}` : data.partitioning}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
