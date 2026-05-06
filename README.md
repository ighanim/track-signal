# 🚆📶 TrackSignal

**Track and visualize mobile signal quality along Australian train lines.**

TrackSignal is a Progressive Web App that captures upload speed, download speed, latency, and signal strength during your commute — then maps it all with color-coded markers so you can see exactly where your connection drops.

![PWA](https://img.shields.io/badge/PWA-installable-blue) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue) ![AWS](https://img.shields.io/badge/AWS-CDK-orange) ![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Real-time signal capture** — Measures download/upload speed, latency, and signal strength every 10 seconds during a trip
- **Interactive map** — Color-coded markers (red → yellow → green) show signal quality along your route
- **Offline-first** — Works in tunnels and dead zones; data is cached locally and batch-uploaded when connectivity returns
- **Dedicated speed test server** — Actual throughput measurement via Lambda endpoint (not browser API estimates)
- **Installable PWA** — Add to home screen on iOS/Android for native-like experience
- **Australian train lines** — Pre-loaded with routes for VIC, NSW, QLD, SA, and WA

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite |
| Maps | Leaflet + react-leaflet |
| Local Storage | IndexedDB via Dexie.js |
| Hosting | S3 + CloudFront |
| API | API Gateway + Lambda (Node.js 20) |
| Database | DynamoDB (single-table design) |
| Infrastructure | AWS CDK v2 |
| Testing | Vitest + fast-check (property-based) |

## Architecture

```
┌─────────────────────────────────────────┐
│  Client (PWA)                           │
│  ┌──────────┐ ┌──────────┐ ┌────────┐  │
│  │Dashboard │ │Signal Map│ │Settings│  │
│  └────┬─────┘ └────┬─────┘ └────────┘  │
│       │             │                    │
│  ┌────┴─────────────┴──────────────┐    │
│  │  TripController + MeasurementSvc│    │
│  └────┬────────────────────────────┘    │
│       │                                  │
│  ┌────┴────┐  ┌──────────┐              │
│  │IndexedDB│  │SyncService│             │
│  └─────────┘  └─────┬────┘              │
└──────────────────────┼──────────────────┘
                       │ HTTPS
┌──────────────────────┼──────────────────┐
│  AWS Backend         │                   │
│  ┌───────────────────┴────────────────┐  │
│  │  API Gateway (REST + API Key)      │  │
│  └──┬──────────┬──────────────┬───────┘  │
│     │          │              │           │
│  ┌──┴───┐  ┌──┴───┐  ┌──────┴──────┐   │
│  │Ingest│  │Query │  │Speed Test   │   │
│  │Lambda│  │Lambda│  │Lambda       │   │
│  └──┬───┘  └──┬───┘  └─────────────┘   │
│     │          │                         │
│  ┌──┴──────────┴──┐                     │
│  │   DynamoDB     │                     │
│  └────────────────┘                     │
└──────────────────────────────────────────┘
```

## Getting Started

### Prerequisites

- Node.js 20+
- AWS CLI configured with credentials
- AWS CDK bootstrapped (`cdk bootstrap`)

### Local Development

```bash
# Install dependencies
npm install

# Run dev server
npm run dev

# Run tests
npm test

# Build for production
npm run build
```

### Deploy to AWS

```bash
# Install infra dependencies
cd infra && npm install

# Build frontend first
cd .. && npm run build

# Deploy everything (DynamoDB, API Gateway, Lambda, S3, CloudFront)
cd infra && npx cdk deploy
```

## How It Works

1. **Select your route** — Pick your state, train line, and carrier in Settings
2. **Start a trip** — Hit the Start button; grant location permission when prompted
3. **Ride the train** — The app captures a measurement every 10 seconds automatically
4. **View results** — Watch the map fill with color-coded markers showing signal quality
5. **Go offline** — Data is stored locally; uploads automatically when you're back online

## Signal Score

The aggregate score (0–100) is computed from:

| Metric | Weight | Scale |
|--------|--------|-------|
| Download Speed | 30% | 0–100 Mbps |
| Latency | 25% | 0–500 ms (inverted) |
| Signal Strength | 25% | -120 to -50 dBm |
| Upload Speed | 20% | 0–50 Mbps |

## Project Structure

```
├── src/
│   ├── components/     # React UI components
│   ├── context/        # React context providers
│   ├── hooks/          # Custom React hooks
│   ├── models/         # TypeScript interfaces
│   └── services/       # Business logic (cache, sync, measurement)
├── infra/
│   ├── lib/            # CDK stack definition
│   ├── lambda/
│   │   ├── ingest/     # Batch measurement write handler
│   │   ├── query/      # Trip/measurement retrieval handler
│   │   └── speedtest/  # Dedicated speed test endpoint
│   └── bin/            # CDK app entry point
└── dist/               # Production build output
```

## License

MIT
