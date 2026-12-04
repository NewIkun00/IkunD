import { useSessionStorage } from '@vueuse/core'
import * as v from 'valibot'
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'

import { createCloudAPIClient } from '@open-pencil/cloud/client'
import type { InvitationPreview } from '@open-pencil/cloud/contract'

import { usePortal } from '@/app/cloud-portal/context'

const pendingSchema = v.object({ id: v.string(), token: v.string() })
/** Keep invitation secrets in this tab, never in a login query or a server log. */
export function useWorkbenchInvitation() {
  const portal = usePortal()
  const route = useRoute()
  const api = createCloudAPIClient(portal.discovery.apiURL)
  const preview = shallowRef<InvitationPreview | null>(null)
  const loading = ref(true)
  const busy = ref(false)
  const failed = ref(false)
  const id = String(route.params.invitationId)
  const pending = useSessionStorage<string | null>('ikund:pending-invitation', null, {
    writeDefaults: false,
    flush: 'sync'
  })
  let token = globalThis.location.hash.slice(1)
  if (token) {
    pending.value = JSON.stringify({ id, token })
    history.replaceState(history.state, '', globalThis.location.pathname)
  } else {
    const stored = v.safeParse(
      v.pipe(v.string(), v.parseJson(), pendingSchema),
      pending.value ?? ''
    )
    if (stored.success && stored.output.id === id) token = stored.output.token
  }
  const signedIn = computed(() => portal.account.value?.state === 'active')
  async function load() {
    loading.value = true
    try {
      preview.value = await api.previewInvitation(id, { token })
    } catch {
      failed.value = true
    } finally {
      loading.value = false
    }
  }
  function signIn() {
    globalThis.location.assign('/auth/sign-in?redirect=' + encodeURIComponent('/invitations/' + id))
  }
  async function accept() {
    if (busy.value) return
    busy.value = true
    failed.value = false
    try {
      const accepted = await api.acceptInvitation(id, { token })
      pending.value = null
      globalThis.location.assign(
        accepted.kind === 'workspace'
          ? '/files?team=' + accepted.workspaceId
          : '/documents/' + accepted.grant.documentId
      )
    } catch {
      failed.value = true
    } finally {
      busy.value = false
    }
  }
  onMounted(load)
  return { preview, loading, busy, failed, signedIn, signIn, accept }
}
