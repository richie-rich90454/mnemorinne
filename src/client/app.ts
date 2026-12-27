import {Application} from "pixi.js";
import {
	chordForReaction, ELEMENT_BY_ID, isElement, reactionInfo, type AuraId, type ElementId
} from "../core/elements";
import {elementName, reactionName, realmName, setLanguage, t} from "../core/i18n";
import {REALMS, WORLD_WIDTH, Y_MAX, Y_MIN, createShowcaseRealm, realmUnlocked} from "../core/realms";
import {
	PAGE_TRAIL, createDefaultSave, loadSave, resetJourney, storeSave, type PageId, type SaveData, type TrailId
} from "../core/save";
import {
	TRIAL_HZ, TRIAL_TICKS, TrialSim, localDaily, normalizeSeed, utcDateString, type TrialResult
} from "../core/trial";
import {World, defaultWorldSnapshot, type StoryEgg, type WorldEvent} from "../core/world";
import {AudioEngine, type TrackName} from "./audio";
import {InputManager} from "./input";
import {TrialRenderer, type TrialRenderOpts} from "./trial-renderer";
import {GameUI, type AtlasTab, type Mode, type TrialBoardRow, type TrialLobbyData, type TrialResultData, type UiBridge} from "./ui";
import {buildTexturePack, hexToNum, rgba} from "./textures";
import {WorldRenderer, type RenderOpts} from "./world-renderer";

const STEP = 1 / 240;
const MAX_STEPS = 60;
const QUALITY_TIERS = ["high", "balanced", "performance"] as const;
type Tier = typeof QUALITY_TIERS[number];

interface TrialSession{
	sim: TrialSim;
	seed: number;
	trialId: string;
	daily: boolean;
	date?: string;
	finished: boolean;
	result?: TrialResultData;
	submitted?: boolean;
}

type ArcadeKind = "classic" | "rush" | "endless";

interface ArcadeSession{
	kind: ArcadeKind;
	world: World;
	level: number;
	achieved: Set<string>;
	bloomReached: boolean;
	startedAt: number;
	ended: boolean;
	nextLevel: number | null;
}

interface RushLevel{
	required: string[];
	anyBloom?: boolean;
}

const CLASSIC_TARGETS = [1000, 3000, 5000, 10000] as const;
const RUSH_LEVELS: readonly RushLevel[] = [
	{required: ["Steamburst", "Wildfire"]},
	{required: ["Frostburn", "Voltflow", "Stoneguard"]},
	{required: [], anyBloom: true}
];
const ARCADE_START_X = REALMS[1].startX + 180;

