import {chordForReaction, ELEMENT_IDS, type ElementId} from "./elements";

export type RealmId = "hub" | "verdant" | "emberfall" | "tidewreck" | "stormpeak" | "frostvault" | "stonewake" | "skyreach";

export type AmbientKind = "pollen" | "leaves" | "embers" | "bubbles" | "sparks" | "snow" | "dust" | "winds";

export type LandmarkKind =
	| "great-tree" | "moss-arch" | "caldera" | "lava-fall" | "observatory" | "masts" | "spire"
	| "leviathan" | "icebergs" | "titans" | "aqueduct" | "whale" | "sky-arches" | "root-tree" | "finish-arch";

export interface Palette{
	skyTop: string;
	skyMid: string;
	skyHorizon: string;
	sun: string;
	sunGlow: string;
	sunX: number;
	sunY: number;
	sunSize: number;
	moon: boolean;
	stars: number;
	far: [string, string];
	farHaze: string;
	mid: [string, string];
	ground: [string, string, string];
	groundRim: string;
	groundAccent: string;
	ambient: AmbientKind;
	ambientColors: string[];
	ambientRate: number;
	cloud: string;
	landmarkDark: string;
	landmarkLight: string;
}

export type NodeKind = "aura" | "reaction";

export interface NodeDef{
	id: string;
	x: number;
	y: number;
	kind: NodeKind;
	req: string;
}

export interface MoteSeed{
	x: number;
	y: number;
	element: ElementId;
	phase: number;
}

export interface LandmarkDef{
	kind: LandmarkKind;
	xFrac: number;
	scale: number;
	variant: number;
}

export interface EggSpot{
	firstSpark?: {x: number; y: number; vineX: number; vineY: number};
	gopher?: {x: number; y: number};
	lantern?: {x: number; y: number};
	aurora?: {x: number; y: number};
}

export interface Chords{
	x: number;
	y: number;
	elements: ElementId[];
	spacing: number;
	dy?: number[];
}

export interface RealmDef{
	index: number;
	id: RealmId;
	element: ElementId;
	width: number;
	startX: number;
	endX: number;
	palette: Palette;
	landmarks: LandmarkDef[];
	nodes: NodeDef[];
	heart: {x: number; y: number} | null;
	hazards: {x: number; y: number}[];
	stills: {x: number; y: number; scale: number; variant: number}[];
	motes: MoteSeed[];
	eggs: EggSpot;
	seed: number;
	hub?: boolean;
	showcase?: boolean;
}

export const Y_MIN = 110;
export const Y_MAX = 790;
export const PLAYER_RADIUS = 20;
export const STORY_BASE_SPEED = 300;
export const SHOWCASE_BASE_SPEED = 150;
export const SHOWCASE_WIDTH = 13200;

