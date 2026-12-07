import { expect, test } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'
import { openAppMenu } from '#tests/helpers/menu'

for (const width of [1280, 1600]) {
  test(`document menu does not resize the assets panel at width ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    const canvas = new CanvasHelper(page)
    await page.goto('/?test')
    await canvas.waitForInit()
    await page.getByTestId('left-panel-assets-tab').click()
    const assets = page.getByTestId('assets-panel')
    await expect(assets).toBeVisible()
    const before = await assets.boundingBox()
    expect(before).not.toBeNull()
    const toggle = page.locator('[aria-controls="editor-file-menu"]')
    for (let attempt = 0; attempt < 12; attempt++) {
      await toggle.click()
      await canvas.waitForRender()
      expect(await assets.boundingBox()).toEqual(before)
    }
    const menu = await openAppMenu(page, 'File')
    await expect(menu.getByRole('menuitem', { name: /^Open/ }).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('#editor-file-menu')).toBeHidden()
    await toggle.click()
    await page.getByTestId('left-panel-layers-tab').click()
    await expect(page.locator('#editor-file-menu')).toBeHidden()
    await expect(page.getByTestId('layers-tree')).toBeVisible()
    canvas.assertNoErrors()
  })
}
