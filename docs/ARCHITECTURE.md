# Architecture

This document describes how Mnemorinne: The World We Left Behind is put together: the runtime targets, request and asset flows, the API contract, the deterministic Flow Trial model, the audio pipeline, persistence, and the threat model. It reflects the contracts the repository is built around; where something is still a target rather than present code, the [roadmap](ROADMAP.md) tracks the status. The project was formerly published as Lost Realms: Wildsong; [RENAME_AUDIT.md](../RENAME_AUDIT.md) maps identifiers and lists the legacy strings kept for compatibility.

## Principles

1. **Static-first client.** `dist/` is the deliverable. Vite builds the TypeScript client into a self-contained static site with relative asset URLs (`base: "./"`), self-hosted fonts and audio, and no third-party runtime requests.
2. **Pure Go at every boundary.** The server, Wails entries, Flow Trial verifier, leaderboard store, audioforge synthesis tooling, and tooling are Go 1.26 with the standard library first; Wails v3.2 is the only shell dependency. No Rust, no Tauri, no Fiber, no Node server process.
3. **One deterministic Trial contract, two implementations.** Flow Trials run at a fixed 240 Hz. The TypeScript client owns the feel; the Go implementation in `internal/gamecore` owns verification.
4. **Uncapped presentation, fixed-step truth.** Rendering happens on every `requestAnimationFrame`; simulation advances in fixed 240 Hz steps and is interpolated for display. The quality governor may change resolution and effects, never the frame rate.
5. **Public API only.** The standard server and Wails server mode expose a small anonymous HTTP API plus static files. No accounts, no admin service, no privileged endpoint.
6. **Local-first saves with compatibility aliases.** Player progress lives in the WebView's storage under the current save key; legacy keys from the Lost Realms era are read-only inputs to a one-way, idempotent migration.

## Identifiers

| Item | Value |
|---|---|
| Official title | Mnemorinne |
| Full title | Mnemorinne: The World We Left Behind |
| Repository | `richie-rich90454/mnemorinne` (`https://github.com/richie-rich90454/mnemorinne`) |
| Pages | `https://richie-rich90454.github.io/mnemorinne/` |
| Go module | `github.com/richie-rich90454/mnemorinne` |
| Wails product name / identifier | `Mnemorinne` / `com.richardsblogs.mnemorinne` |
| Binaries | `mnemorinne` (desktop), `mnemorinne-server` (standard server), `mnemorinne-wails-server` (Wails server mode) |
| Client save key | `mnemorinne.save.v3` (legacy aliases `lostrealms.save.v3`, `lostrealms.save.v2`, `lostrealms.save.v1`) |
| Save recovery key prefix | `mnemorinne.save.recovery.` |
| Daily trial seed | FNV-1a of `mnemorinne-daily-YYYY-MM-DD` (UTC) |
| Derived trial seed (server fallback) | FNV-1a of `mnemorinne-trial-<trialId>` |
| Container images | `ghcr.io/richie-rich90454/mnemorinne` (standard server), `ghcr.io/richie-rich90454/mnemorinne-wails` (Wails server mode) |

## System map

```text
                     ┌──────────────────────────────────────────────┐
                     │  Game client: TypeScript + PixiJS v8         │
                     │  WebGL rendering, Web Audio SFX + MIDI BGM   │
                     │  (src/)                                      │
                     └────────────────────┬─────────────────────────┘
                                          │ loads dist/ (relative URLs)
          ┌───────────────────────────────┼───────────────────────────────┐
          ▼                               ▼                               ▼
  Static host / GitHub Pages    Standard Go server            Wails v3.2 shell
  dist/ only, offline-capable   go build . (stdlib)           desktop & mobile
                                dist/ + /api/v1               embedded dist/, native
                                PORT (default 6008)           service only, no HTTP API
                                          │
                                          ▼
                       internal/server      API, share pages, cards, static hosting
                       internal/gamecore    deterministic Trial rules and verifier
                       internal/store       leaderboard JSON store, atomic writes
                       internal/audioforge  synthesis toolkit and cue renderer (cmd/audioforge)
                       internal/app         native platform info and haptics (Wails)
```

## Targets and build-tag entry points

One repository root holds every entry point. Build tags select the target; `dist/` stays where Vite puts it.

