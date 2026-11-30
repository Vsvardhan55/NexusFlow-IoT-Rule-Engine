import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'

function validateWebhookUrl(value) {
  let url
  try { url = new URL(value) } catch { return { valid: false, message: 'Webhook URL must be a valid HTTPS URL.' } }
  if (url.protocol !== 'https:') return { valid: false, message: 'Webhook URL must use HTTPS.' }
  if (url.username || url.password) return { valid: false, message: 'Webhook URL must not contain embedded credentials.' }
  const hostname = url.hostname.toLowerCase()
  if (!hostname.includes('.') || hostname === 'localhost' || hostname.endsWith('.localhost') || isIP(hostname)) {
    return { valid: false, message: 'Webhook URL must use a DNS hostname rather than localhost or an IP literal.' }
  }
  return { valid: true, url }
}

/** Deliver one workflow action to the operator-configured HTTPS webhook. */
export async function deliverWebhook(payload, options = {}) {
  const endpoint = options.url ?? process.env.NEXUSFLOW_WEBHOOK_URL ?? ''
  if (!endpoint.trim()) return { status: 'skipped', reason: 'Webhook URL is not configured.' }

  const validation = validateWebhookUrl(endpoint.trim())
  if (!validation.valid) return { status: 'failed', reason: validation.message }

  const body = JSON.stringify(payload)
  const secret = options.secret ?? process.env.NEXUSFLOW_WEBHOOK_SECRET ?? ''
  const signature = secret ? `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` : ''
  const fetchImpl = options.fetchImpl ?? fetch
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000)

  try {
    const response = await fetchImpl(validation.url, {
      method: 'POST',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'NexusFlow-Webhook/1.0',
        'X-NexusFlow-Event': 'workflow.alert.triggered',
        ...(signature ? { 'X-NexusFlow-Signature': signature } : {}),
      },
      body,
    })
    return response.ok
      ? { status: 'delivered', httpStatus: response.status }
      : { status: 'failed', httpStatus: response.status, reason: `Webhook returned HTTP ${response.status}.` }
  } catch (error) {
    return { status: 'failed', reason: error.name === 'AbortError' ? 'Webhook request timed out.' : 'Webhook request could not be completed.' }
  } finally {
    clearTimeout(timeout)
  }
}

export { validateWebhookUrl }
