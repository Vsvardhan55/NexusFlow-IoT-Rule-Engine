import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTelemetryFailureResolutionUpdate } from './telemetryFailureResolution.js'

test('creates a resolved update with timestamp and trimmed note', () => {
  const now = new Date('2026-12-08T08:00:00.000Z')
  const update = buildTelemetryFailureResolutionUpdate('resolved', '  Fixed sensor mapping  ', now)
  assert.deepEqual(update, { $set: { status: 'resolved', resolvedAt: now, resolutionNote: 'Fixed sensor mapping' } })
})

test('bounds resolution notes to 500 characters', () => {
  const update = buildTelemetryFailureResolutionUpdate('resolved', 'x'.repeat(700))
  assert.equal(update.$set.resolutionNote.length, 500)
})

test('reopening a failure clears resolution metadata', () => {
  const update = buildTelemetryFailureResolutionUpdate('unresolved', 'ignored')
  assert.deepEqual(update.$set, { status: 'unresolved', resolvedAt: null, resolutionNote: '' })
})

test('rejects unsupported statuses', () => {
  assert.throws(() => buildTelemetryFailureResolutionUpdate('deleted'), /status must be either resolved or unresolved/)
})
