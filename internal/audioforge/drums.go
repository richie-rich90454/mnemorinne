package audioforge

import (
	"math"
	"math/rand/v2"
)

type drumParams struct {
	ring                          float64
	fStart, fEnd, tauP, tauBody   float64
	overtone, tauOver             float64
	skinCut, tauSkin, skinGain    float64
	thumpCut, tauThump, thumpGain float64
	drive, amp                    float64
}

var (
	drumTaiko     = drumParams{ring: 1.1, fStart: 150, fEnd: 74, tauP: 0.035, tauBody: 0.30, overtone: 0.28, tauOver: 0.11, skinCut: 1100, tauSkin: 0.035, skinGain: 2.2, thumpCut: 150, tauThump: 0.09, thumpGain: 3.0, drive: 1.25, amp: 0.5}
	drumTaikoDeep = drumParams{ring: 1.6, fStart: 115, fEnd: 52, tauP: 0.05, tauBody: 0.48, overtone: 0.3, tauOver: 0.16, skinCut: 850, tauSkin: 0.045, skinGain: 2.4, thumpCut: 110, tauThump: 0.14, thumpGain: 3.6, drive: 1.35, amp: 0.55}
	drumFrame     = drumParams{ring: 0.5, fStart: 235, fEnd: 128, tauP: 0.022, tauBody: 0.15, overtone: 0.22, tauOver: 0.06, skinCut: 2000, tauSkin: 0.028, skinGain: 3.0, thumpCut: 200, tauThump: 0.045, thumpGain: 2.0, drive: 1.15, amp: 0.36}
	drumKick      = drumParams{ring: 0.6, fStart: 120, fEnd: 46, tauP: 0.03, tauBody: 0.17, overtone: 0.1, tauOver: 0.05, skinCut: 900, tauSkin: 0.012, skinGain: 1.2, thumpCut: 120, tauThump: 0.05, thumpGain: 2.0, drive: 1.3, amp: 0.5}
)

// voiceMembrane renders a pitched drum: a sine body with pitch drop, an
// overtone, filtered-noise skin slap and a low thump.
func voiceMembrane(dst *Buf, start int, vel, pan, pitch float64, p drumParams, rng *rand.Rand) {
	if pitch <= 0 {
		pitch = 1
	}
	ring := p.ring * pitch
	n := int(ring * SampleRate)
	if n <= 0 {
		return
	}
	sig := make([]float64, n)
	fs, fe := p.fStart*pitch, p.fEnd*pitch
	var lpSkin, lpThump biquad
	hasSkin := p.skinGain > 0
	if hasSkin {
		lpSkin.setLowpass(p.skinCut*pitch, 0.7)
	}
	hasThump := p.thumpGain > 0
	if hasThump {
		lpThump.setLowpass(p.thumpCut, 0.7)
	}
	dkBody := math.Exp(-1 / (SampleRate * p.tauBody * pitch))
	dkOver := math.Exp(-1 / (SampleRate * maxf(p.tauOver*pitch, 0.005)))
	dkSkin := math.Exp(-1 / (SampleRate * maxf(p.tauSkin, 0.002)))
	dkThump := math.Exp(-1 / (SampleRate * maxf(p.tauThump, 0.005)))
	eBody, eOver, eSkin, eThump := 1.0, 1.0, 1.0, 1.0
	ph := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		f := fe + (fs-fe)*math.Exp(-t/p.tauP)
		ph += twoPi * f / SampleRate
		x := eBody*math.Sin(ph) + p.overtone*eOver*math.Sin(1.52*ph)
		if hasSkin {
			x += p.skinGain * eSkin * lpSkin.process(rng.Float64()*2-1)
		}
		if hasThump {
			x += p.thumpGain * eThump * lpThump.process(rng.Float64()*2-1)
		}
		eBody *= dkBody
		eOver *= dkOver
		eSkin *= dkSkin
		eThump *= dkThump
		fade := n - i
		if fade < 1500 {
			x *= float64(fade) / 1500
		}
		sig[i] = softclip(x * p.drive)
	}
	addMono(dst, start, sig, pan, p.amp*vel)
}

