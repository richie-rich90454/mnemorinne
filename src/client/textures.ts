import {Texture} from "pixi.js";
import {PRODUCT_HEX, type AuraId, type ElementId} from "../core/elements";
import type {LandmarkKind, Palette} from "../core/realms";

export type GlyphId = ElementId | "Lifeburst" | "Growthspark" | "wisp" | "heart" | "star" | "triangle";

export function hexToNum(hex: string): number{
	return parseInt(hex.replace("#", ""), 16) & 0xffffff;
}
export function rgba(hex: string, a: number): string{
	const n = hexToNum(hex);
	return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function mixHex(a: string, b: string, t: number): string{
	const na = hexToNum(a), nb = hexToNum(b);
	const r = Math.round(((na >> 16) & 255) * (1 - t) + ((nb >> 16) & 255) * t);
	const g = Math.round(((na >> 8) & 255) * (1 - t) + ((nb >> 8) & 255) * t);
	const bl = Math.round((na & 255) * (1 - t) + (nb & 255) * t);
	return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}
export function lighten(hex: string, t: number): string{
	return mixHex(hex, "#ffffff", t);
}
export function darken(hex: string, t: number): string{
	return mixHex(hex, "#000000", t);
}

export function makeCanvas(w: number, h: number): {c: HTMLCanvasElement; x: CanvasRenderingContext2D}{
	const c = document.createElement("canvas");
	c.width = Math.max(1, Math.ceil(w));
	c.height = Math.max(1, Math.ceil(h));
	const x = c.getContext("2d")!;
	return {c, x};
}
function tex(c: HTMLCanvasElement): Texture{
	return Texture.from(c);
}
function rng(seed: number): () => number{
	let s = (seed >>> 0) || 1;
	return () => {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		return s / 4294967296;
	};
}
function glow(x: CanvasRenderingContext2D, gx: number, gy: number, r: number, color: string, alpha: number): void{
	if (r <= 0) return;
	const gr = x.createRadialGradient(gx, gy, 0, gx, gy, r);
	gr.addColorStop(0, rgba(color, alpha));
	gr.addColorStop(0.45, rgba(color, alpha * 0.45));
	gr.addColorStop(1, rgba(color, 0));
	x.fillStyle = gr;
	x.beginPath();
	x.arc(gx, gy, r, 0, Math.PI * 2);
	x.fill();
}

// ---------------------------------------------------------------------------
// Glyphs (drawn in a unit circle, centred at 0,0)
// ---------------------------------------------------------------------------

export function drawGlyph(ctx: CanvasRenderingContext2D, glyph: GlyphId, cx: number, cy: number, R: number, color: string): void{
	ctx.save();
	ctx.translate(cx, cy);
	ctx.scale(R, R);
	ctx.fillStyle = color;
	ctx.strokeStyle = color;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	const cut = (): void => { ctx.globalCompositeOperation = "destination-out"; };
	const uncut = (): void => { ctx.globalCompositeOperation = "source-over"; };
	switch (glyph){
		case "Pyra": {
			ctx.beginPath();
			ctx.moveTo(0, -1);
			ctx.bezierCurveTo(0.45, -0.45, 0.74, -0.1, 0.62, 0.35);
			ctx.bezierCurveTo(0.54, 0.8, 0.2, 0.96, 0, 0.96);
			ctx.bezierCurveTo(-0.45, 0.9, -0.7, 0.5, -0.55, 0.05);
			ctx.bezierCurveTo(-0.45, -0.2, -0.25, -0.3, -0.2, -0.6);
			ctx.bezierCurveTo(-0.05, -0.32, 0.05, -0.42, 0, -1);
			ctx.closePath();
			ctx.fill();
			cut();
			ctx.beginPath();
			ctx.moveTo(0.04, 0.08);
			ctx.bezierCurveTo(0.3, 0.36, 0.2, 0.72, 0, 0.76);
			ctx.bezierCurveTo(-0.26, 0.66, -0.25, 0.4, 0.04, 0.08);
			ctx.fill();
			uncut();
			break;
		}
		case "Aqua": {
			ctx.beginPath();
			ctx.moveTo(0, -0.96);
			ctx.bezierCurveTo(0.25, -0.45, 0.7, -0.1, 0.68, 0.28);
			ctx.bezierCurveTo(0.66, 0.68, 0.35, 0.92, 0, 0.92);
			ctx.bezierCurveTo(-0.35, 0.92, -0.66, 0.68, -0.68, 0.28);
			ctx.bezierCurveTo(-0.7, -0.1, -0.25, -0.45, 0, -0.96);
			ctx.closePath();
			ctx.fill();
			cut();
			ctx.beginPath();
			ctx.ellipse(-0.2, 0.3, 0.16, 0.24, -0.5, 0, Math.PI * 2);
			ctx.fill();
			uncut();
			break;
		}
		case "Voltis": {
			ctx.beginPath();
			ctx.moveTo(0.16, -1);
			ctx.lineTo(-0.56, 0.08);
			ctx.lineTo(-0.08, 0.12);
			ctx.lineTo(-0.3, 1);
			ctx.lineTo(0.56, -0.18);
			ctx.lineTo(0.06, -0.22);
			ctx.closePath();
			ctx.fill();
			break;
		}
		case "Flora": {
			ctx.rotate(-Math.PI / 4);
			ctx.beginPath();
			ctx.moveTo(0, -0.96);
			ctx.bezierCurveTo(0.74, -0.5, 0.74, 0.45, 0, 0.96);
			ctx.bezierCurveTo(-0.74, 0.45, -0.74, -0.5, 0, -0.96);
			ctx.closePath();
			ctx.fill();
			cut();
			ctx.lineWidth = 0.13;
			ctx.beginPath();
			ctx.moveTo(0, -0.55);
			ctx.lineTo(0, 0.72);
			ctx.moveTo(0, -0.12);
			ctx.lineTo(0.3, -0.38);
			ctx.moveTo(0, 0.18);
			ctx.lineTo(-0.3, -0.08);
			ctx.moveTo(0, 0.42);
			ctx.lineTo(0.3, 0.16);
			ctx.stroke();
			uncut();
			break;
		}
		case "Glacia": {
			ctx.lineWidth = 0.13;
			for (let i = 0; i < 6; i++){
				ctx.save();
				ctx.rotate((i * Math.PI) / 3);
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.lineTo(0, -0.94);
				ctx.moveTo(0, -0.58);
				ctx.lineTo(0.28, -0.82);
				ctx.moveTo(0, -0.58);
				ctx.lineTo(-0.28, -0.82);
				ctx.stroke();
				ctx.restore();
			}
			ctx.beginPath();
			ctx.arc(0, 0, 0.16, 0, Math.PI * 2);
			ctx.fill();
			break;
		}
		case "Terra": {
			ctx.beginPath();
			ctx.moveTo(0, -1);
			ctx.lineTo(0.72, -0.42);
			ctx.lineTo(0.56, 0.62);
			ctx.lineTo(-0.56, 0.62);
			ctx.lineTo(-0.72, -0.42);
			ctx.closePath();
			ctx.fill();
			cut();
			ctx.lineWidth = 0.12;
			ctx.beginPath();
			ctx.moveTo(0, -0.78);
			ctx.lineTo(0, 0.44);
			ctx.moveTo(-0.52, -0.4);
			ctx.lineTo(0, -0.12);
			ctx.lineTo(0.52, -0.4);
			ctx.stroke();
			uncut();
			break;
		}
		case "Aero": {
			ctx.lineWidth = 0.2;
			ctx.beginPath();
			ctx.arc(0, 0, 0.74, -0.3, 1.6);
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(0, 0, 0.4, 1.75, 3.7);
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(-0.04, 0.02, 0.14, 0, Math.PI * 2);
			ctx.fill();
			break;
		}
		case "Lifeburst": {
			// A seed pod with two sprouting leaves.
			ctx.beginPath();
			ctx.ellipse(0, 0.28, 0.5, 0.6, 0, 0, Math.PI * 2);
			ctx.fill();
			cut();
			ctx.beginPath();
			ctx.ellipse(0, 0.3, 0.2, 0.3, 0, 0, Math.PI * 2);
			ctx.fill();
			uncut();
			for (const dir of [-1, 1]){
				ctx.save();
				ctx.rotate(dir * 0.62);
				ctx.beginPath();
				ctx.ellipse(0, -0.72, 0.2, 0.34, 0, 0, Math.PI * 2);
				ctx.fill();
				ctx.restore();
			}
			break;
		}
		case "Growthspark": {
			ctx.save();
			ctx.rotate(-0.5);
			ctx.beginPath();
			ctx.moveTo(-0.15, 0.75);
			ctx.bezierCurveTo(-0.8, 0.2, -0.55, -0.4, -0.1, -0.7);
			ctx.bezierCurveTo(0.35, -0.25, 0.3, 0.35, -0.15, 0.75);
			ctx.fill();
			ctx.restore();
			cut();
			ctx.lineWidth = 0.1;
			ctx.beginPath();
			ctx.moveTo(-0.2, 0.52);
			ctx.lineTo(-0.06, -0.4);
			ctx.stroke();
			uncut();
			// spark
			ctx.beginPath();
			ctx.moveTo(0.55, -0.95);
			ctx.lineTo(0.66, -0.6);
			ctx.lineTo(0.98, -0.5);
			ctx.lineTo(0.66, -0.4);
			ctx.lineTo(0.55, -0.05);
			ctx.lineTo(0.44, -0.4);
			ctx.lineTo(0.12, -0.5);
			ctx.lineTo(0.44, -0.6);
			ctx.closePath();
			ctx.fill();
			break;
		}
		case "star": {
			ctx.beginPath();
			const pts: [number, number][] = [[0, -1], [0.22, -0.22], [1, 0], [0.22, 0.22], [0, 1], [-0.22, 0.22], [-1, 0], [-0.22, -0.22]];
			const inner = 0.16;
			for (let i = 0; i < pts.length; i++){
				const [px, py] = pts[i];
				if (i === 0) ctx.moveTo(px, py);
				else {
					const a = (i - 1) * (Math.PI / 4) + Math.PI / 4 + Math.PI / 8;
					ctx.quadraticCurveTo(Math.cos(a) * inner, Math.sin(a) * inner, px, py);
				}
			}
			const a0 = Math.PI / 2 + Math.PI / 8 + Math.PI;
			ctx.quadraticCurveTo(Math.cos(-Math.PI / 2 - Math.PI / 8) * inner, Math.sin(-Math.PI / 2 - Math.PI / 8) * inner, pts[0][0], pts[0][1]);
			void a0;
			ctx.closePath();
			ctx.fill();
			break;
		}
		case "heart": {
			for (const ang of [-0.75, 0, 0.75]){
				ctx.save();
				ctx.rotate(ang);
				ctx.beginPath();
				ctx.moveTo(0, 0.2);
				ctx.bezierCurveTo(-0.52, -0.2, -0.36, -0.95, 0, -0.72);
				ctx.bezierCurveTo(0.36, -0.95, 0.52, -0.2, 0, 0.2);
				ctx.closePath();
				ctx.fill();
				ctx.restore();
			}
			ctx.beginPath();
			ctx.moveTo(0, 0.9);
			ctx.bezierCurveTo(-0.3, 0.6, -0.25, 0.25, 0, 0.1);
			ctx.bezierCurveTo(0.25, 0.25, 0.3, 0.6, 0, 0.9);
			ctx.closePath();
			ctx.fill();
			break;
		}
		case "wisp":
		default: {
			ctx.beginPath();
			ctx.arc(0, 0, 0.52, 0, Math.PI * 2);
			ctx.fill();
			cut();
			ctx.beginPath();
			ctx.arc(0, 0, 0.24, 0, Math.PI * 2);
			ctx.fill();
			uncut();
			ctx.lineWidth = 0.12;
			ctx.beginPath();
			ctx.arc(0, 0, 0.76, -1.2, 1.1);
			ctx.stroke();
			break;
		}
	}
	ctx.restore();
}

// ---------------------------------------------------------------------------
// Shared glow / particle textures
// ---------------------------------------------------------------------------

export interface TexturePack{
	glow: Texture;
	dot: Texture;
	star: Texture;
	petal: Texture;
	triangle: Texture;
	ring: Texture;
	ringSoft: Texture;
	seal: Texture;
	crystal: Texture[];
	crystalShard: Texture;
	orb: Record<string, Texture>;
	glyph: Record<string, Texture>;
	trialSky: Texture;
	trialRange: Texture;
	trialRangeFar: Texture;
	lantern: Texture;
	gopher: Texture;
	vine: Texture;
	heart: Texture;
}

function makeGlow(size: number, power: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	const h = size / 2;
	const gr = x.createRadialGradient(h, h, 0, h, h, h);
	gr.addColorStop(0, "rgba(255,255,255,1)");
	gr.addColorStop(0.2, `rgba(255,255,255,${0.72 * power})`);
	gr.addColorStop(0.5, `rgba(255,255,255,${0.25 * power})`);
	gr.addColorStop(1, "rgba(255,255,255,0)");
	x.fillStyle = gr;
	x.fillRect(0, 0, size, size);
	return c;
}

function makeDot(size: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	const h = size / 2;
	const gr = x.createRadialGradient(h, h, 0, h, h, h);
	gr.addColorStop(0, "rgba(255,255,255,1)");
	gr.addColorStop(0.42, "rgba(255,255,255,0.92)");
	gr.addColorStop(0.62, "rgba(255,255,255,0.35)");
	gr.addColorStop(1, "rgba(255,255,255,0)");
	x.fillStyle = gr;
	x.fillRect(0, 0, size, size);
	return c;
}

function makeStar(size: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	glow(x, size / 2, size / 2, size * 0.48, "#ffffff", 0.55);
	drawGlyph(x, "star", size / 2, size / 2, size * 0.42, "#ffffff");
	return c;
}

function makePetal(size: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	const h = size / 2;
	const gr = x.createLinearGradient(0, 0, size, size);
	gr.addColorStop(0, "rgba(255,255,255,1)");
	gr.addColorStop(1, "rgba(255,255,255,0.72)");
	x.fillStyle = gr;
	x.beginPath();
	x.moveTo(h, size * 0.06);
	x.bezierCurveTo(size * 0.94, h * 0.9, size * 0.86, size * 0.9, h, size * 0.94);
	x.bezierCurveTo(size * 0.14, size * 0.9, size * 0.06, h * 0.9, h, size * 0.06);
	x.fill();
	x.globalCompositeOperation = "destination-out";
	x.strokeStyle = "rgba(0,0,0,0.55)";
	x.lineWidth = Math.max(1, size * 0.035);
	x.beginPath();
	x.moveTo(h, size * 0.2);
	x.lineTo(h, size * 0.82);
	x.stroke();
	return c;
}

function makeTriangle(size: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	const h = size / 2;
	glow(x, h, h, size * 0.5, "#ffffff", 0.35);
	x.strokeStyle = "#ffffff";
	x.lineWidth = size * 0.07;
	x.lineJoin = "round";
	x.beginPath();
	x.moveTo(h, size * 0.16);
	x.lineTo(size * 0.84, size * 0.8);
	x.lineTo(size * 0.16, size * 0.8);
	x.closePath();
	x.stroke();
	x.fillStyle = "rgba(255,255,255,0.22)";
	x.fill();
	return c;
}

function makeRing(size: number, thickness: number, soft: boolean): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	const h = size / 2;
	if (soft) glow(x, h, h, h, "#ffffff", 0.35);
	x.strokeStyle = "#ffffff";
	x.shadowColor = "#ffffff";
	x.shadowBlur = soft ? size * 0.08 : size * 0.04;
	x.lineWidth = thickness;
	x.beginPath();
	x.arc(h, h, h - thickness - size * 0.06, 0, Math.PI * 2);
	x.stroke();
	x.shadowBlur = 0;
	x.strokeStyle = "rgba(255,255,255,0.55)";
	x.lineWidth = Math.max(1, thickness * 0.35);
	x.beginPath();
	x.arc(h, h, h - thickness * 1.9 - size * 0.06, 0, Math.PI * 2);
	x.stroke();
	return c;
}

