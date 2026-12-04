import { describe, expect, test } from 'bun:test'

import { seedSharing } from '#cloud-tests/helpers/sharing'
import {
  createDocumentSharingService,
  resolveDocumentAccess,
  signCollaborationTicket,
  workspaceRoleCan
} from '#cloud/server'
import { createWorkspaceMemberService, createWorkspaceService } from '#cloud/server/workspaces'

describe('IkunD workbench permissions', () => {
  test('accepting a weaker replacement invitation also invalidates live access', async () => {
    const context = await seedSharing()
    try {
      const notices: string[] = []
      const sharing = createDocumentSharingService(context.runtime.database, {
        onAccessChanged: (id) => notices.push(id)
      })
      const actor = { userId: 'reinvited', name: 'Reinvited', email: 'reinvited@example.com' }
      for (const permission of ['edit', 'develop'] as const) {
        const created = await sharing.createInvitation('owner', context.documentId, {
          email: actor.email,
          permission
        })
        await sharing.acceptInvitation(actor, created.invitation.id, { token: created.token })
      }
      expect(
        await resolveDocumentAccess(context.runtime.database, actor.userId, context.documentId)
      ).toMatchObject({ permission: 'develop' })
      expect(notices).toEqual([context.documentId])
      expect(
        await context.runtime.database
          .selectFrom('document')
          .select('collaborationEpoch')
          .where('id', '=', context.documentId)
          .executeTakeFirstOrThrow()
      ).toMatchObject({ collaborationEpoch: 1 })
    } finally {
      await context.runtime.close()
    }
  })

  test('developers inspect but cannot edit, create, invite, delete, or share', () => {
    expect(workspaceRoleCan('developer', { document: ['read', 'inspect'] })).toBe(true)
    for (const action of ['create', 'edit', 'share', 'delete', 'purge'] as const)
      expect(workspaceRoleCan('developer', { document: [action] })).toBe(false)
    expect(workspaceRoleCan('developer', { workspace: ['invite'] })).toBe(false)
    expect(workspaceRoleCan('viewer', { document: ['inspect'] })).toBe(false)
  })

  test('a board-only developer invitation gives no team or sibling-board access', async () => {
    const context = await seedSharing()
    const database = context.runtime.database
    try {
      const document = await database
        .selectFrom('document')
        .select('workspaceId')
        .where('id', '=', context.documentId)
        .executeTakeFirstOrThrow()
      const sibling = crypto.randomUUID()
      await database
        .insertInto('document')
        .values({
          id: sibling,
          workspaceId: document.workspaceId,
          name: 'Private sibling',
          createdBy: 'owner'
        })
        .execute()
      const invitation = await context.sharing.createInvitation('owner', context.documentId, {
        email: 'developer@example.com',
        permission: 'develop'
      })
      const accepted = await context.sharing.acceptInvitation(
        { userId: 'developer', name: 'Developer', email: 'developer@example.com' },
        invitation.invitation.id,
        { token: invitation.token }
      )
      expect(accepted.kind).toBe('document')
      expect(await resolveDocumentAccess(database, 'developer', context.documentId)).toMatchObject({
        permission: 'develop',
        canManageSharing: false,
        sources: ['direct-grant']
      })
      expect(await resolveDocumentAccess(database, 'developer', sibling)).toBeUndefined()
      expect(await createWorkspaceService(database).list('developer')).toEqual([])
      const ticket = await signCollaborationTicket({
        authSecret: 'workbench-test-secret-at-least-32-characters',
        documentId: context.documentId,
        principal: {
          kind: 'user',
          userId: 'developer',
          name: 'Developer',
          email: 'developer@example.com'
        },
        permission: 'develop',
        roomEpoch: 0
      })
      expect(ticket.permission).toBe('view')
      await context.sharing.putGrant('owner', context.documentId, 'developer', {
        permission: 'view'
      })
      expect(await resolveDocumentAccess(database, 'developer', context.documentId)).toMatchObject({
        permission: 'view'
      })
      expect(
        await database
          .selectFrom('document')
          .select('collaborationEpoch')
          .where('id', '=', context.documentId)
          .executeTakeFirstOrThrow()
      ).toMatchObject({ collaborationEpoch: 1 })
      await context.sharing.revokeGrant('owner', context.documentId, 'developer')
      expect(await resolveDocumentAccess(database, 'developer', context.documentId)).toBeUndefined()
    } finally {
      await context.runtime.close()
    }
  })

  test('joining another team never prevents an account getting its personal team', async () => {
    const context = await seedSharing()
    try {
      const workspaces = createWorkspaceService(context.runtime.database)
      expect(await workspaces.list('viewer')).toHaveLength(1)
      await workspaces.ensurePersonal({ userId: 'viewer', name: 'Viewer' })
      await workspaces.ensurePersonal({ userId: 'viewer', name: 'Viewer' })
      const teams = await workspaces.list('viewer')
      expect(teams).toHaveLength(2)
      expect(teams.filter((team) => team.personal)).toHaveLength(1)
      expect(teams.find((team) => team.personal)).toMatchObject({ role: 'admin', owner: true })
    } finally {
      await context.runtime.close()
    }
  })

  test('demoting a board creator also removes editing and rotates room access', async () => {
    const context = await seedSharing()
    const database = context.runtime.database
    try {
      const document = await database
        .selectFrom('document')
        .select('workspaceId')
        .where('id', '=', context.documentId)
        .executeTakeFirstOrThrow()
      await database
        .insertInto('workspaceMember')
        .values({ workspaceId: document.workspaceId, userId: 'author', role: 'editor' })
        .execute()
      const boardId = crypto.randomUUID()
      await database
        .insertInto('document')
        .values({
          id: boardId,
          workspaceId: document.workspaceId,
          name: 'Author board',
          createdBy: 'author'
        })
        .execute()
      expect(await resolveDocumentAccess(database, 'author', boardId)).toMatchObject({
        permission: 'edit'
      })
      const members = createWorkspaceMemberService(database, { publicURL: 'https://ikund.example' })
      await members.updateRole('owner', document.workspaceId, 'author', 'developer')
      expect(await resolveDocumentAccess(database, 'author', boardId)).toMatchObject({
        permission: 'develop',
        canManageSharing: false
      })
      expect(
        await database
          .selectFrom('document')
          .select('collaborationEpoch')
          .where('id', '=', boardId)
          .executeTakeFirstOrThrow()
      ).toMatchObject({ collaborationEpoch: 1 })
    } finally {
      await context.runtime.close()
    }
  })
})
