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

  function shouldRegisterServiceWorker() {
    if (!("serviceWorker" in navigator)) return false;
    // Em desenvolvimento, o SW cacheia chunks em /_next/static e quebra a hidratação.
    var env = document.documentElement && document.documentElement.getAttribute("data-app-env");
    return env === "production";
  }

  function registerServiceWorker() {
    if (!shouldRegisterServiceWorker()) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(function () {});
  }

  if (document.readyState === "complete") {
    registerServiceWorker();
  } else {
    window.addEventListener("load", registerServiceWorker, { once: true });
  }
})();
`;