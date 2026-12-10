import type { Emotion } from '../types'
import { resolvePortraitPose } from './vtuberPortrait'
import manifest from '../assets/bust-expression-manifest.json'

export const bustExpressionManifest = manifest
const expressions: Record<Emotion, string> = {
  normal: 'normal', happy: 'happy', angry: 'angry', sad: 'sad',
  excited: 'fun', smug: 'happy', thinking: 'normal', surprised: 'normal',
}

export function resolveBustExpression({ emotion, isSpeaking, amplitude, blink }: {
  emotion: Emotion
  isSpeaking: boolean
  amplitude: number
  blink: boolean
}) {
  const pose = resolvePortraitPose(isSpeaking, amplitude, blink)
  const expression = expressions[emotion] ?? 'normal'
  return {
    expression, ...pose,
    x: (Number(pose.eyes === 'closed') * 2 + Number(pose.mouth === 'open')) * manifest.cellWidth,
    y: manifest.rows.indexOf(expression) * manifest.cellHeight,
  }
}
