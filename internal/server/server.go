// Package server exposes the Mnemorinne: The World We Left Behind HTTP API, shareable result cards,
// and static dist/ hosting using only the Go standard library.
package server

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/richie-rich90454/mnemorinne/internal/gamecore"
	"github.com/richie-rich90454/mnemorinne/internal/store"
)

// DefaultRepoURL is the project repository linked from cards and share pages.
const DefaultRepoURL = "https://github.com/richie-rich90454/mnemorinne"

const (
	defaultRateLimitPerMinute = 60
	maxSubmitBodyBytes        = 32 << 10
	maxLeaderboardLimit       = 100
	defaultLeaderboardLimit   = 50
)

// Config configures a Server. Zero values are usable: an in-memory store, no static
// hosting (static requests return 503), the default repo URL, same-origin-only CORS,
// 60 score submissions per minute per IP, and time.Now.
type Config struct {
	// StorePath is the JSON leaderboard file. Empty keeps the leaderboard in memory.
	StorePath string
	// DistDir is the built static client directory. Empty or missing serves a helpful 503.
	DistDir string
	// RepoURL is linked from share pages and cards. Empty uses DefaultRepoURL.
	RepoURL string
	// AllowedOrigins lists CORS origins for API responses. Empty allows same-origin only;
	// "*" allows any origin.
	AllowedOrigins []string
	// RateLimitPerMinute caps POST /api/v1/scores per client IP per fixed minute window.
	// Zero (or negative) uses the default of 60.
	RateLimitPerMinute int
	// Now overrides the clock for tests. Nil uses time.Now.
	Now func() time.Time
}

// Server serves the API and static assets. Create with New and release with Close.
type Server struct {
	cfg    Config
	store  *store.Store
	apiMux *http.ServeMux

	rateMu sync.Mutex
	rates  map[string]*rateWindow
}

type rateWindow struct {
	start time.Time
	count int
}

