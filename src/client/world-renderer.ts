import {
	ColorMatrixFilter, Container, Sprite, Text, TilingSprite, Texture
} from "pixi.js";
import {
	ELEMENT_BY_ID, auraColor, chordForReaction, isElement, type AuraId, type ElementId, type ReactionRule
} from "../core/elements";
import {elementName, reactionName, t} from "../core/i18n";
import type {LandmarkKind, RealmDef} from "../core/realms";
import type {Projectile, RuntimeRealm, World} from "../core/world";
import {AmbientLayer, FxPool} from "./fx";
import {
	hexToNum, makeGroundSegment, makeLandmarkTexture, makeRangeTexture, makeSkyTexture, type TexturePack
} from "./textures";

export interface RenderOpts{
	reducedMotion: boolean;
	highContrast: boolean;
	particleScale: number;
	photoSafe: boolean;
	screenShake: boolean;
	prismT: number;
	titleMode: boolean;
}

const VIRTUAL_H = 900;
const LABEL_POOL = 44;
const MOTE_POOL = 48;
const PROJ_POOL = 8;

interface NodeView{
	realmIndex: number;
	nodeIndex: number;
	container: Container;
	glow: Sprite;
	ring: Sprite;
	reqRing: Sprite;
	ring2: Sprite;
	glyphA: Sprite;
	glyphB: Sprite;
	x: number;
	y: number;
	colA: number;
	colB: number;
	isReaction: boolean;
	isAura: boolean;
	req: string;
}

interface HeartView{
	realmIndex: number;
	container: Container;
	glow: Sprite;
	core: Sprite;
	ring: Sprite;
	reqRing: Sprite;
	pips: Sprite[];
	x: number;
	y: number;
	color: number;
	total: number;
}

interface MoteView{
	halo: Sprite;
	orb: Sprite;
}

interface ProjView{
	container: Container;
	glow: Sprite;
	core: Sprite;
}

interface CrystalView{
	sprite: Sprite;
	x: number;
	y: number;
	baseScale: number;
	realmIndex: number;
	hazard: boolean;
	hazardIndex: number;
	prismOnly?: boolean;
}

interface BackgroundSet{
	sky: Texture;
	far: Texture;
	mid: Texture;
	stars: {fx: number; fy: number; size: number; phase: number; star: boolean}[];
}

interface StarSprite{
	sprite: Sprite;
	star: boolean;
}

interface TerrainEntry{
	realmId: string;
	container: Container;
	order: number;
}

export class WorldRenderer{
	readonly pack: TexturePack;
	readonly root = new Container();

	private readonly backRoot = new Container();
	private readonly frontRoot = new Container();
	private readonly backCamera = new Container();
	private readonly frontCamera = new Container();

	private readonly skyPrev: Sprite;
	private readonly skyNew: Sprite;
	private readonly farPrev: TilingSprite;
	private readonly farNew: TilingSprite;
	private readonly midPrev: TilingSprite;
	private readonly midNew: TilingSprite;
	private readonly celestialGlow: Sprite;
	private readonly celestialCore: Sprite;
	private readonly starSprites: StarSprite[] = [];

	private readonly terrainLayer = new Container();
	private readonly terrainCache = new Map<string, TerrainEntry>();
	private terrainOrder = 0;

	private readonly crystalLayer = new Container();
	private readonly nodeLayer = new Container();
	private readonly heartLayer = new Container();
	private readonly eggLayer = new Container();
	private readonly moteLayer = new Container();
	private readonly projLayer = new Container();
	private readonly fx: FxPool;
	private readonly ambient: AmbientLayer;
	private readonly weatherLayer = new Container();
	private readonly labelLayer = new Container();

	private readonly player = new Container();
	private readonly pAuraRing: Sprite;
	private readonly pShield: Sprite;
	private readonly pMagnet: Sprite;
	private readonly pHalo: Sprite;
	private readonly pWingL: Sprite;
	private readonly pWingR: Sprite;
	private readonly pCore: Sprite;

	private readonly moteViews: MoteView[] = [];
	private readonly projViews: ProjView[] = [];
	private readonly labels: Text[] = [];
	private labelCursor = 0;

	private crystals: CrystalView[] = [];
	private nodes: NodeView[] = [];
	private hearts: HeartView[] = [];
	private vineSprite!: Sprite;
	private alcoveSprite!: Sprite;
	private triangleSprite!: Sprite;
	private gopherSprite!: Sprite;
	private lanternSprite!: Sprite;
	private lanternText!: Text;
	private sparkSprite!: Sprite;
	private sparkRing!: Sprite;
	private gateWall!: Sprite;
	private worldRef: World | null = null;

	private bgCache = new Map<string, BackgroundSet>();
	private bgId: string | null = null;
	private bgSet: BackgroundSet | null = null;
	private bgSwitching = false;
	private bgFade = 1;
	private starsDensity = 0.5;
	private sunColor = 0xffffff;
	private sunGlowColor = 0xffdd99;
	private sunSize = 70;
	private sunX = 0.7;
	private sunY = 0.55;
	private moon = false;

	private hushMix = 0;
	private ambientCfgKey = "";

	private viewWv = 1600;
	private scale = 1;
	private camX = 0;
	private camInit = false;
	private time = 0;
	private px = 0;
	private py = 0;
	private trailAcc = 0;
	private restoreAcc = 0;
	private restoreRingAcc = 0;
	private fireflyAcc = 0;
	private prismAcc = 0;

	private readonly hushFilter = new ColorMatrixFilter();

	constructor(pack: TexturePack){
		this.pack = pack;
		this.root.eventMode = "none";
		this.backRoot.eventMode = "none";
		this.frontRoot.eventMode = "none";

		// ---- background layers (filtered) ----
		this.skyPrev = new Sprite(pack.trialSky);
		this.skyNew = new Sprite(pack.trialSky);
		this.skyPrev.visible = false;
		this.farPrev = new TilingSprite({texture: pack.trialRange, width: 1600, height: 360});
		this.farNew = new TilingSprite({texture: pack.trialRange, width: 1600, height: 360});
		this.midPrev = new TilingSprite({texture: pack.trialRange, width: 1600, height: 300});
		this.midNew = new TilingSprite({texture: pack.trialRange, width: 1600, height: 300});
		this.farPrev.visible = false;
		this.midPrev.visible = false;
		this.farNew.y = 330;
		this.farPrev.y = 330;
		this.midNew.y = 560;
		this.midPrev.y = 560;
		for (const s of [this.skyPrev, this.skyNew, this.farPrev, this.farNew, this.midPrev, this.midNew]){
			s.eventMode = "none";
		}
		this.celestialGlow = new Sprite(pack.glow);
		this.celestialCore = new Sprite(pack.dot);
		this.celestialGlow.anchor.set(0.5);
		this.celestialCore.anchor.set(0.5);
		this.celestialGlow.blendMode = "add";
		this.celestialCore.blendMode = "add";

		this.backRoot.addChild(this.skyPrev, this.skyNew);
		for (let i = 0; i < 64; i++){
			const sp = new Sprite(pack.dot);
			sp.anchor.set(0.5);
			sp.blendMode = "add";
			sp.visible = false;
			sp.eventMode = "none";
			this.starSprites.push({sprite: sp, star: false});
			this.backRoot.addChild(sp);
		}
		this.backRoot.addChild(this.celestialGlow, this.celestialCore, this.farPrev, this.farNew, this.midPrev, this.midNew);
		this.backCamera.addChild(this.terrainLayer);
		this.backRoot.addChild(this.backCamera);

		// ---- front layers (vivid) ----
		this.fx = new FxPool(pack, 380);
		this.ambient = new AmbientLayer(pack, 72);
		this.gateWall = new Sprite(pack.glow);
		this.gateWall.anchor.set(0.5);
		this.gateWall.blendMode = "add";
		this.gateWall.tint = 0xbfd0e6;
		this.gateWall.visible = false;
		this.gateWall.eventMode = "none";
		this.frontCamera.addChild(this.gateWall, this.crystalLayer, this.nodeLayer, this.heartLayer, this.eggLayer, this.moteLayer, this.projLayer);
		this.frontCamera.addChild(this.player);
		this.frontCamera.addChild(this.fx.layer);
		for (let i = 0; i < MOTE_POOL; i++){
			const halo = new Sprite(pack.glow);
			halo.anchor.set(0.5);
			halo.blendMode = "add";
			const orb = new Sprite(pack.orb.Aqua);
			orb.anchor.set(0.5);
			halo.visible = false;
			orb.visible = false;
			this.moteLayer.addChild(halo, orb);
			this.moteViews.push({halo, orb});
		}
		for (let i = 0; i < PROJ_POOL; i++){
			const container = new Container();
			const glow = new Sprite(pack.glow);
			glow.anchor.set(0.5);
			glow.blendMode = "add";
			const core = new Sprite(pack.orb.wisp);
			core.anchor.set(0.5);
			container.addChild(glow, core);
			container.visible = false;
			this.projLayer.addChild(container);
			this.projViews.push({container, glow, core});
		}
		this.frontRoot.addChild(this.frontCamera);

		// ---- player ----
		this.pHalo = new Sprite(pack.glow);
		this.pAuraRing = new Sprite(pack.ring);
		this.pMagnet = new Sprite(pack.ring);
		this.pShield = new Sprite(pack.ringSoft);
		this.pWingL = new Sprite(pack.petal);
		this.pWingR = new Sprite(pack.petal);
		this.pCore = new Sprite(pack.orb.wisp);
		for (const s of [this.pHalo, this.pAuraRing, this.pMagnet, this.pShield, this.pWingL, this.pWingR, this.pCore]){
			s.anchor.set(0.5);
			s.eventMode = "none";
			this.player.addChild(s);
		}
		this.pHalo.blendMode = "add";
		this.pAuraRing.blendMode = "add";
		this.pMagnet.blendMode = "add";
		this.pShield.blendMode = "add";
		this.player.eventMode = "none";

		// ---- labels, weather ----
		for (let i = 0; i < LABEL_POOL; i++){
			const txt = new Text({
				text: "",
				style: {
					fontFamily: "Noto Sans, Segoe UI, sans-serif",
					fontSize: 19,
					fontWeight: "bold",
					fill: "#fff8e8",
					stroke: {color: "#07111b", width: 5},
					align: "center",
					letterSpacing: 0.4
				}
			});
			txt.anchor.set(0.5, 1);
			txt.visible = false;
			txt.resolution = 2;
			this.labelLayer.addChild(txt);
			this.labels.push(txt);
		}
		this.frontRoot.addChild(this.labelLayer);
		this.weatherLayer.addChild(this.ambient.layer);
		this.frontRoot.addChild(this.weatherLayer);

		this.root.addChild(this.backRoot, this.frontRoot);

		// ---- eggs (created once; textures come from the pack) ----
		this.buildEggSprites();
		this.updateFilter(0);
	}

