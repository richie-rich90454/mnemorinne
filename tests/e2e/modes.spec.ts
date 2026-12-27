import { expect, test, type Page } from "@playwright/test";
import { startJourney, trackPageErrors, waitForTitle } from "./helpers";

type DebugWindow = Window & { __mnemorinne?: { app: any; ui: any } };

async function enterArcade(page: Page, button: "#btn-classic" | "#btn-rush" | "#btn-endless"): Promise<void> {
	await page.locator(button).click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "arcade");
	await expect(page.locator("#hud")).toBeVisible();
}

/** Places the collector on a live mote after seeding the carried aura, so the next tick fires a reaction. */
async function collectForReaction(page: Page, aura: string, element: string): Promise<void> {
	await page.evaluate(({ aura, element }) => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const mote = world.realms.flatMap((rt: any) => rt.motes)
			.find((m: any) => m.active && m.element === element);
		if (!mote) throw new Error(`No active ${element} mote`);
		world.player.aura = aura;
		world.placeAt(mote.x, mote.y);
	}, { aura, element });
}

test("Endless mode loops the arena forever and pauses back to the title", async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackPageErrors(page);
	await page.goto("/");
	await waitForTitle(page);

	await expect(page.locator("#btn-classic")).toBeVisible();
	await expect(page.locator("#btn-rush")).toBeVisible();
	await expect(page.locator("#btn-endless")).toBeVisible();

	await enterArcade(page, "#btn-endless");
	await expect(page.locator("#hud-realm-name")).toHaveText("Endless");
	await expect(page.locator("#hud-objective")).toContainText("No finishing line");

	await collectForReaction(page, "Pyra", "Aqua");
	await page.waitForFunction(() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.flow >= 10);

	const startX = await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const start = world.arcadeStartX as number;
		world.placeAt(world.worldWidth - 170, 520);
		return start;
	});
	await page.waitForFunction(
		(start) => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.x < start + 300,
		startX,
		{ timeout: 8000 }
	);
	await expect(page.locator("body")).toHaveAttribute("data-mode", "arcade");
	await expect(page.locator("#arcade-complete")).toHaveClass(/is-hidden/);
	await expect(page.locator("#realm-complete")).toHaveClass(/is-hidden/);

	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-panel")).toContainText("Paused");
	await page.locator('[data-action="pause-title"]').click();
	await waitForTitle(page);
	expect(errors).toEqual([]);
});

test("Classic mode stops at its target score and advances to the next level", async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackPageErrors(page);
	await page.goto("/");
	await waitForTitle(page);

	await enterArcade(page, "#btn-classic");
	await expect(page.locator("#hud-realm-name")).toHaveText("Classic · Level 1/4");
	await expect(page.locator("#hud-objective")).toContainText("Reach 1000 points");

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const mote = world.realms.flatMap((rt: any) => rt.motes).find((m: any) => m.active);
		world.player.aura = null;
		world.player.flow = 990;
		world.placeAt(mote.x, mote.y);
	});
	await expect(page.locator("#arcade-complete")).toBeVisible();
	await expect(page.locator("#arcade-title")).toHaveText("Classic cleared!");
	await expect(page.locator("#arcade-body")).toContainText("Final Flow: 1000");
	await expect(page.locator("#arcade-next")).toBeVisible();
	expect(await page.evaluate(() => (window as unknown as DebugWindow).__mnemorinne!.app.save.arcade.classicLevel)).toBe(2);

	// The flight is paused behind the result overlay.
	const frozenX = await page.evaluate(() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.x);
	await page.waitForTimeout(300);
	const laterX = await page.evaluate(() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.x);
	expect(Math.abs(laterX - frozenX)).toBeLessThan(2);

	await page.locator("#arcade-next").click();
	await expect(page.locator("#arcade-complete")).toHaveClass(/is-hidden/);
	await expect(page.locator("#hud-realm-name")).toHaveText("Classic · Level 2/4");
	await expect(page.locator("#hud-objective")).toContainText("Reach 3000 points");
	await expect(page.locator("#hud-flow-value")).toHaveText("0");

	await page.keyboard.press("Escape");
	await page.locator('[data-action="pause-title"]').click();
	await waitForTitle(page);
	// Deepest unlocked level is remembered when Classic is chosen again.
	await enterArcade(page, "#btn-classic");
	await expect(page.locator("#hud-realm-name")).toHaveText("Classic · Level 2/4");
	expect(errors).toEqual([]);
});

