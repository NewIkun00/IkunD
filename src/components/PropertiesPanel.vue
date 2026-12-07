<script setup lang="ts">
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { tv } from 'tailwind-variants'
import { computed, watchEffect } from 'vue'

import { resolveEditorProfile } from '@open-pencil/core'
import { useMessages } from '@open-pencil/vue/i18n'

import { leftPanelTab } from '@/app/ai/chat/panel'
import { useAIChat } from '@/app/ai/chat/use'
import { useCloudInspection, isVersionHistoryOpen } from '@/app/cloud/integration'
import { useEditorStore } from '@/app/editor/active-store'
import { CloudVersionHistory } from '@/components/cloud/integration'
import propertiesTabsTheme from '@/theme/panel/properties-tabs'

import CodePanel from './CodePanel.vue'
import CommentsPanel from './comments/CommentsPanel.vue'
import DesignPanel from './DesignPanel.vue'
import ZoomDropdown from './editor/ZoomDropdown.vue'
import MotionPanel from './motion/panel/MotionPanel.vue'
import AnimatePanel from './slides/animate/AnimatePanel.vue'

const propertiesTabs = tv(propertiesTabsTheme)

const { activeTab } = useAIChat()
const panels = useMessages('panels')
const slideMessages = useMessages('slides')
const motionMessages = useMessages('panels/motion')
const store = useEditorStore()
const canInspect = useCloudInspection(store)

const tabStyles = propertiesTabs()
/** The Comment tool turns the sidebar into the comments list, as in Figma; the tabs keep their state. */
const commenting = computed(() => store.state.activeTool === 'COMMENT')
/** Version history takes the sidebar while it is open, for the document and a version alike. */
const history = computed(() => isVersionHistoryOpen(store))

/** Whether the document has design lint: a board has none, as FigJam has none. */
const lints = computed(() => resolveEditorProfile(store.state).lint)
/** Whether the document is a deck, whose slides and layers animate. */
const animates = computed(() => resolveEditorProfile(store.state).filmstrip)
// A board opened on the Lint tab, or a design on the Animate tab, shows Design instead.
watchEffect(() => {
  // Older internal callers that request the AI tab now open the left sidebar.
  if (activeTab.value === 'ai') {
    leftPanelTab.value = 'ai'
    activeTab.value = 'design'
  }
  if (activeTab.value === 'lint') {
    leftPanelTab.value = 'lint'
    activeTab.value = 'design'
  }
  if (activeTab.value === 'code' && !canInspect.value) activeTab.value = 'design'
  if (!lints.value && leftPanelTab.value === 'lint') leftPanelTab.value = 'file'
  if (!animates.value && activeTab.value === 'animate') activeTab.value = 'design'
  // A deck animates on its Animate tab, which takes Motion's place.
  if (animates.value && activeTab.value === 'motion') activeTab.value = 'design'
})
</script>

<template>
  <aside
    data-test-id="properties-panel"
    class="flex min-w-0 flex-1 flex-col overflow-hidden border-s border-border bg-panel"
    style="contain: paint layout style"
  >
    <CloudVersionHistory v-if="history" />
    <CommentsPanel v-else-if="commenting" />
    <TabsRoot
      v-show="!commenting && !history"
      v-model="activeTab"
      class="flex min-h-0 flex-1 flex-col"
    >
      <TabsList :class="tabStyles.list()">
        <TabsTrigger
          value="design"
          data-test-id="properties-tab-design"
          :class="tabStyles.trigger()"
        >
          {{ panels.design }}
        </TabsTrigger>
        <TabsTrigger
          v-if="!animates"
          value="motion"
          data-test-id="properties-tab-motion"
          :class="tabStyles.trigger()"
        >
          <icon-lucide-diamond :class="tabStyles.icon()" aria-hidden="true" />
          <span :class="tabStyles.label()">{{ motionMessages.motion }}</span>
        </TabsTrigger>
        <TabsTrigger
          v-if="animates"
          value="animate"
          data-test-id="properties-tab-animate"
          :class="tabStyles.trigger()"
        >
          <icon-lucide-wand-sparkles :class="tabStyles.icon()" aria-hidden="true" />
          <span :class="tabStyles.label()">{{ slideMessages.animate }}</span>
        </TabsTrigger>
        <TabsTrigger
          v-if="canInspect"
          value="code"
          data-test-id="properties-tab-code"
          :class="tabStyles.trigger()"
        >
          <icon-lucide-code :class="tabStyles.icon()" aria-hidden="true" />
          <span :class="tabStyles.label()">{{ panels.code }}</span>
        </TabsTrigger>
        <ZoomDropdown v-if="activeTab === 'design'" />
      </TabsList>

      <TabsContent
        value="design"
        class="flex min-h-0 flex-1 flex-col"
        :force-mount="true"
        :hidden="activeTab !== 'design'"
      >
        <DesignPanel />
      </TabsContent>

      <TabsContent
        value="motion"
        class="flex min-h-0 flex-1 flex-col"
        :hidden="activeTab !== 'motion'"
      >
        <MotionPanel v-if="activeTab === 'motion'" />
      </TabsContent>

      <TabsContent
        v-if="animates"
        value="animate"
        class="flex min-h-0 flex-1 flex-col"
        :hidden="activeTab !== 'animate'"
      >
        <AnimatePanel v-if="activeTab === 'animate'" />
      </TabsContent>

      <TabsContent
        v-if="canInspect"
        value="code"
        class="flex min-h-0 flex-1 flex-col"
        :force-mount="true"
        :hidden="activeTab !== 'code'"
      >
        <CodePanel :active="activeTab === 'code'" />
      </TabsContent>
    </TabsRoot>
  </aside>
</template>
