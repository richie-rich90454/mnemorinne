import {
	BLOOM_REACTIONS, ELEMENT_IDS, FIRST_ORDER_REACTIONS, isElement, REACTIONS,
	reactionInfo, type AuraId, type ElementId
} from "../core/elements";
import {applyStaticI18n, elementName, getLanguage, reactionName, realmName, setLanguage, t, type Lang} from "../core/i18n";
import {REALMS, realmUnlocked} from "../core/realms";
import {PAGES, TRAILS, type SaveData, type TrailId} from "../core/save";
import {normalizeSeed, randomSeed} from "../core/trial";
import type {AudioEngine} from "./audio";
import {iconSvg, starIcon} from "./icons";
import type {BindAction, InputManager} from "./input";

export type Mode = "boot" | "title" | "story" | "showcase" | "trial" | "arcade";
export type AtlasTab = "atlas" | "songbook" | "guide";

export interface RealmHudInfo{
	realmId: string;
	nameOverride?: string;
	lineOverride?: string;
	flow: number;
	speed: number;
	maxSpeed: number;
	motes: number;
	reactions: number;
	elapsed: string;
	aura: AuraId | null;
	seals: {active: boolean; isHeart?: boolean; ready?: boolean; restored?: boolean; locked?: boolean}[];
}

export interface TrialHudInfo{
	score: number;
	time: string;
	aura: AuraId | null;
	collected: number;
	reactionTotal: number;
	modeLabel: string;
	seed: number;
	low: boolean;
}

export interface TrialBoardRow{
	name: string;
	score: number;
}

export interface TrialLobbyData{
	online: boolean;
	daily: {trialId: string; date: string; seed: number; source: "server" | "local"};
	playerName: string;
	board: TrialBoardRow[];
	boardScope: "online" | "local";
	personalBest: number | null;
	loading: boolean;
	notice?: string;
}

export interface TrialResultData{
	trialId: string;
	daily: boolean;
	seed: number;
	date?: string;
	score: number;
	collected: number;
	reactionTotal: number;
	reactions: Record<string, number>;
	rank: number | null;
	board: TrialBoardRow[];
	boardScope: "online" | "local";
	submit: "pending" | "ok" | "local";
	shareUrl: string | null;
	playerName: string;
}

export interface EggPopupData{
	kicker: string;
	title: string;
	body: string;
	unlock: string;
	color?: string;
}

export interface UiBridge{
	readonly input: InputManager;
	readonly audio: AudioEngine;
	readonly save: SaveData;
	getMode(): Mode;
	currentRealmId(): string | null;
	titleAction(action: "continue" | "new" | "classic" | "rush" | "endless" | "trials" | "showcase" | "atlas" | "settings" | "photo"): void;
	onOldWays(): void;
	fastTravel(realmId: string): void;
	setTrail(trail: TrailId): void;
	settingsChanged(): void;
	resetJourney(): void;
	resetAll(): void;
	openAtlas(tab?: AtlasTab): void;
	openSettings(): void;
	openPause(): void;
	enterPhoto(): void;
	returnToTitle(): void;
	leaveTrial(): void;
	startDailyTrial(): void;
	startFreeTrial(seed: number): void;
	replayTrial(): void;
	backToLobby(): void;
	shareTrial(): void;
	setTrialName(name: string): void;
	refreshLobby(): void;
	closeTrialToTitle(): void;
	photoCapture(): void;
	overlayClosed(): void;
}

interface ConfirmOptions{
	body: string;
	confirmLabel?: string;
	cancelLabel?: string;
	danger?: boolean;
	onConfirm: () => void;
}

interface StackEntry{
	kind: "atlas" | "settings" | "pause" | "confirm" | "trial-lobby" | "trial-result";
	data?: ConfirmOptions | TrialLobbyData | TrialResultData;
	onClose?: () => void;
}

const KEY_LABELS: Record<string, string> = {
	Space: "Space", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
	Enter: "Enter", Escape: "Esc", Tab: "Tab", ShiftLeft: "Shift", ShiftRight: "Shift",
	ControlLeft: "Ctrl", ControlRight: "Ctrl", AltLeft: "Alt", AltRight: "Alt",
	Backspace: "⌫", Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'",
	BracketLeft: "[", BracketRight: "]", Backquote: "`", Minus: "-", Equal: "="
};

export function keyLabel(code: string): string{
	if (KEY_LABELS[code]) return KEY_LABELS[code];
	if (code.startsWith("Key")) return code.slice(3);
	if (code.startsWith("Digit")) return code.slice(5);
	if (code.startsWith("Numpad")) return "Num" + code.slice(6);
	return code;
}

function esc(s: string): string{
	return s.replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c] as string));
}
function $(id: string): HTMLElement{
	const el = document.getElementById(id);
	if (!el) throw new Error(`Missing element #${id}`);
	return el;
}

export class GameUI{
	private host!: UiBridge;
	private readonly stack: StackEntry[] = [];
	private atlasTab: AtlasTab = "atlas";
	private lobbyData: TrialLobbyData | null = null;
	private resultData: TrialResultData | null = null;
	private freeSeed = randomSeed();
	private listeningBind: BindAction | null = null;
	private lastFocus: HTMLElement | null = null;
	private bannerTimer: number | null = null;
	private reactionTimer: number | null = null;
	private eggTimer: number | null = null;
	private photoHintTimer: number | null = null;
	private hushTimer: number | null = null;
	private sigilSeq: string[] = [];

	private readonly modalRoot = $("modal-root");
	private readonly modalPanel = $("modal-panel");
	private readonly hudEl = $("hud");
	private readonly trialHudEl = $("trial-hud");
	private readonly constellationEl = $("constellation");
	private readonly reactionEl = $("reaction-pop");
	private readonly toastsEl = $("toasts");
	private readonly eggEl = $("egg-pop");
	private readonly inscriptionEl = $("inscription");
	private readonly showcaseChip = $("showcase-chip");
	private readonly photoHint = $("photo-hint");
	private readonly fpsEl = $("fps-overlay");
	private readonly bannerEl = $("realm-banner");

	private lastAuraKey = "";
	private lastTrialAura = "";
	private lastSealsKey = "__init__";
	private lastRealmKey = "";

	constructor(){
		$("brand-sigil").innerHTML = iconSvg("heart", 22);
		$("gh-star").innerHTML = starIcon(15);
		this.buildConstellation();
		this.wireTitle();
		this.wireModal();
		this.wireTouchAndOverlays();
		this.wireEscape();
		this.wireHudToggle();
		this.syncHeaderHeight();
		this.modalRoot.setAttribute("aria-hidden", "true");
		this.reactionEl.setAttribute("aria-hidden", "true");
	}

	/** Keeps overlay offsets (HUD, banner, modals, float HUD) aligned with the solid header bar. */
	private syncHeaderHeight(): void{
		const header = document.querySelector<HTMLElement>(".site-header");
		if (!header) return;
		const apply = (): void => {
			const h = Math.ceil(header.getBoundingClientRect().height);
			if (h > 0) document.documentElement.style.setProperty("--header-h", `${h}px`);
		};
		apply();
		if (typeof ResizeObserver === "function") new ResizeObserver(apply).observe(header);
		window.addEventListener("resize", apply);
		window.addEventListener("load", apply);
	}

	private wireHudToggle(): void{
		const toggle = $("hud-toggle");
		// On touch screens and compact windows the journey panel starts as a compact Flow/Speed
		// strip so it never crowds the flight; tapping expands the full controls and stat meters.
		const compact = (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) || window.innerWidth <= 1024;
		const sync = (): void => {
			document.body.classList.toggle("hud-expanded", compact && !this.hudEl.classList.contains("is-collapsed"));
		};
		if (compact){
			this.hudEl.classList.add("is-collapsed");
			toggle.setAttribute("aria-expanded", "false");
		}
		sync();
		toggle.addEventListener("click", () => {
			const collapsed = this.hudEl.classList.toggle("is-collapsed");
			toggle.setAttribute("aria-expanded", String(!collapsed));
			sync();
			this.host?.audio.sfx("ui");
		});
	}

	attach(host: UiBridge): void{
		this.host = host;
		this.applyLanguage(false);
		this.refreshTitle();
	}

	// -----------------------------------------------------------------------
	// Title
	// -----------------------------------------------------------------------

