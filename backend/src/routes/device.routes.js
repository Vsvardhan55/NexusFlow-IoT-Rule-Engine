
import { Router } from 'express'
import { getDatabase } from '../config/database.js'

const router = Router()

// Register a new device
router.post('/', async (req, res, next) => {
  try {
    const deviceId = String(req.body.deviceId || '').trim()
    const name = String(req.body.name || '').trim()
    const location = String(req.body.location || '').trim()
    const metric = String(req.body.metric || '').trim()

    if (!deviceId || !name || !location || !metric) {
      return res.status(400).json({
        success: false,
        message: 'Device ID, name, location and metric are required.',
      })
    }

    const devices = getDatabase().collection('devices')

    await devices.createIndex({ deviceId: 1 }, { unique: true })

    const existingDevice = await devices.findOne({ deviceId })

    if (existingDevice) {
      if (!existingDevice.deletedAt) {
        return res.status(409).json({
          success: false,
          message: 'This device ID is already registered.',
        })
      }

      await devices.updateOne(
        { deviceId, deletedAt: { $exists: true } },
        {
          $set: {
            name,
            location,
            metric,
            updatedAt: new Date(),
          },
          $unset: {
            deletedAt: '',
          },
        }
      )

      return res.status(200).json({
        success: true,
        message: 'Previously deleted device restored successfully.',
        data: { deviceId, name, location, metric },
      })
    }

    await devices.insertOne({
      deviceId,
      name,
      location,
      metric,
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    return res.status(201).json({
      success: true,
      message: 'Device registered successfully.',
      data: { deviceId, name, location, metric },
    })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'This device ID is already registered.',
      })
    }

    next(error)
  }
})

// Get all active devices and deleted device IDs
router.get('/', async (req, res, next) => {
  try {
    const allDevices = await getDatabase()
      .collection('devices')
      .find({})
      .sort({ createdAt: -1 })
      .toArray()

    const activeDevices = allDevices.filter(
      (device) => !device.deletedAt
    )

    const deletedDeviceIds = allDevices
      .filter((device) => device.deletedAt)
      .map((device) => device.deviceId)

    res.json({
      success: true,
      count: activeDevices.length,
      data: activeDevices,
      deletedDeviceIds,
    })
  } catch (error) {
    next(error)
  }
})

// Update device details
router.put('/:deviceId', async (req, res, next) => {
  try {
    const deviceId = req.params.deviceId
    const name = String(req.body.name || '').trim()
    const location = String(req.body.location || '').trim()
    const metric = String(req.body.metric || '').trim()

    if (!name || !location || !metric) {
      return res.status(400).json({
        success: false,
        message: 'Device name, location and metric are required.',
      })
    }

    const result = await getDatabase()
      .collection('devices')
      .updateOne(
        { deviceId, deletedAt: { $exists: false } },
        {
          $set: {
            name,
            location,
            metric,
            updatedAt: new Date(),
          },
          $setOnInsert: {
            deviceId,
            createdAt: new Date(),
          },
        },
        { upsert: true }
      )

    if (result.matchedCount === 0 && result.upsertedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Device not found.',
      })
    }

    return res.json({
      success: true,
      message: 'Device updated successfully.',
      data: { deviceId, name, location, metric },
    })
  } catch (error) {
    next(error)
  }
})

// Soft-delete a device
router.delete('/:deviceId', async (req, res, next) => {
  try {
    const deviceId = req.params.deviceId
    const now = new Date()

    await getDatabase()
      .collection('devices')
      .updateOne(
        { deviceId },
        {
          $set: {
            deletedAt: now,
            updatedAt: now,
          },
          $setOnInsert: {
            deviceId,
            createdAt: now,
          },
        },
        { upsert: true }
      )

    return res.json({
      success: true,
      message: 'Device deleted successfully. Telemetry history is preserved.',
    })
  } catch (error) {
    next(error)
  }
})

// Get one device by ID
router.get('/:deviceId', async (req, res, next) => {
  try {
    const device = await getDatabase()
      .collection('devices')
      .findOne({
        deviceId: req.params.deviceId,
        deletedAt: { $exists: false },
      })

    if (!device) {
      return res.status(404).json({
        success: false,
        message: 'Device not found.',
      })
    }

    res.json({ success: true, data: device })
  } catch (error) {
    next(error)
  }
})

export default router
