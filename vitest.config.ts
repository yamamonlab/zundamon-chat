import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    exclude: ['node_modules', 'dist'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: [
        'src/services/commercialReadiness.ts',
        'src/services/petAtlas.ts',
        'src/services/petMotionFrames.ts',
        'src/services/petMotionProfiles.ts',
        'src/services/readinessNotices.ts',
        'src/services/sentenceChunker.ts',
        'src/services/serviceEndpoints.ts',
        'src/services/ollama.ts',
        'src/services/voicevox.ts',
        'src/services/speechRecognition.ts',
        'src/hooks/usePetAnimationState.ts',
        'src/types/modelConfig.ts',
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
})
