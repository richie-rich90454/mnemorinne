package audioforge

import (
	"math"
	"sort"
)

// ---------------------------------------------------------------------------
// frostvault — moonlit glacier. E minor, 4/4, 64 BPM, 30 s.
// ---------------------------------------------------------------------------

func frostvaultStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("E2", "B2", "E3", "G3", "B3"),
		P("C3", "G3", "B3", "E4"),
		P("A2", "E3", "G3", "C4"),
		P("B2", "F#3", "A3", "D4"),
		P("E2", "B2", "E3", "G3", "B3"),
		P("C3", "G3", "B3", "E4"),
		P("A2", "E3", "G3", "C4"),
		P("B2", "F#3", "A3", "D4"),
	}
	bass := P("E2", "C2", "A1", "B1", "E2", "C2", "A1", "B1")
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.Chord(b0, 4.15, ch[bar], 0.58, "padair", 0, 0)
			sc.Chord(b0, 4.1, []int{ch[bar][1] + 12, ch[bar][2] + 12, ch[bar][3] + 12}, 0.4, "pad", 0, 0)
			sc.Add(b0, 3.8, bass[bar], 0.58, "bass", 0, 0)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.15, 500, 1800, []float64{1, 2, 3}, 0.6)
	}, 0.36, 1.0).rev(0.87, 0.25)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			pat := arp8(ck)
			for i, k := range pat {
				v := 0.42
				if i == 0 {
					v = 0.56
				}
				if i == 4 {
					v = 0.5
				}
				pan := 0.35 * math.Sin(float64(i)*1.5+float64(bar)*0.5)
				sc.Add(b0+float64(i)*0.5, 0.5, k, v, "glass", pan, 0.55)
			}
			sc.AddDrum(b0, 0.28, "kick", 0, 0.85)
			for _, off := range []float64{1.5, 3.5} {
				sc.AddDrum(b0+off, 0.13, "hat", 0.3, 0)
			}
		}
		sc.Render(b, c)
	}, 0.34, 1.12).delay(1.5, 0.42, 0.3).rev(0.88, 0.22)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		mel := []M{
			{N("B4"), 1.5, 0}, {N("E5"), 0.5, 0}, {N("G5"), 1, 0}, {N("F#5"), 1, 0},
			{N("E5"), 1.5, 0}, {N("G5"), 0.5, 0}, {N("C6"), 1.5, 0}, {N("B5"), 0.5, 0},
			{N("A5"), 1, 0}, {N("C6"), 0.5, 0}, {N("B5"), 0.5, 0}, {N("A5"), 1, 0}, {N("E5"), 1, 0},
			{N("F#5"), 1.5, 0}, {N("B5"), 0.5, 0}, {N("D6"), 1, 0}, {N("B5"), 1, 0},
			{N("G5"), 1, 0}, {N("B5"), 0.5, 0}, {N("E6"), 0.5, 0}, {N("D6"), 1.5, 0}, {N("B5"), 0.5, 0},
			{N("C6"), 1, 0}, {N("B5"), 0.5, 0}, {N("G5"), 0.5, 0}, {N("E5"), 1, 0}, {N("G5"), 1, 0},
			{N("A5"), 1, 0}, {N("B5"), 0.5, 0}, {N("C6"), 0.5, 0}, {N("A5"), 1.5, 0}, {N("E5"), 0.5, 0},
			{N("F#5"), 1, 0}, {N("A5"), 1, 0}, {N("B5"), 2, 0},
		}
		sc.Mel(0, mel, "bell", 0.6, -0.04, 1.3)
		sc.Mel(0, mel, "glass", 0.3, 0.12, 1.1)
		sc.Render(b, c)
	}, 0.56, 1.0).delay(1.5, 0.38, 0.26).rev(0.88, 0.24)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			last := ck[len(ck)-1]
			sc.Chord(b0, 4.1, []int{ck[1] + 12, ck[2] + 12, ck[3] + 12, last + 12}, 0.44, "strings", 0, 0)
			sc.Chord(b0, 4.15, []int{ck[2] + 12, ck[3] + 12, last + 12}, 0.38, "choiroo", 0, 0)
			sc.Add(b0, 4.05, last+24, 0.28, "strings_hi", 0, 0)
		}
		ice := P("E6", "F#6", "G6", "B6", "D7", "E7")
		Sprinkle(&sc, rng, 0, 31.9, 0.5, ice, 0.2, "bell", 0.14, 0.27, 0.75, 0.38, 0.8)
		// rising icy glass run into the loop point
		Arp(&sc, 30, 32, 0.25, P("B5", "D6", "F#6", "B6"), 0.32, "glass", 0.15, 0.9, 4)
		sc.Render(b, c)
		voiceSwell(b, c.At(29), c.Sec(3.2), 0.45, 0.5, 0.9, rng)
	}, 0.72, 1.0).rev(0.89, 0.22)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// stonewake — canyon of titans. D minor pentatonic, 4/4, 80 BPM, 24 s.
