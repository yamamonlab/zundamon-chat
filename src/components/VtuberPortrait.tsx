import { useEffect, useState } from 'react'
import type { Emotion } from '../types'
import type { PersonaVariant } from '../services/persona'
import { portraitManifest as manifest } from '../services/vtuberPortrait'
import { resolveBustExpression } from '../services/bustExpression'
import { BustExpressionLayer } from './BustExpressionLayer'
import { HappyBustLayer } from './HappyBustLayer'
import { useBustMotion } from '../hooks/useBustMotion'
import './VtuberPortrait.css'

interface Props {
  amplitude: number
  isSpeaking: boolean
  isThinking?: boolean
  emotion?: Emotion
  persona?: PersonaVariant
}

export function VtuberPortrait({ amplitude, isSpeaking, isThinking = false, emotion = 'normal', persona = 'normal' }: Props) {
  void persona
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const element = useBustMotion(isSpeaking, Boolean(reducedMotion))
  const [blink, setBlink] = useState(false)
  useEffect(() => {
    if (reducedMotion) return
    let timeout: ReturnType<typeof setTimeout> | undefined
    const interval = setInterval(() => {
      if (document.hidden) return
      setBlink(true)
      timeout = setTimeout(() => setBlink(false), manifest.motion.blinkDurationMs)
    }, manifest.motion.blinkPeriodMs)
    return () => { clearInterval(interval); clearTimeout(timeout) }
  }, [reducedMotion])
  const pose = resolveBustExpression({ emotion, isSpeaking, amplitude, blink: !reducedMotion && blink })
  return (
    <div ref={element} className="vtuber-portrait" data-speaking={isSpeaking} data-thinking={isThinking}
      data-mouth={pose.mouth} data-eyes={pose.eyes} data-emotion={emotion}
      data-expression={pose.expression} data-sprite-version="bust-motion"
      data-portrait-mode={pose.expression === 'happy' ? 'full-bust' : 'layered'}>
      <svg className="vtuber-portrait__art" viewBox="-20 -20 680 744"
        overflow="hidden" role="img" aria-label="ずんだもん">
        {pose.expression === 'happy' ? <HappyBustLayer eyes={pose.eyes} mouth={pose.mouth} /> : <>
          <SpriteRegion name="body" />
          <BustExpressionLayer pose={pose} />
        </>}
      </svg>
    </div>
  )
}

function SpriteRegion({ name, x = 0, y = 0 }: {
  name: keyof typeof manifest.frame_layout
  x?: number
  y?: number
}) {
  const rect = manifest.frame_layout[name]
  return (
    <svg x={x} y={y} width={rect.width} height={rect.height}
      viewBox={`${rect.x} ${rect.y} ${rect.width} ${rect.height}`} overflow="hidden">
      <image href={manifest.sheet.src} width={manifest.sheet.width} height={manifest.sheet.height} />
    </svg>
  )
}
