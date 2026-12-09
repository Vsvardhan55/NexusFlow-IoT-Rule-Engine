# NexusFlow – Visual IoT Telemetry & Rule Engine

A visual IoT telemetry and rule engine built using the MERN stack, React Flow, Node.js, RxJS, MongoDB Time-Series, and WebSockets. NexusFlow enables users to design visual workflows, process real-time sensor telemetry, and trigger automated alerts based on configurable rules.

## Project Overview

NexusFlow is designed to simplify IoT data processing through a visual workflow editor. Users can connect sensor data sources, processing nodes, and alert nodes to create workflows that process incoming telemetry.

The backend stores telemetry in MongoDB Time-Series collections and uses RxJS streams to process incoming readings and execute configured workflows.

## Key Features

### 1. Visual Workflow Editor
- Interactive workflow canvas powered by React Flow.
- Drag-and-connect workflow nodes.
- Custom Sensor, Moving Average Filter, and Alert nodes.
- Save and load workflows through backend APIs.
- Workflow graph serialization into JSON.

### 2. IoT Telemetry Management
- REST API for receiving sensor telemetry.
- MongoDB Time-Series storage.
- Device and metric-based telemetry organization.
- API for retrieving recent telemetry readings.

### 3. RxJS Workflow Execution Engine
- Parses and validates saved workflow graphs.
- Detects invalid connections and circular dependencies.
- Determines workflow execution order.
- Processes telemetry using RxJS streams.
- Calculates moving averages.
- Evaluates configurable alert conditions.

### 4. Real-Time Communication
- Socket.IO integration.
- RxJS-based telemetry batching.
- WebSocket broadcasting of telemetry batches.

### 5. Analytics and Device Management
- Device management interface.
- Analytics dashboard for telemetry information.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, React Flow |
| Backend | Node.js, Express.js |
| Database | MongoDB Time-Series |
| Stream Processing | RxJS |
| Real-Time Communication | Socket.IO, WebSockets |
| API Communication | REST API, Axios |
| Development Tools | Git, npm, VS Code |

## System Architecture

```text
IoT Sensors
    |
    v
Telemetry REST API
    |
    v
Node.js / Express Backend
    |
    +----------------------+
    |                      |
    v                      v
MongoDB Time-Series    RxJS Telemetry Stream
                           |
                           v
                    Workflow Runtime
                           |
                  +--------+--------+
                  |        |        |
                  v        v        v
                Sensor   Filter   Alert
                           |
                           v
                    Alert Evaluation
                           |
                           v
                    Socket.IO Events
                           |
                           v
                    React Frontend
```

## Workflow Execution

A typical workflow follows this structure:

```text
Sensor Node
    |
    v
Moving Average Filter
    |
    v
Alert Node
```

1. Sensor telemetry is received through the backend API.
2. Telemetry is stored in MongoDB Time-Series.
3. Incoming readings are published to an RxJS stream.
4. The workflow runtime filters readings by device and metric.
5. The Moving Average Filter calculates the configured average.
6. The Alert node evaluates the configured condition and threshold.
7. Triggered alerts are logged by the backend.

**Current implementation note:** The runtime currently supports a single sensor source followed by filter nodes and an alert node. More advanced branching and multi-source execution are future enhancements.

## API Endpoints

Base URL: `http://localhost:5000`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check backend health |
| POST | `/api/telemetry` | Insert telemetry readings |
| GET | `/api/telemetry/latest` | Retrieve recent telemetry |
| POST | `/api/workflows` | Save a workflow |
| GET | `/api/workflows/:workflowId` | Retrieve a saved workflow |
| POST | `/api/workflows/:workflowId/start` | Start workflow execution |
| POST | `/api/workflows/:workflowId/stop` | Stop workflow execution |
| GET | `/api/workflows/status/running` | Get running workflows |

## Performance Benchmark

A concurrent HTTP benchmark was performed against the telemetry ingestion API.

| Parameter | Configuration |
|---|---|
| Total readings per run | 2,000 |
| Batch size | 500 |
| Concurrent requests | 2 |
| Benchmark runs | 4 |

**Observed results:**

- Lowest measured throughput: approximately 5,932 readings/second.
- Highest measured throughput: approximately 10,873 readings/second.
- Average across four runs: approximately 8,903 readings/second.
- Failed batches: 0 in the reported runs.

These results represent short-run application-level HTTP ingestion tests with MongoDB insert acknowledgements. They do not establish sustained throughput under prolonged production workloads.

## Installation and Setup

### Prerequisites

- Node.js 20 or later
- npm
- MongoDB Atlas account or local MongoDB instance
- Git

### 1. Clone the repository

```bash
git clone <git clone https://github.com/Vsvardhan55/NexusFlow-IoT-Rule-Engine.git>
cd NexusFlow-IoT-Rule-Engine
```

### 2. Configure the backend

```bash
cd backend
npm install
```

Create a `.env` file inside the backend directory:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
DB_NAME=nexusflow
FRONTEND_URL=http://localhost:5173
```

Use your own MongoDB connection string. Never commit `.env` or expose database credentials.

### 3. Start the backend

```bash
npm run dev
```

Backend runs at:

`http://localhost:5000`

### 4. Configure and start the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at the local Vite URL, normally:

`http://localhost:5173`

## Running the Telemetry Benchmark

With the backend running, open another terminal:

```bash
cd backend
node scripts/benchmark-telemetry.js
```

The benchmark sends concurrent batches of telemetry readings to the ingestion API and reports insertion count, duration, and throughput.

## Current Project Status

### Implemented
- React Flow visual workflow editor.
- Custom Sensor, Filter, and Alert nodes.
- Workflow save and load APIs.
- MongoDB Time-Series telemetry storage.
- RxJS telemetry processing.
- Workflow graph validation and compilation.
- Basic workflow execution and alert evaluation.
- Socket.IO telemetry batching and broadcasting.
- Analytics and device interfaces.
- Telemetry ingestion benchmark.

### Planned Enhancements
- Multiple sensor sources in one executing workflow.
- Branching workflow execution.
- Additional mathematical and processing nodes.
- Improved runtime error handling.
- Frontend workflow execution status and alert visualization.
- Extended performance and load testing.

## Security Notes

- Keep MongoDB credentials in environment variables.
- Do not commit `.env` files.
- Validate incoming API payloads.
- Use appropriate access controls before production deployment.

## Author

Developed as part of the IoT internship project.

## License

This project is currently developed for internship and educational purposes.