// ---------------------------------------------------------------------------

func stonewakeStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("D2", "A2", "D3", "F3"),
		P("D2", "A2", "D3", "F3"),
		P("Bb2", "F3", "Bb3", "D4"),
		P("C3", "G3", "C4", "E4"),
		P("D2", "A2", "D3", "F3"),
		P("F2", "C3", "F3", "A3"),
		P("C3", "G3", "C4", "E4"),
		P("D2", "A2", "D3", "F3"),
	}
	bass := P("D2", "D2", "Bb1", "C2", "D2", "F1", "C2", "D2")
	melBars := [][]M{
		{{N("D4"), 1, 0}, {N("F4"), 0.5, 0}, {N("G4"), 0.5, 0}, {N("A4"), 1.5, 0}, {N("G4"), 0.5, 0}},
		{{N("F4"), 1, 0}, {N("D4"), 1, 0}, {N("C4"), 1, 0}, {N("D4"), 1, 0}},
		{{N("F4"), 1, 0}, {N("A4"), 1, 0}, {N("C5"), 1.5, 0}, {N("A4"), 0.5, 0}},
		{{N("G4"), 1, 0}, {N("A4"), 0.5, 0}, {N("C5"), 0.5, 0}, {N("G4"), 1.5, 0}, {N("E4"), 0.5, 0}},
		{{N("D4"), 1, 0}, {N("F4"), 0.5, 0}, {N("G4"), 0.5, 0}, {N("A4"), 1.5, 0}, {N("C5"), 0.5, 0}},
		{{N("A4"), 1, 0}, {N("C5"), 1, 0}, {N("F5"), 1.5, 0}, {N("D5"), 0.5, 0}},
		{{N("C5"), 1, 0}, {N("A4"), 0.5, 0}, {N("G4"), 0.5, 0}, {N("A4"), 1, 0}, {N("C5"), 1, 0}},
		{{N("D5"), 1.5, 0}, {N("C5"), 0.5, 0}, {N("A4"), 1, 0}, {N("D4"), 1, 0}},
	}
	var mel []M
	for _, bar := range melBars {
		mel = append(mel, bar...)
	}
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.Chord(b0, 4.1, ch[bar], 0.6, "lowstrings", 0, 0)
			sc.Chord(b0, 4.1, []int{ch[bar][1], ch[bar][2]}, 0.42, "brass", 0, 0)
			sc.Add(b0, 3.85, bass[bar], 0.72, "bass", 0, 0.85)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.42, 0, 110, []float64{1, 2, 3}, 0.45)
	}, 0.32, 1.0).rev(0.85, 0.36)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.AddDrum(b0, 0.86, "taikodeep", 0, 0.92)
			sc.AddDrum(b0+0.75, 0.44, "frame", 0.2, 0.82)
			sc.AddDrum(b0+1.5, 0.5, "taiko", -0.15, 1.05)
			sc.AddDrum(b0+2.0, 0.7, "taikodeep", 0.04, 1.04)
			sc.AddDrum(b0+2.5, 0.38, "frame", -0.2, 0.9)
			sc.AddDrum(b0+2.75, 0.32, "frame", 0.25, 1.0)
			sc.AddDrum(b0+3.0, 0.54, "taiko", 0.14, 0.95)
			sc.AddDrum(b0+3.5, 0.44, "frame", -0.25, 0.86)
			if bar == 3 || bar == 7 {
				sc.AddDrum(b0+3.25, 0.42, "frame", 0.3, 1.12)
				sc.AddDrum(b0+3.75, 0.5, "taiko", -0.3, 1.15)
			}
			for i := 0; i < 16; i++ {
				if i%2 == 1 {
					sc.AddDrum(b0+float64(i)*0.25, 0.12+0.05*b2f(i%4 == 3), "shaker", 0.3*math.Sin(float64(i)*1.6), 0.04)
				}
			}
			// grounded low marimba ostinato
			ck := ch[bar]
			ost := []int{ck[3] - 12, ck[2], ck[3] - 12, ck[1]}
			for i, k := range ost {
				sc.Add(b0+float64(i)*1.0+0.5, 0.4, k, 0.28, "marimba", -0.25, 0.8)
			}
		}
		sc.Render(b, c)
	}, 0.16, 1.0).rev(0.82, 0.42)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		sc.Mel(0, mel, "marimba", 0.68, -0.04, 1.5)
		sc.Mel(0, mel, "pluck", 0.32, 0.12, 1.15)
		sc.Render(b, c)
	}, 0.46, 1.0).delay(0.75, 0.3, 0.16).rev(0.85, 0.36)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			sc.Chord(b0, 4.1, []int{ck[0] + 24, ck[1] + 24, ck[2] + 24, ck[3] + 24}, 0.46, "strings", 0, 0)
			if bar >= 4 {
				sc.Chord(b0, 4.1, []int{ck[1] + 12, ck[2] + 12, ck[3] + 12}, 0.36, "choiroh", 0, 0)
				sc.Mel(b0, melBars[bar], "horn", 0.36, 0.1, 0)
			}
		}
		sc.AddDrum(16, 0.66, "taikodeep", 0, 0.8)
		sc.AddDrum(28, 0.62, "taikodeep", 0, 0.82)
		sc.AddDrum(30, 0.5, "taikodeep", 0.05, 0.88)
		echoes := P("D5", "F5", "G5", "A5", "C6")
		Sprinkle(&sc, rng, 16, 31, 0.5, echoes, 0.13, "marimba", 0.16, 0.28, 0.6, 1.1, 1.4)
		sc.Render(b, c)
		voiceSwell(b, c.At(28.3), c.Sec(3.4), 0.6, -0.55, 0.7, rng)
		voiceSwell(b, c.At(12.5), c.Sec(3.0), 0.45, 0.55, 0.65, rng)
	}, 0.62, 1.0).rev(0.86, 0.34)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// skyreach — above the clouds. A major, 4/4, 80 BPM, 24 s.
