import { afterEach, expect, test } from 'bun:test'

import { createEditorWithRenderer, disposeFlattenEditors } from '#core-tests/helpers/flatten'

import { editedLayerNetwork } from '@open-pencil/core/vector'
import { expectDefined } from '@open-pencil/test-support/assert'

afterEach(disposeFlattenEditors)

async function mixed() {
  const { editor } = await createEditorWithRenderer()
  const parent = editor.graph.createNode('FRAME', editor.state.currentPageId, {
    x: 40,
    y: 30,
    width: 800,
    height: 300,
    rotation: 15
  })
  const line = editor.graph.createNode('LINE', parent.id, { x: 30, y: 30, width: 120, height: 0 })
  const rectangle = editor.graph.createNode('RECTANGLE', parent.id, {
    x: 240,
    y: 40,
    width: 100,
    height: 80
  })
  const picture = editor.graph.createNode('RECTANGLE', parent.id, {
    x: 450,
    y: 40,
    width: 120,
    height: 100,
    fills: [
      {
        type: 'IMAGE',
        imageHash: 'test-image',
        imageScaleMode: 'FILL',
        color: { r: 0, g: 0, b: 0, a: 1 },
        opacity: 1,
        visible: true
      }
    ]
  })
  const ids = [line.id, rectangle.id, picture.id]
  editor.select(ids)
  editor.enterNodeEditMode(ids)
  return { editor, ids, line, rectangle, picture, parent }
}

test('opens all paths without flattening layers or changing an image fill', async () => {
  const { editor, ids, picture } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  expect(state.nodeIds).toEqual(ids)
  expect(state.vertices).toHaveLength(10)
  expect(state.regions).toHaveLength(2)
  expect([...editor.state.selectedIds]).toEqual(ids)
  expect(editor.graph.getNode(picture.id)?.fills[0]?.imageHash).toBe('test-image')
  editor.exitNodeEditMode(true)
  expect(ids.map((id) => editor.graph.getNode(id)?.type)).toEqual([
    'LINE',
    'RECTANGLE',
    'RECTANGLE'
  ])
})

test('moves points on three layers as one undo step and strips session metadata from stored vectors', async () => {
  const { editor, ids, picture, parent } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  const points = ids.map((id) => state.vertices.findIndex((vertex) => vertex.editNodeId === id))
  for (const index of points)
    state.vertices[index] = {
      ...state.vertices[index],
      x: state.vertices[index].x + 15,
      y: state.vertices[index].y + 20
    }
  editor.commitNodeEditChanges()
  expect(ids.map((id) => editor.graph.getNode(id)?.type)).toEqual(['VECTOR', 'VECTOR', 'VECTOR'])
  expect(ids.map((id) => editor.graph.getNode(id)?.parentId)).toEqual(ids.map(() => parent.id))
  expect(editor.graph.getNode(picture.id)?.fills[0]?.imageHash).toBe('test-image')
  expect(
    ids.every((id) =>
      editor.graph.getNode(id)?.vectorNetwork?.vertices.every((vertex) => !('editNodeId' in vertex))
    )
  ).toBe(true)
  editor.undo.undo()
  expect(ids.map((id) => editor.graph.getNode(id)?.type)).toEqual([
    'LINE',
    'RECTANGLE',
    'RECTANGLE'
  ])
  expect(editor.state.nodeEditState?.vertices).toHaveLength(10)
  editor.undo.redo()
  expect(ids.map((id) => editor.graph.getNode(id)?.type)).toEqual(['VECTOR', 'VECTOR', 'VECTOR'])
  expect(editor.state.nodeEditState?.nodeIds).toEqual(ids)
})

test('changing one path leaves the other primitives intact', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  const vertex = expectDefined(state.vertices.find((point) => point.editNodeId === ids[1]))
  vertex.x += 12
  editor.commitNodeEditChanges()
  expect(ids.map((id) => editor.graph.getNode(id)?.type)).toEqual(['LINE', 'VECTOR', 'RECTANGLE'])
})

test('inserting a point keeps ownership and other regions', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  const first = expectDefined(state.vertices.find((point) => point.editNodeId === ids[1]))
  const second = expectDefined(state.vertices.filter((point) => point.editNodeId === ids[1])[1])
  expect(editor.nodeEditAddVertex((first.x + second.x) / 2, (first.y + second.y) / 2)).toBe(true)
  expect(state.vertices).toHaveLength(11)
  editor.commitNodeEditChanges()
  expect(editor.graph.getNode(ids[1])?.vectorNetwork?.vertices).toHaveLength(5)
  expect(editor.graph.getNode(ids[2])?.type).toBe('RECTANGLE')
})

