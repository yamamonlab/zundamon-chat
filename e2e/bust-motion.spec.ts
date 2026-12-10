import { test, expect } from '@playwright/test'

test('bust updates the real DOM continuously and stops under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?persona=normal')
  const portrait = page.locator('[data-sprite-version="bust-motion"]')
  await expect(portrait).toBeVisible()
  const poses = await portrait.evaluate(async element => {
    const values: string[] = []
    for (let index = 0; index < 40; index++) {
      await new Promise(requestAnimationFrame)
      values.push((element as HTMLElement).style.getPropertyValue('--bust-tilt'))
    }
    return values
  })
  expect(new Set(poses).size).toBeGreaterThanOrEqual(30)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(portrait).toHaveCSS('transform', 'none')
  await expect.poll(() => portrait.evaluate(element =>
    (element as HTMLElement).style.getPropertyValue('--bust-tilt'))).toBe('0deg')
  const stopped = await portrait.evaluate(async element => {
    const values: string[] = []
    for (let index = 0; index < 12; index++) {
      await new Promise(requestAnimationFrame)
      values.push((element as HTMLElement).style.getPropertyValue('--bust-tilt'))
    }
    return values
  })
  expect(stopped).toEqual(Array(12).fill('0deg'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(() => portrait.evaluate(element =>
    (element as HTMLElement).style.getPropertyValue('--bust-tilt'))).not.toBe('0deg')
})
