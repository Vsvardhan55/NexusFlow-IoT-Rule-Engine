
import { useState } from 'react'
import './socket'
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

const devices = [
  { name: 'Temperature Sensor', id: 'TEMP-001', location: 'Plant A', value: '28.4', unit: '°C', status: 'Online' },
  { name: 'Vibration Sensor', id: 'VIB-002', location: 'Plant B', value: '42.8', unit: 'mm/s', status: 'Online' },
  { name: 'Pressure Sensor', id: 'PRS-003', location: 'Plant A', value: '6.2', unit: 'bar', status: 'Online' },
  { name: 'Humidity Sensor', id: 'HUM-004', location: 'Plant C', value: '—', unit: '%', status: 'Offline' },
]

const alerts = [
  { title: 'High vibration detected', device: 'VIB-002 · Plant B', time: '2 min ago', level: 'warning' },
  { title: 'Device connection restored', device: 'PRS-003 · Plant A', time: '18 min ago', level: 'success' },
  { title: 'Temperature threshold approaching', device: 'TEMP-001 · Plant A', time: '35 min ago', level: 'warning' },
]

function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [menuOpen, setMenuOpen] = useState(false)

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
                {item.name === 'Alerts' && <span className="nav-count">3</span>}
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
              <StatCard title="Total Devices" value="128" change="+12 this month" icon={Cpu} color="blue" />
              <StatCard title="Active Devices" value="116" change="90.6% uptime" icon={Wifi} color="green" />
              <StatCard title="Active Workflows" value="24" change="All workflows ready" icon={Workflow} color="purple" />
              <StatCard title="Active Alerts" value="03" change="2 require attention" icon={AlertTriangle} color="orange" />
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
