import { useState, useCallback, useRef, useEffect } from 'react'

/** usePiPWindow の戻り値 */
export interface UsePiPWindowReturn {
  /** PiPウィンドウ内のReact描画先コンテナ。createPortal(children, pipContainer) で使う */
  pipContainer: HTMLElement | null
  /** PiPウィンドウが開いているか */
  isPipOpen: boolean
  /** PiPウィンドウを開く。非対応ブラウザではエラーを投げる */
  open: () => Promise<void>
  /** PiPウィンドウを閉じる */
  close: () => void
  /** Document PiP API に対応しているか */
  isSupported: boolean
}

/** PiPウィンドウのデフォルトサイズ */
const DEFAULT_PIP_WIDTH = 320
const DEFAULT_PIP_HEIGHT = 480

/** PiP ウィンドウ内のルートコンテナID */
const PIP_ROOT_ID = 'pip-root'

/**
 * Document Picture-in-Picture ウィンドウのライフサイクルを管理するフック。
 *
 * PiPウィンドウ内に container 要素のみを作成し、React の createPortal 先として使う。
 * CSS はメインドキュメントの stylesheets をコピーして注入する。
 * セッション単位で動作し、localStorage には状態を保存しない。
 */
export function usePiPWindow(): UsePiPWindowReturn {
  const isSupported = 'documentPictureInPicture' in window

  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null)
  const [isPipOpen, setIsPipOpen] = useState(false)

  // PiPウィンドウ参照 — ステート更新ループ回避のため useRef で保持
  const pipWindowRef = useRef<Window | null>(null)

  // ページ非表示時のハンドラ参照（クリーンアップ用）
  const pageHideHandlerRef = useRef<((ev: PageTransitionEvent) => void) | null>(null)

  // open() 呼び出し中フラグ（連打防止）
  const openingRef = useRef(false)

  /** メインドキュメントのスタイルをPiPウィンドウにコピー */
  const copyStylesToPipWindow = useCallback((targetWindow: Window): void => {
    const styleElements = document.querySelectorAll<HTMLStyleElement | HTMLLinkElement>(
      'style, link[rel="stylesheet"]',
    )

    styleElements.forEach((el) => {
      const cloned = el.cloneNode(true) as HTMLStyleElement | HTMLLinkElement
      // Vite HMR 用属性は除去（PiPウィンドウでは不要）
      if (cloned instanceof HTMLStyleElement) {
        cloned.removeAttribute('data-vite-dev-id')
        cloned.removeAttribute('data-vite-module')
      }
      targetWindow.document.head.appendChild(cloned)
    })
  }, [])

  /** PiPウィンドウのクリーンアップ */
  const cleanupPipWindow = useCallback((): void => {
    // pagehide リスナーを除去
    const pipWin = pipWindowRef.current
    if (pipWin && pageHideHandlerRef.current) {
      pipWin.removeEventListener('pagehide', pageHideHandlerRef.current)
    }
    pageHideHandlerRef.current = null

    pipWindowRef.current = null
    setPipContainer(null)
    setIsPipOpen(false)
  }, [])

  /** PiPウィンドウを開く */
  const open = useCallback(async (): Promise<void> => {
    if (!isSupported) {
      throw new Error('Document Picture-in-Picture API is not supported in this browser.')
    }

    // 既に開いている場合、または開き途中の場合は何もしない
    if (pipWindowRef.current || openingRef.current) {
      if (import.meta.env.DEV) {
        console.debug('[usePiPWindow] PiP window is already open or opening. Skipping.')
      }
      return
    }

    const pipApi = window.documentPictureInPicture
    if (!pipApi) {
      throw new Error('documentPictureInPicture is not available on window.')
    }

    openingRef.current = true
    try {
      const pipWin = await pipApi.requestWindow({
        width: DEFAULT_PIP_WIDTH,
        height: DEFAULT_PIP_HEIGHT,
      })

      pipWindowRef.current = pipWin

      // PiPウィンドウに base タグを注入（画像等の相対パス解決用）
      const base = pipWin.document.createElement('base')
      base.href = window.location.origin
      pipWin.document.head.insertBefore(base, pipWin.document.head.firstChild)

      // PiPウィンドウの body リセット（デフォルト margin: 8px を除去）
      const resetStyle = pipWin.document.createElement('style')
      resetStyle.textContent = 'html, body { margin: 0; padding: 0; overflow: hidden; width: 100%; height: 100%; }'
      pipWin.document.head.appendChild(resetStyle)

      // メインドキュメントのスタイルをコピー
      copyStylesToPipWindow(pipWin)

      // PiPウィンドウ内に React 描画先コンテナを作成
      const container = pipWin.document.createElement('div')
      container.id = PIP_ROOT_ID
      pipWin.document.body.appendChild(container)
      setPipContainer(container)
      setIsPipOpen(true)

      if (import.meta.env.DEV) {
        console.debug('[usePiPWindow] PiP window opened.')
      }

      // pagehide でPiPウィンドウが閉じられたことを検知
      const handlePageHide = (): void => {
        if (import.meta.env.DEV) {
          console.debug('[usePiPWindow] PiP window closed via pagehide.')
        }
        cleanupPipWindow()
      }
      pageHideHandlerRef.current = handlePageHide
      pipWin.addEventListener('pagehide', handlePageHide)

      if (import.meta.env.DEV) {
        console.debug('[usePiPWindow] ヘッドホン使用推奨: PiPモードではスピーカー出力がマイクにフィードバックする可能性があります')
      }
    } finally {
      openingRef.current = false
    }
  }, [isSupported, copyStylesToPipWindow, cleanupPipWindow])

  /** PiPウィンドウを閉じる */
  const close = useCallback((): void => {
    const pipWin = pipWindowRef.current
    if (pipWin) {
      // pagehide リスナーを先に除去（close 後の pagehide 二重発火防止）
      if (pageHideHandlerRef.current) {
        pipWin.removeEventListener('pagehide', pageHideHandlerRef.current)
        pageHideHandlerRef.current = null
      }
      if (!pipWin.closed) {
        pipWin.close()
      }
    }
    cleanupPipWindow()

    if (import.meta.env.DEV) {
      console.debug('[usePiPWindow] PiP window closed.')
    }
  }, [cleanupPipWindow])

  // アンマウント時にPiPウィンドウが開いていれば閉じる
  useEffect(() => {
    return (): void => {
      const pipWin = pipWindowRef.current
      if (pipWin && !pipWin.closed) {
        if (pageHideHandlerRef.current) {
          pipWin.removeEventListener('pagehide', pageHideHandlerRef.current)
          pageHideHandlerRef.current = null
        }
        pipWin.close()
      }
      cleanupPipWindow()
    }
  }, [cleanupPipWindow])

  return {
    pipContainer,
    isPipOpen,
    open,
    close,
    isSupported,
  }
}
