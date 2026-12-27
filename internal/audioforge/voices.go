package audioforge

import (
	"math"
	"math/rand/v2"
)

const twoPi = 2 * math.Pi

func addMono(dst *Buf, start int, sig []float64, pan, gain float64) {
	gl, gr := PanGains(pan)
	gl *= gain
	gr *= gain
	for i, x := range sig {
		j := start + i
		if j < 0 {
			continue
		}
		if j >= len(dst.L) {
			break
		}
		dst.L[j] += x * gl
		dst.R[j] += x * gr
	}
}

type partial struct {
	ratio float64 // multiplier of f0
	amp   float64 // relative amplitude
	tau   float64 // exponential decay time constant (s)
}

// renderPartials sums exponentially decaying sine partials. If gate > 0 the
// signal is held for gate seconds then released with a cosine fade over rel
// seconds (buffer length must be >= gate+rel). Otherwise it rings for the
// whole buffer with a short cosine fade at the end.
func renderPartials(f0 float64, ps []partial, n int, gate, rel, attack float64) []float64 {
	sig := make([]float64, n)
	sum := 0.0
	for _, p := range ps {
		sum += p.amp
	}
	if sum == 0 || n <= 0 {
		return sig
	}
	gateN := int(gate * SampleRate)
	if gateN > n {
		gateN = n
	}
	for _, p := range ps {
		dt := f0 * p.ratio / SampleRate
		if dt <= 0 || dt >= 0.42 {
			continue
		}
		w := twoPi * dt
		amp := p.amp / sum
		dk := math.Exp(-1 / (SampleRate * p.tau))
		e := amp
		if gate > 0 {
			for i := 0; i < gateN; i++ {
				sig[i] += e * math.Sin(w*float64(i))
				e *= dk
			}
			relN := n - gateN
			for i := gateN; i < n; i++ {
				x := float64(i-gateN) / float64(relN)
				sig[i] += e * 0.5 * (1 + math.Cos(math.Pi*x)) * math.Sin(w*float64(i))
				e *= dk
			}
		} else {
			for i := 0; i < n; i++ {
				sig[i] += e * math.Sin(w*float64(i))
				e *= dk
			}
		}
	}
	an := int(attack * SampleRate)
	if an < 1 {
		an = 1
	}
	if an > n {
		an = n
	}
	for i := 0; i < an; i++ {
		sig[i] *= smoothstep(float64(i) / float64(an))
	}
	if gate <= 0 {
		fade := n / 6
		if fade > int(0.25*SampleRate) {
			fade = int(0.25 * SampleRate)
		}
		for j := 0; j < fade; j++ {
			sig[n-1-j] *= 0.5 * (1 - math.Cos(math.Pi*float64(j)/float64(fade)))
		}
	}
	return sig
}

// voicePiano is a soft felt piano: inharmonic decaying partials, two slightly
// detuned layers for width.
func voicePiano(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	rel := 0.45
	n := int((dur+rel)*SampleRate) + 1
	bright := 0.35 + 0.65*vel
	fscale := math.Pow(220/f, 0.35)
	var ps []partial
	for k := 1; k <= 14; k++ {
		fk := f * float64(k) * math.Sqrt(1+0.00038*float64(k*k))
		if fk > 8500 {
			break
		}
		amp := math.Pow(float64(k), -(2.25 - 1.05*bright))
		tau := (1.5 + 0.8*(1-vel)) * fscale / (1 + 0.36*float64(k-1))
		if opt > 0 {
			tau *= opt
		}
		ps = append(ps, partial{ratio: fk / f, amp: amp, tau: tau})
	}
	for layer := 0; layer < 2; layer++ {
		cents := -0.55 + 1.1*float64(layer)
		lpan := pan + 0.16*float64(2*layer-1)
		sig := renderPartials(f*math.Exp2(cents/1200), ps, n, dur, rel, 0.005)
		addMono(dst, start, sig, lpan, 0.30*vel)
	}
}