export const PALETTES: Record<RealmId, Palette> = {
	hub: {
		skyTop: "#061821", skyMid: "#0f3a3b", skyHorizon: "#e9a253", sun: "#ffd98a", sunGlow: "#ffb35c",
		sunX: 0.72, sunY: 0.6, sunSize: 74, moon: false, stars: 0.7,
		far: ["#154347", "#235c55"], farHaze: "#f2b46a", mid: ["#0e302d", "#17453c"],
		ground: ["#1d4a2f", "#123322", "#081c16"], groundRim: "#ffd27a", groundAccent: "#ffcf6a",
		ambient: "pollen", ambientColors: ["#ffe6a3", "#ffcf6a", "#b8f2c8"], ambientRate: 1.0, cloud: "#f0b46a",
		landmarkDark: "#0c2a20", landmarkLight: "#ffd27a"
	},
	verdant: {
		skyTop: "#041f1c", skyMid: "#0d4a3c", skyHorizon: "#c9e79a", sun: "#fff3c4", sunGlow: "#ffd977",
		sunX: 0.7, sunY: 0.52, sunSize: 66, moon: false, stars: 0.5,
		far: ["#145246", "#216b58"], farHaze: "#a7e3a0", mid: ["#0f4436", "#1a5a3f"],
		ground: ["#1f6b3a", "#144a2c", "#0a2a1e"], groundRim: "#c6f08e", groundAccent: "#7cf2a0",
		ambient: "leaves", ambientColors: ["#9be26a", "#f5f0a0", "#58d68d"], ambientRate: 1.1, cloud: "#d8f2b0",
		landmarkDark: "#0b2c22", landmarkLight: "#b7f28c"
	},
	emberfall: {
		skyTop: "#1b0710", skyMid: "#59131a", skyHorizon: "#ff9d4a", sun: "#ffd9a0", sunGlow: "#ff6a35",
		sunX: 0.68, sunY: 0.62, sunSize: 80, moon: false, stars: 0.35,
		far: ["#4a161c", "#712321"], farHaze: "#ff9a57", mid: ["#331014", "#4f1818"],
		ground: ["#4a1d1c", "#2d1013", "#16070b"], groundRim: "#ffb066", groundAccent: "#ff7a3c",
		ambient: "embers", ambientColors: ["#ffb347", "#ff6a35", "#ffd98a"], ambientRate: 1.4, cloud: "#ff9a5e",
		landmarkDark: "#240b0f", landmarkLight: "#ff9a4d"
	},
	tidewreck: {
		skyTop: "#021326", skyMid: "#0a3654", skyHorizon: "#7fd3df", sun: "#e9fbff", sunGlow: "#8fdcff",
		sunX: 0.74, sunY: 0.36, sunSize: 58, moon: true, stars: 0.8,
		far: ["#103c56", "#1b5670"], farHaze: "#8fd7e8", mid: ["#0b2f49", "#124560"],
		ground: ["#12445c", "#0b2c42", "#061826"], groundRim: "#a8ecf5", groundAccent: "#4cc9f0",
		ambient: "bubbles", ambientColors: ["#bfefff", "#7fdcff", "#ffffff"], ambientRate: 0.8, cloud: "#a5dff0",
		landmarkDark: "#061d30", landmarkLight: "#8fe3f2"
	},
	stormpeak: {
		skyTop: "#0b0518", skyMid: "#2a1048", skyHorizon: "#8f59c4", sun: "#f3e6ff", sunGlow: "#b17bff",
		sunX: 0.66, sunY: 0.3, sunSize: 48, moon: true, stars: 0.9,
		far: ["#2a1848", "#3d2263"], farHaze: "#c39bf0", mid: ["#1c0f33", "#2a1848"],
		ground: ["#261540", "#180c2c", "#0c0618"], groundRim: "#d6a8ff", groundAccent: "#a259ff",
		ambient: "sparks", ambientColors: ["#e0b3ff", "#ffffff", "#a259ff"], ambientRate: 1.2, cloud: "#8d63bd",
		landmarkDark: "#110822", landmarkLight: "#d9b3ff"
	},
	frostvault: {
		skyTop: "#04162a", skyMid: "#1b4563", skyHorizon: "#c8ecf2", sun: "#f2fdff", sunGlow: "#a6e6f5",
		sunX: 0.3, sunY: 0.42, sunSize: 62, moon: true, stars: 0.85,
		far: ["#3b6a84", "#5b8ea6"], farHaze: "#d8f4fa", mid: ["#224b66", "#37708c"],
		ground: ["#4d7c94", "#2a4f68", "#112838"], groundRim: "#e6fbff", groundAccent: "#7fe3f2",
		ambient: "snow", ambientColors: ["#ffffff", "#cdeff7", "#a6e1f0"], ambientRate: 1.3, cloud: "#cfeef5",
		landmarkDark: "#16324a", landmarkLight: "#d9f6fc"
	},
	stonewake: {
		skyTop: "#1c110c", skyMid: "#5a3520", skyHorizon: "#ffc873", sun: "#fff0c8", sunGlow: "#ffb347",
		sunX: 0.7, sunY: 0.56, sunSize: 88, moon: false, stars: 0.25,
		far: ["#7a4a2b", "#a1643a"], farHaze: "#ffd18a", mid: ["#4d2b1a", "#6b3d22"],
		ground: ["#7b4a28", "#4a2a17", "#24130b"], groundRim: "#ffd08a", groundAccent: "#ffaa44",
		ambient: "dust", ambientColors: ["#ffe0a8", "#ffc27a", "#f3e3c0"], ambientRate: 0.9, cloud: "#f2b16a",
		landmarkDark: "#331b10", landmarkLight: "#ffce85"
	},
	skyreach: {
		skyTop: "#082233", skyMid: "#1f5c72", skyHorizon: "#ffe2ad", sun: "#fff6df", sunGlow: "#ffd28a",
		sunX: 0.68, sunY: 0.4, sunSize: 78, moon: false, stars: 0.3,
		far: ["#3d7c8e", "#5f9fae"], farHaze: "#ffe7bf", mid: ["#295e70", "#3f8292"],
		ground: ["#4a7f86", "#2c5a66", "#122f3c"], groundRim: "#fff1cf", groundAccent: "#d9fff2",
		ambient: "winds", ambientColors: ["#e8fff7", "#ffe6b8", "#bff0e2"], ambientRate: 1.2, cloud: "#f4e3c2",
		landmarkDark: "#173b48", landmarkLight: "#d9f5ee"
	}
};

