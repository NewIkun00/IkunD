import { uniq } from 'es-toolkit'

import type { SceneGraph } from '@open-pencil/scene-graph'
import { getWorldMatrix } from '@open-pencil/scene-graph/coordinate'
import { cloneVectorNetwork } from '@open-pencil/scene-graph/copy'
import { slotScope } from '@open-pencil/scene-graph/slots'
import {
  transformVectorNetwork,
  vectorNetworksEqual
} from '@open-pencil/scene-graph/vector-network'

import { getNodeEditCapability } from '#core/editor/capabilities'
import type { EditorContext } from '#core/editor/types'
import { vectorChangesFromPagePath } from '#core/vector'
import { editedLayerNetwork, editsVectorLayer, mergeEditedPaths } from '#core/vector/edit-paths'

import { createVectorEditHistory } from './history'
import { getLiveNetwork, setNodeEditNetwork } from './network'
import { layersInPaintOrder } from './order'
import { editableVectorNetwork, isVectorEditShape } from './shapes'
import type {
  NodeEditExitOptions,
  NodeEditLayer,
  NodeEditOptions,
  NodeEditState,
  VectorEditActionDeps
} from './types'

export function createVectorEditLifecycle(ctx: EditorContext, actions: VectorEditActionDeps) {
  let sessionGraph: SceneGraph | null = null
  let committing = false
  const getNodeEditState = () => ctx.state.nodeEditState
  const idsOf = (es: NodeEditState) => es.nodeIds ?? [es.nodeId]
  const close = () => {
    ctx.state.nodeEditState = null
    sessionGraph = null
    ctx.state.snapGuides = []
    ctx.requestRender()
  }

  function snapshot(nodeId: string): NodeEditLayer | null {
    const node = ctx.graph.getNode(nodeId)
    if (!node || !isVectorEditShape(node)) return null
    if (node.parentId && slotScope(ctx.graph, node.parentId).kind === 'locked') return null
    if (!getNodeEditCapability(ctx.graph, nodeId).editable) return null
    const network = editableVectorNetwork(node, ctx.getRenderer())
    if (!network || !network.vertices.length) return null
    return {
      nodeId,
      origNetwork: cloneVectorNetwork(network),
      origBounds: { x: node.x, y: node.y, width: node.width, height: node.height },
      origAbsNetwork: transformVectorNetwork(getWorldMatrix(node, ctx.graph), network)
    }
  }

  /** Refreshes every layer together after a history step, preserving the session's membership. */
  function refresh(es: NodeEditState): boolean {
    const layers = idsOf(es).flatMap((id) => {
      const layer = snapshot(id)
      return layer ? [layer] : []
    })
    const first = layers[0]
    if (!first) {
      close()
      return false
    }
    es.nodeId = first.nodeId
    es.origNetwork = first.origNetwork
    es.origBounds = first.origBounds
    es.layers = es.nodeIds ? layers : undefined
    es.origAbsNetwork = es.nodeIds
      ? mergeEditedPaths(
          layers.map((layer) => ({ nodeId: layer.nodeId, network: layer.origAbsNetwork }))
        )
      : cloneVectorNetwork(first.origAbsNetwork)
    setNodeEditNetwork(es, es.origAbsNetwork)
    return true
  }

  function commitNodeEditChanges(es: NodeEditState) {
    es.changeStart = null
    const live = getLiveNetwork(es)
    if (vectorNetworksEqual(live, es.origAbsNetwork)) return
    const layers = es.layers ?? [
      {
        nodeId: es.nodeId,
        origNetwork: es.origNetwork,
        origBounds: es.origBounds,
        origAbsNetwork: es.origAbsNetwork
      }
    ]
    committing = true
    try {
      ctx.undo.runBatch(es.nodeIds ? 'Edit vectors' : 'Edit vector', () => {
        const empty: string[] = []
        for (const layer of layers) {
          const node = ctx.graph.getNode(layer.nodeId)
          if (!node || !isVectorEditShape(node)) continue
          const network = es.nodeIds ? editedLayerNetwork(live, layer.nodeId) : live
          if (vectorNetworksEqual(network, layer.origAbsNetwork)) continue
          if (!network.vertices.length) {
            empty.push(node.id)
            continue
          }
          const changes = vectorChangesFromPagePath(ctx.graph, node, network)
          if (!changes) continue
          actions.updateNodeWithUndo(
            node.id,
            {
              ...changes,
              ...(node.type === 'VECTOR' ? {} : { type: 'VECTOR', cornerRadius: 0 })
            },
            'Edit vector'
          )
        }
        if (empty.length) {
          actions.deleteNodes(empty, new Set(idsOf(es).filter((id) => !empty.includes(id))))
        }
      })
      refresh(es)
    } finally {
      committing = false
    }
    ctx.requestRender()
  }

  const history = createVectorEditHistory(ctx, commitNodeEditChanges)

  ctx.onEditorEvent('node:deleted', (id) => {
    const es = getNodeEditState()
    if (!es || committing || !editsVectorLayer(es, id)) return
    if (ctx.undo.isReplaying) refresh(es)
    else exitNodeEditMode(true, { release: true })
  })
  ctx.onEditorEvent('graph:replaced', () => {
    if (getNodeEditState()) close()
  })
  ctx.onEditorEvent('selection:changed', (selected) => {
    const es = getNodeEditState()
    if (!es || committing || selected.some((id) => editsVectorLayer(es, id))) return
    if (ctx.graph !== sessionGraph) close()
    else if (es.keepOpen && ctx.graph.pageOf(es.nodeId) === ctx.state.currentPageId) {
      actions.select(idsOf(es).filter((id) => ctx.graph.getNode(id)))
    } else exitNodeEditMode(true, { release: true })
  })
  const replayedLayer = (id: string) => {
    const es = getNodeEditState()
    if (!es || !ctx.undo.isReplaying || !editsVectorLayer(es, id) || !refresh(es)) return
    es.selectedVertexIndices = new Set()
    es.selectedSegmentIndices = new Set()
    es.selectedRegions = new Set()
    es.selectedHandles = new Set()
    es.hoveredHandleInfo = null
    ctx.requestRender()
  }
  ctx.onEditorEvent('node:updated', (id, changes) => {
    if ('vectorNetwork' in changes) replayedLayer(id)
  })
  ctx.onEditorEvent('node:created', (node) => replayedLayer(node.id))

  function sameSession(ids: readonly string[]) {
    const es = getNodeEditState()
    const current = es && idsOf(es)
    return Boolean(
      current && current.length === ids.length && ids.every((id) => current.includes(id))
    )
  }
  function recordSession(
    label: string,
    ids: readonly string[],
    opens: boolean,
    options: NodeEditOptions
  ) {
    if (options.keepOpen || ctx.undo.isReplaying) return
    const open = () => {
      if (!sameSession(ids)) openSession(ids, options, ids)
    }
    const leave = () => {
      if (sameSession(ids)) close()
    }
    ctx.undo.push({ label, forward: opens ? open : leave, inverse: opens ? leave : open })
  }
  function enterNodeEditMode(nodeIds: string | readonly string[], options: NodeEditOptions = {}) {
    const ids = uniq(typeof nodeIds === 'string' ? [nodeIds] : [...nodeIds])
    if (openSession(ids, options)) {
      const es = getNodeEditState()
      if (es) recordSession('Enter path', [...idsOf(es)], true, options)
    }
  }
  function openSession(
    ids: readonly string[],
    options: NodeEditOptions,
    membership?: readonly string[]
  ): boolean {
    const layers = layersInPaintOrder(
      ctx.graph,
      ids.flatMap((id) => {
        const layer = snapshot(id)
        return layer ? [layer] : []
      })
    )
    const first = layers[0]
    if (!first) return false
    const actual = layers.map((layer) => layer.nodeId)
    const open = getNodeEditState()
    if (sameSession(membership ?? actual) || open?.keepOpen) return false
    if (open) exitNodeEditMode(true)
    if (ctx.state.penState) actions.penCommit(false)
    // A pen commit can change the selected path, so take its geometry after settling it.
    const settled = actual.flatMap((id) => {
      const layer = snapshot(id)
      return layer ? [layer] : []
    })
    const initial = settled[0]
    if (!initial) return false
    const multiple = (membership?.length ?? settled.length) > 1
    const network = multiple
      ? mergeEditedPaths(
          settled.map((layer) => ({ nodeId: layer.nodeId, network: layer.origAbsNetwork }))
        )
      : initial.origAbsNetwork
    sessionGraph = ctx.graph
    ctx.state.snapGuides = []
    ctx.state.nodeEditState = {
      nodeId: initial.nodeId,
      ...(multiple
        ? {
            nodeIds: membership ? [...membership] : settled.map((layer) => layer.nodeId),
            layers: settled
          }
        : {}),
      keepOpen: options.keepOpen ?? false,
      showHandles: options.showHandles ?? 'near-selection',
      origNetwork: initial.origNetwork,
      origBounds: initial.origBounds,
      origAbsNetwork: cloneVectorNetwork(network),
      vertices: network.vertices,
      segments: network.segments,
      regions: network.regions,
      changeStart: null,
      selectedVertexIndices: new Set(),
      selectedSegmentIndices: new Set(),
      draggedHandleInfo: null,
      selectedHandles: new Set(),
      hoveredHandleInfo: null,
      hoveredRegion: null,
      selectedRegions: new Set()
    }
    actions.select(settled.map((layer) => layer.nodeId))
    ctx.requestRender()
    return true
  }
  function exitNodeEditMode(commit: boolean, options: NodeEditExitOptions = {}) {
    const es = getNodeEditState()
    if (!es || (es.keepOpen && !options.release)) return
    const ids = [...idsOf(es)]
    if (!ctx.undo.isReplaying) {
      if (commit) commitNodeEditChanges(es)
      else {
        for (const layer of es.layers ?? [
          {
            nodeId: es.nodeId,
            origNetwork: es.origNetwork,
            origBounds: es.origBounds,
            origAbsNetwork: es.origAbsNetwork
          }
        ]) {
          if (ctx.graph.getNode(layer.nodeId)?.type !== 'VECTOR') continue
          ctx.graph.updateNode(layer.nodeId, {
            ...layer.origBounds,
            vectorNetwork: cloneVectorNetwork(layer.origNetwork)
          })
        }
      }
    }
    close()
    recordSession('Leave path', ids, false, es)
  }
  return { getNodeEditState, commitNodeEditChanges, enterNodeEditMode, exitNodeEditMode, history }
}
