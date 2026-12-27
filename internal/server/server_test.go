package server

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/richie-rich90454/mnemorinne/internal/gamecore"
	"github.com/richie-rich90454/mnemorinne/internal/store"
)

type testEnv struct {
	srv     *Server
	now     *time.Time
	root    string
	dist    string
	handler http.Handler
}

func writeTestFile(t *testing.T, path string, data []byte) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
}

func newTestEnv(t *testing.T, mutate func(cfg *Config)) *testEnv {
	t.Helper()
	root := t.TempDir()
	dist := filepath.Join(root, "dist")
	writeTestFile(t, filepath.Join(dist, "assets", "app-abc123.js"), []byte("console.log('hi');\n"))
	writeTestFile(t, filepath.Join(dist, "index.html"), []byte("<!doctype html><title>Game</title><div id=\"root\">game</div>\n"))
	writeTestFile(t, filepath.Join(dist, "style.css"), []byte("body{color:red}\n"))
	writeTestFile(t, filepath.Join(dist, "rules.html"), []byte("<h1>Rules</h1>\n"))
	writeTestFile(t, filepath.Join(dist, "favicon.svg"), []byte("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>\n"))
	bin := make([]byte, 256)
	for i := range bin {
		bin[i] = byte(i)
	}
	writeTestFile(t, filepath.Join(dist, "data.bin"), bin)
	writeTestFile(t, filepath.Join(root, "secret.txt"), []byte("TOP SECRET\n"))

	now := time.Date(2025, 12, 27, 10, 0, 0, 0, time.UTC)
	cfg := Config{
		StorePath: filepath.Join(root, "leaderboard.json"),
		DistDir:   dist,
		Now:       func() time.Time { return now },
	}
	if mutate != nil {
		mutate(&cfg)
	}
	s, err := New(cfg)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return &testEnv{srv: s, now: &now, root: root, dist: dist, handler: s.Handler()}
}

func newReq(method, target string, body []byte) *http.Request {
	var r io.Reader
	if body != nil {
		r = bytes.NewReader(body)
	}
	return httptest.NewRequest(method, target, r)
}

func roundTrip(h http.Handler, req *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func decodeBody[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("decode response %q: %v", rec.Body.String(), err)
	}
	return v
}

func requireJSONError(t *testing.T, rec *httptest.ResponseRecorder, wantStatus int) string {
	t.Helper()
	if rec.Code != wantStatus {
		t.Fatalf("status = %d, want %d; body = %q", rec.Code, wantStatus, rec.Body.String())
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("error Content-Type = %q, want application/json", ct)
	}
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("error body not JSON: %q: %v", rec.Body.String(), err)
	}
	if body.Error == "" {
		t.Errorf("error body missing message: %q", rec.Body.String())
	}
	return body.Error
}

func patternInputs(salt byte) []byte {
	in := make([]byte, gamecore.InputBytes)
	for i := range in {
		in[i] = byte(i*31+7) ^ salt
	}
	return in
}

func submitBody(trialID, name string, inputs []byte, clientScore *int, seed *uint32) []byte {
	m := map[string]any{
		"trialId": trialID,
		"name":    name,
		"inputs":  base64.StdEncoding.EncodeToString(inputs),
	}
	if clientScore != nil {
		m["clientScore"] = *clientScore
	}
	if seed != nil {
		m["seed"] = *seed
	}
	data, _ := json.Marshal(m)
	return data
}

func (e *testEnv) postScore(trialID, name string, inputs []byte, clientScore *int, seed *uint32) *httptest.ResponseRecorder {
	req := newReq(http.MethodPost, "/api/v1/scores", submitBody(trialID, name, inputs, clientScore, seed))
	req.Header.Set("Content-Type", "application/json")
	return roundTrip(e.handler, req)
}

func metaContent(t *testing.T, body, attr, key string) string {
	t.Helper()
	re := regexp.MustCompile(`<meta ` + attr + `="` + regexp.QuoteMeta(key) + `" content="([^"]*)">`)
	m := re.FindStringSubmatch(body)
	if m == nil {
		t.Fatalf("missing meta %s=%q", attr, key)
	}
	return html.UnescapeString(m[1])
}

func TestHealthAndDaily(t *testing.T) {
	env := newTestEnv(t, nil)

	rec := roundTrip(env.handler, newReq(http.MethodGet, "/health", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /health status = %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/json; charset=utf-8" {
		t.Errorf("health Content-Type = %q", ct)
	}
	if os := rec.Header().Get("X-Content-Type-Options"); os != "nosniff" {
		t.Errorf("X-Content-Type-Options = %q", os)
	}
	if rp := rec.Header().Get("Referrer-Policy"); rp == "" {
		t.Error("Referrer-Policy header missing")
	}
	if got := decodeBody[healthResponse](t, rec); got.Status != "ok" {
		t.Errorf("health = %+v", got)
	}

	rec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/daily", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/v1/daily status = %d", rec.Code)
	}
	daily := decodeBody[dailyResponse](t, rec)
	wantTrial, wantSeed := gamecore.DailyTrial(*env.now)
	if daily.TrialID != "daily-2025-12-27" || daily.TrialID != wantTrial {
		t.Errorf("trialId = %q, want %q", daily.TrialID, wantTrial)
	}
	if daily.Date != "2025-12-27" {
		t.Errorf("date = %q", daily.Date)
	}
	if daily.Seed != wantSeed || daily.Seed != gamecore.SeedForDate(*env.now) || daily.Seed == 0 {
		t.Errorf("seed = %d, want %d", daily.Seed, wantSeed)
	}
	if daily.Ticks != 14400 || daily.TickRate != 240 {
		t.Errorf("ticks/tickRate = %d/%d", daily.Ticks, daily.TickRate)
	}

	again := roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/daily", nil))
	if again.Body.String() != rec.Body.String() {
		t.Error("daily response is not deterministic within the same day")
	}

	// Next UTC day produces a new trial id and seed.
	*env.now = env.now.Add(24 * time.Hour)
	next := decodeBody[dailyResponse](t, roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/daily", nil)))
	if next.TrialID != "daily-2025-12-28" || next.Seed != gamecore.SeedForDate(*env.now) || next.Seed == daily.Seed {
		t.Errorf("next day daily = %+v", next)
	}

	// Wrong methods and unknown API routes are JSON errors.
	rec = roundTrip(env.handler, newReq(http.MethodPost, "/health", nil))
	requireJSONError(t, rec, http.StatusMethodNotAllowed)
	if allow := rec.Header().Get("Allow"); allow != "GET" {
		t.Errorf("Allow = %q, want GET", allow)
	}
	rec = roundTrip(env.handler, newReq(http.MethodPost, "/api/v1/daily", nil))
	requireJSONError(t, rec, http.StatusMethodNotAllowed)

	for _, p := range []string{"/api", "/api/", "/api/v1/nope", "/api/v1/replay", "/api/v1/replay/"} {
		rec = roundTrip(env.handler, newReq(http.MethodGet, p, nil))
		requireJSONError(t, rec, http.StatusNotFound)
	}
}

