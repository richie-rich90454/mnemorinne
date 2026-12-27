package audioforge

import (
	"math"
)

// ---------------------------------------------------------------------------
// emberfall — dusk volcanic. C Phrygian, 4/4, 80 BPM, 24 s.
// ---------------------------------------------------------------------------

func emberfallStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("C3", "G3", "C4", "Eb4"),
		P("Db3", "Ab3", "Db4", "F4"),
		P("Eb3", "Bb3", "Eb4", "G4"),
		P("C3", "G3", "C4", "Eb4"),
		P("Ab2", "Eb3", "Ab3", "C4"),
		P("Db3", "Ab3", "Db4", "F4"),
		P("C3", "G3", "C4", "Eb4"),
		P("Db3", "Ab3", "Db4", "F4"),
	}
	bass := P("C2", "Db2", "Eb2", "C2", "Ab1", "Db2", "C2", "Db2")
	melBars := [][]M{
		{{N("G4"), 1, 0}, {N("Ab4"), 0.5, 0}, {N("G4"), 0.5, 0}, {N("Eb4"), 1.5, 0}, {N("C4"), 0.5, 0}},
		{{N("F4"), 1, 0}, {N("Ab4"), 1, 0}, {N("Db5"), 1.5, 0}, {N("C5"), 0.5, 0}},
		{{N("Bb4"), 1, 0}, {N("G4"), 0.5, 0}, {N("Bb4"), 0.5, 0}, {N("Eb5"), 1.5, 0}, {N("D5"), 0.5, 0}},
		{{N("C5"), 1.5, 0}, {N("Bb4"), 0.5, 0}, {N("G4"), 2, 0}},
		{{N("C5"), 1, 0}, {N("Eb5"), 0.5, 0}, {N("F5"), 0.5, 0}, {N("Eb5"), 1.5, 0}, {N("C5"), 0.5, 0}},
		{{N("Db5"), 1, 0}, {N("F5"), 1, 0}, {N("Ab5"), 1.5, 0}, {N("F5"), 0.5, 0}},
		{{N("Eb5"), 1, 0}, {N("D5"), 0.5, 0}, {N("C5"), 0.5, 0}, {N("G4"), 1.5, 0}, {N("Ab4"), 0.5, 0}},
		{{N("F4"), 1, 0}, {N("Ab4"), 1, 0}, {N("Db5"), 1, 0}, {N("C5"), 1, 0}},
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
			sc.Chord(b0, 4.1, ch[bar], 0.56, "brass", 0, 0)
			sc.Add(b0, 3.85, bass[bar], 0.74, "bass", 0, 0.9)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.42, 0, 130, []float64{1, 2, 3}, 0.45)
	}, 0.3, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.AddDrum(b0, 0.86, "taikodeep", 0, 0.95)
			sc.AddDrum(b0+1.5, 0.42, "taiko", -0.15, 1.05)
			sc.AddDrum(b0+2.5, 0.52, "taikodeep", 0.05, 1.12)
			sc.AddDrum(b0+3.0, 0.42, "frame", 0.2, 0.85)
			sc.AddDrum(b0+3.5, 0.36, "frame", -0.2, 0.95)
			if bar%4 == 3 {
				sc.AddDrum(b0+2.75, 0.34, "frame", 0.3, 1.1)
				sc.AddDrum(b0+3.75, 0.42, "frame", -0.3, 1.05)
			}
			for i := 0; i < 16; i++ {
				if i%4 == 0 {
					continue
				}
				sc.AddDrum(b0+float64(i)*0.25, 0.13+0.05*b2f(i%3 == 2), "shaker", 0.35*math.Sin(float64(i)*1.7), 0.04)
			}
		}
		// ember crackle: sparse pops all over the loop
		n := 78
		for i := 0; i < n; i++ {
			bt := rng.Float64() * 32
			v := 0.14 + rng.Float64()*0.34
			pan := (rng.Float64()*2 - 1) * 0.75
			tone := 0.65 + rng.Float64()*1.25
			sc.AddDrum(bt, v, "crackle", pan, tone)
		}
		// a few deliberate low pops on the groove
		for bar := 0; bar < 8; bar++ {
			sc.AddDrum(float64(bar*4)+1.0, 0.36, "crackle", 0.3, 0.5)
			sc.AddDrum(float64(bar*4)+3.25, 0.3, "crackle", -0.35, 0.55)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.08, 1800, 5200, []float64{3, 5, 8}, 0.6)
	}, 0.18, 0.95).rev(0.8, 0.4)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		sc.Mel(0, mel, "fmlead", 0.62, -0.06, 1.0)
		sc.Mel(0, mel, "horn", 0.42, 0.08, 0)
		sc.Render(b, c)
	}, 0.46, 1.32).delay(0.75, 0.3, 0.14).rev(0.84, 0.36)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			sc.Chord(b0, 4.05, []int{ck[0] + 12, ck[1] + 12, ck[2] + 12, ck[3] + 12}, 0.44, "brass_hi", 0, 0)
			if bar >= 4 {
				sc.Chord(b0, 4.1, []int{ck[0] + 12, ck[1] + 12, ck[2] + 12}, 0.36, "choiroh", 0, 0)
			}
			if bar >= 4 {
				// horn doubling of the second half of the melody
				sc.Mel(b0, melBars[bar], "horn", 0.34, 0.12, 0)
			}
		}
		sc.AddDrum(12, 0.5, "taikodeep", 0, 0.85)
		sc.AddDrum(28, 0.55, "taikodeep", 0, 0.85)
		sc.AddDrum(29.5, 0.7, "thunder", 0, 0.75)
		embers := P("C6", "Eb6", "F6", "G6", "Bb6", "Db6")
		Sprinkle(&sc, rng, 16, 31.5, 0.5, embers, 0.14, "bell", 0.14, 0.26, 0.7, 0.45, 0.8)
		sc.Render(b, c)
		voiceSwell(b, c.At(24), c.Sec(3.2), 0.6, 0.7, 0.7, rng)
		voiceSwell(b, c.At(4), c.Sec(2.0), 0.4, -0.7, 0.6, rng)
	}, 0.62, 1.0).rev(0.87, 0.38)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// tidewreck — flooded ruins. A minor, 3/4, 80 BPM, 18 s.
