
import { useEffect, useState } from 'react'
import socket from './socket'
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Gauge,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Wifi,
  Workflow,
  Zap,
} from 'lucide-react'

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import './App.css'
import WorkflowEditor from './components/WorkflowEditor'
import DevicesPage from './components/DevicesPage'
import AnalyticsPage from './components/AnalyticsPage'
import AlertsPage from './components/AlertsPage'

const telemetryData = [
  { time: '09:00', value: 32 },
  { time: '09:10', value: 38 },
  { time: '09:20', value: 35 },
  { time: '09:30', value: 48 },
  { time: '09:40', value: 43 },
  { time: '09:50', value: 55 },
  { time: '10:00', value: 49 },
  { time: '10:10', value: 62 },
  { time: '10:20', value: 54 },
  { time: '10:30', value: 68 },
  { time: '10:40', value: 59 },
  { time: '10:50', value: 72 },
]





function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeWorkflows, setActiveWorkflows] = useState(0)
  const [devices, setDevices] = useState([])
  const [alerts, setAlerts] = useState([])
  useEffect(() => {
  const fetchRunningWorkflows = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/workflows/status/running`
      )

      const result = await response.json()

      if (result.success) {
        setActiveWorkflows(
          Object.keys(result.data || {}).length
        )
      }
    } catch (error) {
      console.error('Failed to fetch running workflows:', error)
    }
  }

  fetchRunningWorkflows()
}, [])
useEffect(() => {
  const fetchDevices = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/telemetry/latest?limit=200`
      )

      const result = await response.json()

      if (result.success) {
        const latestDevices = new Map()

        result.data.forEach((reading) => {
          const deviceId = reading.metadata?.deviceId

          if (!deviceId) return

          if (!latestDevices.has(deviceId)) {
            latestDevices.set(deviceId, reading)
          }
        })

        const deviceList = Array.from(latestDevices.values()).map((reading) => {
          const lastSeen = new Date(reading.timestamp)
          const isActive = Date.now() - lastSeen.getTime() <= 5 * 60 * 1000

          const metric = reading.metadata?.metric || 'Sensor'

          return {
            name: `${metric.charAt(0).toUpperCase()}${metric.slice(1)} Sensor`,
            id: reading.metadata.deviceId,
            location: reading.metadata.location || 'Unknown',
            value: String(reading.value),
            unit: reading.unit || '',
            status: isActive ? 'Recently Reporting' : 'No Recent Data',
          }
        })

        setDevices(deviceList)
      }
    } catch (error) {
      console.error('Failed to fetch devices:', error)
    }
  }

  fetchDevices()
}, [])
useEffect(() => {
  const handleTelemetry = (payload) => {
    const readings = payload.events || []

    setDevices((previousDevices) => {
      const latestDevices = new Map(
        previousDevices.map((device) => [device.id, device])
      )

      readings.forEach((reading) => {
        const deviceId = reading.metadata?.deviceId

        if (!deviceId) return

        const existing = latestDevices.get(deviceId)

        if (
          existing &&
          new Date(existing.timestamp) > new Date(reading.timestamp)
        ) {
          return
        }

        const metric = reading.metadata?.metric || 'Sensor'
        const lastSeen = new Date(reading.timestamp)
        const isActive = Date.now() - lastSeen.getTime() <= 5 * 60 * 1000

        latestDevices.set(deviceId, {
          name: `${metric.charAt(0).toUpperCase()}${metric.slice(1)} Sensor`,
          id: deviceId,
          location: reading.metadata?.location || 'Unknown',
          value: String(reading.value),
          unit: reading.unit || '',
          status: isActive ? 'Recently Reporting' : 'No Recent Data',
          timestamp: reading.timestamp,
        })
      })

      return Array.from(latestDevices.values())
    })
  }

  socket.on('telemetry:batch', handleTelemetry)

  return () => {
    socket.off('telemetry:batch', handleTelemetry)
  }
}, [])

