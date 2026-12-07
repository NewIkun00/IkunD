import type { SceneGraph } from '@open-pencil/scene-graph'
import { paintOrder } from '@open-pencil/scene-graph/layout'

import type { NodeEditLayer } from './types'

/** Keeps path previews in the document's paint order, regardless of selection order. */
export function layersInPaintOrder(graph: SceneGraph, layers: NodeEditLayer[]): NodeEditLayer[] {
  const ordered = layers.map((layer) => {
    const order: number[] = []
    let node = graph.getNode(layer.nodeId)
    while (node?.parentId) {
      const parent = graph.getNode(node.parentId)
      if (!parent) break
      order.push(paintOrder(parent).indexOf(node.id))
      node = parent
    }
    return { layer, order: order.toReversed() }
  })
  return ordered
    .toSorted((a, b) => {
      for (let index = 0; index < Math.min(a.order.length, b.order.length); index++) {
        const difference = a.order[index] - b.order[index]
        if (difference) return difference
      }
      return a.order.length - b.order.length
    })
    .map((item) => item.layer)
}
