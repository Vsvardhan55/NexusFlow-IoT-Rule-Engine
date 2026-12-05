/**
 * Validates bounded telemetry retry settings. Retries are intentionally capped
 * to prevent failed readings from occupying pipeline capacity indefinitely.
 */
export function getTelemetryRetryConfig(env = process.env) {
  const retries = Number(env.TELEMETRY_PROCESSING_RETRIES ?? 2)
  const delayMs = Number(env.TELEMETRY_RETRY_DELAY_MS ?? 250)
  if (!Number.isInteger(retries) || retries < 0 || retries > 5) {
    throw new TypeError('TELEMETRY_PROCESSING_RETRIES must be an integer from 0 to 5')
  }
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 10_000) {
    throw new TypeError('TELEMETRY_RETRY_DELAY_MS must be an integer from 0 to 10000')
  }
  return { retries, delayMs }
}
