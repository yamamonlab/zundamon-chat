import { defineConfig } from '@playwright/test'
import base from '../playwright.config'

// Fast UI regression loop; release verification still uses the built preview.
export default defineConfig({
  ...base,
  testDir: '.',
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
})
