package gamecore

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"flag"
	"math"
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"
)

func TestReactionTable(t *testing.T) {
	cases := []struct {
		first, second, want string
	}{
		{"pyra", "aqua", "Steamburst"},
		{"aqua", "pyra", "Steamburst"},
		{"pyra", "glacia", "Frostburn"},
		{"glacia", "pyra", "Frostburn"},
		{"voltis", "pyra", "Sparkflare"},
		{"pyra", "voltis", "Sparkflare"},
		{"voltis", "glacia", "Chillshock"},
		{"glacia", "voltis", "Chillshock"},
		{"voltis", "aqua", "Voltflow"},
		{"aqua", "voltis", "Voltflow"},
		{"aero", "pyra", "Galeweave"},
		{"aero", "aqua", "Galeweave"},
		{"aero", "voltis", "Galeweave"},
		{"aero", "glacia", "Galeweave"},
		{"terra", "pyra", "Stoneguard"},
		{"terra", "aqua", "Stoneguard"},
		{"terra", "voltis", "Stoneguard"},
		{"terra", "glacia", "Stoneguard"},
		{"pyra", "flora", "Wildfire"},
		{"flora", "pyra", "Wildfire"},
		{"aqua", "glacia", "Icebind"},
		{"glacia", "aqua", "Icebind"},
		{"aqua", "flora", "Lifeburst"},
		{"flora", "aqua", "Lifeburst"},
		{"flora", "voltis", "Growthspark"},
		{"voltis", "flora", "Growthspark"},
	}
	if len(trialReactions) != len(cases) {
		t.Fatalf("reaction table has %d entries, want %d", len(trialReactions), len(cases))
	}
	for _, c := range cases {
		got, ok := ReactionFor(c.first, c.second)
		if !ok || got != c.want {
			t.Errorf("ReactionFor(%q, %q) = %q, %v; want %q, true", c.first, c.second, got, ok, c.want)
		}
		if bonus, ok := TrialBonuses[got]; !ok || bonus <= 0 {
			t.Errorf("missing bonus for %q", got)
		}
	}

	// Asymmetric pairs only work in the listed order.
	for _, pair := range [][2]string{
		{"pyra", "aero"},
		{"aqua", "aero"},
		{"tera", "pyra"},
		{"terra", "aero"},
		{"aero", "terra"},
		{"terra", "flora"},
		{"pyra", "terra"},
		{"aqua", "terra"},
		{"flora", "terra"},
		{"pyra", "pyra"},
		{"", "pyra"},
	} {
		if name, ok := ReactionFor(pair[0], pair[1]); ok {
			t.Errorf("ReactionFor(%q, %q) = %q, want no reaction", pair[0], pair[1], name)
		}
	}

	// Case-insensitive helper lookup.
	if name, ok := ReactionFor("PYRA", " Aqua "); !ok || name != "Steamburst" {
		t.Errorf("case-insensitive ReactionFor failed: %q %v", name, ok)
	}

	wantBonuses := map[string]int{
		"Steamburst": 30, "Frostburn": 30, "Sparkflare": 40, "Wildfire": 25,
		"Lifeburst": 25, "Icebind": 20, "Voltflow": 25, "Chillshock": 25,
		"Growthspark": 30, "Galeweave": 20, "Stoneguard": 20,
	}
	if !reflect.DeepEqual(TrialBonuses, wantBonuses) {
		t.Errorf("TrialBonuses = %v, want %v", TrialBonuses, wantBonuses)
	}
}

func TestElementsOrder(t *testing.T) {
	want := []string{"pyra", "aqua", "voltis", "flora", "glacia", "terra", "aero"}
	if !reflect.DeepEqual(Elements, want) {
		t.Fatalf("Elements = %v, want %v", Elements, want)
	}
}

func TestPackUnpackBits(t *testing.T) {
	bits := []bool{true, false, true, true, false, false, false, true, true, false, true}
	packed := PackBits(bits)
	if len(packed) != 2 {
		t.Fatalf("len(packed) = %d, want 2", len(packed))
	}
	if packed[0] != 0b10001101 || packed[1] != 0b00000101 {
		t.Fatalf("packed = %08b %08b", packed[0], packed[1])
	}
	if got := UnpackBits(packed, len(bits)); !reflect.DeepEqual(got, bits) {
		t.Fatalf("UnpackBits roundtrip = %v, want %v", got, bits)
	}
	got := UnpackBits([]byte{0x01}, 16)
	if !got[0] || got[8] {
		t.Fatalf("UnpackBits missing-byte handling = %v", got[:9])
	}
	if n := len(UnpackBits(nil, 0)); n != 0 {
		t.Fatalf("UnpackBits(nil, 0) len = %d", n)
	}
}

