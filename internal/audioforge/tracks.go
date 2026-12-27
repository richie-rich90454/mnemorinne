package audioforge

import (
	"math"
)

// StemDef describes how one stem is built and processed.
type StemDef struct {
	Build      func(b *Buf, c *Ctx)
	RevSend    float64
	RevRoom    float64
	RevDamp    float64
	DelayBeats float64
	DelayFb    float64
	DelayMix   float64
	Gain       float64
}

func mkStem(build func(*Buf, *Ctx), rev, gain float64) StemDef {
	return StemDef{Build: build, RevSend: rev, RevRoom: 0.84, RevDamp: 0.32, Gain: gain}
}

func (d StemDef) rev(room, damp float64) StemDef {
	d.RevRoom = room
	d.RevDamp = damp
	return d
}

func (d StemDef) delay(beats, fb, mix float64) StemDef {
	d.DelayBeats = beats
	d.DelayFb = fb
	d.DelayMix = mix
	return d
}

// TrackSpec is the definition of one adaptive-score track.
type TrackSpec struct {
	Name        string
	BPM         int
	BeatsPerBar int
	Bars        int
	Key         string
	NeedsMIDI   bool
	Build       func(c *Ctx, midi *SMF) [4]StemDef
}

// TotalBeats is the loop length in beats.
func (t TrackSpec) TotalBeats() float64 {
	return float64(t.BeatsPerBar * t.Bars)
}

// LoopSeconds is the integer loop length in seconds.
func (t TrackSpec) LoopSeconds() int {
	return int(math.Round(t.TotalBeats() * 60 / float64(t.BPM)))
}

// TrackNames lists all tracks in manifest order.
var TrackNames = []string{"title", "hub", "verdant", "emberfall", "tidewreck", "stormpeak", "frostvault", "stonewake", "skyreach", "legacy"}

// CueNames lists all one-shot cues.
var CueNames = []string{"first_spark", "gopher", "aurora", "restore"}

// TrackSpecs is the registry of all tracks.
var TrackSpecs = []TrackSpec{
	{Name: "title", BPM: 80, BeatsPerBar: 4, Bars: 8, Key: "D major", Build: titleStems},
	{Name: "hub", BPM: 72, BeatsPerBar: 3, Bars: 8, Key: "G major", Build: hubStems},
	{Name: "verdant", BPM: 96, BeatsPerBar: 4, Bars: 8, Key: "D Lydian", Build: verdantStems},
	{Name: "emberfall", BPM: 80, BeatsPerBar: 4, Bars: 8, Key: "C Phrygian", Build: emberfallStems},
	{Name: "tidewreck", BPM: 80, BeatsPerBar: 3, Bars: 8, Key: "A minor", Build: tidewreckStems},
	{Name: "stormpeak", BPM: 96, BeatsPerBar: 4, Bars: 8, Key: "D Dorian", Build: stormpeakStems},
	{Name: "frostvault", BPM: 64, BeatsPerBar: 4, Bars: 8, Key: "E minor", Build: frostvaultStems},
	{Name: "stonewake", BPM: 80, BeatsPerBar: 4, Bars: 8, Key: "D minor pentatonic", Build: stonewakeStems},
	{Name: "skyreach", BPM: 80, BeatsPerBar: 4, Bars: 8, Key: "A major", Build: skyreachStems},
	{Name: "legacy", BPM: 96, BeatsPerBar: 6, Bars: 8, Key: "C minor", NeedsMIDI: true, Build: legacyStems},
}

func lookupTrack(name string) (TrackSpec, bool) {
	for _, t := range TrackSpecs {
		if t.Name == name {
			return t, true
		}
	}
	return TrackSpec{}, false
}

// arp8 builds an 8-step arpeggio through a chord voicing.
func arp8(ck []int) []int {
	last := ck[len(ck)-1]
	return []int{ck[1], ck[2], ck[3], last, ck[2] + 12, last, ck[2], ck[1]}
}

