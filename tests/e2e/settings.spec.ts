import { expect, test } from "@playwright/test";
import { SAVE_KEY, startJourney, trackPageErrors, waitForTitle } from "./helpers";

test("language switch to Simplified Chinese updates UI and persists across reload", async ({ page }) => {
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);

	await page.locator("#btn-settings").click();
	await expect(page.locator("#modal-title")).toHaveText("Settings & Accessibility");

	await page.locator('[data-action="set-lang"][data-value="zh"]').click();
	await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
	await expect(page.locator("#modal-title")).toHaveText("设置与无障碍");
	await expect(page.locator("#modal-panel")).toContainText("语言");
	await expect(page.locator("#btn-settings")).toHaveText("设置与无障碍");
	await expect(page).toHaveTitle("Mnemorinne: 我们遗落的世界");
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("以惊奇开启旅程！");

	await page.waitForFunction((key) => {
		const raw = localStorage.getItem(key);
		return !!raw && JSON.parse(raw).settings.language === "zh";
	}, SAVE_KEY);

	await page.reload();
	await waitForTitle(page);
	await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("以惊奇开启旅程！");
	await expect(page).toHaveTitle("Mnemorinne: 我们遗落的世界");

	await page.locator("#btn-settings").click();
	await expect(page.locator("#modal-title")).toHaveText("设置与无障碍");
	await expect(page.locator('[data-action="set-lang"][data-value="zh"]')).toHaveAttribute("aria-pressed", "true");

	await page.locator('[data-action="set-lang"][data-value="en"]').click();
	await expect(page.locator("html")).toHaveAttribute("lang", "en");
	await expect(page.locator("#modal-title")).toHaveText("Settings & Accessibility");
	await expect(page.locator('[data-action="set-lang"][data-value="en"]')).toHaveAttribute("aria-pressed", "true");
	await page.waitForFunction((key) => {
		const raw = localStorage.getItem(key);
		return !!raw && JSON.parse(raw).settings.language === "en";
	}, SAVE_KEY);

	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	expect(errors).toEqual([]);
});

test("FPS overlay, quality and accessibility toggles apply and persist", async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);
	await page.locator("#btn-settings").click();
	await expect(page.locator("#modal-title")).toHaveText("Settings & Accessibility");

	await page.locator("#set-fpsOverlay").check();
	await expect(page.locator("body")).toHaveClass(/fps-on/);
	await expect(page.locator("#fps-overlay")).not.toHaveClass(/is-hidden/);
	await expect(page.locator("#fps-overlay")).toContainText(/\d+\.\d+ fps · \d+\.\d+ ms/);
	await expect(page.locator("#fps-overlay")).toContainText(/quality (high|balanced|performance)/);
	expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save.settings.fpsOverlay)).toBe(true);

	await page.locator("#set-quality").selectOption("performance");
	await expect(page.locator("#fps-overlay")).toContainText("quality performance");
	expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save.settings.quality)).toBe("performance");
	await page.locator("#set-quality").selectOption("auto");

	await page.locator("#set-fpsOverlay").uncheck();
	await expect(page.locator("body")).not.toHaveClass(/fps-on/);
	await expect(page.locator("#fps-overlay")).toHaveClass(/is-hidden/);

	await page.locator("#set-reducedMotion").check();
	await expect(page.locator("body")).toHaveClass(/reduced-motion/);
	await expect(page.locator("#set-reducedMotion")).toBeChecked();

	await page.locator("#set-photoSafe").check();
	await expect(page.locator("body")).toHaveClass(/photo-safe/);
	await expect(page.locator("#set-photoSafe")).toBeChecked();

	await page.locator("#set-highContrast").check();
	await expect(page.locator("body")).toHaveClass(/high-contrast/);
	await expect(page.locator("#set-highContrast")).toBeChecked();

	await page.waitForFunction((key) => {
		const raw = localStorage.getItem(key);
		if (!raw) return false;
		const s = JSON.parse(raw).settings;
		return s.reducedMotion === true && s.photoSafe === true && s.highContrast === true && s.fpsOverlay === false;
	}, SAVE_KEY);

	await page.reload();
	await waitForTitle(page);
	await expect(page.locator("body")).toHaveClass(/reduced-motion/);
	await expect(page.locator("body")).toHaveClass(/photo-safe/);
	await expect(page.locator("body")).toHaveClass(/high-contrast/);

	await page.locator("#btn-settings").click();
	await expect(page.locator("#set-reducedMotion")).toBeChecked();
	await expect(page.locator("#set-photoSafe")).toBeChecked();
	await expect(page.locator("#set-highContrast")).toBeChecked();
	await expect(page.locator("#set-fpsOverlay")).not.toBeChecked();
	expect(errors).toEqual([]);
});

test("Soar toggle mode and keyboard rebinding work in flight", async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);
	await page.locator("#btn-settings").click();

	await page.locator('[data-action="set-soar"][data-value="toggle"]').click();
	await expect(page.locator('[data-action="set-soar"][data-value="toggle"]')).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator('[data-action="set-soar"][data-value="toggle"]')).toHaveClass(/is-active/);
	expect(await page.evaluate(() => {
		const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
		return { mode: app.save.settings.soarMode, inputMode: app.input.soarMode };
	})).toEqual({mode: "toggle", inputMode: "toggle"});

	await page.locator('[data-action="bind-key"][data-bind="soar"]').click();
	await expect(page.locator('[data-action="bind-key"][data-bind="soar"]')).toHaveClass(/is-listening/);
	await expect(page.locator('[data-action="bind-key"][data-bind="soar"]')).toContainText("Listening");
	await page.keyboard.press("f");
	await expect(page.locator('[data-action="bind-key"][data-bind="soar"]')).not.toHaveClass(/is-listening/);
	await expect(page.locator('[data-action="bind-key"][data-bind="soar"] kbd')).toHaveText("F");
	expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save.settings.keys.soar)).toBe("KeyF");
	await expect(page.locator("#hud-hint")).toContainText(/Drag to steer/i);

	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await startJourney(page);

	// Isolate flight physics from mote pickups.
	await page.evaluate(() => {
		const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
		const world = app.activeWorld;
		for (const rt of world.realms) {
			for (const m of rt.motes) {
				m.active = false;
				m.respawnAt = Infinity;
			}
		}
		world.placeAt(80, 450);
	});
	await page.waitForFunction(
		() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.activeWorld.player.vy > 40,
		undefined,
		{ timeout: 4000 }
	);

	await page.keyboard.press("f");
	await page.waitForFunction(
		() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.activeWorld.player.vy < -100,
		undefined,
		{ timeout: 4000 }
	);

	await page.keyboard.press("f");
	await page.waitForFunction(
		() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.activeWorld.player.vy > 40,
		undefined,
		{ timeout: 8000 }
	);
	expect(errors).toEqual([]);
});
