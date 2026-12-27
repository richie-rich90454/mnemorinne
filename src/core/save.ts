import {REACTION_ORDER} from "./elements";
import {REALMS, WORLD_WIDTH, Y_MAX, Y_MIN, realmIndexAt, type RealmId} from "./realms";
import {defaultEggFlags, defaultWorldSnapshot, type EggFlags, type WorldSnapshot} from "./world";

// Mnemorinne save storage. Schema v3 stays backward compatible with the Lost Realms era: only the
// storage key moves, and the arcade progress block is additive with defaults for older saves.
// Legacy keys stay read-only compatibility aliases and are migrated on first load.
export const SAVE_KEY = "mnemorinne.save.v3";
export const LEGACY_SAVE_KEYS = ["lostrealms.save.v3", "lostrealms.save.v2", "lostrealms.save.v1"] as const;
export const RECOVERY_KEY_PREFIX = "mnemorinne.save.recovery.";
export const SAVE_VERSION = 3;

export type QualitySetting = "auto" | "high" | "balanced" | "performance";
export type SoarMode = "hold" | "toggle";
export type Language = "en" | "zh";
export type TrailId = "songline" | "firstSpark" | "gopher" | "aurora";
export type PageId = "firstSpark" | "gopher" | "lantern" | "aurora" | "oldWays";

export const TRAILS: readonly TrailId[] = ["songline", "firstSpark", "gopher", "aurora"];
export const PAGES: readonly PageId[] = ["firstSpark", "gopher", "lantern", "aurora", "oldWays"];
export const PAGE_TRAIL: Partial<Record<PageId, TrailId>> = {
	firstSpark: "firstSpark",
	gopher: "gopher",
	aurora: "aurora"
};

export interface KeyBindings{
	soar: string;
	weave: string;
	dive: string;
}

export interface Settings{
	master: number;
	music: number;
	sfx: number;
	soarMode: SoarMode;
	reducedMotion: boolean;
	screenShake: boolean;
	highContrast: boolean;
	photoSafe: boolean;
	quality: QualitySetting;
	fpsOverlay: boolean;
	language: Language;
	keys: KeyBindings;
}

export interface TrialLocalEntry{
	name: string;
	score: number;
	at: number;
}

export interface TrialSave{
	name: string;
	localBests: Record<string, {score: number; at: number}>;
	localLeaderboard: Record<string, TrialLocalEntry[]>;
}

export interface ArcadeSave{
	classicLevel: number;
	rushLevel: number;
	classicBest: number;
	rushBest: number;
	bestEndless: number;
}

export interface SaveData{
	version: number;
	createdAt: number;
	updatedAt: number;
	started: boolean;
	world: WorldSnapshot;
	discovered: {reactions: string[]};
	pages: PageId[];
	trailsUnlocked: TrailId[];
	trail: TrailId;
	player: {realm: string; x: number; y: number};
	settings: Settings;
	trial: TrialSave;
	arcade: ArcadeSave;
	flags: {tutorialSeen: boolean; endingSeen: boolean};
}

export function defaultSettings(prefersReducedMotion = false): Settings{
	return {
		master: 0.8,
		music: 0.65,
		sfx: 0.8,
		soarMode: "hold",
		reducedMotion: prefersReducedMotion,
		screenShake: !prefersReducedMotion,
		highContrast: false,
		photoSafe: false,
		quality: "auto",
		fpsOverlay: false,
		language: "en",
		keys: {soar: "Space", weave: "KeyE", dive: "KeyS"}
	};
}

export function createDefaultSave(prefersReducedMotion = false, now: number = Date.now()): SaveData{
	return {
		version: SAVE_VERSION,
		createdAt: now,
		updatedAt: now,
		started: false,
		world: defaultWorldSnapshot(),
		discovered: {reactions: []},
		pages: [],
		trailsUnlocked: ["songline"],
		trail: "songline",
		player: {realm: "hub", x: 420, y: 520},
		settings: defaultSettings(prefersReducedMotion),
		trial: {name: "Wanderer", localBests: {}, localLeaderboard: {}},
		arcade: {classicLevel: 1, rushLevel: 1, classicBest: 0, rushBest: 0, bestEndless: 0},
		flags: {tutorialSeen: false, endingSeen: false}
	};
}

