import type {
  CpuWallTimeSeries,
  DynamicFilterStat,
  ExchangeMetricEntry,
  ExchangeMetricGroup,
  FailureInfo,
  NormalizedPlan,
  OperatorMetricsSummary,
  OptimizerRuleSummary,
  PercentileDistribution,
  PlanNodeEstimate,
  PlanNodeRecord,
  QueryStatsNormalized,
  SessionInfo,
  SkewMetricSummary,
  StageGcStat,
  StageNode,
  TableInputInfo,
  TableOutputInfo,
  TaskSummary,
  WorkerSummary,
} from '@/types/plan';
import { detectHotspots } from './diagnostics';
import {
  extractShortStageId,
  extractShortTaskId,
  parseDataSizeBytes,
  parseDurationMs,
  parseFiniteNumber,
  parseTimestampMs,
} from './units';

type RawObj = Record<string, unknown>;

function asObj(val: unknown): RawObj {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as RawObj) : {};
}

function asArr(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : val == null ? fallback : String(val);
}

function asNum(val: unknown, fallback = 0): number {
  const n = parseFiniteNumber(val);
  return n ?? fallback;
}

function isDistributionObj(val: unknown): boolean {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const o = val as RawObj;
  return 'p50' in o && 'min' in o && 'max' in o;
}

function isTimeSeriesObj(val: unknown): boolean {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const o = val as RawObj;
  return Array.isArray(o.cpuNanosBuckets) && Array.isArray(o.wallNanosBuckets);
}

function parseDistribution(o: RawObj): PercentileDistribution {
  return {
    min: parseFiniteNumber(o.min),
    p01: parseFiniteNumber(o.p01),
    p05: parseFiniteNumber(o.p05),
    p10: parseFiniteNumber(o.p10),
    p25: parseFiniteNumber(o.p25),
    p50: parseFiniteNumber(o.p50),
    p75: parseFiniteNumber(o.p75),
    p90: parseFiniteNumber(o.p90),
    p95: parseFiniteNumber(o.p95),
    p99: parseFiniteNumber(o.p99),
    max: parseFiniteNumber(o.max),
    total: parseFiniteNumber(o.total),
  };
}

function parseTimeSeries(o: RawObj): CpuWallTimeSeries {
  return {
    startTimeEpochSeconds: asNum(o.startTimeEpochSeconds),
    bucketWidthSeconds: Math.max(1, asNum(o.bucketWidthSeconds, 1)),
    cpuNanosBuckets: asArr(o.cpuNanosBuckets).map((v) => asNum(v)),
    wallNanosBuckets: asArr(o.wallNanosBuckets).map((v) => asNum(v)),
  };
}

function classifyMetricMap(rawMap: unknown): {
  durationMetrics: Record<string, number>;
  countMetrics: Record<string, number>;
  distributions: Record<string, PercentileDistribution>;
  timeSeries: CpuWallTimeSeries | null;
  flat: Record<string, number | PercentileDistribution | string>;
} {
  const durationMetrics: Record<string, number> = {};
  const countMetrics: Record<string, number> = {};
  const distributions: Record<string, PercentileDistribution> = {};
  let timeSeries: CpuWallTimeSeries | null = null;
  const flat: Record<string, number | PercentileDistribution | string> = {};

  const obj = asObj(rawMap);
  for (const [key, val] of Object.entries(obj)) {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const vo = val as RawObj;
      if (isTimeSeriesObj(vo)) {
        timeSeries = parseTimeSeries(vo);
      } else if (isDistributionObj(vo)) {
        const dist = parseDistribution(vo);
        distributions[key] = dist;
        flat[key] = dist;
      } else if (typeof vo.duration === 'string') {
        const ms = parseDurationMs(vo.duration);
        durationMetrics[key] = ms;
        flat[key] = ms;
      } else if ('total' in vo) {
        const total = asNum(vo.total);
        countMetrics[key] = total;
        flat[key] = total;
      } else {
        flat[key] = JSON.stringify(vo);
      }
    } else if (typeof val === 'number' || typeof val === 'string') {
      flat[key] = val;
    }
  }

  return { durationMetrics, countMetrics, distributions, timeSeries, flat };
}

function formatPartitioningHandle(partObj: unknown): string {
  const p = asObj(partObj);
  const handle = asObj(p.connectorHandle ?? p);
  const typeStr = asStr(handle['@type']);
  if (!typeStr) return 'NONE';

  if (typeStr.includes('SystemPartitioningHandle')) {
    const fn = asStr(handle.function);
    const part = asStr(handle.partitioning);
    if (fn && part && fn !== part) return `${part} (${fn})`;
    return fn || part || 'SYSTEM';
  }
  if (typeStr.includes('IcebergPartitioningHandle')) {
    const fns = asArr(handle.partitionFunctions).map((f) => {
      const fo = asObj(f);
      const t = asStr(fo.transform, 'PARTITION');
      const sz = fo.size != null ? `[${fo.size}]` : '';
      return `${t}${sz}`;
    });
    return fns.length > 0 ? `Iceberg ${fns.join(', ')}` : 'Iceberg';
  }
  if (typeStr.includes('HivePartitioningHandle')) {
    return 'Hive Bucketed';
  }
  const shortClass = typeStr.split('.').pop()?.replace(/PartitioningHandle$/, '') || typeStr;
  return shortClass;
}

function parseSourceFragmentIds(descriptor: RawObj): string[] {
  const raw = descriptor.sourceFragmentIds;
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/^\[|\]$/g, '').trim();
    if (!cleaned) return [];
    return cleaned
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }
  return [];
}

interface RawTreeNode {
  id: string;
  name: string;
  descriptor: RawObj;
  details: string[];
  outputs: Array<{ name: string; type: string }>;
  children: RawTreeNode[];
}

