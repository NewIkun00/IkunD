import { uniqBy } from 'es-toolkit'
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { CloudAPIError, createCloudAPIClient } from '@open-pencil/cloud/client'
import type {
  DocumentSummary,
  SharedDocument,
  TrashedDocument,
  WorkspaceSummary
} from '@open-pencil/cloud/contract'
import type { DocumentKind } from '@open-pencil/scene-graph'
import { useMessages } from '@open-pencil/vue/i18n'

import { usePortal } from '@/app/cloud-portal/context'
import { workbenchDocumentAddress } from '@/app/cloud-portal/editor-navigation'

export type WorkbenchDocument = DocumentSummary | SharedDocument
/** Cloud files and teams. All authority remains in the existing contract API. */
export function useWorkbench() {
  const portal = usePortal()
  const route = useRoute()
  const router = useRouter()
  const t = useMessages('cloud/portal/workbench')
  const api = createCloudAPIClient(portal.discovery.apiURL)
  const teams = shallowRef<WorkspaceSummary[]>([])
  const documents = shallowRef<WorkbenchDocument[]>([])
  const trashed = shallowRef<TrashedDocument[]>([])
  const search = ref('')
  const loading = ref(true)
  const busy = ref(false)
  const error = ref<string | null>(null)
  let generation = 0
  const view = computed(() => {
    if (route.query.view === 'trash') return 'trash'
    if (route.query.view === 'shared') return 'shared'
    if (route.query.view === 'recent') return 'recent'
    return 'team'
  })
  const personal = computed(() => teams.value.find((team) => team.personal))
  const selected = computed(
    () =>
      teams.value.find((team) => team.id === route.query.team) ?? personal.value ?? teams.value[0]
  )
  const canCreate = computed(
    () =>
      !!selected.value &&
      ['admin', 'editor'].includes(selected.value.role) &&
      (view.value === 'team' || view.value === 'recent')
  )
  const canManage = computed(() => selected.value?.role === 'admin')
  const title = computed(() => {
    if (view.value === 'trash') return t.value.trash
    if (view.value === 'shared') return t.value.shared
    if (view.value === 'recent') return t.value.recent
    if (selected.value?.personal) return t.value.personal
    return selected.value?.name ?? t.value.files
  })
  const filtered = computed(() =>
    documents.value
      .filter((file) => file.name.toLowerCase().includes(search.value.trim().toLowerCase()))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  )
  function failure(cause: unknown) {
    if (cause instanceof CloudAPIError) {
      if (cause.status === 403) return t.value.forbidden
      if (cause.status === 404) return t.value.notFound
      if (cause.code === 'last_admin') return t.value.lastAdmin
      if (cause.code === 'already_member') return t.value.alreadyMember
      if (cause.code === 'not_empty' || cause.code === 'cleanup_pending')
        return t.value.teamNotEmpty
    }
    return t.value.failed
  }
  async function load() {
    const current = ++generation
    loading.value = true
    error.value = null
    try {
      const listed = await api.listWorkspaces()
      if (current !== generation) return
      teams.value = listed.workspaces
      let trash: TrashedDocument[] = []
      let files: WorkbenchDocument[]
      if (view.value === 'trash') {
        trash = (await api.listTrash()).filter((page) => page.workspaceId === selected.value?.id)
        files = []
      } else if (view.value === 'shared') files = await api.listSharedDocuments()
      else if (view.value === 'recent') {
        const [owned, shared] = await Promise.all([
          Promise.all(teams.value.map((team) => api.listDocuments(team.id))),
          api.listSharedDocuments()
        ])
        files = uniqBy([...owned.flat(), ...shared], (file) => file.id)
      } else files = selected.value ? await api.listDocuments(selected.value.id) : []
      if (current === generation) {
        documents.value = files
        trashed.value = trash
      }
    } catch (cause) {
      if (current === generation) error.value = failure(cause)
    } finally {
      if (current === generation) loading.value = false
    }
  }
  async function mutate(action: () => Promise<unknown>): Promise<boolean> {
    if (busy.value) return false
    busy.value = true
    error.value = null
    try {
      await action()
      return true
    } catch (cause) {
      error.value = failure(cause)
      return false
    } finally {
      busy.value = false
    }
  }
  function selectTeam(id: string) {
    void router.push({ path: '/files', query: { team: id } })
  }
  function selectView(next: 'shared' | 'recent' | 'trash') {
    void router.push({ path: '/files', query: { view: next, team: selected.value?.id } })
  }
  async function createTeam(name: string) {
    return mutate(async () => {
      const team = await api.createWorkspace(name)
      teams.value = [...teams.value, team]
      selectTeam(team.id)
    })
  }
  async function createDocument(name: string, kind: DocumentKind, folderId?: string) {
    const team = selected.value
    if (!team || !canCreate.value) return false
    return mutate(async () => {
      const file = await api.createDocument(team.id, {
        id: crypto.randomUUID(),
        name,
        kind,
        ...(folderId ? { folderId } : {})
      })
      globalThis.location.assign(workbenchDocumentAddress(file.id, route.fullPath))
    })
  }
  async function signOut() {
    await mutate(async () => {
      const result = await portal.auth.signOut()
      if (!result.ok) throw new Error('Sign out failed')
      globalThis.location.assign('/auth/sign-in')
    })
  }
  watch(
    () => route.fullPath,
    () => void load(),
    { immediate: true }
  )
  return {
    portal,
    api,
    teams,
    documents,
    trashed,
    filtered,
    search,
    loading,
    busy,
    error,
    view,
    personal,
    selected,
    canCreate,
    canManage,
    title,
    load,
    mutate,
    selectTeam,
    selectView,
    createTeam,
    createDocument,
    signOut,
    failure
  }
}
export type Workbench = ReturnType<typeof useWorkbench>
