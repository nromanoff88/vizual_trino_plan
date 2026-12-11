import { describe, expect, it } from 'vitest';
import {
  computeEdgeThickness,
  computeHeatIntensity,
  getHeatStyle,
  HEATMAP_METRIC_LIST,
} from '@/utils/heatmap';

describe('heatmap utils', () => {
  it('computes perceptual sqrt intensity and handles edge cases', () => {
    expect(computeHeatIntensity(0, 100)).toBe(0);
    expect(computeHeatIntensity(-5, 100)).toBe(0);
    expect(computeHeatIntensity(50, 0)).toBe(0);
    expect(computeHeatIntensity(NaN, 100)).toBe(0);
    expect(computeHeatIntensity(25, 100)).toBeCloseTo(0.5, 4);
    expect(computeHeatIntensity(100, 100)).toBe(1);
    expect(computeHeatIntensity(200, 100)).toBe(1);
  });

  it('maps heat intensity to calibrated dark-mode palette levels', () => {
    expect(getHeatStyle(0).level).toBe('none');
    expect(getHeatStyle(0.15).level).toBe('low');
    expect(getHeatStyle(0.4).level).toBe('medium');
    expect(getHeatStyle(0.65).level).toBe('high');
    expect(getHeatStyle(0.95).level).toBe('critical');
  });

  it('scales edge thickness within bounds and exposes 9 metrics', () => {
    expect(HEATMAP_METRIC_LIST).toHaveLength(9);
    expect(computeEdgeThickness(0, 1000)).toBe(1.5);
    expect(computeEdgeThickness(1000, 1000)).toBe(6.5);
  });
});
