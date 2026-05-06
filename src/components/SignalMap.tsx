import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { scoreToColor } from '../services/colorMapping';
import { SignalMeasurement } from '../models';

interface SignalMapProps {
  measurements: SignalMeasurement[];
  center?: [number, number];
  zoom?: number;
}

/**
 * Inner component that auto-pans the map to the latest measurement.
 * Uses the useMap hook which must be rendered inside MapContainer.
 */
function AutoPan({ measurements }: { measurements: SignalMeasurement[] }) {
  const map = useMap();

  useEffect(() => {
    if (measurements.length === 0) return;

    // Find the latest measurement with valid coordinates
    for (let i = measurements.length - 1; i >= 0; i--) {
      const m = measurements[i];
      if (m.latitude !== null && m.longitude !== null) {
        map.panTo([m.latitude, m.longitude]);
        break;
      }
    }
  }, [measurements, map]);

  return null;
}

/**
 * SignalMap renders an interactive Leaflet map with color-coded circle markers
 * for each signal measurement. Markers are colored based on the aggregate score
 * using a red→yellow→green gradient.
 *
 * The map auto-pans to the latest measurement as new ones are added during
 * an active trip.
 */
export function SignalMap({
  measurements,
  center = [-37.8136, 144.9631],
  zoom = 12,
}: SignalMapProps) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <AutoPan measurements={measurements} />
      {measurements
        .filter((m) => m.latitude !== null && m.longitude !== null)
        .map((m) => {
          const color = scoreToColor(m.aggregateScore);
          return (
            <CircleMarker
              key={m.id}
              center={[m.latitude as number, m.longitude as number]}
              radius={8}
              pathOptions={{
                fillColor: color,
                color: color,
                fillOpacity: 0.8,
              }}
            >
              <Tooltip>
                <div style={{ fontSize: '12px', lineHeight: '1.4' }}>
                  <div><strong>Time:</strong> {new Date(m.timestamp).toLocaleString()}</div>
                  <div><strong>Coords:</strong> {m.latitude!.toFixed(5)}, {m.longitude!.toFixed(5)}</div>
                  <div><strong>Download:</strong> {m.downloadSpeed.toFixed(1)} Mbps</div>
                  <div><strong>Upload:</strong> {m.uploadSpeed.toFixed(1)} Mbps</div>
                  <div><strong>Latency:</strong> {m.latency.toFixed(0)} ms</div>
                  <div><strong>Signal:</strong> {m.signalStrength} dBm</div>
                  <div><strong>Score:</strong> {m.aggregateScore}/100</div>
                </div>
              </Tooltip>
              <Popup>
                <div style={{ fontSize: '12px', lineHeight: '1.6', minWidth: '200px' }}>
                  <h4 style={{ margin: '0 0 8px 0' }}>Measurement Details</h4>
                  <div><strong>ID:</strong> {m.id}</div>
                  <div><strong>Trip ID:</strong> {m.tripId}</div>
                  <div><strong>Time:</strong> {new Date(m.timestamp).toLocaleString()}</div>
                  <div><strong>Coordinates:</strong> {m.latitude!.toFixed(5)}, {m.longitude!.toFixed(5)}</div>
                  <hr style={{ margin: '6px 0' }} />
                  <div><strong>Download:</strong> {m.downloadSpeed.toFixed(1)} Mbps</div>
                  <div><strong>Upload:</strong> {m.uploadSpeed.toFixed(1)} Mbps</div>
                  <div><strong>Latency:</strong> {m.latency.toFixed(0)} ms</div>
                  <div><strong>Signal Strength:</strong> {m.signalStrength} dBm</div>
                  <div><strong>Aggregate Score:</strong> {m.aggregateScore}/100</div>
                  <hr style={{ margin: '6px 0' }} />
                  <div><strong>Blind Spot:</strong> {m.isBlindSpot ? 'Yes' : 'No'}</div>
                  <div><strong>Location Unavailable:</strong> {m.locationUnavailable ? 'Yes' : 'No'}</div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
    </MapContainer>
  );
}
