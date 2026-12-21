/* Reminders on phones and tablets: register the service worker, show notifications through it (Android, iPhone and iPad
   do not allow a page to create one itself), and subscribe this device to Web Push so reminders arrive with Planner closed. */
export const isAppleMobile = (nav = navigator) => /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const needsHomeScreen = () => isAppleMobile() && !isInstalled();

export function registerWorker() {
  return 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);
}
export async function showNotice(title, options) {
  const data = { url: 'planner.html' };
  const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (registration?.active) return registration.showNotification(title, { icon: '/assets/icons/icon-192.png', data, ...options });
  new Notification(title, options);
}
const keyBytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)), c => c.charCodeAt(0));
const sameKey = (buffer, bytes) => !buffer || String(new Uint8Array(buffer)) === String(bytes);

/* request(path, options) is Planner's authenticated API call. Resolves true when this device will receive pushes. */
export async function subscribeDevice(request) {
  const registration = await registerWorker();
  if (!registration?.pushManager) return false;
  const { publicKey } = await request('/api/planner/push/key');
  const applicationServerKey = keyBytes(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options?.applicationServerKey, applicationServerKey)) { await subscription.unsubscribe(); subscription = null; }
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await request('/api/planner/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: subscription.toJSON() }) });
  return true;
}
/* Signing out: stop this device receiving the previous account's reminders. */
export async function unsubscribeDevice() {
  const registration = await navigator.serviceWorker?.getRegistration();
  await (await registration?.pushManager?.getSubscription())?.unsubscribe();
}
