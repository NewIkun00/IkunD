import type { CloudDatabase } from '#cloud/server/db'
import type { Transaction } from 'kysely'

/**
 * Revoke old access tickets without treating the design as a historical restore. The document
 * row lock orders this with relay appends; acknowledged edits and their snapshot move together.
 * Call inside the same transaction that changes the grants or membership.
 */
export async function advanceDocumentAccess(
  database: Transaction<CloudDatabase>,
  documentId: string
) {
  const document = await database
    .updateTable('document')
    .set({ collaborationEpoch: (expression) => expression('collaborationEpoch', '+', 1) })
    .where('id', '=', documentId)
    .returning('collaborationEpoch')
    .executeTakeFirst()
  if (!document) return
  const epoch = document.collaborationEpoch
  for (const table of ['documentRoomSnapshot', 'documentRoomUpdate'] as const) {
    await database
      .updateTable(table)
      .set({ roomEpoch: epoch })
      .where('documentId', '=', documentId)
      .where('roomEpoch', '=', epoch - 1)
      .execute()
  }
}
