import { expect, test } from "@playwright/test";
import { readStoredSave, saveProgressSnapshot, trackPageErrors, waitForTitle } from "./helpers";

test("Konami Old Ways triggers prism FX, unlocks only its page, and clears on reload", async ({ page }) => {
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);
	const before = await saveProgressSnapshot(page);

	const sequence = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
	for (const key of sequence) await page.keyboard.press(key);

	await expect(page.locator("body")).toHaveClass(/prism-on/);
	await expect(page.locator("#egg-pop")).toBeVisible();
	await expect(page.locator("#egg-pop")).toContainText("The Old Ways");
	await expect(page.locator("#egg-pop .ep-unlock")).toContainText("The Old Ways");
	const prismT = await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.prismT);
	expect(prismT).toBeGreaterThan(0);
	await expect.poll(() => page.locator(".constellation .sigil-btn.is-lit").count()).toBeGreaterThan(0);
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("body")).toHaveAttribute("data-mode", "title");

	const after = await saveProgressSnapshot(page);
	expect(after.started).toBe(false);
	expect(after.world.realms).toEqual(before.world.realms);
	expect(after.discovered).toEqual(before.discovered);
	expect(after.player).toEqual(before.player);
	expect(after.trial).toEqual(before.trial);
	expect(after.flags).toEqual(before.flags);
	expect(after.trail).toEqual(before.trail);
	expect(after.trailsUnlocked).toEqual(before.trailsUnlocked);
	// The easter egg itself only unlocks its Songbook page; no journey or score progress.
	expect(after.world.eggs.oldWays).toBe(true);
	expect(after.pages).toEqual(["oldWays"]);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	await expect(page.locator("#btn-new")).toHaveClass(/is-hidden/);

	const stored = await readStoredSave(page);
	expect(stored.started).toBe(false);
	expect(stored.discovered.reactions).toEqual([]);
	expect(stored.pages).toEqual(["oldWays"]);

	await page.reload();
	await waitForTitle(page);
	await expect(page.locator("body")).not.toHaveClass(/prism-on/);
	await expect(page.locator("#egg-pop")).toHaveClass(/is-hidden/);
	expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.prismT)).toBe(0);
	await expect(page.locator("#btn-continue .btn-label")).toHaveText("Begin the Journey with Wonder!");
	expect(errors).toEqual([]);
});
