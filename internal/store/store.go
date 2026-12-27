// Package store is a small, dependency-free persistent leaderboard store.
// It keeps the best score per (trialId, normalized player name) in a JSON file,
// written atomically on every change, with an in-memory fallback when path is empty.
package store

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode"
	"unicode/utf8"
)

// Limits and validation bounds enforced by the store.
const (
	MaxNameRunes       = 20
	MaxTrialIDLen      = 40
	MaxEntriesPerTrial = 5000
	// MaxTotalEntries bounds the whole store so unauthenticated clients cannot grow the file without limit.
	MaxTotalEntries = 25000
	fileVersion     = 1
)

// Sentinel errors returned by Submit and NormalizeName.
var (
	ErrInvalidName    = errors.New("name must be 1-20 characters after trimming")
	ErrInvalidTrialID = errors.New("trialId must match ^[a-z0-9-]{1,40}$")
	ErrInvalidScore   = errors.New("score must be non-negative")
	ErrInvalidCount   = errors.New("collected must be non-negative")
	ErrInvalidCreated = errors.New("createdAt must be RFC3339")
	ErrTrialFull      = errors.New("trial leaderboard is full")
	ErrStoreFull      = errors.New("leaderboard storage is full")
)

// Entry is one stored best-score record. CreatedAt is an RFC3339 UTC timestamp.
// Seed is opaque to the store; the server persists the trial seed here so replays stay reproducible.
type Entry struct {
	ID           string `json:"id"`
	TrialID      string `json:"trialId"`
	Name         string `json:"name"`
	Score        int    `json:"score"`
	Collected    int    `json:"collected"`
	InputsBase64 string `json:"inputsBase64"`
	CreatedAt    string `json:"createdAt"`
	Seed         uint32 `json:"seed,omitempty"`
}

// RankedEntry is the public leaderboard row returned by Top.
type RankedEntry struct {
	Rank      int    `json:"rank"`
	Name      string `json:"name"`
	Score     int    `json:"score"`
	Collected int    `json:"collected"`
	CreatedAt string `json:"createdAt"`
}

type storeFile struct {
	Version int     `json:"version"`
	Entries []Entry `json:"entries"`
}

// Store is a concurrency-safe leaderboard store. All methods are safe for concurrent use.
type Store struct {
	mu       sync.RWMutex
	path     string
	entries  map[string]*Entry            // ID -> entry
	byTrial  map[string]map[string]string // trialID -> normalized name -> ID
	maxTotal int
}

var idCounter uint64

// ValidTrialID reports whether trialID matches ^[a-z0-9-]{1,40}$.
func ValidTrialID(trialID string) bool {
	if len(trialID) == 0 || len(trialID) > MaxTrialIDLen {
		return false
	}
	for i := 0; i < len(trialID); i++ {
		c := trialID[i]
		if (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-' {
			continue
		}
		return false
	}
	return true
}

// NormalizeName strips control characters, collapses whitespace and trims, enforcing 1-20 runes.
func NormalizeName(raw string) (string, error) {
	var b strings.Builder
	lastSpace := false
	for _, r := range raw {
		if r == '\n' || r == '\r' || r == '\t' {
			r = ' '
		}
		if unicode.IsControl(r) {
			continue
		}
		if unicode.IsSpace(r) {
			if b.Len() == 0 || lastSpace {
				continue
			}
			b.WriteByte(' ')
			lastSpace = true
			continue
		}
		b.WriteRune(r)
		lastSpace = false
	}
	out := strings.TrimRight(b.String(), " ")
	if out == "" || utf8.RuneCountInString(out) > MaxNameRunes {
		return "", ErrInvalidName
	}
	return out, nil
}

// New opens the store backed by path. An empty path creates a purely in-memory store.
// A missing file starts empty. A corrupt file is backed up to path+".corrupt" and the
// store starts empty instead of failing, so a damaged file never takes the server down.
func New(path string) (*Store, error) {
	s := &Store{
		path:     path,
		entries:  make(map[string]*Entry),
		byTrial:  make(map[string]map[string]string),
		maxTotal: MaxTotalEntries,
	}
	if path == "" {
		return s, nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return s, nil
		}
		return nil, fmt.Errorf("read leaderboard file: %w", err)
	}
	if len(strings.TrimSpace(string(data))) == 0 {
		return s, nil
	}
	var file storeFile
	if err := json.Unmarshal(data, &file); err != nil {
		s.backupCorrupt(path)
		return s, nil
	}
	s.loadEntries(file.Entries)
	return s, nil
}