| Build | Tags | Entry file | Output | Assets | API | Platform |
|---|---|---|---|---|---|---|
| `pnpm build` | n/a | client only | `dist/` | emitted | none | any static host |
| `go build -o mnemorinne-server .` | none | `main.go` | `mnemorinne-server` | `./dist` on disk | full `/api/v1` + share routes | any Go OS/arch, no CGO |
| `CGO_ENABLED=0 go build -tags "wails,server" .` | `wails,server` | `app_wails_server.go` | `mnemorinne-wails-server` | embedded via `assets_wails.go` | full, mounted as Wails asset middleware | any Go OS/arch, no GUI libraries |
| `wails3 build` | `wails` (+ `production`, set by the Taskfiles) | `app_wails.go` | `mnemorinne` desktop app | embedded | none (native service only) | Windows, macOS, Linux |
| `wails3 task android:package` / `ios:package` | `wails` | `app_wails.go` | Android APK/AAB or iOS app | embedded | none | Android, iOS |

- **Standard server (`main.go`, `//go:build !wails`).** A standard-library `net/http` server. It serves `DIST_DIR` (default `./dist`), mounts the API and share routes, and reads its configuration from the environment:

  | Variable | Default | Purpose |
  |---|---|---|
  | `PORT` | `6008` | Listen port |
  | `DIST_DIR` | `./dist` | Static build directory |
  | `LEADERBOARD_PATH` | `./data/leaderboard.json` | Leaderboard JSON file |
  | `ALLOWED_ORIGINS` | empty (same-origin only) | Comma-separated CORS allowlist, or `*` |
  | `REPO_URL` | `https://github.com/richie-rich90454/mnemorinne` | Link printed on share pages and cards |

  It shuts down gracefully on `SIGINT`/`SIGTERM`, and `-X main.version=...` stamps the binary.

- **Wails server mode (`app_wails_server.go`, `//go:build wails && server`).** A Wails v3.2 server-mode application, built as `mnemorinne-wails-server`. `assets_wails.go` (`//go:build wails`) embeds `dist/` into the binary; the same `internal/server` instance is mounted as Wails asset-server middleware, so `/health`, `/api/v1/*`, and `/share/result` behave as on the standard server while everything else comes from the embedded files. It reads `WAILS_SERVER_HOST` (default `localhost`) and `WAILS_SERVER_PORT` (falling back to `PORT`, default `6008`). It builds without GUI or CGO dependencies.
- **Wails desktop and mobile (`app_wails.go`, `//go:build wails && !server`).** Wails v3.2 owns the native window or mobile shell and the embedded WebView, built as `mnemorinne` with product identifier `com.richardsblogs.mnemorinne`. It serves the embedded `dist/` and binds one small native service (`internal/app`: platform info and haptic feedback). There is no HTTP API in these builds and nothing is exposed on the network; campaign play is fully local.
- **Static site (`pnpm build`).** Vite output only, built with `base: "./"` into `dist/` (`index.html`, `rules.html`, fingerprinted `assets/`). `.github/workflows/deploy.yml` publishes it to GitHub Pages at `https://richie-rich90454.github.io/mnemorinne/` from `main`; any static host or CDN can serve the same folder.

The root layout is preserved on purpose: `dist/` remains the contract, and Wails adapts to it (embedding `dist/` and, in server mode, reusing the API handlers) instead of relocating the client into a framework-specific tree.

## Request and asset flows

### Static host

The browser fetches `index.html` and fingerprinted assets from the host. There is no server-side code. Campaign play works offline once loaded; Flow Trials run locally, while server-verified scores, leaderboards, and share pages stay off because no API is reachable.

### Standard Go server

1. `/health`, `/api`, `/api/*`, and `/share/result` go through the API stack: security headers, CORS handling, preflight, rate limiting, then the API mux.
2. Every other path goes to the static handler: paths are cleaned and resolved inside `DIST_DIR`; existing files are streamed with cache headers and `http.ServeContent` (HEAD, Range, If-Modified-Since). Directories are never listed.
3. Missing build: if `DIST_DIR` or its `index.html` is absent, static requests return `503` with a plain-text hint to run the build; the API still answers.
4. Unknown paths return `302` (or `307` for non-GET/HEAD) to `/`. Asset URLs are relative, so serving `index.html` at an arbitrary path would resolve assets against the wrong directory. The redirect target is fixed, so it cannot become an open redirect.

### Wails server mode

Same API stack and handlers, mounted as Wails asset-server middleware through `server.Middleware`. Requests outside the API and share paths are served from the embedded `dist/` filesystem by Wails.

