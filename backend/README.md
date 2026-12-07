# NexusFlow Backend — Improved

Node.js + Express 5 + MongoDB Time-Series + RxJS + Socket.IO backend for the NexusFlow IoT telemetry and rule engine.

## Requirements
- Node.js 20+
- MongoDB 5.0+ (time-series collection support)

## Install and run
```bash
cd backend
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
# Set MONGODB_URI in .env
npm run dev
```

## API
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | API and database health |
| GET | `/api/ops/metrics` | Authenticated process-local HTTP request diagnostics |
| POST | `/api/telemetry` | Store one reading or a batch (max 1000) |
| GET | `/api/telemetry/latest?limit=20&deviceId=turbine-01` | Latest readings |
| GET | `/api/telemetry/stats` | Total readings and distinct devices |
| GET | `/api/telemetry/pipeline` | Pipeline counters and admission capacity |
| GET | `/api/rules` | List rules |
| POST | `/api/rules` | Create a rule |
| PATCH | `/api/rules/:id` | Update a rule |
| DELETE | `/api/rules/:id` | Delete a rule |
| GET | `/api/alerts?limit=50` | Recent triggered alerts |
| POST | `/api/workflows/compile` | Validate a React Flow graph and return a topologically ordered execution plan |
| GET | `/api/workflows` | List saved workflows |
| POST | `/api/workflows` | Compile and save a workflow draft |
| POST | `/api/workflows/:id/activate` | Activate a saved workflow for live telemetry |
| POST | `/api/workflows/:id/deactivate` | Stop live workflow processing |
| GET | `/api/workflows/:id/executions?limit=50` | Read persisted execution history

### Create a rule
```json
{
  "name": "Turbine high temperature",
  "description": "Notify when the turbine overheats",
  "enabled": true,
  "condition": { "metric": "temperature", "operator": ">", "value": 80, "deviceId": "turbine-01" },
  "action": { "type": "alert", "message": "Temperature exceeded 80 C" }
}
```
Allowed operators: `>`, `>=`, `<`, `<=`, `==`, `!=`. Currently supported action: `alert`.

### Send telemetry
```json
{ "deviceId": "turbine-01", "metric": "temperature", "value": 86.5, "unit": "C", "location": "Plant A" }
```

## Socket.IO events
- `telemetry:batch` — buffered telemetry updates (250 ms window)
- `alert:new` — a rule- or workflow-triggered in-app alert
- `workflow:execution` — node-by-node result for each matching reading processed by an active workflow

## Improvements included
- Modular rule and alert APIs; dynamic threshold evaluation (no `eval`).
- MongoDB Time-Series telemetry collection and supporting indexes.
- Input validation, bounded batch size, JSON body limit and configurable basic per-IP rate limiting.
- Security headers, explicit CORS origins and graceful shutdown.
- Health check that pings MongoDB; telemetry stats endpoint.
- Unit tests for rule validation and evaluation: `npm test`.

## Workflow compiler
Send the React Flow `name`, `nodes`, and `edges` to `/api/workflows/compile`. The compiler validates node types and connections, rejects cycles and invalid thresholds, then returns an ordered plan for sensor, moving-average, and alert operations. Saved workflows can be activated through the API. Active workflows execute against each matching incoming telemetry reading; execution records are persisted in `workflowExecutions`.


## Live workflow execution

1. In the Rule Builder, click **Compile**. The backend validates the React Flow graph, compiles it and saves a draft in MongoDB.
2. Click **Run workflow** to activate that saved workflow. The button deactivates it when clicked again.
3. Send telemetry to `POST /api/telemetry`. A reading is routed through each active workflow whose sensor node matches its `metric` and (when configured) `deviceId`.
4. Moving-average nodes keep a rolling sample window per workflow/node/device/metric. Alert nodes evaluate the configured numeric threshold.
5. Every matched reading creates a `workflowExecutions` document and emits `workflow:execution`. Triggered alert nodes also create `alerts` documents and emit `alert:new`.

Example activation flow:
```http
POST /api/workflows
Content-Type: application/json

{ "name": "Turbine Vibration Monitor", "nodes": [...], "edges": [...] }

POST /api/workflows/<returned-id>/activate
POST /api/telemetry
Content-Type: application/json

{ "deviceId": "sensor-01", "metric": "vibration", "value": 56.2, "unit": "mm/s" }
```

The sensor node's metric is taken from `data.metricName`, or inferred from the part of `data.subtitle` before `·`; the device ID is inferred from the part after `·`. Set `data.deviceId` explicitly to override inference. Threshold alerts are in-app only; configure a real notification provider before describing them as SMS or webhook delivery.

## Important limitations
Workflow alert nodes currently create persisted in-app alerts and Socket.IO events; they do not send real SMS or webhook messages. External SMS/webhook providers, authentication/authorization, distributed workers, Redis-based Socket.IO scaling, and production-grade rate limiting are not included. The in-memory RxJS stream is single-process. Benchmark throughput on your own hardware and database before claiming a writes/second figure.


## Live moving-average stream

Every accepted telemetry reading is also processed by an RxJS rolling moving-average stream. Samples are grouped independently by `deviceId` and `metric`; the default rolling window is 10 samples and can be changed with `MOVING_AVERAGE_WINDOW` in the backend environment. The server broadcasts each result over Socket.IO as `telemetry:average` with `deviceId`, `metric`, `average`, `sampleCount`, `windowSize`, `unit`, and timestamps. The first result for each group is emitted immediately using the samples available so far.

## Telemetry history and device inventory (20 Nov 2026)

Authenticated dashboard clients can discover devices and query stored telemetry:

