import { useEffect, useState, useCallback } from 'react';
import './App.css';
import { SignalMap } from './components/SignalMap';
import { PreferencesPanel } from './components/PreferencesPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ConnectivityProvider } from './context/ConnectivityContext';
import { tripController } from './services/TripController';
import { syncService } from './services/SyncService';
import { scoreToColor } from './services/colorMapping';
import type { CachedMeasurement, Trip } from './models';

function TrackSignalApp() {
  const [tripActive, setTripActive] = useState(false);
  const [currentTrip, setCurrentTrip] = useState<Trip | null>(null);
  const [measurements, setMeasurements] = useState<CachedMeasurement[]>([]);
  const [latestMeasurement, setLatestMeasurement] = useState<CachedMeasurement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const handleMeasurement = useCallback((measurement: CachedMeasurement) => {
    setLatestMeasurement(measurement);
    setMeasurements((prev) => [...prev, measurement]);
  }, []);

  useEffect(() => {
    tripController.onMeasurement(handleMeasurement);
    syncService.start();
    return () => { syncService.stop(); };
  }, [handleMeasurement]);

  const handleStartTrip = async () => {
    setError(null);
    try {
      const trip = await tripController.startTrip();
      setCurrentTrip(trip);
      setTripActive(true);
      setMeasurements([]);
      setLatestMeasurement(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start trip');
    }
  };

  const handleStopTrip = async () => {
    setError(null);
    try {
      await tripController.stopTrip();
      setCurrentTrip(null);
      setTripActive(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop trip');
    }
  };

  const score = latestMeasurement?.aggregateScore ?? 0;
  const scoreColor = latestMeasurement ? scoreToColor(score) : '#e0e0e0';

  return (
    <div className="ts-app">
      <OfflineIndicator />

      {/* Header */}
      <header className="ts-header">
        <div className="ts-header__brand">
          <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true">
            <rect x="8" y="18" width="24" height="16" rx="3" fill="#fff" opacity="0.9"/>
            <rect x="10" y="20" width="8" height="6" rx="1" fill="#1976d2"/>
            <rect x="20" y="20" width="8" height="6" rx="1" fill="#1976d2"/>
            <circle cx="14" cy="38" r="2.5" fill="#fff" opacity="0.7"/>
            <circle cx="26" cy="38" r="2.5" fill="#fff" opacity="0.7"/>
            <rect x="36" y="8" width="2" height="28" fill="#fff" opacity="0.6"/>
            <path d="M40 8 Q43 6 44 3" fill="none" stroke="#4caf50" strokeWidth="2" strokeLinecap="round"/>
            <path d="M41 12 Q44 10 46 7" fill="none" stroke="#4caf50" strokeWidth="1.5" strokeLinecap="round"/>
            <path d="M34 8 Q31 6 30 3" fill="none" stroke="#4caf50" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          <h1 className="ts-header__title">TrackSignal</h1>
        </div>
        <button
          className="ts-header__settings-btn"
          onClick={() => setShowSettings(!showSettings)}
          aria-label="Settings"
        >
          ⚙️
        </button>
      </header>

      {/* Settings Panel (collapsible) */}
      {showSettings && (
        <div className="ts-settings-panel">
          <PreferencesPanel />
        </div>
      )}

      {/* Error */}
      {error && <div className="ts-error">{error}</div>}

      {/* Score Ring + Trip Control */}
      <section className="ts-hero">
        <div className="ts-score-ring" style={{ borderColor: scoreColor }}>
          <span className="ts-score-ring__value" style={{ color: scoreColor }}>
            {latestMeasurement ? score : '--'}
          </span>
          <span className="ts-score-ring__label">Score</span>
        </div>

        <div className="ts-trip-info">
          {currentTrip && (
            <p className="ts-trip-info__route">
              {currentTrip.trainLine} · {currentTrip.carrier}
            </p>
          )}
          <p className="ts-trip-info__status">
            {tripActive ? '● Recording' : 'Ready to record'}
          </p>
        </div>

        <button
          className={`ts-trip-btn ${tripActive ? 'ts-trip-btn--stop' : 'ts-trip-btn--start'}`}
          onClick={tripActive ? handleStopTrip : handleStartTrip}
        >
          {tripActive ? '⏹ Stop Trip' : '▶ Start Trip'}
        </button>
      </section>

      {/* Metrics Grid */}
      <section className="ts-metrics">
        <div className="ts-metric">
          <span className="ts-metric__icon">⬇️</span>
          <span className="ts-metric__value">{latestMeasurement ? latestMeasurement.downloadSpeed.toFixed(1) : '--'}</span>
          <span className="ts-metric__unit">Mbps</span>
          <span className="ts-metric__label">Download</span>
        </div>
        <div className="ts-metric">
          <span className="ts-metric__icon">⬆️</span>
          <span className="ts-metric__value">{latestMeasurement ? latestMeasurement.uploadSpeed.toFixed(1) : '--'}</span>
          <span className="ts-metric__unit">Mbps</span>
          <span className="ts-metric__label">Upload</span>
        </div>
        <div className="ts-metric">
          <span className="ts-metric__icon">⏱️</span>
          <span className="ts-metric__value">{latestMeasurement ? Math.round(latestMeasurement.latency) : '--'}</span>
          <span className="ts-metric__unit">ms</span>
          <span className="ts-metric__label">Latency</span>
        </div>
        <div className="ts-metric">
          <span className="ts-metric__icon">📶</span>
          <span className="ts-metric__value">{latestMeasurement ? latestMeasurement.signalStrength : '--'}</span>
          <span className="ts-metric__unit">dBm</span>
          <span className="ts-metric__label">Signal</span>
        </div>
      </section>

      {/* Map */}
      <section className="ts-map-section">
        <div className="ts-map-container">
          <SignalMap measurements={measurements} />
        </div>
        {measurements.length > 0 && (
          <p className="ts-map-caption">{measurements.length} measurement{measurements.length !== 1 ? 's' : ''} captured</p>
        )}
      </section>
    </div>
  );
}

function App() {
  return (
    <ConnectivityProvider>
      <TrackSignalApp />
    </ConnectivityProvider>
  );
}

export default App;
