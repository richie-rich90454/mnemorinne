package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

func TestNormalizeNameAndTrialID(t *testing.T) {
	good := map[string]string{
		"  Alice  ":             "Alice",
		"Bob\t\n  Builder":      "Bob Builder",
		"Al\x00ice\x01":         "Alice",
		"  Zoë  ":               "Zoë",
		strings.Repeat("a", 20): strings.Repeat("a", 20),
	}
	for in, want := range good {
		got, err := NormalizeName(in)
		if err != nil || got != want {
			t.Errorf("NormalizeName(%q) = %q, %v; want %q, nil", in, got, err, want)
		}
	}
	for _, in := range []string{"", "   ", "\x00\x01", "\n\t", strings.Repeat("a", 21)} {
		if got, err := NormalizeName(in); !errors.Is(err, ErrInvalidName) {
			t.Errorf("NormalizeName(%q) = %q, %v; want ErrInvalidName", in, got, err)
		}
	}

	for _, id := range []string{"daily-2025-12-27", "free-friday", "a", strings.Repeat("a", 40)} {
		if !ValidTrialID(id) {
			t.Errorf("ValidTrialID(%q) = false, want true", id)
		}
	}
	for _, id := range []string{"", "Daily-2025", "has space", "under_score", "a/b", strings.Repeat("a", 41)} {
		if ValidTrialID(id) {
			t.Errorf("ValidTrialID(%q) = true, want false", id)
		}
	}
}

func TestPersistenceAcrossReopen(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "leaderboard.json")

	s, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	rank, saved, err := s.Submit(Entry{
		TrialID:      "daily-2025-12-27",
		Name:         "  Alice  ",
		Score:        240,
		Collected:    18,
		InputsBase64: "AQID",
		CreatedAt:    "2025-12-27T10:00:00Z",
		Seed:         42,
	})
	if err != nil {
		t.Fatal(err)
	}
	if rank != 1 || saved.ID == "" || saved.Name != "Alice" {
		t.Fatalf("unexpected submit result: rank=%d saved=%+v", rank, saved)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}

	// No temp files left behind, file exists with versioned JSON.
	names, _ := os.ReadDir(dir)
	for _, de := range names {
		if strings.HasPrefix(de.Name(), ".leaderboard-") {
			t.Errorf("leftover temp file %s", de.Name())
		}
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var file storeFile
	if err := json.Unmarshal(raw, &file); err != nil || file.Version != 1 || len(file.Entries) != 1 {
		t.Fatalf("persisted file invalid: %v %+v", err, file)
	}

	reopened, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	got, ok := reopened.Get(saved.ID)
	if !ok || got != saved {
		t.Fatalf("Get after reopen = %+v, %v; want %+v", got, ok, saved)
	}
	top := reopened.Top("daily-2025-12-27", 10)
	if len(top) != 1 || top[0].Name != "Alice" || top[0].Score != 240 || top[0].Rank != 1 || top[0].CreatedAt != "2025-12-27T10:00:00Z" {
		t.Fatalf("Top after reopen = %+v", top)
	}
	if _, ok := reopened.Get("missing"); ok {
		t.Fatal("Get returned missing entry")
	}
}

