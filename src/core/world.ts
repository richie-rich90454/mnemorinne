import {
	reactionInfo, reactionRule, type AuraId, type ElementId, type ReactionRule
} from "./elements";
import {
	PLAYER_RADIUS, REALMS, SHOWCASE_BASE_SPEED, STORY_BASE_SPEED, Y_MAX, Y_MIN,
	realmIndexAt, type MoteSeed, type NodeKind, type NodeDef, type RealmDef
} from "./realms";

export interface EggFlags{
	firstSparkVine: boolean;
	firstSpark: boolean;
	gopher: boolean;
	lantern: boolean;
	aurora: boolean;
	oldWays: boolean;
}

export interface RealmSaveState{
	nodes: boolean[];
	restored: boolean;
}

export interface WorldSnapshot{
	realms: Record<string, RealmSaveState>;
	eggs: EggFlags;
}

export type StoryEgg = "firstSpark" | "gopher" | "lantern" | "aurora";

export function defaultEggFlags(): EggFlags{
	return {firstSparkVine: false, firstSpark: false, gopher: false, lantern: false, aurora: false, oldWays: false};
}

export function defaultWorldSnapshot(realms: readonly RealmDef[] = REALMS): WorldSnapshot{
	const rs: Record<string, RealmSaveState> = {};
	for (const r of realms){
		rs[r.id] = {nodes: r.nodes.map(() => false), restored: r.hub === true};
	}
	return {realms: rs, eggs: defaultEggFlags()};
}

export interface WorldInput{
	soar: boolean;
	dive: boolean;
	left: boolean;
	right: boolean;
	weave: boolean;
	/** Pointer/touch steering target in world Y (story/showcase only). */
	directY?: number | null;
}

export interface PlayerState{
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	aura: AuraId | null;
	flow: number;
	speedMul: number;
	boostVx: number;
	shieldT: number;
	magnetT: number;
	hushT: number;
	chord: [ElementId | null, ElementId | null];
}

export interface RuntimeNode{
	def: NodeDef;
	active: boolean;
	justActiveT: number;
}

export interface RuntimeMote extends MoteSeed{
	active: boolean;
	respawnAt: number;
}

export interface RuntimeHazard{
	x: number;
	y: number;
	cooldown: number;
	disabledUntil: number;
}

export interface RuntimeRealm{
	def: RealmDef;
	nodes: RuntimeNode[];
	motes: RuntimeMote[];
	hazards: RuntimeHazard[];
	restored: boolean;
	progress: number;
}

export interface Projectile{
	x: number;
	y: number;
	prevX: number;
	prevY: number;
	vx: number;
	vy: number;
	aura: AuraId | null;
	life: number;
	age: number;
}

export interface Restoring{
	realmRuntime: number;
	t: number;
	duration: number;
	fromProgress: number;
}

export type WorldEvent =
	| {type: "collect"; element: ElementId; auraBefore: AuraId | null; auraAfter: AuraId | null; x: number; y: number}
	| {type: "reaction"; rule: ReactionRule; x: number; y: number}
	| {type: "weave"; aura: AuraId | null; x: number; y: number}
	| {type: "node"; realmRuntime: number; nodeIndex: number; x: number; y: number; kind: NodeKind}
	| {type: "heartDenied"; reason: "locked" | "nodes" | "restored"; remaining: number; x: number; y: number}
	| {type: "restoreStart"; realmRuntime: number; x: number; y: number; duration: number}
	| {type: "restoreEnd"; realmRuntime: number; realmIndex: number}
	| {type: "realmEnter"; realmRuntime: number; prev: number}
	| {type: "egg"; egg: StoryEgg; x: number; y: number}
	| {type: "vineOpen"; x: number; y: number}
	| {type: "hint"; key: string; x: number; y: number; params?: Record<string, string | number>}
	| {type: "hushNudge"; x: number; y: number}
	| {type: "shieldBlock"; x: number; y: number}
	| {type: "finish"; x: number; y: number};

export interface WorldOptions{
	showcase?: boolean;
	/** Arcade arena mode: no seals/eggs/restoration, all realms open, wraps at the world's end. */
	arcade?: boolean;
	x?: number;
	y?: number;
}

const COLLECT_RADIUS = 54;
const WEAVE_COLLECT_X = 54;
const WEAVE_COLLECT_Y = 58;