	private buildEggSprites(): void{
		this.alcoveSprite = new Sprite(this.pack.glow);
		this.alcoveSprite.anchor.set(0.5);
		this.alcoveSprite.blendMode = "add";
		this.alcoveSprite.tint = 0x16323a;
		this.vineSprite = new Sprite(this.pack.vine);
		this.vineSprite.anchor.set(0.5, 0.86);
		this.triangleSprite = new Sprite(this.pack.glyph.triangle);
		this.triangleSprite.anchor.set(0.5);
		this.triangleSprite.blendMode = "add";
		this.gopherSprite = new Sprite(this.pack.gopher);
		this.gopherSprite.anchor.set(0.5, 0.75);
		this.lanternSprite = new Sprite(this.pack.lantern);
		this.lanternSprite.anchor.set(0.5, 0.85);
		this.lanternText = new Text({
			text: "2025",
			style: {fontFamily: "Noto Sans, Segoe UI, sans-serif", fontSize: 46, fontWeight: "bold", fill: "#ffe2a0", stroke: {color: "#5a2c0e", width: 7}, letterSpacing: 2}
		});
		this.lanternText.anchor.set(0.5);
		this.lanternText.visible = false;
		this.sparkSprite = new Sprite(this.pack.glow);
		this.sparkSprite.anchor.set(0.5);
		this.sparkSprite.blendMode = "add";
		this.sparkRing = new Sprite(this.pack.ring);
		this.sparkRing.anchor.set(0.5);
		this.sparkRing.blendMode = "add";
		for (const s of [this.alcoveSprite, this.vineSprite, this.triangleSprite, this.gopherSprite, this.lanternSprite, this.lanternText, this.sparkSprite, this.sparkRing]){
			s.visible = false;
			s.eventMode = "none";
			this.eggLayer.addChild(s);
		}
	}

	// -----------------------------------------------------------------------
	// World binding
	// -----------------------------------------------------------------------

	setWorld(world: World): void{
		this.worldRef = world;
		this.camInit = false;
		this.trailAcc = 0;
		this.restoreAcc = 0;
		this.fx.clear();
		this.clearDynamic();
		for (let ri = 0; ri < world.realms.length; ri++){
			const rt = world.realms[ri];
			// crystals
			for (const st of rt.def.stills){
				const sp = new Sprite(this.pack.crystal[st.variant % this.pack.crystal.length]);
				sp.anchor.set(0.5, 1);
				sp.x = st.x;
				sp.y = st.y;
				sp.eventMode = "none";
				this.crystalLayer.addChild(sp);
				this.crystals.push({sprite: sp, x: st.x, y: st.y, baseScale: 0.62 * st.scale, realmIndex: ri, hazard: false, hazardIndex: -1});
			}
			// Heartroot has no Stillness of its own; during Prism Hush a few decorative crystals refract into view.
			if (rt.def.hub){
				const spots: [number, number, number][] = [[560, 842, 0.95], [940, 834, 0.7], [1350, 848, 1.05], [1710, 838, 0.8], [2120, 846, 1.0], [2460, 834, 0.72]];
				spots.forEach(([sx, sy, sc], i) => {
					const sp = new Sprite(this.pack.crystal[i % this.pack.crystal.length]);
					sp.anchor.set(0.5, 1);
					sp.x = rt.def.startX + sx;
					sp.y = sy;
					sp.visible = false;
					sp.eventMode = "none";
					this.crystalLayer.addChild(sp);
					this.crystals.push({sprite: sp, x: rt.def.startX + sx, y: sy, baseScale: sc, realmIndex: ri, hazard: false, hazardIndex: -1, prismOnly: true});
				});
			}
			for (let hi = 0; hi < rt.def.hazards.length; hi++){
				const hz = rt.def.hazards[hi];
				const sp = new Sprite(this.pack.crystalShard);
				sp.anchor.set(0.5);
				sp.x = hz.x;
				sp.y = hz.y;
				sp.eventMode = "none";
				this.crystalLayer.addChild(sp);
				const glow = new Sprite(this.pack.glow);
				glow.anchor.set(0.5);
				glow.blendMode = "add";
				glow.tint = 0xbfd4e6;
				glow.x = hz.x;
				glow.y = hz.y;
				glow.eventMode = "none";
				this.crystalLayer.addChild(glow);
				this.crystals.push({sprite: sp, x: hz.x, y: hz.y, baseScale: 0.95, realmIndex: ri, hazard: true, hazardIndex: hi});
				this.hazardGlows.push(glow);
			}
			// nodes
			for (let ni = 0; ni < rt.nodes.length; ni++){
				const node = rt.nodes[ni];
				const view = this.buildNodeView(ri, ni, rt, node.def.kind, node.def.req, node.def.x, node.def.y);
				this.nodes.push(view);
			}
			// heart
			if (rt.def.heart){
				this.hearts.push(this.buildHeartView(ri, rt, rt.def.heart.x, rt.def.heart.y));
			}
		}
		this.syncEggPositions(world);
	}

	private hazardGlows: Sprite[] = [];

	clearDynamic(): void{
		for (const list of [this.crystalLayer, this.nodeLayer, this.heartLayer]){
			for (const ch of list.removeChildren()) ch.destroy({children: true});
		}
		this.crystals = [];
		this.hazardGlows = [];
		this.nodes = [];
		this.hearts = [];
	}

	private buildNodeView(ri: number, ni: number, rt: RuntimeRealm, kind: string, req: string, x: number, y: number): NodeView{
		const container = new Container();
		container.x = x;
		container.y = y;
		container.eventMode = "none";
		const glow = new Sprite(this.pack.glow);
		glow.anchor.set(0.5);
		glow.blendMode = "add";
		glow.scale.set(1.55);
		const reqRing = new Sprite(this.pack.ring);
		reqRing.anchor.set(0.5);
		reqRing.blendMode = "add";
		reqRing.scale.set(0.55);
		const ring = new Sprite(this.pack.seal);
		ring.anchor.set(0.5);
		ring.scale.set(0.56);
		const ring2 = new Sprite(this.pack.ringSoft);
		ring2.anchor.set(0.5);
		ring2.blendMode = "add";
		ring2.scale.set(0.66);
		const glyphA = new Sprite(this.pack.glow);
		glyphA.anchor.set(0.5);
		const glyphB = new Sprite(this.pack.glow);
		glyphB.anchor.set(0.5);
		let colA: number, colB: number, isReaction = false, isAura = false;
		if (kind === "reaction"){
			isReaction = true;
			const [a, b] = chordForReaction(req);
			colA = ELEMENT_BY_ID[a].color;
			colB = ELEMENT_BY_ID[b].color;
			glyphA.texture = this.pack.glyph[a];
			glyphB.texture = this.pack.glyph[b];
			glyphA.scale.set(0.27);
			glyphB.scale.set(0.27);
			glyphA.position.set(-15, 0);
			glyphB.position.set(15, 0);
		} else {
			isAura = true;
			const el = (isElement(req as AuraId) ? req : "Flora") as ElementId;
			colA = colB = ELEMENT_BY_ID[el].color;
			glyphA.texture = this.pack.glyph[el];
			glyphA.scale.set(0.42);
			glyphB.texture = this.pack.glow;
			glyphB.visible = false;
		}
		container.addChild(glow, reqRing, ring, ring2, glyphA, glyphB);
		ring.tint = colB;
		reqRing.tint = colA;
		ring2.tint = 0xffffff;
		glow.tint = colB;
		this.nodeLayer.addChild(container);
		void rt;
		return {realmIndex: ri, nodeIndex: ni, container, glow, ring, reqRing, ring2, glyphA, glyphB, x, y, colA, colB, isReaction, isAura, req};
	}