// voiceShaker renders a filtered-noise shaker/hat. decay is the exponential
// decay constant in seconds.
func voiceShaker(dst *Buf, start int, vel, pan, decay float64, rng *rand.Rand) {
	if decay <= 0 {
		decay = 0.045
	}
	n := int((decay*7 + 0.03) * SampleRate)
	var hp, bp biquad
	hp.setHighpass(5200, 0.7)
	bp.setBandpass(7400, 1.2)
	dk := math.Exp(-1 / (SampleRate * decay))
	e := 1.0
	an := SampleRate * 12 / 1000
	sig := make([]float64, n)
	for i := 0; i < n; i++ {
		nz := rng.Float64()*2 - 1
		x := hp.process(nz)*0.6 + bp.process(nz)*0.7
		if i < an {
			x *= smoothstep(float64(i) / float64(an))
		}
		fade := n - i
		if fade < 800 {
			x *= float64(fade) / 800
		}
		sig[i] = x * e
		e *= dk
	}
	addMono(dst, start, sig, pan, 0.16*vel)
}

// voiceWood renders a woodblock / rim click.
func voiceWood(dst *Buf, start int, vel, pan, pitch float64, rng *rand.Rand) {
	if pitch <= 0 {
		pitch = 1
	}
	n := int(0.12 * SampleRate)
	sig := make([]float64, n)
	f1 := 880 * pitch
	f2 := 1310 * pitch
	var bp biquad
	bp.setBandpass(2200*pitch, 1.5)
	dk1 := math.Exp(-1 / (SampleRate * 0.022))
	dk2 := math.Exp(-1 / (SampleRate * 0.012))
	dkN := math.Exp(-1 / (SampleRate * 0.003))
	e1, e2, eN := 1.0, 1.0, 1.0
	for i := 0; i < n; i++ {
		x := math.Sin(twoPi*f1*float64(i)/SampleRate)*e1 + 0.5*math.Sin(twoPi*f2*float64(i)/SampleRate)*e2 +
			bp.process(rng.Float64()*2-1)*eN*2.0
		e1 *= dk1
		e2 *= dk2
		eN *= dkN
		fade := n - i
		if fade < 600 {
			x *= float64(fade) / 600
		}
		sig[i] = x * smoothstep(float64(i)/SampleRate/0.0015)
	}
	addMono(dst, start, sig, pan, 0.24*vel)
}

// voiceThunder renders a low rolling thunder rumble with a mid crackle and sub.
func voiceThunder(dst *Buf, start int, vel, pan, size float64, rng *rand.Rand) {
	if size <= 0 {
		size = 1
	}
	n := int(2.8 * size * SampleRate)
	gl, gr := PanGains(pan)
	var lpL, lpR, lpL2, lpR2, midL, midR biquad
	cut := 130 / size
	lpL.setLowpass(cut, 0.7)
	lpL2.setLowpass(cut, 0.7)
	lpR.setLowpass(cut, 0.7)
	lpR2.setLowpass(cut, 0.7)
	midL.setBandpass(480, 0.8)
	midR.setBandpass(520, 0.8)
	eR, dkR := 1.0, math.Exp(-1/(SampleRate*0.75*size))
	eC, dkC := 1.0, math.Exp(-1/(SampleRate*maxf(0.24*size, 0.05)))
	eS, dkS := 1.0, math.Exp(-1/(SampleRate*0.5*size))
	an := int(0.06 * SampleRate)
	sigL := make([]float64, n)
	sigR := make([]float64, n)
	ph := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		nl := rng.Float64()*2 - 1
		nr := rng.Float64()*2 - 1
		rumL := lpL2.process(lpL.process(nl)) * 9 * eR
		rumR := lpR2.process(lpR.process(nr)) * 9 * eR
		crack := 0.5 + 0.5*rng.Float64()
		cL := midL.process(nl) * 2.2 * eC * crack
		cR := midR.process(nr) * 2.2 * eC * crack
		ph += twoPi * (44 + 8*math.Exp(-t/(0.2*size))) / SampleRate
		sub := math.Sin(ph) * eS * 0.55
		wob := 0.75 + 0.25*math.Sin(twoPi*3.1*t)
		xL := rumL*wob + cL + sub
		xR := rumR*wob + cR + sub
		a := 1.0
		if i < an {
			a = smoothstep(float64(i) / float64(an))
		}
		fade := n - i
		if fade < 4000 {
			a *= float64(fade) / 4000
		}
		sigL[i] = softclip(xL*1.1) * a
		sigR[i] = softclip(xR*1.1) * a
		eR *= dkR
		eC *= dkC
		eS *= dkS
	}
	g := 0.5 * vel
	gl *= g
	gr *= g
	for i := 0; i < n; i++ {
		j := start + i
		if j < 0 {
			continue
		}
		if j >= len(dst.L) {
			break
		}
		dst.L[j] += sigL[i] * gl
		dst.R[j] += sigR[i] * gr
	}
}

