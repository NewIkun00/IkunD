import { ref, watch } from 'vue'

import type { EditorStore } from '@/app/editor/session'

import { cloudRoomPermissions } from '../rooms/live'
import { cloudConnections } from '../sessions/connection'
import { cloudShareTarget } from '../sharing/document'
import { isCloudBinding } from './status'

/** Developer and editing grants expose code inspection; viewing a Cloud board alone does not. */
export function useCloudInspection(store: EditorStore) {
  const allowed = ref(false)
  watch(
    () =>
      [
        store.getStorageBinding(),
        cloudConnections.value,
        cloudRoomPermissions.value.get(store)
      ] as const,
    async ([binding, , roomPermission], _, onCleanup) => {
      let current = true
      onCleanup(() => {
        current = false
      })
      if (!binding || !isCloudBinding(binding)) {
        allowed.value = roomPermission !== 'view'
        return
      }
      allowed.value = false
      const target = cloudShareTarget(binding)
      if (!target) return
      try {
        const access = await target.client.getDocumentAccess(binding.documentId)
        if (current) allowed.value = access.permission !== 'view'
      } catch {
        if (current) allowed.value = false
      }
    },
    { immediate: true }
  )
  return allowed
}
