import { describe, it, expect } from 'vitest';
import { scoreToColor } from './colorMapping';

describe('scoreToColor', () => {
  it('returns red for score 0', () => {
    expect(scoreToColor(0)).toBe('rgb(255, 0, 0)');
  });

  it('returns yellow for score 50', () => {
    expect(scoreToColor(50)).toBe('rgb(255, 255, 0)');
  });

  it('returns green for score 100', () => {
    expect(scoreToColor(100)).toBe('rgb(0, 255, 0)');
  });

  it('returns orange-ish for score 25', () => {
    // 25/50 * 255 = 127.5 → rounds to 128
    expect(scoreToColor(25)).toBe('rgb(255, 128, 0)');
  });

  it('returns yellow-green for score 75', () => {
    // r = (1 - (75-50)/50) * 255 = (1 - 0.5) * 255 = 127.5 → rounds to 128
    expect(scoreToColor(75)).toBe('rgb(128, 255, 0)');
  });

  it('clamps scores below 0 to red', () => {
    expect(scoreToColor(-10)).toBe('rgb(255, 0, 0)');
    expect(scoreToColor(-100)).toBe('rgb(255, 0, 0)');
  });

  it('clamps scores above 100 to green', () => {
    expect(scoreToColor(110)).toBe('rgb(0, 255, 0)');
    expect(scoreToColor(200)).toBe('rgb(0, 255, 0)');
  });
});
