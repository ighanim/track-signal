export interface SignalMeasurement {
  id: string;               // UUID
  tripId: string;           // UUID of parent trip
  timestamp: string;        // ISO 8601
  latitude: number | null;
  longitude: number | null;
  locationUnavailable: boolean;
  uploadSpeed: number;      // Mbps
  downloadSpeed: number;    // Mbps
  latency: number;          // ms
  signalStrength: number;   // dBm (negative value, e.g. -85)
  aggregateScore: number;   // 0-100
  isBlindSpot: boolean;
}