export class World{
	readonly realms: RuntimeRealm[];
	readonly state: WorldSnapshot;
	readonly showcase: boolean;
	readonly arcade: boolean;
	private arcadeStartX = 0;
	readonly worldWidth: number;
	readonly baseSpeed: number;
	player: PlayerState;
	projectiles: Projectile[] = [];
	events: WorldEvent[] = [];
	time = 0;
	/** Motes and reactions collected during this world instance, for the HUD stat meters. */
	motes = 0;
	reactions = 0;
	currentRealm = 0;
	restoring: Restoring | null = null;
	gateX: number | null = null;
	finished = false;
	attract = false;
	attractT = 0;
	restoredAnimT = 0;

	private runtimeIndexAt(x: number): number{
		for (let i = this.realms.length - 1; i >= 0; i--){
			if (x >= this.realms[i].def.startX) return i;
		}
		return 0;
	}

	private hintAt: Record<string, number> = {};
	private nudgeCooldown = 0;
	private gateHintAt = -10;

	constructor(realms: readonly RealmDef[], state: WorldSnapshot, opts: WorldOptions = {}){
		this.showcase = !!opts.showcase;
		this.arcade = !!opts.arcade;
		this.state = state;
		this.realms = realms.map(def => {
			const saved = state.realms[def.id] ?? {nodes: def.nodes.map(() => false), restored: false};
			const nodes: RuntimeNode[] = def.nodes.map((nd, i) => ({
				def: nd, active: saved.nodes[i] === true, justActiveT: 0
			}));
			const rt: RuntimeRealm = {
				def,
				nodes,
				motes: def.motes.map(m => ({...m, active: true, respawnAt: 0})),
				hazards: def.hazards.map(h => ({x: h.x, y: h.y, cooldown: 0, disabledUntil: 0})),
				restored: def.hub ? true : saved.restored === true,
				progress: 1
			};
			rt.progress = this.computeProgress(rt);
			return rt;
		});
		this.worldWidth = this.realms[this.realms.length - 1].def.endX;
		this.baseSpeed = this.showcase ? SHOWCASE_BASE_SPEED : this.arcade ? STORY_BASE_SPEED * 1.12 : STORY_BASE_SPEED;
		const startX = opts.x ?? (this.showcase ? 200 : 420);
		if (this.arcade) this.arcadeStartX = startX;
		const startY = opts.y ?? 540;
		this.player = {
			x: startX, y: startY, prevX: startX, prevY: startY, vx: this.baseSpeed, vy: 0,
			aura: null, flow: 0, speedMul: 1, boostVx: 0, shieldT: 0, magnetT: 0, hushT: 0,
			chord: [null, null]
		};
		this.currentRealm = realmIndexAt(startX, realms);
		if (this.showcase){
			const heart = this.realms[0].def.heart;
			this.gateX = heart ? heart.x + 520 : null;
		}
	}

	private computeProgress(rt: RuntimeRealm): number{
		if (rt.restored || rt.def.hub) return 1;
		const total = rt.nodes.length + 1;
		if (total <= 1) return 1;
		let active = 0;
		for (const n of rt.nodes) if (n.active) active++;
		return active / total;
	}

	drainEvents(): WorldEvent[]{
		if (this.events.length === 0) return [];
		const out = this.events;
		this.events = [];
		return out;
	}

	realmUnlocked(rt: RuntimeRealm): boolean{
		if (this.showcase || this.arcade || rt.def.hub || rt.def.index <= 1) return true;
		return this.realms[rt.def.index - 1].restored;
	}

	restoredCount(): number{
		let n = 0;
		for (const rt of this.realms){
			if (!rt.def.hub && rt.restored) n++;
		}
		return n;
	}

	allRestored(): boolean{
		return this.realms.every(rt => rt.def.hub || rt.restored);
	}

	realmProgress(runtimeIndex: number): number{
		const rt = this.realms[runtimeIndex];
		return rt ? rt.progress : 1;
	}

	private emit(ev: WorldEvent): void{
		this.events.push(ev);
	}

	get currentSpeed(): number{
		const p = this.player;
		return Math.abs(p.vx + p.boostVx);
	}

	get maxSpeed(): number{
		return this.baseSpeed * 1.38;
	}

	private hint(key: string, x: number, y: number, cooldown = 2.5, params?: Record<string, string | number>): void{
		const slot = `${key}:${params ? JSON.stringify(params) : ""}`;
		if (this.time < (this.hintAt[slot] ?? -1)) return;
		this.hintAt[slot] = this.time + cooldown;
		const ev: WorldEvent = params ? {type: "hint", key, x, y, params} : {type: "hint", key, x, y};
		this.emit(ev);
	}

