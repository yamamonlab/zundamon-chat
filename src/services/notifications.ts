/**
 * ずんだもん通知サービス
 * Notification API ベースのブラウザ通知と定期挨拶を管理する
 */

/** ずんだもんのアイコンパス */
const ZUNDAMON_ICON = '/images/zundamon/mouth_close.png' as const;

/** 定期挨拶メッセージリスト */
const GREETING_MESSAGES: readonly string[] = [
  'おはようなのだ！今日も元気に頑張るのだ！',
  'ずんだ餅食べたか？脳に糖分は大事なのだ',
  '休憩も大事なのだ。手止めてストレッチするのだ！',
  'おい、集中しとるか？俺が見守っとるからの',
  'そろそろ休憩なのだ。ずんだ餅でも食べるのだ',
  '夜も遅いのだ。寝るのも仕事のうちなのだ',
] as const;

/** 定期挨拶の間隔（ミリ秒）: 30分 */
const GREETING_INTERVAL_MS = 30 * 60 * 1000;

/**
 * 通知権限をリクエストする
 * 既に granted なら即座に返し、denied なら何もしない
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationSupported()) {
    return 'denied';
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  if (Notification.permission === 'denied') {
    return 'denied';
  }

  return Notification.requestPermission();
}

/**
 * 通知がサポートされているかを確認する
 */
export function isNotificationSupported(): boolean {
  return 'Notification' in window;
}

/**
 * 通知権限が付与されているかを確認する
 */
export function isNotificationGranted(): boolean {
  if (!isNotificationSupported()) {
    return false;
  }

  return Notification.permission === 'granted';
}

/**
 * ずんだもん通知を表示する
 * 権限が granted でなければ何もしない
 * 通知クリック時はアプリにフォーカスを移す
 */
export function showZundamonNotification(title: string, body: string): void {
  if (!isNotificationGranted()) {
    return;
  }

  const notification = new Notification(title, {
    body,
    icon: ZUNDAMON_ICON,
    badge: ZUNDAMON_ICON,
  });

  notification.addEventListener('click', () => {
    window.focus();
    notification.close();
  });

  if (import.meta.env.DEV) {
    console.debug('[Notification] 表示:', title, body);
  }
}

/**
 * 定期挨拶スケジュールを開始する
 * 30分ごとにランダムなメッセージを onGreeting コールバックに渡す
 * 通知そのものは出さず、コールバック呼び出しのみ行う
 *
 * @param onGreeting - メッセージを受け取るコールバック
 * @returns タイマーID（stopPeriodicGreetings で使用）
 */
export function startPeriodicGreetings(
  onGreeting: (message: string) => void,
): number {
  const sendGreeting = (): void => {
    const index = Math.floor(Math.random() * GREETING_MESSAGES.length);
    const message = GREETING_MESSAGES[index];

    if (import.meta.env.DEV) {
      console.debug('[Greeting] 定期挨拶:', message);
    }

    onGreeting(message);
  };

  const timerId = window.setInterval(sendGreeting, GREETING_INTERVAL_MS);

  if (import.meta.env.DEV) {
    console.debug(
      '[Greeting] 定期挨拶スケジュール開始 (間隔: 30分, ID:',
      timerId,
      ')',
    );
  }

  return timerId;
}

/**
 * 定期挨拶スケジュールを停止する
 *
 * @param timerId - startPeriodicGreetings が返したタイマーID
 */
export function stopPeriodicGreetings(timerId: number): void {
  window.clearInterval(timerId);

  if (import.meta.env.DEV) {
    console.debug('[Greeting] 定期挨拶スケジュール停止 (ID:', timerId, ')');
  }
}
