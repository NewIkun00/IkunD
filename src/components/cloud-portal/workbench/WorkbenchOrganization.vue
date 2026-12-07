<script setup lang="ts">
import * as v from 'valibot'
import { useForm } from 'vee-validate'
import { reactive, ref } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import type { WorkbenchOrganization } from '@/app/cloud-portal/workbench/organization'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppConfirmationDialog from '@/components/ui/dialog/AppConfirmationDialog.vue'
import AppDialogCancel from '@/components/ui/dialog/AppDialogCancel.vue'
import AppFormDialog from '@/components/ui/dialog/AppFormDialog.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppInput from '@/components/ui/input/AppInput.vue'

const { organization, busy, canCreate } = defineProps<{
  organization: WorkbenchOrganization
  busy: boolean
  canCreate: boolean
  error: string | null
}>()
const o = reactive(organization),
  t = useMessages('cloud/portal/workbench')
const open = ref(false),
  mode = ref<'project' | 'folder' | 'rename'>('folder'),
  confirm = ref(false)
const form = useForm({
  validationSchema: v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100))
  }),
  initialValues: { name: '' }
})
const [name, nameAttrs] = form.defineField('name')
function show(next: 'project' | 'folder' | 'rename') {
  mode.value = next
  form.resetForm({ values: { name: next === 'rename' ? (o.current?.name ?? '') : '' } })
  open.value = true
}
const submit = form.handleSubmit(async (values) => {
  const ok =
    mode.value === 'rename' ? await o.rename(values.name) : await o.create(values.name, mode.value)
  if (ok) open.value = false
})
</script>
<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <nav :aria-label="t.location" class="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          class="rounded text-primary hover:underline"
          @click="o.navigate(null)"
        >
          {{ t.teamHome }}
        </button>
        <template v-for="folder in o.breadcrumbs" :key="folder.id">
          <icon-lucide-chevron-right data-direction="reading" class="size-3 text-muted" />
          <button
            type="button"
            class="max-w-44 truncate rounded hover:text-primary"
            @click="o.navigate(folder.id)"
          >
            {{ folder.name }}
          </button>
        </template>
      </nav>
      <div v-if="canCreate" class="flex flex-wrap items-center gap-2">
        <AppButton variant="outline" size="xs" @click="show('project')"
          ><icon-lucide-folder-kanban class="size-3.5" />{{ t.newProject }}</AppButton
        >
        <AppButton variant="outline" size="xs" @click="show('folder')"
          ><icon-lucide-folder-plus class="size-3.5" />{{ t.newFolder }}</AppButton
        >
        <AppButton v-if="o.current" variant="ghost" size="xs" @click="show('rename')">{{
          t.renameLocation
        }}</AppButton>
        <AppButton v-if="o.current" variant="ghost" size="xs" @click="confirm = true">{{
          t.deleteEmptyLocation
        }}</AppButton>
      </div>
    </div>
    <div
      v-if="o.children.length"
      class="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3"
    >
      <button
        v-for="folder in o.children"
        :key="folder.id"
        type="button"
        class="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-panel p-4 text-start hover:bg-hover"
        @click="o.navigate(folder.id)"
      >
        <icon-lucide-folder-kanban
          v-if="folder.kind === 'project'"
          class="size-6 shrink-0 text-primary"
        /><icon-lucide-folder v-else class="size-6 shrink-0 text-muted" />
        <span class="min-w-0"
          ><span class="block truncate text-xs font-medium">{{ folder.name }}</span
          ><span class="text-2xs text-muted">{{
            folder.kind === 'project' ? t.project : t.folder
          }}</span></span
        >
      </button>
    </div>
  </section>
  <AppFormDialog
    v-model:open="open"
    :heading="
      mode === 'project' ? t.newProject : mode === 'folder' ? t.newFolder : t.renameLocation
    "
    :close-label="t.close"
    :error="error"
    @submit="submit"
  >
    <AppFormField v-slot="field" :label="t.name" :error="form.errors.value.name"
      ><AppInput :id="field.id" v-model="name" v-bind="nameAttrs" :disabled="busy" autofocus
    /></AppFormField>
    <template #footer
      ><AppDialogCancel as-child
        ><AppButton variant="outline">{{ t.cancel }}</AppButton></AppDialogCancel
      ><AppButton type="submit" color="primary" variant="solid" :loading="busy">{{
        t.save
      }}</AppButton></template
    >
  </AppFormDialog>
  <AppConfirmationDialog
    v-model:open="confirm"
    :heading="t.deleteEmptyLocation"
    :description="t.deleteLocationHint"
    :confirm-label="t.deleteEmptyLocation"
    :cancel-label="t.cancel"
    :confirm-loading="busy"
    @confirm="
      async () => {
        if (await o.remove()) confirm = false
      }
    "
  />
</template>
