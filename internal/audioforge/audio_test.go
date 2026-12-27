package audioforge

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"testing"
)

func TestNoteNames(t *testing.T) {
	cases := map[string]int{
		"C4": 60, "C#4": 61, "Db4": 61, "E4": 64, "F#5": 78, "G4": 67,
		"Bb2": 46, "B1": 35, "C7": 96, "A0": 21, "Eb3": 51,
	}
	for name, want := range cases {
		if got := N(name); got != want {
			t.Errorf("N(%q) = %d, want %d", name, got, want)
		}
	}
}

func TestWAVRoundTrip(t *testing.T) {
	b := NewBuf(1000)
	for i := range b.L {
		b.L[i] = 0.5 * math.Sin(2*math.Pi*440*float64(i)/SampleRate)
		b.R[i] = -0.25
	}
	data := EncodeWAVBytes(b)
	if len(data) != 44+1000*4 {
		t.Fatalf("wav length = %d, want %d", len(data), 44+1000*4)
	}
	if string(data[0:4]) != "RIFF" || string(data[8:12]) != "WAVE" || string(data[36:40]) != "data" {
		t.Fatal("bad RIFF/WAVE/data chunk ids")
	}
	if tag := binary.LittleEndian.Uint16(data[20:22]); tag != 1 {
		t.Errorf("audio format = %d, want 1 (PCM)", tag)
	}
	if ch := binary.LittleEndian.Uint16(data[22:24]); ch != 2 {
		t.Errorf("channels = %d, want 2", ch)
	}
	if sr := binary.LittleEndian.Uint32(data[24:28]); sr != SampleRate {
		t.Errorf("sample rate = %d, want %d", sr, SampleRate)
	}
	if bits := binary.LittleEndian.Uint16(data[34:36]); bits != 16 {
		t.Errorf("bits = %d, want 16", bits)
	}
	back, err := DecodeWAV(data)
	if err != nil {
		t.Fatalf("DecodeWAV: %v", err)
	}
	if back.Len() != 1000 {
		t.Fatalf("decoded frames = %d, want 1000", back.Len())
	}
	for i := 0; i < 1000; i++ {
		if math.Abs(back.L[i]-b.L[i]) > 1e-3 {
			t.Fatalf("L[%d] = %v, want %v", i, back.L[i], b.L[i])
		}
		if math.Abs(back.R[i]-b.R[i]) > 1e-3 {
			t.Fatalf("R[%d] = %v, want %v", i, back.R[i], b.R[i])
		}
	}
	// hard clip protection
	b.L[0] = 3.0
	b.R[0] = -3.0
	data = EncodeWAVBytes(b)
	if got := int16(binary.LittleEndian.Uint16(data[44:46])); got != 32767 {
		t.Errorf("clamped sample = %d, want 32767", got)
	}
	if got := int16(binary.LittleEndian.Uint16(data[46:48])); got != -32767 {
		t.Errorf("clamped sample = %d, want -32767", got)
	}
}

