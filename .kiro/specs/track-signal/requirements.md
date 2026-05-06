# Requirements Document

## Introduction

TrackSignal is a Progressive Web App (PWA) that enables users to track and visualize mobile signal quality along Australian train lines. Users select their state, train line, and mobile carrier, then record signal measurements during their journey. The app captures upload speed, download speed, latency, and signal strength at regular intervals, computes an aggregate quality score, and displays results on a color-coded interactive map. The app is designed for resilience in low-connectivity environments, caching data locally and batch-uploading when network connectivity returns. Historical trips are stored in DynamoDB and accessible through an interactive history view.

## Glossary

- **TrackSignal_App**: The Progressive Web App that runs in the user's browser and provides all client-side functionality including measurement capture, local storage, and UI rendering
- **Dashboard**: The real-time display panel showing current upload speed, download speed, latency, and signal strength during an active trip
- **Trip**: A recording session initiated by the user that captures a sequence of signal measurements along a train line
- **Signal_Measurement**: A single data point captured during a trip containing time, location coordinates, upload speed, download speed, latency, signal strength, and aggregate score
- **Aggregate_Score**: A computed quality score from 0 to 100 that combines upload speed, download speed, latency, and signal strength into a single metric
- **Blind_Spot**: A geographic area along a train line where no mobile network signal is available
- **Local_Cache**: The client-side storage mechanism (IndexedDB or similar) that persists signal measurements when network connectivity is unavailable
- **Backend_API**: The AWS API Gateway endpoint secured with an API key that receives signal measurement data
- **Signal_Map**: An interactive map component that displays the train line with color-coded markers representing signal quality at each measurement point
- **Carrier**: An Australian mobile network provider (e.g., Telstra, Optus, Vodafone, TPG)
- **Train_Line**: A specific rail route within an Australian state's public transport network
- **Preferences**: The user's saved selections for state, train line, and carrier

## Requirements

### Requirement 1: State and Train Line Selection

**User Story:** As a commuter, I want to select my Australian state and train line, so that I can track signal quality on my specific route.

#### Acceptance Criteria

1. THE TrackSignal_App SHALL display a list of Australian states for the user to select
2. WHEN a state is selected, THE TrackSignal_App SHALL load and display the available Train_Lines for that state
3. WHEN a Train_Line is selected, THE TrackSignal_App SHALL store the selection as part of the user's Preferences
4. IF no Train_Lines are available for a selected state, THEN THE TrackSignal_App SHALL display a message indicating no train lines are available

### Requirement 2: Carrier Selection

**User Story:** As a commuter, I want to select my mobile carrier, so that signal measurements are associated with the correct network provider.

#### Acceptance Criteria

1. THE TrackSignal_App SHALL display a list of Australian mobile Carriers for the user to select
2. WHEN a Carrier is selected, THE TrackSignal_App SHALL store the selection as part of the user's Preferences
3. THE TrackSignal_App SHALL include at minimum Telstra, Optus, Vodafone, and TPG in the Carrier list

### Requirement 3: Preference Persistence

**User Story:** As a returning user, I want my previous selections remembered, so that I do not have to reconfigure the app each time I use it.

#### Acceptance Criteria

1. WHEN the user sets Preferences, THE TrackSignal_App SHALL persist the Preferences to local storage
2. WHEN the TrackSignal_App is loaded, THE TrackSignal_App SHALL restore previously saved Preferences
3. WHEN Preferences are restored, THE TrackSignal_App SHALL pre-populate the state, Train_Line, and Carrier selection fields with the saved values

### Requirement 4: Trip Initiation and Termination

**User Story:** As a commuter, I want to start and stop a trip recording, so that I can capture signal data for my journey.

#### Acceptance Criteria

