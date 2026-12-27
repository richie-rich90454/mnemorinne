package audioforge

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// ManifestVersion is the schema version written into manifest.json.
const ManifestVersion = 1

// StemSet holds the audio paths (relative to the public root) of a track's
// four layers.
type StemSet struct {
	Bed      string `json:"bed"`
	Pulse    string `json:"pulse"`
	Life     string `json:"life"`
	Radiance string `json:"radiance"`
}

// TrackEntry is one manifest track.
type TrackEntry struct {
	BPM         int     `json:"bpm"`
	LoopSeconds int     `json:"loopSeconds"`
	Key         string  `json:"key,omitempty"`
	Stems       StemSet `json:"stems"`
}

// CueEntry is one manifest one-shot cue.
type CueEntry struct {
	Src string `json:"src"`
}

// Manifest is the public/audio/manifest.json contract consumed by the audio
// director.
type Manifest struct {
	Version int                   `json:"version"`
	Tracks  map[string]TrackEntry `json:"tracks"`
	Cues    map[string]CueEntry   `json:"cues"`
}

// StemNames are the four stem keys in canonical order (index matches the
// [4]StemDef array returned by track builders).
var StemNames = [4]string{"bed", "pulse", "life", "radiance"}

// TrackFile is the OGG file name for a track stem.
func TrackFile(track, stem string) string {
	return fmt.Sprintf("%s-%s.ogg", track, stem)
}

// CueFile is the OGG file name for a cue.
func CueFile(cue string) string {
	return "cue-" + strings.ReplaceAll(cue, "_", "-") + ".ogg"
}

// TrackStemPath is the manifest-relative path (audio/...) for a track stem.
func TrackStemPath(track, stem string) string {
	return "audio/" + TrackFile(track, stem)
}

// CuePath is the manifest-relative path (audio/...) for a cue.
func CuePath(cue string) string {
	return "audio/" + CueFile(cue)
}

// BuildManifest returns the full manifest for all tracks and cues.
func BuildManifest() Manifest {
	m := Manifest{
		Version: ManifestVersion,
		Tracks:  map[string]TrackEntry{},
		Cues:    map[string]CueEntry{},
	}
	for _, t := range TrackSpecs {
		m.Tracks[t.Name] = TrackEntry{
			BPM:         t.BPM,
			LoopSeconds: t.LoopSeconds(),
			Key:         t.Key,
			Stems: StemSet{
				Bed:      TrackStemPath(t.Name, "bed"),
				Pulse:    TrackStemPath(t.Name, "pulse"),
				Life:     TrackStemPath(t.Name, "life"),
				Radiance: TrackStemPath(t.Name, "radiance"),
			},
		}
	}
	for _, c := range CueSpecs {
		m.Cues[c.Name] = CueEntry{Src: CuePath(c.Name)}
	}
	return m
}

// JSON renders the manifest as indented JSON with a trailing newline.
func (m Manifest) JSON() ([]byte, error) {
	b, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return nil, err
	}
	return append(b, '\n'), nil
}

// WriteManifest writes manifest.json into dir.
func WriteManifest(dir string) (string, error) {
	data, err := BuildManifest().JSON()
	if err != nil {
		return "", err
	}
	path := filepath.Join(dir, "manifest.json")
	return path, os.WriteFile(path, data, 0o644)
}
