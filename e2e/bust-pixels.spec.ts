import { test, expect } from '@playwright/test'

test('all expression states preserve hair and outer face pixels', async ({ page }) => {
  await page.goto('/')
  const results = await page.evaluate(async () => {
    const load = async (src: string) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return image
    }
    const atlas = await load('/images/zundamon/vtuber/expressions-v5/faces.png')
    const original = await load('/images/zundamon/vtuber/portrait-sheet-v1.png')
    const canvas = document.createElement('canvas')
    canvas.width = 280
    canvas.height = 190
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(original, 284, 235, 280, 190, 0, 0, 280, 190)
    const base = ctx.getImageData(0, 0, 280, 190).data
    const results = []
    for (let row = 0; row < 5; row++) for (let col = 0; col < 4; col++) {
      ctx.clearRect(0, 0, 280, 190)
      ctx.drawImage(original, 284, 235, 280, 190, 0, 0, 280, 190)
      ctx.drawImage(atlas, col * 280, row * 190, 280, 190, 0, 0, 280, 190)
      const actual = ctx.getImageData(0, 0, 280, 190).data
      let changed = 0
      for (let y = 0; y < 190; y++) for (let x = 0; x < 280; x++) {
        const i = (y * 280 + x) * 4
        // Independent fixed border plus original green hair, not the generated mask.
        const protectedPixel = x < 10 || x >= 270 || y < 6 || y >= 184
          || (base[i + 1] > base[i] * 1.03 && base[i + 1] > base[i + 2] * 1.15)
        if (protectedPixel && [0, 1, 2, 3].some(c => actual[i + c] !== base[i + c])) changed++
      }
      results.push(changed)
    }
    return results
  })
  expect(results).toEqual(Array(20).fill(0))
})
