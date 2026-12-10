import { describe, expect, it } from 'vitest'
import motionManifestRaw from '../../public/images/zundamon/motion-manifest.json?raw'
import manifestRaw from '../../public/images/zundamon/generated/zundamon-preview-manifest.json?raw'
import type { PetAnimationState } from '../types'
import { getNextPetSkin, getPetAtlasFrame, getPetSkinLabel, resolvePetSkin } from './petAtlas'

interface PreviewAtlasManifest {
  frameSize: {
    width: number
    height: number
  }
  columns: number
  groups: string[]
  rows: Array<{
    state: PetAnimationState
    group: string
    groupRowIndex: number
  }>
}

const previewManifest = JSON.parse(manifestRaw) as PreviewAtlasManifest
const motionManifest = JSON.parse(motionManifestRaw) as {
  renderer: string
  fallbackRenderer: string
  previewAtlas: { status: string }
  qa: string[]
}
const atlasStates: PetAnimationState[] = [
  'idle',
  'waiting',
  'listening',
  'thinking',
  'speaking',
  'failed',
  'waving',
  'jumping',
  'running',
  'review',
  'dragging',
  'minimized',
]

describe('getPetAtlasFrame', () => {
  it('maps pet states and slots to fixed atlas source positions', () => {
    expect(getPetAtlasFrame('idle', 0)).toMatchObject({
      group: 'base',
      rowIndex: 0,
      slot: 0,
      backgroundPosition: '0px 0px',
      backgroundSize: '2560px 1440px',
    })
    expect(getPetAtlasFrame('speaking', 3)).toMatchObject({
      group: 'reaction',
      rowIndex: 0,
      slot: 3,
      backgroundPosition: '-960px 0px',
    })
    expect(getPetAtlasFrame('failed', 6)).toMatchObject({
      group: 'reaction',
      rowIndex: 1,
      slot: 6,
      backgroundPosition: '-1920px -360px',
    })
  })

  it('wraps out-of-range frame slots without changing the row', () => {
    expect(getPetAtlasFrame('jumping', 10)).toMatchObject({
      group: 'reaction',
      rowIndex: 3,
      slot: 2,
      backgroundPosition: '-640px -1080px',
    })
  })

  it('matches the generated preview manifest contract', () => {
    expect(previewManifest.frameSize).toEqual({ width: 320, height: 360 })
    expect(previewManifest.columns).toBe(8)
    expect(previewManifest.groups).toEqual(['base', 'reaction', 'resident'])

    for (const state of atlasStates) {
      const manifestRow = previewManifest.rows.find((row) => row.state === state)
      const runtimeFrame = getPetAtlasFrame(state, 0)

      expect(manifestRow, `${state} is missing from the preview atlas manifest`).toBeDefined()
      expect(runtimeFrame.group).toBe(manifestRow?.group)
      expect(runtimeFrame.rowIndex).toBe(manifestRow?.groupRowIndex)
      expect(runtimeFrame.width).toBe(previewManifest.frameSize.width)
      expect(runtimeFrame.height).toBe(previewManifest.frameSize.height)
      expect(runtimeFrame.atlasWidth).toBe(previewManifest.frameSize.width * previewManifest.columns)
    }
  })
})

describe('resolvePetSkin', () => {
  it('matches the formal Atlas default and explicit PNG fallback contract', () => {
    expect(motionManifest.renderer).toBe('atlas')
    expect(motionManifest.fallbackRenderer).toBe('png')
    expect(motionManifest.previewAtlas.status).toBe('formal-default')
    expect(motionManifest.qa).toContain('Contact sheets are QA-only and are not runtime assets.')
  })

  it('uses Atlas as the default official renderer', () => {
    expect(resolvePetSkin('', null)).toBe('atlas-preview')
  })

  it('allows URL search params to enable the preview atlas', () => {
    expect(resolvePetSkin('?petSkin=atlas', null)).toBe('atlas-preview')
    expect(resolvePetSkin('?petSkin=atlas-preview', null)).toBe('atlas-preview')
  })

  it('lets URL search params override stored preference', () => {
    expect(resolvePetSkin('?petSkin=png', 'atlas-preview')).toBe('png')
  })

  it('keeps explicit stored PNG as a fallback override', () => {
    expect(resolvePetSkin('', 'png')).toBe('png')
  })
})

describe('pet skin toggle helpers', () => {
  it('toggles between the stable PNG renderer and atlas preview', () => {
    expect(getNextPetSkin('png')).toBe('atlas-preview')
    expect(getNextPetSkin('atlas-preview')).toBe('png')
  })

  it('returns short labels for compact status bar controls', () => {
    expect(getPetSkinLabel('png')).toBe('PNG')
    expect(getPetSkinLabel('atlas-preview')).toBe('Atlas')
  })
})