// pads plays each bar's chord on a pad-like instrument with bass roots.
func pads(sc *Score, ch [][]int, bass []int, beatsPerBar float64, inst, bassInst string, chordVel, bassVel float64, octaveUp bool) {
	for bar := range ch {
		b0 := float64(bar) * beatsPerBar
		sc.Chord(b0, beatsPerBar+0.15, ch[bar], chordVel, inst, 0, 0)
		if bass[bar] > 0 {
			sc.Add(b0, beatsPerBar-0.1, bass[bar], bassVel, bassInst, 0, 0)
		}
		if octaveUp {
			up := []int{ch[bar][2] + 12, ch[bar][len(ch[bar])-1] + 12}
			sc.Chord(b0, beatsPerBar+0.1, up, chordVel*0.55, inst, 0, 0)
		}
	}
}

// eighthArp plays the 8-step arpeggio pattern through each bar's chord.
func eighthArp(sc *Score, ch [][]int, beatsPerBar float64, inst string, vel, step, opt float64) {
	steps := int(beatsPerBar / step)
	for bar := range ch {
		pat := arp8(ch[bar])
		b0 := float64(bar) * beatsPerBar
		for i := 0; i < steps; i++ {
			v := vel
			switch i {
			case 0:
				v = vel * 1.3
			case 2, 6:
				v = vel * 0.88
			case 4:
				v = vel * 1.15
			}
			pan := 0.3 * math.Sin(float64(i)*1.3+float64(bar)*0.7)
			sc.Add(b0+float64(i)*step, step, pat[i%len(pat)], v, inst, pan, opt)
		}
	}
}

// ---------------------------------------------------------------------------
// title — gentle, wondrous, hopeful. D major, 4/4, 80 BPM, 24 s.
// ---------------------------------------------------------------------------

func titleStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("D3", "A3", "D4", "F#4"),
		P("B2", "F#3", "A3", "D4"),
		P("G2", "D3", "G3", "B3"),
		P("A2", "E3", "A3", "C#4"),
		P("D3", "A3", "D4", "F#4"),
		P("G2", "D3", "G3", "B3"),
		P("E2", "B2", "E3", "G3", "B3"),
		P("A2", "E3", "A3", "C#4"),
	}
	bass := P("D2", "B1", "G1", "A1", "D2", "G1", "E2", "A1")
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		pads(&sc, ch, bass, 4, "pad", "bass", 0.6, 0.62, true)
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.05, 300, 1400, []float64{1, 2, 3}, 0.45)
	}, 0.32, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		eighthArp(&sc, ch, 4, "piano", 0.44, 0.5, 0)
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.AddDrum(b0, 0.4, "kick", 0, 0.95)
			sc.AddDrum(b0+2.5, 0.26, "kick", 0, 1.0)
			for _, off := range []float64{0.5, 1.5, 2.5, 3.5} {
				sc.AddDrum(b0+off, 0.17, "shaker", 0.25, 0)
			}
		}
		sc.Render(b, c)
	}, 0.22, 0.92).delay(0.75, 0.3, 0.16)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		mel := []M{
			{N("A5"), 1, 0}, {N("B5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("F#5"), 2, 0},
			{N("E5"), 1, 0}, {N("F#5"), 0.5, 0}, {N("E5"), 0.5, 0}, {N("D5"), 2, 0},
			{N("B4"), 1, 0}, {N("D5"), 1, 0}, {N("G5"), 1.5, 0}, {N("F#5"), 0.5, 0},
			{N("E5"), 3, 0}, {0, 1, 0},
			{N("A5"), 1, 0}, {N("B5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("F#5"), 1, 0}, {N("A5"), 1, 0},
			{N("G5"), 1, 0}, {N("F#5"), 0.5, 0}, {N("E5"), 0.5, 0}, {N("D5"), 1.5, 0}, {N("B4"), 0.5, 0},
			{N("E5"), 1, 0}, {N("G5"), 1, 0}, {N("F#5"), 1.5, 0}, {N("E5"), 0.5, 0},
			{N("E5"), 1, 0}, {N("F#5"), 0.5, 0}, {N("E5"), 0.5, 0}, {N("C#5"), 1.5, 0}, {N("A4"), 0.5, 0},
		}
		sc.Mel(0, mel, "bell", 0.6, -0.08, 1.35)
		sc.Mel(0, mel, "piano", 0.3, 0.1, 1.0)
		// resonate the phrase endings in the piano lower octave
		sc.Add(11, 2, N("F#4"), 0.3, "piano", -0.2, 1.4)
		sc.Add(27, 2, N("G4"), 0.3, "piano", 0.2, 1.4)
		sc.Render(b, c)
	}, 0.52, 1.0).delay(0.75, 0.34, 0.22)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			sc.Chord(b0, 4.1, []int{ck[1] + 12, ck[2] + 12, ck[3] + 12}, 0.5, "strings", 0, 0)
			if bar >= 4 {
				sc.Add(b0, 4.05, ck[3]+24, 0.36, "strings_hi", 0, 0)
			}
			if bar >= 4 {
				sc.Chord(b0, 4.1, []int{ck[0] + 24, ck[1] + 24, ck[2] + 24}, 0.4, "choir", 0, 0)
			} else if bar >= 2 {
				sc.Chord(b0, 4.1, []int{ck[0] + 24, ck[1] + 24, ck[2] + 24}, 0.3, "choiroo", 0, 0)
			}
		}
		sparkles := P("D6", "E6", "F#6", "A6", "B6", "D7")
		Sprinkle(&sc, rng, 8, 31.5, 0.5, sparkles, 0.24, "bell", 0.16, 0.3, 0.65, 0.7, 1.0)
		// rising bell arpeggio into the loop point
		Arp(&sc, 29, 32, 0.25, P("A5", "C#6", "E6", "A6"), 0.34, "bell", 0.2, 0.9, 4)
		sc.Render(b, c)
	}, 0.68, 1.05).rev(0.86, 0.28)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// hub — warm, home-like waltz. G major, 3/4, 72 BPM, 20 s.
