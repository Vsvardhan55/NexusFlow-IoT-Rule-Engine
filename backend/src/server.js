import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { connectDatabase, closeDatabase, getDatabase } from './config/database.js'
import telemetryRoutes from './routes/telemetry.routes.js'
import ruleRoutes from './routes/rule.routes.js'
import alertRoutes from './routes/alert.routes.js'
import workflowRoutes from './routes/workflow.routes.js'
import authRoutes from './routes/auth.routes.js'
import { requireAuth } from './middleware/auth.middleware.js'
import { assertAuthConfiguration, verifyToken } from './services/auth.js'
import { startTelemetryPipeline } from './services/telemetryPipeline.js'
import { createRateLimiter } from './middleware/rateLimit.middleware.js'
import { createRequestMonitor } from './services/requestMonitor.js'
import { checkReadiness } from './services/healthCheck.js'

const app = express()
const requestMonitor = createRequestMonitor({
  maxRoutes: Number(process.env.REQUEST_METRICS_MAX_ROUTES) || 50,
  slowRequestMs: Number(process.env.SLOW_REQUEST_THRESHOLD_MS) || 1000,
  maxLatencySamples: Number(process.env.REQUEST_METRICS_MAX_LATENCY_SAMPLES) || 500,
})
const httpServer = createServer(app)
const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((value) => value.trim())
const io = new Server(httpServer, { cors: { origin: origins, methods: ['GET', 'POST', 'PATCH', 'DELETE'] } })
app.disable('x-powered-by')
app.use(requestMonitor.middleware)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site')
  next()
})
app.use(cors({ origin: origins }))
app.use(express.json({ limit: '1mb' }))

// Bounded per-IP guards. Auth endpoints use a stricter independent budget.
const apiRateLimit = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
  max: Number(process.env.RATE_LIMIT_MAX) || 300,
  maxKeys: Number(process.env.RATE_LIMIT_MAX_KEYS) || 10_000,
})
const authRateLimit = createRateLimiter({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60_000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  maxKeys: Number(process.env.RATE_LIMIT_MAX_KEYS) || 10_000,
})
app.use(apiRateLimit)

app.get('/api/ops/metrics', requireAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({ success: true, data: requestMonitor.getSnapshot() })
})

// Liveness answers whether this process is running; it does not depend on MongoDB.
app.get('/api/health/live', (_req, res) => {
  res.json({ success: true, status: 'live', uptimeSeconds: Math.floor(process.uptime()), timestamp: new Date().toISOString() })
})

// Readiness checks the database with a timeout so probes cannot hang indefinitely.
app.get('/api/health/ready', async (_req, res) => {
  const readiness = await checkReadiness({
    pingDatabase: () => getDatabase().command({ ping: 1 }),
    timeoutMs: Number(process.env.HEALTH_CHECK_TIMEOUT_MS) || 1500,
  })
  res.setHeader('Cache-Control', 'no-store')
  res.status(readiness.ready ? 200 : 503).json({ success: readiness.ready, service: 'NexusFlow API', ...readiness })
})

// Backward-compatible health endpoint; now uses the same bounded readiness check.
app.get('/api/health', async (_req, res) => {
  const readiness = await checkReadiness({
    pingDatabase: () => getDatabase().command({ ping: 1 }),
    timeoutMs: Number(process.env.HEALTH_CHECK_TIMEOUT_MS) || 1500,
  })
  res.status(readiness.ready ? 200 : 503).json({ success: readiness.ready, service: 'NexusFlow API', ...readiness })
})
app.use('/api/auth', authRateLimit, authRoutes)
// Sensor ingestion remains available for device publishers; dashboard reads require a session.
app.use('/api/telemetry', (req, res, next) => req.method === 'POST' ? next() : requireAuth(req, res, next), telemetryRoutes)
app.use('/api/rules', requireAuth, ruleRoutes)
app.use('/api/alerts', requireAuth, alertRoutes)
app.use('/api/workflows', requireAuth, workflowRoutes)
app.use((_req, res) => res.status(404).json({ success: false, message: 'Route not found.' }))
app.use((error, req, res, _next) => {
  console.error(`[${req.requestId || 'no-request-id'}]`, error)
  res.status(500).json({ success: false, requestId: req.requestId, message: process.env.NODE_ENV === 'production' ? 'Internal server error.' : error.message })
})
io.use((socket, next) => { try { socket.user = verifyToken(socket.handshake.auth?.token); next() } catch { next(new Error('Unauthorized socket connection.')) } })
io.on('connection', (socket) => { console.log(`Authenticated socket connected: ${socket.id}`); socket.on('disconnect', () => console.log(`Socket disconnected: ${socket.id}`)) })
const stopPipeline = startTelemetryPipeline(io)
const port = Number(process.env.PORT) || 5000
try { assertAuthConfiguration(); await connectDatabase(); httpServer.listen(port, () => { console.log(`NexusFlow API listening on http://localhost:${port}`); console.log(`Authentication routes: http://localhost:${port}/api/auth/health`) }) }
catch (error) { console.error('Failed to start NexusFlow backend:', error.message); process.exit(1) }
let shuttingDown = false
async function shutdown() {
  if (shuttingDown) return; shuttingDown = true
  console.log('Shutting down NexusFlow backend...'); stopPipeline(); io.close()
  await new Promise((resolve) => httpServer.close(resolve))
  await closeDatabase(); process.exit(0)
}
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown)
