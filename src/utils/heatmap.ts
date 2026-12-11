import type { HeatmapMetricId, PlanNodeRecord, StageNode } from '@/types/plan';
import {
  formatBytes,
  formatCompactNumber,
  formatDuration,
} from '@/parser/units';

export interface HeatmapMetricMeta {
  id: HeatmapMetricId;
  label: string;
  shortLabel: string;
  description: string;
  getNodeValue: (node: PlanNodeRecord) => number;
  getStageValue: (stage: StageNode) => number;
  formatValue: (val: number) => string;
}

export const HEATMAP_METRICS: Record<HeatmapMetricId, HeatmapMetricMeta> = {
  cpu: {
    id: 'cpu',
    label: 'CPU Time',
    shortLabel: 'CPU',
    description: 'Total CPU time spent by operator/stage (addInput + getOutput + finish)',
    getNodeValue: (n) => n.totalCpuMs,
    getStageValue: (s) => s.totalCpuMs,
    formatValue: (v) => formatDuration(v),
  },
  wall: {
    id: 'wall',
    label: 'Wall / Scheduled Time',
    shortLabel: 'Scheduled',
    description: 'Total scheduled/wall execution time across all drivers',
    getNodeValue: (n) => n.totalWallMs,
    getStageValue: (s) => s.totalScheduledMs,
    formatValue: (v) => formatDuration(v),
  },
  blocked: {
    id: 'blocked',
    label: 'Blocked Time',
    shortLabel: 'Blocked',
    description: 'Time drivers waited on upstream/downstream buffers or splits',
    getNodeValue: (n) => n.blockedWallMs,
    getStageValue: (s) => s.totalBlockedMs,
    formatValue: (v) => formatDuration(v),
  },
  memory: {
    id: 'memory',
    label: 'Peak Memory',
    shortLabel: 'Peak Mem',
    description: 'Peak user memory reservation',
    getNodeValue: (n) => n.peakUserMemoryBytes,
    getStageValue: (s) => s.peakUserMemoryBytes,
    formatValue: (v) => formatBytes(v),
  },
  physicalInput: {
    id: 'physicalInput',
    label: 'Physical Input (Disk/S3)',
    shortLabel: 'Phys Read',
    description: 'Bytes physically read from storage connectors',
    getNodeValue: (n) => n.physicalInputBytes,
    getStageValue: (s) => s.physicalInputBytes,
    formatValue: (v) => formatBytes(v),
  },
  network: {
    id: 'network',
    label: 'Network / Shuffle Input',
    shortLabel: 'Shuffle',
    description: 'Bytes received over internal network / exchange',
    getNodeValue: (n) => n.internalNetworkInputBytes,
    getStageValue: (s) => s.internalNetworkInputBytes,
    formatValue: (v) => formatBytes(v),
  },
  spilled: {
    id: 'spilled',
    label: 'Spilled Data',
    shortLabel: 'Spill',
    description: 'Data spilled to local disk during memory pressure',
    getNodeValue: (n) => n.spilledDataBytes,
    getStageValue: (s) => s.spilledDataBytes,
    formatValue: (v) => formatBytes(v),
  },
  rowAmplification: {
    id: 'rowAmplification',
    label: 'Row Amplification (Out/In)',
    shortLabel: 'Row Amp',
    description: 'Output positions divided by input positions (detects join explosions)',
    getNodeValue: (n) => n.rowAmplification,
    getStageValue: (s) =>
      s.processedInputPositions > 0 ? s.outputPositions / s.processedInputPositions : 0,
    formatValue: (v) => (v > 0 ? `${v.toFixed(2)}x` : '0x'),
  },
  skew: {
    id: 'skew',
    label: 'Driver / Task Skew',
    shortLabel: 'Skew',
    description: 'Max-to-median task skew (stages) or driver skew ratio (operators)',
    getNodeValue: (n) => (n.driverSkewRatio > 1 ? n.driverSkewRatio : 0),
    getStageValue: (s) => (s.skew.maxSkewRatio > 1 ? s.skew.maxSkewRatio : 0),
    formatValue: (v) => (v > 0 ? `${v.toFixed(2)}x` : '1.0x'),
  },
};

