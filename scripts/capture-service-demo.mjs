import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspaceRoot = path.resolve(repoRoot, '..', '..')
const defaultArtifactRoot = path.join(workspaceRoot, 'artifacts', 'zundamon-chat')

function parseArgs(argv) {
  const options = {
    mode: 'demo',
    baseUrl: 'http://127.0.0.1:5173',
    outputRoot: defaultArtifactRoot,
    keepServer: false,
  }

  for (const arg of argv) {
    if (arg === '--') continue
    if (arg === '--live') options.mode = 'live'
    else if (arg === '--demo') options.mode = 'demo'
    else if (arg === '--keep-server') options.keepServer = true
    else if (arg.startsWith('--base-url=')) options.baseUrl = arg.slice('--base-url='.length)
    else if (arg.startsWith('--output-root=')) options.outputRoot = path.resolve(arg.slice('--output-root='.length))
    else throw new Error(`Unknown argument: ${arg}`)
  }

  return options
}

function timestamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
  ].join('-')
}

async function waitForUrl(url, timeoutMs = 20000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (await canFetch(url)) return true
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  return false
}

function canFetch(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume()
      resolve(res.statusCode !== undefined && res.statusCode < 500)
    })
    req.on('error', () => resolve(false))
    req.setTimeout(1500, () => {
      req.destroy()
      resolve(false)
    })
  })
}

async function ensureVite(baseUrl) {
  if (await waitForUrl(baseUrl, 1500)) return null

  const viteBin = path.join(repoRoot, 'node_modules', '.bin', 'vite')
  if (!existsSync(viteBin)) {
    throw new Error('Vite binary not found. Run the project install first.')
  }

  const server = spawn(viteBin, ['--host', '127.0.0.1'], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', (chunk) => process.stdout.write(chunk))
  server.stderr.on('data', (chunk) => process.stderr.write(chunk))

  if (!(await waitForUrl(baseUrl))) {
    server.kill('SIGTERM')
    throw new Error(`Vite did not become ready at ${baseUrl}`)
  }

  return server
}

function resolvePlaywright() {
  const playwrightCli = path.join(repoRoot, 'node_modules', '.bin', 'playwright')
  if (!existsSync(playwrightCli)) {
    throw new Error('Playwright binary not found. Run `pnpm install --frozen-lockfile` first.')
  }
  return playwrightCli
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      CI: '1',
      NODE_PATH: path.join(repoRoot, 'node_modules'),
    },
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`)
  }
}

function writeCaptureSpec(runtimeDir, outputDir, options) {
  const specPath = path.join(runtimeDir, 'capture.spec.cjs')
  writeFileSync(specPath, buildSpecSource(outputDir, options), 'utf8')
  return specPath
}

function buildSpecSource(outputDir, options) {
  return `
const { test, expect } = require('@playwright/test')

const outputDir = ${JSON.stringify(outputDir)}
const mode = ${JSON.stringify(options.mode)}
const baseUrl = ${JSON.stringify(options.baseUrl)}

test.use({
  viewport: { width: 1440, height: 900 },
  video: { mode: 'on', size: { width: 1440, height: 900 } },
  permissions: ['microphone', 'notifications'],
})

test('record optimized zundamon-chat service demo', async ({ page }) => {
  if (mode === 'demo') await installDemoRoutes(page)

  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.evaluate(() => {
    localStorage.removeItem('zundamon-chat-messages')
    localStorage.setItem('zundamon-model-mode', 'accuracy')
    localStorage.setItem('zundamon-pet-skin', 'atlas')
  })
  await page.reload({ waitUntil: 'networkidle' })

  await expect(page.locator('.app')).toBeVisible()
  await page.waitForTimeout(1800)
  await page.screenshot({ path: outputDir + '/01-ready.png', fullPage: true })

  await page.locator('.status-bar__skin-toggle').click()
  await page.waitForTimeout(900)
  await page.locator('.status-bar__skin-toggle').click()
  await page.waitForTimeout(900)

  const textBox = page.getByRole('textbox')
  await textBox.fill('今日の作業、何から始めたらいい？')
  await page.waitForTimeout(700)
  await textBox.press('Enter')
  await page.waitForTimeout(5200)
  await page.screenshot({ path: outputDir + '/02-conversation.png', fullPage: true })

  await textBox.fill('このまま横で見守っていて。')
  await page.waitForTimeout(600)
  await textBox.press('Enter')
  await page.waitForTimeout(5200)
  await page.screenshot({ path: outputDir + '/03-resident-feel.png', fullPage: true })

  await page.waitForTimeout(1800)
  await page.screenshot({ path: outputDir + '/04-companion-close.png', fullPage: true })
  await page.waitForTimeout(4800)
})

async function installDemoRoutes(page) {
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
    const request = route.request()
    const body = request.postDataJSON()
    const latest = [...(body.messages || [])].reverse().find((message) => message.role === 'user')
    const text = String(latest?.content || '')
    const reply = text.includes('見守')
      ? '[emotion:happy] もちろん横で見守るのだ。通知と常駐表示で、作業の区切りもそっと支えるのだ。'
      : '[emotion:happy] まず一番小さい一歩を決めるのだ。今日はタスクを3つに分けて、最初の25分だけ一緒に走るのだ。'
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body: toOllamaStream(reply),
    })
  })

  await page.route('**/api/voicevox/version', async (route) => {
    await route.fulfill({ contentType: 'text/plain', body: 'demo-voicevox-0.0.0' })
  })
  await page.route('**/api/voicevox/audio_query**', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ speedScale: 1, pitchScale: 0, intonationScale: 1 }),
    })
  })
  await page.route('**/api/voicevox/synthesis**', async (route) => {
    await route.fulfill({
      contentType: 'audio/wav',
      body: makeToneWav(),
    })
  })
  await page.route('**/api/whisper/health', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        backend: 'demo',
        resolved_backend: 'mlx-whisper-demo',
        model: 'whisper-large-v3-turbo',
      }),
    })
  })
  await page.route('**/api/whisper/transcribe', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ text: '今日の作業、何から始めたらいい？' }),
    })
  })
}

