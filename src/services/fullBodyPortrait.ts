import manifest from '../../public/images/zundamon/vtuber/emotions-v2/manifest.json'
import type { Emotion } from '../types'
import { resolvePortraitPose } from './vtuberPortrait'

export const fullBodyManifest = manifest
export const fullBodyImage = '/images/zundamon/vtuber/emotions-v2/' + manifest.image
const emotionRows: Record<Emotion, string> = {
  normal: 'normal', happy: 'happy', angry: 'angry', sad: 'sad',
  excited: 'fun', thinking: 'normal', surprised: 'normal', smug: 'happy',
}

export function resolveFullBodyFrame({ emotion, isSpeaking, amplitude, poseIndex, reducedMotion }: {
  emotion: Emotion
  isSpeaking: boolean
  amplitude: number
  poseIndex: number
  reducedMotion: boolean
}) {
  const mouth = resolvePortraitPose(isSpeaking, amplitude, false).mouth
  const pose = reducedMotion ? 0 : poseIndex === 1 ? 1 : 0
  const row = Math.max(0, manifest.rows.indexOf(emotionRows[emotion]))
  return {
    x: (pose * 2 + Number(mouth === 'open')) * manifest.cellWidth,
    y: row * manifest.cellHeight,
    width: manifest.cellWidth,
    height: manifest.cellHeight,
    mouth,
  }
}
