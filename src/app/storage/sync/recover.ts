import type { LocalCanvasStore } from '@/app/storage/local-store/store'
import type { Outbox } from '@/app/storage/sync/outbox'

/**
 * The file and outbox live in separate databases. A killed renderer can commit the file and
 * disappear before enqueueing it. Rebuild only missing work; retain failures and backoff.
 */
export async function recoverPendingStorageJobs(store: LocalCanvasStore, outbox: Outbox) {
  const [metas, jobs] = await Promise.all([store.listMetas(true), outbox.list()])
  let recovered = 0
  for (const meta of metas) {
    if (meta.syncStatus !== 'pending') continue
    const queued = jobs.filter((job) => job.canvasId === meta.id)
    if (queued.some((job) => job.type === 'deleteCanvas')) continue
    if (meta.tombstoned) {
      await outbox.enqueue({
        canvasId: meta.id,
        type: 'deleteCanvas',
        revision: 0
      })
    } else {
      if (!meta.hasFig || queued.some((job) => job.revision >= meta.revision)) continue
      await outbox.enqueue({
        canvasId: meta.id,
        type: 'putCanvas',
        revision: meta.revision
      })
    }
    recovered++
  }
  return recovered
}