function buildTreeFromPlanRoot(node: unknown): RawTreeNode | null {
  const obj = asObj(node);
  const id = asStr(obj.id);
  if (!id) return null;
  const rawType = asStr(obj['@type'], 'PlanNode');
  const name = rawType.charAt(0).toUpperCase() + rawType.slice(1);

  const children: RawTreeNode[] = [];
  const childKeys = ['source', 'probe', 'build', 'left', 'right', 'child'];
  for (const k of childKeys) {
    if (obj[k] && typeof obj[k] === 'object') {
      const c = buildTreeFromPlanRoot(obj[k]);
      if (c) children.push(c);
    }
  }
  if (Array.isArray(obj.sources)) {
    for (const s of obj.sources) {
      const c = buildTreeFromPlanRoot(s);
      if (c) children.push(c);
    }
  }

  const descriptor: RawObj = {};
  if (Array.isArray(obj.sourceFragmentIds)) {
    descriptor.sourceFragmentIds = JSON.stringify(obj.sourceFragmentIds);
  }
  if (obj.table) {
    descriptor.table = asStr(asObj(obj.table).connectorHandle ? asObj(asObj(obj.table).connectorHandle).tableName : obj.table);
  }

  return {
    id,
    name,
    descriptor,
    details: [],
    outputs: asArr(obj.outputs).map((o) => {
      const oo = asObj(o);
      return { name: asStr(oo.name, String(o)), type: asStr(oo.type, 'unknown') };
    }),
    children,
  };
}

function parseTreeFromJsonRep(jsonRepStr: unknown, planRoot: unknown): RawTreeNode | null {
  if (typeof jsonRepStr === 'string' && jsonRepStr.trim()) {
    try {
      const parsed = JSON.parse(jsonRepStr) as RawObj;
      const convert = (n: RawObj): RawTreeNode => ({
        id: asStr(n.id),
        name: asStr(n.name, 'PlanNode'),
        descriptor: asObj(n.descriptor),
        details: asArr(n.details).map((d) => asStr(d)),
        outputs: asArr(n.outputs).map((o) => {
          const oo = asObj(o);
          return { name: asStr(oo.name), type: asStr(oo.type) };
        }),
        children: asArr(n.children).map((c) => convert(asObj(c))),
      });
      return convert(parsed);
    } catch {
      // Fall back to plan.root
    }
  }
  return buildTreeFromPlanRoot(planRoot);
}

function parsePlanNodeEstimates(statsAndCosts: unknown, nodeId: string): PlanNodeEstimate | null {
  const sc = asObj(statsAndCosts);
  const stats = asObj(asObj(sc.stats)[nodeId]);
  const costs = asObj(asObj(sc.costs)[nodeId]);
  if (Object.keys(stats).length === 0 && Object.keys(costs).length === 0) {
    return null;
  }
  return {
    outputRowCount: parseFiniteNumber(stats.outputRowCount),
    cpuCost: parseFiniteNumber(costs.cpuCost),
    maxMemory: parseFiniteNumber(costs.maxMemory),
    networkCost: parseFiniteNumber(costs.networkCost),
  };
}

function computeSkewMetric(tasks: TaskSummary[], getValue: (t: TaskSummary) => number): SkewMetricSummary {
  if (tasks.length === 0) {
    return { min: 0, median: 0, p95: 0, max: 0, maxToMedianRatio: 1, outlierTaskId: null };
  }
  const pairs = tasks.map((t) => ({ id: t.taskId, val: getValue(t) })).sort((a, b) => a.val - b.val);
  const n = pairs.length;
  const min = pairs[0].val;
  const maxPair = pairs[n - 1];
  const median =
    n % 2 === 1 ? pairs[(n - 1) / 2].val : (pairs[n / 2 - 1].val + pairs[n / 2].val) / 2;
  const p95Idx = Math.min(n - 1, Math.floor(0.95 * (n - 1)));
  const p95 = pairs[p95Idx].val;
  const ratio = median > 0 ? maxPair.val / median : maxPair.val > 0 ? maxPair.val : 1;
  return {
    min,
    median,
    p95,
    max: maxPair.val,
    maxToMedianRatio: Number.isFinite(ratio) ? ratio : 1,
    outlierTaskId: maxPair.id,
  };
}

function flattenStages(raw: RawObj): { outputStageId: string; rawStages: RawObj[] } {
  const stagesWrapper = raw.stages;
  if (stagesWrapper && typeof stagesWrapper === 'object' && !Array.isArray(stagesWrapper)) {
    const sw = stagesWrapper as RawObj;
    if (Array.isArray(sw.stages)) {
      return {
        outputStageId: asStr(sw.outputStageId),
        rawStages: sw.stages.map((s) => asObj(s)),
      };
    }
  }
  // Legacy recursive outputStage (Trino 3xx)
  const collected: RawObj[] = [];
  const rootStage = asObj(raw.outputStage);
  const visit = (st: RawObj) => {
    const sid = asStr(st.stageId);
    if (!sid) return;
    const children = asArr(st.subStages).map((c) => asObj(c));
    const subIds = children.map((c) => asStr(c.stageId)).filter(Boolean);
    collected.push({ ...st, subStages: subIds });
    for (const c of children) {
      visit(c);
    }
  };
  if (Object.keys(rootStage).length > 0) {
    visit(rootStage);
  }
  return {
    outputStageId: asStr(rootStage.stageId) || (collected[0] ? asStr(collected[0].stageId) : ''),
    rawStages: collected,
  };
}

