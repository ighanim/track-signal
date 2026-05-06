# Implementation Plan: TrackSignal

## Overview

This plan implements the TrackSignal PWA — a React + TypeScript progressive web app that captures mobile signal quality along Australian train lines, stores data locally with IndexedDB (Dexie.js), displays real-time metrics on a Leaflet map, and batch-uploads to an AWS backend (API Gateway + Lambda + DynamoDB). Tasks are ordered to build incrementally: core data models first, then local persistence, measurement capture, UI components, offline resilience, backend infrastructure, and finally history views and branding.

## Tasks

- [x] 1. Project scaffolding and core setup
  - [x] 1.1 Initialize React + TypeScript PWA project
    - Create project using Vite with React + TypeScript template
    - Install core dependencies: `dexie`, `leaflet`, `react-leaflet`, `uuid`, `fast-check` (dev)
    - Configure TypeScript strict mode
    - Set up project directory structure: `src/models`, `src/services`, `src/components`, `src/hooks`, `src/context`
    - Add PWA plugin (vite-plugin-pwa) for Service Worker and manifest generation
    - _Requirements: 13.1, 13.2_

  - [x] 1.2 Define core data model interfaces and types
    - Create `src/models/SignalMeasurement.ts` with `SignalMeasurement` interface
    - Create `src/models/Trip.ts` with `Trip` interface
    - Create `src/models/Preferences.ts` with `Preferences` interface
    - Create `src/models/CachedMeasurement.ts` with `CachedMeasurement` interface (extends SignalMeasurement with `synced` flag)
    - Create `src/models/BatchUpload.ts` with `BatchUploadRequest` and `BatchUploadResponse` interfaces
    - _Requirements: 5.1, 15.1, 15.3_

  - [ ]* 1.3 Write property test for measurement serialization round-trip
    - **Property 10: Measurement Serialization Round-Trip**
    - Generate random valid SignalMeasurement objects, serialize to JSON, parse back, verify equivalence
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 15.1, 15.2, 15.3, 15.4**

- [x] 2. Aggregate score computation and color mapping
  - [x] 2.1 Implement aggregate score computation function
    - Create `src/services/scoring.ts` with `computeAggregateScore` function
    - Implement `clamp` utility function
    - Apply weights: Download (30%), Latency (25%), Signal Strength (25%), Upload (20%)
    - Normalize each metric to 0-100 scale per design specification
    - _Requirements: 5.2_

  - [ ]* 2.2 Write property test for aggregate score bounded
    - **Property 3: Aggregate Score Bounded**
    - Generate random metric values (upload ≥ 0, download ≥ 0, latency ≥ 0, signalStrength any dBm), verify score ∈ [0, 100] and is integer
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 5.2**

  - [x] 2.3 Implement score-to-color mapping function
    - Create `src/services/colorMapping.ts` with `scoreToColor` function
    - Implement red→yellow→green gradient: scores ≤ 50 have red=255 and increasing green; scores ≥ 50 have green=255 and decreasing red
    - _Requirements: 7.2, 7.3_

  - [ ]* 2.4 Write property test for score-to-color gradient determinism
    - **Property 5: Score-to-Color Gradient Determinism**
    - Generate random scores [0, 100], verify deterministic RGB output following the gradient rules
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 7.2, 7.3**

- [x] 3. IndexedDB cache layer (Dexie.js)
  - [x] 3.1 Implement CacheService with Dexie.js
    - Create `src/services/CacheService.ts`
    - Define Dexie database schema: `trips` (id, status, startTime), `measurements` (id, tripId, synced, [tripId+timestamp]), `preferences` (id)
    - Implement methods: `saveMeasurement`, `getMeasurementsByTrip`, `getUnsyncedMeasurements`, `markAsSynced`, `saveTrip`, `getTrips`, `getTripById`
    - _Requirements: 5.3, 8.1, 9.1, 9.2_

  - [ ]* 3.2 Write property test for measurement cache persistence
    - **Property 4: Measurement Cache Persistence**
    - Generate random SignalMeasurement objects, write to cache, read back, verify all fields intact
    - Use fake-indexeddb for testing
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 5.3**

