import { expect, test, type Page } from "@playwright/test";
import { trackPageErrors, waitForTitle } from "./helpers";

type AudioDebugWindow = Window & {
	__mnemorinne?: { app: any };
	__noteCount?: number;
};

async function instrumentSynth(page: Page): Promise<void> {
	await page.waitForFunction(() => (window as unknown as AudioDebugWindow).__mnemorinne?.app?.audio?.bgm?.isPrepared === true, undefined, { timeout: 10000 });
	await page.evaluate(() => {
		const w = window as unknown as AudioDebugWindow;
		const synth = w.__mnemorinne!.app.audio.bgm.synth;
		w.__noteCount = 0;
		const original = synth.triggerAttackRelease.bind(synth);
		synth.triggerAttackRelease = (...args: unknown[]) => {
			w.__noteCount = (w.__noteCount ?? 0) + 1;
			return original(...args);
		};
	});
}

async function audioSnapshot(page: Page): Promise<{
	notes: number;
	started: boolean;
	ctx: string;
	tone: string;
	transport: string;
	sig: unknown;
	bpm: number;
	midiNotes: number;
}> {
	return page.evaluate(() => {
		const w = window as unknown as AudioDebugWindow;
		const app = w.__mnemorinne!.app;
		const bgm = app.audio.bgm;
		const transport = bgm.tone.getTransport();
		return {
			notes: w.__noteCount ?? 0,
			started: bgm.started as boolean,
			ctx: app.audio.ctx.state as string,
			tone: bgm.tone.getContext().state as string,
			transport: transport.state as string,
			sig: transport.timeSignature,
			bpm: transport.bpm.value as number,
			midiNotes: bgm.midiData.tracks.reduce((n: number, t: { notes: unknown[] }) => n + t.notes.length, 0)
		};
	});
}

test("the original Hackathon Game MIDI score starts on the first gesture", async ({ page }) => {
	const errors = trackPageErrors(page);
	await page.goto("/");
	await waitForTitle(page);
	await instrumentSynth(page);

	await page.locator("#btn-continue").click();
	await page.waitForFunction(() => {
		const bgm = (window as unknown as AudioDebugWindow).__mnemorinne!.app.audio.bgm;
		return bgm.started === true && bgm.tone?.getTransport().state === "started";
	}, undefined, { timeout: 8000 });
	const audio = await audioSnapshot(page);
	expect(audio.started).toBe(true);
	expect(audio.ctx).toBe("running");
	expect(audio.tone).toBe("running");
	expect(audio.transport).toBe("started");
	expect(audio.midiNotes).toBeGreaterThan(1000);
	expect(audio.notes).toBe(audio.midiNotes);
	expect(audio.bpm).toBe(120);
	expect(Array.isArray(audio.sig) ? audio.sig[0] : audio.sig).toBe(3);
	expect(errors).toEqual([]);
});