1. WHEN the user clicks "Start Trip", THE TrackSignal_App SHALL begin capturing Signal_Measurements at regular intervals
2. WHILE a Trip is active, THE TrackSignal_App SHALL display a "Stop Trip" control
3. WHEN the user clicks "Stop Trip", THE TrackSignal_App SHALL end the current Trip and stop capturing Signal_Measurements
4. WHEN a Trip is started, THE TrackSignal_App SHALL record the selected state, Train_Line, and Carrier as Trip metadata
5. IF location permissions are not granted, THEN THE TrackSignal_App SHALL prompt the user to enable location access before starting a Trip

### Requirement 5: Signal Measurement Capture

**User Story:** As a commuter, I want the app to automatically capture signal data during my trip, so that I have a complete record of network quality along my route.

#### Acceptance Criteria

1. WHILE a Trip is active, THE TrackSignal_App SHALL capture a Signal_Measurement containing: timestamp, GPS coordinates, upload speed, download speed, latency, signal strength, and Aggregate_Score
2. THE TrackSignal_App SHALL compute the Aggregate_Score as a value from 0 to 100 based on upload speed, download speed, latency, and signal strength
3. WHILE a Trip is active, THE TrackSignal_App SHALL store each Signal_Measurement in the Local_Cache immediately upon capture
4. WHEN GPS coordinates are unavailable for a Signal_Measurement, THE TrackSignal_App SHALL record the measurement with a null location and a flag indicating location unavailability

### Requirement 6: Real-Time Dashboard

**User Story:** As a commuter, I want to see my current signal metrics in real time, so that I know the quality of my connection during the trip.

#### Acceptance Criteria

1. WHILE a Trip is active, THE Dashboard SHALL display the most recent upload speed value
2. WHILE a Trip is active, THE Dashboard SHALL display the most recent download speed value
3. WHILE a Trip is active, THE Dashboard SHALL display the most recent latency value
4. WHILE a Trip is active, THE Dashboard SHALL display the most recent signal strength value
5. WHILE a Trip is active, THE Dashboard SHALL display the current Aggregate_Score
6. WHEN a new Signal_Measurement is captured, THE Dashboard SHALL update all displayed values within 1 second

### Requirement 7: Live Signal Map

**User Story:** As a commuter, I want to see a map of my train line with color-coded signal quality, so that I can visualize coverage along my route.

#### Acceptance Criteria

1. WHILE a Trip is active, THE Signal_Map SHALL display the selected Train_Line route
2. WHILE a Trip is active, THE Signal_Map SHALL render each Signal_Measurement as a color-coded marker based on the Aggregate_Score
3. THE Signal_Map SHALL use a color gradient from red (score 0) through yellow (score 50) to green (score 100) for signal quality visualization
4. WHEN a new Signal_Measurement is captured, THE Signal_Map SHALL add the corresponding marker to the map

### Requirement 8: Offline Resilience

**User Story:** As a commuter, I want the app to continue working when I lose signal, so that I do not lose data in tunnels or dead zones.

#### Acceptance Criteria

1. WHILE network connectivity is unavailable, THE TrackSignal_App SHALL continue capturing Signal_Measurements and storing them in the Local_Cache
2. WHILE network connectivity is unavailable, THE TrackSignal_App SHALL continue displaying the Dashboard and Signal_Map using cached data
3. WHEN network connectivity is lost during a Trip, THE TrackSignal_App SHALL display a visual indicator showing offline status
4. WHEN a Signal_Measurement captures zero signal strength, THE TrackSignal_App SHALL record the measurement as a Blind_Spot
5. THE TrackSignal_App SHALL tolerate extended periods of no network connectivity without data loss or application failure

### Requirement 9: Batch Upload

**User Story:** As a commuter, I want my signal data uploaded automatically when connectivity returns, so that my trip data is saved to the cloud without manual intervention.

#### Acceptance Criteria

1. WHEN network connectivity is restored after an offline period, THE TrackSignal_App SHALL batch-upload all pending Signal_Measurements from the Local_Cache to the Backend_API
2. WHEN a batch upload succeeds, THE TrackSignal_App SHALL mark the uploaded Signal_Measurements as synced in the Local_Cache
3. IF a batch upload fails, THEN THE TrackSignal_App SHALL retain the Signal_Measurements in the Local_Cache and retry on the next connectivity restoration
4. THE TrackSignal_App SHALL upload Signal_Measurements in chronological order