function parseFailureInfo(raw: unknown): FailureInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as RawObj;
  return {
    type: typeof o.type === 'string' ? o.type : undefined,
    message: typeof o.message === 'string' ? o.message : undefined,
    cause: o.cause ? parseFailureInfo(o.cause) : null,
    suppressed: Array.isArray(o.suppressed)
      ? (o.suppressed.map((s) => parseFailureInfo(s)).filter(Boolean) as FailureInfo[])
      : undefined,
    stack: Array.isArray(o.stack) ? o.stack.map((s) => String(s)) : undefined,
    errorCode: o.errorCode ? (asObj(o.errorCode) as unknown as FailureInfo['errorCode']) : undefined,
  };
}

function parseOperatorSummary(rawOp: RawObj): OperatorMetricsSummary {
  const addInputCpuMs = parseDurationMs(rawOp.addInputCpu);
  const getOutputCpuMs = parseDurationMs(rawOp.getOutputCpu);
  const finishCpuMs = parseDurationMs(rawOp.finishCpu);
  const addInputWallMs = parseDurationMs(rawOp.addInputWall);
  const getOutputWallMs = parseDurationMs(rawOp.getOutputWall);
  const finishWallMs = parseDurationMs(rawOp.finishWall);
  const blockedWallMs = parseDurationMs(rawOp.blockedWall);

  const totalDrivers = asNum(rawOp.totalDrivers);
  const inputPositions = asNum(rawOp.inputPositions);
  const sumSquaredInputPositions = asNum(rawOp.sumSquaredInputPositions);

  let driverSkewCv = 0;
  if (totalDrivers > 1 && inputPositions > 0 && sumSquaredInputPositions > 0) {
    const varianceFactor = (totalDrivers * sumSquaredInputPositions) / (inputPositions * inputPositions) - 1;
    driverSkewCv = Math.sqrt(Math.max(0, varianceFactor));
  }

  const classifiedMetrics = classifyMetricMap(rawOp.metrics);
  const classifiedConnector = classifyMetricMap(rawOp.connectorMetrics);
  const classifiedPipeline = classifyMetricMap(rawOp.pipelineMetrics);

  return {
    stageId: asStr(rawOp.stageId),
    pipelineId: asNum(rawOp.pipelineId),
    operatorId: asNum(rawOp.operatorId),
    planNodeId: asStr(rawOp.planNodeId),
    operatorType: asStr(rawOp.operatorType, 'Operator'),
    totalDrivers,
    addInputCalls: asNum(rawOp.addInputCalls),
    addInputWallMs,
    addInputCpuMs,
    getOutputCalls: asNum(rawOp.getOutputCalls),
    getOutputWallMs,
    getOutputCpuMs,
    finishCalls: asNum(rawOp.finishCalls),
    finishWallMs,
    finishCpuMs,
    blockedWallMs,
    totalCpuMs: addInputCpuMs + getOutputCpuMs + finishCpuMs,
    totalWallMs: addInputWallMs + getOutputWallMs + finishWallMs,
    peakUserMemoryBytes: parseDataSizeBytes(rawOp.peakUserMemoryReservation),
    peakRevocableMemoryBytes: parseDataSizeBytes(rawOp.peakRevocableMemoryReservation),
    spilledDataBytes: parseDataSizeBytes(rawOp.spilledDataSize),
    physicalInputBytes: parseDataSizeBytes(rawOp.physicalInputDataSize),
    physicalInputPositions: asNum(rawOp.physicalInputPositions),
    physicalInputReadMs: parseDurationMs(rawOp.physicalInputReadTime),
    internalNetworkInputBytes: parseDataSizeBytes(rawOp.internalNetworkInputDataSize),
    internalNetworkInputPositions: asNum(rawOp.internalNetworkInputPositions),
    inputBytes: parseDataSizeBytes(rawOp.inputDataSize),
    inputPositions,
    sumSquaredInputPositions,
    outputBytes: parseDataSizeBytes(rawOp.outputDataSize),
    outputPositions: asNum(rawOp.outputPositions),
    physicalWrittenBytes: parseDataSizeBytes(rawOp.physicalWrittenDataSize),
    dynamicFilterSplitsProcessed: asNum(rawOp.dynamicFilterSplitsProcessed),
    driverSkewCv,
    durationMetrics: classifiedMetrics.durationMetrics,
    countMetrics: classifiedMetrics.countMetrics,
    distributions: classifiedMetrics.distributions,
    timeSeries: classifiedMetrics.timeSeries,
    connectorMetrics: classifiedConnector.flat,
    pipelineMetrics: classifiedPipeline.flat,
  };
}

function parseSession(rawSession: RawObj): SessionInfo {
  const clientInfoRaw = typeof rawSession.clientInfo === 'string' ? rawSession.clientInfo : undefined;
  let clientInfoParsed: Record<string, unknown> | null = null;
  if (clientInfoRaw && clientInfoRaw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(clientInfoRaw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        clientInfoParsed = parsed as Record<string, unknown>;
      }
    } catch {
      clientInfoParsed = null;
    }
  }

  const catalogProps: Record<string, Record<string, string>> = {};
  for (const [cat, props] of Object.entries(asObj(rawSession.catalogProperties))) {
    const inner: Record<string, string> = {};
    for (const [k, v] of Object.entries(asObj(props))) {
      inner[k] = asStr(v);
    }
    catalogProps[cat] = inner;
  }

  const sysProps: Record<string, string> = {};
  for (const [k, v] of Object.entries(asObj(rawSession.systemProperties))) {
    sysProps[k] = asStr(v);
  }

  return {
    user: asStr(rawSession.user, 'unknown'),
    originalUser: typeof rawSession.originalUser === 'string' ? rawSession.originalUser : undefined,
    principal: typeof rawSession.principal === 'string' ? rawSession.principal : undefined,
    source: typeof rawSession.source === 'string' ? rawSession.source : undefined,
    catalog: typeof rawSession.catalog === 'string' ? rawSession.catalog : undefined,
    schema: typeof rawSession.schema === 'string' ? rawSession.schema : undefined,
    timeZoneKey: parseFiniteNumber(rawSession.timeZoneKey) ?? undefined,
    remoteUserAddress: typeof rawSession.remoteUserAddress === 'string' ? rawSession.remoteUserAddress : undefined,
    userAgent: typeof rawSession.userAgent === 'string' ? rawSession.userAgent : undefined,
    clientInfoRaw,
    clientInfoParsed,
    groups: asArr(rawSession.groups).map((g) => asStr(g)),
    systemProperties: sysProps,
    catalogProperties: catalogProps,
  };
}