// voiceBell is a celesta / glockenspiel / music-box bell.
func voiceBell(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	R := 1.4
	if opt > 0 {
		R = opt
	}
	R *= math.Pow(523.25/f, 0.35) * (0.65 + 0.35*vel)
	ring := R * 3.4
	n := int(ring * SampleRate)
	if n > 6*SampleRate {
		n = 6 * SampleRate
	}
	ps := []partial{
		{1.0, 1.0, R},
		{2.0, 0.28, 0.60 * R},
		{2.76, 0.20, 0.42 * R},
		{4.0, 0.07, 0.30 * R},
		{5.40, 0.06, 0.20 * R},
		{8.93, 0.02, 0.10 * R},
	}
	for layer := 0; layer < 2; layer++ {
		cents := -0.5 + 1.0*float64(layer)
		lpan := pan + 0.12*float64(2*layer-1)
		sig := renderPartials(f*math.Exp2(cents/1200), ps, n, 0, 0, 0.0025)
		addMono(dst, start, sig, lpan, 0.21*vel)
	}
}

// voiceGlass is a glass marimba / glass bell with a mallet click and a slow
// beating twin partial.
func voiceGlass(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	R := 0.95
	if opt > 0 {
		R = opt
	}
	R *= math.Pow(440/f, 0.3) * (0.7 + 0.3*vel)
	n := int(math.Min(R*3.0, 5.0) * SampleRate)
	ps := []partial{
		{1.0, 1.0, R},
		{1.0035, 0.30, 1.6 * R},
		{2.0, 0.10, 0.50 * R},
		{2.76, 0.28, 0.42 * R},
		{5.40, 0.10, 0.22 * R},
		{8.93, 0.035, 0.10 * R},
	}
	sig := renderPartials(f, ps, n, 0, 0, 0.003)
	cn := SampleRate * 12 / 1000
	var bp biquad
	bp.setBandpass(math.Min(3200, 4*f), 2.5)
	for i := 0; i < cn && i < n; i++ {
		t := float64(i) / SampleRate
		sig[i] += bp.process(rng.Float64()*2-1) * math.Exp(-t/0.0025) * 1.1
	}
	addMono(dst, start, sig, pan, 0.24*vel)
}

// voiceMarimba is a wooden/stone marimba with a strong 4th-harmonic partial
// and a mallet click.
func voiceMarimba(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	R := 0.62
	if opt > 0 {
		R = opt
	}
	R *= math.Pow(330/f, 0.35) * (0.65 + 0.35*vel)
	n := int(math.Min(R*3.4, 3.0) * SampleRate)
	ps := []partial{
		{1.0, 1.0, R},
		{3.93, 0.26, 0.20 * R},
		{9.2, 0.07, 0.06 * R},
	}
	sig := renderPartials(f, ps, n, 0, 0, 0.002)
	cn := SampleRate * 14 / 1000
	var bp biquad
	bp.setBandpass(1200, 1.5)
	for i := 0; i < cn && i < n; i++ {
		t := float64(i) / SampleRate
		sig[i] += bp.process(rng.Float64()*2-1) * math.Exp(-t/0.004) * 1.5
	}
	addMono(dst, start, sig, pan, 0.30*vel)
}

// voicePluck is an additive harp / plucked string. opt scales the decay time.
func voicePluck(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	R := 1.8
	if opt > 0 {
		R = opt
	}
	R *= math.Pow(330/f, 0.42) * (0.55 + 0.45*vel)
	ring := math.Min(R*2.2, 5.0)
	n := int(ring * SampleRate)
	pos := 0.235
	var ps []partial
	for k := 1; k <= 16; k++ {
		if f*float64(k) > 9000 {
			break
		}
		a := math.Abs(math.Sin(math.Pi*float64(k)*pos)) / math.Pow(float64(k), 1.12)
		tau := R / (1 + 0.3*float64(k-1))
		ps = append(ps, partial{float64(k), a, tau})
	}
	for layer := 0; layer < 2; layer++ {
		cents := -0.6 + 1.2*float64(layer)
		lpan := pan + 0.18*float64(2*layer-1)
		sig := renderPartials(f*math.Exp2(cents/1200), ps, n, 0, 0, 0.004)
		addMono(dst, start, sig, lpan, 0.24*vel)
	}
}