### Desktop and mobile shells

The WebView loads embedded assets through the Wails asset handler and can call the bound `NativeService` (platform details, haptics). No API handlers are mounted, so server-verified Flow Trials, leaderboards, and share pages are available only when the game is served by the standard server or Wails server mode.

### Static cache rules

| Path | Cache-Control |
|---|---|
| `/assets/*` (fingerprinted by Vite) | `public, max-age=31536000, immutable` |
| `.html`, `.css`, `.js`, `.ts`, `.map` | `no-cache, no-store, must-revalidate` |
| Everything else (audio, fonts, icons, manifests) | `no-cache` |

## API contract

Anonymous JSON in and out, except the share page and SVG card. There are no cookies or sessions. Errors are JSON (`{"error": "..."}`); method mismatches return `405` with an `Allow` header; unknown `/api/*` paths return a JSON `404` and are never redirected to HTML. Every API response carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Vary: Origin`.

| Method | Path | Response | Notes |
|---|---|---|---|
| `GET` | `/health` | `{"status":"ok"}` | Probe endpoint |
| `GET` | `/api/v1/daily` | `{trialId, seed, date, ticks, tickRate}` | Today's UTC daily trial; `Cache-Control: no-store` |
| `GET` | `/api/v1/leaderboard` | `{trialId, entries: [{rank, name, score, collected, createdAt}]}` | `trialId` defaults to today's daily; `limit` defaults to 50, capped at 100 |
| `POST` | `/api/v1/scores` | `{rank, score, collected, reactions, entry}` | Body: `{trialId, name, inputs}`. Re-simulated server-side, then stored; `no-store` |
| `GET` | `/api/v1/replay/{id}` | `{id, trialId, name, score, collected, inputs, seed, createdAt}` | Stored input log and seed for a verified entry; `no-store` |
| `GET` | `/share/result` | HTML | Share page for `?name=&score=&trial=&realm=` with Open Graph / Twitter metadata and the card; `Cache-Control: public, max-age=300` |
| `GET` | `/api/v1/card.svg` | SVG (1200x630) | Result card for the same query parameters; `Cache-Control: public, max-age=300` |

**Submission rules (`POST /api/v1/scores`)**

- Body capped at 32 KB (`413` beyond it), single JSON object, no trailing data.
- `trialId` must match `^[a-z0-9-]{1,40}$`. `daily-YYYY-MM-DD` derives its seed from the UTC date on the server; `free-*` may carry an explicit `seed`; any other ID derives a stable FNV-1a seed from `mnemorinne-trial-<trialId>`. `clientScore` is accepted for compatibility and ignored.
- `name` is normalized: control characters stripped, whitespace collapsed, trimmed, 1-20 characters.
- `inputs` is base64 of the packed soar-bit input, at least 1,800 bytes; bits past tick 14,400 are discarded.
- Rate limit: fixed one-minute window per client IP on the score endpoint (120 per minute in the shipped binary; 60 in the default `server.Config`). Exceeding it returns `429` with `Retry-After`.
- If a trial already holds 5,000 entries, new names are rejected with `409`.

**Share pages and cards**

`/share/result` and `/api/v1/card.svg` render whatever `name`, `score`, `trial`, and `realm` query values they are given; they are not tied to a stored leaderboard entry. Inputs are sanitized before rendering: control characters are stripped, values are truncated (name 20 characters, trial 40, realm 24), the score is clamped to `0..9,999,999`, and every interpolated value passes through `html.EscapeString` in both HTML and SVG. Defaults fill blanks (`Wanderer`, `mnemorinne`, `Heartroot`, score `0`). Both surfaces are branded Mnemorinne: The World We Left Behind. The share page derives absolute card and canonical URLs from the request `Host` and `X-Forwarded-Proto`, so a TLS-terminating proxy should set `X-Forwarded-Proto: https`.

**CORS**

Same-origin only unless `ALLOWED_ORIGINS` is set. The allowlist accepts exact origins (case-insensitive, trailing slash ignored) or `*`. Preflight requests return `204` with `Access-Control-Allow-Methods: GET, POST, OPTIONS`, `Access-Control-Allow-Headers: Content-Type`, and a 600-second max age.

## Movement and input

**Story and Showcase.** Steering is direct: drag or hold the mouse or a finger on the canvas and the collector chases the pointer through a fast, overshoot-free spring. `W`/`S`, `↑`/`↓`, or `Space`/`S` also fly and dive, `A`/`D` trim forward speed, and `E`, right-click, or the on-screen button weaves. The pickup magnet radius is 54 px. Gamepad follows the same verbs (`A`/`RT` soar, `B`/`LT` dive, `X`/`RB` weave, D-pad or left stick trims speed, `Start` pauses). Weave presses that land on a rendered frame with zero 240 Hz steps (for example on a 360 Hz display) are held in a pending slot and applied on the next step, so quick presses are not dropped.

**Flow Trials.** Input stays deterministic: one soar bit per tick. `Space`, the left mouse button, the left half of the screen, or the left touch control holds soar; releasing falls. `E`, right-click, a quick tap on the right side, or the right touch button weaves. Weaving is a local input and is not part of the recorded trial payload; only the packed soar bits are submitted and re-simulated.

## Flow Trials: deterministic simulation spec

A Flow Trial is 60 seconds of arcade flight driven by a single input. The client simulation lives in `src/core/trial.ts`; the verifier lives in `internal/gamecore` (`trial.go`, `gamecore.go`).

**Input and seed**

- Simulation rate is 240 Hz; a trial lasts 60 seconds = 14,400 ticks.
- The entire input is one bit per tick: 1 when soar is held on that tick, 0 otherwise. Bits are packed LSB-first into 1,800 bytes (bit `i` lives in byte `i/8`, bit `i%8`, for zero-based tick `i`). Missing bytes read as zero; bits past 14,400 and bytes past 1,800 are ignored.
- The daily seed is `FNV-1a("mnemorinne-daily-YYYY-MM-DD")` over the UTC date, with 0 mapped to 1; the TypeScript client derives the same daily seed locally. On the server, seeds for other trial IDs are derived from `mnemorinne-trial-<trialId>`. `GET /api/v1/daily` publishes the trial ID, seed, tick count, and tick rate; the verifier derives the daily seed itself and never trusts a client-supplied one for `daily-*` trials.
- Changing a seed prefix changes every derived seed. Any such change requires a coordinated Go + TypeScript change and refreshed parity tests; daily boards from the Lost Realms era are not comparable and start fresh.

**Constants**

Playfield height 720; player x fixed at 160; player y starts at 360; vertical bounds `[24, 696]`; scroll speed 5 units per tick; spawn every 54 ticks; spawn ahead 1,200 units; collection box ±30 horizontally and ±38 vertically (the Trial simulator does not use the 54 px Story magnet radius); base score 10 per mote. Lift 0.055, gravity 0.035, drag 0.99, vertical speed clamped to ±7.5.

**Per-tick order**

1. If `tick % 54 == 0` (ticks are 1-based here), advance a xorshift32 generator seeded with the trial seed (seed 0 behaves as 1): spawn y `= 48 + rng() % 624`, element `= Elements[rng() % 7]` with `Elements = [pyra, aqua, voltis, flora, glacia, terra, aero]`, world x `= tick * 5 + 1200`.
2. Physics: held → `vy -= 0.055`, released → `vy += 0.035`; `vy *= 0.99`; clamp `vy` to ±7.5; `y += vy`; clamp `y` to `[24, 696]` and zero `vy` on contact.
3. Collision, in orb spawn order, against `playerWorldX = 160 + tick * 5`:
   - inside the box (`|dx| <= 30`, `|dy| <= 38`): score +10, collected +1. If no aura is carried, the orb's element becomes the aura. Otherwise, if `(aura, element)` is a Weave, add its bonus, count the reaction, and set the aura to the orb's element; if not, the aura stays as it was. Orbs are always consumed.
   - `dx < -30`: the orb is missed and removed.

**Weaves and bonuses used by Trials**

| Weave | Ordered pair(s) | Bonus |
|---|---|---|
| Steamburst | Pyra ↔ Aqua | 30 |
| Frostburn | Pyra ↔ Glacia | 30 |
| Sparkflare | Voltis ↔ Pyra | 40 |
| Wildfire | Pyra ↔ Flora | 25 |
| Lifeburst | Aqua ↔ Flora | 25 |
| Icebind | Aqua ↔ Glacia | 20 |
| Voltflow | Voltis ↔ Aqua | 25 |
| Chillshock | Voltis ↔ Glacia | 25 |
| Growthspark | Flora ↔ Voltis | 30 |
| Galeweave | Aero, then Pyra / Aqua / Voltis / Glacia | 20 |
| Stoneguard | Terra, then Pyra / Aqua / Voltis / Glacia | 20 |

Galeweave and Stoneguard only trigger in the listed direction (Aero or Terra first), which is why input order is part of the verified state. The full game adds 4 Blooms (second-order reactions triggered when a reaction's product is carried into its target element) and Chords; neither appears in Flow Trial orb streams.

**Result and verification**

`SimulateTrial` returns `{score, collected, missed, finalY, reactionCounts}`. `VerifyTrial` additionally requires at least 1,800 input bytes and a matching claimed score. The HTTP handler calls `SimulateTrial` directly and stores the server-computed score, so there is nothing for a client to forge beyond the input bits it actually played. The store keeps each player's best score per `(trialId, name)`.

**Parity tests and golden vectors**

`internal/gamecore/testdata/trial_vectors.json` holds golden vectors: seed, base64 inputs, expected score, collected count, final y (compared bit-for-bit), and reaction counts. `TestTrialVectors` checks `SimulateTrial` and `VerifyTrial` against them; regenerate them only with intent:

```bash
go test ./internal/gamecore -run TestTrialVectors -update-vectors
```

Any change to trial rules that affects scores must update the Go simulator, the golden vectors, and the TypeScript mirror (`src/core/trial.ts`) together. Client tests also pin the daily seed derivation (`mnemorinne-daily-YYYY-MM-DD`) on both sides, and run the TypeScript simulation against the same `trial_vectors.json` fixture. Seeds in the current fixture set: 1, 42, 20251227, 305419896.

## Persistence

**Leaderboard store (`internal/store`).** A dependency-free JSON store focused on one job: keeping the best score per `(trialId, normalized name)`.

- In memory it keeps entries by ID and an index from trial to name to ID, guarded by a read/write mutex. `Top` ranks by score descending, then older `createdAt`, then ID; `Submit` replaces an existing entry only on a strictly higher score (ties keep the older run and its ID).
- On disk it is one versioned JSON file (`{"version":1,"entries":[...]}`). Every change re-encodes the file into a temporary file in the same directory, fsyncs it, and renames it over the target, so readers never see a partial write.
- A missing file starts empty. A corrupt file is renamed to `<path>.corrupt` and the server starts empty rather than refusing to boot. An empty `LEADERBOARD_PATH` keeps everything in memory.
- Limits: 5,000 entries per trial, 20-character names, trial IDs matching `^[a-z0-9-]{1,40}$`, non-negative counts, RFC3339 timestamps. Entry IDs are 16 hex characters from `crypto/rand` (with a time-based fallback).

**Client saves (`src/core/save.ts`).** Campaign progress, discovered reactions, arcade mode levels and bests, local bests, settings, and language are local-first and live in browser or WebView storage; no account exists and no campaign data is sent to the server. Clearing site data (or the app's WebView data) resets local progress.

- **Current key:** `mnemorinne.save.v3`. Schema v3 stays backward compatible with the Lost Realms era: the storage key and seed prefixes moved, and the `arcade` block (`classicLevel`, `rushLevel`, `classicBest`, `rushBest`, `bestEndless`) is additive with defaults for older saves.
- **Legacy aliases:** `lostrealms.save.v3`, `lostrealms.save.v2`, and `lostrealms.save.v1` are read-only compatibility inputs. The client never writes to them.
- **First-load migration:** when there is no valid save under the new key, the first valid legacy save found is sanitized and migrated into `mnemorinne.save.v3`; the legacy value is left untouched. Running the migration again is a no-op (idempotent). Once a valid new-key save exists, it wins over any legacy value.
- **Recovery:** if the new key holds a corrupt value while a valid legacy save exists, the corrupt value is first copied to `mnemorinne.save.recovery.<timestamp>`, then the legacy save is recovered into the new key.
- **What is not migrated:** nothing on the server changes. Daily and derived Flow Trial seeds use the new prefixes, so leaderboards from the Lost Realms seed schedule are separate from current boards, and local bests tied to those seeds start fresh.

The server stores only leaderboard entries: trial ID, name, server-computed score, collected count, packed inputs, seed, and timestamp.

## Audio pipeline

**In-game background music (MIDI via Tone.js).** The score is the original Hackathon Game MIDI theme, restored as the runtime soundtrack:

- `public/hackathon_game.mid` is the source tune. It is embedded as a data URI in `src/client/midi.ts` so the game works offline, from a saved page, and under `file://` where fetching a local file is blocked.
- `src/client/bgm.ts` parses the embedded MIDI with `@tonejs/midi` (2.0.28) and plays it through a Tone.js `PolySynth` of `FMSynth` voices (`tone` 15.1.22), following the same arrangement the original Hackathon Game used. Both libraries are loaded dynamically on the first user gesture, so autoplay policies are satisfied and initial page load stays light.
- The music bus follows the player's master and music volume settings and ducks when needed. It is not an adaptive stem-mixed OGG score.

