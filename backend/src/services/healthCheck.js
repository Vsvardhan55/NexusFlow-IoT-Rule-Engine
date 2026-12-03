/**
 * Performs a bounded dependency readiness check.
 * Liveness is intentionally handled separately by the HTTP route: a database
 * outage should not cause an orchestrator to restart an otherwise-live process.
 */
export async function checkReadiness({ pingDatabase, timeoutMs = 1500, now = () => new Date().toISOString() } = {}) {
  if (typeof pingDatabase !== 'function') throw new TypeError('pingDatabase must be a function')
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) throw new TypeError('timeoutMs must be a positive integer')

  let timeout
  try {
    await Promise.race([
      Promise.resolve().then(pingDatabase),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Readiness check timed out')), timeoutMs)
      }),
    ])
    return { ready: true, status: 'ready', checks: { database: 'ok' }, checkedAt: now() }
  } catch {
    return { ready: false, status: 'not_ready', checks: { database: 'failed' }, checkedAt: now() }
  } finally {
    clearTimeout(timeout)
  }
}
