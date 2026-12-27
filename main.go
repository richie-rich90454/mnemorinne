//go:build !wails

// Command mnemorinne is the standard pure-Go server for Mnemorinne: The World We Left Behind.
// It serves the existing static dist/ directory plus the optional /api/v1
// endpoints, needs no GUI or CGO dependencies, and preserves the original
// deployment contract (PORT, cache headers, unknown-path redirect to /).
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/richie-rich90454/mnemorinne/internal/server"
)

// version is overridden at release time with -ldflags "-X main.version=...".
var version = "2.0.0-dev"

func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func allowedOrigins() []string {
	raw := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS"))
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	origins := make([]string, 0, len(parts))
	for _, part := range parts {
		if origin := strings.TrimSpace(part); origin != "" {
			origins = append(origins, origin)
		}
	}
	return origins
}

func main() {
	api, err := server.New(server.Config{
		DistDir:            envOr("DIST_DIR", "./dist"),
		StorePath:          envOr("LEADERBOARD_PATH", "./data/leaderboard.json"),
		RepoURL:            envOr("REPO_URL", "https://github.com/richie-rich90454/mnemorinne"),
		AllowedOrigins:     allowedOrigins(),
		RateLimitPerMinute: 120,
	})
	if err != nil {
		log.Fatalf("Failed to start Mnemorinne server: %v", err)
	}
	defer api.Close()

	addr := ":" + envOr("PORT", "6008")
	httpServer := &http.Server{
		Addr:              addr,
		Handler:           api.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Printf("Mnemorinne v%s server listening on http://localhost%s", version, addr)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(ctx); err != nil {
		log.Printf("Graceful shutdown failed: %v", err)
	}
}
