import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

// Deterministic isolated QA, not a user's interactive browser/profile.
const output = process.argv[2]
if (!output || !resolve(output).includes('/artifacts/zundamon-chat/')) {
  throw new Error('Pass an external artifacts/zundamon-chat/<run> output directory')
}
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
  await page.screenshot({ path: resolve(output, 'stage-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await page.screenshot({ path: resolve(output, 'stage-settings.png') })
  await page.keyboard.press('Escape')
  if (process.argv[3]) {
    const model = process.argv[3]
    await page.getByRole('button', { name: '設定', exact: true }).click()
    await page.getByRole('combobox', { name: '実行モデル' }).selectOption(model)
    await page.getByRole('button', { name: '設定を閉じる' }).click()
    await page.getByRole('button', { name: '文字で話す' }).click()
    const input = page.getByRole('textbox')
    await input.waitFor({ state: 'visible' })
    await input.fill('短く一文で、ずんだもんとして挨拶してください。')
    const started = Date.now()
    await input.press('Enter')
    await page.locator('.vtuber-stage__subtitle').filter({ hasText: /なのだ/ }).waitFor({ state: 'visible' })
    await page.waitForFunction(() => {
      const text = document.querySelector('.vtuber-stage__subtitle')?.textContent
      return text && !text.startsWith('おかえりなのだ。')
    }, undefined, { timeout: 120000 })
    await page.screenshot({ path: resolve(output, 'stage-live-text.png'), fullPage: true })
    console.log(JSON.stringify({ liveModel: model, responseElapsedMs: Date.now() - started }))
    await page.locator('.vtuber-portrait[data-speaking="true"]').waitFor({ state: 'visible', timeout: 60000 })
    await page.locator('.vtuber-portrait[data-mouth="open"]').waitFor({ state: 'visible', timeout: 10000 })
    await page.screenshot({ path: resolve(output, 'stage-live-speaking.png'), fullPage: true })
    await page.locator('.vtuber-portrait[data-speaking="false"]').waitFor({ state: 'visible', timeout: 60000 })
    console.log(JSON.stringify({ localPlaybackCompleted: true, mouthOpenObserved: true, turnElapsedMs: Date.now() - started }))
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: resolve(output, 'stage-mobile.png'), fullPage: true })
  console.log(JSON.stringify({ output, horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth) }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route('**/src/App.tsx*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `import React from '/node_modules/.vite/deps/react.js';
      import { VtuberPortrait } from '/src/components/VtuberPortrait.tsx';
      export default function App() { return React.createElement('div', {style:{display:'flex',background:'#f5f3eb',height:'100vh',alignItems:'center'}},
        ...[false,true].map(speaking=>React.createElement('section',{key:String(speaking),style:{width:'50%',padding:'40px',color:'#203d31'}},
          React.createElement('h2',null,speaking?'Speaking · amplitude fixture':'Silent · mouth closed'),
          React.createElement(VtuberPortrait,{amplitude:.4,isSpeaking:speaking})))) }`,
  }))
  await page.reload({ waitUntil: 'networkidle' })
  await page.screenshot({ path: resolve(output, 'portrait-mouth-qa.png') })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install()
  await page.reload({ waitUntil: 'networkidle' })
  await page.clock.fastForward(4700)
  await page.locator('[data-eyes="closed"]').first().waitFor({ state: 'visible' })
  await page.screenshot({ path: resolve(output, 'portrait-blink-qa.png') })
} finally {
  await browser.close()
}
