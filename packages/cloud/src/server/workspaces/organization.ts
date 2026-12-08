import type { CreateFolderInput, WorkspaceFolder, WorkspaceOrganization } from '#cloud/contract'
import { workspaceRoleCan } from '#cloud/server/auth/access-control'
import type { CloudDatabase } from '#cloud/server/db'
import type { Kysely, Transaction } from 'kysely'

import { WorkspaceForbiddenError, WorkspaceNotEmptyError, WorkspaceNotFoundError } from './members'

type Database = Kysely<CloudDatabase> | Transaction<CloudDatabase>
async function access(database: Database, userId: string, workspaceId: string, write: boolean) {
  // Serialize organization writes with folder removal and document placement.
  if (write) {
    await database
      .selectFrom('workspace')
      .select('id')
      .where('id', '=', workspaceId)
      .forUpdate()
      .executeTakeFirst()
  }
  const member = await database
    .selectFrom('workspaceMember')
    .select('role')
    .where('workspaceId', '=', workspaceId)
    .where('userId', '=', userId)
    .executeTakeFirst()
  if (!member) throw new WorkspaceNotFoundError()
  if (write && !workspaceRoleCan(member.role, { document: ['create'] }))
    throw new WorkspaceForbiddenError()
}
async function folder(database: Database, workspaceId: string, folderId: string) {
  const value = await database
    .selectFrom('workspaceFolder')
    .selectAll()
    .where('workspaceId', '=', workspaceId)
    .where('id', '=', folderId)
    .executeTakeFirst()
  if (!value) throw new WorkspaceNotFoundError()
  return value
}
/** Called inside the document creation transaction as well as organization mutations. */
export async function requireWorkspaceFolder(
  database: Database,
  userId: string,
  workspaceId: string,
  folderId: string
) {
  await access(database, userId, workspaceId, true)
  return folder(database, workspaceId, folderId)
}
function summary(value: {
  id: string
  workspaceId: string
  parentId: string | null
  kind: 'project' | 'folder'
  name: string
  createdAt: Date | string
  updatedAt: Date | string
}): WorkspaceFolder {
  return {
    ...value,
    createdAt: new Date(value.createdAt).toISOString(),
    updatedAt: new Date(value.updatedAt).toISOString()
  }
}
export function createWorkspaceOrganization(database: Kysely<CloudDatabase>) {
  return {
    async organization(userId: string, workspaceId: string): Promise<WorkspaceOrganization> {
      await access(database, userId, workspaceId, false)
      const [folders, placements] = await Promise.all([
        database
          .selectFrom('workspaceFolder')
          .selectAll()
          .where('workspaceId', '=', workspaceId)
          .orderBy('createdAt')
          .execute(),
        database
          .selectFrom('documentFolder')
          .innerJoin('document', 'document.id', 'documentFolder.documentId')
          .select(['documentFolder.documentId', 'documentFolder.folderId'])
          .where('document.workspaceId', '=', workspaceId)
          .where('document.deletedAt', 'is', null)
          .where('document.disabledAt', 'is', null)
          .execute()
      ])
      return { folders: folders.map(summary), placements }
    },
    async createFolder(
      userId: string,
      workspaceId: string,
      input: CreateFolderInput
    ): Promise<WorkspaceFolder> {
      return database.transaction().execute(async (tx) => {
        await access(tx, userId, workspaceId, true)
        if (input.kind === 'project' && input.parentId) throw new WorkspaceForbiddenError()
        if (input.parentId) await folder(tx, workspaceId, input.parentId)
        const value = await tx
          .insertInto('workspaceFolder')
          .values({
            id: crypto.randomUUID(),
            workspaceId,
            parentId: input.parentId ?? null,
            kind: input.kind,
            name: input.name,
            createdAt: new Date(),
            updatedAt: new Date()
          })
          .returningAll()
          .executeTakeFirstOrThrow()
        return summary(value)
      })
    },
    async renameFolder(
      userId: string,
      workspaceId: string,
      folderId: string,
      name: string
    ): Promise<void> {
      await database.transaction().execute(async (tx) => {
        await access(tx, userId, workspaceId, true)
        await folder(tx, workspaceId, folderId)
        await tx
          .updateTable('workspaceFolder')
          .set({ name, updatedAt: new Date() })
          .where('id', '=', folderId)
          .execute()
      })
    },
    async removeFolder(userId: string, workspaceId: string, folderId: string): Promise<void> {
      await database.transaction().execute(async (tx) => {
        await access(tx, userId, workspaceId, true)
        await folder(tx, workspaceId, folderId)
        const entries = await tx
          .selectFrom('workspaceFolder')
          .select(['id', 'parentId'])
          .where('workspaceId', '=', workspaceId)
          .execute()
        const ids = new Set([folderId])
        const pending = [folderId]
        for (const parent of pending) {
          for (const entry of entries) {
            if (entry.parentId === parent && !ids.has(entry.id)) {
              ids.add(entry.id)
              pending.push(entry.id)
            }
          }
        }
        const document = await tx
          .selectFrom('documentFolder')
          .innerJoin('document', 'document.id', 'documentFolder.documentId')
          .select('documentId')
          .where('folderId', 'in', [...ids])
          .where('document.purgedAt', 'is', null)
          .executeTakeFirst()
        if (document) throw new WorkspaceNotEmptyError('documents')
        // Removing an empty project also removes its legacy empty folder records atomically.
        await tx.deleteFrom('workspaceFolder').where('id', '=', folderId).execute()
      })
    },
    async placeDocument(
      userId: string,
      workspaceId: string,
      documentId: string,
      folderId: string | null
    ): Promise<void> {
      await database.transaction().execute(async (tx) => {
        await access(tx, userId, workspaceId, true)
        if (folderId) await folder(tx, workspaceId, folderId)
        const document = await tx
          .selectFrom('document')
          .select('id')
          .where('id', '=', documentId)
          .where('workspaceId', '=', workspaceId)
          .where('deletedAt', 'is', null)
          .where('disabledAt', 'is', null)
          .forUpdate()
          .executeTakeFirst()
        if (!document) throw new WorkspaceNotFoundError()
        if (folderId) {
          await tx
            .insertInto('documentFolder')
            .values({ documentId, folderId })
            .onConflict((c) => c.column('documentId').doUpdateSet({ folderId }))
            .execute()
        } else await tx.deleteFrom('documentFolder').where('documentId', '=', documentId).execute()
      })
    }
  }
}