### Requirement 10: Backend Data Storage

**User Story:** As a user, I want my trip data stored securely in the cloud, so that I can access my history from any session.

#### Acceptance Criteria

1. WHEN the Backend_API receives Signal_Measurements, THE Backend_API SHALL store each measurement in DynamoDB with the associated Trip metadata
2. THE Backend_API SHALL authenticate requests using an API key
3. IF a request to the Backend_API is missing a valid API key, THEN THE Backend_API SHALL reject the request with a 401 Unauthorized response
4. THE Backend_API SHALL accept batch payloads containing multiple Signal_Measurements in a single request

### Requirement 11: Trip History List

**User Story:** As a user, I want to see a list of all my past trips, so that I can review signal quality from previous journeys.

#### Acceptance Criteria

1. THE TrackSignal_App SHALL display a history section listing all completed Trips
2. THE TrackSignal_App SHALL display each Trip in the history with the date, Train_Line name, and Carrier
3. WHEN the user selects a Trip from the history list, THE TrackSignal_App SHALL display the Trip details with an interactive Signal_Map

### Requirement 12: Interactive History Map

**User Story:** As a user, I want to explore my past trip data on an interactive map, so that I can identify signal quality patterns along my route.

#### Acceptance Criteria

1. WHEN a historical Trip is viewed, THE Signal_Map SHALL display all Signal_Measurements for that Trip as color-coded markers on the Train_Line route
2. WHEN the user hovers over a Signal_Measurement marker on the Signal_Map, THE Signal_Map SHALL display a tooltip showing: time, location coordinates, download speed, upload speed, latency, signal strength, and Aggregate_Score
3. WHEN the user clicks a Signal_Measurement marker on the Signal_Map, THE Signal_Map SHALL display a persistent detail panel with the full measurement data
4. THE Signal_Map SHALL support zoom and pan interactions

### Requirement 13: Progressive Web App Capabilities

**User Story:** As a commuter, I want to install the app on my phone and use it like a native app, so that I have quick access and offline support.

#### Acceptance Criteria

1. THE TrackSignal_App SHALL serve a valid Web App Manifest enabling installation on mobile devices
2. THE TrackSignal_App SHALL register a Service Worker that caches application assets for offline use
3. WHEN the TrackSignal_App is launched without network connectivity, THE TrackSignal_App SHALL load the application shell from the Service Worker cache
4. THE TrackSignal_App SHALL function as a standalone application when installed on a mobile device

### Requirement 14: Branding and Visual Identity

**User Story:** As a user, I want a visually appealing and branded experience, so that the app feels professional and trustworthy.

#### Acceptance Criteria

1. THE TrackSignal_App SHALL display the "TrackSignal" brand name in the application header
2. THE TrackSignal_App SHALL display a logo featuring a Melbourne train with a mobile tower and signal iconography
3. THE TrackSignal_App SHALL use a modern, visually appealing design with consistent color theming
4. THE TrackSignal_App SHALL be responsive and render correctly on mobile screen sizes

### Requirement 15: Signal Measurement Parsing and Serialization

**User Story:** As a developer, I want signal measurements serialized to a consistent format, so that data integrity is maintained between client and server.

#### Acceptance Criteria

1. THE TrackSignal_App SHALL serialize each Signal_Measurement to JSON format for storage and transmission
2. WHEN the Backend_API receives a JSON payload, THE Backend_API SHALL parse the Signal_Measurement data into a structured record
3. THE TrackSignal_App SHALL format Signal_Measurement objects into valid JSON strings using a defined schema
4. FOR ALL valid Signal_Measurement objects, parsing a serialized measurement then re-serializing SHALL produce an equivalent JSON output (round-trip property)
