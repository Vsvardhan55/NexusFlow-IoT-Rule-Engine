import { randomUUID } from 'node:crypto'

const DEFAULT_MAX_ROUTES = 50
const DEFAULT_SLOW_REQUEST_MS = 1000
const DEFAULT_MAX_LATENCY_SAMPLES = 500

function percentile(values, fraction) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return Number(sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)].toFixed(2))
}

function createCounter() {
  return { count: 0, totalDurationMs: 0, slowCount: 0, status2xx: 0, status3xx: 0, status4xx: 0, status5xx: 0 }
}

function getRouteLabel(req) {
  const routePath = req.route?.path
  if (typeof routePath === 'string') return `${req.baseUrl || ''}${routePath}` || '/'
  if (Array.isArray(routePath)) return `${req.baseUrl || ''}${routePath[0]}` || '/'
  return 'unmatched'
}

/** Creates process-local request diagnostics and a correlation-ID middleware. */
export function createRequestMonitor({ now = () => performance.now(), idFactory = randomUUID, maxRoutes = DEFAULT_MAX_ROUTES, slowRequestMs = DEFAULT_SLOW_REQUEST_MS, maxLatencySamples = DEFAULT_MAX_LATENCY_SAMPLES } = {}) {
  if (!Number.isInteger(maxRoutes) || maxRoutes < 1) throw new TypeError('maxRoutes must be a positive integer')
  if (!Number.isFinite(slowRequestMs) || slowRequestMs < 0) throw new TypeError('slowRequestMs must be a non-negative number')
  if (!Number.isInteger(maxLatencySamples) || maxLatencySamples < 1) throw new TypeError('maxLatencySamples must be a positive integer')

  const startedAt = new Date().toISOString()
  const routes = new Map()
  const latencySamples = []
  const totals = { requests: 0, status2xx: 0, status3xx: 0, status4xx: 0, status5xx: 0, slowRequests: 0, totalDurationMs: 0, maxDurationMs: 0, lastRequestAt: null }

  function middleware(req, res, next) {
    const requestId = idFactory()
    const started = now()
    req.requestId = requestId
    res.setHeader('X-Request-Id', requestId)
    res.once('finish', () => {
      const durationMs = Math.max(0, now() - started)
      const status = Number(res.statusCode) || 0
      const statusKey = `status${Math.floor(status / 100)}xx`
      const route = getRouteLabel(req)
      let counter = routes.get(route)
      if (!counter) {
        if (routes.size >= maxRoutes) {
          counter = routes.get('__other__')
          if (!counter) {
            // Replace one route bucket to keep the map within the configured cap.
            routes.delete(routes.keys().next().value)
            counter = createCounter()
            routes.set('__other__', counter)
          }
        } else {
          counter = createCounter()
          routes.set(route, counter)
        }
      }
      counter.count += 1
      counter.totalDurationMs += durationMs
      if (counter[statusKey] !== undefined) counter[statusKey] += 1
      if (durationMs >= slowRequestMs) counter.slowCount += 1

      totals.requests += 1
      totals.totalDurationMs += durationMs
      totals.maxDurationMs = Math.max(totals.maxDurationMs, durationMs)
      totals.lastRequestAt = new Date().toISOString()
      latencySamples.push(durationMs)
      if (latencySamples.length > maxLatencySamples) latencySamples.shift()
      if (totals[statusKey] !== undefined) totals[statusKey] += 1
      if (durationMs >= slowRequestMs) totals.slowRequests += 1
    })
    next()
  }

  function getSnapshot() {
    const routeStats = [...routes.entries()].map(([route, value]) => ({
      route,
      ...value,
      averageDurationMs: value.count ? Number((value.totalDurationMs / value.count).toFixed(2)) : 0,
    }))
    return {
      startedAt,
      capturedAt: new Date().toISOString(),
      totals: {
        ...totals,
        averageDurationMs: totals.requests ? Number((totals.totalDurationMs / totals.requests).toFixed(2)) : 0,
        p50DurationMs: percentile(latencySamples, 0.50),
        p95DurationMs: percentile(latencySamples, 0.95),
        latencySampleCount: latencySamples.length,
        latencySampleLimit: maxLatencySamples,
      },
      routes: routeStats,
    }
  }

  return { middleware, getSnapshot }
}
