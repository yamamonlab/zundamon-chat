import { motion } from 'framer-motion'
import type { Emotion, PetAnimationState } from '../types'
import { getPetMotionProfile } from '../services/petMotionProfiles'
import { usePetMotionFrame } from '../hooks/usePetMotionFrame'
import type { PetSkin } from '../services/petAtlas'
import { PetAtlasSprite } from './PetAtlasSprite'

interface ZundamonCharacterProps {
  amplitude: number
  isSpeaking: boolean
  isThinking: boolean
  emotion?: Emotion
  petState: PetAnimationState
  petSkin?: PetSkin
}

export function ZundamonCharacter({
  amplitude,
  isSpeaking,
  isThinking,
  emotion = 'normal',
  petState,
  petSkin = 'png',
}: ZundamonCharacterProps) {
  const mouthOpen = isSpeaking && amplitude > 0.08
  const emotionKey = (isThinking ? 'thinking' : emotion) as Emotion
  const motionProfile = getPetMotionProfile(petState)
  const activeFrame = usePetMotionFrame(petState, emotionKey, mouthOpen)
  const className = [
    'zundamon-character__img',
    `pet-state pet-state--${petState}`,
    motionProfile.cssClass,
    motionProfile.effectClass,
  ].join(' ')

  return (
    <div className="zundamon-character">
      <div className="zundamon-character__body">
        {petSkin === 'atlas-preview' ? (
          <PetAtlasSprite
            petState={petState}
            slot={activeFrame.slot}
            className={className}
            label="ずんだもん"
            motionRow={motionProfile.motionRow}
            intensity={motionProfile.intensity}
          />
        ) : (
          <img
            src={activeFrame.src}
            alt="ずんだもん"
            className={className}
            data-motion-row={motionProfile.motionRow}
            data-motion-slot={activeFrame.slot}
            data-motion-intensity={motionProfile.intensity}
            data-pet-skin="png"
            draggable={false}
          />
        )}

        {isThinking && (
          <motion.div
            className="zundamon-character__thinking"
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            考え中なのだ...
          </motion.div>
        )}

        {isSpeaking && (
          <motion.div
            className="zundamon-character__speaking"
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 0.4, repeat: Infinity }}
          />
        )}
      </div>
    </div>
  )
}
