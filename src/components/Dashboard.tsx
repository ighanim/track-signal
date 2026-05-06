import { useState, useEffect, useCallback } from 'react';
import { tripController } from '../services/TripController';
import type { CachedMeasurement, Trip } from '../models';

/**
 * Dashboard component displays real-time signal metrics during an active trip.
 * Shows upload speed, download speed, latency, signal strength, and aggregate score.
 * Provides Start/Stop trip controls and subscribes to measurement updates.
 *
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6
 */
export function Dashboard() {
  const [tripActive, setTripActive] = useState<boolean>(tripController.isActive());
  const [currentTrip, setCurrentTrip] = useState<Trip | null>(tripController.getCurrentTrip());
  const [latestMeasurement, setLatestMeasurement] = useState<CachedMeasurement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleMeasurement = useCallback((measurement: CachedMeasurement) => {
    setLatestMeasurement(measurement);
  }, []);

  useEffect(() => {
    // Register measurement callback on mount
    tripController.onMeasurement(handleMeasurement);
  }, [handleMeasurement]);

  const handleStartTrip = async () => {
    setError(null);
    try {
      const trip = await tripController.startTrip();
      setCurrentTrip(trip);
      setTripActive(true);
      setLatestMeasurement(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start trip';
      setError(message);
    }
  };

  const handleStopTrip = async () => {
    setError(null);
    try {
      await tripController.stopTrip();
      setCurrentTrip(null);
      setTripActive(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to stop trip';
      setError(message);
    }
  };

  const formatUploadSpeed = (): string => {
    if (!latestMeasurement) return '--';
    return `${latestMeasurement.uploadSpeed.toFixed(1)}`;
  };

  const formatDownloadSpeed = (): string => {
    if (!latestMeasurement) return '--';
    return `${latestMeasurement.downloadSpeed.toFixed(1)}`;
  };

  const formatLatency = (): string => {
    if (!latestMeasurement) return '--';
    return `${Math.round(latestMeasurement.latency)}`;
  };

  const formatSignalStrength = (): string => {
    if (!latestMeasurement) return '--';
    return `${latestMeasurement.signalStrength}`;
  };

  const formatAggregateScore = (): string => {
    if (!latestMeasurement) return '--';
    return `${latestMeasurement.aggregateScore}`;
  };

  return (
    <div className="dashboard">
      <h2>Dashboard</h2>

      <div className="trip-status">
        <p>
          Trip Status:{' '}
          <span aria-label="trip status">
            {tripActive ? 'Active' : 'Inactive'}
          </span>
        </p>
        {currentTrip && (
          <p>
            Trip: {currentTrip.trainLine || 'Unknown line'} ({currentTrip.carrier || 'Unknown carrier'})
          </p>
        )}
      </div>

      {error && (
        <div className="error-message" role="alert">
          <p>{error}</p>
        </div>
      )}

      <div className="trip-controls">
        {!tripActive ? (
          <button onClick={handleStartTrip} aria-label="Start Trip">
            Start Trip
          </button>
        ) : (
          <button onClick={handleStopTrip} aria-label="Stop Trip">
            Stop Trip
          </button>
        )}
      </div>

      <div className="metrics">
        <div className="metric" aria-label="Upload Speed">
          <span className="metric-label">Upload Speed</span>
          <span className="metric-value">{formatUploadSpeed()}</span>
          <span className="metric-unit">Mbps</span>
        </div>

        <div className="metric" aria-label="Download Speed">
          <span className="metric-label">Download Speed</span>
          <span className="metric-value">{formatDownloadSpeed()}</span>
          <span className="metric-unit">Mbps</span>
        </div>

        <div className="metric" aria-label="Latency">
          <span className="metric-label">Latency</span>
          <span className="metric-value">{formatLatency()}</span>
          <span className="metric-unit">ms</span>
        </div>

        <div className="metric" aria-label="Signal Strength">
          <span className="metric-label">Signal Strength</span>
          <span className="metric-value">{formatSignalStrength()}</span>
          <span className="metric-unit">dBm</span>
        </div>

        <div className="metric" aria-label="Aggregate Score">
          <span className="metric-label">Aggregate Score</span>
          <span className="metric-value">{formatAggregateScore()}</span>
          <span className="metric-unit">/ 100</span>
        </div>
      </div>
    </div>
  );
}
