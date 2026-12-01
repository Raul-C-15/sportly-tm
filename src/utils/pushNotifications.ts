import { isRunningStandalonePwa } from '../components/InstallPwaBanner';

export const SPORTLY_VAPID_PUBLIC_KEY =
  'BG4D7OORY5l5RBVFnwLQzFVVqCelEExoUqR7TNqK64uqvMgMXse0q_UEPvTAYt-0GTmGle6VJPLmLKsk-Ty67AA';

export type PushCapabilityState =
  | 'ready'
  | 'ios-needs-install'
  | 'denied'
  | 'unsupported';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getPushCapabilityState(): PushCapabilityState {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported';
  }

  const ua = navigator.userAgent || '';
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);

  if (isIos && !isRunningStandalonePwa()) {
    return 'ios-needs-install';
  }

  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return 'unsupported';
  }

  if (Notification.permission === 'denied') {
    return 'denied';
  }

  return 'ready';
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (getPushCapabilityState() !== 'ready') return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeBrowserToWebPush(): Promise<{
  endpoint: string;
  p256dh: string;
  auth: string;
}> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permisiunea pentru notificări nu a fost acordată.');
  }

  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const appServerKey = urlBase64ToUint8Array(SPORTLY_VAPID_PUBLIC_KEY);
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey.buffer as ArrayBuffer,
    });
  }

  const json = sub.toJSON();
  const endpoint = json.endpoint || sub.endpoint;
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';

  if (!endpoint || !p256dh || !auth) {
    throw new Error('Abonamentul Push generat de browser este incomplet.');
  }

  return { endpoint, p256dh, auth };
}

export async function unsubscribeBrowserFromWebPush(): Promise<string | null> {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return null;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    return endpoint;
  } catch {
    return null;
  }
}
