package server

import (
	"fmt"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

const (
	immutableCache    = "public, max-age=31536000, immutable"
	revalidateCache   = "no-cache, no-store, must-revalidate"
	plainNoCache      = "no-cache"
	staticUnavailable = "The game client is not built yet. Run 'pnpm build' so dist/ exists, then reload."
)

var staticContentTypes = map[string]string{
	".html":        "text/html; charset=utf-8",
	".css":         "text/css; charset=utf-8",
	".js":          "text/javascript; charset=utf-8",
	".mjs":         "text/javascript; charset=utf-8",
	".json":        "application/json",
	".map":         "application/json",
	".svg":         "image/svg+xml",
	".png":         "image/png",
	".ico":         "image/x-icon",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".webp":        "image/webp",
	".webmanifest": "application/manifest+json",
	".xml":         "application/xml; charset=utf-8",
	".txt":         "text/plain; charset=utf-8",
	".ttf":         "font/ttf",
	".otf":         "font/otf",
	".woff":        "font/woff",
	".woff2":       "font/woff2",
	".mid":         "audio/midi",
	".wasm":        "application/wasm",
}

// staticCacheControl mirrors the game's previous Go server rules:
// fingerprinted /assets/ are immutable; HTML/CSS/JS/TS/maps never cache; everything else revalidates.
func staticCacheControl(requestPath string) string {
	if strings.HasPrefix(requestPath, "/assets/") {
		return immutableCache
	}
	switch strings.ToLower(path.Ext(requestPath)) {
	case ".html", ".css", ".js", ".ts", ".map":
		return revalidateCache
	default:
		return plainNoCache
	}
}

func staticContentType(fullPath string) string {
	ext := strings.ToLower(filepath.Ext(fullPath))
	if ct, ok := staticContentTypes[ext]; ok {
		return ct
	}
	return mime.TypeByExtension(ext)
}

func staticUnavailableResponse(w http.ResponseWriter, detail string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusServiceUnavailable)
	_, _ = w.Write([]byte(detail + "\n"))
}

func pathWithinRoot(root, full string) bool {
	rel, err := filepath.Rel(root, full)
	if err != nil {
		return false
	}
	if rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		return false
	}
	return true
}

func (s *Server) serveStatic(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")

	if s.cfg.DistDir == "" {
		staticUnavailableResponse(w, "Static assets are not configured (DistDir is empty). "+staticUnavailable)
		return
	}
	root, err := filepath.Abs(s.cfg.DistDir)
	if err != nil {
		staticUnavailableResponse(w, "Static assets path is invalid. "+staticUnavailable)
		return
	}
	if info, err := os.Stat(root); err != nil || !info.IsDir() {
		staticUnavailableResponse(w, fmt.Sprintf("Static assets directory %q was not found. %s", s.cfg.DistDir, staticUnavailable))
		return
	}

	rawPath := r.URL.Path
	if rawPath == "" {
		rawPath = "/"
	}
	if strings.ContainsAny(rawPath, "\\\x00") {
		http.Error(w, "invalid path", http.StatusBadRequest)
		return
	}
	for _, seg := range strings.Split(rawPath, "/") {
		if seg == ".." {
			http.Error(w, "invalid path", http.StatusBadRequest)
			return
		}
	}
	cleanPath := path.Clean("/" + rawPath)

	if cleanPath == "/" || cleanPath == "/index.html" {
		indexPath := filepath.Join(root, "index.html")
		if info, err := os.Stat(indexPath); err != nil || info.IsDir() {
			staticUnavailableResponse(w, fmt.Sprintf("dist/index.html was not found in %q. %s", s.cfg.DistDir, staticUnavailable))
			return
		}
		serveStaticFile(w, r, indexPath, revalidateCache)
		return
	}

	rel := strings.TrimPrefix(cleanPath, "/")
	// Colons are invalid in Windows filenames and would confuse drive-relative joins.
	if rel == "" || strings.Contains(rel, ":") {
		redirectHome(w, r)
		return
	}
	full := filepath.Join(root, filepath.FromSlash(rel))
	if !pathWithinRoot(root, full) {
		http.Error(w, "invalid path", http.StatusBadRequest)
		return
	}
	if info, err := os.Stat(full); err == nil && !info.IsDir() {
		serveStaticFile(w, r, full, staticCacheControl(cleanPath))
		return
	}
	// Unknown paths redirect to "/" (assets are referenced relatively); location is fixed,
	// so this can never become an open redirect.
	redirectHome(w, r)
}

func redirectHome(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		http.Redirect(w, r, "/", http.StatusFound)
		return
	}
	http.Redirect(w, r, "/", http.StatusTemporaryRedirect)
}

func serveStaticFile(w http.ResponseWriter, r *http.Request, full, cacheControl string) {
	f, err := os.Open(full)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", cacheControl)
	if ct := staticContentType(full); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	// ServeContent handles HEAD, Range, If-Modified-Since and If-Range.
	http.ServeContent(w, r, info.Name(), info.ModTime(), f)
}
