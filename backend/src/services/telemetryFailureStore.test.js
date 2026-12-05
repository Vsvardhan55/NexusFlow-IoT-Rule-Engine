import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTelemetryFailureRecord } from './telemetryFailureStore.js'

test('failure record captures bounded diagnostic context', () => {
  const record = buildTelemetryFailureRecord(
    { metadata: { deviceId: 'sensor-1', metric: 'temperature' }, value: 23.5, timestamp: '2026-12-07T10:00:00Z' },
    Object.assign(new Error('database unavailable'), { name: 'MongoError' }), 3,
    new Date('2026-12-07T10:01:00Z'),
  )
  assert.equal(record.deviceId, 'sensor-1')
  assert.equal(record.metric, 'temperature')
  assert.equal(record.attempts, 3)
  assert.equal(record.status, 'unresolved')
  assert.equal(record.error.message, 'database unavailable')
  assert.equal(record.failedAt.toISOString(), '2026-12-07T10:01:00.000Z')
})

test('failure record handles missing reading and truncates oversized diagnostics', () => {
  const record = buildTelemetryFailureRecord(null, { message: 'x'.repeat(900) }, 0)
  assert.equal(record.deviceId, 'unknown')
  assert.equal(record.attempts, 1)
  assert.equal(record.error.message.length, 500)
})