func (s *Store) backupCorrupt(path string) {
	_ = os.Rename(path, path+".corrupt")
}

func (s *Store) loadEntries(entries []Entry) {
	for _, e := range entries {
		if e.ID == "" || !ValidTrialID(e.TrialID) || e.Score < 0 || e.Collected < 0 {
			continue
		}
		if _, dup := s.entries[e.ID]; dup {
			continue
		}
		name, err := NormalizeName(e.Name)
		if err != nil {
			continue
		}
		t, err := time.Parse(time.RFC3339, e.CreatedAt)
		if err != nil {
			continue
		}
		e.Name = name
		e.CreatedAt = t.UTC().Format(time.RFC3339)
		idx := s.byTrial[e.TrialID]
		if idx != nil {
			if existingID, ok := idx[name]; ok {
				existing := s.entries[existingID]
				if !entrySortsBefore(&e, existing) {
					continue
				}
				delete(s.entries, existingID)
			}
		}
		if idx == nil {
			idx = make(map[string]string)
			s.byTrial[e.TrialID] = idx
		}
		copyEntry := e
		s.entries[e.ID] = &copyEntry
		idx[name] = e.ID
	}
}

func normalizeCreatedAt(raw string) (string, error) {
	if raw == "" {
		return time.Now().UTC().Format(time.RFC3339), nil
	}
	t, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		return "", ErrInvalidCreated
	}
	return t.UTC().Format(time.RFC3339), nil
}

// entrySortsBefore reports whether a ranks ahead of b: higher score, then older CreatedAt, then ID.
func entrySortsBefore(a, b *Entry) bool {
	if a.Score != b.Score {
		return a.Score > b.Score
	}
	if a.CreatedAt != b.CreatedAt {
		return a.CreatedAt < b.CreatedAt
	}
	return a.ID < b.ID
}

func newID() string {
	var buf [8]byte
	if _, err := rand.Read(buf[:]); err == nil {
		return hex.EncodeToString(buf[:])
	}
	n := atomic.AddUint64(&idCounter, 1)
	return fmt.Sprintf("%016x", uint64(time.Now().UnixNano())^n)
}