function formatDuration(seconds: number): string{
	const total = Math.max(0, Math.round(seconds));
	const m = Math.floor(total / 60);
	const s = total % 60;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

function clamp(v: number, lo: number, hi: number): number{
	return Math.max(lo, Math.min(hi, v));
}
function elHex(el: ElementId): string{
	return ELEMENT_BY_ID[el]?.hex ?? "#FFE4A8";
}
function rec(v: unknown): Record<string, unknown> | null{
	return typeof v === "object" && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : null;
}
function pickNumber(r: Record<string, unknown> | null, keys: string[]): number | null{
	if (!r) return null;
	for (const k of keys){
		const v = r[k];
		if (typeof v === "number" && Number.isFinite(v)) return v;
		if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
	}
	return null;
}
function pickString(r: Record<string, unknown> | null, keys: string[]): string | null{
	if (!r) return null;
	for (const k of keys){
		const v = r[k];
		if (typeof v === "string" && v.trim().length > 0) return v;
	}
	return null;
}

export class App implements UiBridge{
	readonly input = new InputManager();
	readonly audio = new AudioEngine();
	save: SaveData;
	readonly ui: GameUI;

	private app!: Application;
	private pack!: ReturnType<typeof buildTexturePack>;
	private renderer!: WorldRenderer;
	private trialRenderer!: TrialRenderer;

	private mode: Mode = "boot";
	private storyWorld!: World;
	private activeWorld!: World;

	private trialSession: TrialSession | null = null;
	private arcadeSession: ArcadeSession | null = null;
	private pendingRealmNext: number | null = null;
	private realmEnteredAt = 0;
	private trialPrevY = 360;
	private lobby: TrialLobbyData | null = null;
	private online = false;
	private finishedToken = 0;

	private acc = 0;
	private lastNow = 0;
	private booted = false;
	// A weave pressed on a frame that runs zero 240 Hz steps (e.g. 360 Hz displays) is carried to
	// the next frame that actually steps the world, instead of being dropped.
	private pendingWeave = false;

	private photo = false;
	private overlayOpen = false;
	private prismT = 0;
	private auroraT = 0;
	private wasPrism = false;
	private wasAurora = false;

	private tier: Tier = "high";
	private resolution = 1;
	private particleScale = 1;
	private govTime = 0;
	private govFrames = 0;
	private badWindows = 0;
	private goodWindows = 0;
	private lastTierChange = 0;
	// Fastest sustained rAF cadence seen: ~16.7 ms at 60 Hz, ~8.3 ms at 120 Hz, ~4.2 ms at 240 Hz.
	// The governor compares against this instead of fixed thresholds so 60 Hz devices can recover
	// after a hitch and a 120 Hz display dropping to 60 fps is still detected.
	private bestFrameMs = 16.7;

	private fpsTime = 0;
	private fpsFrames = 0;
	private fpsTextTime = 0;
	private fpsValue = 60;
	private msValue = 16.7;

	private hudAcc = 0;
	private audioAcc = 0;
	private saveAcc = 0;
	private persistTimer: number | null = null;
	private showcaseStage = "";
	private bannerHideAt = 0;
	private lastInscription = "";
	private lastBannerAt = -1e9;
	private titleAudioUnlockedListener = false;
	private lastDuck = -1;

	constructor(ui: GameUI){
		this.ui = ui;
		const prefersReduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		this.save = loadSave({prefersReducedMotion: prefersReduced});
		this.input.soarMode = this.save.settings.soarMode;
		this.input.keys = {...this.save.settings.keys};
		this.audio.setVolumes(this.save.settings);
		this.tier = this.initialTier();
		this.resolution = this.computeResolution();
		this.particleScale = this.particleScaleFor(this.tier);
	}

	getMode(): Mode{
		return this.mode;
	}

	currentRealmId(): string | null{
		if (this.mode !== "story" || !this.activeWorld) return null;
		const rt = this.activeWorld.realms[this.activeWorld.currentRealm];
		return rt ? rt.def.id : null;
	}

	// -----------------------------------------------------------------------
	// Boot
	// -----------------------------------------------------------------------

	async init(): Promise<void>{
		this.bindGlobalListeners();
		const canvasEl = document.getElementById("game-canvas") as HTMLCanvasElement;
		this.input.attachPointer(canvasEl);
		this.ui.attach(this);
		this.wireRunOverlays();
		this.applyRuntimeSettings(false);

		try{
			await this.loadFonts();
			const canvas = canvasEl;
			this.app = new Application();
			await this.app.init({
				canvas,
				width: window.innerWidth,
				height: window.innerHeight,
				resolution: this.resolution,
				autoDensity: true,
				antialias: true,
				background: 0x04090f,
				preference: "webgl",
				powerPreference: "high-performance",
				hello: false,
				// We render once at the end of our own rAF callback, after simulation + scene updates,
				// so there is no extra display-frame of latency from a second auto-started ticker.
				autoStart: false
			});
		} catch (err){
			console.error("Pixi init failed", err);
			document.getElementById("boot-error")?.classList.remove("is-hidden");
			document.getElementById("boot-screen")?.classList.add("is-done");
			return;
		}

		this.pack = buildTexturePack();
		this.renderer = new WorldRenderer(this.pack);
		this.trialRenderer = new TrialRenderer(this.pack);
		this.app.stage.addChild(this.renderer.root, this.trialRenderer.root);
		this.trialRenderer.root.visible = false;

		this.storyWorld = new World(REALMS, this.save.world, {x: 420, y: 520});
		this.storyWorld.enterAttract();
		this.storyWorld.drainEvents();
		this.activeWorld = this.storyWorld;
		this.renderer.trailId = this.save.trail;
		this.renderer.setWorld(this.storyWorld);
		this.handleResize();
		this.ui.applyBodySettings(this.save.settings);
		this.mode = "title";
		this.ui.setMode("title", false, false);
		this.audio.setTrack("title");
		this.audio.setProgress(0);
		this.booted = true;
		this.lastNow = 0;
		requestAnimationFrame(this.frame);
		document.getElementById("boot-screen")?.classList.add("is-done");
		window.setTimeout(() => { document.getElementById("boot-screen")?.style.setProperty("display", "none"); }, 900);
	}

	private async loadFonts(): Promise<void>{
		if (!document.fonts || !document.fonts.load) return;
		try{
			await Promise.race([
				Promise.all([
					document.fonts.load('500 16px "Noto Sans"'),
					document.fonts.load('700 16px "Noto Sans"')
				]),
				new Promise(resolve => window.setTimeout(resolve, 1600))
			]);
		} catch{
			/* fonts fall back gracefully */
		}
	}

	private bindGlobalListeners(): void{
		window.addEventListener("resize", () => this.handleResize());
		window.addEventListener("orientationchange", () => window.setTimeout(() => this.handleResize(), 200));
		window.addEventListener("keydown", e => this.onGlobalKey(e));
		const persistWithPosition = (): void => {
			this.savePlayerPosition();
			this.persistNow();
		};
		window.addEventListener("beforeunload", persistWithPosition);
		window.addEventListener("pagehide", persistWithPosition);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) persistWithPosition();
		});

		// Audio may only start after a user gesture. Unlock once, on any of these.
		const unlock = (): void => {
			this.audio.unlock();
			if (this.audio.isUnlocked) this.onAudioUnlocked();
		};
		window.addEventListener("pointerdown", unlock, {capture: true, passive: true});
		window.addEventListener("keydown", unlock, {capture: true});
		window.addEventListener("touchend", unlock, {capture: true, passive: true});
		window.addEventListener("click", unlock, {capture: true, passive: true});

		this.input.onKonami = () => {
			if (this.mode === "title" && !this.ui.hasModal) this.triggerOldWays();
		};
		this.input.onPauseKey = () => {
			if (this.mode === "title") return;
			if (this.photo){ this.exitPhoto(); return; }
			if (this.ui.hasModal){ this.ui.closeAllModals(); return; }
			if (!this.overlayOpen) this.ui.openPause();
		};
		this.audio.setVolumes(this.save.settings);
		this.titleAudioUnlockedListener = true;
	}

	private onAudioUnlocked(): void{
		if (!this.titleAudioUnlockedListener) return;
		this.titleAudioUnlockedListener = false;
		if (this.mode === "title"){
			this.audio.setTrack("title");
		}
	}

	private onGlobalKey(e: KeyboardEvent): void{
		const target = e.target as HTMLElement | null;
		const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
		if (this.input.capturing) return;
		if (e.code === "Escape"){
			if (this.ui.hasModal) return; // UI closes the modal in capture phase
			if (this.photo){
				e.preventDefault();
				this.exitPhoto();
				return;
			}
			if (this.mode === "story" || this.mode === "showcase" || this.mode === "trial" || this.mode === "arcade"){
				if (this.overlayOpen) return;
				e.preventDefault();
				this.ui.openPause();
			}
			return;
		}
		if (e.code === "KeyP" && this.photo){
			e.preventDefault();
			void this.photoCapture();
			return;
		}
		if (e.code === "Enter" && this.mode === "title" && !typing && !this.ui.hasModal && !this.photo && !this.overlayOpen){
			// Let focused buttons handle Enter themselves.
			if (target && target.closest && target.closest("button, a")) return;
			e.preventDefault();
			this.titleAction(this.save.started ? "continue" : "new");
		}
	}

	// -----------------------------------------------------------------------
	// Quality / settings
	// -----------------------------------------------------------------------

	private initialTier(): Tier{
		const q = this.save.settings.quality;
		if (q !== "auto") return q;
		const cores = navigator.hardwareConcurrency ?? 8;
		return cores <= 4 ? "balanced" : "high";
	}

	private computeResolution(tier: Tier = this.tier): number{
		const base = Math.min(window.devicePixelRatio || 1, 2);
		const factor = tier === "high" ? 1 : tier === "balanced" ? 0.82 : 0.66;
		return Math.max(0.6, Math.min(2, base * factor));
	}

	private particleScaleFor(tier: Tier): number{
		return tier === "high" ? 1 : tier === "balanced" ? 0.78 : 0.55;
	}

	private setTier(tier: Tier, force = false): void{
		const idx = QUALITY_TIERS.indexOf(tier);
		const curIdx = QUALITY_TIERS.indexOf(this.tier);
		if (!force && idx === curIdx) return;
		this.tier = tier;
		this.resolution = this.computeResolution(tier);
		this.particleScale = this.particleScaleFor(tier);
		this.lastTierChange = performance.now();
		this.badWindows = 0;
		this.goodWindows = 0;
		if (this.app){
			this.app.renderer.resize(window.innerWidth, window.innerHeight, this.resolution);
			this.renderer.resize(window.innerWidth, window.innerHeight);
			this.trialRenderer.resize(window.innerWidth, window.innerHeight);
		}
	}

	private applyRuntimeSettings(applyAudio: boolean): void{
		const s = this.save.settings;
		this.input.soarMode = s.soarMode;
		this.input.keys = {...s.keys};
		this.ui.applyBodySettings(s);
		this.ui.refreshKeyLabels();
		if (applyAudio) this.audio.setVolumes(s);
		setLanguage(s.language);
		this.ui.applyLanguage(false);
	}

	settingsChanged(): void{
		const s = this.save.settings;
		this.applyRuntimeSettings(true);
		if (!this.audio.isUnlocked) this.audio.setVolumes(s);
		if (s.quality !== "auto") this.setTier(s.quality);
		this.schedulePersist();
		if (this.mode === "story" || this.mode === "showcase"){
			this.updateHudNow();
		}
	}

	private qualityGovernor(dt: number, now: number): void{
		if (this.save.settings.quality !== "auto") return;
		if (dt > 0.12) { // tab switch or hitch: ignore that window
			this.govTime = 0;
			this.govFrames = 0;
			return;
		}
		this.govTime += dt;
		this.govFrames++;
		if (this.govTime < 0.65) return;
		const avgMs = (this.govTime / Math.max(1, this.govFrames)) * 1000;
		this.govTime = 0;
		this.govFrames = 0;
		if (avgMs >= 2 && avgMs < this.bestFrameMs) this.bestFrameMs = avgMs;
		const idx = QUALITY_TIERS.indexOf(this.tier);
		const badMs = Math.max(20, this.bestFrameMs * 1.7);
		const goodMs = Math.max(13.5, this.bestFrameMs * 1.18);
		if (avgMs > badMs){
			this.goodWindows = 0;
			this.badWindows++;
			if (this.badWindows >= 2 && idx < QUALITY_TIERS.length - 1 && now - this.lastTierChange > 800){
				this.setTier(QUALITY_TIERS[idx + 1]);
			}
		} else if (avgMs < goodMs){
			this.badWindows = 0;
			this.goodWindows++;
			if (this.goodWindows >= 12 && idx > 0 && now - this.lastTierChange > 14000){
				this.setTier(QUALITY_TIERS[idx - 1]);
			}
		} else {
			this.badWindows = 0;
			this.goodWindows = Math.max(0, this.goodWindows - 1);
		}
	}

	private handleResize(): void{
		if (!this.app || !this.renderer) return;
		const w = window.innerWidth, h = window.innerHeight;
		try{
			this.app.renderer.resize(w, h, this.resolution);
		} catch{ /* ignore resize errors during teardown */ }
		this.renderer.resize(w, h);
		this.trialRenderer.resize(w, h);
	}

	// -----------------------------------------------------------------------
	// Persistence
	// -----------------------------------------------------------------------

	private persistNow(): void{
		if (this.persistTimer !== null){
			window.clearTimeout(this.persistTimer);
			this.persistTimer = null;
		}
		storeSave(this.save);
	}

	private schedulePersist(delay = 220): void{
		if (this.persistTimer !== null) window.clearTimeout(this.persistTimer);
		this.persistTimer = window.setTimeout(() => {
			this.persistTimer = null;
			storeSave(this.save);
		}, delay);
	}

	private savePlayerPosition(): void{
		if (this.mode !== "story" || !this.activeWorld) return;
		const rt = this.activeWorld.realms[this.activeWorld.currentRealm];
		if (!rt) return;
		this.save.player = {realm: rt.def.id, x: Math.round(this.activeWorld.player.x), y: Math.round(this.activeWorld.player.y)};
	}

	// -----------------------------------------------------------------------
	// Title & story transitions
	// -----------------------------------------------------------------------

	private audioTrackForRealm(): TrackName{
		if (!this.activeWorld) return "title";
		if (this.activeWorld.showcase) return "verdant";
		const def = this.activeWorld.realms[this.activeWorld.currentRealm].def;
		if (def.hub) return this.save.world.eggs.lantern ? "legacy" : "hub";
		return def.id as TrackName;
	}

	private refreshAudioForRealm(): void{
		if (this.mode === "story" || this.mode === "showcase" || this.mode === "arcade"){
			this.audio.setTrack(this.audioTrackForRealm());
			this.audio.setProgress(this.activeWorld.arcade ? 0.65 : this.activeWorld.realmProgress(this.activeWorld.currentRealm));
		}
	}

	private showRealmBanner(): void{
		const world = this.activeWorld;
		const rt = world.realms[world.currentRealm];
		if (!rt) return;
		const now = performance.now();
		if (now - this.lastBannerAt < 1800) return;
		this.lastBannerAt = now;
		const def = rt.def;
		const line = rt.restored && !def.hub ? t(`realm.${def.id}.restoredLine`) : t(`realm.${def.id}.line`);
		this.ui.showBanner(realmName(def.id), line, {restored: rt.restored && !def.hub});
	}

	// -----------------------------------------------------------------------
	// Arcade modes (Classic / Reaction Rush / Endless) and realm progression
	// -----------------------------------------------------------------------

	private wireRunOverlays(): void{
		const bind = (id: string, fn: () => void): void => {
			document.getElementById(id)?.addEventListener("click", () => {
				this.audio.sfx("ui");
				fn();
			});
		};
		bind("realm-next", () => {
			const next = this.pendingRealmNext;
			this.hideRunOverlays();
			this.overlayOpen = false;
			if (next !== null) this.jumpToRealm(next);
		});
		bind("realm-stay", () => {
			this.hideRunOverlays();
			this.overlayOpen = false;
		});
		bind("realm-title", () => {
			this.hideRunOverlays();
			this.overlayOpen = false;
			this.returnToTitle();
		});
		bind("arcade-next", () => {
			const s = this.arcadeSession;
			this.hideRunOverlays();
			this.overlayOpen = false;
			if (s && s.nextLevel !== null) this.startArcade(s.kind, s.nextLevel);
		});
		bind("arcade-replay", () => {
			const s = this.arcadeSession;
			this.hideRunOverlays();
			this.overlayOpen = false;
			if (s) this.startArcade(s.kind, s.level);
		});
		bind("arcade-exit", () => {
			this.hideRunOverlays();
			this.overlayOpen = false;
			this.returnToTitle();
		});
	}

	private hideRunOverlays(): void{
		document.getElementById("realm-complete")?.classList.add("is-hidden");
		document.getElementById("arcade-complete")?.classList.add("is-hidden");
		document.body.classList.remove("overlay-on");
	}

	private jumpToRealm(runtimeIndex: number): void{
		const world = this.activeWorld;
		const rt = world?.realms[runtimeIndex];
		if (!world || !rt) return;
		const x = rt.def.startX + 180;
		const y = 560;
		world.placeAt(x, y);
		this.save.player = {realm: rt.def.id, x: Math.round(x), y: Math.round(y)};
		this.realmEnteredAt = performance.now();
		this.persistNow();
		this.showRealmBanner();
		this.updateHudNow();
	}

	private showRealmComplete(runtimeIndex: number): void{
		const world = this.activeWorld;
		if (!world || world.arcade || world.showcase) return;
		const rt = world.realms[runtimeIndex];
		const nextRt = world.realms[runtimeIndex + 1];
		if (!rt || !nextRt) return;
		this.pendingRealmNext = runtimeIndex + 1;
		const title = document.getElementById("rc-title");
		const body = document.getElementById("rc-body");
		if (title) title.textContent = t("realmComplete.titleLine", {realm: realmName(rt.def.id)});
		if (body) body.textContent = world.allRestored()
			? t("realmComplete.bodyFinal")
			: t("realmComplete.body", {
				time: formatDuration((performance.now() - this.realmEnteredAt) / 1000),
				restored: world.restoredCount()
			});
		this.ui.setOverlay(null);
		document.getElementById("realm-complete")?.classList.remove("is-hidden");
		document.body.classList.add("overlay-on");
		this.overlayOpen = true;
		this.audio.sfx("finish");
	}

	private rushComplete(s: ArcadeSession): boolean{
		const def = RUSH_LEVELS[Math.max(0, Math.min(RUSH_LEVELS.length - 1, s.level - 1))];
		if (!def) return false;
		if (def.anyBloom) return s.bloomReached;
		return def.required.every(r => s.achieved.has(r));
	}

	private rushGoalsText(s: ArcadeSession): string{
		const def = RUSH_LEVELS[Math.max(0, Math.min(RUSH_LEVELS.length - 1, s.level - 1))];
		if (!def) return "";
		if (def.anyBloom) return `${t("arcade.bloomGoal")} ${s.bloomReached ? "✓" : "…"}`;
		return def.required.map(r => `${reactionName(r)} ${s.achieved.has(r) ? "✓" : "…"}`).join(" · ");
	}

	private arcadeHud(s: ArcadeSession): {
		realmId: string; nameOverride: string; lineOverride: string; flow: number;
		speed: number; maxSpeed: number; motes: number; reactions: number; elapsed: string;
		aura: AuraId | null; seals: {active: boolean}[];
	}{
		const world = s.world;
		const realmId = world.realms[world.currentRealm]?.def.id ?? "hub";
		const flow = world.player.flow;
		const meters = {
			speed: Math.round(world.currentSpeed), maxSpeed: Math.round(world.maxSpeed),
			motes: world.motes, reactions: world.reactions, elapsed: formatDuration(world.time)
		};
		if (s.kind === "classic"){
			const target = CLASSIC_TARGETS[Math.max(0, Math.min(CLASSIC_TARGETS.length - 1, s.level - 1))];
			return {
				realmId, flow, ...meters, aura: world.player.aura, seals: [],
				nameOverride: t("arcade.classic.name", {level: s.level, total: CLASSIC_TARGETS.length}),
				lineOverride: t("arcade.classic.line", {target, score: flow})
			};
		}
		if (s.kind === "rush"){
			const def = RUSH_LEVELS[Math.max(0, Math.min(RUSH_LEVELS.length - 1, s.level - 1))];
			const seals = def.anyBloom ? [{active: s.bloomReached}] : def.required.map(r => ({active: s.achieved.has(r)}));
			return {
				realmId, flow, ...meters, aura: world.player.aura, seals,
				nameOverride: t("arcade.rush.name", {level: s.level, total: RUSH_LEVELS.length}),
				lineOverride: t("arcade.rush.line", {goals: this.rushGoalsText(s)})
			};
		}
		return {
			realmId, flow, ...meters, aura: world.player.aura, seals: [],
			nameOverride: t("arcade.endless.name"),
			lineOverride: t("arcade.endless.line", {score: flow, best: this.save.arcade.bestEndless})
		};
	}

	private recordArcadeReaction(name: string): void{
		const s = this.arcadeSession;
		if (!s || s.ended) return;
		const info = reactionInfo(name);
		s.achieved.add(name);
		if (info.type === "bloom" || name === "Flamebloom" || name === "Shockbloom" || name === "Wildgrowth" || name === "Surgebloom"){
			s.bloomReached = true;
		}
		this.updateHudNow();
	}

	private checkArcadeProgress(): void{
		const s = this.arcadeSession;
		if (!s || s.ended) return;
		const flow = s.world.player.flow;
		if (s.kind === "classic"){
			this.save.arcade.classicBest = Math.max(this.save.arcade.classicBest, flow);
			const target = CLASSIC_TARGETS[Math.max(0, Math.min(CLASSIC_TARGETS.length - 1, s.level - 1))];
			if (flow >= target) this.finishArcade(s);
		} else if (s.kind === "rush"){
			this.save.arcade.rushBest = Math.max(this.save.arcade.rushBest, flow);
			if (this.rushComplete(s)) this.finishArcade(s);
		} else {
			this.save.arcade.bestEndless = Math.max(this.save.arcade.bestEndless, flow);
		}
	}

	private finishArcade(s: ArcadeSession): void{
		if (s.ended) return;
		s.ended = true;
		const total = s.kind === "classic" ? CLASSIC_TARGETS.length : RUSH_LEVELS.length;
		const next = s.level < total ? s.level + 1 : null;
		s.nextLevel = next;
		if (s.kind === "classic"){
			this.save.arcade.classicBest = Math.max(this.save.arcade.classicBest, s.world.player.flow);
			if (next !== null) this.save.arcade.classicLevel = Math.max(this.save.arcade.classicLevel, next);
		} else {
			this.save.arcade.rushBest = Math.max(this.save.arcade.rushBest, s.world.player.flow);
			if (next !== null) this.save.arcade.rushLevel = Math.max(this.save.arcade.rushLevel, next);
		}
		this.persistNow();
		const modeName = s.kind === "classic" ? t("title.classic") : t("title.rush");
		const reactionList = [...s.achieved];
		const title = document.getElementById("arcade-title");
		const kicker = document.getElementById("arcade-kicker");
		const body = document.getElementById("arcade-body");
		const nextBtn = document.getElementById("arcade-next");
		if (kicker) kicker.textContent = t("arcade.kicker");
		if (title) title.textContent = next !== null
			? t("arcade.clearTitle", {mode: modeName})
			: t("arcade.finalTitle", {mode: modeName});
		if (body){
			const stats = t("arcade.body", {
				score: s.world.player.flow,
				time: formatDuration((performance.now() - s.startedAt) / 1000),
				reactions: reactionList.length
			});
			body.textContent = next !== null ? stats : `${t("arcade.allClear", {mode: modeName})} ${stats}`;
		}
		nextBtn?.classList.toggle("is-hidden", next === null);
		this.ui.setOverlay(null);
		document.getElementById("arcade-complete")?.classList.remove("is-hidden");
		document.body.classList.add("overlay-on");
		this.overlayOpen = true;
		this.audio.sfx("finish");
		this.renderer.fxFinish();
	}

	startArcade(kind: ArcadeKind, levelOverride?: number): void{
		this.audio.unlock();
		this.ui.closeAllModals();
		this.ui.setOverlay(null);
		this.hideRunOverlays();
		this.overlayOpen = false;
		if (this.photo) this.exitPhoto();
		this.ui.setRestoring(false);
		this.ui.hideEggPopup();
		this.ui.setShowcasePrompt(null);
		this.ui.showInscription(null);
		this.trialSession = null;
		const total = kind === "classic" ? CLASSIC_TARGETS.length : kind === "rush" ? RUSH_LEVELS.length : 1;
		const savedLevel = kind === "classic" ? this.save.arcade.classicLevel : kind === "rush" ? this.save.arcade.rushLevel : 1;
		const level = Math.max(1, Math.min(total, Math.round(levelOverride ?? savedLevel)));
		// Arcade runs use a throwaway, fully restored snapshot so the arena is colourful and free
		// of Stillness hazards, and so they can never disturb story restoration.
		const snapshot = defaultWorldSnapshot();
		for (const rt of Object.values(snapshot.realms)){
			rt.restored = true;
			rt.nodes = rt.nodes.map(() => true);
		}
		const world = new World(REALMS, snapshot, {x: ARCADE_START_X, y: 560, arcade: true});
		this.arcadeSession = {
			kind, world, level, achieved: new Set<string>(), bloomReached: false,
			startedAt: performance.now(), ended: false, nextLevel: null
		};
		this.storyWorld = world;
		this.activeWorld = world;
		this.acc = 0;
		this.pendingWeave = false;
		this.trialSession = null;
		this.showcaseStage = "";
		this.lastInscription = "";
		this.ui.setShowcasePrompt(null);
		this.ui.hideBanner();
		this.renderer.trailId = "songline";
		this.renderer.setWorld(world);
		this.mode = "arcade";
		this.ui.setMode("arcade", true, false);
		this.updateHudNow();
		const hud = this.arcadeHud(this.arcadeSession);
		this.lastBannerAt = -1e9;
		this.ui.showBanner(hud.nameOverride, hud.lineOverride, {duration: 4200});
		this.refreshAudioForRealm();
		this.persistNow();
	}

	private goTitle(): void{
		this.ui.closeAllModals();
		this.ui.setOverlay(null);
		this.hideRunOverlays();
		this.overlayOpen = false;
		this.arcadeSession = null;
		this.pendingRealmNext = null;
		this.pendingWeave = false;
		this.ui.hideEggPopup();
		if (this.photo) this.exitPhoto();
		this.ui.setRestoring(false);
		this.trialSession = null;
		this.mode = "title";
		// Always rebuild from the save snapshot so resets and past runs can never leak in.
		this.storyWorld = new World(REALMS, this.save.world, {x: 420, y: 520});
		this.storyWorld.enterAttract();
		this.storyWorld.drainEvents();
		this.activeWorld = this.storyWorld;
		this.acc = 0;
		this.renderer.trailId = this.save.trail;
		this.renderer.setWorld(this.storyWorld);
		this.ui.setMode("title", false, false);
		this.ui.setHud(null);
		this.ui.hideBanner();
		this.ui.showInscription(null);
		this.ui.setShowcasePrompt(null);
		this.audio.setTrack("title");
		this.showcaseStage = "";
		this.updateRadiant();
		this.persistNow();
	}

	private startStoryAtSave(): void{
		this.ui.closeAllModals();
		this.ui.setOverlay(null);
		this.overlayOpen = false;
		if (this.photo) this.exitPhoto();
		const pos = this.save.player;
		const x = clamp(Number.isFinite(pos.x) ? pos.x : 420, 40, WORLD_WIDTH - 90);
		const y = clamp(Number.isFinite(pos.y) ? pos.y : 540, Y_MIN, Y_MAX);
		this.save.started = true;
		this.storyWorld = new World(REALMS, this.save.world, {x, y});
		this.storyWorld.drainEvents();
		this.activeWorld = this.storyWorld;
		this.arcadeSession = null;
		this.pendingRealmNext = null;
		this.pendingWeave = false;
		this.realmEnteredAt = performance.now();
		this.acc = 0;
		this.renderer.trailId = this.save.trail;
		this.renderer.setWorld(this.storyWorld);
		this.mode = "story";
		this.ui.setMode("story", true, false);
		this.refreshAudioForRealm();
		this.updateHudNow();
		this.lastBannerAt = -1e9;
		this.showRealmBanner();
		this.persistNow();
		this.updateRadiant();
	}

	private updateRadiant(): void{
		const on = (this.mode === "story" || this.mode === "title") && !!this.activeWorld && !this.activeWorld.showcase && this.activeWorld.allRestored();
		document.body.classList.toggle("world-radiant", on);
	}

	private startNewJourney(): void{
		resetJourney(this.save);
		this.save.started = true;
		this.save.player = {realm: "hub", x: 420, y: 540};
		this.renderer.trailId = this.save.trail;
		this.persistNow();
		this.startStoryAtSave();
		this.ui.toast(t("toast.newJourney"), {tone: "gold", icon: "sparkle"});
	}

	titleAction(action: "continue" | "new" | "classic" | "rush" | "endless" | "trials" | "showcase" | "atlas" | "settings" | "photo"): void{
		this.audio.unlock();
		switch (action){
			case "continue":
				this.startStoryAtSave();
				break;
			case "classic":
			case "rush":
			case "endless":
				this.startArcade(action);
				break;
			case "new":
				if (this.save.started){
					this.ui.openConfirm({
						body: t("confirm.newJourney"), confirmLabel: t("title.new"), danger: true,
						onConfirm: () => {
							this.renderer.trailId = "songline";
							this.startNewJourney();
						}
					});
				} else {
					this.startNewJourney();
				}
				break;
			case "trials":
				this.openTrialLobbyFromTitle();
				break;
			case "showcase":
				this.startShowcase();
				break;
			case "atlas":
				this.ui.openAtlas("atlas");
				break;
			case "settings":
				this.ui.openSettings();
				break;
			case "photo":
				this.enterPhoto();
				break;
		}
	}

	onOldWays(): void{
		this.triggerOldWays();
	}

	private triggerOldWays(): void{
		if (this.mode !== "title") return;
		this.prismT = 30;
		if (!this.wasPrism){
			this.wasPrism = true;
			this.ui.setPrism(true);
		}
		this.audio.unlock();
		this.audio.sfx("prism");
		this.ui.lightAllSigils();
		this.ui.showEggPopup({
			kicker: t("toast.eggFound"), title: t("egg.oldWays.title"), body: t("egg.oldWays.body"),
			unlock: t("page.oldWays.title"), color: "#ffd98a"
		});
		if (!this.save.world.eggs.oldWays){
			this.save.world.eggs.oldWays = true;
			if (!this.save.pages.includes("oldWays")) this.save.pages.push("oldWays");
			this.persistNow();
		}
	}

	// -----------------------------------------------------------------------
	// Showcase
	// -----------------------------------------------------------------------

	private startShowcase(): void{
		this.ui.closeAllModals();
		this.ui.setOverlay(null);
		this.overlayOpen = false;
		if (this.photo) this.exitPhoto();
		const def = createShowcaseRealm();
		const state = defaultWorldSnapshot([def]);
		const world = new World([def], state, {showcase: true, x: 200, y: 560});
		world.drainEvents();
		this.activeWorld = world;
		this.acc = 0;
		this.renderer.trailId = "songline";
		this.renderer.setWorld(world);
		this.mode = "showcase";
		this.ui.setMode("showcase", true, false);
		this.ui.hideBanner();
		this.ui.setHud(null);
		this.ui.showInscription(null);
		this.showcaseStage = "";
		this.bannerHideAt = 0;
		this.audio.setTrack("verdant");
		this.audio.setProgress(world.realmProgress(0));
		this.updateHudNow();
	}

	private updateShowcasePrompt(world: World): void{
		if (world.finished || this.overlayOpen){
			if (this.showcaseStage !== "__done__"){
				this.showcaseStage = "__done__";
				this.ui.setShowcasePrompt(null);
			}
			return;
		}
		if (performance.now() < this.bannerHideAt){
			if (this.showcaseStage !== "__banner__"){
				this.showcaseStage = "__banner__";
				this.ui.setShowcasePrompt(null);
			}
			return;
		}
		let key: string | null;
		const rt = world.realms[0];
		const nodes = rt.nodes;
		if (world.restoring){
			key = null;
		} else if (rt.restored){
			key = world.player.x >= world.worldWidth - 1250 ? "showcase.p5" : "showcase.p4";
		} else if (nodes.every(n => n.active)){
			key = "showcase.p3";
		} else if (world.player.x < 980 && !nodes[0].active && world.player.aura === null){
			key = "showcase.p0";
		} else if (!nodes[0].active){
			key = "showcase.p1";
		} else {
			key = "showcase.p2";
		}
		const stage = key ?? "";
		if (stage === this.showcaseStage) return;
		this.showcaseStage = stage;
		this.ui.setShowcasePrompt(key ? t(key) : null);
	}

	// -----------------------------------------------------------------------
	// Photo mode
	// -----------------------------------------------------------------------

	enterPhoto(): void{
		if (this.photo) return;
		this.photo = true;
		this.ui.setPhotoMode(true);
	}

	private exitPhoto(): void{
		if (!this.photo) return;
		this.photo = false;
		this.ui.setPhotoMode(false);
	}

	async photoCapture(): Promise<void>{
		try{
			if (!this.app) throw new Error("no renderer");
			const dataUrl = await this.app.renderer.extract.base64(this.app.stage);
			const a = document.createElement("a");
			a.href = dataUrl;
			a.download = `mnemorinne-${Date.now()}.png`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			this.ui.toast(t("photo.captured"), {tone: "gold"});
		} catch (err){
			console.warn("Screenshot failed", err);
			this.ui.toast(t("photo.failed"), {tone: "warn"});
		}
	}

	// -----------------------------------------------------------------------
	// Bridge actions
	// -----------------------------------------------------------------------

	setTrail(trail: TrailId): void{
		if (!this.save.trailsUnlocked.includes(trail)) return;
		this.save.trail = trail;
		if (this.mode === "story" || this.mode === "title") this.renderer.trailId = trail;
		this.persistNow();
		this.ui.toast(t("toast.trailSet", {trail: t(`trail.${trail}`)}), {tone: "gold"});
		this.ui.refreshModal();
	}

	fastTravel(realmId: string): void{
		const def = REALMS.find(r => r.id === realmId);
		if (!def) return;
		const restored = REALMS.map(r => this.save.world.realms[r.id]?.restored === true);
		if (!realmUnlocked(def.index, restored)) return;
		const tx = def.hub ? 420 : def.startX + 430;
		const ty = def.hub ? 540 : 560;
		this.save.player = {realm: def.id, x: tx, y: ty};
		this.save.started = true;
		this.ui.closeAllModals();
		if (this.mode === "story" && this.activeWorld === this.storyWorld){
			this.storyWorld.placeAt(tx, ty);
			this.storyWorld.drainEvents();
			this.realmEnteredAt = performance.now();
			this.acc = 0;
			this.persistNow();
			this.refreshAudioForRealm();
			this.lastBannerAt = -1e9;
			this.showRealmBanner();
			this.updateHudNow();
		} else {
			this.persistNow();
			this.startStoryAtSave();
		}
	}

	openAtlas(tab?: AtlasTab): void{
		this.ui.openAtlas(tab);
	}

	openSettings(): void{
		this.ui.openSettings();
	}

	openPause(): void{
		if (this.mode === "story" || this.mode === "showcase" || this.mode === "trial" || this.mode === "arcade"){
			this.ui.openPause();
		}
	}

	overlayClosed(): void{
		this.overlayOpen = false;
	}

	returnToTitle(): void{
		if (this.mode === "story") this.savePlayerPosition();
		if (this.photo) this.exitPhoto();
		this.goTitle();
	}

	leaveTrial(): void{
		if (this.photo) this.exitPhoto();
		this.goTitle();
	}

	// -----------------------------------------------------------------------
	// Story / showcase stepping and events
	// -----------------------------------------------------------------------

	private consumeSteps(active: boolean, dt: number): {steps: number; alpha: number}{
		if (!active) return {steps: 0, alpha: 1};
		this.acc += dt;
		let n = Math.floor(this.acc / STEP + 1e-9);
		if (n > MAX_STEPS){
			n = MAX_STEPS;
			this.acc = 0;
		} else {
			this.acc -= n * STEP;
		}
		const alpha = clamp(this.acc / STEP, 0, 1);
		return {steps: n, alpha};
	}

	private stepWorldMode(dt: number, active: boolean, sample: ReturnType<InputManager["sample"]>): number{
		const {steps, alpha} = this.consumeSteps(active, dt);
		const world = this.activeWorld;
		if (sample.weave) this.pendingWeave = true;
		const castOnFirst = this.pendingWeave;
		if (steps > 0) this.pendingWeave = false;
		for (let i = 0; i < steps; i++){
			world.step(STEP, {
				soar: sample.soar, dive: sample.dive, left: sample.left, right: sample.right,
				weave: i === 0 && castOnFirst, directY: sample.directY
			});
		}
		const events = world.drainEvents();
		if (events.length){
			for (const ev of events) this.handleWorldEvent(ev, world);
		}
		return alpha;
	}

	private handleWorldEvent(ev: WorldEvent, world: World): void{
		switch (ev.type){
			case "collect": {
				this.audio.sfx("collect", ev.element);
				this.renderer.fxCollect(ev.x, ev.y, elHex(ev.element));
				break;
			}
			case "reaction": {
				const rule = ev.rule;
				const info = reactionInfo(rule.name);
				if (world.arcade) this.recordArcadeReaction(rule.name);
				const bonusText = rule.multiplier !== undefined ? `×${rule.multiplier}` : `+${rule.bonus}`;
				let isNew = false;
				if (!world.showcase){
					isNew = !this.save.discovered.reactions.includes(rule.name);
					if (isNew){
						this.save.discovered.reactions.push(rule.name);
						this.persistNow();
						if (rule.bloom || info.type === "bloom"){
							this.ui.toast(t("toast.newBloom", {name: reactionName(rule.name)}), {tone: "gold", icon: "sparkle"});
						} else {
							this.ui.toast(t("toast.newReaction", {name: reactionName(rule.name)}), {tone: "gold", icon: "sparkle"});
						}
					}
				}
				this.audio.sfx("reaction", rule.name);
				this.renderer.fxReaction(rule, ev.x, ev.y);
				this.ui.showReaction({
					name: rule.name,
					type: rule.bloom ? "bloom" : info.type,
					bonusText,
					pairs: `${elementName(rule.a)} → ${elementName(rule.b)}`,
					colorHex: elHex(rule.b as ElementId),
					bloom: !!rule.bloom,
					isNew
				});
				break;
			}
			case "weave": {
				this.audio.sfx("weave");
				this.renderer.fxWeave(ev.x, ev.y, ev.aura);
				break;
			}
			case "node": {
				const rt = world.realms[ev.realmRuntime];
				if (!rt) break;
				const node = rt.nodes[ev.nodeIndex];
				let color = 0xffe4a8;
				if (node){
					if (node.def.kind === "aura"){
						const el = isElement(node.def.req as AuraId) ? node.def.req as ElementId : "Flora";
						color = ELEMENT_BY_ID[el].color;
					} else {
						const chord = chordForReaction(node.def.req);
						color = ELEMENT_BY_ID[chord[1]].color;
					}
				}
				this.audio.sfx("node");
				this.renderer.fxNode(ev.x, ev.y, color);
				const activeCount = rt.nodes.filter(n => n.active).length;
				this.ui.toast(t("toast.nodeAwake", {a: activeCount, b: rt.nodes.length}), {tone: "gold", icon: "star"});
				if (!world.showcase) this.persistNow();
				break;
			}
			case "heartDenied": {
				this.audio.sfx("deny");
				this.renderer.fxHeartDenied(ev.x, ev.y);
				break;
			}
			case "restoreStart": {
				const rt = world.realms[ev.realmRuntime];
				if (!rt) break;
				const def = rt.def;
				const color = ELEMENT_BY_ID[def.element].color;
				this.renderer.fxRestoreStart(ev.x, ev.y, color);
				this.audio.playCue("restore");
				const p = this.renderer.worldToScreen(ev.x, ev.y);
				const rx = (p.x / Math.max(1, window.innerWidth)) * 100;
				const ry = (p.y / Math.max(1, window.innerHeight)) * 100;
				this.ui.setRestoring(true, rx, ry, rgba(def.palette.groundAccent, 0.55));
				this.ui.showBanner(realmName(def.id), t("banner.restoring"), {});
				this.lastBannerAt = performance.now();
				this.bannerHideAt = performance.now() + 3200;
				this.ui.hideEggPopup();
				break;
			}
			case "restoreEnd": {
				const rt = world.realms[ev.realmRuntime];
				if (!rt) break;
				const def = rt.def;
				const color = ELEMENT_BY_ID[def.element].color;
				const hx = def.heart?.x ?? world.player.x;
				const hy = def.heart?.y ?? world.player.y;
				this.renderer.fxRestoreEnd(hx, hy, color);
				this.ui.setRestoring(false);
				this.ui.showBanner(realmName(def.id), t(`realm.${def.id}.restoredLine`), {restored: true, duration: 4200});
				this.lastBannerAt = performance.now();
				this.bannerHideAt = performance.now() + 4300;
				this.ui.toast(t("toast.realmRestored", {realm: realmName(def.id)}), {tone: "gold", icon: "heart"});
				if (world.showcase){
					this.audio.sfx("finish");
				} else {
					this.save.player = {realm: def.id, x: Math.round(world.player.x), y: Math.round(world.player.y)};
					this.persistNow();
					const nextRt = world.realms[ev.realmRuntime + 1];
					if (nextRt){
						this.ui.toast(t("toast.nextUnlocked", {realm: realmName(nextRt.def.id)}), {tone: "gold", icon: "sparkle"});
						this.showRealmComplete(ev.realmRuntime);
					}
					const allDone = world.allRestored();
					this.updateRadiant();
					if (allDone && !this.save.flags.endingSeen){
						this.save.flags.endingSeen = true;
						this.persistNow();
						window.setTimeout(() => {
							if (this.mode === "story" && !this.ui.hasModal && !this.photo){
								this.overlayOpen = true;
								this.ui.setOverlay("ending");
							}
						}, 1500);
					}
				}
				break;
			}
			case "realmEnter": {
				if (world.showcase) break;
				if (world.arcade){
					this.refreshAudioForRealm();
					this.updateHudNow();
					break;
				}
				this.realmEnteredAt = performance.now();
				this.refreshAudioForRealm();
				this.showRealmBanner();
				this.savePlayerPosition();
				this.schedulePersist(400);
				break;
			}
			case "egg": {
				if (world.showcase) break;
				const egg: StoryEgg = ev.egg;
				this.grantEgg(egg, ev.x, ev.y);
				break;
			}
			case "vineOpen": {
				this.renderer.fxVineOpen(ev.x, ev.y);
				this.audio.sfx("collect", "Flora");
				if (!world.showcase) this.persistNow();
				break;
			}
			case "hint": {
				const params: Record<string, string | number> = {...(ev.params ?? {})};
				if (typeof params.element === "string") params.element = elementName(params.element);
				if (typeof params.reaction === "string") params.reaction = reactionName(params.reaction);
				this.ui.toast(t(ev.key, params), {tone: ev.key === "hint.vine" || ev.key === "hint.heartWeave" ? "gold" : "plain"});
				this.audio.sfx("hint");
				break;
			}
			case "hushNudge": {
				this.renderer.fxHushNudge(ev.x, ev.y);
				this.ui.hushPulse();
				this.audio.sfx("deny");
				break;
			}
			case "shieldBlock": {
				this.renderer.fxShieldBlock(ev.x, ev.y);
				this.audio.sfx("reaction", "Stoneguard");
				break;
			}
			case "finish": {
				if (world.showcase && world === this.activeWorld){
					this.showcaseStage = "__done__";
					this.ui.setShowcasePrompt(null);
					this.overlayOpen = true;
					this.ui.setOverlay("showcase-complete");
					this.audio.sfx("finish");
					this.renderer.fxFinish();
				}
				break;
			}
		}
	}

	private grantEgg(egg: StoryEgg, x: number, y: number): void{
		const page: PageId = egg;
		if (!this.save.pages.includes(page)) this.save.pages.push(page);
		const trail = PAGE_TRAIL[page];
		if (trail && !this.save.trailsUnlocked.includes(trail)) this.save.trailsUnlocked.push(trail);
		this.persistNow();

		const colors: Record<StoryEgg, string> = {firstSpark: "#ffffff", gopher: "#ffd27a", lantern: "#ffcf6a", aurora: "#c59bff"};
		this.renderer.fxEgg(x, y, hexToNum(colors[egg]));
		this.ui.showEggPopup({
			kicker: t("toast.eggFound"),
			title: t(`egg.${egg}.title`),
			body: t(`egg.${egg}.body`),
			unlock: t(`egg.${egg}.unlock`),
			color: colors[egg]
		});
		if (egg === "firstSpark"){
			this.audio.playCue("first_spark");
		} else if (egg === "gopher"){
			this.audio.playCue("gopher");
		} else if (egg === "aurora"){
			this.audio.playCue("aurora");
			this.auroraT = 10;
			if (!this.wasAurora){
				this.wasAurora = true;
				this.ui.setAurora(true);
			}
		} else if (egg === "lantern"){
			this.audio.sfx("egg");
			const def = this.activeWorld.realms[this.activeWorld.currentRealm].def;
			if (def.hub) this.refreshAudioForRealm();
		}
	}

	// -----------------------------------------------------------------------
	// HUD
	// -----------------------------------------------------------------------

	private updateHudNow(): void{
		if (this.mode === "arcade" && this.arcadeSession){
			this.ui.setHud(this.arcadeHud(this.arcadeSession));
			return;
		}
		if (this.mode === "story" || this.mode === "showcase"){
			const world = this.activeWorld;
			if (!world) return;
			const rt = world.realms[world.currentRealm];
			if (!rt) return;
			const def = rt.def;
			const seals: {active: boolean; isHeart?: boolean; ready?: boolean; restored?: boolean; locked?: boolean}[] = [];
			if (!def.hub){
				for (const n of rt.nodes) seals.push({active: n.active});
				const ready = rt.nodes.every(n => n.active) && !rt.restored && world.realmUnlocked(rt);
				seals.push({active: rt.restored, isHeart: true, ready, restored: rt.restored, locked: !world.realmUnlocked(rt)});
			}
			const meters = {
				speed: Math.round(world.currentSpeed), maxSpeed: Math.round(world.maxSpeed),
				motes: world.motes, reactions: world.reactions, elapsed: formatDuration(world.time)
			};
			this.ui.setHud(world.showcase
				? {
					realmId: def.id, nameOverride: `${realmName(def.id)} · ${t("showcase.badge")}`,
					lineOverride: t("showcase.hudLine"), flow: world.player.flow, ...meters, aura: world.player.aura, seals
				}
				: {realmId: def.id, flow: world.player.flow, ...meters, aura: world.player.aura, seals});
		} else {
			this.ui.setHud(null);
		}
	}

	private updateTrialHud(): void{
		const ts = this.trialSession;
		if (!ts) return;
		const sim = ts.sim;
		const remaining = Math.max(0, TRIAL_TICKS - sim.tick) / TRIAL_HZ;
		const total = Math.ceil(remaining);
		const time = `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
		this.ui.setTrialHud({
			score: sim.score, time, aura: sim.aura, collected: sim.collected, reactionTotal: sim.reactionTotal,
			modeLabel: ts.daily ? t("trial.hudDaily") : t("trial.hudFree"), seed: ts.seed, low: remaining <= 10
		});
	}

	// -----------------------------------------------------------------------
	// Flow Trials
	// -----------------------------------------------------------------------

	private localBoard(trialId: string): TrialBoardRow[]{
		const rows = this.save.trial.localLeaderboard[trialId] ?? [];
		return rows.slice(0, 25).map(r => ({name: r.name, score: r.score}));
	}

	private openTrialLobbyFromTitle(): void{
		const date = utcDateString();
		const local = localDaily(date);
		this.lobby = {
			online: false,
			daily: {trialId: local.trialId, seed: local.seed, date, source: "local"},
			playerName: this.save.trial.name,
			board: this.localBoard(local.trialId),
			boardScope: "local",
			personalBest: this.save.trial.localBests[local.trialId]?.score ?? null,
			loading: true
		};
		this.ui.openTrialLobby(this.lobby, () => this.goTitle());
		void this.fetchLobbyOnline();
	}

	private async fetchLobbyOnline(): Promise<void>{
		const daily = await this.apiGet<Record<string, unknown>>("/api/v1/daily");
		const trialId = pickString(daily, ["trialId", "trial_id", "id"]);
		const seed = pickNumber(daily, ["seed"]);
		if (!daily || !trialId || seed === null || seed === 0){
			this.online = false;
			if (this.lobby){
				this.lobby.online = false;
				this.lobby.loading = false;
				this.ui.updateTrialLobby(this.lobby);
			}
			return;
		}
		this.online = true;
		const date = pickString(daily, ["date"]) ?? utcDateString();
		const serverDaily = {trialId, seed: normalizeSeed(seed), date, source: "server" as const};
		const board = await this.fetchBoard(trialId);
		if (!this.lobby) return;
		this.lobby = {
			...this.lobby,
			online: true,
			loading: false,
			daily: serverDaily,
			board: board ?? this.localBoard(trialId),
			boardScope: board ? "online" : "local",
			personalBest: this.save.trial.localBests[trialId]?.score ?? null
		};
		if (this.ui.topModalKind === "trial-lobby") this.ui.updateTrialLobby(this.lobby);
	}

	private async fetchBoard(trialId: string): Promise<TrialBoardRow[] | null>{
		const json = await this.apiGet<unknown>(`/api/v1/leaderboard?trialId=${encodeURIComponent(trialId)}`);
		if (json === null) return null;
		const root = rec(json);
		let list: unknown = Array.isArray(json) ? json : (root?.entries ?? root?.leaderboard ?? root?.scores ?? root?.data ?? root?.results ?? null);
		if (rec(list)) list = (rec(list) as Record<string, unknown>).entries ?? (rec(list) as Record<string, unknown>).scores ?? null;
		if (!Array.isArray(list)) return [];
		const rows: TrialBoardRow[] = [];
		for (const item of list){
			const r = rec(item);
			if (!r) continue;
			const name = pickString(r, ["name", "playerName", "player_name", "player"]) ?? "Wanderer";
			const score = pickNumber(r, ["score", "clientScore", "client_score", "best", "points"]);
			if (score === null) continue;
			rows.push({name: name.slice(0, 24), score: Math.round(score)});
		}
		rows.sort((a, b) => b.score - a.score);
		return rows.slice(0, 25);
	}

	refreshLobby(): void{
		if (!this.lobby) return;
		this.lobby.online = this.online;
		this.lobby.loading = true;
		this.ui.updateTrialLobby(this.lobby);
		void this.fetchLobbyOnline();
	}

	setTrialName(name: string): void{
		const clean = (name || "").trim().slice(0, 16) || "Wanderer";
		this.save.trial.name = clean;
		this.schedulePersist(120);
		if (this.lobby) this.lobby.playerName = clean;
	}

	startDailyTrial(): void{
		const daily = this.lobby?.daily;
		if (!daily) return;
		this.startTrial({seed: daily.seed, trialId: daily.trialId, daily: true, date: daily.date});
	}

	startFreeTrial(seed: number): void{
		const s = normalizeSeed(seed);
		this.startTrial({seed: s, trialId: `free-${s}`, daily: false});
	}

	private startTrial(opts: {seed: number; trialId: string; daily: boolean; date?: string}): void{
		this.ui.closeAllModals();
		this.ui.setOverlay(null);
		this.overlayOpen = false;
		if (this.photo) this.exitPhoto();
		this.finishedToken++;
		this.trialSession = {
			sim: new TrialSim(opts.seed), seed: opts.seed, trialId: opts.trialId, daily: opts.daily, date: opts.date, finished: false
		};
		this.trialPrevY = 360;
		this.acc = 0;
		this.trialRenderer.clearPending();
		this.mode = "trial";
		this.ui.setMode("trial", false, true);
		this.ui.setHud(null);
		this.ui.hideEggPopup();
		this.ui.setShowcasePrompt(null);
		this.ui.showInscription(null);
		this.ui.setRestoring(false);
		this.audio.setTrack("trial");
		this.audio.setProgress(0);
		this.audio.sfx("ui");
		this.updateTrialHud();
	}

	private stepTrial(dt: number, active: boolean, sample: ReturnType<InputManager["sample"]>): number{
		const ts = this.trialSession;
		if (!ts) return 1;
		if (ts.finished) return 1;
		const {steps, alpha} = this.consumeSteps(active, dt);
		const sim = ts.sim;
		for (let i = 0; i < steps && !sim.done; i++){
			this.trialPrevY = sim.y;
			sim.step(sample.soar);
			if (sim.lastCollected){
				this.trialRenderer.queueCollect(sim.lastCollected);
				this.audio.sfx("collect", sim.lastCollected);
			}
			if (sim.lastReaction){
				this.trialRenderer.queueReaction(sim.lastReaction);
				this.audio.sfx("reaction", sim.lastReaction);
			}
		}
		this.updateTrialHud();
		if (sim.done){
			this.finishTrial();
		}
		return alpha;
	}

	private finishTrial(): void{
		const ts = this.trialSession;
		if (!ts || ts.finished) return;
		ts.finished = true;
		const sim = ts.sim;
		const snap: TrialResult = sim.snapshot();
		const name = (this.save.trial.name || "Wanderer").trim() || "Wanderer";
		const at = Date.now();

		const lb = [...(this.save.trial.localLeaderboard[ts.trialId] ?? [])];
		const entry = {name, score: snap.score, at};
		lb.push(entry);
		lb.sort((a, b) => b.score - a.score || a.at - b.at);
		this.save.trial.localLeaderboard[ts.trialId] = lb.slice(0, 25);
		const prevBest = this.save.trial.localBests[ts.trialId]?.score ?? -1;
		if (snap.score > prevBest) this.save.trial.localBests[ts.trialId] = {score: snap.score, at};
		this.persistNow();

		const localBoard = this.localBoard(ts.trialId);
		const localRank = Math.max(1, localBoard.findIndex(r => r.name === name && r.score === snap.score) + 1);
		const result: TrialResultData = {
			trialId: ts.trialId, daily: ts.daily, seed: ts.seed, date: ts.date,
			score: snap.score, collected: snap.collected, reactionTotal: snap.reactionTotal, reactions: snap.reactions,
			rank: localRank, board: localBoard, boardScope: "local", submit: this.online ? "pending" : "local",
			shareUrl: null, playerName: name
		};
		ts.result = result;
		this.ui.openTrialResult(result, () => this.goTitle());
		this.audio.sfx("finish");
		if (this.online) void this.submitTrialResult(ts, snap.inputs, localRank);
	}

	private async submitTrialResult(ts: TrialSession, inputs: string, localRank: number): Promise<void>{
		const result = ts.result;
		if (!result) return;
		const res = await this.apiPost("/api/v1/scores", {
			trialId: ts.trialId, name: result.playerName, inputs, clientScore: result.score, seed: ts.seed
		});
		if (ts !== this.trialSession || ts.result !== result) return;
		if (!res.ok){
			result.submit = "local";
			result.rank = localRank;
			this.ui.updateTrialResult(result);
			return;
		}
		const rankFromServer = pickNumber(rec(res.data), ["rank"]);
		const board = await this.fetchBoard(ts.trialId);
		if (ts !== this.trialSession || ts.result !== result) return;
		result.submit = "ok";
		if (board && board.length){
			result.board = board;
			result.boardScope = "online";
			const idx = board.findIndex(r => r.name === result.playerName && r.score === result.score);
			result.rank = rankFromServer ?? (idx >= 0 ? idx + 1 : null);
		} else {
			result.rank = rankFromServer ?? localRank;
		}
		if (location.protocol === "http:" || location.protocol === "https:"){
			const params = new URLSearchParams({name: result.playerName, score: String(result.score), trial: ts.trialId});
			result.shareUrl = `${location.origin}/share/result?${params.toString()}`;
		}
		this.ui.updateTrialResult(result);
	}

	replayTrial(): void{
		const ts = this.trialSession;
		if (!ts) return;
		this.ui.closeAllModals();
		this.startTrial({seed: ts.seed, trialId: ts.trialId, daily: ts.daily, date: ts.date});
	}

	backToLobby(): void{
		if (this.photo) this.exitPhoto();
		this.trialSession = null;
		this.ui.closeAllModals();
		this.goTitle();
		// goTitle resets the modal stack and clears the session; reopen the lobby on the title world.
		this.openTrialLobbyFromTitle();
	}

	closeTrialToTitle(): void{
		if (this.photo) this.exitPhoto();
		this.goTitle();
	}

	async shareTrial(): Promise<void>{
		const url = this.trialSession?.result?.shareUrl ?? null;
		if (!url){
			this.ui.toast(t("trial.shareUnavailable"), {tone: "warn"});
			return;
		}
		try{
			await navigator.clipboard.writeText(url);
			this.ui.toast(t("trial.shareCopied"), {tone: "gold"});
		} catch{
			window.prompt(t("trial.share"), url);
		}
	}

	private async apiGet<T>(path: string, timeoutMs = 2800): Promise<T | null>{
		try{
			const ctrl = new AbortController();
			const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
			const res = await fetch(path, {signal: ctrl.signal, headers: {Accept: "application/json"}, cache: "no-store"});
			window.clearTimeout(timer);
			if (!res.ok) return null;
			const ct = res.headers.get("content-type") ?? "";
			if (!ct.toLowerCase().includes("json")) return null;
			return await res.json() as T;
		} catch{
			return null;
		}
	}

	private async apiPost(path: string, body: unknown): Promise<{ok: boolean; data: unknown}>{
		try{
			const ctrl = new AbortController();
			const timer = window.setTimeout(() => ctrl.abort(), 4000);
			const res = await fetch(path, {
				method: "POST", signal: ctrl.signal,
				headers: {"Content-Type": "application/json", Accept: "application/json"},
				body: JSON.stringify(body)
			});
			window.clearTimeout(timer);
			if (!res.ok) return {ok: false, data: null};
			let data: unknown = null;
			try{ data = await res.json(); }catch{ /* empty body is fine */ }
			return {ok: true, data};
		} catch{
			return {ok: false, data: null};
		}
	}

	// -----------------------------------------------------------------------
	// Resets
	// -----------------------------------------------------------------------

	resetJourney(): void{
		resetJourney(this.save);
		this.persistNow();
		this.renderer.trailId = this.save.trail;
		if (this.overlayOpen){ this.overlayOpen = false; this.ui.setOverlay(null); }
		this.goTitle();
		this.ui.toast(t("settings.saved"), {tone: "plain"});
	}

	resetAll(): void{
		const prefersReduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const fresh = createDefaultSave(prefersReduced);
		// Preserve the original creation timestamp for a stable identity.
		fresh.createdAt = this.save.createdAt;
		this.save = fresh;
		this.persistNow();
		this.audio.setVolumes(fresh.settings);
		this.applyRuntimeSettings(false);
		if (fresh.settings.quality === "auto") this.setTier(this.initialTier(), true);
		else this.setTier(fresh.settings.quality, true);
		this.renderer.trailId = fresh.trail;
		this.ui.applyLanguage(false);
		if (this.overlayOpen){ this.overlayOpen = false; this.ui.setOverlay(null); }
		this.goTitle();
	}

	// -----------------------------------------------------------------------
	// Main loop
	// -----------------------------------------------------------------------

	private frame = (nowMs: number): void => {
		requestAnimationFrame(this.frame);
		if (!this.booted) return;
		const now = nowMs / 1000;
		let dtRaw = this.lastNow > 0 ? now - this.lastNow : 1 / 60;
		this.lastNow = now;
		if (!(dtRaw > 0)) dtRaw = 1 / 60;
		const dtClamped = Math.min(dtRaw, 0.25);
		const vis = Math.min(dtRaw, 0.1);

		// FPS counters and the auto quality governor
		this.fpsTime += dtClamped;
		this.fpsFrames++;
		if (this.fpsTime >= 0.5){
			this.fpsValue = this.fpsFrames / this.fpsTime;
			this.msValue = (this.fpsTime / this.fpsFrames) * 1000;
			this.fpsTime = 0;
			this.fpsFrames = 0;
		}
		this.qualityGovernor(dtRaw, performance.now());
		if (this.save.settings.fpsOverlay){
			this.fpsTextTime += dtClamped;
			if (this.fpsTextTime >= 0.25){
				this.fpsTextTime = 0;
				this.ui.setFps(`${this.fpsValue.toFixed(1)} fps · ${this.msValue.toFixed(1)} ms\nquality ${this.tier} · dpr ${this.resolution.toFixed(2)} · fx ${this.particleScale.toFixed(2)}\n${this.mode}${this.ui.hasModal ? " · paused" : ""}`);
			}
		}

		const modalOpen = this.ui.hasModal;
		const simPaused = modalOpen || this.overlayOpen || this.photo || document.hidden;
		const inPlayMode = this.mode === "story" || this.mode === "showcase" || this.mode === "trial" || this.mode === "arcade";
		this.input.enabled = inPlayMode && !simPaused;
		// Story/showcase/arcade: drag or hold the cursor/finger to fly the collector directly. Flow
		// Trials keep the deterministic single-bit hold-to-soar control used by the Go verifier.
		this.input.directSteer = this.mode === "story" || this.mode === "showcase" || this.mode === "arcade";
		const sample = this.input.sample();

		const opts: RenderOpts = {
			reducedMotion: this.save.settings.reducedMotion,
			highContrast: this.save.settings.highContrast,
			particleScale: this.particleScale,
			photoSafe: this.save.settings.photoSafe,
			screenShake: this.save.settings.screenShake && !this.save.settings.reducedMotion && !this.save.settings.photoSafe,
			prismT: this.prismT,
			titleMode: this.mode === "title"
		};

		// decrement cosmetic timers
		if (this.prismT > 0){
			this.prismT = Math.max(0, this.prismT - vis);
			if (this.prismT === 0 && this.wasPrism){
				this.wasPrism = false;
				this.ui.setPrism(false);
			}
		}
		if (this.auroraT > 0){
			this.auroraT = Math.max(0, this.auroraT - vis);
			if (this.auroraT === 0 && this.wasAurora){
				this.wasAurora = false;
				this.ui.setAurora(false);
			}
		}

		// audio ducking for modals / overlays / photo mode
		const duck = (modalOpen || this.overlayOpen || this.photo) ? 1 : 0;
		if (duck !== this.lastDuck){
			this.lastDuck = duck;
			this.audio.setDuck(duck);
		}

		let alpha = 1;
		if (this.mode === "title"){
			const active = !modalOpen && !document.hidden;
			alpha = this.stepWorldMode(dtClamped, active, {soar: false, dive: false, left: false, right: false, weave: false, directY: null});
		} else if (this.mode === "story" || this.mode === "showcase" || this.mode === "arcade"){
			alpha = this.stepWorldMode(dtClamped, !simPaused, sample);
			this.afterWorldFrame(vis, simPaused);
		} else if (this.mode === "trial"){
			alpha = this.stepTrial(dtClamped, !simPaused, sample);
		}

		// render every rAF
		const trialOpts: TrialRenderOpts = opts;
		if (this.mode === "trial" && this.trialSession){
			this.renderer.root.visible = false;
			this.trialRenderer.root.visible = true;
			this.trialRenderer.render(this.trialSession.sim, this.trialPrevY, alpha, vis, trialOpts);
		} else {
			this.trialRenderer.root.visible = false;
			this.renderer.root.visible = true;
			this.renderer.render(this.activeWorld, alpha, vis, opts);
		}
		// Draw immediately after the scene updates, once per requestAnimationFrame.
		this.app.render();
	}

	private afterWorldFrame(vis: number, paused: boolean): void{
		const world = this.activeWorld;
		if (!world) return;

		// Arcade win conditions are evaluated after every stepped frame.
		if (this.mode === "arcade" && !paused) this.checkArcadeProgress();

		// HUD refresh (~10 Hz)
		this.hudAcc += vis;
		if (this.hudAcc >= 0.1){
			this.hudAcc = 0;
			this.updateHudNow();
		}

		// Audio mixing follows the active realm's restoration progress
		this.audioAcc += vis;
		if (this.audioAcc >= 0.2){
			this.audioAcc = 0;
			this.audio.setProgress(world.arcade ? 0.65 : world.realmProgress(world.currentRealm));
		}

		// Showcase prompt
		if (this.mode === "showcase" && !paused){
			this.updateShowcasePrompt(world);
		}

		// Heartroot inscription near the First Spark alcove
		if (this.mode === "story" && !paused){
			const fs = REALMS[1].eggs.firstSpark;
			let inscription = "";
			if (fs){
				const dx = Math.abs(world.player.x - fs.x);
				const dy = Math.abs(world.player.y - fs.y);
				if (dx < 300 && dy < 190) inscription = t("egg.firstSpark.inscription");
			}
			if (inscription !== this.lastInscription){
				this.lastInscription = inscription;
				this.ui.showInscription(inscription || null);
			}
		} else if (this.lastInscription !== ""){
			this.lastInscription = "";
			this.ui.showInscription(null);
		}

		// Autosave position (throttled) in story mode
		if (this.mode === "story" && !paused){
			this.saveAcc += vis;
			if (this.saveAcc >= 1.5){
				this.saveAcc = 0;
				this.savePlayerPosition();
				this.schedulePersist(300);
			}
		}
	}
}
