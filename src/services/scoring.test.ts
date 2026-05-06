import { describe, it, expect } from 'vitest';
import { clamp, computeAggregateScore } from './scoring';

describe('clamp', () => {
  it('returns value when within range', () => {
    expect(clamp(50, 0, 100)).toBe(50);
  });

  it('returns min when value is below range', () => {
    expect(clamp(-10, 0, 100)).toBe(0);
  });

  it('returns max when value is above range', () => {
    expect(clamp(150, 0, 100)).toBe(100);
  });

  it('returns min when value equals min', () => {
    expect(clamp(0, 0, 100)).toBe(0);
  });

  it('returns max when value equals max', () => {
    expect(clamp(100, 0, 100)).toBe(100);
  });
});

describe('computeAggregateScore', () => {
  it('returns 100 for perfect metrics', () => {
    // upload=50 Mbps (max), download=100 Mbps (max), latency=0 ms (best), signal=-50 dBm (best)
    const score = computeAggregateScore(50, 100, 0, -50);
    expect(score).toBe(100);
  });

  it('returns 0 for worst metrics', () => {
    // upload=0, download=0, latency=500ms (worst), signal=-120 dBm (worst)
    const score = computeAggregateScore(0, 0, 500, -120);
    expect(score).toBe(0);
  });

  it('returns an integer', () => {
    const score = computeAggregateScore(25, 50, 100, -85);
    expect(Number.isInteger(score)).toBe(true);
  });

  it('returns score in [0, 100] range', () => {
    const score = computeAggregateScore(25, 50, 100, -85);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('handles values exceeding normalization maximums', () => {
    // Values beyond max should be clamped to 100 per metric
    const score = computeAggregateScore(200, 500, 0, 0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('handles negative latency gracefully', () => {
    // Negative latency shouldn't break anything - gets clamped
    const score = computeAggregateScore(25, 50, -10, -85);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('computes correct mid-range score', () => {
    // upload=25 (50%), download=50 (50%), latency=250 (50%), signal=-85 (50%)
    const score = computeAggregateScore(25, 50, 250, -85);
    expect(score).toBe(50);
  });
});