test.describe("mobile", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	test("title fits, audio unlocks on tap, and Flow/Speed stats strip expands into full meters", async ({ page }) => {
		test.setTimeout(60_000);
		const errors = trackPageErrors(page);
		const consoleErrors: string[] = [];
		page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
		await page.goto("/");
		await waitForTitle(page);

		const title = await page.evaluate(() => {
			const screen = document.getElementById("title-screen")!;
			const panel = document.querySelector(".title-panel")!.getBoundingClientRect();
			const header = document.querySelector(".site-header")!.getBoundingClientRect();
			const button = (id: string) => document.getElementById(id)!.getBoundingClientRect();
			return {
				innerHeight: window.innerHeight,
				scrollHeight: screen.scrollHeight,
				clientHeight: screen.clientHeight,
				panelBottom: panel.bottom,
				headerHeight: header.height,
				beginHeight: button("btn-continue").height,
				classicHeight: button("btn-classic").height,
				endlessHeight: button("btn-endless").height
			};
		});
		expect(title.scrollHeight).toBeLessThanOrEqual(title.clientHeight + 1);
		expect(title.panelBottom).toBeLessThanOrEqual(title.innerHeight);
		expect(title.headerHeight).toBeLessThanOrEqual(90);
		expect(title.beginHeight).toBeGreaterThanOrEqual(44);
		expect(title.classicHeight).toBeGreaterThanOrEqual(44);
		expect(title.endlessHeight).toBeGreaterThanOrEqual(44);

		await instrumentSynth(page);
		await page.locator("#btn-continue").tap();
		await expect(page.locator("body")).toHaveAttribute("data-mode", "story");
		await page.waitForFunction(() => (window as unknown as AudioDebugWindow).__mnemorinne!.app.audio.bgm.started === true, undefined, { timeout: 8000 });
		const audio = await audioSnapshot(page);
		expect(audio.started).toBe(true);
		expect(audio.tone).toBe("running");
		expect(audio.notes).toBeGreaterThan(0);

		await expect(page.locator("#hud")).toHaveClass(/is-collapsed/);
		await expect(page.locator("#hud-mini")).toBeVisible();
		await expect(page.locator("#hud-mini-flow")).toHaveText(/\d+/);
		await expect(page.locator("#hud-mini-speed")).not.toHaveText("0");
		await expect(page.locator("#hud-speed-meter")).toBeHidden();

		await page.locator("#hud-toggle").tap();
		await expect(page.locator("#hud")).not.toHaveClass(/is-collapsed/);
		await expect(page.locator("#hud-speed-meter")).toBeVisible();
		await expect(page.locator("#hud-motes-value")).toBeVisible();
		await expect(page.locator("#hud-reactions-value")).toBeVisible();
		await expect(page.locator("#hud-time-value")).toHaveText(/\d+:\d{2}/);
		const meters = await page.evaluate(() => ({
			speed: Number(document.getElementById("hud-speed-value")!.textContent),
			max: Number(document.getElementById("hud-max-speed")!.textContent),
			now: Number(document.getElementById("hud-speed-meter")!.getAttribute("aria-valuenow")),
			fill: (document.getElementById("hud-speed-fill") as HTMLElement).style.width,
			hudBottom: document.getElementById("hud")!.getBoundingClientRect().bottom,
			viewport: window.innerHeight
		}));
		expect(meters.speed).toBeGreaterThan(0);
		expect(meters.max).toBeGreaterThanOrEqual(meters.speed);
		expect(meters.now).toBeGreaterThan(0);
		expect(meters.fill).toMatch(/%$/);
		expect(meters.hudBottom).toBeLessThan(meters.viewport);
		expect(errors).toEqual([]);
		expect(consoleErrors).toEqual([]);
	});

	test("360x640 title fits without scrolling", async ({ page }) => {
		await page.setViewportSize({ width: 360, height: 640 });
		await page.goto("/");
		await waitForTitle(page);
		const m = await page.evaluate(() => {
			const screen = document.getElementById("title-screen")!;
			const panel = document.querySelector(".title-panel")!.getBoundingClientRect();
			const ids = ["btn-continue", "btn-classic", "btn-rush", "btn-endless", "btn-trials", "btn-showcase", "btn-atlas", "btn-settings", "btn-photo"];
			return {
				scrollH: screen.scrollHeight,
				clientH: screen.clientHeight,
				panelBottom: panel.bottom,
				innerHeight: window.innerHeight,
				docScrollW: document.documentElement.scrollWidth,
				innerWidth: window.innerWidth,
				heights: ids.map((id) => ({ id, rect: document.getElementById(id)!.getBoundingClientRect() }))
			};
		});
		expect(m.scrollH).toBeLessThanOrEqual(m.clientH + 1);
		expect(m.panelBottom).toBeLessThanOrEqual(m.innerHeight);
		expect(m.docScrollW).toBeLessThanOrEqual(m.innerWidth + 1);
		for (const { id, rect } of m.heights) {
			expect(rect.width, id).toBeGreaterThan(0);
			expect(rect.height, id).toBeGreaterThanOrEqual(44);
			expect(rect.left, id).toBeGreaterThanOrEqual(-1);
			expect(rect.right, id).toBeLessThanOrEqual(m.innerWidth + 1);
		}
	});
});
