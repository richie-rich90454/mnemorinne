package audioforge

import (
	"encoding/binary"
	"errors"
	"fmt"
	"os"
	"sort"
)

// SMFNote is one note extracted from a Standard MIDI File. Start and End are
// in quarter-note beats from the start of the file.
type SMFNote struct {
	Start, End float64
	Key, Vel   int
	Track      int
	Channel    int
}

// SMF is a minimally parsed Standard MIDI File (format 0/1, PPQ timing).
type SMF struct {
	Format   int
	Division int // ticks per quarter note
	Tracks   int
	TempoBPM float64
	Notes    []SMFNote
}

// ParseSMFFile reads and parses a Standard MIDI File from disk.
func ParseSMFFile(path string) (*SMF, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return ParseSMF(data)
}

// ParseSMF parses a Standard MIDI File. Note on/off pairs, tempo meta events
// and track chunks are handled; other meta/sysex events are skipped.
func ParseSMF(data []byte) (*SMF, error) {
	if len(data) < 14 || string(data[0:4]) != "MThd" {
		return nil, errors.New("midi: missing MThd header")
	}
	hlen := int(binary.BigEndian.Uint32(data[4:8]))
	if hlen < 6 || 8+hlen > len(data) {
		return nil, errors.New("midi: bad header length")
	}
	m := &SMF{
		Format:   int(binary.BigEndian.Uint16(data[8:10])),
		Tracks:   int(binary.BigEndian.Uint16(data[10:12])),
		Division: int(binary.BigEndian.Uint16(data[12:14])),
		TempoBPM: 120,
	}
	if m.Division&0x8000 != 0 || m.Division == 0 {
		return nil, fmt.Errorf("midi: unsupported time division 0x%04x", m.Division)
	}
	div := float64(m.Division)
	tempoSet := false
	pos := 8 + hlen
	for t := 0; t < m.Tracks; t++ {
		if pos+8 > len(data) || string(data[pos:pos+4]) != "MTrk" {
			return nil, fmt.Errorf("midi: missing MTrk chunk for track %d", t)
		}
		ln := int(binary.BigEndian.Uint32(data[pos+4 : pos+8]))
		end := pos + 8 + ln
		if end > len(data) {
			return nil, fmt.Errorf("midi: track %d overruns file", t)
		}
		events, tempo, err := parseTrack(data[pos+8:end], t, div)
		if err != nil {
			return nil, fmt.Errorf("midi: track %d: %w", t, err)
		}
		if tempo > 0 && !tempoSet {
			m.TempoBPM = 60e6 / float64(tempo)
			tempoSet = true
		}
		m.Notes = append(m.Notes, events...)
		pos = end
	}
	sort.SliceStable(m.Notes, func(i, j int) bool {
		if m.Notes[i].Start != m.Notes[j].Start {
			return m.Notes[i].Start < m.Notes[j].Start
		}
		if m.Notes[i].Track != m.Notes[j].Track {
			return m.Notes[i].Track < m.Notes[j].Track
		}
		return m.Notes[i].Key < m.Notes[j].Key
	})
	return m, nil
}

// TrackNotes returns the notes of one track (and channel, or -1 for any).
func (m *SMF) TrackNotes(track, channel int) []SMFNote {
	var out []SMFNote
	for _, n := range m.Notes {
		if n.Track == track && (channel < 0 || n.Channel == channel) {
			out = append(out, n)
		}
	}
	return out
}

type pendingNote struct {
	tick, vel int
}

func readVLQ(d []byte, p int) (int, int, error) {
	v := 0
	for i := 0; i < 4; i++ {
		if p >= len(d) {
			return 0, p, errors.New("truncated variable-length quantity")
		}
		b := d[p]
		p++
		v = (v << 7) | int(b&0x7f)
		if b&0x80 == 0 {
			return v, p, nil
		}
	}
	return 0, p, errors.New("variable-length quantity too long")
}

func parseTrack(d []byte, track int, div float64) ([]SMFNote, int, error) {
	var notes []SMFNote
	on := map[[2]int][]pendingNote{}
	tick := 0
	running := byte(0)
	firstTempo := 0
	p := 0
	for p < len(d) {
		dt, np, err := readVLQ(d, p)
		if err != nil {
			return nil, 0, err
		}
		p = np
		tick += dt
		if p >= len(d) {
			break
		}
		// Note: in SMF, meta and sysex events cancel running status.
		switch {
		case d[p] == 0xFF:
			if p+2 > len(d) {
				return nil, 0, errors.New("truncated meta event")
			}
			typ := d[p+1]
			ln, np, err := readVLQ(d, p+2)
			if err != nil {
				return nil, 0, err
			}
			p = np
			if p+ln > len(d) {
				return nil, 0, errors.New("truncated meta payload")
			}
			if typ == 0x51 && ln == 3 && firstTempo == 0 {
				firstTempo = int(d[p])<<16 | int(d[p+1])<<8 | int(d[p+2])
			}
			p += ln
			running = 0
		case d[p] == 0xF0 || d[p] == 0xF7:
			ln, np, err := readVLQ(d, p+1)
			if err != nil {
				return nil, 0, err
			}
			p = np + ln
			if p > len(d) {
				return nil, 0, errors.New("truncated sysex event")
			}
			running = 0
		default:
			var st byte
			if d[p]&0x80 != 0 {
				st = d[p]
				p++
				running = st
			} else {
				if running == 0 {
					return nil, 0, errors.New("data byte without running status")
				}
				st = running
			}
			hi := st & 0xF0
			ch := int(st & 0x0F)
			switch hi {
			case 0xC0, 0xD0:
				if p+1 > len(d) {
					return nil, 0, errors.New("truncated channel event")
				}
				p++
			case 0x80, 0x90, 0xA0, 0xB0, 0xE0:
				if p+2 > len(d) {
					return nil, 0, errors.New("truncated channel event")
				}
				d1, d2 := int(d[p]), int(d[p+1])
				p += 2
				key := [2]int{ch, d1}
				if hi == 0x90 && d2 > 0 {
					on[key] = append(on[key], pendingNote{tick, d2})
				} else if hi == 0x80 || hi == 0x90 {
					q := on[key]
					if len(q) > 0 {
						start := q[0]
						on[key] = q[1:]
						notes = append(notes, SMFNote{
							Start:   float64(start.tick) / div,
							End:     float64(tick) / div,
							Key:     d1,
							Vel:     start.vel,
							Track:   track,
							Channel: ch,
						})
					}
				}
			default:
				return nil, 0, fmt.Errorf("unexpected status byte 0x%02x", st)
			}
		}
	}
	// Close unterminated notes at the final tick.
	for key, q := range on {
		for _, start := range q {
			notes = append(notes, SMFNote{
				Start:   float64(start.tick) / div,
				End:     float64(tick) / div,
				Key:     key[1],
				Vel:     start.vel,
				Track:   track,
				Channel: key[0],
			})
		}
	}
	return notes, firstTempo, nil
}
