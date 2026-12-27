import type {PolySynth as PolySynthType, FMSynth as FMSynthType, Loop as LoopType} from "tone";
import type {Midi as MidiType} from "@tonejs/midi";

// The original Hackathon Game soundtrack returns: public/hackathon_game.mid is embedded as a
// data URI in ./midi.ts and played with the same Tone.js FMSynth arrangement as the first game.
// Tone and the MIDI parser are only loaded on the first user gesture so autoplay policies allow
// audio to start and the initial page load stays light.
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
	private loop: LoopType | null = null;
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

	async start(): Promise<void>{
		if (this.started || this.starting) return;
		this.starting = true;
		try{
			if (!this.midiData){
				const [{MIDI_DATA_URI}, {Midi}] = await Promise.all([import("./midi"), import("@tonejs/midi")]);
				this.midiData = decodeMidi(MIDI_DATA_URI, Midi);
			}
			const tone = await import("tone");
			this.tone = tone;
			if (!this.synth) this.initSynth(tone);
			await tone.start();
			const transport = tone.getTransport();
			if (transport.state !== "started") transport.start();
			if (this.midiData.header.tempos.length){
				const bpm = this.midiData.header.tempos[0].bpm;
				this.synth!.context.transport.bpm.value = bpm;
			}
			this.loop?.stop();
			this.loop?.dispose();
			const startTime = tone.now() + 0.1;
			this.loop = new tone.Loop((time) => {
				this.midiData!.tracks.forEach(track => {
					track.notes.forEach(n => {
						this.synth!.triggerAttackRelease(n.name, n.duration, time + n.time, n.velocity * 0.75);
					});
				});
			}, this.midiData.duration);
			this.loop.start(startTime);
			this.started = true;
			this.applyGain();
		} catch (err){
			console.error("Music failed to start:", err);
		} finally{
			this.starting = false;
		}
	}
}
