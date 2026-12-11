import type { Hotspot, NormalizedPlan } from '@/types/plan';
import {
  extractShortStageId,
  extractShortTaskId,
  formatBytes,
  formatCompactNumber,
  formatDuration,
  formatPercent,
} from './units';

export function detectHotspots(plan: NormalizedPlan): Hotspot[] {
  const hotspots: Hotspot[] = [];
  const qs = plan.queryStats;

  // 1. Failure / OOM root cause
  if (plan.meta.state === 'FAILED' || plan.meta.errorCode || plan.meta.failureInfo) {
    const errName = plan.meta.errorCode?.name || plan.meta.errorType || 'QUERY_FAILED';
    const msg = plan.meta.failureInfo?.message || 'Query execution failed';
    let targetStageId: string | undefined;
    let targetTaskId: string | undefined;

    const taskMatch = /task\s+([0-9a-zA-Z_]+\.\d+\.\d+\.\d+)/i.exec(msg);
    if (taskMatch) {
      targetTaskId = taskMatch[1];
      const parts = targetTaskId.split('.');
      if (parts.length >= 2) {
        targetStageId = `${parts[0]}.${parts[1]}`;
      }
    }

    if (!targetStageId) {
      const failedStage = plan.stages.find((s) => s.state === 'FAILED' || s.failedTasks > 0);
      if (failedStage) {
        targetStageId = failedStage.stageId;
        const failedTask = failedStage.tasks.find((t) => t.state === 'FAILED');
        targetTaskId = failedTask?.taskId;
      }
    }

    hotspots.push({
      id: 'query-failure',
      severity: 'critical',
      category: 'failure',
      title: `${errName}${targetStageId ? ` in Stage ${extractShortStageId(targetStageId)}` : ''}`,
      description: msg.length > 180 ? `${msg.slice(0, 177)}...` : msg,
      metricBadge: targetTaskId ? `Task ${extractShortTaskId(targetTaskId)}` : errName,
      target: {
        tab: targetStageId ? 'graph' : 'deepdive',
        stageId: targetStageId,
        taskId: targetTaskId,
      },
    });
  }

  // 2. Stage Task Skew (Memory, CPU, Input Rows)
  for (const stage of plan.stages) {
    if (stage.tasks.length < 4) continue;

    const memSkew = stage.skew.peakMemory;
    if (memSkew.maxToMedianRatio >= 2.0 && memSkew.max >= 256 * 1024 * 1024) {
      hotspots.push({
        id: `skew-mem-${stage.stageId}`,
        severity: memSkew.maxToMedianRatio >= 3.0 ? 'critical' : 'warning',
        category: 'skew',
        title: `Memory Skew in Stage ${stage.shortId} (${memSkew.maxToMedianRatio.toFixed(1)}x median)`,
        description: `Peak task ${memSkew.outlierTaskId ? extractShortTaskId(memSkew.outlierTaskId) : ''} reached ${formatBytes(memSkew.max)} vs ${formatBytes(memSkew.median)} median across ${stage.tasks.length} tasks.`,
        metricBadge: `${formatBytes(memSkew.max)} (${memSkew.maxToMedianRatio.toFixed(1)}x)`,
        target: {
          tab: 'graph',
          stageId: stage.stageId,
          taskId: memSkew.outlierTaskId ?? undefined,
        },
      });
    }

    const cpuSkew = stage.skew.cpu;
    if (cpuSkew.maxToMedianRatio >= 2.5 && cpuSkew.max >= 5_000) {
      hotspots.push({
        id: `skew-cpu-${stage.stageId}`,
        severity: cpuSkew.maxToMedianRatio >= 4.0 ? 'critical' : 'warning',
        category: 'skew',
        title: `CPU Skew in Stage ${stage.shortId} (${cpuSkew.maxToMedianRatio.toFixed(1)}x median)`,
        description: `Outlier task ${cpuSkew.outlierTaskId ? extractShortTaskId(cpuSkew.outlierTaskId) : ''} spent ${formatDuration(cpuSkew.max)} CPU vs ${formatDuration(cpuSkew.median)} median.`,
        metricBadge: `${formatDuration(cpuSkew.max)} (${cpuSkew.maxToMedianRatio.toFixed(1)}x)`,
        target: {
          tab: 'graph',
          stageId: stage.stageId,
          taskId: cpuSkew.outlierTaskId ?? undefined,
        },
      });
    }
  }

  // 3. Top Resource Consumers across Plan Nodes (CPU, Blocked, Memory, Physical Read, Network)
  if (qs.totalCpuMs > 0) {
    const topCpuNode = [...plan.planNodes].sort((a, b) => b.totalCpuMs - a.totalCpuMs)[0];
    if (topCpuNode && topCpuNode.totalCpuMs / qs.totalCpuMs >= 0.25) {
      const share = topCpuNode.totalCpuMs / qs.totalCpuMs;
      hotspots.push({
        id: `top-cpu-${topCpuNode.globalKey}`,
        severity: share >= 0.5 ? 'warning' : 'info',
        category: 'cpu',
        title: `Top CPU: ${topCpuNode.name} #${topCpuNode.nodeId} (Stage ${topCpuNode.stageShortId})`,
        description: `Consumed ${formatDuration(topCpuNode.totalCpuMs)} (${formatPercent(share)} of total query CPU).`,
        metricBadge: `${formatDuration(topCpuNode.totalCpuMs)} (${formatPercent(share)})`,
        target: {
          tab: 'graph',
          stageId: topCpuNode.stageId,
          planNodeGlobalKey: topCpuNode.globalKey,
        },
      });
    }
  }

  if (qs.totalBlockedMs > 0) {
    const topBlockedStage = [...plan.stages].sort((a, b) => b.totalBlockedMs - a.totalBlockedMs)[0];
    if (topBlockedStage && topBlockedStage.totalBlockedMs / qs.totalBlockedMs >= 0.35 && topBlockedStage.totalBlockedMs >= 60_000) {
      const share = topBlockedStage.totalBlockedMs / qs.totalBlockedMs;
      hotspots.push({
        id: `top-blocked-${topBlockedStage.stageId}`,
        severity: 'warning',
        category: 'blocked',
        title: `Heavy Blocked Time in Stage ${topBlockedStage.shortId}`,
        description: `${formatDuration(topBlockedStage.totalBlockedMs)} blocked (${formatPercent(share)} of total blocked time across ${topBlockedStage.totalTasks} tasks).`,
        metricBadge: `${formatDuration(topBlockedStage.totalBlockedMs)}`,
        target: {
          tab: 'graph',
          stageId: topBlockedStage.stageId,
        },
      });
    }
  }

  if (qs.peakUserMemoryBytes > 0) {
    const topMemStage = [...plan.stages].sort((a, b) => b.peakUserMemoryBytes - a.peakUserMemoryBytes)[0];
    if (topMemStage && topMemStage.peakUserMemoryBytes / qs.peakUserMemoryBytes >= 0.45) {
      const share = topMemStage.peakUserMemoryBytes / qs.peakUserMemoryBytes;
      hotspots.push({
        id: `top-mem-${topMemStage.stageId}`,
        severity: 'warning',
        category: 'memory',
        title: `Peak Memory Hotspot: Stage ${topMemStage.shortId}`,
        description: `Reached ${formatBytes(topMemStage.peakUserMemoryBytes)} peak user memory (${formatPercent(share)} of query peak).`,
        metricBadge: formatBytes(topMemStage.peakUserMemoryBytes),
        target: {
          tab: 'graph',
          stageId: topMemStage.stageId,
        },
      });
    }
  }

  if (qs.physicalInputBytes > 0) {
    const topIoNode = [...plan.planNodes].sort((a, b) => b.physicalInputBytes - a.physicalInputBytes)[0];
    if (topIoNode && topIoNode.physicalInputBytes / qs.physicalInputBytes >= 0.35) {
      const share = topIoNode.physicalInputBytes / qs.physicalInputBytes;
      hotspots.push({
        id: `top-io-${topIoNode.globalKey}`,
        severity: 'info',
        category: 'io',
        title: `Heavy Physical Read: ${topIoNode.name} #${topIoNode.nodeId} (Stage ${topIoNode.stageShortId})`,
        description: `Read ${formatBytes(topIoNode.physicalInputBytes)} (${formatCompactNumber(topIoNode.physicalInputPositions)} rows, ${formatPercent(share)} of query physical I/O).`,
        metricBadge: formatBytes(topIoNode.physicalInputBytes),
        target: {
          tab: 'graph',
          stageId: topIoNode.stageId,
          planNodeGlobalKey: topIoNode.globalKey,
        },
      });
    }
  }

  // 4. Row Explosion (Amplification)
  for (const node of plan.planNodes) {
    if (node.rowAmplification >= 5 && node.outputPositions >= 100_000) {
      hotspots.push({
        id: `amplification-${node.globalKey}`,
        severity: node.rowAmplification >= 20 ? 'critical' : 'warning',
        category: 'amplification',
        title: `Row Explosion (${node.rowAmplification.toFixed(1)}x) at ${node.name} #${node.nodeId}`,
        description: `Stage ${node.stageShortId}: ${formatCompactNumber(node.inputPositions)} in -> ${formatCompactNumber(node.outputPositions)} out.`,
        metricBadge: `${node.rowAmplification.toFixed(1)}x rows`,
        target: {
          tab: 'graph',
          stageId: node.stageId,
          planNodeGlobalKey: node.globalKey,
        },
      });
    }
  }

  // 5. Dynamic Filters (ineffective ALL or slow collection)
  const dfs = qs.dynamicFiltersStats?.dynamicFilterDomainStats ?? [];
  for (const df of dfs) {
    if (df.simplifiedDomain === 'ALL') {
      hotspots.push({
        id: `df-all-${df.dynamicFilterId}`,
        severity: 'warning',
        category: 'dynamic_filter',
        title: `Ineffective Dynamic Filter ${df.dynamicFilterId} (Domain: ALL)`,
        description: `Collected for ${df.collectionDuration} without pruning any splits (resolved to ALL).`,
        metricBadge: `ALL (${df.collectionDuration})`,
        target: {
          tab: 'deepdive',
        },
      });
    }
  }

  // 6. Wasted CPU/Time from Failed Tasks (FTE Retries)
  if (qs.failedTasks > 0 || qs.failedCpuMs > 10_000) {
    hotspots.push({
      id: 'failed-tasks-wasted',
      severity: 'warning',
      category: 'retries',
      title: `${qs.failedTasks} Failed Tasks (${formatDuration(qs.failedCpuMs)} CPU lost)`,
      description: `Failed tasks consumed ${formatDuration(qs.failedCpuMs)} CPU and ${formatDuration(qs.failedScheduledMs)} scheduled time.`,
      metricBadge: `${qs.failedTasks} failed`,
      target: {
        tab: 'deepdive',
      },
    });
  }

  // 7. Heavy Full GC
  for (const stage of plan.stages) {
    const totalGcSec = stage.gcInfo?.totalFullGcSec ?? 0;
    if (totalGcSec >= 15) {
      hotspots.push({
        id: `gc-${stage.stageId}`,
        severity: totalGcSec >= 40 ? 'warning' : 'info',
        category: 'gc',
        title: `Full GC Pressure in Stage ${stage.shortId} (${totalGcSec}s total)`,
        description: `${stage.gcInfo?.fullGcTasks ?? 0}/${stage.gcInfo?.tasks ?? stage.totalTasks} tasks hit Full GC (max ${stage.gcInfo?.maxFullGcSec ?? 0}s).`,
        metricBadge: `${totalGcSec}s Full GC`,
        target: {
          tab: 'graph',
          stageId: stage.stageId,
        },
      });
    }
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  return hotspots.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}
