const DURATION_UNITS_TO_MS: Record<string, number> = {
  ns: 1e-6,
  us: 1e-3,
  ms: 1,
  s: 1000,
  m: 60 * 1000,
  h: 3600 * 1000,
  d: 24 * 3600 * 1000,
};

const DATA_SIZE_UNITS_TO_BYTES: Record<string, number> = {
  B: 1,
  kB: 1024,
  KB: 1024,
  KiB: 1024,
  MB: 1024 ** 2,
  MiB: 1024 ** 2,
  GB: 1024 ** 3,
  GiB: 1024 ** 3,
  TB: 1024 ** 4,
  TiB: 1024 ** 4,
  PB: 1024 ** 5,
  PiB: 1024 ** 5,
};

export function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || trimmed === 'NaN' || trimmed === 'Infinity' || trimmed === '-Infinity') {
      return null;
    }
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function parseDurationMs(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== 'string') {
    return 0;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'NaN') {
    return 0;
  }
  const match = /^(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*([a-zA-Z]+)$/.exec(trimmed);
  if (!match) {
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : 0;
  }
  const num = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(num)) {
    return 0;
  }
  const factor = DURATION_UNITS_TO_MS[unit];
  if (factor === undefined) {
    return 0;
  }
  return num * factor;
}

export function parseDataSizeBytes(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== 'string') {
    return 0;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'NaN') {
    return 0;
  }
  const match = /^(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*([a-zA-Z]+)$/.exec(trimmed);
  if (!match) {
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : 0;
  }
  const num = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(num)) {
    return 0;
  }
  const factor = DATA_SIZE_UNITS_TO_BYTES[unit];
  if (factor === undefined) {
    return 0;
  }
  return num * factor;
}

export function parseTimestampMs(iso: unknown): number | null {
  if (typeof iso !== 'string' || !iso.trim()) {
    return null;
  }
  // Normalize nanosecond fractional timestamps to milliseconds for Date.parse safety
  const normalized = iso.replace(/(\.\d{3})\d+(Z|[+-]\d{2}:\d{2})?$/, '$1$2');
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0ms';
  }
  if (ms < 0.001) {
    return `${(ms * 1e6).toFixed(0)}ns`;
  }
  if (ms < 1) {
    return `${(ms * 1000).toFixed(1)}us`;
  }
  if (ms < 1000) {
    return `${ms < 10 ? ms.toFixed(2) : ms.toFixed(0)}ms`;
  }
  const sec = ms / 1000;
  if (sec < 60) {
    return `${sec.toFixed(2)}s`;
  }
  const min = sec / 60;
  if (min < 60) {
    return `${min.toFixed(2)}m`;
  }
  const hr = min / 60;
  if (hr < 24) {
    return `${hr.toFixed(2)}h`;
  }
  const days = hr / 24;
  return `${days.toFixed(2)}d`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  if (idx === 0) {
    return `${Math.round(val)} B`;
  }
  return `${val >= 100 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) {
    return '0';
  }
  return Math.round(n).toLocaleString('en-US');
}

export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n) || n === 0) {
    return '0';
  }
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return '0%';
  }
  const pct = ratio * 100;
  if (pct < 0.1) return '<0.1%';
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

export function extractShortStageId(stageId: string): string {
  const parts = stageId.split('.');
  return parts.length > 1 ? parts[parts.length - 1] : stageId;
}

export function extractShortTaskId(taskId: string): string {
  const parts = taskId.split('.');
  if (parts.length >= 4) {
    return parts.slice(1).join('.');
  }
  return taskId;
}
