import { useEffect, useRef } from 'react'
import { resolveBustMotion } from '../services/bustMotion'

export function useBustMotion(speaking: boolean, reducedMotion: boolean) {
  const element = useRef<HTMLDivElement>(null)
  const target = useRef(speaking)
  useEffect(() => { target.current = speaking }, [speaking])
  useEffect(() => {
    const node = element.current
    if (!node) return
    node.style.setProperty('--bust-tilt', '0deg')
    node.style.setProperty('--bust-y', '0px')
    if (reducedMotion) return
    let request = 0, previous = 0, elapsed = 0, strength = 0
    const update = (now: number) => {
      const delta = previous ? Math.min(now - previous, 40) : 0
      previous = now
      if (!document.hidden) {
        elapsed += delta
        strength += (Number(target.current) - strength) * (1 - Math.exp(-delta / 240))
        const pose = resolveBustMotion({ timeMs: elapsed, speaking: strength, reducedMotion: false })
        node.style.setProperty('--bust-tilt', pose.headRotation + 'deg')
        node.style.setProperty('--bust-y', pose.bodyY + 'px')
      }
      request = requestAnimationFrame(update)
    }
    request = requestAnimationFrame(update)
    return () => cancelAnimationFrame(request)
  }, [reducedMotion])
  return element
}
