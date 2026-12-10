import { useState, useCallback, useRef, useEffect } from 'react'

export interface FloatingPosition {
  x: number
  y: number
}

const STORAGE_KEY = 'zundamon-floating-position'
const SNAP_THRESHOLD = 20
/** ドラッグと判定する最小移動距離（px）— これ未満ならクリック扱い */
const DRAG_THRESHOLD = 3

/** 初期位置（右下）を計算する */
function getDefaultPosition(): FloatingPosition {
  return {
    x: window.innerWidth - 80,
    y: window.innerHeight - 80,
  }
}

function clampToViewport(pos: FloatingPosition, width: number, height: number): FloatingPosition {
  const maxX = Math.max(16, window.innerWidth - width - 16)
  const maxY = Math.max(16, window.innerHeight - height - 16)
  return {
    x: Math.max(16, Math.min(pos.x, maxX)),
    y: Math.max(16, Math.min(pos.y, maxY)),
  }
}

/** localStorageから位置を復元する */
function loadPosition(): FloatingPosition {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const pos = JSON.parse(stored) as FloatingPosition
      if (pos.x >= 0 && pos.x <= window.innerWidth && pos.y >= 0 && pos.y <= window.innerHeight) {
        return pos
      }
    }
  } catch {
    // parse error → ignore
  }
  return getDefaultPosition()
}

/** localStorageに位置を保存する */
function savePosition(pos: FloatingPosition): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pos))
  } catch {
    // quota error → ignore
  }
}

/** 画面端にスナップする */
function snapToEdge(pos: FloatingPosition, width: number, height: number): FloatingPosition {
  let { x, y } = pos

  if (x < SNAP_THRESHOLD) x = 16
  if (x + width > window.innerWidth - SNAP_THRESHOLD) x = window.innerWidth - width - 16
  if (y < SNAP_THRESHOLD) y = 16
  if (y + height > window.innerHeight - SNAP_THRESHOLD) y = window.innerHeight - height - 16

  return { x: Math.max(0, x), y: Math.max(0, y) }
}

export function useFloatingPosition() {
  const [position, setPosition] = useState<FloatingPosition>(loadPosition)
  const [isDragging, setIsDragging] = useState(false)

  const dragOffsetRef = useRef<FloatingPosition>({ x: 0, y: 0 })
  const startPosRef = useRef<FloatingPosition>({ x: 0, y: 0 })
  const hasMovedRef = useRef(false)
  const dragSizeRef = useRef<number>(64)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ドラッグ終了時にlocalStorageに保存（デバウンス）
  const debouncedSave = useCallback((pos: FloatingPosition): void => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      savePosition(pos)
      saveTimerRef.current = null
    }, 300)
  }, [])

  // 直前のインタラクションがドラッグだったか（クリック判定用）
  const wasDrag = useCallback((): boolean => hasMovedRef.current, [])

  // document レベルのリスナー（ドラッグ中のみ登録）
  const docMoveHandlerRef = useRef<((e: PointerEvent) => void) | null>(null)
  const docUpHandlerRef = useRef<((e: PointerEvent) => void) | null>(null)

  // ドラッグハンドル用の onPointerDown
  const handleDragStart = useCallback((e: React.PointerEvent<HTMLElement>): void => {
    // 子要素のボタン等ではドラッグを開始しない
    if ((e.target as HTMLElement).closest('button, a, input, textarea, select')) return

    e.preventDefault()

    // 既存のdocument リスナーがあれば先に除去（2回連続ドラッグ時に漏れを防ぐ）
    if (docMoveHandlerRef.current) {
      document.removeEventListener('pointermove', docMoveHandlerRef.current)
    }
    if (docUpHandlerRef.current) {
      document.removeEventListener('pointerup', docUpHandlerRef.current)
    }

    const rect = e.currentTarget.getBoundingClientRect()
    dragSizeRef.current = rect.width
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
    startPosRef.current = { x: e.clientX, y: e.clientY }
    hasMovedRef.current = false

    const handleMove = (ev: PointerEvent): void => {
      const dx = ev.clientX - startPosRef.current.x
      const dy = ev.clientY - startPosRef.current.y

      if (!hasMovedRef.current && Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) {
        hasMovedRef.current = true
        setIsDragging(true)
      }

      if (!hasMovedRef.current) return

      const newPos: FloatingPosition = {
        x: ev.clientX - dragOffsetRef.current.x,
        y: ev.clientY - dragOffsetRef.current.y,
      }

      const size = dragSizeRef.current
      const clamped: FloatingPosition = {
        x: Math.max(0, Math.min(newPos.x, window.innerWidth - size)),
        y: Math.max(0, Math.min(newPos.y, window.innerHeight - size)),
      }
      setPosition(clamped)
    }

    const handleUp = (): void => {
      document.removeEventListener('pointermove', handleMove)
      document.removeEventListener('pointerup', handleUp)
      docMoveHandlerRef.current = null
      docUpHandlerRef.current = null

      if (hasMovedRef.current) {
        setIsDragging(false)
        const size = dragSizeRef.current
        setPosition((prev) => {
          const snapped = snapToEdge(prev, size, size)
          debouncedSave(snapped)
          return snapped
        })
      }
    }

    document.addEventListener('pointermove', handleMove)
    document.addEventListener('pointerup', handleUp)
    docMoveHandlerRef.current = handleMove
    docUpHandlerRef.current = handleUp
  }, [debouncedSave])

  // 位置リセット
  const resetPosition = useCallback((): void => {
    const pos = getDefaultPosition()
    setPosition(pos)
    savePosition(pos)
  }, [])

  const constrainToViewport = useCallback((width: number, height: number): void => {
    if (width <= 0 || height <= 0) return
    setPosition((prev) => {
      const clamped = clampToViewport(prev, width, height)
      if (clamped.x !== prev.x || clamped.y !== prev.y) savePosition(clamped)
      return clamped
    })
  }, [])

  // ウィンドウリサイズ時に画面内に収める
  useEffect(() => {
    const handleResize = (): void => {
      const size = dragSizeRef.current
      setPosition((prev) => clampToViewport(prev, size, size))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // クリーンアップ
  useEffect(() => {
    return (): void => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      if (docMoveHandlerRef.current) document.removeEventListener('pointermove', docMoveHandlerRef.current)
      if (docUpHandlerRef.current) document.removeEventListener('pointerup', docUpHandlerRef.current)
    }
  }, [])

  return {
    position,
    isDragging,
    wasDrag,
    constrainToViewport,
    dragHandleProps: {
      onPointerDown: handleDragStart,
    },
    resetPosition,
  } as const
}
