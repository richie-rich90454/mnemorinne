import type {Settings} from "../core/save";
import {MidiBgm} from "./bgm";

// The original Hackathon Game MIDI soundtrack is the game's background music again. The rendered
// OGG stem pipeline remains in the repo for tooling/tests, but runtime music is the MIDI loop.
const USE_RENDERED_STEMS = false;

export type TrackName = "title" | "hub" | "verdant" | "emberfall" | "tidewreck" | "stormpeak" | "frostvault" | "stonewake" | "skyreach" | "legacy" | "trial";

const STEMS = ["bed", "pulse", "life", "radiance"] as const;
type StemName = typeof STEMS[number];

interface ManifestTrack{
	bpm?: number;
	loopSeconds?: number;
	stems?: Partial<Record<StemName, {src: string} | string>>;
}
interface Manifest{
	version?: number;
	tracks?: Record<string, ManifestTrack>;
	cues?: Record<string, {src: string} | string>;
}

interface StemMix{
	bed: number;
	pulse: number;
	life: number;
	radiance: number;
}

function computeMix(progress: number): StemMix{
	const p = Math.max(0, Math.min(1, progress));
	return {
		bed: 0.55,
		pulse: 0.3 + (0.6 - 0.3) * p,
		life: 0.85 * p,
		radiance: 0.8 * p
	};
}

function effectiveProgress(track: TrackName, progress: number): number{
	switch (track){
		case "title": return 0.66;
		case "hub": return 0.86;
		case "legacy": return 1;
		case "trial": return 0.62;
		default: return progress;
	}
}

// ---------------------------------------------------------------------------
// Procedural fallback synth
// ---------------------------------------------------------------------------

