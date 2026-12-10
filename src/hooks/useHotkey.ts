import { useEffect, useRef } from 'react'

export interface HotkeyConfig {
  /** キーの組み合わせ (例: "ctrl+shift+z") */
  key: string
  /** コールバック */
  callback: () => void
  /** 有効/無効 (デフォルト: true) */
  enabled?: boolean
}

interface ParsedHotkey {
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  metaKey: boolean
  key: string
}

function parseHotkey(hotkey: string): ParsedHotkey {
  const parts = hotkey.toLowerCase().split('+')
  const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform)

  let ctrlKey = false
  let shiftKey = false
  let altKey = false
  let metaKey = false
  let key = ''

  for (const part of parts) {
    const trimmed = part.trim()
    if (trimmed === 'ctrl') {
      ctrlKey = true
    } else if (trimmed === 'shift') {
      shiftKey = true
    } else if (trimmed === 'alt') {
      altKey = true
    } else if (trimmed === 'meta') {
      metaKey = true
    } else if (trimmed === 'mod') {
      if (isMac) {
        metaKey = true
      } else {
        ctrlKey = true
      }
    } else {
      key = trimmed
    }
  }

  return { ctrlKey, shiftKey, altKey, metaKey, key }
}

function matchesEvent(event: KeyboardEvent, parsed: ParsedHotkey): boolean {
  return (
    event.ctrlKey === parsed.ctrlKey &&
    event.shiftKey === parsed.shiftKey &&
    event.altKey === parsed.altKey &&
    event.metaKey === parsed.metaKey &&
    event.key.toLowerCase() === parsed.key
  )
}

export function useHotkey(config: HotkeyConfig): void {
  const callbackRef = useRef(config.callback)
  // The listener stays mounted while the callback changes with app state.
  // eslint-disable-next-line react-hooks/refs -- keep the long-lived listener on the latest callback.
  callbackRef.current = config.callback

  const parsedRef = useRef<ParsedHotkey>(parseHotkey(config.key))

  useEffect(() => {
    parsedRef.current = parseHotkey(config.key)
  }, [config.key])

  useEffect(() => {
    if (config.enabled === false) return

    const parsed = parsedRef.current

    const handler = (event: KeyboardEvent): void => {
      if (matchesEvent(event, parsed)) {
        event.preventDefault()
        callbackRef.current()
      }
    }

    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [config.enabled])
}

export function useHotkeys(configs: HotkeyConfig[]): void {
  const callbacksRef = useRef(configs.map((c) => c.callback))
  // eslint-disable-next-line react-hooks/refs -- keep the long-lived listener on latest callbacks.
  callbacksRef.current = configs.map((c) => c.callback)

  const parsedRef = useRef<ParsedHotkey[]>(configs.map((c) => parseHotkey(c.key)))
  const enabledFlagsRef = useRef(configs.map((c) => c.enabled !== false))

  useEffect(() => {
    parsedRef.current = configs.map((c) => parseHotkey(c.key))
    enabledFlagsRef.current = configs.map((c) => c.enabled !== false)
  }, [configs])

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      const parsed = parsedRef.current
      const enabledFlags = enabledFlagsRef.current
      const callbacks = callbacksRef.current

      for (let i = 0; i < parsed.length; i++) {
        if (enabledFlags[i] && matchesEvent(event, parsed[i])) {
          event.preventDefault()
          callbacks[i]()
          break
        }
      }
    }

    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])
}
