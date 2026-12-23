/* Community notifications on phones, tablets and computers. Uses the same device subscription as Planner reminders
   (planner-push.js and sw.js), so the server can reach this device when Viora is closed. */
import { subscribeDevice, needsHomeScreen, showNotice } from './planner-push.js';

export function pushState() {
  // Checked first: iPhone and iPad Safari has no Notification at all until Viora is on the Home Screen.
  if (needsHomeScreen()) return 'install';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' ? 'on' : 'off';
}

export const PUSH_TEXT = {
  off: 'Get calls, messages, mentions and friend requests on this device, even when Viora is closed.',
  on: 'Notifications are on for this device.',
  install: 'On iPhone and iPad: tap Share, then “Add to Home Screen”. Open Viora from that icon, go to Community and turn on notifications.',
  denied: 'Notifications are blocked. Allow them for Viora in your device or browser settings, then reload.',
  unsupported: 'This browser does not support notifications.'
};

export function createCommunityPush({ api, token, send = (...args) => fetch(...args) }) {
  const request = async (path, options = {}) => {
    const response = await send(api + path, { ...options, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Notifications could not be set up.');
    return data;
  };
  /* The server decides what to push, so it needs the same switches this browser shows. */
  const savePrefs = prefs => request('/api/community/settings', { method: 'PATCH', body: JSON.stringify({ notifications: prefs }) });
  const saveMuted = muted => request('/api/community/settings', { method: 'PATCH', body: JSON.stringify({ muted }) });
  async function connect(prefs, muted) {
    if (!(await subscribeDevice(request))) return false;
    if (prefs && Object.keys(prefs).length) await savePrefs(prefs);
    if (muted?.length) await saveMuted(muted);
    return true;
  }
  /* Call from a tap or click: browsers only show the permission question then. */
  async function enable(prefs, muted) {
    if (pushState() === 'install') return 'install';
    if (pushState() === 'unsupported') return 'unsupported';
    if ((await Notification.requestPermission()) !== 'granted') return pushState();
    if (!(await connect(prefs, muted))) return 'unsupported';
    await showNotice('Viora Community', { body: PUSH_TEXT.on, tag: 'viora-community-on', data: { url: 'community.html' } }).catch(() => {});
    return 'on';
  }
  return { enable, connect, savePrefs, saveMuted };
}