function makeSeal(size: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(size, size);
	const h = size / 2;
	x.strokeStyle = "#ffffff";
	x.lineCap = "round";
	x.shadowColor = "#ffffff";
	x.shadowBlur = size * 0.03;
	x.lineWidth = size * 0.035;
	x.beginPath();
	x.arc(h, h, size * 0.42, 0, Math.PI * 2);
	x.stroke();
	x.lineWidth = size * 0.015;
	x.beginPath();
	x.arc(h, h, size * 0.35, 0, Math.PI * 2);
	x.stroke();
	x.setLineDash([size * 0.014, size * 0.026]);
	x.lineWidth = size * 0.028;
	x.beginPath();
	x.arc(h, h, size * 0.465, 0, Math.PI * 2);
	x.stroke();
	x.setLineDash([]);
	const d = size * 0.25;
	x.lineWidth = size * 0.022;
	x.beginPath();
	x.moveTo(h, h - d);
	x.lineTo(h + d, h);
	x.lineTo(h, h + d);
	x.lineTo(h - d, h);
	x.closePath();
	x.stroke();
	for (let i = 0; i < 8; i++){
		const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
		x.beginPath();
		x.moveTo(h + Math.cos(a) * size * 0.36, h + Math.sin(a) * size * 0.36);
		x.lineTo(h + Math.cos(a) * size * 0.41, h + Math.sin(a) * size * 0.41);
		x.lineWidth = size * 0.016;
		x.stroke();
	}
	return c;
}

function makeCrystal(variant: number): HTMLCanvasElement{
	const {c, x} = makeCanvas(150, 210);
	const facets: [number, number][][] = variant === 0
		? [[[75, 14], [104, 92], [92, 190], [58, 190], [46, 92]], [[48, 70], [24, 135], [38, 190], [58, 190], [52, 120]], [[102, 86], [128, 142], [116, 190], [92, 190], [96, 130]]]
		: variant === 1
			? [[[60, 26], [86, 104], [76, 194], [42, 194], [32, 108]], [[90, 60], [120, 128], [108, 194], [78, 194], [88, 126]], [[36, 118], [18, 160], [28, 194], [46, 194], [44, 150]]]
			: [[[80, 8], [108, 82], [98, 192], [62, 192], [52, 84]], [[52, 84], [20, 144], [36, 192], [64, 192], [58, 128]], [[104, 96], [132, 152], [118, 196], [98, 196], [98, 140]], [[44, 110], [66, 148], [58, 192], [34, 192]]];
	const cols = ["#d4dde8", "#9eabbc", "#74839a", "#b6c2d2", "#8a99ad"];
	facets.forEach((poly, i) => {
		const gr = x.createLinearGradient(30, 0, 130, 200);
		gr.addColorStop(0, cols[i % cols.length]);
		gr.addColorStop(1, darken(cols[(i + 2) % cols.length], 0.25));
		x.fillStyle = gr;
		x.beginPath();
		poly.forEach(([px, py], k) => k === 0 ? x.moveTo(px, py) : x.lineTo(px, py));
		x.closePath();
		x.fill();
		x.strokeStyle = "rgba(255,255,255,0.35)";
		x.lineWidth = 1.5;
		x.stroke();
	});
	glow(x, 70, 60, 46, "#cfe6f5", 0.3);
	return c;
}

function makeCrystalShard(): HTMLCanvasElement{
	const {c, x} = makeCanvas(140, 190);
	const P = (pts: [number, number][], top: string, bottom: string): void => {
		const gr = x.createLinearGradient(0, 10, 0, 180);
		gr.addColorStop(0, top);
		gr.addColorStop(1, bottom);
		x.fillStyle = gr;
		x.beginPath();
		pts.forEach(([px, py], i) => i === 0 ? x.moveTo(px, py) : x.lineTo(px, py));
		x.closePath();
		x.fill();
		x.strokeStyle = "rgba(255,255,255,0.45)";
		x.lineWidth = 2;
		x.stroke();
	};
	glow(x, 70, 95, 66, "#c9d6e5", 0.35);
	P([[46, 60], [86, 60], [96, 178], [34, 178]], "#b7c4d4", "#6b7a90");
	P([[20, 100], [48, 122], [56, 180], [16, 180]], "#93a2b6", "#5c6a80");
	P([[86, 88], [118, 116], [126, 180], [80, 180]], "#d3deea", "#7c8ba0");
	return c;
}

