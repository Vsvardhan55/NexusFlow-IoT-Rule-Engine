
import { Router } from 'express'
import { getDatabase } from '../config/database.js'
import {
  startWorkflow,
  stopWorkflow,
  getRunningWorkflows,
} from '../services/workflowManager.js'

const router = Router()
// Get saved workflow alert history
router.get('/alerts', async (req, res, next) => {
  try {
    const db = getDatabase()

    const alerts = await db
      .collection('workflow_alerts')
      .find({})
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()

    res.json({
      success: true,
      count: alerts.length,
      data: alerts,
    })
  } catch (error) {
    next(error)
  }
})

// Save a workflow in MongoDB
router.post('/', async (req, res, next) => {
  try {
    const { workflowId = 'default', name = 'My Workflow', nodes, edges } = req.body

    // Basic validation
    if (
      typeof workflowId !== 'string' ||
      !workflowId.trim() ||
      !Array.isArray(nodes) ||
      !Array.isArray(edges)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid workflowId, nodes and edges are required.',
      })
    }

    // Validate node structure
    const validNodes = nodes.every(
      (node) =>
        node &&
        typeof node.id === 'string' &&
        typeof node.type === 'string' &&
        node.position &&
        Number.isFinite(node.position.x) &&
        Number.isFinite(node.position.y)
    )

    if (!validNodes) {
      return res.status(400).json({
        success: false,
        message: 'One or more workflow nodes are invalid.',
      })
    }

    // Validate edge references
    const nodeIds = new Set(nodes.map((node) => node.id))

    const validEdges = edges.every(
      (edge) =>
        edge &&
        typeof edge.source === 'string' &&
        typeof edge.target === 'string' &&
        nodeIds.has(edge.source) &&
        nodeIds.has(edge.target)
    )

    if (!validEdges) {
      return res.status(400).json({
        success: false,
        message: 'One or more workflow connections are invalid.',
      })
    }

    const db = getDatabase()
    const collection = db.collection('workflows')
    const now = new Date()

    await collection.updateOne(
      { workflowId },
      {
        $set: {
          name,
          nodes,
          edges,
          updatedAt: now,
        },
        $setOnInsert: {
          workflowId,
          createdAt: now,
        },
      },
      { upsert: true }
    )

    return res.status(200).json({
      success: true,
      message: 'Workflow saved successfully.',
      workflowId,
      nodeCount: nodes.length,
      edgeCount: edges.length,
    })
  } catch (error) {
    next(error)
  }
})

// Retrieve a saved workflow
router.get('/:workflowId', async (req, res, next) => {
  try {
    const db = getDatabase()

    const workflow = await db.collection('workflows').findOne({
      workflowId: req.params.workflowId,
    })

    if (!workflow) {
      return res.status(404).json({
        success: false,
        message: 'Workflow not found.',
      })
    }

    return res.status(200).json({
      success: true,
      data: workflow,
    })
  } catch (error) {
    next(error)
  }
})


// Start a saved workflow
router.post('/:workflowId/start', async (req, res) => {
  try {
    const io = req.app.get('io')
const result = await startWorkflow(req.params.workflowId, io)

    return res.status(200).json({
      success: true,
      message: 'Workflow started successfully.',
      data: result,
    })
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    })
  }
})

// Stop a running workflow
router.post('/:workflowId/stop', (req, res) => {
  try {
    const result = stopWorkflow(req.params.workflowId)

    return res.status(200).json({
      success: true,
      message: 'Workflow stopped successfully.',
      data: result,
    })
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    })
  }
})

// Get currently running workflows
router.get('/status/running', (_req, res) => {
  return res.status(200).json({
    success: true,
    data: getRunningWorkflows(),
  })
})


export default router
