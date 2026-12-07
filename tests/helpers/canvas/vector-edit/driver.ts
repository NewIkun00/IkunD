import type { Page } from '@playwright/test'

import { pageScene } from '#tests/helpers/canvas/page-scene'
import type * as VectorEditScene from '#tests/helpers/canvas/vector-edit/scene'

/** Builds the component vector scene, selects its layers, and reads which path is open. */
export function vectorEditDriver(page: () => Page) {
  const scenes = pageScene<typeof VectorEditScene>(
    page,
    '/tests/helpers/canvas/vector-edit/scene.ts'
  )
  return {
    build: () => scenes.build('createComponentVectorScene'),

    buildMixed: () => scenes.build('createMixedPathScene'),
    multiState() {
      return page().evaluate(() => {
        const store = window.openPencil?.getStore?.()
        if (!store) throw new Error('Editor is unavailable')
        const edit = store.state.nodeEditState
        return {
          ids: edit ? [...(edit.nodeIds ?? [edit.nodeId])] : [],
          points:
            edit?.vertices.map((point) => ({
              x: point.x,
              y: point.y,
              owner: point.editNodeId ?? edit.nodeId
            })) ?? [],
          picked: edit?.selectedVertexIndices.size ?? 0,
          layers: store.graph.getChildren(store.state.currentPageId).map((node) => ({
            id: node.id,
            type: node.type,
            imageHash: node.fills.find((fill) => fill.type === 'IMAGE')?.imageHash
          }))
        }
      })
    },

    buildLine: () => scenes.build('createLineScene'),

    /** Opens the layer's path for editing. */
    open(id: string) {
      return page().evaluate(
        (nodeId) => window.openPencil?.getStore?.().enterNodeEditMode(nodeId),
        id
      )
    },

    /** The open path's points, rounded to whole pixels, and whether redo has a step. */
    pathState() {
      return page().evaluate(() => {
        const store = window.openPencil?.getStore?.()
        const vertices = store?.getNodeEditState()?.vertices ?? []
        return {
          points: vertices.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })),
          canRedo: store?.undo.canRedo ?? false
        }
      })
    },

    select(id: string) {
      return page().evaluate((nodeId) => window.openPencil?.getStore?.().select([nodeId]), id)
    },

    /** The layer whose path is open for editing, if any. */
    editedNode() {
      return page().evaluate(
        () => window.openPencil?.getStore?.().state.nodeEditState?.nodeId ?? null
      )
    },

    closeEdit() {
      return page().evaluate(() => window.openPencil?.getStore?.().exitNodeEditMode(true))
    }
  }
}
