import { expect, test } from "@playwright/test";
import { trackPageErrors, waitForTitle } from "./helpers";

test("title controls are real buttons with visible keyboard focus and Enter starts the journey", async ({ page }) => {
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);

	const buttonIds = ["btn-continue", "btn-trials", "btn-showcase", "btn-atlas", "btn-settings", "btn-photo"];
	const info = await page.evaluate((ids) => ids.map((id) => {
		const el = document.getElementById(id);
		return {id, tag: el?.tagName, text: (el?.textContent || "").trim(), aria: el?.getAttribute("aria-label")};
	}), buttonIds);
	for (const item of info) {
		expect(item.tag, item.id).toBe("BUTTON");
		expect(item.text.length, item.id).toBeGreaterThan(0);
	}
	const cont = info.find((i) => i.id === "btn-continue")!;
	expect(cont.aria).toContain("Begin the Journey with Wonder!");
	expect(cont.aria).toContain("Mnemorinne: The World We Left Behind");
	await expect(page.locator("#btn-new")).toHaveAttribute("aria-hidden", "true");
	await expect(page.locator("#btn-new")).toHaveClass(/is-hidden/);

	let focusedContinue = false;
	for (let i = 0; i < 8; i++) {
		await page.keyboard.press("Tab");
		const activeId = await page.evaluate(() => document.activeElement?.id ?? "");
		if (activeId === "btn-continue") {
			focusedContinue = true;
			break;
		}
	}
	expect(focusedContinue).toBe(true);

	const focusStyle = await page.evaluate(() => {
		const el = document.getElementById("btn-continue")!;
		const cs = getComputedStyle(el);
		return {outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor};
	});
	expect(focusStyle.outlineStyle).toBe("solid");
	expect(parseFloat(focusStyle.outlineWidth)).toBeGreaterThanOrEqual(1.5);

	await page.keyboard.press("Enter");
	await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
	await expect(page.locator("#hud")).toBeVisible();
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	expect(errors).toEqual([]);
});