function makeLantern(): HTMLCanvasElement{
	const {c, x} = makeCanvas(140, 180);
	x.save();
	x.translate(70, 84);
	glow(x, 0, 6, 64, "#ffc46b", 0.55);
	const paper = x.createRadialGradient(-10, -6, 6, 0, 0, 52);
	paper.addColorStop(0, "#fff6dc");
	paper.addColorStop(0.45, "#ffcf7a");
	paper.addColorStop(1, "#e07b3a");
	x.fillStyle = paper;
	x.beginPath();
	x.ellipse(0, 6, 44, 54, 0, 0, Math.PI * 2);
	x.fill();
	x.strokeStyle = "rgba(120,52,22,0.4)";
	x.lineWidth = 2.5;
	for (let i = -2; i <= 2; i++){
		x.beginPath();
		x.ellipse(0, 6, Math.abs(i) === 0 ? 4 : 44 * (0.38 + Math.abs(i) * 0.24), 54, 0, -Math.PI / 2, Math.PI / 2, i < 0);
		x.stroke();
	}
	for (const ry of [-28, 6, 42]){
		x.beginPath();
		x.ellipse(0, ry + 2, 41, 8, 0, 0, Math.PI);
		x.stroke();
	}
	x.fillStyle = "#3a2418";
	x.fillRect(-20, -64, 40, 12);
	x.fillRect(-16, 56, 32, 10);
	x.strokeStyle = "#d9a441";
	x.lineWidth = 3;
	x.beginPath();
	x.moveTo(0, -64);
	x.lineTo(0, -78);
	x.stroke();
	x.fillStyle = "#d9a441";
	x.beginPath();
	x.arc(0, -80, 5, 0, Math.PI * 2);
	x.fill();
	x.strokeStyle = "#c9463a";
	x.lineWidth = 4;
	x.beginPath();
	x.moveTo(0, 66);
	x.lineTo(0, 86);
	x.stroke();
	x.restore();
	return c;
}

function makeGopher(): HTMLCanvasElement{
	const {c, x} = makeCanvas(128, 128);
	glow(x, 64, 74, 54, "#ffcf7a", 0.3);
	const brass = x.createLinearGradient(30, 40, 100, 110);
	brass.addColorStop(0, "#f3d48a");
	brass.addColorStop(0.5, "#c9953f");
	brass.addColorStop(1, "#8a5f25");
	x.fillStyle = brass;
	x.beginPath();
	x.ellipse(64, 78, 32, 34, 0, 0, Math.PI * 2);
	x.fill();
	x.beginPath();
	x.ellipse(50, 38, 12, 12, 0, 0, Math.PI * 2);
	x.ellipse(78, 38, 12, 12, 0, 0, Math.PI * 2);
	x.fill();
	x.fillStyle = "#e8c780";
	x.beginPath();
	x.ellipse(64, 86, 16, 20, 0, 0, Math.PI * 2);
	x.fill();
	x.fillStyle = "#3a2614";
	x.beginPath();
	x.arc(52, 68, 5, 0, Math.PI * 2);
	x.arc(76, 68, 5, 0, Math.PI * 2);
	x.fill();
	x.fillStyle = "#ffe9a8";
	x.beginPath();
	x.arc(53, 67, 2, 0, Math.PI * 2);
	x.arc(77, 67, 2, 0, Math.PI * 2);
	x.fill();
	x.fillStyle = "#d98b7a";
	x.beginPath();
	x.arc(64, 78, 4.5, 0, Math.PI * 2);
	x.fill();
	x.fillStyle = "#5b3a18";
	x.beginPath();
	x.ellipse(44, 110, 9, 6, 0, 0, Math.PI * 2);
	x.ellipse(84, 110, 9, 6, 0, 0, Math.PI * 2);
	x.fill();
	// little gear on its back
	x.strokeStyle = "#f3d48a";
	x.lineWidth = 3;
	x.beginPath();
	x.arc(96, 92, 8, 0, Math.PI * 2);
	x.stroke();
	for (let i = 0; i < 6; i++){
		const a = (i / 6) * Math.PI * 2;
		x.beginPath();
		x.moveTo(96 + Math.cos(a) * 8, 92 + Math.sin(a) * 8);
		x.lineTo(96 + Math.cos(a) * 12, 92 + Math.sin(a) * 12);
		x.stroke();
	}
	return c;
}

function makeVine(): HTMLCanvasElement{
	const {c, x} = makeCanvas(170, 230);
	const vine = (ox: number, col: string, lw: number): void => {
		x.strokeStyle = col;
		x.lineWidth = lw;
		x.lineCap = "round";
		for (let i = 0; i < 3; i++){
			x.beginPath();
			x.moveTo(ox + i * 24 - 24, 224);
			x.bezierCurveTo(ox + i * 44 - 42, 160, ox - i * 30 + 30, 90, ox + i * 16 - 16, 6);
			x.stroke();
		}
	};
	vine(85, "#2c4a35", 13);
	vine(85, "#4f7a4a", 7);
	const r = rng(77);
	for (let i = 0; i < 16; i++){
		const lx = 24 + r() * 122;
		const ly = 18 + r() * 190;
		x.fillStyle = i % 2 ? "rgba(120,160,102,0.85)" : "rgba(84,124,84,0.85)";
		x.beginPath();
		x.ellipse(lx, ly, 12, 6, r() * 3, 0, Math.PI * 2);
		x.fill();
	}
	glow(x, 85, 90, 70, "#a7c7a0", 0.18);
	return c;
}

// ---------------------------------------------------------------------------
// Orbs
// ---------------------------------------------------------------------------

const ORB_COLORS: Record<string, string> = {
	Pyra: "#DE0000", Aqua: "#1C94E9", Voltis: "#800089", Flora: "#009C17", Glacia: "#59CFDA",
	Terra: "#FFAA44", Aero: "#75C2AA", Lifeburst: PRODUCT_HEX.Lifeburst, Growthspark: PRODUCT_HEX.Growthspark,
	wisp: "#FFE4A8"
};
const ORB_GLYPHS: Record<string, GlyphId> = {
	Pyra: "Pyra", Aqua: "Aqua", Voltis: "Voltis", Flora: "Flora", Glacia: "Glacia", Terra: "Terra", Aero: "Aero",
	Lifeburst: "Lifeburst", Growthspark: "Growthspark", wisp: "wisp"
};

function makeOrb(glyph: GlyphId, hex: string): HTMLCanvasElement{
	const S = 160;
	const {c, x} = makeCanvas(S, S);
	const h = S / 2;
	const r = S * 0.34;
	glow(x, h, h, S * 0.5, hex, 0.42);
	const gr = x.createRadialGradient(h - r * 0.3, h - r * 0.35, r * 0.1, h, h, r);
	gr.addColorStop(0, lighten(hex, 0.75));
	gr.addColorStop(0.35, lighten(hex, 0.18));
	gr.addColorStop(0.8, hex);
	gr.addColorStop(1, darken(hex, 0.45));
	x.fillStyle = gr;
	x.beginPath();
	x.arc(h, h, r, 0, Math.PI * 2);
	x.fill();
	x.strokeStyle = rgba(lighten(hex, 0.6), 0.85);
	x.lineWidth = 3;
	x.beginPath();
	x.arc(h, h, r - 2, 0, Math.PI * 2);
	x.stroke();
	// specular
	x.fillStyle = "rgba(255,255,255,0.5)";
	x.beginPath();
	x.ellipse(h - r * 0.36, h - r * 0.45, r * 0.3, r * 0.16, -0.6, 0, Math.PI * 2);
	x.fill();
	// glyph
	x.save();
	x.shadowColor = "rgba(0,0,0,0.55)";
	x.shadowBlur = 6;
	drawGlyph(x, glyph, h, h + 1, r * 0.52, "#ffffff");
	x.restore();
	return c;
}

function makeHeart(): HTMLCanvasElement{
	const S = 240;
	const {c, x} = makeCanvas(S, S);
	const h = S / 2;
	glow(x, h, h, h, "#ffffff", 0.3);
	// crystal lotus: petals as faceted polygons
	const petal = (ang: number, len: number, wid: number, c1: string, c2: string): void => {
		x.save();
		x.translate(h, h + 18);
		x.rotate(ang);
		const gr = x.createLinearGradient(0, 0, 0, -len);
		gr.addColorStop(0, c1);
		gr.addColorStop(1, c2);
		x.fillStyle = gr;
		x.beginPath();
		x.moveTo(0, 0);
		x.quadraticCurveTo(wid, -len * 0.45, 0, -len);
		x.quadraticCurveTo(-wid, -len * 0.45, 0, 0);
		x.closePath();
		x.fill();
		x.strokeStyle = "rgba(255,255,255,0.75)";
		x.lineWidth = 2.5;
		x.stroke();
		x.beginPath();
		x.moveTo(0, -6);
		x.lineTo(0, -len + 14);
		x.strokeStyle = "rgba(255,255,255,0.4)";
		x.lineWidth = 1.5;
		x.stroke();
		x.restore();
	};
	petal(-1.0, 72, 20, "#ffffff", "rgba(255,255,255,0.55)");
	petal(1.0, 72, 20, "#ffffff", "rgba(255,255,255,0.55)");
	petal(-0.52, 88, 24, "#ffffff", "rgba(255,255,255,0.6)");
	petal(0.52, 88, 24, "#ffffff", "rgba(255,255,255,0.6)");
	petal(0, 104, 28, "#ffffff", "#f4f4f4");
	x.fillStyle = "#ffffff";
	x.beginPath();
	x.arc(h, h + 22, 16, 0, Math.PI * 2);
	x.fill();
	return c;
}

// ---------------------------------------------------------------------------
// Skies, ranges, ground
// ---------------------------------------------------------------------------

export function makeSkyTexture(p: Palette): HTMLCanvasElement{
	const W = 256, H = 512;
	const {c, x} = makeCanvas(W, H);
	const gr = x.createLinearGradient(0, 0, 0, H);
	gr.addColorStop(0, p.skyTop);
	gr.addColorStop(0.42, p.skyMid);
	gr.addColorStop(0.74, p.skyHorizon);
	gr.addColorStop(1, darken(mixHex(p.skyMid, p.skyHorizon, 0.35), 0.25));
	x.fillStyle = gr;
	x.fillRect(0, 0, W, H);
	// horizon band
	const hb = x.createLinearGradient(0, H * 0.55, 0, H * 0.86);
	hb.addColorStop(0, rgba(p.skyHorizon, 0));
	hb.addColorStop(0.7, rgba(p.sunGlow, 0.3));
	hb.addColorStop(1, rgba(p.skyHorizon, 0));
	x.fillStyle = hb;
	x.fillRect(0, H * 0.55, W, H * 0.31);
	// celestial halo roughly aligned with the sun sprite
	const sx = p.sunX * W;
	const sy = ((80 + p.sunY * 420) / 900) * H;
	glow(x, sx, sy, 150, p.sunGlow, 0.5);
	// soft cloud streaks
	const r = rng(hashPalette(p));
	x.globalAlpha = 0.16;
	for (let i = 0; i < 9; i++){
		const cy = 150 + r() * 150;
		const cw = 70 + r() * 120;
		const gr2 = x.createRadialGradient(r() * W, cy, 0, 0, cy, 1);
		void gr2;
		x.fillStyle = p.cloud;
		x.beginPath();
		x.ellipse(r() * W, cy, cw, 7 + r() * 8, 0, 0, Math.PI * 2);
		x.fill();
	}
	x.globalAlpha = 1;
	return c;
}
function hashPalette(p: Palette): number{
	let h = 7;
	for (const ch of p.skyTop + p.skyMid + p.skyHorizon) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
	return h;
}