function parseQueryStats(rawQs: RawObj): QueryStatsNormalized {
  const rawDf = rawQs.dynamicFiltersStats ? asObj(rawQs.dynamicFiltersStats) : null;
  const dynamicFiltersStats = rawDf
    ? {
        dynamicFilterDomainStats: asArr(rawDf.dynamicFilterDomainStats).map((d): DynamicFilterStat => {
          const dob = asObj(d);
          const colDur = asStr(dob.collectionDuration, '0ms');
          return {
            dynamicFilterId: asStr(dob.dynamicFilterId),
            simplifiedDomain: asStr(dob.simplifiedDomain),
            collectionDuration: colDur,
            collectionDurationMs: parseDurationMs(colDur),
          };
        }),
        lazyDynamicFilters: asNum(rawDf.lazyDynamicFilters),
        replicatedDynamicFilters: asNum(rawDf.replicatedDynamicFilters),
        totalDynamicFilters: asNum(rawDf.totalDynamicFilters),
        dynamicFiltersCompleted: asNum(rawDf.dynamicFiltersCompleted),
      }
    : null;

  const optimizerRulesSummaries: OptimizerRuleSummary[] = asArr(rawQs.optimizerRulesSummaries).map((r) => {
    const ro = asObj(r);
    const fullRule = asStr(ro.rule);
    return {
      rule: fullRule,
      shortRule: fullRule.split('.').pop() || fullRule,
      invocations: asNum(ro.invocations),
      applied: asNum(ro.applied),
      totalTimeMs: asNum(ro.totalTime) / 1e6,
      failures: asNum(ro.failures),
    };
  });

  const exchangeMetrics: ExchangeMetricGroup[] = Object.entries(asObj(rawQs.exchangeMetrics)).map(
    ([exchangeId, groupObj]) => {
      const entries: ExchangeMetricEntry[] = Object.entries(asObj(groupObj)).map(([name, val]) => {
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const vo = val as RawObj;
          if (isDistributionObj(vo)) {
            return {
              name,
              kind: 'distribution',
              min: parseFiniteNumber(vo.min),
              max: parseFiniteNumber(vo.max),
              p50: parseFiniteNumber(vo.p50),
              p95: parseFiniteNumber(vo.p95),
              p99: parseFiniteNumber(vo.p99),
            };
          }
          if ('total' in vo) {
            return {
              name,
              kind: 'count',
              total: asNum(vo.total),
            };
          }
        }
        return { name, kind: 'raw', raw: val };
      });
      return { exchangeId, metrics: entries };
    }
  );

  const stageGcStatistics: StageGcStat[] = asArr(rawQs.stageGcStatistics).map((g) => {
    const go = asObj(g);
    return {
      stageId: asNum(go.stageId),
      tasks: asNum(go.tasks),
      fullGcTasks: asNum(go.fullGcTasks),
      minFullGcSec: asNum(go.minFullGcSec),
      maxFullGcSec: asNum(go.maxFullGcSec),
      totalFullGcSec: asNum(go.totalFullGcSec),
      averageFullGcSec: asNum(go.averageFullGcSec),
    };
  });

  return {
    elapsedMs: parseDurationMs(rawQs.elapsedTime),
    queuedMs: parseDurationMs(rawQs.queuedTime),
    resourceWaitingMs: parseDurationMs(rawQs.resourceWaitingTime),
    dispatchingMs: parseDurationMs(rawQs.dispatchingTime),
    analysisMs: parseDurationMs(rawQs.analysisTime),
    planningMs: parseDurationMs(rawQs.planningTime),
    planningCpuMs: parseDurationMs(rawQs.planningCpuTime),
    startingMs: parseDurationMs(rawQs.startingTime),
    executionMs: parseDurationMs(rawQs.executionTime),
    finishingMs: parseDurationMs(rawQs.finishingTime),
    totalCpuMs: parseDurationMs(rawQs.totalCpuTime),
    failedCpuMs: parseDurationMs(rawQs.failedCpuTime),
    totalScheduledMs: parseDurationMs(rawQs.totalScheduledTime),
    failedScheduledMs: parseDurationMs(rawQs.failedScheduledTime),
    totalBlockedMs: parseDurationMs(rawQs.totalBlockedTime),
    fullyBlocked: Boolean(rawQs.fullyBlocked),
    blockedReasons: asArr(rawQs.blockedReasons).map((r) => asStr(r)),
    peakUserMemoryBytes: parseDataSizeBytes(rawQs.peakUserMemoryReservation),
    peakTotalMemoryBytes: parseDataSizeBytes(rawQs.peakTotalMemoryReservation),
    peakTaskUserMemoryBytes: parseDataSizeBytes(rawQs.peakTaskUserMemory),
    peakTaskTotalMemoryBytes: parseDataSizeBytes(rawQs.peakTaskTotalMemory),
    cumulativeUserMemory: asNum(rawQs.cumulativeUserMemory),
    spilledDataBytes: parseDataSizeBytes(rawQs.spilledDataSize),
    physicalInputBytes: parseDataSizeBytes(rawQs.physicalInputDataSize),
    physicalInputPositions: asNum(rawQs.physicalInputPositions),
    physicalInputReadMs: parseDurationMs(rawQs.physicalInputReadTime),
    internalNetworkInputBytes: parseDataSizeBytes(rawQs.internalNetworkInputDataSize),
    internalNetworkInputPositions: asNum(rawQs.internalNetworkInputPositions),
    processedInputBytes: parseDataSizeBytes(rawQs.processedInputDataSize),
    processedInputPositions: asNum(rawQs.processedInputPositions),
    outputBytes: parseDataSizeBytes(rawQs.outputDataSize),
    outputPositions: asNum(rawQs.outputPositions),
    physicalWrittenBytes: parseDataSizeBytes(rawQs.physicalWrittenDataSize),
    logicalWrittenBytes: parseDataSizeBytes(rawQs.logicalWrittenDataSize),
    writtenPositions: asNum(rawQs.writtenPositions),
    totalTasks: asNum(rawQs.totalTasks),
    runningTasks: asNum(rawQs.runningTasks),
    completedTasks: asNum(rawQs.completedTasks),
    failedTasks: asNum(rawQs.failedTasks),
    totalDrivers: asNum(rawQs.totalDrivers),
    completedDrivers: asNum(rawQs.completedDrivers),
    dynamicFiltersStats,
    optimizerRulesSummaries,
    exchangeMetrics,
    stageGcStatistics,
  };
}