function waveY(x: number, seed: number): number{
	return 480 + Math.sin(seed * 0.7 + x * 0.0023) * 190 + Math.sin(x * 0.0061 + seed) * 55;
}

function clampY(y: number): number{
	return Math.max(210, Math.min(700, Math.round(y)));
}

function chordMotes(chords: Chords[], seed: number): MoteSeed[]{
	const out: MoteSeed[] = [];
	let k = 0;
	for (const c of chords){
		for (let i = 0; i < c.elements.length; i++){
			const dy = c.dy ? (c.dy[i] ?? 0) : 0;
			out.push({
				x: c.x + i * c.spacing,
				y: clampY(c.y + dy),
				element: c.elements[i],
				phase: (seed * 0.13 + k * 1.37) % 6.283
			});
			k++;
		}
	}
	return out;
}

function buildFillers(seed: number, element: ElementId, chords: Chords[], skipZones: {x: number; r: number}[], fromX: number, toX: number): MoteSeed[]{
	const out: MoteSeed[] = [];
	let k = 0;
	let state = (Math.imul(seed, 2654435761) + 17) >>> 0;
	const rnd = (): number => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 4294967296;
	};
	const chordXs: number[] = [];
	for (const c of chords){
		for (let i = 0; i < c.elements.length; i++) chordXs.push(c.x + i * c.spacing);
	}
	const pool: ElementId[] = [element, ...ELEMENT_IDS];
	for (let x = fromX; x <= toX; x += 145){
		const px = x + Math.round((rnd() - 0.5) * 50);
		k++;
		if (chordXs.some(cx => Math.abs(cx - px) < 105)) continue;
		if (skipZones.some(z => Math.abs(z.x - px) < z.r)) continue;
		if (chords.some(c => px > c.x - 70 && px < c.x + (c.elements.length - 1) * c.spacing + 70)) continue;
		const y = clampY(waveY(px, seed) + (rnd() - 0.5) * 170);
		// Every third filler cycles the full spectrum so no element is ever scarce.
		const elementPick = k % 3 === 0 ? ELEMENT_IDS[(k + seed) % 7] : pool[Math.floor(rnd() * pool.length)];
		out.push({x: px, y, element: elementPick, phase: (seed * 0.07 + k * 0.9) % 6.283});
	}
	return out;
}

const BLOOM_PATTERNS: ElementId[][] = [
	["Flora", "Voltis", "Voltis"],
	["Voltis", "Flora", "Flora"],
	["Aqua", "Flora", "Pyra"],
	["Aqua", "Flora", "Voltis"]
];

