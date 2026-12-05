/** Persist terminal telemetry processing failures for later diagnosis. */
export function buildTelemetryFailureRecord(reading, error, attempts = 1, now = new Date()) {
  const message = String(error?.message || error || 'Unknown processing error').slice(0, 500)
  const stack = String(error?.stack || '').slice(0, 2000)
  return {
    deviceId: String(reading?.metadata?.deviceId || 'unknown').slice(0, 200),
    metric: String(reading?.metadata?.metric || 'unknown').slice(0, 120),
    value: Number.isFinite(Number(reading?.value)) ? Number(reading.value) : null,
    readingTimestamp: reading?.timestamp ? new Date(reading.timestamp) : null,
    failedAt: now,
    attempts: Math.max(1, Math.floor(Number(attempts) || 1)),
    error: { name: String(error?.name || 'Error').slice(0, 100), message, stack },
    status: 'unresolved',
  }
}

export async function persistTelemetryFailure(reading, error, attempts = 1) {
  const record = buildTelemetryFailureRecord(reading, error, attempts)
  const result = await (await import('../config/database.js')).getDatabase()
    .collection('telemetryFailures').insertOne(record)
  return { ...record, _id: result.insertedId }
}
