/**
 * Clamps a value between a minimum and maximum.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes an aggregate signal quality score (0-100) from individual metrics.
 *
 * Weights: Download (30%), Latency (25%), Signal Strength (25%), Upload (20%)
 *
 * Each metric is normalized to a 0-100 scale:
 * - Upload: 0 Mbps = 0, 50 Mbps = 100
 * - Download: 0 Mbps = 0, 100 Mbps = 100
 * - Latency: 0 ms = 100, 500 ms = 0
 * - Signal Strength: -120 dBm = 0, -50 dBm = 100
 */
export function computeAggregateScore(
  uploadSpeed: number,    // Mbps
  downloadSpeed: number,  // Mbps
  latency: number,        // ms
  signalStrength: number  // dBm
): number {
  const uploadScore = clamp(uploadSpeed / 50 * 100, 0, 100);
  const downloadScore = clamp(downloadSpeed / 100 * 100, 0, 100);
  const latencyScore = clamp((1 - latency / 500) * 100, 0, 100);
  const strengthScore = clamp((signalStrength + 120) / 70 * 100, 0, 100);

  const weighted = (
    uploadScore * 0.2 +
    downloadScore * 0.3 +
    latencyScore * 0.25 +
    strengthScore * 0.25
  );

  return Math.round(clamp(weighted, 0, 100));
}
