package audioforge

import "math/rand/v2"

// renderNote dispatches a single score note to its instrument. f is the note
// frequency in Hz, dur the gate length in seconds, vel 0..1, pan -1..1 and opt
// an instrument-specific option (decay scale, FM ratio, drum pitch, ...).
func renderNote(dst *Buf, start int, inst string, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	if vel <= 0 {
		return
	}
	switch inst {
	case "piano":
		voicePiano(dst, start, f, dur, vel, pan, opt, rng)
	case "bell":
		voiceBell(dst, start, f, dur, vel, pan, opt, rng)
	case "glass":
		voiceGlass(dst, start, f, dur, vel, pan, opt, rng)
	case "marimba":
		voiceMarimba(dst, start, f, dur, vel, pan, opt, rng)
	case "pluck":
		voicePluck(dst, start, f, dur, vel, pan, opt, rng)
	case "fmbell":
		ratio := 3.5
		if opt > 0 {
			ratio = opt
		}
		voiceFM(dst, start, f, dur, vel, pan, ratio, 1.3, 0.003, 2.3, 0.26, rng)
	case "fmpluck":
		ratio := 2.0
		if opt > 0 {
			ratio = opt
		}
		voiceFM(dst, start, f, dur, vel, pan, ratio, 0.42, 0.002, 2.0, 0.065, rng)
	case "fmlead":
		ratio := 1.0
		if opt > 0 {
			ratio = opt
		}
		voiceFMLead(dst, start, f, dur, vel, pan, ratio, 0.025, 0.52, 0.28, rng)
	case "flute":
		voiceFlute(dst, start, f, dur, vel, pan, opt, rng)
	case "bass":
		voiceBass(dst, start, f, dur, vel, pan, opt, rng)
	case "pad":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensPad, rng)
	case "padair":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensPadAir, rng)
	case "strings":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensStrings, rng)
	case "lowstrings":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensLowStrings, rng)
	case "strings_hi":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensHighStrings, rng)
	case "choir":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensChoirAh, rng)
	case "choiroo":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensChoirOo, rng)
	case "choiroh":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensChoirOh, rng)
	case "brass":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensBrass, rng)
	case "brass_hi":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensBrassBright, rng)
	case "horn":
		voiceEnsemble(dst, start, f, dur, vel, pan, ensHorn, rng)
	case "taiko":
		voiceMembrane(dst, start, vel, pan, opt, drumTaiko, rng)
	case "taikodeep":
		voiceMembrane(dst, start, vel, pan, opt, drumTaikoDeep, rng)
	case "frame":
		voiceMembrane(dst, start, vel, pan, opt, drumFrame, rng)
	case "kick":
		voiceMembrane(dst, start, vel, pan, opt, drumKick, rng)
	case "shaker":
		voiceShaker(dst, start, vel, pan, 0.045, rng)
	case "hat":
		voiceShaker(dst, start, vel*0.75, pan, 0.025, rng)
	case "wood":
		voiceWood(dst, start, vel, pan, opt, rng)
	case "thunder":
		voiceThunder(dst, start, vel, pan, opt, rng)
	case "crackle":
		voiceCrackle(dst, start, vel, pan, opt, rng)
	case "swell":
		voiceSwell(dst, start, dur, vel, pan, opt, rng)
	default:
		voiceBell(dst, start, f, dur, vel, pan, 0, rng)
	}
}
