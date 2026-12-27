package audioforge

import (
	"bytes"
	"errors"
	"fmt"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
)

const (
	// TailSeconds of extra audio is rendered and folded into the loop start so
	// reverb/release tails wrap around seamlessly.
	TailSeconds = 5
	// TargetSumPeak is the summed peak of all four stems (0.80 = -1.94 dBFS).
	TargetSumPeak = 0.80
	// CuePeak is the peak level of normalized one-shot cues.
	CuePeak = 0.88
	// VorbisQuality is the libvorbis -q:a setting used by the encoder. 4.1 is
	// used instead of 4.0: ffmpeg 9.0.1 emits pages its own ogg demuxer flags
	// with a false "CRC mismatch" at exactly 4.0 on some inputs; 4.1 is clean.
	VorbisQuality = 4.1
)

// TrackMix is the rendered result of one track: four loop-folded, gain-staged
// stereo stems and their level statistics.
type TrackMix struct {
	Name        string
	BPM         int
	LoopSeconds int
	Frames      int
	Stems       [4]*Buf
	Peaks       [4]float64
	RMS         [4]float64
	SumPeak     float64
	SumRMS      float64
}

// Sum returns the element-wise sum of the four stems.
func (m *TrackMix) Sum() *Buf {
	s := NewBuf(m.Frames)
	for i := range m.Stems {
		s.AddBuf(m.Stems[i], 1)
	}
	return s
}

// RenderMix renders and mixes one track's four stems (in memory, no files).
// midi is required for the "legacy" track and ignored otherwise.
func RenderMix(name string, midi *SMF) (*TrackMix, error) {
	spec, ok := lookupTrack(name)
	if !ok {
		return nil, fmt.Errorf("audioforge: unknown track %q", name)
	}
	if spec.NeedsMIDI && midi == nil {
		return nil, errors.New("audioforge: track \"legacy\" needs the hackathon_game.mid theme")
	}
	secF := spec.TotalBeats() * 60 / float64(spec.BPM)
	loopSec := int(math.Round(secF))
	if math.Abs(secF-float64(loopSec)) > 1e-6 {
		return nil, fmt.Errorf("audioforge: track %s loop is not a whole number of seconds (%.4fs)", name, secF)
	}
	loopFrames := loopSec * SampleRate
	tail := TailSeconds * SampleRate
	c := &Ctx{
		BPM:        float64(spec.BPM),
		Beats:      spec.TotalBeats(),
		SecPerBeat: 60 / float64(spec.BPM),
		Loop:       loopFrames,
		Tail:       tail,
		Total:      loopFrames + tail,
		RNG:        newRNG("track", name),
	}
	defs := spec.Build(c, midi)

	mix := &TrackMix{Name: name, BPM: spec.BPM, LoopSeconds: loopSec, Frames: loopFrames}
	for i, d := range defs {
		raw := NewBuf(c.Total)
		d.Build(raw, c)
		if d.DelayBeats > 0 && d.DelayMix > 0 {
			dly := int(math.Round(d.DelayBeats * c.SecPerBeat * SampleRate))
			addPingPongDelay(raw, dly, d.DelayFb, d.DelayMix)
		}
		if d.RevSend > 0 {
			addReverb(raw, d.RevSend, d.RevRoom, d.RevDamp)
		}
		loop := NewBuf(loopFrames)
		copy(loop.L, raw.L[:loopFrames])
		copy(loop.R, raw.R[:loopFrames])
		for j := 0; j < tail && loopFrames+j < c.Total; j++ {
			loop.L[j] += raw.L[loopFrames+j]
			loop.R[j] += raw.R[loopFrames+j]
		}
		g := d.Gain
		if g <= 0 {
			g = 1
		}
		loop.Scale(g)
		mix.Stems[i] = loop
	}

	sum := mix.Sum()
	sp := sum.Peak()
	if sp > 0 {
		k := TargetSumPeak / sp
		for i := range mix.Stems {
			mix.Stems[i].Scale(k)
		}
		sum.Scale(k)
		sp = TargetSumPeak
	}
	mix.SumPeak = sp
	mix.SumRMS = sum.RMS()
	for i, s := range mix.Stems {
		mix.Peaks[i] = s.Peak()
		mix.RMS[i] = s.RMS()
	}
	return mix, nil
}

