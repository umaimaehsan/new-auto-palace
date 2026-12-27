import { notificationsApi } from '../api/services';

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const toBytes = (base64) => {
  const s = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

const save = (sub, lang) => {
  const { endpoint, keys } = sub.toJSON();
  return notificationsApi.subscribe({ endpoint, keys, lang });
};

/** Call only from a click: this is the one place the browser permission is requested. */
export async function enablePush(publicKey, lang) {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) }));
  await save(sub, lang);
  return true;
}

/** Keeps the stored language current. Never asks for permission. */
export async function syncPushLanguage(lang) {
  const sub = await currentSubscription();
  if (sub) await save(sub, lang);
}

/** Turning off and logging out. The browser side is dropped even if the server cannot be reached. */
export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  try {
    await notificationsApi.unsubscribe(sub.endpoint);
  } catch {
    /* the server removes it when the push service reports it gone */
  }
  await sub.unsubscribe();
}