// ---------------------------------------------------------------------------

func skyreachStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("A2", "E3", "A3", "C#4", "E4"),
		P("E3", "B3", "E4", "G#4"),
		P("F#2", "C#3", "F#3", "A3", "C#4"),
		P("D3", "A3", "D4", "F#4"),
		P("B2", "F#3", "A3", "D4"),
		P("E3", "B3", "E4", "G#4"),
		P("D3", "A3", "D4", "F#4"),
		P("E3", "B3", "E4", "G#4"),
	}
	bass := P("A1", "E2", "F#1", "D2", "B1", "E2", "D2", "E2")
	melBars := [][]M{
		{{N("E5"), 1, 0}, {N("A5"), 1, 0}, {N("B5"), 0.5, 0}, {N("C#6"), 0.5, 0}, {N("B5"), 1, 0}},
		{{N("G#5"), 1, 0}, {N("B5"), 0.5, 0}, {N("G#5"), 0.5, 0}, {N("E5"), 2, 0}},
		{{N("F#5"), 1, 0}, {N("A5"), 0.5, 0}, {N("C#6"), 0.5, 0}, {N("A5"), 1.5, 0}, {N("F#5"), 0.5, 0}},
		{{N("D5"), 1, 0}, {N("F#5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("D6"), 1.5, 0}, {N("C#6"), 0.5, 0}},
		{{N("B4"), 1, 0}, {N("D5"), 0.5, 0}, {N("F#5"), 0.5, 0}, {N("B5"), 1.5, 0}, {N("A5"), 0.5, 0}},
		{{N("G#5"), 1, 0}, {N("B5"), 0.5, 0}, {N("G#5"), 0.5, 0}, {N("E5"), 1, 0}, {N("G#5"), 1, 0}},
		{{N("A5"), 1, 0}, {N("F#5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("D6"), 1.5, 0}, {N("B5"), 0.5, 0}},
		{{N("B5"), 1, 0}, {N("G#5"), 1, 0}, {N("E5"), 1.5, 0}, {0, 0.5, 0}},
	}
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		pads(&sc, ch, bass, 4, "pad", "bass", 0.58, 0.68, true)
		// open high fifth shimmer pad
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			last := ck[len(ck)-1]
			sc.Add(float64(bar*4), 3.9, last+12, 0.3, "padair", 0, 0)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.07, 1500, 6000, []float64{1, 2}, 0.5)
	}, 0.34, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		eighthArp(&sc, ch, 4, "pluck", 0.44, 0.5, 1.0)
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.AddDrum(b0, 0.52, "kick", 0, 0.95)
			sc.AddDrum(b0+2.0, 0.38, "kick", 0, 0.95)
			sc.AddDrum(b0+3.5, 0.28, "frame", 0.1, 1.3)
			for _, off := range []float64{0.5, 1.5, 2.5, 3.5} {
				sc.AddDrum(b0+off, 0.17, "shaker", 0.28, 0)
			}
		}
		sc.Render(b, c)
	}, 0.22, 1.1).delay(0.75, 0.32, 0.18)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		mel := []M{}
		for _, bar := range melBars {
			mel = append(mel, bar...)
		}
		sc.Mel(0, mel, "flute", 0.64, -0.04, 0)
		for bar := 4; bar < 8; bar++ {
			sc.Mel(float64(bar*4), melBars[bar], "pluck", 0.3, 0.14, 0.7)
		}
		sc.Render(b, c)
	}, 0.52, 1.0).delay(0.75, 0.32, 0.2)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			last := ck[len(ck)-1]
			sc.Chord(b0, 4.1, []int{ck[0] + 12, ck[1] + 12, ck[2] + 12, ck[3] + 12}, 0.46, "choir", 0, 0)
			sc.Chord(b0, 4.1, []int{ck[2] + 12, last + 12}, 0.36, "strings_hi", 0, 0)
			if bar >= 4 {
				sc.Chord(b0, 4.1, []int{ck[0] + 12, ck[1] + 12, ck[2] + 12, ck[3] + 12, last + 12}, 0.42, "strings", 0, 0)
				sc.Chord(b0, 4.1, []int{ck[0] + 24, ck[1] + 24, ck[2] + 24, ck[3] + 24}, 0.38, "choir", 0, 0)
				// soaring bell arpeggios
				pat := []int{ck[1] + 24, ck[2] + 24, ck[3] + 24, ck[2] + 24, ck[3] + 24, ck[1] + 36, ck[3] + 24, ck[2] + 24}
				for i, k := range pat {
					sc.Add(b0+float64(i)*0.5, 0.5, k, 0.26, "bell", 0.35*math.Sin(float64(i)*1.2), 0.9)
				}
			}
		}
		sparkles := P("A5", "B5", "C#6", "E6", "F#6", "A6")
		Sprinkle(&sc, rng, 0, 31.5, 0.5, sparkles, 0.2, "bell", 0.15, 0.27, 0.7, 0.8, 1.2)
		sc.Render(b, c)
		voiceSwell(b, c.At(28.6), c.Sec(3.4), 0.55, 0.6, 0.9, rng)
		voiceSwell(b, c.At(12.5), c.Sec(3.0), 0.4, -0.6, 0.8, rng)
	}, 0.68, 1.0).rev(0.88, 0.26)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// legacy — re-orchestration of the original hackathon theme
