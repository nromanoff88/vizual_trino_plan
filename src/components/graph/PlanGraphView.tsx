import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Focus,
  Layers,
  Search,
  Workflow,
  X,
} from 'lucide-react';
import type {
  EdgeMetricId,
  GraphDirection,
  GraphViewMode,
  HeatmapMetricId,
  NormalizedPlan,
} from '@/types/plan';
import { buildPlanGraph } from '@/utils/graphLayout';
import { HEATMAP_METRICS, HEATMAP_METRIC_LIST } from '@/utils/heatmap';
import { DataFlowEdge } from './DataFlowEdge';
import { OperatorNode } from './OperatorNode';
import { StageGroupNode } from './StageGroupNode';
import { StageSummaryNode } from './StageSummaryNode';
import { InspectorDrawer } from '@/components/inspector/InspectorDrawer';

const NODE_TYPES = {
  stageGroup: StageGroupNode,
  stageSummary: StageSummaryNode,
  operatorNode: OperatorNode,
};

const EDGE_TYPES = {
  dataFlow: DataFlowEdge,
};

export interface SelectionTarget {
  kind: 'node' | 'stage';
  id: string; // globalKey for node, stageId for stage
  focusTaskId?: string;
}

interface PlanGraphViewProps {
  plan: NormalizedPlan;
  selection: SelectionTarget | null;
  onSelect: (target: SelectionTarget | null) => void;
  focusRequestToken: number;
}