// RenderTrackWAV renders a track and writes its four stem WAVs
// ("<track>-bed.wav" etc.) into dir. It returns the mix and the four paths in
// stem order (bed, pulse, life, radiance).
func RenderTrackWAV(track, dir string, midi *SMF) (*TrackMix, [4]string, error) {
	var paths [4]string
	spec, ok := lookupTrack(track)
	if !ok {
		return nil, paths, fmt.Errorf("audioforge: unknown track %q", track)
	}
	if spec.NeedsMIDI && midi == nil {
		m, err := LoadDefaultMIDI("")
		if err != nil {
			return nil, paths, err
		}
		midi = m
	}
	mix, err := RenderMix(track, midi)
	if err != nil {
		return nil, paths, err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, paths, err
	}
	for i, s := range mix.Stems {
		p := filepath.Join(dir, fmt.Sprintf("%s-%s.wav", track, StemNames[i]))
		if err := WriteWAV(p, s); err != nil {
			return nil, paths, err
		}
		paths[i] = p
	}
	return mix, paths, nil
}

// RenderCueWAV renders one cue and writes "cue-<name>.wav" into dir.
func RenderCueWAV(name, dir string) (*Buf, CueSpec, string, error) {
	buf, spec, err := RenderCue(name)
	if err != nil {
		return nil, CueSpec{}, "", err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, CueSpec{}, "", err
	}
	p := filepath.Join(dir, strings.TrimSuffix(CueFile(name), ".ogg")+".wav")
	if err := WriteWAV(p, buf); err != nil {
		return nil, CueSpec{}, "", err
	}
	return buf, spec, p, nil
}

// LoadDefaultMIDI parses the theme MIDI from path, or from well-known
// locations relative to the working directory when path is empty.
func LoadDefaultMIDI(path string) (*SMF, error) {
	if path != "" {
		return ParseSMFFile(path)
	}
	for _, cand := range []string{
		filepath.Join("public", "hackathon_game.mid"),
		filepath.Join("..", "..", "public", "hackathon_game.mid"),
	} {
		if _, err := os.Stat(cand); err == nil {
			return ParseSMFFile(cand)
		}
	}
	return nil, errors.New("audioforge: hackathon_game.mid not found (use -midi to set its path)")
}

// Codec describes an OGG encoder configuration for ffmpeg.
type Codec struct {
	Name string
	Args []string
	Rate int
}

// DetectCodec picks libvorbis when the installed ffmpeg has it, otherwise
// falls back to libopus (also decoded natively by Web Audio; libopus requires
// a 48 kHz encode rate).
func DetectCodec() (Codec, error) {
	out, err := exec.Command("ffmpeg", "-hide_banner", "-encoders").CombinedOutput()
	if err != nil {
		return Codec{}, fmt.Errorf("ffmpeg not runnable: %w", err)
	}
	if strings.Contains(string(out), "libvorbis") {
		return Codec{Name: "libvorbis", Args: []string{"-c:a", "libvorbis", "-q:a", fmt.Sprint(VorbisQuality)}, Rate: SampleRate}, nil
	}
	if strings.Contains(string(out), "libopus") {
		return Codec{Name: "libopus", Args: []string{"-c:a", "libopus", "-b:a", "128k"}, Rate: 48000}, nil
	}
	return Codec{}, errors.New("ffmpeg has neither libvorbis nor libopus")
}

// EncodeOGG encodes a 16-bit stereo WAV file to OGG using ffmpeg.
func EncodeOGG(wavPath, oggPath string, cd Codec) error {
	rate := cd.Rate
	if rate == 0 {
		rate = SampleRate
	}
	// +bitexact strips encoder version strings and fixes the Ogg stream serial
	// number so identical WAV input yields byte-identical OGG output.
	args := []string{"-y", "-hide_banner", "-loglevel", "error", "-i", wavPath}
	args = append(args, cd.Args...)
	args = append(args, "-ar", fmt.Sprint(rate), "-ac", "2", "-map_metadata", "-1",
		"-fflags", "+bitexact", "-flags:a", "+bitexact", oggPath)
	cmd := exec.Command("ffmpeg", args...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("ffmpeg encode %s: %v: %s", filepath.Base(wavPath), err, strings.TrimSpace(stderr.String()))
	}
	return nil
}

// Options configures Generate.
type Options struct {
	OutDir   string   // output dir for OGGs + manifest.json (default "public/audio")
	WavDir   string   // if set, WAV intermediates are kept here
	MIDIPath string   // path to hackathon_game.mid (default: derived from OutDir)
	Only     []string // track/cue names to regenerate (empty = everything)
	NoEncode bool     // skip ffmpeg encoding (WAVs only)
}

// FileInfo describes one generated file.
type FileInfo struct {
	Name    string
	Path    string
	Bytes   int64
	Seconds float64
}

// Result summarizes a Generate run.
type Result struct {
	Files      []FileInfo
	Manifest   string
	WavDir     string
	TotalBytes int64
	Codec      string
	NoEncode   bool
}

type genJob struct {
	isCue bool
	name  string
}

