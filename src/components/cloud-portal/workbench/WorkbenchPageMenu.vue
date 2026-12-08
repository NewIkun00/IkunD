<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from 'reka-ui'
import { computed, reactive } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import type { WorkbenchPages } from '@/app/cloud-portal/workbench/pages'
import type { WorkbenchDocument } from '@/app/cloud-portal/workbench/use'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppDropdownMenuRoot from '@/components/ui/menu/AppDropdownMenuRoot.vue'
import { menu } from '@/components/ui/menu/menu'

const { page, actions, href, busy } = defineProps<{
  page: WorkbenchDocument
  actions: WorkbenchPages
  href: string
  busy: boolean
}>()
defineEmits<{ share: [] }>()
const a = reactive(actions),
  t = useMessages('cloud/portal/workbench'),
  ui = menu()
const access = computed(() => (a.access?.id === page.id ? a.access.value : null))
function opened(open: boolean) {
  if (open) void a.prepare(page)
}
</script>
<template>
  <AppDropdownMenuRoot :modal="false" @update:open="opened">
    <DropdownMenuTrigger as-child>
      <IconButton :label="t.pageActions + ': ' + page.name" :disabled="busy"
        ><icon-lucide-ellipsis class="size-4"
      /></IconButton>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="end" :side-offset="4" :class="[ui.content(), 'w-48']">
        <DropdownMenuItem as-child :class="ui.item({ justify: 'start' })"
          ><a :href="href"
            ><icon-lucide-external-link class="size-3.5" />{{ t.open }}</a
          ></DropdownMenuItem
        >
        <DropdownMenuItem v-if="a.checking" disabled :class="ui.item({ justify: 'start' })">{{
          t.checkingAccess
        }}</DropdownMenuItem>
        <DropdownMenuItem
          v-if="access?.canManageSharing"
          :class="ui.item({ justify: 'start' })"
          @select="$emit('share')"
          ><icon-lucide-share-2 class="size-3.5" />{{ t.share }}</DropdownMenuItem
        >
        <DropdownMenuItem
          v-if="access?.permission === 'edit'"
          :class="ui.item({ justify: 'start' })"
          @select="a.edit(page, 'rename')"
          ><icon-lucide-pencil class="size-3.5" />{{ t.renamePage }}</DropdownMenuItem
        >
        <DropdownMenuItem
          v-if="access?.canDuplicate"
          :class="ui.item({ justify: 'start' })"
          @select="a.edit(page, 'duplicate')"
          ><icon-lucide-copy class="size-3.5" />{{ t.duplicatePage }}</DropdownMenuItem
        >
        <DropdownMenuSeparator v-if="access?.canDelete" :class="ui.separator()" />
        <DropdownMenuItem
          v-if="access?.canDelete"
          :class="[ui.item({ justify: 'start' }), 'text-error']"
          @select="a.confirm(page, 'trash')"
          ><icon-lucide-trash-2 class="size-3.5" />{{ t.trashPage }}</DropdownMenuItem
        >
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </AppDropdownMenuRoot>
</template>
