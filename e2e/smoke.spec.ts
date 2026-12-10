import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// Isolated audio fixture: no physical microphone, recordings, or local inference.
async function useSyntheticMicrophone(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext()
      const destination = context.createMediaStreamDestination()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.connect(gain).connect(destination)
      gain.gain.setValueAtTime(0, context.currentTime)
      gain.gain.setValueAtTime(0.2, context.currentTime + 0.5)
      gain.gain.setValueAtTime(0, context.currentTime + 1.5)
      oscillator.start()
      await context.resume()
      return destination.stream
    }
  })
}

function silentWave(): Buffer {
  const samples = 4800
  const wav = Buffer.alloc(44 + samples * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40)
  return wav
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/ollama/api/tags', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        models: [
          { name: 'gemma4:e2b-it-qat' },
          { name: 'gemma4:e4b-it-qat' },
          { name: 'gemma4:12b-it-qat' },
        ],
      }),
    })
  })
  await page.route('**/api/ollama/api/chat', async (route) => {
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body: [
        JSON.stringify({ message: { content: '[emotion:happy] テスト応答なのだ。' }, done: false }),
        JSON.stringify({ done: true }),
      ].join('\n') + '\n',
    })
  })
  await page.route('**/api/voicevox/version', async (route) => {
    await route.fulfill({ contentType: 'text/plain', body: 'e2e' })
  })
  await page.route('**/api/voicevox/audio_query?**', async (route) => {
    await route.fulfill({ status: 503, body: 'Speech fixture unavailable' })
  })
  await page.route('**/api/whisper/health', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ status: 'ok', resolved_backend: 'e2e', model: 'test' }),
    })
  })
})

test('character stage, settings, history and text conversation stay usable', async ({ page }) => {
  await page.goto('/?persona=normal')
  await expect(page.getByRole('heading', { name: 'ずんだもん', exact: true })).toBeVisible()
  await expect(page.locator('.vtuber-portrait')).toBeVisible()
  await expect(page.locator('.vtuber-portrait')).toHaveAttribute('data-mouth', 'closed')
  await expect(page.locator('.status-bar')).not.toBeVisible()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.locator('.status-bar')).toContainText('Ollama (OK)')
  await expect(page.locator('.readiness-panel')).toContainText('READY')

  const modelToggle = page.locator('.status-bar__model-toggle')
  await expect(modelToggle).toContainText('⚡ 速度 QAT (2B)')
  await modelToggle.click()
  await expect(modelToggle).toContainText('🎯 精度 QAT (4B)')

  await page.getByRole('button', { name: '設定を閉じる' }).click()
  await page.getByRole('button', { name: '文字で話す' }).click()
  const textBox = page.getByRole('textbox')
  await textBox.fill('テストしてほしいのだ')
  await textBox.press('Enter')
  await expect(page.getByRole('textbox')).toBeEnabled({ timeout: 15_000 })
  await page.getByRole('button', { name: '会話の履歴' }).click()
  await expect(page.locator('.message--assistant')).toContainText('テスト応答なのだ')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '会話の履歴' })).toBeFocused()
})

test('default stage renders Zundamon portrait and exposes scenario settings', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'ずんだもん', exact: true })).toBeVisible()
  await expect(page.locator('.vtuber-app')).toHaveAttribute('data-persona', 'normal')
  await expect(page.locator('.vtuber-portrait')).toBeVisible()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.locator('.scenario-settings')).toBeVisible()
})

test('320px stage has no horizontal overflow and settings remain reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: '音声で話す', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.getByRole('button', { name: '設定を閉じる' })).toBeVisible()
})

test('conversation defaults to thinking off and deliberate mode reaches text requests', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '設定', exact: true }).click()
  const mode = page.getByRole('combobox', { name: '応答モード' })
  await expect(mode).toHaveValue('conversation')
  await page.getByText('直近の音声会話の待ち時間', { exact: true }).click()
  await expect(page.getByText('音声会話を行うと計測結果が表示されます。')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '文字で話す' }).click()
  const firstRequest = page.waitForRequest('**/api/ollama/api/chat')
  await page.getByRole('textbox').fill('こんにちは')
  await page.getByRole('textbox').press('Enter')
  expect((await firstRequest).postDataJSON().think).toBe(false)
  await expect(page.getByRole('textbox')).toBeEnabled()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await mode.selectOption('deliberate')
  await page.reload()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(mode).toHaveValue('deliberate')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '文字で話す' }).click()
  const secondRequest = page.waitForRequest('**/api/ollama/api/chat')
  await page.getByRole('textbox').fill('もう一度')
  await page.getByRole('textbox').press('Enter')
  expect((await secondRequest).postDataJSON().think).toBe(true)
})

