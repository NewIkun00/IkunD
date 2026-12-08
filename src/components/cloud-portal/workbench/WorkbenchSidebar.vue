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

import type { WorkbenchOrganization } from '@/app/cloud-portal/workbench/organization'
import type { Workbench } from '@/app/cloud-portal/workbench/use'
import AccountAvatar from '@/components/presence/AccountAvatar.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
import AppDropdownMenuRoot from '@/components/ui/menu/AppDropdownMenuRoot.vue'
import { menu } from '@/components/ui/menu/menu'
import AppSelect from '@/components/ui/select/AppSelect.vue'

import { workbenchUI } from './ui'

const { workbench, organization } = defineProps<{
  workbench: Workbench
  organization: WorkbenchOrganization
}>()
const emit = defineEmits<{ createTeam: []; createProject: []; manageTeam: [] }>()
const w = reactive(workbench),
  o = reactive(organization)
const account = computed(() => w.portal.account)
const projects = computed(() =>
  o.data.folders.filter((f) => f.parentId === null).sort((a, b) => a.name.localeCompare(b.name))
)
const activeProject = computed(() => o.breadcrumbs[0]?.id)
const t = useMessages('cloud/portal/workbench')
const ui = workbenchUI(),
  menuUI = menu()
const teamOptions = computed(() =>
  w.teams.map((team) => ({ value: team.id, label: team.personal ? t.value.personal : team.name }))
)
function showProjects() {
  if (w.selected) w.selectTeam(w.selected.id)
}
</script>
<template>
  <aside :class="ui.sidebar()" data-test-id="workbench-sidebar">
    <div :class="ui.accountRow()">
      <AppDropdownMenuRoot :modal="false">
        <DropdownMenuTrigger as-child>
          <button type="button" :class="ui.accountButton()" :aria-label="t.accountMenu">
            <AccountAvatar
              :id="account?.user.userId ?? 'ikund'"
              :name="account?.user.name ?? 'IkunD'"
              size="md"
            />
            <span class="min-w-0 flex-1 truncate text-start text-xs font-medium">{{
              account?.user.name ?? 'IkunD'
            }}</span>
            <icon-lucide-chevron-down class="size-3 text-muted" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="start" :side-offset="6" :class="[menuUI.content(), 'w-56']">
            <DropdownMenuItem as-child :class="menuUI.item({ justify: 'start' })"
              ><a href="/account"
                ><icon-lucide-settings class="size-4" />{{ t.account }}</a
              ></DropdownMenuItem
            >
            <DropdownMenuItem
              v-if="account?.user.deploymentRole === 'admin'"
              as-child
              :class="menuUI.item({ justify: 'start' })"
              ><a href="/admin"
                ><icon-lucide-shield class="size-4" />{{ t.adminConsole }}</a
              ></DropdownMenuItem
            >
            <DropdownMenuSeparator :class="menuUI.separator()" />
            <DropdownMenuItem
              :disabled="w.busy"
              :class="menuUI.item({ justify: 'start' })"
              @select="w.signOut()"
              ><icon-lucide-log-out class="size-4" />{{ t.signOut }}</DropdownMenuItem
            >
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </AppDropdownMenuRoot>
    </div>
    <div class="px-3 pb-3">
      <AppInput
        v-model="w.search"
        type="search"
        :aria-label="t.searchWorkspace"
        :placeholder="t.searchWorkspace"
        density="compact"
      >
        <template #leading><icon-lucide-search class="size-3.5" /></template>
      </AppInput>
    </div>
    <nav :class="ui.section()" :aria-label="t.files">
      <button :class="ui.nav()" :data-active="w.view === 'recent'" @click="w.selectView('recent')">
        <icon-lucide-clock-3 class="size-4" />{{ t.recent }}
      </button>
      <button :class="ui.nav()" :data-active="w.view === 'shared'" @click="w.selectView('shared')">
        <icon-lucide-users class="size-4" />{{ t.shared }}
      </button>
    </nav>
    <section :class="ui.teamSection()">
      <div class="mb-2 flex items-center justify-between px-2">
        <span :class="ui.caption()">{{ t.teams }}</span>
        <IconButton :label="t.newTeam" @click="emit('createTeam')"
          ><icon-lucide-plus class="size-3.5"
        /></IconButton>
      </div>
      <AppSelect
        v-if="w.selected"
        :model-value="w.selected.id"
        :options="teamOptions"
        :label="t.switchTeam"
        :ui="{ trigger: 'w-full' }"
        @update:model-value="w.selectTeam($event)"
      />
      <nav :class="ui.section()" :aria-label="t.teamHome">
        <button
          :class="ui.nav()"
          :data-active="w.view === 'team' && !o.current && !o.unfiled"
          @click="showProjects"
        >
          <icon-lucide-layout-grid class="size-4" />{{ t.allProjects }}
        </button>
        <button
          :class="ui.nav()"
          :data-active="w.view === 'team' && o.unfiled"
          @click="o.navigateUnfiled()"
        >
          <icon-lucide-file class="size-4" />{{ t.unfiled }}
        </button>
        <button :class="ui.nav()" :data-active="w.view === 'trash'" @click="w.selectView('trash')">
          <icon-lucide-trash-2 class="size-4" />{{ t.trash }}
        </button>
        <button v-if="w.canManage" :class="ui.nav()" @click="emit('manageTeam')">
          <icon-lucide-users-round class="size-4" />{{ t.manageTeam }}
        </button>
      </nav>
    </section>
    <nav :class="ui.projectNav()" :aria-label="t.projectList">
      <div class="mb-2 flex items-center justify-between px-2">
        <span :class="ui.caption()">{{ t.projectList }}</span>
        <IconButton
          v-if="w.selected && ['admin', 'editor'].includes(w.selected.role)"
          :label="t.newProject"
          :disabled="o.loading || w.loading"
          @click="emit('createProject')"
          ><icon-lucide-plus class="size-3.5"
        /></IconButton>
      </div>
      <button
        v-for="project in projects"
        :key="project.id"
        :class="ui.nav()"
        :data-active="w.view === 'team' && activeProject === project.id"
        @click="o.navigate(project.id)"
      >
        <icon-lucide-folder class="size-4 shrink-0 text-muted" /><span class="truncate">{{
          project.name
        }}</span>
      </button>
      <p
        v-if="!projects.length && !o.loading"
        class="px-3 py-2 text-2xs leading-relaxed text-muted"
      >
        {{ t.projectListEmpty }}
      </p>
    </nav>
    <div :class="ui.footer()"><span class="px-3 py-2 text-2xs text-muted">IkunD</span></div>
  </aside>
</template>