interface SynthCfg{
	bpm: number;
	root: number; // MIDI note
	scale: number[];
	padWave: OscillatorType;
	leadWave: OscillatorType;
	bassWave: OscillatorType;
	deg: number[]; // 16-step melody degrees (-1 = rest, >= 100 = add octave)
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJ_PENT = [0, 2, 4, 7, 9];
const MIN_PENT = [0, 3, 5, 7, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

const SYNTH_CFG: Record<TrackName, SynthCfg> = {
	title: {bpm: 72, root: 62, scale: MAJ_PENT, padWave: "sine", leadWave: "triangle", bassWave: "sine", deg: [0, -1, 2, -1, 4, -1, 2, 3, 5, -1, 4, 2, 3, -1, 0, -1]},
	hub: {bpm: 76, root: 65, scale: MAJOR, padWave: "triangle", leadWave: "sine", bassWave: "triangle", deg: [0, 2, 4, -1, 5, 4, 2, -1, 3, 4, -1, 6, 5, -1, 2, -1]},
	verdant: {bpm: 90, root: 67, scale: MAJ_PENT, padWave: "triangle", leadWave: "triangle", bassWave: "sine", deg: [0, 2, 4, 5, 4, 2, -1, 4, 5, 7, 5, 4, 2, -1, 0, 2]},
	emberfall: {bpm: 100, root: 62, scale: MIN_PENT, padWave: "sawtooth", leadWave: "triangle", bassWave: "sawtooth", deg: [0, -1, 2, 3, -1, 4, 3, 2, 0, -1, 3, 4, 5, 4, 3, -1]},
	tidewreck: {bpm: 82, root: 57, scale: MINOR, padWave: "sine", leadWave: "sine", bassWave: "triangle", deg: [0, 2, 3, -1, 4, 3, 2, 0, -1, 5, 4, -1, 3, 2, 1, -1]},
	stormpeak: {bpm: 108, root: 64, scale: DORIAN, padWave: "sawtooth", leadWave: "square", bassWave: "sawtooth", deg: [0, 0, 3, 2, 0, 4, 3, 2, 0, 5, 4, 3, 2, 0, 4, -1]},
	frostvault: {bpm: 74, root: 59, scale: LYDIAN, padWave: "sine", leadWave: "sine", bassWave: "sine", deg: [0, 4, 2, 5, 4, -1, 6, 5, 4, 2, 1, 2, 0, -1, 4, -1]},
	stonewake: {bpm: 88, root: 60, scale: DORIAN, padWave: "triangle", leadWave: "triangle", bassWave: "triangle", deg: [0, 0, 2, 3, 2, 0, 4, 3, 0, 2, 3, 4, 3, 2, 0, -1]},
	skyreach: {bpm: 94, root: 69, scale: MAJOR, padWave: "sine", leadWave: "triangle", bassWave: "triangle", deg: [0, 2, 4, 6, 5, 4, 2, 4, 5, 6, 7, 6, 5, 4, 2, -1]},
	legacy: {bpm: 96, root: 60, scale: MAJOR, padWave: "triangle", leadWave: "square", bassWave: "triangle", deg: [0, 2, 4, 5, 4, 2, 0, -1, 4, 5, 6, 5, 4, 2, 0, -1]},
	trial: {bpm: 120, root: 62, scale: MIN_PENT, padWave: "sawtooth", leadWave: "square", bassWave: "sawtooth", deg: [0, 2, 4, 2, 3, 0, 2, 4, 0, 3, 4, 2, 5, 4, 2, 0]}
};

class SynthTrack{
	readonly bus: GainNode;
	private readonly ctx: AudioContext;
	private readonly cfg: SynthCfg;
	private readonly layers: Record<StemName, GainNode>;
	private readonly timer: number;
	private nextTime = 0;
	private step = 0;
	private stopped = false;
	private readonly delay: DelayNode;
	private readonly delayGain: GainNode;

	constructor(ctx: AudioContext, dest: AudioNode, track: TrackName){
		this.ctx = ctx;
		this.cfg = SYNTH_CFG[track];
		this.bus = ctx.createGain();
		this.bus.gain.value = 0;
		this.bus.connect(dest);
		// shared echo for lead layers
		this.delay = ctx.createDelay(1.2);
		this.delay.delayTime.value = (60 / this.cfg.bpm) * 0.75;
		this.delayGain = ctx.createGain();
		this.delayGain.gain.value = 0.32;
		this.delay.connect(this.delayGain);
		this.delayGain.connect(this.delay);
		this.delayGain.connect(this.bus);
		this.layers = {bed: ctx.createGain(), pulse: ctx.createGain(), life: ctx.createGain(), radiance: ctx.createGain()};
		for (const k of STEMS){
			const g = this.layers[k];
			g.gain.value = 0;
			g.connect(this.bus);
		}
		this.layers.life.connect(this.delay);
		this.layers.radiance.connect(this.delay);
		this.nextTime = ctx.currentTime + 0.08;
		this.timer = window.setInterval(() => this.tick(), 60);
	}

	fadeIn(seconds: number): void{
		const now = this.ctx.currentTime;
		this.bus.gain.cancelScheduledValues(now);
		this.bus.gain.setValueAtTime(this.bus.gain.value, now);
		this.bus.gain.linearRampToValueAtTime(1, now + seconds);
	}

	fadeOut(seconds: number): void{
		const now = this.ctx.currentTime;
		this.bus.gain.cancelScheduledValues(now);
		this.bus.gain.setValueAtTime(this.bus.gain.value, now);
		this.bus.gain.linearRampToValueAtTime(0, now + seconds);
	}

	setMix(mix: StemMix): void{
		const now = this.ctx.currentTime;
		this.layers.bed.gain.setTargetAtTime(mix.bed * 0.9, now, 0.5);
		this.layers.pulse.gain.setTargetAtTime(mix.pulse * 0.85, now, 0.5);
		this.layers.life.gain.setTargetAtTime(mix.life * 0.6, now, 0.6);
		this.layers.radiance.gain.setTargetAtTime(mix.radiance * 0.5, now, 0.7);
	}

	stop(): void{
		if (this.stopped) return;
		this.stopped = true;
		clearInterval(this.timer);
		window.setTimeout(() => {
			try{
				this.bus.disconnect();
				for (const k of STEMS) this.layers[k].disconnect();
				this.delay.disconnect();
				this.delayGain.disconnect();
			} catch { /* already gone */ }
		}, 1700);
	}

	private tick(): void{
		if (this.stopped || this.ctx.state !== "running") return;
		const stepDur = 60 / this.cfg.bpm / 2; // eighth notes
		while (this.nextTime < this.ctx.currentTime + 0.22){
			this.schedule(this.step, this.nextTime, stepDur);
			this.step++;
			this.nextTime += stepDur;
		}
	}

	private noteFreq(semi: number): number{
		return 440 * Math.pow(2, (semi - 69) / 12);
	}

	private scaleNote(deg: number, octave: number): number{
		const len = this.cfg.scale.length;
		const oct = Math.floor(deg / len) + octave;
		const idx = ((deg % len) + len) % len;
		return this.cfg.root + this.cfg.scale[idx] + oct * 12;
	}

	private voice(layer: StemName, midi: number, at: number, dur: number, vol: number, type: OscillatorType, attack: number): void{
		const osc = this.ctx.createOscillator();
		const g = this.ctx.createGain();
		osc.type = type;
		osc.frequency.value = this.noteFreq(midi);
		g.gain.setValueAtTime(0.0001, at);
		g.gain.linearRampToValueAtTime(vol, at + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
		osc.connect(g);
		g.connect(this.layers[layer]);
		osc.start(at);
		osc.stop(at + dur + 0.05);
	}

	private schedule(step: number, at: number, stepDur: number): void{
		const c = this.cfg;
		const s16 = step % 16;
		// bed: warm pad chord every two bars
		if (step % 32 === 0){
			const chord = [0, 2, 4, 6].map((d, i) => this.scaleNote(d, -2) + (i === 0 ? 0 : 0));
			for (const n of chord) this.voice("bed", n, at, stepDur * 34, 0.055, c.padWave, 1.2);
		}
		// pulse: bass figure
		if (s16 % 2 === 0){
			const pattern = [0, 0, 4, 0, 2, 0, 4, 3];
			const deg = pattern[(s16 / 2) % pattern.length];
			const midi = this.scaleNote(deg, -2);
			this.voice("pulse", midi, at, stepDur * 1.6, 0.16, c.bassWave, 0.02);
			if (s16 === 8) this.voice("pulse", midi + 7, at, stepDur * 1.2, 0.07, c.bassWave, 0.02);
		}
		// life: melody
		const d = c.deg[step % c.deg.length];
		if (d >= 0 && step % 1 === 0){
			const midi = this.scaleNote(d, 0);
			this.voice("life", midi, at, stepDur * 1.9, 0.11, c.leadWave, 0.02);
			if (s16 % 8 === 0) this.voice("life", midi + 12, at + stepDur * 0.5, stepDur * 1.2, 0.045, c.leadWave, 0.02);
		}
		// radiance: shimmering high sparkles
		if (s16 % 4 === 2){
			const deg = (step * 3 + 1) % c.scale.length;
			const midi = this.scaleNote(deg, 2);
			this.voice("radiance", midi, at, stepDur * 2.4, 0.05, "sine", 0.01);
		}
		if (s16 % 16 === 12) this.voice("radiance", this.scaleNote(4, 3), at + stepDur * 0.5, stepDur * 1.5, 0.035, "sine", 0.01);
	}
}

// ---------------------------------------------------------------------------
// Buffer-based looping stems
// ---------------------------------------------------------------------------

class BufferTrack{
	readonly bus: GainNode;
	private readonly ctx: AudioContext;
	private readonly sources: AudioBufferSourceNode[] = [];
	private readonly stemGains: Partial<Record<StemName, GainNode>> = {};
	private readonly available: Partial<Record<StemName, boolean>> = {};

	constructor(ctx: AudioContext, dest: AudioNode, buffers: Partial<Record<StemName, AudioBuffer>>){
		this.ctx = ctx;
		this.bus = ctx.createGain();
		this.bus.gain.value = 0;
		this.bus.connect(dest);
		const startAt = ctx.currentTime + 0.08;
		let hasAny = false;
		for (const k of STEMS){
			const buf = buffers[k];
			if (!buf) continue;
			hasAny = true;
			this.available[k] = true;
			const g = ctx.createGain();
			g.gain.value = 0;
			g.connect(this.bus);
			this.stemGains[k] = g;
			const src = ctx.createBufferSource();
			src.buffer = buf;
			src.loop = true;
			src.connect(g);
			src.start(startAt);
			this.sources.push(src);
		}
		if (!hasAny) throw new Error("no stems");
	}

	fadeIn(seconds: number): void{
		const now = this.ctx.currentTime;
		this.bus.gain.cancelScheduledValues(now);
		this.bus.gain.setValueAtTime(this.bus.gain.value, now);
		this.bus.gain.linearRampToValueAtTime(1, now + seconds);
	}

	fadeOut(seconds: number, onDone?: () => void): void{
		const now = this.ctx.currentTime;
		this.bus.gain.cancelScheduledValues(now);
		this.bus.gain.setValueAtTime(this.bus.gain.value, now);
		this.bus.gain.linearRampToValueAtTime(0, now + seconds);
		window.setTimeout(() => {
			for (const s of this.sources){
				try{ s.stop(); }catch{ /* noop */ }
				try{ s.disconnect(); }catch{ /* noop */ }
			}
			try{ this.bus.disconnect(); }catch{ /* noop */ }
			onDone?.();
		}, seconds * 1000 + 80);
	}

	setMix(mix: StemMix): void{
		const now = this.ctx.currentTime;
		for (const k of STEMS){
			const g = this.stemGains[k];
			if (!g) continue;
			g.gain.setTargetAtTime(mix[k], now, 0.45);
		}
	}

	stopNow(): void{
		for (const s of this.sources){
			try{ s.stop(); }catch{ /* noop */ }
			try{ s.disconnect(); }catch{ /* noop */ }
		}
		try{ this.bus.disconnect(); }catch{ /* noop */ }
	}
}

// ---------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------

interface SfxSpec{
	notes: number[];
	type: OscillatorType;
	noteDur: number;
	gap: number;
	gain: number;
	slide?: number;
}

const SFX: Record<string, SfxSpec> = {
	collect_Pyra: {notes: [440, 587], type: "sawtooth", noteDur: 0.1, gap: 0.03, gain: 0.16, slide: 1.25},
	collect_Aqua: {notes: [740, 587], type: "sine", noteDur: 0.12, gap: 0.04, gain: 0.22, slide: 0.85},
	collect_Voltis: {notes: [659, 988], type: "square", noteDur: 0.06, gap: 0.03, gain: 0.12},
	collect_Flora: {notes: [392, 523], type: "triangle", noteDur: 0.11, gap: 0.04, gain: 0.2, slide: 1.12},
	collect_Glacia: {notes: [1175, 1760], type: "sine", noteDur: 0.13, gap: 0.02, gain: 0.18},
	collect_Terra: {notes: [196, 294], type: "triangle", noteDur: 0.12, gap: 0.02, gain: 0.24},
	collect_Aero: {notes: [784, 1047], type: "sine", noteDur: 0.1, gap: 0.03, gain: 0.18, slide: 1.15},
	collect_Lifeburst: {notes: [523, 659, 784], type: "triangle", noteDur: 0.09, gap: 0.035, gain: 0.18},
	collect_Growthspark: {notes: [659, 880, 1047], type: "square", noteDur: 0.06, gap: 0.03, gain: 0.1},
	weave: {notes: [330, 660, 880], type: "sine", noteDur: 0.1, gap: 0.03, gain: 0.16, slide: 1.35},
	node: {notes: [659, 880, 1319], type: "sine", noteDur: 0.22, gap: 0.09, gain: 0.2},
	hint: {notes: [220, 196], type: "triangle", noteDur: 0.1, gap: 0.07, gain: 0.14},
	ui: {notes: [784], type: "sine", noteDur: 0.05, gap: 0.02, gain: 0.1},
	gopher: {notes: [1175, 1568, 1175, 880, 1319], type: "square", noteDur: 0.055, gap: 0.03, gain: 0.09},
	aurora: {notes: [523, 659, 784, 988, 1175, 1568], type: "sine", noteDur: 0.5, gap: 0.09, gain: 0.14},
	prism: {notes: [523, 659, 784, 1047, 784, 1047, 1319], type: "square", noteDur: 0.09, gap: 0.05, gain: 0.09},
	egg: {notes: [1047, 1319, 1568, 2093, 1568, 2093], type: "sine", noteDur: 0.2, gap: 0.07, gain: 0.16},
	restored: {notes: [262, 330, 392, 523, 659, 784, 1047, 1319, 1568], type: "triangle", noteDur: 0.36, gap: 0.085, gain: 0.2},
	finish: {notes: [523, 659, 784, 1047, 1319, 1047, 1319, 1568], type: "triangle", noteDur: 0.22, gap: 0.08, gain: 0.18},
	deny: {notes: [196, 165], type: "triangle", noteDur: 0.12, gap: 0.08, gain: 0.16},
	reaction_Steamburst: {notes: [392, 523, 659], type: "sine", noteDur: 0.13, gap: 0.045, gain: 0.18, slide: 1.2},
	reaction_Frostburn: {notes: [1047, 880, 784, 659], type: "triangle", noteDur: 0.12, gap: 0.04, gain: 0.17},
	reaction_Sparkflare: {notes: [659, 880, 1175, 1568], type: "sawtooth", noteDur: 0.1, gap: 0.035, gain: 0.13},
	reaction_Chillshock: {notes: [880, 988, 1175, 988], type: "square", noteDur: 0.07, gap: 0.035, gain: 0.1},
	reaction_Voltflow: {notes: [523, 659, 784, 1047, 1319], type: "sawtooth", noteDur: 0.07, gap: 0.03, gain: 0.12},
	reaction_Galeweave: {notes: [784, 988, 1319, 1568], type: "sine", noteDur: 0.14, gap: 0.04, gain: 0.16, slide: 1.1},
	reaction_Stoneguard: {notes: [196, 262, 330, 392], type: "triangle", noteDur: 0.15, gap: 0.05, gain: 0.22},
	reaction_Wildfire: {notes: [440, 554, 659, 880, 1109], type: "triangle", noteDur: 0.1, gap: 0.035, gain: 0.17},
	reaction_Icebind: {notes: [1175, 988, 880, 1319], type: "sine", noteDur: 0.16, gap: 0.05, gain: 0.16},
	reaction_Lifeburst: {notes: [523, 659, 784, 1047, 1319], type: "triangle", noteDur: 0.12, gap: 0.045, gain: 0.18},
	reaction_Growthspark: {notes: [659, 880, 1047, 1319, 1760], type: "square", noteDur: 0.07, gap: 0.035, gain: 0.1},
	reaction_Shockbloom: {notes: [880, 1175, 1568, 1976, 2637, 1976], type: "sawtooth", noteDur: 0.1, gap: 0.04, gain: 0.12},
	reaction_Wildgrowth: {notes: [523, 784, 988, 1175, 1319, 1568], type: "triangle", noteDur: 0.13, gap: 0.045, gain: 0.18},
	reaction_Flamebloom: {notes: [440, 659, 880, 1109, 1319, 1760], type: "sawtooth", noteDur: 0.09, gap: 0.04, gain: 0.13},
	reaction_Surgebloom: {notes: [659, 988, 1319, 1568, 1976, 2637], type: "square", noteDur: 0.07, gap: 0.03, gain: 0.1}
};

const SFX_COOLDOWN: Record<string, number> = {ui: 40, hint: 700, collect: 35, reaction: 90, deny: 500, weave: 60};

export class AudioEngine{
	private ctx: AudioContext | null = null;
	private master!: GainNode;
	private musicGain!: GainNode;
	private sfxGain!: GainNode;
	private unlocked = false;
	private manifest: Manifest | null = null;
	private manifestRequested = false;
	private manifestFailed = false;
	private cueBuffers = new Map<string, AudioBuffer | null>();
	private stemCache = new Map<string, AudioBuffer | null>();
	private active: {track: TrackName; buf?: BufferTrack; synth?: SynthTrack}[] = [];
	private current: {track: TrackName; buf?: BufferTrack; synth?: SynthTrack} | null = null;
	private desiredTrack: TrackName | null = null;
	private progress = 0;
	private duck = 0;
	private hidden = false;
	private volumes = {master: 0.8, music: 0.65, sfx: 0.8};
	private lastPlayed: Record<string, number> = {};
	private trackToken = 0;
	private phrase = 0;
	private noiseBuf: AudioBuffer | null = null;
	private readonly bgm = new MidiBgm();

	constructor(){
		document.addEventListener("visibilitychange", () => {
			this.setHidden(document.hidden);
		});
		// Load Tone.js and parse the embedded MIDI while the page boots so the first gesture can
		// resume audio synchronously, which mobile browsers require.
		void this.bgm.prepare().catch(() => undefined);
	}

	get isUnlocked(): boolean{
		return this.unlocked;
	}

	/** Call from every user gesture: sets up audio once and keeps retrying the MIDI score until it runs. */
	unlock(): void{
		if (!this.unlocked){
			try{
				const Ctor = window.AudioContext ?? (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
				if (!Ctor) return;
				this.ctx = new Ctor();
				this.master = this.ctx.createGain();
				this.musicGain = this.ctx.createGain();
				this.sfxGain = this.ctx.createGain();
				this.musicGain.connect(this.master);
				this.sfxGain.connect(this.master);
				this.master.connect(this.ctx.destination);
				this.unlocked = true;
				this.applyVolumes(true);
				void this.ctx.resume().catch(() => undefined);
				void this.loadManifest();
				if (this.desiredTrack) {
					const t = this.desiredTrack;
					this.desiredTrack = null;
					this.setTrack(t);
				}
			} catch {
				this.unlocked = false;
				return;
			}
		} else if (this.ctx && this.ctx.state === "suspended"){
			void this.ctx.resume().catch(() => undefined);
		}
		if (this.bgm.isStarted) void this.bgm.resume();
		else void this.bgm.start();
	}

	setVolumes(s: Pick<Settings, "master" | "music" | "sfx">): void{
		this.volumes = {master: s.master, music: s.music, sfx: s.sfx};
		this.applyVolumes(false);
	}

	private applyVolumes(instant: boolean): void{
		const musicFactor = this.hidden ? 0 : this.volumes.master * this.volumes.music * (this.duck > 0 ? 0.32 : 1);
		this.bgm.setGain(musicFactor);
		if (!this.ctx || !this.unlocked) return;
		const now = this.ctx.currentTime;
		const set = (p: AudioParam, v: number): void => {
			if (instant){
				p.cancelScheduledValues(now);
				p.setValueAtTime(v, now);
			} else {
				p.setTargetAtTime(v, now, 0.06);
			}
		};
		set(this.master.gain, this.hidden ? 0 : this.volumes.master);
		set(this.musicGain.gain, this.volumes.music * (this.duck > 0 ? 0.32 : 1));
		set(this.sfxGain.gain, this.volumes.sfx);
	}

	setHidden(hidden: boolean): void{
		this.hidden = hidden;
		if (!this.ctx) return;
		try{
			if (hidden) void this.ctx.suspend().catch(() => undefined);
			else void this.ctx.resume().catch(() => undefined);
		} catch { /* ignore */ }
		if (!hidden && this.unlocked) void this.bgm.resume();
		this.applyVolumes(false);
	}

	/** 1 while a modal or pause overlay is open: lowers music without stopping it. */
	setDuck(duck: number): void{
		const v = duck > 0 ? 1 : 0;
		if (v === this.duck) return;
		this.duck = v;
		this.applyVolumes(false);
	}

	private async loadManifest(): Promise<void>{
		if (this.manifestRequested || !this.ctx) return;
		this.manifestRequested = true;
		try{
			const url = new URL("audio/manifest.json", document.baseURI).toString();
			const ctrl = new AbortController();
			const timer = window.setTimeout(() => ctrl.abort(), 4000);
			const res = await fetch(url, {signal: ctrl.signal, cache: "no-cache"});
			window.clearTimeout(timer);
			if (!res.ok) throw new Error("manifest " + res.status);
			const json = (await res.json()) as Manifest;
			if (json && typeof json === "object" && json.tracks && typeof json.tracks === "object"){
				this.manifest = json;
			} else {
				this.manifestFailed = true;
			}
		} catch {
			this.manifestFailed = true;
		}
		// If a buffered track is desired, retry starting it now that the manifest is known.
		if (this.pendingTrack && this.pendingToken === this.trackToken && this.current === null){
			const t = this.pendingTrack;
			const tok = this.pendingToken;
			this.pendingTrack = null;
			const mt = this.manifest?.tracks?.[t];
			if (mt) void this.tryBufferTrack(t, mt, tok);
			else this.startSynth(t, tok);
		}
	}

	private pendingTrack: TrackName | null = null;
	private pendingToken = -1;

	setProgress(progress: number): void{
		this.progress = Math.max(0, Math.min(1, progress));
		this.applyMix();
	}

	private applyMix(): void{
		if (!this.current) return;
		const p = effectiveProgress(this.current.track, this.progress);
		const mix = computeMix(p);
		this.current.buf?.setMix(mix);
		this.current.synth?.setMix(mix);
	}

	setTrack(track: TrackName): void{
		this.desiredTrack = track;
		if (!USE_RENDERED_STEMS){
			// Single original MIDI soundtrack for title, story, showcase and Flow Trials.
			this.applyMix();
			return;
		}
		if (this.current && this.current.track === track){
			this.applyMix();
			return;
		}
		if (!this.unlocked || !this.ctx){
			this.desiredTrack = track;
			return;
		}
		this.startTrack(track);
	}

	private startTrack(track: TrackName): void{
		this.fadeOutCurrent();
		const token = ++this.trackToken;
		const mt = this.manifest?.tracks?.[track];
		if (this.manifest && this.manifest.tracks && !this.manifestFailed){
			if (mt) void this.tryBufferTrack(track, mt, token);
			else this.startSynth(track, token);
			return;
		}
		if (!this.manifestFailed){
			// Give the manifest a short head start before falling back to the synth.
			if (!this.manifestRequested) void this.loadManifest();
			this.pendingTrack = track;
			this.pendingToken = token;
			window.setTimeout(() => {
				if (token === this.trackToken && this.pendingToken === token && this.current === null){
					this.pendingTrack = null;
					this.startSynth(track, token);
				}
			}, 900);
			return;
		}
		this.startSynth(track, token);
	}

	private fadeOutCurrent(): void{
		const old = this.current;
		const olds = this.active.splice(0);
		this.current = null;
		const fade = (item: {buf?: BufferTrack; synth?: SynthTrack}): void => {
			if (item.buf){
				item.buf.fadeOut(1.5);
			} else if (item.synth){
				item.synth.fadeOut(1.5);
				item.synth.stop();
			}
		};
		if (old) fade(old);
		for (const o of olds) if (o !== old) fade(o);
	}

	private resolveSrc(src: string): string{
		return new URL(src, document.baseURI).toString();
	}

	private async decodeUrl(url: string, cache: Map<string, AudioBuffer | null>): Promise<AudioBuffer | null>{
		if (cache.has(url)) return cache.get(url) ?? null;
		const ctx = this.ctx;
		if (!ctx) return null;
		try{
			const ctrl = new AbortController();
			const timer = window.setTimeout(() => ctrl.abort(), 12000);
			const res = await fetch(url, {signal: ctrl.signal});
			window.clearTimeout(timer);
			if (!res.ok) throw new Error("fetch " + res.status);
			const data = await res.arrayBuffer();
			const buf = await new Promise<AudioBuffer>((resolve, reject) => {
				try{
					const p = ctx.decodeAudioData(data, resolve, reject);
					if (p && typeof (p as Promise<AudioBuffer>).catch === "function") (p as Promise<AudioBuffer>).catch(reject);
				} catch (err){
					reject(err);
				}
			});
			cache.set(url, buf);
			return buf;
		} catch {
			cache.set(url, null);
			return null;
		}
	}

	private async tryBufferTrack(track: TrackName, mt: ManifestTrack, token: number): Promise<void>{
		const buffers: Partial<Record<StemName, AudioBuffer>> = {};
		const jobs: Promise<void>[] = [];
		for (const k of STEMS){
			const def = mt.stems?.[k];
			const src = typeof def === "string" ? def : def?.src;
			if (!src) continue;
			const url = this.resolveSrc(src);
			jobs.push(this.decodeUrl(url, this.stemCache).then(b => {
				if (b) buffers[k] = b;
			}));
		}
		await Promise.all(jobs);
		if (token !== this.trackToken) return;
		if (!this.ctx) return;
		const haveAny = STEMS.some(k => !!buffers[k]);
		if (!haveAny){
			this.startSynth(track, token);
			return;
		}
		try{
			// A synth fallback might already be playing for this track if decoding was slow.
			if (this.current){
				const old = this.current;
				this.current = null;
				if (old.synth){ old.synth.fadeOut(1.0); old.synth.stop(); }
				else if (old.buf) old.buf.fadeOut(1.0);
			}
			const bt = new BufferTrack(this.ctx, this.musicGain, buffers);
			bt.fadeIn(1.5);
			this.current = {track, buf: bt};
			this.applyMix();
		} catch {
			this.startSynth(track, token);
		}
	}

	private startSynth(track: TrackName, token: number): void{
		if (token !== this.trackToken || !this.ctx || !this.unlocked) return;
		if (this.current && this.current.track === track) return;
		if (this.current){
			const old = this.current;
			this.current = null;
			if (old.synth){ old.synth.fadeOut(1.0); old.synth.stop(); }
			else if (old.buf) old.buf.fadeOut(1.0);
		}
		try{
			const st = new SynthTrack(this.ctx, this.musicGain, track);
			st.fadeIn(1.5);
			this.current = {track, synth: st};
			this.applyMix();
		} catch {
			/* audio is a nicety; never let it break the game */
		}
	}

	// -----------------------------------------------------------------------
	// SFX
	// -----------------------------------------------------------------------

	private noise(): AudioBuffer | null{
		if (this.noiseBuf || !this.ctx) return this.noiseBuf;
		const len = Math.floor(this.ctx.sampleRate * 0.5);
		const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
		const d = buf.getChannelData(0);
		for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
		this.noiseBuf = buf;
		return buf;
	}

	private shouldPlay(key: string, cooldown: number): boolean{
		const now = performance.now();
		if (now - (this.lastPlayed[key] ?? -1e9) < cooldown) return false;
		this.lastPlayed[key] = now;
		return true;
	}

	private tone(freq: number, at: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode, slide?: number): void{
		const ctx = this.ctx!;
		const osc = ctx.createOscillator();
		const g = ctx.createGain();
		osc.type = type;
		osc.frequency.setValueAtTime(freq, at);
		if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), at + dur * 0.9);
		g.gain.setValueAtTime(0.0001, at);
		g.gain.linearRampToValueAtTime(vol, at + 0.012);
		g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
		osc.connect(g);
		g.connect(dest);
		osc.start(at);
		osc.stop(at + dur + 0.04);
	}

	private playSpec(spec: SfxSpec, startAt?: number): void{
		if (!this.ctx || !this.unlocked) return;
		const t0 = startAt ?? this.ctx.currentTime + 0.01;
		let t = t0;
		for (const n of spec.notes){
			this.tone(n, t, spec.noteDur, spec.type, spec.gain, this.sfxGain, spec.slide);
			t += spec.noteDur * 0.55 + spec.gap;
		}
	}

	/** Procedural sound effects. Never throws. */
	sfx(kind: "collect" | "reaction" | "weave" | "node" | "restored" | "ui" | "gopher" | "aurora" | "prism" | "egg" | "hint" | "deny" | "finish", detail?: string): void{
		if (!this.ctx || !this.unlocked || this.hidden) return;
		try{
			let key: string = kind;
			let spec: SfxSpec | undefined;
			let cooldown = 50;
			if (kind === "collect"){
				key = "collect";
				spec = SFX[`collect_${detail ?? "Pyra"}`] ?? SFX.collect_Pyra;
				cooldown = SFX_COOLDOWN.collect;
			} else if (kind === "reaction"){
				key = `reaction_${detail ?? ""}`;
				spec = SFX[`reaction_${detail ?? ""}`];
				cooldown = SFX_COOLDOWN.reaction;
			} else {
				spec = SFX[kind];
				cooldown = SFX_COOLDOWN[kind] ?? 60;
			}
			if (!spec) return;
			if (!this.shouldPlay(key, cooldown)) return;
			this.playSpec(spec);
			if (kind === "restored" || kind === "aurora"){
				// gentle bass swell under the big cues
				const now = this.ctx.currentTime;
				this.tone(130.8, now + 0.02, 1.8, "sine", 0.16, this.sfxGain);
				this.tone(196, now + 0.15, 1.6, "triangle", 0.1, this.sfxGain);
				const nb = this.noise();
				if (nb && kind === "restored"){
					const src = this.ctx.createBufferSource();
					const f = this.ctx.createBiquadFilter();
					const g = this.ctx.createGain();
					src.buffer = nb;
					f.type = "bandpass";
					f.frequency.setValueAtTime(600, now);
					f.frequency.exponentialRampToValueAtTime(5200, now + 1.4);
					f.Q.value = 0.7;
					g.gain.setValueAtTime(0.0001, now);
					g.gain.linearRampToValueAtTime(0.09, now + 0.5);
					g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
					src.connect(f);
					f.connect(g);
					g.connect(this.sfxGain);
					src.start(now);
					src.stop(now + 2);
				}
			}
			if (kind === "collect"){
				// every fourth pickup adds a tiny sparkle to build a melody while flying
				if ((this.phrase++ % 4) === 3){
					const penta = [523, 587, 659, 784, 880, 1047, 1175, 1319];
					this.tone(penta[this.phrase % penta.length], this.ctx.currentTime + 0.08, 0.16, "sine", 0.07, this.sfxGain);
				}
			}
		} catch {
			/* ignore audio errors */
		}
	}

	/** Plays a manifest cue if available, otherwise falls back to the closest procedural cue. */
	playCue(name: "first_spark" | "gopher" | "aurora" | "restore" | string): void{
		if (!this.ctx || !this.unlocked || this.hidden) return;
		const cue = this.manifest?.cues?.[name];
		const src = typeof cue === "string" ? cue : cue?.src;
		if (src){
			const url = this.resolveSrc(src);
			const cached = this.cueBuffers.get(url);
			if (cached){
				try{
					const node = this.ctx.createBufferSource();
					node.buffer = cached;
					node.connect(this.sfxGain);
					node.start();
					return;
				} catch { /* fall through */ }
			}
			void this.decodeUrl(url, this.cueBuffers).then(buf => {
				if (buf && this.ctx && !this.hidden){
					try{
						const node = this.ctx.createBufferSource();
						node.buffer = buf;
						node.connect(this.sfxGain);
						node.start();
					} catch { /* ignore */ }
				}
			});
			return;
		}
		const fallback: Record<string, () => void> = {
			first_spark: () => this.sfx("egg"),
			gopher: () => this.sfx("gopher"),
			aurora: () => this.sfx("aurora"),
			restore: () => this.sfx("restored")
		};
		fallback[name]?.();
	}

	debugState(): {track: string | null; mode: string; manifest: boolean}{
		return {track: this.current?.track ?? null, mode: this.current?.buf ? "buffers" : this.current?.synth ? "synth" : "none", manifest: !!this.manifest};
	}
}
