import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const manifest: { image: string } = JSON.parse(readFileSync(
  new URL('../src/assets/bust-expression-manifest.json', import.meta.url), 'utf8',
))

test('every facial state contains visible artwork, not an empty preservation mask', async ({ page }) => {
  await page.goto('/')
  const counts = await page.evaluate(async src => {
    const image = new Image()
    image.src = src
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 280
    canvas.height = 190
    const ctx = canvas.getContext('2d')!
    const counts = []
    for (let row = 0; row < 5; row++) for (let col = 0; col < 4; col++) {
      ctx.clearRect(0, 0, 280, 190)
      ctx.drawImage(image, col * 280, row * 190, 280, 190, 0, 0, 280, 190)
      const pixels = ctx.getImageData(0, 0, 280, 190).data
      let visible = 0
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] >= 128) visible++
      counts.push(visible)
    }
    return counts
  }, manifest.image)
  // An entirely transparent atlas trivially passes the protected-pixel test.
  expect(counts).toHaveLength(20)
  for (const count of counts) expect(count).toBeGreaterThan(1000)
})
