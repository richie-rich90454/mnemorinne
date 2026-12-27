//go:build wails

package main

import "embed"

// distFS embeds the standard Vite build output. Wails's asset server locates
// index.html inside the embedded directory automatically, so the repository
// keeps its existing src/ -> dist/ build unchanged.
//
//go:embed all:dist
var distFS embed.FS