	placeAt(x: number, y: number): void{
		const p = this.player;
		const prevRealm = this.currentRealm;
		p.x = Math.max(40, Math.min(this.worldWidth - 90, x));
		p.y = Math.max(Y_MIN, Math.min(Y_MAX, y));
		p.prevX = p.x;
		p.prevY = p.y;
		p.vx = this.baseSpeed * 0.8;
		p.vy = 0;
		p.boostVx = 0;
		p.speedMul = 1;
		p.hushT = 0;
		this.projectiles = [];
		if (this.restoring) this.restoring = null;
		if (this.showcase){
			const heart = this.realms[0].def.heart;
			this.gateX = heart && !this.realms[0].restored ? heart.x + 520 : null;
		}
		this.currentRealm = this.runtimeIndexAt(p.x);
		if (this.currentRealm !== prevRealm) this.emit({type: "realmEnter", realmRuntime: this.currentRealm, prev: prevRealm});
	}

	enterAttract(): void{
		this.attract = true;
		this.attractT = 0;
		const p = this.player;
		p.x = 420;
		p.y = 520;
		p.prevX = p.x;
		p.prevY = p.y;
		p.vx = 0;
		p.vy = 0;
		p.aura = null;
		this.currentRealm = 0;
		this.projectiles = [];
	}

	exitAttract(x: number, y: number): void{
		this.attract = false;
		const p = this.player;
		p.x = p.prevX = x;
		p.y = p.prevY = y;
		p.vx = this.baseSpeed * 0.85;
		p.vy = 0;
		p.boostVx = 0;
		p.aura = null;
		p.shieldT = 0;
		p.magnetT = 0;
		p.speedMul = 1;
		p.chord = [null, null];
		this.currentRealm = this.runtimeIndexAt(x);
	}

	stepAttract(dt: number): void{
		if (!this.attract) return;
		this.time += dt;
		this.attractT += dt;
		for (const rt of this.realms){
			for (const n of rt.nodes) if (n.justActiveT > 0) n.justActiveT = Math.max(0, n.justActiveT - dt);
		}
		const p = this.player;
		p.prevX = p.x;
		p.prevY = p.y;
		const t = this.attractT;
		const nx = 340 + (0.5 + 0.5 * Math.sin(t * 0.045)) * 1760;
		const ny = 500 + Math.sin(t * 0.23) * 95 + Math.sin(t * 0.11 + 1) * 38;
		p.vx = (nx - p.x) / Math.max(dt, 1e-4);
		p.vy = (ny - p.y) / Math.max(dt, 1e-4);
		p.x = nx;
		p.y = ny;
	}

	step(dt: number, input: WorldInput): void{
		if (this.attract){
			this.stepAttract(dt);
			return;
		}
		this.time += dt;
		const p = this.player;
		p.prevX = p.x;
		p.prevY = p.y;
		p.shieldT = Math.max(0, p.shieldT - dt);
		p.magnetT = Math.max(0, p.magnetT - dt);
		p.hushT = Math.max(0, p.hushT - dt);
		this.nudgeCooldown -= dt;
		for (const rt of this.realms){
			for (const n of rt.nodes) if (n.justActiveT > 0) n.justActiveT = Math.max(0, n.justActiveT - dt);
		}
		const c = this.realms[this.currentRealm];
		if (c){
			for (const h of c.hazards) if (h.cooldown > 0) h.cooldown = Math.max(0, h.cooldown - dt);
		}

		if (this.restoring){
			this.stepRestoring(dt);
			this.reviveNearbyMotes();
			this.stepRealmTracking();
			return;
		}

		// Forward/back speed trim: immediate, readable response instead of a slow drift.
		const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
		p.speedMul += (1 + dir * 0.38 - p.speedMul) * Math.min(1, dt * 8.5);
		const target = this.baseSpeed * p.speedMul;
		p.vx += (target - p.vx) * Math.min(1, dt * 7.5);

		// Collector flight, rebuilt for a tighter, more direct feel:
		// - pointer/touch steering chases the finger/cursor Y with a fast, overshoot-free spring;
		// - keyboard/gamepad soar and dive respond in ~0.2s with a gentle hover when neutral;
		// - no more long floaty glide after releasing the key.
		const directY = input.directY;
		if (directY !== null && directY !== undefined){
			const targetY = Math.max(Y_MIN, Math.min(Y_MAX, directY));
			const desiredVy = Math.max(-920, Math.min(920, (targetY - p.y) * 13));
			p.vy += (desiredVy - p.vy) * Math.min(1, dt * 24);
		} else {
			const ay = input.dive ? 3300 : input.soar ? -2900 : 320;
			p.vy += ay * dt;
			p.vy *= Math.exp(-3.8 * dt);
			if (p.vy < -780) p.vy = -780;
			else if (p.vy > 840) p.vy = 840;
		}
		p.y += p.vy * dt;
		if (p.y < Y_MIN){
			p.y = Y_MIN;
			if (p.vy < 0) p.vy = 0;
		} else if (p.y > Y_MAX){
			p.y = Y_MAX;
			if (p.vy > 0) p.vy = 0;
		}

		p.x += (p.vx + p.boostVx) * dt;
		p.boostVx *= Math.exp(-2.0 * dt);
		if (Math.abs(p.boostVx) < 0.5) p.boostVx = 0;

		if (input.weave) this.castWeave();

		const maxX = this.worldWidth - 90;
		if (this.arcade && p.x > this.worldWidth - 150){
			// Arcade arena: loop back to the start so Endless really never ends and Classic/Rush can
			// keep collecting across the whole world.
			p.x = this.arcadeStartX;
			p.prevX = this.arcadeStartX;
			p.vx = this.baseSpeed * 0.85;
			p.boostVx = 0;
			this.projectiles = [];
		} else if (p.x > maxX){
			p.x = maxX;
			if (p.vx > 0) p.vx = 0;
			p.boostVx = 0;
		}
		if (this.gateX !== null && p.x > this.gateX){
			p.x = this.gateX;
			if (p.vx > 0) p.vx = 0;
			p.boostVx = 0;
			if (this.showcase && this.time - this.gateHintAt > 3.5){
				this.gateHintAt = this.time;
				this.emit({type: "hint", key: "hint.gate", x: p.x, y: p.y});
			}
		}
		if (p.x < 40){
			p.x = 40;
			if (p.vx < 0) p.vx = 0;
		}

		this.reviveNearbyMotes();
		this.collectMotes();
		this.stepProjectiles(dt);
		this.stepContacts();
		this.stepHazards(dt, c);
		this.stepRealmTracking();

		if (this.showcase && !this.finished && p.x >= this.worldWidth - 170){
			this.finished = true;
			this.emit({type: "finish", x: p.x, y: p.y});
		}
	}

