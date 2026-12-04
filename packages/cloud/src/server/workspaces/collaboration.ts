import type { WorkspaceDatabase } from './repository'

/** Membership changes invalidate the document tickets that carried the previous permissions. */
export async function advanceWorkspaceAccess(
  database: WorkspaceDatabase,
  workspaceId: string
): Promise<void> {
  await database
    .updateTable('document')
    .set({ collaborationEpoch: (expression) => expression('collaborationEpoch', '+', 1) })
    .where('workspaceId', '=', workspaceId)
    .execute()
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
