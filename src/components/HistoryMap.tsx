import { useState, useEffect } from 'react';
import { cacheService } from '../services/CacheService';
import { SignalMap } from './SignalMap';
import type { SignalMeasurement } from '../models';

interface HistoryMapProps {
  tripId: string;
}

/**
 * HistoryMap fetches measurements for a selected trip and renders them
 * on an interactive Leaflet map via the SignalMap component.
 *
 * Data fetching strategy:
 * 1. Try backend API: GET /api/trips/{tripId}/measurements
 * 2. On failure, fall back to local IndexedDB cache
 *
 * Requirements: 12.1, 12.2, 12.3, 12.4
 */
export function HistoryMap({ tripId }: HistoryMapProps) {
  const [measurements, setMeasurements] = useState<SignalMeasurement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchMeasurements() {
      setLoading(true);
      try {
        // Try backend API first
        const response = await fetch(`/api/trips/${tripId}/measurements`, {
          headers: {
            'x-api-key': '',
          },
        });

        if (!response.ok) {
          throw new Error(`API responded with ${response.status}`);
        }

        const data: SignalMeasurement[] = await response.json();
        if (!cancelled) {
          setMeasurements(data);
        }
      } catch {
        // Fallback to local cache
        try {
          const cached = await cacheService.getMeasurementsByTrip(tripId);
          if (!cancelled) {
            setMeasurements(cached);
          }
        } catch {
          if (!cancelled) {
            setMeasurements([]);
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchMeasurements();

    return () => {
      cancelled = true;
    };
  }, [tripId]);

  if (loading) {
    return <p>Loading map...</p>;
  }

  if (measurements.length === 0) {
    return <p>No measurements found</p>;
  }

  return <SignalMap measurements={measurements} />;
}
