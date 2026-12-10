import { useCallback, useMemo, useState } from 'react'
import {
  createScenarioSession, parseScenarioConfig, SCENARIO_STORAGE_KEY, validateScenarioConfig,
  type ScenarioConfig,
} from '../services/scenario'

function loadConfig(): ScenarioConfig {
  try { return parseScenarioConfig(localStorage.getItem(SCENARIO_STORAGE_KEY)) }
  catch { return parseScenarioConfig(null) }
}

/** One session is shared by the manual and microphone conversation paths. */
export function useScenario(model: string) {
  const [config, setConfig] = useState(loadConfig)
  const [progress, setProgress] = useState<{ config: ScenarioConfig; model: string; cursor: number } | null>(null)
  const session = useMemo(() => createScenarioSession(config, model,
    cursor => setProgress({ config, model, cursor })), [config, model])
  const cursor = progress && progress.config === config && progress.model === model ? progress.cursor : 0
  const save = useCallback((next: ScenarioConfig): string | null => {
    if (!validateScenarioConfig(next)) return '台本の入力内容と文字数を確認してください。'
    try { localStorage.setItem(SCENARIO_STORAGE_KEY, JSON.stringify(next)) }
    catch { return '保存できませんでした。ブラウザの保存領域を確認してください。設定は変更していません。' }
    session.reset()
    setConfig(next)
    return null
  }, [session])
  return { config, cursor, save, reset: session.reset, stream: config.enabled ? session.stream : undefined }
}