	private reviveNearbyMotes(): void{
		const t = this.realms[this.currentRealm];
		if (!t) return;
		const px = this.player.x;
		for (const rt of this.realms){
			if (Math.abs(rt.def.startX - px) > rt.def.width + 2600) continue;
			for (const m of rt.motes){
				if (!m.active && m.respawnAt <= this.time && Math.abs(m.x - px) > 120) m.active = true;
			}
		}
	}

	private castWeave(): void{
		const p = this.player;
		const sx = p.x + 30;
		const proj: Projectile = {
			x: sx, y: p.y, prevX: sx, prevY: p.y, vx: 780, vy: p.vy * 0.25,
			aura: p.aura, life: 1.5, age: 0
		};
		this.projectiles.push(proj);
		if (this.projectiles.length > 6) this.projectiles.shift();
		this.emit({type: "weave", aura: p.aura, x: sx, y: p.y});
	}

	private collectMotes(): void{
		const p = this.player;
		const radius = COLLECT_RADIUS + (p.magnetT > 0 ? 12 : 0);
		const r2 = radius * radius;
		for (const rt of this.realms){
			if (p.x < rt.def.startX - 300 || p.x > rt.def.endX + 300) continue;
			for (const m of rt.motes){
				if (!m.active) continue;
				const dx = p.x - m.x;
				const dy = p.y - m.y;
				if (dx * dx + dy * dy <= r2){
					m.active = false;
					m.respawnAt = this.time + 16;
					this.onCollect(m.element, m.x, m.y);
					return;
				}
			}
		}
	}

	private onCollect(el: ElementId, x: number, y: number): void{
		const p = this.player;
		const before = p.aura;
		this.motes++;
		p.flow += 10;
		p.chord = [p.chord[1], el];
		const rule = before !== null ? reactionRule(before, el) : undefined;
		p.aura = rule ? (rule.product ?? el) : el;
		this.emit({type: "collect", element: el, auraBefore: before, auraAfter: p.aura, x, y});
		if (rule) this.applyReaction(rule, x, y);
	}

