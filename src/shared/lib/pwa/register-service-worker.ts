export const PWA_SERVICE_WORKER_URL = "/firebase-messaging-sw.js";

/** Ativa worker em espera para a aba atual passar a ser controlada pelo SW. */
async function activateWaitingServiceWorker(registration: ServiceWorkerRegistration) {
  if (registration.waiting) {
    registration.waiting.postMessage({ type: "SKIP_WAITING" });
  }

  await new Promise<void>((resolve) => {
    if (navigator.serviceWorker.controller) {
      resolve();
      return;
    }

    const onControllerChange = () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      resolve();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      resolve();
    }, 4_000);
  });
}

/** Registra o service worker na raiz (compartilhado com push Firebase). */
export async function registerPwaServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register(PWA_SERVICE_WORKER_URL, {
      scope: "/",
      updateViaCache: "none",
    });
    await registration.update();
    await navigator.serviceWorker.ready;
    await activateWaitingServiceWorker(registration);
    return registration;
  } catch {
    return null;
  }
}