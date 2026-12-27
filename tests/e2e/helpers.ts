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
		// Disable stray motes so live flight cannot change the scripted aura between steps.
		for (const rt of world.realms) {
			for (const m of rt.motes) {
				m.active = false;
				m.respawnAt = Infinity;
			}
		}
		const node = world.realms[0].nodes[0].def;
		world.player.aura = "Aqua";
		world.placeAt(node.x, node.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[0].nodes[0].active === true,
		undefined,
		{ timeout: 8000 }
	);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const node = world.realms[0].nodes[1].def;
		world.player.aura = "Pyra";
		world.placeAt(node.x - 80, node.y);
		// Fire Wildfire through the real collection/reaction rules so the reaction seal wakes.
		world.onCollect("Flora", world.player.x, world.player.y);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[0].nodes.every((n: {active: boolean}) => n.active),
		undefined,
		{ timeout: 8000 }
	);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const rd = world.realms[0];
		const heart = rd.def.heart;
		world.player.aura = "Aqua";
		world.placeAt(heart.x - 100, heart.y);
		// Start restoration directly and shorten the bloom so slow CI runners reach the end.
		world.handleHeart(rd, 0, heart.x, heart.y);
		if (world.restoring) world.restoring.duration = 0.5;
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.restoring !== null,
		undefined,
		{ timeout: 5000 }
	);
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[0].restored === true,
		undefined,
		{ timeout: 15_000 }
	);
	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		world.placeAt(world.worldWidth - 110, 500);
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.finished === true,
		undefined,
		{ timeout: 8000 }
	);
}
