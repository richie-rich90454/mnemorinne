import {App} from "./client/app";
import {GameUI} from "./client/ui";

async function boot(): Promise<void>{
	try{
		const ui = new GameUI();
		const app = new App(ui);
		// Debug / automation handle (also handy for bug reports from the console).
		(window as unknown as {__lostRealms?: {app: App; ui: GameUI}}).__lostRealms = {app, ui};
		await app.init();
	} catch (err){
		console.error("Lost Realms failed to start", err);
		document.getElementById("boot-screen")?.classList.add("is-done");
		document.getElementById("boot-error")?.classList.remove("is-hidden");
	}
}

void boot();
