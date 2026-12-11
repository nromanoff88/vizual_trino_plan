import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatCompactNumber,
  formatDuration,
  parseDataSizeBytes,
  parseDurationMs,
  parseFiniteNumber,
  parseTimestampMs,
} from '@/parser/units';

describe('units parser & formatters', () => {
  it('parses all Trino duration units accurately', () => {
    expect(parseDurationMs('0.00s')).toBe(0);
    expect(parseDurationMs('4910953959301.00ns')).toBeCloseTo(4910953.959301, 2);
    expect(parseDurationMs('332.87us')).toBeCloseTo(0.33287, 5);
    expect(parseDurationMs('123.36ms')).toBeCloseTo(123.36, 2);
    expect(parseDurationMs('21.86m')).toBeCloseTo(21.86 * 60 * 1000, 1);
    expect(parseDurationMs('5.47h')).toBeCloseTo(5.47 * 3600 * 1000, 1);
    expect(parseDurationMs('1.5d')).toBeCloseTo(1.5 * 24 * 3600 * 1000, 1);
    expect(parseDurationMs('NaN')).toBe(0);
    expect(parseDurationMs(null)).toBe(0);
    expect(parseDurationMs(undefined)).toBe(0);
  });

  it('parses all Trino data size units accurately', () => {
    expect(parseDataSizeBytes('0B')).toBe(0);
    expect(parseDataSizeBytes('85347085750B')).toBe(85347085750);
    expect(parseDataSizeBytes('2.5kB')).toBe(2.5 * 1024);
    expect(parseDataSizeBytes('4MB')).toBe(4 * 1024 ** 2);
    expect(parseDataSizeBytes('3.5GiB')).toBe(3.5 * 1024 ** 3);
    expect(parseDataSizeBytes('1.25TB')).toBe(1.25 * 1024 ** 4);
    expect(parseDataSizeBytes('NaN')).toBe(0);
    expect(parseDataSizeBytes(null)).toBe(0);
  });

  it('parses ISO nanosecond timestamps and finite numbers safely', () => {
    const ms = parseTimestampMs('2026-12-07T08:49:15.906157794Z');
    expect(ms).not.toBeNull();
    expect(ms!).toBeGreaterThan(0);
    expect(parseTimestampMs('')).toBeNull();

    expect(parseFiniteNumber('NaN')).toBeNull();
    expect(parseFiniteNumber(NaN)).toBeNull();
    expect(parseFiniteNumber('42.5')).toBe(42.5);
  });

  it('formats duration, bytes, and compact numbers cleanly', () => {
    expect(formatDuration(0)).toBe('0ms');
    expect(formatDuration(500)).toBe('500ms');
    expect(formatDuration(90_000)).toBe('1.50m');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024 ** 3)).toBe('1.00 GB');
    expect(formatCompactNumber(1_500_000)).toBe('1.50M');
  });
});