	private buildHeartView(ri: number, rt: RuntimeRealm, x: number, y: number): HeartView{
		const container = new Container();
		container.x = x;
		container.y = y;
		const color = ELEMENT_BY_ID[rt.def.element].color;
		const glow = new Sprite(this.pack.glow);
		glow.anchor.set(0.5);
		glow.blendMode = "add";
		glow.tint = color;
		glow.scale.set(3.4);
		const reqRing = new Sprite(this.pack.ringSoft);
		reqRing.anchor.set(0.5);
		reqRing.blendMode = "add";
		reqRing.tint = color;
		reqRing.scale.set(1.25);
		const ring = new Sprite(this.pack.ring);
		ring.anchor.set(0.5);
		ring.blendMode = "add";
		ring.scale.set(1.0);
		const core = new Sprite(this.pack.heart);
		core.anchor.set(0.5);
		core.scale.set(0.86);
		container.addChild(glow, reqRing, ring, core);
		const pips: Sprite[] = [];
		const total = rt.nodes.length;
		for (let i = 0; i < total; i++){
			const pip = new Sprite(this.pack.dot);
			pip.anchor.set(0.5);
			pip.blendMode = "add";
			pip.scale.set(0.34);
			const a = -Math.PI * 0.92 + (i / Math.max(1, total - 1)) * Math.PI * 0.84;
			pip.position.set(Math.cos(a) * 92, -18 + Math.sin(a) * 68);
			container.addChild(pip);
			pips.push(pip);
		}
		this.heartLayer.addChild(container);
		return {realmIndex: ri, container, glow, core, ring, reqRing, pips, x, y, color, total};
	}

	private syncEggPositions(world: World): void{
		const story = !world.showcase;
		// Defaults
		this.alcoveSprite.visible = false;
		this.vineSprite.visible = false;
		this.triangleSprite.visible = false;
		this.gopherSprite.visible = false;
		this.lanternSprite.visible = false;
		this.lanternText.visible = false;
		this.sparkSprite.visible = false;
		this.sparkRing.visible = false;
		if (!story) return;
		for (const rt of world.realms){
			const eggs = rt.def.eggs;
			if (eggs.firstSpark){
				const fs = eggs.firstSpark;
				this.alcoveSprite.position.set(fs.x + 6, fs.y - 6);
				this.alcoveSprite.scale.set(1.6, 1.25);
				this.alcoveSprite.visible = true;
				this.vineSprite.position.set(fs.vineX, fs.vineY + 34);
				this.triangleSprite.position.set(fs.x, fs.y);
			}
			if (eggs.gopher){
				this.gopherSprite.position.set(eggs.gopher.x, eggs.gopher.y);
				this.gopherSprite.visible = true;
			}
			if (eggs.lantern){
				this.lanternSprite.position.set(eggs.lantern.x, eggs.lantern.y + 26);
				this.lanternSprite.visible = true;
				this.lanternText.position.set(eggs.lantern.x, eggs.lantern.y - 96);
			}
			if (eggs.aurora){
				this.sparkSprite.position.set(eggs.aurora.x, eggs.aurora.y);
				this.sparkSprite.tint = ELEMENT_BY_ID.Voltis.color;
				this.sparkRing.position.set(eggs.aurora.x, eggs.aurora.y);
				this.sparkRing.tint = ELEMENT_BY_ID.Voltis.color;
				this.sparkSprite.visible = true;
				this.sparkRing.visible = true;
			}
		}
	}

	// -----------------------------------------------------------------------
	// Sizing & background
	// -----------------------------------------------------------------------

	resize(w: number, h: number): void{
		this.scale = h / VIRTUAL_H;
		const vw = w / this.scale;
		this.viewWv = vw;
		this.root.scale.set(this.scale);
		for (const s of [this.skyPrev, this.skyNew]){
			s.width = vw;
			s.height = VIRTUAL_H;
		}
		for (const t of [this.farPrev, this.farNew, this.midPrev, this.midNew]){
			t.width = vw;
		}
		this.ambient.resize(vw);
		this.camInit = false;
	}

	private getBackground(def: RealmDef): BackgroundSet{
		const key = def.id;
		let set = this.bgCache.get(key);
		if (!set){
			const p = def.palette;
			const sky = makeSkyTexture(p);
			const far = makeRangeTexture(p, "far", 0.137 + def.seed * 0.001);
			const mid = makeRangeTexture(p, "mid", 0.613 + def.seed * 0.001);
			const stars: BackgroundSet["stars"] = [];
			let s = def.seed * 7919 + 31;
			const rnd = (): number => {
				s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
				return s / 4294967296;
			};
			for (let i = 0; i < 64; i++){
				stars.push({fx: rnd(), fy: 0.03 + rnd() * 0.44, size: 4 + rnd() * 9, phase: rnd() * 6.28, star: rnd() < 0.35});
			}
			set = {
				sky: Texture.from(sky),
				far: Texture.from(far),
				mid: Texture.from(mid),
				stars
			};
			this.bgCache.set(key, set);
		}
		return set;
	}

	private applyBackground(def: RealmDef, instant: boolean): void{
		if (this.bgId === def.id) return;
		const set = this.getBackground(def);
		const first = this.bgSet === null;
		if (first || instant){
			this.bgSet = set;
			this.skyNew.texture = set.sky;
			this.farNew.texture = set.far;
			this.midNew.texture = set.mid;
			this.skyNew.alpha = 1;
			this.farNew.alpha = 1;
			this.midNew.alpha = 1;
			this.skyPrev.visible = false;
			this.farPrev.visible = false;
			this.midPrev.visible = false;
			this.bgSwitching = false;
			this.bgFade = 1;
		} else if (this.bgSet){
			this.skyPrev.texture = this.bgSet.sky;
			this.farPrev.texture = this.bgSet.far;
			this.midPrev.texture = this.bgSet.mid;
			this.skyPrev.alpha = 1;
			this.farPrev.alpha = 1;
			this.midPrev.alpha = 1;
			this.skyPrev.visible = true;
			this.farPrev.visible = true;
			this.midPrev.visible = true;
			this.skyNew.texture = set.sky;
			this.farNew.texture = set.far;
			this.midNew.texture = set.mid;
			this.skyNew.alpha = 0;
			this.farNew.alpha = 0;
			this.midNew.alpha = 0;
			this.bgSwitching = true;
			this.bgFade = 0;
			this.bgSet = set;
		}
		const p = def.palette;
		this.bgId = def.id;
		this.starsDensity = p.stars;
		this.sunColor = hexToNum(p.sun);
		this.sunGlowColor = hexToNum(p.sunGlow);
		this.sunSize = p.sunSize;
		this.sunX = p.sunX;
		this.sunY = p.sunY;
		this.moon = p.moon;
		this.celestialGlow.tint = this.sunGlowColor;
		this.celestialCore.tint = this.sunColor;
		this.ambientCfgKey = "";
	}

	// -----------------------------------------------------------------------
	// Terrain cache
	// -----------------------------------------------------------------------

	private ensureTerrain(def: RealmDef): TerrainEntry{
		let entry = this.terrainCache.get(def.id + ":" + def.width);
		if (entry){
			entry.order = ++this.terrainOrder;
			return entry;
		}
		const key = def.id + ":" + def.width;
		const container = new Container();
		container.eventMode = "none";
		// Ground is drawn in <=1600px chunks so no texture ever exceeds common GPU limits.
		const SEG = 1600;
		for (let sx = 0; sx < def.width; sx += SEG){
			const segW = Math.min(SEG, def.width - sx);
			const ground = makeGroundSegment(def.width, sx, segW, def.palette, def.seed, def.id);
			const groundSprite = new Sprite(Texture.from(ground));
			groundSprite.x = def.startX + sx;
			groundSprite.y = 600;
			groundSprite.eventMode = "none";
			container.addChild(groundSprite);
		}
		for (const lm of def.landmarks){
			const art = makeLandmarkTexture(lm.kind as LandmarkKind, lm.variant, def.palette);
			const sp = new Sprite(Texture.from(art.canvas));
			sp.anchor.set(0.5, 1);
			sp.x = def.startX + lm.xFrac * def.width;
			sp.y = 868;
			sp.scale.set(lm.scale);
			container.addChild(sp);
		}
		this.terrainLayer.addChild(container);
		entry = {realmId: key, container, order: ++this.terrainOrder};
		this.terrainCache.set(key, entry);
		// LRU eviction beyond 3 realms
		if (this.terrainCache.size > 3){
			let oldest: TerrainEntry | null = null;
			for (const e of this.terrainCache.values()){
				if (e === entry) continue;
				if (!oldest || e.order < oldest.order) oldest = e;
			}
			if (oldest){
				this.terrainCache.delete(oldest.realmId);
				oldest.container.destroy({children: true, texture: true, textureSource: true});
			}
		}
		return entry;
	}

	// -----------------------------------------------------------------------
	// FX helpers
	// -----------------------------------------------------------------------

	private get fxScale(): number{
		return this.fxScaleValue;
	}
	private fxScaleValue = 1;

	private count(n: number): number{
		return Math.max(2, Math.round(n * this.fxScale));
	}

	fxCollect(x: number, y: number, colorHex: string): void{
		const c = hexToNum(colorHex);
		this.fx.burst(x, y, this.count(7), [c, 0xffffff], {kind: "dot", vx: 150, vy: -20, life: 0.45, size: 14, drag: 2.2});
		this.fx.ring(x, y, c, 18, 78, 0.32, 0.6);
	}

	fxWeave(x: number, y: number, aura: AuraId | null): void{
		const c = aura ? auraColor(aura) : 0xffe4a8;
		this.fx.ring(x, y, c, 14, 70, 0.3, 0.7);
		this.fx.burst(x, y, this.count(4), [c, 0xffffff], {kind: "dot", vx: 130, vy: 0, life: 0.35, size: 11, rot: 0, vr: 0.8, drag: 2.4});
	}

