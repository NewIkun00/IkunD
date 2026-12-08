import { expect, test } from 'bun:test'

import { ref } from 'vue'

import type { CloudAPIClient } from '@open-pencil/cloud/client'
import { asDouble } from '@open-pencil/test-support/doubles'

import type { WorkbenchOrganization } from '@/app/cloud-portal/workbench/organization'
import { useWorkbenchPages } from '@/app/cloud-portal/workbench/pages'
import type { Workbench } from '@/app/cloud-portal/workbench/use'

for (const operation of ['purge', 'restore'] as const) {
  test(
    'refreshes page state after a failed ' +
      operation +
      ' whose server state may already have changed',
    async () => {
      let filesReloaded = 0,
        projectsReloaded = 0,
        refused = false
      const fail = async () => {
        throw new Error('Storage cleanup failed after the page state changed')
      }
      const workbench = asDouble<Workbench>({
        api: asDouble<CloudAPIClient>({ purgeDocument: fail, restoreDocument: fail }),
        error: ref<string | null>(null),
        load: async () => {
          filesReloaded++
        },
        mutate: async (action: () => Promise<unknown>) => {
          try {
            await action()
            return true
          } catch {
            refused = true
            return false
          }
        }
      })
      const organization = asDouble<WorkbenchOrganization>({
        load: async () => {
          projectsReloaded++
        }
      })
      const pages = useWorkbenchPages(workbench, organization),
        page = { id: 'page', name: 'Page' }
      if (operation === 'purge') {
        pages.confirm(page, 'purge')
        await pages.performConfirmation()
      } else await pages.restore(page)
      expect(refused).toBe(true)
      expect(filesReloaded).toBe(1)
      expect(projectsReloaded).toBe(1)
    }
  )
}
