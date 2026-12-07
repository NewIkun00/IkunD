import { describe, expect, test } from 'bun:test'

import { readStoredTheme, resolveAppTheme, THEME_STORAGE_KEY } from '@/app/settings/theme'

describe('stored theme', () => {
  test('start light unless another theme was chosen', () => {
    expect(resolveAppTheme(null, false)).toBe('light')
    expect(resolveAppTheme('dark', false)).toBe('dark')
    expect(resolveAppTheme('light', true)).toBe('light')
    expect(resolveAppTheme('sepia', false)).toBe('light')
  })

  test('follow the system when set to auto', () => {
    expect(resolveAppTheme('auto', true)).toBe('dark')
    expect(resolveAppTheme('auto', false)).toBe('light')
  })
})

test('upgrades old dark preferences once and preserves subsequent theme choices', () => {
  const values = new Map([[THEME_STORAGE_KEY, 'dark']])
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    }
  }
  expect(readStoredTheme(storage)).toBe('light')
  values.set(THEME_STORAGE_KEY, 'dark')
  expect(readStoredTheme(storage)).toBe('dark')
})

test('uses the light default when browser storage cannot be read', () => {
  const storage = {
    getItem: () => {
      throw new Error('Storage unavailable')
    },
    setItem: () => {}
  }
  expect(resolveAppTheme(readStoredTheme(storage), true)).toBe('light')
})