- `GET /api/telemetry/devices` — returns device IDs, observed metrics, latest reading time, and reading counts.
- `GET /api/telemetry/history?deviceId=sensor-01&metric=vibration&from=2026-11-20T00:00:00Z&to=2026-11-21T00:00:00Z&limit=100` — returns newest-first readings. `deviceId`, `metric`, `from`, and `to` are optional; `limit` is bounded to 1–500.

## Persistent workflow execution monitoring (21 Nov 2026)

- `GET /api/workflows/executions/recent?limit=50` — returns the newest workflow execution records across workflows (limit bounded to 1–200).
- `GET /api/workflows/executions/summary` — returns total execution and triggered execution counts.

Both endpoints require an authenticated session. The dashboard hydrates recent execution history from MongoDB on login and continues to append live Socket.IO execution events.

### Telemetry pipeline diagnostics

`GET /api/telemetry/pipeline` (authenticated) returns process-local counters for readings received, queued, currently processing, completed, and failed. It also includes the last processing timestamp and most recent error message. The RxJS DB-backed evaluation concurrency is controlled by `TELEMETRY_PROCESSING_CONCURRENCY` (default `8`, maximum `32`). These counters reset when the backend process restarts and are intended for live diagnostics, not durable reporting.


## HTTP request diagnostics (02 Dec 2026)

- Every API request receives a generated `X-Request-Id` response header for log correlation.
- Server-side errors include the same request ID in the JSON response and server log.
- Authenticated operators can inspect `GET /api/ops/metrics` for request totals, status classes, average latency, slow-request counts, and bounded per-route counters.
- Configure `REQUEST_METRICS_MAX_ROUTES` and `SLOW_REQUEST_THRESHOLD_MS` in `.env`. Metrics are in-memory and reset on restart; they are diagnostic counters, not a durable monitoring system. The endpoint requires a valid bearer token and sends `Cache-Control: no-store`.


### Request latency distribution (03 Dec 2026)

The authenticated `GET /api/ops/metrics` response now includes `maxDurationMs`, `lastRequestAt`, and recent-window `p50DurationMs` / `p95DurationMs` latency percentiles. The sample window is bounded by `REQUEST_METRICS_MAX_LATENCY_SAMPLES` (default 500) so request diagnostics do not grow without limit. Percentiles describe only the most recent retained samples; request totals and average duration remain process-lifetime counters until restart. The Settings page displays the diagnostics snapshot and bounded per-route breakdown.

### Health probes and dependency readiness (04 Dec 2026)

- `GET /api/health/live` is a liveness probe. It reports that the Node.js process is responding and deliberately does not depend on MongoDB.
- `GET /api/health/ready` is a readiness probe. It pings MongoDB and returns HTTP `200` when ready or `503` when the database check fails or times out.
- `GET /api/health` remains available as a backward-compatible alias for the readiness check.
- `HEALTH_CHECK_TIMEOUT_MS` controls the MongoDB readiness timeout (default `1500` ms).
- Probe responses do not expose database connection strings or raw driver errors. Readiness is a point-in-time check, not a guarantee that later requests will succeed.


### Telemetry admission control (05 Dec 2026)

- Telemetry ingestion reserves capacity before writing a batch to MongoDB, so concurrent requests cannot exceed the configured outstanding-work budget while database writes are in progress.
- `TELEMETRY_MAX_OUTSTANDING` sets the process-local limit across queued, in-flight, and temporarily reserved readings (default `5000`).
- When a batch would exceed capacity, ingestion returns HTTP `503`, code `TELEMETRY_CAPACITY_EXCEEDED`, and `Retry-After: 1`; the caller should retry the same batch with backoff. Rejected readings are counted separately and are not stored by that request.
- `GET /api/telemetry/pipeline` includes current capacity, available slots, and cumulative rejected-reading count. The dashboard shows rejection and available-capacity indicators.
- Capacity is per backend process and is not a durable queue. For multi-instance deployments, use a shared broker/queue and distributed admission control.

## Telemetry processing retries (6 December 2026)

Transient errors during DB-backed telemetry evaluation are retried before a reading
is counted as failed. Configure `TELEMETRY_PROCESSING_RETRIES` (default `2`, range
`0`-`5`) and `TELEMETRY_RETRY_DELAY_MS` (default `250`, range `0`-`10000`).
The delay grows linearly by retry attempt. Retry attempts are exposed in the
pipeline metrics as `retried`; exhausted readings increment `failed` and retain
the existing bounded `lastError` diagnostic.

Retries re-run the processing function. Workflow actions and alert persistence
should therefore be made idempotent before enabling retries for side effects that
cannot safely run more than once. These retries are process-local and do not
provide durable replay after a process crash.


## Persistent telemetry failure diagnostics

Terminal telemetry processing failures are written to the MongoDB `telemetryFailures` collection after configured retries are exhausted. Authenticated dashboard clients can inspect recent records with `GET /api/telemetry/failures?limit=10` (limit 1–100). Failure records are diagnostic history only; they are not automatically replayed. If MongoDB is unavailable, persistence can fail and is logged/counted in process-local pipeline metrics.


### Telemetry failure resolution

- `GET /api/telemetry/failures?limit=25` lists recent persisted terminal failures (authenticated).
- `PATCH /api/telemetry/failures/:id/status` updates a record using `{ "status": "resolved", "note": "..." }` or reopens it with `{ "status": "unresolved" }`.
- Resolution notes are trimmed and limited to 500 characters. Invalid IDs/statuses return HTTP 400; missing records return HTTP 404.
- This workflow records investigation outcomes; it does not replay telemetry or rerun workflows.
