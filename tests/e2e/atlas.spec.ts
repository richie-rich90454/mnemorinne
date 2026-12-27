import { expect, test } from "@playwright/test";
import { openPause, startJourney, trackPageErrors, triggerSteamburstInHub, waitForTitle } from "./helpers";

test("story reaction is discovered and shown in Atlas & Songbook", async ({ page }) => {
	const errors = trackPageErrors(page);

	await page.goto("/");
	await waitForTitle(page);
	await startJourney(page);

	await triggerSteamburstInHub(page);
	await expect(page.locator("#reaction-pop")).toHaveClass(/is-visible/);
	await expect(page.locator("#reaction-pop .rp-name")).toHaveText("Steamburst");
	await expect(page.locator("#reaction-pop")).toContainText("New");
	await expect(page.locator("#toasts")).toContainText("New reaction");
	await expect(page.locator("#toasts")).toContainText("Steamburst");
	await expect(page.locator("#hud-flow-value")).not.toHaveText("0");

	await openPause(page);
	await page.locator('[data-action="pause-atlas"]').click();
	await expect(page.locator("#modal-title")).toHaveText("Atlas & Songbook");
	await expect(page.locator('[role="tab"]')).toHaveCount(3);
	await expect(page.locator('[data-action="atlas-tab"][data-tab="atlas"]')).toHaveAttribute("aria-selected", "true");
	await expect(page.locator(".collection-row")).toContainText("1/15");
	await expect(page.locator(".realm-card")).toHaveCount(8);

	await page.locator('[data-action="atlas-tab"][data-tab="songbook"]').click();
	await expect(page.locator('[data-action="atlas-tab"][data-tab="songbook"]')).toHaveAttribute("aria-selected", "true");
	const discovered = page.locator(".reaction-card:not(.is-undiscovered)");
	await expect(discovered).toHaveCount(1);
	await expect(discovered.locator(".rx-name")).toHaveText("Steamburst");
	await expect(discovered).toContainText("A geyser lifts you upward.");
	await expect(page.locator(".reaction-card.is-undiscovered")).toHaveCount(14);
	await expect(page.locator(".reaction-card.is-undiscovered .rx-name").first()).toHaveText("???");
	await expect(page.locator(".page-card.is-locked")).toHaveCount(5);
	await expect(page.locator(".trail-btn.is-locked")).toHaveCount(3);
	await expect(page.locator(".trail-btn.is-active")).toHaveCount(1);

	await page.locator('[data-action="atlas-tab"][data-tab="guide"]').click();
	await expect(page.locator('[data-action="atlas-tab"][data-tab="guide"]')).toHaveAttribute("aria-selected", "true");
	await expect(page.locator(".guide-grid .guide-card")).toHaveCount(5);
	await expect(page.locator(".guide-grid")).toContainText("How to play");
	await expect(page.locator(".guide-grid")).toContainText("Controls");
	await expect(page.locator(".guide-grid .key-row")).toHaveCount(5);

	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-panel")).toContainText("Paused");
	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);

	await openPause(page);
	await page.locator('[data-action="pause-title"]').click();
	await waitForTitle(page);

	await page.locator("#btn-atlas").click();
	await expect(page.locator("#modal-title")).toHaveText("Atlas & Songbook");
	await expect(page.locator(".collection-row")).toContainText("1/15");
	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("body")).toHaveAttribute("data-mode", "title");
	expect(errors).toEqual([]);
});
