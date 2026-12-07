import { afterEach, expect, test } from 'bun:test'

import { createEditorWithRenderer, disposeFlattenEditors } from '#core-tests/helpers/flatten'

import { ReadOnlyDocumentError } from '@open-pencil/core'
import { expectDefined } from '@open-pencil/test-support/assert'

afterEach(disposeFlattenEditors)

for (const type of ['RECTANGLE', 'ELLIPSE', 'POLYGON', 'STAR', 'LINE'] as const) {
  test(`opens a ${type} path without changing the layer until a point is edited`, async () => {
    const { editor } = await createEditorWithRenderer()
    const shape = editor.graph.createNode(type, editor.state.currentPageId, {
      x: 30,
      y: 40,
      width: 120,
      height: type === 'LINE' ? 0 : 80
    })
    editor.select([shape.id])
    editor.enterNodeEditMode(shape.id)
    const edit = expectDefined(editor.state.nodeEditState)
    expect(edit.nodeId).toBe(shape.id)
    expect(edit.vertices.length).toBeGreaterThanOrEqual(type === 'LINE' ? 2 : 3)
    expect(edit.regions.length).toBe(type === 'LINE' ? 0 : 1)
    expect(editor.graph.getNode(shape.id)?.type).toBe(type)
    editor.exitNodeEditMode(true)
    expect(editor.graph.getNode(shape.id)?.type).toBe(type)
    expect(editor.graph.getNode(shape.id)?.vectorNetwork).toBeNull()
  })
}

test('the first point change converts in place and undo restores the original rounded shape', async () => {
  const { editor } = await createEditorWithRenderer()
  const shape = editor.graph.createNode('RECTANGLE', editor.state.currentPageId, {
    name: 'Card',
    x: 30,
    y: 40,
    width: 120,
    height: 80,
    cornerRadius: 12,
    rotation: 20
  })
  editor.select([shape.id])
  editor.enterNodeEditMode(shape.id)
  const edit = expectDefined(editor.state.nodeEditState)
  expectDefined(edit.vertices[0]).x -= 25
  editor.commitNodeEditChanges()
  const changed = expectDefined(editor.graph.getNode(shape.id))
  expect(changed.type).toBe('VECTOR')
  expect(changed.name).toBe('Card')
  expect(changed.rotation).toBe(20)
  expect(changed.cornerRadius).toBe(0)
  expect(changed.parentId).toBe(editor.state.currentPageId)
  expect([...editor.state.selectedIds]).toEqual([shape.id])
  editor.undo.undo()
  const restored = expectDefined(editor.graph.getNode(shape.id))
  expect(restored.type).toBe('RECTANGLE')
  expect(restored.cornerRadius).toBe(12)
  expect(restored.vectorNetwork).toBeNull()
  expect(editor.state.nodeEditState?.nodeId).toBe(shape.id)
  editor.undo.redo()
  expect(editor.graph.getNode(shape.id)?.type).toBe('VECTOR')
  expect(editor.state.nodeEditState?.nodeId).toBe(shape.id)
})

test('cancelled point edits keep the primitive unchanged', async () => {
  const { editor } = await createEditorWithRenderer()
  const shape = editor.graph.createNode('RECTANGLE', editor.state.currentPageId, {
    width: 100,
    height: 60
  })
  editor.enterNodeEditMode(shape.id)
  expectDefined(expectDefined(editor.state.nodeEditState).vertices[0]).x -= 30
  editor.exitNodeEditMode(false)
  expect(editor.graph.getNode(shape.id)?.type).toBe('RECTANGLE')
  expect(editor.graph.getNode(shape.id)?.width).toBe(100)
  expect(editor.graph.getNode(shape.id)?.vectorNetwork).toBeNull()
})

test('locked shapes and instance contents do not open, and read-only documents refuse editing', async () => {
  const { editor } = await createEditorWithRenderer()
  const locked = editor.graph.createNode('RECTANGLE', editor.state.currentPageId, { locked: true })
  editor.enterNodeEditMode(locked.id)
  expect(editor.state.nodeEditState).toBeNull()
  const component = editor.graph.createNode('COMPONENT', editor.state.currentPageId)
  editor.graph.createNode('RECTANGLE', component.id, { width: 100, height: 80 })
  const instance = expectDefined(
    editor.graph.createInstance(component.id, editor.state.currentPageId)
  )
  editor.enterNodeEditMode(expectDefined(editor.graph.getChildren(instance.id)[0]).id)
  expect(editor.state.nodeEditState).toBeNull()
  editor.setReadOnly(true)
  expect(() => editor.enterNodeEditMode(locked.id)).toThrow(ReadOnlyDocumentError)
  expect(editor.state.nodeEditState).toBeNull()
})
