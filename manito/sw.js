// 마니또 쪽지함 서비스워커: 푸시 알림을 띄우고, 누르면 해당 화면으로 연다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// 안드로이드 크롬 '앱 설치'에 필요한 기본 요청 처리 (그대로 인터넷에서 받음)
self.addEventListener('fetch', () => {});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: '마니또 쪽지함', body: e.data ? e.data.text() : '' }; }
  const title = d.title || '마니또 쪽지함';
  const opts = {
    body: d.body || '새 소식이 있어요.',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || 'manito',
    renotify: true,
    data: { url: d.url || '' }
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(title, opts);
    try { if (self.navigator && 'setAppBadge' in self.navigator) await self.navigator.setAppBadge(); } catch (err) {}
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || '';
  const target = new URL('./' + hash, self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) {
        await c.focus();
        c.postMessage({ open: hash });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
