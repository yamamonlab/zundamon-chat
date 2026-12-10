import { test, expect } from '@playwright/test'

test('conversation selects the complete happy bust and layered other expressions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?persona=normal')
  for (const [emotion, expression, y] of [
    ['normal', 'normal', 0], ['happy', 'happy', 190], ['angry', 'angry', 380],
    ['sad', 'sad', 570], ['excited', 'fun', 760],
  ] as const) {
    await page.evaluate(emotion => localStorage.setItem('zundamon-chat-messages', JSON.stringify([
      { id: 'expression-test', role: 'assistant', content: '表情確認', timestamp: 1, emotion },
    ])), emotion)
    await page.reload()
    await expect(page.locator('.vtuber-portrait')).toHaveAttribute('data-expression', expression)
    if (emotion === 'happy') {
      await expect(page.getByTestId('expression-layer')).toHaveCount(0)
      await expect(page.getByTestId('happy-bust-layer')).toHaveAttribute('viewBox', '0 0 640 724')
      await expect(page.locator('.vtuber-portrait svg image'))
        .toHaveAttribute('href', '/images/zundamon/vtuber/expressions-v5/happy-bust.png')
    } else {
      await expect(page.getByTestId('expression-layer')).toHaveAttribute('viewBox', `0 ${y} 280 190`)
      await expect(page.locator('.vtuber-portrait svg image').first())
        .toHaveAttribute('href', '/images/zundamon/vtuber/portrait-sheet-v1.png')
    }
    await expect(page.locator('.vtuber-portrait')).toHaveAttribute('data-mouth', 'closed')
  }
})
