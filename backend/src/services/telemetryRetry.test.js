import test from 'node:test'
import assert from 'node:assert/strict'
import { getTelemetryRetryConfig } from './telemetryRetry.js'

test('uses conservative bounded retry defaults', () => {
  assert.deepEqual(getTelemetryRetryConfig({}), { retries: 2, delayMs: 250 })
})

test('accepts disabled retries and configured bounded values', () => {
  assert.deepEqual(getTelemetryRetryConfig({
    TELEMETRY_PROCESSING_RETRIES: '0',
    TELEMETRY_RETRY_DELAY_MS: '1000',
  }), { retries: 0, delayMs: 1000 })
})

test('rejects retry counts outside the safe range', () => {
  assert.throws(() => getTelemetryRetryConfig({ TELEMETRY_PROCESSING_RETRIES: '6' }), /0 to 5/)
  assert.throws(() => getTelemetryRetryConfig({ TELEMETRY_PROCESSING_RETRIES: '-1' }), /0 to 5/)
})

test('rejects invalid or excessive retry delays', () => {
  assert.throws(() => getTelemetryRetryConfig({ TELEMETRY_RETRY_DELAY_MS: '-1' }), /0 to 10000/)
  assert.throws(() => getTelemetryRetryConfig({ TELEMETRY_RETRY_DELAY_MS: '10001' }), /0 to 10000/)
  assert.throws(() => getTelemetryRetryConfig({ TELEMETRY_RETRY_DELAY_MS: 'fast' }), /0 to 10000/)
})
