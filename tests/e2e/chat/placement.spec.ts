import { CanvasHelper } from '#tests/helpers/canvas'
import { test, expect } from '#tests/helpers/chat/fixture'

test('AI stays on the left while properties and conversation state remain available', async ({
  configuredChat: chat,
  page
}) => {
  const left = page.getByTestId('layers-panel')
  const right = page.getByTestId('properties-panel')
  await expect(left.getByTestId('chat-panel')).toBeVisible()
  await expect(right.getByTestId('chat-panel')).toHaveCount(0)
  await chat.submit('Keep this conversation while changing sidebars')
  await expect(chat.assistantMessage()).toBeVisible()
  await expect(chat.assistantMessage().locator('p')).toBeVisible()
  const reply = await chat.assistantMessage().locator('p').innerText()
  const canvas = new CanvasHelper(page)
  await canvas.click(150, 150)
  await page.getByTestId('toolbar-tool-rectangle').click()
  await canvas.drag(200, 200, 300, 280)
  await canvas.waitForRender()
  await expect(right.getByTestId('design-panel-single')).toBeVisible()
  await chat.input.fill('Unsent draft')
  await page.getByTestId('properties-tab-motion').click()
  await expect(left.getByTestId('chat-panel')).toBeVisible()
  await page.getByTestId('properties-tab-design').click()
  await page.getByTestId('left-panel-layers-tab').click()
  await expect(page.getByTestId('layers-tree')).toBeVisible()
  await page.getByTestId('left-panel-assets-tab').click()
  await expect(page.getByTestId('assets-panel')).toBeVisible()
  await page.getByTestId('properties-tab-ai').click()
  await expect(left.getByTestId('chat-panel')).toBeVisible()
  await expect(chat.input).toHaveText('Unsent draft')
  await expect(chat.assistantMessage().locator('p')).toHaveText(reply)
  await expect(right.getByTestId('design-panel-single')).toBeVisible()
  await page.getByTestId('properties-tab-ai').click()
  await expect(page.getByTestId('layers-tree')).toBeVisible()
  canvas.assertNoErrors()
})
