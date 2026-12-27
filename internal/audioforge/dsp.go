package audioforge

import "math"

const SampleRate = 44100

// Buf is a stereo float64 audio buffer.
type Buf struct {
	L, R []float64
}

func NewBuf(n int) *Buf {
	return &Buf{L: make([]float64, n), R: make([]float64, n)}
}

func (b *Buf) Len() int { return len(b.L) }

func (b *Buf) Add(i int, l, r float64) {
	if i < 0 || i >= len(b.L) {
		return
	}
	b.L[i] += l
	b.R[i] += r
}

func (b *Buf) AddBuf(o *Buf, g float64) {
	for i := range b.L {
		b.L[i] += o.L[i] * g
		b.R[i] += o.R[i] * g
	}
}

func (b *Buf) Scale(g float64) {
	for i := range b.L {
		b.L[i] *= g
		b.R[i] *= g
	}
}

func (b *Buf) Peak() float64 {
	p := 0.0
	for i := range b.L {
		if a := math.Abs(b.L[i]); a > p {
			p = a
		}
		if a := math.Abs(b.R[i]); a > p {
			p = a
		}
	}
	return p
}

func (b *Buf) RMS() float64 {
	if len(b.L) == 0 {
		return 0
	}
	s := 0.0
	for i := range b.L {
		s += b.L[i]*b.L[i] + b.R[i]*b.R[i]
	}
	return math.Sqrt(s / float64(2*len(b.L)))
}

// PanGains returns constant-power gains for pan in [-1, 1].
func PanGains(pan float64) (float64, float64) {
	if pan < -1 {
		pan = -1
	}
	if pan > 1 {
		pan = 1
	}
	a := (pan + 1) * math.Pi / 4
	return math.Cos(a), math.Sin(a)
}

func clamp(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func smoothstep(x float64) float64 {
	if x <= 0 {
		return 0
	}
	if x >= 1 {
		return 1
	}
	return x * x * (3 - 2*x)
}

func midiHz(key int) float64 {
	return 440 * math.Exp2(float64(key-69)/12)
}

func softclip(x float64) float64 {
	return math.Tanh(x)
}

// adsrEnv is a smooth gate envelope: attack (smoothstep), decay to sustain,
// hold until dur, then cosine release over release seconds.
func adsrEnv(t, attack, decay, sustain, release, dur float64) float64 {
	if t < 0 {
		return 0
	}
	var e float64
	switch {
	case t < attack:
		e = smoothstep(t / attack)
	case decay > 0 && t < attack+decay:
		e = 1 - (1-sustain)*smoothstep((t-attack)/decay)
	default:
		e = sustain
		if decay <= 0 {
			e = 1
		}
	}
	if t > dur {
		x := (t - dur) / release
		if x <= 0 {
			return e
		}
		if x >= 1 {
			return 0
		}
		e *= 0.5 * (1 + math.Cos(math.Pi*x))
	}
	return e
}

// biquad is a transposed direct form II biquad filter.
type biquad struct {
	b0, b1, b2, a1, a2 float64
	z1, z2             float64
}

func (q *biquad) setLowpass(freq, qq float64) {
	freq = clamp(freq, 20, SampleRate*0.45)
	w0 := 2 * math.Pi * freq / SampleRate
	cs, sn := math.Cos(w0), math.Sin(w0)
	alpha := sn / (2 * qq)
	a0 := 1 + alpha
	q.b0 = (1 - cs) / 2 / a0
	q.b1 = (1 - cs) / a0
	q.b2 = q.b0
	q.a1 = -2 * cs / a0
	q.a2 = (1 - alpha) / a0
}

func (q *biquad) setHighpass(freq, qq float64) {
	freq = clamp(freq, 20, SampleRate*0.45)
	w0 := 2 * math.Pi * freq / SampleRate
	cs, sn := math.Cos(w0), math.Sin(w0)
	alpha := sn / (2 * qq)
	a0 := 1 + alpha
	q.b0 = (1 + cs) / 2 / a0
	q.b1 = -(1 + cs) / a0
	q.b2 = q.b0
	q.a1 = -2 * cs / a0
	q.a2 = (1 - alpha) / a0
}

// setBandpass configures a constant 0 dB peak-gain bandpass.
func (q *biquad) setBandpass(freq, qq float64) {
	freq = clamp(freq, 20, SampleRate*0.45)
	w0 := 2 * math.Pi * freq / SampleRate
	cs, sn := math.Cos(w0), math.Sin(w0)
	alpha := sn / (2 * qq)
	a0 := 1 + alpha
	q.b0 = alpha / a0
	q.b1 = 0
	q.b2 = -alpha / a0
	q.a1 = -2 * cs / a0
	q.a2 = (1 - alpha) / a0
}

func (q *biquad) process(x float64) float64 {
	y := q.b0*x + q.z1
	q.z1 = q.b1*x - q.a1*y + q.z2
	q.z2 = q.b2*x - q.a2*y
	return y
}

// sawBLEP is a polyBLEP band-limited sawtooth, amplitude -1..1.
func sawBLEP(p, dt float64) float64 {
	v := 2*p - 1
	if p < dt {
		x := p / dt
		v -= x + x - x*x - 1
	} else if p > 1-dt {
		x := (p - 1) / dt
		v -= x*x + x + x + 1
	}
	return v
}

// tri is a triangle wave aligned with sawBLEP (starts at -1, peak at 0.5).
func tri(p float64) float64 {
	return 1 - 4*math.Abs(p-0.5)
}
