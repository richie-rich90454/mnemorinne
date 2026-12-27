import { expect, test } from "@playwright/test";
import { completeShowcase, saveProgressSnapshot, SAVE_KEY, trackPageErrors, waitForTitle } from "./helpers";

test("Showcase Run completes, replays and exits without touching the main save", async ({ page }) => {
	test.setTimeout(120_000);
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);

	const before = await saveProgressSnapshot(page);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	await expect(page.locator("#btn-new")).toHaveClass(/is-hidden/);

	await page.locator("#btn-showcase").click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "showcase");
	await expect(page.locator("#hud")).toBeVisible();
	await expect(page.locator("#hud-realm-name")).toContainText("Showcase");
	await expect(page.locator("#showcase-chip")).toBeVisible();
	await expect(page.locator("#showcase-chip")).toContainText(/Gather Aqua|Follow the motes|Drag/);

	await completeShowcase(page);
	await expect(page.locator("#showcase-complete")).toBeVisible();
	await expect(page.locator("#sc-title")).toHaveText("Showcase Complete");
	await expect(page.locator("#showcase-complete")).toContainText("your main save was untouched");

	await page.locator("#showcase-replay").click();
	await expect(page.locator("#showcase-complete")).toHaveClass(/is-hidden/);
	await expect(page.locator("body")).toHaveAttribute("data-mode", "showcase");
	await page.waitForFunction(() => {
		const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
		const world = app.activeWorld;
		return world.showcase === true && world.finished === false && world.realms[0].restored === false;
	});
	await expect(page.locator("#showcase-chip")).toBeVisible();

	await completeShowcase(page);
	await expect(page.locator("#showcase-complete")).toBeVisible();
	await page.locator("#showcase-exit").click();
	await waitForTitle(page);

	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	await expect(page.locator("#btn-new")).toHaveClass(/is-hidden/);

	const after = await saveProgressSnapshot(page);
	expect(after).toEqual(before);

	const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "null"), SAVE_KEY);
	expect(stored).not.toBeNull();
	expect(stored.started).toBe(false);
	expect(stored.discovered.reactions).toEqual([]);
	expect(stored.pages).toEqual([]);
	expect(stored.world).toEqual(before.world);
	expect(stored.player).toEqual(before.player);
	expect(errors).toEqual([]);
});