- [x] 4. Preferences management
  - [x] 4.1 Implement PreferencesService
    - Create `src/services/PreferencesService.ts`
    - Implement `savePreferences` and `loadPreferences` methods using CacheService
    - Define Australian states list and carrier list (Telstra, Optus, Vodafone, TPG)
    - Define train lines data structure per state
    - _Requirements: 1.1, 1.2, 2.1, 2.3, 3.1, 3.2_

  - [ ]* 4.2 Write property test for preferences round-trip
    - **Property 1: Preferences Round-Trip**
    - Generate random valid Preferences objects, save to storage, load back, verify equivalence
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 3.1, 3.2**

  - [x] 4.3 Implement PreferencesPanel component
    - Create `src/components/PreferencesPanel.tsx`
    - Render state dropdown, train line dropdown (filtered by state), carrier dropdown
    - On selection change, persist to PreferencesService
    - On mount, restore saved preferences and pre-populate fields
    - Display "no train lines available" message when applicable
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 3.3_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Trip controller and measurement capture
  - [x] 6.1 Implement MeasurementService
    - Create `src/services/MeasurementService.ts`
    - Implement GPS coordinate capture using Geolocation API
    - Implement signal metric capture (upload speed, download speed, latency, signal strength) using Network Information API and lightweight speed test
    - Compute aggregate score using `computeAggregateScore`
    - Set `isBlindSpot: true` when signal strength equals zero
    - Handle GPS unavailability: set latitude/longitude to null, locationUnavailable to true
    - Write each measurement to CacheService immediately upon capture
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 8.4_

  - [ ]* 6.2 Write property test for zero signal implies blind spot
    - **Property 6: Zero Signal Implies Blind Spot**
    - Generate measurements with signalStrength=0, verify isBlindSpot is true
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 8.4**

  - [x] 6.3 Implement TripController service
    - Create `src/services/TripController.ts`
    - Implement `startTrip`: check location permissions, create Trip record with current preferences as metadata, set status to 'active', start measurement interval (default 10s)
    - Implement `stopTrip`: stop measurement interval, set Trip endTime and status to 'completed', save to cache
    - Manage interval lifecycle and cleanup
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 6.4 Write property test for trip metadata captures preferences
    - **Property 2: Trip Metadata Captures Preferences**
    - Generate random valid Preferences, start trip, verify Trip metadata contains same state, trainLine, carrier
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 4.4**

- [x] 7. Real-time Dashboard component
  - [x] 7.1 Implement Dashboard component
    - Create `src/components/Dashboard.tsx`
    - Display current upload speed, download speed, latency, signal strength, and aggregate score
    - Subscribe to measurement updates via React context/state
    - Update all displayed values within 1 second of new measurement capture
    - Show trip active/inactive state with Start/Stop controls
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [ ]* 7.2 Write unit tests for Dashboard component
    - Test rendering of all metric values
    - Test update on new measurement
    - Test Start/Stop trip button states
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 8. Signal Map integration (Leaflet)
  - [x] 8.1 Implement SignalMap component
    - Create `src/components/SignalMap.tsx`
    - Initialize Leaflet map with OpenStreetMap tiles
    - Render color-coded circle markers for each measurement using `scoreToColor`
    - Add new markers in real-time as measurements are captured during active trip
    - Support zoom and pan interactions
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 12.4_

  - [x] 8.2 Implement map tooltips and detail panels
    - Show tooltip on marker hover with: time, coordinates, download/upload speed, latency, signal strength, aggregate score
    - Show persistent detail panel on marker click with full measurement data
    - _Requirements: 12.2, 12.3_

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Offline resilience
  - [x] 10.1 Implement connectivity detection service
    - Create `src/services/ConnectivityService.ts`
    - Monitor `navigator.onLine` events
    - Implement periodic health-check ping to backend
    - Expose connectivity state via React context
    - _Requirements: 8.1, 8.3, 8.5_

  - [x] 10.2 Implement offline status indicator
    - Create `src/components/OfflineIndicator.tsx`
    - Display visual indicator when connectivity is lost
    - Hide indicator when connectivity is restored
    - _Requirements: 8.3_

  - [x] 10.3 Configure Service Worker for offline app shell
    - Configure vite-plugin-pwa with precache manifest for app shell assets (HTML, CSS, JS, images)
    - Ensure app loads from Service Worker cache when launched offline
    - Configure Web App Manifest with app name, icons, theme color, standalone display mode
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

