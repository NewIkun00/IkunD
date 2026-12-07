import type { CloudDatabase } from '#cloud/server/db'
import type { ObjectStore } from '#cloud/server/objects'
import { fromUint8Array } from 'js-base64'
import type { Kysely } from 'kysely'

import { extractFigThumbnailFromReader } from '@open-pencil/fig'

import { resolveDocumentAccess } from './access'
import { DocumentNotFoundError } from './errors'

const MAX_PREVIEW_BYTES = 2 * 1024 * 1024
/** Read permission is checked on every request, before touching private object storage. */
export function createDocumentThumbnail(database: Kysely<CloudDatabase>, objects: ObjectStore) {
  return async (userId: string, documentId: string, revisionId: string): Promise<string | null> => {
    if (!(await resolveDocumentAccess(database, userId, documentId)))
      throw new DocumentNotFoundError()
    const row = await database
      .selectFrom('document')
      .innerJoin('documentRevision', 'documentRevision.id', 'document.currentRevisionId')
      .innerJoin('storageObject', 'storageObject.id', 'documentRevision.storageObjectId')
      .select([
        'document.workspaceId',
        'documentRevision.coverChecksum',
        'storageObject.objectKey',
        'storageObject.byteSize'
      ])
      .where('document.id', '=', documentId)
      .where('document.currentRevisionId', '=', revisionId)
      .executeTakeFirst()
    if (!row) return null
    if (row.coverChecksum) {
      const cover = await database
        .selectFrom('workspaceImage')
        .innerJoin('storageObject', 'storageObject.id', 'workspaceImage.storageObjectId')
        .select(['storageObject.objectKey', 'storageObject.byteSize'])
        .where('workspaceImage.workspaceId', '=', row.workspaceId)
        .where('workspaceImage.checksum', '=', row.coverChecksum)
        .executeTakeFirst()
      if (cover && Number(cover.byteSize) <= MAX_PREVIEW_BYTES) {
        const bytes = await objects.read(cover.objectKey)
        if (bytes) return fromUint8Array(bytes)
      }
    }
    const gone = new Error('Stored preview is unavailable')
    try {
      const bytes = await extractFigThumbnailFromReader({
        size: Number(row.byteSize),
        read: async (start, end) => {
          const bytes = await objects.readRange(row.objectKey, start, end)
          if (!bytes) throw gone
          return bytes
        }
      })
      return bytes && bytes.length <= MAX_PREVIEW_BYTES ? fromUint8Array(bytes) : null
    } catch (error) {
      if (error === gone) return null
      throw error
    }
  }
}
