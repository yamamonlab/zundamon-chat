/**
 * Document Picture-in-Picture API の型宣言
 * Chrome 116+ で利用可能
 * @see https://developer.chrome.com/docs/web-platform/document-picture-in-picture
 */

/** PiP ウィンドウ作成時のオプション */
interface PiPOptions {
  width?: number
  height?: number
}

/** Document Picture-in-Picture API のルートインターフェース */
interface DocumentPictureInPicture {
  /** PiP ウィンドウを開き、その Window オブジェクトを返す */
  requestWindow(options?: PiPOptions): Promise<Window>
  /** 現在開いているPiPウィンドウ。未開始時は null */
  readonly window: Window | null
  /** PiPウィンドウが開かれた時に発火 */
  onenter: ((this: DocumentPictureInPicture, ev: Event) => void) | null
  addEventListener(
    type: 'enter',
    listener: (this: DocumentPictureInPicture, ev: Event) => void,
    options?: boolean | AddEventListenerOptions,
  ): void
  removeEventListener(
    type: 'enter',
    listener: (this: DocumentPictureInPicture, ev: Event) => void,
    options?: boolean | EventListenerOptions,
  ): void
}

/** window オブジェクトの拡張 — documentPictureInPicture を生やす */
interface Window {
  documentPictureInPicture?: DocumentPictureInPicture
}