export function makeRangeTexture(p: Palette, layer: "far" | "mid", seedFrac: number): HTMLCanvasElement{
	const W = 1024, H = 360;
	const {c, x} = makeCanvas(W, H);
	const r = rng(Math.round(seedFrac * 1000) + (layer === "far" ? 11 : 53));
	const cols = layer === "far" ? p.far : p.mid;
	const base = layer === "far" ? 190 : 220;
	const terms: {k: number; a: number; ph: number}[] = [];
	const n = layer === "far" ? 7 : 5;
	for (let k = 1; k <= n; k++){
		terms.push({k, a: (layer === "far" ? 68 : 44) / Math.pow(k, 1.15) * (0.6 + r() * 0.8), ph: r() * Math.PI * 2});
	}
	const ridge = (px: number, scale: number, lift: number): number => {
		let y = base + lift;
		for (const t of terms){
			const s = Math.sin((Math.PI * 2 * t.k * px) / W + t.ph);
			y -= layer === "far" ? t.a * Math.pow(0.5 + 0.5 * s, 1.35) * scale : t.a * s * scale;
		}
		return y;
	};
	const drawLayer = (scale: number, lift: number, topCol: string, botCol: string, alpha: number, strokeCol?: string): void => {
		x.beginPath();
		x.moveTo(0, H);
		for (let px = 0; px <= W; px += 8){
			x.lineTo(px, ridge(px, scale, lift));
		}
		x.lineTo(W, H);
		x.closePath();
		const gr = x.createLinearGradient(0, base - 100, 0, H);
		gr.addColorStop(0, topCol);
		gr.addColorStop(1, botCol);
		x.globalAlpha = alpha;
		x.fillStyle = gr;
		x.fill();
		if (strokeCol){
			x.globalAlpha = alpha;
			x.strokeStyle = strokeCol;
			x.lineWidth = 2;
			x.beginPath();
			for (let px = 0; px <= W; px += 8){
				const yy = ridge(px, scale, lift);
				if (px === 0) x.moveTo(px, yy);
				else x.lineTo(px, yy);
			}
			x.stroke();
		}
		x.globalAlpha = 1;
	};
	if (layer === "far"){
		drawLayer(0.62, 52, mixHex(cols[0], p.farHaze, 0.2), cols[0], 0.75);
		drawLayer(1, 0, mixHex(cols[0], cols[1], 0.25), cols[1], 0.96, rgba(p.farHaze, 0.35));
		// haze at the foot
		const gr = x.createLinearGradient(0, 250, 0, H);
		gr.addColorStop(0, rgba(p.farHaze, 0));
		gr.addColorStop(1, rgba(p.farHaze, 0.4));
		x.fillStyle = gr;
		x.fillRect(0, 250, W, 110);
	} else {
		drawLayer(0.7, 40, mixHex(cols[0], p.mid[1], 0.3), cols[0], 0.9);
		drawLayer(1, 0, cols[0], cols[1], 1, rgba(p.groundRim, 0.16));
		// sparse tiny silhouettes (trees / spires) to give the middle range texture
		x.fillStyle = rgba(cols[1], 0.95);
		for (let i = 0; i < 34; i++){
			const px = r() * W;
			const yy = ridge(px, 1, 0);
			const hh = 14 + r() * 26;
			x.beginPath();
			if (p.ambient === "embers" || p.ambient === "sparks"){
				x.moveTo(px - 7, yy + 4);
				x.lineTo(px, yy - hh);
				x.lineTo(px + 7, yy + 4);
			} else {
				x.ellipse(px, yy - hh * 0.3, 8 + r() * 8, hh * 0.6, 0, 0, Math.PI * 2);
			}
			x.fill();
		}
	}
	return c;
}

export function makeGroundSegment(totalW: number, segStart: number, segW: number, p: Palette, seed: number, kind: string): HTMLCanvasElement{
	const W = segW, H = 300;
	const {c, x} = makeCanvas(W, H);
	const r = rng(seed * 7919 + 13);
	const ox = segStart;
	const ridgeAt = (gx: number, scale: number, lift: number): number => {
		let y = 196 + lift;
		y += 22 * Math.sin(gx * 0.0062 + seed) * scale;
		y += 11 * Math.sin(gx * 0.0183 + seed * 1.7) * scale;
		y += 5 * Math.sin(gx * 0.051 + seed * 2.9) * scale;
		if (kind === "skyreach"){
			y += 46 * Math.sin(gx * 0.0021 + seed * 0.6) * scale;
		} else if (kind === "tidewreck" || kind === "frostvault"){
			y += 18 * Math.sin(gx * 0.004 + seed * 1.1) * scale;
		}
		return y;
	};
	// back hill silhouette
	x.beginPath();
	x.moveTo(0, H);
	for (let lx = 0; lx <= W + 10; lx += 10) x.lineTo(lx, ridgeAt(ox + lx, 0.85, -34));
	x.lineTo(W, H);
	x.closePath();
	x.fillStyle = rgba(lighten(p.ground[0], 0.14), 0.55);
	x.fill();
	// main ground
	x.beginPath();
	x.moveTo(0, H);
	for (let lx = 0; lx <= W + 8; lx += 8) x.lineTo(lx, ridgeAt(ox + lx, 1, 0));
	x.lineTo(W, H);
	x.closePath();
	const gr = x.createLinearGradient(0, 150, 0, H);
	gr.addColorStop(0, p.ground[0]);
	gr.addColorStop(0.28, p.ground[1]);
	gr.addColorStop(1, p.ground[2]);
	x.fillStyle = gr;
	x.fill();
	// rim light
	x.strokeStyle = rgba(p.groundRim, 0.55);
	x.lineWidth = 2.5;
	x.beginPath();
	for (let lx = 0; lx <= W + 8; lx += 8){
		const yy = ridgeAt(ox + lx, 1, 0);
		if (lx === 0) x.moveTo(lx, yy);
		else x.lineTo(lx, yy);
	}
	x.stroke();
	// cliff striations. The RNG walk is identical for every chunk so seams match.
	x.lineWidth = 1.2;
	const striations = Math.floor(totalW / 26);
	for (let i = 0; i < striations; i++){
		const px = r() * totalW;
		const top = ridgeAt(px, 1, 0) + 12;
		const len = 18 + r() * 58;
		const dx = (r() - 0.5) * 18;
		const alpha = 0.35 + r() * 0.2;
		const lx = px - ox;
		if (lx < -20 || lx > W + 20) continue;
		x.strokeStyle = rgba(p.ground[2], alpha);
		x.beginPath();
		x.moveTo(lx, top);
		x.lineTo(lx + dx, top + len);
		x.stroke();
	}
	// tufts and little glints along the crest
	for (let base = 12; base < totalW; base += 34){
		const px = base + r() * 16;
		const yy = ridgeAt(px, 1, 0);
		const n = 1 + Math.floor(r() * 3);
		const glint = r() < 0.33;
		const glintR = 12 + r() * 12;
		const rock = r() < 0.3;
		const rx = px + r() * 20;
		const ry = ridgeAt(rx, 1, 0) + 6;
		const rockA = 9 + r() * 10;
		const rockB = 6 + r() * 5;
		const lx = px - ox;
		if (lx > -60 && lx < W + 60){
			x.strokeStyle = rgba(p.groundAccent, 0.45 + r() * 0.3);
			x.lineWidth = 1.6;
			for (let k = 0; k < n; k++){
				const bx = lx + k * 5;
				x.beginPath();
				x.moveTo(bx, yy + 2);
				x.quadraticCurveTo(bx + 3, yy - 8, bx + (r() - 0.5) * 10, yy - 12 - r() * 8);
				x.stroke();
			}
		} else {
			// keep the RNG stream aligned with visible chunks
			for (let k = 0; k < n; k++){
				r(); r();
			}
		}
		if (glint && lx > -40 && lx < W + 40) glow(x, lx, yy - 6, glintR, p.groundAccent, 0.35);
		if (rock && rx - ox > -30 && rx - ox < W + 30){
			x.fillStyle = rgba(p.ground[2], 0.5);
			x.beginPath();
			x.ellipse(rx - ox, ry, rockA, rockB, 0, 0, Math.PI * 2);
			x.fill();
		}
	}
	// realm-specific ground energy (drawn in global coordinates; the canvas clips the rest)
	if (kind === "emberfall"){
		for (let i = 0; i < 22; i++){
			const px = r() * totalW;
			const py = ridgeAt(px, 1, 0) + 24 + r() * 60;
			const c1 = r();
			const c2 = r();
			const c3 = r();
			if (px - ox < -140 || px - ox > W + 40) continue;
			x.strokeStyle = rgba("#ff8a3c", 0.5);
			x.lineWidth = 2;
			x.shadowColor = "#ff6a35";
			x.shadowBlur = 10;
			x.beginPath();
			const lx = px - ox;
			x.moveTo(lx, py);
			x.bezierCurveTo(lx + 18, py + 14, lx + 34, py - 8, lx + 54 + c3 * 30, py + 10);
			x.stroke();
			void c1; void c2;
		}
		x.shadowBlur = 0;
	} else if (kind === "tidewreck"){
		for (let i = 0; i < 30; i++){
			const px = r() * totalW;
			const py = ridgeAt(px, 1, 0) + 16 + r() * 40;
			const lx = px - ox;
			if (lx < -60 || lx > W + 20) continue;
			x.strokeStyle = rgba("#9fe6f5", 0.25);
			x.lineWidth = 1.6;
			x.beginPath();
			x.moveTo(lx, py);
			x.quadraticCurveTo(lx + 22, py - 6, lx + 46, py);
			x.stroke();
		}
	} else if (kind === "frostvault"){
		for (let i = 0; i < 18; i++){
			const px = r() * totalW;
			const yy = ridgeAt(px, 1, 0);
			const hh = 24 + r() * 22;
			const lx = px - ox;
			if (lx < -20 || lx > W + 20) continue;
			x.fillStyle = rgba("#e6fbff", 0.55);
			x.beginPath();
			x.moveTo(lx - 9, yy + 5);
			x.lineTo(lx, yy - hh);
			x.lineTo(lx + 9, yy + 5);
			x.closePath();
			x.fill();
		}
	} else if (kind === "skyreach"){
		for (let i = 0; i < 26; i++){
			const px = r() * totalW;
			const py = 236 + r() * 50;
			const rr = 30 + r() * 40;
			const lx = px - ox;
			if (lx < -80 || lx > W + 80) continue;
			glow(x, lx, py, rr, p.cloud, 0.16);
		}
	} else if (kind === "stonewake"){
		for (let i = 0; i < 40; i++){
			const px = r() * totalW;
			const yy = ridgeAt(px, 1, 0) + 18 + r() * 70;
			const len = 50 + r() * 80;
			const lx = px - ox;
			if (lx < -20 || lx > W + 130) continue;
			x.strokeStyle = rgba(p.groundRim, 0.12);
			x.lineWidth = 2;
			x.beginPath();
			x.moveTo(lx, yy);
			x.lineTo(lx + len, yy + 4);
			x.stroke();
		}
	}
	// fade the last few pixels at chunk seams so there is never a hard edge
	if (ox + W < totalW){
		const fade = x.createLinearGradient(W - 14, 0, W, 0);
		fade.addColorStop(0, "rgba(0,0,0,0)");
		fade.addColorStop(1, rgba(p.ground[2], 0.0));
		void fade;
	}
	return c;
}

