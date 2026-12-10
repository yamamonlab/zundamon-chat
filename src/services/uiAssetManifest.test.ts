import { describe, expect, it } from 'vitest'
import manifestRaw from '../../public/images/ui/asset-manifest.json?raw'
import pngUrl from '../../public/images/ui/readiness-surface.png?url'
import webpUrl from '../../public/images/ui/readiness-surface.webp?url'

interface UiAssetVariant {
  format: string
  path: string
  bytes: number
  sha256: string
  usage: string
}

interface UiAssetManifest {
  assets: Array<{
    id: string
    path: string
    variants: UiAssetVariant[]
  }>
}

function readManifest(): UiAssetManifest {
  return JSON.parse(manifestRaw) as UiAssetManifest
}

describe('ui asset manifest', () => {
  it('uses WebP as the primary readiness surface runtime asset', () => {
    const readinessSurface = readManifest().assets.find((asset) => asset.id === 'readiness-surface')

    expect(readinessSurface?.path).toBe('/images/ui/readiness-surface.webp')
    expect(readinessSurface?.variants.map((variant) => variant.format)).toEqual(['webp', 'png'])
  })

  it('keeps readiness surface variants lightweight and addressable', () => {
    const readinessSurface = readManifest().assets.find((asset) => asset.id === 'readiness-surface')
    const webp = readinessSurface?.variants.find((variant) => variant.format === 'webp')
    const png = readinessSurface?.variants.find((variant) => variant.format === 'png')

    expect(webpUrl).toContain('/images/ui/readiness-surface.webp')
    expect(pngUrl).toContain('/images/ui/readiness-surface.png')
    expect(webp?.bytes).toBe(15112)
    expect(png?.bytes).toBe(702370)
    expect(webp?.bytes ?? 0).toBeLessThan((png?.bytes ?? 0) / 40)
    expect(webp?.sha256).toHaveLength(64)
    expect(png?.sha256).toHaveLength(64)
    expect(webp?.usage.toLowerCase()).toContain('webp')
    expect(png?.usage.toLowerCase()).toContain('png')
  })
})
