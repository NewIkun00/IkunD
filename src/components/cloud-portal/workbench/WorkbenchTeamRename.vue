<script setup lang="ts">
import * as v from 'valibot'
import { useForm } from 'vee-validate'

import { useMessages } from '@open-pencil/vue/i18n'

import AppButton from '@/components/ui/button/AppButton.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
const { name, busy } = defineProps<{ name: string; busy: boolean }>()
const emit = defineEmits<{ rename: [name: string] }>()
const t = useMessages('cloud/portal/workbench')
const form = useForm({
  validationSchema: v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100))
  }),
  initialValues: { name }
})
const [value, attrs] = form.defineField('name')
const submit = form.handleSubmit((values) => emit('rename', values.name))
</script>
<template>
  <form class="flex items-end gap-3" @submit.prevent="submit">
    <AppFormField
      v-slot="field"
      :label="t.renameTeam"
      :error="form.errors.value.name"
      class="flex-1"
      ><AppInput :id="field.id" v-model="value" v-bind="attrs" :disabled="busy"
    /></AppFormField>
    <AppButton type="submit" variant="outline" :disabled="busy || value.trim() === name">{{
      t.save
    }}</AppButton>
  </form>
</template>
