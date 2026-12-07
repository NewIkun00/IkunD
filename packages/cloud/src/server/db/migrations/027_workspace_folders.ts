import type { Kysely } from 'kysely'

import { now, required } from './schema'

/** Adds team-owned projects/folders without rewriting existing documents. */
export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('workspace_folder')
    .addColumn('id', 'uuid', (c) => c.primaryKey())
    .addColumn('workspace_id', 'uuid', (c) =>
      c.notNull().references('workspace.id').onDelete('cascade')
    )
    .addColumn('parent_id', 'uuid', (c) => c.references('workspace_folder.id').onDelete('cascade'))
    .addColumn('kind', 'text', required)
    .addColumn('name', 'text', required)
    .addColumn('created_at', 'timestamptz', now)
    .addColumn('updated_at', 'timestamptz', now)
    .execute()
  await database.schema
    .createIndex('workspace_folder_workspace_id_idx')
    .on('workspace_folder')
    .column('workspace_id')
    .execute()
  await database.schema
    .createTable('document_folder')
    .addColumn('document_id', 'uuid', (c) =>
      c.primaryKey().references('document.id').onDelete('cascade')
    )
    .addColumn('folder_id', 'uuid', (c) =>
      c.notNull().references('workspace_folder.id').onDelete('cascade')
    )
    .execute()
}
export async function down(database: Kysely<unknown>): Promise<void> {
  await database.schema.dropTable('document_folder').execute()
  await database.schema.dropTable('workspace_folder').execute()
}
