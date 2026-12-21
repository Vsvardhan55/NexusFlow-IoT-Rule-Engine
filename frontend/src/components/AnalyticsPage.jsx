
import { useCallback, useEffect, useMemo, useState } from 'react'
import socket from '../socket'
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
  const [timeRange, setTimeRange] = useState('24h')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

 
 const fetchReadings = useCallback(async () => {
  try {
    setLoading(true)
    setError('')

    const params = new URLSearchParams()
    params.set('limit', '5000')

    if (timeRange !== 'all') {
      const now = new Date()
      const from = new Date(now)

      if (timeRange === '1h') {
        from.setHours(from.getHours() - 1)
      } else if (timeRange === '24h') {
        from.setHours(from.getHours() - 24)
      } else if (timeRange === '7d') {
        from.setDate(from.getDate() - 7)
      } else if (timeRange === '30d') {
        from.setDate(from.getDate() - 30)
      }

      params.set('from', from.toISOString())
      params.set('to', now.toISOString())
    }

    const response = await fetch(
      `http://localhost:5000/api/telemetry/history?${params.toString()}`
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
}, [timeRange])



useEffect(() => {
  fetchReadings()
}, [fetchReadings])

useEffect(() => {
  const handleLiveTelemetry = (payload) => {
   const incomingReadings = Array.isArray(payload)
  ? payload
  : payload?.events || []

    if (!incomingReadings.length) return

    setReadings((previousReadings) => {
      const combined = [...previousReadings, ...incomingReadings]

      const uniqueReadings = Array.from(
        new Map(
          combined.map((item) => [
            `${item.metadata?.deviceId}-${item.metadata?.metric}-${item.timestamp}-${item.value}`,
            item,
          ])
        ).values()
      )

      return uniqueReadings
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() -
            new Date(a.timestamp).getTime()
        )
        .slice(0, 5000)
    })
  }

  socket.on('telemetry:batch', handleLiveTelemetry)

  return () => {
    socket.off('telemetry:batch', handleLiveTelemetry)
  }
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

 const allChartData = filteredReadings.map((item) => ({
  time: new Date(item.timestamp).toLocaleString([], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }),
  value: Number(item.value),
  deviceId: item.metadata?.deviceId,
  metric: item.metadata?.metric,
  unit: item.unit || '',
  timestamp: item.timestamp,
}))

// Display at most 500 points to keep the chart responsive.
const chartData =
  allChartData.length > 500
    ? allChartData.filter(
        (_, index) =>
          index % Math.ceil(allChartData.length / 500) === 0 ||
          index === allChartData.length - 1
      )
    : allChartData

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
              <label>
            Time Range
              <select
                value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
                >
            <option value="1h">Last 1 Hour</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Available Data</option>
            </select>
             </label>
            </div>
            {readings.length === 0 ? (
          <p>No telemetry data available for this time range.</p>
        ) : (
          <>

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
                  color: '#e2e8f0',
                }}
                labelStyle={{ color: '#94a3b8' }}
                formatter={(value, name, props) => [
                  `${value} ${props.payload.unit}`,
                  props.payload.metric || name,
                ]}
                labelFormatter={(label, payload) => {
                  const item = payload?.[0]?.payload

                  if (!item) return label

                  return `${item.deviceId} | ${new Date(item.timestamp).toLocaleString()}`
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
      </>
    )}
      </section>
    </div>
  )
}

export default AnalyticsPage
