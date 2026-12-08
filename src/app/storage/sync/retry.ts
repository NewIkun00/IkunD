import { StorageConnectionError } from '@/app/integrations/storage/errors'

/** Network/server failures keep retrying with bounded backoff, even through a long outage. */
export function storageSyncRetriesAutomatically(error: unknown, attempts: number): boolean {
  if (!(error instanceof Error)) return attempts < 8
  const status: unknown = Reflect.get(error, 'status')
  const message = error.message.toLowerCase()
  if (
    status === 401 ||
    status === 403 ||
    /http (401|403)\b|access denied|invalid access key/.test(message)
  )
    return false
  const transient =
    error instanceof StorageConnectionError ||
    (typeof status === 'number' && (status >= 500 || status === 408 || status === 429)) ||
    /failed to fetch|fetch failed|networkerror|network request failed|load failed|http (408|429|5\d\d)\b/.test(
      message
    )
  return transient || attempts < 8
}
