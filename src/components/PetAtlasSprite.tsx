import type { CSSProperties } from 'react'
import type { PetAnimationState } from '../types'
import { getPetAtlasFrame } from '../services/petAtlas'

interface PetAtlasSpriteProps {
  petState: PetAnimationState
  slot: number
  className: string
  label: string
  motionRow: string
  intensity: string
}

export function PetAtlasSprite({
  petState,
  slot,
  className,
  label,
  motionRow,
  intensity,
}: PetAtlasSpriteProps) {
  const frame = getPetAtlasFrame(petState, slot)
  const style = {
    '--pet-atlas-x': `${-frame.slot * frame.width}px`,
    '--pet-atlas-y': `${-frame.rowIndex * frame.height}px`,
    '--pet-atlas-width': `${frame.atlasWidth}px`,
    '--pet-atlas-height': `${frame.atlasHeight}px`,
    backgroundImage: `url(${frame.atlasPath})`,
  } as CSSProperties

  return (
    <div
      role="img"
      aria-label={label}
      className={['pet-atlas-sprite', className].join(' ')}
      data-motion-row={motionRow}
      data-motion-slot={frame.slot}
      data-motion-intensity={intensity}
      data-atlas-row={frame.rowIndex}
      data-pet-skin="atlas-preview"
      style={style}
    />
  )
}