	private applyReaction(rule: ReactionRule, x: number, y: number): void{
		const p = this.player;
		const info = reactionInfo(rule.name);
		this.reactions++;
		p.flow += info.flow;
		// World verbs for each reaction: boosts, shields, magnet songs.
		switch (rule.name){
			case "Steamburst":
				p.vy = Math.max(-620, p.vy - 400);
				break;
			case "Frostburn":
				p.vy = Math.max(-620, p.vy - 90);
				p.boostVx += 90;
				break;
			case "Sparkflare":
				p.vy = Math.max(-620, p.vy - 170);
				p.boostVx += 230;
				break;
			case "Chillshock":
				p.magnetT = Math.max(p.magnetT, 3);
				p.boostVx += 60;
				break;
			case "Voltflow":
				p.boostVx += 310;
				break;
			case "Galeweave":
				p.vy = Math.max(-620, p.vy - 330);
				p.boostVx += 170;
				break;
			case "Stoneguard":
				p.shieldT = 9;
				break;
			case "Wildfire":
				p.boostVx += 70;
				break;
			case "Icebind":
				p.magnetT = Math.max(p.magnetT, 4.5);
				break;
			case "Lifeburst":
				p.boostVx += 50;
				break;
			case "Growthspark":
				p.magnetT = Math.max(p.magnetT, 3);
				break;
			case "Shockbloom":
				p.magnetT = Math.max(p.magnetT, 3);
				p.boostVx += 130;
				p.vy = Math.max(-620, p.vy - 130);
				break;
			case "Wildgrowth":
				p.shieldT = Math.max(p.shieldT, 4);
				p.magnetT = Math.max(p.magnetT, 3);
				break;
			case "Flamebloom":
				p.boostVx += 200;
				p.vy = Math.max(-620, p.vy - 190);
				break;
			case "Surgebloom":
				p.boostVx += 270;
				p.vy = Math.max(-620, p.vy - 160);
				break;
		}
		this.emit({type: "reaction", rule, x, y});
		if (!this.arcade){
			this.activateReactionNodes(rule.name);
			if (rule.name === "Lifeburst") this.tryOpenVine();
		}
	}

	private activateReactionNodes(name: string): void{
		const p = this.player;
		for (let ri = 0; ri < this.realms.length; ri++){
			const rt = this.realms[ri];
			if (p.x < rt.def.startX - 600 || p.x > rt.def.endX + 600) continue;
			if (!this.realmUnlocked(rt)) continue;
			for (let ni = 0; ni < rt.nodes.length; ni++){
				const node = rt.nodes[ni];
				if (node.active || node.def.kind !== "reaction" || node.def.req !== name) continue;
				const dx = node.def.x - p.x;
				const dy = node.def.y - p.y;
				if (dx * dx + dy * dy <= 470 * 470) this.activateNode(ri, ni);
			}
		}
	}

	private tryOpenVine(): void{
		if (this.showcase || this.arcade || this.state.eggs.firstSparkVine) return;
		const p = this.player;
		for (let ri = 0; ri < this.realms.length; ri++){
			const spot = this.realms[ri].def.eggs.firstSpark;
			if (!spot) continue;
			const dx = spot.vineX - p.x;
			const dy = spot.vineY - p.y;
			if (dx * dx + dy * dy <= 460 * 460){
				this.state.eggs.firstSparkVine = true;
				this.emit({type: "vineOpen", x: spot.vineX, y: spot.vineY});
			}
		}
	}

	private activateNode(ri: number, ni: number): void{
		const rt = this.realms[ri];
		const node = rt.nodes[ni];
		if (!node || node.active) return;
		if (!this.realmUnlocked(rt)){
			this.hint("hint.locked", node.def.x, node.def.y, 3);
			return;
		}
		node.active = true;
		node.justActiveT = 1;
		const saveRealm = (this.state.realms[rt.def.id] ??= {nodes: rt.def.nodes.map(() => false), restored: rt.restored});
		saveRealm.nodes[ni] = true;
		if (!this.restoring) rt.progress = this.computeProgress(rt);
		this.emit({type: "node", realmRuntime: ri, nodeIndex: ni, x: node.def.x, y: node.def.y, kind: node.def.kind});
	}

	private grantEgg(egg: StoryEgg, x: number, y: number): void{
		if (this.showcase || this.state.eggs[egg]) return;
		this.state.eggs[egg] = true;
		if (egg === "aurora") this.player.chord = [null, null];
		this.emit({type: "egg", egg, x, y});
	}

	private remainingNodes(rt: RuntimeRealm): number{
		let n = 0;
		for (const node of rt.nodes) if (!node.active) n++;
		return n;
	}

	private handleHeart(rt: RuntimeRealm, runtimeIndex: number, x: number, y: number): void{
		const heart = rt.def.heart;
		if (!heart) return;
		const p = this.player;
		if (rt.restored){
			this.hint("hint.heartRestored", x, y, 3);
			return;
		}
		if (!this.realmUnlocked(rt)){
			this.emit({type: "heartDenied", reason: "locked", remaining: 0, x, y});
			this.hint("hint.locked", x, y, 3);
			return;
		}
		const remaining = this.remainingNodes(rt);
		if (remaining > 0){
			this.emit({type: "heartDenied", reason: "nodes", remaining, x, y});
			this.hint("hint.heartNodes", x, y, 2, {n: remaining});
			return;
		}
		if (this.restoring) return;
		const duration = this.showcase ? 4.0 : 6.4;
		this.restoring = {realmRuntime: runtimeIndex, t: 0, duration, fromProgress: rt.progress};
		p.vx = 0;
		p.boostVx = 0;
		p.vy *= 0.25;
		this.projectiles = [];
		this.emit({type: "restoreStart", realmRuntime: runtimeIndex, x: heart.x, y: heart.y, duration});
	}

