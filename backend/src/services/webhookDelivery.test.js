import test from 'node:test'
import assert from 'node:assert/strict'
import { deliverWebhook, validateWebhookUrl } from './webhookDelivery.js'

test('requires a public HTTPS webhook URL', () => {
  assert.equal(validateWebhookUrl('http://hooks.example.com').valid, false)
  assert.equal(validateWebhookUrl('https://localhost/hook').valid, false)
  assert.equal(validateWebhookUrl('https://127.0.0.1/hook').valid, false)
  assert.equal(validateWebhookUrl('https://hooks.example.com/events').valid, true)
})

test('skips delivery when no webhook endpoint is configured', async () => {
  const result = await deliverWebhook({ type: 'test' }, { url: '' })
  assert.equal(result.status, 'skipped')
})

test('posts JSON and an HMAC signature to a configured endpoint', async () => {
  let request
  const result = await deliverWebhook({ type: 'test', value: 42 }, {
    url: 'https://hooks.example.com/events', secret: 'test-secret',
    fetchImpl: async (url, options) => {
      request = { url, options }
      return { ok: true, status: 202 }
    },
  })
  assert.equal(result.status, 'delivered')
  assert.equal(result.httpStatus, 202)
  assert.equal(request.options.method, 'POST')
  assert.equal(request.options.headers['X-NexusFlow-Event'], 'workflow.alert.triggered')
  assert.match(request.options.headers['X-NexusFlow-Signature'], /^sha256=/)
  assert.deepEqual(JSON.parse(request.options.body), { type: 'test', value: 42 })
})

test('records non-success webhook responses without throwing', async () => {
  const result = await deliverWebhook({}, {
    url: 'https://hooks.example.com/events',
    fetchImpl: async () => ({ ok: false, status: 503 }),
  })
  assert.equal(result.status, 'failed')
  assert.equal(result.httpStatus, 503)
})


test('rejects non-HTTPS URLs and URLs containing credentials', async () => {
  const insecure = await deliverWebhook({}, { url: 'http://hooks.example.com/events' })
  const credentials = await deliverWebhook({}, { url: 'https://user:pass@hooks.example.com/events' })
  assert.equal(insecure.status, 'failed')
  assert.equal(credentials.status, 'failed')
})

test('does not follow redirects when posting a webhook', async () => {
  let requestOptions
  await deliverWebhook({ type: 'audit' }, {
    url: 'https://hooks.example.com/events',
    fetchImpl: async (_url, options) => {
      requestOptions = options
      return { ok: true, status: 200 }
    },
  })
  assert.equal(requestOptions.redirect, 'error')
})

test('records fetch network errors as failed deliveries', async () => {
  const result = await deliverWebhook({}, {
    url: 'https://hooks.example.com/events',
    fetchImpl: async () => { throw new Error('network unavailable') },
  })
  assert.equal(result.status, 'failed')
  assert.equal(result.reason, 'Webhook request could not be completed.')
})

test('uses the configured timeout and abort signal', async () => {
  let signal
  const result = await deliverWebhook({}, {
    url: 'https://hooks.example.com/events',
    timeoutMs: 1,
    fetchImpl: async (_url, options) => {
      signal = options.signal
      return await new Promise((_, reject) => {
        signal.addEventListener('abort', () => {
          const error = new Error('aborted')
          error.name = 'AbortError'
          reject(error)
        }, { once: true })
      })
    },
  })
  assert.equal(signal.aborted, true)
  assert.equal(result.status, 'failed')
  assert.equal(result.reason, 'Webhook request timed out.')
})
