
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
} from '@xyflow/react'

import SensorNode from './SensorNode'
import FilterNode from './FilterNode'
import AlertNode from './AlertNode'

const nodeTypes = {
  sensor: SensorNode,
  filter: FilterNode,
  alert: AlertNode,
}

const initialNodes = [
  {
    id: 'sensor-1',
    type: 'sensor',
    position: { x: 80, y: 150 },
    data: {
      deviceId: 'SENSOR-001',
      metric: 'Temperature',
      value: 28.4,
      unit: '°C',
    },
  },
  {
    id: 'filter-1',
    type: 'filter',
    position: { x: 390, y: 150 },
    data: {
      windowSize: 10,
      output: '27.9 °C',
    },
  },
  {
    id: 'alert-1',
    type: 'alert',
    position: { x: 700, y: 150 },
    data: {
      condition: 'Greater than',
      threshold: 50,
      alertStatus: 'Standby',
    },
  },
]

const initialEdges = [
  {
    id: 'sensor-filter',
    source: 'sensor-1',
    target: 'filter-1',
    type: 'smoothstep',
    animated: true,
    style: { stroke: '#22d3ee', strokeWidth: 2 },
  },
  {
    id: 'filter-alert',
    source: 'filter-1',
    target: 'alert-1',
    type: 'smoothstep',
    animated: true,
    style: { stroke: '#22d3ee', strokeWidth: 2 },
  },
]

function WorkflowEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [registeredDevices, setRegisteredDevices] = useState([])
  const [selectedNodeId, setSelectedNodeId] = useState(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState(null)
  const [isLoaded, setIsLoaded] = useState(false)

const [isSaving, setIsSaving] = useState(false)
const [saveMessage, setSaveMessage] = useState('')
const [executionStatus, setExecutionStatus] = useState('Stopped')
const [isExecuting, setIsExecuting] = useState(false)

const startWorkflow = async () => {
  try {
    setIsExecuting(true)
    setExecutionStatus('Starting...')

    await axios.post(
      'http://localhost:5000/api/workflows/nexusflow-main/start'
    )

    setExecutionStatus('Running')
    setSaveMessage('Workflow started successfully!')
  } catch (error) {
    setExecutionStatus('Error')
    setSaveMessage(
      error.response?.data?.message || 'Unable to start workflow.'
    )
  } finally {
    setIsExecuting(false)
  }
}

const stopWorkflow = async () => {
  try {
    await axios.post(
      'http://localhost:5000/api/workflows/nexusflow-main/stop'
    )

    setExecutionStatus('Stopped')
    setSaveMessage('Workflow stopped successfully!')
  } catch (error) {
    setExecutionStatus('Error')
    setSaveMessage(
      error.response?.data?.message || 'Unable to stop workflow.'
    )
  }
}

useEffect(() => {
  const fetchRegisteredDevices = async () => {
    try {
      const response = await axios.get(
        'http://localhost:5000/api/devices'
      )

      setRegisteredDevices(response.data.data || [])
    } catch (error) {
      console.error('Unable to fetch registered devices:', error)
    }
  }

  fetchRegisteredDevices()
}, [])


const saveWorkflowToBackend = async () => {
  try {
    setIsSaving(true)
    setSaveMessage('')

    // Validate arrays
    if (!Array.isArray(nodes) || !Array.isArray(edges)) {
      throw new Error('Nodes and edges must be arrays.')
    }

    // Validate node structure
    const nodeIds = new Set()

    for (const node of nodes) {
      if (
        !node ||
        typeof node.id !== 'string' ||
        !node.id.trim() ||
        typeof node.type !== 'string' ||
        !node.type.trim() ||
        !node.position ||
        !Number.isFinite(node.position.x) ||
        !Number.isFinite(node.position.y) ||
        !node.data ||
        typeof node.data !== 'object' ||
        Array.isArray(node.data)
      ) {
        throw new Error('Invalid node structure.')
      }

      if (nodeIds.has(node.id)) {
        throw new Error(`Duplicate node ID: ${node.id}`)
      }

     if (!['sensor', 'filter', 'alert'].includes(node.type)) {
  throw new Error(`Unsupported node type: ${node.type}`)
}

// Validate Sensor configuration
if (node.type === 'sensor') {
  if (!node.data.deviceId?.trim()) {
    throw new Error(`Sensor ${node.id}: Device ID is required.`)
  }

  if (!['Temperature', 'Humidity', 'Pressure', 'Voltage'].includes(node.data.metric)) {
    throw new Error(`Sensor ${node.id}: Invalid metric.`)
  }
}

// Validate Filter configuration
if (node.type === 'filter') {
  const windowSize = Number(node.data.windowSize)

  if (!Number.isInteger(windowSize) || windowSize < 1) {
    throw new Error(`Filter ${node.id}: Window Size must be a positive integer.`)
  }
}

// Validate Alert configuration
if (node.type === 'alert') {
  if (!['Greater than', 'Less than', 'Equal to'].includes(node.data.condition)) {
    throw new Error(`Alert ${node.id}: Invalid condition.`)
  }

  if (!Number.isFinite(Number(node.data.threshold))) {
    throw new Error(`Alert ${node.id}: Threshold must be a valid number.`)
  }
}

nodeIds.add(node.id)
    }

    // Validate edge structure
    const edgeIds = new Set()
    const connections = new Set()

    for (const edge of edges) {
      if (
        !edge ||
        typeof edge.id !== 'string' ||
        !edge.id.trim() ||
        !nodeIds.has(edge.source) ||
        !nodeIds.has(edge.target)
      ) {
        throw new Error('Invalid edge structure or missing node connection.')
      }

      if (edge.source === edge.target) {
        throw new Error('A node cannot connect to itself.')
      }

      if (edgeIds.has(edge.id)) {
        throw new Error(`Duplicate edge ID: ${edge.id}`)
      }

      const connectionKey = `${edge.source}->${edge.target}`

      if (connections.has(connectionKey)) {
        throw new Error('Duplicate workflow connection detected.')
      }

      edgeIds.add(edge.id)
      connections.add(connectionKey)
    }

    // Create a clean JSON snapshot
    const workflow = {
      workflowId: 'nexusflow-main',
      name: 'Temperature Monitoring Workflow',
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    }

    // Verify JSON serialization
    const serializedWorkflow = JSON.stringify(workflow)
    JSON.parse(serializedWorkflow)

    // Save to backend
    const response = await axios.post(
      'http://localhost:5000/api/workflows',
      workflow
    )

    setSaveMessage(response.data.message || 'Workflow saved successfully!')
  } catch (error) {
    console.error('Workflow save failed:', error)
    setSaveMessage(
      error.response?.data?.message ||
      error.message ||
      'Unable to save workflow.'
    )
  } finally {
    setIsSaving(false)
  }
}


const loadWorkflowFromBackend = async () => {
  try {
    setSaveMessage('Loading workflow...')

    const response = await axios.get(
      'http://localhost:5000/api/workflows/nexusflow-main'
    )

    const workflow = response.data.data

    setNodes(workflow.nodes)
    setEdges(workflow.edges)
    setSelectedNodeId(null)

    setSaveMessage('Workflow loaded successfully!')
  } catch (error) {
    console.error('Workflow loading failed:', error)

    setSaveMessage(
      error.response?.data?.message || 'Unable to load workflow.'
    )
  }
}
useEffect(() => {
  const savedWorkflow = localStorage.getItem('nexusflow-workflow')

  if (savedWorkflow) {
    try {
      const workflow = JSON.parse(savedWorkflow)

      if (Array.isArray(workflow.nodes) && Array.isArray(workflow.edges)) {
        setNodes(workflow.nodes)
        setEdges(workflow.edges)
      }
    } catch (error) {
      console.error('Unable to load saved workflow:', error)
    }
  }

  setIsLoaded(true)
}, [setNodes, setEdges])
useEffect(() => {
  if (!isLoaded) return

  const workflow = {
    nodes,
    edges,
  }

  localStorage.setItem(
    'nexusflow-workflow',
    JSON.stringify(workflow)
  )
}, [nodes, edges, isLoaded])

const selectedNode = nodes.find(
  (node) => node.id === selectedNodeId
)

  const onConnect = useCallback(
    (connection) => {
      setEdges((currentEdges) =>
        addEdge(
          {
            ...connection,
            type: 'smoothstep',
            animated: true,
            style: { stroke: '#22d3ee', strokeWidth: 2 },
          },
          currentEdges,
        ),
      )
    },
    [setEdges],
  )

  const addNode = (type) => {
    const id = `${type}-${Date.now()}`

    const nodeData = {
      sensor: {
        deviceId: 'SENSOR-NEW',
        metric: 'Temperature',
        value: 25.0,
        unit: '°C',
      },
      filter: {
        windowSize: 10,
        output: 'Waiting...',
      },
      alert: {
        condition: 'Greater than',
        threshold: 50,
        alertStatus: 'Standby',
      },
    }

    setNodes((currentNodes) => [
      ...currentNodes,
      {
        id,
        type,
        position: {
          x: 150 + currentNodes.length * 35,
          y: 350 + (currentNodes.length % 3) * 35,
        },
        data: nodeData[type],
      },
    ])
  }

 const handleNodeClick = useCallback((event, node) => {
  setSelectedNodeId(node.id)
}, [])

const updateNodeData = (field, value) => {
  setNodes((currentNodes) =>
    currentNodes.map((node) =>
      node.id === selectedNodeId
        ? {
            ...node,
            data: {
              ...node.data,
              [field]: value,
            },
          }
        : node
    )
  )
}

const handleDeleteSelectedNode = () => {
  if (!selectedNodeId) return

  const confirmed = window.confirm(
    'Are you sure you want to delete this node?'
  )

  if (!confirmed) return

  setNodes((currentNodes) =>
    currentNodes.filter((node) => node.id !== selectedNodeId)
  )

  setEdges((currentEdges) =>
    currentEdges.filter(
      (edge) =>
        edge.source !== selectedNodeId &&
        edge.target !== selectedNodeId
    )
  )

  setSelectedNodeId(null)
  setSaveMessage('Node deleted successfully.')
}


const handleDeleteSelectedEdge = () => {
  if (!selectedEdgeId) {
    setSaveMessage('Please select a connection first.')
    return
  }

  setEdges((currentEdges) =>
    currentEdges.filter((edge) => edge.id !== selectedEdgeId)
  )

  setSelectedEdgeId(null)
  setSaveMessage('Connection deleted successfully.')
}


  return (
    <section className="workflow-editor">
      <div className="workflow-toolbar">
        <div>
          <h2>Workflow Canvas</h2>
          <p>Drag nodes and connect them to build your IoT pipeline.</p>
        </div>

        <div className="workflow-actions">
  <button onClick={() => addNode('sensor')}>+ Sensor</button>
  <button onClick={() => addNode('filter')}>+ Filter</button>
  <button onClick={() => addNode('alert')}>+ Alert</button>

  <button onClick={saveWorkflowToBackend} disabled={isSaving}>
  {isSaving ? 'Saving...' : 'Save Workflow'}
   </button>
   <button onClick={loadWorkflowFromBackend}>
  Load Workflow
</button>

      <button
        onClick={startWorkflow}
        disabled={isExecuting || executionStatus === 'Running'}
      >
        {isExecuting ? 'Starting...' : 'Start Workflow'}
      </button>

      <button
        onClick={stopWorkflow}
        disabled={executionStatus !== 'Running'}
      >
        Stop Workflow
      </button>

  <button
    onClick={() => {
      if (window.confirm('Reset workflow to its original state?')) {
        setNodes(initialNodes)
        setEdges(initialEdges)
        setSelectedNodeId(null)
      }
    }}
  >
    Reset
  </button>
    </div>

    <p>
      Execution Status: <strong>{executionStatus}</strong>
    </p>

    {saveMessage && (
      <p className="workflow-save-message">{saveMessage}</p>
    )}
      </div>

      <div className="workflow-canvas">
  <ReactFlow
    nodes={nodes}
    edges={edges}
    nodeTypes={nodeTypes}
    onNodesChange={onNodesChange}
    onEdgesChange={onEdgesChange}
    onConnect={onConnect}
    onNodeClick={handleNodeClick}
    defaultEdgeOptions={{
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#22d3ee', strokeWidth: 2 },
    }}
    fitView
    fitViewOptions={{ padding: 0.2 }}
    deleteKeyCode={['Backspace', 'Delete']}
    snapToGrid
    snapGrid={[15, 15]}
  >
    <Background
      variant={BackgroundVariant.Dots}
      gap={20}
      size={1}
      color="#334155"
    />
    <Controls />
    <MiniMap
      nodeColor={(node) => {
        if (node.type === 'sensor') return '#06b6d4'
        if (node.type === 'filter') return '#8b5cf6'
        if (node.type === 'alert') return '#f59e0b'
        return '#64748b'
      }}
      maskColor="rgba(10, 17, 30, 0.75)"
    />
  </ReactFlow>
</div>

      {selectedNode && (
  <aside className="node-config-panel">
    <h3>Node Configuration</h3>
    <p>Selected: {selectedNode.type}</p>

    {selectedNode.type === 'sensor' && (
      <>
        <label>Registered Device</label>

<select
  value={selectedNode.data.deviceId || ''}
  onChange={(e) => {
    const selectedDevice = registeredDevices.find(
      (device) => device.deviceId === e.target.value
    )

    updateNodeData('deviceId', e.target.value)

    if (selectedDevice) {
      updateNodeData('location', selectedDevice.location)
      updateNodeData('deviceName', selectedDevice.name)
    }
  }}
>
  <option value="">Select a registered device</option>

  {registeredDevices.map((device) => (
    <option key={device.deviceId} value={device.deviceId}>
      {device.deviceId} - {device.name}
    </option>
  ))}
</select>

        <label>Metric</label>
       <select
  value={selectedNode.data.metric || 'Temperature'}
  onChange={(e) => updateNodeData('metric', e.target.value)}
>
  <option>Temperature</option>
  <option>Humidity</option>
  <option>Pressure</option>
  <option>Voltage</option>
</select>
      </>
    )}

    {selectedNode.type === 'filter' && (
      <>
        <label>Window Size</label>
       <input
  type="number"
  min="1"
  value={selectedNode.data.windowSize ?? 10}
  onChange={(e) =>
    updateNodeData('windowSize', Math.max(1, Number(e.target.value)))
  }
/>
      </>
    )}

    {selectedNode.type === 'alert' && (
      <>
        <label>Condition</label>
       <select
  value={selectedNode.data.condition || 'Greater than'}
  onChange={(e) => updateNodeData('condition', e.target.value)}
>
  <option>Greater than</option>
  <option>Less than</option>
  <option>Equal to</option>
</select>

        <label>Threshold</label>
       <input
  type="number"
  value={selectedNode.data.threshold ?? 50}
  onChange={(e) => updateNodeData('threshold', Number(e.target.value))}
/>
      </>
    )}


    <button
  onClick={handleDeleteSelectedNode}
  style={{
    backgroundColor: '#dc2626',
    color: 'white',
    padding: '10px',
    borderRadius: '6px',
    border: 'none',
    cursor: 'pointer',
  }}
>
  Delete Selected Node
</button>

    <button onClick={() => setSelectedNodeId(null)}>
      Close Settings
    </button>
  </aside>
)}

    </section>
  )
}

export default WorkflowEditor
