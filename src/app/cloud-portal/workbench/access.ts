import { computed, ref, shallowRef } from 'vue'

import type {
  DocumentGrant,
  DocumentInvitation,
  DocumentPermission,
  DocumentSummary,
  WorkspaceMembers,
  WorkspaceRole,
  WorkspaceSummary
} from '@open-pencil/cloud/contract'

import type { Workbench } from './use'

function documentPermission(role: WorkspaceRole): DocumentPermission {
  if (role === 'editor' || role === 'admin') return 'edit'
  if (role === 'developer') return 'develop'
  return 'view'
}

export type GrantPerson = DocumentGrant & { name: string; email: string }
/** Team-wide and document-only invitations use separate API contracts and never imply each other. */
export function useWorkbenchAccess(workbench: Workbench) {
  const { api, mutate, error, failure } = workbench
  const open = ref(false)
  const loading = ref(false)
  const team = shallowRef<WorkspaceSummary | null>(null)
  const document = shallowRef<DocumentSummary | null>(null)
  const membership = shallowRef<WorkspaceMembers | null>(null)
  const grants = shallowRef<GrantPerson[]>([])
  const invitations = shallowRef<DocumentInvitation[]>([])
  const manageable = ref(false)
  const invitationLink = ref('')
  let generation = 0
  const heading = computed(() => document.value?.name ?? team.value?.name ?? '')
  async function reload() {
    const current = ++generation
    const selectedDocument = document.value
    const selectedTeam = team.value
    loading.value = true
    try {
      if (selectedDocument) {
        const access = await api.getDocumentAccess(selectedDocument.id)
        if (current !== generation) return
        manageable.value = access.canManageSharing
        if (!access.canManageSharing) return
        const [people, pending] = await Promise.all([
          api.listDocumentGrants(selectedDocument.id),
          api.listDocumentInvitations(selectedDocument.id)
        ])
        const named = await Promise.all(
          people.map(async (grant) => {
            const profile = await api.getUserProfile(selectedDocument.id, grant.userId)
            return { ...grant, name: profile?.name ?? grant.userId, email: profile?.email ?? '' }
          })
        )
        if (current !== generation) return
        grants.value = named
        invitations.value = pending.filter((item) => !item.acceptedAt)
      } else if (selectedTeam) {
        const result = await api.listWorkspaceMembers(selectedTeam.id)
        if (current !== generation) return
        membership.value = result
        manageable.value = selectedTeam.role === 'admin'
      }
    } catch (cause) {
      if (current === generation) error.value = failure(cause)
    } finally {
      if (current === generation) loading.value = false
    }
  }
  function showTeam(selected: WorkspaceSummary) {
    error.value = null
    team.value = selected
    document.value = null
    membership.value = null
    grants.value = []
    invitations.value = []
    invitationLink.value = ''
    manageable.value = selected.role === 'admin'
    open.value = true
    void reload()
  }
  function showDocument(selected: DocumentSummary) {
    error.value = null
    document.value = selected
    team.value = null
    membership.value = null
    grants.value = []
    invitations.value = []
    invitationLink.value = ''
    manageable.value = false
    open.value = true
    void reload()
  }
  async function invite(email: string, role: WorkspaceRole) {
    return mutate(async () => {
      if (document.value) {
        const permission = documentPermission(role)
        const created = await api.createDocumentInvitation(document.value.id, { email, permission })
        invitationLink.value =
          globalThis.location.origin + '/invitations/' + created.invitation.id + '#' + created.token
      } else if (team.value) {
        const created = await api.inviteToWorkspace(team.value.id, { email, role })
        invitationLink.value = created.acceptanceURL
      }
      await reload()
    })
  }
  async function changeMember(id: string, role: WorkspaceRole | 'remove') {
    return mutate(async () => {
      if (document.value) {
        if (role === 'remove') await api.revokeDocumentGrant(document.value.id, id)
        else
          await api.putDocumentGrant(document.value.id, id, {
            permission: documentPermission(role)
          })
      } else if (team.value) {
        if (role === 'remove') await api.removeWorkspaceMember(team.value.id, id)
        else await api.updateWorkspaceMember(team.value.id, id, role)
      }
      await reload()
    })
  }
  async function revoke(id: string) {
    return mutate(async () => {
      if (document.value) await api.revokeDocumentInvitation(document.value.id, id)
      else if (team.value) await api.revokeWorkspaceInvitation(team.value.id, id)
      await reload()
    })
  }
  async function rename(name: string) {
    const selected = team.value
    if (!selected) return false
    return mutate(async () => {
      team.value = await api.renameWorkspace(selected.id, name)
      await workbench.load()
    })
  }
  async function removeTeam() {
    const selected = team.value
    const userId = workbench.portal.account.value?.user.userId
    if (!selected || selected.personal || !userId) return false
    return mutate(async () => {
      if (selected.role === 'admin') await api.deleteWorkspace(selected.id)
      else await api.removeWorkspaceMember(selected.id, userId)
      open.value = false
      await workbench.load()
      if (workbench.personal.value) workbench.selectTeam(workbench.personal.value.id)
    })
  }
  return {
    open,
    loading,
    team,
    document,
    membership,
    grants,
    invitations,
    manageable,
    invitationLink,
    heading,
    reload,
    showTeam,
    showDocument,
    invite,
    changeMember,
    revoke,
    rename,
    removeTeam
  }
}
export type WorkbenchAccess = ReturnType<typeof useWorkbenchAccess>