func TestRegisterAPIAndMiddleware(t *testing.T) {
	env := newTestEnv(t, nil)

	mux := http.NewServeMux()
	env.srv.RegisterAPI(mux)

	if got := decodeBody[healthResponse](t, roundTrip(mux, newReq(http.MethodGet, "/health", nil))); got.Status != "ok" {
		t.Fatalf("RegisterAPI /health = %+v", got)
	}
	rec := roundTrip(mux, newReq(http.MethodGet, "/api/v1/daily", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("RegisterAPI /api/v1/daily status = %d", rec.Code)
	}
	if got := decodeBody[dailyResponse](t, rec); got.TrialID != "daily-2025-12-27" {
		t.Fatalf("RegisterAPI daily = %+v", got)
	}
	requireJSONError(t, roundTrip(mux, newReq(http.MethodGet, "/api/nope", nil)), http.StatusNotFound)

	nextCalled := false
	wrapped := env.srv.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		nextCalled = true
		w.WriteHeader(http.StatusNoContent)
	}))

	rec = roundTrip(wrapped, newReq(http.MethodGet, "/some-static-path", nil))
	if rec.Code != http.StatusNoContent || !nextCalled {
		t.Fatalf("non-API request not passed through: code=%d next=%v", rec.Code, nextCalled)
	}

	for _, target := range []string{"/health", "/api/v1/daily", "/share/result?name=A&score=1"} {
		nextCalled = false
		rec = roundTrip(wrapped, newReq(http.MethodGet, target, nil))
		if rec.Code != http.StatusOK || nextCalled {
			t.Errorf("Middleware %s: code=%d nextCalled=%v", target, rec.Code, nextCalled)
		}
	}
}

