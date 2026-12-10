declare module '@tauri-apps/plugin-autostart' {
  export function enable(): Promise<void>
  export function disable(): Promise<void>
  export function isEnabled(): Promise<boolean>
}

declare module '@tauri-apps/plugin-notification' {
  export function sendNotification(options: { title: string; body: string }): Promise<void>
}