// (public/hackathon_game.mid: "Inspired Waltz for Game Background",
// 3/2, 96 BPM, 8 bars = 48 beats = 30 s, C minor).
// ---------------------------------------------------------------------------

func legacyStems(c *Ctx, midi *SMF) [4]StemDef {
	if midi == nil {
		noop := mkStem(func(*Buf, *Ctx) {}, 0, 1)
		return [4]StemDef{noop, noop, noop, noop}
	}
	rh := midi.TrackNotes(1, 0)
	lh := midi.TrackNotes(2, 1)
	lhByBeat := map[int][]int{}
	for _, n := range lh {
		if n.Start >= -0.01 && n.Start < 48 {
			b := int(math.Round(n.Start))
			lhByBeat[b] = append(lhByBeat[b], n.Key)
		}
	}
	type cell struct {
		start int
		bass  int
		chord []int
	}
	var cells []cell
	for k := 0; k < 16; k++ {
		s := k * 3
		bn := lhByBeat[s]
		if len(bn) == 0 {
			continue
		}
		chord := append([]int{}, lhByBeat[s+1]...)
		chord = append(chord, lhByBeat[s+2]...)
		if len(chord) == 0 {
			continue
		}
		sort.Ints(chord)
		// de-duplicate
		uniq := chord[:1]
		for _, v := range chord[1:] {
			if v != uniq[len(uniq)-1] {
				uniq = append(uniq, v)
			}
		}
		cells = append(cells, cell{s, bn[0], uniq})
	}
	theme := make([]SMFNote, 0, len(rh))
	for _, n := range rh {
		if n.Start >= -0.01 && n.Start < 48 {
			theme = append(theme, n)
		}
	}
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for _, cl := range cells {
			b0 := float64(cl.start)
			sc.Chord(b0, 3.12, cl.chord, 0.6, "pad", 0, 0)
			root := cl.bass - 12
			if root < 31 {
				root += 12
			}
			sc.Add(b0, 2.9, root, 0.66, "bass", 0, 0)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.04, 280, 1300, []float64{1, 2, 3}, 0.4)
	}, 0.34, 1.3)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for ci, cl := range cells {
			b0 := float64(cl.start)
			top := cl.chord[len(cl.chord)-1]
			pat := []int{cl.bass, cl.chord[0], cl.chord[1], top, cl.chord[1], cl.chord[0]}
			vels := []float64{0.6, 0.38, 0.44, 0.52, 0.4, 0.36}
			for i, k := range pat {
				pan := 0.28 * math.Sin(float64(i)*1.1+float64(ci)*0.4)
				sc.Add(b0+float64(i)*0.5, 0.6, k, vels[i], "pluck", pan, 0.85)
			}
			sc.AddDrum(b0, 0.34, "kick", 0, 0.92)
			sc.AddDrum(b0+1.0, 0.13, "shaker", 0.3, 0)
			sc.AddDrum(b0+2.0, 0.13, "shaker", -0.3, 0)
		}
		sc.Render(b, c)
	}, 0.24, 1.35).delay(0.75, 0.3, 0.15)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for _, n := range theme {
			dur := n.End - n.Start
			sc.Add(n.Start, dur, n.Key, 0.58, "fmbell", -0.05, 2.0)
			sc.Add(n.Start, dur, n.Key, 0.36, "bell", 0.1, 1.3)
			sc.Add(n.Start, dur, n.Key, 0.34, "piano", -0.1, 1.0)
			if dur >= 2.5 {
				sc.Add(n.Start, dur-0.08, n.Key, 0.36, "horn", 0.06, 0)
			}
			if n.Start >= 24-0.01 {
				sc.Add(n.Start, dur, n.Key, 0.28, "flute", 0.12, 0.7)
			}
		}
		// gentle turn ornaments on the held cadence notes of the second half
		for _, at := range []float64{33, 45} {
			sc.Add(at, 0.5, N("D5"), 0.3, "bell", 0.2, 0.7)
			sc.Add(at+0.5, 0.5, N("C5"), 0.28, "bell", -0.15, 0.7)
		}
		sc.Render(b, c)
	}, 0.52, 0.85).delay(0.75, 0.34, 0.2)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for ci, cl := range cells {
			b0 := float64(cl.start)
			hi := make([]int, len(cl.chord))
			for i, k := range cl.chord {
				hi[i] = k + 12
			}
			top := cl.chord[len(cl.chord)-1]
			sc.Chord(b0, 3.1, hi, 0.46, "strings", 0, 0)
			if cl.start >= 24 {
				sc.Chord(b0, 3.1, hi, 0.36, "choir", 0, 0)
				sc.Add(b0, 3.08, top+24, 0.3, "strings_hi", 0, 0)
				// harpsichord-like high bell figuration
				pat := []int{cl.chord[0] + 24, cl.chord[1] + 24, top + 24, cl.chord[1] + 24, top + 24, cl.chord[1] + 24}
				for i, k := range pat {
					sc.Add(b0+float64(i)*0.5, 0.5, k, 0.24, "bell", 0.4*math.Sin(float64(i)*1.25+float64(ci)), 0.85)
				}
			}
		}
		high := P("C6", "Eb6", "F6", "G6", "Bb6", "C7")
		Sprinkle(&sc, rng, 24, 47.5, 0.5, high, 0.13, "bell", 0.14, 0.26, 0.7, 0.7, 1.0)
		sc.Render(b, c)
		voiceSwell(b, c.At(21.2), c.Sec(3.6), 0.5, 0.6, 0.8, rng)
		voiceSwell(b, c.At(45.2), c.Sec(3.6), 0.42, -0.6, 0.85, rng)
	}, 0.68, 1.3).rev(0.86, 0.28)

	return [4]StemDef{bed, pulse, life, radiance}
}
