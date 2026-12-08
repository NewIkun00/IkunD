<script setup lang="ts">
import { computed } from 'vue'

import type { CloudAPIClient } from '@open-pencil/cloud/client'
import type { WorkspaceFolder } from '@open-pencil/cloud/contract'
import { useMessages } from '@open-pencil/vue/i18n'
import { vTestId } from '@open-pencil/vue/testing'

import type { WorkbenchDocument } from '@/app/cloud-portal/workbench/use'

import { workbenchUI } from './ui'
import WorkbenchPagePreview from './WorkbenchPagePreview.vue'

const {
  folder,
  pages,
  client,
  updated,
  view = 'grid'
} = defineProps<{
  folder: WorkspaceFolder
  pages: WorkbenchDocument[]
  client: CloudAPIClient
  view?: 'grid' | 'list'
  updated: string
}>()
defineEmits<{ open: [] }>()
const t = useMessages('cloud/portal/workbench')
const ui = computed(() => workbenchUI({ view }))
const previews = computed(() => Array.from({ length: 3 }, (_, index) => pages[index]))
</script>
<template>
  <button
    type="button"
    :class="ui.projectCard()"
    :aria-label="t.openProject + ': ' + folder.name"
    v-test-id="'project-card-' + folder.id"
    @click="$emit('open')"
  >
    <span :class="ui.projectPreviews()">
      <span
        v-for="(page, index) in previews"
        :key="index"
        :class="ui.projectPreview()"
        :data-empty="!page || undefined"
      >
        <WorkbenchPagePreview
          v-if="page"
          :client="client"
          :page-id="page.id"
          :revision-id="page.currentRevisionId"
        >
          <icon-lucide-file-image class="size-4 text-muted/50" />
        </WorkbenchPagePreview>
      </span>
    </span>
    <span class="flex min-w-0 items-center gap-3">
      <icon-lucide-folder class="size-5 shrink-0 text-muted" />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-xs font-medium">{{ folder.name }}</span>
        <span class="mt-1 block text-2xs text-muted"
          >{{ pages.length }} {{ t.pagesLabel }} · {{ t.updated }} {{ updated }}</span
        >
      </span>
    </span>
  </button>
</template>