export function normalizePlan(rawInput: unknown): NormalizedPlan {
  const raw = asObj(rawInput);
  if (!raw.queryId && !raw.stages && !raw.outputStage) {
    throw new Error('Invalid Trino Query JSON: missing queryId and stages/outputStage');
  }

  const rawQs = asObj(raw.queryStats);
  const queryStats = parseQueryStats(rawQs);

  const versionVal = raw.version;
  const trinoVersion =
    typeof versionVal === 'string'
      ? versionVal
      : asStr(asObj(versionVal).version, 'unknown');

  const meta = {
    queryId: asStr(raw.queryId, 'unknown_query'),
    state: asStr(raw.state, 'UNKNOWN'),
    trinoVersion,
    queryType: typeof raw.queryType === 'string' ? raw.queryType : undefined,
    updateType: typeof raw.updateType === 'string' ? raw.updateType : undefined,
    retryPolicy: typeof raw.retryPolicy === 'string' ? raw.retryPolicy : undefined,
    resourceGroupId: asArr(raw.resourceGroupId).map((x) => asStr(x)),
    selfUrl: typeof raw.self === 'string' ? raw.self : undefined,
    createTimeIso: typeof rawQs.createTime === 'string' ? rawQs.createTime : undefined,
    executionStartTimeIso:
      typeof rawQs.executionStartTime === 'string' ? rawQs.executionStartTime : undefined,
    endTimeIso: typeof rawQs.endTime === 'string' ? rawQs.endTime : undefined,
    createTimeMs: parseTimestampMs(rawQs.createTime),
    executionStartTimeMs: parseTimestampMs(rawQs.executionStartTime),
    endTimeMs: parseTimestampMs(rawQs.endTime),
    progressPercentage: parseFiniteNumber(raw.progressPercentage),
    runningPercentage: parseFiniteNumber(raw.runningPercentage),
    errorType: typeof raw.errorType === 'string' ? raw.errorType : undefined,
    errorCode: raw.errorCode ? (asObj(raw.errorCode) as unknown as NormalizedPlan['meta']['errorCode']) : null,
    failureInfo: parseFailureInfo(raw.failureInfo),
    warnings: asArr(raw.warnings).map((w) => asObj(w) as NormalizedPlan['meta']['warnings'][number]),
  };

  const inputs: TableInputInfo[] = asArr(raw.inputs).map((inp) => {
    const io = asObj(inp);
    return {
      connectorName: asStr(io.connectorName, 'unknown'),
      catalogName: asStr(io.catalogName),
      catalogVersion: typeof io.catalogVersion === 'string' ? io.catalogVersion : undefined,
      schema: asStr(io.schema),
      table: asStr(io.table),
      connectorInfo: io.connectorInfo ? asObj(io.connectorInfo) : undefined,
      columns: asArr(io.columns).map((c) => {
        const co = asObj(c);
        return { name: asStr(co.name), type: asStr(co.type) };
      }),
    };
  });

  const rawOutput = raw.output ? asObj(raw.output) : null;
  const output: TableOutputInfo | null =
    rawOutput && Object.keys(rawOutput).length > 0
      ? {
          catalogName: asStr(rawOutput.catalogName),
          catalogVersion:
            typeof rawOutput.catalogVersion === 'string' ? rawOutput.catalogVersion : undefined,
          schema: asStr(rawOutput.schema),
          table: asStr(rawOutput.table),
          columns: asArr(rawOutput.columns).map((col) => {
            const co = asObj(col);
            const innerCol = asObj(co.column);
            return {
              column: { name: asStr(innerCol.name), type: asStr(innerCol.type) },
              sourceColumns: asArr(co.sourceColumns).map((sc) => {
                const sco = asObj(sc);
                return {
                  tableName: asStr(sco.tableName),
                  columnName: asStr(sco.columnName),
                };
              }),
            };
          }),
        }
      : null;

  const referencedTables = asArr(raw.referencedTables).map((rt) => {
    const rto = asObj(rt);
    return {
      catalog: asStr(rto.catalog),
      schema: asStr(rto.schema),
      table: asStr(rto.table),
      authorization: typeof rto.authorization === 'string' ? rto.authorization : undefined,
      filters: asArr(rto.filters),
      columns: asArr(rto.columns).map((c) => ({ column: asStr(asObj(c).column) })),
    };
  });

  const routines = asArr(raw.routines).map((r) => {
    const ro = asObj(r);
    return {
      routine: asStr(ro.routine),
      authorization: typeof ro.authorization === 'string' ? ro.authorization : undefined,
    };
  });

  const { outputStageId, rawStages } = flattenStages(raw);

  // Pre-build stage shortId -> full stageId lookup for RemoteSource fragment matching
  const shortToFullStageId: Record<string, string> = {};
  for (const rs of rawStages) {
    const sid = asStr(rs.stageId);
    if (sid) {
      shortToFullStageId[extractShortStageId(sid)] = sid;
    }
  }

  const stages: StageNode[] = [];
  const stageMap: Record<string, StageNode> = {};
  const planNodes: PlanNodeRecord[] = [];
  const planNodeMap: Record<string, PlanNodeRecord> = {};
  const workerAgg: Record<
    string,
    {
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
      stageIds: Set<string>;
    }
  > = {};

  let unmatchedOperatorCount = 0;

  for (const rs of rawStages) {
    const stageId = asStr(rs.stageId);
    const shortId = extractShortStageId(stageId);
    const ss = asObj(rs.stageStats);
    const planObj = asObj(rs.plan);

    const subStageIds = asArr(rs.subStages).map((s) => asStr(s)).filter(Boolean);

    // Parse operators in this stage and group by planNodeId
    const opsByPlanNode: Record<string, OperatorMetricsSummary[]> = {};
    for (const rawOp of asArr(ss.operatorSummaries)) {
      const parsedOp = parseOperatorSummary(asObj(rawOp));
      if (!opsByPlanNode[parsedOp.planNodeId]) {
        opsByPlanNode[parsedOp.planNodeId] = [];
      }
      opsByPlanNode[parsedOp.planNodeId].push(parsedOp);
    }

    // Parse PlanNode tree
    const treeRoot = parseTreeFromJsonRep(planObj.jsonRepresentation, planObj.root);
    const stagePlanNodeIds: string[] = [];
    const matchedOpPlanNodeIds = new Set<string>();

    const walkPlanTree = (node: RawTreeNode | null, parentNodeId: string | null) => {
      if (!node) return;
      const nodeId = node.id;
      const globalKey = `${shortId}:${nodeId}`;
      stagePlanNodeIds.push(nodeId);

      const attachedOps = opsByPlanNode[nodeId] ?? [];
      if (attachedOps.length > 0) {
        matchedOpPlanNodeIds.add(nodeId);
      }

      // Link RemoteSource fragments to child stageIds
      const fragIds = parseSourceFragmentIds(node.descriptor);
      const remoteSourceStageIds = fragIds
        .map((fid) => shortToFullStageId[fid] || (subStageIds.find((s) => extractShortStageId(s) === fid) ?? ''))
        .filter(Boolean);

      // Roll up metrics across attached operators carefully
      let totalCpuMs = 0;
      let addInputCpuMs = 0;
      let getOutputCpuMs = 0;
      let finishCpuMs = 0;
      let totalWallMs = 0;
      let blockedWallMs = 0;
      let peakUserMemoryBytes = 0;
      let spilledDataBytes = 0;
      let physicalInputBytes = 0;
      let physicalInputPositions = 0;
      let physicalInputReadMs = 0;
      let internalNetworkInputBytes = 0;
      let internalNetworkInputPositions = 0;
      let physicalWrittenBytes = 0;
      let totalDrivers = 0;
      let driverSkewRatio = 1;

      // Group by pipelineId to avoid double counting pass-through operators on the same planNode
      const pipelineInOut: Record<
        number,
        { inBytes: number; inPos: number; outBytes: number; outPos: number }
      > = {};

      for (const op of attachedOps) {
        totalCpuMs += op.totalCpuMs;
        addInputCpuMs += op.addInputCpuMs;
        getOutputCpuMs += op.getOutputCpuMs;
        finishCpuMs += op.finishCpuMs;
        totalWallMs += op.totalWallMs;
        blockedWallMs += op.blockedWallMs;
        peakUserMemoryBytes += op.peakUserMemoryBytes;
        spilledDataBytes += op.spilledDataBytes;
        physicalInputBytes += op.physicalInputBytes;
        physicalInputPositions += op.physicalInputPositions;
        physicalInputReadMs += op.physicalInputReadMs;
        internalNetworkInputBytes += op.internalNetworkInputBytes;
        internalNetworkInputPositions += op.internalNetworkInputPositions;
        physicalWrittenBytes += op.physicalWrittenBytes;
        if (op.totalDrivers > totalDrivers) {
          totalDrivers = op.totalDrivers;
        }

        // Skew ratio from CV or Input rows distribution
        if (op.driverSkewCv > 0) {
          driverSkewRatio = Math.max(driverSkewRatio, 1 + op.driverSkewCv);
        }
        const rowDist = op.distributions['Input rows distribution'];
        if (rowDist && rowDist.max != null && rowDist.p50 != null && rowDist.p50 > 0) {
          driverSkewRatio = Math.max(driverSkewRatio, rowDist.max / rowDist.p50);
        }

        const pEntry = pipelineInOut[op.pipelineId] ?? {
          inBytes: 0,
          inPos: 0,
          outBytes: 0,
          outPos: 0,
        };
        if (pEntry.inPos === 0 && op.inputPositions > 0) {
          pEntry.inPos = op.inputPositions;
          pEntry.inBytes = op.inputBytes;
        }
        if (op.outputPositions > 0) {
          pEntry.outPos = op.outputPositions;
          pEntry.outBytes = op.outputBytes;
        }
        pipelineInOut[op.pipelineId] = pEntry;
      }

      let inputBytes = 0;
      let inputPositions = 0;
      let outputBytes = 0;
      let outputPositions = 0;
      for (const p of Object.values(pipelineInOut)) {
        inputBytes += p.inBytes;
        inputPositions += p.inPos;
        outputBytes += p.outBytes;
        outputPositions += p.outPos;
      }
      if (inputPositions === 0 && physicalInputPositions > 0) {
        inputPositions = physicalInputPositions;
        inputBytes = physicalInputBytes;
      }

      const rowAmplification =
        inputPositions > 0 && outputPositions > 0 ? outputPositions / inputPositions : 0;

      const record: PlanNodeRecord = {
        globalKey,
        nodeId,
        stageId,
        stageShortId: shortId,
        name: node.name,
        descriptor: node.descriptor,
        details: node.details,
        outputs: node.outputs,
        childrenIds: node.children.map((c) => c.id),
        parentId: parentNodeId,
        remoteSourceStageIds,
        estimates: parsePlanNodeEstimates(planObj.statsAndCosts, nodeId),
        operators: attachedOps,
        totalCpuMs,
        addInputCpuMs,
        getOutputCpuMs,
        finishCpuMs,
        totalWallMs,
        blockedWallMs,
        peakUserMemoryBytes,
        spilledDataBytes,
        physicalInputBytes,
        physicalInputPositions,
        physicalInputReadMs,
        internalNetworkInputBytes,
        internalNetworkInputPositions,
        inputBytes,
        inputPositions,
        outputBytes,
        outputPositions,
        physicalWrittenBytes,
        totalDrivers,
        rowAmplification,
        driverSkewRatio,
      };

      planNodes.push(record);
      planNodeMap[globalKey] = record;

      for (const child of node.children) {
        walkPlanTree(child, nodeId);
      }
    };

    walkPlanTree(treeRoot, null);

    for (const opNodeId of Object.keys(opsByPlanNode)) {
      if (!matchedOpPlanNodeIds.has(opNodeId)) {
        unmatchedOperatorCount += opsByPlanNode[opNodeId].length;
      }
    }

    // Distill tasks[] into compact TaskSummary[]
    const tasks: TaskSummary[] = [];
    let minStart: number | null = null;
    let maxEnd: number | null = null;

    for (const rawTask of asArr(rs.tasks)) {
      const to = asObj(rawTask);
      const ts = asObj(to.taskStatus);
      const st = asObj(to.stats);
      const taskId = asStr(ts.taskId);
      const nodeId = asStr(ts.nodeId, 'unknown');
      const state = asStr(ts.state, 'UNKNOWN');

      const startMs = parseTimestampMs(st.firstStartTime ?? st.createTime);
      const endMs = parseTimestampMs(st.endTime ?? st.lastEndTime);
      if (startMs !== null && (minStart === null || startMs < minStart)) {
        minStart = startMs;
      }
      if (endMs !== null && (maxEnd === null || endMs > maxEnd)) {
        maxEnd = endMs;
      }

      const taskSummary: TaskSummary = {
        taskId,
        shortTaskId: extractShortTaskId(taskId),
        stageId,
        state,
        nodeId,
        speculative: Boolean(ts.speculative),
        elapsedMs: parseDurationMs(st.elapsedTime),
        queuedMs: parseDurationMs(st.queuedTime),
        cpuMs: parseDurationMs(st.totalCpuTime),
        scheduledMs: parseDurationMs(st.totalScheduledTime),
        blockedMs: parseDurationMs(st.totalBlockedTime),
        peakMemoryBytes: Math.max(
          parseDataSizeBytes(ts.peakMemoryReservation),
          parseDataSizeBytes(st.peakUserMemoryReservation)
        ),
        memoryReservationBytes: parseDataSizeBytes(ts.memoryReservation ?? st.userMemoryReservation),
        spilledBytes: parseDataSizeBytes(st.spilledDataSize),
        physicalInputBytes: parseDataSizeBytes(st.physicalInputDataSize),
        networkInputBytes: parseDataSizeBytes(st.internalNetworkInputDataSize),
        processedInputPositions: asNum(st.processedInputPositions),
        outputBytes: parseDataSizeBytes(st.outputDataSize),
        outputPositions: asNum(st.outputPositions),
        fullGcCount: asNum(ts.fullGcCount ?? st.fullGcCount),
        fullGcMs: parseDurationMs(ts.fullGcTime ?? st.fullGcTime),
        startTimeMs: startMs,
        endTimeMs: endMs,
        failures: asArr(ts.failures)
          .map((f) => parseFailureInfo(f))
          .filter(Boolean) as FailureInfo[],
      };

      tasks.push(taskSummary);

      // Update worker summary
      if (!workerAgg[nodeId]) {
        workerAgg[nodeId] = {
          nodeId,
          totalTasks: 0,
          failedTasks: 0,
          abortedTasks: 0,
          completedTasks: 0,
          maxTaskPeakMemoryBytes: 0,
          sumTaskPeakMemoryBytes: 0,
          totalCpuMs: 0,
          totalScheduledMs: 0,
          totalBlockedMs: 0,
          totalFullGcCount: 0,
          totalFullGcMs: 0,
          stageIds: new Set<string>(),
        };
      }
      const w = workerAgg[nodeId];
      w.totalTasks += 1;
      if (state === 'FAILED') w.failedTasks += 1;
      else if (state === 'ABORTED' || state === 'CANCELED') w.abortedTasks += 1;
      else if (state === 'FINISHED') w.completedTasks += 1;
      w.maxTaskPeakMemoryBytes = Math.max(w.maxTaskPeakMemoryBytes, taskSummary.peakMemoryBytes);
      w.sumTaskPeakMemoryBytes += taskSummary.peakMemoryBytes;
      w.totalCpuMs += taskSummary.cpuMs;
      w.totalScheduledMs += taskSummary.scheduledMs;
      w.totalBlockedMs += taskSummary.blockedMs;
      w.totalFullGcCount += taskSummary.fullGcCount;
      w.totalFullGcMs += taskSummary.fullGcMs;
      w.stageIds.add(stageId);
    }

    const peakMemorySkew = computeSkewMetric(tasks, (t) => t.peakMemoryBytes);
    const cpuSkew = computeSkewMetric(tasks, (t) => t.cpuMs);
    const elapsedSkew = computeSkewMetric(tasks, (t) => t.elapsedMs);
    const inputPosSkew = computeSkewMetric(tasks, (t) => t.processedInputPositions);

    const gcRaw = ss.gcInfo ? asObj(ss.gcInfo) : null;
    const gcInfo: StageGcStat | null = gcRaw
      ? {
          stageId: asNum(gcRaw.stageId, Number(shortId) || 0),
          tasks: asNum(gcRaw.tasks),
          fullGcTasks: asNum(gcRaw.fullGcTasks),
          minFullGcSec: asNum(gcRaw.minFullGcSec),
          maxFullGcSec: asNum(gcRaw.maxFullGcSec),
          totalFullGcSec: asNum(gcRaw.totalFullGcSec),
          averageFullGcSec: asNum(gcRaw.averageFullGcSec),
        }
      : null;

    const outScheme = asObj(planObj.outputPartitioningScheme);

    const stageNode: StageNode = {
      stageId,
      shortId,
      state: asStr(rs.state, 'UNKNOWN'),
      coordinatorOnly: Boolean(rs.coordinatorOnly),
      subStageIds,
      parentStageIds: [],
      partitioningLabel: formatPartitioningHandle(planObj.partitioning),
      outputPartitioningLabel: formatPartitioningHandle(outScheme.partitioning),
      scaleWriters: Boolean(outScheme.scaleWriters),
      rootPlanNodeId: treeRoot?.id ?? null,
      planNodeIds: stagePlanNodeIds,
      totalTasks: asNum(ss.totalTasks, tasks.length),
      runningTasks: asNum(ss.runningTasks),
      completedTasks: asNum(ss.completedTasks),
      failedTasks: asNum(ss.failedTasks),
      totalDrivers: asNum(ss.totalDrivers),
      completedDrivers: asNum(ss.completedDrivers),
      totalCpuMs: parseDurationMs(ss.totalCpuTime),
      failedCpuMs: parseDurationMs(ss.failedCpuTime),
      totalScheduledMs: parseDurationMs(ss.totalScheduledTime),
      failedScheduledMs: parseDurationMs(ss.failedScheduledTime),
      totalBlockedMs: parseDurationMs(ss.totalBlockedTime),
      fullyBlocked: Boolean(ss.fullyBlocked),
      blockedReasons: asArr(ss.blockedReasons).map((r) => asStr(r)),
      peakUserMemoryBytes: parseDataSizeBytes(ss.peakUserMemoryReservation),
      peakRevocableMemoryBytes: parseDataSizeBytes(ss.peakRevocableMemoryReservation),
      spilledDataBytes: parseDataSizeBytes(ss.spilledDataSize),
      physicalInputBytes: parseDataSizeBytes(ss.physicalInputDataSize),
      physicalInputPositions: asNum(ss.physicalInputPositions),
      physicalInputReadMs: parseDurationMs(ss.physicalInputReadTime),
      internalNetworkInputBytes: parseDataSizeBytes(ss.internalNetworkInputDataSize),
      internalNetworkInputPositions: asNum(ss.internalNetworkInputPositions),
      processedInputBytes: parseDataSizeBytes(ss.processedInputDataSize),
      processedInputPositions: asNum(ss.processedInputPositions),
      outputBytes: parseDataSizeBytes(ss.outputDataSize),
      outputPositions: asNum(ss.outputPositions),
      physicalWrittenBytes: parseDataSizeBytes(ss.physicalWrittenDataSize),
      gcInfo,
      wallStartMs: minStart,
      wallEndMs: maxEnd,
      wallDurationMs: minStart !== null && maxEnd !== null ? Math.max(0, maxEnd - minStart) : 0,
      tasks,
      skew: {
        peakMemory: peakMemorySkew,
        cpu: cpuSkew,
        elapsed: elapsedSkew,
        inputPositions: inputPosSkew,
        maxSkewRatio: Math.max(
          peakMemorySkew.maxToMedianRatio,
          cpuSkew.maxToMedianRatio,
          elapsedSkew.maxToMedianRatio,
          inputPosSkew.maxToMedianRatio
        ),
      },
    };

    stages.push(stageNode);
    stageMap[stageId] = stageNode;
  }

  // Populate parentStageIds back-links
  for (const st of stages) {
    for (const childId of st.subStageIds) {
      if (stageMap[childId]) {
        stageMap[childId].parentStageIds.push(st.stageId);
      }
    }
  }

  const workers: WorkerSummary[] = Object.values(workerAgg)
    .map((w) => ({
      nodeId: w.nodeId,
      totalTasks: w.totalTasks,
      failedTasks: w.failedTasks,
      abortedTasks: w.abortedTasks,
      completedTasks: w.completedTasks,
      maxTaskPeakMemoryBytes: w.maxTaskPeakMemoryBytes,
      sumTaskPeakMemoryBytes: w.sumTaskPeakMemoryBytes,
      totalCpuMs: w.totalCpuMs,
      totalScheduledMs: w.totalScheduledMs,
      totalBlockedMs: w.totalBlockedMs,
      totalFullGcCount: w.totalFullGcCount,
      totalFullGcMs: w.totalFullGcMs,
      stageIds: Array.from(w.stageIds).sort(),
    }))
    .sort((a, b) => b.maxTaskPeakMemoryBytes - a.maxTaskPeakMemoryBytes);

  const normalized: NormalizedPlan = {
    meta,
    sql: asStr(raw.query),
    inputs,
    output,
    referencedTables,
    routines,
    session: parseSession(asObj(raw.session)),
    queryStats,
    outputStageId,
    stages,
    stageMap,
    planNodes,
    planNodeMap,
    workers,
    hotspots: [],
    unmatchedOperatorCount,
  };

  normalized.hotspots = detectHotspots(normalized);
  return normalized;
}