func TestBestPerNameAndTieKeepsOlder(t *testing.T) {
	s, err := New("") // in-memory
	if err != nil {
		t.Fatal(err)
	}

	rank, first, err := s.Submit(Entry{TrialID: "t1", Name: "Alice", Score: 100, Collected: 5, InputsBase64: "first", CreatedAt: "2025-01-01T00:00:05Z"})
	if err != nil || rank != 1 {
		t.Fatalf("first submit: rank=%d err=%v", rank, err)
	}

	// Lower score under a whitespace/control variant of the same name does not overwrite.
	_, saved, err := s.Submit(Entry{TrialID: "t1", Name: "  Alice\n", Score: 80, Collected: 2, InputsBase64: "lower", CreatedAt: "2025-01-01T00:00:01Z"})
	if err != nil {
		t.Fatal(err)
	}
	if saved.Score != 100 || saved.InputsBase64 != "first" || saved.CreatedAt != "2025-01-01T00:00:05Z" || saved.ID != first.ID {
		t.Fatalf("lower score overwrote entry: %+v", saved)
	}
	if top := s.Top("t1", 0); len(top) != 1 {
		t.Fatalf("lower score added an entry: %+v", top)
	}

	// Tie keeps the older entry.
	_, saved, err = s.Submit(Entry{TrialID: "t1", Name: "Alice", Score: 100, Collected: 9, InputsBase64: "tie", CreatedAt: "2024-12-31T23:59:59Z"})
	if err != nil {
		t.Fatal(err)
	}
	if saved.InputsBase64 != "first" || saved.CreatedAt != "2025-01-01T00:00:05Z" || saved.Collected != 5 {
		t.Fatalf("tie overwrote entry: %+v", saved)
	}

	// Higher score overwrites but keeps the ID (stable replay links).
	rank, saved, err = s.Submit(Entry{TrialID: "t1", Name: "Alice", Score: 150, Collected: 12, InputsBase64: "higher", CreatedAt: "2025-01-02T00:00:00Z", Seed: 7})
	if err != nil {
		t.Fatal(err)
	}
	if rank != 1 || saved.ID != first.ID || saved.Score != 150 || saved.InputsBase64 != "higher" || saved.Collected != 12 || saved.CreatedAt != "2025-01-02T00:00:00Z" || saved.Seed != 7 {
		t.Fatalf("higher score not saved correctly: rank=%d %+v", rank, saved)
	}
	if top := s.Top("t1", 0); len(top) != 1 || top[0].Score != 150 {
		t.Fatalf("Top after overwrite = %+v", top)
	}
	got, _ := s.Get(first.ID)
	if got.Score != 150 || got.ID != first.ID {
		t.Fatalf("Get after overwrite = %+v", got)
	}

	// Names are trimmed/sanitized but case-sensitive: "alice" is a different player.
	if _, _, err := s.Submit(Entry{TrialID: "t1", Name: " alice ", Score: 50, CreatedAt: "2025-01-03T00:00:00Z"}); err != nil {
		t.Fatal(err)
	}
	top := s.Top("t1", 0)
	if len(top) != 2 || top[0].Name != "Alice" || top[1].Name != "alice" || top[1].Rank != 2 {
		t.Fatalf("case-sensitive names: %+v", top)
	}

	// Different trial keeps a separate best.
	if _, _, err := s.Submit(Entry{TrialID: "t2", Name: "Alice", Score: 10}); err != nil {
		t.Fatal(err)
	}
	if top := s.Top("t2", 0); len(top) != 1 || top[0].Score != 10 {
		t.Fatalf("t2 Top = %+v", top)
	}
	first2, _ := s.Get(first.ID)
	if first2.TrialID != "t1" || first2.Score != 150 {
		t.Fatalf("t2 submission altered t1 entry: %+v", first2)
	}
}

