//go:build wails && server

// Command mnemorinne is the Wails v3 server-mode entry point. It embeds the
// static dist and exposes the same /api/v1 endpoints as the standard server by
// intercepting them in the Wails asset-server middleware.
package main

import (
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/richie-rich90454/mnemorinne/internal/app"
	"github.com/richie-rich90454/mnemorinne/internal/server"
	"github.com/wailsapp/wails/v3/pkg/application"
)

var version = "2.0.0"

func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func serverPort() int {
	raw := envOr("WAILS_SERVER_PORT", envOr("PORT", "6008"))
	port, err := strconv.Atoi(raw)
	if err != nil || port < 1 || port > 65535 {
		return 6008
	}
	return port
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
		StorePath:          envOr("LEADERBOARD_PATH", "./data/leaderboard.json"),
		RepoURL:            envOr("REPO_URL", "https://github.com/richie-rich90454/mnemorinne"),
		AllowedOrigins:     allowedOrigins(),
		RateLimitPerMinute: 120,
	})
	if err != nil {
		log.Fatalf("Failed to start Mnemorinne API: %v", err)
	}
	defer api.Close()

	wailsApp := application.New(application.Options{
		Name:        "Mnemorinne: The World We Left Behind",
		Description: "A living-world elemental flight adventure.",
		Server: application.ServerOptions{
			Host: envOr("WAILS_SERVER_HOST", "localhost"),
			Port: serverPort(),
		},
		Services: []application.Service{
			application.NewService(app.NewNativeService(version)),
		},
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(distFS),
			Middleware: application.Middleware(api.Middleware),
		},
	})

	if err := wailsApp.Run(); err != nil {
		log.Fatal(err)
	}
}
