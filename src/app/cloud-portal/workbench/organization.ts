import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { CloudAPIError } from '@open-pencil/cloud/client'
import type { WorkspaceOrganization } from '@open-pencil/cloud/contract'
import { useMessages } from '@open-pencil/vue/i18n'

import { owningProject, projectPages } from './project'
import type { Workbench, WorkbenchDocument } from './use'

/** Team-owned organization. Routes name the location; data and permissions come from Cloud. */
export function useWorkbenchOrganization(workbench: Workbench) {
  const route = useRoute(),
    router = useRouter(),
    t = useMessages('cloud/portal/workbench')
  const data = shallowRef<WorkspaceOrganization>({ folders: [], placements: [] })
  const loading = ref(false)
  let generation = 0
  const current = computed(() => {
    if (workbench.view.value !== 'team' || typeof route.query.folder !== 'string') return null
    return owningProject(route.query.folder, data.value)
  })
  const unfiled = computed(
    () => workbench.view.value === 'team' && route.query.section === 'unfiled'
  )
  function navigateUnfiled() {
    const team = workbench.selected.value
    if (team) void router.push({ path: '/files', query: { team: team.id, section: 'unfiled' } })
  }
  const children = computed(() =>
    workbench.view.value === 'team' && !current.value
      ? data.value.folders.filter((item) => item.parentId === null)
      : []
  )
  const breadcrumbs = computed(() => (current.value ? [current.value] : []))
  function navigate(id: string | null) {
    const team = workbench.selected.value
    if (team)
      void router.push({
        path: '/files',
        query: { team: team.id, ...(id ? { folder: id } : {}) }
      })
  }
  async function load() {
    const team = workbench.selected.value,
      run = ++generation
    data.value = { folders: [], placements: [] }
    if (!team) {
      loading.value = false
      return
    }
    loading.value = true
    try {
      const next = await workbench.api.organization(team.id)
      if (run === generation) data.value = next
    } catch (error) {
      if (run === generation) workbench.error.value = workbench.failure(error)
    } finally {
      if (run === generation) loading.value = false
    }
  }
  function placement(id: string) {
    const folderId = data.value.placements.find((p) => p.documentId === id)?.folderId
    return folderId ? (owningProject(folderId, data.value)?.id ?? null) : null
  }
  function filter(pages: WorkbenchDocument[]) {
    if (workbench.view.value !== 'team' || workbench.search.value.trim()) return pages
    if (current.value) return projectPages(current.value.id, data.value, pages)
    return pages.filter((p) => placement(p.id) === null)
  }
  const destinations = computed(() => [
    { value: 'root', label: t.value.unfiled },
    ...data.value.folders
      .filter((item) => item.parentId === null)
      .map((item) => ({ value: item.id, label: item.name }))
  ])
  async function create(name: string) {
    const team = workbench.selected.value
    if (!team || !['admin', 'editor'].includes(team.role)) return false
    let id: string | undefined
    const success = await workbench.mutate(async () => {
      const value = await workbench.api.createFolder(team.id, {
        name,
        kind: 'project',
        parentId: null
      })
      id = value.id
    })
    if (success) {
      await load()
      if (id) navigate(id)
    }
    return success
  }
  async function rename(name: string) {
    const team = workbench.selected.value,
      folder = current.value
    if (!team || !folder) return false
    const success = await workbench.mutate(() =>
      workbench.api.renameFolder(team.id, folder.id, name)
    )
    if (success) await load()
    return success
  }
  async function remove() {
    const team = workbench.selected.value,
      folder = current.value
    if (!team || !folder) return false
    let notEmpty = false
    const success = await workbench.mutate(async () => {
      try {
        await workbench.api.removeFolder(team.id, folder.id)
      } catch (error) {
        notEmpty = error instanceof CloudAPIError && error.code === 'not_empty'
        throw error
      }
    })
    if (success) {
      navigate(folder.parentId)
      await load()
    } else if (notEmpty) workbench.error.value = t.value.folderNotEmpty
    return success
  }
  async function move(documentId: string, destination: string) {
    const team = workbench.selected.value
    if (!team || !workbench.canCreate.value) return
    const success = await workbench.mutate(() =>
      workbench.api.placeDocument(team.id, documentId, destination === 'root' ? null : destination)
    )
    if (success) await load()
  }
  watch(
    () => workbench.selected.value?.id,
    () => void load(),
    { immediate: true }
  )
  return {
    data,
    loading,
    current,
    unfiled,
    navigateUnfiled,
    children,
    breadcrumbs,
    destinations,
    navigate,
    filter,
    placement,
    create,
    rename,
    remove,
    move,
    load
  }
}
export type WorkbenchOrganization = ReturnType<typeof useWorkbenchOrganization>