function toOllamaStream(text) {
  const chunks = text.match(/.{1,12}/gu) || [text]
  return chunks.map((chunk) => JSON.stringify({ message: { content: chunk }, done: false })).join('\\n')
    + '\\n' + JSON.stringify({ done: true }) + '\\n'
}

function makeToneWav() {
  const sampleRate = 16000
  const seconds = 1.6
  const samples = Math.floor(sampleRate * seconds)
  const dataSize = samples * 2
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  for (let index = 0; index < samples; index += 1) {
    const value = Math.sin(index / sampleRate * Math.PI * 2 * 440) * 6000
    buffer.writeInt16LE(value, 44 + index * 2)
  }
  return buffer
}
`
}

function convertVideo(outputDir) {
  const resultDir = path.join(outputDir, 'test-results', 'capture-record-optimized-zundamon-chat-service-demo')
  const sourceWebm = path.join(resultDir, 'video.webm')
  const webm = path.join(outputDir, 'zundamon-chat-optimized-demo.webm')
  const mp4 = path.join(outputDir, 'zundamon-chat-optimized-demo.mp4')
  const thumb = path.join(outputDir, 'zundamon-chat-optimized-demo-thumb.png')

  if (!existsSync(sourceWebm)) throw new Error(`Playwright video not found: ${sourceWebm}`)
  copyFileSync(sourceWebm, webm)
  run('ffmpeg', ['-y', '-i', webm, '-vf', 'scale=1440:900:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart', mp4], outputDir)
  run('ffmpeg', ['-y', '-ss', '00:00:10', '-i', mp4, '-frames:v', '1', '-update', '1', thumb], outputDir)

  return { webm, mp4, thumb }
}

function writeMetadata(outputDir, options, media) {
  const metadata = {
    captured_at: new Date().toISOString(),
    repo_root: repoRoot,
    mode: options.mode,
    base_url: options.baseUrl,
    media,
    notes: options.mode === 'demo'
      ? 'Demo mode runs the real UI with deterministic browser-level local service responses.'
      : 'Live mode depends on locally running Ollama, Whisper, and VOICEVOX services.',
  }
  const metadataPath = path.join(outputDir, 'capture-metadata.json')
  writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + '\n')
  return metadataPath
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const outputDir = path.join(options.outputRoot, `service-demo-${timestamp()}`)
  const runtimeDir = path.join(outputDir, '.capture-runtime')
  mkdirSync(runtimeDir, { recursive: true })

  const server = await ensureVite(options.baseUrl)
  try {
    const playwrightCli = resolvePlaywright()
    writeCaptureSpec(runtimeDir, outputDir, options)
    run(playwrightCli, ['test', 'capture.spec.cjs', '--reporter=line', `--output=${path.join(outputDir, 'test-results')}`], runtimeDir)
    const media = convertVideo(outputDir)
    const metadataPath = writeMetadata(outputDir, options, media)
    const summary = { outputDir, metadataPath, ...media }
    process.stdout.write(JSON.stringify(summary, null, 2) + '\n')
  } finally {
    if (server !== null && !options.keepServer) server.kill('SIGTERM')
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`)
  process.exit(1)
})