useEffect(() => {
  const handleWorkflowAlert = (payload) => {
    const newAlert = {
      title: `${payload.metric || 'Sensor'} threshold triggered`,
      device: `${payload.deviceId || 'Unknown'} · ${payload.workflowId}`,
      time: new Date(payload.emittedAt || Date.now()).toLocaleTimeString(),
      level: 'warning',
    }

    setAlerts((previousAlerts) => [
      newAlert,
      ...previousAlerts,
    ].slice(0, 50))
  }

  socket.on('workflow:alert', handleWorkflowAlert)

  return () => {
    socket.off('workflow:alert', handleWorkflowAlert)
  }
}, [])
useEffect(() => {
  const fetchAlerts = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/workflows/alerts`
      )

      const result = await response.json()

      if (result.success) {
        const savedAlerts = (result.data || []).map((alert) => ({
          title: `${alert.metric || 'Sensor'} threshold triggered`,
          device: `${alert.deviceId || 'Unknown'} · ${alert.workflowId}`,
          time: new Date(
            alert.emittedAt || alert.createdAt
          ).toLocaleTimeString(),
          level: 'warning',
        }))

        setAlerts(savedAlerts)
      }
    } catch (error) {
      console.error('Failed to fetch alert history:', error)
    }
  }

  fetchAlerts()
}, [])



const totalDevices = devices.length

const activeDeviceCount = devices.filter(
  (device) => device.status === 'Recently Reporting'
).length
  const navigation = [
    { name: 'Overview', icon: LayoutDashboard },
    { name: 'Devices', icon: Cpu },
    { name: 'Workflow Builder', icon: Workflow },
    { name: 'Analytics', icon: Activity },
    { name: 'Alerts', icon: Bell },
  ]

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-icon"><Activity size={23} /></div>
          <div>
            <h2>Nexus<span>Flow</span></h2>
            <p>IoT CONTROL CENTER</p>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-selector">
          <div className="workspace-avatar">N</div>
          <div className="workspace-info">
            <strong>Nexus Industries</strong>
            <span>Enterprise Plan</span>
          </div>
          <ChevronDown size={16} />
        </div>

        <div className="nav-label">MAIN MENU</div>
        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.name}
                className={`nav-item ${activePage === item.name ? 'active' : ''}`}
                onClick={() => {
                  setActivePage(item.name)
                  setMenuOpen(false)
                }}
              >
                <Icon size={19} />
                <span>{item.name}</span>
                {item.name === 'Alerts' && alerts.length > 0 && <span className="nav-count">{alerts.length}</span>}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setActivePage('Settings')}>
            <Settings size={19} />
            <span>Settings</span>
          </button>
          <div className="user-profile">
            <div className="user-avatar">SP</div>
            <div className="user-info">
              <strong>Workspace Admin</strong>
              <span>Administrator</span>
            </div>
            <ChevronDown size={16} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
              <Menu size={21} />
            </button>
            <div>
              <div className="breadcrumb">Workspace / <span>{activePage}</span></div>
              <h1>{activePage}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="system-status">
              <span className="status-dot"></span>
              All systems operational
            </div>
            <button className="icon-button" aria-label="Search"><Search size={19} /></button>
            <button className="icon-button notification-button" aria-label="Notifications">
              <Bell size={19} />
              <span></span>
            </button>
            <div className="topbar-avatar">SP</div>
          </div>
        </header>

        {activePage === 'Overview' ? (
          <div className="dashboard-content">
            <section className="welcome-section">
              <div>
                <h2>Welcome to NexusFlow <span>✦</span></h2>
                <p>Monitor your IoT infrastructure and telemetry in real time.</p>
              </div>
              <div className="date-display"> <Activity size={15} /> System Overview</div>
            </section>

            <section className="stats-grid">
             <StatCard title="Total Devices" value={totalDevices} change="Devices reporting to NexusFlow" icon={Cpu} color="blue" />
             <StatCard title="Active Devices" value={activeDeviceCount} change="Reported in the last 5 minutes" icon={Wifi} color="green" />
             <StatCard title="Active Workflows" value={activeWorkflows} change="All workflows ready" icon={Workflow} color="purple" />
            <StatCard title="Active Alerts" value={alerts.length} change="Live alerts this session" icon={AlertTriangle} color="orange" />
            </section>

            <section className="content-grid">
              <div className="panel telemetry-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Telemetry Overview</h3>
                    <p>Sensor activity across your infrastructure</p>
                  </div>
                  <button className="period-button">Last 2 hours <ChevronDown size={15} /></button>
                </div>
                <div className="chart-summary">
                  <div>
                    <span>Average sensor reading</span>
                    <strong>52.4 <small>units</small></strong>
                  </div>
                  <span className="chart-trend">↗ 8.2% vs previous period</span>
                </div>
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={telemetryData}>
                      <defs>
                        <linearGradient id="telemetryGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#263244" strokeDasharray="4 4" vertical={false} />
                      <XAxis dataKey="time" stroke="#718096" tickLine={false} axisLine={false} />
                      <YAxis stroke="#718096" tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{ background: '#151f30', border: '1px solid #29384d', borderRadius: 10 }}
                        labelStyle={{ color: '#a9b7ca' }}
                      />
                      <Area type="monotone" dataKey="value" stroke="#22d3ee" strokeWidth={2.5} fill="url(#telemetryGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="chart-footer">
                  <span><i className="legend-dot"></i> Sensor readings</span>
                  <span>Sample dashboard data</span>
                </div>
              </div>

              <div className="panel health-panel">
                <div className="panel-heading">
                  <div>
                    <h3>System Health</h3>
                    <p>Infrastructure status</p>
                  </div>
                  <ShieldCheck size={21} color="#34d399" />
                </div>
                <div className="health-score">
                  <div className="health-ring">
                    <div><strong>98<span>%</span></strong><small>Healthy</small></div>
                  </div>
                </div>
                <div className="health-details">
                  <HealthRow label="API Services" value="Operational" />
                  <HealthRow label="Database" value="Connected" />
                  <HealthRow label="WebSocket" value="Ready" />
                  <HealthRow label="Telemetry Engine" value="Standby" />
                </div>
              </div>
            </section>

            <section className="content-grid bottom-grid">
              <div className="panel devices-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Connected Devices</h3>
                    <p>Monitor your registered IoT sensors</p>
                  </div>
                  <button className="text-button" onClick={() => setActivePage('Devices')}>View all <span>→</span></button>
                </div>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr><th>DEVICE</th><th>LOCATION</th><th>READING</th><th>STATUS</th></tr>
                    </thead>
                    <tbody>
                      {devices.map((device) => (
                        <tr key={device.id}>
                          <td>
                            <div className="device-name"><div className="device-icon"><Gauge size={17} /></div><div><strong>{device.name}</strong><small>{device.id}</small></div></div>
                          </td>
                          <td>{device.location}</td>
                          <td><strong className="reading-value">{device.value} {device.unit}</strong></td>
                          <td><span className={`device-status ${device.status.toLowerCase()}`}><i></i>{device.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel alerts-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Recent Activity</h3>
                    <p>Latest system events</p>
                  </div>
                  <button className="text-button" onClick={() => setActivePage('Alerts')}>View all <span>→</span></button>
                </div>
                <div className="activity-list">
                  {alerts.map((alert, index) => (
                    <div className="activity-item" key={index}>
                      <div className={`activity-icon ${alert.level}`}>
                        {alert.level === 'warning' ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
                      </div>
                      <div className="activity-info">
                        <strong>{alert.title}</strong>
                        <span>{alert.device}</span>
                        <small>{alert.time}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <footer className="dashboard-footer">
              <span>© 2026 NexusFlow · IoT Telemetry Platform</span>
              <span><span className="status-dot"></span> Dashboard interface · Sample data</span>
            </footer>
          </div>
         
         ) : activePage === 'Devices' ? (
          <DevicesPage />
        ) : activePage === 'Analytics' ? (
          <AnalyticsPage />
        ) : activePage === 'Alerts' ? (
          <AlertsPage />
        ) : activePage === 'Workflow Builder' ? (
          <div className="dashboard-content">
            <WorkflowEditor />
          </div>
        ) : (
          <section className="placeholder-page">
            <div className="placeholder-icon">
              <Zap size={30} />
            </div>
            <h2>{activePage}</h2>
            <p>This section is part of the NexusFlow development plan.</p>
            <span>We'll build this module in a later step.</span>
            <button onClick={() => setActivePage('Overview')}>
              Back to Overview
            </button>
          </section>
        )}

      </main>
    </div>
  )
}

function StatCard({ title, value, change, icon: Icon, color }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <div className={`stat-icon ${color}`}><Icon size={20} /></div>
      </div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-change">{change}</span>
    </div>
  )
}

function HealthRow({ label, value }) {
  return (
    <div className="health-row">
      <span>{label}</span>
      <strong><i></i>{value}</strong>
    </div>
  )
}

export default App
