
import { Subject, takeUntil } from 'rxjs'
import { getDatabase } from '../config/database.js'
import { telemetrySubject } from './telemetryPipeline.js'
import { compileWorkflow } from './workflowCompiler.js'
import { createWorkflowRuntime } from './workflowRuntime.js'

const activeWorkflows = new Map()

export async function startWorkflow(workflowId, io) {
  if (activeWorkflows.has(workflowId)) {
    throw new Error('This workflow is already running.')
  }

  const workflow = await getDatabase()
    .collection('workflows')
    .findOne({ workflowId })

  if (!workflow) {
    throw new Error('Workflow not found.')
  }

  const compiled = compileWorkflow(workflow)

  // Create independent RxJS pipelines for all workflow chains.
  const output = createWorkflowRuntime(compiled, telemetrySubject)

  const workflowStop = new Subject()

  const subscription = output.pipe(
    takeUntil(workflowStop)
).subscribe({
  next: async (result) => {
    if (result.alert?.triggered) {
      const alertPayload = {
        workflowId,
        deviceId: result.metadata?.deviceId,
        metric: result.metadata?.metric,
        value: result.value,
        movingAverage: result.movingAverage,
        unit: result.unit,
        alert: result.alert,
        timestamp: result.timestamp,
        emittedAt: new Date().toISOString(),
      }

      console.log(`[WORKFLOW ALERT] ${workflowId}`, alertPayload)

      try {
        const db = getDatabase()

        await db.collection('workflow_alerts').insertOne({
          ...alertPayload,
          createdAt: new Date(),
        })
      } catch (error) {
        console.error('Failed to save workflow alert:', error)
      }

      if (io) {
        io.emit('workflow:alert', alertPayload)
      }
    }
  },
    error: (error) => {
      console.error(`[WORKFLOW ERROR] ${workflowId}:`, error.message)
      activeWorkflows.delete(workflowId)
    },
    complete: () => {
      activeWorkflows.delete(workflowId)
    },
  })

  activeWorkflows.set(workflowId, {
    subscription,
    workflowStop,
  })

  return {
    workflowId,
    status: 'running',
    executionOrder: compiled.executionOrder.map((node) => node.id),
    chains: compiled.chains.map((chain) => ({
      sourceId: chain.sourceId,
      executionOrder: chain.executionOrder.map((node) => node.id),
    })),
  }
}

export function stopWorkflow(workflowId) {
  const active = activeWorkflows.get(workflowId)

  if (!active) {
    throw new Error('Workflow is not running.')
  }

  active.workflowStop.next()
  active.workflowStop.complete()
  active.subscription.unsubscribe()
  activeWorkflows.delete(workflowId)

  return {
    workflowId,
    status: 'stopped',
  }
}

export function getRunningWorkflows() {
  return [...activeWorkflows.keys()]
}

export function stopAllWorkflows() {
  for (const workflowId of activeWorkflows.keys()) {
    stopWorkflow(workflowId)
  }
}