	private stepRestoring(dt: number): void{
		const r = this.restoring!;
		const rt = this.realms[r.realmRuntime];
		if (!rt){
			this.restoring = null;
			return;
		}
		r.t += dt;
		const e = Math.max(0, Math.min(1, r.t / r.duration));
		const eased = e * e * (3 - 2 * e);
		rt.progress = r.fromProgress + (1 - r.fromProgress) * eased;
		const p = this.player;
		const holdY = Math.max(180, Math.min(720, p.y));
		p.vy += ((holdY - p.y) * 2.2 - p.vy * 2.8) * dt;
		p.y += p.vy * dt;
		p.x += p.vx * dt;
		p.vx *= Math.exp(-3.2 * dt);
		if (r.t >= r.duration){
			rt.restored = true;
			rt.progress = 1;
			for (const node of rt.nodes) node.active = true;
			const saveRealm = (this.state.realms[rt.def.id] ??= {nodes: rt.def.nodes.map(() => false), restored: true});
			saveRealm.restored = true;
			saveRealm.nodes = rt.def.nodes.map(() => true);
			this.restoring = null;
			if (this.showcase) this.gateX = null;
			p.vx = this.baseSpeed * 0.6;
			p.vy = 0;
			this.emit({type: "restoreEnd", realmRuntime: r.realmRuntime, realmIndex: rt.def.index});
		}
	}

	private stepRealmTracking(): void{
		const ri = this.runtimeIndexAt(this.player.x);
		if (ri !== this.currentRealm){
			const prev = this.currentRealm;
			this.currentRealm = ri;
			this.emit({type: "realmEnter", realmRuntime: ri, prev});
		}
	}

	private stepHazards(dt: number, rt: RuntimeRealm | undefined): void{
		if (!rt || rt.restored || rt.def.hub || rt.progress >= 0.999) return;
		const p = this.player;
		const r = PLAYER_RADIUS + 30;
		for (const h of rt.hazards){
			if (h.disabledUntil > this.time) continue;
			if (h.cooldown > 0){
				h.cooldown = Math.max(0, h.cooldown - dt);
				continue;
			}
			const dx = h.x - p.x;
			const dy = h.y - p.y;
			if (dx * dx + dy * dy > r * r) continue;
			if (p.shieldT > 0){
				h.disabledUntil = this.time + 10;
				h.cooldown = 0.6;
				this.emit({type: "shieldBlock", x: h.x, y: h.y});
			} else if (this.nudgeCooldown <= 0 && !this.restoring){
				this.nudgeCooldown = 0.9;
				h.cooldown = 1.6;
				p.vy = -340;
				p.boostVx -= 150;
				p.vx *= 0.62;
				p.hushT = 1.1;
				this.emit({type: "hushNudge", x: h.x, y: h.y});
			}
		}
	}

	private stepContacts(): void{
		if (this.arcade) return;
		const p = this.player;
		const pr2 = (PLAYER_RADIUS + 44) * (PLAYER_RADIUS + 44);
		for (let ri = 0; ri < this.realms.length; ri++){
			const rt = this.realms[ri];
			if (p.x < rt.def.startX - 120 || p.x > rt.def.endX + 120) continue;
			for (let ni = 0; ni < rt.nodes.length; ni++){
				const node = rt.nodes[ni];
				if (node.active || node.def.kind !== "aura") continue;
				const dx = node.def.x - p.x;
				const dy = node.def.y - p.y;
				if (dx * dx + dy * dy > pr2) continue;
				if (!this.realmUnlocked(rt)) this.hint("hint.locked", node.def.x, node.def.y, 3);
				else if (p.aura === node.def.req) this.activateNode(ri, ni);
				else if (p.aura !== null) this.hint("hint.nodeAura", node.def.x, node.def.y, 2.5, {element: node.def.req});
			}
			if (rt.def.heart){
				const hd = rt.def.heart;
				const dx = hd.x - p.x;
				const dy = hd.y - p.y;
				if (dx * dx + dy * dy < 86 * 86 && !rt.restored && !this.restoring){
					const rem = this.remainingNodes(rt);
					if (!this.realmUnlocked(rt)) this.hint("hint.locked", hd.x, hd.y, 3);
					else if (rem > 0) this.hint("hint.heartContact", hd.x, hd.y, 2.5, {n: rem});
					else this.hint("hint.heartWeave", hd.x, hd.y, 2.5);
				}
			}
			if (!this.showcase) this.stepEggContacts(rt);
		}
	}