// voiceFM is a two-operator FM voice with decaying index and amplitude.
func voiceFM(dst *Buf, start int, f, dur, vel, pan, ratio, ring, attack, idxMax, idxTau float64, rng *rand.Rand) {
	n := int((dur + ring*1.5) * SampleRate)
	if n <= 0 {
		return
	}
	tauOut := ring * 0.36 * (0.75 + 0.5*(1-vel))
	dk := math.Exp(-1 / (SampleRate * tauOut))
	dkI := math.Exp(-1 / (SampleRate * idxTau))
	env := 1.0
	idx := idxMax * (0.35 + 0.65*vel)
	wc := twoPi * f / SampleRate
	wm := wc * ratio
	pc, pm := 0.0, 0.0
	sig := make([]float64, n)
	for i := 0; i < n; i++ {
		sig[i] = env * math.Sin(pc+idx*math.Sin(pm))
		pc += wc
		if pc > twoPi {
			pc -= twoPi
		}
		pm += wm
		if pm > twoPi {
			pm -= twoPi
		}
		env *= dk
		idx *= dkI
	}
	an := int(attack * SampleRate)
	if an < 1 {
		an = 1
	}
	for i := 0; i < an && i < n; i++ {
		sig[i] *= smoothstep(float64(i) / float64(an))
	}
	fade := int(ring * 0.5 * SampleRate)
	if fade > n {
		fade = n
	}
	for j := 0; j < fade; j++ {
		sig[n-1-j] *= 0.5 * (1 - math.Cos(math.Pi*float64(j)/float64(fade)))
	}
	addMono(dst, start, sig, pan, 0.22*vel)
}

// voiceFMLead is a sustaining two-operator FM lead (reed / electric-piano
// like): short attack, decay to a sustain level, hold, then cosine release.
func voiceFMLead(dst *Buf, start int, f, dur, vel, pan, ratio, attack, sustain, release float64, rng *rand.Rand) {
	n := int((dur+release)*SampleRate) + 2
	if n <= 0 {
		return
	}
	sig := make([]float64, n)
	wc := twoPi * f / SampleRate
	wm := wc * ratio
	pc, pm := 0.0, 0.0
	idx := 1.5 * (0.4 + 0.6*vel)
	idxSus := idx * 0.35
	dkI := math.Exp(-1 / (SampleRate * 0.35))
	dec := math.Exp(-1 / (SampleRate * 0.6))
	level := 1.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		env := level
		if t < attack {
			env *= smoothstep(t / attack)
		}
		if t > dur {
			x := (t - dur) / release
			if x >= 1 {
				break
			}
			env *= 0.5 * (1 + math.Cos(math.Pi*x))
		}
		sig[i] = env * math.Sin(pc+idx*math.Sin(pm))
		pc += wc
		if pc > twoPi {
			pc -= twoPi
		}
		pm += wm
		if pm > twoPi {
			pm -= twoPi
		}
		level = sustain + (level-sustain)*dec
		idx = idxSus + (idx-idxSus)*dkI
	}
	addMono(dst, start, sig, pan, 0.22*vel)
}

// voiceFlute is a breathy wooden flute with vibrato, breath noise and a chiff.
func voiceFlute(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	rel := 0.16
	n := int((dur+rel)*SampleRate) + 2
	sig := make([]float64, n)
	ph := 0.0
	vibPh := rng.Float64() * twoPi
	vibRate := 4.9 + 0.4*rng.Float64()
	vibInc := twoPi * vibRate / SampleRate
	var br, air biquad
	br.setBandpass(f, 5.0)
	air.setHighpass(3200, 0.7)
	airGain := 0.07
	brGain := 1.5
	if opt > 0 {
		brGain *= opt
		airGain *= opt
	}
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		vd := 0.0
		if t > 0.22 {
			vd = smoothstep((t-0.22)/0.4) * 0.0045
		}
		dt := f * (1 + vd*math.Sin(vibPh)) / SampleRate
		vibPh += vibInc
		tone := math.Sin(twoPi*ph) + 0.26*math.Sin(twoPi*2*ph+0.3) + 0.10*math.Sin(twoPi*3*ph+0.6) + 0.035*math.Sin(twoPi*4*ph)
		nz := rng.Float64()*2 - 1
		breath := br.process(nz)*brGain + air.process(nz)*airGain
		chiff := 0.0
		if t < 0.08 {
			chiff = 1 - t/0.08
		}
		env := adsrEnv(t, 0.085, 0.25, 0.86, rel, dur)
		sig[i] = (tone + breath*(1+chiff*2.2)) * env
		ph += dt
		if ph >= 1 {
			ph -= 1
		}
	}
	addMono(dst, start, sig, pan, 0.24*vel)
}