func TestSubmitLeaderboardReplayRoundtrip(t *testing.T) {
	env := newTestEnv(t, nil)
	trialID, seed := gamecore.DailyTrial(*env.now)

	inputs := patternInputs(0x5A)
	expected := gamecore.SimulateTrial(seed, inputs)
	for salt := byte(1); salt < 64 && len(expected.ReactionCounts) == 0; salt++ {
		inputs = patternInputs(salt)
		expected = gamecore.SimulateTrial(seed, inputs)
	}

	claimed := expected.Score
	rec := env.postScore(trialID, "  Nova  ", inputs, &claimed, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("submit status = %d body=%q", rec.Code, rec.Body.String())
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/json; charset=utf-8" {
		t.Errorf("submit Content-Type = %q", ct)
	}
	resp := decodeBody[submitResponse](t, rec)
	if resp.Rank != 1 || resp.Score != expected.Score || resp.Collected != expected.Collected {
		t.Fatalf("submit response = %+v, expected = %+v", resp, expected)
	}
	if !reflect.DeepEqual(resp.Reactions, expected.ReactionCounts) {
		t.Errorf("reactions = %v, want %v", resp.Reactions, expected.ReactionCounts)
	}
	wantEntry := store.Entry{
		ID:           resp.Entry.ID,
		TrialID:      trialID,
		Name:         "Nova",
		Score:        expected.Score,
		Collected:    expected.Collected,
		InputsBase64: base64.StdEncoding.EncodeToString(inputs),
		CreatedAt:    "2025-12-27T10:00:00Z",
		Seed:         seed,
	}
	if resp.Entry.ID == "" || resp.Entry != wantEntry {
		t.Fatalf("entry = %+v, want %+v", resp.Entry, wantEntry)
	}
	id := resp.Entry.ID

	// Second player with a different score (pick a salt that does not tie the first run).
	inputs2 := patternInputs(0xC3)
	expected2 := gamecore.SimulateTrial(seed, inputs2)
	for salt := byte(0xC4); salt < 0xFF && expected2.Score == expected.Score; salt++ {
		inputs2 = patternInputs(salt)
		expected2 = gamecore.SimulateTrial(seed, inputs2)
	}
	rec = env.postScore(trialID, "Orion", inputs2, nil, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("second submit status = %d body=%q", rec.Code, rec.Body.String())
	}
	resp2 := decodeBody[submitResponse](t, rec)
	wantRank2 := 2
	if expected2.Score > expected.Score {
		wantRank2 = 1
	}
	if resp2.Rank != wantRank2 || resp2.Score != expected2.Score {
		t.Errorf("second submit rank=%d score=%d, want rank=%d score=%d", resp2.Rank, resp2.Score, wantRank2, expected2.Score)
	}

	// Leaderboard with explicit trialId, and defaulting to today's daily trial.
	for _, target := range []string{
		"/api/v1/leaderboard?trialId=" + trialID + "&limit=50",
		"/api/v1/leaderboard",
	} {
		rec = roundTrip(env.handler, newReq(http.MethodGet, target, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s status = %d", target, rec.Code)
		}
		lb := decodeBody[leaderboardResponse](t, rec)
		if lb.TrialID != trialID || len(lb.Entries) != 2 {
			t.Fatalf("leaderboard %s = %+v", target, lb)
		}
		if lb.Entries[0].Rank != 1 || lb.Entries[1].Rank != 2 || lb.Entries[0].Score < lb.Entries[1].Score {
			t.Errorf("leaderboard order wrong: %+v", lb.Entries)
		}
		names := map[string]bool{}
		for _, e := range lb.Entries {
			names[e.Name] = true
			if e.Score <= 0 || e.CreatedAt == "" || e.Collected < 0 {
				t.Errorf("bad entry row: %+v", e)
			}
		}
		if !names["Nova"] || !names["Orion"] {
			t.Errorf("leaderboard missing players: %+v", lb.Entries)
		}
		if strings.Contains(rec.Body.String(), `"inputs"`) {
			t.Errorf("leaderboard leaks replay inputs: %s", rec.Body.String())
		}
	}

	// Limit clamping (1..100; invalid falls back to default).
	limitCases := []struct {
		query string
		want  int
	}{
		{"limit=1", 1},
		{"limit=0", 1},
		{"limit=-5", 1},
		{"limit=1000", 2},
		{"limit=abc", 2},
		{"limit=", 2},
	}
	for _, c := range limitCases {
		rec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/leaderboard?trialId="+trialID+"&"+c.query, nil))
		if rec.Code != http.StatusOK {
			t.Errorf("%s status = %d", c.query, rec.Code)
			continue
		}
		lb := decodeBody[leaderboardResponse](t, rec)
		if len(lb.Entries) != c.want {
			t.Errorf("%s returned %d entries, want %d", c.query, len(lb.Entries), c.want)
		}
	}

	rec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/leaderboard?trialId=Bad_ID", nil))
	requireJSONError(t, rec, http.StatusBadRequest)

	rec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/leaderboard?trialId=empty-trial", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"entries":[]`) {
		t.Errorf("empty leaderboard = %d %s", rec.Code, rec.Body.String())
	}

	// Replay returns the stored inputs for ghosts.
	rec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/replay/"+id, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("replay status = %d body=%q", rec.Code, rec.Body.String())
	}
	replay := decodeBody[replayResponse](t, rec)
	wantReplay := replayResponse{
		ID:           id,
		TrialID:      trialID,
		Name:         "Nova",
		Score:        expected.Score,
		Collected:    expected.Collected,
		Inputs:       base64.StdEncoding.EncodeToString(inputs),
		InputsBase64: base64.StdEncoding.EncodeToString(inputs),
		Seed:         seed,
		CreatedAt:    "2025-12-27T10:00:00Z",
	}
	if replay != wantReplay {
		t.Fatalf("replay = %+v, want %+v", replay, wantReplay)
	}
	requireJSONError(t, roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/replay/doesnotexist", nil)), http.StatusNotFound)
	requireJSONError(t, roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/replay/"+id+"/extra", nil)), http.StatusNotFound)

	// The same store is reloaded by a fresh Server instance.
	reloaded, err := New(Config{StorePath: filepath.Join(env.root, "leaderboard.json"), Now: func() time.Time { return *env.now }})
	if err != nil {
		t.Fatal(err)
	}
	defer reloaded.Close()
	rec = roundTrip(reloaded.Handler(), newReq(http.MethodGet, "/api/v1/leaderboard?trialId="+trialID, nil))
	if lb := decodeBody[leaderboardResponse](t, rec); len(lb.Entries) != 2 {
		t.Fatalf("reloaded leaderboard = %+v", lb)
	}
}

func TestForgedScoreCorrectedAndBestPerName(t *testing.T) {
	env := newTestEnv(t, nil)
	trialID, seed := gamecore.DailyTrial(*env.now)

	base := patternInputs(0x11)
	baseRes := gamecore.SimulateTrial(seed, base)
	var other []byte
	var otherRes gamecore.TrialResult
	for salt := byte(0); salt < 255; salt++ {
		candidate := patternInputs(salt)
		res := gamecore.SimulateTrial(seed, candidate)
		if res.Score != baseRes.Score {
			other, otherRes = candidate, res
			break
		}
	}
	if other == nil {
		t.Fatal("could not find a second input pattern with a different score")
	}
	hiInput, hiRes, loInput, loRes := base, baseRes, other, otherRes
	if otherRes.Score > baseRes.Score {
		hiInput, hiRes, loInput, loRes = other, otherRes, base, baseRes
	}

	// Forged high clientScore is ignored: the verified score is stored.
	forged := 999999
	rec := env.postScore(trialID, "Nova", loInput, &forged, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("forged submit rejected: %d %q", rec.Code, rec.Body.String())
	}
	resp := decodeBody[submitResponse](t, rec)
	if resp.Score != loRes.Score || resp.Entry.Score != loRes.Score || resp.Score == forged {
		t.Fatalf("forged score accepted: %+v (verified %d)", resp, loRes.Score)
	}
	if resp.Entry.Score == hiRes.Score {
		t.Fatal("unexpected score ordering")
	}
	firstID := resp.Entry.ID
	if firstID == "" {
		t.Fatal("missing entry id")
	}

	// Forged low clientScore is also ignored.
	low := -5
	rec = env.postScore(trialID, "Nova", hiInput, &low, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("second submit rejected: %d %q", rec.Code, rec.Body.String())
	}
	resp = decodeBody[submitResponse](t, rec)
	if resp.Score != hiRes.Score || resp.Entry.Score != hiRes.Score {
		t.Fatalf("verified higher score not stored: %+v (want %d)", resp, hiRes.Score)
	}
	if resp.Entry.ID != firstID {
		t.Errorf("best entry ID changed on improvement: %q -> %q", firstID, resp.Entry.ID)
	}
	if resp.Rank != 1 {
		t.Errorf("rank = %d, want 1", resp.Rank)
	}

	// Lower verified submission with a forged-high clientScore keeps the stored best.
	tie := hiRes.Score + 50
	rec = env.postScore(trialID, " Nova ", loInput, &tie, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("lower submit rejected: %d %q", rec.Code, rec.Body.String())
	}
	resp = decodeBody[submitResponse](t, rec)
	if resp.Score != loRes.Score {
		t.Errorf("response score = %d, want verified submission score %d", resp.Score, loRes.Score)
	}
	if resp.Entry.Score != hiRes.Score || resp.Entry.ID != firstID || resp.Entry.InputsBase64 != base64.StdEncoding.EncodeToString(hiInput) {
		t.Errorf("stored best changed on lower score: %+v", resp.Entry)
	}

	rec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/leaderboard?trialId="+trialID, nil))
	lb := decodeBody[leaderboardResponse](t, rec)
	if len(lb.Entries) != 1 || lb.Entries[0].Score != hiRes.Score || lb.Entries[0].Name != "Nova" {
		t.Fatalf("leaderboard after forged attempts = %+v", lb)
	}
}

func TestSubmitValidationErrors(t *testing.T) {
	env := newTestEnv(t, nil)
	trialID := "daily-2025-12-27"
	goodInputs := patternInputs(0x22)
	goodB64 := base64.StdEncoding.EncodeToString(goodInputs)

	postRaw := func(body string) *httptest.ResponseRecorder {
		return roundTrip(env.handler, newReq(http.MethodPost, "/api/v1/scores", []byte(body)))
	}

	requireJSONError(t, postRaw(`{"trialId":`), http.StatusBadRequest)
	requireJSONError(t, postRaw(``), http.StatusBadRequest)
	valid := string(submitBody(trialID, "A", goodInputs, nil, nil))
	requireJSONError(t, postRaw(valid+`{"extra":1}`), http.StatusBadRequest)

	requireJSONError(t, postRaw(fmt.Sprintf(`{"trialId":%q,"name":"A","inputs":"@@@not-base64@@@"}`, trialID)), http.StatusBadRequest)
	short := base64.StdEncoding.EncodeToString([]byte("too short"))
	requireJSONError(t, postRaw(fmt.Sprintf(`{"trialId":%q,"name":"A","inputs":%q}`, trialID, short)), http.StatusBadRequest)
	// 1799 bytes is one short of the minimum.
	almost := base64.StdEncoding.EncodeToString(make([]byte, gamecore.InputBytes-1))
	requireJSONError(t, postRaw(fmt.Sprintf(`{"trialId":%q,"name":"A","inputs":%q}`, trialID, almost)), http.StatusBadRequest)

	for _, trial := range []string{"", "Bad_ID", "UPPER", strings.Repeat("a", 41), "has space", "daily-2025-13-40", "daily-2025-1-1", "daily-2025-02-30", "daily-notadate"} {
		body := fmt.Sprintf(`{"trialId":%q,"name":"A","inputs":%q}`, trial, goodB64)
		requireJSONError(t, postRaw(body), http.StatusBadRequest)
	}
	for _, name := range []string{"", "   ", strings.Repeat("x", 21)} {
		body := fmt.Sprintf(`{"trialId":%q,"name":%q,"inputs":%q}`, trialID, name, goodB64)
		requireJSONError(t, postRaw(body), http.StatusBadRequest)
	}

	// Bodies over 32KB are rejected with 413.
	big := fmt.Sprintf(`{"trialId":%q,"name":"A","inputs":%q,"pad":%q}`, trialID, goodB64, strings.Repeat("x", maxSubmitBodyBytes))
	requireJSONError(t, postRaw(big), http.StatusRequestEntityTooLarge)

	rec := roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/scores", nil))
	requireJSONError(t, rec, http.StatusMethodNotAllowed)
	if allow := rec.Header().Get("Allow"); allow != "POST" {
		t.Errorf("Allow = %q, want POST", allow)
	}
	requireJSONError(t, roundTrip(env.handler, newReq(http.MethodDelete, "/api/v1/scores", nil)), http.StatusMethodNotAllowed)

	// Exactly 1800 bytes is accepted; extra input bytes are trimmed to the canonical 1800.
	extra := make([]byte, gamecore.InputBytes+50)
	copy(extra, goodInputs)
	rec = env.postScore(trialID, "A", extra, nil, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("extra-bytes submit status = %d body=%q", rec.Code, rec.Body.String())
	}
	resp := decodeBody[submitResponse](t, rec)
	decoded, err := base64.StdEncoding.DecodeString(resp.Entry.InputsBase64)
	if err != nil || len(decoded) != gamecore.InputBytes || !bytes.Equal(decoded, goodInputs) {
		t.Fatalf("stored inputs not canonical 1800 bytes: len=%d err=%v", len(decoded), err)
	}
	expected := gamecore.SimulateTrial(gamecore.SeedForDate(*env.now), extra)
	if resp.Score != expected.Score {
		t.Errorf("score with extra bytes = %d, want %d", resp.Score, expected.Score)
	}

	// Unknown JSON fields are ignored.
	rec = postRaw(fmt.Sprintf(`{"trialId":%q,"name":"A","inputs":%q,"foo":"bar"}`, trialID, goodB64))
	if rec.Code != http.StatusOK {
		t.Errorf("unknown field rejected: %d %s", rec.Code, rec.Body.String())
	}
}

func TestTrialSeedsDailyFreeAndDerived(t *testing.T) {
	env := newTestEnv(t, nil)
	inputs := patternInputs(0x33)
	trialID := "daily-2025-12-27"
	dailySeed := gamecore.SeedForDate(*env.now)

	// A client-supplied seed is ignored for daily trials.
	provided := uint32(999)
	rec := env.postScore(trialID, "Daily", inputs, nil, &provided)
	if rec.Code != http.StatusOK {
		t.Fatalf("daily submit = %d %s", rec.Code, rec.Body.String())
	}
	resp := decodeBody[submitResponse](t, rec)
	wantDaily := gamecore.SimulateTrial(dailySeed, inputs)
	if resp.Score != wantDaily.Score || resp.Entry.Seed != dailySeed {
		t.Fatalf("daily submit scores with seed %d, score=%d; want seed=%d score=%d", resp.Entry.Seed, resp.Score, dailySeed, wantDaily.Score)
	}

	// free-* trials honour an explicit seed.
	seed42 := uint32(42)
	rec = env.postScore("free-friday", "Free", inputs, nil, &seed42)
	if rec.Code != http.StatusOK {
		t.Fatalf("free submit = %d %s", rec.Code, rec.Body.String())
	}
	freeResp := decodeBody[submitResponse](t, rec)
	wantFree := gamecore.SimulateTrial(42, inputs)
	if freeResp.Score != wantFree.Score || freeResp.Entry.Seed != 42 {
		t.Fatalf("free seed submit = %+v, want score %d seed 42", freeResp, wantFree.Score)
	}
	replay := decodeBody[replayResponse](t, roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/replay/"+freeResp.Entry.ID, nil)))
	if replay.Seed != 42 || replay.Inputs != base64.StdEncoding.EncodeToString(inputs) {
		t.Fatalf("free replay = %+v", replay)
	}
	if sim := gamecore.SimulateTrial(replay.Seed, inputs); sim.Score != freeResp.Score {
		t.Errorf("replay seed does not reproduce score: %d != %d", sim.Score, freeResp.Score)
	}

	// free-* without a seed, and other non-daily IDs, use a stable derived seed.
	for _, id := range []string{"free-saturday", "custom-trial-9"} {
		rec = env.postScore(id, "Derived", inputs, nil, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("derived submit %s = %d %s", id, rec.Code, rec.Body.String())
		}
		derived := decodeBody[submitResponse](t, rec)
		replay = decodeBody[replayResponse](t, roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/replay/"+derived.Entry.ID, nil)))
		if replay.Seed == 0 || replay.Seed == 42 {
			t.Errorf("%s replay seed = %d", id, replay.Seed)
		}
		if derived.Entry.Seed != replay.Seed {
			t.Errorf("%s entry seed %d != replay seed %d", id, derived.Entry.Seed, replay.Seed)
		}
		if sim := gamecore.SimulateTrial(replay.Seed, inputs); sim.Score != derived.Score {
			t.Errorf("%s score %d does not match derived seed %d simulation (%d)", id, derived.Score, replay.Seed, sim.Score)
		}
		// Repeating the same trial id and inputs derives the same seed and score.
		rec2 := env.postScore(id, "DerivedTwo", inputs, nil, nil)
		derived2 := decodeBody[submitResponse](t, rec2)
		if derived2.Score != derived.Score || derived2.Entry.Seed != derived.Entry.Seed {
			t.Errorf("%s derivation not stable: %+v vs %+v", id, derived2, derived)
		}
	}

	// A provided seed is ignored outside free-* trials.
	rec = env.postScore("custom-trial-9", "DerivedThree", inputs, nil, &seed42)
	withSeed := decodeBody[submitResponse](t, rec)
	if withSeed.Entry.Seed == 42 {
		t.Errorf("custom trial honoured seed outside free-*: %+v", withSeed)
	}
}

func TestRateLimit(t *testing.T) {
	env := newTestEnv(t, func(cfg *Config) { cfg.RateLimitPerMinute = 2 })
	trialID, _ := gamecore.DailyTrial(*env.now)
	inputs := patternInputs(0x44)
	body := submitBody(trialID, "Racer", inputs, nil, nil)

	postFrom := func(remoteAddr string, b []byte) *httptest.ResponseRecorder {
		req := newReq(http.MethodPost, "/api/v1/scores", b)
		req.RemoteAddr = remoteAddr
		return roundTrip(env.handler, req)
	}

	if rec := postFrom("203.0.113.5:1111", body); rec.Code != http.StatusOK {
		t.Fatalf("first request = %d %s", rec.Code, rec.Body.String())
	}
	if rec := postFrom("203.0.113.5:2222", body); rec.Code != http.StatusOK {
		t.Fatalf("second request = %d %s", rec.Code, rec.Body.String())
	}
	rec := postFrom("203.0.113.5:3333", body)
	requireJSONError(t, rec, http.StatusTooManyRequests)
	if ra := rec.Header().Get("Retry-After"); ra != "60" {
		t.Errorf("Retry-After = %q, want 60", ra)
	}

	// Different IP is unaffected (X-Forwarded-For is not trusted).
	req := newReq(http.MethodPost, "/api/v1/scores", body)
	req.RemoteAddr = "203.0.113.6:1111"
	req.Header.Set("X-Forwarded-For", "203.0.113.5")
	if rec := roundTrip(env.handler, req); rec.Code != http.StatusOK {
		t.Fatalf("other IP request = %d %s", rec.Code, rec.Body.String())
	}
	// Spoofing X-Forwarded-For does not escape the original IP's limit.
	req = newReq(http.MethodPost, "/api/v1/scores", body)
	req.RemoteAddr = "203.0.113.5:4444"
	req.Header.Set("X-Forwarded-For", "198.51.100.77")
	requireJSONError(t, roundTrip(env.handler, req), http.StatusTooManyRequests)

	// Read endpoints are not rate limited.
	if rec := roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/leaderboard", nil)); rec.Code != http.StatusOK {
		t.Errorf("leaderboard rate limited: %d", rec.Code)
	}
	if rec := roundTrip(env.handler, newReq(http.MethodGet, "/health", nil)); rec.Code != http.StatusOK {
		t.Errorf("health rate limited: %d", rec.Code)
	}

	// Window resets after a minute.
	*env.now = env.now.Add(61 * time.Second)
	if rec := postFrom("203.0.113.5:5555", body); rec.Code != http.StatusOK {
		t.Fatalf("request after window = %d %s", rec.Code, rec.Body.String())
	}

	// Invalid submissions also consume the quota for their IP.
	bad := []byte(`{"trialId":"daily-2025-12-27","name":"A","inputs":"!!!"}`)
	for i := 0; i < 2; i++ {
		requireJSONError(t, postFrom("198.51.100.9:9999", bad), http.StatusBadRequest)
	}
	requireJSONError(t, postFrom("198.51.100.9:9999", bad), http.StatusTooManyRequests)
}

func TestCORS(t *testing.T) {
	t.Run("allowlist", func(t *testing.T) {
		env := newTestEnv(t, func(cfg *Config) {
			cfg.AllowedOrigins = []string{"https://play.example", "https://studio.example/"}
		})

		req := newReq(http.MethodGet, "/api/v1/daily", nil)
		req.Header.Set("Origin", "https://play.example")
		rec := roundTrip(env.handler, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("daily with allowed origin = %d", rec.Code)
		}
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "https://play.example" {
			t.Errorf("ACAO = %q", got)
		}
		if vary := rec.Header().Get("Vary"); !strings.Contains(vary, "Origin") {
			t.Errorf("Vary = %q, want Origin", vary)
		}
		if rec.Header().Get("X-Content-Type-Options") != "nosniff" || rec.Header().Get("Referrer-Policy") == "" {
			t.Error("security headers missing on CORS response")
		}

		// Trailing slash on configured origin still matches.
		req = newReq(http.MethodGet, "/api/v1/daily", nil)
		req.Header.Set("Origin", "https://studio.example")
		rec = roundTrip(env.handler, req)
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "https://studio.example" {
			t.Errorf("trailing-slash origin ACAO = %q", got)
		}

		// Disallowed origin: request still succeeds, no CORS headers.
		req = newReq(http.MethodGet, "/api/v1/daily", nil)
		req.Header.Set("Origin", "https://evil.example")
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusOK {
			t.Errorf("daily with disallowed origin = %d", rec.Code)
		}
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Errorf("ACAO for disallowed origin = %q", got)
		}

		// Preflight for allowed origin.
		req = newReq(http.MethodOptions, "/api/v1/scores", nil)
		req.Header.Set("Origin", "https://play.example")
		req.Header.Set("Access-Control-Request-Method", "POST")
		req.Header.Set("Access-Control-Request-Headers", "Content-Type")
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusNoContent {
			t.Fatalf("preflight status = %d", rec.Code)
		}
		if rec.Body.Len() != 0 {
			t.Errorf("preflight body = %q, want empty", rec.Body.String())
		}
		if rec.Header().Get("Access-Control-Allow-Origin") != "https://play.example" {
			t.Errorf("preflight ACAO = %q", rec.Header().Get("Access-Control-Allow-Origin"))
		}
		if methods := rec.Header().Get("Access-Control-Allow-Methods"); !strings.Contains(methods, "POST") || !strings.Contains(methods, "GET") {
			t.Errorf("preflight Allow-Methods = %q", methods)
		}
		if headers := rec.Header().Get("Access-Control-Allow-Headers"); !strings.Contains(headers, "Content-Type") {
			t.Errorf("preflight Allow-Headers = %q", headers)
		}
		if rec.Header().Get("Access-Control-Max-Age") == "" {
			t.Error("preflight Max-Age missing")
		}

		// Preflight for disallowed origin returns 204 without allow headers.
		req = newReq(http.MethodOptions, "/api/v1/scores", nil)
		req.Header.Set("Origin", "https://evil.example")
		req.Header.Set("Access-Control-Request-Method", "POST")
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusNoContent {
			t.Errorf("disallowed preflight status = %d", rec.Code)
		}
		if rec.Header().Get("Access-Control-Allow-Origin") != "" || rec.Header().Get("Access-Control-Allow-Methods") != "" {
			t.Errorf("disallowed preflight leaked CORS headers: %v", rec.Header())
		}

		// Actual POST response carries CORS headers too.
		inputs := patternInputs(0x55)
		req = newReq(http.MethodPost, "/api/v1/scores", submitBody("daily-2025-12-27", "Cors", inputs, nil, nil))
		req.Header.Set("Origin", "https://play.example")
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusOK || rec.Header().Get("Access-Control-Allow-Origin") != "https://play.example" {
			t.Errorf("POST CORS: status=%d ACAO=%q body=%s", rec.Code, rec.Header().Get("Access-Control-Allow-Origin"), rec.Body.String())
		}
	})

	t.Run("wildcard", func(t *testing.T) {
		env := newTestEnv(t, func(cfg *Config) { cfg.AllowedOrigins = []string{"*"} })
		req := newReq(http.MethodGet, "/api/v1/daily", nil)
		req.Header.Set("Origin", "https://anything.example")
		rec := roundTrip(env.handler, req)
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "*" {
			t.Errorf("wildcard ACAO = %q, want *", got)
		}
		req = newReq(http.MethodOptions, "/api/v1/scores", nil)
		req.Header.Set("Origin", "https://anything.example")
		req.Header.Set("Access-Control-Request-Method", "POST")
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusNoContent || rec.Header().Get("Access-Control-Allow-Origin") != "*" {
			t.Errorf("wildcard preflight: %d ACAO=%q", rec.Code, rec.Header().Get("Access-Control-Allow-Origin"))
		}
		if !strings.Contains(rec.Header().Get("Access-Control-Allow-Methods"), "POST") {
			t.Errorf("wildcard preflight methods = %q", rec.Header().Get("Access-Control-Allow-Methods"))
		}
	})

	t.Run("same-origin-only", func(t *testing.T) {
		env := newTestEnv(t, nil)
		req := newReq(http.MethodGet, "/api/v1/daily", nil)
		req.Header.Set("Origin", "https://play.example")
		rec := roundTrip(env.handler, req)
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Errorf("same-origin-only ACAO = %q, want empty", got)
		}
		req = newReq(http.MethodOptions, "/api/v1/scores", nil)
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusNoContent || rec.Header().Get("Access-Control-Allow-Origin") != "" {
			t.Errorf("same-origin preflight: %d ACAO=%q", rec.Code, rec.Header().Get("Access-Control-Allow-Origin"))
		}
	})
}

