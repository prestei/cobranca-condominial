export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Listener = () => void;

type PwaWindow = Window & {
  __deferredPwaPrompt?: BeforeInstallPromptEvent | null;
  __pwaInstallListenerRegistered?: boolean;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<Listener>();

function readWindowPrompt() {
  if (typeof window === "undefined") return null;
  const win = window as PwaWindow;
  return win.__deferredPwaPrompt ?? null;
}

function writePrompt(value: BeforeInstallPromptEvent | null) {
  deferredPrompt = value;
  if (typeof window !== "undefined") {
    (window as PwaWindow).__deferredPwaPrompt = value;
  }
  notifyListeners();
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

/** Sincroniza React com o prompt capturado no script do head. */
export function ensureInstallPromptListener() {
  if (typeof window === "undefined") return;
  const win = window as PwaWindow;
  if (win.__pwaInstallListenerRegistered) {
    const existing = readWindowPrompt();
    if (existing) deferredPrompt = existing;
    return;
  }
  win.__pwaInstallListenerRegistered = true;

  const existing = readWindowPrompt();
  if (existing) deferredPrompt = existing;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    writePrompt(event as BeforeInstallPromptEvent);
  });

  window.addEventListener("pwa-install-ready", () => {
    const prompt = readWindowPrompt();
    if (prompt) writePrompt(prompt);
  });

  window.addEventListener("appinstalled", () => {
    writePrompt(null);
  });

  window.addEventListener("pwa-install-cleared", () => {
    writePrompt(null);
  });
}

export function getDeferredInstallPrompt() {
  return deferredPrompt ?? readWindowPrompt();
}

export function clearDeferredInstallPrompt() {
  writePrompt(null);
}

export function subscribeInstallPrompt(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Aguarda o Chrome disparar beforeinstallprompt (ex.: após engajamento na página). */
export function waitForInstallPrompt(timeoutMs: number) {
  const existing = getDeferredInstallPrompt();
  if (existing) return Promise.resolve(existing);

  return new Promise<BeforeInstallPromptEvent | null>((resolve) => {
    const deadline = Date.now() + timeoutMs;

    const tryResolve = () => {
      const prompt = getDeferredInstallPrompt();
      if (prompt) {
        cleanup();
        resolve(prompt);
        return;
      }
      if (Date.now() >= deadline) {
        cleanup();
        resolve(null);
        return;
      }
      timer = window.setTimeout(tryResolve, 250);
    };

    let timer = 0;
    const onReady = () => tryResolve();

    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pwa-install-ready", onReady);
      unsubscribe();
    };

    const unsubscribe = subscribeInstallPrompt(onReady);
    window.addEventListener("pwa-install-ready", onReady);
    tryResolve();
  });
}