	private stepEggContacts(rt: RuntimeRealm): void{
		const p = this.player;
		const eggs = rt.def.eggs;
		const near = (x: number, y: number, r: number): boolean => {
			const dx = x - p.x;
			const dy = y - p.y;
			return dx * dx + dy * dy <= r * r;
		};
		if (eggs.firstSpark){
			const fs = eggs.firstSpark;
			if (!this.state.eggs.firstSparkVine){
				if (near(fs.vineX, fs.vineY, 62)) this.hint("hint.vine", fs.vineX, fs.vineY, 3);
			} else if (!this.state.eggs.firstSpark){
				if (near(fs.x, fs.y, 56)) this.grantEgg("firstSpark", fs.x, fs.y);
			}
		}
		if (eggs.gopher && !this.state.eggs.gopher){
			if (near(eggs.gopher.x, eggs.gopher.y, 58)) this.hint("hint.gopher", eggs.gopher.x, eggs.gopher.y, 3.5);
		}
		if (eggs.lantern && !this.state.eggs.lantern){
			if (near(eggs.lantern.x, eggs.lantern.y, 64)){
				const n = this.restoredCount();
				if (n >= 3) this.grantEgg("lantern", eggs.lantern.x, eggs.lantern.y);
				else this.hint("hint.lantern", eggs.lantern.x, eggs.lantern.y, 3.5, {n: 3 - n});
			}
		}
		if (eggs.aurora && !this.state.eggs.aurora){
			if (near(eggs.aurora.x, eggs.aurora.y, 64)) this.hint("hint.auroraSpark", eggs.aurora.x, eggs.aurora.y, 3.5);
		}
	}

	private chordReadyAurora(): boolean{
		return this.player.chord[0] === "Aero" && this.player.chord[1] === "Glacia";
	}

	/** Homing + collision. Returns a list through instance state to avoid per-tick allocations. */
	private stepProjectiles(dt: number): void{
		const p = this.player;
		let write = 0;
		for (let i = 0; i < this.projectiles.length; i++){
			const pr = this.projectiles[i];
			pr.prevX = pr.x;
			pr.prevY = pr.y;
			pr.life -= dt;
			pr.age += dt;
			const tx = this.findWeaveTarget(pr);
			if (tx !== null){
				const ty = this.homingY;
				pr.vy += ((ty - pr.y) * 5.5 - pr.vy) * Math.min(1, dt * 10);
			} else {
				pr.vy += (p.vy * 0.15 - pr.vy) * Math.min(1, dt * 2);
			}
			pr.x += pr.vx * dt;
			pr.y += pr.vy * dt;
			if (pr.y < 70){ pr.y = 70; if (pr.vy < 0) pr.vy = 0; }
			if (pr.y > 840){ pr.y = 840; if (pr.vy > 0) pr.vy = 0; }
			const hit = this.collideProjectile(pr);
			if (hit || pr.life <= 0 || pr.x > this.worldWidth || pr.x < -20) continue;
			this.projectiles[write++] = pr;
		}
		this.projectiles.length = write;
	}

	private homingX = 0;
	private homingY = 0;

	/** Finds the homing target for a weave projectile, returning its x (or null). */
	private findWeaveTarget(pr: Projectile): number | null{
		if (this.arcade) return null;
		let bestScore = Infinity;
		let found = false;
		const consider = (x: number, y: number, priority: number): void => {
			const dx = x - pr.x;
			if (dx < -30 || dx > 460) return;
			const dy = Math.abs(y - pr.y);
			if (dy > 250) return;
			const score = dx + dy * 1.25 + priority * 170;
			if (score < bestScore){
				bestScore = score;
				this.homingX = x;
				this.homingY = y;
				found = true;
			}
		};
		for (const rt of this.realms){
			if (pr.x < rt.def.startX - 520 || pr.x > rt.def.endX + 120) continue;
			const open = this.realmUnlocked(rt);
			for (const node of rt.nodes){
				if (node.active || node.def.kind !== "aura") continue;
				const prio = open && pr.aura === node.def.req ? 0 : 1;
				consider(node.def.x, node.def.y, prio);
			}
			if (rt.def.heart && !rt.restored){
				const allDone = this.remainingNodes(rt) === 0;
				const prio = open && allDone ? 0 : 1.6;
				consider(rt.def.heart.x, rt.def.heart.y, prio);
			}
			if (!this.showcase){
				const eggs = rt.def.eggs;
				if (eggs.firstSpark && !this.state.eggs.firstSpark){
					if (!this.state.eggs.firstSparkVine) consider(eggs.firstSpark.vineX, eggs.firstSpark.vineY, pr.aura === "Lifeburst" ? 0 : 1);
					else consider(eggs.firstSpark.x, eggs.firstSpark.y, 0);
				}
				if (eggs.gopher && !this.state.eggs.gopher) consider(eggs.gopher.x, eggs.gopher.y, 0);
				if (eggs.lantern && !this.state.eggs.lantern && rt.def.hub){
					consider(eggs.lantern.x, eggs.lantern.y, this.restoredCount() >= 3 ? 0 : 1);
				}
				if (eggs.aurora && !this.state.eggs.aurora){
					consider(eggs.aurora.x, eggs.aurora.y, this.chordReadyAurora() ? 0 : 1);
				}
			}
		}
		return found ? this.homingX : null;
	}

