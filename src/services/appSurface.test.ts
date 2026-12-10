import { describe, expect, it } from 'vitest'
import { resolveAppSurface } from './appSurface'

describe('app surface routing', () => {
  it('keeps the existing companion shell in Tauri', () => {
    expect(resolveAppSurface(true, '')).toBe('companion')
    expect(resolveAppSurface(true, '?view=web')).toBe('companion')
  })
  it('defaults browsers to the web stage with an explicit companion fallback', () => {
    expect(resolveAppSurface(false, '')).toBe('web')
    expect(resolveAppSurface(false, '?view=companion')).toBe('companion')
    expect(resolveAppSurface(false, '?view=unknown')).toBe('web')
  })
})