// ---------------------------------------------------------------------------

func tidewreckStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("A2", "E3", "A3", "C4"),
		P("F2", "C3", "F3", "A3"),
		P("C3", "G3", "C4", "E4"),
		P("G2", "D3", "G3", "B3"),
		P("A2", "E3", "A3", "C4"),
		P("F2", "C3", "F3", "A3"),
		P("D3", "A3", "D4", "F4"),
		P("E2", "B2", "E3", "G#3"),
	}
	bass := P("A1", "F2", "C2", "G1", "A1", "F2", "D2", "E2")
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		pads(&sc, ch, bass, 3, "pad", "bass", 0.6, 0.68, false)
		// glassy upper pad halo
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			sc.Chord(float64(bar*3), 3.1, []int{ck[2] + 12, ck[3] + 12}, 0.3, "padair", 0, 0)
		}
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.22, 350, 1500, []float64{2, 3, 5}, 0.55)
		addTexture(b, c.Loop, rng, 0.45, 0, 120, []float64{1, 2}, 0.35)
	}, 0.34, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 3)
			pat := []int{ck[1], ck[2], ck[3], ck[1] + 12, ck[3], ck[2]}
			for i, k := range pat {
				v := 0.46
				if i == 0 {
					v = 0.58
				}
				if i == 3 {
					v = 0.52
				}
				pan := 0.38 * math.Sin(float64(i)*2.1+float64(bar)*0.6)
				sc.Add(b0+float64(i)*0.5, 0.5, k, v, "glass", pan, 0.55)
			}
			// sparse lower anchor pluck
			sc.Add(b0, 1.0, ck[0], 0.4, "marimba", -0.15, 1.1)
			sc.AddDrum(b0, 0.32, "kick", 0, 0.9)
		}
		// water drops
		drops := P("E6", "A6", "C7", "G6", "B6")
		Sprinkle(&sc, rng, 0, 24, 0.25, drops, 0.04, "glass", 0.14, 0.24, 0.8, 0.3, 0.42)
		sc.Render(b, c)
	}, 0.3, 1.1).delay(0.75, 0.42, 0.3).rev(0.86, 0.26)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		mel := []M{
			{N("E5"), 1.5, 0}, {N("A5"), 0.5, 0}, {N("E5"), 1, 0},
			{N("F5"), 1.5, 0}, {N("A5"), 0.5, 0}, {N("C6"), 1, 0},
			{N("G5"), 1, 0}, {N("E5"), 0.5, 0}, {N("G5"), 0.5, 0}, {N("C6"), 1, 0},
			{N("B5"), 1, 0}, {N("A5"), 1, 0}, {N("G5"), 1, 0},
			{N("C6"), 1.5, 0}, {N("B5"), 0.5, 0}, {N("A5"), 1, 0},
			{N("A5"), 1.5, 0}, {N("G5"), 0.5, 0}, {N("F5"), 1, 0},
			{N("D5"), 1, 0}, {N("F5"), 1, 0}, {N("A5"), 1, 0},
			{N("G#5"), 1.5, 0}, {N("B5"), 0.5, 0}, {N("E5"), 1, 0},
		}
		sc.Mel(0, mel, "glass", 0.6, -0.05, 1.35)
		sc.Mel(0, mel, "bell", 0.28, 0.12, 1.5)
		sc.Render(b, c)
	}, 0.52, 1.0).delay(0.75, 0.36, 0.24).rev(0.85, 0.26)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 3)
			last := ck[len(ck)-1]
			sc.Chord(b0, 3.1, []int{ck[1] + 12, ck[2] + 12, last + 12}, 0.46, "strings", 0, 0)
			sc.Chord(b0, 3.1, []int{ck[1] + 12, ck[2] + 12, last + 12}, 0.34, "choiroo", 0, 0)
			if bar >= 4 {
				sc.Add(b0, 3.05, last+24, 0.3, "strings_hi", 0, 0)
			}
		}
		// swirling glass 16ths in the second half (ascending ripple)
		for bar := 4; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 3)
			keys := []int{ck[1] + 12, ck[2] + 12, ck[3] + 12, ck[2] + 24, ck[3] + 24, ck[2] + 24, ck[3] + 12, ck[2] + 12}
			for i := 0; i < 12; i++ {
				v := 0.26
				if i%3 == 0 {
					v = 0.34
				}
				sc.Add(b0+float64(i)*0.25, 0.25, keys[i%len(keys)], v, "glass", 0.55*math.Sin(float64(i)*1.4+float64(bar)), 0.42)
			}
		}
		sparkles := P("A5", "B5", "C6", "E6", "G6", "A6")
		Sprinkle(&sc, rng, 3, 23.5, 0.5, sparkles, 0.14, "bell", 0.14, 0.26, 0.7, 0.7, 1.1)
		sc.Render(b, c)
		voiceSwell(b, c.At(20.5), c.Sec(2.6), 0.55, 0.6, 0.8, rng)
	}, 0.68, 1.0).rev(0.88, 0.26)

	return [4]StemDef{bed, pulse, life, radiance}
}