func TestMIDIParserOriginalTheme(t *testing.T) {
	path := filepath.Join("..", "..", "public", "hackathon_game.mid")
	m, err := ParseSMFFile(path)
	if err != nil {
		t.Fatalf("ParseSMFFile(%s): %v", path, err)
	}
	if m.Format != 1 || m.Tracks != 3 || m.Division != 384 {
		t.Errorf("header = fmt %d tracks %d div %d, want 1/3/384", m.Format, m.Tracks, m.Division)
	}
	if math.Abs(m.TempoBPM-120) > 1e-6 {
		t.Errorf("tempo = %v BPM, want 120", m.TempoBPM)
	}
	rh := m.TrackNotes(1, 0)
	lh := m.TrackNotes(2, 1)
	if len(rh) != 381 {
		t.Errorf("right-hand notes = %d, want 381", len(rh))
	}
	if len(lh) != 1008 {
		t.Errorf("left-hand notes = %d, want 1008", len(lh))
	}
	// Opening motif: G4 C5 Eb5 G5 (held 3 beats) | F5 Eb5 D5 C5 (held 3 beats)
	wantKeys := []int{67, 72, 75, 79, 77, 75, 74, 72}
	wantStart := []float64{0, 1, 2, 3, 6, 7, 8, 9}
	wantEnd := []float64{1, 2, 3, 6, 7, 8, 9, 12}
	for i := range wantKeys {
		n := rh[i]
		if n.Key != wantKeys[i] || math.Abs(n.Start-wantStart[i]) > 1e-6 || math.Abs(n.End-wantEnd[i]) > 1e-6 {
			t.Errorf("rh[%d] = key %d [%v,%v], want key %d [%v,%v]", i, n.Key, n.Start, n.End, wantKeys[i], wantStart[i], wantEnd[i])
		}
	}
	// Left hand: bass C3 at beat 0, C minor triad (G3 C4 Eb4) at beat 1, G major triad at beat 4.
	lhAt := func(beat float64) []int {
		var out []int
		for _, n := range lh {
			if math.Abs(n.Start-beat) < 1e-6 {
				out = append(out, n.Key)
			}
		}
		return out
	}
	eqInts := func(a, b []int) bool {
		if len(a) != len(b) {
			return false
		}
		for i := range a {
			if a[i] != b[i] {
				return false
			}
		}
		return true
	}
	if got := lhAt(0); !eqInts(got, []int{48}) {
		t.Errorf("lh at beat 0 = %v, want [48]", got)
	}
	if got := lhAt(1); !eqInts(got, []int{55, 60, 63}) {
		t.Errorf("lh at beat 1 = %v, want [55 60 63]", got)
	}
	if got := lhAt(4); !eqInts(got, []int{59, 62, 67}) {
		t.Errorf("lh at beat 4 = %v, want [59 62 67]", got)
	}
	if _, err := ParseSMF([]byte("not a midi file")); err == nil {
		t.Error("ParseSMF accepted garbage input")
	}
}

