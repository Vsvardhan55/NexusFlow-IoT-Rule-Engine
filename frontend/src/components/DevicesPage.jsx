
import { useEffect, useState } from 'react'
import { Cpu, RefreshCw } from 'lucide-react'

function DevicesPage() {
  const [devices, setDevices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchDevices = async () => {
    try {
      setLoading(true)
      setError('')

      const response = await fetch(
        'http://localhost:5000/api/telemetry/latest?limit=200'
      )

      if (!response.ok) {
        throw new Error('Unable to fetch device data.')
      }

      const result = await response.json()

      // Keep only the latest reading for each device.
      const latestDevices = new Map()

      result.data.forEach((reading) => {
        const deviceId = reading.metadata?.deviceId

        if (deviceId && !latestDevices.has(deviceId)) {
          latestDevices.set(deviceId, reading)
        }
      })

      setDevices(Array.from(latestDevices.values()))
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDevices()
  }, [])

  return (
    <div className="dashboard-content">
      <section className="panel devices-panel">
        <div className="panel-heading">
          <div>
            <h3>Connected Devices</h3>
            <p>Devices discovered from actual telemetry data</p>
          </div>

          <button className="text-button" onClick={fetchDevices}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {loading ? (
          <p>Loading device data...</p>
        ) : error ? (
          <p style={{ color: '#f87171' }}>{error}</p>
        ) : devices.length === 0 ? (
          <p>No devices found. Send telemetry data to get started.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>DEVICE ID</th>
                  <th>METRIC</th>
                  <th>LOCATION</th>
                  <th>LATEST READING</th>
                  <th>LAST RECEIVED</th>
                </tr>
              </thead>

              <tbody>
                {devices.map((device) => (
                  <tr key={device.metadata.deviceId}>
                    <td>
                      <div className="device-name">
                        <div className="device-icon">
                          <Cpu size={17} />
                        </div>
                        <strong>{device.metadata.deviceId}</strong>
                      </div>
                    </td>

                    <td>{device.metadata.metric}</td>

                    <td>{device.metadata.location || 'Unknown'}</td>

                    <td>
                      <strong className="reading-value">
                        {device.value}{' '}
   {device.unit?.replaceAll('�', '°')}
                      </strong>
                    </td>

                    <td>
                      {new Date(device.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p style={{ color: '#94a3b8', fontSize: '12px', marginTop: '16px' }}>
          Showing the latest recorded reading for each device.
        </p>
      </section>
    </div>
  )
}

export default DevicesPage
