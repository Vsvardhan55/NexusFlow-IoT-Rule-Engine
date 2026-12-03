
import { Handle, Position } from '@xyflow/react'
import { RadioTower } from 'lucide-react'

function SensorNode({ data, selected }) {
  return (
    <div className={`workflow-node sensor-node ${selected ? 'selected' : ''}`}>
      <Handle type="target" position={Position.Left} />

      <div className="node-heading">
        <div className="node-icon sensor-icon">
          <RadioTower size={18} />
        </div>
        <div>
          <strong>Sensor</strong>
          <span>INPUT SOURCE</span>
        </div>
        <span className="node-indicator"></span>
      </div>

      <div className="node-content">
        <span>Device ID</span>
        <strong>{data.deviceId || 'SENSOR-001'}</strong>

        <span>Metric</span>
        <strong>{data.metric || 'Temperature'}</strong>

        <div className="node-reading">
          <span>Latest Reading</span>
          <strong>{data.value ?? 28.4} {data.unit || '°C'}</strong>
        </div>
      </div>

      <Handle type="source" position={Position.Right} />
    </div>
  )
}

export default SensorNode
