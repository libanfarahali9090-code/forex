// Holds the browser's install offer, which can arrive before React has drawn anything.
import { useSyncExternalStore } from 'react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let offer: InstallEvent | null = null;
let installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; changed(); });
window.addEventListener('appinstalled', () => { installed = true; offer = null; changed(); });

export const useInstalled = () => useSyncExternalStore(subscribe, () => installed);

/** Opens the browser's install window. False when this browser has no such window to open. */
export async function install() {
  if (!offer) return false;
  const current = offer;
  offer = null;
  await current.prompt();
  await current.userChoice;
  return true;
}

export function manualSteps() {
  const agent = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(agent)) return 'In Safari, tap the Share button, then "Add to Home Screen".';
  if (/Android/.test(agent)) return 'Open the browser menu (three dots), then tap "Install app" or "Add to Home screen".';
  return 'In Chrome or Edge, click the install icon at the right of the address bar, or open the menu and choose to install this site.';
}
