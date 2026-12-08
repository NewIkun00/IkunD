import { ref, shallowRef } from 'vue'

import type { DocumentAccess, DocumentSummary } from '@open-pencil/cloud/contract'

import type { WorkbenchOrganization } from './organization'
import type { Workbench } from './use'

export type PageTarget = Pick<DocumentSummary, 'id' | 'name'>
type PageForm = { mode: 'rename' | 'duplicate'; page: PageTarget }
type PageConfirmation = { mode: 'trash' | 'purge'; page: PageTarget }

/** Selection snapshots keep a dialog attached to its original page through reloads and sorting. */
export function useWorkbenchPages(workbench: Workbench, organization: WorkbenchOrganization) {
  const form = shallowRef<PageForm | null>(null)
  const confirmation = shallowRef<PageConfirmation | null>(null)
  const access = shallowRef<{ id: string; value: DocumentAccess } | null>(null)
  const checking = ref(false)
  let generation = 0
  async function prepare(page: PageTarget) {
    const run = ++generation
    access.value = null
    checking.value = true
    try {
      const value = await workbench.api.getDocumentAccess(page.id)
      if (run === generation) access.value = { id: page.id, value }
    } catch (error) {
      if (run === generation) workbench.error.value = workbench.failure(error)
    } finally {
      if (run === generation) checking.value = false
    }
  }
  async function refresh() {
    await Promise.all([workbench.load(), organization.load()])
  }
  function edit(page: PageTarget, mode: PageForm['mode']) {
    workbench.error.value = null
    form.value = { page: { id: page.id, name: page.name }, mode }
  }
  function confirm(page: PageTarget, mode: PageConfirmation['mode']) {
    workbench.error.value = null
    confirmation.value = { page: { id: page.id, name: page.name }, mode }
  }
  async function submit(name: string) {
    const target = form.value
    if (!target) return false
    const success = await workbench.mutate(async () => {
      try {
        if (target.mode === 'rename') await workbench.api.updateDocument(target.page.id, { name })
        else await workbench.api.duplicateDocument(target.page.id, name)
      } finally {
        await refresh()
      }
    })
    if (success) form.value = null
    return success
  }
  async function performConfirmation() {
    const target = confirmation.value
    if (!target) return
    await workbench.mutate(async () => {
      try {
        if (target.mode === 'trash') await workbench.api.deleteDocument(target.page.id)
        else await workbench.api.purgeDocument(target.page.id)
      } finally {
        await refresh()
      }
    })
  }
  async function restore(page: PageTarget) {
    await workbench.mutate(async () => {
      try {
        await workbench.api.restoreDocument(page.id)
      } finally {
        await refresh()
      }
    })
  }
  return {
    form,
    confirmation,
    access,
    checking,
    prepare,
    edit,
    confirm,
    submit,
    performConfirmation,
    restore
  }
}
export type WorkbenchPages = ReturnType<typeof useWorkbenchPages>