**Sound effects (procedural Web Audio).** `src/client/audio.ts` synthesizes cues (weaves, pickups, seals, restoration, UI) directly with Web Audio oscillators and gain envelopes scheduled on the audio clock.

**Audioforge (`internal/audioforge`, `cmd/audioforge`).** The Go synthesis toolkit remains in the repo for cues and offline or experimental tooling:

- `internal/audioforge` works on stereo `float64` buffers at 44.1 kHz: oscillators with band-limited saw and triangle, ADSR envelopes, partial-based voices (piano, bell, glass, marimba, pluck), FM, flute, bass, and ensemble voices, biquad filters, a reverb network (comb and allpass filters), and ping-pong delay.
- `cmd/audioforge` (`go run ./cmd/audioforge`) renders 44 OGG files (four stems each for the title, hub, seven realms, and the legacy track, plus four cue files) and a manifest under `public/audio` using ffmpeg for OGG encoding. Both are committed, so builds and runtime never invoke ffmpeg. Only regenerating them needs it. `public/audio` is copied into `dist/` by Vite.
- The runtime score does not depend on these OGG files; they remain available for cues and offline/experimental use.

## Performance model

- **Simulation:** a fixed-step accumulator advances the 240 Hz simulation before each rendered frame, independent of how long a frame took. Frame stalls are clamped rather than spiraling.
- **Rendering:** every `requestAnimationFrame` renders, and the WebGL pass is drawn in the same frame as the simulation with no second automatic ticker. The state drawn is interpolated between the previous and current simulation states, so motion stays smooth at any display rate. The game never sleeps, throttles, or caps frames. Frame delivery is bounded only by the display, compositor, and WebView vsync, from 60 Hz up to 360 Hz and beyond.
- **High-refresh input:** pending weave inputs survive frames that run zero 240 Hz simulation steps, so presses are applied on the next step instead of being lost.
- **Quality governor:** monitors frame time and adjusts internal render resolution and effect density to stay within budget. It never lowers the simulation rate and never imposes a frame-rate cap; manual quality settings override it.
- **Audio scheduling:** the MIDI score is scheduled through Tone.js on the Web Audio clock and sound effects are anchored to the same clock rather than frame counts, so playback does not depend on display refresh rate.