export const HEATMAP_METRIC_LIST: HeatmapMetricMeta[] = Object.values(HEATMAP_METRICS);

export type HeatLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

export interface HeatStyle {
  intensity: number;
  level: HeatLevel;
  borderColor: string;
  bgTint: string;
  barColor: string;
  glowShadow: string;
  badgeClass: string;
}

/**
 * Square-root perceptual scaling keeps moderate hotspots visible even when a single
 * extreme outlier dominates 95% of a metric.
 */
export function computeHeatIntensity(value: number, maxVal: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maxVal) || value <= 0 || maxVal <= 0) {
    return 0;
  }
  const ratio = Math.min(1, Math.max(0, value / maxVal));
  return Math.sqrt(ratio);
}

export function getHeatStyle(intensity: number): HeatStyle {
  if (!Number.isFinite(intensity) || intensity <= 0.02) {
    return {
      intensity: 0,
      level: 'none',
      borderColor: '#1e293b',
      bgTint: 'rgba(17, 24, 39, 0.96)',
      barColor: '#334155',
      glowShadow: 'none',
      badgeClass: 'text-slate-400 bg-slate-800/70 border-slate-700/60',
    };
  }
  if (intensity < 0.28) {
    return {
      intensity,
      level: 'low',
      borderColor: '#0284c7',
      bgTint: 'rgba(12, 34, 58, 0.45)',
      barColor: '#38bdf8',
      glowShadow: '0 0 0 1px rgba(56, 189, 248, 0.12)',
      badgeClass: 'text-sky-300 bg-sky-950/70 border-sky-700/60',
    };
  }
  if (intensity < 0.55) {
    return {
      intensity,
      level: 'medium',
      borderColor: '#d97706',
      bgTint: 'rgba(69, 39, 10, 0.42)',
      barColor: '#f59e0b',
      glowShadow: '0 0 16px -4px rgba(245, 158, 11, 0.25)',
      badgeClass: 'text-amber-300 bg-amber-950/70 border-amber-700/60',
    };
  }
  if (intensity < 0.78) {
    return {
      intensity,
      level: 'high',
      borderColor: '#ea580c',
      bgTint: 'rgba(78, 28, 10, 0.48)',
      barColor: '#fb923c',
      glowShadow: '0 0 22px -4px rgba(234, 88, 12, 0.35)',
      badgeClass: 'text-orange-300 bg-orange-950/70 border-orange-700/60',
    };
  }
  return {
    intensity,
    level: 'critical',
    borderColor: '#e11d48',
    bgTint: 'rgba(88, 16, 36, 0.50)',
    barColor: '#fb7185',
    glowShadow: '0 0 26px -3px rgba(225, 29, 72, 0.45)',
    badgeClass: 'text-rose-200 bg-rose-950/80 border-rose-600/70',
  };
}

export function computeEdgeThickness(value: number, maxVal: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maxVal) || value <= 0 || maxVal <= 0) {
    return 1.5;
  }
  const norm = Math.sqrt(Math.min(1, value / maxVal));
  return Number((1.5 + norm * 5.0).toFixed(2));
}

export function formatEdgeMetric(bytes: number, rows: number, mode: 'bytes' | 'rows' | 'uniform'): string {
  if (mode === 'rows') {
    return rows > 0 ? `${formatCompactNumber(rows)} rows` : '';
  }
  if (bytes > 0 && rows > 0) {
    return `${formatBytes(bytes)} • ${formatCompactNumber(rows)} rows`;
  }
  if (bytes > 0) return formatBytes(bytes);
  if (rows > 0) return `${formatCompactNumber(rows)} rows`;
  return '';
}
