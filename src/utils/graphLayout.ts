import dagre from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import type {
  EdgeMetricId,
  GraphDirection,
  GraphViewMode,
  HeatmapMetricId,
  NormalizedPlan,
  PlanNodeRecord,
  StageNode,
} from '@/types/plan';
import {
  computeEdgeThickness,
  computeHeatIntensity,
  formatEdgeMetric,
  getHeatStyle,
  HEATMAP_METRICS,
  type HeatStyle,
} from './heatmap';

export interface StageGroupNodeData extends Record<string, unknown> {
  kind: 'stageGroup';
  stage: StageNode;
  heatStyle: HeatStyle;
  metricLabel: string;
  metricFormatted: string;
  metricShare: number;
  hasOomOrFail: boolean;
  hasSkew: boolean;
  onToggleCollapse: (stageId: string) => void;
  onInspectStage: (stageId: string) => void;
}

export interface StageSummaryNodeData extends Record<string, unknown> {
  kind: 'stageSummary';
  stage: StageNode;
  heatStyle: HeatStyle;
  metricLabel: string;
  metricFormatted: string;
  metricShare: number;
  hasOomOrFail: boolean;
  hasSkew: boolean;
  direction: GraphDirection;
  onToggleExpand: (stageId: string) => void;
  onInspectStage: (stageId: string) => void;
}

export interface OperatorNodeData extends Record<string, unknown> {
  kind: 'operatorNode';
  planNode: PlanNodeRecord;
  stage: StageNode;
  heatStyle: HeatStyle;
  metricLabel: string;
  metricFormatted: string;
  metricShare: number;
  isSearchMatch: boolean;
  isActiveSearchMatch: boolean;
  direction: GraphDirection;
  onInspectNode: (globalKey: string) => void;
}

export interface DataFlowEdgeData extends Record<string, unknown> {
  label?: string;
  partitioning?: string;
  strokeWidth: number;
  isInterStage: boolean;
  isHot: boolean;
}

export type AppGraphNode = Node<StageGroupNodeData | StageSummaryNodeData | OperatorNodeData>;
export type AppGraphEdge = Edge<DataFlowEdgeData>;

const OPERATOR_WIDTH = 256;
const OPERATOR_HEIGHT = 116;
const STAGE_SUMMARY_WIDTH = 304;
const STAGE_SUMMARY_HEIGHT = 152;
const GROUP_HEADER_HEIGHT = 56;
const GROUP_PAD_X = 24;
const GROUP_PAD_Y = 20;

export interface BuildGraphOptions {
  plan: NormalizedPlan;
  viewMode: GraphViewMode;
  expandedStageIds: Set<string>;
  heatmapMetric: HeatmapMetricId;
  edgeMetric: EdgeMetricId;
  direction: GraphDirection;
  searchQuery: string;
  activeMatchGlobalKey: string | null;
  onToggleStageExpand: (stageId: string) => void;
  onInspectStage: (stageId: string) => void;
  onInspectNode: (globalKey: string) => void;
}

