package audioforge

import (
	"math"
	"math/rand/v2"
)

// CueSpec describes a one-shot cue. Beats equal seconds inside a cue.
type CueSpec struct {
	Name     string
	Seconds  float64
	Build    func(b *Buf, c *Ctx, rng *rand.Rand)
	RevSend  float64
	RevRoom  float64
	RevDamp  float64
	DelaySec float64
	DelayFb  float64
	DelayMix float64
}

var CueSpecs = []CueSpec{
	{Name: "first_spark", Seconds: 4.0, Build: cueFirstSpark, RevSend: 0.75, RevRoom: 0.88, RevDamp: 0.24, DelaySec: 0.28, DelayFb: 0.35, DelayMix: 0.24},
	{Name: "gopher", Seconds: 3.0, Build: cueGopher, RevSend: 0.36, RevRoom: 0.8, RevDamp: 0.35, DelaySec: 0.19, DelayFb: 0.3, DelayMix: 0.18},
	{Name: "aurora", Seconds: 5.5, Build: cueAurora, RevSend: 0.85, RevRoom: 0.89, RevDamp: 0.22, DelaySec: 0.375, DelayFb: 0.42, DelayMix: 0.26},
	{Name: "restore", Seconds: 5.5, Build: cueRestore, RevSend: 0.68, RevRoom: 0.88, RevDamp: 0.28, DelaySec: 0.375, DelayFb: 0.32, DelayMix: 0.2},
}

func lookupCue(name string) (CueSpec, bool) {
	for _, c := range CueSpecs {
		if c.Name == name {
			return c, true
		}
	}
	return CueSpec{}, false
}

// cueFirstSpark: a rising glass-and-bell spark arpeggio over a soft swell.
func cueFirstSpark(b *Buf, c *Ctx, rng *rand.Rand) {
	var sc Score
	sc.Chord(0.0, 2.6, P("D3", "A3", "D4", "F#4"), 0.44, "pad", 0, 0)
	sc.Chord(0.3, 2.4, P("D4", "A4", "F#5"), 0.34, "choir", 0, 0)
	sc.Add(0.0, 2.2, N("D2"), 0.5, "bass", 0, 0)
	// rising spark arpeggio
	rise := P("D5", "A5", "D6", "F#6", "A6", "D7")
	for i, k := range rise {
		sc.Add(0.02+float64(i)*0.11, 0.3, k, 0.56+0.05*float64(i), "glass", -0.3+0.12*float64(i), 0.8)
		sc.Add(0.02+float64(i)*0.11, 0.3, k, 0.4+0.04*float64(i), "bell", 0.3-0.1*float64(i), 0.9)
	}
	sc.Add(0.78, 1.6, N("F#6"), 0.5, "bell", -0.15, 1.3)
	sc.Add(0.92, 1.6, N("A6"), 0.42, "bell", 0.2, 1.3)
	sc.Add(1.02, 1.6, N("D7"), 0.36, "bell", 0.0, 1.2)
	sparkles := P("D6", "E6", "F#6", "A6", "B6", "D7")
	Sprinkle(&sc, rng, 0.9, 2.9, 0.125, sparkles, 0.3, "bell", 0.14, 0.26, 0.7, 0.5, 0.9)
	sc.Render(b, c)
	voiceSwell(b, c.At(0.05), 1.3, 0.32, 0.0, 1.1, rng)
}

