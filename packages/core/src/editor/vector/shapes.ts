import type { SceneNode, VectorNetwork } from '@open-pencil/scene-graph'

import { pathToNetwork } from '#core/canvas/paths/network'
import type { SkiaRenderer } from '#core/canvas/renderer/skia'
import { makeLineSegmentPath } from '#core/canvas/strokes/line'

const VECTOR_EDIT_SHAPES: ReadonlySet<SceneNode['type']> = new Set([
  'VECTOR',
  'RECTANGLE',
  'ELLIPSE',
  'POLYGON',
  'STAR',
  'LINE'
])

/** Layers whose own outline can be edited point by point, without entering a container. */
export function isVectorEditShape(node: SceneNode): boolean {
  return !node.locked && VECTOR_EDIT_SHAPES.has(node.type)
}

/** The existing path, or the same outline the renderer draws for a basic shape. */
export function editableVectorNetwork(
  node: SceneNode,
  renderer: SkiaRenderer | null
): VectorNetwork | null {
  if (!isVectorEditShape(node)) return null
  if (node.type === 'VECTOR') return node.vectorNetwork
  if (!renderer) return null
  // A line edits its open centerline, not the closed outline of its visible stroke.
  const path =
    node.type === 'LINE' ? makeLineSegmentPath(renderer, node) : renderer.makeNodeShapePath(node)
  try {
    return pathToNetwork(renderer, path, { x: 0, y: 0 })
  } finally {
    path.delete()
  }
}