export function buildPlanGraph({
  plan,
  viewMode,
  expandedStageIds,
  heatmapMetric,
  edgeMetric,
  direction,
  searchQuery,
  activeMatchGlobalKey,
  onToggleStageExpand,
  onInspectStage,
  onInspectNode,
}: BuildGraphOptions): { nodes: AppGraphNode[]; edges: AppGraphEdge[]; matchingKeys: string[] } {
  const metricMeta = HEATMAP_METRICS[heatmapMetric];
  const normSearch = searchQuery.trim().toLowerCase();

  // Compute max values across all nodes and stages for heat normalization
  let maxNodeMetric = 0;
  let totalNodeMetric = 0;
  for (const pn of plan.planNodes) {
    const v = metricMeta.getNodeValue(pn);
    if (v > maxNodeMetric) maxNodeMetric = v;
    if (v > 0) totalNodeMetric += v;
  }

  let maxStageMetric = 0;
  let totalStageMetric = 0;
  for (const st of plan.stages) {
    const v = metricMeta.getStageValue(st);
    if (v > maxStageMetric) maxStageMetric = v;
    if (v > 0) totalStageMetric += v;
  }

  // Max edge flow for thickness scaling
  let maxEdgeVal = 0;
  for (const st of plan.stages) {
    const v = edgeMetric === 'rows' ? st.outputPositions : st.outputBytes;
    if (v > maxEdgeVal) maxEdgeVal = v;
  }
  for (const pn of plan.planNodes) {
    const v = edgeMetric === 'rows' ? pn.outputPositions : pn.outputBytes;
    if (v > maxEdgeVal) maxEdgeVal = v;
  }

  const matchingKeys: string[] = [];
  if (normSearch) {
    for (const pn of plan.planNodes) {
      const hay = [
        pn.name,
        pn.nodeId,
        `#${pn.nodeId}`,
        `stage ${pn.stageShortId}`,
        JSON.stringify(pn.descriptor),
        pn.details.join(' '),
        pn.operators.map((o) => o.operatorType).join(' '),
        pn.outputs.map((o) => o.name).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (hay.includes(normSearch)) {
        matchingKeys.push(pn.globalKey);
      }
    }
  }
  const matchSet = new Set(matchingKeys);

  // Determine which stages are expanded and have plan nodes
  const stageExpandedMap: Record<string, boolean> = {};
  for (const st of plan.stages) {
    stageExpandedMap[st.stageId] =
      viewMode === 'expanded' && expandedStageIds.has(st.stageId) && st.planNodeIds.length > 0;
  }

  // 1. Sub-Dagre layout for each expanded stage's internal operator tree
  interface StageSubLayout {
    width: number;
    height: number;
    nodePositions: Record<string, { x: number; y: number }>;
  }
  const subLayouts: Record<string, StageSubLayout> = {};

  for (const st of plan.stages) {
    if (!stageExpandedMap[st.stageId]) continue;

    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
      rankdir: direction,
      nodesep: 28,
      ranksep: 44,
      marginx: 0,
      marginy: 0,
    });

    const stageNodes = st.planNodeIds
      .map((nid) => plan.planNodeMap[`${st.shortId}:${nid}`])
      .filter(Boolean);

    for (const pn of stageNodes) {
      g.setNode(pn.nodeId, { width: OPERATOR_WIDTH, height: OPERATOR_HEIGHT });
    }

    for (const pn of stageNodes) {
      for (const childId of pn.childrenIds) {
        if (direction === 'BT') {
          // Data flows child -> parent (child at bottom, parent above)
          g.setEdge(childId, pn.nodeId);
        } else {
          // Tree top-down: parent -> child
          g.setEdge(pn.nodeId, childId);
        }
      }
    }

    dagre.layout(g);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const rawPos: Record<string, { x: number; y: number }> = {};

    for (const pn of stageNodes) {
      const pos = g.node(pn.nodeId);
      if (!pos) continue;
      const topLeftX = pos.x - OPERATOR_WIDTH / 2;
      const topLeftY = pos.y - OPERATOR_HEIGHT / 2;
      rawPos[pn.nodeId] = { x: topLeftX, y: topLeftY };
      minX = Math.min(minX, topLeftX);
      minY = Math.min(minY, topLeftY);
      maxX = Math.max(maxX, topLeftX + OPERATOR_WIDTH);
      maxY = Math.max(maxY, topLeftY + OPERATOR_HEIGHT);
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = OPERATOR_WIDTH;
      maxY = OPERATOR_HEIGHT;
    }

    const innerW = maxX - minX;
    const innerH = maxY - minY;
    const width = Math.max(510, innerW + GROUP_PAD_X * 2);
    const height = GROUP_HEADER_HEIGHT + GROUP_PAD_Y + innerH + GROUP_PAD_Y;

    const centeredOffsetX = (width - innerW) / 2;
    const nodePositions: Record<string, { x: number; y: number }> = {};
    for (const [nid, p] of Object.entries(rawPos)) {
      nodePositions[nid] = {
        x: Math.round(p.x - minX + centeredOffsetX),
        y: Math.round(p.y - minY + GROUP_HEADER_HEIGHT + GROUP_PAD_Y),
      };
    }

    subLayouts[st.stageId] = { width, height, nodePositions };
  }

  // 2. Macro-Dagre layout across stages
  const macro = new dagre.graphlib.Graph();
  macro.setDefaultEdgeLabel(() => ({}));
  macro.setGraph({
    rankdir: direction,
    nodesep: 56,
    ranksep: 88,
    marginx: 40,
    marginy: 40,
  });

  for (const st of plan.stages) {
    const sub = subLayouts[st.stageId];
    macro.setNode(st.stageId, {
      width: sub ? sub.width : STAGE_SUMMARY_WIDTH,
      height: sub ? sub.height : STAGE_SUMMARY_HEIGHT,
    });
  }

  for (const st of plan.stages) {
    for (const childId of st.subStageIds) {
      if (!plan.stageMap[childId]) continue;
      if (direction === 'BT') {
        macro.setEdge(childId, st.stageId);
      } else {
        macro.setEdge(st.stageId, childId);
      }
    }
  }

  dagre.layout(macro);

  // 3. Emit React Flow Nodes (parent group nodes MUST precede their child operator nodes!)
  const nodes: AppGraphNode[] = [];
  const edges: AppGraphEdge[] = [];

  for (const st of plan.stages) {
    const mPos = macro.node(st.stageId);
    const sub = subLayouts[st.stageId];
    const width = sub ? sub.width : STAGE_SUMMARY_WIDTH;
    const height = sub ? sub.height : STAGE_SUMMARY_HEIGHT;
    const topLeftX = Math.round((mPos?.x ?? 0) - width / 2);
    const topLeftY = Math.round((mPos?.y ?? 0) - height / 2);

    const stageVal = metricMeta.getStageValue(st);
    const stageIntensity = computeHeatIntensity(stageVal, maxStageMetric);
    const stageHeat = getHeatStyle(stageIntensity);
    const stageShare =
      heatmapMetric === 'rowAmplification' || heatmapMetric === 'skew'
        ? 0
        : totalStageMetric > 0
          ? stageVal / totalStageMetric
          : 0;

    const hasOomOrFail = st.state === 'FAILED' || st.failedTasks > 0;
    const hasSkew = st.tasks.length >= 4 && st.skew.maxSkewRatio >= 2.0;

    if (sub) {
      const groupId = `stage-group:${st.stageId}`;
      nodes.push({
        id: groupId,
        type: 'stageGroup',
        position: { x: topLeftX, y: topLeftY },
        style: { width, height },
        draggable: false,
        selectable: true,
        data: {
          kind: 'stageGroup',
          stage: st,
          heatStyle: stageHeat,
          metricLabel: metricMeta.shortLabel,
          metricFormatted: metricMeta.formatValue(stageVal),
          metricShare: stageShare,
          hasOomOrFail,
          hasSkew,
          onToggleCollapse: onToggleStageExpand,
          onInspectStage,
        },
      });

      // Emit child operator nodes right after the group container
      for (const nid of st.planNodeIds) {
        const pn = plan.planNodeMap[`${st.shortId}:${nid}`];
        if (!pn) continue;
        const pos = sub.nodePositions[nid] ?? { x: GROUP_PAD_X, y: GROUP_HEADER_HEIGHT + GROUP_PAD_Y };
        const nVal = metricMeta.getNodeValue(pn);
        const nIntensity = computeHeatIntensity(nVal, maxNodeMetric);
        const nHeat = getHeatStyle(nIntensity);
        const nShare =
          heatmapMetric === 'rowAmplification' || heatmapMetric === 'skew'
            ? 0
            : totalNodeMetric > 0
              ? nVal / totalNodeMetric
              : 0;

        nodes.push({
          id: `op:${pn.globalKey}`,
          type: 'operatorNode',
          parentId: groupId,
          extent: 'parent',
          position: pos,
          draggable: false,
          data: {
            kind: 'operatorNode',
            planNode: pn,
            stage: st,
            heatStyle: nHeat,
            metricLabel: metricMeta.shortLabel,
            metricFormatted: metricMeta.formatValue(nVal),
            metricShare: nShare,
            isSearchMatch: matchSet.has(pn.globalKey),
            isActiveSearchMatch: activeMatchGlobalKey === pn.globalKey,
            direction,
            onInspectNode,
          },
        });
      }

      // Intra-stage operator edges
      for (const nid of st.planNodeIds) {
        const pn = plan.planNodeMap[`${st.shortId}:${nid}`];
        if (!pn) continue;
        for (const childId of pn.childrenIds) {
          const childPn = plan.planNodeMap[`${st.shortId}:${childId}`];
          if (!childPn) continue;
          const flowBytes = childPn.outputBytes;
          const flowRows = childPn.outputPositions;
          const edgeVal = edgeMetric === 'rows' ? flowRows : flowBytes;
          const thickness =
            edgeMetric === 'uniform' ? 2 : computeEdgeThickness(edgeVal, maxEdgeVal);
          const label =
            edgeMetric === 'uniform' ? '' : formatEdgeMetric(flowBytes, flowRows, edgeMetric);

          const sourceId = direction === 'BT' ? `op:${childPn.globalKey}` : `op:${pn.globalKey}`;
          const targetId = direction === 'BT' ? `op:${pn.globalKey}` : `op:${childPn.globalKey}`;

          edges.push({
            id: `intra:${st.shortId}:${childId}->${nid}`,
            source: sourceId,
            target: targetId,
            type: 'dataFlow',
            data: {
              label: label || undefined,
              strokeWidth: thickness,
              isInterStage: false,
              isHot: maxEdgeVal > 0 && edgeVal / maxEdgeVal >= 0.45,
            },
          });
        }
      }
    } else {
      nodes.push({
        id: `stage:${st.stageId}`,
        type: 'stageSummary',
        position: { x: topLeftX, y: topLeftY },
        draggable: false,
        data: {
          kind: 'stageSummary',
          stage: st,
          heatStyle: stageHeat,
          metricLabel: metricMeta.shortLabel,
          metricFormatted: metricMeta.formatValue(stageVal),
          metricShare: stageShare,
          hasOomOrFail,
          hasSkew,
          direction,
          onToggleExpand: onToggleStageExpand,
          onInspectStage,
        },
      });
    }
  }

  // 4. Inter-stage edges (connect child root -> parent RemoteSource when expanded, else stageSummary -> stageSummary)
  for (const parentStage of plan.stages) {
    const parentExpanded = stageExpandedMap[parentStage.stageId];

    // Map childStageId -> matching RemoteSource planNodeId in parentStage
    const childToRemoteNode: Record<string, string> = {};
    if (parentExpanded) {
      for (const nid of parentStage.planNodeIds) {
        const pn = plan.planNodeMap[`${parentStage.shortId}:${nid}`];
        if (!pn) continue;
        for (const rsid of pn.remoteSourceStageIds) {
          childToRemoteNode[rsid] = pn.globalKey;
        }
      }
    }

    for (const childStageId of parentStage.subStageIds) {
      const childStage = plan.stageMap[childStageId];
      if (!childStage) continue;
      const childExpanded = stageExpandedMap[childStageId];

      const childEndpoint =
        childExpanded && childStage.rootPlanNodeId
          ? `op:${childStage.shortId}:${childStage.rootPlanNodeId}`
          : `stage:${childStage.stageId}`;

      const parentRemoteGlobalKey = childToRemoteNode[childStageId];
      const parentEndpoint =
        parentExpanded && parentRemoteGlobalKey
          ? `op:${parentRemoteGlobalKey}`
          : parentExpanded && parentStage.rootPlanNodeId
            ? `op:${parentStage.shortId}:${parentStage.rootPlanNodeId}`
            : `stage:${parentStage.stageId}`;

      const flowBytes = childStage.outputBytes;
      const flowRows = childStage.outputPositions;
      const edgeVal = edgeMetric === 'rows' ? flowRows : flowBytes;
      const thickness =
        edgeMetric === 'uniform' ? 2.2 : computeEdgeThickness(edgeVal, maxEdgeVal);
      const label =
        edgeMetric === 'uniform' ? '' : formatEdgeMetric(flowBytes, flowRows, edgeMetric);

      const sourceId = direction === 'BT' ? childEndpoint : parentEndpoint;
      const targetId = direction === 'BT' ? parentEndpoint : childEndpoint;

      edges.push({
        id: `inter:${childStage.shortId}->${parentStage.shortId}`,
        source: sourceId,
        target: targetId,
        type: 'dataFlow',
        animated: childStage.outputBytes > 1024 ** 3,
        data: {
          label: label || undefined,
          partitioning: childStage.outputPartitioningLabel !== 'NONE' ? childStage.outputPartitioningLabel : undefined,
          strokeWidth: thickness,
          isInterStage: true,
          isHot: maxEdgeVal > 0 && edgeVal / maxEdgeVal >= 0.45,
        },
      });
    }
  }

  return { nodes, edges, matchingKeys };
}
