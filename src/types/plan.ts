export type HeatmapMetricId =
  | 'cpu'
  | 'wall'
  | 'blocked'
  | 'memory'
  | 'physicalInput'
  | 'network'
  | 'spilled'
  | 'rowAmplification'
  | 'skew';

export type EdgeMetricId = 'bytes' | 'rows' | 'uniform';
export type GraphViewMode = 'expanded' | 'stages';
export type GraphDirection = 'BT' | 'TB';
export type ActiveTab = 'graph' | 'sql' | 'deepdive';

export interface ErrorCodeInfo {
  code: number;
  name: string;
  type: string;
  fatal: boolean;
}

export interface FailureInfo {
  type?: string;
  message?: string;
  cause?: FailureInfo | null;
  suppressed?: FailureInfo[];
  stack?: string[];
  errorCode?: ErrorCodeInfo;
}

export interface TrinoWarning {
  warningCode?: {
    code?: number;
    name?: string;
  };
  message?: string;
}

export interface TableColumnInfo {
  name: string;
  type: string;
}

export interface TableInputInfo {
  connectorName: string;
  catalogName: string;
  catalogVersion?: string;
  schema: string;
  table: string;
  connectorInfo?: Record<string, unknown>;
  columns: TableColumnInfo[];
}

export interface ColumnLineage {
  column: TableColumnInfo;
  sourceColumns: Array<{
    tableName: string;
    columnName: string;
  }>;
}

export interface TableOutputInfo {
  catalogName: string;
  catalogVersion?: string;
  schema: string;
  table: string;
  columns: ColumnLineage[];
}

export interface ReferencedTableInfo {
  catalog: string;
  schema: string;
  table: string;
  authorization?: string;
  filters?: unknown[];
  columns: Array<{ column: string }>;
}

export interface RoutineInfo {
  routine: string;
  authorization?: string;
}

export interface SessionInfo {
  user: string;
  originalUser?: string;
  principal?: string;
  source?: string;
  catalog?: string;
  schema?: string;
  timeZoneKey?: number;
  remoteUserAddress?: string;
  userAgent?: string;
  clientInfoRaw?: string;
  clientInfoParsed?: Record<string, unknown> | null;
  groups: string[];
  systemProperties: Record<string, string>;
  catalogProperties: Record<string, Record<string, string>>;
}

export interface DynamicFilterStat {
  dynamicFilterId: string;
  simplifiedDomain: string;
  collectionDuration: string;
  collectionDurationMs: number;
}

export interface DynamicFiltersSummary {
  dynamicFilterDomainStats: DynamicFilterStat[];
  lazyDynamicFilters: number;
  replicatedDynamicFilters: number;
  totalDynamicFilters: number;
  dynamicFiltersCompleted: number;
}

export interface OptimizerRuleSummary {
  rule: string;
  shortRule: string;
  invocations: number;
  applied: number;
  totalTimeMs: number;
  failures: number;
}

export interface ExchangeMetricEntry {
  name: string;
  kind: 'count' | 'distribution' | 'raw';
  total?: number;
  min?: number | null;
  max?: number | null;
  p50?: number | null;
  p95?: number | null;
  p99?: number | null;
  raw?: unknown;
}

export interface ExchangeMetricGroup {
  exchangeId: string;
  metrics: ExchangeMetricEntry[];
}

export interface StageGcStat {
  stageId: number;
  tasks: number;
  fullGcTasks: number;
  minFullGcSec: number;
  maxFullGcSec: number;
  totalFullGcSec: number;
  averageFullGcSec: number;
}

export interface QueryStatsNormalized {
  elapsedMs: number;
  queuedMs: number;
  resourceWaitingMs: number;
  dispatchingMs: number;
  analysisMs: number;
  planningMs: number;
  planningCpuMs: number;
  startingMs: number;
  executionMs: number;
  finishingMs: number;
  totalCpuMs: number;
  failedCpuMs: number;
  totalScheduledMs: number;
  failedScheduledMs: number;
  totalBlockedMs: number;
  fullyBlocked: boolean;
  blockedReasons: string[];
  peakUserMemoryBytes: number;
  peakTotalMemoryBytes: number;
  peakTaskUserMemoryBytes: number;
  peakTaskTotalMemoryBytes: number;
  cumulativeUserMemory: number;
  spilledDataBytes: number;
  physicalInputBytes: number;
  physicalInputPositions: number;
  physicalInputReadMs: number;
  internalNetworkInputBytes: number;
  internalNetworkInputPositions: number;
  processedInputBytes: number;
  processedInputPositions: number;
  outputBytes: number;
  outputPositions: number;
  physicalWrittenBytes: number;
  logicalWrittenBytes: number;
  writtenPositions: number;
  totalTasks: number;
  runningTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalDrivers: number;
  completedDrivers: number;
  dynamicFiltersStats: DynamicFiltersSummary | null;
  optimizerRulesSummaries: OptimizerRuleSummary[];
  exchangeMetrics: ExchangeMetricGroup[];
  stageGcStatistics: StageGcStat[];
}

