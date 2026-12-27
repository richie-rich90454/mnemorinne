// Command audioforge renders the original "Mnemorinne: The World We Left Behind" adaptive
// score (four synchronized stems per track plus one-shot cues) as OGG Vorbis
// files and writes public/audio/manifest.json. Pure Go synthesis; ffmpeg is
// only used for WAV -> OGG encoding.
package main

import (
	"flag"
	"fmt"
	"math"
	"os"
	"strings"
	"time"

	"github.com/richie-rich90454/mnemorinne/internal/audioforge"
)

func main() {
	out := flag.String("out", "public/audio", "output directory for OGG files and manifest.json")
	only := flag.String("only", "", "comma-separated track/cue names to regenerate (default: everything)")
	wavDir := flag.String("wav-dir", "", "if set, WAV intermediates are written here and kept")
	noEncode := flag.Bool("no-encode", false, "skip ffmpeg encoding (writes WAV files only)")
	midi := flag.String("midi", "", "path to hackathon_game.mid (default: next to the output directory)")
	stats := flag.Bool("stats", false, "print per-stem peak/RMS statistics")
	flag.Parse()

	var names []string
	for _, n := range strings.Split(*only, ",") {
		if n = strings.TrimSpace(n); n != "" {
			names = append(names, n)
		}
	}
	if *stats {
		var midiSMF *audioforge.SMF
		needMIDI := len(names) == 0
		for _, n := range names {
			if n == "legacy" {
				needMIDI = true
			}
		}
		if needMIDI {
			m, err := audioforge.LoadDefaultMIDI(*midi)
			if err != nil {
				fmt.Fprintln(os.Stderr, "audioforge:", err)
				os.Exit(1)
			}
			midiSMF = m
		}
		printStats(names, midiSMF)
	}

	start := time.Now()
	res, err := audioforge.Generate(audioforge.Options{
		OutDir:   *out,
		WavDir:   *wavDir,
		MIDIPath: *midi,
		Only:     names,
		NoEncode: *noEncode,
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, "audioforge:", err)
		os.Exit(1)
	}

	var fileBytes int64
	for _, f := range res.Files {
		fileBytes += f.Bytes
	}
	fmt.Printf("audioforge: generated %d files in %s\n", len(res.Files)+1, time.Since(start).Round(time.Millisecond))
	for _, f := range res.Files {
		fmt.Printf("  %-28s %6.2fs  %9s\n", f.Name, f.Seconds, humanBytes(f.Bytes))
	}
	fmt.Printf("  %-28s %6s  %9s\n", "manifest.json", "", humanBytes(res.TotalBytes-fileBytes))
	if res.NoEncode {
		fmt.Printf("  encoding skipped (WAV only); WAVs in %s\n", res.WavDir)
	} else {
		fmt.Printf("codec: %s\n", res.Codec)
	}
	fmt.Printf("total: %s (%d files)\n", humanBytes(res.TotalBytes), len(res.Files)+1)
}

func printStats(names []string, midi *audioforge.SMF) {
	list := names
	if len(list) == 0 {
		list = audioforge.TrackNames
	}
	for _, n := range list {
		if isCue(n) {
			continue
		}
		mix, err := audioforge.RenderMix(n, midi)
		if err != nil {
			fmt.Fprintln(os.Stderr, "audioforge stats:", err)
			os.Exit(1)
		}
		fmt.Printf("%-10s %dbpm %2ds  sum peak %.3f (%.1f dBFS) rms %.3f | ", n, mix.BPM, mix.LoopSeconds, mix.SumPeak, 20*math.Log10(mix.SumPeak), mix.SumRMS)
		for i, s := range audioforge.StemNames {
			fmt.Printf("%s peak %.2f rms %.3f  ", s, mix.Peaks[i], mix.RMS[i])
		}
		fmt.Println()
	}
}

func isCue(name string) bool {
	for _, c := range audioforge.CueSpecs {
		if c.Name == name {
			return true
		}
	}
	return false
}

func humanBytes(n int64) string {
	switch {
	case n >= 1<<20:
		return fmt.Sprintf("%.2f MB", float64(n)/(1<<20))
	case n >= 1<<10:
		return fmt.Sprintf("%.1f KB", float64(n)/(1<<10))
	default:
		return fmt.Sprintf("%d B", n)
	}
}
