package gamecore

import "math"

// Trial simulation constants shared by the Go simulator and the TypeScript client.
const (
	TickRate        = 240
	Ticks           = 14400
	InputBytes      = (Ticks + 7) / 8
	PlayfieldHeight = 720
	PlayerX         = 160.0
	ScrollSpeed     = 5.0
	Lift            = 0.055
	Gravity         = 0.035
	Drag            = 0.99
	MaxVy           = 7.5
	MinY            = 24.0
	MaxY            = 696.0
	StartY          = 360.0
	SpawnPeriod     = 54
	SpawnAhead      = 1200.0
	CollectDX       = 30.0
	CollectDY       = 38.0
	BasePoints      = 10
)

// TrialResult is the outcome of simulating a 60-second Trial input sequence.
type TrialResult struct {
	Score          int            `json:"score"`
	Collected      int            `json:"collected"`
	Missed         int            `json:"missed"`
	ReactionCounts map[string]int `json:"reactionCounts"`
	FinalY         float64        `json:"finalY"`
}

type trialOrb struct {
	worldX  float64
	y       float64
	element string
}

// SimulateTrial deterministically replays a 60-second Trial from its seed and packed input bits.
// Bit i (LSB-first: inputs[i/8]>>(i%8)&1) is 1 when soar is held on tick i+1. Missing bytes read as
// zero bits; bits past Ticks are ignored. A seed of 0 is treated as 1.
func SimulateTrial(seed uint32, inputs []byte) TrialResult {
	if seed == 0 {
		seed = 1
	}
	rng := seed
	next := func() uint32 {
		rng ^= rng << 13
		rng ^= rng >> 17
		rng ^= rng << 5
		return rng
	}

	orbs := make([]trialOrb, 0, Ticks/SpawnPeriod+1)
	res := TrialResult{ReactionCounts: make(map[string]int)}
	y := StartY
	vy := 0.0
	aura := ""

	for i := 0; i < Ticks; i++ {
		tick := i + 1

		if tick%SpawnPeriod == 0 {
			y0 := 48 + float64(next()%624)
			elem := Elements[next()%uint32(len(Elements))]
			orbs = append(orbs, trialOrb{
				worldX:  float64(tick)*ScrollSpeed + SpawnAhead,
				y:       y0,
				element: elem,
			})
		}

		held := false
		if i/8 < len(inputs) {
			held = inputs[i/8]&(1<<(uint(i)%8)) != 0
		}
		if held {
			vy -= Lift
		} else {
			vy += Gravity
		}
		vy *= Drag
		if vy < -MaxVy {
			vy = -MaxVy
		} else if vy > MaxVy {
			vy = MaxVy
		}
		y += vy
		if y < MinY {
			y = MinY
			vy = 0
		} else if y > MaxY {
			y = MaxY
			vy = 0
		}

		playerWorldX := PlayerX + float64(tick)*ScrollSpeed
		kept := orbs[:0]
		for _, o := range orbs {
			dx := o.worldX - playerWorldX
			if math.Abs(dx) <= CollectDX && math.Abs(o.y-y) <= CollectDY {
				res.Score += BasePoints
				res.Collected++
				if aura == "" {
					aura = o.element
				} else if name, ok := ReactionFor(aura, o.element); ok {
					res.Score += TrialBonuses[name]
					res.ReactionCounts[name]++
					aura = o.element
				}
				continue
			}
			if dx < -CollectDX {
				res.Missed++
				continue
			}
			kept = append(kept, o)
		}
		orbs = kept
	}

	res.FinalY = y
	return res
}

// VerifyTrial simulates inputs and reports whether they are at least InputBytes long and
// reproduce claimedScore. The returned result is always the server-verified simulation.
func VerifyTrial(seed uint32, inputs []byte, claimedScore int) (TrialResult, bool) {
	res := SimulateTrial(seed, inputs)
	ok := len(inputs) >= InputBytes && res.Score == claimedScore
	return res, ok
}

// PackBits packs one bit per tick LSB-first: bit i goes to out[i/8] bit i%8.
func PackBits(bits []bool) []byte {
	out := make([]byte, (len(bits)+7)/8)
	for i, b := range bits {
		if b {
			out[i/8] |= 1 << (uint(i) % 8)
		}
	}
	return out
}

// UnpackBits decodes the first n bits LSB-first from packed Trial input bytes.
// Bits whose backing byte is missing read as false.
func UnpackBits(inputs []byte, n int) []bool {
	if n <= 0 {
		return []bool{}
	}
	out := make([]bool, n)
	for i := 0; i < n; i++ {
		if i/8 < len(inputs) {
			out[i] = inputs[i/8]&(1<<(uint(i)%8)) != 0
		}
	}
	return out
}
