import test from 'node:test'
import assert from 'node:assert/strict'
import { createRateLimiter } from './rateLimit.middleware.js'

function invoke(limiter, ip = '127.0.0.1') {
  let statusCode = 200
  let body
  const headers = {}
  let nextCalled = false
  const req = { ip }
  const res = {
    setHeader(name, value) { headers[name] = value },
    status(code) { statusCode = code; return this },
    json(value) { body = value; return this },
  }
  limiter(req, res, () => { nextCalled = true })
  return { statusCode, body, headers, nextCalled }
}

test('allows requests up to the configured limit and rejects the next request', () => {
  let timestamp = 1_000
  const limiter = createRateLimiter({ windowMs: 10_000, max: 2, now: () => timestamp })
  assert.equal(invoke(limiter).nextCalled, true)
  assert.equal(invoke(limiter).nextCalled, true)
  const blocked = invoke(limiter)
  assert.equal(blocked.statusCode, 429)
  assert.equal(blocked.headers['Retry-After'], '10')
  assert.equal(blocked.body.success, false)
  timestamp += 10_000
  assert.equal(invoke(limiter).nextCalled, true)
})

test('isolates clients and keeps the in-memory key store bounded', () => {
  const limiter = createRateLimiter({ max: 1, maxKeys: 2 })
  invoke(limiter, 'client-a')
  invoke(limiter, 'client-b')
  invoke(limiter, 'client-c')
  assert.equal(limiter.getKeyCount(), 2)
  assert.equal(invoke(limiter, 'client-c').statusCode, 429)
  // A new client is admitted after the oldest key is evicted.
  assert.equal(invoke(limiter, 'client-d').nextCalled, true)
  assert.equal(limiter.getKeyCount(), 2)
})

test('rejects invalid limiter configuration', () => {
  assert.throws(() => createRateLimiter({ windowMs: 0 }), /windowMs/)
  assert.throws(() => createRateLimiter({ max: 0 }), /max/)
  assert.throws(() => createRateLimiter({ maxKeys: 0 }), /maxKeys/)
})