func TestRankingOrderAndLimits(t *testing.T) {
	s, _ := New("")
	entries := []Entry{
		{TrialID: "t", Name: "low", Score: 10, CreatedAt: "2025-01-01T00:00:00Z"},
		{TrialID: "t", Name: "old-tie", Score: 100, CreatedAt: "2025-01-01T00:00:01Z"},
		{TrialID: "t", Name: "new-tie", Score: 100, CreatedAt: "2025-01-01T00:00:05Z"},
		{TrialID: "t", Name: "mid-tie", Score: 100, CreatedAt: "2025-01-01T00:00:03Z"},
		{TrialID: "t", Name: "top", Score: 250, CreatedAt: "2025-01-02T00:00:00Z"},
		// Same instant as "top", expressed with an offset: normalized to UTC and ordered by ID.
		{TrialID: "t", Name: "top-offset", Score: 250, CreatedAt: "2025-01-01T19:00:00-05:00"},
	}
	for _, e := range entries {
		if _, _, err := s.Submit(e); err != nil {
			t.Fatal(err)
		}
	}

	top := s.Top("t", 0)
	if len(top) != 6 {
		t.Fatalf("Top all len = %d, want 6", len(top))
	}
	for i, r := range top {
		if r.Rank != i+1 {
			t.Errorf("rank at index %d = %d", i, r.Rank)
		}
	}
	if top[0].Score != 250 || top[1].Score != 250 || top[5].Score != 10 {
		t.Fatalf("score order wrong: %+v", top)
	}
	if top[2].Name != "old-tie" || top[3].Name != "mid-tie" || top[4].Name != "new-tie" || top[5].Name != "low" {
		t.Fatalf("tie order wrong: %+v", top)
	}
	for _, r := range top[:2] {
		if r.CreatedAt != "2025-01-02T00:00:00Z" {
			t.Errorf("offset CreatedAt not normalized: %+v", r)
		}
	}
	seen := map[string]bool{}
	for _, r := range top {
		if seen[r.Name] {
			t.Fatalf("duplicate name in Top: %+v", top)
		}
		seen[r.Name] = true
	}

	limited := s.Top("t", 3)
	if len(limited) != 3 || limited[0].Rank != 1 || limited[2].Rank != 3 {
		t.Fatalf("Top limit 3 = %+v", limited)
	}
	if got := s.Top("unknown", 10); got == nil || len(got) != 0 {
		t.Fatalf("Top unknown = %#v, want non-nil empty", got)
	}

	// Submit returns the same rank Top reports, even when it overwrites an entry.
	_, saved, err := s.Submit(Entry{TrialID: "t", Name: "low", Score: 500, CreatedAt: "2025-01-03T00:00:00Z"})
	if err != nil {
		t.Fatal(err)
	}
	top = s.Top("t", 1)
	if top[0].Name != "low" || saved.Score != 500 || len(s.Top("t", 0)) != 6 {
		t.Fatalf("updated best not ranked first: %+v", top)
	}
}

func TestValidationErrors(t *testing.T) {
	s, _ := New("")
	cases := []struct {
		e    Entry
		want error
	}{
		{Entry{TrialID: "Bad", Name: "A", Score: 1}, ErrInvalidTrialID},
		{Entry{TrialID: "t", Name: "   ", Score: 1}, ErrInvalidName},
		{Entry{TrialID: "t", Name: strings.Repeat("x", 21), Score: 1}, ErrInvalidName},
		{Entry{TrialID: "t", Name: "A", Score: -1}, ErrInvalidScore},
		{Entry{TrialID: "t", Name: "A", Score: 1, Collected: -1}, ErrInvalidCount},
		{Entry{TrialID: "t", Name: "A", Score: 1, CreatedAt: "not-a-date"}, ErrInvalidCreated},
	}
	for i, c := range cases {
		if _, _, err := s.Submit(c.e); !errors.Is(err, c.want) {
			t.Errorf("case %d: err = %v, want %v", i, err, c.want)
		}
	}
	if len(s.Top("t", 0)) != 0 {
		t.Fatal("invalid submissions were stored")
	}
}

func TestEntriesCapPerTrial(t *testing.T) {
	s, _ := New("")
	for i := 0; i < MaxEntriesPerTrial; i++ {
		if _, _, err := s.Submit(Entry{TrialID: "cap", Name: fmt.Sprintf("p%04d", i), Score: i}); err != nil {
			t.Fatalf("submit %d: %v", i, err)
		}
	}
	if _, _, err := s.Submit(Entry{TrialID: "cap", Name: "overflow", Score: 99999}); !errors.Is(err, ErrTrialFull) {
		t.Fatalf("expected ErrTrialFull, got %v", err)
	}
	// Existing names can still improve their best at the cap.
	if _, saved, err := s.Submit(Entry{TrialID: "cap", Name: "p0000", Score: 99999}); err != nil || saved.Score != 99999 {
		t.Fatalf("existing name at cap: %+v, %v", saved, err)
	}
	// Other trials are unaffected.
	if _, _, err := s.Submit(Entry{TrialID: "other", Name: "new", Score: 1}); err != nil {
		t.Fatalf("other trial rejected: %v", err)
	}
	top := s.Top("cap", 0)
	if len(top) != MaxEntriesPerTrial || top[0].Name != "p0000" || top[0].Score != 99999 {
		t.Fatalf("cap Top len=%d first=%+v", len(top), top[0])
	}
}

