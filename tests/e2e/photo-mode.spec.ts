import { expect, test } from "@playwright/test";
import { promises as fs } from "node:fs";
import { openPause, startJourney, trackPageErrors, waitForTitle } from "./helpers";

test("Photo Mode hides the HUD, captures PNG downloads and exits on Escape", async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);
	await startJourney(page);

	await openPause(page);
	await page.locator('[data-action="pause-photo"]').click();
	await expect(page.locator("body")).toHaveClass(/photo-on/);
	await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("#photo-hint")).toBeVisible();
	await expect(page.locator("#photo-hint")).toContainText("Esc exit");
	await expect(page.locator("#photo-capture")).toBeVisible();

	const styles = await page.evaluate(() => {
		const read = (id: string): {visibility: string; opacity: string} => {
			const el = document.getElementById(id)!;
			const cs = getComputedStyle(el);
			return {visibility: cs.visibility, opacity: cs.opacity};
		};
		return {hud: read("hud"), title: read("title-screen"), toasts: read("toasts")};
	});
	for (const [id, style] of Object.entries(styles)) {
		expect(style.visibility === "hidden" || style.opacity === "0", `${id} should be hidden in photo mode`).toBe(true);
	}

	const [buttonDownload] = await Promise.all([
		page.waitForEvent("download", {timeout: 15_000}),
		page.locator("#photo-capture").click()
	]);
	expect(buttonDownload.suggestedFilename()).toMatch(/^mnemorinne-\d+\.png$/);
	const buttonPath = await buttonDownload.path();
	expect(buttonPath).toBeTruthy();
	const firstBytes = await fs.readFile(buttonPath!);
	expect(firstBytes.length).toBeGreaterThan(1000);
	expect([...firstBytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	await expect(page.locator("#toasts")).toContainText("Screenshot saved");

	const [keyDownload] = await Promise.all([
		page.waitForEvent("download", {timeout: 15_000}),
		page.keyboard.press("p")
	]);
	expect(keyDownload.suggestedFilename()).toMatch(/^mnemorinne-\d+\.png$/);
	const keyPath = await keyDownload.path();
	expect(keyPath).toBeTruthy();
	expect((await fs.stat(keyPath!)).size).toBeGreaterThan(1000);

	await page.keyboard.press("Escape");
	await expect(page.locator("body")).not.toHaveClass(/photo-on/);
	await expect(page.locator("#photo-hint")).toHaveClass(/is-hidden/);
	await expect(page.locator("#hud")).toBeVisible();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "story");

	await openPause(page);
	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	expect(errors).toEqual([]);
});
