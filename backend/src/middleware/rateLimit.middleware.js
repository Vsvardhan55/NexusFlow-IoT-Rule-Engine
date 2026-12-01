/**
 * Small dependency-free in-memory rate limiter.
 * Suitable for a single backend process; use a shared store (for example Redis)
 * before running multiple API instances behind a load balancer.
 */
export function createRateLimiter({ windowMs = 60_000, max = 300, maxKeys = 10_000, now = Date.now } = {}) {
  if (!Number.isFinite(windowMs) || windowMs <= 0) throw new TypeError('windowMs must be a positive number')
  if (!Number.isInteger(max) || max < 1) throw new TypeError('max must be a positive integer')
  if (!Number.isInteger(maxKeys) || maxKeys < 1) throw new TypeError('maxKeys must be a positive integer')

  const buckets = new Map()

  function pruneExpired(timestamp) {
    for (const [key, bucket] of buckets) {
      if (timestamp - bucket.startedAt >= windowMs) buckets.delete(key)
    }
  }

  const middleware = (req, res, next) => {
    const timestamp = now()
    const key = String(req.ip || req.socket?.remoteAddress || 'unknown')
    let bucket = buckets.get(key)

    if (!bucket || timestamp - bucket.startedAt >= windowMs) {
      if (buckets.size >= maxKeys) {
        pruneExpired(timestamp)
        // Bound memory even if an attacker rotates source IPs continuously.
        if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value)
      }
      bucket = { startedAt: timestamp, count: 0 }
      buckets.set(key, bucket)
    } else {
      // Refresh insertion order for deterministic oldest-entry eviction.
      buckets.delete(key)
      buckets.set(key, bucket)
    }

    bucket.count += 1
    if (bucket.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.startedAt + windowMs - timestamp) / 1000))
      res.setHeader('Retry-After', String(retryAfterSeconds))
      return res.status(429).json({ success: false, message: 'Too many requests. Try again shortly.' })
    }
    return next()
  }

  middleware.reset = () => buckets.clear()
  middleware.getKeyCount = () => buckets.size
  return middleware
}
