import {Container, Graphics, Sprite, Text, TilingSprite} from "pixi.js";
import {auraColor} from "../core/elements";
import {formatTrialTime, TRIAL_HEIGHT, type TrialSim} from "../core/trial";
import {FxPool} from "./fx";
import type {TexturePack} from "./textures";

export interface TrialRenderOpts{
	reducedMotion: boolean;
	highContrast: boolean;
	particleScale: number;
	photoSafe: boolean;
	screenShake: boolean;
	prismT: number;
	titleMode: boolean;
}

interface OrbView{
	glow: Sprite;
	orb: Sprite;
}

interface PendingFx{
	kind: "collect" | "reaction" | "none";
	element?: string;
	reaction?: string;
}

const ORB_POOL = 34;
const ORB_LABEL_POOL = 16;

export class TrialRenderer{
	readonly root = new Container();
	private readonly pack: TexturePack;
	private readonly sky: Sprite;
	private readonly sunGlow: Sprite;
	private readonly sunCore: Sprite;
	private readonly far: TilingSprite;
	private readonly near: TilingSprite;
	private readonly lane = new Container();
	private readonly rails = new Graphics();
	private readonly orbLayer = new Container();
	private readonly player = new Container();
	private readonly pHalo: Sprite;
	private readonly pRing: Sprite;
	private readonly pWingL: Sprite;
	private readonly pWingR: Sprite;
	private readonly pCore: Sprite;
	private readonly fx: FxPool;
	private readonly orbs: OrbView[] = [];
	private readonly labels: Text[] = [];
	private readonly pending: PendingFx[] = [];

	private s = 1;
	private logicalW = 1280;
	private logicalH = 720;
	private offsetY = 0;
	private time = 0;
	private speckAcc = 0;
	private trailAcc = 0;
	private shakeX = 0;

	constructor(pack: TexturePack){
		this.pack = pack;
		this.root.eventMode = "none";
		this.sky = new Sprite(pack.trialSky);
		this.sunGlow = new Sprite(pack.glow);
		this.sunGlow.anchor.set(0.5);
		this.sunGlow.blendMode = "add";
		this.sunGlow.tint = 0xffb37a;
		this.sunCore = new Sprite(pack.dot);
		this.sunCore.anchor.set(0.5);
		this.sunCore.blendMode = "add";
		this.sunCore.tint = 0xfff0d0;
		this.far = new TilingSprite({texture: pack.trialRange, width: 1280, height: 360});
		this.near = new TilingSprite({texture: pack.trialRangeFar, width: 1280, height: 300});
		for (const s of [this.sky, this.sunGlow, this.sunCore, this.far, this.near]) s.eventMode = "none";
		this.root.addChild(this.sky, this.sunGlow, this.sunCore, this.far, this.near, this.lane);
		this.lane.addChild(this.rails, this.orbLayer);
		this.fx = new FxPool(pack, 260);
		this.pWingL = new Sprite(pack.petal);
		this.pWingR = new Sprite(pack.petal);
		this.pHalo = new Sprite(pack.glow);
		this.pRing = new Sprite(pack.ring);
		this.pCore = new Sprite(pack.orb.wisp);
		for (const s of [this.pHalo, this.pRing, this.pWingL, this.pWingR, this.pCore]){
			s.anchor.set(0.5);
			s.eventMode = "none";
			this.player.addChild(s);
		}
		this.pHalo.blendMode = "add";
		this.pRing.blendMode = "add";
		this.lane.addChild(this.player, this.fx.layer);
		for (let i = 0; i < ORB_POOL; i++){
			const glow = new Sprite(pack.glow);
			glow.anchor.set(0.5);
			glow.blendMode = "add";
			const orb = new Sprite(pack.orb.Aqua);
			orb.anchor.set(0.5);
			glow.visible = false;
			orb.visible = false;
			// orbs live between rails and player: insert before the player container
			this.orbLayer.addChild(glow, orb);
			this.orbs.push({glow, orb});
		}
		for (let i = 0; i < ORB_LABEL_POOL; i++){
			const label = new Text({
				text: "",
				style: {fontFamily: "Noto Sans, Segoe UI, sans-serif", fontSize: 15, fontWeight: "bold", fill: "#fff8e8", stroke: {color: "#0a0618", width: 4}, align: "center"}
			});
			label.anchor.set(0.5, 0);
			label.visible = false;
			label.resolution = 2;
			this.orbLayer.addChild(label);
			this.labels.push(label);
		}
	}

