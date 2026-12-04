<script setup lang="ts">
import { computed, reactive } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import { usePortal } from '@/app/cloud-portal/context'
import { useWorkbenchInvitation } from '@/app/cloud-portal/workbench/invitation'
import PortalPublicLayout from '@/components/cloud-portal/layout/PortalPublicLayout.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'

const t = useMessages('cloud/portal/workbench')
const portal = usePortal()
const invitation = reactive(useWorkbenchInvitation())
const role = computed(() => {
  const preview = invitation.preview
  if (!preview) return ''
  if (preview.kind === 'workspace') {
    return {
      admin: t.value.roleAdmin,
      editor: t.value.roleEditor,
      developer: t.value.roleDeveloper,
      viewer: t.value.roleViewer
    }[preview.role]
  }
  return { edit: t.value.roleEditor, develop: t.value.roleDeveloper, view: t.value.roleViewer }[
    preview.permission
  ]
})
</script>
<template>
  <PortalPublicLayout
    :host="portal.host"
    :heading="t.invitation"
    :description="
      invitation.preview
        ? invitation.preview.kind === 'workspace'
          ? invitation.preview.workspaceName
          : invitation.preview.documentName
        : undefined
    "
  >
    <p v-if="invitation.loading" class="text-xs text-muted">{{ t.loading }}</p>
    <AppAlert v-if="invitation.failed" tone="error" :heading="t.invitationInvalid" />
    <template v-if="invitation.preview">
      <p class="mb-3 text-sm font-semibold">{{ role }}</p>
      <p class="text-xs text-muted">
        {{ invitation.preview.kind === 'workspace' ? t.teamHint : t.documentHint }}
      </p>
      <p class="my-3 text-xs text-muted">
        {{ t.recipient }} {{ invitation.preview.recipientHint }}
      </p>
      <AppButton
        v-if="!invitation.signedIn"
        color="primary"
        variant="solid"
        @click="invitation.signIn"
        >{{ t.signInAccept }}</AppButton
      >
      <AppButton
        v-else
        color="primary"
        variant="solid"
        :loading="invitation.busy"
        @click="invitation.accept"
        >{{ t.accept }}</AppButton
      >
    </template>
    <template #aside
      ><a href="/files">{{ t.home }}</a></template
    >
  </PortalPublicLayout>
</template>
