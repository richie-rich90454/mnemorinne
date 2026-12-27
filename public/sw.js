/* Mnemorinne service worker: caches the static app shell for offline PWA use. */
const VERSION = "2.0.0";
const CACHE = `mnemorinne-shell-v${VERSION}`;
const CACHE_PREFIX = "mnemorinne-";
const scope = self.registration.scope;
const assetUrl = (path) => new URL(path, scope).href;

async function cacheAsset(cache, path) {
	try {
		const url = assetUrl(path);
		if (await cache.match(url)) return;
		const res = await fetch(url, { cache: "reload" });
		if (res && res.ok) await cache.put(url, res);
	} catch {
		/* one optional asset missing should never block install */
	}
}

async function cacheDocument(cache, path) {
	try {
		const url = assetUrl(path);
		const res = await fetch(url, { cache: "reload" });
		if (!res || !res.ok) return;
		const html = await res.clone().text();
		await cache.put(url, res);
		const refs = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
		for (const ref of refs) {
			if (ref.endsWith(".html") || ref === "./") continue;
			await cacheAsset(cache, ref);
			if (ref.endsWith(".css")) {
				const cssRes = await cache.match(assetUrl(ref));
				if (!cssRes) continue;
				const css = await cssRes.clone().text();
				const fonts = [...css.matchAll(/url\((\.\/[^)]+)\)/g)].map((m) => m[1]);
				for (const font of fonts) await cacheAsset(cache, font.replace(/["']/g, ""));
			}
		}
	} catch {
		/* offline shell stays usable with whatever was cached */
	}
}

self.addEventListener("install", (event) => {
	event.waitUntil((async () => {
		const cache = await caches.open(CACHE);
		await Promise.all([cacheDocument(cache, "./index.html"), cacheDocument(cache, "./rules.html")]);
		await Promise.all([
			"./site.webmanifest",
			"./favicon.svg",
			"./favicon-32.png",
			"./favicon-192.png",
			"./favicon-512.png",
			"./apple-touch-icon.png",
		].map((path) => cacheAsset(cache, path)));
		await self.skipWaiting();
	})());
});

self.addEventListener("activate", (event) => {
	event.waitUntil((async () => {
		const keys = await caches.keys();
		await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)));
		await self.clients.claim();
	})());
});

function skipRequest(url) {
	const scopePath = new URL(scope).pathname;
	let path = url.pathname;
	if (path.startsWith(scopePath)) path = "/" + path.slice(scopePath.length);
	return path === "/health" || path.startsWith("/api/") || path.startsWith("/wails/") || path.startsWith("/share/") || path.startsWith("/audio/");
}

self.addEventListener("fetch", (event) => {
	const req = event.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin || skipRequest(url)) return;
	event.respondWith((async () => {
		const cache = await caches.open(CACHE);
		if (req.mode === "navigate") {
			try {
				const fresh = await fetch(req);
				if (fresh && fresh.ok) event.waitUntil(cache.put(req, fresh.clone()).catch(() => undefined));
				return fresh;
			} catch {
				const cached = (await cache.match(req, { ignoreSearch: true }))
					|| (await cache.match(assetUrl("./index.html")))
					|| (await cache.match(assetUrl("./")));
				if (cached) return cached;
				return new Response("Offline", { status: 503, statusText: "Offline" });
			}
		}
		const cached = await cache.match(req, { ignoreSearch: true });
		if (cached) {
			event.waitUntil(fetch(req).then((fresh) => {
				if (fresh && fresh.ok) return cache.put(req, fresh.clone());
			}).catch(() => undefined));
			return cached;
		}
		try {
			const fresh = await fetch(req);
			if (fresh && fresh.ok && (url.pathname.includes("/assets/") || /\.(png|svg|ico|webmanifest|css|js|ttf|woff2)$/.test(url.pathname))) {
				event.waitUntil(cache.put(req, fresh.clone()).catch(() => undefined));
			}
			return fresh;
		} catch {
			return new Response("Offline", { status: 503, statusText: "Offline" });
		}
	})());
});