export interface QueryMeta {
  queryId: string;
  state: string;
  trinoVersion: string;
  queryType?: string;
  updateType?: string;
  retryPolicy?: string;
  resourceGroupId: string[];
  selfUrl?: string;
  createTimeIso?: string;
  executionStartTimeIso?: string;
  endTimeIso?: string;
  createTimeMs: number | null;
  executionStartTimeMs: number | null;
  endTimeMs: number | null;
  progressPercentage: number | null;
  runningPercentage: number | null;
  errorType?: string;
  errorCode?: ErrorCodeInfo | null;
  failureInfo?: FailureInfo | null;
  warnings: TrinoWarning[];
}

export interface PercentileDistribution {
  min: number | null;
  p01: number | null;
  p05: number | null;
  p10: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  p90: number | null;
  p95: number | null;
  p99: number | null;
  max: number | null;
  total: number | null;
}

export interface CpuWallTimeSeries {
  startTimeEpochSeconds: number;
  bucketWidthSeconds: number;
  cpuNanosBuckets: number[];
  wallNanosBuckets: number[];
}

export interface OperatorMetricsSummary {
  stageId: string;
  pipelineId: number;
  operatorId: number;
  planNodeId: string;
  operatorType: string;
  totalDrivers: number;
  addInputCalls: number;
  addInputWallMs: number;
  addInputCpuMs: number;
  getOutputCalls: number;
  getOutputWallMs: number;
  getOutputCpuMs: number;
  finishCalls: number;
  finishWallMs: number;
  finishCpuMs: number;
  blockedWallMs: number;
  totalCpuMs: number;
  totalWallMs: number;
  peakUserMemoryBytes: number;
  peakRevocableMemoryBytes: number;
  spilledDataBytes: number;
  physicalInputBytes: number;
  physicalInputPositions: number;
  physicalInputReadMs: number;
  internalNetworkInputBytes: number;
  internalNetworkInputPositions: number;
  inputBytes: number;
  inputPositions: number;
  sumSquaredInputPositions: number;
  outputBytes: number;
  outputPositions: number;
  physicalWrittenBytes: number;
  dynamicFilterSplitsProcessed: number;
  driverSkewCv: number;
  durationMetrics: Record<string, number>;
  countMetrics: Record<string, number>;
  distributions: Record<string, PercentileDistribution>;
  timeSeries: CpuWallTimeSeries | null;
  connectorMetrics: Record<string, number | PercentileDistribution | string>;
  pipelineMetrics: Record<string, number | PercentileDistribution | string>;
}

export interface PlanNodeEstimate {
  outputRowCount: number | null;
  cpuCost: number | null;
  maxMemory: number | null;
  networkCost: number | null;
}

export interface PlanNodeRecord {
  globalKey: string;
  nodeId: string;
  stageId: string;
  stageShortId: string;
  name: string;
  descriptor: Record<string, unknown>;
  details: string[];
  outputs: TableColumnInfo[];
  childrenIds: string[];
  parentId: string | null;
  remoteSourceStageIds: string[];
  estimates: PlanNodeEstimate | null;
  operators: OperatorMetricsSummary[];
  // Rolled-up runtime metrics across attached operators
  totalCpuMs: number;
  addInputCpuMs: number;
  getOutputCpuMs: number;
  finishCpuMs: number;
  totalWallMs: number;
  blockedWallMs: number;
  peakUserMemoryBytes: number;
  spilledDataBytes: number;
  physicalInputBytes: number;
  physicalInputPositions: number;
  physicalInputReadMs: number;
  internalNetworkInputBytes: number;
  internalNetworkInputPositions: number;
  inputBytes: number;
  inputPositions: number;
  outputBytes: number;
  outputPositions: number;
  physicalWrittenBytes: number;
  totalDrivers: number;
  rowAmplification: number;
  driverSkewRatio: number;
}