// ---------------------------------------------------------------------------
// stormpeak — high crags. D Dorian, 4/4, 96 BPM, 20 s.
// ---------------------------------------------------------------------------

func stormpeakStems(c *Ctx, _ *SMF) [4]StemDef {
	ch := [][]int{
		P("D3", "A3", "D4", "F4"),
		P("D3", "A3", "D4", "F4"),
		P("C3", "G3", "C4", "E4"),
		P("G2", "D3", "G3", "B3"),
		P("D3", "A3", "D4", "F4"),
		P("F2", "C3", "F3", "A3"),
		P("C3", "G3", "C4", "E4"),
		P("G2", "D3", "G3", "B3"),
	}
	bass := P("D2", "D2", "C2", "G1", "D2", "F2", "C2", "G1")
	mel := []M{
		{N("D5"), 1, 0}, {N("F5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("D6"), 1.5, 0}, {N("C6"), 0.5, 0},
		{N("A5"), 1, 0}, {N("B5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("F5"), 1, 0}, {N("D5"), 1, 0},
		{N("E5"), 1, 0}, {N("G5"), 0.5, 0}, {N("C6"), 0.5, 0}, {N("E6"), 1.5, 0}, {N("D6"), 0.5, 0},
		{N("B5"), 1, 0}, {N("A5"), 0.5, 0}, {N("G5"), 0.5, 0}, {N("D5"), 1.5, 0}, {N("G5"), 0.5, 0},
		{N("D5"), 1, 0}, {N("F5"), 0.5, 0}, {N("A5"), 0.5, 0}, {N("D6"), 1.5, 0}, {N("E6"), 0.5, 0},
		{N("F5"), 1, 0}, {N("A5"), 1, 0}, {N("C6"), 1.5, 0}, {N("A5"), 0.5, 0},
		{N("G5"), 1, 0}, {N("C6"), 1, 0}, {N("E6"), 1, 0}, {N("D6"), 0.5, 0}, {N("C6"), 0.5, 0},
		{N("D6"), 1, 0}, {N("B5"), 1, 0}, {N("G5"), 1, 0}, {N("A5"), 1, 0},
	}
	rng := c.RNG

	bed := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		pads(&sc, ch, bass, 4, "pad", "bass", 0.6, 0.72, true)
		sc.Render(b, c)
		addTexture(b, c.Loop, rng, 0.28, 180, 700, []float64{1, 2, 3, 5}, 0.6)
		addTexture(b, c.Loop, rng, 0.11, 600, 1900, []float64{2, 4, 7}, 0.7)
	}, 0.3, 1.0)

	pulse := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			b0 := float64(bar * 4)
			sc.AddDrum(b0, 0.9, "taikodeep", 0, 0.96)
			sc.AddDrum(b0+0.75, 0.5, "frame", 0.2, 0.85)
			sc.AddDrum(b0+1.75, 0.46, "frame", -0.2, 0.95)
			sc.AddDrum(b0+2.0, 0.74, "taikodeep", 0.04, 1.06)
			sc.AddDrum(b0+2.5, 0.42, "taiko", -0.12, 1.15)
			sc.AddDrum(b0+3.0, 0.62, "taiko", 0.12, 1.05)
			sc.AddDrum(b0+3.25, 0.42, "frame", -0.25, 1.1)
			sc.AddDrum(b0+3.5, 0.4, "frame", 0.25, 1.0)
			sc.AddDrum(b0+3.75, 0.46, "frame", -0.1, 1.15)
			if bar == 3 || bar == 7 {
				for _, off := range []float64{1.0, 1.25, 1.5} {
					sc.AddDrum(b0+off, 0.5, "frame", 0.2, 0.9+off*0.08)
				}
			}
			for i := 0; i < 16; i++ {
				if i%2 == 0 {
					sc.AddDrum(b0+float64(i)*0.25, 0.24, "frame", -0.3+0.1*float64(i%3), 1.35)
				}
				sc.AddDrum(b0+float64(i)*0.25, 0.14+0.06*b2f(i%4 == 2), "hat", 0.35*math.Sin(float64(i)*1.9), 0)
			}
			// driving electric pluck bass riff
			ck := ch[bar]
			r := ck[0]
			riff := []int{r, r, r + 7, r, r, r + 12, r + 7, r}
			acc := []float64{1.25, 0.9, 1.1, 0.9, 1.2, 1.05, 0.9, 1.0}
			for i, k := range riff {
				sc.Add(b0+float64(i)*0.5, 0.4, k, 0.46*acc[i], "fmpluck", 0.1, 1.0)
			}
		}
		sc.Render(b, c)
	}, 0.14, 1.0).rev(0.8, 0.42)

	life := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		sc.Mel(0, mel, "fmbell", 0.62, -0.05, 3.0)
		sc.Mel(0, mel, "fmlead", 0.4, 0.14, 1.0)
		// bright electric 16th arps
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar * 4)
			keys := []int{ck[1] + 12, ck[2] + 12, ck[3] + 12, ck[2] + 12}
			for i := 0; i < 16; i++ {
				v := 0.28
				if i%4 == 0 {
					v = 0.36
				}
				if bar < 4 && i%2 == 1 {
					continue
				}
				sc.Add(b0+float64(i)*0.25, 0.22, keys[i%len(keys)], v, "fmpluck", 0.42*math.Sin(float64(i)*1.3), 1.5)
			}
		}
		sc.Render(b, c)
	}, 0.44, 1.12).delay(0.75, 0.36, 0.2).rev(0.84, 0.3)

	radiance := mkStem(func(b *Buf, c *Ctx) {
		var sc Score
		for bar := 0; bar < 8; bar++ {
			ck := ch[bar]
			b0 := float64(bar) * 4
			sc.Chord(b0, 4.05, []int{ck[0] + 12, ck[1] + 12, ck[2] + 12, ck[3] + 12}, 0.46, "strings", 0, 0)
			if bar >= 4 {
				sc.Chord(b0, 4.1, []int{ck[0] + 12, ck[1] + 12, ck[2] + 12, ck[3] + 12}, 0.4, "choir", 0, 0)
				sc.Add(b0, 4.05, ck[3]+24, 0.32, "strings_hi", 0, 0)
			}
		}
		sc.AddDrum(0, 0.95, "thunder", -0.15, 1.1)
		sc.AddDrum(14.5, 0.7, "thunder", 0.3, 0.8)
		sc.AddDrum(16, 0.9, "thunder", 0.1, 1.0)
		sc.AddDrum(30.5, 0.85, "thunder", -0.2, 1.15)
		high := P("D6", "E6", "F6", "A6", "B6", "C7")
		Sprinkle(&sc, rng, 16, 31.75, 0.5, high, 0.2, "fmbell", 0.16, 0.28, 0.7, 2.0, 2.6)
		sc.Render(b, c)
		voiceSwell(b, c.At(28.5), c.Sec(2.4), 0.62, -0.6, 0.85, rng)
	}, 0.62, 1.0).rev(0.86, 0.32)

	return [4]StemDef{bed, pulse, life, radiance}
}
