
import { Handle, Position } from '@xyflow/react'
import { Filter } from 'lucide-react'

function FilterNode({ data, selected }) {
  return (
    <div className={`workflow-node filter-node ${selected ? 'selected' : ''}`}>
      <Handle type="target" position={Position.Left} />

      <div className="node-heading">
        <div className="node-icon filter-icon">
          <Filter size={18} />
        </div>
        <div>
          <strong>Moving Average</strong>
          <span>PROCESSING NODE</span>
        </div>
      </div>

      <div className="node-content">
        <span>Window Size</span>
        <strong>{data.windowSize || 10} samples</strong>

        <span>Algorithm</span>
        <strong>Arithmetic Mean</strong>

        <div className="node-reading">
          <span>Filtered Output</span>
          <strong>{data.output ?? 'Waiting...'}</strong>
        </div>
      </div>

      <Handle type="source" position={Position.Right} />
    </div>
  )
}

export default FilterNode
