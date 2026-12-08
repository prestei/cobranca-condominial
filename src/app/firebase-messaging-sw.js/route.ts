import { obterFirebaseWebPublicConfig, pushFirebaseHabilitadoNoServidor } from "@/lib/notificacoes/firebase-config";
import { PWA_ICON_192_PATH, PWA_ICON_512_PATH, PWA_MANIFEST_PATH } from "@/shared/lib/pwa/branding";

const PWA_SW_BODY = `
/* pwa-service-worker v4 */
const CACHE_NAME = "cobranca-pwa-v1";
const PRECACHE_URLS = ["${PWA_MANIFEST_PATH}", "${PWA_ICON_192_PATH}", "${PWA_ICON_512_PATH}"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && event.request.url.startsWith(self.location.origin)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
`;

export async function GET() {
  const firebaseEnabled = pushFirebaseHabilitadoNoServidor();

  if (!firebaseEnabled) {
    const script = `${PWA_SW_BODY}`;
    return new Response(script, {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  }

  const firebase = obterFirebaseWebPublicConfig()!;

  const script = `${PWA_SW_BODY}
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");

firebase.initializeApp(${JSON.stringify(firebase)});
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const titulo = payload.notification?.title || payload.data?.title || "Notificação";
  const corpo = payload.notification?.body || payload.data?.body || "";
  const url = payload.data?.url || payload.fcmOptions?.link || "/notificacoes";
  self.registration.showNotification(titulo, {
    body: corpo,
    icon: "${PWA_ICON_192_PATH}",
    data: { url },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification?.data?.url || "/notificacoes";
  event.waitUntil(
  clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      if ("focus" in client) {
        client.focus();
        if ("navigate" in client && typeof client.navigate === "function") {
          return client.navigate(url);
        }
      }
    }
    if (clients.openWindow) return clients.openWindow(url);
  }),
  );
});
`;

  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
