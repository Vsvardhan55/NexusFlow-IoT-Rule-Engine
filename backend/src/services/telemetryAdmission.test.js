import test from 'node:test'
import assert from 'node:assert/strict'
import { createTelemetryAdmission } from './telemetryAdmission.js'

test('reserves capacity and rejects batches that exceed the outstanding limit', () => {
  let outstanding = 3
  const admission = createTelemetryAdmission({ getOutstanding: () => outstanding, maxOutstanding: 10 })
  assert.equal(admission.reserve(5).accepted, true)
  assert.deepEqual(admission.snapshot(), { maxOutstanding: 10, outstanding: 8, reserved: 5, available: 2 })
  const rejected = admission.reserve(3)
  assert.equal(rejected.accepted, false)
  assert.equal(rejected.requested, 3)
  assert.equal(admission.snapshot().reserved, 5)
})

test('releases reservations after the database handoff and accounts for active work', () => {
  let outstanding = 0
  const admission = createTelemetryAdmission({ getOutstanding: () => outstanding, maxOutstanding: 4 })
  admission.reserve(4)
  outstanding = 4
  admission.release(4)
  assert.deepEqual(admission.snapshot(), { maxOutstanding: 4, outstanding: 4, reserved: 0, available: 0 })
  outstanding = 2
  assert.equal(admission.snapshot().available, 2)
})

test('validates capacity configuration and reservation sizes', () => {
  assert.throws(() => createTelemetryAdmission({ getOutstanding: () => 0, maxOutstanding: 0 }), /maxOutstanding/)
  assert.throws(() => createTelemetryAdmission({ getOutstanding: true }), /getOutstanding/)
  const admission = createTelemetryAdmission({ getOutstanding: () => 0 })
  assert.throws(() => admission.reserve(0), /count/)
  assert.throws(() => admission.release(-1), /count/)
})