	resize(w: number, h: number): void{
		this.s = Math.min(h / TRIAL_HEIGHT, w / 520);
		this.logicalW = w / this.s;
		this.logicalH = h / this.s;
		this.offsetY = (this.logicalH - TRIAL_HEIGHT) / 2;
		this.root.scale.set(this.s);
		this.sky.width = this.logicalW;
		this.sky.height = this.logicalH;
		this.sunGlow.position.set(this.logicalW * 0.74, this.offsetY + 150);
		this.sunGlow.scale.set(4.4, 3.6);
		this.sunGlow.alpha = 0.75;
		this.sunCore.position.set(this.logicalW * 0.74, this.offsetY + 150);
		this.sunCore.scale.set(1.7);
		this.far.width = this.logicalW;
		this.far.y = this.offsetY + 250;
		this.far.height = this.logicalH - this.far.y + 40;
		this.far.tileScale.set(1, this.far.height / 360);
		this.near.width = this.logicalW;
		this.near.y = this.offsetY + 450;
		this.near.height = this.logicalH - this.near.y + 40;
		this.near.tileScale.set(1, this.near.height / 300);
	}

	queueCollect(element: string): void{
		if (this.pending.length < 24) this.pending.push({kind: "collect", element});
	}

	queueReaction(reaction: string): void{
		if (this.pending.length < 24) this.pending.push({kind: "reaction", reaction});
	}

	clearPending(): void{
		this.pending.length = 0;
	}

