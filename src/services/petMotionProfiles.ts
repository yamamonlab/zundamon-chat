import type { PetAnimationState } from '../types'

export type MotionIntensity = 'low' | 'medium' | 'high'
export type MotionAnchor = 'bottom-center'
export type MotionEffectClass =
  | 'pet-effect--none'
  | 'pet-effect--focus'
  | 'pet-effect--signal'
  | 'pet-effect--spark'
  | 'pet-effect--alert'

export interface PetMotionProfile {
  motionRow: 'idle' | 'listen' | 'think' | 'talk' | 'run' | 'review' | 'alert' | 'wave' | 'jump' | 'drag' | 'mini'
  cssClass: string
  effectClass: MotionEffectClass
  frames: 8
  frameMs: number
  anchor: MotionAnchor
  intensity: MotionIntensity
}

const profiles: Record<PetAnimationState, PetMotionProfile> = {
  idle: {
    motionRow: 'idle',
    cssClass: 'pet-motion--idle',
    effectClass: 'pet-effect--none',
    frames: 8,
    frameMs: 180,
    anchor: 'bottom-center',
    intensity: 'low',
  },
  waiting: {
    motionRow: 'idle',
    cssClass: 'pet-motion--waiting',
    effectClass: 'pet-effect--focus',
    frames: 8,
    frameMs: 160,
    anchor: 'bottom-center',
    intensity: 'low',
  },
  listening: {
    motionRow: 'listen',
    cssClass: 'pet-motion--listening',
    effectClass: 'pet-effect--signal',
    frames: 8,
    frameMs: 120,
    anchor: 'bottom-center',
    intensity: 'medium',
  },
  thinking: {
    motionRow: 'think',
    cssClass: 'pet-motion--thinking',
    effectClass: 'pet-effect--focus',
    frames: 8,
    frameMs: 130,
    anchor: 'bottom-center',
    intensity: 'medium',
  },
  speaking: {
    motionRow: 'talk',
    cssClass: 'pet-motion--speaking',
    effectClass: 'pet-effect--spark',
    frames: 8,
    frameMs: 90,
    anchor: 'bottom-center',
    intensity: 'high',
  },
  running: {
    motionRow: 'run',
    cssClass: 'pet-motion--running',
    effectClass: 'pet-effect--signal',
    frames: 8,
    frameMs: 80,
    anchor: 'bottom-center',
    intensity: 'high',
  },
  review: {
    motionRow: 'review',
    cssClass: 'pet-motion--review',
    effectClass: 'pet-effect--focus',
    frames: 8,
    frameMs: 150,
    anchor: 'bottom-center',
    intensity: 'medium',
  },
  failed: {
    motionRow: 'alert',
    cssClass: 'pet-motion--failed',
    effectClass: 'pet-effect--alert',
    frames: 8,
    frameMs: 140,
    anchor: 'bottom-center',
    intensity: 'medium',
  },
  waving: {
    motionRow: 'wave',
    cssClass: 'pet-motion--waving',
    effectClass: 'pet-effect--spark',
    frames: 8,
    frameMs: 110,
    anchor: 'bottom-center',
    intensity: 'high',
  },
  jumping: {
    motionRow: 'jump',
    cssClass: 'pet-motion--jumping',
    effectClass: 'pet-effect--spark',
    frames: 8,
    frameMs: 95,
    anchor: 'bottom-center',
    intensity: 'high',
  },
  dragging: {
    motionRow: 'drag',
    cssClass: 'pet-motion--dragging',
    effectClass: 'pet-effect--none',
    frames: 8,
    frameMs: 100,
    anchor: 'bottom-center',
    intensity: 'high',
  },
  minimized: {
    motionRow: 'mini',
    cssClass: 'pet-motion--minimized',
    effectClass: 'pet-effect--focus',
    frames: 8,
    frameMs: 170,
    anchor: 'bottom-center',
    intensity: 'low',
  },
}

export function getPetMotionProfile(petState: PetAnimationState): PetMotionProfile {
  return profiles[petState]
}