test('response mode is locked during generation and unlocked by stop', async ({ page }) => {
  await page.route('**/api/ollama/api/chat', async (route) => {
    await new Promise<void>((resolve) => page.once('close', () => resolve()))
    await route.abort().catch(() => undefined)
  })
  await page.goto('/')
  await page.getByRole('button', { name: '文字で話す' }).click()
  await page.getByRole('textbox').fill('生成を待つ')
  await page.getByRole('textbox').press('Enter')
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '応答モード' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '応答を止める', exact: true }).click()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '応答モード' })).toBeEnabled()
})

for (const deliberate of [false, true]) {
  test(`voice forwards thinking=${deliberate} and records real pipeline milestones with synthetic input`, async ({ page }) => {
    await useSyntheticMicrophone(page)
    await page.route('**/api/whisper/transcribe', (route) => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({ text: 'こんにちは' }),
    }))
    await page.route('**/api/voicevox/audio_query?**', (route) => route.fulfill({
      contentType: 'application/json', body: '{}',
    }))
    await page.route('**/api/voicevox/synthesis?**', (route) => route.fulfill({
      contentType: 'audio/wav', body: silentWave(),
    }))
    await page.goto('/')
    await page.getByRole('button', { name: '設定', exact: true }).click()
    await expect(page.locator('.readiness-panel')).toContainText('READY')
    await page.getByRole('combobox', { name: '応答モード' }).selectOption(deliberate ? 'deliberate' : 'conversation')
    await page.keyboard.press('Escape')
    const request = page.waitForRequest('**/api/ollama/api/chat')
    await page.getByRole('button', { name: '音声で話す', exact: true }).click()
    expect((await request).postDataJSON().think).toBe(deliberate)
    await page.getByRole('button', { name: '設定', exact: true }).click()
    await expect(page.getByRole('combobox', { name: '応答モード' })).toBeDisabled()
    await page.getByText('直近の音声会話の待ち時間', { exact: true }).click()
    const metrics = page.getByRole('definition')
    await expect(metrics).toHaveCount(5)
    for (const metric of await metrics.all()) await expect(metric).toHaveText(/^\d+\.\d{2} 秒$/)
    const values = (await metrics.allTextContents()).map(parseFloat)
    expect(values).toEqual([...values].sort((a, b) => a - b))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '応答を止める', exact: true }).click()
  })
}

test('stopping during transcription prevents a late result from updating voice metrics', async ({ page }) => {
  await useSyntheticMicrophone(page)
  let release = (): void => undefined
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/whisper/transcribe', async (route) => {
    await held
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: '遅い返答' }) }).catch(() => undefined)
  })
  let chatRequests = 0
  page.on('request', (request) => { if (request.url().endsWith('/api/chat')) chatRequests += 1 })
  await page.goto('/')
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.locator('.readiness-panel')).toContainText('READY')
  await page.keyboard.press('Escape')
  const transcribe = page.waitForRequest('**/api/whisper/transcribe')
  await page.getByRole('button', { name: '音声で話す', exact: true }).click()
  await transcribe
  await page.getByRole('button', { name: '応答を止める', exact: true }).click()
  release()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await page.getByText('直近の音声会話の待ち時間', { exact: true }).click()
  const values = page.getByRole('definition')
  await expect(values).toHaveCount(5)
  await expect(values).toHaveText(Array(5).fill('—（未到達）'))
  expect(chatRequests).toBe(0)
  await expect(page.getByRole('combobox', { name: '応答モード' })).toBeEnabled()
})

test('denied microphone permission returns to a usable idle screen', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError') }
  })
  await page.goto('/?persona=normal')
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.locator('.readiness-panel')).toContainText('READY')
  await page.locator('.readiness-panel__primary').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(page.locator('.stage-connection')).toContainText('マイクを使えませんでした')
  await expect(page.getByRole('button', { name: '音声で話す', exact: true })).toBeEnabled()
  await expect(page.locator('.vtuber-portrait')).toHaveAttribute('data-mouth', 'closed')
})

