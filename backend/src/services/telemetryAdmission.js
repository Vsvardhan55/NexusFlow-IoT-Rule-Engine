/**
 * Reserves bounded capacity before persisting telemetry. Reservations cover the
 * asynchronous database write so concurrent HTTP requests cannot over-admit a
 * burst while the pipeline's queued/in-flight counters are still unchanged.
 */
export function createTelemetryAdmission({ getOutstanding, maxOutstanding = 5000 } = {}) {
  if (typeof getOutstanding !== 'function') throw new TypeError('getOutstanding must be a function')
  if (!Number.isInteger(maxOutstanding) || maxOutstanding < 1) {
    throw new TypeError('maxOutstanding must be a positive integer')
  }

  let reserved = 0

  function snapshot() {
    const outstanding = Math.max(0, Number(getOutstanding()) || 0) + reserved
    return {
      maxOutstanding,
      outstanding,
      reserved,
      available: Math.max(0, maxOutstanding - outstanding),
    }
  }

  return {
    reserve(count) {
      if (!Number.isInteger(count) || count < 1) throw new TypeError('count must be a positive integer')
      const current = snapshot()
      if (current.outstanding + count > maxOutstanding) {
        return { accepted: false, ...current, requested: count }
      }
      reserved += count
      return { accepted: true, ...snapshot(), requested: count }
    },
    release(count) {
      if (!Number.isInteger(count) || count < 1) throw new TypeError('count must be a positive integer')
      reserved = Math.max(0, reserved - count)
      return snapshot()
    },
    snapshot,
  }
}
