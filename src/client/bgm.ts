import type {PolySynth as PolySynthType, FMSynth as FMSynthType} from "tone";
import type {Midi as MidiType} from "@tonejs/midi";

// The original Hackathon Game soundtrack: public/hackathon_game.mid, embedded as a data URI in
// ./midi.ts and played with the original Tone.js FMSynth arrangement and 3/4 transport.
// Modules are prepared on page load; start() calls Tone.start() synchronously from the user
// gesture whenever preparation has finished so mobile browsers unlock audio reliably.
function decodeMidi(dataUri: string, MidiParser: typeof import("@tonejs/midi").Midi): MidiType{
	const base64 = dataUri.slice(dataUri.indexOf(",") + 1);
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return new MidiParser(bytes);
}

export class MidiBgm{
	private tone: typeof import("tone") | null = null;
	private synth: PolySynthType<FMSynthType> | null = null;
	private midiData: MidiType | null = null;
	private prepared = false;
	private preparing: Promise<void> | null = null;
	private started = false;
	private starting = false;
	private gain = 1;

	/** 0..1 linear music bus level (master * music * duck). */
	setGain(gain: number): void{
		this.gain = Math.max(0, Math.min(1, gain));
		this.applyGain();
	}

	get isStarted(): boolean{
		return this.started;
	}

	get isPrepared(): boolean{
		return this.prepared;
	}

	/** Loads Tone.js, the MIDI parser and the embedded tune before any user gesture is needed. */
	prepare(): Promise<void>{
		if (this.prepared) return Promise.resolve();
		if (this.preparing) return this.preparing;
		this.preparing = (async () => {
			try{
				const [{MIDI_DATA_URI}, {Midi}, tone] = await Promise.all([
					import("./midi"), import("@tonejs/midi"), import("tone")
				]);
				this.midiData = decodeMidi(MIDI_DATA_URI, Midi);
				this.tone = tone;
				if (!this.synth) this.initSynth(tone);
				this.prepared = true;
			} catch (err){
				console.error("Music failed to prepare:", err);
				this.preparing = null;
				throw err;
			}
		})();
		return this.preparing;
	}

	private applyGain(): void{
		if (!this.tone) return;
		try{
			// The original FMSynth played at Tone's default 0 dB destination; keep that loudness at
			// the default volume sliders (0.8 master * 0.65 music = 0.52) and scale with the sliders.
			const linear = Math.max(0.0001, Math.min(1, this.gain * 2.2));
			const db = 20 * Math.log10(linear);
			this.tone.getDestination().volume.rampTo(db, 0.08);
		} catch{ /* volume is cosmetic */ }
	}

	private initSynth(tone: typeof import("tone")): void{
		// Identical voicing to the original game's background music.
		this.synth = new tone.PolySynth(tone.FMSynth, {
			harmonicity: 3,
			modulationIndex: 10,
			oscillator: {type: "sine" as const},
			envelope: {attack: 0.002, decay: 1.2, sustain: 0.3, release: 1.5},
			modulation: {type: "triangle" as const},
			modulationEnvelope: {attack: 0.002, decay: 0.5, sustain: 0, release: 0.5}
		}).toDestination();
	}

	private play(time: number): void{
		const midi = this.midiData;
		const synth = this.synth;
		if (!midi || !synth) return;
		midi.tracks.forEach(track => {
			track.notes.forEach(n => {
				synth.triggerAttackRelease(n.name, n.duration, time + n.time, n.velocity * 0.75);
			});
		});
	}

	async start(): Promise<void>{
		if (this.started || this.starting) return;
		this.starting = true;
		try{
			if (!this.prepared) await this.prepare();
			const tone = this.tone;
			const midi = this.midiData;
			if (!tone || !midi || !this.synth) return;
			// Tone.start() is called before any await once prepared, preserving the gesture.
			const resumed = tone.start();
			await resumed;
			if (tone.getContext().state !== "running" || this.started) return;
			const transport = tone.getTransport();
			transport.stop();
			transport.cancel(0);
			if (midi.header.tempos.length) transport.bpm.value = midi.header.tempos[0].bpm;
			// The original bgm.min.js pinned the transport to 3/4 and started the first pass
			// immediately, repeating once per MIDI duration.
			transport.timeSignature = [3, 4];
			const duration = midi.duration;
			if (!(duration > 0)) return;
			const startTime = tone.now() + 0.1;
			this.play(startTime);
			transport.scheduleRepeat(time => this.play(time), duration, duration);
			transport.start(startTime);
			this.started = true;
			this.applyGain();
		} catch (err){
			console.error("Music failed to start:", err);
		} finally{
			this.starting = false;
		}
	}

	/** Retries resuming the Tone context on later gestures or visibility changes. */
	async resume(): Promise<void>{
		if (!this.prepared || !this.tone){
			await this.start();
			return;
		}
		if (!this.started){
			await this.start();
			return;
		}
		try{
			await this.tone.start();
		} catch{ /* next gesture retries */ }
	}
}