test('deleting every point of one layer removes only that layer and undo brings it back', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  state.selectedVertexIndices = new Set(
    state.vertices.flatMap((point, index) => (point.editNodeId === ids[2] ? [index] : []))
  )
  editor.nodeEditDeleteSelected()
  editor.commitNodeEditChanges()
  expect(editor.graph.getNode(ids[2])).toBeUndefined()
  expect(ids.slice(0, 2).every((id) => editor.graph.getNode(id))).toBe(true)
  editor.undo.undo()
  expect(editor.graph.getNode(ids[2])?.type).toBe('RECTANGLE')
  expect(editor.state.nodeEditState?.vertices).toHaveLength(10)
})

test('cannot silently join endpoints belonging to different layers', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  const a = state.vertices.findIndex((point) => point.editNodeId === ids[0])
  const b = state.vertices.findIndex((point) => point.editNodeId === ids[1])
  editor.nodeEditConnectEndpoints(a, b)
  expect(state.vertices).toHaveLength(10)
  expect(editedLayerNetwork(state, ids[0]).vertices).toHaveLength(2)
})

test('cancels a multi-layer gesture without changing the document', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  editor.nodeEditPushHistory()
  for (const point of state.vertices) point.x += 30
  expect(editor.cancelGesture()).toBeUndefined()
  editor.exitNodeEditMode(true)
  expect(ids.map((id) => editor.graph.getNode(id)?.type)).toEqual([
    'LINE',
    'RECTANGLE',
    'RECTANGLE'
  ])
})

test('does not open locked layers or instance contents in a multiple selection', async () => {
  const { editor, ids } = await mixed()
  editor.exitNodeEditMode(true)
  const locked = editor.graph.createNode('RECTANGLE', editor.state.currentPageId, {
    locked: true,
    width: 80,
    height: 80
  })
  const component = editor.graph.createNode('COMPONENT', editor.state.currentPageId, {
    width: 100,
    height: 100
  })
  editor.graph.createNode('RECTANGLE', component.id, { width: 80, height: 80 })
  const instance = expectDefined(
    editor.graph.createInstance(component.id, editor.state.currentPageId)
  )
  const copy = expectDefined(editor.graph.getChildren(instance.id)[0])
  editor.enterNodeEditMode([...ids, locked.id, copy.id])
  expect(editor.state.nodeEditState?.nodeIds).toEqual(ids)
})

test('previews retain paint order when layers are selected in reverse', async () => {
  const { editor, ids } = await mixed()
  editor.exitNodeEditMode(true)
  editor.enterNodeEditMode(ids.toReversed())
  expect(editor.state.nodeEditState?.nodeIds).toEqual(ids)
})

test('the pen can resume a new endpoint on the second layer in a multi-path session', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  for (const vertex of state.vertices) vertex.y += 1
  editor.commitNodeEditChanges()
  const points = state.vertices.filter((vertex) => vertex.editNodeId === ids[1])
  const last = expectDefined(points.at(-1))
  const newIndex = state.vertices.length
  state.vertices.push({ ...last, x: last.x + 25 })
  state.segments.push({
    start: state.vertices.indexOf(last),
    end: newIndex,
    tangentStart: { x: 0, y: 0 },
    tangentEnd: { x: 0, y: 0 }
  })
  editor.penResumeFromEndpoint(ids[1], points.length)
  expect(editor.state.penState?.resumingNodeId).toBe(ids[1])
  const endpoint = expectDefined(editor.state.penState?.vertices.at(-1))
  expect({ x: endpoint.x, y: endpoint.y }).toEqual({ x: last.x + 25, y: last.y })
  editor.penCommit(false)
  expect(editor.graph.getNode(ids[0])?.vectorNetwork?.vertices).toHaveLength(2)
  expect(editor.graph.getNode(ids[2])?.fills[0]?.imageHash).toBe('test-image')
})

test('undoing an exit and a layer deletion restores every path in the original session', async () => {
  const { editor, ids } = await mixed()
  const state = expectDefined(editor.state.nodeEditState)
  state.selectedVertexIndices = new Set(
    state.vertices.flatMap((point, index) => (point.editNodeId === ids[2] ? [index] : []))
  )
  editor.nodeEditDeleteSelected()
  editor.commitNodeEditChanges()
  editor.exitNodeEditMode(true)
  editor.undo.undo()
  expect(editor.state.nodeEditState?.nodeIds).toEqual(ids)
  editor.undo.undo()
  expect(editor.state.nodeEditState?.vertices).toHaveLength(10)
  expect(editor.graph.getNode(ids[2])?.fills[0]?.imageHash).toBe('test-image')
  editor.undo.redo()
  expect(editor.graph.getNode(ids[2])).toBeUndefined()
  editor.undo.redo()
  expect(editor.state.nodeEditState).toBeNull()
})