interface RealmSpec{
	id: Exclude<RealmId, "hub">;
	width: number;
	element: ElementId;
	seed: number;
	nodeRows: [NodeKind, string, number][];
	landmarks: LandmarkDef[];
	extras: (startX: number, width: number) => Chords[];
	bloomFractions: number[];
}

const SPECS: RealmSpec[] = [
	{
		id: "verdant", width: 3800, element: "Flora", seed: 11,
		nodeRows: [["aura", "Aqua", 560], ["reaction", "Wildfire", 380], ["aura", "Voltis", 640], ["reaction", "Growthspark", 470]],
		landmarks: [
			{kind: "great-tree", xFrac: 0.13, scale: 1.12, variant: 0},
			{kind: "moss-arch", xFrac: 0.36, scale: 1.0, variant: 1},
			{kind: "great-tree", xFrac: 0.55, scale: 0.92, variant: 1},
			{kind: "moss-arch", xFrac: 0.73, scale: 0.95, variant: 0},
			{kind: "great-tree", xFrac: 0.92, scale: 1.05, variant: 2}
		],
		extras: (startX) => [{x: startX + 50, y: 690, elements: ["Aqua", "Flora"], spacing: 100, dy: [0, 35]}],
		bloomFractions: [0.31, 0.67]
	},
	{
		id: "emberfall", width: 4000, element: "Pyra", seed: 23,
		nodeRows: [["reaction", "Steamburst", 560], ["reaction", "Frostburn", 350], ["aura", "Glacia", 640], ["reaction", "Sparkflare", 460]],
		landmarks: [
			{kind: "caldera", xFrac: 0.14, scale: 1.0, variant: 0},
			{kind: "lava-fall", xFrac: 0.37, scale: 1.0, variant: 0},
			{kind: "caldera", xFrac: 0.6, scale: 0.85, variant: 1},
			{kind: "lava-fall", xFrac: 0.82, scale: 0.9, variant: 1}
		],
		extras: () => [],
		bloomFractions: [0.34, 0.71]
	},
	{
		id: "tidewreck", width: 4100, element: "Aqua", seed: 37,
		nodeRows: [["reaction", "Voltflow", 420], ["aura", "Aero", 610], ["reaction", "Icebind", 360], ["reaction", "Lifeburst", 560]],
		landmarks: [
			{kind: "observatory", xFrac: 0.14, scale: 1.0, variant: 0},
			{kind: "masts", xFrac: 0.36, scale: 1.0, variant: 0},
			{kind: "observatory", xFrac: 0.61, scale: 0.82, variant: 1},
			{kind: "masts", xFrac: 0.84, scale: 0.9, variant: 1}
		],
		extras: () => [],
		bloomFractions: [0.33, 0.7]
	},
	{
		id: "stormpeak", width: 4100, element: "Voltis", seed: 41,
		nodeRows: [["reaction", "Chillshock", 360], ["reaction", "Galeweave", 560], ["aura", "Voltis", 300], ["aura", "Terra", 650]],
		landmarks: [
			{kind: "spire", xFrac: 0.15, scale: 1.0, variant: 0},
			{kind: "spire", xFrac: 0.44, scale: 0.75, variant: 1},
			{kind: "spire", xFrac: 0.68, scale: 1.15, variant: 0},
			{kind: "spire", xFrac: 0.89, scale: 0.85, variant: 2}
		],
		extras: () => [],
		bloomFractions: [0.29, 0.66]
	},
	{
		id: "frostvault", width: 4100, element: "Glacia", seed: 53,
		nodeRows: [["aura", "Glacia", 640], ["reaction", "Frostburn", 380], ["reaction", "Icebind", 560], ["reaction", "Galeweave", 450]],
		landmarks: [
			{kind: "leviathan", xFrac: 0.17, scale: 1.0, variant: 0},
			{kind: "icebergs", xFrac: 0.43, scale: 1.0, variant: 0},
			{kind: "leviathan", xFrac: 0.66, scale: 0.8, variant: 1},
			{kind: "icebergs", xFrac: 0.88, scale: 0.85, variant: 1}
		],
		extras: () => [],
		bloomFractions: [0.3, 0.72]
	},
	{
		id: "stonewake", width: 4300, element: "Terra", seed: 67,
		nodeRows: [["reaction", "Stoneguard", 540], ["reaction", "Lifeburst", 360], ["reaction", "Stoneguard", 640], ["aura", "Terra", 440]],
		landmarks: [
			{kind: "titans", xFrac: 0.16, scale: 1.0, variant: 0},
			{kind: "aqueduct", xFrac: 0.5, scale: 1.0, variant: 0},
			{kind: "titans", xFrac: 0.78, scale: 0.88, variant: 1}
		],
		extras: () => [],
		bloomFractions: [0.34, 0.68]
	},
	{
		id: "skyreach", width: 4500, element: "Aero", seed: 79,
		nodeRows: [["reaction", "Galeweave", 360], ["reaction", "Sparkflare", 560], ["reaction", "Chillshock", 300], ["aura", "Aero", 620]],
		landmarks: [
			{kind: "whale", xFrac: 0.16, scale: 1.05, variant: 0},
			{kind: "sky-arches", xFrac: 0.4, scale: 1.0, variant: 0},
			{kind: "whale", xFrac: 0.66, scale: 0.85, variant: 1},
			{kind: "sky-arches", xFrac: 0.89, scale: 0.95, variant: 1}
		],
		extras: () => [],
		bloomFractions: [0.33, 0.66]
	}
];