	private collideProjectile(pr: Projectile): boolean{
		const hitBox = (x: number, y: number): boolean => Math.abs(pr.x - x) <= WEAVE_COLLECT_X && Math.abs(pr.y - y) <= WEAVE_COLLECT_Y;
		if (this.arcade){
			// Arcade weave: fly through motes and collect them at range; no shrines or eggs.
			for (const rt of this.realms){
				if (pr.x < rt.def.startX - 420 || pr.x > rt.def.endX + 120) continue;
				for (const m of rt.motes){
					if (!m.active || !hitBox(m.x, m.y)) continue;
					m.active = false;
					m.respawnAt = this.time + 16;
					this.onCollect(m.element, m.x, m.y);
					return true;
				}
			}
			return false;
		}
		for (let ri = 0; ri < this.realms.length; ri++){
			const rt = this.realms[ri];
			if (pr.x < rt.def.startX - 420 || pr.x > rt.def.endX + 120) continue;
			for (let ni = 0; ni < rt.nodes.length; ni++){
				const node = rt.nodes[ni];
				if (node.active || !hitBox(node.def.x, node.def.y)) continue;
				if (!this.realmUnlocked(rt)){
					this.hint("hint.locked", node.def.x, node.def.y, 3);
				} else if (node.def.kind === "aura"){
					if (pr.aura === node.def.req) this.activateNode(ri, ni);
					else this.hint("hint.nodeAura", node.def.x, node.def.y, 2.5, {element: node.def.req});
				} else {
					this.hint("hint.nodeReaction", node.def.x, node.def.y, 2.5, {reaction: node.def.req});
				}
				return true;
			}
			if (rt.def.heart && !rt.restored && hitBox(rt.def.heart.x, rt.def.heart.y)){
				this.handleHeart(rt, ri, rt.def.heart.x, rt.def.heart.y);
				return true;
			}
			if (!this.showcase){
				const eggs = rt.def.eggs;
				if (eggs.firstSpark && !this.state.eggs.firstSpark){
					const fs = eggs.firstSpark;
					if (!this.state.eggs.firstSparkVine){
						if (hitBox(fs.vineX, fs.vineY)){
							if (pr.aura === "Lifeburst"){
								this.state.eggs.firstSparkVine = true;
								this.emit({type: "vineOpen", x: fs.vineX, y: fs.vineY});
							} else this.hint("hint.vine", fs.vineX, fs.vineY, 2.5);
							return true;
						}
					} else if (hitBox(fs.x, fs.y)){
						this.grantEgg("firstSpark", fs.x, fs.y);
						return true;
					}
				}
				if (eggs.gopher && !this.state.eggs.gopher && hitBox(eggs.gopher.x, eggs.gopher.y)){
					this.grantEgg("gopher", eggs.gopher.x, eggs.gopher.y);
					return true;
				}
				if (eggs.lantern && !this.state.eggs.lantern && hitBox(eggs.lantern.x, eggs.lantern.y)){
					const n = this.restoredCount();
					if (n >= 3) this.grantEgg("lantern", eggs.lantern.x, eggs.lantern.y);
					else this.hint("hint.lantern", eggs.lantern.x, eggs.lantern.y, 3, {n: 3 - n});
					return true;
				}
				if (eggs.aurora && !this.state.eggs.aurora && hitBox(eggs.aurora.x, eggs.aurora.y)){
					if (this.chordReadyAurora()) this.grantEgg("aurora", eggs.aurora.x, eggs.aurora.y);
					else this.hint("hint.aurora", eggs.aurora.x, eggs.aurora.y, 3);
					return true;
				}
			}
		}
		return false;
	}
}
