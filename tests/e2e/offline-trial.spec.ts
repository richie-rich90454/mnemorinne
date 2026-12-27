import { expect, test } from "@playwright/test";
import { fastForwardTrial, SAVE_KEY, trackPageErrors, waitForTitle } from "./helpers";

test("offline daily Flow Trial falls back to the local leaderboard without errors", async ({ page }) => {
	test.setTimeout(60_000);
	const pageErrors = trackPageErrors(page);
	const consoleErrors: string[] = [];
	page.on("console", (msg) => {
		if (msg.type() === "error" && !/net::ERR_FAILED|Failed to load resource/i.test(msg.text())) {
			consoleErrors.push(msg.text());
		}
	});

	await page.route("**/api/v1/**", (route) => route.abort());
	await page.goto("/");
	await waitForTitle(page);

	await page.locator("#btn-trials").click();
	await expect(page.locator("#modal-panel")).toBeVisible();
	await expect(page.locator("#modal-panel .pill-status.is-offline")).toBeVisible();
	await expect(page.locator("#modal-panel")).toContainText("Offline daily seed");
	await expect(page.locator("#modal-panel")).toContainText("Local leaderboard (offline)");

	await page.locator("#trial-name").fill("Offline Tester");
	await page.locator("#trial-name").blur();
	expect(await page.evaluate(() => (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app.save.trial.name)).toBe("Offline Tester");

	await page.locator('[data-action="trial-start-daily"]').click();
	await expect(page.locator("body")).toHaveAttribute("data-mode", "trial");
	await expect(page.locator("#trial-hud")).toBeVisible();

	const score = await fastForwardTrial(page);
	expect(score).toBeGreaterThan(0);

	await expect(page.locator("#modal-panel .result-score")).toHaveText(String(score));
	await expect(page.locator("#modal-panel .submit-status")).toHaveClass(/is-fail/);
	await expect(page.locator("#modal-panel .submit-status")).toContainText("Server unavailable");
	await expect(page.locator("#modal-panel .result-columns .tc-kicker")).toContainText("Local leaderboard (offline)");
	await expect(page.locator("#modal-panel .board-row.is-me")).toContainText("Offline Tester");
	await expect(page.locator("#modal-panel .board-row.is-me")).toContainText(String(score));

	await page.locator('[data-action="trial-share"]').click();
	await expect(page.locator("#toasts")).toContainText("Share links need the online server");

	const saved = await page.evaluate((key) => {
		const app = (window as unknown as { __mnemorinne: { app: any } }).__mnemorinne.app;
		const trialId = app.trialSession.trialId as string;
		const raw = JSON.parse(localStorage.getItem(key) || "null");
		return {
			trialId,
			best: raw?.trial?.localBests?.[trialId] ?? null,
			board: raw?.trial?.localLeaderboard?.[trialId] ?? []
		};
	}, SAVE_KEY);
	expect(saved.trialId).toMatch(/^daily-\d{4}-\d{2}-\d{2}$/);
	expect(saved.best).toBeTruthy();
	expect(saved.best.score).toBe(score);
	expect(saved.board.some((e: {name: string; score: number}) => e.name === "Offline Tester" && e.score === score)).toBe(true);

	await page.locator('[data-action="trial-lobby"]').click();
	await expect(page.locator("#modal-panel .pill-status.is-offline")).toBeVisible();
	await expect(page.locator("#modal-panel")).toContainText("Offline Tester");
	await expect(page.locator("#modal-panel")).toContainText("Local leaderboard (offline)");
	await page.keyboard.press("Escape");
	await expect(page.locator("#modal-root")).toHaveClass(/is-hidden/);
	await expect(page.locator("body")).toHaveAttribute("data-mode", "title");

	expect(pageErrors).toEqual([]);
	expect(consoleErrors).toEqual([]);
});
