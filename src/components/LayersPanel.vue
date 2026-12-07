<script setup lang="ts">
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from 'reka-ui'
import { tv } from 'tailwind-variants'
import { computed } from 'vue'

import { resolveEditorProfile } from '@open-pencil/core'
import { useViewportKind } from '@open-pencil/vue/editor/viewport-kind'
import { useMessages } from '@open-pencil/vue/i18n'

import { leftPanelTab as activePanel } from '@/app/ai/chat/panel'
import { useEditorStore } from '@/app/editor/active-store'
import ChatPanel from '@/components/chat/ChatPanel.vue'
import DesignCheckPanel from '@/components/design-check/DesignCheckPanel.vue'
import EditorNavigationRail from '@/components/editor/EditorNavigationRail.vue'
import AppMenu from '@/components/shell/AppMenu.vue'
import splitterTheme from '@/theme/splitter'

import AssetsPanel from './assets-panel/AssetsPanel.vue'
import LayerTree from './LayerTree/LayerTree.vue'
import PagesPanel from './PagesPanel.vue'
import SlidesPanel from './slides/SlidesPanel.vue'

const store = useEditorStore()
const { isMobile } = useViewportKind()
const filmstrip = computed(() => resolveEditorProfile(store.state).filmstrip)
const panels = useMessages('panels')
const splitterStyles = tv(splitterTheme)({ direction: 'vertical' })
</script>

<template>
  <aside
    data-test-id="layers-panel"
    class="flex min-w-0 flex-1 overflow-hidden border-e border-border bg-panel"
    style="contain: paint layout style"
  >
    <EditorNavigationRail :panel="activePanel" @select="activePanel = $event" />
    <div class="flex min-w-0 flex-1 flex-col overflow-hidden">
      <AppMenu />
      <ChatPanel v-if="!isMobile" v-show="activePanel === 'ai'" />
      <DesignCheckPanel v-show="activePanel === 'lint'" :active="activePanel === 'lint'" />
      <AssetsPanel v-if="activePanel === 'assets'" />
      <SplitterGroup
        v-else-if="activePanel === 'file' || (isMobile && activePanel !== 'lint')"
        direction="vertical"
        :key="filmstrip ? 'slides' : 'pages'"
        :auto-save-id="filmstrip ? 'slides-layout' : undefined"
        class="flex-1 overflow-hidden"
      >
        <SplitterPanel
          :default-size="filmstrip ? 55 : 14"
          :min-size="10"
          :max-size="filmstrip ? 80 : 60"
          class="flex flex-col overflow-hidden"
        >
          <SlidesPanel v-if="filmstrip" />
          <PagesPanel v-else />
        </SplitterPanel>
        <SplitterResizeHandle :class="splitterStyles.handle()">
          <div :class="splitterStyles.divider()" />
        </SplitterResizeHandle>
        <SplitterPanel
          :default-size="filmstrip ? 45 : 86"
          :min-size="20"
          class="flex flex-col overflow-hidden"
        >
          <header
            data-test-id="layers-header"
            class="shrink-0 px-3 py-2 text-2xs font-semibold text-surface"
          >
            {{ panels.layers }}
          </header>
          <LayerTree data-test-id="layers-tree" />
        </SplitterPanel>
      </SplitterGroup>
    </div>
  </aside>
</template>
