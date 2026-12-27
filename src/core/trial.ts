import {ELEMENT_IDS, reactionRule, type ElementId} from "./elements";

export const TRIAL_TICKS = 14400;
export const TRIAL_HZ = 240;
export const TRIAL_DT = 1 / TRIAL_HZ;
export const TRIAL_HEIGHT = 720;
export const TRIAL_PLAYER_X = 160;
export const TRIAL_SCROLL = 5;
export const TRIAL_SPAWN_INTERVAL = 54;
export const TRIAL_ORB_LEAD = 1200;
export const TRIAL_MIN_Y = 24;
export const TRIAL_MAX_Y = 696;
export const TRIAL_ORB_Y_MIN = 48;
export const TRIAL_ORB_Y_RANGE = 624;
export const TRIAL_COLLECT_X = 30;
export const TRIAL_COLLECT_Y = 38;

export function normalizeSeed(seed: number): number{
	const s = seed >>> 0;
	return s === 0 ? 1 : s;
}

/** xorshift32 with uint32 wrapping, as shared with the Go core. */
export class XorShift32{
	private s: number;
	constructor(seed: number){
		this.s = normalizeSeed(seed);
	}
	next(): number{
		let x = this.s;
		x = (x ^ (x << 13)) >>> 0;
		x = (x ^ (x >>> 17)) >>> 0;
		x = (x ^ (x << 5)) >>> 0;
		this.s = x;
		return x;
	}
}

export function packedLength(ticks: number = TRIAL_TICKS): number{
	return Math.ceil(ticks / 8);
}

export function packInputs(held: (bitIndex: number) => boolean, ticks: number = TRIAL_TICKS): Uint8Array{
	const out = new Uint8Array(packedLength(ticks));
	for (let i = 0; i < ticks; i++){
		if (held(i)) out[i >> 3] |= 1 << (i & 7);
	}
	return out;
}

export function encodeInputBits(packed: Uint8Array): string{
	let bin = "";
	for (let i = 0; i < packed.length; i++) bin += String.fromCharCode(packed[i]);
	return btoa(bin);
}