function makeStills(seed: number, startX: number, width: number, count: number): RealmDef["stills"]{
	const out: RealmDef["stills"] = [];
	for (let i = 0; i < count; i++){
		const fx = (i + 0.5 + Math.sin(seed + i * 2.1) * 0.25) / count;
		const x = Math.round(startX + Math.max(0.03, Math.min(0.95, fx)) * width);
		const y = 828 + Math.round(Math.sin(seed * 0.9 + i * 1.7) * 16);
		const scale = 0.5 + Math.abs(Math.sin(seed + i * 1.3)) * 0.6;
		out.push({x, y, scale: Math.round(scale * 100) / 100, variant: i % 3});
	}
	return out;
}

function makeHazards(seed: number, startX: number, width: number): {x: number; y: number}[]{
	return [
		{x: Math.round(startX + width * (0.33 + (seed % 5) * 0.012)), y: 250 + (seed % 3) * 40},
		{x: Math.round(startX + width * (0.57 + (seed % 4) * 0.01)), y: 610 - (seed % 3) * 30}
	];
}

function eggX(eggs: EggSpot): number{
	if (eggs.firstSpark) return eggs.firstSpark.vineX;
	if (eggs.gopher) return eggs.gopher.x;
	if (eggs.aurora) return eggs.aurora.x;
	return -99999;
}

