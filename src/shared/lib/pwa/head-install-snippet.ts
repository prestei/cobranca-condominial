/** Script inlined no `<head>` — captura o prompt e registra o SW antes do React. */
export const PWA_HEAD_INSTALL_SCRIPT = `
(function () {
  if (typeof window === "undefined") return;

  window.__deferredPwaPrompt = null;

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    window.__deferredPwaPrompt = event;
    window.dispatchEvent(new Event("pwa-install-ready"));
  });

  window.addEventListener("appinstalled", function () {
    window.__deferredPwaPrompt = null;
    window.dispatchEvent(new Event("pwa-install-cleared"));
  });

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/firebase-messaging-sw.js", { scope: "/", updateViaCache: "none" })
      .catch(function () {});
  }

  if (document.readyState === "complete") {
    registerServiceWorker();
  } else {
    window.addEventListener("load", registerServiceWorker, { once: true });
  }
})();
`;