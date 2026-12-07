<script setup lang="ts">
import * as v from 'valibot'
import { useForm } from 'vee-validate'
import { computed, reactive, ref } from 'vue'

import type { WorkspaceRole } from '@open-pencil/cloud/contract'
import { useMessages } from '@open-pencil/vue/i18n'

import type { WorkbenchAccess } from '@/app/cloud-portal/workbench/access'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppCopyButton from '@/components/ui/button/AppCopyButton.vue'
import AppConfirmationDialog from '@/components/ui/dialog/AppConfirmationDialog.vue'
import AppDialogBody from '@/components/ui/dialog/AppDialogBody.vue'
import AppDialogCancel from '@/components/ui/dialog/AppDialogCancel.vue'
import AppDialogFooter from '@/components/ui/dialog/AppDialogFooter.vue'
import AppDialogHeader from '@/components/ui/dialog/AppDialogHeader.vue'
import AppDialogRoot from '@/components/ui/dialog/AppDialogRoot.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'

import { workbenchUI } from './ui'
import WorkbenchTeamRename from './WorkbenchTeamRename.vue'

const { access, busy, error, self } = defineProps<{
  access: WorkbenchAccess
  busy: boolean
  error: string | null
  self: string
}>()
const a = reactive(access)
const t = useMessages('cloud/portal/workbench')
const ui = workbenchUI()
const role = ref<WorkspaceRole>('editor')
const form = useForm({
  validationSchema: v.object({ email: v.pipe(v.string(), v.trim(), v.email()) }),
  initialValues: { email: '' }
})
const [email, emailAttrs] = form.defineField('email')
const options = computed(() => [
  ...(a.team ? [{ value: 'admin' as const, label: t.value.roleAdmin }] : []),
  { value: 'editor' as const, label: t.value.roleEditor },
  { value: 'developer' as const, label: t.value.roleDeveloper },
  { value: 'viewer' as const, label: t.value.roleViewer }
])
const memberOptions = computed(() => [
  ...options.value,
  { value: 'remove' as const, label: t.value.remove }
])
function permissionRole(permission: string): WorkspaceRole {
  if (permission === 'edit') return 'editor'
  if (permission === 'develop') return 'developer'
  return 'viewer'
}
const roleDescription = computed(() => {
  if (role.value === 'admin') return t.value.roleAdminDescription
  if (role.value === 'editor')
    return a.team ? t.value.roleTeamEditorDescription : t.value.rolePageEditorDescription
  return role.value === 'developer'
    ? t.value.roleDeveloperDescription
    : t.value.roleViewerDescription
})
const roleLabel = (value: string) =>
  options.value.find((item) => item.value === value)?.label ?? t.value.roleViewer
const pending = computed(() => (a.document ? a.invitations : (a.membership?.invitations ?? [])))
const submit = form.handleSubmit(async (values) => {
  if (await a.invite(values.email, role.value)) form.resetForm()
})
const confirmOpen = ref(false)
const confirmKind = ref<'member' | 'invitation' | 'team'>('member')
const target = ref('')
function ask(kind: 'member' | 'invitation' | 'team', id = '') {
  confirmKind.value = kind
  target.value = id
  confirmOpen.value = true
}
function change(id: string, next: WorkspaceRole | 'remove') {
  if (next === 'remove') ask('member', id)
  else void a.changeMember(id, next)
}
async function confirm() {
  let success: boolean
  if (confirmKind.value === 'team') success = await a.removeTeam()
  else if (confirmKind.value === 'invitation') success = await a.revoke(target.value)
  else success = await a.changeMember(target.value, 'remove')
  if (success) confirmOpen.value = false
}
</script>

