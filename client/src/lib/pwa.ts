import { api } from "./api";

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Browser interni delle app social: non permettono l'installazione */
export const isInAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp|Pinterest/i.test(navigator.userAgent);
export const isAndroid = () => /android/i.test(navigator.userAgent);
export const isIOSSafari = () => isIOS() && /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);

export type InstallMode = "installed" | "native" | "ios-safari" | "ios-other" | "in-app" | "android-menu" | "desktop";
export function installMode(): InstallMode {
  if (isStandalone()) return "installed";
  if (isInAppBrowser()) return "in-app";
  if (canPromptInstall()) return "native";
  if (isIOS()) return isIOSSafari() ? "ios-safari" : "ios-other";
  if (isAndroid()) return "android-menu";
  return "desktop";
}

/** Popup rimandato per qualche giorno quando il cliente tocca "Più tardi" */
export const snoozed = (key: string) => Number(localStorage.getItem(key) || 0) > Date.now();
export const snooze = (key: string, days: number) => localStorage.setItem(key, String(Date.now() + days * 86_400_000));

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;

export const pushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// Evento di installazione Android/Chrome catturato il prima possibile
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as BIPEvent;
  listeners.forEach((l) => l());
});
window.addEventListener("appinstalled", () => { deferred = null; listeners.forEach((l) => l()); });

export const canPromptInstall = () => deferred !== null;
export const onInstallAvailable = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  listeners.forEach((l) => l());
  return outcome === "accepted";
}

export function registerSW() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("SW non registrato", e));
    });
  }
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub && Notification.permission === "granted") {
    // ri-sincronizza l'iscrizione col server (es. dopo un nuovo login)
    api("/api/push/subscribe", { body: sub.toJSON() }).catch(() => {});
    return "on";
  }
  return "off";
}

export async function enablePush(): Promise<PushState> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>("/api/push/public-key");
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  }
  await api("/api/push/subscribe", { body: sub.toJSON() });
  return "on";
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api("/api/push/unsubscribe", { body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
}
