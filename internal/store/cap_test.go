package store

import (
	"errors"
	"testing"
)

func TestStoreGlobalCap(t *testing.T) {
	s, err := New("")
	if err != nil {
		t.Fatal(err)
	}
	s.maxTotal = 2
	if _, _, err := s.Submit(Entry{TrialID: "free-1", Name: "A", Score: 10}); err != nil {
		t.Fatalf("first submit: %v", err)
	}
	if _, _, err := s.Submit(Entry{TrialID: "free-2", Name: "B", Score: 20}); err != nil {
		t.Fatalf("second submit: %v", err)
	}
	if _, _, err := s.Submit(Entry{TrialID: "free-3", Name: "C", Score: 30}); !errors.Is(err, ErrStoreFull) {
		t.Fatalf("third submit err = %v, want ErrStoreFull", err)
	}
	// Existing players can still improve their score at the cap.
	if _, saved, err := s.Submit(Entry{TrialID: "free-1", Name: "A", Score: 11}); err != nil || saved.Score != 11 {
		t.Fatalf("update at cap = %+v, %v", saved, err)
	}
}
