import test from 'node:test'
import assert from 'node:assert/strict'
import { checkReadiness } from './healthCheck.js'

test('reports ready when the database ping succeeds', async () => {
  let called = 0
  const result = await checkReadiness({ pingDatabase: async () => { called += 1 }, now: () => '2026-12-04T00:00:00.000Z' })
  assert.equal(called, 1)
  assert.deepEqual(result, {
    ready: true,
    status: 'ready',
    checks: { database: 'ok' },
    checkedAt: '2026-12-04T00:00:00.000Z',
  })
})

test('reports not ready when the database ping fails without leaking error details', async () => {
  const result = await checkReadiness({ pingDatabase: async () => { throw new Error('private connection string') } })
  assert.equal(result.ready, false)
  assert.equal(result.status, 'not_ready')
  assert.deepEqual(result.checks, { database: 'failed' })
  assert.equal(JSON.stringify(result).includes('private connection string'), false)
})

test('bounds a stalled database ping with the configured timeout', async () => {
  const started = Date.now()
  const result = await checkReadiness({ pingDatabase: () => new Promise(() => {}), timeoutMs: 15 })
  assert.equal(result.ready, false)
  assert.ok(Date.now() - started < 500)
})

test('rejects invalid readiness configuration', async () => {
  await assert.rejects(checkReadiness({ pingDatabase: true }), /pingDatabase/)
  await assert.rejects(checkReadiness({ pingDatabase: async () => {}, timeoutMs: 0 }), /timeoutMs/)
})
