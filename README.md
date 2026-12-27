<div align="center">

# Lost Realms: Wildsong

**The last Spark of the Heartroot, seven sleeping realms, and a world that answers when you sing it back to life.**

[Play in your browser](https://richie-rich90454.github.io/lost-realms/) · [GitHub](https://github.com/richie-rich90454/lost-realms) · [Download builds](https://github.com/richie-rich90454/lost-realms/releases) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md)

[![CI](https://github.com/richie-rich90454/lost-realms/actions/workflows/ci.yml/badge.svg)](https://github.com/richie-rich90454/lost-realms/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Go 1.26+](https://img.shields.io/badge/Go-1.26%2B-00ADD8?logo=go&logoColor=white)](https://go.dev)
[![Wails v3.2](https://img.shields.io/badge/Wails-v3.2-DF0000)](https://wails.io)
[![pnpm 12](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

<img src="docs/media/hero.png" alt="Lost Realms: Wildsong key art: the Spark gliding over a luminous realm with an elemental aura trailing behind" width="100%">

</div>

Lost Realms: Wildsong is a living-world elemental flight adventure. You are the last Spark of the Heartroot: glide through seven realms, gather elemental motes, carry their aura, and weave reactions that heal the land, wake the seals and Realmhearts, and push back the Stillness.

It runs in the browser, as a static site, as a small pure-Go server, and as native desktop and mobile apps built with Wails v3.2, all from this one repository.

## Why you'll love it

- **A world that reacts, and remembers.** Reactions do more than score. They heal the ground under your flight, wake the seals that guard a realm, and restore the Realmheart at its heart. Come back later and the realm still shows what you did there.
- **Reactions you build, not just collect.** 15+ reactions grow out of what you carry and what you touch next: 11 Weaves, 4 second-order Blooms, and Chords. Some pairs only answer in one direction, so the order you meet them in matters.
- **Music that flies with you.** The score is procedurally synthesized in Go, then layered and mixed live as the realm, your aura, and the run change.
- **No artificial FPS cap.** The simulation runs at a fixed 240 Hz and the picture renders on every frame the display and compositor will give us, from 60 Hz laptops to 360 Hz monitors. The quality governor trades resolution and effects to hold the frame budget; it never caps the frame rate.
- **Pure Go underneath, TypeScript on top.** The server, verifier, leaderboard store, audio synthesis, and shells are pure Go (Go 1.26+, Wails v3.2, standard library HTTP). The game client in the WebView is TypeScript, PixiJS v8 (WebGL), and Web Audio. No Rust, no Tauri, no Node server runtime.
- **One repo, every screen.** A static `dist/` for GitHub Pages or any host, a standard Go server, a Wails server, desktop apps for Windows, macOS, and Linux, and mobile targets for Android and iOS.
- **Offline-first, online when you want a rival.** The static build and the desktop and mobile apps play the whole campaign with no account and no backend. Flow Trials run anywhere too; serve the game with the Go server and score verification, leaderboards, share pages, and cards switch on.
- **Made for more players.** English and 简体中文, keyboard, mouse, touch, and gamepad input, and accessibility settings.
- **No ads, no microtransactions, no logins.** Apache-2.0, open source, built in the open.

## The game

<p align="center">
  <img src="docs/media/gameplay.png" alt="Lost Realms: Wildsong gameplay: the Spark flying through a realm with its elemental aura" width="900">
</p>

The Heartroot, the tree at the center of the world, has gone quiet. The Stillness is spreading through the seven realms, and the Realmhearts that keep each one alive are asleep. As the last Spark of the Heartroot, you glide through each realm, carry elemental auras into its sleeping seals, wake the Realmheart, and bring another layer of the world's song back.

| Place | Element | What it holds |
|---|---|---|
| Heartroot | hub | The sleeping heart of the world, and the place you return to. |
| Verdant Hollow | Flora | Roots, canopy, and the first green that answers your Spark. |
| Emberfall | Pyra | Warm updrafts and old fires, healing when carried carefully. |
| Tidewreck | Aqua | Tides, spray, and the patience of water remembering its way. |
| Stormpeak | Voltis | Charged air above the cloud line, where reactions arc. |
| Frostvault | Glacia | Blue ice and held breath, where precision matters. |
| Stonewake | Terra | Standing stones and slow ground, hard to rouse and slow to forget. |
| Skyreach | Aero | The finale, where the last chord waits for open air. |

## How to play

Glide with **Soar** and **Dive**, tune your speed with **A/D**, and cast the aura you carry with **Weave**. Each realm hides seals and a Realmheart: carry the right element into a seal, or bring the right element into a seal that asks for a reaction, and it wakes. When every seal is awake, weave into the Realmheart. Order matters, because some reactions only answer in one direction.

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Soar (hold) | `Space`, `W`, or hold the left mouse button | Hold the left touch zone | `A` or `RT` |
| Weave | `E` or right mouse button | Right touch zone | `X` or `RB` |
| Dive | `S` or `Arrow Down` | - | - |
| Steer speed | `A` and `D` | - | - |
| Pause | `Esc` | - | - |

**Modes and extras**

- **Campaign:** glide through the seven realms, wake every seal, restore each Realmheart, and push the Stillness back.
- **Flow Trials:** 60-second arcade runs in a fixed 240 Hz simulation. Hold Soar to rise, release to fall, and chain motes into reactions for bonus points. Play the **Daily Current** (one shared seed per UTC day, the same for everyone) or a **Free Run** (a fresh seed each time). On the Go server, every score is re-simulated before it reaches the leaderboard, and results can be shared as a page and card.
- **Showcase Run:** a guided tour of the opening realm that walks you through soaring, carrying an aura into a seal, weaving a reaction, and waking a Realmheart.
- **Photo Mode:** frame the world and save a PNG.
- **Also in the game:** the **Atlas & Songbook**, which record every reaction you discover; accessibility settings; English and 简体中文; and secrets hidden in the world that we will not spoil here.

## Play it, download it, or run it yourself

| I want to... | Start here |
|---|---|
| Play right now | **[richie-rich90454.github.io/lost-realms](https://richie-rich90454.github.io/lost-realms/)**, no install needed |
| Download a build | [GitHub Releases](https://github.com/richie-rich90454/lost-realms/releases) for the static web bundle, server binaries, and desktop apps (contents follow the [roadmap](docs/ROADMAP.md)) |
| Host the game myself | Serve `dist/` from GitHub Pages or any static host |
| Run a server | `go build .` and run the binary, or use the Wails server build |
| Build a desktop or mobile app | `wails3 build`, `wails3 task android:package`, or `wails3 task ios:package` |

**Prerequisites**

- Go 1.26 or newer (server, shells, verifier, audio tooling)
- Node 24 and pnpm 12.31 (client build; the pnpm version is pinned in `packageManager`)
- Wails CLI v3.2.0, for desktop and mobile only: `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0`
- On Linux, desktop builds also need `libgtk-4-dev` and `libwebkitgtk-6.0-dev`
- ffmpeg, only if you regenerate audio stems

**Build and run**

```bash
# Client and standard server
pnpm install
pnpm dev                    # Vite dev server for the client
pnpm build                  # type-check, then build dist/ (the static site)
pnpm start                  # standard Go server at http://localhost:6008

# Server targets (run pnpm build first; every target serves or embeds dist/)
go build -o lostrealms-server .                             # standard server: dist/ + API
CGO_ENABLED=0 go build -tags "wails,server" -o lostrealms-wails-server .  # Wails server mode: assets embedded
go run .                                                    # quick local run of the standard server

# Desktop and mobile (Wails v3.2)
pnpm app                      # wails3 dev: run the desktop app while developing
pnpm app:build                # wails3 build: build the desktop app for the current OS
wails3 task android:run       # Android device or emulator
wails3 task android:package
wails3 task ios:run           # macOS with Xcode
wails3 task ios:package
```

**Targets at a glance**

| Target | How it is built | Where assets come from | Toolchain |
|---|---|---|---|
| Static site | `pnpm build` | `dist/`, relative URLs, self-hosted fonts and audio | Node 24 + pnpm 12 |
| Standard server | `go build .` | `./dist` on disk | Go 1.26+ only |
| Wails server mode | `CGO_ENABLED=0 go build -tags "wails,server" .` | Embedded in the binary | Go 1.26+ only, no GUI libraries |
| Desktop app | `wails3 build` | Embedded in the app | Go, Wails v3.2, platform C toolchain and WebView |
| Mobile app | `wails3 task android:package` / `ios:package` | Embedded in the app | Android SDK/NDK, or macOS and Xcode for iOS |

**Notes for running it**

- **Server environment:** `PORT` sets the listen port (default `6008`). `DIST_DIR` points at the static build (default `./dist`). `LEADERBOARD_PATH` is the JSON leaderboard file (default `./data/leaderboard.json`). `ALLOWED_ORIGINS` widens CORS for cross-origin hosting (same-origin only by default). `REPO_URL` is the link printed on share pages and cards. Wails server mode reads `WAILS_SERVER_HOST` (default `localhost`) and `WAILS_SERVER_PORT` (falling back to `PORT`, default `6008`).
- **Health and storage:** `GET /health` returns `{"status":"ok"}` for load balancers and container probes. The leaderboard is a single JSON file holding each player's best score per trial, written atomically (temp file, fsync, rename) and capped at 5,000 entries per trial; a corrupt file is moved aside as `.corrupt` instead of taking the server down. Mount a volume over its directory to keep scores across restarts.
- **Containers:** the repo ships a `Dockerfile` for the standard server (Node builds `dist/`, Go builds the binary, runtime is distroless; `PORT=6008`, `DIST_DIR=/dist`, `LEADERBOARD_PATH=/data/leaderboard.json`) and `build/docker/Dockerfile.server` for Wails server mode. No prebuilt image is published to a registry yet.
- **Offline and online:** the static build makes no third-party requests and keeps working offline once loaded, and the desktop and mobile shells embed the client and play the campaign with no server. Flow Trials play locally everywhere; score verification, leaderboards, share pages, and cards need the game served by the standard server or Wails server mode.
- **Mobile:** Android and iOS targets go through Wails v3.2 and need their native toolchains. Signed store builds are not available yet.

## Architecture

```text
                     ┌──────────────────────────────────────────────┐
                     │  Game client: TypeScript + PixiJS v8         │
                     │  WebGL rendering, Web Audio (src/)           │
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
                       internal/audioforge  procedural score synthesis (cmd/audioforge)
                       internal/app         native platform info and haptics (Wails)
```

One more target shares the server column: `CGO_ENABLED=0 go build -tags "wails,server" .` embeds `dist/` in a pure-Go Wails server-mode binary and mounts the same HTTP API and share routes through the Wails asset server.

The repository keeps a single root layout: `dist/` is the contract between every target. The static build, the standard server, and every Wails shell serve the same client from the same output. Wails adapts to that layout by embedding `dist/` instead of maintaining a separate app tree.

```text
├── src/                  TypeScript 7.1.2 + PixiJS 8.24 game client (Vite root)
│   ├── core/             Elements, reactions, realms, world/Trial simulation, save, i18n (en, zh)
│   └── client/           PixiJS renderers, procedural textures, FX, audio director, input, UI
├── tests/e2e/            Playwright: title, journey, mobile, Go-verified trial + leaderboard
├── public/               Self-hosted fonts, audio stems, icons, manifest, MIDI theme
├── dist/                 Built static site (generated by pnpm build; served or embedded)
├── internal/
│   ├── server/           HTTP API, share pages, SVG cards, static dist hosting
│   ├── gamecore/         Deterministic rules, reactions, daily seed, Trial verifier, testdata vectors
│   ├── store/            Leaderboard JSON store with atomic writes
│   ├── audioforge/       Procedural synthesis, DSP, reverb and delay
│   └── app/              Native platform info and haptics for Wails shells
├── cmd/audioforge/       Regenerates the committed audio stems (uses ffmpeg)
├── main.go               Standard server entry (go build .)
├── app_wails.go          Wails desktop/mobile entry (wails tag)
├── app_wails_server.go   Wails server-mode entry (wails,server tags)
├── assets_wails.go       Embeds dist/ for Wails targets (wails tag)
├── build/                Wails config, platform Taskfiles, Dockerfiles, icons
├── Dockerfile            Standard server container image
├── Taskfile.yml          Wails task definitions
├── docs/                 Architecture, roadmap, media
└── .github/              CI, release and Pages workflows, issue templates
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for request flows, the API contract, the Flow Trial spec, the audio pipeline, persistence, and the threat model.

## Engineering notes

**Rendering has no FPS cap.** The simulation advances at a fixed 240 Hz and the renderer draws on every `requestAnimationFrame`, interpolating between simulation states. On a 60 Hz panel that means 60 frames per second; on a 360 Hz panel it means 360, subject only to the display, the compositor, and the WebView's own vsync. The quality governor lowers resolution and effects to protect frame time, never the frame rate. Desktop and mobile WebViews are bound by their panel refresh like any other app, and that is the only ceiling.

**Flow Trials are verified, not trusted.** A trial is 60 seconds of fixed 240 Hz simulation: 14,400 ticks driven by one input, soar held or released, recorded as 1,800 packed bytes. A submission carries the trial ID, a display name, and those bytes; `internal/gamecore` replays them on the server, computes the score itself, and ignores any score the client claims. Daily seeds come from the UTC date (FNV-1a over `lost-realms-daily-YYYY-MM-DD`), so every client and the server agree on the same current. Golden vectors in `internal/gamecore/testdata/trial_vectors.json` pin the Go simulator, and the TypeScript mirror in `src/core/trial.ts` implements the same rules. POST bodies are capped at 32 KB and submissions are rate-limited per IP.

**Audio is synthesized in Go and mixed live.** `internal/audioforge` renders stereo 44.1 kHz buffers from synthesized voices, filters, reverb, and delay. `cmd/audioforge` turns the score into OGG stems with ffmpeg and writes them under `public/audio`, committed with their manifest (`go run ./cmd/audioforge`). The client schedules those layers with Web Audio and mixes them in response to the realm, aura, and run. Building or playing the game never needs ffmpeg; only regenerating stems does.

**Server API.** The standard server and Wails server mode expose the same small public API. There are no accounts, no cookies, and no privileged services.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health probe: `{"status":"ok"}` |
| `GET` | `/api/v1/daily` | Today's UTC trial: `trialId`, `seed`, `date`, `ticks`, `tickRate` |
| `GET` | `/api/v1/leaderboard` | Ranked best scores for `?trialId=` (defaults to today) and `?limit=` (default 50, max 100) |
| `POST` | `/api/v1/scores` | Submit `{trialId, name, inputs}`; re-simulated server-side, then stored; 409 when a trial is full, 429 with `Retry-After` when rate-limited |
| `GET` | `/api/v1/replay/{id}` | Stored run: trial, name, score, collected, inputs, seed, timestamp |
| `GET` | `/share/result` | Server-rendered share page for `?name=&score=&trial=&realm=` with social metadata and the result card |
| `GET` | `/api/v1/card.svg` | 1200x630 SVG result card for the same parameters |
| - | other `/api/*` | JSON 404/405 errors, never an HTML redirect |
| `GET` | everything else | Static files from `dist/`: fingerprinted `/assets/*` cached immutably for a year, HTML/CSS/JS/maps revalidated, other files `no-cache`, unknown paths redirected to `/` |

**Security model.** The client is public and treated as hostile: the server recomputes every score, escapes and truncates everything rendered into share pages and SVG cards, caps request bodies at 32 KB, rate-limits submissions per client IP, keeps CORS same-origin unless `ALLOWED_ORIGINS` says otherwise, and confines static file serving to `dist/` (no traversal, no directory listing). API and share responses carry `X-Content-Type-Options: nosniff` and a strict referrer policy, and errors are plain JSON. The static build holds no secrets and talks only to its own origin. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

**Checks**

```bash
pnpm build        # tsc --noEmit + vite build
pnpm test         # Vitest: 54 client tests incl. Go golden-vector parity
pnpm test:e2e     # Playwright: title, journey, mobile, Go-verified daily trial + leaderboard
go vet ./...
go test ./...     # Trial vectors, store, server, audio pipeline
```

The Playwright suite starts the real standard server via `go run .`, plays a full Flow Trial, and checks that the Go verifier accepts the run and the leaderboard + share page reflect it. Desktop builds are smoke-tested locally with `wails3 build`; the Android debug APK is built with `wails3 task android:build && wails3 task android:assemble:apk` (requires `ANDROID_HOME` plus `ANDROID_NDK_HOME`).

## Roadmap

| Phase | Theme | What it covers | Status |
|---|---|---|---|
| M0 | Foundation | Pure-Go standard server, leaderboard store, Wails v3.2 entries, static `dist/`, pnpm 12 / Vite 8 / TypeScript 7 client, CI, release workflow, docs | In repo |
| M1 | Feel lab | Flight feel, fixed 240 Hz simulation with interpolation, uncapped rendering, quality governor, adaptive audio layers, accessibility baseline, Flow Trial rules, golden vectors | In repo |
| M2 | Playable alpha | Heartroot and all seven realms, seals and Realmhearts, Atlas & Songbook, Flow Trials end to end, Showcase Run, Photo Mode, English and 简体中文, share pages/cards, five hidden eggs | In repo; public launch push pending |
| M3 | Act I polish | Verdant Hollow and Emberfall depth pass, desktop builds attached to Releases, balance pass with external playtests | Playable now; polish pending |
| M4 | Act II polish | Tidewreck, Stormpeak, Frostvault, and Stonewake depth pass; Android/iOS builds | Playable now; native polish + signed mobile builds pending |
| M5 | Finale + 1.0 | Skyreach finale in repo; remaining work is signed installers, store releases, accessibility/localization sign-off | Finale playable; release signing pending |
| M6 | Live | Flow Trial seasons, community showcases, store rollouts, operations | Planned |

The roadmap is a plan, not a shipping announcement. The browser build is deployed from `main` to GitHub Pages at [richie-rich90454.github.io/lost-realms](https://richie-rich90454.github.io/lost-realms/); point a custom domain such as `hg.richardsblogs.com` at it whenever you want that address to serve the new build. Every realm, mode, and easter egg described above is playable in the repository today; signed store releases, notarized macOS builds, and iOS signing are later milestones and are not available today. Deliverables and exit gates for each phase live in [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing

Contributions are welcome, whether it is code, a translation, an accessibility review, a balance opinion from playtesting, or a sharper Flow Trial strategy.

- Start with [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding standards, and the pull request process.
- Good places to jump in: issues labelled `good first issue`, translation and localization review (English and 简体中文), accessibility testing, arcade balance feedback, Flow Trial verifier edge cases, and documentation.
- Contributors are credited in release notes.
- By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Please report security issues privately as described in [SECURITY.md](SECURITY.md), never in a public issue.

Release history lives in [CHANGELOG.md](CHANGELOG.md).

## License

[Apache License 2.0](LICENSE). You can play it, host it, study it, fork it, and build on it.

Built with [Go](https://go.dev), [Wails](https://wails.io), [PixiJS](https://pixijs.com), [Vite](https://vite.dev), and [pnpm](https://pnpm.io).

## A small ask

If Lost Realms: Wildsong made you smile, consider giving the repository a star. Stars are how other players and contributors find a small open-source game, and they help the project reach the people who will help it grow into all seven realms. That is the whole ask: no popups, no nagging.

[Star the repository](https://github.com/richie-rich90454/lost-realms) · [Report an issue](https://github.com/richie-rich90454/lost-realms/issues) · [Play now](https://richie-rich90454.github.io/lost-realms/)