## Threat model

| Surface | Trust | Controls |
|---|---|---|
| Client | Untrusted | Server never accepts a client-claimed score; it recomputes from packed inputs with `internal/gamecore`. Client holds no secrets |
| `POST /api/v1/scores` | Untrusted | 32 KB body cap, strict JSON decoding, trial ID and name validation, input length checks, per-IP rate limit, replay simulation before storage, 5,000-entry cap per trial |
| `GET /api/v1/leaderboard`, `/api/v1/replay/{id}` | Untrusted query/id | Bounded `limit`, trial ID regex, replay ID length and slash checks, JSON 404 for unknown IDs |
| `GET /share/result`, `/api/v1/card.svg` | Untrusted query input | Control characters stripped, values truncated and clamped, `html.EscapeString` on every interpolated value in HTML, meta attributes, and SVG; no script or external references in the card; `nosniff` header |
| Static file handler | Untrusted path | `..` segments, backslashes, and NUL rejected with `400`; resolved paths confined to the `DIST_DIR` root; no directory listing; missing build returns `503`; fixed redirect target |
| Persistence (server) | Server-owned | Mutex-guarded state, temp-file + fsync + rename writes, corrupt file moved aside, no secrets stored |
| Client storage | Local user | New-key save only (`mnemorinne.save.v3`); legacy Lost Realms keys are read-only; legacy data is sanitized before migration; a corrupt new-key value is preserved under `mnemorinne.save.recovery.<timestamp>` before recovery; migration is idempotent |
| Wails desktop/mobile | Local user | Embedded assets, one native service (platform info, haptics), no network listener, no API mounted |
| Wails server mode | Untrusted network | Same API stack and middleware as the standard server; host and port come from `WAILS_SERVER_HOST` / `WAILS_SERVER_PORT` |
| Offline static build | Fully public | No secrets, no third-party requests, no tokens; safety depends only on the hosting origin |

