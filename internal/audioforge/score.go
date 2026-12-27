package audioforge

import (
	"hash/fnv"
	"math"
	"math/rand/v2"
)

// Ctx is the shared render context for a track or cue.
type Ctx struct {
	BPM        float64
	Beats      float64
	SecPerBeat float64
	Loop       int // loop length in frames
	Tail       int // extra tail frames rendered and folded into the loop start
	Total      int // Loop + Tail
	RNG        *rand.Rand
}

// At converts a beat position to a sample offset.
func (c *Ctx) At(beat float64) int {
	return int(math.Round(beat * c.SecPerBeat * SampleRate))
}

// Sec converts a beat duration to seconds.
func (c *Ctx) Sec(beats float64) float64 {
	return beats * c.SecPerBeat
}

// Note is one score event.
type Note struct {
	Beat, Dur float64
	Key       int
	Vel       float64
	Inst      string
	Pan       float64
	Opt       float64
}

// Score is a flat list of note events on the beat grid.
type Score []Note

// Add appends a note. vel <= 0 defaults to 0.7.
func (s *Score) Add(beat, dur float64, key int, vel float64, inst string, pan, opt float64) {
	if vel <= 0 {
		vel = 0.7
	}
	*s = append(*s, Note{Beat: beat, Dur: dur, Key: key, Vel: vel, Inst: inst, Pan: pan, Opt: opt})
}

// AddDrum appends an unpitched note (drums, pops, textures).
func (s *Score) AddDrum(beat float64, vel float64, inst string, pan, opt float64) {
	s.Add(beat, 0, 0, vel, inst, pan, opt)
}

// Chord adds every key at the same beat/velocity.
func (s *Score) Chord(beat, dur float64, keys []int, vel float64, inst string, pan, opt float64) {
	for _, k := range keys {
		s.Add(beat, dur, k, vel, inst, pan, opt)
	}
}

// M is a melody step: MIDI pitch (0 = rest), duration in beats, velocity
// scale (0 = 1).
type M struct {
	P int
	D float64
	V float64
}

// Mel plays a monophonic pattern starting at beat with base velocity vel and
// returns the beat position after the last note.
func (s *Score) Mel(beat float64, pat []M, inst string, vel, pan, opt float64) float64 {
	for _, m := range pat {
		v := vel
		if m.V > 0 {
			v = vel * m.V
		}
		if m.P > 0 {
			s.Add(beat, m.D, m.P, v, inst, pan, opt)
		}
		beat += m.D
	}
	return beat
}

// Render synthesizes all notes into b using ctx for timing and randomness.
func (s Score) Render(b *Buf, c *Ctx) {
	for _, n := range s {
		renderNote(b, c.At(n.Beat), n.Inst, midiHz(n.Key), c.Sec(n.Dur), n.Vel, n.Pan, n.Opt, c.RNG)
	}
}

// Arp plays keys cyclically from start to end in steps of step beats. Every
// accent-th note (0 disables) is accented and panned alternately.
func Arp(sc *Score, start, end, step float64, keys []int, vel float64, inst string, pan, opt float64, accent int) {
	for i, b := 0, start; b < end-1e-9; i, b = i+1, b+step {
		v := vel
		p := pan
		if accent > 0 && i%accent == 0 {
			v *= 1.18
			p += 0.12
		}
		if accent > 0 && i%accent == accent/2 && accent > 1 {
			v *= 0.9
			p -= 0.12
		}
		sc.Add(b, step, keys[i%len(keys)], v, inst, clamp(p, -0.9, 0.9), opt)
	}
}

// Sprinkle scatters probabilistic notes from keys on a grid (deterministic
// for a given rng state).
func Sprinkle(sc *Score, rng *rand.Rand, startBeat, endBeat, step float64, keys []int, prob float64, inst string, velLo, velHi, panSpread, optLo, optHi float64) {
	for b := startBeat; b < endBeat-1e-9; b += step {
		if rng.Float64() >= prob {
			continue
		}
		k := keys[rng.IntN(len(keys))]
		v := velLo + rng.Float64()*(velHi-velLo)
		pan := (rng.Float64()*2 - 1) * panSpread
		opt := optLo + rng.Float64()*(optHi-optLo)
		sc.Add(b, step, k, v, inst, pan, opt)
	}
}

// N parses a note name like "C4", "F#5", "Bb2" into a MIDI key number.
func N(name string) int {
	if len(name) == 0 {
		return 60
	}
	var pc int
	switch name[0] {
	case 'C':
		pc = 0
	case 'D':
		pc = 2
	case 'E':
		pc = 4
	case 'F':
		pc = 5
	case 'G':
		pc = 7
	case 'A':
		pc = 9
	case 'B':
		pc = 11
	default:
		return 60
	}
	i := 1
	for i < len(name) {
		if name[i] == '#' {
			pc++
			i++
		} else if name[i] == 'b' {
			pc--
			i++
		} else {
			break
		}
	}
	oct := 4
	if i < len(name) && name[i] >= '0' && name[i] <= '9' {
		oct = int(name[i] - '0')
	}
	return 12*(oct+1) + pc
}

// P parses a list of note names into MIDI keys.
func P(names ...string) []int {
	out := make([]int, len(names))
	for i, n := range names {
		out[i] = N(n)
	}
	return out
}

func newRNG(parts ...string) *rand.Rand {
	h := fnv.New64a()
	for _, p := range parts {
		h.Write([]byte(p))
		h.Write([]byte{0})
	}
	s := h.Sum64()
	return rand.New(rand.NewPCG(s, s^0x9e3779b97f4a7c15))
}
