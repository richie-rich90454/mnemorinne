import {Container, Sprite, type Texture} from "pixi.js";
import type {TexturePack} from "./textures";
import type {AmbientKind, Palette} from "../core/realms";

export type FxKind = "glow" | "star" | "petal" | "triangle" | "dot" | "ring";

const BASE_SIZE: Record<FxKind, number> = {glow: 128, star: 96, petal: 64, triangle: 96, dot: 64, ring: 256};

export interface ParticleOpts{
	x: number;
	y: number;
	vx?: number;
	vy?: number;
	life?: number;
	size?: number;
	sizeEnd?: number;
	rot?: number;
	vr?: number;
	drag?: number;
	grav?: number;
	tint?: number;
	kind?: FxKind;
	alpha?: number;
	additive?: boolean;
	fadeIn?: number;
}

interface Particle{
	active: boolean;
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	maxLife: number;
	size: number;
	sizeEnd: number;
	rot: number;
	vr: number;
	drag: number;
	grav: number;
	tint: number;
	kind: FxKind;
	alpha: number;
	additive: boolean;
	fadeIn: number;
}

export class FxPool{
	readonly layer = new Container();
	private readonly particles: Particle[] = [];
	private readonly sprites: Sprite[] = [];
	private readonly textures: Record<FxKind, Texture>;
	private readonly cap: number;
	private cursor = 0;

	constructor(pack: TexturePack, cap = 360){
		this.cap = cap;
		this.textures = {glow: pack.glow, star: pack.star, petal: pack.petal, triangle: pack.triangle, dot: pack.dot, ring: pack.ring};
		this.layer.eventMode = "none";
		for (let i = 0; i < cap; i++){
			const s = new Sprite(pack.glow);
			s.anchor.set(0.5);
			s.visible = false;
			s.eventMode = "none";
			this.sprites.push(s);
			this.layer.addChild(s);
			this.particles.push({active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 10, sizeEnd: 0, rot: 0, vr: 0, drag: 1, grav: 0, tint: 0xffffff, kind: "glow", alpha: 1, additive: true, fadeIn: 0});
		}
	}

	clear(): void{
		for (let i = 0; i < this.cap; i++){
			this.particles[i].active = false;
			this.sprites[i].visible = false;
		}
	}

	spawn(o: ParticleOpts): void{
		// Linear probe from a rotating cursor: cheap, no allocations.
		let idx = -1;
		for (let i = 0; i < this.cap; i++){
			const k = (this.cursor + i) % this.cap;
			if (!this.particles[k].active){
				idx = k;
				this.cursor = (k + 1) % this.cap;
				break;
			}
		}
		if (idx < 0){
			idx = this.cursor;
			this.cursor = (this.cursor + 1) % this.cap;
		}
		const p = this.particles[idx];
		p.active = true;
		p.x = o.x;
		p.y = o.y;
		p.vx = o.vx ?? 0;
		p.vy = o.vy ?? 0;
		p.maxLife = o.life ?? 0.7;
		p.life = p.maxLife;
		p.size = o.size ?? 16;
		p.sizeEnd = o.sizeEnd ?? 0;
		p.rot = o.rot ?? 0;
		p.vr = o.vr ?? 0;
		p.drag = o.drag ?? 1.2;
		p.grav = o.grav ?? 0;
		p.tint = o.tint ?? 0xffffff;
		p.kind = o.kind ?? "glow";
		p.alpha = o.alpha ?? 1;
		p.additive = o.additive ?? (p.kind === "glow" || p.kind === "star" || p.kind === "ring" || p.kind === "dot");
		p.fadeIn = o.fadeIn ?? 0;
	}

	burst(x: number, y: number, count: number, colors: number[], o: Partial<ParticleOpts> = {}): void{
		// Burst options: `vx` is radial speed, `vy` is a vertical bias, `rot` is the fan centre
		// (0 = right, -PI/2 = up) and `vr` is the fan width in radians.
		for (let i = 0; i < count; i++){
			const a = (o.rot ?? 0) + (Math.random() - 0.5) * (o.vr ?? Math.PI * 2);
			const sp = (o.vx ?? 180) * (0.35 + Math.random() * 0.75);
			this.spawn({
				x: x + (Math.random() - 0.5) * Math.min(20, o.size ?? 12),
				y: y + (Math.random() - 0.5) * Math.min(20, o.size ?? 12),
				vx: Math.cos(a) * sp,
				vy: Math.sin(a) * sp + (o.vy ?? 0) * 0.55,
				life: (o.life ?? 0.7) * (0.65 + Math.random() * 0.6),
				size: (o.size ?? 16) * (0.7 + Math.random() * 0.6),
				sizeEnd: o.sizeEnd ?? 0,
				rot: Math.random() * Math.PI * 2,
				vr: (Math.random() - 0.5) * 4,
				drag: o.drag ?? 1.6,
				grav: o.grav ?? 0,
				tint: colors[Math.floor(Math.random() * colors.length)],
				kind: o.kind ?? "glow",
				alpha: o.alpha ?? 1,
				additive: o.additive,
				fadeIn: o.fadeIn ?? 0
			});
		}
	}