// ---------------------------------------------------------------------------

func hubStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("G2", "D3", "G3", "B3"),
		P("E2", "B2", "E3", "G3"),
		P("C3", "G3", "C4", "E4"),
		P("D3", "A3", "D4", "F#4"),
		P("E2", "B2", "E3", "G3"),
		P("C3", "G3", "C4", "E4"),
		P("A2", "E3", "A3", "C4"),
		P("D3", "A3", "D4", "F#4", "A4"),
	}
	bass := P("G2", "E2", "C2", "D2", "E2", "C2", "A1", "D2")
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		pads(&sc, ch, bass, 3, "pad", "bass", 0.6, 0.64, true)
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.04, 260, 1200, []float64{1, 2}, 0.4)
	}, 0.32, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 3)
			pat := []int{ck[0], ck[1], ck[2], ck[3], ck[2], ck[1]}
			for i, k := range pat {
				v := 0.42
				if i == 0 {
					v = 0.6
				} else if i == 3 {
					v = 0.5
				} else if i == 2 || i == 4 {
					v = 0.36
				}
				sc.Add(b0+float64(i)*0.5, 0.9, k, v, "pluck", 0.25*math.Sin(float64(i+bar*3)*0.9), 0)
			}
			sc.AddDrum(b0, 0.34, "kick", 0, 0.92)
			sc.AddDrum(b0+1.5, 0.14, "shaker", 0.3, 0)
			sc.AddDrum(b0+2.5, 0.14, "shaker", -0.3, 0)
		}
		sc.Render(b, c)
	}, 0.24, 0.95).delay(0.75, 0.3, 0.15)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		mel := []M{
			{N("D5"), 1, 0}, {N("G5"), 1, 0}, {N("B5"), 1, 0},
			{N("A5"), 1.5, 0}, {N("G5"), 0.5, 0}, {N("E5"), 1, 0},
			{N("E5"), 1, 0}, {N("G5"), 1, 0}, {N("C6"), 1, 0},
			{N("B5"), 1.5, 0}, {N("A5"), 0.5, 0}, {N("F#5"), 1, 0},
			{N("G5"), 1, 0}, {N("B5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("G5"), 1, 0},
			{N("E5"), 0.5, 0}, {N("G5"), 0.5, 0}, {N("C6"), 1, 0}, {N("B5"), 0.5, 0}, {N("A5"), 0.5, 0},
			{N("A5"), 1, 0}, {N("C6"), 0.5, 0}, {N("B5"), 0.5, 0}, {N("A5"), 1, 0},
			{N("A5"), 1, 0}, {N("F#5"), 1, 0}, {N("D5"), 1, 0},
		}
		sc.Mel(0, mel, "bell", 0.58, 0.06, 1.35)
		sc.Mel(0, mel, "piano", 0.3, -0.08, 1.0)
		// harp glissando into the loop point
		Arp(&sc, 22.5, 24, 0.25, P("D5", "F#5", "A5", "D6"), 0.3, "pluck", 0.1, 0.6, 0)
		sc.Render(b, c)
	}, 0.52, 1.0).delay(0.75, 0.34, 0.22)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 3)
			last := ck[len(ck)-1]
			sc.Chord(b0, 3.1, []int{ck[1] + 12, ck[2] + 12, last + 12}, 0.48, "strings", 0, 0)
			if bar >= 2 {
				sc.Chord(b0, 3.1, []int{ck[1] + 12, ck[2] + 12, last + 12}, 0.34, "choiroo", 0, 0)
			}
			if bar >= 4 {
				sc.Add(b0, 3.05, last+24, 0.32, "strings_hi", 0, 0)
			}
		}
		sparkles := P("G5", "B5", "D6", "E6", "G6", "A6", "B6")
		Sprinkle(&sc, rng, 6, 23.5, 0.5, sparkles, 0.2, "bell", 0.15, 0.28, 0.6, 0.7, 1.0)
		Arp(&sc, 21, 24, 0.5, P("D5", "F#5", "A5", "D6"), 0.32, "bell", 0.25, 1.0, 0)
		sc.Render(b, c)
	}, 0.68, 1.0).rev(0.86, 0.28)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// verdant — pastel forest morning. D Lydian, 4/4, 96 BPM, 20 s.
