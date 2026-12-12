// Service worker tối thiểu để cài web như ứng dụng. Không cache dữ liệu (luôn lấy mới từ máy chủ).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