	ring(x: number, y: number, tint: number, size0: number, size1: number, life: number, alpha = 0.85): void{
		this.spawn({x, y, kind: "ring", size: size0, sizeEnd: size1, life, tint, alpha, additive: true, drag: 0});
	}

	update(dt: number): void{
		for (let i = 0; i < this.cap; i++){
			const p = this.particles[i];
			const s = this.sprites[i];
			if (!p.active){
				if (s.visible) s.visible = false;
				continue;
			}
			p.life -= dt;
			if (p.life <= 0){
				p.active = false;
				s.visible = false;
				continue;
			}
			const k = Math.exp(-p.drag * dt);
			p.vx *= k;
			p.vy = p.vy * k + p.grav * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.rot += p.vr * dt;
			const t = p.life / p.maxLife; // 1 -> 0
			const sz = p.sizeEnd + (p.size - p.sizeEnd) * t;
			s.visible = true;
			s.texture = this.textures[p.kind];
			s.position.set(p.x, p.y);
			s.rotation = p.rot;
			const sc = sz / BASE_SIZE[p.kind];
			s.scale.set(sc);
			s.tint = p.tint;
			s.blendMode = p.additive ? "add" : "normal";
			let a = p.alpha * Math.min(1, t * 2.2);
			if (p.fadeIn > 0) a *= Math.min(1, (1 - t) * p.maxLife / p.fadeIn);
			s.alpha = Math.max(0, Math.min(1, a));
		}
	}
}

interface AmbientSprite{
	sprite: Sprite;
	x: number;
	y: number;
	vx: number;
	vy: number;
	phase: number;
	size: number;
	color: number;
	rot: number;
	vr: number;
	life: number;
	stretch: number;
	kind: AmbientKind;
	active: boolean;
}

export class AmbientLayer{
	readonly layer = new Container();
	private readonly sprites: AmbientSprite[] = [];
	private readonly pack: TexturePack;
	private readonly cap: number;
	private viewW = 1600;
	private kind: AmbientKind = "pollen";
	private colors: string[] = ["#ffe6a3"];
	private rate = 1;
	private strength = 0;
	private time = 0;

	constructor(pack: TexturePack, cap = 72){
		this.pack = pack;
		this.cap = cap;
		this.layer.eventMode = "none";
		for (let i = 0; i < cap; i++){
			const sp = new Sprite(pack.glow);
			sp.anchor.set(0.5);
			sp.visible = false;
			sp.eventMode = "none";
			this.layer.addChild(sp);
			this.sprites.push({sprite: sp, x: 0, y: 0, vx: 0, vy: 0, phase: 0, size: 10, color: 0xffffff, rot: 0, vr: 0, life: 0, stretch: 1, kind: "pollen", active: false});
		}
	}

	resize(viewW: number): void{
		this.viewW = viewW;
	}

	configure(palette: Palette, progress: number, quality: number, reducedMotion: boolean): void{
		const kindChanged = palette.ambient !== this.kind;
		this.kind = palette.ambient;
		this.colors = palette.ambientColors;
		this.rate = palette.ambientRate;
		// Restored realms feel more alive; dormant ones keep a thinner hush.
		this.strength = 0.45 + 0.55 * progress;
		const cap = this.cap;
		const desired = Math.round(cap * Math.min(1, 0.72 * this.rate * quality * (reducedMotion ? 0.45 : 1)));
		for (let i = 0; i < cap; i++){
			const a = this.sprites[i];
			if (i >= desired){
				a.active = false;
				a.sprite.visible = false;
				continue;
			}
			if (!a.active || kindChanged) this.respawn(a, true);
		}
		if (quality <= 0 || desired === 0) return;
	}

