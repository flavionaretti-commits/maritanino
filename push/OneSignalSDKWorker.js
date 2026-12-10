// Worker separato dal service worker della PWA. Questo canale è dedicato alle sostituzioni.
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    try { if (typeof navigator.setAppBadge === "function") await navigator.setAppBadge(1); } catch (_) {}
    const clients = await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for (const client of clients) {
      if (new URL(client.url).pathname.startsWith("/maritanino/")) {
        client.postMessage({type:"maritanino-sub-update"});
      }
    }
  })());
});
// OneSignal è responsabile della notifica visibile richiesta da Web Push.
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