	fxReaction(rule: ReactionRule, x: number, y: number): void{
		const ca = auraColor(rule.a), cb = auraColor(rule.b);
		const s = this.fxScale;
		const burst = (n: number, colors: number[], o: Parameters<FxPool["burst"]>[4] = {}): void => {
			this.fx.burst(x, y, Math.round(n * s), colors, o);
		};
		const ring = (col: number, r0: number, r1: number, life: number, alpha = 0.85): void => {
			this.fx.ring(x, y, col, r0, r1, life, alpha);
		};
		const flash = (col: number, size: number, life = 0.28): void => {
			if (this.photoSafeValue) return;
			this.fx.spawn({x, y, kind: "glow", size: size * 2.2, sizeEnd: size * 0.4, life, tint: col, alpha: 0.8, additive: true, drag: 0});
		};
		switch (rule.name){
			case "Steamburst":
				burst(20, [0xffffff, 0xbfe8ff, ca, cb], {kind: "dot", vx: 170, vy: -230, grav: -150, drag: 0.7, life: 0.95, size: 16, rot: -Math.PI / 2, vr: 2.4});
				ring(0xd6f2ff, 26, 190, 0.55);
				break;
			case "Frostburn":
				burst(22, [cb, 0x9fe8ff, 0xffffff, 0xff9a5a], {kind: "star", vx: 260, vy: -40, life: 0.65, size: 13, grav: 60, drag: 1.8});
				ring(cb, 24, 170, 0.45);
				flash(0xcfefff, 70);
				break;
			case "Sparkflare":
				burst(34, [cb, 0xffd24a, 0xffffff, 0xff7a3c], {kind: "star", vx: 350, vy: -70, life: 0.7, size: 18, grav: 120, drag: 2.0});
				ring(0xffd24a, 22, 230, 0.5);
				ring(0xff7a3c, 12, 150, 0.65, 0.6);
				flash(0xffd98a, 120);
				break;
			case "Chillshock":
				burst(18, [0x8fe8ff, cb, 0xe6d4ff, 0xffffff], {kind: "star", vx: 220, vy: 30, life: 0.6, size: 12, grav: 20, drag: 1.8});
				ring(cb, 22, 165, 0.45);
				break;
			case "Voltflow":
				burst(24, [cb, 0x7fdcff, 0xffffff], {kind: "glow", vx: 420, vy: 0, rot: 0, vr: 0.8, drag: 1.2, life: 0.55, size: 15});
				ring(cb, 20, 160, 0.4);
				break;
			case "Galeweave":
				burst(24, [0xffffff, 0xc8f2e4, cb, 0xe8fff7], {kind: "petal", vx: 440, vy: -120, rot: -0.6, vr: 0.7, drag: 1.0, life: 0.75, size: 18, grav: -30});
				ring(0xd9fff2, 24, 200, 0.5);
				break;
			case "Stoneguard":
				burst(22, [0xffc66b, 0xffe6b0, cb], {kind: "star", vx: 190, vy: -30, rot: Math.PI, vr: 1.6, drag: 1.7, life: 0.9, size: 14, grav: -30});
				ring(0xffb45c, 26, 190, 0.7);
				ring(0xffe6b0, 48, 130, 0.5, 0.5);
				break;
			case "Wildfire":
				burst(28, [cb, 0xff7a3c, 0xffd24a, 0x8be07a, ca], {kind: "petal", vx: 270, vy: -110, life: 0.95, size: 18, grav: 150, drag: 1.3});
				ring(0xff9a5a, 24, 180, 0.5);
				break;
			case "Icebind":
				burst(20, [0xbfefff, 0xffffff, cb], {kind: "triangle", vx: 200, vy: -10, life: 0.95, size: 14, drag: 2.2});
				ring(0x9fe8ff, 24, 175, 0.55);
				break;
			case "Lifeburst":
				burst(24, [0x86f07a, cb, 0xffffff, 0xd9ffb0], {kind: "petal", vx: 200, vy: -80, life: 1.05, size: 18, grav: -30, drag: 1.5});
				ring(0x86f07a, 28, 220, 0.7);
				break;
			case "Growthspark":
				burst(22, [0xe2f45a, 0x86f07a, 0xffffff, cb], {kind: "star", vx: 240, vy: -50, life: 0.75, size: 14, grav: -50, drag: 1.6});
				ring(0xc8f25a, 26, 200, 0.6);
				break;
			case "Shockbloom":
				burst(44, [0xb17bff, 0x7fdcff, 0xffffff, 0xe2f45a, 0xff9aff], {kind: "star", vx: 400, vy: -60, life: 0.95, size: 19, grav: 40, drag: 1.7});
				ring(0xb17bff, 24, 300, 0.7);
				ring(0x7fdcff, 14, 210, 0.85, 0.65);
				flash(0xd9b8ff, 150, 0.32);
				break;
			case "Wildgrowth":
				burst(46, [0x86f07a, 0xff9ad6, 0xffffff, 0xd9ffb0, 0x4be08a], {kind: "petal", vx: 320, vy: -120, life: 1.25, size: 21, grav: -20, drag: 1.4});
				ring(0x86f07a, 24, 310, 0.8);
				ring(0xffc6ec, 40, 200, 0.7, 0.55);
				break;
			case "Flamebloom":
				burst(46, [0xff7a3c, 0xffd24a, 0xff4a3a, 0xffffff, 0x86f07a], {kind: "petal", vx: 360, vy: -120, life: 1.0, size: 20, grav: 130, drag: 1.5});
				ring(0xff9a4a, 22, 280, 0.7);
				ring(0xffe08a, 50, 190, 0.55, 0.6);
				flash(0xffb070, 130, 0.28);
				break;
			case "Surgebloom":
				burst(44, [0xb17bff, 0x7fdcff, 0xffffff, 0xe2f45a, 0x86f07a], {kind: "glow", vx: 430, vy: -30, life: 0.85, size: 17, rot: 0, vr: 0.9, drag: 1.4});
				ring(0xb17bff, 24, 290, 0.7);
				ring(0x7fdcff, 16, 200, 0.8, 0.6);
				break;
			default:
				burst(20, [ca, cb, 0xffffff], {kind: "star", vx: 240, vy: -40, life: 0.6, size: 14});
				ring(cb, 24, 170, 0.5);
		}
	}

	fxNode(x: number, y: number, color: number): void{
		this.fx.ring(x, y, color, 34, 250, 0.75);
		this.fx.ring(x, y, 0xffffff, 20, 140, 0.5, 0.6);
		this.fx.burst(x, y, this.count(26), [color, 0xffffff, 0xffe6a8], {kind: "star", vx: 230, vy: -50, life: 0.9, size: 14, grav: -40, drag: 1.6});
		if (!this.photoSafeValue) this.fx.spawn({x, y, kind: "glow", size: 260, sizeEnd: 70, life: 0.4, tint: color, alpha: 0.7, additive: true, drag: 0});
	}

	fxHeartDenied(x: number, y: number): void{
		this.fx.ring(x, y, 0xb8c4d4, 60, 150, 0.4, 0.5);
		this.fx.burst(x, y, this.count(10), [0xb8c4d4, 0x8e9aab], {kind: "dot", vx: 120, vy: 0, life: 0.5, size: 12});
	}

	fxEgg(x: number, y: number, color: number): void{
		this.fx.ring(x, y, 0xffe6a8, 26, 280, 0.9);
		this.fx.ring(x, y, color, 16, 180, 0.7, 0.7);
		this.fx.burst(x, y, this.count(40), [0xffe6a8, 0xffffff, color], {kind: "star", vx: 280, vy: -60, life: 1.1, size: 16, grav: -30, drag: 1.5});
		if (!this.photoSafeValue) this.fx.spawn({x, y, kind: "glow", size: 300, sizeEnd: 80, life: 0.45, tint: 0xffe6a8, alpha: 0.65, additive: true, drag: 0});
	}

	fxRestoreStart(x: number, y: number, color: number): void{
		this.fx.ring(x, y, 0xffffff, 30, 420, 0.9);
		this.fx.ring(x, y, color, 60, 520, 1.3, 0.8);
		this.fx.burst(x, y, this.count(36), [color, 0xffffff, 0xffe6a8], {kind: "star", vx: 340, vy: -60, life: 1.2, size: 16, grav: -30, drag: 1.4});
		this.restoreAcc = 0;
		this.restoreRingAcc = 0;
	}

	fxRestoreEnd(x: number, y: number, color: number): void{
		this.fx.ring(x, y, 0xffffff, 140, 900, 1.2, 0.8);
		this.fx.ring(x, y, color, 60, 700, 1.5, 0.75);
		this.fx.burst(x, y, this.count(70), [color, 0xffffff, 0xffe6a8, 0x86f07a, 0x7fdcff], {kind: "star", vx: 520, vy: -80, life: 1.6, size: 18, grav: 30, drag: 1.2});
		this.fx.burst(x, y, this.count(40), [color, 0xffffff], {kind: "petal", vx: 380, vy: -160, life: 1.8, size: 20, grav: -30, drag: 1.3});
		if (!this.photoSafeValue) this.fx.spawn({x, y, kind: "glow", size: 760, sizeEnd: 160, life: 0.6, tint: 0xffffff, alpha: 0.55, additive: true, drag: 0});
	}

	fxHushNudge(x: number, y: number): void{
		this.fx.burst(x, y, this.count(12), [0xbfc9d6, 0x8e9aab, 0xffffff], {kind: "dot", vx: 190, vy: 0, life: 0.5, size: 12});
		this.fx.ring(x, y, 0xbfc9d6, 30, 130, 0.4, 0.5);
	}

	fxShieldBlock(x: number, y: number): void{
		this.fx.ring(x, y, 0xffb45c, 20, 200, 0.5);
		this.fx.burst(x, y, this.count(22), [0xffc66b, 0xffffff, 0xc9d6e5], {kind: "triangle", vx: 260, vy: 0, life: 0.7, size: 13, drag: 1.8});
	}