	private respawn(a: AmbientSprite, anywhere: boolean): void{
		a.active = true;
		a.kind = this.kind;
		a.x = anywhere ? Math.random() * this.viewW : this.viewW + 30 + Math.random() * 120;
		a.y = 40 + Math.random() * 860;
		a.phase = Math.random() * Math.PI * 2;
		a.rot = Math.random() * Math.PI * 2;
		a.life = Math.random() * 10;
		a.color = parseInt(this.colors[Math.floor(Math.random() * this.colors.length)].replace("#", ""), 16);
		const sp = a.sprite;
		switch (this.kind){
			case "leaves":
				a.size = 14 + Math.random() * 18;
				a.vx = -(70 + Math.random() * 110);
				a.vy = 18 + Math.random() * 44;
				a.vr = (Math.random() - 0.5) * 3.2;
				a.stretch = 0.7;
				sp.texture = this.pack.petal;
				sp.blendMode = "normal";
				break;
			case "embers":
				a.size = 7 + Math.random() * 12;
				a.vx = -(110 + Math.random() * 170);
				a.vy = -(30 + Math.random() * 90);
				a.vr = 0;
				a.stretch = 1;
				sp.texture = this.pack.glow;
				sp.blendMode = "add";
				break;
			case "bubbles":
				a.size = 8 + Math.random() * 16;
				a.vx = -(24 + Math.random() * 50);
				a.vy = -(18 + Math.random() * 46);
				a.vr = 0;
				a.stretch = 1;
				sp.texture = this.pack.dot;
				sp.blendMode = "add";
				break;
			case "sparks":
				a.size = 9 + Math.random() * 14;
				a.vx = -(140 + Math.random() * 170);
				a.vy = -20 + Math.random() * 60;
				a.vr = (Math.random() - 0.5) * 6;
				a.stretch = 1;
				sp.texture = this.pack.star;
				sp.blendMode = "add";
				break;
			case "snow":
				a.size = 7 + Math.random() * 15;
				a.vx = -(36 + Math.random() * 60);
				a.vy = 34 + Math.random() * 60;
				a.vr = 0;
				a.stretch = 0.8;
				sp.texture = this.pack.dot;
				sp.blendMode = "normal";
				break;
			case "dust":
				a.size = 6 + Math.random() * 10;
				a.vx = -(18 + Math.random() * 46);
				a.vy = -8 + Math.random() * 20;
				a.vr = 0;
				a.stretch = 1;
				sp.texture = this.pack.glow;
				sp.blendMode = "add";
				break;
			case "winds":
				a.size = 16 + Math.random() * 18;
				a.vx = -(300 + Math.random() * 220);
				a.vy = -16 + Math.random() * 32;
				a.vr = 0;
				a.stretch = 4.6;
				sp.texture = this.pack.petal;
				sp.blendMode = "normal";
				break;
			case "pollen":
			default:
				a.size = 6 + Math.random() * 14;
				a.vx = -(12 + Math.random() * 38);
				a.vy = -14 + Math.random() * 26;
				a.vr = 0;
				a.stretch = 1;
				sp.texture = this.pack.glow;
				sp.blendMode = "add";
				break;
		}
		sp.tint = a.color;
	}

	update(dt: number): void{
		this.time += dt;
		const cap = this.cap;
		for (let i = 0; i < cap; i++){
			const a = this.sprites[i];
			const sp = a.sprite;
			if (!a.active){
				if (sp.visible) sp.visible = false;
				continue;
			}
			a.phase += dt;
			a.life += dt;
			const sway = a.kind === "leaves" || a.kind === "snow" || a.kind === "pollen" || a.kind === "winds";
			a.x += (a.vx + (sway ? Math.sin(a.phase * 1.4) * 26 : 0)) * dt;
			a.y += (a.vy + (a.kind === "leaves" || a.kind === "snow" ? Math.sin(a.phase * 0.9) * 18 : 0)) * dt;
			if (a.kind === "leaves" || a.kind === "snow") a.rot += a.vr * dt;
			if (a.x < -80 || a.x > this.viewW + 240 || a.y < -60 || a.y > 960){
				this.respawn(a, false);
				if (a.x < -80) a.x = this.viewW + 30;
				continue;
			}
			const baseScale = a.size / 128;
			sp.visible = true;
			sp.position.set(a.x, a.y);
			sp.rotation = a.kind === "winds" ? -0.12 + Math.sin(a.phase * 0.8) * 0.06 : a.rot;
			sp.scale.set(baseScale * a.stretch, baseScale);
			let alpha = this.strength;
			if (a.kind === "embers" || a.kind === "pollen" || a.kind === "sparks") alpha *= 0.55 + 0.45 * Math.sin(a.phase * 2.1 + a.color);
			if (a.kind === "leaves") alpha *= 0.8;
			if (a.kind === "winds") alpha *= 0.55;
			if (a.kind === "bubbles") alpha *= 0.55;
			sp.alpha = Math.max(0, Math.min(1, alpha));
		}
	}
}
