import { advanceDocumentAccess } from '#cloud/server/collaboration/access'
import type { CloudDatabase } from '#cloud/server/db'
import type { Transaction } from 'kysely'

import type { WorkspaceDatabase } from './repository'

/** Membership changes invalidate the document tickets that carried the previous permissions. */
export async function advanceWorkspaceAccess(
  database: Transaction<CloudDatabase>,
  workspaceId: string
): Promise<void> {
  const documents = await database
    .selectFrom('document')
    .select('id')
    .where('workspaceId', '=', workspaceId)
    .orderBy('id')
    .execute()
  for (const document of documents) await advanceDocumentAccess(database, document.id)
}

/** Runtime sockets are closed only after the membership transaction committed. */
export async function notifyWorkspaceAccess(
  database: WorkspaceDatabase,
  workspaceId: string,
  changed?: (documentId: string) => void
): Promise<void> {
  if (!changed) return
  const documents = await database
    .selectFrom('document')
    .select('id')
    .where('workspaceId', '=', workspaceId)
    .execute()
  for (const document of documents) changed(document.id)
}