	fxVineOpen(x: number, y: number): void{
		this.fx.ring(x, y, 0x86f07a, 24, 220, 0.7);
		this.fx.burst(x, y, this.count(28), [0x86f07a, 0x3d9e55, 0xd9ffb0, 0xffffff], {kind: "petal", vx: 250, vy: -70, life: 1.0, size: 18, grav: 90, drag: 1.4});
	}

	fxFinish(): void{
		// handled by DOM overlay; a few celebratory stars around the player
		this.fx.burst(this.px, this.py, this.count(40), [0xffe6a8, 0xffffff, 0x86f07a, 0x7fdcff], {kind: "star", vx: 320, vy: -120, life: 1.2, size: 16, grav: 50, drag: 1.4});
	}

	private photoSafeValue = false;

	// -----------------------------------------------------------------------
	// Main render
	// -----------------------------------------------------------------------

	render(world: World, alpha: number, dt: number, opts: RenderOpts): void{
		if (world !== this.worldRef){
			this.setWorld(world);
		}
		this.time += dt;
		const tSec = this.time;
		const d = Math.min(Math.max(dt, 0), 0.1);
		const px = world.player.prevX + (world.player.x - world.player.prevX) * alpha;
		const py = world.player.prevY + (world.player.y - world.player.prevY) * alpha;
		this.px = px;
		this.py = py;
		this.fxScaleValue = opts.particleScale;
		this.photoSafeValue = opts.photoSafe;

		const curRt = world.realms[Math.max(0, Math.min(world.realms.length - 1, world.currentRealm))];
		const curDef = curRt.def;
		const viewW = this.viewWv;

		// ---- camera ----
		const maxCam = Math.max(0, world.worldWidth - viewW);
		const narrow = viewW < 700;
		let target: number;
		let stiffness = 5.2;
		if (world.restoring){
			const rt = world.realms[world.restoring.realmRuntime];
			target = (rt?.def.heart?.x ?? px) - viewW * 0.5;
			stiffness = 2.2;
		} else {
			target = px - viewW * (narrow ? 0.42 : 0.34) + world.player.vx * (narrow ? 0.1 : 0.28);
		}
		target = Math.max(0, Math.min(maxCam, target));
		if (!this.camInit){
			this.camX = target;
			this.camInit = true;
		} else if (Math.abs(target - this.camX) > viewW * 1.5){
			// Teleports (arcade wrap, next realm, fast travel) snap the camera instead of sweeping
			// across the entire world.
			this.camX = target;
		} else {
			this.camX += (target - this.camX) * (1 - Math.exp(-stiffness * d));
		}
		const camX = this.camX;

		// shake
		let shakeX = 0, shakeY = 0;
		if (opts.screenShake && !opts.reducedMotion && !opts.photoSafe){
			const p = world.player;
			if (p.hushT > 0){
				const k = (p.hushT / 1.1) * 5;
				shakeX = Math.sin(tSec * 71) * k;
				shakeY = Math.cos(tSec * 59) * k * 0.7;
			} else if (world.restoring){
				const k = 1.6;
				shakeX = Math.sin(tSec * 43) * k;
				shakeY = Math.cos(tSec * 37) * k * 0.6;
			}
		}
		this.root.position.set(shakeX, shakeY);

		// ---- background & hush ----
		this.applyBackground(curDef, false);
		if (this.bgSwitching){
			this.bgFade = Math.min(1, this.bgFade + d / 1.25);
			const a = this.bgFade;
			this.skyNew.alpha = a;
			this.farNew.alpha = a;
			this.midNew.alpha = a;
			this.skyPrev.alpha = 1 - a;
			this.farPrev.alpha = 1 - a;
			this.midPrev.alpha = 1 - a;
			if (a >= 1){
				this.bgSwitching = false;
				this.skyPrev.visible = false;
				this.farPrev.visible = false;
				this.midPrev.visible = false;
			}
		}
		const progress = curRt.def.hub ? 1 : curRt.progress;
		const hushTarget = 1 - progress;
		this.hushMix += (hushTarget - this.hushMix) * (1 - Math.exp(-2.4 * d));
		if (Math.abs(hushTarget - this.hushMix) < 0.004) this.hushMix = hushTarget;
		this.updateFilter(this.hushMix);

		// stars + celestial parallax
		const bg = this.bgSet;
		if (bg){
			for (let i = 0; i < this.starSprites.length; i++){
				const ss = this.starSprites[i];
				const st = bg.stars[i];
				const twinkle = 0.45 + 0.55 * Math.sin(tSec * (0.6 + (i % 5) * 0.22) + st.phase);
				ss.sprite.visible = twinkle * this.starsDensity > 0.08;
				ss.sprite.texture = st.star ? this.pack.star : this.pack.dot;
				const sx = ((st.fx * viewW - camX * 0.025) % viewW + viewW) % viewW;
				ss.sprite.position.set(sx, st.fy * 470);
				const sz = st.size / (st.star ? 60 : 90);
				ss.sprite.scale.set(sz);
				ss.sprite.tint = this.sunColor;
				ss.sprite.alpha = Math.min(1, twinkle * (0.35 + this.starsDensity * 0.65));
			}
		}
		const celX = this.sunX * viewW - camX * 0.012 + 30;
		const celY = 80 + this.sunY * 420;
		const haloPulse = 1 + Math.sin(tSec * 0.6) * 0.03;
		this.celestialGlow.position.set(celX, celY);
		// glow texture is 128px, radius from size
		this.celestialGlow.scale.set((this.sunSize * 4.4 * haloPulse) / 128);
		this.celestialGlow.alpha = (this.moon ? 0.5 : 0.72) * (1 - this.hushMix * 0.35);
		this.celestialCore.position.set(celX, celY);
		this.celestialCore.scale.set((this.sunSize * (this.moon ? 1.05 : 1.35)) / 64);
		this.celestialCore.alpha = 0.95 * (1 - this.hushMix * 0.25);
		// tiling parallax
		this.farNew.tilePosition.x = -camX * 0.12;
		this.farPrev.tilePosition.x = -camX * 0.12;
		this.midNew.tilePosition.x = -camX * 0.32;
		this.midPrev.tilePosition.x = -camX * 0.32;

		// cameras
		this.backCamera.x = -camX;
		this.frontCamera.x = -camX;

		// ---- terrain ----
		this.renderTerrain(world, camX, viewW);

		// ---- ambient weather ----
		const cfgKey = `${curDef.id}:${Math.round(progress * 20)}:${opts.particleScale.toFixed(2)}:${opts.reducedMotion ? 1 : 0}`;
		if (cfgKey !== this.ambientCfgKey){
			this.ambientCfgKey = cfgKey;
			this.ambient.configure(curDef.palette, progress, opts.particleScale, opts.reducedMotion);
		}
		this.ambient.update(d);

		// ---- labels ----
		this.labelCursor = 0;

		// ---- crystals ----
		this.renderCrystals(world, camX, viewW, opts);

		// ---- gate ----
		if (world.gateX !== null && world.showcase){
			this.gateWall.visible = true;
			this.gateWall.position.set(world.gateX, 460);
			const pulse = 0.55 + 0.2 * Math.sin(tSec * 2.2);
			this.gateWall.scale.set(2.2, 6.6);
			this.gateWall.alpha = pulse * (0.4 + 0.6 * (1 - progress));
		} else {
			this.gateWall.visible = false;
		}

		// ---- nodes ----
		this.renderNodes(world, px, py, camX, viewW, tSec, opts);

		// ---- hearts ----
		this.renderHearts(world, px, py, camX, viewW, tSec, opts);

		// ---- eggs ----
		this.renderEggs(world, camX, viewW, tSec, opts);

		// ---- motes ----
		this.renderMotes(world, px, py, camX, viewW, tSec, opts);

		// ---- projectiles ----
		this.renderProjectiles(world, alpha, tSec);

		// ---- player + trail ----
		this.renderPlayer(world, px, py, tSec, d, opts);

		// ---- restoration ambience ----
		if (world.restoring) this.emitRestoration(world, camX, viewW, d, opts);

		// restored realms shed a few drifting life motes
		const lifeRate = progress > 0.02 && !curDef.hub ? 3.5 * progress : 0.6;
		this.fireflyAcc += d * lifeRate * this.fxScale * (opts.reducedMotion ? 0.35 : 1);
		while (this.fireflyAcc >= 1){
			this.fireflyAcc -= 1;
			const gx = camX + Math.random() * viewW;
			const gy = 260 + Math.random() * 560;
			this.fx.spawn({
				x: gx, y: gy, vx: -40 - Math.random() * 70, vy: -12 - Math.random() * 26,
				life: 2.4 + Math.random() * 2, size: 8 + Math.random() * 8, kind: "glow",
				tint: hexToNum(curDef.palette.groundAccent), alpha: 0.55 + 0.25 * Math.random(), additive: true, drag: 0.2
			});
		}

		// Prism Hush (The Old Ways): rainbow motes drift through the world for a short while
		if (opts.prismT > 0){
			this.prismAcc += d * 16 * this.fxScale;
			while (this.prismAcc >= 1){
				this.prismAcc -= 1;
				this.fx.spawn({
					x: camX + Math.random() * viewW, y: 150 + Math.random() * 660,
					vx: -30 - Math.random() * 70, vy: -16 - Math.random() * 44,
					life: 1.6 + Math.random() * 1.7, size: 12 + Math.random() * 15,
					kind: Math.random() < 0.55 ? "star" : "glow", tint: this.hue(Math.random()),
					alpha: 0.72, additive: true, drag: 0.4, vr: (Math.random() - 0.5) * 2
				});
			}
		} else {
			this.prismAcc = 0;
		}

		// ---- fx update & labels flush ----
		this.fx.update(d);
		for (let i = this.labelCursor; i < this.labels.length; i++) this.labels[i].visible = false;
		this.placeLabelCamera(camX);
	}

