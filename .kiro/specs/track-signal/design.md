# Design Document: TrackSignal

## Overview

TrackSignal is a Progressive Web App (PWA) that captures, stores, and visualizes mobile signal quality along Australian train lines. The system follows an offline-first architecture where signal measurements are captured and cached locally, then batch-uploaded to a cloud backend when connectivity is available.

The application consists of two main components:
1. **Client PWA** — A React-based single-page application with Service Worker support, IndexedDB for local persistence, Leaflet for interactive maps, and the Network Information API / speed test utilities for signal measurement.
2. **Backend API** — An AWS API Gateway (REST) secured with an API key, backed by AWS Lambda functions that persist data to DynamoDB.

### Key Design Decisions

- **React + TypeScript** for the frontend — strong typing, component model, and ecosystem support for PWAs.
- **IndexedDB (via Dexie.js)** for local cache — supports structured data, large storage quotas, and transactional operations needed for offline resilience.
- **Leaflet** for mapping — lightweight, open-source, mobile-friendly, and supports custom markers/overlays.
- **AWS CDK** for infrastructure — type-safe infrastructure definition, easy to version and deploy.
- **Single-table DynamoDB design** — cost-effective, serverless, and well-suited for the access patterns (write-heavy measurement ingestion, read by trip).

## Architecture

```mermaid
graph TB
    subgraph Client["Client (PWA)"]
        UI[React UI]
        SW[Service Worker]
        IDB[(IndexedDB)]
        GEO[Geolocation API]
        NET[Network/Speed APIs]
    end

    subgraph AWS["AWS Backend"]
        APIGW[API Gateway + API Key]
        Lambda[Lambda Functions]
        DDB[(DynamoDB)]
    end

    UI --> SW
    UI --> IDB
    UI --> GEO
    UI --> NET
    SW --> IDB
    UI -->|HTTPS + API Key| APIGW
    APIGW --> Lambda
    Lambda --> DDB
```

### Data Flow

1. **Measurement Capture**: During an active trip, the app captures GPS coordinates (Geolocation API) and signal metrics (Network Information API + lightweight speed tests) at configurable intervals (default: 10 seconds).
2. **Local Storage**: Each measurement is immediately written to IndexedDB with a `synced: false` flag.
3. **Real-Time Display**: The Dashboard and Signal Map components subscribe to new measurements via a React context/state and update in real time.
4. **Batch Upload**: When connectivity is detected (via `navigator.onLine` + periodic health checks), the app queries IndexedDB for unsynced measurements and POSTs them in chronological batches to the Backend API.
5. **Cloud Persistence**: The Lambda function validates the API key, parses the batch payload, and writes measurements to DynamoDB.
6. **History Retrieval**: The history view queries DynamoDB (via the API) for completed trips and their measurements.

## Components and Interfaces

### Client Components

| Component | Responsibility |
|-----------|---------------|
| `PreferencesPanel` | State, train line, and carrier selection with local storage persistence |
| `TripController` | Start/stop trip logic, interval management, metadata recording |
| `MeasurementService` | Captures GPS + signal metrics, computes aggregate score, writes to cache |
| `Dashboard` | Real-time display of current signal metrics |
| `SignalMap` | Leaflet-based map with color-coded markers |
| `HistoryList` | Lists completed trips with date, line, carrier |
| `HistoryMap` | Interactive map for reviewing past trip data |
| `SyncService` | Monitors connectivity, batch-uploads pending measurements |
| `CacheService` | IndexedDB abstraction layer (Dexie.js wrapper) |
| `ServiceWorker` | Caches app shell assets for offline launch |

### Backend Components

| Component | Responsibility |
|-----------|---------------|
| `API Gateway` | REST endpoint with API key authentication |
| `IngestLambda` | Validates and writes batch measurements to DynamoDB |
| `QueryLambda` | Retrieves trips and measurements for history views |
| `DynamoDB Table` | Single-table design storing trips and measurements |

### Key Interfaces

```typescript
// Signal Measurement capture and serialization
interface SignalMeasurement {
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

interface Trip {
  id: string;               // UUID
  state: string;
  trainLine: string;
  carrier: string;
  startTime: string;        // ISO 8601
  endTime: string | null;   // ISO 8601, null while active
  status: 'active' | 'completed';
}

interface Preferences {
  state: string | null;
  trainLine: string | null;
  carrier: string | null;
}

// Sync status for local cache
interface CachedMeasurement extends SignalMeasurement {
  synced: boolean;
}

// Backend API interfaces
interface BatchUploadRequest {
  tripId: string;
  tripMetadata: Trip;
  measurements: SignalMeasurement[];
}

interface BatchUploadResponse {
  success: boolean;
  syncedCount: number;
  errors?: string[];
}
```

### Aggregate Score Computation

The aggregate score is a pure function that normalizes each metric to a 0-100 scale and computes a weighted average:

```typescript
function computeAggregateScore(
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
```

Weights: Download (30%), Latency (25%), Signal Strength (25%), Upload (20%).

### Score-to-Color Mapping

