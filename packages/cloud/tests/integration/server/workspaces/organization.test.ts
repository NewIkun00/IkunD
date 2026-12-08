import { expect, test } from 'bun:test'

import { contractClient, outcome } from '#cloud-tests/helpers/contract'
import { COVER_PNG, THUMBNAIL_PNG, saveDocument } from '#cloud-tests/helpers/save'
import { trashApp, people } from '#cloud-tests/helpers/trash'
import { fromUint8Array } from 'js-base64'

test('projects and nested folders organize pages without changing their identity', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app),
      params = { workspaceId: c.workspaceId }
    const project = (
      await api.workspaces.createFolder({ params, body: { name: 'Project', kind: 'project' } })
    ).folder
    const folder = (
      await api.workspaces.createFolder({
        params,
        body: { name: 'Screens', kind: 'folder', parentId: project.id }
      })
    ).folder
    const page = (
      await api.documents.create({ params, body: { name: 'Page', folderId: folder.id } })
    ).document
    expect((await api.workspaces.organization({ params })).placements).toEqual([
      { documentId: page.id, folderId: folder.id }
    ])
    expect(
      await outcome(api.workspaces.removeFolder({ params: { ...params, folderId: folder.id } }))
    ).toMatchObject({ status: 409, code: 'not_empty' })
    expect(
      await outcome(api.workspaces.removeFolder({ params: { ...params, folderId: project.id } }))
    ).toMatchObject({ status: 409 })
    await api.workspaces.renameFolder({
      params: { ...params, folderId: folder.id },
      body: { name: 'Renamed' }
    })
    expect(
      (await api.workspaces.organization({ params })).folders.find((f) => f.id === folder.id)?.name
    ).toBe('Renamed')
    await api.workspaces.placeDocument({
      params: { ...params, documentId: page.id },
      body: { folderId: null }
    })
    expect((await api.documents.summary({ params: { documentId: page.id } })).document.id).toBe(
      page.id
    )
    await api.workspaces.removeFolder({ params: { ...params, folderId: folder.id } })
    await api.workspaces.removeFolder({ params: { ...params, folderId: project.id } })
    expect((await api.workspaces.organization({ params })).folders).toHaveLength(0)
  } finally {
    await c.runtime.close()
  }
})

test('folder membership cannot cross teams and invalid folder creation rolls the page back', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app),
      params = { workspaceId: c.workspaceId }
    const other = (await api.workspaces.create({ body: { name: 'Elsewhere' } })).workspace.id
    const foreign = (
      await api.workspaces.createFolder({
        params: { workspaceId: other },
        body: { name: 'Private', kind: 'folder' }
      })
    ).folder
    const before = await c.listed()
    expect(
      await outcome(
        api.documents.create({ params, body: { name: 'Rejected page', folderId: foreign.id } })
      )
    ).toMatchObject({ status: 404 })
    expect(await c.listed()).toEqual(before)
    expect(
      await outcome(
        api.workspaces.createFolder({
          params,
          body: { name: 'Wrong parent', kind: 'folder', parentId: foreign.id }
        })
      )
    ).toMatchObject({ status: 404 })
    const id = await c.create('Existing')
    expect(
      await outcome(
        api.workspaces.placeDocument({
          params: { ...params, documentId: id },
          body: { folderId: foreign.id }
        })
      )
    ).toMatchObject({ status: 404 })
    expect((await api.workspaces.organization({ params })).placements).toHaveLength(0)
  } finally {
    await c.runtime.close()
  }
})

