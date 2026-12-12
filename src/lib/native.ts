export interface NativeNotificationPayload {
  title: string;
  body: string;
}

export interface IncomingAndroidNotification {
  packageName: string;
  title: string;
  text: string;
  timestamp?: number;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
    __DAELYCAMPUS_ON_NOTIF__?: (payload: IncomingAndroidNotification) => void;
  }
}

export function isTauri(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

export function triggerHaptic(durationMs = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Abaikan jika browser/perangkat tidak mendukung getaran
  }
}

export async function sendNativeNotification(payload: NativeNotificationPayload): Promise<boolean> {
  if (isTauri()) {
    try {
      const notif = await import('@tauri-apps/plugin-notification');
      let granted = await notif.isPermissionGranted();
      if (!granted) {
        const perm = await notif.requestPermission();
        granted = perm === 'granted';
      }
      if (granted) {
        notif.sendNotification({ title: payload.title, body: payload.body });
        return true;
      }
    } catch {
      // Fallback ke Web Notification jika plugin belum siap
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (Notification.permission === 'granted') {
        new Notification(payload.title, { body: payload.body });
        return true;
      }
      if (Notification.permission !== 'denied') {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          new Notification(payload.title, { body: payload.body });
          return true;
        }
      }
    } catch {
      return false;
    }
  }

  return false;
}

let activeWakeLock: WakeLockSentinel | null = null;

export async function requestWakeLock(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && navigator.wakeLock) {
      activeWakeLock = await navigator.wakeLock.request('screen');
      return true;
    }
  } catch {
    // Fallback aman jika tidak didukung atau halaman tidak aktif
  }
  return false;
}

export async function releaseWakeLock(): Promise<void> {
  try {
    if (activeWakeLock) {
      await activeWakeLock.release();
      activeWakeLock = null;
    }
  } catch {
    activeWakeLock = null;
  }
}

export function registerAndroidNotificationBridge(
  handler: (payload: IncomingAndroidNotification) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;

  window.__DAELYCAMPUS_ON_NOTIF__ = handler;

  const eventListener = (event: Event) => {
    const custom = event as CustomEvent<IncomingAndroidNotification>;
    if (custom.detail && (custom.detail.text || custom.detail.title)) {
      handler(custom.detail);
    }
  };
  window.addEventListener('daelycampus:android-notification', eventListener);

  return () => {
    delete window.__DAELYCAMPUS_ON_NOTIF__;
    window.removeEventListener('daelycampus:android-notification', eventListener);
  };
}
