# Changelog

All notable changes to Mnemorinne: The World We Left Behind (formerly Lost Realms: Wildsong) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- **Layout, mobile polish, and old-style stat meters.** The title screen is now a two-column panel on desktop and a compact single-column sheet on phones that fits 360×640 without scrolling; mobile headers collapse to title + links, tap targets are 44 px+, and the HUD starts as a Flow/Speed strip that expands into the full Controls and Statistics panel. Added Speed/Max meters, a Speed fill bar, and Motes/Reactions/Time readouts alongside Flow, Seals and Aura. All CSS gradients and SVG gradient fills were removed from the UI in favor of solid old-Hackathon colors (`#28465C`, `#1C94E9`, tinted scrims) with the colorful live world visible behind the title screen.
- **MIDI music reliability.** Tone.js and the embedded MIDI now preload during boot; the first gesture calls `Tone.start()` synchronously and starts the 3/4 transport with the first pass scheduled immediately (matching the original `bgm.min.js`), retrying on every gesture until the context runs. Verified on desktop and touch viewports: all 1,389 notes schedule and the transport reaches `started`.
- **Game modes and real round progression.** Restoring a realm now ends the round with a summary and **Next Realm / Stay a While / Return to Title** choices (the final realm leads into the ending). The title screen adds selectable **Classic** (four target-score levels: 1,000 → 3,000 → 5,000 → 10,000 Flow), **Reaction Rush** (Level 1 Steamburst + Wildfire; Level 2 Frostburn + Voltflow + Stoneguard; Level 3 any Bloom) and **Endless** (a looping, fully restored arena with no finish). Completed runs stop cleanly, record bests and unlock the next level; Classic/Reaction Rush levels and Endless bests persist in `mnemorinne.save.v3`.
- **Renamed to Mnemorinne: The World We Left Behind.** Official title **Mnemorinne**, subtitle *The World We Left Behind*, tagline "A world remembers what its people have forgotten." The repository moves from `lost-realms` to `mnemorinne`; old GitHub and Pages URLs redirect. The Go module is now `github.com/richie-rich90454/mnemorinne`, the product identifier is `com.richardsblogs.mnemorinne`, and binaries, release assets, and container images carry the `mnemorinne` name (`mnemorinne`, `mnemorinne-server`, `mnemorinne-wails-server`, `ghcr.io/richie-rich90454/mnemorinne`, `ghcr.io/richie-rich90454/mnemorinne-wails`). See [REBRANDING.md](REBRANDING.md) and [RENAME_AUDIT.md](RENAME_AUDIT.md).
- **Interface returns to the original Hackathon Game identity.** Solid `#28465C` header and title bar with centered title, notice strips, full-bleed black canvas, dark translucent left controls and statistics panel with a 1px `#1C94E9` border, solid `#1C94E9` buttons, blue-bordered `#28465C` start/pause/settings/Atlas/Trials/result panels, and round blue touch buttons. Every screen uses pure Noto Sans; EB Garamond is removed from the UI.
- **Controls and feel.** Story and Showcase steer the collector directly by drag or hold on the canvas through a fast, overshoot-free spring; W/S, arrow keys, or Space/S also fly and dive; A/D trim forward speed; E, right-click, or the on-screen button weaves. Flow Trials keep the deterministic single-bit hold-to-soar input. The WebGL pass now renders in the same `requestAnimationFrame` as the 240 Hz simulation with no second automatic ticker, the pickup magnet radius is 54 px, and pending weave inputs are preserved across zero-step high-refresh frames.
- **Saves.** Storage moves to `mnemorinne.save.v3`. Legacy keys (`lostrealms.save.v3`, `lostrealms.save.v2`, `lostrealms.save.v1`) stay readable as compatibility aliases: a valid legacy save is sanitized and migrated into the new key on first load while the legacy value is left untouched, and a corrupt new-key save is preserved under `mnemorinne.save.recovery.<timestamp>` before recovery. Migration is idempotent.
- **Flow Trial seeds.** Daily seeds now hash `mnemorinne-daily-YYYY-MM-DD` (Go and TypeScript parity) and the server's fallback seeds for other trial IDs use the `mnemorinne-trial-` prefix. Daily leaderboards start fresh under the new seed schedule.
- **CI and releases.** CI adds an Android debug APK job; the release workflow adds Android arm64 APK/AAB builds (signed with the debug keystore unless signing secrets are configured), a best-effort unsigned iOS Simulator package, GHCR container images for both server modes, and `SHA256SUMS.txt` over all assets. Signed store releases and notarized macOS builds remain unavailable.

### Added

- **Original soundtrack restored.** The original Hackathon Game MIDI theme (`public/hackathon_game.mid`) is back as the in-game background music, embedded as a data URI (`src/client/midi.ts`) and played with the original Tone.js FMSynth arrangement (`src/client/bgm.ts`, `tone` 15.1.22 and `@tonejs/midi` 2.0.28, loaded on first gesture). Sound effects remain procedural Web Audio; the Go `internal/audioforge` pipeline and its committed OGG files remain for cues and offline or experimental tooling.
- **Rebrand documentation.** [REBRANDING.md](REBRANDING.md), [RENAME_AUDIT.md](RENAME_AUDIT.md), and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## [2.0.0] - Unreleased