function PlanGraphInner({
  plan,
  selection,
  onSelect,
  focusRequestToken,
}: PlanGraphViewProps) {
  const { fitView, getNode, setCenter } = useReactFlow();

  const [viewMode, setViewMode] = useState<GraphViewMode>('expanded');
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetricId>('cpu');
  const [edgeMetric, setEdgeMetric] = useState<EdgeMetricId>('bytes');
  const [direction, setDirection] = useState<GraphDirection>('BT');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Default: expand stages that have plan nodes
  const [expandedStageIds, setExpandedStageIds] = useState<Set<string>>(() => {
    return new Set(plan.stages.filter((s) => s.planNodeIds.length > 0).map((s) => s.stageId));
  });

  // Reset expanded stages when loading a new plan
  useEffect(() => {
    setExpandedStageIds(
      new Set(plan.stages.filter((s) => s.planNodeIds.length > 0).map((s) => s.stageId))
    );
  }, [plan]);

  const handleToggleStageExpand = useCallback((stageId: string) => {
    setViewMode('expanded');
    setExpandedStageIds((prev) => {
      const next = new Set(prev);
      if (next.has(stageId)) next.delete(stageId);
      else next.add(stageId);
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setViewMode('expanded');
    setExpandedStageIds(
      new Set(plan.stages.filter((s) => s.planNodeIds.length > 0).map((s) => s.stageId))
    );
  }, [plan]);

  const handleCollapseAll = useCallback(() => {
    setExpandedStageIds(new Set());
  }, []);

  const handleInspectStage = useCallback(
    (stageId: string) => {
      onSelect({ kind: 'stage', id: stageId });
    },
    [onSelect]
  );

  const handleInspectNode = useCallback(
    (globalKey: string) => {
      onSelect({ kind: 'node', id: globalKey });
    },
    [onSelect]
  );

  // Build graph nodes & edges
  const { nodes: rawNodes, edges, matchingKeys } = useMemo(() => {
    return buildPlanGraph({
      plan,
      viewMode,
      expandedStageIds,
      heatmapMetric,
      edgeMetric,
      direction,
      searchQuery,
      activeMatchGlobalKey: null,
      onToggleStageExpand: handleToggleStageExpand,
      onInspectStage: handleInspectStage,
      onInspectNode: handleInspectNode,
    });
  }, [
    plan,
    viewMode,
    expandedStageIds,
    heatmapMetric,
    edgeMetric,
    direction,
    searchQuery,
    handleToggleStageExpand,
    handleInspectStage,
    handleInspectNode,
  ]);

  const activeMatchGlobalKey =
    matchingKeys.length > 0 ? matchingKeys[activeMatchIdx % matchingKeys.length] : null;

  const nodes = useMemo(() => {
    return rawNodes.map((n) => {
      if (n.data.kind === 'operatorNode') {
        const isSel = selection?.kind === 'node' && selection.id === n.data.planNode.globalKey;
        const isActiveMatch = activeMatchGlobalKey === n.data.planNode.globalKey;
        return {
          ...n,
          selected: isSel,
          data: {
            ...n.data,
            isActiveSearchMatch: isActiveMatch,
          },
        };
      }
      if (n.data.kind === 'stageGroup' || n.data.kind === 'stageSummary') {
        const isSel = selection?.kind === 'stage' && selection.id === n.data.stage.stageId;
        return { ...n, selected: isSel };
      }
      return n;
    });
  }, [rawNodes, selection, activeMatchGlobalKey]);

  const focusNodeById = useCallback(
    (rfNodeId: string) => {
      const rfNode = getNode(rfNodeId);
      if (!rfNode) return;
      let absX = rfNode.position.x;
      let absY = rfNode.position.y;
      if (rfNode.parentId) {
        const parent = getNode(rfNode.parentId);
        if (parent) {
          absX += parent.position.x;
          absY += parent.position.y;
        }
      }
      const w = rfNode.measured?.width ?? 256;
      const h = rfNode.measured?.height ?? 116;
      setCenter(absX + w / 2, absY + h / 2, { zoom: 0.95, duration: 350 });
    },
    [getNode, setCenter]
  );

  // Auto-ensure stage is expanded and pan camera when external selection focus is triggered
  useEffect(() => {
    if (!selection || focusRequestToken === 0) return;

    if (selection.kind === 'node') {
      const pn = plan.planNodeMap[selection.id];
      if (pn) {
        setViewMode('expanded');
        setExpandedStageIds((prev) => {
          if (prev.has(pn.stageId)) return prev;
          const next = new Set(prev);
          next.add(pn.stageId);
          return next;
        });
        const timer = setTimeout(() => focusNodeById(`op:${pn.globalKey}`), 80);
        return () => clearTimeout(timer);
      }
    } else if (selection.kind === 'stage') {
      const timer = setTimeout(() => {
        const groupRf = getNode(`stage-group:${selection.id}`);
        if (groupRf) {
          focusNodeById(groupRf.id);
        } else {
          focusNodeById(`stage:${selection.id}`);
        }
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [selection, focusRequestToken, plan.planNodeMap, focusNodeById, getNode]);

  // Fit view on initial mount or view mode toggle
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.14, duration: 250 }), 60);
    return () => clearTimeout(t);
  }, [plan, viewMode, direction, fitView]);

  const jumpToSearchMatch = (nextIdx: number) => {
    if (matchingKeys.length === 0) return;
    const wrapped = (nextIdx + matchingKeys.length) % matchingKeys.length;
    setActiveMatchIdx(wrapped);
    const key = matchingKeys[wrapped];
    const pn = plan.planNodeMap[key];
    if (pn) {
      setViewMode('expanded');
      setExpandedStageIds((prev) => {
        if (prev.has(pn.stageId)) return prev;
        const next = new Set(prev);
        next.add(pn.stageId);
        return next;
      });
      setTimeout(() => focusNodeById(`op:${key}`), 70);
    }
  };

  const activeMetricDesc = HEATMAP_METRICS[heatmapMetric].description;

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      <div className="flex flex-1 flex-col min-w-0">
        {/* Graph Control Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0d1322] px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('expanded')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'expanded'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Workflow className="h-3.5 w-3.5" />
                Stages + Operators
              </button>
              <button
                type="button"
                onClick={() => setViewMode('stages')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'stages'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Stages Only
              </button>
            </div>

            {/* Heatmap Metric Selector */}
            <div className="flex items-center gap-1.5" title={activeMetricDesc}>
              <label htmlFor="heatmap-metric-select" className="text-[11px] font-medium text-slate-400">
                Heatmap:
              </label>
              <select
                id="heatmap-metric-select"
                name="heatmapMetric"
                value={heatmapMetric}
                onChange={(e) => setHeatmapMetric(e.target.value as HeatmapMetricId)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none cursor-pointer"
              >
                {HEATMAP_METRIC_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Heat legend */}
            <div className="hidden xl:flex items-center gap-1 rounded border border-slate-800 bg-slate-950/70 px-2 py-1 text-[10px] text-slate-400">
              <span>Low</span>
              <span className="h-2 w-3 rounded-sm bg-sky-500/70" />
              <span className="h-2 w-3 rounded-sm bg-amber-500/80" />
              <span className="h-2 w-3 rounded-sm bg-orange-500/90" />
              <span className="h-2 w-3 rounded-sm bg-rose-500" />
              <span>Hot</span>
            </div>

            {/* Edge Metric */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="edge-metric-select" className="text-[11px] font-medium text-slate-400">
                Edges:
              </label>
              <select
                id="edge-metric-select"
                name="edgeMetric"
                value={edgeMetric}
                onChange={(e) => setEdgeMetric(e.target.value as EdgeMetricId)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none cursor-pointer"
              >
                <option value="bytes">Bytes + Rows</option>
                <option value="rows">Rows Only</option>
                <option value="uniform">Clean (Uniform)</option>
              </select>
            </div>

            {/* Flow Direction */}
            <button
              type="button"
              onClick={() => setDirection((d) => (d === 'BT' ? 'TB' : 'BT'))}
              title="Toggle graph orientation"
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {direction === 'BT' ? (
                <>
                  <ArrowUp className="h-3.5 w-3.5 text-sky-400" />
                  <span>Data Flow</span>
                </>
              ) : (
                <>
                  <ArrowDown className="h-3.5 w-3.5 text-sky-400" />
                  <span>Top-Down</span>
                </>
              )}
            </button>

            {viewMode === 'expanded' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExpandAll}
                  title="Expand all stages"
                  className="rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCollapseAll}
                  title="Collapse all stages"
                  className="rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Search & Fit View */}
          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-500" />
              <input
                id="graph-node-search"
                name="graphNodeSearch"
                aria-label="Search plan operators"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setActiveMatchIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    jumpToSearchMatch(activeMatchIdx + (e.shiftKey ? -1 : 1));
                  }
                }}
                placeholder="Search operator, #id, table, col..."
                className="w-56 rounded-md border border-slate-700 bg-slate-950 pl-7 pr-16 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              {searchQuery && (
                <div className="absolute right-1 flex items-center gap-0.5">
                  <span className="font-mono text-[10px] text-slate-400 mr-0.5">
                    {matchingKeys.length > 0
                      ? `${(activeMatchIdx % matchingKeys.length) + 1}/${matchingKeys.length}`
                      : '0'}
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpToSearchMatch(activeMatchIdx - 1)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                  >
                    <ChevronLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToSearchMatch(activeMatchIdx + 1)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                  >
                    <ChevronRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => fitView({ padding: 0.14, duration: 250 })}
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              <Focus className="h-3.5 w-3.5 text-sky-400" />
              <span>Fit</span>
            </button>
          </div>
        </div>

        {/* React Flow Canvas */}
        <div className="relative flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            minZoom={0.1}
            maxZoom={2}
            onPaneClick={() => onSelect(null)}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) => {
                if (n.type === 'stageGroup') return 'rgba(30, 41, 59, 0.35)';
                const d = n.data as { heatStyle?: { barColor?: string } };
                return d?.heatStyle?.barColor ?? '#475569';
              }}
              maskColor="rgba(9, 13, 22, 0.7)"
            />
          </ReactFlow>
        </div>
      </div>

      {/* Right-side Inspector Drawer */}
      {selection && (
        <InspectorDrawer
          plan={plan}
          selection={selection}
          onSelect={onSelect}
          onClose={() => onSelect(null)}
        />
      )}
    </div>
  );
}

export function PlanGraphView(props: PlanGraphViewProps) {
  return (
    <ReactFlowProvider>
      <PlanGraphInner {...props} />
    </ReactFlowProvider>
  );
}
