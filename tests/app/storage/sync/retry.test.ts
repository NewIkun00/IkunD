import { describe, expect, test } from 'bun:test'

import { StorageConnectionError } from '@/app/integrations/storage/errors'
import { storageSyncRetriesAutomatically } from '@/app/storage/sync/retry'

describe('storage retry policy', () => {
  test('keeps retrying network failures and server outages after many attempts', () => {
    for (const error of [
      new StorageConnectionError('unreachable'),
      new TypeError('Failed to fetch'),
      Object.assign(new Error('Service unavailable'), { status: 503 }),
      new Error('Cloud object upload failed with HTTP 503')
    ])
      expect(storageSyncRetriesAutomatically(error, 20)).toBe(true)
  })
  test('waits for a person to repair access, and bounds unknown failures', () => {
    expect(
      storageSyncRetriesAutomatically(Object.assign(new Error('Forbidden'), { status: 403 }), 1)
    ).toBe(false)
    expect(storageSyncRetriesAutomatically(new Error('Invalid access key'), 1)).toBe(false)
    expect(storageSyncRetriesAutomatically(new Error('Local document missing'), 20)).toBe(false)
    expect(storageSyncRetriesAutomatically(new Error('Unknown failure'), 1)).toBe(true)
  })
})