	private buildConstellation(): void{
		this.constellationEl.innerHTML = ELEMENT_IDS.map(id => `<button type="button" class="sigil-btn" data-sigil="${id}" title="${esc(elementName(id))}" aria-label="${esc(elementName(id))}" style="color: ${this.sigilColor(id)}">${iconSvg(id, 16)}</button>`).join("");
		this.constellationEl.addEventListener("click", e => {
			const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sigil]");
			if (!btn) return;
			this.tapSigil(btn.dataset.sigil as ElementId, btn);
		});
	}

	private sigilColor(id: ElementId): string{
		return {"Pyra": "#ff6a4d", "Aqua": "#62bfff", "Voltis": "#c57bff", "Flora": "#6fe08a", "Glacia": "#9fe9f4", "Terra": "#ffc470", "Aero": "#a5ead4"}[id];
	}

	private tapSigil(id: ElementId, btn: HTMLButtonElement): void{
		if (this.host.getMode() !== "title" || this.hasModal) return;
		this.host.audio.sfx("ui");
		const expected = ELEMENT_IDS[this.sigilSeq.length];
		if (id === expected){
			this.sigilSeq.push(id);
			btn.classList.add("is-lit");
			if (this.sigilSeq.length === ELEMENT_IDS.length){
				this.sigilSeq = [];
				window.setTimeout(() => this.clearSigils(900), 600);
				this.host.onOldWays();
			}
		} else {
			this.clearSigils(0);
			if (id === ELEMENT_IDS[0]){
				this.sigilSeq = [id];
				btn.classList.add("is-lit");
			}
		}
	}

	private clearSigils(delay: number): void{
		const clear = (): void => {
			this.sigilSeq = [];
			this.constellationEl.querySelectorAll(".sigil-btn").forEach(b => b.classList.remove("is-lit"));
		};
		if (delay > 0) window.setTimeout(clear, delay);
		else clear();
	}

	lightAllSigils(): void{
		this.constellationEl.querySelectorAll<HTMLElement>(".sigil-btn").forEach((b, i) => {
			window.setTimeout(() => {
				b.classList.add("is-lit");
				window.setTimeout(() => b.classList.remove("is-lit"), 1600);
			}, i * 70);
		});
	}

	private wireTitle(): void{
		$("btn-continue").addEventListener("click", () => {
			this.host.audio.sfx("ui");
			const s = this.host.save;
			this.host.titleAction(s.started ? "continue" : "new");
		});
		$("btn-new").addEventListener("click", () => {
			this.host.audio.sfx("ui");
			this.host.titleAction("new");
		});
		$("btn-classic").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("classic"); });
		$("btn-rush").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("rush"); });
		$("btn-endless").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("endless"); });
		$("btn-trials").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("trials"); });
		$("btn-showcase").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("showcase"); });
		$("btn-atlas").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("atlas"); });
		$("btn-settings").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("settings"); });
		$("btn-photo").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.titleAction("photo"); });
	}

	refreshTitle(): void{
		if (!this.host) return;
		const s = this.host.save;
		const primary = $("btn-continue");
		const label = primary.querySelector(".btn-label")!;
		const arrow = primary.querySelector(".btn-arrow")!;
		const started = s.started;
		label.textContent = started ? t("title.continue") : t("title.begin");
		(arrow as HTMLElement).style.display = started ? "" : "none";
		primary.setAttribute("aria-label", `${label.textContent} — ${t("brand.title")}`);
		$("btn-new").classList.toggle("is-hidden", !started);
		$("btn-new").setAttribute("aria-hidden", started ? "false" : "true");
		this.constellationEl.querySelectorAll<HTMLButtonElement>("[data-sigil]").forEach(b => {
			const id = b.dataset.sigil as ElementId;
			b.title = elementName(id);
			b.setAttribute("aria-label", elementName(id));
		});
	}

	// -----------------------------------------------------------------------
	// Mode & language
	// -----------------------------------------------------------------------

	setMode(mode: Mode, hudVisible = false, trialVisible = false): void{
		document.body.dataset.mode = mode;
		this.hudEl.classList.toggle("is-hidden", !hudVisible);
		this.trialHudEl.classList.toggle("is-hidden", !trialVisible);
		if (mode === "title"){
			// Resets and returns from modals can land here while the document is already in title
			// mode, so the primary button needs an unconditional refresh.
			this.refreshTitle();
		}
	}

	applyLanguage(rerender = true): void{
		applyStaticI18n(document);
		document.documentElement.lang = getLanguage() === "zh" ? "zh-CN" : "en";
		document.title = t("doc.title");
		$("hud-toggle").setAttribute("aria-label", t("hud.toggle"));
		this.refreshTitle();
		this.refreshKeyLabels();
		this.lastAuraKey = "";
		this.lastTrialAura = "";
		this.lastSealsKey = "__init__";
		this.lastRealmKey = "";
		if (rerender && this.hasModal) this.renderModal();
	}

	private changeLanguage(lang: Lang): void{
		this.host.save.settings.language = lang;
		setLanguage(lang);
		this.applyLanguage(true);
		this.host.settingsChanged();
	}

	refreshKeyLabels(): void{
		if (!this.host) return;
		const keys = this.host.save.settings.keys;
		$("aura-key").textContent = keyLabel(keys.weave);
		$("hud-hint-weave").textContent = keyLabel(keys.weave);
	}

	// -----------------------------------------------------------------------
	// HUD
	// -----------------------------------------------------------------------

	setHud(info: RealmHudInfo | null): void{
		if (!info){
			this.hudEl.classList.add("is-hidden");
			return;
		}
		this.hudEl.classList.remove("is-hidden");
		const realmKey = `${info.realmId}|${info.nameOverride ?? ""}|${info.lineOverride ?? ""}`;
		if (this.lastRealmKey !== realmKey){
			this.lastRealmKey = realmKey;
			$("hud-realm-name").textContent = info.nameOverride ?? realmName(info.realmId);
			const def = REALMS.find(r => r.id === info.realmId);
			$("hud-objective").textContent = info.lineOverride ?? (def ? t(`realm.${def.id}.line`) : "");
		}
		const setText = (id: string, text: string): void => {
			const el = $(id);
			if (el.textContent !== text) el.textContent = text;
		};
		const flowStr = String(info.flow);
		setText("hud-flow-value", flowStr);
		setText("hud-mini-flow", flowStr);
		setText("hud-speed-value", String(info.speed));
		setText("hud-mini-speed", String(info.speed));
		setText("hud-max-speed", String(info.maxSpeed));
		setText("hud-motes-value", String(info.motes));
		setText("hud-reactions-value", String(info.reactions));
		setText("hud-time-value", info.elapsed);
		const speedPct = info.maxSpeed > 0 ? Math.max(0, Math.min(100, Math.round((info.speed / info.maxSpeed) * 100))) : 0;
		const speedFill = $("hud-speed-fill");
		speedFill.style.width = `${speedPct}%`;
		$("hud-speed-meter").setAttribute("aria-valuenow", String(speedPct));
		const miniFill = $("hud-mini-speed-fill");
		miniFill.style.width = `${speedPct}%`;

		const auraKey = info.aura ?? "none";
		if (auraKey !== this.lastAuraKey){
			this.lastAuraKey = auraKey;
			const chip = $("aura-chip");
			if (info.aura){
				const hex = auraHexCss(info.aura);
				chip.style.setProperty("--aura-color", hex);
				chip.classList.add("has-aura");
				$("aura-orb").innerHTML = iconSvg(info.aura, 21);
				const nameEl = $("aura-name");
				nameEl.textContent = isElement(info.aura) ? elementName(info.aura) : t(`aura.${info.aura}`);
				nameEl.removeAttribute("data-i18n");
			} else {
				chip.classList.remove("has-aura");
				chip.style.setProperty("--aura-color", "rgba(255,228,168,.72)");
				$("aura-orb").innerHTML = iconSvg("sparkle", 19);
				$("aura-name").textContent = t("aura.none");
			}
		}
		const sealsKey = info.seals.map(s => `${s.active ? 1 : 0}${s.isHeart ? "h" : ""}${s.ready ? "r" : ""}${s.restored ? "R" : ""}${s.locked ? "l" : ""}`).join("|");
		if (sealsKey !== this.lastSealsKey){
			this.lastSealsKey = sealsKey;
			const container = $("hud-seals");
			const row = document.getElementById("hud-seals-row");
			if (row) row.style.display = info.seals.length === 0 ? "none" : "";
			if (info.seals.length === 0){
				container.style.display = "none";
			} else {
				container.style.display = "";
				container.innerHTML = info.seals.map(s => {
					const cls = ["seal-pip"];
					if (s.isHeart) cls.push("is-heart");
					if (s.active) cls.push("is-on");
					if (s.ready) cls.push("is-ready");
					if (s.restored) cls.push("is-restored");
					if (s.locked) cls.push("is-locked");
					return `<span class="${cls.join(" ")}"></span>`;
				}).join('<span class="seal-sep" aria-hidden="true"></span>');
			}
		}
	}

	setTrialHud(info: TrialHudInfo): void{
		this.trialHudEl.classList.remove("is-hidden");
		const scoreEl = $("trial-score");
		const s = String(info.score);
		if (scoreEl.textContent !== s) scoreEl.textContent = s;
		const timeEl = $("trial-time");
		if (timeEl.textContent !== info.time) timeEl.textContent = info.time;
		timeEl.classList.toggle("is-low", info.low);
		const modeEl = $("trial-mode-label");
		const modeText = `${info.modeLabel} · #${info.seed}`;
		if (modeEl.textContent !== modeText) modeEl.textContent = info.modeLabel;
		const seedEl = $("trial-seed-label");
		const seedText = `#${info.seed}`;
		if (seedEl.textContent !== seedText) seedEl.textContent = seedText;
		const motesEl = $("trial-motes");
		if (motesEl.textContent !== String(info.collected)) motesEl.textContent = String(info.collected);
		const rxEl = $("trial-reactions");
		if (rxEl.textContent !== String(info.reactionTotal)) rxEl.textContent = String(info.reactionTotal);
		const key = info.aura ?? "none";
		if (key !== this.lastTrialAura){
			this.lastTrialAura = key;
			const chip = $("trial-aura-chip");
			if (info.aura){
				chip.style.setProperty("--aura-color", auraHexCss(info.aura));
				chip.classList.add("has-aura");
				$("trial-aura-orb").innerHTML = iconSvg(info.aura, 20);
				$("trial-aura-name").textContent = isElement(info.aura) ? elementName(info.aura) : t(`aura.${info.aura}`);
			} else {
				chip.classList.remove("has-aura");
				chip.style.setProperty("--aura-color", "rgba(255,228,168,.72)");
				$("trial-aura-orb").innerHTML = iconSvg("sparkle", 18);
				$("trial-aura-name").textContent = t("aura.none");
			}
		}
	}

	// -----------------------------------------------------------------------
	// Floating popups
	// -----------------------------------------------------------------------

	toast(text: string, opts: {tone?: "gold" | "warn" | "egg" | "plain"; icon?: string} = {}): void{
		const el = document.createElement("div");
		el.className = "toast" + (opts.tone === "gold" ? " is-gold" : opts.tone === "warn" ? " is-warn" : opts.tone === "egg" ? " is-egg" : "");
		if (opts.icon) el.innerHTML = `<span class="toast-key">${iconSvg(opts.icon, 18)}</span><span></span>`;
		const span = el.querySelector("span:last-child") ?? el;
		if (el.children.length === 0) el.textContent = text;
		else span.textContent = text;
		this.toastsEl.appendChild(el);
		while (this.toastsEl.children.length > 4) this.toastsEl.firstElementChild?.remove();
		window.setTimeout(() => el.remove(), 3850);
	}

	showBanner(name: string, line: string, opts: {restored?: boolean; duration?: number} = {}): void{
		$("rb-name").textContent = name;
		$("rb-line").textContent = line;
		this.bannerEl.classList.toggle("is-restored", !!opts.restored);
		this.bannerEl.classList.add("is-visible");
		if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
		this.bannerTimer = window.setTimeout(() => {
			this.bannerEl.classList.remove("is-visible");
			this.bannerTimer = null;
		}, opts.duration ?? 3600);
	}

	hideBanner(): void{
		this.bannerEl.classList.remove("is-visible");
		if (this.bannerTimer !== null){
			window.clearTimeout(this.bannerTimer);
			this.bannerTimer = null;
		}
	}

	showReaction(opts: {name: string; type: string; bonusText: string; pairs: string; colorHex: string; bloom: boolean; isNew: boolean}): void{
		const el = this.reactionEl;
		el.style.setProperty("--rc", opts.colorHex);
		el.innerHTML = `
			<span class="rp-name">${esc(reactionName(opts.name))}</span>
			<span class="rp-meta">
				<span class="rp-tag">${esc(t(`type.${opts.type}`))}</span>
				<span>${esc(opts.bonusText)}</span>
				${opts.bloom ? `<span class="rp-tag">${esc(t("atlas.blooms"))}</span>` : ""}
				${opts.isNew ? `<span class="rp-tag is-new">${esc(t("common.new"))}</span>` : ""}
			</span>
			<span class="rp-pairs">${esc(opts.pairs)}</span>`;
		el.classList.remove("is-visible");
		void el.offsetWidth;
		el.classList.add("is-visible");
		el.setAttribute("aria-hidden", "false");
		if (this.reactionTimer !== null) window.clearTimeout(this.reactionTimer);
		this.reactionTimer = window.setTimeout(() => {
			el.classList.remove("is-visible");
			el.setAttribute("aria-hidden", "true");
			this.reactionTimer = null;
		}, 2150);
	}

	showEggPopup(data: EggPopupData): void{
		const el = this.eggEl;
		el.style.setProperty("--rc", data.color ?? "#ffe6ad");
		el.innerHTML = `
			<span class="ep-kicker">${iconSvg("triangle", 15)}${esc(t("toast.eggFound"))}</span>
			<h3>${esc(data.title)}</h3>
			<p>${esc(data.body)}</p>
			<div class="ep-unlock">${esc(data.unlock)}</div>`;
		el.classList.remove("is-hidden");
		if (this.eggTimer !== null) window.clearTimeout(this.eggTimer);
		this.eggTimer = window.setTimeout(() => {
			el.classList.add("is-hidden");
			this.eggTimer = null;
		}, 6500);
	}

	hideEggPopup(): void{
		this.eggEl.classList.add("is-hidden");
		if (this.eggTimer !== null){
			window.clearTimeout(this.eggTimer);
			this.eggTimer = null;
		}
	}

	showInscription(text: string | null): void{
		if (text){
			if (this.inscriptionEl.textContent !== text) this.inscriptionEl.textContent = text;
			this.inscriptionEl.classList.remove("is-hidden");
		} else {
			this.inscriptionEl.classList.add("is-hidden");
		}
	}

	setShowcasePrompt(text: string | null): void{
		if (text){
			const el = $("showcase-text");
			if (el.textContent !== text) el.textContent = text;
			this.showcaseChip.classList.remove("is-hidden");
		} else {
			this.showcaseChip.classList.add("is-hidden");
		}
	}

	setOverlay(overlay: "showcase-complete" | "ending" | null): void{
		$("showcase-complete").classList.toggle("is-hidden", overlay !== "showcase-complete");
		$("ending-overlay").classList.toggle("is-hidden", overlay !== "ending");
		document.body.classList.toggle("overlay-on", overlay !== null);
	}

	// -----------------------------------------------------------------------
	// Screen effects / body classes
	// -----------------------------------------------------------------------

	setPhotoMode(on: boolean): void{
		document.body.classList.toggle("photo-on", on);
		if (on){
			this.photoHint.classList.remove("is-hidden", "is-faded");
			if (this.photoHintTimer !== null) window.clearTimeout(this.photoHintTimer);
			this.photoHintTimer = window.setTimeout(() => {
				this.photoHint.classList.add("is-faded");
			}, 3400);
		} else {
			this.photoHint.classList.add("is-hidden");
			if (this.photoHintTimer !== null) window.clearTimeout(this.photoHintTimer);
		}
	}

	photoHintFlash(text: string | null): void{
		if (text) this.toast(text, {tone: "plain"});
	}

	hushPulse(): void{
		document.body.classList.add("hush-hit");
		if (this.hushTimer !== null) window.clearTimeout(this.hushTimer);
		this.hushTimer = window.setTimeout(() => {
			document.body.classList.remove("hush-hit");
			this.hushTimer = null;
		}, 480);
	}

	setAurora(on: boolean): void{
		document.body.classList.toggle("aurora-on", on);
	}

	setPrism(on: boolean): void{
		document.body.classList.toggle("prism-on", on);
	}

	setRestoring(on: boolean, rxFrac = 50, ryFrac = 45, color = "rgba(255,224,150,.5)"): void{
		document.body.classList.toggle("restoring", on);
		const el = $("fx-restore");
		el.style.setProperty("--rx", `${Math.round(rxFrac)}%`);
		el.style.setProperty("--ry", `${Math.round(ryFrac)}%`);
		el.style.setProperty("--rc", color);
	}

	applyBodySettings(s: SaveData["settings"]): void{
		document.body.classList.toggle("reduced-motion", s.reducedMotion);
		document.body.classList.toggle("high-contrast", s.highContrast);
		document.body.classList.toggle("photo-safe", s.photoSafe);
		document.body.classList.toggle("fps-on", s.fpsOverlay);
		this.fpsEl.classList.toggle("is-hidden", !s.fpsOverlay);
	}

	setFps(text: string): void{
		if (this.fpsEl.textContent !== text) this.fpsEl.textContent = text;
	}

	announce(text: string): void{
		const el = $("sr-status");
		el.textContent = "";
		window.setTimeout(() => { el.textContent = text; }, 30);
	}

	// -----------------------------------------------------------------------
	// Modal plumbing
	// -----------------------------------------------------------------------

	get hasModal(): boolean{
		return this.stack.length > 0;
	}

	get topModalKind(): StackEntry["kind"] | null{
		return this.stack.length ? this.stack[this.stack.length - 1].kind : null;
	}

	private pushModal(entry: StackEntry): void{
		if (this.stack.length === 0) this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		this.stack.push(entry);
		this.renderModal();
	}

	closeTop(): void{
		const top = this.stack.pop();
		if (!top) return;
		if (this.stack.length === 0){
			this.hideModal();
		} else {
			this.renderModal();
		}
		top.onClose?.();
	}

	closeAllModals(): void{
		if (this.stack.length === 0) return;
		this.stack.length = 0;
		this.hideModal();
	}

	private hideModal(): void{
		this.modalRoot.classList.add("is-hidden");
		this.modalRoot.setAttribute("aria-hidden", "true");
		this.modalPanel.innerHTML = "";
		this.listeningBind = null;
		if (this.lastFocus && document.contains(this.lastFocus)){
			try{ this.lastFocus.focus({preventScroll: true}); }catch{ /* noop */ }
		}
		this.lastFocus = null;
	}

	openAtlas(tab?: AtlasTab): void{
		if (tab) this.atlasTab = tab;
		this.pushModal({kind: "atlas"});
	}

	openSettings(): void{
		this.pushModal({kind: "settings"});
	}

	openPause(): void{
		this.pushModal({kind: "pause"});
	}

	openConfirm(opts: ConfirmOptions): void{
		this.pushModal({kind: "confirm", data: opts});
	}

	openTrialLobby(data: TrialLobbyData, onClose?: () => void): void{
		this.lobbyData = data;
		this.freeSeed = randomSeed();
		this.stack.length = 0;
		this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		this.stack.push({kind: "trial-lobby", onClose});
		this.renderModal();
	}

	updateTrialLobby(data: TrialLobbyData): void{
		this.lobbyData = data;
		if (this.topModalKind === "trial-lobby") this.refreshModalPreservingInputs();
	}

	openTrialResult(data: TrialResultData, onClose?: () => void): void{
		this.resultData = data;
		this.stack.length = 0;
		this.stack.push({kind: "trial-result", data, onClose});
		this.renderModal();
	}

	updateTrialResult(data: TrialResultData): void{
		this.resultData = data;
		if (this.topModalKind === "trial-result" && this.stack.length){
			this.stack[this.stack.length - 1].data = data;
			this.refreshModalPreservingInputs();
		}
	}

	refreshModal(): void{
		if (this.hasModal) this.renderModal();
	}

	private refreshModalPreservingInputs(): void{
		const active = document.activeElement as HTMLElement | null;
		const activeId = active?.id ?? "";
		const selStart = active instanceof HTMLInputElement && active.type !== "range" && active.type !== "checkbox" ? active.selectionStart : null;
		this.renderModal(false);
		if (activeId){
			const el = document.getElementById(activeId) as HTMLInputElement | null;
			if (el){
				el.focus({preventScroll: true});
				if (selStart !== null && typeof el.setSelectionRange === "function" && (el.type === "text" || el.type === "number")){
					try{ el.setSelectionRange(selStart, selStart); }catch{ /* number inputs disallow */ }
				}
			}
		}
	}

	private renderModal(focus = true): void{
		const top = this.stack[this.stack.length - 1];
		if (!top){
			this.hideModal();
			return;
		}
		this.modalRoot.classList.remove("is-hidden");
		this.modalRoot.setAttribute("aria-hidden", "false");
		let narrow = false;
		let html = "";
		switch (top.kind){
			case "atlas": html = this.htmlAtlas(); break;
			case "settings": html = this.htmlSettings(); break;
			case "pause": html = this.htmlPause(); break;
			case "confirm": narrow = true; html = this.htmlConfirm(top.data as ConfirmOptions); break;
			case "trial-lobby": html = this.htmlTrialLobby(top.data as TrialLobbyData | undefined); break;
			case "trial-result": html = this.htmlTrialResult((top.data as TrialResultData | undefined) ?? this.resultData); break;
		}
		this.modalPanel.classList.toggle("is-narrow", narrow);
		this.modalPanel.innerHTML = html;
		if (focus){
			const target = this.modalPanel.querySelector<HTMLElement>("[data-autofocus]") ?? this.modalPanel;
			try{ target.focus({preventScroll: true}); }catch{ /* noop */ }
		}
	}

	private headerHtml(kicker: string, title: string, sub?: string): string{
		return `<header class="m-head">
			<div>
				<span class="m-kicker">${esc(kicker)}</span>
				<h2 class="m-title" id="modal-title">${esc(title)}</h2>
				${sub ? `<p class="m-sub">${esc(sub)}</p>` : ""}
			</div>
			<button type="button" class="m-close" data-action="close-modal" aria-label="${esc(t("settings.close"))}">✕</button>
		</header>`;
	}

	private closeFooter(extra = ""): string{
		return `<footer class="m-foot">${extra}<button type="button" class="btn btn-ghost btn-small" data-action="close-modal">${esc(t("settings.close"))}</button></footer>`;
	}

	// -----------------------------------------------------------------------
	// Atlas & Songbook
	// -----------------------------------------------------------------------

	private htmlAtlas(): string{
		const tab = this.atlasTab;
		const body = tab === "atlas" ? this.atlasTabHtml() : tab === "songbook" ? this.songbookHtml() : this.guideHtml();
		return `${this.headerHtml(t("title.atlas"), t("atlas.title"), t("atlas.subtitle"))}
			<div class="m-body">
				<div class="tabs" role="tablist">
					${(["atlas", "songbook", "guide"] as AtlasTab[]).map(id => `<button type="button" role="tab" aria-selected="${tab === id}" class="tab ${tab === id ? "is-active" : ""}" data-action="atlas-tab" data-tab="${id}">${esc(t(`atlas.tab.${id}`))}</button>`).join("")}
				</div>
				${body}
			</div>
			${this.closeFooter()}`;
	}

	private atlasTabHtml(): string{
		const save = this.host.save;
		const restored = REALMS.map(r => save.world.realms[r.id]?.restored === true);
		const discovered = new Set(save.discovered.reactions);
		const bloomsFound = BLOOM_REACTIONS.filter(r => discovered.has(r.name)).length;
		const currentId = this.host.getMode() === "story" ? this.host.currentRealmId() : null;
		const cards = REALMS.map(def => {
			const st = save.world.realms[def.id];
			const activeNodes = st ? st.nodes.filter(Boolean).length : 0;
			const total = def.nodes.length;
			const isRestored = def.hub || st?.restored === true;
			const unlocked = realmUnlocked(def.index, restored);
			const progress = def.hub ? 1 : isRestored ? 1 : total > 0 ? activeNodes / (total + 1) : 0;
			const pct = Math.round(progress * 100);
			const pal = def.palette;
			const status = def.hub ? t("atlas.restored") : isRestored ? t("atlas.restored") : unlocked ? t("atlas.dormant") : t("atlas.sealed");
			const statusCls = isRestored ? "is-restored" : unlocked ? "" : "is-sealed";
			let btn: string;
			if (currentId === def.id){
				btn = `<button type="button" class="btn btn-ghost btn-small rc-btn is-disabled" disabled>${esc(t("atlas.here"))}</button>`;
			} else if (!unlocked){
				const prev = REALMS[def.index - 1];
				btn = `<button type="button" class="btn btn-ghost btn-small rc-btn is-disabled" disabled>${esc(t("atlas.lockedPrev", {realm: realmName(prev.id)}))}</button>`;
			} else {
				btn = `<button type="button" class="btn btn-primary btn-small rc-btn" data-action="travel" data-realm="${def.id}">${esc(t("atlas.travel"))} →</button>`;
			}
			const meta = def.hub ? esc(t("realm.hub.restoredLine")) : `${esc(t("atlas.seals", {a: activeNodes, b: total}))} · ${pct}%`;
			return `<article class="realm-card" style="--rc1:${pal.skyMid}; --rc2:${pal.ground[2]}; --rc3:${pal.sunGlow}">
				<div class="rc-top">
					<span class="rc-status ${statusCls}">${esc(status)}</span>
					<span class="rc-elem" style="color:${elementColorCss(def.element)}">${iconSvg(def.element, 17)}</span>
				</div>
				<h3 class="rc-name">${esc(realmName(def.id))}</h3>
				<p class="rc-line">${esc(t(isRestored && !def.hub ? `realm.${def.id}.restoredLine` : `realm.${def.id}.line`))}</p>
				${def.hub ? "" : `<div class="rc-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>`}
				<div class="rc-meta"><span>${meta}</span></div>
				<div class="rc-actions">${btn}</div>
			</article>`;
		}).join("");
		return `
			<div class="collection-row">
				<span class="stat-chip">${esc(t("atlas.reactionsFound"))} <b>${discovered.size}/${REACTIONS.length}</b></span>
				<span class="stat-chip">${esc(t("atlas.bloomsFound"))} <b>${bloomsFound}/${BLOOM_REACTIONS.length}</b></span>
				<span class="stat-chip">${esc(t("atlas.pagesFound"))} <b>${save.pages.length}/${PAGES.length}</b></span>
			</div>
			<div class="realm-grid">${cards}</div>
			<p class="atlas-hint">${esc(t("atlas.travelHint"))}</p>`;
	}

	private pairsHtml(name: string): string{
		const info = reactionInfo(name);
		const parts: string[] = [];
		const seen = new Set<string>();
		for (const rule of info.rules){
			const a = isElement(rule.a) ? elementName(rule.a) : t(`aura.${rule.a}`);
			const b = isElement(rule.b) ? elementName(rule.b) : t(`aura.${rule.b}`);
			const mult = rule.multiplier !== undefined ? ` ×${rule.multiplier}` : "";
			const key = `${a}→${b}${mult}`;
			if (seen.has(key)) continue;
			seen.add(key);
			parts.push(`${esc(a)} → ${esc(b)}${mult ? `<span class="mult">${mult}</span>` : ""}`);
		}
		return parts.join(" · ");
	}

	private songbookHtml(): string{
		const save = this.host.save;
		const discovered = new Set(save.discovered.reactions);
		const found = REACTIONS.filter(r => discovered.has(r.name)).length;
		const card = (name: string): string => {
			const info = reactionInfo(name);
			const has = discovered.has(name);
			const bloom = info.type === "bloom";
			if (!has){
				return `<article class="reaction-card is-undiscovered ${bloom ? "is-blossom" : ""}">
					<div class="rx-head">
						<span class="rx-icons">${iconSvg("sparkle", 17)}</span>
						<span class="rx-name">???</span>
						<span class="rx-type">${esc(t(`type.${info.type}`))}</span>
					</div>
					<p class="rx-hint">${esc(t(bloom ? "atlas.undiscoveredBloom" : "atlas.undiscoveredHint"))}</p>
				</article>`;
			}
			const canon = info.rule;
			const col = elementColorCss(isElement(canon.b) ? canon.b : isElement(canon.a) ? canon.a : "Flora");
			const icons = `<span class="rx-icons" style="color:${col}">${iconSvg(canon.a, 20)}<span class="arrow">→</span>${iconSvg(canon.b, 20)}</span>`;
			return `<article class="reaction-card ${bloom ? "is-blossom" : ""}">
				<div class="rx-head">
					${icons}
					<span class="rx-name">${esc(reactionName(name))}</span>
					<span class="rx-type">${esc(t(`type.${info.type}`))}</span>
				</div>
				<div class="rx-pairs">${this.pairsHtml(name)}</div>
				<p class="rx-effect">${esc(t(`effect.${name}`))}</p>
				<div class="rx-bonus">${esc(info.bonusText)} Flow · ${esc(t("trial.score"))} ${esc(t("trial.noEntry"))} ${esc(info.bonusText)}</div>
			</article>`;
		};
		const pages = PAGES.map(id => {
			const has = save.pages.includes(id);
			if (!has){
				return `<article class="page-card is-locked"><h4>${iconSvg("sparkle", 15)} ???</h4><p>${esc(t("atlas.undiscoveredPage"))}</p></article>`;
			}
			return `<article class="page-card"><h4>${iconSvg("triangle", 15)} ${esc(t(`page.${id}.title`))}</h4><p>${esc(t(`page.${id}.text`))}</p></article>`;
		}).join("");
		const trailBtns = TRAILS.map(id => {
			const unlocked = save.trailsUnlocked.includes(id);
			const active = save.trail === id && unlocked;
			const dotColor = {"songline": "#ffe0a0", "firstSpark": "#ffffff", "gopher": "#e2b25e", "aurora": "#a9b8ff"}[id];
			return `<button type="button" class="trail-btn ${active ? "is-active" : ""} ${unlocked ? "" : "is-locked"}" ${unlocked ? `data-action="trail" data-trail="${id}"` : "disabled aria-disabled=\"true\""} title="${esc(unlocked ? t(`trail.${id}`) : t("atlas.trailLocked"))}">
				<span class="trail-dot" style="color:${dotColor}"></span>${esc(t(`trail.${id}`))}${active ? `<span class="trail-tag">${esc(t("atlas.active"))}</span>` : unlocked ? "" : `<span class="trail-tag">?</span>`}
			</button>`;
		}).join("");
		return `
			<div class="collection-row">
				<span class="stat-chip">${esc(t("atlas.reactions"))} <b>${found}/${REACTIONS.length}</b></span>
				<span class="stat-chip">${esc(t("atlas.bloomsFound"))} <b>${BLOOM_REACTIONS.filter(r => discovered.has(r.name)).length}/${BLOOM_REACTIONS.length}</b></span>
				<span class="stat-chip">${esc(t("atlas.pagesFound"))} <b>${save.pages.length}/${PAGES.length}</b></span>
			</div>
			<h3 class="section-title">${esc(t("atlas.reactions"))} · ${esc(t("atlas.reactionPairs"))}<span class="count">${FIRST_ORDER_REACTIONS.length}</span></h3>
			<p class="atlas-hint atlas-help">${esc(t("atlas.help"))}</p>
			<div class="reaction-grid">${FIRST_ORDER_REACTIONS.map(r => card(r.name)).join("")}</div>
			<h3 class="section-title">${esc(t("atlas.blooms"))}<span class="count">${BLOOM_REACTIONS.length}</span></h3>
			<div class="reaction-grid">${BLOOM_REACTIONS.map(r => card(r.name)).join("")}</div>
			<h3 class="section-title">${esc(t("atlas.pages"))}<span class="count">${save.pages.length}/${PAGES.length}</span></h3>
			<div class="page-grid">${pages}</div>
			<h3 class="section-title">${esc(t("atlas.trails"))}<span class="count">${save.trailsUnlocked.length}/${TRAILS.length}</span></h3>
			<div class="trail-row">${trailBtns}</div>`;
	}

	private guideHtml(): string{
		const keys = this.host.save.settings.keys;
		return `
			<div class="guide-grid">
				<div class="guide-card"><h3>${esc(t("guide.how"))}</h3><p>${esc(t("guide.howBody"))}</p></div>
				<div class="guide-card"><h3>${esc(t("guide.seals"))}</h3><p>${esc(t("guide.sealsBody"))}</p></div>
				<div class="guide-card"><h3>${esc(t("atlas.blooms"))}</h3><p>${esc(t("guide.hushBody"))}</p></div>
				<div class="guide-card">
					<h3>${esc(t("guide.controls"))}</h3>
					<p>${esc(t("ctrl.story"))}</p>
					<p>${esc(t("ctrl.trial"))}</p>
					<div class="key-row"><span>${esc(t("ctrl.soar"))}</span><span><kbd>${esc(keyLabel(keys.soar))}</kbd><kbd>W</kbd><kbd>↑</kbd></span></div>
					<div class="key-row"><span>${esc(t("ctrl.dive"))}</span><span><kbd>${esc(keyLabel(keys.dive))}</kbd><kbd>↓</kbd></span></div>
					<div class="key-row"><span>${esc(t("ctrl.weave"))}</span><span><kbd>${esc(keyLabel(keys.weave))}</kbd><kbd>${esc(keyLabel("KeyR"))}</kbd></span></div>
					<div class="key-row"><span>${esc(t("ctrl.speed"))}</span><span><kbd>A</kbd><kbd>D</kbd><kbd>←</kbd><kbd>→</kbd></span></div>
					<div class="key-row"><span>${esc(t("guide.keys"))}</span><span><kbd>Esc</kbd></span></div>
				</div>
				<div class="guide-card"><h3>${esc(t("ctrl.gamepad"))}</h3><p>${esc(t("ctrl.touch"))}</p><p>${esc(t("ctrl.gamepadBody"))}</p></div>
			</div>`;
	}

	// -----------------------------------------------------------------------
	// Settings
	// -----------------------------------------------------------------------

	private htmlSettings(): string{
		const s = this.host.save.settings;
		const rangeRow = (key: "master" | "music" | "sfx", labelKey: string): string => {
			const v = Math.round(s[key] * 100);
			return `<div class="set-row">
				<div class="set-label"><label for="set-${key}">${esc(t(labelKey))}</label></div>
				<div class="set-control">
					<input id="set-${key}" class="set-range" type="range" min="0" max="100" step="1" value="${v}" data-setting="${key}">
					<span class="set-val" data-val-for="${key}">${v}%</span>
				</div>
			</div>`;
		};
		const toggleRow = (key: "reducedMotion" | "screenShake" | "highContrast" | "photoSafe" | "fpsOverlay", labelKey: string, hintKey: string): string => {
			return `<div class="set-row">
				<div class="set-label"><label for="set-${key}">${esc(t(labelKey))}</label><span class="set-hint">${esc(t(hintKey))}</span></div>
				<div class="set-control"><input id="set-${key}" class="toggle" type="checkbox" data-setting="${key}" ${s[key] ? "checked" : ""}></div>
			</div>`;
		};
		const bindRow = (key: BindAction, labelKey: string): string => {
			const listening = this.listeningBind === key;
			return `<div class="set-row">
				<div class="set-label"><span class="lbl">${esc(t(labelKey))}</span><span class="set-hint">${listening ? esc(t("settings.pressKey")) : esc(keyLabel(s.keys[key]))}</span></div>
				<div class="set-control"><button type="button" class="key-btn ${listening ? "is-listening" : ""}" data-action="bind-key" data-bind="${key}">${listening ? esc(t("settings.binding")) : `<kbd>${esc(keyLabel(s.keys[key]))}</kbd>`}</button></div>
			</div>`;
		};
		const qualityOpts = (["auto", "high", "balanced", "performance"] as const).map(q => `<option value="${q}" ${s.quality === q ? "selected" : ""}>${esc(t(`settings.quality.${q}`))}</option>`).join("");
		return `${this.headerHtml(t("title.settings"), t("settings.title"))}
			<div class="m-body">
				<div class="settings-grid">
					<section class="set-card" aria-label="${esc(t("settings.audio"))}">
						<h3>${esc(t("settings.audio"))}</h3>
						${rangeRow("master", "settings.master")}
						${rangeRow("music", "settings.music")}
						${rangeRow("sfx", "settings.sfx")}
					</section>
					<section class="set-card" aria-label="${esc(t("settings.flight"))}">
						<h3>${esc(t("settings.flight"))}</h3>
						<div class="set-row">
							<div class="set-label"><span class="lbl">${esc(t("settings.soarMode"))}</span></div>
							<div class="set-control"><div class="seg" role="group" aria-label="${esc(t("settings.soarMode"))}">
								<button type="button" class="${s.soarMode === "hold" ? "is-active" : ""}" data-action="set-soar" data-value="hold" aria-pressed="${s.soarMode === "hold"}">${esc(t("settings.soar.hold"))}</button>
								<button type="button" class="${s.soarMode === "toggle" ? "is-active" : ""}" data-action="set-soar" data-value="toggle" aria-pressed="${s.soarMode === "toggle"}">${esc(t("settings.soar.toggle"))}</button>
							</div></div>
						</div>
						${bindRow("soar", "settings.bindSoar")}
						${bindRow("weave", "settings.bindWeave")}
						${bindRow("dive", "settings.bindDive")}
					</section>
					<section class="set-card" aria-label="${esc(t("settings.visual"))}">
						<h3>${esc(t("settings.visual"))}</h3>
						${toggleRow("reducedMotion", "settings.reducedMotion", "settings.reducedMotion.hint")}
						${toggleRow("screenShake", "settings.screenShake", "settings.screenShake.hint")}
						${toggleRow("highContrast", "settings.highContrast", "settings.highContrast.hint")}
						${toggleRow("photoSafe", "settings.photoSafe", "settings.photoSafe.hint")}
						<div class="set-row">
							<div class="set-label"><label for="set-quality">${esc(t("settings.quality"))}</label><span class="set-hint">${esc(t("settings.quality.hint"))}</span></div>
							<div class="set-control"><select id="set-quality" class="select" data-setting="quality">${qualityOpts}</select></div>
						</div>
						${toggleRow("fpsOverlay", "settings.fpsOverlay", "settings.fpsOverlayHint")}
						<div class="set-row">
							<div class="set-label"><span class="lbl">${esc(t("settings.language"))}</span></div>
							<div class="set-control"><div class="seg" role="group" aria-label="${esc(t("settings.language"))}">
								<button type="button" class="${s.language === "en" ? "is-active" : ""}" data-action="set-lang" data-value="en" aria-pressed="${s.language === "en"}">${esc(t("settings.lang.en"))}</button>
								<button type="button" class="${s.language === "zh" ? "is-active" : ""}" data-action="set-lang" data-value="zh" aria-pressed="${s.language === "zh"}">${esc(t("settings.lang.zh"))}</button>
							</div></div>
						</div>
					</section>
					<section class="set-card set-card-wide" aria-label="${esc(t("settings.reset"))}">
						<h3>${esc(t("settings.reset"))}</h3>
						<p class="set-hint set-note">${esc(t("settings.resetHint"))}</p>
						<div class="set-row is-last">
							<div class="set-label"><span class="lbl">${esc(t("settings.resetJourney"))}</span></div>
							<div class="set-control"><button type="button" class="btn btn-ghost btn-small" data-action="reset-journey">${esc(t("settings.resetJourney"))}</button></div>
						</div>
						<div class="set-row is-last">
							<div class="set-label"><span class="lbl">${esc(t("settings.resetAll"))}</span></div>
							<div class="set-control"><button type="button" class="btn btn-danger btn-small" data-action="reset-all">${esc(t("settings.resetAll"))}</button></div>
						</div>
					</section>
				</div>
			</div>
			${this.closeFooter(`<span class="foot-spacer">${esc(t("settings.saved"))}</span>`)}`;
	}

	private startBind(action: BindAction): void{
		this.listeningBind = action;
		this.renderModal(false);
		const active = document.activeElement;
		void active;
		this.host.input.beginCapture(action, code => {
			this.listeningBind = null;
			if (code){
				const keys = this.host.save.settings.keys;
				// Swap conflicting bindings so every action keeps a unique key.
				for (const k of Object.keys(keys) as BindAction[]){
					if (k !== action && keys[k] === code) keys[k] = keys[action];
				}
				if (action === "weave" && (keys.weave === keys.soar)) keys.weave = keys.weave === "KeyE" ? "KeyR" : "KeyE";
				if (action === "dive" && (keys.dive === keys.soar || keys.dive === keys.weave)) keys.dive = keys.dive === "KeyS" ? "ControlLeft" : "KeyS";
				keys[action] = code;
				this.host.settingsChanged();
				this.refreshKeyLabels();
			}
			if (this.hasModal) this.renderModal();
		});
	}

	// -----------------------------------------------------------------------
	// Pause
	// -----------------------------------------------------------------------

	private htmlPause(): string{
		const mode = this.host.getMode();
		const isTrial = mode === "trial";
		const item = (action: string, titleKey: string, descKey: string, primary = false): string =>
			`<button type="button" class="pause-item ${primary ? "is-primary" : ""}" data-action="${action}"><strong>${esc(t(titleKey))}</strong><span>${esc(t(descKey))}</span></button>`;
		return `${this.headerHtml(t("hud.journey"), t("pause.title"), t("pause.subtitle"))}
			<div class="m-body">
				<div class="pause-grid">
					${isTrial
						? item("pause-resume", "pause.resume", "pause.resumeTrialDesc", true) + item("pause-leave-trial", "pause.leaveTrial", "pause.leaveTrialDesc")
						: item("pause-resume", "pause.resume", "pause.resumeDesc", true)
							+ item("pause-atlas", "pause.atlas", "atlas.subtitle")
							+ item("pause-settings", "pause.settings", "pause.settingsDesc")
							+ item("pause-photo", "pause.photo", "photo.hint")
							+ item("pause-title", "pause.titleBtn", "pause.titleDesc")}
				</div>
			</div>
			${isTrial ? "" : `<footer class="m-foot"><span class="foot-spacer">${esc(t("settings.resetHint"))}</span></footer>`}`;
	}

	// -----------------------------------------------------------------------
	// Confirm
	// -----------------------------------------------------------------------

	private htmlConfirm(opts: ConfirmOptions): string{
		return `${this.headerHtml(t("confirm.title"), t("confirm.title"))}
			<div class="m-body confirm-body"><p>${esc(opts.body)}</p></div>
			<div class="m-foot">
				<button type="button" class="btn btn-ghost btn-small" data-action="confirm-no">${esc(opts.cancelLabel ?? t("confirm.cancel"))}</button>
				<button type="button" class="btn ${opts.danger ? "btn-danger" : "btn-primary"} btn-small" data-action="confirm-yes" data-autofocus>${esc(opts.confirmLabel ?? t("confirm.yes"))}</button>
			</div>`;
	}

	// -----------------------------------------------------------------------
	// Trial lobby & results
	// -----------------------------------------------------------------------

	private boardHtml(board: TrialBoardRow[], highlightName?: string): string{
		if (board.length === 0) return `<div class="board-empty">${esc(t("trial.none"))}</div>`;
		return `<div class="board">${board.map((row, i) => `<div class="board-row ${highlightName && row.name === highlightName ? "is-me" : ""}"><span class="rk">${i + 1}</span><span class="nm">${esc(row.name)}</span><span class="sc">${row.score}</span></div>`).join("")}</div>`;
	}

	private htmlTrialLobby(data?: TrialLobbyData | null): string{
		const d = data ?? this.lobbyData;
		if (!d) return `${this.headerHtml(t("title.trials"), t("trial.title"))}<div class="m-body"><p class="m-note">${esc(t("trial.loadingBoard"))}</p></div>${this.closeFooter()}`;
		const dailyBest = d.personalBest;
		const dailySeed = d.daily.seed;
		return `${this.headerHtml(t("title.trials"), t("trial.title"), t("trial.subtitle"))}
			<div class="m-body">
				<div class="trial-grid">
					<section class="trial-card is-daily" aria-label="${esc(t("trial.daily"))}">
						<h3>${esc(t("trial.daily"))}</h3>
						<span class="pill-status ${d.online ? "is-online" : "is-offline"}">${esc(t(d.online ? "trial.online" : "trial.offline"))}</span>
						<div class="trial-meta">${esc(t("trial.dailyInfo", {date: d.daily.date, seed: dailySeed}))}</div>
						<div class="trial-meta">${esc(t("trial.best"))}: <strong class="gold-strong">${dailyBest === null ? t("trial.none") : dailyBest}</strong></div>
						<div class="trial-meta">${esc(t("trial.rules"))}</div>
						<div><button type="button" class="btn btn-primary btn-small" data-action="trial-start-daily" data-autofocus>${esc(t("trial.startDaily"))} →</button></div>
					</section>
					<section class="trial-card" aria-label="${esc(t("trial.free"))}">
						<h3>${esc(t("trial.free"))}</h3>
						<div class="trial-meta">${esc(t("trial.freeSeedHint"))}</div>
						<div class="trial-form">
							<div class="field field-grow">
								<label for="trial-seed">${esc(t("trial.seed"))}</label>
								<input id="trial-seed" type="number" min="1" max="4294967295" step="1" inputmode="numeric" value="${this.freeSeed}">
							</div>
							<button type="button" class="btn btn-ghost btn-small" data-action="trial-random">${esc(t("trial.random"))}</button>
						</div>
						<div><button type="button" class="btn btn-ghost btn-small" data-action="trial-start-free">${esc(t("trial.startFree"))} →</button></div>
					</section>
				</div>
				<div class="trial-grid trial-grid-lower">
					<section class="trial-card" aria-label="${esc(t("trial.leaderboard"))}">
						<h3 class="trial-card-title">${esc(t("trial.leaderboard"))} <span class="tc-kicker">${esc(t(d.boardScope === "online" ? "trial.onlineBoard" : "trial.localBoard"))}</span></h3>
						${d.loading ? `<div class="board-empty">${esc(t("trial.loadingBoard"))}</div>` : this.boardHtml(d.board.slice(0, 10))}
						${d.notice ? `<div class="trial-meta">${esc(d.notice)}</div>` : ""}
					</section>
					<section class="trial-card" aria-label="${esc(t("trial.name"))}">
						<div class="field">
							<label for="trial-name">${esc(t("trial.name"))}</label>
							<input id="trial-name" type="text" maxlength="16" autocomplete="nickname" value="${esc(d.playerName)}">
						</div>
						<div class="trial-meta">${esc(t("trial.rules"))}</div>
					</section>
				</div>
			</div>
			${this.closeFooter()}`;
	}

	private htmlTrialResult(d: TrialResultData | null): string{
		if (!d) return `${this.headerHtml(t("trial.resultTitle"), t("trial.resultTitle"))}<div class="m-body"></div>${this.closeFooter()}`;
		const rxEntries = Object.entries(d.reactions).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
		const chips = rxEntries.length
			? rxEntries.map(([name, n]) => `<span class="rx-chip">${iconSvg(reactionInfo(name).rule.a, 15)}${iconSvg(reactionInfo(name).rule.b, 15)}<span>${esc(reactionName(name))}</span><b>×${n}</b></span>`).join("")
			: `<span class="trial-meta">${esc(t("trial.none"))}</span>`;
		const rankText = d.rank !== null ? t(d.boardScope === "online" ? "trial.rank" : "trial.rankLocal", {rank: d.rank}) : t("trial.noEntry");
		const subText = d.submit === "pending" ? t("trial.submitting") : d.submit === "ok" ? t("trial.submitted") : t("trial.submitFailed");
		const subCls = d.submit === "ok" ? "is-ok" : d.submit === "local" ? "is-fail" : "";
		const nameKey = d.daily ? "trial.daily" : "trial.free";
		return `${this.headerHtml(t("trial.resultTitle"), t("trial.resultTitle"))}
			<div class="m-body">
				<div class="result-wrap">
					<div class="result-head">
						<div class="result-score">${d.score}</div>
						<div class="result-sub">
							<span class="pill-status is-online">${esc(t(nameKey))} · #${d.seed}</span>
							<span class="pill-status">${iconSvg("star", 13)} ${esc(rankText)}</span>
						</div>
					</div>
					<div class="result-stats">
						<div class="result-stat"><b>${d.score}</b><span>${esc(t("trial.score"))}</span></div>
						<div class="result-stat"><b>${d.collected}</b><span>${esc(t("trial.motes"))}</span></div>
						<div class="result-stat"><b>${d.reactionTotal}</b><span>${esc(t("trial.reactions"))}</span></div>
					</div>
					<div class="rx-chips">${chips}</div>
					<div class="result-columns">
						<section class="trial-card" aria-label="${esc(t("trial.leaderboard"))}">
							<h3 class="trial-card-title">${esc(t("trial.leaderboard"))} <span class="tc-kicker">${esc(t(d.boardScope === "online" ? "trial.onlineBoard" : "trial.localBoard"))}</span></h3>
							${this.boardHtml(d.board.slice(0, 10), d.playerName)}
						</section>
						<section class="trial-card">
							<div class="submit-status ${subCls}">${esc(subText)}</div>
							<div class="trial-meta">${esc(t("trial.rules"))}</div>
						</section>
					</div>
				</div>
			</div>
			<footer class="m-foot">
				<button type="button" class="btn btn-ghost btn-small" data-action="trial-title">${esc(t("trial.backToTitle"))}</button>
				<button type="button" class="btn btn-ghost btn-small" data-action="trial-lobby">${esc(t("trial.backToLobby"))}</button>
				<span class="foot-gap"></span>
				<button type="button" class="btn btn-ghost btn-small" data-action="trial-share">${esc(t("trial.share"))}</button>
				<button type="button" class="btn btn-primary btn-small" data-action="trial-replay" data-autofocus>${esc(t("trial.replay"))} →</button>
			</footer>`;
	}

	// -----------------------------------------------------------------------
	// Wiring: modal events, escape, touch, overlays
	// -----------------------------------------------------------------------

	private wireModal(): void{
		this.modalRoot.addEventListener("click", e => {
			const target = e.target as HTMLElement;
			if (target.id === "modal-backdrop"){
				this.closeTop();
				return;
			}
			const btn = target.closest<HTMLElement>("[data-action]");
			if (!btn) return;
			const action = btn.dataset.action!;
			if (action !== "close-modal") this.host.audio.sfx("ui");
			switch (action){
				case "close-modal":
					this.host.audio.sfx("ui");
					this.closeTop();
					break;
				case "atlas-tab":
					this.atlasTab = btn.dataset.tab as AtlasTab;
					this.renderModal();
					break;
				case "travel":
					if (btn.dataset.realm) this.host.fastTravel(btn.dataset.realm);
					break;
				case "trail":
					if (btn.dataset.trail) this.host.setTrail(btn.dataset.trail as TrailId);
					break;
				case "set-soar":
					this.host.save.settings.soarMode = btn.dataset.value === "toggle" ? "toggle" : "hold";
					this.host.input.soarMode = this.host.save.settings.soarMode;
					this.host.settingsChanged();
					this.renderModal();
					break;
				case "set-lang":
					if (btn.dataset.value && btn.dataset.value !== getLanguage()) this.changeLanguage(btn.dataset.value as Lang);
					break;
				case "bind-key":
					this.startBind(btn.dataset.bind as BindAction);
					break;
				case "reset-journey":
					this.openConfirm({
						body: t("confirm.resetJourney"), confirmLabel: t("settings.resetJourney"), danger: true,
						onConfirm: () => { this.host.resetJourney(); this.renderModal(); }
					});
					break;
				case "reset-all":
					this.openConfirm({
						body: t("confirm.resetAll"), confirmLabel: t("settings.resetAll"), danger: true,
						onConfirm: () => { this.host.resetAll(); this.renderModal(); }
					});
					break;
				case "confirm-yes": {
					const top = this.stack[this.stack.length - 1];
					const opts = top?.kind === "confirm" ? top.data as ConfirmOptions : null;
					this.closeTop();
					opts?.onConfirm();
					break;
				}
				case "confirm-no":
					this.closeTop();
					break;
				case "pause-resume":
					this.closeAllModals();
					break;
				case "pause-atlas":
					this.host.openAtlas("atlas");
					break;
				case "pause-settings":
					this.host.openSettings();
					break;
				case "pause-photo":
					this.closeAllModals();
					this.host.enterPhoto();
					break;
				case "pause-title":
					this.closeAllModals();
					this.host.returnToTitle();
					break;
				case "pause-leave-trial":
					this.closeAllModals();
					this.host.leaveTrial();
					break;
				case "trial-start-daily":
					this.host.startDailyTrial();
					break;
				case "trial-start-free":
					this.host.startFreeTrial(normalizeSeed(Number(this.freeSeed) || 1));
					break;
				case "trial-random": {
					this.freeSeed = randomSeed();
					const inp = document.getElementById("trial-seed") as HTMLInputElement | null;
					if (inp) inp.value = String(this.freeSeed);
					break;
				}
				case "trial-replay":
					this.host.replayTrial();
					break;
				case "trial-lobby":
					this.host.backToLobby();
					break;
				case "trial-title":
					this.closeAllModals();
					this.host.closeTrialToTitle();
					break;
				case "trial-share":
					this.host.shareTrial();
					break;
				default:
					break;
			}
		});

		this.modalRoot.addEventListener("input", e => {
			const el = e.target as HTMLInputElement;
			if (el.matches('input[type="range"][data-setting]')){
				const key = el.dataset.setting as "master" | "music" | "sfx";
				const v = Math.max(0, Math.min(1, Number(el.value) / 100));
				this.host.save.settings[key] = v;
				const out = this.modalPanel.querySelector(`[data-val-for="${key}"]`);
				if (out) out.textContent = `${Math.round(v * 100)}%`;
				this.host.settingsChanged();
			} else if (el.id === "trial-seed"){
				const v = Number(el.value);
				if (Number.isFinite(v) && v >= 1) this.freeSeed = Math.min(4294967295, Math.floor(v));
			}
		});

		this.modalRoot.addEventListener("change", e => {
			const el = e.target as HTMLInputElement | HTMLSelectElement;
			if (el.matches('input[type="checkbox"][data-setting]')){
				const key = el.dataset.setting as "reducedMotion" | "screenShake" | "highContrast" | "photoSafe" | "fpsOverlay";
				this.host.save.settings[key] = (el as HTMLInputElement).checked;
				this.host.settingsChanged();
				if (key === "reducedMotion" || key === "highContrast" || key === "photoSafe") this.renderModal();
			} else if (el.matches('select[data-setting="quality"]')){
				this.host.save.settings.quality = (el as HTMLSelectElement).value as SaveData["settings"]["quality"];
				this.host.settingsChanged();
			} else if (el.id === "trial-name"){
				const name = (el as HTMLInputElement).value.trim().slice(0, 16) || "Wanderer";
				(el as HTMLInputElement).value = name;
				this.host.setTrialName(name);
			}
		});

		// Focus trap for Tab inside the modal panel
		window.addEventListener("keydown", e => {
			if (e.key !== "Tab" || !this.hasModal) return;
			const focusables = Array.from(this.modalPanel.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"))
				.filter(el => el.offsetParent !== null);
			if (focusables.length === 0) return;
			const first = focusables[0];
			const last = focusables[focusables.length - 1];
			const active = document.activeElement;
			if (e.shiftKey && (active === first || active === this.modalPanel || !this.modalPanel.contains(active))){
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && (active === last || !this.modalPanel.contains(active))){
				e.preventDefault();
				first.focus();
			}
		});
	}

	private wireEscape(): void{
		window.addEventListener("keydown", e => {
			if (e.key !== "Escape" || !this.hasModal) return;
			if (this.host.input.capturing) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			this.host.audio.sfx("ui");
			this.closeTop();
		}, true);
	}

	private wireTouchAndOverlays(): void{
		const weave = $("touch-weave");
		const dive = $("touch-dive");
		const stop = (e: Event): void => { e.preventDefault(); };
		weave.addEventListener("pointerdown", e => {
			stop(e);
			this.host?.input.tapWeave();
			weave.classList.add("is-down");
		});
		const weaveUp = (): void => { weave.classList.remove("is-down"); };
		weave.addEventListener("pointerup", weaveUp);
		weave.addEventListener("pointercancel", weaveUp);
		weave.addEventListener("pointerleave", weaveUp);
		dive.addEventListener("pointerdown", e => {
			stop(e);
			this.host?.input.setDiveButton(true);
			dive.classList.add("is-down");
		});
		const diveUp = (): void => {
			dive.classList.remove("is-down");
			this.host?.input.setDiveButton(false);
		};
		dive.addEventListener("pointerup", diveUp);
		dive.addEventListener("pointercancel", diveUp);
		dive.addEventListener("pointerleave", diveUp);

		$("showcase-replay").addEventListener("click", () => { this.host.audio.sfx("ui"); this.setOverlay(null); this.host.titleAction("showcase"); });
		$("showcase-exit").addEventListener("click", () => { this.host.audio.sfx("ui"); this.setOverlay(null); this.host.returnToTitle(); });
		$("ending-close").addEventListener("click", () => { this.host.audio.sfx("ui"); this.setOverlay(null); this.host.overlayClosed(); });
		$("photo-capture").addEventListener("click", () => { this.host.audio.sfx("ui"); this.host.photoCapture(); });
	}
}

function auraHexCss(aura: AuraId): string{
	if (isElement(aura)) return {"Pyra": "#ff6a4d", "Aqua": "#5fbcff", "Voltis": "#cc7dff", "Flora": "#6fe08a", "Glacia": "#9fe9f4", "Terra": "#ffc470", "Aero": "#a5ead4"}[aura];
	return aura === "Lifeburst" ? "#9df58f" : "#e9f77a";
}
function elementColorCss(el: ElementId): string{
	return {"Pyra": "#ff6a4d", "Aqua": "#5fbcff", "Voltis": "#cc7dff", "Flora": "#6fe08a", "Glacia": "#9fe9f4", "Terra": "#ffc470", "Aero": "#a5ead4"}[el];
}
