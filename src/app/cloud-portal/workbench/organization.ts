import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { CloudAPIError } from '@open-pencil/cloud/client'
import type { WorkspaceFolder, WorkspaceOrganization } from '@open-pencil/cloud/contract'
import { useMessages } from '@open-pencil/vue/i18n'

import type { Workbench, WorkbenchDocument } from './use'

/** Team-owned organization. Routes name the location; data and permissions come from Cloud. */
export function useWorkbenchOrganization(workbench: Workbench) {
  const route = useRoute(),
    router = useRouter(),
    t = useMessages('cloud/portal/workbench')
  const data = shallowRef<WorkspaceOrganization>({ folders: [], placements: [] })
  const loading = ref(false)
  let generation = 0
  const current = computed(() =>
    workbench.view.value === 'team'
      ? (data.value.folders.find((f) => f.id === route.query.folder) ?? null)
      : null
  )
  const children = computed(() =>
    workbench.view.value === 'team'
      ? data.value.folders.filter((f) => f.parentId === (current.value?.id ?? null))
      : []
  )
  const breadcrumbs = computed(() => {
    const path: WorkspaceFolder[] = []
    let item = current.value
    const visited = new Set<string>()
    while (item && !visited.has(item.id)) {
      visited.add(item.id)
      path.unshift(item)
      const parentId = item.parentId
      item = data.value.folders.find((f) => f.id === parentId) ?? null
    }
    return path
  })
  function navigate(id: string | null) {
    const team = workbench.selected.value
    if (team)
      void router.replace({
        path: '/files',
        query: { team: team.id, ...(id ? { folder: id } : {}) }
      })
  }
  async function load() {
    const team = workbench.selected.value,
      run = ++generation
    data.value = { folders: [], placements: [] }
    if (!team || workbench.view.value !== 'team') {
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
    return data.value.placements.find((p) => p.documentId === id)?.folderId ?? null
  }
  function filter(pages: WorkbenchDocument[]) {
    if (workbench.view.value !== 'team' || workbench.search.value.trim()) return pages
    return pages.filter((p) => placement(p.id) === (current.value?.id ?? null))
  }
  function folderPath(id: string) {
    const names: string[] = []
    const seen = new Set<string>()
    let folder = data.value.folders.find((f) => f.id === id)
    while (folder && !seen.has(folder.id)) {
      seen.add(folder.id)
      names.unshift(folder.name)
      const parentId = folder.parentId
      folder = data.value.folders.find((f) => f.id === parentId)
    }
    return names.join(' / ')
  }
  const destinations = computed(() => [
    { value: 'root', label: t.value.unfiled },
    ...data.value.folders.map((f) => ({ value: f.id, label: folderPath(f.id) }))
  ])
  async function create(name: string, kind: 'project' | 'folder') {
    const team = workbench.selected.value
    if (!team || !workbench.canCreate.value) return false
    let id: string | undefined
    const success = await workbench.mutate(async () => {
      const value = await workbench.api.createFolder(team.id, {
        name,
        kind,
        parentId: kind === 'project' ? null : (current.value?.id ?? null)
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
    () => [workbench.selected.value?.id, workbench.view.value],
    () => void load(),
    { immediate: true }
  )
  return {
    data,
    loading,
    current,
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
