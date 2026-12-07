import { expect, test } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'
import { openAppMenu } from '#tests/helpers/menu'

test('the minimap and its switches stay removed even with an old enabled preference', async ({
  page
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'open-pencil:preferences:v1',
      JSON.stringify({
        version: 1,
        onboarding: { aiSetup: 'done' },
        navigation: { showMinimap: true }
      })
    )
  )
  const canvas = new CanvasHelper(page)
  await page.goto('/?test&minimap')
  await canvas.waitForInit()
  await canvas.drawRect(200, 200, 100, 100)
  await expect(page.getByTestId('canvas-minimap')).toHaveCount(0)
  const view = await openAppMenu(page, 'View')
  await expect(view.getByRole('menuitemcheckbox', { name: 'Minimap' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByTestId('zoom-dropdown-trigger').click()
  await expect(page.getByRole('menuitem', { name: /Zoom to fit/ })).toBeVisible()
  await expect(page.getByTestId('zoom-menu-minimap')).toHaveCount(0)
  await page.keyboard.press('Escape')
  canvas.assertNoErrors()
})