// cueGopher: a bouncy, playful marimba-and-bell riff with wood ticks.
func cueGopher(b *Buf, c *Ctx, rng *rand.Rand) {
	var sc Score
	type step struct {
		t, v float64
		k    int
	}
	riff := []step{
		{0.00, 0.74, N("C5")}, {0.13, 0.64, N("E5")}, {0.26, 0.7, N("G5")}, {0.39, 0.74, N("C6")},
		{0.62, 0.62, N("A5")}, {0.75, 0.56, N("F5")}, {0.88, 0.62, N("G5")}, {1.02, 0.74, N("C6")},
		{1.30, 0.6, N("E5")}, {1.43, 0.62, N("G5")}, {1.56, 0.66, N("A5")}, {1.70, 0.62, N("G5")}, {1.84, 0.58, N("E5")},
		{2.02, 0.74, N("C6")}, {2.22, 0.7, N("G5")}, {2.34, 0.76, N("C6")},
	}
	for _, n := range riff {
		sc.Add(n.t, 0.3, n.k, n.v, "marimba", -0.12, 0.85)
		sc.Add(n.t, 0.3, n.k, n.v*0.55, "bell", 0.18, 0.5)
	}
	// bouncy bass plucks
	for i, k := range P("C3", "G3", "C3", "G3", "A2", "E3", "F2", "G2") {
		sc.Add(float64(i)*0.25, 0.22, k, 0.5, "fmpluck", 0.05, 1.0)
	}
	// wood ticks and soft kicks
	for _, t := range []float64{0.0, 0.5, 1.0, 1.62, 2.0} {
		sc.AddDrum(t, 0.34, "wood", 0.35, 1.25)
		sc.AddDrum(t, 0.3, "kick", 0, 1.1)
	}
	sc.AddDrum(0.25, 0.16, "shaker", -0.3, 0.03)
	sc.AddDrum(0.75, 0.16, "shaker", 0.3, 0.03)
	sc.AddDrum(1.25, 0.16, "shaker", -0.3, 0.03)
	sc.AddDrum(1.75, 0.16, "shaker", 0.3, 0.03)
	// cute squeak at the end
	sc.Add(2.08, 0.12, N("G6"), 0.3, "glass", 0.3, 0.32)
	sc.Add(2.20, 0.12, N("C7"), 0.26, "glass", -0.25, 0.3)
	sc.Render(b, c)
}

// cueAurora: a shimmering Lydian swell with glass bells cascading upward.
func cueAurora(b *Buf, c *Ctx, rng *rand.Rand) {
	var sc Score
	sc.Chord(0.1, 4.4, P("D3", "A3", "E4", "F#4"), 0.5, "padair", 0, 0)
	sc.Chord(0.3, 4.2, P("D4", "A4", "E5", "F#5"), 0.42, "choir", 0, 0)
	sc.Chord(0.5, 4.0, P("A4", "D5", "E5", "F#5", "A5"), 0.42, "strings_hi", 0, 0)
	sc.Chord(0.3, 4.0, P("D3", "A3", "D4"), 0.42, "strings", 0, 0)
	sc.Add(0.2, 4.0, N("D2"), 0.5, "bass", 0, 0)
	// rising opener in D Lydian
	rise := P("D5", "E5", "F#5", "G#5", "A5", "B5", "C#6", "D6")
	for i, k := range rise {
		sc.Add(0.12+float64(i)*0.085, 0.3, k, 0.4+0.03*float64(i), "glass", -0.5+0.14*float64(i), 0.85)
	}
	// cascading high glass bells
	lydian := P("D6", "E6", "F#6", "G#6", "A6", "B6", "C#7", "D7")
	Sprinkle(&sc, rng, 0.85, 4.3, 0.125, lydian, 0.26, "bell", 0.16, 0.32, 0.8, 0.7, 1.3)
	Sprinkle(&sc, rng, 0.9, 4.2, 0.25, P("A5", "B5", "D6", "E6", "F#6", "G#6"), 0.28, "glass", 0.16, 0.28, 0.75, 0.6, 1.0)
	sc.Add(2.2, 2.2, N("F#6"), 0.42, "bell", -0.2, 1.5)
	sc.Add(2.6, 2.0, N("A6"), 0.36, "bell", 0.25, 1.5)
	sc.Add(3.0, 1.8, N("D7"), 0.32, "bell", 0.0, 1.4)
	sc.Render(b, c)
	voiceSwell(b, c.At(0.1), 2.2, 0.4, 0.0, 1.2, rng)
}