// ---------------------------------------------------------------------------
// Landmarks
// ---------------------------------------------------------------------------

export interface LandmarkArt{
	canvas: HTMLCanvasElement;
	width: number;
	height: number;
}

export function makeLandmarkTexture(kind: LandmarkKind, variant: number, p: Palette): LandmarkArt{
	const r = rng(kind.length * 97 + variant * 31 + 7);
	let W = 700, H = 640;
	switch (kind){
		case "great-tree": case "finish-arch": W = 760; H = 760; break;
		case "root-tree": W = 900; H = 820; break;
		case "moss-arch": W = 560; H = 560; break;
		case "caldera": W = 780; H = 620; break;
		case "lava-fall": W = 460; H = 560; break;
		case "observatory": W = 740; H = 640; break;
		case "masts": W = 560; H = 620; break;
		case "spire": W = 540; H = 840; break;
		case "leviathan": W = 900; H = 600; break;
		case "icebergs": W = 760; H = 460; break;
		case "titans": W = 800; H = 700; break;
		case "aqueduct": W = 880; H = 420; break;
		case "whale": W = 940; H = 500; break;
		case "sky-arches": W = 580; H = 560; break;
		default: break;
	}
	const {c, x} = makeCanvas(W, H);
	const D = p.landmarkDark;
	const L = p.landmarkLight;
	x.lineCap = "round";
	x.lineJoin = "round";

	const canopy = (cx: number, cy: number, rad: number, light: number): void => {
		for (let i = 0; i < 9; i++){
			const a = r() * Math.PI * 2;
			const d = r() * rad * 0.62;
			const rr = rad * (0.42 + r() * 0.35) * light;
			const gx = cx + Math.cos(a) * d;
			const gy = cy + Math.sin(a) * d * 0.62;
			const gr = x.createRadialGradient(gx - rr * 0.3, gy - rr * 0.4, rr * 0.1, gx, gy, rr);
			gr.addColorStop(0, lighten(mixHex(p.ground[0], L, 0.35), 0.12));
			gr.addColorStop(0.6, mixHex(p.ground[0], D, 0.35));
			gr.addColorStop(1, rgba(D, 0.85));
			x.fillStyle = gr;
			x.beginPath();
			x.arc(gx, gy, rr, 0, Math.PI * 2);
			x.fill();
		}
		glow(x, cx + rad * 0.18, cy - rad * 0.2, rad * 0.5, L, 0.22);
	};

	const tree = (huge: boolean, warm: boolean): void => {
		const baseY = H - 6;
		const scale = huge ? 1.15 : 1;
		const tw = W * 0.13 * scale;
		const topY = huge ? H * 0.3 : H * 0.36;
		// roots
		x.fillStyle = darken(D, 0.1);
		for (const dir of [-1, 1]){
			x.beginPath();
			x.moveTo(W / 2, baseY);
			x.bezierCurveTo(W / 2 + dir * tw * 1.4, baseY - 40, W / 2 + dir * tw * 3.2, baseY - 20, W / 2 + dir * tw * 4.4, baseY - 4);
			x.lineTo(W / 2 + dir * tw * 4.4, baseY + 4);
			x.lineTo(W / 2, baseY + 4);
			x.closePath();
			x.fill();
		}
		const tg = x.createLinearGradient(W / 2 - tw, 0, W / 2 + tw, 0);
		tg.addColorStop(0, darken(D, 0.15));
		tg.addColorStop(0.55, mixHex(D, p.ground[1], 0.45));
		tg.addColorStop(0.82, mixHex(D, L, 0.22));
		tg.addColorStop(1, D);
		x.fillStyle = tg;
		x.beginPath();
		x.moveTo(W / 2 - tw * 1.15, baseY);
		x.bezierCurveTo(W / 2 - tw * 0.7, baseY - (baseY - topY) * 0.35, W / 2 - tw * 0.65, baseY - (baseY - topY) * 0.7, W / 2 - tw * 0.5, topY);
		x.lineTo(W / 2 + tw * 0.5, topY);
		x.bezierCurveTo(W / 2 + tw * 0.65, baseY - (baseY - topY) * 0.7, W / 2 + tw * 0.75, baseY - (baseY - topY) * 0.35, W / 2 + tw * 1.15, baseY);
		x.closePath();
		x.fill();
		// bark lines
		x.strokeStyle = rgba(D, 0.5);
		x.lineWidth = 2;
		for (let i = 0; i < 7; i++){
			const bx = W / 2 - tw * 0.8 + r() * tw * 1.6;
			x.beginPath();
			x.moveTo(bx, topY + 20 + r() * 40);
			x.quadraticCurveTo(bx + (r() - 0.5) * 20, (baseY + topY) / 2, bx + (r() - 0.5) * 26, baseY - 20 - r() * 60);
			x.stroke();
		}
		// branches
		x.strokeStyle = D;
		for (const dir of [-1, 1]){
			for (let b = 0; b < (huge ? 3 : 2); b++){
				const by = topY + 20 + b * 42;
				x.lineWidth = 16 - b * 3;
				x.beginPath();
				x.moveTo(W / 2 + dir * tw * 0.3, by);
				x.quadraticCurveTo(W / 2 + dir * tw * (1.6 + b * 0.4), by - 10, W / 2 + dir * tw * (2.3 + b * 0.35), by - 78 - b * 10);
				x.stroke();
			}
		}
		// canopy
		canopy(W / 2, topY - 92, W * 0.3, 1);
		canopy(W / 2 - W * 0.19, topY - 30, W * 0.2, 0.92);
		canopy(W / 2 + W * 0.2, topY - 24, W * 0.2, 0.92);
		if (huge){
			canopy(W / 2 - W * 0.06, topY - 170, W * 0.22, 0.95);
			canopy(W / 2 + W * 0.14, topY - 140, W * 0.2, 0.9);
		}
		// hanging luminous strands
		const lightCol = warm ? "#ffd27a" : L;
		for (let i = 0; i < (huge ? 16 : 10); i++){
			const sx = W / 2 + (r() - 0.5) * W * 0.62;
			const sy = topY - 40 + r() * 70;
			const len = 60 + r() * 160;
			x.strokeStyle = rgba(lightCol, 0.4);
			x.lineWidth = 1.6;
			x.beginPath();
			x.moveTo(sx, sy);
			x.quadraticCurveTo(sx + (r() - 0.5) * 22, sy + len * 0.5, sx + (r() - 0.5) * 16, sy + len);
			x.stroke();
			glow(x, sx, sy + len, 14 + r() * 12, lightCol, warm ? 0.85 : 0.6);
			x.fillStyle = lightCol;
			x.beginPath();
			x.arc(sx, sy + len, 3 + r() * 2.5, 0, Math.PI * 2);
			x.fill();
		}
		// warm lantern-ish orbs in the trunk glow
		for (let i = 0; i < 5; i++){
			const gx = W / 2 + (r() - 0.5) * tw * 1.4;
			const gy = topY + 60 + r() * (baseY - topY - 140);
			glow(x, gx, gy, 18, lightCol, 0.5);
		}
	};

	switch (kind){
		case "great-tree":
			tree(false, false);
			break;
		case "root-tree":
			tree(true, true);
			for (let i = 0; i < 7; i++){
				const lx = W * 0.5 + (r() - 0.5) * W * 0.7;
				const ly = H * 0.78 + r() * 60;
				glow(x, lx, ly, 22, "#ffcf6a", 0.55);
			}
			break;
		case "moss-arch": {
			const left = W * 0.26, right = W * 0.74, baseY = H - 4, top = H * 0.2;
			x.strokeStyle = D;
			x.lineWidth = 58;
			x.beginPath();
			x.moveTo(left, baseY);
			x.bezierCurveTo(left + 10, H * 0.42, W * 0.32, top, W * 0.5, top);
			x.bezierCurveTo(W * 0.68, top, right - 10, H * 0.42, right, baseY);
			x.stroke();
			x.strokeStyle = mixHex(p.ground[0], L, 0.2);
			x.lineWidth = 34;
			x.beginPath();
			x.moveTo(left, baseY);
			x.bezierCurveTo(left + 10, H * 0.42, W * 0.32, top, W * 0.5, top);
			x.bezierCurveTo(W * 0.68, top, right - 10, H * 0.42, right, baseY);
			x.stroke();
			for (let i = 0; i < 30; i++){
				const t = r();
				const ax = t < 0.5 ? left + t * 2 * (W * 0.5 - left) : right - (t - 0.5) * 2 * (right - W * 0.5);
				const ay = baseY - (baseY - top) * (1 - Math.pow(Math.abs(t - 0.5) * 2, 1.8)) - 22 - r() * 30;
				x.fillStyle = i % 3 ? rgba(p.groundAccent, 0.85) : rgba(lighten(p.groundAccent, 0.35), 0.9);
				x.beginPath();
				x.ellipse(ax + (r() - 0.5) * 20, ay, 10 + r() * 8, 5 + r() * 4, r() * 3, 0, Math.PI * 2);
				x.fill();
			}
			glow(x, W * 0.5, H * 0.5, 120, L, 0.2);
			for (let i = 0; i < 6; i++){
				const vx = W * 0.5 + (r() - 0.5) * 160;
				const vl = 50 + r() * 70;
				x.strokeStyle = rgba(L, 0.4);
				x.lineWidth = 2;
				x.beginPath();
				x.moveTo(vx, top + 30);
				x.lineTo(vx + (r() - 0.5) * 10, top + 30 + vl);
				x.stroke();
				glow(x, vx, top + 30 + vl, 12, L, 0.7);
			}
			break;
		}
		case "caldera": {
			const baseY = H - 4;
			const peak = H * 0.2 + variant * 30;
			const px = W * 0.5;
			const gr = x.createLinearGradient(0, peak, 0, baseY);
			gr.addColorStop(0, mixHex(p.far[0], D, 0.35));
			gr.addColorStop(0.45, D);
			gr.addColorStop(1, darken(D, 0.35));
			x.fillStyle = gr;
			x.beginPath();
			x.moveTo(px - W * 0.44, baseY);
			x.bezierCurveTo(px - W * 0.3, H * 0.66, px - W * 0.16, peak + 40, px - W * 0.1, peak);
			x.lineTo(px - W * 0.03, peak + 26);
			x.lineTo(px + W * 0.04, peak + 12);
			x.lineTo(px + W * 0.1, peak + 4);
			x.bezierCurveTo(px + W * 0.17, peak + 54, px + W * 0.31, H * 0.68, px + W * 0.44, baseY);
			x.closePath();
			x.fill();
			// glowing crater
			glow(x, px, peak + 18, 150, "#ff7a35", 0.75);
			x.strokeStyle = "#ffb347";
			x.lineWidth = 8;
			x.beginPath();
			x.moveTo(px - W * 0.1, peak + 2);
			x.lineTo(px - W * 0.03, peak + 28);
			x.lineTo(px + W * 0.04, peak + 14);
			x.lineTo(px + W * 0.1, peak + 6);
			x.stroke();
			// lava streams
			for (let s = 0; s < 3; s++){
				const dir = s === 0 ? -1 : s === 1 ? 1 : 0.2;
				x.strokeStyle = "#ff8a3c";
				x.shadowColor = "#ff5a2a";
				x.shadowBlur = 16;
				x.lineWidth = 7 - s * 1.5;
				x.beginPath();
				x.moveTo(px + dir * 26, peak + 24);
				x.bezierCurveTo(px + dir * 110, H * 0.5, px + dir * (60 - s * 40), H * 0.7, px + dir * (120 + s * 50), H * 0.86);
				x.stroke();
			}
			x.shadowBlur = 0;
			// smoke / ash clouds
			for (let i = 0; i < 7; i++){
				glow(x, px + Math.sin(i * 1.7) * 60 + (r() - 0.5) * 50, peak - 30 - i * 24, 60 + i * 8, "#ff9a5e", 0.13);
			}
			break;
		}
		case "lava-fall": {
			const baseY = H - 4;
			const cliffX = W * 0.5;
			x.fillStyle = darken(D, 0.15);
			x.beginPath();
			x.moveTo(0, baseY);
			x.lineTo(0, H * 0.3);
			x.lineTo(cliffX - 30, H * 0.22);
			x.lineTo(cliffX + 34, H * 0.24);
			x.lineTo(W, H * 0.42);
			x.lineTo(W, baseY);
			x.closePath();
			x.fill();
			x.fillStyle = rgba(mixHex(D, L, 0.2), 0.6);
			x.fillRect(0, H * 0.3, cliffX - 30, 10);
			const lg = x.createLinearGradient(0, H * 0.23, 0, baseY);
			lg.addColorStop(0, "#ffe29a");
			lg.addColorStop(0.4, "#ff9a3c");
			lg.addColorStop(1, "#ff5a2a");
			x.fillStyle = lg;
			x.shadowColor = "#ff6a35";
			x.shadowBlur = 26;
			x.beginPath();
			x.moveTo(cliffX - 26, H * 0.23);
			x.bezierCurveTo(cliffX - 18, H * 0.45, cliffX + 12, H * 0.55, cliffX, baseY);
			x.lineTo(cliffX + 46, baseY);
			x.bezierCurveTo(cliffX + 38, H * 0.6, cliffX + 26, H * 0.4, cliffX + 30, H * 0.24);
			x.closePath();
			x.fill();
			x.shadowBlur = 0;
			glow(x, cliffX + 10, baseY - 10, 110, "#ffb347", 0.5);
			for (let i = 0; i < 8; i++){
				glow(x, cliffX + (r() - 0.5) * 120, H * 0.3 + r() * (H * 0.55), 16 + r() * 20, "#ffd98a", 0.5);
			}
			break;
		}
		case "observatory": {
			const baseY = H - 4;
			const cx = W * 0.5;
			const domeR = W * 0.23;
			const cy = H * 0.56;
			// colonnade
			for (let i = 0; i < 5; i++){
				const px = cx - domeR * 1.6 + i * domeR * 0.8;
				x.fillStyle = i % 2 ? mixHex(D, p.ground[0], 0.4) : mixHex(D, p.ground[0], 0.25);
				x.fillRect(px - 16, cy + 10, 32, baseY - cy);
				drawArchCut(x, px, cy + 92, 34, 46);
			}
			x.fillStyle = mixHex(D, p.ground[0], 0.35);
			x.fillRect(cx - domeR * 2.1, cy, domeR * 4.2, 24);
			// dome
			const dg = x.createRadialGradient(cx - domeR * 0.3, cy - domeR * 0.5, 10, cx, cy, domeR * 1.15);
			dg.addColorStop(0, mixHex(p.ground[0], L, 0.45));
			dg.addColorStop(0.55, mixHex(D, p.ground[0], 0.4));
			dg.addColorStop(1, darken(D, 0.2));
			x.fillStyle = dg;
			x.beginPath();
			x.arc(cx, cy, domeR, Math.PI, 0);
			x.closePath();
			x.fill();
			x.strokeStyle = rgba(L, 0.6);
			x.lineWidth = 3;
			x.beginPath();
			x.arc(cx, cy, domeR, Math.PI, 0);
			x.stroke();
			x.strokeStyle = rgba(p.groundRim, 0.3);
			x.lineWidth = 2;
			for (let i = 0; i < 4; i++){
				x.beginPath();
				x.moveTo(cx, cy);
				x.lineTo(cx + Math.cos(Math.PI + (i + 1) * 0.6) * domeR, cy + Math.sin(Math.PI + (i + 1) * 0.6) * domeR);
				x.stroke();
			}
			// telescope slit tower
			x.fillStyle = darken(D, 0.1);
			x.beginPath();
			x.moveTo(cx + domeR * 0.25, cy - domeR * 0.86);
			x.lineTo(cx + domeR * 0.62, cy - domeR * 1.5);
			x.lineTo(cx + domeR * 0.82, cy - domeR * 1.42);
			x.lineTo(cx + domeR * 0.58, cy - domeR * 0.66);
			x.closePath();
			x.fill();
			glow(x, cx + domeR * 0.72, cy - domeR * 1.46, 26, L, 0.85);
			// moon reflection / water glow
			glow(x, cx, H * 0.86, W * 0.42, p.groundAccent, 0.22);
			for (let i = 0; i < 8; i++){
				x.strokeStyle = rgba(L, 0.28);
				x.lineWidth = 2;
				const yy = cy + 60 + i * 10;
				x.beginPath();
				x.moveTo(cx - domeR * 1.4 + r() * 80, yy);
				x.lineTo(cx + domeR * 1.4 - r() * 80, yy);
				x.stroke();
			}
			break;
		}
		case "masts": {
			const baseY = H - 4;
			// tilted hull
			x.save();
			x.translate(W * 0.5, baseY - 70);
			x.rotate(-0.16);
			x.fillStyle = darken(D, 0.1);
			x.beginPath();
			x.moveTo(-W * 0.38, 0);
			x.quadraticCurveTo(0, 70, W * 0.4, -10);
			x.lineTo(W * 0.3, 46);
			x.quadraticCurveTo(0, 96, -W * 0.28, 52);
			x.closePath();
			x.fill();
			x.strokeStyle = rgba(L, 0.35);
			x.lineWidth = 2.5;
			for (let i = -3; i <= 3; i++){
				x.beginPath();
				x.moveTo(i * 34, 6);
				x.lineTo(i * 34 - 4, 62);
				x.stroke();
			}
			// masts
			for (let m = 0; m < 3; m++){
				const mx = -W * 0.2 + m * W * 0.2;
				const mh = (m === 1 ? 330 : 250) - m * 15;
				x.strokeStyle = darken(D, 0.05);
				x.lineWidth = 10 - m * 2;
				x.beginPath();
				x.moveTo(mx, 0);
				x.lineTo(mx + 6, -mh);
				x.stroke();
				// tattered sail
				const sg = x.createLinearGradient(mx, -mh, mx + 130, -mh + 120);
				sg.addColorStop(0, rgba(mixHex(p.ground[0], L, 0.35), 0.85));
				sg.addColorStop(1, rgba(D, 0.55));
				x.fillStyle = sg;
				x.beginPath();
				x.moveTo(mx + 8, -mh + 26);
				x.quadraticCurveTo(mx + 96, -mh + 70, mx + 112, -mh + 130);
				x.quadraticCurveTo(mx + 62, -mh + 150, mx + 14, -mh + 176);
				x.quadraticCurveTo(mx + 34, -mh + 100, mx + 8, -mh + 26);
				x.closePath();
				x.fill();
				glow(x, mx + 4, -mh - 6, 30, L, 0.85);
				x.fillStyle = L;
				x.beginPath();
				x.arc(mx + 4, -mh - 4, 5, 0, Math.PI * 2);
				x.fill();
				// rigging
				x.strokeStyle = rgba(L, 0.25);
				x.lineWidth = 1.5;
				x.beginPath();
				x.moveTo(mx + 6, -mh);
				x.lineTo(mx + 90, -6);
				x.moveTo(mx + 6, -mh);
				x.lineTo(mx - 80, -6);
				x.stroke();
			}
			x.restore();
			glow(x, W * 0.5, baseY + 20, W * 0.42, p.groundAccent, 0.22);
			break;
		}
		case "spire": {
			const baseY = H - 4;
			const cx = W * 0.5;
			const peak = H * 0.06;
			for (let i = 0; i < 5; i++){
				const sx = cx + (r() - 0.5) * 220;
				const sy = H * 0.3 + r() * 180;
				const sz = 26 + r() * 34;
				x.fillStyle = rgba(D, 0.85);
				x.beginPath();
				x.moveTo(sx, sy - sz);
				x.lineTo(sx + sz * 0.8, sy);
				x.lineTo(sx - sz * 0.5, sy + sz * 0.4);
				x.closePath();
				x.fill();
				glow(x, sx, sy + sz * 0.4, sz, p.groundAccent, 0.35);
			}
			const gr = x.createLinearGradient(cx - 100, 0, cx + 120, 0);
			gr.addColorStop(0, darken(D, 0.3));
			gr.addColorStop(0.55, mixHex(D, p.ground[0], 0.35));
			gr.addColorStop(0.85, mixHex(D, L, 0.2));
			gr.addColorStop(1, darken(D, 0.15));
			x.fillStyle = gr;
			x.beginPath();
			x.moveTo(cx - 120, baseY);
			x.lineTo(cx - 82, H * 0.62);
			x.lineTo(cx - 58, H * 0.46);
			x.lineTo(cx - 70, H * 0.36);
			x.lineTo(cx - 24, H * 0.2);
			x.lineTo(cx - 12, peak + 30);
			x.lineTo(cx + 6, peak);
			x.lineTo(cx + 28, peak + 76);
			x.lineTo(cx + 62, H * 0.34);
			x.lineTo(cx + 46, H * 0.44);
			x.lineTo(cx + 86, H * 0.66);
			x.lineTo(cx + 128, baseY);
			x.closePath();
			x.fill();
			// glowing veins
			x.strokeStyle = rgba(p.groundAccent, 0.8);
			x.shadowColor = p.groundAccent;
			x.shadowBlur = 14;
			x.lineWidth = 3;
			for (let v = 0; v < 3; v++){
				let vx = cx - 30 + v * 30 + (r() - 0.5) * 20;
				let vy = H * 0.34 + v * 36;
				x.beginPath();
				x.moveTo(vx, vy);
				for (let s = 0; s < 5; s++){
					vx += (r() - 0.5) * 46;
					vy += 40 + r() * 26;
					x.lineTo(vx, vy);
				}
				x.stroke();
			}
			// lightning arcs
			for (let l = 0; l < 2; l++){
				x.strokeStyle = "rgba(240,225,255,0.9)";
				x.lineWidth = 3;
				x.beginPath();
				let lx = cx + (l ? 30 : -20);
				let ly = peak + 20;
				x.moveTo(lx, ly);
				for (let s = 0; s < 6; s++){
					lx += (r() - 0.5) * 120;
					ly += 26 + r() * 34;
					x.lineTo(lx, ly);
				}
				x.stroke();
			}
			x.shadowBlur = 0;
			glow(x, cx, peak + 30, 120, p.groundAccent, 0.4);
			break;
		}
		case "leviathan": {
			const baseY = H - 4;
			// arched spine
			const pts: [number, number][] = [];
			for (let i = 0; i <= 16; i++){
				const t = i / 16;
				const px = W * 0.08 + t * W * 0.86;
				const py = baseY - Math.sin(t * Math.PI) * H * 0.62 - 10;
				pts.push([px, py]);
			}
			// ribs
			for (let i = 2; i < 16; i++){
				const [px, py] = pts[i];
				const span = Math.sin((i / 16) * Math.PI) * H * 0.42 + 30;
				x.strokeStyle = rgba(mixHex(p.ground[0], L, 0.35), 0.95);
				x.lineWidth = 12 - Math.abs(i - 9) * 0.6;
				x.beginPath();
				x.moveTo(px, py);
				x.quadraticCurveTo(px - 58, py + span * 0.55, px - 14, py + span);
				x.stroke();
				x.strokeStyle = rgba(D, 0.55);
				x.lineWidth = 3;
				x.beginPath();
				x.moveTo(px, py);
				x.quadraticCurveTo(px - 58, py + span * 0.55, px - 14, py + span);
				x.stroke();
				// icicles
				x.strokeStyle = rgba("#e6fbff", 0.7);
				x.lineWidth = 3;
				x.beginPath();
				x.moveTo(px - 30, py + span * 0.42);
				x.lineTo(px - 36, py + span * 0.42 + 28 + (i % 3) * 10);
				x.stroke();
			}
			// spine
			x.strokeStyle = mixHex(p.ground[0], L, 0.45);
			x.lineWidth = 18;
			x.beginPath();
			pts.forEach(([px, py], i) => i === 0 ? x.moveTo(px, py) : x.lineTo(px, py));
			x.stroke();
			x.strokeStyle = rgba(D, 0.6);
			x.lineWidth = 4;
			x.beginPath();
			pts.forEach(([px, py], i) => i === 0 ? x.moveTo(px, py + 8) : x.lineTo(px, py + 8));
			x.stroke();
			// skull
			const [hx, hy] = pts[15];
			x.fillStyle = mixHex(p.ground[0], L, 0.3);
			x.beginPath();
			x.moveTo(hx - 60, hy + 64);
			x.quadraticCurveTo(hx - 20, hy - 44, hx + 96, hy - 6);
			x.quadraticCurveTo(hx + 126, hy + 30, hx + 76, hy + 60);
			x.lineTo(hx + 30, hy + 104);
			x.lineTo(hx - 16, hy + 74);
			x.closePath();
			x.fill();
			glow(x, hx + 36, hy + 22, 22, "#bff4ff", 0.95);
			x.fillStyle = "#e8fdff";
			x.beginPath();
			x.arc(hx + 36, hy + 22, 5, 0, Math.PI * 2);
			x.fill();
			glow(x, W * 0.5, H * 0.8, W * 0.45, p.groundAccent, 0.22);
			break;
		}
		case "icebergs": {
			const baseY = H - 4;
			const cols = [mixHex(p.ground[0], L, 0.45), mixHex(p.ground[0], L, 0.15), D];
			for (let i = 0; i < 6; i++){
				const cx = W * 0.1 + i * W * 0.15 + (r() - 0.5) * 40;
				const w = 64 + r() * 70;
				const h = 120 + r() * 210 * (i === 2 || i === 4 ? 1.2 : 0.8);
				const gr = x.createLinearGradient(cx - w, 0, cx + w, 0);
				gr.addColorStop(0, cols[2]);
				gr.addColorStop(0.45, cols[1]);
				gr.addColorStop(0.75, cols[0]);
				gr.addColorStop(1, cols[1]);
				x.fillStyle = gr;
				x.beginPath();
				x.moveTo(cx - w, baseY);
				x.lineTo(cx - w * 0.35, baseY - h * 0.62);
				x.lineTo(cx - w * 0.1, baseY - h);
				x.lineTo(cx + w * 0.2, baseY - h * 0.7);
				x.lineTo(cx + w * 0.55, baseY - h * 0.5);
				x.lineTo(cx + w, baseY);
				x.closePath();
				x.fill();
				x.strokeStyle = rgba("#eefbff", 0.55);
				x.lineWidth = 2.5;
				x.stroke();
			}
			glow(x, W * 0.5, H * 0.75, W * 0.42, p.groundAccent, 0.25);
			break;
		}
		case "titans": {
			const baseY = H - 4;
			const drawTitan = (cx: number, s: number, raised: boolean): void => {
				const headR = 58 * s;
				const headY = baseY - 420 * s;
				const gr = x.createLinearGradient(cx - 140 * s, 0, cx + 140 * s, 0);
				gr.addColorStop(0, darken(D, 0.25));
				gr.addColorStop(0.62, D);
				gr.addColorStop(0.86, mixHex(D, L, 0.32));
				gr.addColorStop(1, mixHex(D, L, 0.1));
				x.fillStyle = gr;
				// torso
				x.beginPath();
				x.moveTo(cx - 128 * s, baseY);
				x.lineTo(cx - 112 * s, headY + 150 * s);
				x.quadraticCurveTo(cx - 160 * s, headY + 80 * s, cx - 96 * s, headY + 66 * s);
				x.lineTo(cx + 96 * s, headY + 62 * s);
				x.quadraticCurveTo(cx + 166 * s, headY + 86 * s, cx + 116 * s, headY + 160 * s);
				x.lineTo(cx + 134 * s, baseY);
				x.closePath();
				x.fill();
				// head
				x.beginPath();
				x.ellipse(cx, headY, headR * 0.86, headR, 0, 0, Math.PI * 2);
				x.fill();
				// crown / brow slab
				x.fillRect(cx - headR, headY - headR * 0.86, headR * 2, headR * 0.36);
				// glowing eyes
				glow(x, cx - headR * 0.36, headY - 4, 26 * s, L, 0.9);
				glow(x, cx + headR * 0.36, headY - 4, 26 * s, L, 0.9);
				x.fillStyle = "#fff4d6";
				x.fillRect(cx - headR * 0.48, headY - 10, headR * 0.26, 7 * s);
				x.fillRect(cx + headR * 0.22, headY - 10, headR * 0.26, 7 * s);
				// arm
				x.strokeStyle = mixHex(D, p.ground[0], 0.3);
				x.lineWidth = 58 * s;
				x.beginPath();
				if (raised){
					x.moveTo(cx + 100 * s, headY + 130 * s);
					x.quadraticCurveTo(cx + 190 * s, headY + 40 * s, cx + 170 * s, headY - 180 * s);
				} else {
					x.moveTo(cx - 108 * s, headY + 140 * s);
					x.quadraticCurveTo(cx - 200 * s, headY + 200 * s, cx - 160 * s, baseY - 40 * s);
				}
				x.stroke();
				// runes
				x.fillStyle = rgba(L, 0.6);
				for (let i = 0; i < 4; i++){
					x.fillRect(cx - 30 * s + (i % 2) * 40 * s, headY + 110 * s + Math.floor(i / 2) * 60 * s, 14 * s, 34 * s);
				}
			};
			drawTitan(variant ? W * 0.66 : W * 0.36, 1, !variant);
			drawTitan(variant ? W * 0.34 : W * 0.66, 0.86, !!variant);
			glow(x, W * 0.5, H * 0.85, W * 0.4, p.groundAccent, 0.2);
			break;
		}
		case "aqueduct": {
			const baseY = H - 4;
			const top = H * 0.16;
			x.fillStyle = darken(D, 0.12);
			x.fillRect(0, top, W, 46);
			x.fillStyle = rgba(L, 0.5);
			x.fillRect(0, top, W, 7);
			x.fillStyle = mixHex(D, p.ground[0], 0.25);
			const n = 7;
			const bw = W / n;
			for (let i = 0; i < n; i++){
				const ax = i * bw;
				// pillar blocks with arch cut-outs
				x.beginPath();
				x.rect(ax, top + 40, bw, baseY - top - 40);
				x.fill();
				drawArchCut(x, ax + bw / 2, baseY - 150, bw * 0.32, 140, true);
			}
			// alcove niche at centre (where the gopher naps)
			const cx = W / 2;
			x.fillStyle = "rgba(10,8,6,0.78)";
			x.beginPath();
			x.moveTo(cx - 44, baseY);
			x.lineTo(cx - 44, baseY - 70);
			x.quadraticCurveTo(cx, baseY - 150, cx + 44, baseY - 70);
			x.lineTo(cx + 44, baseY);
			x.closePath();
			x.fill();
			glow(x, cx, baseY - 56, 46, "#ffcf7a", 0.35);
			x.fillStyle = rgba(L, 0.4);
			x.fillRect(0, top + 46, W, 6);
			break;
		}
		case "whale": {
			const cx = W * 0.46, cy = H * 0.48;
			const s = variant ? 0.86 : 1;
			// clouds
			for (let i = 0; i < 10; i++){
				glow(x, r() * W, H * 0.55 + r() * H * 0.4, 60 + r() * 80, p.cloud, 0.26);
			}
			// body
			const bodyGrad = x.createLinearGradient(0, cy - 120 * s, 0, cy + 140 * s);
			bodyGrad.addColorStop(0, mixHex(p.ground[0], L, 0.35));
			bodyGrad.addColorStop(0.55, mixHex(D, p.ground[0], 0.45));
			bodyGrad.addColorStop(1, darken(D, 0.2));
			x.fillStyle = bodyGrad;
			x.beginPath();
			x.moveTo(cx - 300 * s, cy + 20 * s);
			x.bezierCurveTo(cx - 240 * s, cy - 120 * s, cx + 20 * s, cy - 150 * s, cx + 230 * s, cy - 40 * s);
			x.bezierCurveTo(cx + 300 * s, cy - 4 * s, cx + 330 * s, cy + 44 * s, cx + 356 * s, cy + 8 * s);
			x.bezierCurveTo(cx + 380 * s, cy - 30 * s, cx + 420 * s, cy - 46 * s, cx + 436 * s, cy - 60 * s);
			x.bezierCurveTo(cx + 408 * s, cy - 4 * s, cx + 424 * s, cy + 42 * s, cx + 374 * s, cy + 76 * s);
			x.bezierCurveTo(cx + 322 * s, cy + 112 * s, cx + 240 * s, cy + 104 * s, cx + 160 * s, cy + 124 * s);
			x.bezierCurveTo(cx + 20 * s, cy + 160 * s, cx - 200 * s, cy + 130 * s, cx - 300 * s, cy + 20 * s);
			x.closePath();
			x.fill();
			// fin
			x.fillStyle = mixHex(D, p.ground[0], 0.4);
			x.beginPath();
			x.moveTo(cx + 10 * s, cy + 96 * s);
			x.bezierCurveTo(cx - 30 * s, cy + 190 * s, cx - 130 * s, cy + 220 * s, cx - 180 * s, cy + 206 * s);
			x.bezierCurveTo(cx - 110 * s, cy + 160 * s, cx - 80 * s, cy + 108 * s, cx - 70 * s, cy + 74 * s);
			x.closePath();
			x.fill();
			// glowing ribs/lines
			x.strokeStyle = rgba(L, 0.5);
			x.lineWidth = 3;
			for (let i = 0; i < 7; i++){
				x.beginPath();
				x.moveTo(cx - 220 * s + i * 62 * s, cy - 40 * s + Math.abs(i - 3) * 14 * s);
				x.quadraticCurveTo(cx - 196 * s + i * 62 * s, cy + 50 * s, cx - 210 * s + i * 62 * s, cy + 110 * s);
				x.stroke();
			}
			glow(x, cx - 236 * s, cy - 4 * s, 22, "#fff2c4", 0.95);
			x.fillStyle = "#fff8e0";
			x.beginPath();
			x.arc(cx - 236 * s, cy - 4 * s, 5, 0, Math.PI * 2);
			x.fill();
			// trailing rune lights
			for (let i = 0; i < 6; i++){
				glow(x, cx - 160 * s + r() * 420 * s, cy - 130 * s - r() * 80, 14 + r() * 12, p.groundAccent, 0.6);
			}
			break;
		}
		case "sky-arches": {
			for (let a = 0; a < 3; a++){
				const cx = W * (0.3 + a * 0.2);
				const rad = 120 - a * 24;
				const cy = H * 0.42 + a * 36;
				x.strokeStyle = a === 1 ? mixHex(p.ground[0], L, 0.35) : darken(D, 0.05);
				x.lineWidth = 26 - a * 4;
				x.beginPath();
				x.arc(cx, cy, rad, Math.PI * 0.86, Math.PI * 2.14);
				x.stroke();
				x.strokeStyle = rgba(L, 0.65);
				x.lineWidth = 3;
				x.beginPath();
				x.arc(cx, cy, rad + 12, Math.PI * 0.95, Math.PI * 2.05);
				x.stroke();
				glow(x, cx, cy - rad, 40, L, 0.5);
			}
			for (let i = 0; i < 7; i++){
				glow(x, r() * W, H * 0.68 + r() * 90, 60 + r() * 50, p.cloud, 0.26);
			}
			break;
		}
		case "finish-arch": {
			const cx = W * 0.5;
			const baseY = H - 4;
			const top = H * 0.16;
			const drawPillar = (px: number, flip: number): void => {
				const gr = x.createLinearGradient(px - 48, 0, px + 48, 0);
				gr.addColorStop(0, darken(p.ground[1], 0.15));
				gr.addColorStop(0.55, p.ground[0]);
				gr.addColorStop(0.9, lighten(p.ground[0], 0.4));
				gr.addColorStop(1, p.ground[1]);
				x.fillStyle = gr;
				x.beginPath();
				x.moveTo(px - 54, baseY);
				x.lineTo(px - 40, top + 120);
				x.quadraticCurveTo(px - 18 * flip, top + 20, cx, top);
				x.lineTo(cx, top + 72);
				x.quadraticCurveTo(px - 6 * flip, top + 100, px + 16, top + 160);
				x.lineTo(px + 54, baseY);
				x.closePath();
				x.fill();
			};
			drawPillar(cx - 170, 1);
			drawPillar(cx + 170, -1);
			glow(x, cx, top + 120, 150, p.groundAccent, 0.45);
			// keystone star
			drawGlyph(x, "star", cx, top + 36, 42, "#ffffff");
			glow(x, cx, top + 36, 80, "#fff3c4", 0.7);
			// hanging vines + ribbons
			for (let i = 0; i < 9; i++){
				const vx = cx - 120 + i * 30;
				const vl = 90 + r() * 160;
				x.strokeStyle = rgba(p.groundAccent, 0.55);
				x.lineWidth = 3;
				x.beginPath();
				x.moveTo(vx, top + 70);
				x.quadraticCurveTo(vx + 12, top + 70 + vl * 0.5, vx - 8, top + 70 + vl);
				x.stroke();
				glow(x, vx - 8, top + 70 + vl, 14, p.groundAccent, 0.8);
			}
			for (let i = 0; i < 8; i++){
				glow(x, cx - 160 + i * 46, baseY - 8, 16, "#fff0b8", 0.6);
			}
			break;
		}
		default:
			tree(false, false);
	}
	return {canvas: c, width: W, height: H};
}

