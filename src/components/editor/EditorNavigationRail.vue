<script setup lang="ts">
import { computed } from 'vue'

import { resolveEditorProfile } from '@open-pencil/core'
import { useViewportKind } from '@open-pencil/vue/editor/viewport-kind'
import { useMessages } from '@open-pencil/vue/i18n'

import { toggleChatPanel } from '@/app/ai/chat/panel'
import { useEditorStore } from '@/app/editor/active-store'
import { openSettingsDialog } from '@/app/settings/dialog'
import { resolvedAppTheme } from '@/app/shell/theme'
import BrandMark from '@/components/brand/BrandMark.vue'
import IconButton from '@/components/ui/button/IconButton.vue'

defineProps<{ panel: 'file' | 'assets' | 'ai' | 'lint' }>()
const emit = defineEmits<{ select: [panel: 'file' | 'assets' | 'ai' | 'lint'] }>()
const store = useEditorStore()
const { isMobile } = useViewportKind()
const menu = useMessages('menu')
const panels = useMessages('panels')
const settings = useMessages('settings')
const variables = useMessages('variables/panel')
const checks = useMessages('design-check')
const lints = computed(() => resolveEditorProfile(store.state).lint)
function select(panel: 'file' | 'assets' | 'ai' | 'lint') {
  if (panel === 'ai' && isMobile.value) {
    toggleChatPanel(store, true)
    return
  }
  emit('select', panel)
}
</script>

<template>
  <nav
    :aria-label="panels.layers"
    class="flex w-14 shrink-0 flex-col items-center gap-3 border-e border-border bg-panel py-3"
  >
    <BrandMark variant="app-icon" :appearance="resolvedAppTheme" class="mb-2 size-6" />
    <button
      type="button"
      :aria-label="menu.file"
      :aria-pressed="panel === 'file'"
      :data-active="panel === 'file' || undefined"
      data-test-id="left-panel-layers-tab"
      class="flex w-11 flex-col items-center gap-1 rounded-lg py-2 text-3xs text-muted hover:bg-hover data-active:bg-accent/10 data-active:text-accent"
      @click="select('file')"
    >
      <icon-lucide-file class="size-4" /><span>{{ menu.file }}</span>
    </button>
    <button
      type="button"
      :aria-label="panels.assets"
      :aria-pressed="panel === 'assets'"
      :data-active="panel === 'assets' || undefined"
      data-test-id="left-panel-assets-tab"
      class="flex w-11 flex-col items-center gap-1 rounded-lg py-2 text-3xs text-muted hover:bg-hover data-active:bg-accent/10 data-active:text-accent"
      @click="select('assets')"
    >
      <icon-lucide-shapes class="size-4" /><span>{{ panels.assets }}</span>
    </button>
    <button
      type="button"
      :aria-label="panels.ai"
      data-test-id="properties-tab-ai"
      :aria-pressed="panel === 'ai'"
      :data-active="panel === 'ai' || undefined"
      class="flex w-11 flex-col items-center gap-1 rounded-lg py-2 text-3xs text-muted hover:bg-hover data-active:bg-accent/10 data-active:text-accent"
      @click="select(panel === 'ai' ? 'file' : 'ai')"
    >
      <icon-lucide-sparkles class="size-4" /><span>{{ panels.ai }}</span>
    </button>
    <div class="my-1 w-6 border-t border-border" />
    <button
      type="button"
      :aria-label="variables.localVariables"
      aria-haspopup="dialog"
      :aria-expanded="store.state.variablesOpen"
      :data-active="store.state.variablesOpen || undefined"
      class="flex w-11 flex-col items-center gap-1 rounded-lg py-2 text-3xs text-muted hover:bg-hover data-active:bg-accent/10 data-active:text-accent"
      @click="store.state.variablesOpen = true"
    >
      <icon-lucide-variable class="size-4" aria-hidden="true" /><span>{{ panels.variables }}</span>
    </button>
    <button
      v-if="lints"
      type="button"
      :aria-label="checks.tab"
      data-test-id="properties-tab-lint"
      :aria-pressed="panel === 'lint'"
      :data-active="panel === 'lint' || undefined"
      class="flex w-11 flex-col items-center gap-1 rounded-lg py-2 text-3xs text-muted hover:bg-hover data-active:bg-accent/10 data-active:text-accent"
      @click="select(panel === 'lint' ? 'file' : 'lint')"
    >
      <icon-lucide-list-checks class="size-4" aria-hidden="true" /><span>{{ checks.tab }}</span>
    </button>
    <div class="flex-1" />
    <IconButton
      :label="settings.title"
      data-test-id="app-settings-trigger"
      @click="openSettingsDialog()"
      ><icon-lucide-settings class="size-4"
    /></IconButton>
  </nav>
</template>
