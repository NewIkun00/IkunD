<script setup lang="ts">
import { useElementVisibility } from '@vueuse/core'
import { toUint8Array } from 'js-base64'
import { ref, useTemplateRef, watch } from 'vue'

import type { CloudAPIClient } from '@open-pencil/cloud/client'
import { imageDataURL } from '@open-pencil/scene-graph/images'

const { client, pageId, revisionId } = defineProps<{
  client: CloudAPIClient
  pageId: string
  revisionId: string | null
}>()
const root = useTemplateRef<HTMLElement>('root'),
  visible = useElementVisibility(root),
  source = ref<string | null>(null)
watch(
  () => [pageId, revisionId, visible.value] as const,
  async ([id, revision, shown], _, onCleanup) => {
    let current = true
    onCleanup(() => {
      current = false
    })
    if (!shown || !revision) {
      source.value = null
      return
    }
    source.value = null
    try {
      const image = await client.getDocumentThumbnail(id, revision)
      if (current && image) source.value = imageDataURL(toUint8Array(image))
    } catch {
      if (current) source.value = null
    }
  },
  { immediate: true }
)
</script>
<template>
  <div ref="root" class="absolute inset-0 flex items-center justify-center overflow-hidden">
    <img v-if="source" :src="source" alt="" loading="lazy" class="size-full object-contain" />
    <slot v-else />
  </div>
</template>