// ---------------------------------------------------------------------------

func verdantStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("D3", "A3", "D4", "F#4"),
		P("E3", "B3", "E4", "G#4"),
		P("F#2", "C#3", "F#3", "A3", "C#4"),
		P("A2", "E3", "A3", "C#4"),
		P("D3", "A3", "D4", "F#4"),
		P("E3", "B3", "E4", "G#4"),
		P("B2", "F#3", "B3", "D4"),
		P("E3", "B3", "E4", "G#4"),
	}
	bass := P("D2", "E2", "F#2", "A1", "D2", "E2", "B1", "E2")
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		pads(&sc, ch, bass, 4, "pad", "bass", 0.56, 0.62, true)
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.06, 700, 3600, []float64{1, 2, 3}, 0.4)
	}, 0.3, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		eighthArp(&sc, ch, 4, "pluck", 0.42, 0.5, 0.8)
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			// wooden marimba off-beats
			top := ck[len(ck)-1] - 12
			for _, off := range []float64{1.5, 3.0} {
				sc.Add(b0+off, 0.5, top, 0.42, "marimba", 0.3, 0.8)
				sc.Add(b0+off, 0.5, ck[1], 0.32, "marimba", -0.3, 0.8)
			}
			// forest percussion
			sc.AddDrum(b0, 0.34, "frame", 0, 1.25)
			sc.AddDrum(b0+2, 0.26, "frame", 0.1, 1.3)
			for i := 0; i < 8; i++ {
				if i%2 == 1 {
					sc.AddDrum(b0+float64(i)*0.5, 0.15, "shaker", 0.3*math.Sin(float64(i)), 0.035)
				}
			}
			if bar%2 == 1 {
				sc.AddDrum(b0+3.75, 0.28, "wood", -0.35, 1.2)
			}
			sc.AddDrum(b0+0.75, 0.22, "wood", 0.35, 0.9)
		}
		sc.Render(b, c)
	}, 0.2, 0.95).delay(0.75, 0.32, 0.17)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		mel := []M{
			{N("F#5"), 1, 0}, {N("A5"), 0.5, 0}, {N("B5"), 0.5, 0}, {N("A5"), 1.5, 0}, {N("F#5"), 0.5, 0},
			{N("G#5"), 1, 0}, {N("B5"), 0.5, 0}, {N("G#5"), 0.5, 0}, {N("E5"), 1.5, 0}, {N("G#5"), 0.5, 0},
			{N("A5"), 1, 0}, {N("F#5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("C#6"), 1.5, 0}, {N("B5"), 0.5, 0},
			{N("A5"), 1.5, 0}, {N("G#5"), 0.5, 0}, {N("E5"), 1, 0}, {0, 1, 0},
			{N("F#5"), 1, 0}, {N("A5"), 0.5, 0}, {N("B5"), 0.5, 0}, {N("A5"), 1.5, 0}, {N("F#5"), 0.5, 0},
			{N("G#5"), 1, 0}, {N("B5"), 0.5, 0}, {N("C#6"), 0.5, 0}, {N("B5"), 1.5, 0}, {N("G#5"), 0.5, 0},
			{N("B5"), 1, 0}, {N("A5"), 0.5, 0}, {N("F#5"), 0.5, 0}, {N("D5"), 1.5, 0}, {N("F#5"), 0.5, 0},
			{N("E5"), 1, 0}, {N("G#5"), 0.5, 0}, {N("B5"), 0.5, 0}, {N("E5"), 2, 0},
		}
		sc.Mel(0, mel, "flute", 0.62, -0.05, 0)
		// a soft plucked echo in the gaps of the first phrase
		sc.Add(11.5, 0.5, N("E5"), 0.3, "pluck", 0.25, 0.5)
		sc.Add(11.75, 0.25, N("G#5"), 0.28, "pluck", -0.2, 0.5)
		sc.Render(b, c)
	}, 0.5, 1.0).delay(0.75, 0.32, 0.2)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			last := ck[len(ck)-1]
			sc.Chord(b0, 4.1, []int{ck[1] + 12, ck[2] + 12, last + 12}, 0.46, "strings", 0, 0)
			if bar >= 4 {
				sc.Chord(b0, 4.1, []int{ck[1] + 12, ck[2] + 12, last + 12}, 0.32, "choir", 0, 0)
				sc.Add(b0, 4.05, last+24, 0.3, "strings_hi", 0, 0)
			} else {
				sc.Add(b0, 4.05, last+24, 0.24, "strings_hi", 0, 0)
			}
		}
		birds := P("E6", "F#6", "G#6", "B6", "C#7", "E7")
		Sprinkle(&sc, rng, 0, 32, 0.25, birds, 0.085, "bell", 0.15, 0.28, 0.85, 0.32, 0.5)
		// call-and-answer bird phrases at phrase ends
		for _, at := range []float64{14.5, 15, 30.5, 31} {
			sc.Add(at, 0.2, N("G#6"), 0.24, "glass", 0.5, 0.3)
			sc.Add(at+0.125, 0.2, N("E7"), 0.2, "glass", -0.35, 0.28)
			sc.Add(at+0.25, 0.25, N("B6"), 0.22, "bell", 0.45, 0.38)
			sc.Add(at+0.5, 0.25, N("E7"), 0.2, "bell", -0.4, 0.34)
		}
		sc.Render(b, c)
	}, 0.66, 1.02).rev(0.86, 0.26)

	return [4]StemDef{bed, pulse, life, radiance}
}