The rebuild from a single-page hackathon prototype into a seven-realm, multi-target open-source game. Everything below lands on `main` as the [roadmap](docs/ROADMAP.md) progresses; no release date is set in advance. This rebuild shipped under the working name Lost Realms: Wildsong; see [Unreleased] for the rename to Mnemorinne: The World We Left Behind and the restored MIDI soundtrack.

### Added

- **New game.** Lost Realms: Wildsong: you are the last Spark of the Heartroot, gliding through seven realms (Verdant Hollow / Flora, Emberfall / Pyra, Tidewreck / Aqua, Stormpeak / Voltis, Frostvault / Glacia, Stonewake / Terra, Skyreach / Aero) from the Heartroot hub. Collect elemental motes, carry an aura, wake seals, restore Realmhearts, and push back the Stillness.
- **Reactions.** 15+ reactions across 11 Weaves, 4 second-order Blooms, and the realm-waking Chords, recorded in the Atlas & Songbook. Some Weaves only answer in one direction.
- **Adaptive music.** A procedurally synthesized score: `internal/audioforge` renders stereo audio in pure Go (voices, filters, reverb, ping-pong delay), `cmd/audioforge` turns it into OGG stems with ffmpeg, and the client mixes the committed layers live with Web Audio.
- **Flow Trials.** 60-second deterministic arcade runs at 240 Hz on a daily seed (Daily Current) or a fresh seed (Free Run). Input is one packed bit per tick (soar held or released, 1,800 bytes). The Go verifier in `internal/gamecore` replays every submission and stores its own score, ignoring any client-claimed score; golden vectors pin the simulator, and `src/core/trial.ts` mirrors it.
- **Leaderboards, replays, and sharing.** Per-trial leaderboards keeping each player's best score, replay lookup by ID, a server-rendered share page with Open Graph and Twitter metadata, and a 1200x630 SVG result card.
- **More modes and extras.** Showcase Run (guided opening tour), Photo Mode (save a PNG), English and 简体中文, accessibility settings, and secrets hidden in the world.
- **Static web target.** `pnpm build` produces a self-contained `dist/` with relative asset URLs and self-hosted fonts and audio, deployed to GitHub Pages and usable from any static host, offline-capable.
- **Standard Go server.** A pure-Go standard-library HTTP server (`go build .`) serving `dist/` plus `/health`, `/api/v1/daily`, `/api/v1/leaderboard`, `POST /api/v1/scores`, `/api/v1/replay/{id}`, `/share/result`, and `/api/v1/card.svg`. Fingerprinted `/assets/*` are cached immutably, entry files revalidate, unknown paths redirect to `/`, `Range` and `HEAD` work, and shutdown is graceful. Configured with `PORT`, `DIST_DIR`, `LEADERBOARD_PATH`, `ALLOWED_ORIGINS`, and `REPO_URL`.
- **Leaderboard store.** `internal/store`: a dependency-free JSON store keeping the best score per `(trialId, name)`, written atomically (temp file, fsync, rename), capped at 5,000 entries per trial, with a corrupt file moved aside as `.corrupt` and an in-memory mode when no path is set.
- **Wails v3.2 targets.** Wails server mode (`go build -tags "wails,server" .`, embedded assets, API mounted as asset-server middleware, no GUI or CGO dependencies), desktop builds for Windows, macOS, and Linux, and mobile targets for Android and iOS. The desktop and mobile shells embed `dist/` and bind a small native service for platform info and haptics.
- **Build and container tooling.** Wails `Taskfile.yml` and `build/` platform Taskfiles, a distroless `Dockerfile` for the standard server, and `build/docker/Dockerfile.server` for Wails server mode.
- **Rate limiting and headers.** Per-IP fixed-window rate limit on score submissions (120 per minute in the shipped binary, `Retry-After` on `429`), 32 KB body cap, strict JSON errors, CORS off by default with an `ALLOWED_ORIGINS` allowlist, `nosniff`, and a strict referrer policy.
- **Client stack.** TypeScript 7 (strict), PixiJS v8 (WebGL), Web Audio, Vite 8, pnpm 12, Vitest.
- **Project and community files.** Architecture and roadmap docs, contributing guide, code of conduct, security policy, changelog, issue templates, pull request template, CI workflow, release workflow, and Pages deploy workflow.

### Changed

- Repository renamed to `lost-realms` (formerly `HackathonGame`); old URLs redirect.
- The Go backend moved from Fiber to the standard library `net/http`.
- The client package manager moved from npm to pnpm (lockfile switched to `pnpm-lock.yaml`).
- The desktop shell moved from Tauri (Rust) to Wails v3.2 (pure Go), with the repository root layout and `dist/` contract preserved so every target serves the same client.

### Removed

- The Tauri/Rust shell and its configuration (`src-tauri/`).
- The Fiber web framework dependency.
- `package-lock.json`.

## [1.0.0] - 2025

### Added

- Original browser prototype built for the Basis China 2025 Network Hackathon: canvas flight, elemental orbs and reactions, Tone.js sound effects, MIDI soundtrack, and a Go/Fiber static server. Hosted at [hg.richardsblogs.com](https://hg.richardsblogs.com).

[Unreleased]: https://github.com/richie-rich90454/mnemorinne/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/richie-rich90454/mnemorinne/releases/tag/v2.0.0
