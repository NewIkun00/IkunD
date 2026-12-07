import type { VectorNetwork, VectorVertex } from '@open-pencil/scene-graph'
import { cloneVectorNetwork } from '@open-pencil/scene-graph/copy'
import { mergeVectorNetworks } from '@open-pencil/scene-graph/vector-network'

/** Session-only ownership. It is removed before a path is stored in a document. */
export interface EditedVectorVertex extends VectorVertex {
  editNodeId?: string
}
export interface EditedVectorNetwork extends VectorNetwork {
  vertices: EditedVectorVertex[]
}
export interface EditedVectorLayers {
  nodeId: string
  nodeIds?: readonly string[]
}

export function editsVectorLayer(
  state: EditedVectorLayers | null | undefined,
  id: string
): boolean {
  return state?.nodeId === id || Boolean(state?.nodeIds?.includes(id))
}

export function mergeEditedPaths(
  paths: readonly { nodeId: string; network: VectorNetwork }[]
): EditedVectorNetwork {
  return mergeVectorNetworks(
    paths.map(({ nodeId, network }) => ({
      ...network,
      vertices: network.vertices.map((vertex) => ({ ...vertex, editNodeId: nodeId }))
    }))
  )
}

/** Extracts one layer, remapping its indices and never serializing session ownership. */
export function editedLayerNetwork(network: EditedVectorNetwork, nodeId: string): VectorNetwork {
  const vertexMap = new Map<number, number>()
  const vertices: VectorVertex[] = []
  for (const [index, vertex] of network.vertices.entries()) {
    if (vertex.editNodeId !== nodeId) continue
    vertexMap.set(index, vertices.length)
    const clean = { ...vertex }
    delete clean.editNodeId
    vertices.push(clean)
  }
  const segmentMap = new Map<number, number>()
  const segments: VectorNetwork['segments'] = []
  for (const [index, segment] of network.segments.entries()) {
    const start = vertexMap.get(segment.start)
    const end = vertexMap.get(segment.end)
    if (start === undefined || end === undefined) continue
    segmentMap.set(index, segments.length)
    segments.push({
      ...segment,
      start,
      end,
      tangentStart: { ...segment.tangentStart },
      tangentEnd: { ...segment.tangentEnd }
    })
  }
  const regions: VectorNetwork['regions'] = []
  for (const region of network.regions) {
    const loops = region.loops.map((loop) =>
      loop.flatMap((index) => {
        const mapped = segmentMap.get(index)
        return mapped === undefined ? [] : [mapped]
      })
    )
    if (loops.every((loop, index) => loop.length === region.loops[index].length)) {
      regions.push({ ...region, loops })
    }
  }
  return cloneVectorNetwork({ vertices, segments, regions })
}