// Submit stores entry as the best attempt for its (trialId, name) pair.
// Only a strictly higher score overwrites the existing entry (ties keep the older one);
// the existing entry keeps its ID when overwritten. Returns the saved entry's rank
// (1-based) and the stored entry (which may be an older, better attempt).
func (s *Store) Submit(in Entry) (rank int, saved Entry, err error) {
	if !ValidTrialID(in.TrialID) {
		return 0, Entry{}, ErrInvalidTrialID
	}
	name, err := NormalizeName(in.Name)
	if err != nil {
		return 0, Entry{}, err
	}
	if in.Score < 0 {
		return 0, Entry{}, ErrInvalidScore
	}
	if in.Collected < 0 {
		return 0, Entry{}, ErrInvalidCount
	}
	createdAt, err := normalizeCreatedAt(in.CreatedAt)
	if err != nil {
		return 0, Entry{}, err
	}
	candidate := Entry{
		TrialID:      in.TrialID,
		Name:         name,
		Score:        in.Score,
		Collected:    in.Collected,
		InputsBase64: in.InputsBase64,
		CreatedAt:    createdAt,
		Seed:         in.Seed,
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	idx := s.byTrial[in.TrialID]
	var existing *Entry
	if idx != nil {
		if id, ok := idx[name]; ok {
			existing = s.entries[id]
		}
	}

	if existing != nil {
		if in.Score > existing.Score {
			old := *existing
			updated := candidate
			updated.ID = existing.ID
			*existing = updated
			if err := s.persistLocked(); err != nil {
				*existing = old
				return 0, Entry{}, err
			}
			return s.rankLocked(&updated), updated, nil
		}
		return s.rankLocked(existing), *existing, nil
	}

	if len(idx) >= MaxEntriesPerTrial {
		return 0, Entry{}, ErrTrialFull
	}
	if limit := s.maxTotal; limit > 0 && len(s.entries) >= limit {
		return 0, Entry{}, ErrStoreFull
	}
	id := newID()
	for s.entries[id] != nil {
		id = newID()
	}
	candidate.ID = id
	stored := candidate
	s.entries[id] = &stored
	if idx == nil {
		idx = make(map[string]string)
		s.byTrial[in.TrialID] = idx
	}
	idx[name] = id
	if err := s.persistLocked(); err != nil {
		delete(s.entries, id)
		delete(idx, name)
		if len(idx) == 0 {
			delete(s.byTrial, in.TrialID)
		}
		return 0, Entry{}, err
	}
	return s.rankLocked(&stored), stored, nil
}

func (s *Store) rankLocked(e *Entry) int {
	rank := 1
	for _, other := range s.entries {
		if other.TrialID == e.TrialID && other.ID != e.ID && entrySortsBefore(other, e) {
			rank++
		}
	}
	return rank
}

// Top returns up to limit entries for trialID ordered by score descending, then CreatedAt
// ascending (older first). A limit <= 0 returns every entry for the trial.
func (s *Store) Top(trialID string, limit int) []RankedEntry {
	s.mu.RLock()
	defer s.mu.RUnlock()

	idx := s.byTrial[trialID]
	if len(idx) == 0 {
		return []RankedEntry{}
	}
	entries := make([]*Entry, 0, len(idx))
	for _, id := range idx {
		if e := s.entries[id]; e != nil {
			entries = append(entries, e)
		}
	}
	sort.Slice(entries, func(i, j int) bool {
		return entrySortsBefore(entries[i], entries[j])
	})
	if limit > 0 && len(entries) > limit {
		entries = entries[:limit]
	}
	out := make([]RankedEntry, len(entries))
	for i, e := range entries {
		out[i] = RankedEntry{
			Rank:      i + 1,
			Name:      e.Name,
			Score:     e.Score,
			Collected: e.Collected,
			CreatedAt: e.CreatedAt,
		}
	}
	return out
}

// Get returns the stored entry with the given ID.
func (s *Store) Get(id string) (Entry, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	e, ok := s.entries[id]
	if !ok {
		return Entry{}, false
	}
	return *e, true
}

// Close releases the store. Writes are already durable after each Submit, so Close is a no-op.
func (s *Store) Close() error {
	return nil
}

func (s *Store) persistLocked() error {
	if s.path == "" {
		return nil
	}
	file := storeFile{Version: fileVersion, Entries: make([]Entry, 0, len(s.entries))}
	for _, e := range s.entries {
		file.Entries = append(file.Entries, *e)
	}
	sort.Slice(file.Entries, func(i, j int) bool {
		if file.Entries[i].TrialID != file.Entries[j].TrialID {
			return file.Entries[i].TrialID < file.Entries[j].TrialID
		}
		return file.Entries[i].Name < file.Entries[j].Name
	})
	data, err := json.Marshal(file)
	if err != nil {
		return fmt.Errorf("encode leaderboard: %w", err)
	}
	data = append(data, '\n')

	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("create leaderboard directory: %w", err)
	}
	tmp, err := os.CreateTemp(dir, ".leaderboard-*.tmp")
	if err != nil {
		return fmt.Errorf("create temp leaderboard: %w", err)
	}
	tmpName := tmp.Name()
	cleanup := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}
	if _, err := tmp.Write(data); err != nil {
		cleanup()
		return fmt.Errorf("write temp leaderboard: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		cleanup()
		return fmt.Errorf("sync temp leaderboard: %w", err)
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return fmt.Errorf("close temp leaderboard: %w", err)
	}
	if err := os.Rename(tmpName, s.path); err != nil {
		_ = os.Remove(tmpName)
		return fmt.Errorf("replace leaderboard: %w", err)
	}
	return nil
}
