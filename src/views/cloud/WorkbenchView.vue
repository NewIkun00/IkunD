<script setup lang="ts">
import { useHead } from '@unhead/vue'
import * as v from 'valibot'
import { useForm } from 'vee-validate'
import { computed, reactive, ref } from 'vue'

import type { DocumentKind } from '@open-pencil/scene-graph'
import { useMessages } from '@open-pencil/vue/i18n'
import { vTestId } from '@open-pencil/vue/testing'

import { useWorkbenchAccess } from '@/app/cloud-portal/workbench/access'
import { useWorkbenchOrganization } from '@/app/cloud-portal/workbench/organization'
import { useWorkbench } from '@/app/cloud-portal/workbench/use'
import BrandMark from '@/components/brand/BrandMark.vue'
import { workbenchUI } from '@/components/cloud-portal/workbench/ui'
import WorkbenchAccessDialog from '@/components/cloud-portal/workbench/WorkbenchAccessDialog.vue'
import WorkbenchOrganization from '@/components/cloud-portal/workbench/WorkbenchOrganization.vue'
import WorkbenchPagePreview from '@/components/cloud-portal/workbench/WorkbenchPagePreview.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppDialogCancel from '@/components/ui/dialog/AppDialogCancel.vue'
import AppFormDialog from '@/components/ui/dialog/AppFormDialog.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppPlaceholder from '@/components/ui/feedback/AppPlaceholder.vue'
import AppSkeleton from '@/components/ui/feedback/AppSkeleton.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'

const t = useMessages('cloud/portal/workbench')
const model = useWorkbench()
const access = useWorkbenchAccess(model)
const organization = useWorkbenchOrganization(model)
const o = reactive(organization)
const visiblePages = computed(() => organization.filter(model.filtered.value))
const account = computed(() => model.portal.account.value)
const w = reactive(model)
const a = reactive(access)
const ui = workbenchUI()
useHead({ title: () => t.value.files })
const createOpen = ref(false)
const creatingTeam = ref(false)
const kind = ref<DocumentKind>('design')
const form = useForm({
  validationSchema: v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100))
  }),
  initialValues: { name: '' }
})
const [name, nameAttrs] = form.defineField('name')
function showCreate(team = false) {
  creatingTeam.value = team
  kind.value = 'design'
  form.resetForm({ values: { name: team ? '' : t.value.defaultName } })
  w.error = null
  createOpen.value = true
}
const submit = form.handleSubmit(async (values) => {
  const success = creatingTeam.value
    ? await w.createTeam(values.name)
    : await w.createDocument(values.name, kind.value, o.current?.id)
  if (success) createOpen.value = false
})
async function refresh() {
  await Promise.all([w.load(), o.load()])
}
const kinds = () => [
  { value: 'design' as const, label: t.value.design },
  { value: 'board' as const, label: t.value.whiteboard },
  { value: 'slides' as const, label: t.value.slides }
]
const kindName = (value: DocumentKind) => kinds().find((item) => item.value === value)?.label
</script>

