import { expect, type Page } from "@playwright/test";

export const SAVE_KEY = "mnemorinne.save.v3";

type DebugWindow = Window & { __mnemorinne?: { app: any; ui: any } };

export function trackPageErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on("pageerror", (err) => errors.push(err.message));
	return errors;
}

export async function waitForTitle(page: Page): Promise<void> {
	await expect(page.locator("#title-screen")).toBeVisible();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "title");
}

export async function startJourney(page: Page): Promise<void> {
	await page.locator("#btn-continue").click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
	await expect(page.locator("#hud")).toBeVisible();
}

export async function openPause(page: Page): Promise<void> {
	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-panel")).toContainText(/Paused|暂停/);
}

export interface SaveProgressSnapshot {
	started: boolean;
	world: {
		realms: Record<string, { nodes: boolean[]; restored: boolean }>;
		eggs: Record<string, boolean>;
	};
	discovered: { reactions: string[] };
	pages: string[];
	trailsUnlocked: string[];
	trail: string;
	player: { realm: string; x: number; y: number };
	settingsLanguage: string;
	flags: { tutorialSeen: boolean; endingSeen: boolean };
	trial: {
		name: string;
		localBests: Record<string, { score: number; at: number }>;
		localLeaderboard: Record<string, { name: string; score: number; at: number }[]>;
	};
}

export async function saveProgressSnapshot(page: Page): Promise<SaveProgressSnapshot> {
	return page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const s = app.save;
		return {
			started: s.started,
			world: JSON.parse(JSON.stringify(s.world)),
			discovered: JSON.parse(JSON.stringify(s.discovered)),
			pages: [...s.pages],
			trailsUnlocked: [...s.trailsUnlocked],
			trail: s.trail,
			player: {...s.player},
			settingsLanguage: s.settings.language,
			flags: {...s.flags},
			trial: JSON.parse(JSON.stringify(s.trial))
		};
	});
}

export async function readStoredSave(page: Page): Promise<SaveProgressSnapshot> {
	return page.evaluate((key) => {
		const raw = localStorage.getItem(key);
		if (!raw) throw new Error("no stored save");
		return JSON.parse(raw);
	}, SAVE_KEY);
}

/** Collects a Pyra mote and then an Aqua mote in Heartroot, triggering Steamburst. */
export async function triggerSteamburstInHub(page: Page): Promise<void> {
	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const hub = world.realms[0];
		const pyra = hub.motes.find((m: {element: string}) => m.element === "Pyra");
		const aqua = hub.motes.find((m: {element: string}) => m.element === "Aqua");
		// Leave only the two reaction motes live so live flight cannot pick up extra reactions.
		for (const rt of world.realms) {
			for (const m of rt.motes) {
				if (m !== pyra && m !== aqua) {
					m.active = false;
					m.respawnAt = Infinity;
				}
			}
		}
		world.placeAt(pyra.x, pyra.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.aura === "Pyra",
		undefined,
		{ timeout: 5000 }
	);
	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const aqua = world.realms[0].motes.find((m: {element: string}) => m.element === "Aqua");
		world.placeAt(aqua.x, aqua.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.save.discovered.reactions.includes("Steamburst"),
		undefined,
		{ timeout: 5000 }
	);
}

/** Fast-forwards the active Flow Trial simulation to the end and returns its score. */
export async function fastForwardTrial(page: Page): Promise<number> {
	return page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const sim = app.trialSession.sim;
		let tick = 0;
		while (!sim.done) {
			tick++;
			sim.step(tick % 96 < 44);
		}
		return sim.snapshot().score as number;
	});
}

/** Plays the Showcase corridor to completion via the debug handle, keeping real app event handling. */
export async function completeShowcase(page: Page): Promise<void> {
	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const aqua = world.realms[0].motes.find((m: {element: string}) => m.element === "Aqua");
		world.placeAt(aqua.x, aqua.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.aura === "Aqua",
		undefined,
		{ timeout: 5000 }
	);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const node = world.realms[0].nodes[0].def;
		world.placeAt(node.x, node.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[0].nodes[0].active === true,
		undefined,
		{ timeout: 5000 }
	);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const pyra = world.realms[0].motes.find((m: {element: string; x: number}) => m.element === "Pyra" && m.x > 2000 && m.x < 3000);
		world.placeAt(pyra.x, pyra.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.aura === "Pyra",
		undefined,
		{ timeout: 5000 }
	);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const flora = world.realms[0].motes.find((m: {element: string; x: number}) => m.element === "Flora" && m.x > 2400 && m.x < 3000);
		world.placeAt(flora.x, flora.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[0].nodes.every((n: {active: boolean}) => n.active),
		undefined,
		{ timeout: 5000 }
	);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const heart = world.realms[0].def.heart;
		world.placeAt(heart.x - 40, heart.y);
	});
	let weaveStarted = false;
	for (let attempt = 0; attempt < 3 && !weaveStarted; attempt++) {
		await page.keyboard.press("KeyE");
		try {
			await page.waitForFunction(
				() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.restoring !== null,
				undefined,
				{ timeout: 800 }
			);
			weaveStarted = true;
		} catch {
			// retry the weave if the frame edge was missed
		}
	}
	if (!weaveStarted) throw new Error("Showcase weave never started restoration");

	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[0].restored === true,
		undefined,
		{ timeout: 12_000 }
	);
	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		world.placeAt(world.worldWidth - 110, 500);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.finished === true,
		undefined,
		{ timeout: 5000 }
	);
}