func TestStaticServing(t *testing.T) {
	env := newTestEnv(t, nil)

	t.Run("cache headers and content types", func(t *testing.T) {
		cases := []struct {
			path        string
			cache       string
			contentType string
			bodyPart    string
		}{
			{"/", revalidateCache, "text/html; charset=utf-8", "<div id=\"root\">game</div>"},
			{"/index.html", revalidateCache, "text/html; charset=utf-8", "<div id=\"root\">game</div>"},
			{"/assets/app-abc123.js", immutableCache, "text/javascript; charset=utf-8", "console.log('hi');"},
			{"/style.css", revalidateCache, "text/css; charset=utf-8", "body{color:red}"},
			{"/rules.html", revalidateCache, "text/html; charset=utf-8", "<h1>Rules</h1>"},
			{"/favicon.svg", plainNoCache, "image/svg+xml", "<svg"},
		}
		for _, c := range cases {
			rec := roundTrip(env.handler, newReq(http.MethodGet, c.path, nil))
			if rec.Code != http.StatusOK {
				t.Errorf("GET %s status = %d", c.path, rec.Code)
				continue
			}
			if got := rec.Header().Get("Cache-Control"); got != c.cache {
				t.Errorf("GET %s Cache-Control = %q, want %q", c.path, got, c.cache)
			}
			if got := rec.Header().Get("Content-Type"); got != c.contentType {
				t.Errorf("GET %s Content-Type = %q, want %q", c.path, got, c.contentType)
			}
			if !strings.Contains(rec.Body.String(), c.bodyPart) {
				t.Errorf("GET %s body missing %q", c.path, c.bodyPart)
			}
			if rec.Header().Get("X-Content-Type-Options") != "nosniff" || rec.Header().Get("Referrer-Policy") == "" {
				t.Errorf("GET %s missing security headers", c.path)
			}
		}

		// Query strings do not affect static lookup.
		rec := roundTrip(env.handler, newReq(http.MethodGet, "/style.css?v=123", nil))
		if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "text/css; charset=utf-8" {
			t.Errorf("GET /style.css?v=123 = %d %q", rec.Code, rec.Header().Get("Content-Type"))
		}

		// Binary file is served verbatim with default no-cache.
		rec = roundTrip(env.handler, newReq(http.MethodGet, "/data.bin", nil))
		if rec.Code != http.StatusOK || rec.Body.Len() != 256 || rec.Body.Bytes()[255] != 255 {
			t.Errorf("GET /data.bin = %d len=%d", rec.Code, rec.Body.Len())
		}
		if got := rec.Header().Get("Cache-Control"); got != plainNoCache {
			t.Errorf("GET /data.bin Cache-Control = %q", got)
		}
	})

	t.Run("head range and redirects", func(t *testing.T) {
		rec := roundTrip(env.handler, newReq(http.MethodHead, "/", nil))
		if rec.Code != http.StatusOK || rec.Body.Len() != 0 {
			t.Errorf("HEAD / = %d len=%d", rec.Code, rec.Body.Len())
		}
		if ct := rec.Header().Get("Content-Type"); ct != "text/html; charset=utf-8" {
			t.Errorf("HEAD / Content-Type = %q", ct)
		}
		if cc := rec.Header().Get("Cache-Control"); cc != revalidateCache {
			t.Errorf("HEAD / Cache-Control = %q", cc)
		}
		if cl := rec.Header().Get("Content-Length"); cl == "" || cl == "0" {
			t.Errorf("HEAD / Content-Length = %q", cl)
		}

		req := newReq(http.MethodGet, "/assets/app-abc123.js", nil)
		req.Header.Set("Range", "bytes=0-6")
		rec = roundTrip(env.handler, req)
		if rec.Code != http.StatusPartialContent {
			t.Fatalf("range status = %d", rec.Code)
		}
		if rec.Body.String() != "console" {
			t.Errorf("range body = %q, want %q", rec.Body.String(), "console")
		}
		if cr := rec.Header().Get("Content-Range"); cr != "bytes 0-6/19" {
			t.Errorf("Content-Range = %q", cr)
		}
		if cc := rec.Header().Get("Cache-Control"); cc != immutableCache {
			t.Errorf("range Cache-Control = %q", cc)
		}

		for _, p := range []string{"/missing", "/assets/missing.js", "/deep/link", "/rules.html/extra", "/assets/"} {
			rec = roundTrip(env.handler, newReq(http.MethodGet, p, nil))
			if rec.Code != http.StatusFound || rec.Header().Get("Location") != "/" {
				t.Errorf("GET %s = %d Location=%q, want 302 /", p, rec.Code, rec.Header().Get("Location"))
			}
		}
		rec = roundTrip(env.handler, newReq(http.MethodHead, "/missing", nil))
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != "/" {
			t.Errorf("HEAD /missing = %d Location=%q", rec.Code, rec.Header().Get("Location"))
		}
		rec = roundTrip(env.handler, newReq(http.MethodPost, "/missing", nil))
		if rec.Code != http.StatusTemporaryRedirect || rec.Header().Get("Location") != "/" {
			t.Errorf("POST /missing = %d Location=%q, want 307 /", rec.Code, rec.Header().Get("Location"))
		}
	})

	t.Run("path traversal protection", func(t *testing.T) {
		requests := []*http.Request{
			newReq(http.MethodGet, "/../secret.txt", nil),
			newReq(http.MethodGet, "/%2e%2e/secret.txt", nil),
			newReq(http.MethodGet, "/assets/../../secret.txt", nil),
		}
		for _, raw := range []string{"/..\\secret.txt", "/assets/..\\..\\secret.txt", "/../secret.txt"} {
			req := newReq(http.MethodGet, "/", nil)
			req.URL.Path = raw
			requests = append(requests, req)
		}
		for _, req := range requests {
			rec := roundTrip(env.handler, req)
			if strings.Contains(rec.Body.String(), "TOP SECRET") {
				t.Fatalf("path traversal leaked secret for %q", req.URL.Path)
			}
			if rec.Code == http.StatusOK {
				t.Errorf("path traversal %q returned 200", req.URL.Path)
			}
			if rec.Code != http.StatusBadRequest {
				t.Errorf("path traversal %q status = %d, want 400", req.URL.Path, rec.Code)
			}
		}

		// Any explicit ".." segment is refused, even when it would clean to a path inside dist.
		rec := roundTrip(env.handler, newReq(http.MethodGet, "/assets/../index.html", nil))
		if rec.Code != http.StatusBadRequest || strings.Contains(rec.Body.String(), "<div id=\"root\">") {
			t.Errorf("dotdot segment status = %d, want 400", rec.Code)
		}
	})
}

