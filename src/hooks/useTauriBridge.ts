import { useCallback } from 'react'

/**
 * Tauri デスクトップ環境と Web 環境のブリッジフック
 *
 * Tauri v2 の API を条件付きインポートで使用し、Web 版でも動作するように設計
 */
export interface TauriBridge {
  /** Tauri デスクトップ環境かどうか */
  isTauri: boolean

  // Window control
  /** ウィンドウを表示 */
  showWindow: () => Promise<void>
  /** ウィンドウを隠す */
  hideWindow: () => Promise<void>
  /** 常に最前面に表示をトグル */
  toggleAlwaysOnTop: () => Promise<void>

  // Auto-start
  /** 自動起動を有効化 */
  enableAutoStart: () => Promise<void>
  /** 自動起動を無効化 */
  disableAutoStart: () => Promise<void>
  /** 自動起動が有効かどうかを確認 */
  isAutoStartEnabled: () => Promise<boolean>

  // Events from Rust (global shortcuts)
  /** グローバルショートカットのイベントリスナーを登録、クリーンアップ関数を返す */
  onShortcutAction: (callback: (action: 'mic' | 'realtime') => void) => () => void

  // Drag
  /** ドラッグリージョン用の props（data-tauri-drag-region 属性） */
  dragRegionProps: { 'data-tauri-drag-region': boolean }

  // Notifications
  /** デスクトップ通知を送信（Tauri 環境では Tauri の通知 API を使用） */
  sendNotification: (title: string, body: string) => Promise<void>

  // Local services
  /** Tauri環境でWhisperバックエンドを起動 */
  startWhisperBackend: () => Promise<string>
}

/**
 * Tauri 内部構造の型定義
 * Tauri v2 で `window.__TAURI_INTERNALS__` に存在する構造
 */
interface TauriInternals {
  convertFileSrc: (filePath: string) => string
  coreMetadata: Record<string, unknown>
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals
  }
}

/**
 * Tauri デスクトップ環境を検出
 */
function detectTauri(): boolean {
  if (typeof window === 'undefined') return false
  return '__TAURI_INTERNALS__' in window
}

/**
 * 型ガード: Tauri のショートカットアクションを検証
 */
function isValidShortcutAction(value: unknown): value is 'mic' | 'realtime' {
  return value === 'mic' || value === 'realtime'
}

/**
 * Tauri ブリッジフック
 *
 * Web 環境では Tauri API を使用せず、noop 関数を返す
 * デスクトップ環境では Tauri API を動的インポートで使用
 */
export function useTauriBridge(): TauriBridge {
  const isTauri = detectTauri()

  // Window control functions
  const showWindow = useCallback(async (): Promise<void> => {
    if (!isTauri) return

    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const window = getCurrentWindow()
      await window.show()
      await window.unminimize()
      await window.setFocus()
    } catch (error) {
      // Silent fallback for web environment
      if (error instanceof Error && !error.message.includes('not available')) {
        console.warn('Failed to show window:', error)
      }
    }
  }, [isTauri])

  const hideWindow = useCallback(async (): Promise<void> => {
    if (!isTauri) return

    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const window = getCurrentWindow()
      await window.hide()
    } catch (error) {
      if (error instanceof Error && !error.message.includes('not available')) {
        console.warn('Failed to hide window:', error)
      }
    }
  }, [isTauri])

  const toggleAlwaysOnTop = useCallback(async (): Promise<void> => {
    if (!isTauri) return

    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const window = getCurrentWindow()
      const current = await window.isAlwaysOnTop()
      await window.setAlwaysOnTop(!current)
    } catch (error) {
      if (error instanceof Error && !error.message.includes('not available')) {
        console.warn('Failed to toggle always-on-top:', error)
      }
    }
  }, [isTauri])

  // Auto-start functions
  const enableAutoStart = useCallback(async (): Promise<void> => {
    if (!isTauri) return

    try {
      const { enable } = await import('@tauri-apps/plugin-autostart')
      await enable()
    } catch (error) {
      if (error instanceof Error && !error.message.includes('not available')) {
        console.warn('Failed to enable autostart:', error)
      }
    }
  }, [isTauri])

  const disableAutoStart = useCallback(async (): Promise<void> => {
    if (!isTauri) return

    try {
      const { disable } = await import('@tauri-apps/plugin-autostart')
      await disable()
    } catch (error) {
      if (error instanceof Error && !error.message.includes('not available')) {
        console.warn('Failed to disable autostart:', error)
      }
    }
  }, [isTauri])

  const isAutoStartEnabled = useCallback(async (): Promise<boolean> => {
    if (!isTauri) return false

    try {
      const { isEnabled } = await import('@tauri-apps/plugin-autostart')
      return await isEnabled()
    } catch (error) {
      if (error instanceof Error && !error.message.includes('not available')) {
        console.warn('Failed to check autostart status:', error)
      }
      return false
    }
  }, [isTauri])

  // Shortcut event listener
  const onShortcutAction = useCallback(
    (callback: (action: 'mic' | 'realtime') => void): (() => void) => {
      if (!isTauri) {
        // Web 環境では noop クリーンアップ関数を返す
        return () => {}
      }

      let unlisten: (() => void) | null = null

      // 非同期でリスナーを設定
      ;(async (): Promise<void> => {
        try {
          const { listen } = await import('@tauri-apps/api/event')
          unlisten = await listen<unknown>('global-shortcut', (event) => {
            if (isValidShortcutAction(event.payload)) {
              callback(event.payload)
            } else {
              console.warn('Invalid shortcut action:', event.payload)
            }
          })
        } catch (error) {
          if (error instanceof Error && !error.message.includes('not available')) {
            console.warn('Failed to listen for global-shortcut:', error)
          }
        }
      })()

      // クリーンアップ関数を返す
      return () => {
        unlisten?.()
      }
    },
    [isTauri]
  )

  // Notification function
  const sendNotification = useCallback(
    async (title: string, body: string): Promise<void> => {
      if (isTauri) {
        try {
          // Tauri v2 では通知プラグインを使用
          // プラグインが利用可能な場合のみ使用
          const { sendNotification: tauriSendNotification } = await import(
            '@tauri-apps/plugin-notification'
          )
          await tauriSendNotification({ title, body })
        } catch (error) {
          // プラグインが利用できない場合は Web Notification API にフォールバック
          if (error instanceof Error && !error.message.includes('not available')) {
            console.warn('Tauri notification failed, falling back to web notification:', error)
          }
          // Web Notification API フォールバック
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(title, { body })
          }
        }
      } else {
        // Web 環境では Web Notification API を使用
        if ('Notification' in window) {
          if (Notification.permission === 'granted') {
            new Notification(title, { body })
          } else if (Notification.permission !== 'denied') {
            const permission = await Notification.requestPermission()
            if (permission === 'granted') {
              new Notification(title, { body })
            }
          }
        }
      }
    },
    [isTauri]
  )

  const startWhisperBackend = useCallback(async (): Promise<string> => {
    if (!isTauri) {
      return 'ブラウザ版ではWhisperを直接起動できません。'
    }

    try {
      const { invoke } = await import('@tauri-apps/api/core')
      return await invoke<string>('start_whisper_backend')
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.warn('Failed to start Whisper backend:', error)
      throw new Error(message)
    }
  }, [isTauri])

  return {
    isTauri,
    showWindow,
    hideWindow,
    toggleAlwaysOnTop,
    enableAutoStart,
    disableAutoStart,
    isAutoStartEnabled,
    onShortcutAction,
    dragRegionProps: { 'data-tauri-drag-region': true },
    sendNotification,
    startWhisperBackend,
  }
}