Out of scope for application controls: TLS termination, DDoS absorption, and host hardening (deploy behind a reverse proxy or CDN), and denial of service through traffic volumes beyond what per-IP rate limiting is designed to absorb. Reverse proxies should set `X-Forwarded-Proto` so share links use `https`.

Report vulnerabilities privately through the process in [SECURITY.md](../SECURITY.md).

## Build and delivery

- **CI (`.github/workflows/ci.yml`).** Jobs:
  - `web`: pnpm install, `pnpm build`, `pnpm test` (Vitest, including save-migration and Go golden-vector parity tests), uploads `dist` as `web-dist`.
  - `e2e`: downloads `dist`, installs Chromium, runs Playwright (`pnpm test:e2e`) against the real standard server, uploads failure traces.
  - `go`: gofmt check over repository Go files, `go vet ./...`, `go test ./...`.
  - `server`: downloads `dist`, builds the standard server (`CGO_ENABLED=0`, `-trimpath`) and the Wails server-mode binary (`-tags "wails,server,production"`), then smoke-tests `/health` and `/` on both.
  - `android`: installs Java 21, Go, Node, pnpm, the Wails CLI, and Android SDK/NDK packages; runs `wails3 task android:build` and `wails3 task android:assemble:apk`; uploads the debug APK as `android-debug-apk`.
