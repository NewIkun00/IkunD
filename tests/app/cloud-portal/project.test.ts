import { expect, test } from 'bun:test'

import type { WorkspaceFolder, WorkspaceOrganization } from '@open-pencil/cloud/contract'

import { owningProject, projectPages } from '@/app/cloud-portal/workbench/project'

const folder = (id: string, parentId: string | null): WorkspaceFolder => ({
  id,
  parentId,
  workspaceId: 'team',
  kind: parentId ? 'folder' : 'project',
  name: id,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z'
})
test('project cards include nested pages and order previews by latest edit', () => {
  const organization: WorkspaceOrganization = {
    folders: [
      folder('project', null),
      folder('child', 'project'),
      folder('deep', 'child'),
      folder('other', null)
    ],
    placements: [
      { documentId: 'first', folderId: 'project' },
      { documentId: 'latest', folderId: 'deep' },
      { documentId: 'outside', folderId: 'other' }
    ]
  }
  const pages = [
    { id: 'first', updatedAt: '2026-12-01T00:00:00Z' },
    { id: 'latest', updatedAt: '2026-12-08T00:00:00Z' },
    { id: 'outside', updatedAt: '2026-12-09T00:00:00Z' },
    { id: 'unfiled', updatedAt: '2026-12-10T00:00:00Z' }
  ]
  expect(projectPages('project', organization, pages).map((p) => p.id)).toEqual(['latest', 'first'])
  expect(projectPages('other', organization, pages).map((p) => p.id)).toEqual(['outside'])
  expect(pages.map((p) => p.id)).toEqual(['first', 'latest', 'outside', 'unfiled'])
})
test('empty projects stay empty and unexpected cycles cannot hang a preview', () => {
  expect(projectPages('empty', { folders: [], placements: [] }, [])).toEqual([])
  const organization: WorkspaceOrganization = {
    folders: [folder('a', 'b'), folder('b', 'a')],
    placements: [{ documentId: 'one', folderId: 'b' }]
  }
  expect(
    projectPages('a', organization, [{ id: 'one', updatedAt: '2026-12-08' }]).map((p) => p.id)
  ).toEqual(['one'])
})

test('legacy folder links resolve to the owning project without modifying stored hierarchy', () => {
  const organization: WorkspaceOrganization = {
    folders: [folder('project', null), folder('child', 'project'), folder('deep', 'child')],
    placements: []
  }
  expect(owningProject('deep', organization)?.id).toBe('project')
  expect(owningProject('project', organization)?.id).toBe('project')
  expect(owningProject('missing', organization)).toBeNull()
  expect(organization.folders.find((item) => item.id === 'deep')?.parentId).toBe('child')
  expect(
    owningProject('a', { folders: [folder('a', 'b'), folder('b', 'a')], placements: [] })
  ).toBeNull()
})