function isObj(v: unknown): v is Record<string, unknown>{
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number, min: number, max: number): number{
	if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
	return Math.max(min, Math.min(max, v));
}

function bool(v: unknown, fallback: boolean): boolean{
	return typeof v === "boolean" ? v : fallback;
}

function str(v: unknown, fallback: string, maxLen: number): string{
	if (typeof v !== "string") return fallback;
	const s = v.trim().slice(0, maxLen);
	return s.length > 0 ? s : fallback;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T{
	return typeof v === "string" && (allowed as readonly string[]).includes(v) ? v as T : fallback;
}

function isKeyCode(v: unknown): v is string{
	return typeof v === "string" && /^[A-Za-z0-9]{1,24}$/.test(v);
}

function sanitizeSettings(raw: unknown, defaults: Settings): Settings{
	if (!isObj(raw)) return defaults;
	const keysRaw = isObj(raw.keys) ? raw.keys : {};
	let soar = isKeyCode(keysRaw.soar) ? keysRaw.soar : defaults.keys.soar;
	let weave = isKeyCode(keysRaw.weave) ? keysRaw.weave : defaults.keys.weave;
	let dive = isKeyCode(keysRaw.dive) ? keysRaw.dive : defaults.keys.dive;
	if (weave === soar) weave = defaults.keys.weave === soar ? "KeyR" : defaults.keys.weave;
	if (dive === soar || dive === weave) dive = defaults.keys.dive;
	return {
		master: num(raw.master, defaults.master, 0, 1),
		music: num(raw.music, defaults.music, 0, 1),
		sfx: num(raw.sfx, defaults.sfx, 0, 1),
		soarMode: oneOf(raw.soarMode, ["hold", "toggle"] as const, defaults.soarMode),
		reducedMotion: bool(raw.reducedMotion, defaults.reducedMotion),
		screenShake: bool(raw.screenShake, defaults.screenShake),
		highContrast: bool(raw.highContrast, defaults.highContrast),
		photoSafe: bool(raw.photoSafe, defaults.photoSafe),
		quality: oneOf(raw.quality, ["auto", "high", "balanced", "performance"] as const, defaults.quality),
		fpsOverlay: bool(raw.fpsOverlay, defaults.fpsOverlay),
		language: oneOf(raw.language, ["en", "zh"] as const, defaults.language),
		keys: {soar, weave, dive}
	};
}

function sanitizeEggs(raw: unknown, base: EggFlags): EggFlags{
	const d = base;
	if (!isObj(raw)) return {...d};
	return {
		firstSparkVine: bool(raw.firstSparkVine, d.firstSparkVine),
		firstSpark: bool(raw.firstSpark, d.firstSpark),
		gopher: bool(raw.gopher, d.gopher),
		lantern: bool(raw.lantern, d.lantern),
		aurora: bool(raw.aurora, d.aurora),
		oldWays: bool(raw.oldWays, d.oldWays)
	};
}

function sanitizeWorld(raw: unknown): WorldSnapshot{
	const base = defaultWorldSnapshot();
	if (!isObj(raw)) return base;
	const realmsRaw = isObj(raw.realms) ? raw.realms : {};
	for (const def of REALMS){
		const rs = realmsRaw[def.id];
		if (!isObj(rs)) continue;
		const entry = base.realms[def.id];
		if (def.hub){
			entry.restored = true;
			entry.nodes = [];
			continue;
		}
		const nodesRaw = Array.isArray(rs.nodes) ? rs.nodes : [];
		entry.nodes = def.nodes.map((_, i) => nodesRaw[i] === true);
		entry.restored = bool(rs.restored, false);
	}
	base.eggs = sanitizeEggs(raw.eggs, defaultEggFlags());
	return base;
}

function sanitizeArcade(raw: unknown, defaults: ArcadeSave): ArcadeSave{
	if (!isObj(raw)) return {...defaults};
	return {
		classicLevel: Math.round(num(raw.classicLevel, defaults.classicLevel, 1, 4)),
		rushLevel: Math.round(num(raw.rushLevel, defaults.rushLevel, 1, 3)),
		classicBest: Math.round(num(raw.classicBest, defaults.classicBest, 0, 10_000_000)),
		rushBest: Math.round(num(raw.rushBest, defaults.rushBest, 0, 10_000_000)),
		bestEndless: Math.round(num(raw.bestEndless, defaults.bestEndless, 0, 10_000_000))
	};
}

function sanitizeTrial(raw: unknown, defaults: TrialSave): TrialSave{
	if (!isObj(raw)) return defaults;
	const name = str(raw.name, defaults.name, 16);
	const bests: TrialSave["localBests"] = {};
	if (isObj(raw.localBests)){
		for (const [k, v] of Object.entries(raw.localBests)){
			if (k.length > 48 || !isObj(v)) continue;
			bests[k] = {score: Math.max(0, Math.round(num(v.score, 0, 0, 1_000_000))), at: Math.round(num(v.at, 0, 0, 8.64e15))};
		}
	}
	const board: TrialSave["localLeaderboard"] = {};
	if (isObj(raw.localLeaderboard)){
		for (const [k, v] of Object.entries(raw.localLeaderboard)){
			if (k.length > 48 || !Array.isArray(v)) continue;
			const entries: TrialLocalEntry[] = [];
			for (const e of v.slice(0, 30)){
				if (!isObj(e)) continue;
				entries.push({
					name: str(e.name, "Wanderer", 16),
					score: Math.max(0, Math.round(num(e.score, 0, 0, 1_000_000))),
					at: Math.round(num(e.at, 0, 0, 8.64e15))
				});
			}
			entries.sort((a, b) => b.score - a.score || a.at - b.at);
			board[k] = entries.slice(0, 25);
		}
	}
	return {name, localBests: bests, localLeaderboard: board};
}

/** Accepts v1, v2 and v3-shaped saves, filling or dropping anything untrusted. */
export function sanitizeSave(raw: unknown, defaults: SaveData): SaveData{
	if (!isObj(raw)) return defaults;
	const out: SaveData = {
		...defaults,
		world: defaults.world,
		discovered: {reactions: []},
		pages: [],
		trailsUnlocked: ["songline"],
		player: {...defaults.player},
		settings: defaults.settings,
		trial: defaults.trial,
		arcade: {...defaults.arcade},
		flags: {...defaults.flags}
	};
	const version = typeof raw.version === "number" ? raw.version : 3;
	out.version = SAVE_VERSION;
	out.createdAt = Math.round(num(raw.createdAt, defaults.createdAt, 0, 8.64e15));
	out.updatedAt = Math.round(num(raw.updatedAt, defaults.updatedAt, 0, 8.64e15));
	out.started = bool(raw.started, version === 1);

	if (version === 1){
		// v1: {version, started, player:{realm,x,y}, nodes:[nodeIds], reactions:[names]}
		out.world = defaultWorldSnapshot();
		out.started = bool(raw.started, true);
		if (Array.isArray(raw.nodes)){
			for (const id of raw.nodes){
				if (typeof id !== "string") continue;
				const dash = id.lastIndexOf("-");
				if (dash <= 0) continue;
				const realmId = id.slice(0, dash);
				const nodeIdx = Number(id.slice(dash + 1));
				const entry = out.world.realms[realmId];
				if (entry && Number.isInteger(nodeIdx) && nodeIdx >= 0 && nodeIdx < entry.nodes.length) entry.nodes[nodeIdx] = true;
			}
		}
		const rawReactions = Array.isArray(raw.reactions) ? raw.reactions : [];
		out.discovered.reactions = [...new Set(rawReactions.filter((r): r is string => typeof r === "string" && REACTION_ORDER.includes(r)))];
		if (isObj(raw.player)){
			out.player = sanitizePlayer(raw.player, defaults.player);
		} else if (typeof raw.realm === "string"){
			out.player = sanitizePlayer({realm: raw.realm, x: raw.x, y: raw.y}, defaults.player);
		}
		return finalizeSave(out, defaults);
	}

	out.world = sanitizeWorld(raw.world);
	if (isObj(raw.discovered) && Array.isArray(raw.discovered.reactions)){
		out.discovered.reactions = [...new Set(raw.discovered.reactions.filter((r): r is string => typeof r === "string" && REACTION_ORDER.includes(r)))];
	} else if (Array.isArray(raw.reactions)){
		// v2 flat shape
		out.discovered.reactions = [...new Set(raw.reactions.filter((r): r is string => typeof r === "string" && REACTION_ORDER.includes(r)))];
	}
	if (Array.isArray(raw.pages)){
		out.pages = [...new Set(raw.pages.filter((p): p is PageId => typeof p === "string" && (PAGES as readonly string[]).includes(p)))];
	}
	if (Array.isArray(raw.trailsUnlocked)){
		const unlocked = raw.trailsUnlocked.filter((t): t is TrailId => typeof t === "string" && (TRAILS as readonly string[]).includes(t));
		out.trailsUnlocked = [...new Set<TrailId>(["songline", ...unlocked])];
	}
	out.trail = oneOf(raw.trail, TRAILS, "songline");
	if (isObj(raw.player)) out.player = sanitizePlayer(raw.player, defaults.player);
	out.settings = sanitizeSettings(raw.settings, defaults.settings);
	out.trial = sanitizeTrial(raw.trial, defaults.trial);
	out.arcade = sanitizeArcade(raw.arcade, defaults.arcade);
	if (isObj(raw.flags)){
		out.flags = {
			tutorialSeen: bool(raw.flags.tutorialSeen, false),
			endingSeen: bool(raw.flags.endingSeen, false)
		};
	}
	return finalizeSave(out, defaults);
}

function sanitizePlayer(raw: Record<string, unknown>, fallback: {realm: string; x: number; y: number}): {realm: string; x: number; y: number}{
	const x = num(raw.x, fallback.x, 40, WORLD_WIDTH - 90);
	const y = num(raw.y, fallback.y, Y_MIN, Y_MAX);
	if (typeof raw.realm === "string" && REALMS.some(r => r.id === raw.realm)){
		const def = REALMS.find(r => r.id === raw.realm)!;
		if (x >= def.startX - 1 && x <= def.endX + 1) return {realm: raw.realm, x, y};
	}
	const idx = realmIndexAt(x);
	return {realm: REALMS[idx].id as RealmId, x, y};
}

function finalizeSave(out: SaveData, _defaults: SaveData): SaveData{
	// Eggs found imply their Songbook page and cosmetic trail.
	for (const page of PAGES){
		const eggKey = page as keyof EggFlags;
		if (out.world.eggs[eggKey] && !out.pages.includes(page)) out.pages.push(page);
	}
	for (const page of out.pages){
		const tr = PAGE_TRAIL[page];
		if (tr && !out.trailsUnlocked.includes(tr)) out.trailsUnlocked.push(tr);
	}
	if (!out.trailsUnlocked.includes(out.trail)) out.trail = "songline";
	// A restored realm always keeps all its nodes marked active.
	for (const def of REALMS){
		const entry = out.world.realms[def.id];
		if (!entry) continue;
		if (def.hub) entry.restored = true;
		if (entry.restored) entry.nodes = def.nodes.map(() => true);
	}
	return out;
}

export function parseSave(raw: string | null | undefined, opts: {now?: number; prefersReducedMotion?: boolean} = {}): SaveData{
	const defaults = createDefaultSave(!!opts.prefersReducedMotion, opts.now ?? Date.now());
	if (typeof raw !== "string" || raw.trim().length === 0) return defaults;
	let parsed: unknown;
	try{
		parsed = JSON.parse(raw);
	} catch {
		return defaults;
	}
	return sanitizeSave(parsed, defaults);
}

export function serializeSave(save: SaveData): string{
	return JSON.stringify(save);
}

function storageOrNull(): Storage | null{
	try{
		if (typeof localStorage !== "undefined") return localStorage;
	} catch {
		// Storage can be blocked entirely (privacy modes).
	}
	return null;
}

interface LoadSaveOptions{
	now?: number;
	prefersReducedMotion?: boolean;
	storage?: Storage | null;
}

function parseRawSave(raw: string | null, opts: {now?: number; prefersReducedMotion?: boolean}): SaveData | null{
	if (typeof raw !== "string" || raw.trim().length === 0) return null;
	let parsed: unknown;
	try{
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!isObj(parsed)) return null;
	return sanitizeSave(parsed, createDefaultSave(!!opts.prefersReducedMotion, opts.now ?? Date.now()));
}

function safeGet(storage: Storage, key: string): string | null{
	try{
		return storage.getItem(key);
	} catch {
		return null;
	}
}

/**
 * Loads the Mnemorinne save, migrating legacy Lost Realms storage safely and idempotently:
 * - the new key wins when present and valid;
 * - legacy keys (`lostrealms.save.v3` first) are read only when the new key is absent or corrupt;
 * - a migrated save is written to the new key while the legacy key is kept untouched as a backup;
 * - a corrupt value under the new key is preserved in `mnemorinne.save.recovery.<timestamp>`
 *   before being replaced by the migrated save.
 */
export function loadSave(opts: LoadSaveOptions = {}): SaveData{
	const storage = opts.storage !== undefined ? opts.storage : storageOrNull();
	if (!storage) return createDefaultSave(!!opts.prefersReducedMotion, opts.now ?? Date.now());
	const rawNew = safeGet(storage, SAVE_KEY);
	const current = parseRawSave(rawNew, opts);
	if (current) return current;

	for (const legacyKey of LEGACY_SAVE_KEYS){
		const rawLegacy = safeGet(storage, legacyKey);
		const migrated = parseRawSave(rawLegacy, opts);
		if (!migrated) continue;
		try{
			if (rawNew !== null && rawNew.trim().length > 0){
				const stamp = new Date(opts.now ?? Date.now()).toISOString().replace(/[:.]/g, "-");
				const backupKey = RECOVERY_KEY_PREFIX + stamp;
				if (safeGet(storage, backupKey) === null) storage.setItem(backupKey, rawNew);
			}
			storage.setItem(SAVE_KEY, serializeSave(migrated));
		} catch {
			// Storage may be full or blocked; the in-memory migrated save is still returned.
		}
		return migrated;
	}
	return parseSave(rawNew, opts);
}

export function storeSave(save: SaveData, storage: Storage | null = storageOrNull()): boolean{
	try{
		if (!storage) return false;
		save.updatedAt = Date.now();
		storage.setItem(SAVE_KEY, serializeSave(save));
		return true;
	} catch {
		return false;
	}
}

/** Clears journey, arcade progress and records but keeps settings and Flow Trial records. */
export function resetJourney(save: SaveData): void{
	const fresh = createDefaultSave(save.settings.reducedMotion, save.createdAt);
	save.started = false;
	save.world = fresh.world;
	save.discovered = fresh.discovered;
	save.pages = fresh.pages;
	save.trailsUnlocked = fresh.trailsUnlocked;
	save.trail = fresh.trail;
	save.player = fresh.player;
	save.arcade = fresh.arcade;
	save.flags = fresh.flags;
}

export function resetEverything(save: SaveData, prefersReducedMotion: boolean): SaveData{
	return createDefaultSave(prefersReducedMotion, save.createdAt);
}

export function hasProgress(save: SaveData): boolean{
	if (save.started) return true;
	if (save.discovered.reactions.length > 0 || save.pages.length > 0) return true;
	if (REALMS.some(r => {
		if (r.hub) return false;
		const entry = save.world.realms[r.id];
		return !!entry && (entry.restored || entry.nodes.some(Boolean));
	})) return true;
	return Object.entries(save.world.eggs).some(([k, v]) => k !== "oldWays" && v);
}
