import { VOICEVOX_CONFIG } from '../types'
import { resolveServiceBase } from './serviceEndpoints'

export async function synthesizeVoice(
  text: string,
  speakerId: number = VOICEVOX_CONFIG.speakerId,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const baseUrl = resolveServiceBase('voicevox')
  // Step 1: audio_query
  const queryRes = await fetch(
    `${baseUrl}/audio_query?text=${encodeURIComponent(text)}&speaker=${speakerId}`,
    { method: 'POST', signal },
  )

  if (!queryRes.ok) {
    throw new Error(`VOICEVOX audio_query error: ${queryRes.status}`)
  }

  const query = await queryRes.json()

  // ずんだもんっぽくする: 少し速め + 抑揚強め
  query.speedScale = 1.1
  query.intonationScale = 1.3
  query.pitchScale = 0.05

  // Step 2: synthesis
  const synthRes = await fetch(
    `${baseUrl}/synthesis?speaker=${speakerId}&enable_interrogative_upspeak=true`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(query),
      signal,
    },
  )

  if (!synthRes.ok) {
    throw new Error(`VOICEVOX synthesis error: ${synthRes.status}`)
  }

  return synthRes.arrayBuffer()
}

export async function checkVoicevoxHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${resolveServiceBase('voicevox')}/version`, { signal: AbortSignal.timeout(3000) })
    return res.ok
  } catch {
    return false
  }
}
