/** Low-cost bust motion, not independent head/torso rigging.
 * headRotation is the apparent tilt of the entire upper-body illustration.
 */
export function resolveBustMotion({ timeMs, speaking, reducedMotion }: {
  timeMs: number
  speaking: boolean | number
  reducedMotion: boolean
}) {
  if (reducedMotion) return { headRotation: 0, bodyY: 0 }
  const time = Number.isFinite(timeMs) ? timeMs / 1000 : 0
  const strength = typeof speaking === 'boolean' ? Number(speaking)
    : Number.isFinite(speaking) ? Math.max(0, Math.min(1, speaking)) : 0
  return {
    headRotation: Math.sin(time * 0.85) * 1.1 + Math.sin(time * 2.8) * 0.35 * strength,
    bodyY: Math.sin(time * 1.2) * 1.8 + Math.sin(time * 3.4) * 0.65 * strength,
  }
}
