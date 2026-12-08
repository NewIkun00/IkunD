import { describe, expect, test } from 'bun:test'

import { createCloudTestDatabase } from '#cloud-tests/helpers/database'
import { createMemoryObjectStore } from '#cloud-tests/helpers/objects'
import { createCollaborationStateStore } from '#cloud/server'
import { advanceDocumentAccess } from '#cloud/server/collaboration/access'
import { advanceWorkspaceAccess } from '#cloud/server/workspaces/collaboration'

async function setup() {
  const runtime = await createCloudTestDatabase()
  const workspaceId = crypto.randomUUID()
  await runtime.database
    .insertInto('workspace')
    .values({
      id: workspaceId,
      name: 'Access test',
      slug: workspaceId,
      createdBy: 'owner',
      ownerId: 'owner'
    })
    .execute()
  const documentId = crypto.randomUUID()
  await runtime.database
    .insertInto('document')
    .values({
      id: documentId,
      workspaceId,
      name: 'Shared page',
      createdBy: 'owner'
    })
    .execute()
  const store = createCollaborationStateStore(runtime.database, createMemoryObjectStore().store)
  const room = { documentId, roomEpoch: 0 }
  await store.append(room, 1, new Uint8Array([1]))
  await store.compact(room, 1, new Uint8Array([1]))
  await store.append(room, 2, new Uint8Array([2]))
  return { runtime, workspaceId, documentId, room, store }
}

describe('changing access to a live document', () => {
  test('keeps the snapshot and acknowledged updates while invalidating the previous epoch', async () => {
    const { runtime, documentId, room, store } = await setup()
    try {
      await runtime.database.transaction().execute((tx) => advanceDocumentAccess(tx, documentId))
      const next = { documentId, roomEpoch: 1 }
      const restored = await store.load(next)
      expect(restored.snapshot).toEqual(new Uint8Array([1]))
      expect(restored.updates.map((bytes) => [...bytes])).toEqual([[2]])
      expect(restored.sequence).toBe(2)
      await store.append(room, 3, new Uint8Array([9]))
      await store.append(next, 3, new Uint8Array([3]))
      expect((await store.load(next)).updates.map((bytes) => [...bytes])).toEqual([[2], [3]])
      expect((await store.load(room)).sequence).toBe(0)
    } finally {
      await runtime.close()
    }
  })

  test('rolls back the epoch and its room data together if the access transaction fails', async () => {
    const { runtime, documentId, room, store } = await setup()
    try {
      await expect(
        runtime.database.transaction().execute(async (tx) => {
          await advanceDocumentAccess(tx, documentId)
          throw new Error('Membership update failed')
        })
      ).rejects.toThrow('Membership update failed')
      expect((await store.load(room)).sequence).toBe(2)
      expect((await store.load({ documentId, roomEpoch: 1 })).sequence).toBe(0)
      expect(
        (
          await runtime.database
            .selectFrom('document')
            .select('collaborationEpoch')
            .where('id', '=', documentId)
            .executeTakeFirst()
        )?.collaborationEpoch
      ).toBe(0)
    } finally {
      await runtime.close()
    }
  })

  test('keeps live edits for every page affected by a team role change', async () => {
    const { runtime, workspaceId, documentId, store } = await setup()
    try {
      const second = crypto.randomUUID()
      await runtime.database
        .insertInto('document')
        .values({
          id: second,
          workspaceId,
          name: 'Second page',
          createdBy: 'owner'
        })
        .execute()
      await store.append({ documentId: second, roomEpoch: 0 }, 1, new Uint8Array([4]))
      await runtime.database.transaction().execute((tx) => advanceWorkspaceAccess(tx, workspaceId))
      expect((await store.load({ documentId, roomEpoch: 1 })).sequence).toBe(2)
      expect(
        (await store.load({ documentId: second, roomEpoch: 1 })).updates.map((bytes) => [...bytes])
      ).toEqual([[4]])
    } finally {
      await runtime.close()
    }
  })
})