func TestStaticMissingDist(t *testing.T) {
	t.Run("empty dist dir", func(t *testing.T) {
		env := newTestEnv(t, func(cfg *Config) { cfg.DistDir = "" })
		rec := roundTrip(env.handler, newReq(http.MethodGet, "/", nil))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("GET / with empty DistDir = %d", rec.Code)
		}
		if body := rec.Body.String(); !strings.Contains(strings.ToLower(body), "dist") || !strings.Contains(strings.ToLower(body), "build") {
			t.Errorf("503 body not helpful: %q", body)
		}
		if rec.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("503 Cache-Control = %q", rec.Header().Get("Cache-Control"))
		}
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/assets/app.js", nil)); rec.Code != http.StatusServiceUnavailable {
			t.Errorf("static asset with empty DistDir = %d", rec.Code)
		}
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/health", nil)); rec.Code != http.StatusOK {
			t.Errorf("API health with empty DistDir = %d", rec.Code)
		}
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/daily", nil)); rec.Code != http.StatusOK {
			t.Errorf("API daily with empty DistDir = %d", rec.Code)
		}
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/share/result?name=A&score=1", nil)); rec.Code != http.StatusOK {
			t.Errorf("share page with empty DistDir = %d", rec.Code)
		}
	})

	t.Run("missing dist dir", func(t *testing.T) {
		missing := filepath.Join(t.TempDir(), "no-such-dist")
		env := newTestEnv(t, func(cfg *Config) { cfg.DistDir = missing })
		rec := roundTrip(env.handler, newReq(http.MethodGet, "/", nil))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("GET / with missing DistDir = %d", rec.Code)
		}
		if !strings.Contains(rec.Body.String(), "no-such-dist") {
			t.Errorf("503 body should name the missing directory: %q", rec.Body.String())
		}
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/health", nil)); rec.Code != http.StatusOK {
			t.Errorf("API health with missing DistDir = %d", rec.Code)
		}
	})

	t.Run("missing index", func(t *testing.T) {
		dir := t.TempDir()
		writeTestFile(t, filepath.Join(dir, "plain.txt"), []byte("hello"))
		env := newTestEnv(t, func(cfg *Config) { cfg.DistDir = dir })
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/", nil)); rec.Code != http.StatusServiceUnavailable {
			t.Errorf("GET / without index = %d, want 503", rec.Code)
		}
		if rec := roundTrip(env.handler, newReq(http.MethodGet, "/plain.txt", nil)); rec.Code != http.StatusOK {
			t.Errorf("GET /plain.txt without index = %d, want 200", rec.Code)
		}
	})
}