// cueRestore: a triumphant D major fanfare with drums, choir and bells.
func cueRestore(b *Buf, c *Ctx, rng *rand.Rand) {
	var sc Score
	sc.AddDrum(0.0, 0.85, "taikodeep", 0, 0.9)
	// fanfare melody
	fan := []M{
		{N("D4"), 0.25, 0}, {N("A4"), 0.25, 0}, {N("D5"), 0.3, 0}, {N("F#5"), 1.1, 0},
		{N("A5"), 0.45, 0}, {N("F#5"), 0.25, 0},
	}
	fanEnd := sc.Mel(0.05, fan, "brass_hi", 0.6, -0.05, 0)
	sc.Mel(0.05, fan, "horn", 0.5, 0.1, 0)
	sc.Chord(0.05, 2.2, P("D3", "A3", "D4", "F#4"), 0.36, "strings", 0, 0)
	// final chord
	sc.AddDrum(fanEnd, 0.9, "taikodeep", 0, 0.86)
	hold := 5.2 - fanEnd
	sc.Chord(fanEnd, hold, P("D4", "A4", "D5", "F#5", "A5"), 0.5, "choir", 0, 0)
	sc.Chord(fanEnd, hold, P("D3", "A3", "D4", "F#4", "A4"), 0.48, "strings", 0, 0)
	sc.Chord(fanEnd, hold*0.9, P("D3", "A3", "D4", "F#4", "A4", "D5"), 0.5, "brass_hi", 0, 0)
	sc.Add(fanEnd, hold*0.85, N("D2"), 0.64, "bass", 0, 0)
	sc.Add(fanEnd, hold, N("D5"), 0.5, "fmbell", 0, 2.0)
	// bell cascade on the final chord
	rise := P("D5", "A5", "D6", "F#6", "A6", "D7")
	for i, k := range rise {
		sc.Add(fanEnd+0.02+float64(i)*0.1, 0.3, k, 0.5+0.04*float64(i), "bell", -0.3+0.12*float64(i), 1.1)
	}
	Sprinkle(&sc, rng, fanEnd+0.7, 4.6, 0.125, P("D6", "E6", "F#6", "A6", "B6", "D7"), 0.28, "bell", 0.15, 0.28, 0.7, 0.6, 1.0)
	sc.Render(b, c)
	voiceSwell(b, c.At(fanEnd-0.5), 0.9, 0.55, 0.0, 1.0, rng)
	voiceSwell(b, c.At(0.0), 1.4, 0.36, 0.0, 1.1, rng)
}

// RenderCue renders one cue to a normalized stereo buffer and returns its spec.
func RenderCue(name string) (*Buf, CueSpec, error) {
	spec, ok := lookupCue(name)
	if !ok {
		return nil, CueSpec{}, &unknownCueError{name}
	}
	return renderCueSpec(spec, newRNG("cue", name)), spec, nil
}

type unknownCueError struct{ name string }

func (e *unknownCueError) Error() string { return "audioforge: unknown cue " + e.name }

func renderCueSpec(spec CueSpec, rng *rand.Rand) *Buf {
	n := int(math.Round(spec.Seconds * SampleRate))
	tail := 3 * SampleRate
	c := &Ctx{BPM: 60, Beats: spec.Seconds, SecPerBeat: 1, Loop: n, Tail: tail, Total: n + tail, RNG: rng}
	raw := NewBuf(c.Total)
	spec.Build(raw, c, rng)
	if spec.DelaySec > 0 && spec.DelayMix > 0 {
		addPingPongDelay(raw, int(math.Round(spec.DelaySec*SampleRate)), spec.DelayFb, spec.DelayMix)
	}
	if spec.RevSend > 0 {
		addReverb(raw, spec.RevSend, spec.RevRoom, spec.RevDamp)
	}
	out := NewBuf(n)
	copy(out.L, raw.L[:n])
	copy(out.R, raw.R[:n])
	// fade in and fade out for clean one-shot edges
	fin := SampleRate * 4 / 1000
	for i := 0; i < fin; i++ {
		g := smoothstep(float64(i) / float64(fin))
		out.L[i] *= g
		out.R[i] *= g
	}
	fout := int(0.7 * SampleRate)
	for j := 0; j < fout; j++ {
		i := n - 1 - j
		g := 0.5 * (1 - math.Cos(math.Pi*float64(j)/float64(fout)))
		out.L[i] *= g
		out.R[i] *= g
	}
	if pk := out.Peak(); pk > 0 {
		out.Scale(0.88 / pk)
	}
	return out
}
