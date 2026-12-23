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

  const selectedNode = nodes.find((node) => node.id === selectedNodeId)

  useEffect(() => {
    const fetchRegisteredDevices = async () => {
      try {
        const response = await axios.get('http://localhost:5000/api/devices')
        setRegisteredDevices(response.data.data || [])
      } catch (error) {
        console.error('Unable to fetch registered devices:', error)
        setSaveMessage('Unable to load registered devices.')
      }
    }

    fetchRegisteredDevices()
  }, [])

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

    localStorage.setItem(
      'nexusflow-workflow',
      JSON.stringify({ nodes, edges })
    )
  }, [nodes, edges, isLoaded])

  const startWorkflow = async () => {
    try {
      setIsExecuting(true)
      setExecutionStatus('Starting...')
      setSaveMessage('')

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
      setIsExecuting(true)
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
    } finally {
      setIsExecuting(false)
    }
  }

  const saveWorkflowToBackend = async () => {
    try {
      setIsSaving(true)
      setSaveMessage('')

      if (!Array.isArray(nodes) || !Array.isArray(edges)) {
        throw new Error('Nodes and edges must be arrays.')
      }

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

        if (node.type === 'sensor') {
          if (
            typeof node.data.deviceId !== 'string' ||
            !node.data.deviceId.trim()
          ) {
            throw new Error(`Sensor ${node.id}: Device ID is required.`)
          }

          if (
            !['Temperature', 'Humidity', 'Pressure', 'Voltage'].includes(
              node.data.metric
            )
          ) {
            throw new Error(`Sensor ${node.id}: Invalid metric.`)
          }
        }

        if (node.type === 'filter') {
          const windowSize = Number(node.data.windowSize)

          if (!Number.isInteger(windowSize) || windowSize < 1) {
            throw new Error(
              `Filter ${node.id}: Window Size must be a positive integer.`
            )
          }
        }

        if (node.type === 'alert') {
          if (
            !['Greater than', 'Less than', 'Equal to'].includes(
              node.data.condition
            )
          ) {
            throw new Error(`Alert ${node.id}: Invalid condition.`)
          }

          if (
            node.data.threshold === '' ||
            node.data.threshold === null ||
            node.data.threshold === undefined ||
            !Number.isFinite(Number(node.data.threshold))
          ) {
            throw new Error(`Alert ${node.id}: Threshold must be a valid number.`)
          }
        }

        nodeIds.add(node.id)
      }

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
          throw new Error(
            'Invalid edge structure or missing node connection.'
          )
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

      const workflow = {
        workflowId: 'nexusflow-main',
        name: 'Temperature Monitoring Workflow',
        nodes: JSON.parse(JSON.stringify(nodes)),
        edges: JSON.parse(JSON.stringify(edges)),
      }

      const serializedWorkflow = JSON.stringify(workflow)
      JSON.parse(serializedWorkflow)

      const response = await axios.post(
        'http://localhost:5000/api/workflows',
        workflow
      )

      setSaveMessage(
        response.data.message || 'Workflow saved successfully!'
      )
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

      if (
        !workflow ||
        !Array.isArray(workflow.nodes) ||
        !Array.isArray(workflow.edges)
      ) {
        throw new Error('The saved workflow has an invalid format.')
      }

      setNodes(workflow.nodes)
      setEdges(workflow.edges)
      setSelectedNodeId(null)
      setSelectedEdgeId(null)
      setSaveMessage('Workflow loaded successfully!')
    } catch (error) {
      console.error('Workflow loading failed:', error)
      setSaveMessage(
        error.response?.data?.message ||
        error.message ||
        'Unable to load workflow.'
      )
    }
  }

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
          currentEdges
        )
      )
      setSelectedEdgeId(null)
    },
    [setEdges]
  )

  const addNode = (type) => {
    const id = `${type}-${Date.now()}`

    const nodeData = {
      sensor: {
        deviceId: '',
        metric: 'Temperature',
        value: 25,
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

    setSelectedNodeId(id)
    setSelectedEdgeId(null)
  }

  const handleNodeClick = useCallback((event, node) => {
    setSelectedNodeId(node.id)
    setSelectedEdgeId(null)
  }, [])

  const handleEdgeClick = useCallback((event, edge) => {
    setSelectedEdgeId(edge.id)
    setSelectedNodeId(null)
  }, [])

  const handlePaneClick = useCallback(() => {
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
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
      'Are you sure you want to delete this node? Its connections will also be removed.'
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
    setSelectedEdgeId(null)
    setSaveMessage('Node and its connections deleted. Save the workflow to persist this change.')
  }

  const handleDeleteSelectedEdge = () => {
    if (!selectedEdgeId) {
      setSaveMessage('Select a connection line first.')
      return
    }

    const confirmed = window.confirm(
      'Are you sure you want to delete this connection?'
    )

    if (!confirmed) return

    setEdges((currentEdges) =>
      currentEdges.filter((edge) => edge.id !== selectedEdgeId)
    )

    setSelectedEdgeId(null)
    setSaveMessage('Connection deleted. Save the workflow to persist this change.')
  }

  const handleReset = () => {
    const confirmed = window.confirm(
      'Reset workflow to its original state?'
    )

    if (!confirmed) return

    setNodes(initialNodes)
    setEdges(initialEdges)
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
    setSaveMessage('Workflow reset. Save the workflow to persist this change.')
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

          <button onClick={loadWorkflowFromBackend} disabled={isSaving}>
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
            disabled={isExecuting || executionStatus !== 'Running'}
          >
            Stop Workflow
          </button>

          <button onClick={handleReset}>Reset</button>
        </div>

        <p>
          Execution Status: <strong>{executionStatus}</strong>
        </p>

        {saveMessage && (
          <p className="workflow-save-message" role="status">
            {saveMessage}
          </p>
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
          onEdgeClick={handleEdgeClick}
          onPaneClick={handlePaneClick}
          defaultEdgeOptions={{
            type: 'smoothstep',
            animated: true,
            selectable: true,
            style: { stroke: '#22d3ee', strokeWidth: 2 },
          }}
          fitView
          fitViewOptions={{ padding: 0.2 }}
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

      {selectedEdgeId && (
        <div className="edge-actions" style={{ margin: '15px 0' }}>
          <p>Connection selected.</p>
          <button
            onClick={handleDeleteSelectedEdge}
            style={{
              backgroundColor: '#dc2626',
              color: 'white',
              padding: '10px 16px',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Delete Selected Connection
          </button>
        </div>
      )}

      {selectedNode && (
        <aside className="node-config-panel">
          <h3>Node Configuration</h3>
          <p>Selected: {selectedNode.type}</p>

          {selectedNode.type === 'sensor' && (
            <>
              <label>Registered Device</label>
              <select
                value={selectedNode.data.deviceId || ''}
                onChange={(event) => {
                  const selectedDevice = registeredDevices.find(
                    (device) => device.deviceId === event.target.value
                  )

                  updateNodeData('deviceId', event.target.value)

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

              {registeredDevices.length === 0 && (
                <p>No registered devices found. Register a device first.</p>
              )}

              <label>Metric</label>
              <select
                value={selectedNode.data.metric || 'Temperature'}
                onChange={(event) =>
                  updateNodeData('metric', event.target.value)
                }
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
                step="1"
                value={selectedNode.data.windowSize ?? 10}
                onChange={(event) =>
                  updateNodeData(
                    'windowSize',
                    event.target.value === ''
                      ? ''
                      : Math.max(1, Number(event.target.value))
                  )
                }
              />
            </>
          )}

          {selectedNode.type === 'alert' && (
            <>
              <label>Condition</label>
              <select
                value={selectedNode.data.condition || 'Greater than'}
                onChange={(event) =>
                  updateNodeData('condition', event.target.value)
                }
              >
                <option>Greater than</option>
                <option>Less than</option>
                <option>Equal to</option>
              </select>

              <label>Threshold</label>
              <input
                type="number"
                value={selectedNode.data.threshold ?? 50}
                onChange={(event) =>
                  updateNodeData(
                    'threshold',
                    event.target.value === '' ? '' : Number(event.target.value)
                  )
                }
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