<template>
  <div :class="ui.root()" data-test-id="workbench">
    <aside :class="ui.sidebar()">
      <a href="/files" :class="ui.brand()"
        ><BrandMark variant="micro" decorative class="size-6" /><span>IkunD</span></a
      >
      <nav :class="ui.section()" :aria-label="t.files">
        <button
          :class="ui.nav()"
          :data-active="w.view === 'recent'"
          @click="w.selectView('recent')"
        >
          <icon-lucide-clock-3 class="size-4" />{{ t.recent }}
        </button>
        <button
          :class="ui.nav()"
          :data-active="w.view === 'shared'"
          @click="w.selectView('shared')"
        >
          <icon-lucide-users class="size-4" />{{ t.shared }}
        </button>
      </nav>
      <nav :class="ui.section()" :aria-label="t.teams">
        <div class="mb-2 flex items-center justify-between">
          <span :class="ui.caption()">{{ t.teams }}</span
          ><IconButton :label="t.newTeam" @click="showCreate(true)"
            ><icon-lucide-plus class="size-4"
          /></IconButton>
        </div>
        <button
          v-for="team in w.teams"
          :key="team.id"
          :class="ui.nav()"
          :data-active="w.view === 'team' && w.selected?.id === team.id"
          @click="w.selectTeam(team.id)"
        >
          <icon-lucide-user-round v-if="team.personal" class="size-4 shrink-0" /><icon-lucide-users
            v-else
            class="size-4 shrink-0"
          />
          <span class="truncate">{{ team.personal ? t.personal : team.name }}</span>
        </button>
        <button :class="ui.nav()" @click="showCreate(true)">
          <icon-lucide-plus class="size-4" />{{ t.newTeam }}
        </button>
      </nav>
      <div :class="ui.footer()">
        <p :class="ui.caption()" class="mb-2 truncate">{{ account?.user.name }}</p>
        <a href="/account" :class="ui.nav()"
          ><icon-lucide-settings class="size-4" />{{ t.account }}</a
        >
        <a v-if="account?.user.deploymentRole === 'admin'" href="/admin" :class="ui.nav()"
          ><icon-lucide-shield class="size-4" />{{ t.adminConsole }}</a
        >
        <button :class="ui.nav()" :disabled="w.busy" @click="w.signOut()">
          <icon-lucide-log-out class="size-4" />{{ t.signOut }}
        </button>
      </div>
    </aside>
    <main :class="ui.main()">
      <header :class="ui.toolbar()">
        <AppInput
          v-model="w.search"
          type="search"
          :aria-label="t.search"
          :placeholder="t.search"
          class="w-72 max-w-full"
          ><template #leading><icon-lucide-search class="size-4" /></template
        ></AppInput>
        <div class="flex items-center gap-2">
          <IconButton :label="t.refresh" @click="refresh"
            ><icon-lucide-refresh-cw class="size-4"
          /></IconButton>
          <AppButton v-if="w.canCreate" color="primary" variant="solid" @click="showCreate()"
            ><icon-lucide-plus class="size-4" />{{ t.newBoard }}</AppButton
          >
        </div>
      </header>
      <section :class="ui.content()">
        <div :class="ui.titleRow()">
          <div>
            <h1 :class="ui.title()">{{ w.title }}</h1>
            <p :class="ui.description()">
              {{
                w.view === 'shared'
                  ? t.documentHint
                  : w.selected?.personal
                    ? t.personalHint
                    : t.teamHint
              }}
            </p>
          </div>
          <AppButton
            v-if="w.selected && w.view === 'team'"
            variant="outline"
            @click="a.showTeam(w.selected)"
            ><icon-lucide-users class="size-4" />{{ t.manageTeam }}</AppButton
          >
        </div>
        <WorkbenchOrganization
          v-if="w.view === 'team'"
          :organization="organization"
          :busy="w.busy"
          :can-create="w.canCreate"
          :error="w.error"
        />
        <p v-if="w.view === 'team'" class="text-2xs text-muted">{{ t.organizationHint }}</p>
        <AppAlert v-if="w.error" tone="error" :heading="w.error" />
        <AppAlert
          v-if="!w.loading && w.view === 'team' && !w.canCreate"
          :heading="w.selected?.role === 'developer' ? t.developerHint : t.readOnlyHint"
        />
        <div v-if="w.loading || o.loading" :class="ui.grid()">
          <AppSkeleton v-for="index in 6" :key="index" :class="ui.skeleton()" />
        </div>
        <div v-else-if="visiblePages.length" :class="ui.grid()">
          <article
            v-for="file in visiblePages"
            :key="file.id"
            :class="ui.card()"
            v-test-id="'board-card-' + file.id"
          >
            <a
              :href="'/documents/' + file.id"
              :class="ui.preview()"
              :aria-label="t.open + ': ' + file.name"
            >
              <WorkbenchPagePreview
                :client="w.api"
                :page-id="file.id"
                :revision-id="file.currentRevisionId"
              >
                <div class="flex flex-col items-center gap-4">
                  <icon-lucide-layout-template
                    v-if="file.kind === 'design'"
                    class="size-14"
                  /><icon-lucide-sticky-note
                    v-else-if="file.kind === 'board'"
                    class="size-14"
                  /><icon-lucide-presentation v-else class="size-14" /><span class="text-xs">{{
                    kindName(file.kind)
                  }}</span>
                </div>
              </WorkbenchPagePreview>
            </a>
            <div :class="ui.file()">
              <div class="min-w-0 flex-1">
                <a :href="'/documents/' + file.id" :class="ui.fileName()">{{ file.name }}</a>
                <p :class="ui.meta()">
                  {{ t.updated }} {{ new Date(file.updatedAt).toLocaleDateString() }}
                </p>
              </div>
              <IconButton :label="t.share + ': ' + file.name" @click="a.showDocument(file)"
                ><icon-lucide-share-2 class="size-4"
              /></IconButton>
            </div>
            <div v-if="w.view === 'team' && w.canCreate" class="border-t border-border px-4 py-2">
              <AppSelect
                :model-value="o.placement(file.id) ?? 'root'"
                :options="o.destinations"
                :disabled="w.busy"
                :aria-label="t.movePage + ': ' + file.name"
                @update:model-value="o.move(file.id, $event)"
              />
            </div>
          </article>
        </div>
        <AppPlaceholder
          v-else
          :label="w.search ? t.noResults : t.empty"
          :description="t.emptyDescription"
          :fill="false"
          size="panel"
          :class="ui.empty()"
        >
          <template #icon><icon-lucide-layout-template class="size-10" /></template>
          <template v-if="w.canCreate" #action
            ><AppButton color="primary" variant="solid" @click="showCreate()">{{
              t.newBoard
            }}</AppButton></template
          >
        </AppPlaceholder>
      </section>
    </main>
    <AppFormDialog
      v-model:open="createOpen"
      :heading="creatingTeam ? t.newTeam : t.newBoard"
      :description="creatingTeam ? t.teamHint : t.emptyDescription"
      :error="w.error"
      @submit="submit"
    >
      <AppFormField v-slot="field" :label="t.name" :error="form.errors.value.name"
        ><AppInput
          :id="field.id"
          v-model="name"
          v-bind="nameAttrs"
          autofocus
          :state="form.errors.value.name ? 'invalid' : 'idle'"
      /></AppFormField>
      <AppFormField v-if="!creatingTeam" :label="t.newBoard" :label-for="false"
        ><AppSelect v-model="kind" :options="kinds()" :aria-label="t.newBoard"
      /></AppFormField>
      <template #footer
        ><AppDialogCancel :disabled="w.busy">{{ t.cancel }}</AppDialogCancel
        ><AppButton type="submit" color="primary" variant="solid" :loading="w.busy">{{
          t.create
        }}</AppButton></template
      >
    </AppFormDialog>
    <WorkbenchAccessDialog
      :key="a.team?.id ?? a.document?.id ?? 'access'"
      :access="access"
      :busy="w.busy"
      :error="w.error"
      :self="account?.user.userId ?? ''"
    />
  </div>
</template>
