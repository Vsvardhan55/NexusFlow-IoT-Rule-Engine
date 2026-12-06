
import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  BarChart3,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'

function AnalyticsPage() {
  const [readings, setReadings] = useState([])
  const [deviceFilter, setDeviceFilter] = useState('all')
  const [metricFilter, setMetricFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchReadings = async () => {
    try {
      setLoading(true)
      setError('')

      const response = await fetch(
        'http://localhost:5000/api/telemetry/latest?limit=200'
      )

      if (!response.ok) {
        throw new Error('Unable to fetch analytics data.')
      }

      const result = await response.json()
      setReadings(result.data || [])
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReadings()
  }, [])

  const devices = useMemo(
    () => [...new Set(readings.map((item) => item.metadata?.deviceId).filter(Boolean))],
    [readings]
  )

  const metrics = useMemo(
    () => [...new Set(readings.map((item) => item.metadata?.metric).filter(Boolean))],
    [readings]
  )

  const filteredReadings = useMemo(() => {
    return readings
      .filter((item) => {
        const matchesDevice =
          deviceFilter === 'all' ||
          item.metadata?.deviceId === deviceFilter

        const matchesMetric =
          metricFilter === 'all' ||
          item.metadata?.metric === metricFilter

        return matchesDevice && matchesMetric
      })
      .filter((item) => Number.isFinite(Number(item.value)))
      .sort(
        (a, b) =>
          new Date(a.timestamp).getTime() -
          new Date(b.timestamp).getTime()
      )
  }, [readings, deviceFilter, metricFilter])

  const values = filteredReadings.map((item) => Number(item.value))

  const average = values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : 0

  const minimum = values.length ? Math.min(...values) : 0
  const maximum = values.length ? Math.max(...values) : 0

  const chartData = filteredReadings.map((item) => ({
    time: new Date(item.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    value: Number(item.value),
    deviceId: item.metadata?.deviceId,
  }))

  const rawUnit = filteredReadings[0]?.unit || ''
const unit = rawUnit.replace('�', '\u00B0')

  return (
    <div className="dashboard-content">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Telemetry Analytics</h3>
            <p>Insights generated from actual sensor readings</p>
          </div>

          <button className="text-button" onClick={fetchReadings}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {loading ? (
          <p>Loading analytics...</p>
        ) : error ? (
          <p style={{ color: '#f87171' }}>{error}</p>
        ) : readings.length === 0 ? (
          <p>No telemetry data available. Send sensor readings first.</p>
        ) : (
          <>
            <div className="analytics-filters">
              <label>
                Device
                <select
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value)}
                >
                  <option value="all">All Devices</option>
                  {devices.map((device) => (
                    <option key={device} value={device}>
                      {device}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Metric
                <select
                  value={metricFilter}
                  onChange={(e) => setMetricFilter(e.target.value)}
                >
                  <option value="all">All Metrics</option>
                  {metrics.map((metric) => (
                    <option key={metric} value={metric}>
                      {metric}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="analytics-stats">
              <div className="analytics-stat">
                <Activity size={20} />
                <span>Average</span>
                <strong>{average.toFixed(2)} {unit}</strong>
              </div>

              <div className="analytics-stat">
                <TrendingDown size={20} />
                <span>Minimum</span>
                <strong>{minimum.toFixed(2)} {unit}</strong>
              </div>

              <div className="analytics-stat">
                <TrendingUp size={20} />
                <span>Maximum</span>
                <strong>{maximum.toFixed(2)} {unit}</strong>
              </div>

              <div className="analytics-stat">
                <BarChart3 size={20} />
                <span>Total Readings</span>
                <strong>{values.length}</strong>
              </div>
            </div>

            <div className="analytics-chart">
              <h3>Sensor Reading Trend</h3>

              {chartData.length === 0 ? (
                <p>No numeric readings match these filters.</p>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#263449" />
                    <XAxis dataKey="time" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip
                      contentStyle={{
                        background: '#101c2d',
                        border: '1px solid #263449',
                        borderRadius: '8px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#22d3ee"
                      strokeWidth={3}
                      dot={{ fill: '#22d3ee', r: 4 }}
                      activeDot={{ r: 7 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            <p style={{ color: '#94a3b8', fontSize: '12px' }}>
              Showing up to 200 latest readings returned by the backend API.
            </p>
          </>
        )}
      </section>
    </div>
  )
}

export default AnalyticsPage