func TestDailySeed(t *testing.T) {
	day := time.Date(2025, 12, 27, 12, 0, 0, 0, time.UTC)
	if got := SeedForDate(day); got == 0 {
		t.Fatal("SeedForDate returned 0")
	}
	// Same UTC calendar day in another zone is the same seed.
	zone := time.FixedZone("UTC-5", -5*3600)
	sameInstant := day.In(zone)
	if SeedForDate(day) != SeedForDate(sameInstant) {
		t.Fatal("SeedForDate should depend only on the UTC date")
	}

	id, seed := DailyTrial(time.Date(2025, 1, 1, 23, 30, 0, 0, zone))
	if id != "daily-2025-01-02" {
		t.Fatalf("DailyTrial id = %q, want daily-2025-01-02", id)
	}
	if seed != SeedForDate(time.Date(2025, 1, 2, 0, 0, 0, 0, time.UTC)) {
		t.Fatal("DailyTrial seed mismatch")
	}

	nextDay := SeedForDate(day.AddDate(0, 0, 1))
	if nextDay == SeedForDate(day) {
		t.Fatal("consecutive days produced the same seed")
	}
}

func TestSimulateTrialBoundsAndDeterminism(t *testing.T) {
	zeros := make([]byte, InputBytes)
	ones := bytes.Repeat([]byte{0xFF}, InputBytes)

	zeroRes := SimulateTrial(1, zeros)
	if zeroRes.FinalY != MaxY {
		t.Errorf("all-zeros FinalY = %v, want %v", zeroRes.FinalY, MaxY)
	}
	oneRes := SimulateTrial(1, ones)
	if oneRes.FinalY != MinY {
		t.Errorf("all-ones FinalY = %v, want %v", oneRes.FinalY, MinY)
	}
	for _, res := range []TrialResult{zeroRes, oneRes} {
		if res.FinalY < MinY || res.FinalY > MaxY {
			t.Errorf("FinalY %v out of bounds", res.FinalY)
		}
		if res.Collected < 0 || res.Collected+res.Missed > Ticks/SpawnPeriod {
			t.Errorf("bad collection counts: collected=%d missed=%d", res.Collected, res.Missed)
		}
		sum := 0
		for _, n := range res.ReactionCounts {
			if n <= 0 {
				t.Errorf("non-positive reaction count %d", n)
			}
			sum += n
		}
		if sum > res.Collected {
			t.Errorf("reaction count %d exceeds collected %d", sum, res.Collected)
		}
	}

	// Deterministic across calls.
	if !reflect.DeepEqual(SimulateTrial(42, zeros), SimulateTrial(42, zeros)) {
		t.Fatal("SimulateTrial is not deterministic")
	}
	// Seed 0 behaves like seed 1.
	if !reflect.DeepEqual(SimulateTrial(0, zeros), SimulateTrial(1, zeros)) {
		t.Fatal("seed 0 should behave like seed 1")
	}
	// Different seeds change the orb stream.
	if reflect.DeepEqual(SimulateTrial(1, zeros), SimulateTrial(2, zeros)) {
		t.Fatal("different seeds produced identical results")
	}
	// Extra bytes past InputBytes are ignored.
	long := append(append([]byte{}, ones...), bytes.Repeat([]byte{0xFF}, 64)...)
	if !reflect.DeepEqual(SimulateTrial(7, long), SimulateTrial(7, ones)) {
		t.Fatal("extra input bytes should be ignored")
	}
	// Short inputs do not panic and read missing bits as zero.
	short := SimulateTrial(5, nil)
	if short.FinalY < MinY || short.FinalY > MaxY {
		t.Fatalf("short input FinalY = %v", short.FinalY)
	}
}

func TestVerifyTrial(t *testing.T) {
	inputs := bytes.Repeat([]byte{0x5A}, InputBytes)
	res := SimulateTrial(99, inputs)

	got, ok := VerifyTrial(99, inputs, res.Score)
	if !ok || !reflect.DeepEqual(got, res) {
		t.Fatalf("VerifyTrial valid case failed: ok=%v got=%+v want=%+v", ok, got, res)
	}
	if _, ok := VerifyTrial(99, inputs, res.Score+1); ok {
		t.Fatal("VerifyTrial accepted wrong score")
	}
	if _, ok := VerifyTrial(99, inputs[:InputBytes-1], res.Score); ok {
		t.Fatal("VerifyTrial accepted short inputs")
	}
	extra := append(append([]byte{}, inputs...), 0xFF, 0xFF)
	if _, ok := VerifyTrial(99, extra, res.Score); !ok {
		t.Fatal("VerifyTrial rejected inputs with extra bytes")
	}
}