	private placeLabelCamera(camX: number): void{
		this.labelLayer.x = -camX;
	}

	private updateFilter(mix: number): void{
		if (mix <= 0.012){
			if (this.backRoot.filters) this.backRoot.filters = null;
			return;
		}
		if (!this.backRoot.filters || this.backRoot.filters.length === 0) this.backRoot.filters = [this.hushFilter];
		const m = Math.max(0, Math.min(1, mix));
		const sat = 1 - m * 0.92;
		const lum = 0.9 - m * 0.04;
		const r = 0.2126, g = 0.7152, b = 0.0722;
		const cold = 0.035 * m;
		const mat = [
			(r + (1 - r) * sat) * lum, (g - g * sat) * lum, (b - b * sat) * lum, 0, cold,
			(r - r * sat) * lum, (g + (1 - g) * sat) * lum, (b - b * sat) * lum, 0, cold * 0.8,
			(r - r * sat) * lum, (g - g * sat) * lum, (b + (1 - b) * sat) * lum, 0, cold * 0.5,
			0, 0, 0, 1, 0
		];
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(this.hushFilter as any).matrix = mat;
	}

	private renderTerrain(world: World, camX: number, viewW: number): void{
		const minX = camX - 600;
		const maxX = camX + viewW + 700;
		const active = new Set<string>();
		for (const rt of world.realms){
			const def = rt.def;
			if (def.endX < minX || def.startX > maxX) continue;
			const entry = this.ensureTerrain(def);
			active.add(entry.realmId);
			entry.container.visible = true;
		}
		for (const [k, e] of this.terrainCache){
			if (!active.has(k)) e.container.visible = false;
		}
	}

	private nextLabel(text: string, x: number, y: number, alpha: number, color = "#fff8e8"): void{
		if (this.labelCursor >= this.labels.length) return;
		const lbl = this.labels[this.labelCursor++];
		if (lbl.text !== text) lbl.text = text;
		lbl.position.set(x, y);
		lbl.alpha = alpha;
		lbl.style.fill = color;
		lbl.visible = true;
	}

