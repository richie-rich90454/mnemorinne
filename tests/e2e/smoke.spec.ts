import { expect, test } from "@playwright/test";

test("title and journey flow work without console errors", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (err) => errors.push(err.message));
	page.on("console", (msg) => {
		if (msg.type() === "error") errors.push(msg.text());
	});

	await page.goto("/");
	await expect(page).toHaveTitle(/Mnemorinne: The World We Left Behind/);
	await expect(page.locator("#title-screen")).toBeVisible();
	await expect(page.locator(".title-name")).toContainText("Mnemorinne");

	await page.locator("#btn-continue").click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
	await expect(page.locator("#hud")).toBeVisible();

	await page.keyboard.down("Space");
	await page.waitForTimeout(700);
	await page.keyboard.up("Space");

	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-panel")).toContainText(/Pause|暂停/);
	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);

	expect(errors).toEqual([]);
});

test("daily Flow Trial is verified by the Go server and lands on the leaderboard", async ({ page, request }) => {
	const errors: string[] = [];
	page.on("pageerror", (err) => errors.push(err.message));

	const playerName = `E2E-${Date.now().toString(36).slice(-6)}`;
	await page.goto("/");
	await page.locator("#btn-trials").click();
	await expect(page.locator("#modal-panel")).toBeVisible();
	await page.locator("#trial-name").fill(playerName);

	const daily = await (await request.get("/api/v1/daily")).json();
	await page.locator('[data-action="trial-start-daily"]').click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "trial");

	const score = await page.evaluate(() => {
		const app = (window as unknown as { __mnemorinne: { app: { trialSession: { sim: { done: boolean; step(soar: boolean): void; snapshot(): { score: number; inputs: string } } } } } }).__mnemorinne.app;
		const sim = app.trialSession.sim;
		let tick = 0;
		while (!sim.done) {
			tick++;
			sim.step(tick % 96 < 44);
		}
		return sim.snapshot().score;
	});
	expect(score).toBeGreaterThan(0);

	await expect(page.locator("#modal-panel .result-score")).toHaveText(String(score));
	await expect(page.locator("#modal-panel .submit-status")).toHaveClass(/is-ok/);

	const board = await (await request.get(`/api/v1/leaderboard?trialId=${encodeURIComponent(daily.trialId)}`)).json();
	const entry = board.entries.find((e: { name: string; score: number }) => e.name === playerName);
	expect(entry).toBeTruthy();
	expect(entry.score).toBe(score);

	const share = await request.get(`/share/result?name=${encodeURIComponent(playerName)}&score=${score}&trial=${encodeURIComponent(daily.trialId)}`);
	expect(share.status()).toBe(200);
	expect(await share.text()).toContain("Mnemorinne: The World We Left Behind");
	expect(errors).toEqual([]);
});

test.describe("mobile", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	test("title and journey boot on a phone viewport", async ({ page }) => {
		await page.goto("/");
		await expect(page.locator("#title-screen")).toBeVisible();
		await expect(page.locator("#btn-continue")).toBeVisible();
		await page.locator("#btn-continue").tap();
		await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
		await expect(page.locator("#hud")).toBeVisible();
	});
});
