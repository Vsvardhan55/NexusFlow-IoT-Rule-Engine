
import { useEffect, useRef, useState } from 'react'
import {
  Cpu,
  RefreshCw,
  Plus,
  Pencil,
  X,
  Save,
  Trash2,
} from 'lucide-react'
import socket from '../socket'

const metricOptions = [
  'Temperature',
  'Humidity',
  'Pressure',
  'Vibration',
  'Air Quality',
  'Flow Rate',
]

function DevicesPage() {
  const [devices, setDevices] = useState([])
  const [selectedDevice, setSelectedDevice] = useState(null)
  const [deviceHistory, setDeviceHistory] = useState([])

  const [deviceStats, setDeviceStats] = useState({
    totalReadings: 0,
    latestValue: 0,
    highestValue: 0,
    lowestValue: 0,
    averageValue: 0,
  })

  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const deletedDeviceIdsRef = useRef(new Set())

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [updating, setUpdating] = useState(false)

  // New device registration form
  const [form, setForm] = useState({
    deviceId: '',
    name: '',
    location: '',
    metric: 'Temperature',
  })

  const [message, setMessage] = useState('')
  const [editingDeviceId, setEditingDeviceId] = useState(null)

  // Existing device edit form
  const [editForm, setEditForm] = useState({
    name: '',
    location: '',
    metric: 'Temperature',
  })

  // Fetch registered devices and latest telemetry
  const fetchDevices = async () => {
    try {
      setLoading(true)
      setError('')

      const [deviceResponse, telemetryResponse] = await Promise.all([
        fetch('http://localhost:5000/api/devices'),
        fetch('http://localhost:5000/api/telemetry/latest?limit=200'),
      ])

      if (!deviceResponse.ok || !telemetryResponse.ok) {
        throw new Error('Unable to fetch device information.')
      }

      const deviceResult = await deviceResponse.json()
      const telemetryResult = await telemetryResponse.json()

      deletedDeviceIdsRef.current = new Set(
        deviceResult.deletedDeviceIds || []
      )

      const latestReadings = new Map()

      ;(telemetryResult.data || []).forEach((reading) => {
        const deviceId = reading.metadata?.deviceId

        if (!deviceId) return

        if (!latestReadings.has(deviceId)) {
          latestReadings.set(deviceId, reading)
        }
      })

      const allDevices = new Map()

      // Add devices discovered through telemetry
      latestReadings.forEach((reading, deviceId) => {
        if (deletedDeviceIdsRef.current.has(deviceId)) return

        allDevices.set(deviceId, {
          deviceId,
          name: deviceId,
          location: reading.metadata?.location || 'Unknown',
          latestReading: reading,
        })
      })

      // Add manually registered device details
      ;(deviceResult.data || []).forEach((device) => {
        allDevices.set(device.deviceId, {
          ...allDevices.get(device.deviceId),
          ...device,
          latestReading: latestReadings.get(device.deviceId) || null,
        })
      })

      setDevices(Array.from(allDevices.values()))
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  // Load devices and receive live telemetry
  useEffect(() => {
    fetchDevices()

    const handleTelemetry = (payload) => {
      const incomingReadings = Array.isArray(payload)
        ? payload
        : payload?.events || []

      if (!incomingReadings.length) return

      setDevices((previousDevices) => {
        const updatedDevices = new Map(
          previousDevices.map((device) => [device.deviceId, device])
        )

        incomingReadings.forEach((reading) => {
          const deviceId = reading.metadata?.deviceId

          if (!deviceId) return

          const existing = updatedDevices.get(deviceId)

          // Discover a new device
          if (!existing) {
            if (deletedDeviceIdsRef.current.has(deviceId)) return

            updatedDevices.set(deviceId, {
              deviceId,
              name: deviceId,
              location: reading.metadata?.location || 'Unknown',
              latestReading: reading,
            })

            return
          }

          const oldReading = existing.latestReading

          if (
            !oldReading ||
            new Date(reading.timestamp) > new Date(oldReading.timestamp)
          ) {
            updatedDevices.set(deviceId, {
              ...existing,
              latestReading: reading,
            })
          }
        })

        return Array.from(updatedDevices.values())
      })
    }

    socket.on('telemetry:batch', handleTelemetry)

    return () => {
      socket.off('telemetry:batch', handleTelemetry)
    }
  }, [])

  // Refresh displayed device status every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setDevices((previousDevices) => [...previousDevices])
    }, 30000)

    return () => clearInterval(interval)
  }, [])

  // Fetch historical telemetry for selected device
  useEffect(() => {
    if (!selectedDevice) {
      setDeviceHistory([])
      return
    }

    const fetchDeviceHistory = async () => {
      try {
        setHistoryLoading(true)
        setHistoryError('')

        const params = new URLSearchParams({
          deviceId: selectedDevice.deviceId,
          limit: '50',
        })

        const response = await fetch(
          `http://localhost:5000/api/telemetry/history?${params}`
        )

        const result = await response.json()

        if (!response.ok) {
          throw new Error(
            result.message || 'Unable to load telemetry history.'
          )
        }

        const readings = result.data || []

        setDeviceHistory(readings)

        const values = readings
          .map((reading) => Number(reading.value))
          .filter((value) => Number.isFinite(value))

        if (values.length > 0) {
          setDeviceStats({
            totalReadings: values.length,
            latestValue: values[values.length - 1],
            highestValue: Math.max(...values),
            lowestValue: Math.min(...values),
            averageValue:
              values.reduce((total, value) => total + value, 0) /
              values.length,
          })
        } else {
          setDeviceStats({
            totalReadings: 0,
            latestValue: 0,
            highestValue: 0,
            lowestValue: 0,
            averageValue: 0,
          })
        }
      } catch (err) {
        setHistoryError(err.message)
      } finally {
        setHistoryLoading(false)
      }
    }

    fetchDeviceHistory()
  }, [selectedDevice?.deviceId])

  // Handle registration form changes
  const handleInputChange = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  // Register a new device
  const handleAddDevice = async (event) => {
    event.preventDefault()

    setSaving(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch('http://localhost:5000/api/devices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(form),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Unable to register device.')
      }

      setMessage('Device registered successfully!')

      setForm({
        deviceId: '',
        name: '',
        location: '',
        metric: 'Temperature',
      })

      await fetchDevices()
    } catch (err) {
      setError(err.message || 'Unable to register device.')
    } finally {
      setSaving(false)
    }
  }

  // View device details
  const handleViewDetails = (device) => {
    setDeviceStats({
      totalReadings: 0,
      latestValue: 0,
      highestValue: 0,
      lowestValue: 0,
      averageValue: 0,
    })

    setSelectedDevice(device)
    setDeviceHistory([])
    setHistoryError('')
  }

  // Start editing a device
  const handleEditDevice = (device) => {
    setEditingDeviceId(device.deviceId)

    setEditForm({
      name: device.name || '',
      location: device.location || '',
      metric:
        device.metric ||
        device.latestReading?.metadata?.metric ||
        'Temperature',
    })

    setMessage('')
    setError('')
  }

  // Update device details
  const handleUpdateDevice = async (event) => {
    event.preventDefault()

    setUpdating(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(
        `http://localhost:5000/api/devices/${encodeURIComponent(editingDeviceId)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(editForm),
        }
      )

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Unable to update device.')
      }

      setMessage('Device updated successfully!')
      setEditingDeviceId(null)

      await fetchDevices()
    } catch (err) {
      setError(err.message || 'Unable to update device.')
    } finally {
      setUpdating(false)
    }
  }

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingDeviceId(null)

    setEditForm({
      name: '',
      location: '',
      metric: 'Temperature',
    })
  }

  // Delete a registered device
  const handleDeleteDevice = async (deviceId) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete device ${deviceId}? Telemetry history will be preserved.`
    )

    if (!confirmed) return

    setError('')
    setMessage('')

    try {
      const response = await fetch(
        `http://localhost:5000/api/devices/${encodeURIComponent(deviceId)}`,
        {
          method: 'DELETE',
        }
      )

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Unable to delete device.')
      }

      setMessage(
        'Device deleted successfully. Telemetry history is preserved.'
      )

      if (editingDeviceId === deviceId) {
        handleCancelEdit()
      }

      if (selectedDevice?.deviceId === deviceId) {
        setSelectedDevice(null)
      }

      await fetchDevices()
    } catch (err) {
      setError(err.message || 'Unable to delete device.')
    }
  }

  return (
    <div className="dashboard-content">
      <section className="panel devices-panel">
        <div className="panel-heading">
          <div>
            <h3>Register New Device</h3>
            <p>Add your device details manually.</p>
          </div>
        </div>

        <form onSubmit={handleAddDevice}>
          <div className="device-form-grid">
            <input
              type="text"
              name="deviceId"
              placeholder="Device ID"
              value={form.deviceId}
              onChange={handleInputChange}
              required
            />

            <input
              type="text"
              name="name"
              placeholder="Device Name"
              value={form.name}
              onChange={handleInputChange}
              required
            />

            <input
              type="text"
              name="location"
              placeholder="Location"
              value={form.location}
              onChange={handleInputChange}
              required
            />

            {/* Metric selection for new device */}
            <select
              name="metric"
              value={form.metric}
              onChange={handleInputChange}
              required
            >
              {metricOptions.map((metric) => (
                <option key={metric} value={metric}>
                  {metric}
                </option>
              ))}
            </select>

            <button type="submit" disabled={saving}>
              <Plus size={16} />
              {saving ? 'Registering...' : 'Add Device'}
            </button>
          </div>
        </form>

        {message && (
          <p style={{ color: '#4ade80', marginTop: '12px' }}>
            {message}
          </p>
        )}

        {error && (
          <p style={{ color: '#f87171', marginTop: '12px' }}>
            {error}
          </p>
        )}

        {editingDeviceId && (
          <form
            onSubmit={handleUpdateDevice}
            className="device-edit-form"
            style={{
              marginTop: '20px',
              padding: '18px',
              border: '1px solid #334155',
              borderRadius: '10px',
              background: '#111827',
            }}
          >
            <div className="panel-heading">
              <h3>Edit Device: {editingDeviceId}</h3>

              <button type="button" onClick={handleCancelEdit}>
                <X size={16} />
                Cancel
              </button>
            </div>

            <div className="device-form-grid">
              <input
                type="text"
                placeholder="Device Name"
                value={editForm.name}
                onChange={(event) =>
                  setEditForm((previous) => ({
                    ...previous,
                    name: event.target.value,
                  }))
                }
                required
              />

              <input
                type="text"
                placeholder="Location"
                value={editForm.location}
                onChange={(event) =>
                  setEditForm((previous) => ({
                    ...previous,
                    location: event.target.value,
                  }))
                }
                required
              />

              {/* Metric selection when editing a device */}
              <select
                value={editForm.metric}
                onChange={(event) =>
                  setEditForm((previous) => ({
                    ...previous,
                    metric: event.target.value,
                  }))
                }
                required
              >
                {metricOptions.map((metric) => (
                  <option key={metric} value={metric}>
                    {metric}
                  </option>
                ))}
              </select>

              <button type="submit" disabled={updating}>
                <Save size={16} />
                {updating ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {selectedDevice && (
          <section
            className="panel"
            style={{
              marginBottom: '24px',
              padding: '20px',
              background: '#111827',
              border: '1px solid #334155',
            }}
          >
            <div className="panel-heading">
              <div>
                <h3>Device Details</h3>
                <p>Complete information about the selected device.</p>
              </div>

              <button
                type="button"
                className="text-button"
                onClick={() => setSelectedDevice(null)}
              >
                <X size={16} />
                Close
              </button>
            </div>

            <div className="device-form-grid">
              <div>
                <p>Device ID</p>
                <strong>{selectedDevice.deviceId}</strong>
              </div>

              <div>
                <p>Device Name</p>
                <strong>{selectedDevice.name}</strong>
              </div>

              <div>
                <p>Location</p>
                <strong>{selectedDevice.location}</strong>
              </div>

              <div>
                <p>Metric</p>
                <strong>
                  {selectedDevice.metric ||
                    selectedDevice.latestReading?.metadata?.metric ||
                    'Not specified'}
                </strong>
              </div>

              <div>
                <p>Latest Reading</p>
                <strong>
                  {selectedDevice.latestReading
                    ? `${selectedDevice.latestReading.value} ${selectedDevice.latestReading.unit || ''}`
                    : 'No readings yet'}
                </strong>
              </div>

              <div>
                <p>Last Received</p>
                <strong>
                  {selectedDevice.latestReading
                    ? new Date(
                        selectedDevice.latestReading.timestamp
                      ).toLocaleString()
                    : 'No data received'}
                </strong>
              </div>

              <div>
                <p>Device Status</p>

                {(() => {
                  const reading = selectedDevice.latestReading

                  const isActive =
                    reading &&
                    Date.now() -
                      new Date(reading.timestamp).getTime() <=
                      5 * 60 * 1000

                  return (
                    <strong
                      style={{
                        color: !reading
                          ? '#fbbf24'
                          : isActive
                            ? '#4ade80'
                            : '#f87171',
                      }}
                    >
                      {!reading
                        ? 'Waiting for Data'
                        : isActive
                          ? 'Active'
                          : 'Inactive'}
                    </strong>
                  )
                })()}
              </div>
            </div>

            <div style={{ marginTop: '28px' }}>
              <h3>Telemetry History</h3>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: '12px',
                  marginBottom: '20px',
                }}
              >
                <div className="panel">
                  <p>Total Readings</p>
                  <h3>{deviceStats.totalReadings}</h3>
                </div>

                <div className="panel">
                  <p>Latest Value</p>
                  <h3>{deviceStats.latestValue}</h3>
                </div>

                <div className="panel">
                  <p>Highest Value</p>
                  <h3>{deviceStats.highestValue}</h3>
                </div>

                <div className="panel">
                  <p>Lowest Value</p>
                  <h3>{deviceStats.lowestValue}</h3>
                </div>

                <div className="panel">
                  <p>Average Value</p>
                  <h3>{deviceStats.averageValue.toFixed(2)}</h3>
                </div>
              </div>

              <p style={{ color: '#94a3b8' }}>
                Previous sensor readings for this device.
              </p>

              {historyLoading ? (
                <p>Loading telemetry history...</p>
              ) : historyError ? (
                <p style={{ color: '#f87171' }}>{historyError}</p>
              ) : deviceHistory.length === 0 ? (
                <p>No historical readings found.</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>DATE & TIME</th>
                        <th>METRIC</th>
                        <th>VALUE</th>
                        <th>UNIT</th>
                      </tr>
                    </thead>

                    <tbody>
                      {[...deviceHistory].reverse().map((reading, index) => (
                        <tr key={`${reading.timestamp}-${index}`}>
                          <td>
                            {new Date(
                              reading.timestamp
                            ).toLocaleString()}
                          </td>

                          <td>{reading.metadata?.metric || '—'}</td>

                          <td>
                            <strong>{reading.value}</strong>
                          </td>

                          <td>{reading.unit || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        <div className="panel-heading" style={{ marginTop: '28px' }}>
          <div>
            <h3>All Devices</h3>
            <p>Registered and telemetry-discovered devices.</p>
          </div>

          <button
            type="button"
            className="text-button"
            onClick={fetchDevices}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>

        {loading ? (
          <p>Loading device data...</p>
        ) : error ? (
          <p style={{ color: '#f87171' }}>{error}</p>
        ) : devices.length === 0 ? (
          <p>No devices found. Add your first device above.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>DEVICE ID</th>
                  <th>DEVICE NAME</th>
                  <th>METRIC</th>
                  <th>LOCATION</th>
                  <th>LATEST READING</th>
                  <th>LAST RECEIVED</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {devices.map((device) => {
                  const reading = device.latestReading

                  const isActive =
                    reading &&
                    Date.now() -
                      new Date(reading.timestamp).getTime() <=
                      5 * 60 * 1000

                  return (
                    <tr key={device.deviceId}>
                      <td>
                        <div className="device-name">
                          <div className="device-icon">
                            <Cpu size={17} />
                          </div>

                          <button
                            type="button"
                            className="text-button"
                            onClick={() => handleViewDetails(device)}
                          >
                            {device.deviceId}
                          </button>
                        </div>
                      </td>

                      <td>{device.name}</td>

                      <td>
                        {device.metric ||
                          reading?.metadata?.metric ||
                          '—'}
                      </td>

                      <td>{device.location}</td>

                      <td>
                        {reading ? (
                          <strong className="reading-value">
                            {reading.value} {reading.unit}
                          </strong>
                        ) : (
                          'No readings yet'
                        )}
                      </td>

                      <td>
                        {reading
                          ? new Date(
                              reading.timestamp
                            ).toLocaleString()
                          : '—'}
                      </td>

                      <td>
                        {!reading ? (
                          <span
                            style={{
                              color: '#fbbf24',
                              fontWeight: 600,
                            }}
                          >
                            ● Waiting for Data
                          </span>
                        ) : isActive ? (
                          <span
                            style={{
                              color: '#4ade80',
                              fontWeight: 600,
                            }}
                          >
                            ● Active
                          </span>
                        ) : (
                          <span
                            style={{
                              color: '#f87171',
                              fontWeight: 600,
                            }}
                          >
                            ● Inactive
                          </span>
                        )}
                      </td>

                      <td>
                        <div
                          style={{
                            display: 'flex',
                            gap: '12px',
                            alignItems: 'center',
                          }}
                        >
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => handleEditDevice(device)}
                          >
                            <Pencil size={14} />
                            Edit
                          </button>

                          <button
                            type="button"
                            className="text-button"
                            style={{ color: '#f87171' }}
                            onClick={() =>
                              handleDeleteDevice(device.deviceId)
                            }
                          >
                            <Trash2 size={14} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <p
          style={{
            color: '#94a3b8',
            fontSize: '12px',
            marginTop: '16px',
          }}
        >
          Active means telemetry was received within the last 5 minutes.
        </p>
      </section>
    </div>
  )
}

export default DevicesPage