function drawArchCut(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, h: number, evenOdd = false): void{
	// Cuts an arched opening out of whatever is beneath using destination-out.
	x.save();
	x.globalCompositeOperation = "destination-out";
	x.beginPath();
	x.moveTo(cx - r, cy + h);
	x.lineTo(cx - r, cy);
	x.arc(cx, cy, r, Math.PI, 0, false);
	x.lineTo(cx + r, cy + h);
	x.closePath();
	x.fill();
	if (evenOdd) x.fill("evenodd");
	x.restore();
}

// ---------------------------------------------------------------------------
// Pack builder
// ---------------------------------------------------------------------------

export function buildTexturePack(): TexturePack{
	const orb: Record<string, Texture> = {};
	for (const key of Object.keys(ORB_COLORS)){
		orb[key] = tex(makeOrb(ORB_GLYPHS[key], ORB_COLORS[key]));
	}
	const glyph: Record<string, Texture> = {};
	for (const g of ["Pyra", "Aqua", "Voltis", "Flora", "Glacia", "Terra", "Aero", "Lifeburst", "Growthspark", "star", "triangle", "wisp"] as GlyphId[]){
		const {c, x} = makeCanvas(128, 128);
		if (g === "triangle"){
			x.strokeStyle = "#ffffff";
			x.lineWidth = 10;
			x.lineJoin = "round";
			x.beginPath();
			x.moveTo(64, 20);
			x.lineTo(108, 100);
			x.lineTo(20, 100);
			x.closePath();
			x.stroke();
		} else {
			x.shadowColor = "rgba(255,255,255,0.6)";
			x.shadowBlur = 8;
			drawGlyph(x, g, 64, 64, 46, "#ffffff");
		}
		glyph[g] = tex(c);
	}
	const skyPalette: Palette = {
		skyTop: "#071426", skyMid: "#14304e", skyHorizon: "#d07a5a", sun: "#ffe6b0", sunGlow: "#ff9a6a",
		sunX: 0.7, sunY: 0.6, sunSize: 70, moon: false, stars: 0.8,
		far: ["#1d3a5c", "#2c4f6e"], farHaze: "#ffb88a", mid: ["#152c44", "#213e58"],
		ground: ["#22405a", "#152c42", "#0b1826"], groundRim: "#9fe0ff", groundAccent: "#6fd6ff",
		ambient: "sparks", ambientColors: ["#bfe9ff", "#ffe6b8", "#9ab8ff"], ambientRate: 1, cloud: "#d99a7a",
		landmarkDark: "#152c42", landmarkLight: "#9fe0ff"
	};
	const trialRange = makeRangeTexture({...skyPalette, farHaze: "#ffc79a"}, "far", 0.71);
	return {
		glow: tex(makeGlow(128, 1)),
		dot: tex(makeDot(64)),
		star: tex(makeStar(96)),
		petal: tex(makePetal(64)),
		triangle: tex(makeTriangle(96)),
		ring: tex(makeRing(256, 10, false)),
		ringSoft: tex(makeRing(256, 22, true)),
		seal: tex(makeSeal(220)),
		crystal: [tex(makeCrystal(0)), tex(makeCrystal(1)), tex(makeCrystal(2))],
		crystalShard: tex(makeCrystalShard()),
		orb,
		glyph,
		trialSky: tex(makeSkyTexture(skyPalette)),
		trialRange: tex(trialRange),
		trialRangeFar: tex(trialRange),
		lantern: tex(makeLantern()),
		gopher: tex(makeGopher()),
		vine: tex(makeVine()),
		heart: tex(makeHeart())
	};
}

export function aurasTextureKeys(): AuraId[]{
	return ["Pyra", "Aqua", "Voltis", "Flora", "Glacia", "Terra", "Aero", "Lifeburst", "Growthspark"];
}
