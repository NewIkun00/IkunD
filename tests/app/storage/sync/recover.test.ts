import { describe, expect, test } from 'bun:test'

import { createMemoryLocalCanvasStore } from '@/app/storage/local-store'
import { createMemoryOutbox } from '@/app/storage/sync/outbox'
import { recoverPendingStorageJobs } from '@/app/storage/sync/recover'
import { PARKED_ATTEMPT_AT } from '@/app/storage/sync/types'

describe('resuming interrupted local writes', () => {
  test('rebuilds a missing upload without resetting a queued failure or duplicating work', async () => {
    const store = createMemoryLocalCanvasStore()
    const outbox = createMemoryOutbox()
    for (const [id, status] of [
      ['interrupted', 'pending'],
      ['failed', 'pending'],
      ['synced', 'synced'],
      ['conflicted', 'conflict']
    ] as const) {
      await store.writeCanvas({
        id,
        providerId: 's3-compatible',
        name: id,
        figBytes: new Uint8Array([1]),
        syncStatus: status
      })
    }
    await outbox.enqueue({
      canvasId: 'failed',
      type: 'putCanvas',
      revision: 1,
      attempts: 8,
      nextAttemptAt: PARKED_ATTEMPT_AT
    })
    expect(await recoverPendingStorageJobs(store, outbox)).toBe(1)
    expect(await recoverPendingStorageJobs(store, outbox)).toBe(0)
    const jobs = await outbox.list()
    expect(jobs.map((job) => job.canvasId).sort()).toEqual(['failed', 'interrupted'])
    expect(jobs.find((job) => job.canvasId === 'failed')?.attempts).toBe(8)
    expect(jobs.find((job) => job.canvasId === 'failed')?.nextAttemptAt).toBe(PARKED_ATTEMPT_AT)
  })

  test('supersedes an older queued revision with the newer durable bytes', async () => {
    const store = createMemoryLocalCanvasStore()
    const outbox = createMemoryOutbox()
    for (let version = 0; version < 2; version++) {
      await store.writeCanvas({
        id: 'newer',
        providerId: 's3-compatible',
        name: 'newer',
        figBytes: new Uint8Array([version])
      })
    }
    await outbox.enqueue({ canvasId: 'newer', type: 'putCanvas', revision: 1 })
    expect(await recoverPendingStorageJobs(store, outbox)).toBe(1)
    const jobs = await outbox.list()
    expect(jobs).toHaveLength(1)
    expect(jobs[0]?.revision).toBe(2)
  })
})