The color mapping is a pure function that converts an aggregate score (0-100) to an RGB color on a red→yellow→green gradient:

```typescript
function scoreToColor(score: number): string {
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
```

## Data Models

### DynamoDB Single-Table Design

| PK | SK | Entity | Attributes |
|----|-----|--------|------------|
| `TRIP#{tripId}` | `META` | Trip | state, trainLine, carrier, startTime, endTime, status |
| `TRIP#{tripId}` | `MEAS#{timestamp}#{measurementId}` | Measurement | latitude, longitude, locationUnavailable, uploadSpeed, downloadSpeed, latency, signalStrength, aggregateScore, isBlindSpot |

**Access Patterns:**
- Get trip metadata: `PK = TRIP#{tripId}, SK = META`
- Get all measurements for a trip: `PK = TRIP#{tripId}, SK begins_with MEAS#`
- List all trips (GSI): `GSI1PK = TRIPS, GSI1SK = {startTime}` (sorted by date)

**GSI1 (Global Secondary Index):**
| GSI1PK | GSI1SK | Purpose |
|--------|--------|---------|
| `TRIPS` | `{startTime}` | List all trips sorted by date |

### IndexedDB Schema (Dexie.js)

```typescript
const db = new Dexie('TrackSignalDB');
db.version(1).stores({
  trips: 'id, status, startTime',
  measurements: 'id, tripId, synced, [tripId+timestamp]',
  preferences: 'id'
});
```

**Stores:**
- `trips`: Trip records indexed by `id`, `status`, `startTime`
- `measurements`: Signal measurements indexed by `id`, `tripId`, `synced`, compound `[tripId+timestamp]`
- `preferences`: Singleton preferences record (key: `'user-preferences'`)

### Serialization Schema

Signal measurements are serialized to JSON using the following schema for transmission:

```json
{
  "id": "string (UUID)",
  "tripId": "string (UUID)",
  "timestamp": "string (ISO 8601)",
  "latitude": "number | null",
  "longitude": "number | null",
  "locationUnavailable": "boolean",
  "uploadSpeed": "number (Mbps)",
  "downloadSpeed": "number (Mbps)",
  "latency": "number (ms)",
  "signalStrength": "number (dBm)",
  "aggregateScore": "number (0-100)",
  "isBlindSpot": "boolean"
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Preferences Round-Trip

*For any* valid Preferences object (with non-null state, trainLine, and carrier values), saving the preferences to local storage and then loading them back SHALL produce an equivalent Preferences object.

**Validates: Requirements 3.1, 3.2**

### Property 2: Trip Metadata Captures Preferences

*For any* valid Preferences (state, trainLine, carrier), when a Trip is started, the resulting Trip metadata SHALL contain the same state, trainLine, and carrier values as the current Preferences.

**Validates: Requirements 4.4**

### Property 3: Aggregate Score Bounded

*For any* valid combination of upload speed (≥ 0 Mbps), download speed (≥ 0 Mbps), latency (≥ 0 ms), and signal strength (dBm value), the computed Aggregate_Score SHALL be an integer in the range [0, 100].

**Validates: Requirements 5.2**

### Property 4: Measurement Cache Persistence

*For any* valid Signal_Measurement captured during an active Trip, immediately after capture the measurement SHALL be retrievable from the Local_Cache (IndexedDB) with all fields intact.

**Validates: Requirements 5.3**

### Property 5: Score-to-Color Gradient Determinism

*For any* Aggregate_Score value in [0, 100], the color mapping function SHALL produce a deterministic RGB color that follows the red (score 0) → yellow (score 50) → green (score 100) gradient, where: scores ≤ 50 have red=255 and increasing green, scores ≥ 50 have green=255 and decreasing red.

**Validates: Requirements 7.2, 7.3**

### Property 6: Zero Signal Implies Blind Spot

*For any* Signal_Measurement where signal strength equals zero, the measurement SHALL have `isBlindSpot` set to `true`.

**Validates: Requirements 8.4**

### Property 7: Batch Upload Completeness

*For any* set of unsynced Signal_Measurements in the Local_Cache, when network connectivity is restored and a batch upload is triggered, ALL unsynced measurements SHALL be included in the upload payload.

**Validates: Requirements 9.1**

### Property 8: Successful Sync Marking

*For any* batch of Signal_Measurements that are successfully uploaded to the Backend_API, ALL measurements in that batch SHALL be marked as `synced: true` in the Local_Cache after the upload completes.

**Validates: Requirements 9.2**

### Property 9: Chronological Upload Ordering

*For any* set of Signal_Measurements uploaded in a batch, the measurements SHALL be ordered by timestamp in ascending (chronological) order.

**Validates: Requirements 9.4**

### Property 10: Measurement Serialization Round-Trip

*For any* valid Signal_Measurement object, serializing it to JSON and then parsing the JSON back into a Signal_Measurement object SHALL produce a value equivalent to the original.

**Validates: Requirements 15.1, 15.2, 15.3, 15.4**

## Error Handling

### Client-Side Error Handling

| Error Scenario | Handling Strategy |
|----------------|-------------------|
| **GPS unavailable** | Record measurement with `latitude: null`, `longitude: null`, `locationUnavailable: true`. Continue capturing other metrics. |
| **Speed test failure** | Record measurement with `uploadSpeed: 0`, `downloadSpeed: 0`. Set `isBlindSpot: true` if signal strength is also zero. Log error locally. |
| **IndexedDB write failure** | Retry write up to 3 times with exponential backoff. If all retries fail, hold measurement in memory and retry on next capture interval. Display warning to user. |
| **Network detection false positive** | Use a lightweight health-check ping to the Backend_API before attempting batch upload. If ping fails, defer upload. |
| **Batch upload partial failure** | If the API returns partial success, mark only confirmed measurements as synced. Retry remaining on next sync cycle. |
| **Batch upload timeout** | Treat as failure — retain all measurements as unsynced. Retry with smaller batch size on next attempt. |
| **API key invalid/expired** | Display error to user indicating authentication failure. Do not retry until user action (e.g., app update). |
| **Service Worker registration failure** | App continues to function without offline asset caching. Log warning. Core measurement capture is unaffected (relies on IndexedDB, not SW). |

### Backend Error Handling

| Error Scenario | Handling Strategy |
|----------------|-------------------|
| **Missing API key** | Return `401 Unauthorized` with error message. |
| **Invalid payload schema** | Return `400 Bad Request` with validation error details. |
| **DynamoDB write throttling** | Lambda retries with exponential backoff (up to 3 attempts). If all fail, return `503 Service Unavailable` so client retains data and retries. |
| **DynamoDB conditional check failure** | Log duplicate measurement attempt. Return success (idempotent — measurement already stored). |
| **Lambda timeout** | API Gateway returns `504`. Client treats as failure and retries. |
| **Payload too large** | Return `413 Payload Too Large`. Client should reduce batch size and retry. |

### Retry and Backoff Strategy

```typescript
const SYNC_CONFIG = {
  maxBatchSize: 50,           // measurements per request
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  healthCheckUrl: '/api/health',
  syncIntervalMs: 30000,      // check for pending uploads every 30s
};
```

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific UI interactions, edge cases, and integration points:

- **PreferencesPanel**: Renders state/carrier lists, handles selection, displays "no train lines" message
- **TripController**: Start/stop lifecycle, location permission prompt
- **Dashboard**: Renders all metric values, updates on new measurement
- **SignalMap**: Renders markers, tooltip on hover, detail panel on click, zoom/pan support
- **HistoryList**: Renders trip list with date/line/carrier, navigation to detail view
- **API authentication**: 401 on missing key, 200 on valid key
- **Offline indicator**: Appears when connectivity lost, disappears when restored

### Property-Based Tests (fast-check)

Property-based tests use [fast-check](https://github.com/dubzzz/fast-check) to verify universal properties across generated inputs. Each test runs a minimum of **100 iterations**.

| Property | Test Description | Tag |
|----------|-----------------|-----|
| Property 1 | Generate random Preferences, save/load round-trip | `Feature: track-signal, Property 1: Preferences round-trip` |
| Property 2 | Generate random Preferences, start trip, verify metadata | `Feature: track-signal, Property 2: Trip metadata captures preferences` |
| Property 3 | Generate random metric values, verify score ∈ [0, 100] | `Feature: track-signal, Property 3: Aggregate score bounded` |
| Property 4 | Generate random measurements, write to cache, read back | `Feature: track-signal, Property 4: Measurement cache persistence` |
| Property 5 | Generate random scores [0, 100], verify color gradient | `Feature: track-signal, Property 5: Score-to-color gradient determinism` |
| Property 6 | Generate measurements with signalStrength=0, verify blind spot | `Feature: track-signal, Property 6: Zero signal implies blind spot` |
| Property 7 | Generate random unsynced measurements, trigger sync, verify all included | `Feature: track-signal, Property 7: Batch upload completeness` |
| Property 8 | Generate measurements, simulate successful upload, verify synced flags | `Feature: track-signal, Property 8: Successful sync marking` |
| Property 9 | Generate measurements with random timestamps, verify upload order | `Feature: track-signal, Property 9: Chronological upload ordering` |
| Property 10 | Generate random valid measurements, serialize/parse round-trip | `Feature: track-signal, Property 10: Measurement serialization round-trip` |

### Integration Tests

Integration tests verify end-to-end behavior with real or mocked external services:

- **Offline capture**: Simulate offline state, capture measurements, verify stored in IndexedDB
- **Batch upload flow**: Create unsynced measurements, restore connectivity, verify API receives batch
- **DynamoDB persistence**: Send batch to API, query DynamoDB, verify data stored correctly
- **Service Worker caching**: Go offline, launch app, verify shell loads from cache
- **Extended offline resilience**: Simulate 100+ measurements offline, verify no data loss

### Smoke Tests

- Web App Manifest is valid and enables installation
- Service Worker registers successfully
- API Gateway responds to health check with valid API key
- DynamoDB table is accessible from Lambda
