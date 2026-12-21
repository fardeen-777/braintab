import { supabase } from './supabase';

// Public half of the VAPID key pair. The private half lives only in the Supabase function's secrets.
export const VAPID_PUBLIC_KEY = 'BCLEc1btte9Gc4iDgsHkqs8QLvHnWeRRUi0VBOzTQj1TGfB9rlsHvQMzr3uBSGLQyLJzPiZSVnzPjHfeZP12EE4';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const keyBytes = (b64: string) => {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function registration() {
  return navigator.serviceWorker.ready;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  return (await registration()).pushManager.getSubscription();
}

async function save(sub: PushSubscription, leadMin: number) {
  const j = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth, lead_min: leadMin,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka',
  }, { onConflict: 'endpoint' });
  if (error) throw new Error(error.message);
}

export async function enablePush(leadMin: number): Promise<void> {
  if (!pushSupported()) throw new Error('This browser does not support notifications');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in your phone or browser settings for this app.');
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) });
  await save(sub, leadMin);
}

export async function setLead(leadMin: number): Promise<void> {
  const sub = await currentSubscription();
  if (sub) await save(sub, leadMin);
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export async function leadOf(sub: PushSubscription): Promise<number | null> {
  const { data } = await supabase.from('push_subscriptions').select('lead_min').eq('endpoint', sub.endpoint).maybeSingle();
  return data ? (data.lead_min as number) : null;
}

export async function testNotification(): Promise<void> {
  const reg = await registration();
  await reg.showNotification('⏰ BrainTab test', { body: 'Reminders will look like this.', icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, tag: 'test' });
}
