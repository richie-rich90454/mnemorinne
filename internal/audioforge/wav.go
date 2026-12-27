package audioforge

import (
	"bytes"
	"encoding/binary"
	"errors"
	"math"
	"os"
)

// EncodeWAVBytes encodes b as a 44.1 kHz 16-bit stereo PCM WAV file.
func EncodeWAVBytes(b *Buf) []byte {
	n := len(b.L)
	dataLen := n * 4
	buf := bytes.NewBuffer(make([]byte, 0, 44+dataLen))
	buf.WriteString("RIFF")
	binary.Write(buf, binary.LittleEndian, uint32(36+dataLen))
	buf.WriteString("WAVE")
	buf.WriteString("fmt ")
	binary.Write(buf, binary.LittleEndian, uint32(16))
	binary.Write(buf, binary.LittleEndian, uint16(1)) // PCM
	binary.Write(buf, binary.LittleEndian, uint16(2)) // stereo
	binary.Write(buf, binary.LittleEndian, uint32(SampleRate))
	binary.Write(buf, binary.LittleEndian, uint32(SampleRate*4))
	binary.Write(buf, binary.LittleEndian, uint16(4))
	binary.Write(buf, binary.LittleEndian, uint16(16))
	buf.WriteString("data")
	binary.Write(buf, binary.LittleEndian, uint32(dataLen))
	out := buf.Bytes()[:44+dataLen]
	for i := 0; i < n; i++ {
		putSample(out[44+i*4:], b.L[i])
		putSample(out[44+i*4+2:], b.R[i])
	}
	return out
}

func putSample(dst []byte, v float64) {
	if v > 1 {
		v = 1
	} else if v < -1 {
		v = -1
	}
	s := int32(math.Round(v * 32767))
	binary.LittleEndian.PutUint16(dst, uint16(int16(s)))
}

// WriteWAV writes b as a WAV file at path.
func WriteWAV(path string, b *Buf) error {
	return os.WriteFile(path, EncodeWAVBytes(b), 0o644)
}

// DecodeWAV parses a 16-bit PCM WAV file (any channel count mixed to stereo).
func DecodeWAV(data []byte) (*Buf, error) {
	if len(data) < 12 || string(data[0:4]) != "RIFF" || string(data[8:12]) != "WAVE" {
		return nil, errors.New("wav: not a RIFF/WAVE file")
	}
	var channels, bits, rate int
	var pcm []byte
	p := 12
	for p+8 <= len(data) {
		id := string(data[p : p+4])
		sz := int(binary.LittleEndian.Uint32(data[p+4 : p+8]))
		body := data[p+8:]
		if sz > len(body) {
			sz = len(body)
		}
		body = body[:sz]
		switch id {
		case "fmt ":
			if len(body) < 16 {
				return nil, errors.New("wav: short fmt chunk")
			}
			channels = int(binary.LittleEndian.Uint16(body[2:4]))
			rate = int(binary.LittleEndian.Uint32(body[4:8]))
			bits = int(binary.LittleEndian.Uint16(body[14:16]))
		case "data":
			pcm = body
		}
		p += 8 + sz + sz&1
	}
	if bits != 16 || channels < 1 || rate != SampleRate {
		return nil, errors.New("wav: unsupported format")
	}
	frames := len(pcm) / (2 * channels)
	b := NewBuf(frames)
	for i := 0; i < frames; i++ {
		off := i * 2 * channels
		l := float64(int16(binary.LittleEndian.Uint16(pcm[off:]))) / 32767
		r := l
		if channels > 1 {
			r = float64(int16(binary.LittleEndian.Uint16(pcm[off+2:]))) / 32767
		}
		b.L[i] = l
		b.R[i] = r
	}
	return b, nil
}
