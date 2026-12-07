import { Router } from 'express'
import { ObjectId } from 'mongodb'
import { buildTelemetryFailureResolutionUpdate } from '../services/telemetryFailureResolution.js'
import { getDatabase } from '../config/database.js'
import { getTelemetryPipelineStats, telemetrySubject } from '../services/telemetryPipeline.js'
import { createTelemetryAdmission } from '../services/telemetryAdmission.js'
import { markTelemetryRejected } from '../services/telemetryPipelineMetrics.js'
import { buildTelemetryQuery } from '../services/telemetryQuery.js'

const router = Router()
const configuredMaxOutstanding = Number(process.env.TELEMETRY_MAX_OUTSTANDING) || 5000
const telemetryAdmission = createTelemetryAdmission({
  getOutstanding: () => {
    const stats = getTelemetryPipelineStats()
    return stats.queued + stats.inFlight
  },
  maxOutstanding: configuredMaxOutstanding,
})
function normalizeReading(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Each reading must be an object.')
  const deviceId = String(item.deviceId || '').trim()
  const metric = String(item.metric || 'value').trim()
  const value = Number(item.value)
  const timestamp = item.timestamp ? new Date(item.timestamp) : new Date()
  if (!deviceId) throw new Error('Each reading must include deviceId.')
  if (!metric) throw new Error('Each reading must include metric.')
  if (!Number.isFinite(value)) throw new Error('Each reading must include a numeric value.')
  if (Number.isNaN(timestamp.getTime())) throw new Error('timestamp must be a valid date.')
  return { timestamp, metadata: { deviceId, metric, location: String(item.location || 'unspecified') }, value, unit: String(item.unit || ''), receivedAt: new Date() }
}

router.post('/', async (req, res, next) => {
  try {
    const payload = Array.isArray(req.body) ? req.body : [req.body]
    if (!payload.length || payload.length > 1000) return res.status(payload.length ? 413 : 400).json({ success: false, message: 'Submit between 1 and 1000 readings per request.' })
    let documents
    try { documents = payload.map(normalizeReading) }
    catch (error) { return res.status(400).json({ success: false, message: error.message }) }
    const reservation = telemetryAdmission.reserve(documents.length)
    if (!reservation.accepted) {
      markTelemetryRejected(documents.length)
      res.setHeader('Retry-After', '1')
      return res.status(503).json({
        success: false,
        code: 'TELEMETRY_CAPACITY_EXCEEDED',
        message: 'Telemetry processing is busy. Retry this batch shortly.',
        capacity: { maxOutstanding: reservation.maxOutstanding, outstanding: reservation.outstanding, available: reservation.available },
      })
    }
    try {
      const result = await getDatabase().collection('telemetry').insertMany(documents, { ordered: false })
      documents.forEach((reading) => telemetrySubject.next(reading))
      res.status(201).json({ success: true, insertedCount: result.insertedCount, queuedCount: documents.length, message: 'Telemetry stored and queued for rule evaluation.' })
    } finally {
      telemetryAdmission.release(documents.length)
    }
  } catch (error) { next(error) }
})


router.get('/failures', async (req, res, next) => {
  try {
    const parsedLimit = Number.parseInt(req.query.limit, 10)
    const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 25
    const failures = await getDatabase().collection('telemetryFailures')
      .find({}).sort({ failedAt: -1 }).limit(limit).toArray()
    res.setHeader('Cache-Control', 'no-store')
    res.json({ success: true, count: failures.length, data: failures })
  } catch (error) { next(error) }
})

router.patch('/failures/:id/status', async (req, res, next) => {
  try {
    const { id } = req.params
    if (!ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid failure record ID.' })
    let update
    try {
      update = buildTelemetryFailureResolutionUpdate(req.body?.status, req.body?.note)
    } catch (error) {
      return res.status(error.statusCode || 400).json({ success: false, message: error.message })
    }
    const result = await getDatabase().collection('telemetryFailures').findOneAndUpdate(
      { _id: new ObjectId(id) }, update, { returnDocument: 'after' },
    )
    const record = result?.value ?? result
    if (!record) return res.status(404).json({ success: false, message: 'Telemetry failure record not found.' })
    res.setHeader('Cache-Control', 'no-store')
    res.json({ success: true, data: record })
  } catch (error) { next(error) }
})

router.get('/devices', async (_req, res, next) => {
  try {
    const devices = await getDatabase().collection('telemetry').aggregate([
      { $group: {
        _id: '$metadata.deviceId',
        latestSeen: { $max: '$timestamp' },
        metrics: { $addToSet: '$metadata.metric' },
        readingCount: { $sum: 1 },
      } },
      { $sort: { latestSeen: -1, _id: 1 } },
      { $limit: 500 },
      { $project: { _id: 0, deviceId: '$_id', latestSeen: 1, metrics: 1, readingCount: 1 } },
    ]).toArray()
    res.json({ success: true, count: devices.length, data: devices })
  } catch (error) { next(error) }
})

router.get('/history', async (req, res, next) => {
  try {
    let query
    try { query = buildTelemetryQuery(req.query) }
    catch (error) { return res.status(400).json({ success: false, message: error.message }) }
    const readings = await getDatabase().collection('telemetry')
      .find(query.filter).sort(query.sort).limit(query.limit).toArray()
    res.json({ success: true, count: readings.length, limit: query.limit, data: readings })
  } catch (error) { next(error) }
})

router.get('/latest', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 200)
    const query = req.query.deviceId ? { 'metadata.deviceId': String(req.query.deviceId) } : {}
    const readings = await getDatabase().collection('telemetry').find(query).sort({ timestamp: -1 }).limit(limit).toArray()
    res.json({ success: true, count: readings.length, data: readings })
  } catch (error) { next(error) }
})

router.get('/pipeline', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({ success: true, data: { ...getTelemetryPipelineStats(), capacity: telemetryAdmission.snapshot() } })
})

router.get('/stats', async (_req, res, next) => {
  try {
    const [total, devices] = await Promise.all([
      getDatabase().collection('telemetry').countDocuments(),
      getDatabase().collection('telemetry').distinct('metadata.deviceId'),
    ])
    res.json({ success: true, data: { totalReadings: total, deviceCount: devices.length } })
  } catch (error) { next(error) }
})
export default router