	private renderCrystals(world: World, camX: number, viewW: number, opts: RenderOpts): void{
		const prism = opts.prismT > 0;
		const t = this.time;
		let glowIdx = 0;
		for (const c of this.crystals){
			const rt = world.realms[c.realmIndex];
			if (!rt){
				c.sprite.visible = false;
				continue;
			}
			if (c.x < camX - 260 || c.x > camX + viewW + 260){
				c.sprite.visible = false;
				if (c.hazard) glowIdx++;
				continue;
			}
			if (c.sprite === undefined) continue;
			if (rt.def.hub){
				if (c.hazard) glowIdx++;
				if (c.prismOnly && prism){
					c.sprite.visible = true;
					c.sprite.position.set(c.x, c.y);
					c.sprite.scale.set(c.baseScale * (0.9 + 0.06 * Math.sin(t * 1.7 + c.x * 0.02)));
					c.sprite.tint = this.hue(t * 0.4 + c.x * 0.0021);
					c.sprite.alpha = 0.92;
				} else {
					c.sprite.visible = false;
				}
				continue;
			}
			if (c.hazard){
				const hz = rt.hazards[c.hazardIndex];
				const glow = this.hazardGlows[glowIdx++];
				const visible = !!hz && !rt.restored && rt.progress < 0.999 && world.time >= hz.disabledUntil;
				c.sprite.visible = visible;
				if (glow){
					glow.visible = visible;
					if (visible){
						const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + c.x * 0.01);
						glow.position.set(c.x, c.y);
						glow.scale.set(1.9 + pulse * 0.35);
						glow.alpha = 0.34 + pulse * 0.2;
						glow.tint = prism ? this.hue(t * 0.5 + c.x * 0.01) : 0xbfd4e6;
					}
				}
				c.sprite.position.set(c.x, c.y);
				c.sprite.scale.set(c.baseScale * 0.9 + 0.03 * Math.sin(t * 1.8 + c.y));
				c.sprite.rotation = 0.06 * Math.sin(t * 0.9 + c.x * 0.02);
				if (prism){
					c.sprite.tint = this.hue(t * 0.5 + c.x * 0.012 + c.y * 0.004);
				} else {
					c.sprite.tint = 0xc4d2e2;
				}
				continue;
			}
			const dormant = Math.max(0, 1 - rt.progress);
			const alpha = rt.restored ? 0 : Math.min(1, dormant * 1.25);
			if (alpha <= 0.03){
				c.sprite.visible = false;
				continue;
			}
			c.sprite.visible = true;
			c.sprite.alpha = alpha * 0.95;
			c.sprite.scale.set(c.baseScale * (1 + (1 - dormant) * -0.18));
			if (prism){
				c.sprite.tint = this.hue(t * 0.45 + c.x * 0.011 + c.y * 0.003);
			} else {
				c.sprite.tint = 0xdfe7f0;
			}
		}
	}

	private hue(h: number): number{
		const hh = ((h % 1) + 1) % 1;
		const s = 0.72, l = 0.76;
		const a = s * Math.min(l, 1 - l);
		const f = (n: number): number => {
			const k = (n + hh * 12) % 12;
			return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
		};
		const r = Math.round(f(0) * 255), g = Math.round(f(8) * 255), b = Math.round(f(4) * 255);
		return (r << 16) | (g << 8) | b;
	}

	private renderNodes(world: World, px: number, py: number, camX: number, viewW: number, tSec: number, opts: RenderOpts): void{
		for (const v of this.nodes){
			const rt = world.realms[v.realmIndex];
			if (!rt || v.x < camX - 140 || v.x > camX + viewW + 140){
				v.container.visible = false;
				continue;
			}
			const node = rt.nodes[v.nodeIndex];
			if (!node){
				v.container.visible = false;
				continue;
			}
			v.container.visible = true;
			const active = node.active;
			const locked = !world.realmUnlocked(rt);
			const pulse = 0.5 + 0.5 * Math.sin(tSec * 2 + v.x * 0.013);
			const pop = node.justActiveT > 0 ? Math.sin(Math.min(1, (1 - node.justActiveT)) * Math.PI) : 0;
			v.container.scale.set(1 + pop * 0.18 + (active ? Math.sin(tSec * 2.4 + v.x * 0.01) * 0.025 : 0));
			if (active){
				v.ring.tint = v.colB;
				v.reqRing.tint = v.colA;
				v.reqRing.alpha = 0.55;
				v.glow.tint = v.colB;
				v.glow.alpha = 0.55 + pulse * 0.2;
				v.glow.scale.set(1.85 + pulse * 0.15);
				v.ring.alpha = 1;
				v.ring2.visible = true;
				v.ring2.tint = 0xffffff;
				v.ring2.alpha = 0.35 + pulse * 0.3;
				v.ring2.rotation = tSec * 0.5 * (v.nodeIndex % 2 === 0 ? 1 : -1);
				v.glyphA.tint = 0xffffff;
				v.glyphB.tint = 0xffffff;
				v.glyphA.alpha = 1;
				v.glyphB.alpha = 1;
			} else {
				v.ring.tint = locked ? 0x6f7c8c : 0x9aa7b8;
				v.ring.alpha = 0.88;
				v.reqRing.tint = v.colA;
				v.reqRing.alpha = 0.5 + pulse * 0.35;
				v.reqRing.scale.set(0.55 + pulse * 0.06);
				v.glow.tint = v.colB;
				v.glow.alpha = locked ? 0.08 : 0.2 + pulse * 0.14;
				v.glow.scale.set(1.5);
				v.ring2.visible = false;
				v.glyphA.tint = 0xe8eef6;
				v.glyphB.tint = v.isReaction ? 0xe8eef6 : 0xffffff;
				v.glyphA.alpha = locked ? 0.4 : 0.72;
				v.glyphB.alpha = locked ? 0.3 : v.isReaction ? 0.6 : 0;
			}
			const dist = Math.abs(v.x - px) + Math.abs(v.y - py);
			if (opts.highContrast || dist < 430){
				const label = v.isReaction
					? `${chordLabel(v.req)} · ${reactionName(v.req)}`
					: `${t("hud.seal")} · ${elementName(v.req)}`;
				this.nextLabel(label, v.x, v.y - 78, opts.highContrast ? 1 : 0.82, locked ? "#b8c2d0" : "#fff6e4");
			}
		}
	}

	private renderHearts(world: World, px: number, py: number, camX: number, viewW: number, tSec: number, opts: RenderOpts): void{
		for (const h of this.hearts){
			const rt = world.realms[h.realmIndex];
			if (!rt || h.x < camX - 240 || h.x > camX + viewW + 240){
				h.container.visible = false;
				continue;
			}
			h.container.visible = true;
			let active = 0;
			for (let i = 0; i < rt.nodes.length; i++){
				if (rt.nodes[i].active) active++;
				const pip = h.pips[i];
				if (pip){
					pip.tint = rt.nodes[i].active ? h.color : (rt.restored ? h.color : 0x7f8b9c);
					pip.alpha = rt.nodes[i].active ? 0.95 : 0.55;
				}
			}
			const ready = active >= rt.nodes.length && !rt.restored;
			const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.2);
			const restoring = world.restoring && world.restoring.realmRuntime === h.realmIndex;
			if (rt.restored){
				h.core.tint = 0xffffff;
				h.ring.tint = h.color;
				h.ring.alpha = 0.85;
				h.ring.rotation = tSec * 0.15;
				h.reqRing.tint = 0xffffff;
				h.reqRing.alpha = 0.4 + pulse * 0.2;
				h.glow.tint = h.color;
				h.glow.alpha = 0.6 + pulse * 0.15;
				h.glow.scale.set(4.0 + pulse * 0.3);
				h.core.scale.set(0.92 + pulse * 0.03);
			} else if (restoring){
				h.core.tint = 0xffffff;
				h.ring.tint = h.color;
				h.ring.alpha = 1;
				h.ring.rotation = tSec * 1.4;
				h.reqRing.tint = 0xffffff;
				h.reqRing.alpha = 0.7;
				h.reqRing.scale.set(1.3 + pulse * 0.3);
				h.glow.tint = 0xffffff;
				h.glow.alpha = 0.8;
				h.glow.scale.set(6 + pulse * 1.2);
				h.core.scale.set(1.05 + pulse * 0.08);
			} else if (ready){
				h.core.tint = 0xffffff;
				h.ring.tint = h.color;
				h.ring.alpha = 1;
				h.ring.rotation = tSec * 0.7;
				h.reqRing.tint = h.color;
				h.reqRing.alpha = 0.65 + pulse * 0.3;
				h.reqRing.scale.set(1.35 + pulse * 0.12);
				h.glow.tint = h.color;
				h.glow.alpha = 0.7 + pulse * 0.25;
				h.glow.scale.set(4.6 + pulse * 0.5);
				h.core.scale.set(0.95 + pulse * 0.06);
			} else {
				const locked = !world.realmUnlocked(rt);
				h.core.tint = 0xc7d0dc;
				h.ring.tint = locked ? 0x66727f : 0x8d9aab;
				h.ring.alpha = 0.75;
				h.ring.rotation = 0;
				h.reqRing.tint = h.color;
				h.reqRing.alpha = locked ? 0.16 : 0.3 + pulse * 0.18;
				h.reqRing.scale.set(1.18);
				h.glow.tint = h.color;
				h.glow.alpha = locked ? 0.08 : 0.2 + pulse * 0.1;
				h.glow.scale.set(3.0);
				h.core.scale.set(0.82);
			}
			const near = Math.abs(h.x - px) + Math.abs(h.y - py) < 600;
			if (opts.highContrast || near){
				const text = rt.restored
					? `${t("hud.heart")} · ${t("atlas.restored")}`
					: restoring ? t("banner.restoring")
						: ready ? t("hint.heartWeave")
							: `${t("hud.heart")} · ${active}/${rt.nodes.length}`;
				this.nextLabel(text, h.x, h.y - 118 - (ready ? 12 : 0), opts.highContrast || ready ? 1 : 0.86, rt.restored ? "#fff3d0" : "#fff6e4");
			}
		}
	}

	private renderEggs(world: World, camX: number, viewW: number, tSec: number, opts: RenderOpts): void{
		if (world.showcase || world.arcade) return;
		const eggs = world.state.eggs;
		const inView = (x: number): boolean => x > camX - 200 && x < camX + viewW + 200;
		this.alcoveSprite.visible = false;
		this.vineSprite.visible = false;
		this.triangleSprite.visible = false;
		this.gopherSprite.visible = false;
		this.lanternSprite.visible = false;
		this.lanternText.visible = false;
		this.sparkSprite.visible = false;
		this.sparkRing.visible = false;
		for (const rt of world.realms){
			const eg = rt.def.eggs;
			if (eg.firstSpark && inView(eg.firstSpark.vineX)){
				const fs = eg.firstSpark;
				this.alcoveSprite.visible = true;
				this.alcoveSprite.position.set(fs.x + 8, fs.y - 4);
				this.alcoveSprite.alpha = 0.85;
				if (!eggs.firstSparkVine){
					this.vineSprite.visible = true;
					this.vineSprite.position.set(fs.vineX, fs.vineY + 36);
					this.vineSprite.alpha = 0.95;
					this.vineSprite.tint = 0xaeb9b2;
					this.vineSprite.scale.set(0.78, 0.74 + 0.01 * Math.sin(tSec * 1.6));
					this.triangleSprite.visible = true;
					this.triangleSprite.position.set(fs.x, fs.y);
					this.triangleSprite.alpha = 0.22 + 0.08 * Math.sin(tSec * 2);
					this.triangleSprite.scale.set(0.42);
					this.triangleSprite.tint = 0xffffff;
				} else if (!eggs.firstSpark){
					this.triangleSprite.visible = true;
					const pulse = 0.5 + 0.5 * Math.sin(tSec * 3);
					this.triangleSprite.position.set(fs.x, fs.y + Math.sin(tSec * 1.4) * 6);
					this.triangleSprite.alpha = 0.75 + pulse * 0.25;
					this.triangleSprite.scale.set(0.62 + pulse * 0.06);
					this.triangleSprite.tint = 0xffffff;
					this.nextLabel(t("page.firstSpark.title"), fs.x, fs.y - 52, 0.95, "#ffffff");
				}
			}
			if (eg.gopher && inView(eg.gopher.x) && !eggs.gopher){
				this.gopherSprite.visible = true;
				this.gopherSprite.position.set(eg.gopher.x, eg.gopher.y + Math.sin(tSec * 2.1) * 2);
				this.gopherSprite.scale.set(0.72);
				this.gopherSprite.tint = 0xd9c08a;
				this.gopherSprite.alpha = 0.95;
				if (opts.highContrast){
					this.nextLabel("Brass gopher", eg.gopher.x, eg.gopher.y - 56, 0.95, "#ffe2a0");
				}
			}
			if (eg.lantern && inView(eg.lantern.x)){
				const lit = world.restoredCount() >= 3 || eggs.lantern;
				this.lanternSprite.visible = true;
				this.lanternSprite.position.set(eg.lantern.x, eg.lantern.y + 26 + Math.sin(tSec * 1.3) * 4);
				this.lanternSprite.scale.set(0.62);
				this.lanternSprite.tint = lit ? 0xffffff : 0x5f6c7c;
				this.lanternSprite.alpha = lit ? 1 : 0.72;
				if (eggs.lantern){
					this.lanternText.visible = true;
					const bob = Math.sin(tSec * 1.1) * 8;
					this.lanternText.position.set(eg.lantern.x, eg.lantern.y - 86 + bob);
					this.lanternText.alpha = 0.78 + 0.22 * Math.sin(tSec * 2.4);
					this.lanternText.scale.set(1);
				} else if (opts.highContrast){
					this.nextLabel(t("page.lantern.title"), eg.lantern.x, eg.lantern.y - 48, 0.95, "#ffe2a0");
				}
			}
			if (eg.aurora && inView(eg.aurora.x) && !eggs.aurora){
				const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.8);
				this.sparkSprite.visible = true;
				this.sparkSprite.position.set(eg.aurora.x, eg.aurora.y);
				this.sparkSprite.alpha = 0.55 + pulse * 0.3;
				this.sparkSprite.scale.set(1.2 + pulse * 0.2);
				this.sparkSprite.tint = 0x9a4bd0;
				this.sparkRing.visible = true;
				this.sparkRing.position.set(eg.aurora.x, eg.aurora.y);
				this.sparkRing.rotation = tSec * 0.4;
				this.sparkRing.scale.set(0.42);
				this.sparkRing.tint = 0xb17bff;
				this.sparkRing.alpha = 0.5 + pulse * 0.3;
				if (opts.highContrast){
					this.nextLabel("Silent spark", eg.aurora.x, eg.aurora.y - 46, 0.95, "#e6d4ff");
				}
			}
		}
	}

	private renderMotes(world: World, px: number, py: number, camX: number, viewW: number, tSec: number, opts: RenderOpts): void{
		let used = 0;
		const magnet = world.player.magnetT > 0;
		for (const rt of world.realms){
			const def = rt.def;
			if (def.endX < camX - 100 || def.startX > camX + viewW + 100) continue;
			for (const m of rt.motes){
				if (!m.active) continue;
				if (m.x < camX - 70 || m.x > camX + viewW + 70) continue;
				if (used >= MOTE_POOL) break;
				const view = this.moteViews[used++];
				const color = ELEMENT_BY_ID[m.element].color;
				let rx = m.x;
				let ry = m.y + Math.sin(tSec * 1.7 + m.phase) * 7;
				if (magnet){
					const dx = px - rx, dy = py - ry;
					const dist = Math.hypot(dx, dy);
					if (dist < 240 && dist > 1){
						const k = (1 - dist / 240) * 0.5;
						rx += dx * k;
						ry += dy * k;
					}
				}
				const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.3 + m.phase);
				view.halo.visible = true;
				view.halo.position.set(rx, ry);
				view.halo.tint = color;
				view.halo.alpha = 0.34 + pulse * 0.2;
				view.halo.scale.set(0.95 + pulse * 0.14);
				view.orb.visible = true;
				view.orb.position.set(rx, ry);
				view.orb.texture = this.pack.orb[m.element];
				view.orb.scale.set(0.5 + pulse * 0.025);
				view.orb.rotation = Math.sin(tSec * 0.8 + m.phase) * 0.08;
				if (opts.highContrast){
					this.nextLabel(elementName(m.element), rx, ry - 34, 0.95);
				}
			}
		}
		for (let i = used; i < MOTE_POOL; i++){
			this.moteViews[i].halo.visible = false;
			this.moteViews[i].orb.visible = false;
		}
	}

	private renderProjectiles(world: World, alpha: number, tSec: number): void{
		const list: Projectile[] = world.projectiles;
		let used = 0;
		for (let i = 0; i < list.length && used < PROJ_POOL; i++){
			const pr = list[i];
			const v = this.projViews[used++];
			const x = pr.prevX + (pr.x - pr.prevX) * alpha;
			const y = pr.prevY + (pr.y - pr.prevY) * alpha;
			const col = pr.aura ? auraColor(pr.aura) : 0xffe4a8;
			v.container.visible = true;
			v.container.position.set(x, y);
			v.glow.tint = col;
			v.glow.alpha = 0.75;
			const pulse = 0.5 + 0.5 * Math.sin(tSec * 16 + pr.age * 20);
			v.glow.scale.set(0.95 + pulse * 0.15);
			if (pr.aura && !isElement(pr.aura)) v.core.texture = this.pack.orb[pr.aura];
			else if (pr.aura) v.core.texture = this.pack.orb[pr.aura];
			else v.core.texture = this.pack.orb.wisp;
			v.core.scale.set(0.36);
			v.core.rotation = tSec * 3;
			// sparkling tail
			if (Math.random() < 0.8){
				this.fx.spawn({
					x: x - 10 + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
					vx: -60 - Math.random() * 40, vy: (Math.random() - 0.5) * 40, life: 0.35,
					size: 9 + Math.random() * 6, kind: "dot", tint: col, alpha: 0.8, additive: true, drag: 2
				});
			}
		}
		for (let i = used; i < PROJ_POOL; i++) this.projViews[i].container.visible = false;
	}

	private renderPlayer(world: World, px: number, py: number, tSec: number, d: number, opts: RenderOpts): void{
		const p = world.player;
		const aura = p.aura;
		const auraCol = aura ? auraColor(aura) : 0xffe4a8;
		const bob = Math.sin(tSec * 2.4) * 4;
		this.player.position.set(px, py + bob);
		// On narrow / portrait viewports the virtual playfield is smaller, so shrink the avatar a little.
		const ps = Math.max(0.58, Math.min(1, this.viewWv / 1050));
		// tilt with vertical velocity
		this.player.rotation = Math.max(-0.22, Math.min(0.22, p.vy * 0.00028));
		this.pHalo.tint = auraCol;
		this.pHalo.alpha = aura ? 0.72 : 0.5;
		this.pHalo.scale.set(((aura ? 1.95 : 1.5) + Math.sin(tSec * 3) * 0.07) * ps);
		this.pAuraRing.visible = true;
		this.pAuraRing.tint = aura ? auraCol : 0xffe0a0;
		this.pAuraRing.alpha = aura ? 0.8 + 0.16 * Math.sin(tSec * 4) : 0.42;
		this.pAuraRing.rotation = tSec * (aura ? 0.9 : -0.5);
		this.pAuraRing.scale.set(((aura ? 0.58 : 0.42) + 0.03 * Math.sin(tSec * 3.4)) * ps);
		if (p.magnetT > 0){
			this.pMagnet.visible = true;
			this.pMagnet.tint = p.magnetT > 3 ? 0x9fe8ff : 0xffe08a;
			this.pMagnet.alpha = Math.min(0.75, 0.35 + p.magnetT * 0.15);
			this.pMagnet.rotation = -tSec * 0.7;
			this.pMagnet.scale.set((0.7 + 0.08 * Math.sin(tSec * 5)) * ps);
		} else {
			this.pMagnet.visible = false;
		}
		if (p.shieldT > 0){
			this.pShield.visible = true;
			this.pShield.tint = 0xffb45c;
			const edge = Math.min(1, p.shieldT / 1.2);
			this.pShield.alpha = (0.55 + 0.28 * Math.sin(tSec * 5)) * edge;
			this.pShield.scale.set((0.78 + 0.05 * Math.sin(tSec * 3.2)) * ps);
			this.pShield.rotation = tSec * 0.4;
		} else {
			this.pShield.visible = false;
		}
		// wings
		const flap = Math.sin(tSec * 9) * 0.35 + (p.vy < 0 ? -0.15 : 0.05);
		this.pWingL.tint = auraCol;
		this.pWingR.tint = auraCol;
		this.pWingL.alpha = aura ? 0.95 : 0.75;
		this.pWingR.alpha = aura ? 0.95 : 0.75;
		this.pWingL.position.set(-25 * ps, 2 * ps);
		this.pWingR.position.set(25 * ps, 2 * ps);
		this.pWingL.rotation = -1.25 + flap;
		this.pWingR.rotation = 1.25 - flap;
		this.pWingL.scale.set(0.7 * ps, 0.42 * ps);
		this.pWingR.scale.set(0.7 * ps, 0.42 * ps);
		this.pCore.scale.set((0.76 + 0.025 * Math.sin(tSec * 5)) * ps);

		// songline trail
		if (!opts.reducedMotion || Math.floor(tSec * 20) % 2 === 0){
			this.trailAcc += d;
			const interval = opts.reducedMotion ? 0.085 : 0.03 / Math.max(0.5, this.fxScale);
			while (this.trailAcc >= interval){
				this.trailAcc -= interval;
				const skip = opts.reducedMotion && Math.random() < 0.5;
				if (skip) continue;
				const tx = px - 15 + (Math.random() - 0.5) * 8;
				const ty = py + bob + (Math.random() - 0.5) * 10;
				const mode = this.trailId;
				if (mode === "firstSpark"){
					this.fx.spawn({x: tx, y: ty, vx: -70 - Math.random() * 50 + p.vx * 0.12, vy: -10 - Math.random() * 30, life: 0.7, size: 14 + Math.random() * 9, kind: "triangle", tint: 0xffffff, alpha: 0.9, additive: true, drag: 1.4, vr: (Math.random() - 0.5) * 2});
				} else if (mode === "gopher"){
					this.fx.spawn({x: tx, y: ty, vx: -90 - Math.random() * 60 + p.vx * 0.12, vy: (Math.random() - 0.5) * 50, life: 0.65, size: 11 + Math.random() * 8, kind: "star", tint: Math.random() < 0.5 ? 0xffd27a : 0xffefc0, alpha: 0.9, additive: true, drag: 1.5, vr: 2});
				} else if (mode === "aurora"){
					const hueCol = this.hue(tSec * 0.35 + Math.random() * 0.25);
					this.fx.spawn({x: tx, y: ty, vx: -60 - Math.random() * 60 + p.vx * 0.12, vy: -12 + (Math.random() - 0.5) * 30, life: 0.85, size: 14 + Math.random() * 10, kind: Math.random() < 0.4 ? "star" : "glow", tint: hueCol, alpha: 0.8, additive: true, drag: 1.2});
				} else {
					this.fx.spawn({x: tx, y: ty, vx: -80 - Math.random() * 50 + p.vx * 0.12, vy: (Math.random() - 0.5) * 36, life: 0.55, size: 12 + Math.random() * 8, kind: "glow", tint: auraCol, alpha: 0.55, additive: true, drag: 1.8});
				}
			}
		}
	}

	trailId: "songline" | "firstSpark" | "gopher" | "aurora" = "songline";

	private emitRestoration(world: World, camX: number, viewW: number, d: number, opts: RenderOpts): void{
		const r = world.restoring!;
		const rt = world.realms[r.realmRuntime];
		if (!rt) return;
		const e = Math.max(0, Math.min(1, r.t / r.duration));
		const pal = rt.def.palette;
		const hx = rt.def.heart?.x ?? this.px;
		const hy = rt.def.heart?.y ?? this.py;
		this.restoreAcc += d * (10 + e * 34) * this.fxScale * (opts.reducedMotion ? 0.4 : 1);
		while (this.restoreAcc >= 1){
			this.restoreAcc -= 1;
			const gx = camX + Math.random() * viewW;
			const cols = [hexToNum(pal.groundAccent), hexToNum(pal.groundRim), hexToNum(pal.landmarkLight), 0xffffff];
			this.fx.spawn({
				x: gx, y: 900 + Math.random() * 40,
				vx: -40 - Math.random() * 90, vy: -(150 + Math.random() * 220) * (0.6 + e * 0.6),
				life: 1.5 + Math.random() * 1.4, size: 11 + Math.random() * 12,
				kind: Math.random() < 0.55 ? "petal" : "star", tint: cols[Math.floor(Math.random() * cols.length)],
				alpha: 0.85, additive: Math.random() < 0.5, drag: 0.3, grav: -30, vr: (Math.random() - 0.5) * 2
			});
		}
		this.restoreRingAcc += d;
		if (this.restoreRingAcc >= 0.55){
			this.restoreRingAcc = 0;
			const col = hexToNum(pal.groundAccent);
			this.fx.ring(hx, hy, e > 0.85 ? 0xffffff : col, 60, 360 + e * 360, 1.3, 0.75);
			if (!opts.photoSafe) this.fx.ring(hx, hy, hexToNum(pal.groundRim), 30, 260 + e * 240, 1.0, 0.6);
		}
	}

	worldToScreen(x: number, y: number): {x: number; y: number}{
		return {x: (x - this.camX) * this.scale, y: y * this.scale};
	}

	get currentCamX(): number{
		return this.camX;
	}
	get viewWidthVirtual(): number{
		return this.viewWv;
	}
	get displayScale(): number{
		return this.scale;
	}
}

function chordLabel(reaction: string): string{
	const [a, b] = chordForReaction(reaction);
	return `${elementName(a)} → ${elementName(b)}`;
}
