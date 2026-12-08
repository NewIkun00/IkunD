import type { DocumentSummary } from '#cloud/contract'
import type { CloudDatabase } from '#cloud/server/db'
import type { Kysely } from 'kysely'

import { resolveDocumentAccess } from './access'
import { DocumentForbiddenError, DocumentNotFoundError } from './errors'
import { copyRevisionImages } from './images'
import { insertDocument } from './repository'
import { documentSummary, getDocumentSummaryRow } from './summary'
import { keepRevision } from './versions/checkpoint'

/** Copies the current saved design, reusing immutable objects while giving it independent identity. */
export function createDocumentCopy(database: Kysely<CloudDatabase>) {
  return async (userId: string, documentId: string, name: string): Promise<DocumentSummary> => {
    const access = await resolveDocumentAccess(database, userId, documentId)
    if (!access) throw new DocumentNotFoundError()
    if (!access.canDuplicate) throw new DocumentForbiddenError()
    const copyId = crypto.randomUUID()
    await database.transaction().execute(async (tx) => {
      const location = await tx
        .selectFrom('document')
        .select('workspaceId')
        .where('id', '=', documentId)
        .executeTakeFirst()
      if (!location) throw new DocumentNotFoundError()
      await tx
        .selectFrom('workspace')
        .select('id')
        .where('id', '=', location.workspaceId)
        .forUpdate()
        .executeTakeFirstOrThrow()
      const allowed = await resolveDocumentAccess(tx, userId, documentId)
      if (!allowed) throw new DocumentNotFoundError()
      if (!allowed.canDuplicate) throw new DocumentForbiddenError()
      const source = await tx
        .selectFrom('document')
        .selectAll()
        .where('id', '=', documentId)
        .forUpdate()
        .executeTakeFirstOrThrow()
      if (source.deletedAt || source.disabledAt || source.cleanupClaimId)
        throw new DocumentNotFoundError()
      await insertDocument(tx, {
        id: copyId,
        workspaceId: source.workspaceId,
        name,
        kind: source.kind,
        createdBy: userId
      })
      await tx
        .updateTable('document')
        .set({
          description: source.description,
          license: source.license,
          credits: source.credits ? JSON.stringify(source.credits) : null
        })
        .where('id', '=', copyId)
        .execute()
      const placement = await tx
        .selectFrom('documentFolder')
        .select('folderId')
        .where('documentId', '=', documentId)
        .executeTakeFirst()
      if (placement)
        await tx
          .insertInto('documentFolder')
          .values({ documentId: copyId, folderId: placement.folderId })
          .execute()
      if (source.currentRevisionId) {
        const revision = await tx
          .selectFrom('documentRevision')
          .selectAll()
          .where('id', '=', source.currentRevisionId)
          .executeTakeFirstOrThrow()
        const revisionId = crypto.randomUUID()
        await tx
          .insertInto('documentRevision')
          .values({
            id: revisionId,
            documentId: copyId,
            parentRevisionId: null,
            storageObjectId: revision.storageObjectId,
            coverChecksum: revision.coverChecksum,
            createdBy: userId
          })
          .execute()
        await copyRevisionImages(tx, revision.id, revisionId)
        await tx
          .updateTable('document')
          .set({ currentRevisionId: revisionId, version: 1 })
          .where('id', '=', copyId)
          .execute()
        await keepRevision(tx, {
          documentId: copyId,
          revisionId,
          createdBy: userId,
          createdAt: new Date()
        })
      }
    })
    const row = await getDocumentSummaryRow(database, copyId)
    if (!row) throw new DocumentNotFoundError()
    return documentSummary(row)
  }
}
