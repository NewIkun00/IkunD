import { expect, test } from 'bun:test'

import { contractClient, outcome } from '#cloud-tests/helpers/contract'
import { saveDocument, COVER_PNG } from '#cloud-tests/helpers/save'
import { trashApp, people } from '#cloud-tests/helpers/trash'

test('copies the saved design, cover, images and project with independent identity and sharing', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app),
      database = c.runtime.database
    const { folder } = await api.workspaces.createFolder({
      params: { workspaceId: c.workspaceId },
      body: { name: 'Project', kind: 'project' }
    })
    const { document } = await api.documents.create({
      params: { workspaceId: c.workspaceId },
      body: { name: 'Source', folderId: folder.id }
    })
    const saver = { api, database, objects: c.objects.store }
    const revisionId = await saveDocument(saver, document.id, null, 'Saved design', COVER_PNG)
    const sourceRevision = await database
      .selectFrom('documentRevision')
      .selectAll()
      .where('id', '=', revisionId)
      .executeTakeFirstOrThrow()
    if (!sourceRevision.coverChecksum) throw new Error('Missing cover')
    await database
      .insertInto('revisionImage')
      .values({
        revisionId,
        name: 'asset',
        workspaceId: c.workspaceId,
        checksum: sourceRevision.coverChecksum
      })
      .execute()
    await api.documents.update({
      params: { documentId: document.id },
      body: { name: 'Renamed', description: 'Design description', license: 'MIT' }
    })
    const invitation = await api.sharing.createInvitation({
      params: { documentId: document.id },
      body: { email: people.carol.email, permission: 'edit' }
    })
    c.as('carol')
    await api.sharing.acceptInvitation({
      params: { invitationId: invitation.invitation.id },
      body: { token: invitation.token }
    })
    c.as('alice')
    const { document: copy } = await api.documents.duplicate({
      params: { documentId: document.id },
      body: { name: 'Copy' }
    })
    expect(copy.id).not.toBe(document.id)
    expect(copy.name).toBe('Copy')
    expect(copy.description).toBe('Design description')
    expect(copy.license).toBe('MIT')
    expect(copy.currentRevisionId).not.toBe(revisionId)
    const copyRevision = await database
      .selectFrom('documentRevision')
      .selectAll()
      .where('documentId', '=', copy.id)
      .executeTakeFirstOrThrow()
    expect(copyRevision.storageObjectId).toBe(sourceRevision.storageObjectId)
    expect(copyRevision.coverChecksum).toBe(sourceRevision.coverChecksum)
    expect(
      (await api.documents.download({ params: { documentId: copy.id } })).document.images.map(
        (i) => i.checksum
      )
    ).toEqual([sourceRevision.coverChecksum])
    expect(
      (
        await api.workspaces.organization({ params: { workspaceId: c.workspaceId } })
      ).placements.find((p) => p.documentId === copy.id)?.folderId
    ).toBe(folder.id)
    expect(
      await database
        .selectFrom('documentGrant')
        .select('id')
        .where('documentId', '=', copy.id)
        .execute()
    ).toEqual([])
    await c.remove(document.id)
    await c.purge(document.id)
    expect(
      (await api.documents.download({ params: { documentId: copy.id } })).document.checksum
    ).toBe(
      (
        await database
          .selectFrom('storageObject')
          .select('checksum')
          .where('id', '=', sourceRevision.storageObjectId)
          .executeTakeFirstOrThrow()
      ).checksum
    )
    c.as('carol')
    expect(await outcome(api.documents.summary({ params: { documentId: copy.id } }))).toMatchObject(
      { status: 404 }
    )
  } finally {
    await c.runtime.close()
  }
})
test('page action permissions distinguish team writers, readers and direct editors', async () => {
  const c = await trashApp({ roles: { bob: 'editor', carol: 'viewer' } })
  try {
    const api = contractClient(c.app),
      id = await c.create('Page'),
      params = { documentId: id }
    c.as('carol')
    const { access } = await api.documents.access({ params })
    expect(access.canDelete).toBe(false)
    expect(access.canDuplicate).toBe(false)
    expect(await outcome(api.documents.update({ params, body: { name: 'No' } }))).toMatchObject({
      status: 403
    })
    expect(await outcome(api.documents.duplicate({ params, body: { name: 'No' } }))).toMatchObject({
      status: 403
    })
    c.as('bob')
    const { document: copy } = await api.documents.duplicate({
      params,
      body: { name: 'Blank copy' }
    })
    expect(copy.currentRevisionId).toBeNull()
    await api.documents.update({ params, body: { name: 'Updated' } })
    await c.remove(id)
    expect((await c.trash()).find((p) => p.id === id)?.canPurge).toBe(false)
    expect(await c.purge(id)).toMatchObject({ status: 403 })
    expect(await c.restore(id)).toBe('ok')
    expect((await api.documents.summary({ params })).document.name).toBe('Updated')
    c.as('alice')
    const invitation = await api.sharing.createInvitation({
      params,
      body: { email: people.carol.email, permission: 'edit' }
    })
    c.as('carol')
    await api.sharing.acceptInvitation({
      params: { invitationId: invitation.invitation.id },
      body: { token: invitation.token }
    })
    const direct = (await api.documents.access({ params })).access
    expect(direct.permission).toBe('edit')
    expect(direct.canDelete).toBe(false)
    expect(direct.canDuplicate).toBe(false)
    await api.documents.update({ params, body: { name: 'Direct rename' } })
  } finally {
    await c.runtime.close()
  }
})
test('rename survives normal saves, while stale explicit renames are rejected', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app),
      id = await c.create('Original'),
      params = { documentId: id }
    const saver = { api, database: c.runtime.database, objects: c.objects.store }
    const first = await saveDocument(saver, id, null, 'First')
    await api.documents.update({ params, body: { name: 'From workbench' } })
    expect(
      await outcome(
        saveDocument(saver, id, first, 'Stale rename', undefined, {
          name: 'Original',
          expectedName: 'Original'
        })
      )
    ).toMatchObject({ status: 409, code: 'revision_conflict' })
    expect((await api.documents.summary({ params })).document.name).toBe('From workbench')
    await saveDocument(saver, id, first, 'Ordinary save')
    expect((await api.documents.summary({ params })).document.name).toBe('From workbench')
  } finally {
    await c.runtime.close()
  }
})
test('restore returns the same page, revision and project', async () => {
  const c = await trashApp()
  try {
    const api = contractClient(c.app),
      params = { workspaceId: c.workspaceId }
    const { folder } = await api.workspaces.createFolder({
      params,
      body: { name: 'Project', kind: 'project' }
    })
    const { document } = await api.documents.create({
      params,
      body: { name: 'Page', folderId: folder.id }
    })
    const revision = await saveDocument(
      { api, database: c.runtime.database, objects: c.objects.store },
      document.id,
      null,
      'Design'
    )
    await c.remove(document.id)
    expect((await api.workspaces.organization({ params })).placements).toEqual([])
    expect(await c.restore(document.id)).toBe('ok')
    expect((await api.workspaces.organization({ params })).placements).toEqual([
      { documentId: document.id, folderId: folder.id }
    ])
    expect(
      (await api.documents.summary({ params: { documentId: document.id } })).document
        .currentRevisionId
    ).toBe(revision)
  } finally {
    await c.runtime.close()
  }
})

test('a demoted owner cannot see restore or purge actions in Trash', async () => {
  const c = await trashApp({ roles: { bob: 'editor' } })
  try {
    c.as('bob')
    const id = await c.create('Owned')
    await c.remove(id)
    await c.runtime.database
      .updateTable('workspaceMember')
      .set({ role: 'viewer' })
      .where('workspaceId', '=', c.workspaceId)
      .where('userId', '=', people.bob.userId)
      .execute()
    expect(await c.trash()).toEqual([])
    expect(await c.restore(id)).toMatchObject({ status: 404 })
    expect(await c.purge(id)).toMatchObject({ status: 404 })
  } finally {
    await c.runtime.close()
  }
})
