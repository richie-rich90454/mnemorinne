package audioforge

// Freeverb-style reverb: 8 parallel damped comb filters + 4 series allpasses per
// channel, with the right channel's delay lines offset for stereo spread.
var (
	combTune    = [8]int{1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617}
	allpassTune = [4]int{556, 441, 341, 225}
)

const (
	stereoSpread = 23
	revFixedGain = 0.015
	revWetScale  = 2.4
)

type revComb struct {
	buf   []float64
	idx   int
	store float64
}

type revAllpass struct {
	buf []float64
	idx int
}

// addReverb mixes a stereo reverb of b (send level 0..1) back into b in place.
// room is 0..1 (decay length), damp is 0..1 (high-frequency absorption).
func addReverb(b *Buf, send, room, damp float64) {
	n := len(b.L)
	if n == 0 || send <= 0 {
		return
	}
	if room > 0.9 {
		room = 0.9
	}
	fb := room*0.28 + 0.7
	d1 := clamp(damp*0.4, 0, 0.85)
	d2 := 1 - d1

	var cL, cR [8]revComb
	var aL, aR [4]revAllpass
	for i := range cL {
		cL[i].buf = make([]float64, combTune[i])
		cR[i].buf = make([]float64, combTune[i]+stereoSpread)
	}
	for i := range aL {
		aL[i].buf = make([]float64, allpassTune[i])
		aR[i].buf = make([]float64, allpassTune[i]+stereoSpread)
	}

	gain := revFixedGain * send
	for i := 0; i < n; i++ {
		in := (b.L[i] + b.R[i]) * gain
		var outL, outR float64
		for c := range cL {
			cl := &cL[c]
			o := cl.buf[cl.idx]
			cl.store = o*d2 + cl.store*d1
			cl.buf[cl.idx] = in + cl.store*fb
			cl.idx++
			if cl.idx == len(cl.buf) {
				cl.idx = 0
			}
			outL += o

			cr := &cR[c]
			o = cr.buf[cr.idx]
			cr.store = o*d2 + cr.store*d1
			cr.buf[cr.idx] = in + cr.store*fb
			cr.idx++
			if cr.idx == len(cr.buf) {
				cr.idx = 0
			}
			outR += o
		}
		for a := range aL {
			al := &aL[a]
			bo := al.buf[al.idx]
			al.buf[al.idx] = outL + bo*0.5
			al.idx++
			if al.idx == len(al.buf) {
				al.idx = 0
			}
			outL = bo - outL

			ar := &aR[a]
			bo = ar.buf[ar.idx]
			ar.buf[ar.idx] = outR + bo*0.5
			ar.idx++
			if ar.idx == len(ar.buf) {
				ar.idx = 0
			}
			outR = bo - outR
		}
		b.L[i] += outL * revWetScale
		b.R[i] += outR * revWetScale
	}
}

// addPingPongDelay adds a tempo-synced ping-pong echo in place.
func addPingPongDelay(b *Buf, delay int, fb, mix float64) {
	n := len(b.L)
	if delay <= 0 || mix <= 0 || n == 0 {
		return
	}
	dA := make([]float64, delay)
	dB := make([]float64, delay)
	idx := 0
	for i := 0; i < n; i++ {
		a := dA[idx]
		c := dB[idx]
		in := (b.L[i] + b.R[i]) * 0.5
		dA[idx] = in + c*fb
		dB[idx] = a
		b.L[i] += a * mix
		b.R[i] += c * mix
		idx++
		if idx == delay {
			idx = 0
		}
	}
}
