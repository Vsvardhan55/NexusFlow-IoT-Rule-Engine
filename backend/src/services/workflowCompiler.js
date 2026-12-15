
const SUPPORTED_NODE_TYPES = new Set([
  'sensor',
  'filter',
  'alert',
])

const VALID_ALERT_CONDITIONS = new Set([
  'Greater than',
  'Less than',
  'Equal to',
])

export function compileWorkflow(workflow) {
  const { nodes, edges } = workflow || {}

  // 1. Validate graph structure
  if (!Array.isArray(nodes) || !Array.isArray(edges)) {
    throw new Error('Workflow must contain nodes and edges arrays.')
  }

  if (nodes.length === 0) {
    throw new Error('Workflow must contain at least one node.')
  }

  // 2. Validate node IDs and types
  const nodeMap = new Map()

  for (const node of nodes) {
    if (!node || typeof node.id !== 'string' || !node.id.trim()) {
      throw new Error('Every node must have a valid ID.')
    }

    if (nodeMap.has(node.id)) {
      throw new Error(`Duplicate node ID: ${node.id}`)
    }

    if (!SUPPORTED_NODE_TYPES.has(node.type)) {
      throw new Error(`Unsupported node type: ${node.type}`)
    }

    nodeMap.set(node.id, node)
  }

  // 3. Validate node configuration
  for (const node of nodes) {
    const data = node.data || {}

    if (node.type === 'filter') {
      if (!Number.isInteger(data.windowSize) || data.windowSize < 1) {
        throw new Error(
          `Filter ${node.id} must have a positive integer windowSize.`
        )
      }
    }

    if (node.type === 'alert') {
      if (!VALID_ALERT_CONDITIONS.has(data.condition)) {
        throw new Error(`Alert ${node.id} has an invalid condition.`)
      }

      if (!Number.isFinite(data.threshold)) {
        throw new Error(
          `Alert ${node.id} must have a numeric threshold.`
        )
      }
    }
  }

  // 4. Build graph connections
  const adjacency = new Map()
  const inDegree = new Map()
  const outDegree = new Map()
  const edgeSet = new Set()

  for (const id of nodeMap.keys()) {
    adjacency.set(id, [])
    inDegree.set(id, 0)
    outDegree.set(id, 0)
  }

  for (const edge of edges) {
    if (
      !edge ||
      typeof edge.source !== 'string' ||
      typeof edge.target !== 'string'
    ) {
      throw new Error('Every edge must have source and target IDs.')
    }

    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      throw new Error(
        `Edge references a missing node: ${edge.source} → ${edge.target}`
      )
    }

    if (edge.source === edge.target) {
      throw new Error('A node cannot connect to itself.')
    }

    const edgeKey = `${edge.source}->${edge.target}`

    if (edgeSet.has(edgeKey)) {
      throw new Error(`Duplicate connection: ${edgeKey}`)
    }

    edgeSet.add(edgeKey)
    adjacency.get(edge.source).push(edge.target)

    inDegree.set(edge.target, inDegree.get(edge.target) + 1)
    outDegree.set(edge.source, outDegree.get(edge.source) + 1)
  }

  // 5. Reject branching and shared nodes
  for (const node of nodes) {
    if (inDegree.get(node.id) > 1) {
      throw new Error(
        `Node ${node.id} cannot have multiple incoming connections.`
      )
    }

    if (outDegree.get(node.id) > 1) {
      throw new Error(
        `Node ${node.id} cannot have multiple outgoing connections.`
      )
    }
  }

  // 6. Find sensor source nodes
  const sources = nodes.filter(
    (node) => inDegree.get(node.id) === 0
  )

  if (
    sources.length === 0 ||
    sources.some((node) => node.type !== 'sensor')
  ) {
    throw new Error(
      'Every workflow source must be a sensor node.'
    )
  }

  // 7. Detect circular connections using topological sorting
  const remainingInDegree = new Map(inDegree)
  const queue = sources.map((node) => node.id)
  const executionOrder = []

  while (queue.length > 0) {
    const currentId = queue.shift()

    executionOrder.push(nodeMap.get(currentId))

    for (const nextId of adjacency.get(currentId)) {
      remainingInDegree.set(
        nextId,
        remainingInDegree.get(nextId) - 1
      )

      if (remainingInDegree.get(nextId) === 0) {
        queue.push(nextId)
      }
    }
  }

  if (executionOrder.length !== nodes.length) {
    throw new Error('Circular connection detected in workflow.')
  }

  // 8. Build independent execution chains
  const chains = []
  const visited = new Set()

  for (const source of sources) {
    const chain = []
    let currentId = source.id

    while (currentId) {
      if (visited.has(currentId)) {
        throw new Error(
          `Node ${currentId} is shared between workflow chains.`
        )
      }

      visited.add(currentId)

      const currentNode = nodeMap.get(currentId)
      chain.push(currentNode)

      const nextIds = adjacency.get(currentId)
      currentId = nextIds.length === 1 ? nextIds[0] : null
    }

    // Each chain must start with a sensor and end with an alert
    if (
      chain[0].type !== 'sensor' ||
      chain[chain.length - 1].type !== 'alert'
    ) {
      throw new Error(
        `Workflow chain starting at ${source.id} must end with an alert node.`
      )
    }

    // Only filters are allowed between sensor and alert
    const hasInvalidNode = chain.some((node, index) => {
      if (index === 0) return node.type !== 'sensor'
      if (index === chain.length - 1) return node.type !== 'alert'
      return node.type !== 'filter'
    })

    if (hasInvalidNode) {
      throw new Error(
        `Invalid node sequence in workflow chain starting at ${source.id}.`
      )
    }

    chains.push({
      sourceId: source.id,
      executionOrder: chain,
    })
  }

  // Ensure every node belongs to exactly one chain
  if (visited.size !== nodes.length) {
    throw new Error(
      'Every workflow node must belong to an independent Sensor-to-Alert chain.'
    )
  }

  // 9. Return the compiled execution plan
  return {
    chains,
    executionOrder,
    sources: sources.map((node) => node.id),
    edges,
    adjacency: Object.fromEntries(adjacency),
  }
}