type trialVector struct {
	Seed              uint32         `json:"seed"`
	Inputs            string         `json:"inputs"`
	ExpectedScore     int            `json:"expectedScore"`
	ExpectedCollected int            `json:"expectedCollected"`
	ExpectedFinalY    float64        `json:"expectedFinalY"`
	ExpectedReactions map[string]int `json:"expectedReactions"`
}

func seedVectors() []trialVector {
	zeros := make([]byte, InputBytes)
	ones := bytes.Repeat([]byte{0xFF}, InputBytes)
	alt := bytes.Repeat([]byte{0xAA}, InputBytes)
	pseudo := make([]byte, InputBytes)
	for i := range pseudo {
		pseudo[i] = byte(i*73+41) ^ byte(i>>2)
	}
	inputs := [][]byte{zeros, ones, alt, pseudo}
	seeds := []uint32{1, 42, 20251227, 305419896}
	out := make([]trialVector, 0, len(seeds))
	for i, seed := range seeds {
		res := SimulateTrial(seed, inputs[i])
		out = append(out, trialVector{
			Seed:              seed,
			Inputs:            base64.StdEncoding.EncodeToString(inputs[i]),
			ExpectedScore:     res.Score,
			ExpectedCollected: res.Collected,
			ExpectedFinalY:    res.FinalY,
			ExpectedReactions: res.ReactionCounts,
		})
	}
	return out
}

var updateVectors = flag.Bool("update-vectors", false, "regenerate testdata/trial_vectors.json")

func TestTrialVectors(t *testing.T) {
	path := filepath.Join("testdata", "trial_vectors.json")
	if *updateVectors {
		data, err := json.MarshalIndent(seedVectors(), "", "  ")
		if err != nil {
			t.Fatal(err)
		}
		if err := os.MkdirAll("testdata", 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, append(data, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v (run: go test ./internal/gamecore -run TestTrialVectors -update-vectors)", path, err)
	}
	var vectors []trialVector
	if err := json.Unmarshal(data, &vectors); err != nil {
		t.Fatalf("parse %s: %v", path, err)
	}
	if len(vectors) < 4 {
		t.Fatalf("expected at least 4 vectors, got %d", len(vectors))
	}
	seenSeeds := map[uint32]bool{}
	for i, v := range vectors {
		seenSeeds[v.Seed] = true
		inputs, err := base64.StdEncoding.DecodeString(v.Inputs)
		if err != nil {
			t.Fatalf("vector %d: invalid base64: %v", i, err)
		}
		if len(inputs) != InputBytes {
			t.Fatalf("vector %d: inputs length = %d, want %d", i, len(inputs), InputBytes)
		}
		res := SimulateTrial(v.Seed, inputs)
		if res.Score != v.ExpectedScore || res.Collected != v.ExpectedCollected {
			t.Errorf("vector %d (seed %d): score/collected = %d/%d, want %d/%d",
				i, v.Seed, res.Score, res.Collected, v.ExpectedScore, v.ExpectedCollected)
		}
		if math.Float64bits(res.FinalY) != math.Float64bits(v.ExpectedFinalY) {
			t.Errorf("vector %d (seed %d): FinalY = %v, want %v", i, v.Seed, res.FinalY, v.ExpectedFinalY)
		}
		wantReactions := v.ExpectedReactions
		if wantReactions == nil {
			wantReactions = map[string]int{}
		}
		if !reflect.DeepEqual(res.ReactionCounts, wantReactions) {
			t.Errorf("vector %d (seed %d): reactions = %v, want %v", i, v.Seed, res.ReactionCounts, wantReactions)
		}
		if _, ok := VerifyTrial(v.Seed, inputs, v.ExpectedScore); !ok {
			t.Errorf("vector %d: VerifyTrial rejected expected score", i)
		}
		if _, ok := VerifyTrial(v.Seed, inputs, v.ExpectedScore+1); ok {
			t.Errorf("vector %d: VerifyTrial accepted wrong score", i)
		}
	}
	for _, seed := range []uint32{1, 42, 20251227, 305419896} {
		if !seenSeeds[seed] {
			t.Errorf("golden vectors missing seed %d", seed)
		}
	}
}