	render(sim: TrialSim, prevY: number, alpha: number, dt: number, opts: TrialRenderOpts): void{
		const d = Math.min(Math.max(dt, 0), 0.1);
		this.time += d;
		const t = this.time;
		const tickFloat = sim.tick <= 0 ? 0 : (sim.tick - 1 + Math.max(0, Math.min(1, alpha)));
		const camX = tickFloat * 5; // the player stays at logical x = 160 + tick*5
		const playerX = 160 + camX;
		const py = sim.tick <= 0 ? sim.y : prevY + (sim.y - prevY) * Math.max(0, Math.min(1, alpha));

		const visibleW = this.logicalW;
		const anchor = visibleW * 0.26;
		const viewLeft = playerX - anchor;

		// background parallax
		this.far.tilePosition.x = -camX * 0.14;
		this.near.tilePosition.x = -camX * 0.36;
		const shake = opts.screenShake && !opts.reducedMotion && !opts.photoSafe ? Math.sin(t * 40) * 0.6 : 0;
		this.shakeX += (shake - this.shakeX) * 0.2;

		this.lane.position.set(-viewLeft + this.shakeX, this.offsetY);

		// lane rails and markers
		const g = this.rails;
		g.clear();
		const x0 = viewLeft - 40, x1 = viewLeft + visibleW + 40;
		const span = x1 - x0;
		// dark framing bands above and below the corridor
		g.rect(x0, -2000, span, 2024).fill({color: 0x040814, alpha: 0.42});
		g.rect(x0, 696, span, 2200).fill({color: 0x03060f, alpha: 0.55});
		// top & bottom luminous rails with soft outer glow
		g.moveTo(x0, 24).lineTo(x1, 24).stroke({width: 16, color: 0x6fd8ff, alpha: 0.16});
		g.moveTo(x0, 696).lineTo(x1, 696).stroke({width: 16, color: 0xb17bff, alpha: 0.16});
		g.moveTo(x0, 24).lineTo(x1, 24).stroke({width: 3.5, color: 0xd6f7ff, alpha: 0.95});
		g.moveTo(x0, 696).lineTo(x1, 696).stroke({width: 3.5, color: 0xf0dcff, alpha: 0.95});
		// inner lane shimmer lines
		g.moveTo(x0, 96).lineTo(x1, 96).stroke({width: 1.5, color: 0x9fe8ff, alpha: 0.12});
		g.moveTo(x0, 624).lineTo(x1, 624).stroke({width: 1.5, color: 0xd9b8ff, alpha: 0.12});
		// pylons every 300 logical px, gate rings every 1200
		const firstPylon = Math.floor(x0 / 300) * 300;
		for (let px = firstPylon; px <= x1; px += 300){
			const big = ((px % 1200) + 1200) % 1200 === 0;
			const h = big ? 96 : 46;
			g.moveTo(px, 24).lineTo(px, 24 + h * 0.6).stroke({width: big ? 4 : 2.5, color: 0xd6f7ff, alpha: big ? 0.85 : 0.5});
			g.moveTo(px, 696).lineTo(px, 696 - h * 0.6).stroke({width: big ? 4 : 2.5, color: 0xf0dcff, alpha: big ? 0.85 : 0.5});
			if (big){
				g.circle(px, 360, 170).stroke({width: 2.5, color: 0xffd9a0, alpha: 0.22});
				g.circle(px, 360, 120).stroke({width: 1.5, color: 0xffd9a0, alpha: 0.12});
			}
		}
		// centre guide lane
		g.moveTo(x0, 360).lineTo(x1, 360).stroke({width: 1.5, color: 0xffffff, alpha: 0.06});

		// orbs
		let used = 0;
		let labelIdx = 0;
		for (const lbl of this.labels){
			lbl.visible = false;
		}
		for (let i = 0; i < sim.orbs.length && used < ORB_POOL; i++){
			const o = sim.orbs[i];
			if (o.worldX < viewLeft - 70) continue;
			if (o.worldX > viewLeft + visibleW + 90) break;
			const v = this.orbs[used++];
			const col = auraColor(o.element);
			const pulse = 0.5 + 0.5 * Math.sin(t * 3 + o.id * 1.3);
			const bx = o.worldX;
			const by = o.y + Math.sin(t * 2 + o.id) * 4;
			v.glow.visible = true;
			v.glow.position.set(bx, by);
			v.glow.tint = col;
			v.glow.alpha = 0.42 + pulse * 0.22;
			v.glow.scale.set(1.25 + pulse * 0.18);
			v.orb.visible = true;
			v.orb.position.set(bx, by);
			v.orb.texture = this.pack.orb[o.element];
			v.orb.scale.set(0.62 + pulse * 0.03);
			if (opts.highContrast && labelIdx < this.labels.length){
				const lbl = this.labels[labelIdx++];
				lbl.text = o.element;
				lbl.position.set(bx, by + 34);
				lbl.visible = true;
			}
		}
		for (let i = used; i < ORB_POOL; i++){
			this.orbs[i].glow.visible = false;
			this.orbs[i].orb.visible = false;
		}

		// player
		this.player.position.set(playerX, py + Math.sin(t * 2.6) * 2);
		this.player.rotation = Math.max(-0.24, Math.min(0.24, sim.vy * 0.03));
		const aura = sim.aura;
		const auraCol = aura ? auraColor(aura) : 0xffe4a8;
		this.pHalo.tint = auraCol;
		this.pHalo.alpha = aura ? 0.78 : 0.52;
		this.pHalo.scale.set((aura ? 1.9 : 1.45) + Math.sin(t * 3.2) * 0.06);
		this.pRing.visible = true;
		this.pRing.tint = aura ? auraCol : 0xffe0a0;
		this.pRing.alpha = aura ? 0.78 + 0.18 * Math.sin(t * 4) : 0.42;
		this.pRing.rotation = t * (aura ? 1.1 : -0.5);
		this.pRing.scale.set(aura ? 0.58 : 0.42);
		const flap = Math.sin(t * 9.5) * 0.32 + (sim.vy < 0 ? -0.16 : 0.06);
		this.pWingL.tint = auraCol;
		this.pWingR.tint = auraCol;
		this.pWingL.position.set(-24, 2);
		this.pWingR.position.set(24, 2);
		this.pWingL.rotation = -1.25 + flap;
		this.pWingR.rotation = 1.25 - flap;
		this.pWingL.scale.set(0.68, 0.4);
		this.pWingR.scale.set(0.68, 0.4);
		this.pWingL.alpha = 0.9;
		this.pWingR.alpha = 0.9;
		this.pCore.scale.set(0.74 + 0.025 * Math.sin(t * 5));

		// pending bursts
		for (const ev of this.pending){
			if (ev.kind === "collect" && ev.element){
				const col = auraColor(ev.element as never);
				this.fx.burst(playerX + 12, py, Math.round(9 * opts.particleScale), [col, 0xffffff], {kind: "dot", vx: 190, vy: -10, life: 0.5, size: 16, drag: 2});
				this.fx.ring(playerX + 14, py, col, 20, 96, 0.35, 0.65);
			} else if (ev.kind === "reaction" && ev.reaction){
				this.fx.burst(playerX + 16, py, Math.round(34 * opts.particleScale), [0xffd24a, 0xff8a4a, 0x7fdcff, 0xffffff, 0xb17bff], {kind: "star", vx: 360, vy: -20, life: 0.8, size: 20, drag: 1.7});
				this.fx.ring(playerX + 16, py, 0xffe0a0, 26, 240, 0.55);
				this.fx.ring(playerX + 16, py, 0xff9a6a, 14, 150, 0.7, 0.6);
				if (!opts.photoSafe) this.fx.spawn({x: playerX + 16, y: py, kind: "glow", size: 300, sizeEnd: 80, life: 0.32, tint: 0xffe6b0, alpha: 0.65, additive: true, drag: 0});
			}
		}
		this.pending.length = 0;

		// trail & specks in lane coordinates
		if (!opts.reducedMotion || Math.floor(t * 20) % 2 === 0){
			this.trailAcc += d;
			const interval = opts.reducedMotion ? 0.085 : 0.03 / Math.max(0.5, opts.particleScale);
			while (this.trailAcc >= interval){
				this.trailAcc -= interval;
				this.fx.spawn({
					x: playerX - 16 + (Math.random() - 0.5) * 8, y: py + (Math.random() - 0.5) * 12,
					vx: -120 - Math.random() * 60, vy: (Math.random() - 0.5) * 40,
					life: 0.55, size: 13 + Math.random() * 9, kind: "glow", tint: auraCol, alpha: 0.55, additive: true, drag: 1.8
				});
			}
			// wind specks racing past
			this.speckAcc += d * (opts.reducedMotion ? 3 : 9) * opts.particleScale;
			while (this.speckAcc >= 1){
				this.speckAcc -= 1;
				const sx = viewLeft + visibleW + 80;
				this.fx.spawn({
					x: sx, y: 60 + Math.random() * 620,
					vx: -260 - Math.random() * 220, vy: -10 + Math.random() * 20,
					life: 1.8 + Math.random(), size: 8 + Math.random() * 10, kind: Math.random() < 0.3 ? "star" : "dot",
					tint: Math.random() < 0.5 ? 0x9fe8ff : 0xffc79a, alpha: 0.32, additive: true, drag: 0.1
				});
			}
		}
		this.fx.update(d);
	}

	get timerText(): string{
		return "";
	}
}

export function trialTimeText(sim: TrialSim): string{
	return formatTrialTime(sim.remainingTicks);
}
