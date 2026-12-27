# Changelog

All notable changes to Lost Realms: Wildsong are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - Unreleased

The rebuild from a single-page hackathon prototype into Lost Realms: Wildsong. Everything below lands on `main` as the [roadmap](docs/ROADMAP.md) progresses; no release date is set in advance.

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

[Unreleased]: https://github.com/richie-rich90454/lost-realms/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/richie-rich90454/lost-realms/releases/tag/v2.0.0
