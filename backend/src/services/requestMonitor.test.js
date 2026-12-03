import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createRequestMonitor } from './requestMonitor.js'

test('adds a unique request ID header and records status and latency on finish', () => {
  let clock = 100
  const monitor = createRequestMonitor({ now: () => clock, idFactory: () => 'req-test-1', slowRequestMs: 50 })
  const req = { method: 'GET', baseUrl: '/api', route: { path: '/health' } }
  const res = new EventEmitter()
  res.statusCode = 200
  res.setHeader = (name, value) => { res[name] = value }
  monitor.middleware(req, res, () => {})
  assert.equal(req.requestId, 'req-test-1')
  assert.equal(res['X-Request-Id'], 'req-test-1')
  clock = 175
  res.emit('finish')
  const snapshot = monitor.getSnapshot()
  assert.equal(snapshot.totals.requests, 1)
  assert.equal(snapshot.totals.status2xx, 1)
  assert.equal(snapshot.totals.slowRequests, 1)
  assert.equal(snapshot.totals.averageDurationMs, 75)
  assert.equal(snapshot.routes[0].route, '/api/health')
})

test('aggregates status classes and bounds route cardinality', () => {
  let clock = 0
  const monitor = createRequestMonitor({ now: () => clock, idFactory: () => 'req', maxRoutes: 2, slowRequestMs: 100 })
  const send = (route, status) => {
    const req = { method: 'GET', baseUrl: '/api', route: { path: route } }
    const res = new EventEmitter()
    res.statusCode = status
    res.setHeader = () => {}
    monitor.middleware(req, res, () => {})
    clock += 10
    res.emit('finish')
  }
  send('/one', 200)
  send('/two', 404)
  send('/three', 500)
  const snapshot = monitor.getSnapshot()
  assert.equal(snapshot.totals.requests, 3)
  assert.equal(snapshot.totals.status2xx, 1)
  assert.equal(snapshot.totals.status4xx, 1)
  assert.equal(snapshot.totals.status5xx, 1)
  assert.equal(snapshot.routes.length, 2)
  assert.equal(snapshot.routes[1].route, '__other__')
})

test('rejects invalid monitor bounds', () => {
  assert.throws(() => createRequestMonitor({ maxRoutes: 0 }), /maxRoutes/)
  assert.throws(() => createRequestMonitor({ slowRequestMs: -1 }), /slowRequestMs/)
})


test('reports bounded recent latency percentiles and maximum duration', () => {
  let clock = 0
  let requestNumber = 0
  const monitor = createRequestMonitor({
    now: () => clock,
    idFactory: () => `req-${++requestNumber}`,
    maxLatencySamples: 3,
    slowRequestMs: 1000,
  })
  const send = (duration) => {
    const req = { method: 'GET', baseUrl: '/api', route: { path: '/health' } }
    const res = new EventEmitter()
    res.statusCode = 200
    res.setHeader = () => {}
    monitor.middleware(req, res, () => {})
    clock += duration
    res.emit('finish')
  }

  send(10)
  send(20)
  send(30)
  send(40)
  const { totals } = monitor.getSnapshot()
  assert.equal(totals.requests, 4)
  assert.equal(totals.maxDurationMs, 40)
  assert.equal(totals.p50DurationMs, 30)
  assert.equal(totals.p95DurationMs, 40)
  assert.equal(totals.latencySampleCount, 3)
  assert.equal(totals.latencySampleLimit, 3)
  assert.ok(totals.lastRequestAt)
})

test('rejects invalid latency sample limits', () => {
  assert.throws(() => createRequestMonitor({ maxLatencySamples: 0 }), /maxLatencySamples/)
  assert.throws(() => createRequestMonitor({ maxLatencySamples: 1.5 }), /maxLatencySamples/)
})