export interface TaskSummary {
  taskId: string;
  shortTaskId: string;
  stageId: string;
  state: string;
  nodeId: string;
  speculative: boolean;
  elapsedMs: number;
  queuedMs: number;
  cpuMs: number;
  scheduledMs: number;
  blockedMs: number;
  peakMemoryBytes: number;
  memoryReservationBytes: number;
  spilledBytes: number;
  physicalInputBytes: number;
  networkInputBytes: number;
  processedInputPositions: number;
  outputBytes: number;
  outputPositions: number;
  fullGcCount: number;
  fullGcMs: number;
  startTimeMs: number | null;
  endTimeMs: number | null;
  failures: FailureInfo[];
}

export interface SkewMetricSummary {
  min: number;
  median: number;
  p95: number;
  max: number;
  maxToMedianRatio: number;
  outlierTaskId: string | null;
}

export interface StageSkewStats {
  peakMemory: SkewMetricSummary;
  cpu: SkewMetricSummary;
  elapsed: SkewMetricSummary;
  inputPositions: SkewMetricSummary;
  maxSkewRatio: number;
}

export interface StageNode {
  stageId: string;
  shortId: string;
  state: string;
  coordinatorOnly: boolean;
  subStageIds: string[];
  parentStageIds: string[];
  partitioningLabel: string;
  outputPartitioningLabel: string;
  scaleWriters: boolean;
  rootPlanNodeId: string | null;
  planNodeIds: string[];
  // Stage stats
  totalTasks: number;
  runningTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalDrivers: number;
  completedDrivers: number;
  totalCpuMs: number;
  failedCpuMs: number;
  totalScheduledMs: number;
  failedScheduledMs: number;
  totalBlockedMs: number;
  fullyBlocked: boolean;
  blockedReasons: string[];
  peakUserMemoryBytes: number;
  peakRevocableMemoryBytes: number;
  spilledDataBytes: number;
  physicalInputBytes: number;
  physicalInputPositions: number;
  physicalInputReadMs: number;
  internalNetworkInputBytes: number;
  internalNetworkInputPositions: number;
  processedInputBytes: number;
  processedInputPositions: number;
  outputBytes: number;
  outputPositions: number;
  physicalWrittenBytes: number;
  gcInfo: StageGcStat | null;
  wallStartMs: number | null;
  wallEndMs: number | null;
  wallDurationMs: number;
  tasks: TaskSummary[];
  skew: StageSkewStats;
}

export interface WorkerSummary {
  nodeId: string;
  totalTasks: number;
  failedTasks: number;
  abortedTasks: number;
  completedTasks: number;
  maxTaskPeakMemoryBytes: number;
  sumTaskPeakMemoryBytes: number;
  totalCpuMs: number;
  totalScheduledMs: number;
  totalBlockedMs: number;
  totalFullGcCount: number;
  totalFullGcMs: number;
  stageIds: string[];
}

export type HotspotSeverity = 'critical' | 'warning' | 'info';
export type HotspotCategory =
  | 'failure'
  | 'skew'
  | 'cpu'
  | 'blocked'
  | 'memory'
  | 'io'
  | 'amplification'
  | 'dynamic_filter'
  | 'gc'
  | 'retries';

export interface Hotspot {
  id: string;
  severity: HotspotSeverity;
  category: HotspotCategory;
  title: string;
  description: string;
  metricBadge: string;
  target: {
    tab?: ActiveTab;
    stageId?: string;
    planNodeGlobalKey?: string;
    taskId?: string;
  };
}

export interface NormalizedPlan {
  meta: QueryMeta;
  sql: string;
  inputs: TableInputInfo[];
  output: TableOutputInfo | null;
  referencedTables: ReferencedTableInfo[];
  routines: RoutineInfo[];
  session: SessionInfo;
  queryStats: QueryStatsNormalized;
  outputStageId: string;
  stages: StageNode[];
  stageMap: Record<string, StageNode>;
  planNodes: PlanNodeRecord[];
  planNodeMap: Record<string, PlanNodeRecord>;
  workers: WorkerSummary[];
  hotspots: Hotspot[];
  unmatchedOperatorCount: number;
}
