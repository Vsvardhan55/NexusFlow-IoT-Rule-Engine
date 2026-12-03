
import { useCallback } from 'react'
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
        </div>
      </div>

      <div className="workflow-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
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
    </section>
  )
}

export default WorkflowEditor
