import type { WorkspaceOrganization } from '@open-pencil/cloud/contract'

type ProjectPage = { id: string; updatedAt: string }

/** A project's preview and count include pages in nested folders, ordered by last edit. */
export function projectPages<T extends ProjectPage>(
  folderId: string,
  organization: WorkspaceOrganization,
  documents: readonly T[]
): T[] {
  const folders = new Set([folderId])
  const pending = [folderId]
  for (const parent of pending) {
    for (const folder of organization.folders) {
      if (folder.parentId === parent && !folders.has(folder.id)) {
        folders.add(folder.id)
        pending.push(folder.id)
      }
    }
  }
  const ids = new Set(
    organization.placements.filter((p) => folders.has(p.folderId)).map((p) => p.documentId)
  )
  return documents
    .filter((page) => ids.has(page.id))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Legacy nested-folder links open their owning project after folders leave the UI. */
export function owningProject(folderId: string, organization: WorkspaceOrganization) {
  let folder = organization.folders.find((item) => item.id === folderId)
  const visited = new Set<string>()
  while (folder?.parentId) {
    if (visited.has(folder.id)) return null
    visited.add(folder.id)
    const parentId = folder.parentId
    folder = organization.folders.find((item) => item.id === parentId)
  }
  return folder ?? null
}