// Generate renders the requested tracks/cues, encodes them to OGG (unless
// NoEncode) and writes manifest.json. Deterministic for identical options.
func Generate(opts Options) (*Result, error) {
	outDir := opts.OutDir
	if outDir == "" {
		outDir = filepath.Join("public", "audio")
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return nil, err
	}
	midiPath := opts.MIDIPath
	if midiPath == "" {
		cand := filepath.Join(filepath.Dir(filepath.Clean(outDir)), "hackathon_game.mid")
		if _, err := os.Stat(cand); err == nil {
			midiPath = cand
		}
	}

	var jobs []genJob
	if len(opts.Only) == 0 {
		for _, t := range TrackSpecs {
			jobs = append(jobs, genJob{name: t.Name})
		}
		for _, c := range CueSpecs {
			jobs = append(jobs, genJob{isCue: true, name: c.Name})
		}
	} else {
		for _, n := range opts.Only {
			if _, ok := lookupTrack(n); ok {
				jobs = append(jobs, genJob{name: n})
				continue
			}
			if _, ok := lookupCue(n); ok {
				jobs = append(jobs, genJob{isCue: true, name: n})
				continue
			}
			return nil, fmt.Errorf("audioforge: -only: unknown track or cue %q", n)
		}
	}

	// Load the theme MIDI if any selected track needs it.
	var midi *SMF
	for _, j := range jobs {
		if !j.isCue {
			if sp, _ := lookupTrack(j.name); sp.NeedsMIDI {
				m, err := LoadDefaultMIDI(midiPath)
				if err != nil {
					return nil, err
				}
				midi = m
			}
		}
	}

	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return nil, err
	}
	res := &Result{NoEncode: opts.NoEncode}
	if opts.WavDir != "" {
		if err := os.MkdirAll(opts.WavDir, 0o755); err != nil {
			return nil, err
		}
		res.WavDir = opts.WavDir
	} else {
		d, err := os.MkdirTemp("", "audioforge-")
		if err != nil {
			return nil, err
		}
		res.WavDir = d
		if !opts.NoEncode {
			defer os.RemoveAll(d)
		}
	}
	wavDir := res.WavDir

	var cd Codec
	if !opts.NoEncode {
		c, err := DetectCodec()
		if err != nil {
			return nil, err
		}
		cd = c
		res.Codec = c.Name
	}

	jobFiles := make([][]FileInfo, len(jobs))
	jobErr := make([]error, len(jobs))
	workers := runtime.NumCPU()
	if workers > 4 {
		workers = 4
	}
	if workers < 1 {
		workers = 1
	}
	sem := make(chan struct{}, workers)
	var wg sync.WaitGroup
	for i, j := range jobs {
		wg.Add(1)
		go func(i int, j genJob) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			jobFiles[i], jobErr[i] = runJob(j, wavDir, outDir, cd, midi, opts.NoEncode)
		}(i, j)
	}
	wg.Wait()

	for i := range jobs {
		if jobErr[i] != nil {
			return res, jobErr[i]
		}
		res.Files = append(res.Files, jobFiles[i]...)
	}

	// Manifest is always written so the frontend never sees a stale schema.
	mpath, err := WriteManifest(outDir)
	if err != nil {
		return res, err
	}
	res.Manifest = mpath
	if st, err := os.Stat(mpath); err == nil {
		res.TotalBytes += st.Size()
	}
	for _, f := range res.Files {
		res.TotalBytes += f.Bytes
	}
	return res, nil
}

func runJob(j genJob, wavDir, outDir string, cd Codec, midi *SMF, noEncode bool) ([]FileInfo, error) {
	var out []FileInfo
	finish := func(wavPath, base string, seconds float64) error {
		src := wavPath
		path := wavPath
		if !noEncode {
			path = filepath.Join(outDir, base+".ogg")
			if err := EncodeOGG(wavPath, path, cd); err != nil {
				return err
			}
			src = path
		}
		st, err := os.Stat(src)
		if err != nil {
			return err
		}
		out = append(out, FileInfo{Name: filepath.Base(path), Path: path, Bytes: st.Size(), Seconds: seconds})
		return nil
	}

	if j.isCue {
		_, spec, wavPath, err := RenderCueWAV(j.name, wavDir)
		if err != nil {
			return nil, err
		}
		if err := finish(wavPath, strings.TrimSuffix(CueFile(j.name), ".ogg"), spec.Seconds); err != nil {
			return nil, err
		}
		return out, nil
	}

	mix, paths, err := RenderTrackWAV(j.name, wavDir, midi)
	if err != nil {
		return nil, err
	}
	for i, p := range paths {
		base := fmt.Sprintf("%s-%s", j.name, StemNames[i])
		if err := finish(p, base, float64(mix.LoopSeconds)); err != nil {
			return nil, err
		}
	}
	return out, nil
}
