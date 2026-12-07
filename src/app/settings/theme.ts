/**
 * The stored theme setting, shared by the editor, the Cloud server's pages, and the boot splash
 * every page draws before its script loads (`src/splash/theme.ts`), so they all start in one
 * theme. It depends on nothing, so the splash's inlined script stays small.
 */
export const APP_THEMES = ['dark', 'light', 'auto'] as const
export type AppTheme = (typeof APP_THEMES)[number]

export const THEME_STORAGE_KEY = 'open-pencil:theme'
export const DEFAULT_THEME: AppTheme = 'light'
const LIGHT_THEME_UPGRADE_KEY = 'ikund:light-theme-v1'

/** The theme in effect; a stored value that is not a theme reads as the default light. */
export function resolveAppTheme(setting: unknown, prefersDark: boolean): 'dark' | 'light' {
  if (setting === 'auto') return prefersDark ? 'dark' : 'light'
  return setting === 'dark' ? 'dark' : 'light'
}

/** Apply the white-interface upgrade once, before the splash or either app reads its theme. */
export function readStoredTheme(storage?: Pick<Storage, 'getItem' | 'setItem'>): string | null {
  try {
    const target = storage ?? localStorage
    if (target.getItem(LIGHT_THEME_UPGRADE_KEY) !== '1') {
      target.setItem(THEME_STORAGE_KEY, 'light')
      target.setItem(LIGHT_THEME_UPGRADE_KEY, '1')
    }
    return target.getItem(THEME_STORAGE_KEY)
  } catch {
    return null
  }
}
