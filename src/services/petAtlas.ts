import type { PetAnimationState } from '../types'

export type PetSkin = 'png' | 'atlas-preview'
export type PetAtlasGroup = 'base' | 'reaction' | 'resident'

export interface PetAtlasFrame {
  atlasPath: string
  group: PetAtlasGroup
  rowIndex: number
  slot: number
  width: number
  height: number
  atlasWidth: number
  atlasHeight: number
  backgroundPosition: string
  backgroundSize: string
}

const cellWidth = 320
const cellHeight = 360
const columns = 8
const rowsPerGroup = 4

const atlasPlacementByPetState: Record<PetAnimationState, { group: PetAtlasGroup; rowIndex: number }> = {
  idle: { group: 'base', rowIndex: 0 },
  waiting: { group: 'base', rowIndex: 1 },
  listening: { group: 'base', rowIndex: 2 },
  thinking: { group: 'base', rowIndex: 3 },
  speaking: { group: 'reaction', rowIndex: 0 },
  failed: { group: 'reaction', rowIndex: 1 },
  waving: { group: 'reaction', rowIndex: 2 },
  jumping: { group: 'reaction', rowIndex: 3 },
  running: { group: 'resident', rowIndex: 0 },
  review: { group: 'resident', rowIndex: 1 },
  dragging: { group: 'resident', rowIndex: 2 },
  minimized: { group: 'resident', rowIndex: 3 },
}

function normalizeSlot(slot: number): number {
  return ((slot % columns) + columns) % columns
}

export function getPetAtlasFrame(petState: PetAnimationState, slot: number): PetAtlasFrame {
  const normalizedSlot = normalizeSlot(slot)
  const { group, rowIndex } = atlasPlacementByPetState[petState]

  return {
    atlasPath: `/images/zundamon/generated/zundamon-existing-png-${group}-atlas.png`,
    group,
    rowIndex,
    slot: normalizedSlot,
    width: cellWidth,
    height: cellHeight,
    atlasWidth: cellWidth * columns,
    atlasHeight: cellHeight * rowsPerGroup,
    backgroundPosition: `${-normalizedSlot * cellWidth}px ${-rowIndex * cellHeight}px`,
    backgroundSize: `${cellWidth * columns}px ${cellHeight * rowsPerGroup}px`,
  }
}

export function resolvePetSkin(search: string, storedSkin: string | null): PetSkin {
  const querySkin = new URLSearchParams(search).get('petSkin')
  const skin = querySkin ?? storedSkin

  if (skin === 'atlas' || skin === 'atlas-preview') return 'atlas-preview'
  if (skin === 'png') return 'png'
  return 'atlas-preview'
}

export function getNextPetSkin(currentSkin: PetSkin): PetSkin {
  return currentSkin === 'png' ? 'atlas-preview' : 'png'
}

export function getPetSkinLabel(skin: PetSkin): string {
  return skin === 'atlas-preview' ? 'Atlas' : 'PNG'
}
