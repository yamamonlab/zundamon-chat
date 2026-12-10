/**
 * Service Worker 登録モジュール
 * vite-plugin-pwa は Vite 8 と非互換のため手動実装
 */

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  // 開発中はSWを登録しない（HMRと競合するため）
  if (import.meta.env.DEV) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js');

    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      if (newWorker === null) {
        return;
      }

      newWorker.addEventListener('statechange', () => {
        if (
          newWorker.state === 'activated' &&
          navigator.serviceWorker.controller !== null
        ) {
          console.debug('[SW] 新しいバージョンが利用可能です。リロードしてください。');
        }
      });
    });

    return registration;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.debug(`[SW] 登録失敗: ${message}`);
    return null;
  }
}
