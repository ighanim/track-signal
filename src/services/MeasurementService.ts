import { v4 as uuidv4 } from 'uuid';
import { computeAggregateScore } from './scoring';
import { cacheService } from './CacheService';
import type { CachedMeasurement } from '../models';

/**
 * Wraps navigator.geolocation.getCurrentPosition in a Promise.
 * Returns coordinates or null if unavailable/denied.
 */
function getGPSPosition(): Promise<{ latitude: number; longitude: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => {
        // GPS failed or permission denied
        resolve(null);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  });
}

/**
 * Network connection type from the Network Information API.
 */
interface NetworkInformation {
  downlink?: number;       // Mbps estimate
  rtt?: number;            // Round-trip time in ms
  effectiveType?: string;  // '4g', '3g', '2g', 'slow-2g'
}

/**
 * Speed test API base URL — set after deployment.
 * Falls back to same-origin estimation if not configured.
 */
const SPEED_TEST_API = 'https://canmsvw8nb.execute-api.us-east-1.amazonaws.com/prod/speedtest';

/**
 * Performs a real speed test using the dedicated server endpoint.
 * Measures actual download throughput, upload throughput, and latency.
 * Works on all browsers including Safari/iOS.
 */
async function performSpeedTest(): Promise<{
  downloadSpeed: number;
  uploadSpeed: number;
  latency: number;
}> {
  if (!navigator.onLine) {
    return { downloadSpeed: 0, uploadSpeed: 0, latency: 0 };
  }

  try {
    // 1. Measure latency (ping)
    const pingStart = performance.now();
    await fetch(`${SPEED_TEST_API}/ping?_=${Date.now()}`, { cache: 'no-store' });
    const latency = Math.round(performance.now() - pingStart);

    // 2. Measure download speed (fetch 100KB payload)
    const dlStart = performance.now();
    const dlResponse = await fetch(`${SPEED_TEST_API}/download?size=100000&_=${Date.now()}`, { cache: 'no-store' });
    const dlBlob = await dlResponse.blob();
    const dlTime = (performance.now() - dlStart) / 1000; // seconds
    const dlBytes = dlBlob.size;
    let downloadSpeed = 0;
    if (dlTime > 0 && dlBytes > 0) {
      downloadSpeed = (dlBytes * 8) / 1_000_000 / dlTime; // Mbps
    }

    // 3. Measure upload speed (send 50KB payload)
    const uploadPayload = 'x'.repeat(50_000);
    const ulStart = performance.now();
    await fetch(`${SPEED_TEST_API}/upload`, {
      method: 'POST',
      cache: 'no-store',
      body: uploadPayload,
    });
    const ulTime = (performance.now() - ulStart) / 1000; // seconds
    let uploadSpeed = 0;
    if (ulTime > 0) {
      uploadSpeed = (50_000 * 8) / 1_000_000 / ulTime; // Mbps
    }

    return {
      downloadSpeed: Math.round(Math.min(downloadSpeed, 200) * 10) / 10,
      uploadSpeed: Math.round(Math.min(uploadSpeed, 100) * 10) / 10,
      latency: Math.min(latency, 999),
    };
  } catch {
    // Speed test server unreachable — fall back to basic estimation
    try {
      const start = performance.now();
      await fetch(`/manifest.webmanifest?_=${Date.now()}`, { cache: 'no-store' });
      const lat = Math.round(performance.now() - start);
      // Estimate from latency
      let dl = 5;
      if (lat < 50) dl = 30;
      else if (lat < 100) dl = 15;
      else if (lat < 200) dl = 8;
      else if (lat < 400) dl = 3;
      return { downloadSpeed: dl, uploadSpeed: Math.round(dl * 0.4 * 10) / 10, latency: lat };
    } catch {
      return { downloadSpeed: 0, uploadSpeed: 0, latency: 0 };
    }
  }
}

/**
 * Captures signal metrics using the Network Information API where available,
 * with a real speed test fallback for Safari/iOS.
 */
async function captureSignalMetrics(): Promise<{
  uploadSpeed: number;
  downloadSpeed: number;
  latency: number;
  signalStrength: number;
}> {
  const connection = (navigator as unknown as { connection?: NetworkInformation }).connection;

  let downloadSpeed: number;
  let uploadSpeed: number;
  let latency: number;

  if (connection?.downlink !== undefined && connection.downlink > 0) {
    // Use Network Information API (Chrome/Android)
    downloadSpeed = connection.downlink;
    latency = connection.rtt ?? 0;
    uploadSpeed = downloadSpeed * 0.4;
  } else {
    // Fallback: perform actual speed test (Safari/iOS/Firefox)
    const result = await performSpeedTest();
    downloadSpeed = result.downloadSpeed;
    uploadSpeed = result.uploadSpeed;
    latency = result.latency;
  }

  // Signal strength: estimate from effectiveType or latency
  let signalStrength: number;
  if (connection?.effectiveType) {
    switch (connection.effectiveType) {
      case '4g':
        signalStrength = -70;
        break;
      case '3g':
        signalStrength = -90;
        break;
      case '2g':
        signalStrength = -105;
        break;
      case 'slow-2g':
        signalStrength = -115;
        break;
      default:
        signalStrength = -85;
    }
  } else if (!navigator.onLine) {
    signalStrength = 0;
  } else {
    // Estimate signal strength from latency (lower latency = better signal)
    if (latency < 50) signalStrength = -65;
    else if (latency < 100) signalStrength = -75;
    else if (latency < 200) signalStrength = -85;
    else if (latency < 400) signalStrength = -95;
    else signalStrength = -105;
  }

  // If everything is 0 and offline, it's a blind spot
  if (downloadSpeed === 0 && latency === 0 && !navigator.onLine) {
    signalStrength = 0;
  }

  return { uploadSpeed, downloadSpeed, latency, signalStrength };
}

/**
 * MeasurementService captures GPS coordinates and signal metrics,
 * computes an aggregate score, and persists measurements to the local cache.
 */
export class MeasurementService {
  /**
   * Captures a single signal measurement for the given trip.
   * - Reads GPS coordinates (or sets locationUnavailable if GPS fails)
   * - Reads signal metrics from Network Information API
   * - Computes aggregate score
   * - Flags blind spots (signal strength === 0)
   * - Saves to CacheService with synced: false
   */
  async captureMeasurement(tripId: string): Promise<CachedMeasurement> {
    // Capture GPS position
    const gpsResult = await getGPSPosition();

    // Capture signal metrics
    const { uploadSpeed, downloadSpeed, latency, signalStrength } = await captureSignalMetrics();

    // Compute aggregate score
    const aggregateScore = computeAggregateScore(uploadSpeed, downloadSpeed, latency, signalStrength);

    // Determine blind spot
    const isBlindSpot = signalStrength === 0;

    // Build measurement
    const measurement: CachedMeasurement = {
      id: uuidv4(),
      tripId,
      timestamp: new Date().toISOString(),
      latitude: gpsResult?.latitude ?? null,
      longitude: gpsResult?.longitude ?? null,
      locationUnavailable: gpsResult === null,
      uploadSpeed,
      downloadSpeed,
      latency,
      signalStrength,
      aggregateScore,
      isBlindSpot,
      synced: false,
    };

    // Persist to local cache immediately
    await cacheService.saveMeasurement(measurement);

    return measurement;
  }
}

export const measurementService = new MeasurementService();
