import { motion } from 'framer-motion'
import type { Emotion, PetAnimationState } from '../types'

interface MiniZundamonProps {
  emotion: Emotion
  petState: PetAnimationState
  isActive: boolean
  isListening: boolean
  onClick: () => void
  dragHandleProps: { onPointerDown: (e: React.PointerEvent<HTMLElement>) => void }
}

/** 感情に応じた画像パスを返す（最小化用は口閉じのみ） */
function getEmotionImage(emotion: Emotion): string {
  if (emotion === 'normal') {
    return '/images/zundamon/mouth_close.png'
  }
  return `/images/zundamon/${emotion}_close.png`
}

export function MiniZundamon({
  emotion,
  petState,
  isActive,
  isListening,
  onClick,
  dragHandleProps,
}: MiniZundamonProps) {
  const imgSrc = getEmotionImage(emotion)

  const className = [
    'floating-mini',
    `pet-state pet-state--${petState}`,
    isActive ? 'floating-mini--active' : '',
    isListening ? 'floating-mini--listening' : '',
  ].filter(Boolean).join(' ')

  return (
    <motion.div
      className={className}
      onClick={onClick}
      onPointerDown={dragHandleProps.onPointerDown}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      title={isActive ? 'クリックで展開' : 'クリックで展開'}
    >
      <img
        className="floating-mini__img"
        src={imgSrc}
        alt="ずんだもん"
        draggable={false}
      />
    </motion.div>
  )
}
