import { clamp } from './scoring';

/**
 * Converts an aggregate score (0-100) to an RGB color string
 * on a red → yellow → green gradient.
 *
 * - Score 0: red (255, 0, 0)
 * - Score 50: yellow (255, 255, 0)
 * - Score 100: green (0, 255, 0)
 */
export function scoreToColor(score: number): string {
  const clamped = clamp(score, 0, 100);
  let r: number, g: number, b: number;

  if (clamped <= 50) {
    // Red (0) → Yellow (50)
    r = 255;
    g = Math.round((clamped / 50) * 255);
    b = 0;
  } else {
    // Yellow (50) → Green (100)
    r = Math.round((1 - (clamped - 50) / 50) * 255);
    g = 255;
    b = 0;
  }

  return `rgb(${r}, ${g}, ${b})`;
}