<template>
  <AppDialogRoot v-model:open="a.open" size="lg">
    <AppDialogHeader
      :heading="a.document ? t.manageAccess : t.manageTeam"
      :description="a.heading"
      :close-label="t.close"
    />
    <AppDialogBody :ui="{ body: 'flex flex-col gap-6' }">
      <p class="text-xs text-muted">{{ a.document ? t.documentHint : t.teamHint }}</p>
      <AppAlert v-if="error" tone="error" :heading="error" />
      <p v-if="a.loading" class="text-xs text-muted">{{ t.loading }}</p>
      <template v-else>
        <form v-if="a.manageable" class="flex flex-col gap-3" @submit.prevent="submit">
          <AppFormField v-slot="field" :label="t.inviteEmail" :error="form.errors.value.email"
            ><AppInput
              :id="field.id"
              v-model="email"
              v-bind="emailAttrs"
              type="email"
              :placeholder="t.inviteEmail"
              :disabled="busy"
          /></AppFormField>
          <div class="flex flex-wrap items-center gap-3">
            <AppSelect
              v-model="role"
              :options="options"
              :aria-label="t.role"
              :disabled="busy"
            /><AppButton type="submit" color="primary" variant="solid" :loading="busy">{{
              t.invite
            }}</AppButton>
          </div>
          <div
            class="rounded-lg border border-border bg-panel-secondary p-3 text-xs leading-relaxed"
          >
            <p class="font-medium">{{ t.permissionsTitle }}</p>
            <p class="mt-1">{{ roleDescription }}</p>
            <p class="mt-2 text-muted">
              {{ a.team ? t.teamPermissionScope : t.pagePermissionScope }}
            </p>
            <p class="mt-2 text-muted">{{ t.permissionCombinedHint }}</p>
          </div>
          <p class="text-2xs leading-relaxed text-muted">{{ t.inviteHint }}</p>
          <p class="text-2xs leading-relaxed text-muted">{{ t.roleHint }}</p>
        </form>
        <div v-if="a.invitationLink" :class="ui.invitation()">
          <p class="text-xs">{{ t.invitationCreated }}</p>
          <AppInput v-model="a.invitationLink" readonly :aria-label="t.copyLink" class="w-full" />
          <AppCopyButton :value="a.invitationLink" :label="t.copyLink" :copied-label="t.copied" />
        </div>
        <p v-if="a.document" class="text-2xs leading-relaxed text-muted">{{ t.teamInherited }}</p>
        <section v-if="a.team" :class="ui.dialogSection()">
          <h2 :class="ui.sectionHeading()">{{ t.members }}</h2>
          <div :class="ui.list()">
            <div
              v-for="member in a.membership?.members ?? []"
              :key="member.userId"
              :class="ui.row()"
            >
              <div :class="ui.identity()">
                <p :class="ui.label()">{{ member.name }}</p>
                <p :class="ui.detail()">{{ member.email }}</p>
              </div>
              <AppSelect
                v-if="a.manageable && member.userId !== self"
                :model-value="member.role"
                :options="memberOptions"
                :disabled="busy"
                :aria-label="t.role + ': ' + member.email"
                @update:model-value="(next) => change(member.userId, next)"
              />
              <span v-else class="text-2xs text-muted">{{ roleLabel(member.role) }}</span>
            </div>
          </div>
        </section>
        <section v-if="a.document && a.grants.length" :class="ui.dialogSection()">
          <h2 :class="ui.sectionHeading()">{{ t.manageAccess }}</h2>
          <div :class="ui.list()">
            <div v-for="member in a.grants" :key="member.userId" :class="ui.row()">
              <div :class="ui.identity()">
                <p :class="ui.label()">{{ member.name }}</p>
                <p :class="ui.detail()">{{ member.email }}</p>
              </div>
              <AppSelect
                v-if="a.manageable"
                :model-value="permissionRole(member.permission)"
                :options="memberOptions"
                :disabled="busy"
                :aria-label="t.role + ': ' + member.email"
                @update:model-value="(next) => change(member.userId, next)"
              />
            </div>
          </div>
        </section>
        <section v-if="a.manageable && pending.length" :class="ui.dialogSection()">
          <h2 :class="ui.sectionHeading()">{{ t.pending }}</h2>
          <div v-for="invitation in pending" :key="invitation.id" :class="ui.row()">
            <div :class="ui.identity()">
              <p :class="ui.label()">{{ invitation.email }}</p>
              <p :class="ui.detail()">
                {{
                  roleLabel(
                    'role' in invitation ? invitation.role : permissionRole(invitation.permission)
                  )
                }}
                · {{ new Date(invitation.expiresAt).toLocaleDateString() }}
              </p>
            </div>
            <AppButton
              variant="ghost"
              size="xs"
              :disabled="busy"
              @click="ask('invitation', invitation.id)"
              >{{ t.remove }}</AppButton
            >
          </div>
        </section>
        <section v-if="a.team" :class="ui.settings()">
          <h2 :class="ui.sectionHeading()">{{ t.teamSettings }}</h2>
          <WorkbenchTeamRename
            v-if="a.manageable"
            :name="a.team.name"
            :busy="busy"
            @rename="a.rename"
          />
          <AppButton
            v-if="!a.team.personal"
            variant="outline"
            :disabled="busy"
            @click="ask('team')"
            >{{ a.manageable ? t.deleteTeam : t.leaveTeam }}</AppButton
          >
        </section>
      </template>
    </AppDialogBody>
    <AppDialogFooter
      ><AppDialogCancel>{{ t.close }}</AppDialogCancel></AppDialogFooter
    >
  </AppDialogRoot>
  <AppConfirmationDialog
    v-model:open="confirmOpen"
    :heading="
      confirmKind === 'team'
        ? t.confirmDeleteTeam
        : confirmKind === 'invitation'
          ? t.confirmRevoke
          : t.confirmRemoveMember
    "
    :description="
      confirmKind === 'team'
        ? t.confirmDeleteDescription
        : confirmKind === 'invitation'
          ? t.confirmRevokeDescription
          : t.confirmRemoveDescription
    "
    :confirm-label="t.remove"
    :cancel-label="t.cancel"
    :confirm-text="confirmKind === 'team' && a.manageable ? a.team?.name : undefined"
    :confirm-loading="busy"
    tone="danger"
    @confirm="confirm"
  />
</template>