// voiceBass is a warm low bass: sine fundamental, soft octave and filtered saw.
func voiceBass(dst *Buf, start int, f, dur, vel, pan, opt float64, rng *rand.Rand) {
	rel := 0.14
	n := int((dur+rel)*SampleRate) + 1
	if n <= 0 {
		return
	}
	ks := 0.6
	if opt > 0 {
		ks = opt
	}
	sig := make([]float64, n)
	ph := 0.0
	dt := f / SampleRate
	var lp biquad
	lp.setLowpass(clamp(f*7, 260, 1000), 0.8)
	a2 := 0.25 * ks
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		env := adsrEnv(t, 0.018, 0.25, 0.88, rel, dur)
		sv := sawBLEP(ph, dt)
		x := (math.Sin(twoPi*ph)+a2*math.Sin(twoPi*2*ph))*0.62 + lp.process(sv)*(0.25+0.5*ks)
		sig[i] = softclip(x*1.25) * env
		ph += dt
		if ph >= 1 {
			ph -= 1
		}
	}
	addMono(dst, start, sig, pan, 0.34*vel)
}

type formant struct{ freq, q, gain float64 }

type ensParams struct {
	voices    int
	detune    float64
	triMix    float64
	cutoff    float64
	minCut    float64
	cutoffEnv float64
	q         float64
	attack    float64
	decay     float64
	sustain   float64
	release   float64
	vibRate   float64
	vibCents  float64
	vibDelay  float64
	breath    float64
	amp       float64
	width     float64
	formants  []formant
}

var (
	formantsAh = []formant{{700, 7, 0.55}, {1150, 9, 0.36}, {2900, 12, 0.14}}
	formantsOh = []formant{{450, 6, 0.60}, {850, 8, 0.30}, {2830, 11, 0.10}}
	formantsOo = []formant{{340, 6, 0.70}, {750, 8, 0.24}, {2500, 10, 0.07}}

	ensPad        = ensParams{voices: 5, detune: 16, triMix: 0.5, cutoff: 900, minCut: 2.2, q: 0.6, attack: 1.0, release: 2.2, amp: 0.17, width: 0.75}
	ensPadAir     = ensParams{voices: 6, detune: 15, triMix: 0.3, cutoff: 1900, minCut: 2.4, q: 0.6, attack: 1.6, release: 2.6, amp: 0.15, width: 0.8}
	ensLowStrings = ensParams{voices: 6, detune: 13, triMix: 0.2, cutoff: 1050, minCut: 2.2, q: 0.7,
		attack: 0.55, decay: 0.5, sustain: 0.9, release: 1.3, vibRate: 5.0, vibCents: 5, vibDelay: 0.25, amp: 0.17, width: 0.75}
	ensStrings = ensParams{voices: 6, detune: 17, triMix: 0.15, cutoff: 2400, minCut: 2.6, q: 0.7,
		attack: 0.3, decay: 0.5, sustain: 0.86, release: 0.6, vibRate: 5.3, vibCents: 7, vibDelay: 0.18, amp: 0.15, width: 0.8}
	ensHighStrings = ensParams{voices: 6, detune: 14, triMix: 0.25, cutoff: 3600, minCut: 2.6, q: 0.6,
		attack: 0.45, decay: 0.6, sustain: 0.88, release: 0.8, vibRate: 5.5, vibCents: 8, vibDelay: 0.2, amp: 0.12, width: 0.85}
	ensChoirAh = ensParams{voices: 6, detune: 15, triMix: 0.1, cutoff: 2000, minCut: 2.8, q: 0.6,
		attack: 0.45, decay: 0.6, sustain: 0.9, release: 0.9, vibRate: 5.0, vibCents: 13, vibDelay: 0.3, breath: 0.035, amp: 0.17, width: 0.7, formants: formantsAh}
	ensChoirOo = ensParams{voices: 6, detune: 14, triMix: 0.15, cutoff: 1700, minCut: 2.8, q: 0.6,
		attack: 0.6, decay: 0.6, sustain: 0.92, release: 1.0, vibRate: 4.9, vibCents: 11, vibDelay: 0.35, breath: 0.03, amp: 0.18, width: 0.7, formants: formantsOo}
	ensChoirOh = ensParams{voices: 6, detune: 15, triMix: 0.1, cutoff: 1900, minCut: 2.8, q: 0.6,
		attack: 0.45, decay: 0.6, sustain: 0.9, release: 0.9, vibRate: 5.0, vibCents: 12, vibDelay: 0.3, breath: 0.03, amp: 0.17, width: 0.7, formants: formantsOh}
	ensBrass = ensParams{voices: 3, detune: 8, triMix: 0, cutoff: 240, minCut: 1.25, cutoffEnv: 1400, q: 1.1,
		attack: 0.085, decay: 0.28, sustain: 0.82, release: 0.3, vibRate: 4.8, vibCents: 4, vibDelay: 0.3, amp: 0.17, width: 0.45}
	ensHorn = ensParams{voices: 3, detune: 6, triMix: 0.05, cutoff: 380, minCut: 1.8, cutoffEnv: 650, q: 0.9,
		attack: 0.06, decay: 0.2, sustain: 0.85, release: 0.25, vibRate: 4.7, vibCents: 5, vibDelay: 0.25, amp: 0.18, width: 0.3}
	ensBrassBright = ensParams{voices: 4, detune: 10, triMix: 0, cutoff: 420, minCut: 1.5, cutoffEnv: 2100, q: 1.1,
		attack: 0.06, decay: 0.3, sustain: 0.85, release: 0.35, vibRate: 5.0, vibCents: 4, vibDelay: 0.3, amp: 0.16, width: 0.6}
)

