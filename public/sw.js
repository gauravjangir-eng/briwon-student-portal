// Briwon Academy Portal service worker.
// Only here so phones offer "Install app". It caches nothing: every page and every piece of data
// always comes fresh from the server, so nobody ever sees an old timetable, fee or attendance.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
