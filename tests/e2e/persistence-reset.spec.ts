import { expect, test } from "@playwright/test";
import { readStoredSave, SAVE_KEY, startJourney, trackPageErrors, triggerSteamburstInHub, waitForTitle } from "./helpers";

test("journey progress persists across reload and resets via Settings confirms", async ({ page }) => {
	test.setTimeout(90_000);
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);
	await startJourney(page);
	await triggerSteamburstInHub(page);

	await page.waitForFunction((key) => {
		const raw = localStorage.getItem(key);
		if (!raw) return false;
		const s = JSON.parse(raw);
		return s.started === true && s.discovered.reactions.includes("Steamburst") && s.player.x > 500;
	}, SAVE_KEY, { timeout: 10_000 });

	const saved = await readStoredSave(page);
	expect(saved.started).toBe(true);
	expect(saved.discovered.reactions).toContain("Steamburst");
	const savedX = saved.player.x;
	expect(savedX).toBeGreaterThan(500);

	await page.reload();
	await waitForTitle(page);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Continue");
	await expect(page.locator("#btn-new")).not.toHaveClass(/is-hidden/);
	const loaded = await page.evaluate(() => {
		const s = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save;
		return {started: s.started, reactions: s.discovered.reactions, x: s.player.x};
	});
	expect(loaded.started).toBe(true);
	expect(loaded.reactions).toContain("Steamburst");
	// Leaving the page saves the latest position, so the reload can be slightly further forward.
	expect(loaded.x).toBeGreaterThanOrEqual(savedX);
	expect(loaded.x - savedX).toBeLessThan(300);

	await page.locator("#btn-continue").click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
	const resumed = await page.evaluate(() => {
		const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
		return {x: app.activeWorld.player.x, reactions: app.save.discovered.reactions};
	});
	expect(resumed.reactions).toContain("Steamburst");
	// Live flight continues forward after Continue, so allow a fraction of a second of travel.
	expect(resumed.x).toBeGreaterThanOrEqual(loaded.x - 5);
	expect(resumed.x - loaded.x).toBeLessThan(400);

	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-panel")).toContainText("Paused");
	await page.locator('[data-action="pause-title"]').click();
	await waitForTitle(page);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Continue");
	await expect(page.locator("#btn-new")).not.toHaveClass(/is-hidden/);

	// Reset journey: cancel keeps progress, confirm wipes it.
	await page.locator("#btn-settings").click();
	await page.locator('[data-action="reset-journey"]').click();
	await expect(page.locator("#modal-panel")).toContainText("Reset your journey?");
	await page.locator('[data-action="confirm-no"]').click();
	await expect(page.locator("#modal-title")).toHaveText("Settings & Accessibility");
	expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save.started)).toBe(true);

	await page.locator('[data-action="reset-journey"]').click();
	await page.locator('[data-action="confirm-yes"]').click();
	await waitForTitle(page);
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	await expect(page.locator("#btn-new")).toHaveClass(/is-hidden/);
	const afterJourneyReset = await page.evaluate(() => {
		const s = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save;
		return {started: s.started, reactions: s.discovered.reactions, pages: s.pages, player: {...s.player}};
	});
	expect(afterJourneyReset).toEqual({started: false, reactions: [], pages: [], player: {realm: "hub", x: 420, y: 520}});
	const storedAfterReset = await readStoredSave(page);
	expect(storedAfterReset.started).toBe(false);
	expect(storedAfterReset.discovered.reactions).toEqual([]);

	// Reset everything also restores settings/language.
	await page.locator("#btn-settings").click();
	await page.locator('[data-action="set-lang"][data-value="zh"]').click();
	await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
	await page.locator('[data-action="reset-all"]').click();
	await page.locator('[data-action="confirm-yes"]').click();
	await waitForTitle(page);
	await expect(page.locator("html")).toHaveAttribute("lang", "en");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	await expect(page.locator("#btn-new")).toHaveClass(/is-hidden/);
	const afterAll = await page.evaluate(() => {
		const s = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save;
		return {
			started: s.started,
			language: s.settings.language,
			quality: s.settings.quality,
			reactions: s.discovered.reactions,
			pages: s.pages,
			trial: s.trial,
			flags: s.flags
		};
	});
	expect(afterAll).toEqual({
		started: false,
		language: "en",
		quality: "auto",
		reactions: [],
		pages: [],
		trial: {name: "Wanderer", localBests: {}, localLeaderboard: {}},
		flags: {tutorialSeen: false, endingSeen: false}
	});
	expect(errors).toEqual([]);
});