// voiceEnsemble is a detuned multi-oscillator ensemble (pads, strings, choir,
// brass) with vibrato, envelope-modulated lowpass and optional formant bank.
func voiceEnsemble(dst *Buf, start int, f, dur, vel, pan float64, p ensParams, rng *rand.Rand) {
	dur = math.Max(dur, 0.05)
	n := int((dur+p.release)*SampleRate) + 2
	if n <= 0 {
		return
	}
	tmpL := make([]float64, n)
	tmpR := make([]float64, n)
	vg := 1 / math.Sqrt(float64(p.voices))
	for v := 0; v < p.voices; v++ {
		frac := 0.5
		if p.voices > 1 {
			frac = float64(v) / float64(p.voices-1)
		}
		cents := (frac - 0.5) * p.detune
		if p.detune > 0 {
			cents += (rng.Float64() - 0.5) * p.detune * 0.2
		}
		fv := f * math.Exp2(cents/1200)
		gl, gr := PanGains(pan + (frac-0.5)*2*p.width)
		gl *= vg
		gr *= vg
		ph := rng.Float64()
		dtBase := fv / SampleRate
		vibInc := twoPi * p.vibRate * (1 + 0.08*(rng.Float64()-0.5)) / SampleRate
		vibPh := rng.Float64() * twoPi
		vibDepth := p.vibCents / 1200 * math.Ln2
		for i := 0; i < n; i++ {
			dt := dtBase
			if vibDepth > 0 {
				t := float64(i) / SampleRate
				if t > p.vibDelay {
					dt *= 1 + vibDepth*smoothstep((t-p.vibDelay)/0.35)*math.Sin(vibPh)
				}
				vibPh += vibInc
				if vibPh > twoPi {
					vibPh -= twoPi
				}
			}
			sv := sawBLEP(ph, dt)
			if p.triMix > 0 {
				sv = (1-p.triMix)*sv + p.triMix*tri(ph)
			}
			if p.breath > 0 {
				sv += p.breath * (rng.Float64()*2 - 1)
			}
			ph += dt
			if ph >= 1 {
				ph -= 1
			}
			tmpL[i] += sv * gl
			tmpR[i] += sv * gr
		}
	}
	env := make([]float64, n)
	for i := 0; i < n; i++ {
		env[i] = adsrEnv(float64(i)/SampleRate, p.attack, p.decay, p.sustain, p.release, dur)
	}
	base := math.Max(p.cutoff, f*p.minCut)
	var fscale float64
	if len(p.formants) > 0 {
		fscale = clamp(math.Pow(f/261.6, 0.28), 0.9, 1.9)
	}
	for ch := 0; ch < 2; ch++ {
		buf := tmpL
		if ch == 1 {
			buf = tmpR
		}
		var lp biquad
		lp.setLowpass(base, p.q)
		var fm []biquad
		if len(p.formants) > 0 {
			fm = make([]biquad, len(p.formants))
			for k, ff := range p.formants {
				fm[k].setBandpass(ff.freq*fscale, ff.q)
			}
		}
		for i := 0; i < n; i++ {
			if p.cutoffEnv > 0 && i%32 == 0 {
				lp.setLowpass(base+p.cutoffEnv*env[i], p.q)
			}
			y := lp.process(buf[i])
			if len(p.formants) > 0 {
				out := 0.42 * y
				for k := range fm {
					out += 0.95 * p.formants[k].gain * fm[k].process(y)
				}
				y = out
			}
			buf[i] = y * env[i]
		}
	}
	g := p.amp * vel
	gl, gr := PanGains(pan)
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
		dst.L[j] += tmpL[i] * gl
		dst.R[j] += tmpR[i] * gr
	}
}