function buildStoryRealms(): RealmDef[]{
	const realms: RealmDef[] = [];
	let cursor = 0;

	// Heartroot hub
	{
		const width = 2600;
		const startX = cursor;
		const seed = 5;
		const extras: Chords[] = [
			{x: startX + 1180, y: 470, elements: ["Pyra", "Aqua"], spacing: 100},
			{x: startX + 1760, y: 610, elements: ["Aqua", "Flora", "Pyra"], spacing: 100, dy: [-20, 0, 25]}
		];
		const skip = [{x: startX + 1660, r: 120}];
		const motes = [
			...chordMotes(extras, seed),
			...buildFillers(seed, "Flora", extras, skip, startX + 180, startX + width - 160)
		].sort((a, b) => a.x - b.x);
		realms.push({
			index: 0, id: "hub", element: "Flora", width, startX, endX: startX + width,
			palette: PALETTES.hub,
			landmarks: [
				{kind: "root-tree", xFrac: 0.3, scale: 1.18, variant: 0},
				{kind: "root-tree", xFrac: 0.82, scale: 0.62, variant: 1}
			],
			nodes: [], heart: null, hazards: [],
			stills: [], motes, eggs: {lantern: {x: startX + 1660, y: 735}}, seed, hub: true
		});
		cursor += width;
	}

	for (let i = 0; i < SPECS.length; i++){
		const spec = SPECS[i];
		const width = spec.width;
		const startX = cursor;
		const endX = startX + width;
		const seed = spec.seed;
		const index = i + 1;
		const nodeFractions = [0.22, 0.415, 0.605, 0.79];
		const nodes: NodeDef[] = spec.nodeRows.map((row, n) => ({
			id: `${spec.id}-${n}`,
			x: Math.round(startX + width * (nodeFractions[n] + Math.sin(seed + n) * 0.01)),
			y: row[2],
			kind: row[0],
			req: row[1]
		}));
		const heart = {x: endX - 270, y: 470};
		const eggs: EggSpot = {};
		const extras: Chords[] = [...spec.extras(startX, width)];

		if (spec.id === "verdant"){
			eggs.firstSpark = {x: startX + 385, y: 745, vineX: startX + 318, vineY: 745};
		}
		if (spec.id === "stonewake"){
			eggs.gopher = {x: startX + Math.round(width * 0.5), y: 758};
		}
		if (spec.id === "skyreach"){
			eggs.aurora = {x: startX + Math.round(width * 0.55), y: 172};
		}

		// Chords that make every seal solvable: aura nodes feed their element; reaction nodes feed a valid pair.
		for (const node of nodes){
			if (node.kind === "aura"){
				extras.push({x: node.x - 350, y: node.y - 20, elements: [node.req as ElementId, node.req as ElementId], spacing: 110, dy: [-10, 18]});
			} else {
				const [a, b] = chordForReaction(node.req);
				extras.push({x: node.x - 400, y: node.y - 10, elements: [a, b], spacing: 108, dy: [10, 0]});
			}
		}
		// Bloom chords for second-order discoveries.
		spec.bloomFractions.forEach((frac, bi) => {
			let bx = Math.round(startX + width * frac);
			for (const node of nodes){
				if (Math.abs(node.x - bx) < 560) bx += 240;
			}
			if (bx > endX - 520) bx = endX - 520 - bi * 90;
			const pattern = BLOOM_PATTERNS[(seed + bi) % BLOOM_PATTERNS.length];
			extras.push({x: bx, y: waveY(bx, seed), elements: pattern, spacing: 104, dy: [-15, 10, 25]});
		});

		const skip = [
			...nodes.map(n => ({x: n.x, r: 120})),
			{x: heart.x, r: 130},
			{x: eggX(eggs), r: 80}
		];
		const motes = [
			...chordMotes(extras, seed),
			...buildFillers(seed, spec.element, extras, skip, startX + 180, endX - 150)
		].sort((a, b) => a.x - b.x);

		realms.push({
			index, id: spec.id, element: spec.element, width, startX, endX,
			palette: PALETTES[spec.id], landmarks: spec.landmarks, nodes, heart,
			hazards: makeHazards(seed, startX, width),
			stills: makeStills(seed, startX, width, 11),
			motes, eggs, seed
		});
		cursor = endX;
	}
	return realms;
}

export const REALMS: RealmDef[] = buildStoryRealms();
export const WORLD_WIDTH = REALMS[REALMS.length - 1].endX;
export const STORY_REALM_COUNT = REALMS.length - 1; // 7 song realms beyond the hub

export function realmIndexAt(x: number, realms: readonly RealmDef[] = REALMS): number{
	for (let i = realms.length - 1; i >= 0; i--){
		if (x >= realms[i].startX) return i;
	}
	return 0;
}

