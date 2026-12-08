import { describe, expect, test } from 'bun:test'

import { getQuery } from 'ufo'

import {
  openWorkbench,
  workbenchAddress,
  workbenchDocumentAddress
} from '@/app/cloud-portal/editor-navigation'

describe('editor return to the platform', () => {
  test('keeps the originating folder or shared/recent view', () => {
    expect(workbenchAddress('/files?team=t&folder=f')).toBe('/files?team=t&folder=f')
    expect(workbenchAddress('/files?view=shared')).toBe('/files?view=shared')
    expect(workbenchAddress('/files?view=recent')).toBe('/files?view=recent')
  })
  test('rejects external addresses, unrelated pages and repeated query parameters', () => {
    for (const value of [
      null,
      ['a'],
      '//evil.example/files',
      'https://evil.example/files',
      '/account',
      '/files-evil',
      '/files/../account'
    ]) {
      expect(workbenchAddress(value)).toBe('/files')
    }
    expect(workbenchAddress('/files?team=a&team=b&folder=f&unknown=x#secret')).toBe(
      '/files?folder=f'
    )
  })
  test('a page link retains its own return destination', () => {
    const address = workbenchDocumentAddress('page-id', '/files?team=t&folder=f')
    expect(getQuery(address).returnTo).toBe('/files?team=t&folder=f')
    const visited: string[] = []
    openWorkbench({
      href: 'https://design.example' + address,
      assign: (value) => {
        visited.push(String(value))
      }
    })
    expect(visited).toEqual(['/files?team=t&folder=f'])
  })
  test('a direct link returns to the platform home', () => {
    const visited: string[] = []
    openWorkbench({
      href: 'https://design.example/documents/page-id',
      assign: (value) => {
        visited.push(String(value))
      }
    })
    expect(visited).toEqual(['/files'])
  })
})
