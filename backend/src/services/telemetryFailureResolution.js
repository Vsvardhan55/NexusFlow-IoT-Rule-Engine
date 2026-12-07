/** Build a validated status update for an existing telemetry failure. */
export function buildTelemetryFailureResolutionUpdate(status, note = '', now = new Date()) {
  if (!['resolved', 'unresolved'].includes(status)) {
    const error = new Error('status must be either resolved or unresolved.')
    error.statusCode = 400
    throw error
  }
  const resolutionNote = String(note || '').trim().slice(0, 500)
  if (status === 'resolved') {
    return { $set: { status, resolvedAt: now, resolutionNote } }
  }
  return { $set: { status, resolvedAt: null, resolutionNote: '' } }
}
