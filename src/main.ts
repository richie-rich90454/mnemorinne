import {App} from "./client/app";
import {GameUI} from "./client/ui";

async function boot(): Promise<void>{
	try{
		const ui = new GameUI();
		const app = new App(ui);
		// Debug / automation handle (also handy for bug reports from the console).
		(window as unknown as {__mnemorinne?: {app: App; ui: GameUI}}).__mnemorinne = {app, ui};
		// Installable offline PWA on the static web build. Desktop/mobile Wails shells and dev mode
		// do not register the worker; server-mode API calls are excluded from its fetch handling.
		if (import.meta.env.PROD && "serviceWorker" in navigator){
			const webOrigin = location.protocol === "https:" || ((location.hostname === "localhost" || location.hostname === "127.0.0.1") && location.protocol === "http:");
			if (webOrigin && !navigator.userAgent.toLowerCase().includes("wails.io")){
				const scope = new URL("./", document.baseURI).pathname;
				void navigator.serviceWorker.register(new URL("sw.js", document.baseURI).href, {scope}).catch(() => undefined);
			}
		}
		await app.init();
	} catch (err){
		console.error("Mnemorinne failed to start", err);
		document.getElementById("boot-screen")?.classList.add("is-done");
		document.getElementById("boot-error")?.classList.remove("is-hidden");
	}
}

void boot();