test('developers can browse but cannot organize, and direct page access reveals no team folders', async () => {
  const c = await trashApp({ roles: { bob: 'developer' } })
  try {
    const api = contractClient(c.app),
      params = { workspaceId: c.workspaceId }
    const folder = (
      await api.workspaces.createFolder({
        params,
        body: { name: 'Private folder', kind: 'folder' }
      })
    ).folder
    const id = await c.create('Shared')
    const invitation = await api.sharing.createInvitation({
      params: { documentId: id },
      body: { email: people.carol.email, permission: 'edit' }
    })
    c.as('carol')
    await api.sharing.acceptInvitation({
      params: { invitationId: invitation.invitation.id },
      body: { token: invitation.token }
    })
    c.as('bob')
    expect((await api.workspaces.organization({ params })).folders).toHaveLength(1)
    expect(
      await outcome(
        api.workspaces.createFolder({ params, body: { name: 'Denied', kind: 'folder' } })
      )
    ).toMatchObject({ status: 403 })
    expect(
      await outcome(
        api.workspaces.placeDocument({
          params: { ...params, documentId: id },
          body: { folderId: folder.id }
        })
      )
    ).toMatchObject({ status: 403 })
    c.as('carol')
    expect((await api.documents.access({ params: { documentId: id } })).access.permission).toBe(
      'edit'
    )
    expect(await outcome(api.workspaces.organization({ params }))).toMatchObject({ status: 404 })
  } finally {
    await c.runtime.close()
  }
})

test('authenticated previews prefer the saved cover, follow revisions, and enforce page access', async () => {
  const c = await trashApp({ roles: { bob: 'viewer' } })
  try {
    const api = contractClient(c.app),
      id = await c.create('Preview')
    const saver = { api, database: c.runtime.database, objects: c.objects.store }
    const first = await saveDocument(saver, id, null, 'First', COVER_PNG)
    expect(
      (await api.documents.thumbnail({ params: { documentId: id, revisionId: first } })).image
    ).toBe(fromUint8Array(COVER_PNG))
    const second = await saveDocument(saver, id, first, 'Second')
    expect(
      (await api.documents.thumbnail({ params: { documentId: id, revisionId: first } })).image
    ).toBeNull()
    c.as('bob')
    expect(
      (await api.documents.thumbnail({ params: { documentId: id, revisionId: second } })).image
    ).toBe(fromUint8Array(THUMBNAIL_PNG))
    c.as('carol')
    expect(
      await outcome(api.documents.thumbnail({ params: { documentId: id, revisionId: second } }))
    ).toMatchObject({ status: 404 })
  } finally {
    await c.runtime.close()
  }
})

test('a permanently deleted page does not prevent removing its folder', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app)
    const params = { workspaceId: c.workspaceId }
    const { folder } = await api.workspaces.createFolder({
      params,
      body: { name: 'Temporary', kind: 'folder' }
    })
    const { document } = await api.documents.create({
      params,
      body: { name: 'Temporary page', folderId: folder.id }
    })
    await c.remove(document.id)
    await c.purge(document.id)
    await api.workspaces.removeFolder({ params: { ...params, folderId: folder.id } })
    expect((await api.workspaces.organization({ params })).folders).toEqual([])
  } finally {
    await c.runtime.close()
  }
})

test('deleting a project cleans legacy empty descendants but protects their trashed pages atomically', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app),
      params = { workspaceId: c.workspaceId }
    const { folder: project } = await api.workspaces.createFolder({
      params,
      body: { name: 'Project', kind: 'project' }
    })
    const { folder: child } = await api.workspaces.createFolder({
      params,
      body: { name: 'Legacy', kind: 'folder', parentId: project.id }
    })
    const { document } = await api.documents.create({
      params,
      body: { name: 'Page', folderId: child.id }
    })
    await c.remove(document.id)
    expect(
      await outcome(api.workspaces.removeFolder({ params: { ...params, folderId: project.id } }))
    ).toMatchObject({ status: 409, code: 'not_empty' })
    expect((await api.workspaces.organization({ params })).folders.map((f) => f.id).sort()).toEqual(
      [project.id, child.id].sort()
    )
    await c.purge(document.id)
    await api.workspaces.removeFolder({ params: { ...params, folderId: project.id } })
    expect((await api.workspaces.organization({ params })).folders).toEqual([])
  } finally {
    await c.runtime.close()
  }
})
