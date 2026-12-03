
import { Handle, Position } from '@xyflow/react'
import { BellRing } from 'lucide-react'

function AlertNode({ data, selected }) {
  return (
    <div className={`workflow-node alert-node ${selected ? 'selected' : ''}`}>
      <Handle type="target" position={Position.Left} />

      <div className="node-heading">
        <div className="node-icon alert-icon">
          <BellRing size={18} />
        </div>
        <div>
          <strong>Alert</strong>
          <span>OUTPUT ACTION</span>
        </div>
      </div>

      <div className="node-content">
        <span>Condition</span>
        <strong>{data.condition || 'Greater than'}</strong>

        <span>Threshold</span>
        <strong>{data.threshold ?? 50}</strong>

        <div className="node-reading">
          <span>Alert Status</span>
          <strong>{data.alertStatus || 'Standby'}</strong>
        </div>
      </div>

      <Handle type="source" position={Position.Right} />
    </div>
  )
}

export default AlertNode
