import { expect, test } from "@playwright/test";
import { trackPageErrors } from "./helpers";

test.describe("mobile", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	test("touch controls weave, soar and dive on a phone viewport", async ({ page }) => {
		test.setTimeout(60_000);
		const pageErrors = trackPageErrors(page);
		const consoleErrors: string[] = [];
		page.on("console", (msg) => {
			if (msg.type() === "error") consoleErrors.push(msg.text());
		});

		await page.goto("/");
		await expect(page.locator("#title-screen")).toBeVisible();
		await page.locator("#btn-continue").tap();
		await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
		await expect(page.locator("#hud")).toBeVisible();

		const weaveBtn = page.locator("#touch-weave");
		const diveBtn = page.locator("#touch-dive");
		await expect(weaveBtn).toBeVisible();
		await expect(diveBtn).toBeVisible();
		await expect(weaveBtn).toContainText("Weave");
		await expect(diveBtn).toContainText("Dive");

		await weaveBtn.tap();
		await page.waitForFunction(
			() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.activeWorld.projectiles.length > 0,
			undefined,
			{ timeout: 3000 }
		);

		// Isolate from pickups, then drag-steer the collector upward with a touch pointer.
		await page.evaluate(() => {
			const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
			const world = app.activeWorld;
			for (const rt of world.realms) {
				for (const m of rt.motes) {
					m.active = false;
					m.respawnAt = Infinity;
				}
			}
			world.placeAt(80, 620);
			const canvas = document.getElementById("game-canvas")!;
			const rect = canvas.getBoundingClientRect();
			canvas.dispatchEvent(new PointerEvent("pointerdown", {
				bubbles: true, cancelable: true, pointerId: 41, pointerType: "touch", isPrimary: true,
				button: 0, buttons: 1, clientX: rect.left + rect.width * 0.3, clientY: rect.top + rect.height * 0.2
			}));
		});
		await page.waitForFunction(
			() => {
				const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
				return app.input.steerTouches.size === 1 && app.activeWorld.player.vy < -120;
			},
			undefined,
			{ timeout: 4000 }
		);
		// Drag toward the bottom: the collector should reverse and chase the finger.
		await page.evaluate(() => {
			const canvas = document.getElementById("game-canvas")!;
			const rect = canvas.getBoundingClientRect();
			canvas.dispatchEvent(new PointerEvent("pointermove", {
				bubbles: true, cancelable: true, pointerId: 41, pointerType: "touch", isPrimary: true,
				button: 0, buttons: 1, clientX: rect.left + rect.width * 0.3, clientY: rect.top + rect.height * 0.85
			}));
		});
		await page.waitForFunction(
			() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.activeWorld.player.vy > 80,
			undefined,
			{ timeout: 4000 }
		);
		await page.evaluate(() => {
			const canvas = document.getElementById("game-canvas")!;
			const rect = canvas.getBoundingClientRect();
			canvas.dispatchEvent(new PointerEvent("pointerup", {
				bubbles: true, cancelable: true, pointerId: 41, pointerType: "touch", isPrimary: true,
				button: 0, buttons: 0, clientX: rect.left + rect.width * 0.3, clientY: rect.top + rect.height * 0.85
			}));
		});
		await page.waitForFunction(
			() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.input.steerTouches.size === 0,
			undefined,
			{ timeout: 2000 }
		);

		await page.evaluate(() => {
			const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
			app.activeWorld.placeAt(80, 450);
			const dive = document.getElementById("touch-dive")!;
			dive.dispatchEvent(new PointerEvent("pointerdown", {
				bubbles: true, cancelable: true, pointerId: 42, pointerType: "touch", isPrimary: true,
				button: 0, buttons: 1
			}));
		});
		await expect(diveBtn).toHaveClass(/is-down/);
		await page.waitForFunction(
			() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.activeWorld.player.vy > 200,
			undefined,
			{ timeout: 4000 }
		);
		await page.evaluate(() => {
			const dive = document.getElementById("touch-dive")!;
			dive.dispatchEvent(new PointerEvent("pointerup", {
				bubbles: true, cancelable: true, pointerId: 42, pointerType: "touch", isPrimary: true,
				button: 0, buttons: 0
			}));
		});
		await expect(diveBtn).not.toHaveClass(/is-down/);
		expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.input.btnDive)).toBe(false);

		expect(pageErrors).toEqual([]);
		expect(consoleErrors).toEqual([]);
	});

	test("mobile title fits without horizontal overflow", async ({ page }) => {
		await page.goto("/");
		await expect(page.locator("#title-screen")).toBeVisible();

		const metrics = await page.evaluate(() => ({
			docScroll: document.documentElement.scrollWidth,
			bodyScroll: document.body.scrollWidth,
			innerWidth: window.innerWidth
		}));
		expect(metrics.docScroll).toBeLessThanOrEqual(metrics.innerWidth + 1);
		expect(metrics.bodyScroll).toBeLessThanOrEqual(metrics.innerWidth + 1);

		for (const id of ["btn-continue", "btn-trials", "btn-showcase", "btn-atlas", "btn-settings", "btn-photo"]) {
			const locator = page.locator(`#${id}`);
			await expect(locator).toBeVisible();
			const box = await locator.boundingBox();
			expect(box, id).not.toBeNull();
			expect(box!.x, id).toBeGreaterThanOrEqual(-1);
			expect(box!.x + box!.width, id).toBeLessThanOrEqual(metrics.innerWidth + 1);
		}
	});
});