export function decodeInputBits(b64: string): Uint8Array{
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

/** FNV-1a 32-bit hash, used for offline daily seeds. */
export function hashString(str: string): number{
	let h = 0x811c9dc5;
	for (let i = 0; i < str.length; i++){
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return (h >>> 0) || 1;
}

export function utcDateString(date: Date = new Date()): string{
	return date.toISOString().slice(0, 10);
}

/**
 * Local fallback for the daily trial. Uses the same seed derivation as the Go core
 * (FNV-1a of "lost-realms-daily-YYYY-MM-DD") so offline runs match the online daily board.
 */
export function localDaily(date: string): {trialId: string; seed: number; date: string}{
	const trialId = `daily-${date}`;
	return {trialId, seed: normalizeSeed(hashString(`lost-realms-daily-${date}`)), date};
}

export function randomSeed(): number{
	const buf = new Uint32Array(1);
	if (typeof crypto !== "undefined" && crypto.getRandomValues){
		crypto.getRandomValues(buf);
		return normalizeSeed(buf[0]);
	}
	return normalizeSeed(Math.floor(Math.random() * 0xffffffff));
}

export interface TrialOrb{
	id: number;
	worldX: number;
	y: number;
	element: ElementId;
}

export interface TrialResult{
	seed: number;
	tick: number;
	score: number;
	collected: number;
	reactions: Record<string, number>;
	reactionTotal: number;
	inputs: string;
}

/**
 * Deterministic Flow Trial simulation. Tick i (0-based) corresponds to `tick = i + 1`.
 * Order per tick: spawn check, flight physics from input bit, collisions in spawn order.
 */
export class TrialSim{
	readonly seed: number;
	tick = 0;
	y = 360;
	vy = 0;
	aura: ElementId | null = null;
	score = 0;
	collected = 0;
	reactions: Record<string, number> = {};
	reactionTotal = 0;
	orbs: TrialOrb[] = [];

	// Per-tick feedback for presentation; reset at the start of every step.
	lastCollected: ElementId | null = null;
	lastReaction: string | null = null;
	lastDelta = 0;

	private readonly rng: XorShift32;
	private readonly packed: Uint8Array;
	private nextOrbId = 0;

	constructor(seed: number){
		this.seed = normalizeSeed(seed);
		this.rng = new XorShift32(this.seed);
		this.packed = new Uint8Array(packedLength());
	}

	get done(): boolean{
		return this.tick >= TRIAL_TICKS;
	}
	get playerWorldX(): number{
		return TRIAL_PLAYER_X + this.tick * TRIAL_SCROLL;
	}
	get remainingTicks(): number{
		return Math.max(0, TRIAL_TICKS - this.tick);
	}
	get inputsBase64(): string{
		return encodeInputBits(this.packed);
	}

	step(held: boolean): void{
		this.lastCollected = null;
		this.lastReaction = null;
		this.lastDelta = 0;
		if (this.tick >= TRIAL_TICKS) return;
		const i = this.tick;
		const tick = i + 1;
		this.tick = tick;
		if (held) this.packed[i >> 3] |= 1 << (i & 7);

		// (a) spawn
		if (tick % TRIAL_SPAWN_INTERVAL === 0){
			const y0 = TRIAL_ORB_Y_MIN + (this.rng.next() % TRIAL_ORB_Y_RANGE);
			const elem = ELEMENT_IDS[this.rng.next() % 7];
			this.orbs.push({id: this.nextOrbId++, worldX: tick * TRIAL_SCROLL + TRIAL_ORB_LEAD, y: y0, element: elem});
		}

		// (b) flight
		if (held) this.vy -= 0.055;
		else this.vy += 0.035;
		this.vy *= 0.99;
		if (this.vy < -7.5) this.vy = -7.5;
		else if (this.vy > 7.5) this.vy = 7.5;
		this.y += this.vy;
		if (this.y < TRIAL_MIN_Y){
			this.y = TRIAL_MIN_Y;
			this.vy = 0;
		} else if (this.y > TRIAL_MAX_Y){
			this.y = TRIAL_MAX_Y;
			this.vy = 0;
		}

		// (c) pickup, in spawn order
		const px = TRIAL_PLAYER_X + tick * TRIAL_SCROLL;
		let write = 0;
		for (let r = 0; r < this.orbs.length; r++){
			const orb = this.orbs[r];
			if (Math.abs(orb.worldX - px) <= TRIAL_COLLECT_X && Math.abs(orb.y - this.y) <= TRIAL_COLLECT_Y){
				let gain = 10;
				this.collected++;
				this.lastCollected = orb.element;
				if (this.aura === null){
					this.aura = orb.element;
				} else {
					const rule = reactionRule(this.aura, orb.element);
					if (rule && !rule.bloom){
						const bonus = rule.trialBonus ?? 0;
						gain += bonus;
						this.reactions[rule.name] = (this.reactions[rule.name] ?? 0) + 1;
						this.reactionTotal++;
						this.lastReaction = rule.name;
						this.aura = orb.element;
					}
					// A pickup that does not react leaves the carried aura unchanged (matches the Go core).
				}
				this.score += gain;
				this.lastDelta = gain;
				continue;
			}
			if (orb.worldX - px < -TRIAL_COLLECT_X) continue;
			this.orbs[write++] = orb;
		}
		this.orbs.length = write;
	}

	snapshot(): TrialResult{
		return {
			seed: this.seed,
			tick: this.tick,
			score: this.score,
			collected: this.collected,
			reactions: {...this.reactions},
			reactionTotal: this.reactionTotal,
			inputs: this.inputsBase64
		};
	}
}

/** Convenience full run used by tests and replays. */
export function runTrial(seed: number, held: (tickIndex: number) => boolean, ticks: number = TRIAL_TICKS): TrialSim{
	const sim = new TrialSim(seed);
	const n = Math.min(ticks, TRIAL_TICKS);
	for (let i = 0; i < n; i++) sim.step(held(i));
	return sim;
}

export function formatTrialTime(remainingTicks: number): string{
	const total = Math.ceil(remainingTicks / TRIAL_HZ);
	const m = Math.floor(total / 60);
	const s = total % 60;
	return `${m}:${s.toString().padStart(2, "0")}`;
}
