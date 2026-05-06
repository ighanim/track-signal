import { useState, useEffect } from 'react';
import { cacheService } from '../services/CacheService';
import type { Trip } from '../models';

interface HistoryListProps {
  onSelectTrip?: (tripId: string) => void;
}

/**
 * HistoryList component displays a list of completed trips.
 * Fetches from the backend API first, falling back to local cache on failure.
 *
 * Requirements: 11.1, 11.2, 11.3
 */
export function HistoryList({ onSelectTrip }: HistoryListProps) {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchTrips() {
      setLoading(true);
      try {
        // Try backend API first
        const response = await fetch('/api/trips', {
          headers: {
            'x-api-key': '',
          },
        });

        if (!response.ok) {
          throw new Error(`API responded with ${response.status}`);
        }

        const data: Trip[] = await response.json();
        if (!cancelled) {
          setTrips(data.filter((t) => t.status === 'completed'));
        }
      } catch {
        // Fallback to local cache
        try {
          const cached = await cacheService.getTrips();
          if (!cancelled) {
            setTrips(cached.filter((t) => t.status === 'completed'));
          }
        } catch {
          if (!cancelled) {
            setTrips([]);
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchTrips();

    return () => {
      cancelled = true;
    };
  }, []);

  function formatDate(isoString: string): string {
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  if (loading) {
    return (
      <div className="history-list">
        <h2>Trip History</h2>
        <p>Loading trips...</p>
      </div>
    );
  }

  if (trips.length === 0) {
    return (
      <div className="history-list">
        <h2>Trip History</h2>
        <p>No trips recorded yet</p>
      </div>
    );
  }

  return (
    <div className="history-list">
      <h2>Trip History</h2>
      <ul className="trip-list">
        {trips.map((trip) => (
          <li
            key={trip.id}
            className="trip-item"
            onClick={() => onSelectTrip?.(trip.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                onSelectTrip?.(trip.id);
              }
            }}
          >
            <span className="trip-date">{formatDate(trip.startTime)}</span>
            <span className="trip-line">{trip.trainLine}</span>
            <span className="trip-carrier">{trip.carrier}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
