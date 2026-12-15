
import test from 'node:test'
import assert from 'node:assert/strict'
import { Subject } from 'rxjs'

import { compileWorkflow } from '../src/services/workflowCompiler.js'
import { createWorkflowRuntime } from '../src/services/workflowRuntime.js'

function createTestWorkflow() {
  return {
    workflowId: 'multiple-chain-test',
    nodes: [
      {
        id: 'sensor-A',
        type: 'sensor',
        data: { deviceId: 'SENSOR-A', metric: 'Temperature' },
      },
      {
        id: 'filter-A',
        type: 'filter',
        data: { windowSize: 2 },
      },
      {
        id: 'alert-A',
        type: 'alert',
        data: { condition: 'Greater than', threshold: 15 },
      },
      {
        id: 'sensor-B',
        type: 'sensor',
        data: { deviceId: 'SENSOR-B', metric: 'Temperature' },
      },
      {
        id: 'filter-B',
        type: 'filter',
        data: { windowSize: 1 },
      },
      {
        id: 'alert-B',
        type: 'alert',
        data: { condition: 'Less than', threshold: 5 },
      },
    ],
    edges: [
      { id: 'edge-1', source: 'sensor-A', target: 'filter-A' },
      { id: 'edge-2', source: 'filter-A', target: 'alert-A' },
      { id: 'edge-3', source: 'sensor-B', target: 'filter-B' },
      { id: 'edge-4', source: 'filter-B', target: 'alert-B' },
    ],
  }
}

test('compiler creates two independent workflow chains', () => {
  const compiled = compileWorkflow(createTestWorkflow())

  assert.equal(compiled.chains.length, 2)

  assert.deepEqual(
    compiled.chains.map((chain) => chain.sourceId).sort(),
    ['sensor-A', 'sensor-B']
  )
})

test('runtime keeps moving averages independent between chains', () => {
  const compiled = compileWorkflow(createTestWorkflow())
  const telemetry = new Subject()
  const results = []

  const subscription = createWorkflowRuntime(
    compiled,
    telemetry
  ).subscribe((result) => results.push(result))

  telemetry.next({
    metadata: { deviceId: 'SENSOR-A', metric: 'Temperature' },
    value: 10,
    unit: 'C',
  })

  telemetry.next({
    metadata: { deviceId: 'SENSOR-B', metric: 'Temperature' },
    value: 4,
    unit: 'C',
  })

  telemetry.next({
    metadata: { deviceId: 'SENSOR-A', metric: 'Temperature' },
    value: 20,
    unit: 'C',
  })

  telemetry.next({
    metadata: { deviceId: 'SENSOR-B', metric: 'Temperature' },
    value: 7,
    unit: 'C',
  })

  telemetry.next({
    metadata: { deviceId: 'SENSOR-A', metric: 'Temperature' },
    value: 30,
    unit: 'C',
  })

  const sensorAResults = results.filter(
    (result) => result.metadata.deviceId === 'SENSOR-A'
  )

  const sensorBResults = results.filter(
    (result) => result.metadata.deviceId === 'SENSOR-B'
  )

  assert.equal(sensorAResults.length, 2)
  assert.equal(sensorBResults.length, 2)

  assert.equal(sensorAResults[0].movingAverage, 15)
  assert.equal(sensorAResults[1].movingAverage, 25)

  assert.equal(sensorAResults[0].alert.triggered, false)
  assert.equal(sensorAResults[1].alert.triggered, true)

  assert.equal(sensorBResults[0].movingAverage, 4)
  assert.equal(sensorBResults[1].movingAverage, 7)

  assert.equal(sensorBResults[0].alert.triggered, true)
  assert.equal(sensorBResults[1].alert.triggered, false)

  subscription.unsubscribe()
  telemetry.complete()
})

test('compiler rejects branching connections', () => {
  const workflow = createTestWorkflow()

  workflow.edges.push({
    id: 'edge-branch',
    source: 'sensor-A',
    target: 'alert-A',
  })

  assert.throws(() => compileWorkflow(workflow))
})
