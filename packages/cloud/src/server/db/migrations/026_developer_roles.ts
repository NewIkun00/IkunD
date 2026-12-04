import { sql, type Kysely } from 'kysely'

import { replaceChecks } from './schema'
const workspaceTables = ['workspace_member', 'workspace_invitation'] as const
const documentTables = ['document_grant', 'document_invitation', 'document_share'] as const
/** Adds non-editing developer access without changing existing data. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await replaceChecks(database, 'widen', [
    ...workspaceTables.map(
      (table) => [table, 'role', ['admin', 'editor', 'developer', 'viewer']] as const
    ),
    ...documentTables.map((table) => [table, 'permission', ['view', 'develop', 'edit']] as const)
  ])
}
export async function down(database: Kysely<unknown>): Promise<void> {
  for (const table of workspaceTables) {
    await sql`update ${sql.table(table)} set role = 'viewer' where role = 'developer'`.execute(
      database
    )
  }
  for (const table of documentTables) {
    await sql`update ${sql.table(table)} set permission = 'view' where permission = 'develop'`.execute(
      database
    )
  }
  await replaceChecks(database, 'narrow', [
    ...workspaceTables.map((table) => [table, 'role', ['admin', 'editor', 'viewer']] as const),
    ...documentTables.map((table) => [table, 'permission', ['view', 'edit']] as const)
  ])
}
