import { test, expect } from '@playwright/test'

test('happy uses one complete sprite, blinks, and respects reduced motion', async ({ page }) => {
  await page.clock.install()
  await page.goto('/?persona=normal')
  await page.evaluate(() => localStorage.setItem('zundamon-chat-messages', JSON.stringify([
    { id: 'happy-check', role: 'assistant', content: 'こんにちは', timestamp: 1, emotion: 'happy' },
  ])))
  await page.reload()
  const portrait = page.locator('.vtuber-portrait')
  await expect(portrait).toHaveAttribute('data-portrait-mode', 'full-bust')
  await expect(portrait.locator('image')).toHaveCount(1)
  await expect(portrait.locator('image')).toHaveAttribute('href', '/images/zundamon/vtuber/expressions-v5/happy-bust.png')
  const layer = page.getByTestId('happy-bust-layer')
  await expect(layer).toHaveAttribute('viewBox', '0 0 640 724')
  await page.clock.runFor(4700)
  await expect(layer).toHaveAttribute('viewBox', '1280 0 640 724')
  await page.clock.runFor(200)
  await expect(layer).toHaveAttribute('viewBox', '0 0 640 724')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(portrait).toHaveCSS('transform', 'none')
  await page.clock.runFor(5000)
  await expect(layer).toHaveAttribute('viewBox', '0 0 640 724')
})

test('happy atlas has four visible, transparent, stable and distinct states', async ({ page }) => {
  await page.goto('/?persona=normal')
  const result = await page.evaluate(async () => {
    const image = new Image()
    image.src = '/images/zundamon/vtuber/expressions-v5/happy-bust.png'
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 724
    const ctx = canvas.getContext('2d')!
    const frames: Uint8ClampedArray[] = []
    const visible: number[] = []
    const bounds: number[][] = []
    let contaminated = 0
    let opaqueBorder = 0
    for (let col = 0; col < 4; col++) {
      ctx.clearRect(0, 0, 640, 724)
      ctx.drawImage(image, col * 640, 0, 640, 724, 0, 0, 640, 724)
      const pixels = ctx.getImageData(0, 0, 640, 724).data
      let count = 0
      let minX = 640, minY = 724, maxX = 0, maxY = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const x = (i / 4) % 640
        const y = Math.floor(i / 4 / 640)
        if (pixels[i + 3] > 0) {
          minX = Math.min(minX, x); minY = Math.min(minY, y)
          maxX = Math.max(maxX, x + 1); maxY = Math.max(maxY, y + 1)
        }
        if (pixels[i + 3] >= 128) {
          count++
          if (Math.min(pixels[i], pixels[i + 2]) - pixels[i + 1] > 40) contaminated++
        }
        if ((x < 4 || x >= 636 || y < 4) && pixels[i + 3] !== 0) opaqueBorder++
      }
      visible.push(count)
      bounds.push([minX, minY, maxX, maxY])
      frames.push(pixels)
    }
    const bodyDifferences = frames.slice(1).map(frame => frame.slice(425 * 640 * 4)
      .filter((v, i) => v !== frames[0][425 * 640 * 4 + i]).length)
    const faceDifferences = frames.slice(1).map(frame => frame.slice(0, 425 * 640 * 4)
      .filter((v, i) => v !== frames[0][i]).length)
    return { visible, bounds, contaminated, opaqueBorder, bodyDifferences, faceDifferences }
  })
  for (const count of result.visible) expect(count).toBeGreaterThan(200000)
  expect(result.contaminated).toBe(0)
  expect(result.opaqueBorder).toBe(0)
  // Hand-measured original portrait silhouette, not the generator's manifest.
  for (const bounds of result.bounds) expect(bounds).toEqual([39, 16, 599, 724])
  expect(result.bodyDifferences).toEqual([0, 0, 0])
  for (const count of result.faceDifferences) expect(count).toBeGreaterThan(100)
})