func TestCorruptFileRecovery(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "board.json")
	if err := os.WriteFile(path, []byte("{not valid json"), 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := New(path)
	if err != nil {
		t.Fatalf("New on corrupt file returned error: %v", err)
	}
	if len(s.Top("t", 0)) != 0 {
		t.Fatal("corrupt store not empty")
	}
	if _, err := os.Stat(path + ".corrupt"); err != nil {
		t.Fatalf("corrupt backup not created: %v", err)
	}
	if _, _, err := s.Submit(Entry{TrialID: "t", Name: "Alice", Score: 10}); err != nil {
		t.Fatalf("submit after recovery: %v", err)
	}
	reopened, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := reopened.Top("t", 0); len(got) != 1 || got[0].Name != "Alice" {
		t.Fatalf("recovered store data lost: %+v", got)
	}
}

func TestLoadSkipsInvalidEntries(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "board.json")
	file := storeFile{Version: 1, Entries: []Entry{
		{ID: "good", TrialID: "t", Name: " Alice ", Score: 50, Collected: 2, CreatedAt: "2025-01-01T00:00:00Z"},
		{ID: "lower", TrialID: "t", Name: "Alice", Score: 40, CreatedAt: "2025-01-01T00:00:01Z"},
		{ID: "higher", TrialID: "t", Name: "Alice", Score: 70, CreatedAt: "2025-01-01T00:00:02Z"},
		{ID: "badtrial", TrialID: "BAD ID", Name: "Bob", Score: 10, CreatedAt: "2025-01-01T00:00:00Z"},
		{ID: "badname", TrialID: "t", Name: "   ", Score: 10, CreatedAt: "2025-01-01T00:00:00Z"},
		{ID: "badtime", TrialID: "t", Name: "Carol", Score: 10, CreatedAt: "yesterday"},
		{ID: "higher", TrialID: "t", Name: "Dup", Score: 10, CreatedAt: "2025-01-01T00:00:00Z"},
		{ID: "", TrialID: "t", Name: "NoID", Score: 10, CreatedAt: "2025-01-01T00:00:00Z"},
	}}
	data, _ := json.Marshal(file)
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	top := s.Top("t", 0)
	if len(top) != 1 || top[0].Name != "Alice" || top[0].Score != 70 {
		t.Fatalf("loaded Top = %+v", top)
	}
	if _, ok := s.Get("higher"); !ok {
		t.Fatal("best duplicate entry not kept")
	}
	if _, ok := s.Get("good"); ok {
		t.Fatal("dominated duplicate entry kept")
	}
	if _, ok := s.Get("badtrial"); ok {
		t.Fatal("invalid entry kept")
	}
}

func TestEmptyFileAndMissingFile(t *testing.T) {
	dir := t.TempDir()
	empty := filepath.Join(dir, "empty.json")
	if err := os.WriteFile(empty, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	if s, err := New(empty); err != nil || len(s.Top("t", 0)) != 0 {
		t.Fatalf("empty file: %v", err)
	}
	if s, err := New(filepath.Join(dir, "nested", "missing.json")); err != nil || len(s.Top("t", 0)) != 0 {
		t.Fatalf("missing file: %v", err)
	}
	// Submitting creates parent directories and the file.
	s, _ := New(filepath.Join(dir, "nested", "new.json"))
	if _, _, err := s.Submit(Entry{TrialID: "t", Name: "A", Score: 1}); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dir, "nested", "new.json")); err != nil {
		t.Fatalf("nested file not created: %v", err)
	}
}

func TestConcurrentSubmits(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "board.json")
	s, err := New(path)
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := 0; i < 24; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if _, _, err := s.Submit(Entry{TrialID: "t", Name: "shared", Score: i}); err != nil {
				t.Errorf("submit %d: %v", i, err)
			}
			_ = s.Top("t", 10)
		}(i)
	}
	wg.Wait()
	top := s.Top("t", 10)
	if len(top) != 1 || top[0].Score != 23 {
		t.Fatalf("concurrent result: %+v", top)
	}
	reopened, err := New(path)
	if err != nil || len(reopened.Top("t", 10)) != 1 || reopened.Top("t", 10)[0].Score != 23 {
		t.Fatalf("reopened after concurrent: %v %+v", err, reopened.Top("t", 10))
	}
}