- **Pages (`.github/workflows/deploy.yml`).** On pushes to `main`, builds `dist/` with pnpm and deploys it to GitHub Pages (`https://richie-rich90454.github.io/mnemorinne/`).
- **Release (`.github/workflows/release.yml`).** Triggered by `v*` tags or manual dispatch with a tag. Jobs:
  - `web`: packages the static build as `mnemorinne-web-<tag>.zip` and shares `web-dist` with later jobs.
  - `server` (matrix): cross-compiles the standard server with `CGO_ENABLED=0`, `-trimpath`, stripped symbols, stamped `main.version` for Linux (amd64, arm64), Windows (amd64), and macOS (amd64, arm64); assets are `mnemorinne-server-<os>-<arch>` (`.exe` on Windows, `.tar.gz` elsewhere).
  - `desktop` (matrix: `windows-amd64`, `macos`, `linux-amd64`): builds with Wails on each runner (installing `libgtk-4-dev` and `libwebkitgtk-6.0-dev` on Linux; `wails3 task darwin:package` on macOS) and packages `mnemorinne-desktop-<slug>` (`.zip` for Windows and macOS, `.tar.gz` for Linux).
  - `android`: builds the arm64 release-variant APK and AAB (`wails3 task android:package`, `android:bundle`) and stages `mnemorinne-android-arm64.apk` and `mnemorinne-android-arm64.aab`. These are signed with the debug keystore unless signing secrets are configured, so the APK is for sideloading and testing and the AAB is not Play Store upload ready as-is.
  - `ios`: best-effort (`continue-on-error`) `wails3 task ios:package` on macOS, archiving `mnemorinne-ios-simulator.zip` when the simulator `.app` is produced. The package is ad-hoc signed and simulator-only; it is not installable on physical devices or the App Store.
  - `docker`: builds and pushes both container images to GHCR with semver, raw, and `sha` tags: `ghcr.io/richie-rich90454/mnemorinne` (standard server, `Dockerfile`) and `ghcr.io/richie-rich90454/mnemorinne-wails` (Wails server mode, `build/docker/Dockerfile.server`).
  - `release`: runs when `web` and `server` succeed even if other jobs fail; collects `release-*` artifacts, writes `SHA256SUMS.txt`, and publishes the GitHub Release.
- **Containers.** `Dockerfile` builds a distroless image around the standard server (`PORT=6008`, `DIST_DIR=/dist`, `LEADERBOARD_PATH=/data/leaderboard.json`); `build/docker/Dockerfile.server` builds the Wails server-mode image (`WAILS_SERVER_HOST=0.0.0.0`, `WAILS_SERVER_PORT=6008`). Images are published only by the release workflow.
- **Not in CI:** code signing/notarization, store uploads, social-preview upload, and hosting of an online API. See [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md) for what remains external.
