
import { filter, map, merge, scan } from 'rxjs'

function createChainRuntime(executionOrder, telemetryStream) {
  if (!Array.isArray(executionOrder) || executionOrder.length < 2) {
    throw new Error('A valid Sensor-to-Alert chain is required.')
  }

  if (
    executionOrder[0].type !== 'sensor' ||
    executionOrder[executionOrder.length - 1].type !== 'alert'
  ) {
    throw new Error('Workflow chain must start with a sensor and end with an alert.')
  }

  if (executionOrder.some((node, index) => {
    if (index === 0) return node.type !== 'sensor'
    if (index === executionOrder.length - 1) return node.type !== 'alert'
    return node.type !== 'filter'
  })) {
    throw new Error('Only Sensor → Filter → Alert chains are supported.')
  }

  const sensor = executionOrder[0]
  const deviceId = String(sensor.data?.deviceId || '').trim()
  const metric = String(sensor.data?.metric || '').trim()

  if (!deviceId || !metric) {
    throw new Error(`Sensor ${sensor.id} needs deviceId and metric.`)
  }

  let stream = telemetryStream.pipe(
    filter((reading) =>
      reading.metadata?.deviceId === deviceId &&
      reading.metadata?.metric === metric
    )
  )

  for (const node of executionOrder) {
    if (node.type === 'filter') {
      const windowSize = node.data.windowSize

      stream = stream.pipe(
        scan((state, reading) => {
          const values = [...state.values, reading.value].slice(-windowSize)

          return {
            values,
            reading,
            average: values.reduce((sum, value) => sum + value, 0) / values.length
          }
        }, { values: [], reading: null, average: 0 }),

        filter((state) => state.values.length === windowSize),

        map((state) => ({
          ...state.reading,
          originalValue: state.reading.value,
          value: state.average,
          movingAverage: state.average,
          windowSize
        }))
      )
    }

    if (node.type === 'alert') {
      const { condition, threshold } = node.data

      stream = stream.pipe(
        map((reading) => {
          let triggered = false

          if (condition === 'Greater than') {
            triggered = reading.value > threshold
          } else if (condition === 'Less than') {
            triggered = reading.value < threshold
          } else if (condition === 'Equal to') {
            triggered = reading.value === threshold
          }

          return {
            ...reading,
            alert: {
              nodeId: node.id,
              condition,
              threshold,
              triggered
            }
          }
        })
      )
    }
  }

  return stream
}

export function createWorkflowRuntime(compiledWorkflow, telemetryStream) {
  const { chains } = compiledWorkflow

  if (!Array.isArray(chains) || chains.length === 0) {
    throw new Error('A valid compiled workflow with chains is required.')
  }

  const chainStreams = chains.map((chain) =>
    createChainRuntime(chain.executionOrder, telemetryStream)
  )

  return merge(...chainStreams)
}
