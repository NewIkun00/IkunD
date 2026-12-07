import type { SceneGraph, VectorNetwork } from '@open-pencil/scene-graph'
import { computeImageHash } from '@open-pencil/scene-graph/images'

// The browser loads this module itself; keep runtime imports browser-safe.
const STRAIGHT = { x: 0, y: 0 }
const TRIANGLE: VectorNetwork = {
  vertices: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 50, y: 100 }
  ],
  segments: [
    { start: 0, end: 1, tangentStart: STRAIGHT, tangentEnd: STRAIGHT },
    { start: 1, end: 2, tangentStart: STRAIGHT, tangentEnd: STRAIGHT },
    { start: 2, end: 0, tangentStart: STRAIGHT, tangentEnd: STRAIGHT }
  ],
  regions: [{ windingRule: 'NONZERO', loops: [[0, 1, 2]] }]
}

/** A component holding a triangle, and an instance of it, whose copy draws the component's path. */
export function createComponentVectorScene(graph: SceneGraph, pageId: string) {
  const card = graph.createNode('COMPONENT', pageId, { x: 100, y: 100, width: 120, height: 120 })
  const vector = graph.createNode('VECTOR', card.id, {
    x: 10,
    y: 10,
    width: 100,
    height: 100,
    vectorNetwork: structuredClone(TRIANGLE)
  })
  const instance = graph.createInstance(card.id, pageId, { x: 300, y: 100 })
  const copy = instance ? graph.getChildren(instance.id)[0] : undefined
  if (!copy) throw new Error('Expected an instance copy')
  return { vector: vector.id, copy: copy.id }
}

/** A straight line from (100, 100) to (200, 100). */
export function createLineScene(graph: SceneGraph, pageId: string) {
  const line = graph.createNode('VECTOR', pageId, {
    name: 'Line',
    x: 100,
    y: 100,
    width: 100,
    height: 1,
    vectorNetwork: {
      vertices: [
        { x: 0, y: 0 },
        { x: 100, y: 0 }
      ],
      segments: [{ start: 0, end: 1, tangentStart: STRAIGHT, tangentEnd: STRAIGHT }],
      regions: []
    }
  })
  return { line: line.id }
}

/** Three separate layers with different paints, including a real image fill. */
export async function createMixedPathScene(graph: SceneGraph, pageId: string) {
  const tile = document.createElement('canvas')
  tile.width = 32
  tile.height = 32
  const context = tile.getContext('2d')
  if (!context) throw new Error('Image fixture canvas is unavailable')
  context.fillStyle = '#1958d9'
  context.fillRect(0, 0, 32, 32)
  context.fillStyle = '#8cc8ff'
  context.fillRect(0, 0, 16, 16)
  context.fillRect(16, 16, 16, 16)
  const blob = await new Promise<Blob>((resolve, reject) =>
    tile.toBlob((value) =>
      value ? resolve(value) : reject(new Error('Image fixture encoding failed'))
    )
  )
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const hash = computeImageHash(bytes)
  graph.images.set(hash, bytes)
  const line = graph.createNode('LINE', pageId, {
    x: 100,
    y: 100,
    width: 120,
    height: 0,
    strokes: [
      {
        type: 'SOLID',
        color: { r: 0, g: 0, b: 0, a: 1 },
        weight: 2,
        align: 'CENTER',
        opacity: 1,
        visible: true
      }
    ]
  })
  const rectangle = graph.createNode('RECTANGLE', pageId, {
    x: 300,
    y: 100,
    width: 120,
    height: 100,
    fills: [{ type: 'SOLID', color: { r: 0.9, g: 0.2, b: 0.1, a: 1 }, opacity: 1, visible: true }]
  })
  const image = graph.createNode('RECTANGLE', pageId, {
    x: 500,
    y: 100,
    width: 120,
    height: 100,
    fills: [
      {
        type: 'IMAGE',
        imageHash: hash,
        imageScaleMode: 'FILL',
        color: { r: 0, g: 0, b: 0, a: 1 },
        opacity: 1,
        visible: true
      }
    ]
  })
  return { ids: [line.id, rectangle.id, image.id], hash }
}
