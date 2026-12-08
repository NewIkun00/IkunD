<script setup lang="ts">
import * as v from 'valibot'
import { useForm } from 'vee-validate'
import { computed, reactive, watch } from 'vue'

import { CLOUD_DOCUMENT_NAME_MAX_LENGTH } from '@open-pencil/cloud/contract'
import { useMessages } from '@open-pencil/vue/i18n'

import type { WorkbenchPages } from '@/app/cloud-portal/workbench/pages'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppConfirmationDialog from '@/components/ui/dialog/AppConfirmationDialog.vue'
import AppDialogCancel from '@/components/ui/dialog/AppDialogCancel.vue'
import AppFormDialog from '@/components/ui/dialog/AppFormDialog.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
const { actions, busy, error } = defineProps<{
  actions: WorkbenchPages
  busy: boolean
  error: string | null
}>()
const a = reactive(actions),
  t = useMessages('cloud/portal/workbench')
const form = useForm({
  validationSchema: v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(CLOUD_DOCUMENT_NAME_MAX_LENGTH))
  }),
  initialValues: { name: '' }
})
const [name, nameAttrs] = form.defineField('name')
watch(
  () => a.form,
  (target) => {
    if (!target) return
    const proposed =
      target.mode === 'duplicate' ? target.page.name + t.value.copySuffix : target.page.name
    form.resetForm({
      values: {
        name: proposed.length <= CLOUD_DOCUMENT_NAME_MAX_LENGTH ? proposed : target.page.name
      }
    })
  }
)
const formOpen = computed({
  get: () => !!a.form,
  set: (open: boolean) => {
    if (!open && !busy) a.form = null
  }
})
const confirmOpen = computed({
  get: () => !!a.confirmation,
  set: (open: boolean) => {
    if (!open) a.confirmation = null
  }
})
const submit = form.handleSubmit((values) => a.submit(values.name))
</script>
<template>
  <AppFormDialog
    v-model:open="formOpen"
    :heading="a.form?.mode === 'duplicate' ? t.duplicatePage : t.renamePage"
    :description="a.form?.mode === 'duplicate' ? t.duplicateHint : undefined"
    :error="error"
    :close-label="t.close"
    @submit="submit"
  >
    <AppFormField v-slot="field" :label="t.pageName" :error="form.errors.value.name"
      ><AppInput
        :id="field.id"
        v-model="name"
        v-bind="nameAttrs"
        :disabled="busy"
        :maxlength="CLOUD_DOCUMENT_NAME_MAX_LENGTH"
        autofocus
    /></AppFormField>
    <template #footer
      ><AppDialogCancel as-child
        ><AppButton variant="outline" :disabled="busy">{{ t.cancel }}</AppButton></AppDialogCancel
      >
      <AppButton type="submit" color="primary" variant="solid" :loading="busy">{{
        a.form?.mode === 'duplicate' ? t.duplicatePage : t.save
      }}</AppButton></template
    >
  </AppFormDialog>
  <AppConfirmationDialog
    v-model:open="confirmOpen"
    :heading="a.confirmation?.mode === 'purge' ? t.purgePage : t.trashPage"
    :description="a.confirmation?.mode === 'purge' ? t.purgeHint : t.trashConfirmHint"
    :confirm-label="a.confirmation?.mode === 'purge' ? t.purgePage : t.trashPage"
    :confirm-text="a.confirmation?.mode === 'purge' ? a.confirmation.page.name : undefined"
    :confirm-loading="busy"
    tone="danger"
    @confirm="a.performConfirmation()"
  >
    <p class="break-all text-xs font-medium">{{ a.confirmation?.page.name }}</p>
  </AppConfirmationDialog>
</template>