// voiceCrackle renders a single ember/fire pop: a narrow band-passed noise blip.
func voiceCrackle(dst *Buf, start int, vel, pan, tone float64, rng *rand.Rand) {
	if tone <= 0 {
		tone = 1
	}
	fc := (900 + rng.Float64()*3300) * tone
	tau := 0.003 + rng.Float64()*0.012
	n := int(tau * 7 * SampleRate)
	if n < 64 {
		n = 64
	}
	var bp biquad
	bp.setBandpass(fc, 2.2)
	sig := make([]float64, n)
	dk := math.Exp(-1 / (SampleRate * tau))
	e := 1.0
	for i := 0; i < n; i++ {
		x := bp.process(rng.Float64()*2-1) * e * 9.0
		if i < 12 {
			x *= float64(i) / 12
		}
		fade := n - i
		if fade < 40 {
			x *= float64(fade) / 40
		}
		sig[i] = x
		e *= dk
	}
	addMono(dst, start, sig, pan, 0.22*vel)
}

// voiceSwell renders a noise riser that swells over dur seconds and decays
// into a cymbal-like wash.
func voiceSwell(dst *Buf, start int, dur, vel, pan, bright float64, rng *rand.Rand) {
	if dur <= 0 {
		dur = 2
	}
	if bright <= 0 {
		bright = 1
	}
	rel := 0.8 * bright
	n := int((dur + rel) * SampleRate)
	var hpL, hpR, lpL, lpR biquad
	hpL.setHighpass(2600/bright, 0.7)
	hpR = hpL
	lpL.setLowpass(9000, 0.7)
	lpR = lpL
	gl, gr := PanGains(pan)
	g := 0.2 * vel
	dk := math.Exp(-1 / (SampleRate * rel / 2.6))
	e := 1.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		var env float64
		if t < dur {
			x := t / dur
			env = x * x * (0.6 + 0.4*x)
		} else {
			env = e
			e *= dk
		}
		fade := n - i
		if fade < 900 {
			env *= float64(fade) / 900
		}
		l := hpL.process(rng.Float64()*2-1) * 0.6
		l = lpL.process(l)
		r := hpR.process(rng.Float64()*2-1) * 0.6
		r = lpR.process(r)
		j := start + i
		if j < 0 {
			continue
		}
		if j >= len(dst.L) {
			break
		}
		dst.L[j] += l * env * g * gl
		dst.R[j] += r * env * g * gr
	}
}

// addTexture adds a seamless, stationary filtered-noise texture covering the
// whole buffer (0..totalN) with periodic amplitude modulation. hp/lp are
// filter cutoffs in Hz (0 disables). lfoCycles are integer cycle counts over
// loopN so the modulation loops seamlessly.
func addTexture(dst *Buf, loopN int, rng *rand.Rand, level, hp, lp float64, lfoCycles []float64, depth float64) {
	totalN := len(dst.L)
	if totalN == 0 || loopN <= 0 {
		return
	}
	var hL, hR, lL, lR biquad
	if hp > 0 {
		hL.setHighpass(hp, 0.7)
		hR = hL
	} else {
		hL.b0 = 1
		hR.b0 = 1
	}
	if lp > 0 {
		lL.setLowpass(lp, 0.7)
		lR = lL
	} else {
		lL.b0 = 1
		lR.b0 = 1
	}
	// warm up filter state so the texture starts in steady state
	warm := SampleRate
	for i := 0; i < warm; i++ {
		hL.process(rng.Float64()*2 - 1)
		lL.process(0)
		hR.process(rng.Float64()*2 - 1)
		lR.process(0)
	}
	inv := 1 / float64(loopN)
	for i := 0; i < totalN; i++ {
		xl := lL.process(hL.process(rng.Float64()*2 - 1))
		xr := lR.process(hR.process(rng.Float64()*2 - 1))
		ph := float64(i%loopN) * inv
		m := 1.0
		if len(lfoCycles) > 0 && depth > 0 {
			s := 0.0
			for k, cyc := range lfoCycles {
				s += math.Sin(twoPi * (cyc*ph + 0.37*float64(k) + 0.11))
			}
			m += depth * s / float64(len(lfoCycles))
		}
		dst.L[i] += xl * level * m
		dst.R[i] += xr * level * m
	}
}

func maxf(a, b float64) float64 {
	if a > b {
		return a
	}
	return b
}

func b2f(b bool) float64 {
	if b {
		return 1
	}
	return 0
}