// New creates a Server, opening the leaderboard store at cfg.StorePath.
func New(cfg Config) (*Server, error) {
	st, err := store.New(cfg.StorePath)
	if err != nil {
		return nil, err
	}
	if cfg.RepoURL == "" {
		cfg.RepoURL = DefaultRepoURL
	}
	if cfg.RateLimitPerMinute <= 0 {
		cfg.RateLimitPerMinute = defaultRateLimitPerMinute
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	s := &Server{
		cfg:    cfg,
		store:  st,
		apiMux: http.NewServeMux(),
		rates:  make(map[string]*rateWindow),
	}
	s.RegisterAPI(s.apiMux)
	return s, nil
}

// Close closes the underlying store.
func (s *Server) Close() error {
	if s.store == nil {
		return nil
	}
	return s.store.Close()
}

// RegisterAPI registers the health, API, and share endpoints on mux. Pair it with
// Middleware (or use Handler) to get CORS preflight, rate limiting, and security headers.
func (s *Server) RegisterAPI(mux *http.ServeMux) {
	mux.HandleFunc("/health", s.handleHealth)
	mux.HandleFunc("/api", s.handleAPINotFound)
	mux.HandleFunc("/api/", s.handleAPINotFound)
	mux.HandleFunc("/api/v1/daily", s.handleDaily)
	mux.HandleFunc("/api/v1/leaderboard", s.handleLeaderboard)
	mux.HandleFunc("/api/v1/scores", s.handleSubmitScore)
	mux.HandleFunc("/api/v1/replay", s.handleAPINotFound)
	mux.HandleFunc("/api/v1/replay/", s.handleReplay)
	mux.HandleFunc("/api/v1/card.svg", s.handleCardSVG)
	mux.HandleFunc("/share/result", s.handleShareResult)
}

// Middleware intercepts /health, /api/*, and /share/result with the API stack
// (security headers, CORS/preflight, rate limiting) and passes every other request to next.
func (s *Server) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if isAPIPath(r.URL.Path) {
			s.serveAPI(w, r)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// Handler returns the full stack: API, share pages, and static dist hosting with
// cache headers, HEAD/Range support, and unknown-path redirects to "/".
func (s *Server) Handler() http.Handler {
	return s.Middleware(http.HandlerFunc(s.serveStatic))
}

func isAPIPath(p string) bool {
	return p == "/health" || p == "/api" || strings.HasPrefix(p, "/api/") || p == "/share/result"
}

func (s *Server) serveAPI(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
	h.Add("Vary", "Origin")

	origin := r.Header.Get("Origin")
	allowed, wildcard := s.originAllowed(origin)
	if origin != "" && allowed {
		if wildcard {
			h.Set("Access-Control-Allow-Origin", "*")
		} else {
			h.Set("Access-Control-Allow-Origin", origin)
		}
	}

	if r.Method == http.MethodOptions {
		if origin != "" && allowed {
			h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			h.Set("Access-Control-Allow-Headers", "Content-Type")
			h.Set("Access-Control-Max-Age", "600")
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	s.apiMux.ServeHTTP(w, r)
}

func (s *Server) originAllowed(origin string) (allowed, wildcard bool) {
	for _, candidate := range s.cfg.AllowedOrigins {
		if candidate == "*" {
			return true, true
		}
	}
	if origin == "" {
		return false, false
	}
	for _, candidate := range s.cfg.AllowedOrigins {
		if strings.EqualFold(strings.TrimRight(candidate, "/"), origin) {
			return true, false
		}
	}
	return false, false
}

// allow consumes one request from the per-IP fixed one-minute window.
func (s *Server) allow(ip string) (ok bool, retryAfterSeconds int) {
	now := s.now()
	s.rateMu.Lock()
	defer s.rateMu.Unlock()

	win := s.rates[ip]
	if win == nil || now.Before(win.start) || now.Sub(win.start) >= time.Minute {
		win = &rateWindow{start: now}
		s.rates[ip] = win
	}
	if win.count >= s.cfg.RateLimitPerMinute {
		remaining := time.Minute - now.Sub(win.start)
		secs := int(math.Ceil(remaining.Seconds()))
		if secs < 1 {
			secs = 1
		}
		return false, secs
	}
	win.count++
	if len(s.rates) > 4096 {
		for key, w := range s.rates {
			if now.Before(w.start) || now.Sub(w.start) >= time.Minute {
				delete(s.rates, key)
			}
		}
	}
	return true, 0
}

func (s *Server) now() time.Time {
	return s.cfg.Now()
}

type jsonError struct {
	Error string `json:"error"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	data, err := json.Marshal(v)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to encode response")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(data)
	_, _ = w.Write([]byte("\n"))
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, jsonError{Error: message})
}

func methodNotAllowed(w http.ResponseWriter, allow string) {
	w.Header().Set("Allow", allow)
	writeError(w, http.StatusMethodNotAllowed, "method not allowed")
}

func (s *Server) handleAPINotFound(w http.ResponseWriter, r *http.Request) {
	writeError(w, http.StatusNotFound, "not found")
}

type healthResponse struct {
	Status string `json:"status"`
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w, "GET")
		return
	}
	writeJSON(w, http.StatusOK, healthResponse{Status: "ok"})
}

type dailyResponse struct {
	TrialID  string `json:"trialId"`
	Seed     uint32 `json:"seed"`
	Date     string `json:"date"`
	Ticks    int    `json:"ticks"`
	TickRate int    `json:"tickRate"`
}

func (s *Server) handleDaily(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w, "GET")
		return
	}
	now := s.now().UTC()
	trialID, seed := gamecore.DailyTrial(now)
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, dailyResponse{
		TrialID:  trialID,
		Seed:     seed,
		Date:     now.Format("2006-01-02"),
		Ticks:    gamecore.Ticks,
		TickRate: gamecore.TickRate,
	})
}

type leaderboardResponse struct {
	TrialID string              `json:"trialId"`
	Entries []store.RankedEntry `json:"entries"`
}

func (s *Server) handleLeaderboard(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w, "GET")
		return
	}
	q := r.URL.Query()
	trialID := q.Get("trialId")
	if trialID == "" {
		trialID, _ = gamecore.DailyTrial(s.now().UTC())
	}
	if !store.ValidTrialID(trialID) {
		writeError(w, http.StatusBadRequest, "invalid trialId")
		return
	}
	limit := defaultLeaderboardLimit
	if raw := q.Get("limit"); raw != "" {
		if n, err := strconv.Atoi(strings.TrimSpace(raw)); err == nil {
			limit = n
		}
	}
	if limit < 1 {
		limit = 1
	}
	if limit > maxLeaderboardLimit {
		limit = maxLeaderboardLimit
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, leaderboardResponse{
		TrialID: trialID,
		Entries: s.store.Top(trialID, limit),
	})
}

type submitRequest struct {
	TrialID string `json:"trialId"`
	Name    string `json:"name"`
	Inputs  string `json:"inputs"`
	// ClientScore is accepted for compatibility and deliberately ignored for verification.
	ClientScore *int    `json:"clientScore,omitempty"`
	Seed        *uint32 `json:"seed,omitempty"`
}

type submitResponse struct {
	Rank      int            `json:"rank"`
	Score     int            `json:"score"`
	Collected int            `json:"collected"`
	Reactions map[string]int `json:"reactions"`
	Entry     store.Entry    `json:"entry"`
}

func (s *Server) handleSubmitScore(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		methodNotAllowed(w, "POST")
		return
	}
	if ok, retry := s.allow(clientIP(r)); !ok {
		w.Header().Set("Retry-After", strconv.Itoa(retry))
		writeError(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxSubmitBodyBytes)
	var req submitRequest
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(&req); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			writeError(w, http.StatusRequestEntityTooLarge, "request body exceeds 32KB")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			writeError(w, http.StatusRequestEntityTooLarge, "request body exceeds 32KB")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	if !store.ValidTrialID(req.TrialID) {
		writeError(w, http.StatusBadRequest, "trialId must match ^[a-z0-9-]{1,40}$")
		return
	}
	name, err := store.NormalizeName(req.Name)
	if err != nil {
		writeError(w, http.StatusBadRequest, "name must be 1-20 characters after trimming")
		return
	}
	seed, err := seedForTrialID(req.TrialID, req.Seed)
	if err != nil {
		writeError(w, http.StatusBadRequest, "daily trialId must be daily-YYYY-MM-DD with a valid date")
		return
	}
	inputs, err := decodeInputs(req.Inputs)
	if err != nil {
		writeError(w, http.StatusBadRequest, "inputs must be valid base64")
		return
	}
	if len(inputs) < gamecore.InputBytes {
		writeError(w, http.StatusBadRequest, "inputs must decode to at least 1800 bytes")
		return
	}
	// Bits past Ticks are ignored by the simulator, so keep only the canonical 1800 bytes.
	inputs = inputs[:gamecore.InputBytes]

	res := gamecore.SimulateTrial(seed, inputs)
	rank, saved, err := s.store.Submit(store.Entry{
		TrialID:      req.TrialID,
		Name:         name,
		Score:        res.Score,
		Collected:    res.Collected,
		InputsBase64: base64.StdEncoding.EncodeToString(inputs),
		CreatedAt:    s.now().UTC().Format(time.RFC3339),
		Seed:         seed,
	})
	if err != nil {
		switch {
		case errors.Is(err, store.ErrTrialFull):
			writeError(w, http.StatusConflict, "trial leaderboard is full")
		case errors.Is(err, store.ErrStoreFull):
			writeError(w, http.StatusInsufficientStorage, "leaderboard storage is full")
		case errors.Is(err, store.ErrInvalidName), errors.Is(err, store.ErrInvalidTrialID),
			errors.Is(err, store.ErrInvalidScore), errors.Is(err, store.ErrInvalidCount),
			errors.Is(err, store.ErrInvalidCreated):
			writeError(w, http.StatusBadRequest, err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "failed to save score")
		}
		return
	}
	reactions := res.ReactionCounts
	if reactions == nil {
		reactions = map[string]int{}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, submitResponse{
		Rank:      rank,
		Score:     res.Score,
		Collected: res.Collected,
		Reactions: reactions,
		Entry:     saved,
	})
}

func decodeInputs(raw string) ([]byte, error) {
	if raw == "" {
		return nil, errors.New("missing inputs")
	}
	data, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		data, err = base64.RawStdEncoding.DecodeString(strings.TrimRight(raw, "="))
	}
	if err != nil {
		return nil, err
	}
	return data, nil
}

type replayResponse struct {
	ID           string `json:"id"`
	TrialID      string `json:"trialId"`
	Name         string `json:"name"`
	Score        int    `json:"score"`
	Collected    int    `json:"collected"`
	Inputs       string `json:"inputs"`
	InputsBase64 string `json:"inputsBase64"`
	Seed         uint32 `json:"seed"`
	CreatedAt    string `json:"createdAt"`
}

func (s *Server) handleReplay(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w, "GET")
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/api/v1/replay/")
	if id == "" || len(id) > 64 || strings.Contains(id, "/") {
		writeError(w, http.StatusNotFound, "replay not found")
		return
	}
	entry, ok := s.store.Get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "replay not found")
		return
	}
	seed := entry.Seed
	if seed == 0 {
		seed = fallbackSeed(entry.TrialID)
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, replayResponse{
		ID:           entry.ID,
		TrialID:      entry.TrialID,
		Name:         entry.Name,
		Score:        entry.Score,
		Collected:    entry.Collected,
		Inputs:       entry.InputsBase64,
		InputsBase64: entry.InputsBase64,
		Seed:         seed,
		CreatedAt:    entry.CreatedAt,
	})
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	if r.RemoteAddr == "" {
		return "unknown"
	}
	return r.RemoteAddr
}

// seedForTrialID resolves the seed a submission is verified with:
// daily-YYYY-MM-DD uses the date seed, free-* accepts an explicit seed, everything else
// derives a stable seed from the trial ID.
func seedForTrialID(trialID string, provided *uint32) (uint32, error) {
	if strings.HasPrefix(trialID, "daily-") {
		datePart := strings.TrimPrefix(trialID, "daily-")
		if len(datePart) != 10 {
			return 0, errors.New("invalid daily trial id")
		}
		t, err := time.Parse("2006-01-02", datePart)
		if err != nil || t.Format("2006-01-02") != datePart {
			return 0, errors.New("invalid daily trial date")
		}
		return gamecore.SeedForDate(t), nil
	}
	if strings.HasPrefix(trialID, "free-") && provided != nil {
		return *provided, nil
	}
	return fallbackSeed(trialID), nil
}

func fallbackSeed(trialID string) uint32 {
	h := uint32(2166136261)
	key := "mnemorinne-trial-" + trialID
	for i := 0; i < len(key); i++ {
		h ^= uint32(key[i])
		h *= 16777619
	}
	if h == 0 {
		return 1
	}
	return h
}