test("Reaction Rush mode stops when the required reactions are achieved", async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackPageErrors(page);
	await page.goto("/");
	await waitForTitle(page);

	await enterArcade(page, "#btn-rush");
	await expect(page.locator("#hud-realm-name")).toHaveText("Reaction Rush · Level 1/3");
	await expect(page.locator("#hud-objective")).toContainText("Steamburst");
	await expect(page.locator("#hud-objective")).toContainText("Wildfire");

	await collectForReaction(page, "Pyra", "Aqua");
	await page.waitForFunction(() =>
		(window as unknown as DebugWindow).__mnemorinne!.app.arcadeSession.achieved.has("Steamburst")
	);
	await expect(page.locator("#arcade-complete")).toHaveClass(/is-hidden/);
	await expect(page.locator("#hud-objective")).toContainText("Steamburst ✓");

	await collectForReaction(page, "Pyra", "Flora");
	await expect(page.locator("#arcade-complete")).toBeVisible();
	await expect(page.locator("#arcade-title")).toHaveText("Reaction Rush cleared!");
	await expect(page.locator("#arcade-body")).toContainText("Final Flow:");
	await expect(page.locator("#arcade-body")).toContainText(/Reactions: \d+/);
	expect(await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		return [...app.arcadeSession.achieved] as string[];
	})).toEqual(expect.arrayContaining(["Steamburst", "Wildfire"]));
	expect(await page.evaluate(() => (window as unknown as DebugWindow).__mnemorinne!.app.save.arcade.rushLevel)).toBe(2);

	await page.locator("#arcade-replay").click();
	await expect(page.locator("#hud-realm-name")).toHaveText("Reaction Rush · Level 1/3");
	await expect(page.locator("#arcade-complete")).toHaveClass(/is-hidden/);
	await expect(page.locator("#hud-objective")).not.toContainText("✓");

	await page.keyboard.press("Escape");
	await page.locator('[data-action="pause-title"]').click();
	await waitForTitle(page);
	await enterArcade(page, "#btn-rush");
	await expect(page.locator("#hud-realm-name")).toHaveText("Reaction Rush · Level 2/3");
	await expect(page.locator("#hud-objective")).toContainText("Frostburn");
	await expect(page.locator("#hud-objective")).toContainText("Voltflow");
	await expect(page.locator("#hud-objective")).toContainText("Stoneguard");
	expect(errors).toEqual([]);
});

test("restoring a story realm stops the flight and offers the next realm", async ({ page }) => {
	test.setTimeout(90_000);
	const errors = trackPageErrors(page);
	await page.goto("/");
	await waitForTitle(page);
	await startJourney(page);
	await page.waitForFunction(() => (window as unknown as DebugWindow).__mnemorinne!.app.input.enabled === true);

	await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		const world = app.activeWorld;
		const rd = world.realms[1];
		for (const node of rd.nodes) node.active = true;
		const heart = rd.def.heart;
		world.placeAt(heart.x - 120, heart.y);
		world.player.aura = "Aqua";
		// Start the Realmheart restoration directly and shorten its bloom so slow CI runners
		// reach the completion overlay quickly; the 6.4 s timing is covered by unit tests.
		world.handleHeart(rd, 1, heart.x, heart.y);
		if (world.restoring) world.restoring.duration = 0.5;
	});
	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.restoring !== null,
		undefined,
		{ timeout: 5000 }
	);

	await page.waitForFunction(
		() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.realms[1].restored === true,
		undefined,
		{ timeout: 15_000 }
	);
	await expect(page.locator("#realm-complete")).toBeVisible();
	await expect(page.locator("#rc-title")).toHaveText("Verdant Hollow sings again!");
	await expect(page.locator("#rc-body")).toContainText("1 of 7 realms now sing");

	const frozenX = await page.evaluate(() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.x);
	await page.waitForTimeout(300);
	const laterX = await page.evaluate(() => (window as unknown as DebugWindow).__mnemorinne!.app.activeWorld.player.x);
	expect(Math.abs(laterX - frozenX)).toBeLessThan(2);

	const jumped = await page.evaluate(() => {
		const app = (window as unknown as DebugWindow).__mnemorinne!.app;
		document.getElementById("realm-next")!.click();
		const world = app.activeWorld;
		return {
			hidden: document.getElementById("realm-complete")!.classList.contains("is-hidden"),
			realm: app.save.player.realm,
			x: world.player.x,
			startX: world.realms[2].def.startX,
			restored: app.save.world.realms.verdant.restored
		};
	});
	expect(jumped.hidden).toBe(true);
	expect(jumped.realm).toBe("emberfall");
	expect(jumped.restored).toBe(true);
	expect(Math.abs(jumped.x - (jumped.startX + 180))).toBeLessThan(2);
	await expect(page.locator("#hud-realm-name")).toHaveText("Emberfall");
	expect(errors).toEqual([]);
});
