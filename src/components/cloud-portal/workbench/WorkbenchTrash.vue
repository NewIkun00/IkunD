<script setup lang="ts">
import type { TrashedDocument } from '@open-pencil/cloud/contract'
import { useMessages, useLocale } from '@open-pencil/vue/i18n'

import AppButton from '@/components/ui/button/AppButton.vue'
import AppPlaceholder from '@/components/ui/feedback/AppPlaceholder.vue'
import AppSkeleton from '@/components/ui/feedback/AppSkeleton.vue'
const { documents, loading, busy, searching } = defineProps<{
  documents: TrashedDocument[]
  loading: boolean
  busy: boolean
  searching: boolean
}>()
defineEmits<{ restore: [page: TrashedDocument]; purge: [page: TrashedDocument] }>()
const t = useMessages('cloud/portal/workbench'),
  { locale } = useLocale()
const date = (value: string) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(value))
</script>
<template>
  <section data-test-id="workbench-trash" class="flex flex-col gap-3">
    <template v-if="loading"
      ><AppSkeleton v-for="index in 3" :key="index" class="h-20 rounded-lg"
    /></template>
    <template v-else-if="documents.length">
      <article
        v-for="page in documents"
        :key="page.id"
        class="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-panel p-4"
        data-test-id="trash-page-row"
      >
        <icon-lucide-file class="size-6 shrink-0 text-muted" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-xs font-medium">{{ page.name }}</p>
          <p class="mt-1 text-2xs text-muted">
            {{ page.workspaceName }} · {{ t.deletedAt }} {{ date(page.deletedAt) }}
          </p>
          <p class="mt-1 text-2xs text-muted">{{ t.autoPurgeAt }} {{ date(page.purgeAt) }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <AppButton variant="outline" :disabled="busy" @click="$emit('restore', page)"
            ><icon-lucide-rotate-ccw class="size-3.5" />{{ t.restorePage }}</AppButton
          >
          <AppButton
            v-if="page.canPurge"
            color="error"
            variant="ghost"
            :disabled="busy"
            @click="$emit('purge', page)"
            >{{ t.purgePage }}</AppButton
          >
        </div>
      </article>
    </template>
    <AppPlaceholder
      v-else
      :label="searching ? t.noResults : t.trashEmpty"
      :description="t.trashHint"
      :fill="false"
      size="panel"
      ><template #icon><icon-lucide-trash-2 class="size-10" /></template
    ></AppPlaceholder>
  </section>
</template>
