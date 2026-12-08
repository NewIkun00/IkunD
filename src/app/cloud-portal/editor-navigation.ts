import { getQuery, parseURL, withQuery } from 'ufo'

/** Only the platform's file browser can be an editor's return destination. */
export function workbenchAddress(value: unknown): string {
  if (typeof value !== 'string') return '/files'
  const url = parseURL(value)
  if (url.protocol || url.host || url.pathname !== '/files') return '/files'
  const query = getQuery(value)
  const destination: Record<string, string> = {}
  if (typeof query.team === 'string') destination.team = query.team
  if (query.section === 'unfiled') destination.section = 'unfiled'
  if (typeof query.folder === 'string') destination.folder = query.folder
  if (query.view === 'recent' || query.view === 'shared' || query.view === 'trash')
    destination.view = query.view
  return withQuery('/files', destination)
}

/** Each editor tab carries its originating team/folder, including when opened in a new browser tab. */
export function workbenchDocumentAddress(documentId: string, returnTo: string): string {
  return withQuery('/documents/' + documentId, { returnTo: workbenchAddress(returnTo) })
}

export function openWorkbench(
  location: Pick<Location, 'href' | 'assign'> = globalThis.location
): void {
  location.assign(workbenchAddress(getQuery(location.href).returnTo))
}