func TestManifestSchema(t *testing.T) {
	m := BuildManifest()
	if m.Version != 1 {
		t.Fatalf("version = %d, want 1", m.Version)
	}
	if len(m.Tracks) != 10 {
		t.Fatalf("tracks = %d, want 10", len(m.Tracks))
	}
	for _, name := range []string{"title", "hub", "verdant", "emberfall", "tidewreck", "stormpeak", "frostvault", "stonewake", "skyreach", "legacy"} {
		te, ok := m.Tracks[name]
		if !ok {
			t.Fatalf("missing track %q", name)
		}
		if te.BPM <= 0 || te.LoopSeconds <= 0 {
			t.Errorf("%s: bpm=%d loopSeconds=%d", name, te.BPM, te.LoopSeconds)
		}
		for _, p := range []string{te.Stems.Bed, te.Stems.Pulse, te.Stems.Life, te.Stems.Radiance} {
			if p == "" {
				t.Errorf("%s: empty stem path", name)
			}
			if filepath.Dir(p) != "audio" || filepath.Ext(p) != ".ogg" {
				t.Errorf("%s: stem path %q must be audio/*.ogg", name, p)
			}
		}
		want := map[string]string{
			"bed": "audio/" + name + "-bed.ogg", "pulse": "audio/" + name + "-pulse.ogg",
			"life": "audio/" + name + "-life.ogg", "radiance": "audio/" + name + "-radiance.ogg",
		}
		got := map[string]string{"bed": te.Stems.Bed, "pulse": te.Stems.Pulse, "life": te.Stems.Life, "radiance": te.Stems.Radiance}
		for k, v := range want {
			if got[k] != v {
				t.Errorf("%s stem %s = %q, want %q", name, k, got[k], v)
			}
		}
	}
	wantCues := map[string]string{
		"first_spark": "audio/cue-first-spark.ogg",
		"gopher":      "audio/cue-gopher.ogg",
		"aurora":      "audio/cue-aurora.ogg",
		"restore":     "audio/cue-restore.ogg",
	}
	if len(m.Cues) != len(wantCues) {
		t.Fatalf("cues = %d, want %d", len(m.Cues), len(wantCues))
	}
	for k, v := range wantCues {
		if m.Cues[k].Src != v {
			t.Errorf("cue %s src = %q, want %q", k, m.Cues[k].Src, v)
		}
	}
	for _, c := range CueSpecs {
		if c.Seconds < 3 || c.Seconds > 6 {
			t.Errorf("cue %s is %.2fs, want 3-6s", c.Name, c.Seconds)
		}
	}

	// JSON shape must match the contract exactly: keys and types.
	data, err := m.JSON()
	if err != nil {
		t.Fatalf("manifest JSON: %v", err)
	}
	var raw struct {
		Version int `json:"version"`
		Tracks  map[string]struct {
			BPM         int `json:"bpm"`
			LoopSeconds int `json:"loopSeconds"`
			Stems       struct {
				Bed      string `json:"bed"`
				Pulse    string `json:"pulse"`
				Life     string `json:"life"`
				Radiance string `json:"radiance"`
			} `json:"stems"`
		} `json:"tracks"`
		Cues map[string]struct {
			Src string `json:"src"`
		} `json:"cues"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		t.Fatalf("manifest does not match contract: %v", err)
	}
	if raw.Version != 1 || len(raw.Tracks) != 10 || len(raw.Cues) != 4 {
		t.Fatalf("unexpected contract decode: v%d tracks %d cues %d", raw.Version, len(raw.Tracks), len(raw.Cues))
	}
	// Loop durations must be exact whole seconds at the stated BPM.
	for _, sp := range TrackSpecs {
		sec := sp.TotalBeats() * 60 / float64(sp.BPM)
		if math.Abs(sec-math.Round(sec)) > 1e-9 {
			t.Errorf("%s loop = %.4fs is not a whole second", sp.Name, sec)
		}
		if raw.Tracks[sp.Name].LoopSeconds != int(math.Round(sec)) || raw.Tracks[sp.Name].BPM != sp.BPM {
			t.Errorf("%s manifest mismatch: %+v", sp.Name, raw.Tracks[sp.Name])
		}
	}
}

// TestGeneratedAssets checks the committed public/audio directory: manifest
// equals BuildManifest() and every referenced OGG exists and is non-trivial.
func TestGeneratedAssets(t *testing.T) {
	audioDir := filepath.Join("..", "..", "public", "audio")
	path := filepath.Join(audioDir, "manifest.json")
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("generated manifest missing (run `go run ./cmd/audioforge`): %v", err)
	}
	want, _ := BuildManifest().JSON()
	if !bytes.Equal(data, want) {
		t.Fatal("public/audio/manifest.json differs from BuildManifest(); regenerate with `go run ./cmd/audioforge`")
	}
	var m Manifest
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatalf("manifest.json: %v", err)
	}
	check := func(rel string) {
		t.Helper()
		p := filepath.Join("..", "..", "public", filepath.FromSlash(rel))
		st, err := os.Stat(p)
		if err != nil {
			t.Errorf("missing audio file %s: %v", rel, err)
			return
		}
		if st.Size() < 10_000 {
			t.Errorf("%s is suspiciously small (%d bytes)", rel, st.Size())
		}
	}
	for _, te := range m.Tracks {
		check(te.Stems.Bed)
		check(te.Stems.Pulse)
		check(te.Stems.Life)
		check(te.Stems.Radiance)
	}
	for _, ce := range m.Cues {
		check(ce.Src)
	}
}

// TestRenderMixNoClip renders two full tracks in memory and verifies length,
// loop seam continuity, headroom of the summed stems and per-stem levels.
func TestRenderMixNoClip(t *testing.T) {
	for _, name := range []string{"hub", "tidewreck"} {
		mix, err := RenderMix(name, nil)
		if err != nil {
			t.Fatalf("RenderMix(%s): %v", name, err)
		}
		sp, _ := lookupTrack(name)
		if mix.Frames != mix.LoopSeconds*SampleRate {
			t.Errorf("%s: frames = %d, want %d", name, mix.Frames, mix.LoopSeconds*SampleRate)
		}
		if mix.LoopSeconds != sp.LoopSeconds() {
			t.Errorf("%s: loopSeconds = %d, want %d", name, mix.LoopSeconds, sp.LoopSeconds())
		}
		sum := mix.Sum()
		pk := sum.Peak()
		if pk >= 0.85 {
			t.Errorf("%s: summed peak %.3f exceeds -1.4 dBFS headroom", name, pk)
		}
		if pk < 0.5 {
			t.Errorf("%s: summed peak %.3f suspiciously low", name, pk)
		}
		for i, s := range mix.Stems {
			p := s.Peak()
			if p > 0.65 {
				t.Errorf("%s/%s: stem peak %.3f > 0.65", name, StemNames[i], p)
			}
			if r := s.RMS(); r < 0.02 || r > 0.25 {
				t.Errorf("%s/%s: stem RMS %.3f out of range", name, StemNames[i], r)
			}
			for c := 0; c < 2; c++ {
				ch := s.L
				if c == 1 {
					ch = s.R
				}
				for _, x := range ch {
					if math.IsNaN(x) || math.IsInf(x, 0) {
						t.Fatalf("%s/%s: non-finite sample", name, StemNames[i])
					}
				}
			}
		}
		// Loop seam: the jump from the last sample to the first must not be
		// larger than the steepest ordinary sample-to-sample step nearby.
		for c := 0; c < 2; c++ {
			ch := sum.L
			if c == 1 {
				ch = sum.R
			}
			n := len(ch)
			seam := math.Abs(ch[0] - ch[n-1])
			local := 0.0
			for i := 0; i < 2048; i++ {
				if d := math.Abs(ch[i+1] - ch[i]); d > local {
					local = d
				}
				if d := math.Abs(ch[n-1-i] - ch[n-2-i]); d > local {
					local = d
				}
			}
			if seam > local+0.01 {
				t.Errorf("%s: loop seam jump %.4f exceeds local slope %.4f (ch %d)", name, seam, local, c)
			}
		}
		// The very first and last samples must not be stuck at a DC step.
		if math.Abs(sum.L[0]) > 0.5 || math.Abs(sum.L[len(sum.L)-1]) > 0.5 {
			t.Errorf("%s: suspicious loop edge sample", name)
		}
	}
}

// TestCues renders every cue and checks length, normalization, fades and
// determinism (no ffmpeg needed).
func TestCues(t *testing.T) {
	for _, spec := range CueSpecs {
		a, sp, err := RenderCue(spec.Name)
		if err != nil {
			t.Fatalf("RenderCue(%s): %v", spec.Name, err)
		}
		if sp.Seconds != spec.Seconds {
			t.Errorf("%s: seconds = %v, want %v", spec.Name, sp.Seconds, spec.Seconds)
		}
		if want := int(math.Round(spec.Seconds * SampleRate)); a.Len() != want {
			t.Errorf("%s: frames = %d, want %d", spec.Name, a.Len(), want)
		}
		if pk := a.Peak(); math.Abs(pk-0.88) > 0.01 {
			t.Errorf("%s: peak = %.3f, want ~0.88", spec.Name, pk)
		}
		if r := a.RMS(); r < 0.03 {
			t.Errorf("%s: RMS %.3f too quiet", spec.Name, r)
		}
		// clean one-shot edges
		if math.Abs(a.L[0]) > 1e-4 || math.Abs(a.R[0]) > 1e-4 {
			t.Errorf("%s: does not start at silence", spec.Name)
		}
		n := a.Len()
		if math.Abs(a.L[n-1]) > 1e-3 || math.Abs(a.R[n-1]) > 1e-3 {
			t.Errorf("%s: does not fade out to silence (%.4f)", spec.Name, a.L[n-1])
		}
		if spec.Name == "gopher" {
			b, _, _ := RenderCue(spec.Name)
			for i := 0; i < n; i++ {
				if a.L[i] != b.L[i] || a.R[i] != b.R[i] {
					t.Fatalf("%s: render is not deterministic at sample %d", spec.Name, i)
				}
			}
		}
	}
}