/** A curated showcase corridor: short guided trail, two seals, an early Realmheart, then a long restored glide. */
export function createShowcaseRealm(): RealmDef{
	const width = SHOWCASE_WIDTH;
	const startX = 0;
	const seed = 101;
	const palette = PALETTES.verdant;
	const nodes: NodeDef[] = [
		{id: "showcase-0", x: 1500, y: 560, kind: "aura", req: "Aqua"},
		{id: "showcase-1", x: 2850, y: 430, kind: "reaction", req: "Wildfire"}
	];
	const heart = {x: 4300, y: 500};
	const guided: Chords[] = [
		{x: 320, y: 610, elements: ["Aqua", "Pyra"], spacing: 150, dy: [-45, 15]},
		{x: 640, y: 630, elements: ["Aqua", "Flora"], spacing: 160, dy: [0, 30]},
		{x: 1180, y: 585, elements: ["Aqua", "Aqua"], spacing: 130, dy: [0, -30]},
		{x: 2470, y: 435, elements: ["Pyra", "Flora"], spacing: 140, dy: [10, 0]}
	];
	const post: Chords[] = [
		{x: 5200, y: 520, elements: ["Pyra", "Aqua"], spacing: 105},
		{x: 5850, y: 430, elements: ["Aqua", "Flora", "Voltis"], spacing: 104, dy: [-10, 0, 20]},
		{x: 6520, y: 560, elements: ["Aero", "Voltis"], spacing: 108},
		{x: 7180, y: 470, elements: ["Flora", "Voltis", "Voltis"], spacing: 104, dy: [-10, 0, 25]},
		{x: 7840, y: 600, elements: ["Pyra", "Glacia"], spacing: 105},
		{x: 8500, y: 440, elements: ["Voltis", "Flora", "Flora"], spacing: 104, dy: [0, 15, 30]},
		{x: 9150, y: 520, elements: ["Terra", "Aqua"], spacing: 108},
		{x: 9800, y: 380, elements: ["Aqua", "Glacia"], spacing: 105},
		{x: 10450, y: 540, elements: ["Aqua", "Flora", "Pyra"], spacing: 104, dy: [-10, 0, 25]},
		{x: 11100, y: 450, elements: ["Voltis", "Aqua"], spacing: 105},
		{x: 11750, y: 560, elements: ["Pyra", "Voltis"], spacing: 106},
		{x: 12400, y: 420, elements: ["Voltis", "Glacia"], spacing: 105}
	];
	const extras = [...guided, ...post];
	const skip = [
		...nodes.map(n => ({x: n.x, r: 150})),
		{x: heart.x, r: 150},
		{x: 4750, r: 200}
	];
	const beyondX = 5040;
	const motes = [
		...chordMotes(extras, seed),
		...buildFillers(seed, "Flora", extras, skip, beyondX, width - 300)
	].sort((a, b) => a.x - b.x);

	const stills: RealmDef["stills"] = [];
	for (let i = 0; i < 26; i++){
		const x = Math.round(120 + (i / 25) * (width - 300));
		stills.push({x, y: 828 + Math.round(Math.sin(seed + i * 1.4) * 14), scale: 0.5 + (i % 5) * 0.12, variant: i % 3});
	}

	return {
		index: 0, id: "verdant", element: "Flora", width, startX, endX: width,
		palette, nodes, heart, hazards: [], stills, motes,
		eggs: {},
		seed, showcase: true,
		landmarks: [
			{kind: "great-tree", xFrac: 0.085, scale: 1.05, variant: 0},
			{kind: "moss-arch", xFrac: 0.2, scale: 0.9, variant: 1},
			{kind: "great-tree", xFrac: 0.445, scale: 1.18, variant: 1},
			{kind: "moss-arch", xFrac: 0.56, scale: 0.95, variant: 0},
			{kind: "great-tree", xFrac: 0.67, scale: 1.0, variant: 2},
			{kind: "moss-arch", xFrac: 0.79, scale: 1.0, variant: 1},
			{kind: "great-tree", xFrac: 0.89, scale: 0.95, variant: 0},
			{kind: "finish-arch", xFrac: 0.965, scale: 1.0, variant: 0}
		]
	};
}

/** Realms unlock in order: Verdant Hollow is always open, every later realm needs the previous one restored. */
export function realmUnlocked(index: number, restored: boolean[]): boolean{
	if (index <= 1) return true;
	return restored[index - 1] === true;
}

export function previewRealmPalette(index: number): Palette{
	return REALMS[Math.max(0, Math.min(REALMS.length - 1, index))].palette;
}
