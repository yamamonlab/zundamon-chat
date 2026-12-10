import manifest from '../assets/portrait-manifest.json'

export const portraitManifest = manifest

export function resolvePortraitPose(isSpeaking: boolean, amplitude: number, blink: boolean) {
  return {
    mouth: isSpeaking && Number.isFinite(amplitude) && amplitude > manifest.motion.mouthThreshold
      ? 'open' as const : 'closed' as const,
    eyes: blink ? 'closed' as const : 'open' as const,
  }
}