func TestSharePageAndCard(t *testing.T) {
	env := newTestEnv(t, nil)

	cardTarget := "/api/v1/card.svg?name=" + url.QueryEscape("Nova & <Co>") + "&score=4321&trial=daily-2025-12-27&realm=Ember"
	cardRec := roundTrip(env.handler, newReq(http.MethodGet, cardTarget, nil))
	if cardRec.Code != http.StatusOK {
		t.Fatalf("card status = %d", cardRec.Code)
	}
	if ct := cardRec.Header().Get("Content-Type"); ct != "image/svg+xml" {
		t.Errorf("card Content-Type = %q", ct)
	}
	if cc := cardRec.Header().Get("Cache-Control"); cc != "public, max-age=300" {
		t.Errorf("card Cache-Control = %q", cc)
	}
	cardBody := cardRec.Body.String()
	for _, want := range []string{
		`<svg xmlns="http://www.w3.org/2000/svg"`,
		"Mnemorinne: The World We Left Behind",
		">4321</text>",
		"Nova &amp; &lt;Co&gt;",
		DefaultRepoURL,
		"SEVEN ELEMENTS",
		"#DE0000", "#1C94E9", "#800089", "#009C17", "#59CFDA", "#FFAA44", "#75C2AA",
		"<title>Pyra</title>", "<title>Aero</title>",
		"daily-2025-12-27",
		"Ember",
	} {
		if !strings.Contains(cardBody, want) {
			t.Errorf("card SVG missing %q", want)
		}
	}
	// Must be well-formed XML, including attribute/text escaping.
	dec := xml.NewDecoder(strings.NewReader(cardBody))
	for {
		_, err := dec.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatalf("card SVG is not valid XML: %v", err)
		}
	}

	// Defaults when parameters are missing.
	cardRec = roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/card.svg", nil))
	if cardRec.Code != http.StatusOK {
		t.Fatalf("default card status = %d", cardRec.Code)
	}
	cardDefault := cardRec.Body.String()
	for _, want := range []string{"Wanderer", ">0</text>", "mnemorinne", "Heartroot"} {
		if !strings.Contains(cardDefault, want) {
			t.Errorf("default card missing %q", want)
		}
	}
	if rec := roundTrip(env.handler, newReq(http.MethodPost, "/api/v1/card.svg", nil)); rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("POST card.svg = %d, want 405", rec.Code)
	}

	t.Run("share page metadata and escaping", func(t *testing.T) {
		target := "/share/result?name=" + url.QueryEscape("Nova") + "&score=4321&trial=daily-2025-12-27&realm=Ember"
		req := newReq(http.MethodGet, target, nil)
		req.Host = "share.example.test"
		req.Header.Set("X-Forwarded-Proto", "https")
		rec := roundTrip(env.handler, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("share status = %d", rec.Code)
		}
		if ct := rec.Header().Get("Content-Type"); ct != "text/html; charset=utf-8" {
			t.Errorf("share Content-Type = %q", ct)
		}
		if cc := rec.Header().Get("Cache-Control"); cc != "public, max-age=300" {
			t.Errorf("share Cache-Control = %q", cc)
		}
		if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Error("share missing nosniff")
		}
		page := rec.Body.String()
		if !strings.Contains(page, "<title>Mnemorinne: The World We Left Behind</title>") {
			t.Error("share page missing title")
		}
		if got := metaContent(t, page, "property", "og:title"); got != "Mnemorinne: The World We Left Behind" {
			t.Errorf("og:title = %q", got)
		}
		desc := metaContent(t, page, "property", "og:description")
		if !strings.Contains(desc, "Nova") || !strings.Contains(desc, "4321") || !strings.Contains(desc, "daily-2025-12-27") {
			t.Errorf("og:description = %q", desc)
		}
		ogImage := metaContent(t, page, "property", "og:image")
		u, err := url.Parse(ogImage)
		if err != nil {
			t.Fatalf("og:image not a URL: %v", err)
		}
		if u.Scheme != "https" || u.Host != "share.example.test" || u.Path != "/api/v1/card.svg" {
			t.Fatalf("og:image = %q", ogImage)
		}
		q := u.Query()
		if q.Get("name") != "Nova" || q.Get("score") != "4321" || q.Get("trial") != "daily-2025-12-27" || q.Get("realm") != "Ember" {
			t.Errorf("og:image query = %v", q)
		}
		if got := metaContent(t, page, "property", "og:url"); got != "https://share.example.test"+target {
			t.Errorf("og:url = %q", got)
		}
		if got := metaContent(t, page, "property", "og:type"); got != "website" {
			t.Errorf("og:type = %q", got)
		}
		if got := metaContent(t, page, "name", "twitter:card"); got != "summary_large_image" {
			t.Errorf("twitter:card = %q", got)
		}
		if got := metaContent(t, page, "name", "twitter:image"); got != ogImage {
			t.Errorf("twitter:image = %q, want %q", got, ogImage)
		}
		if got := metaContent(t, page, "name", "twitter:title"); got != "Mnemorinne: The World We Left Behind" {
			t.Errorf("twitter:title = %q", got)
		}

		// Inline SVG matches the card endpoint for the same parameters.
		inlineSvg := env.srv.renderCardSVG(parseCardParams(url.Values{
			"name": {"Nova"}, "score": {"4321"}, "trial": {"daily-2025-12-27"}, "realm": {"Ember"},
		}))
		if !strings.Contains(page, inlineSvg) {
			t.Error("share page does not inline the SVG card")
		}
		if !strings.Contains(page, `<a class="play" href="/">Play Mnemorinne: The World We Left Behind</a>`) {
			t.Error("share page missing play link")
		}
		if !strings.Contains(page, `href="`+DefaultRepoURL+`"`) {
			t.Error("share page missing repo link")
		}

		// Without X-Forwarded-Proto the scheme is http.
		req = newReq(http.MethodGet, target, nil)
		req.Host = "cards.example.test"
		rec = roundTrip(env.handler, req)
		ogImage = metaContent(t, rec.Body.String(), "property", "og:image")
		if !strings.HasPrefix(ogImage, "http://cards.example.test/api/v1/card.svg?") {
			t.Errorf("http og:image = %q", ogImage)
		}

		// Comma-separated X-Forwarded-Proto takes the first hop.
		req = newReq(http.MethodGet, target, nil)
		req.Host = "cards.example.test"
		req.Header.Set("X-Forwarded-Proto", "https, http")
		rec = roundTrip(env.handler, req)
		if ogImage = metaContent(t, rec.Body.String(), "property", "og:image"); !strings.HasPrefix(ogImage, "https://cards.example.test/") {
			t.Errorf("forwarded comma proto og:image = %q", ogImage)
		}
	})

	t.Run("malicious parameters are escaped", func(t *testing.T) {
		name := `<script>alert("x")</script>&`
		trial := `x"><script>alert(1)</script>`
		realm := `<b>r</b>`
		target := "/share/result?name=" + url.QueryEscape(name) + "&score=7&trial=" + url.QueryEscape(trial) + "&realm=" + url.QueryEscape(realm)
		rec := roundTrip(env.handler, newReq(http.MethodGet, target, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("share status = %d", rec.Code)
		}
		page := rec.Body.String()
		if strings.Contains(page, "<script") {
			t.Fatal("share page contains unescaped script tag")
		}
		if strings.Contains(page, "<b>r</b>") {
			t.Fatal("share page contains unescaped realm markup")
		}
		for _, want := range []string{"&lt;script&gt;alert(", "&lt;b&gt;r&lt;/b&gt;", "&lt;script&gt;alert(1)&lt;/script&gt;"} {
			if !strings.Contains(page, want) {
				t.Errorf("share page missing escaped text %q", want)
			}
		}
		desc := metaContent(t, page, "property", "og:description")
		if !strings.Contains(desc, `alert("x")`) {
			t.Errorf("og:description lost content: %q", desc)
		}
		// Inline SVG must still be valid XML with hostile input.
		start := strings.Index(page, "<svg")
		end := strings.Index(page, "</svg>")
		if start < 0 || end < start {
			t.Fatal("inline SVG not found")
		}
		dec := xml.NewDecoder(strings.NewReader(page[start : end+len("</svg>")]))
		for {
			_, err := dec.Token()
			if err == io.EOF {
				break
			}
			if err != nil {
				t.Fatalf("inline SVG with hostile input is invalid XML: %v", err)
			}
		}
	})

	t.Run("score sanitising and bad methods", func(t *testing.T) {
		cases := []struct {
			raw  string
			want string
		}{
			{"abc", "0"},
			{"-50", "0"},
			{"", "0"},
			{"99999999999", "9999999"},
			{"42", "42"},
		}
		for _, c := range cases {
			target := "/share/result?name=A&score=" + url.QueryEscape(c.raw)
			rec := roundTrip(env.handler, newReq(http.MethodGet, target, nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("share score=%q status = %d", c.raw, rec.Code)
			}
			og := metaContent(t, rec.Body.String(), "property", "og:image")
			u, _ := url.Parse(og)
			if got := u.Query().Get("score"); got != c.want {
				t.Errorf("share score=%q -> og score %q, want %q", c.raw, got, c.want)
			}
			cardRec := roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/card.svg?score="+url.QueryEscape(c.raw), nil))
			if !strings.Contains(cardRec.Body.String(), ">"+c.want+"</text>") {
				t.Errorf("card score=%q missing >%s</text>", c.raw, c.want)
			}
		}
		if rec := roundTrip(env.handler, newReq(http.MethodPost, "/share/result", nil)); rec.Code != http.StatusMethodNotAllowed {
			t.Errorf("POST /share/result = %d, want 405", rec.Code)
		}
	})

	t.Run("custom repo url", func(t *testing.T) {
		custom := "https://example.org/custom-repo"
		env2 := newTestEnv(t, func(cfg *Config) { cfg.RepoURL = custom })
		card := roundTrip(env2.handler, newReq(http.MethodGet, "/api/v1/card.svg?name=A&score=5", nil))
		if card.Code != http.StatusOK || !strings.Contains(card.Body.String(), custom) {
			t.Errorf("custom repo missing from card: %d", card.Code)
		}
		share := roundTrip(env2.handler, newReq(http.MethodGet, "/share/result?name=A&score=5", nil))
		if share.Code != http.StatusOK || !strings.Contains(share.Body.String(), `href="`+custom+`"`) {
			t.Errorf("custom repo missing from share page: %d", share.Code)
		}
		if strings.Contains(card.Body.String(), DefaultRepoURL) {
			t.Error("default repo still present with custom RepoURL")
		}
	})
}

func TestLeaderboardDefaultLimitAndNoStoreFields(t *testing.T) {
	env := newTestEnv(t, nil)
	trialID := "daily-2025-12-27"
	inputs := patternInputs(0x66)
	for i := 0; i < 3; i++ {
		rec := env.postScore(trialID, fmt.Sprintf("P%d", i), inputs, nil, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("submit %d: %d %s", i, rec.Code, rec.Body.String())
		}
	}
	rec := roundTrip(env.handler, newReq(http.MethodGet, "/api/v1/leaderboard?trialId="+trialID, nil))
	lb := decodeBody[leaderboardResponse](t, rec)
	if len(lb.Entries) != 3 {
		t.Fatalf("entries = %d, want 3", len(lb.Entries))
	}
	// Same score submitted at the same fixed timestamp: ranks follow CreatedAt asc then ID.
	for i, e := range lb.Entries {
		if e.Rank != i+1 {
			t.Errorf("entry %d rank = %d", i, e.Rank)
		}
		if e.CreatedAt != "2025-12-27T10:00:00Z" {
			t.Errorf("entry %d createdAt = %q", i, e.CreatedAt)
		}
	}
	// Raw JSON keys are camelCase as documented.
	raw := rec.Body.String()
	for _, key := range []string{`"trialId"`, `"entries"`, `"rank"`, `"name"`, `"score"`, `"collected"`, `"createdAt"`} {
		if !strings.Contains(raw, key) {
			t.Errorf("leaderboard JSON missing key %s: %s", key, raw)
		}
	}
}