- [x] 11. Batch upload and sync service
  - [x] 11.1 Implement SyncService
    - Create `src/services/SyncService.ts`
    - Monitor connectivity state from ConnectivityService
    - When connectivity is restored, query CacheService for unsynced measurements
    - Batch measurements (max 50 per request) in chronological order
    - POST batches to Backend API with API key header
    - On success, mark measurements as synced in CacheService
    - On failure, retain measurements as unsynced and retry on next sync cycle
    - Implement exponential backoff retry strategy per design config
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 11.2 Write property test for batch upload completeness
    - **Property 7: Batch Upload Completeness**
    - Generate random unsynced measurements, trigger sync, verify all included in upload payload
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 9.1**

  - [ ]* 11.3 Write property test for successful sync marking
    - **Property 8: Successful Sync Marking**
    - Generate measurements, simulate successful upload, verify all marked as synced
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 9.2**

  - [ ]* 11.4 Write property test for chronological upload ordering
    - **Property 9: Chronological Upload Ordering**
    - Generate measurements with random timestamps, verify upload payload is ordered chronologically
    - Use fast-check with minimum 100 iterations
    - **Validates: Requirements 9.4**

- [x] 12. AWS backend infrastructure (CDK)
  - [x] 12.1 Set up CDK project and define infrastructure
    - Create `infra/` directory with AWS CDK TypeScript project
    - Define DynamoDB table with single-table design: PK (`TRIP#{tripId}`), SK (`META` or `MEAS#{timestamp}#{measurementId}`)
    - Define GSI1: GSI1PK (`TRIPS`), GSI1SK (`{startTime}`) for listing trips by date
    - Define API Gateway REST API with API key authentication
    - Define IngestLambda function for batch measurement writes
    - Define QueryLambda function for trip/measurement retrieval
    - Configure API Gateway routes: POST /measurements, GET /trips, GET /trips/{tripId}/measurements
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 12.2 Implement IngestLambda function
    - Create `infra/lambda/ingest/handler.ts`
    - Validate API key from request headers
    - Parse and validate BatchUploadRequest payload
    - Write trip metadata and measurements to DynamoDB using batch write
    - Return BatchUploadResponse with success status and synced count
    - Handle errors: 401 for missing/invalid key, 400 for invalid payload, 413 for oversized payload, 503 for DynamoDB throttling
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 12.3 Implement QueryLambda function
    - Create `infra/lambda/query/handler.ts`
    - Implement GET /trips: query GSI1 for all trips sorted by date
    - Implement GET /trips/{tripId}/measurements: query by PK with SK begins_with MEAS#
    - Validate API key authentication
    - Return structured JSON responses
    - _Requirements: 11.1, 11.2, 11.3_

- [x] 13. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 14. History views
  - [x] 14.1 Implement HistoryList component
    - Create `src/components/HistoryList.tsx`
    - Fetch completed trips from backend API (with fallback to local cache)
    - Display list of trips with date, train line name, and carrier
    - Navigate to trip detail view on selection
    - _Requirements: 11.1, 11.2, 11.3_

  - [x] 14.2 Implement HistoryMap component
    - Create `src/components/HistoryMap.tsx`
    - Fetch measurements for selected trip from backend API
    - Render all measurements as color-coded markers on Leaflet map
    - Reuse tooltip and detail panel from SignalMap component
    - Support zoom and pan interactions
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

- [x] 15. Branding and styling
  - [x] 15.1 Implement application layout and branding
    - Create `src/components/AppHeader.tsx` with "TrackSignal" brand name
    - Add logo featuring Melbourne train with mobile tower and signal iconography
    - Apply consistent color theme across all components
    - Implement responsive layout for mobile screen sizes
    - Style all components with modern, visually appealing design
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [x] 16. Integration wiring and app shell
  - [x] 16.1 Wire all components together in App root
    - Create React context providers for Trip state, Connectivity state, and Measurements
    - Set up React Router for navigation: Home (Dashboard + Map), History, Settings (Preferences)
    - Wire TripController to Dashboard and SignalMap
    - Wire SyncService to ConnectivityService
    - Wire PreferencesPanel to TripController
    - Ensure all components communicate through shared state/context
    - _Requirements: 4.1, 6.6, 7.4, 8.2_

  - [ ]* 16.2 Write integration tests
    - Test offline capture: simulate offline, capture measurements, verify stored in IndexedDB
    - Test batch upload flow: create unsynced measurements, restore connectivity, verify API receives batch
    - Test Service Worker caching: go offline, launch app, verify shell loads
    - _Requirements: 8.1, 8.5, 9.1, 13.3_

- [x] 17. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The design uses TypeScript throughout — all implementation tasks use TypeScript
- fast-check is used for property-based testing with minimum 100 iterations per property
- fake-indexeddb should be used for testing IndexedDB operations in Node.js environment