test('the existing companion surface remains available explicitly', async ({ page }) => {
  await page.goto('/?view=companion')
  await expect(page.locator('.app')).toBeVisible()
  await expect(page.locator('.readiness-panel')).toContainText('READY')
  await expect(page.locator('.zundamon-character')).toBeVisible()
  await page.locator('.status-bar__skin-toggle').click()
  await expect(page.locator('.status-bar__skin-toggle')).toContainText('PNG')
})

test('an installed alternate model can be selected without downloading a preset', async ({ page }) => {
  await page.route('**/api/ollama/api/tags', (route) => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'local-chat:test' }] }),
  }))
  await page.goto('/')
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.locator('.readiness-panel')).toContainText('使用モデルが未取得')
  await page.getByRole('combobox', { name: '実行モデル' }).selectOption('local-chat:test')
  await expect(page.locator('.readiness-panel')).toContainText('READY')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '文字で話す' }).click()
  await expect(page.getByRole('textbox')).toBeEnabled()
})

test('restored history never auto-plays on page load', async ({ page }) => {
  let synthesisRequests = 0
  page.on('request', (request) => { if (request.url().includes('/audio_query')) synthesisRequests += 1 })
  await page.addInitScript(() => localStorage.setItem('zundamon-chat-messages', JSON.stringify([
    { id: 'saved', role: 'assistant', content: '前回の会話なのだ。', timestamp: 1 },
  ])))
  await page.goto('/?persona=normal')
  await page.getByRole('button', { name: '会話の履歴' }).click()
  await expect(page.locator('.message--assistant')).toContainText('前回の会話なのだ')
  await page.keyboard.press('Escape')
  expect(synthesisRequests).toBe(0)
})

test('stopping during microphone permission acquisition releases the late stream', async ({ page }) => {
  await page.addInitScript(() => {
    const state = { released: 0, grant: () => {} }
    Object.assign(window, { microphoneFixture: state })
    navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => {
      state.grant = () => resolve({ getTracks: () => [{ stop: () => { state.released += 1 } }] } as unknown as MediaStream)
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.locator('.readiness-panel')).toContainText('READY')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '音声で話す', exact: true }).click()
  await expect(page.getByRole('button', { name: 'マイクを準備中…' })).toBeVisible()
  await page.getByRole('button', { name: '応答を止める' }).click()
  await page.evaluate(() => {
    (window as unknown as { microphoneFixture: { grant: () => void } }).microphoneFixture.grant()
  })
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { microphoneFixture: { released: number } }).microphoneFixture.released,
  )).toBe(1)
  await expect(page.getByRole('button', { name: '音声で話す', exact: true })).toBeEnabled()
})

test('stop cancels a pending text turn and old results cannot replace the next response', async ({ page }) => {
  const deferred = { release: () => {}, finished: false }
  const gate = new Promise<void>((resolve) => { deferred.release = resolve })
  let requestCount = 0
  await page.route('**/api/ollama/api/chat', async (route) => {
    requestCount += 1
    const first = requestCount === 1
    if (first) await gate
    try {
      await route.fulfill({ contentType: 'application/x-ndjson', body: JSON.stringify({
        message: { content: first ? '古い応答なのだ。' : '新しい応答なのだ。' }, done: true,
      }) + '\n' })
    } finally { if (first) deferred.finished = true }
  })
  await page.goto('/?persona=normal')
  await page.getByRole('button', { name: '文字で話す' }).click()
  const input = page.getByRole('textbox')
  await expect(input).toBeEnabled()
  await input.fill('最初の質問')
  await input.press('Enter')
  await expect.poll(() => requestCount).toBe(1)
  await page.getByRole('button', { name: '応答を止める' }).click()
  await expect(input).toBeEnabled()
  await input.fill('次の質問')
  await input.press('Enter')
  await page.getByRole('button', { name: '会話の履歴' }).click()
  await expect(page.locator('.message--assistant').filter({ hasText: '新しい応答なのだ' })).toHaveCount(1)
  deferred.release()
  await expect.poll(() => deferred.finished).toBe(true)
  await expect(page.locator('.message--assistant').filter({ hasText: '古い応答' })).toHaveCount(0)
})
