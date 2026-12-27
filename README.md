<div align="center">

# Mnemorinne: The World We Left Behind

**A world remembers what its people have forgotten.**

[Play in your browser](https://richie-rich90454.github.io/mnemorinne/) · [GitHub](https://github.com/richie-rich90454/mnemorinne) · [Download builds](https://github.com/richie-rich90454/mnemorinne/releases) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md)

[![CI](https://github.com/richie-rich90454/mnemorinne/actions/workflows/ci.yml/badge.svg)](https://github.com/richie-rich90454/mnemorinne/actions/workflows/ci.yml)
[![Deploy](https://github.com/richie-rich90454/mnemorinne/actions/workflows/deploy.yml/badge.svg)](https://github.com/richie-rich90454/mnemorinne/actions/workflows/deploy.yml)
[![Release](https://github.com/richie-rich90454/mnemorinne/actions/workflows/release.yml/badge.svg)](https://github.com/richie-rich90454/mnemorinne/actions/workflows/release.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Go 1.26+](https://img.shields.io/badge/Go-1.26%2B-00ADD8?logo=go&logoColor=white)](https://go.dev)
[![Wails v3.2](https://img.shields.io/badge/Wails-v3.2-DF0000)](https://wails.io)
[![pnpm 12](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

<img src="docs/media/hero.png" alt="Mnemorinne: The World We Left Behind title screen in the classic Hackathon Game interface: solid #28465C header bar with the title, notice strip, and the game canvas" width="100%">

</div>

**Mnemorinne: The World We Left Behind** (official title **Mnemorinne**) is a living-world elemental flight adventure. You are the last Spark of the Heartroot: glide through seven realms, gather elemental motes, carry their aura, and weave reactions that heal the land, wake the seals and Realmhearts, and push back the Stillness.

Formerly published as *Lost Realms: Wildsong*; old GitHub URLs redirect to this repository. See [REBRANDING.md](REBRANDING.md) for the rename and [RENAME_AUDIT.md](RENAME_AUDIT.md) for the identifier map and the legacy strings that are kept on purpose.

It runs in the browser, as a static site, as a small pure-Go server, and as native desktop and mobile apps built with Wails v3.2, all from this one repository.

## Why you'll love it

- **A world that reacts, and remembers.** Reactions do more than score. They heal the ground under your flight, wake the seals that guard a realm, and restore the Realmheart at its heart. Come back later and the realm still shows what you did there.
- **A mode for every mood, with real finish lines.** Story is the seven-realm campaign, where restoring a realm pauses the flight and offers the next one. **Classic** climbs four target scores ending at 10,000 Flow, **Reaction Rush** sends you after specific reaction combinations, and **Endless** loops the restored world forever. Every goal-based run stops cleanly, records your result and moves on to the next level or realm.
- **Reactions you build, not just collect.** 15+ reactions grow out of what you carry and what you touch next: 11 Weaves, 4 second-order Blooms, and Chords. Some pairs only answer in one direction, so the order you meet them in matters.
- **The original soundtrack, restored.** In-game background music is the original Hackathon Game MIDI theme (`public/hackathon_game.mid`), embedded in the client and played with the original Tone.js FMSynth arrangement and 3/4 transport. Tone.js and the MIDI parser preload during boot, then the first tap, click, or key press resumes audio synchronously and schedules all 1,389 notes immediately; later gestures retry automatically if a mobile browser kept the context suspended. Sound effects remain procedural Web Audio, and the Go `internal/audioforge` tooling with its 44 committed OGG files stays in the repo for cues and offline or experimental use.
- **The classic Hackathon Game look, sharpened for every screen.** The UI follows the original Hackathon Game chrome: a solid `#28465C` header and title bar with notice strips, the colorful live world behind a tinted title scrim, blue-bordered `#28465C` panels for the start, pause, settings, Atlas, Trials and result screens, solid `#1C94E9` buttons, and round blue touch buttons. No CSS linear gradients or SVG gradient fills are used anywhere in the UI; surfaces are solid old-style colors. Every screen is set in pure Noto Sans.
- **Built mobile-first.** On phones the header collapses to a compact title and links row, the title panel becomes a single-column sheet that fits a 360×640 viewport without scrolling (44 px+ tap targets), the journey HUD starts as a compact Flow/Speed strip with a tap-to-expand panel of Controls and Statistics, Realmheart prompts sit clear of the panel, and touch buttons respect safe areas. On desktop the title screen uses a two-column panel with the rules on the left and actions on the right so it fits short laptop screens without a scrollbar.
- **Old-style statistics meters.** The Controls and Statistics panel keeps live **Flow**, **Speed** with a fill meter, **Max** speed, **Seals**, **Aura**, and **Motes / Reactions / Time** readouts. The compact mobile strip always shows Flow and Speed, and expands to the full meter grid.
- **Flight that answers your hand.** In Story and Showcase, drag or hold on the canvas to steer the collector directly through a fast, overshoot-free spring; `W`/`S`, `↑`/`↓` or `Space`/`S` also fly and dive; `A`/`D` trim forward speed; `E`, right-click or the on-screen button weaves. Flow Trials keep the deterministic single-bit hold-to-soar input.
- **No artificial FPS cap.** The simulation runs at a fixed 240 Hz and the picture renders on every frame the display and compositor will give us, from 60 Hz laptops to 360 Hz monitors. The WebGL pass is drawn in the same `requestAnimationFrame` as the simulation, with no second auto ticker. The quality governor trades resolution and effects to hold the frame budget; it never caps the frame rate.
- **Pure Go underneath, TypeScript on top.** The server, verifier, leaderboard store, audio tooling, and shells are pure Go (Go 1.26+, Wails v3.2, standard library HTTP). The game client in the WebView is TypeScript 7, PixiJS 8 (WebGL), and Web Audio. No Rust, no Tauri, no Node server runtime.
- **One repo, every screen.** A static `dist/` for GitHub Pages or any host, a standard Go server, a Wails server, desktop apps for Windows, macOS, and Linux, and mobile targets for Android and iOS.
- **Offline-first, online when you want a rival.** The static build and the desktop and mobile apps play the whole campaign with no account and no backend. Flow Trials run anywhere too; serve the game with the Go server and score verification, leaderboards, share pages, and cards switch on.
- **Your progress carries over.** Saves live under the new `mnemorinne.save.v3` key. A save from the Lost Realms era is read once, sanitized, and migrated into the new key on first load, while the old value is left untouched.
- **Made for more players.** English and 简体中文, keyboard, mouse, touch, and gamepad input, and accessibility settings.
- **No ads, no microtransactions, no logins.** Apache-2.0, open source, built in the open.

## The game

<p align="center">
  <img src="docs/media/gameplay.png" alt="Mnemorinne: The World We Left Behind gameplay in the classic Hackathon Game interface: #28465C header bar, dark left controls panel, and the Spark flying through a realm" width="900">
</p>

<p align="center"><sub>Screenshots show the current build in the classic original Hackathon Game visual identity: header bar, notice strips, controls panel, blue-bordered panels, and round blue touch buttons, all in pure Noto Sans.</sub></p>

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

### Story and Showcase

Drag or hold the mouse or a finger on the canvas: the collector chases your pointer through a fast, overshoot-free spring, so you can weave through a seal's aura without fighting the controls. `W`/`S`, `↑`/`↓` or `Space`/`S` also fly and dive, `A`/`D` trim forward speed, and `E`, right-click or the on-screen button casts the aura you carry. Motes inside the 54 px magnet radius are drawn in as you pass.

Each realm hides seals and a Realmheart: carry the right element into a seal, or bring the right element into a seal that asks for a reaction, and it wakes. When every seal is awake, weave into the Realmheart. Order matters, because some reactions only answer in one direction. When a realm's restoration bloom finishes, the flight stops and a summary offers **Next Realm**, **Stay a While**, or **Return to Title**; after the final realm, the ending appears and you can keep exploring.

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Steer directly | Hold or drag on the canvas | Hold or drag on the canvas | - |
| Fly / dive | `W`/`S`, `↑`/`↓`, or `Space`/`S` | - | `A`/`RT` soar, `B`/`LT` dive |
| Trim forward speed | `A` and `D` | - | D-pad or left stick |
| Weave | `E`, right mouse button, or the on-screen button | On-screen Weave button | `X` or `RB` |
| Pause | `Esc` | Pause button | `Start` |

### Classic, Reaction Rush and Endless

The title screen also offers three pick-up-and-fly arcade modes. They use the same drag-to-steer, keyboard, gamepad and touch controls as Story in a separate, fully restored arena: arcade runs never change story seals, Realmhearts, easter eggs or journal restoration, and their unlocked levels and bests save on this device.

| Mode | Goal | What happens at the finish |
|---|---|---|
| **Classic** | Reach the level's target Flow, in four levels: **1,000 → 3,000 → 5,000 → 10,000**. The 10,000-point finish line is the original Hackathon Game's target. | The run stops, best Flow and next level are saved, and you can jump to **Next Level**, **Play Again** or **Back to Title**. |
| **Reaction Rush** | Perform the level's required reactions. **Level 1:** Steamburst + Wildfire. **Level 2:** Frostburn + Voltflow + Stoneguard. **Level 3:** any Bloom (Shockbloom, Wildgrowth, Flamebloom or Surgebloom). | Goals show as seals in the HUD with live ✓ marks; completing the set stops the run and unlocks the next level. |
| **Endless** | No finishing line. The arena loops through all seven restored realms; keep collecting and chaining reactions to raise your best Flow. | Never ends on its own. Pause with `Esc` and return to the title whenever you like; your best Endless Flow is saved. |

Deepest unlocked Classic and Reaction Rush levels are remembered, so choosing the mode again resumes at that level; **Play Again** replays the level you just finished.

### Flow Trials

Flow Trials are the deterministic arcade challenge: hold to soar, release to fall, and chain motes into reactions for bonus points. A trial lasts 60 seconds at a fixed 240 Hz, and its verified input is one bit per tick (soar held or released), packed into 1,800 bytes.

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Soar (hold) | `Space` or hold the left mouse button | Hold the left half of the screen | `A` or `RT` |
| Fall | Release | Release | Release |
| Weave | `E` or right mouse button | Quick tap on the right side, or the right touch button | `X` or `RB` |
| Pause | `Esc` | Pause button | `Start` |

Play the **Daily Current** (one shared seed per UTC day, the same for everyone) or a **Free Run** (a fresh seed each time). On the Go server, every score is re-simulated before it reaches the leaderboard, and results can be shared as a page and card.

### Modes and extras

- **Story campaign:** glide through the seven realms, wake every seal, restore each Realmheart, and push the Stillness back; each restored realm pauses with a Next Realm prompt.
- **Classic / Reaction Rush / Endless:** target-score levels ending at 10,000 Flow, reaction-combination goals, and an endless looping arena.
- **Showcase Run:** a guided tour of the opening realm that walks you through soaring, carrying an aura into a seal, weaving a reaction, and waking a Realmheart.
- **Photo Mode:** frame the world and save a PNG.
- **Also in the game:** the **Atlas & Songbook**, which record every reaction you discover; accessibility settings; English and 简体中文; and five hidden easter eggs we will not spoil here.

## Play it, download it, or run it yourself

| I want to... | Start here |
|---|---|
| Play right now | **[richie-rich90454.github.io/mnemorinne](https://richie-rich90454.github.io/mnemorinne/)**, no install needed |
| Download a build | [GitHub Releases](https://github.com/richie-rich90454/mnemorinne/releases) for the static web bundle, server binaries, desktop apps, Android builds, the iOS simulator package, and `SHA256SUMS.txt`; container images are on [GHCR](https://github.com/richie-rich90454/mnemorinne/pkgs/container/mnemorinne) |
| Host the game myself | Serve `dist/` from GitHub Pages or any static host |
| Run a server | `go build -o mnemorinne-server .` and run the binary, or use the Wails server build (`mnemorinne-wails-server`) |
| Build a desktop or mobile app | `wails3 build`, `wails3 task android:package`, or `wails3 task ios:package` |

**Prerequisites**

- Go 1.26 or newer (server, shells, verifier, audio tooling)
- Node 24 and pnpm 12.31 (client build; the pnpm version is pinned in `packageManager`)
- Wails CLI v3.2.0, for desktop and mobile only: `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0`
- On Linux, desktop builds also need `libgtk-4-dev` and `libwebkitgtk-6.0-dev`
- ffmpeg, only if you regenerate the OGG cues with the audioforge tooling

**Build and run**

```bash
# Client and standard server
pnpm install
pnpm dev                    # Vite dev server for the client
pnpm build                  # type-check, then build dist/ (the static site)
pnpm start                  # standard Go server at http://localhost:6008

# Server targets (run pnpm build first; every target serves or embeds dist/)
go build -o mnemorinne-server .                             # standard server: dist/ + API
CGO_ENABLED=0 go build -tags "wails,server" -o mnemorinne-wails-server .  # Wails server mode: assets embedded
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

| Target | How it is built | Output | Where assets come from | Toolchain |
|---|---|---|---|---|
| Static site | `pnpm build` | `dist/` (relative URLs, self-hosted fonts and audio) | `dist/` | Node 24 + pnpm 12 |
| Standard server | `go build -o mnemorinne-server .` | `mnemorinne-server` | `./dist` on disk | Go 1.26+ only |
| Wails server mode | `CGO_ENABLED=0 go build -tags "wails,server" .` | `mnemorinne-wails-server` | Embedded in the binary | Go 1.26+ only, no GUI libraries |
| Desktop app | `wails3 build` | `mnemorinne` desktop app | Embedded in the app | Go, Wails v3.2, platform C toolchain and WebView |
| Mobile app | `wails3 task android:package` / `ios:package` | Android APK/AAB or iOS app | Embedded in the app | Android SDK/NDK, or macOS and Xcode for iOS |

Desktop and mobile builds share the Wails product name `Mnemorinne` and product identifier `com.richardsblogs.mnemorinne`.

**Notes for running it**

- **Server environment:** `PORT` sets the listen port (default `6008`). `DIST_DIR` points at the static build (default `./dist`). `LEADERBOARD_PATH` is the JSON leaderboard file (default `./data/leaderboard.json`). `ALLOWED_ORIGINS` widens CORS for cross-origin hosting (same-origin only by default). `REPO_URL` is the link printed on share pages and cards (default `https://github.com/richie-rich90454/mnemorinne`). Wails server mode reads `WAILS_SERVER_HOST` (default `localhost`) and `WAILS_SERVER_PORT` (falling back to `PORT`, default `6008`).
- **Health and storage:** `GET /health` returns `{"status":"ok"}` for load balancers and container probes. The leaderboard is a single JSON file holding each player's best score per trial, written atomically (temp file, fsync, rename) and capped at 5,000 entries per trial; a corrupt file is moved aside as `.corrupt` instead of taking the server down. Mount a volume over its directory to keep scores across restarts.
- **Containers:** the repo ships a `Dockerfile` for the standard server (Node builds `dist/`, Go builds the binary, runtime is distroless; `PORT=6008`, `DIST_DIR=/dist`, `LEADERBOARD_PATH=/data/leaderboard.json`) and `build/docker/Dockerfile.server` for Wails server mode. The release workflow pushes both images to GHCR on `v*` tags as `ghcr.io/richie-rich90454/mnemorinne` and `ghcr.io/richie-rich90454/mnemorinne-wails`. Deployment and hosting of an online API are still yours to arrange.
- **Offline and online:** the static build makes no third-party requests and keeps working offline once loaded, and the desktop and mobile shells embed the client and play the campaign with no server. Flow Trials play locally everywhere; score verification, leaderboards, share pages, and cards need the game served by the standard server or Wails server mode.
- **Saves:** campaign progress, discoveries, Classic/Reaction Rush levels and arcade bests, local bests, and settings live in `mnemorinne.save.v3`. On first load with no valid new-key save, a legacy Lost Realms save (`lostrealms.save.v3`, `.v2`, or `.v1`) is sanitized and migrated into the new key; the legacy value is left untouched. If the new key is corrupt while a legacy save is valid, the corrupt value is preserved under `mnemorinne.save.recovery.<timestamp>` before the legacy save is recovered. Migration is idempotent.
- **Mobile:** Android and iOS targets go through Wails v3.2 and need their native toolchains. CI builds an Android debug APK; the release workflow produces an Android arm64 APK/AAB signed with the debug keystore (suitable for sideloading and testing, not a Play Store upload as-is) and a best-effort iOS Simulator app package (ad-hoc signed, not for physical devices). Signed store builds are not available yet.

## Architecture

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

One more target shares the server column: `CGO_ENABLED=0 go build -tags "wails,server" .` embeds `dist/` in a pure-Go Wails server-mode binary and mounts the same HTTP API and share routes through the Wails asset server.

The repository keeps a single root layout: `dist/` is the contract between every target. The static build, the standard server, and every Wails shell serve the same client from the same output. Wails adapts to that layout by embedding `dist/` instead of maintaining a separate app tree.

```text
├── src/                  TypeScript 7.1.2 + PixiJS 8.24 game client (Vite root)
│   ├── core/             Elements, reactions, realms, world/Trial simulation, save (+ legacy migration), i18n (en, zh)
│   └── client/           PixiJS renderers, procedural textures, FX, audio (MIDI BGM + procedural SFX), input, UI
├── tests/e2e/            Playwright: title, journey, mobile, Go-verified trial + leaderboard
├── public/               Self-hosted Noto Sans fonts, audioforge OGG cues, original MIDI theme (hackathon_game.mid), icons, manifest
├── dist/                 Built static site (generated by pnpm build; served or embedded)
├── internal/
│   ├── server/           HTTP API, share pages, SVG cards, static dist hosting
│   ├── gamecore/         Deterministic rules, reactions, daily seed, Trial verifier, testdata vectors
│   ├── store/            Leaderboard JSON store with atomic writes
│   ├── audioforge/       Synthesis toolkit, DSP, reverb and delay (cues and offline tooling)
│   └── app/              Native platform info and haptics for Wails shells
├── cmd/audioforge/       Regenerates the committed OGG cues (uses ffmpeg)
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

**Rendering has no FPS cap.** The simulation advances at a fixed 240 Hz and the renderer draws on every `requestAnimationFrame`, interpolating between simulation states, with the WebGL pass rendered in the same frame as the simulation and no second automatic ticker. On a 60 Hz panel that means 60 frames per second; on a 360 Hz panel it means 360, subject only to the display, the compositor, and the WebView's own vsync. Pending weave inputs are preserved across zero-step frames, so a press on a high-refresh display is never dropped. The quality governor lowers resolution and effects to protect frame time, never the frame rate. Desktop and mobile WebViews are bound by their panel refresh like any other app, and that is the only ceiling.

**Flow Trials are verified, not trusted.** A trial is 60 seconds of fixed 240 Hz simulation: 14,400 ticks driven by one input, soar held or released, recorded as 1,800 packed bytes. A submission carries the trial ID, a display name, and those bytes; `internal/gamecore` replays them on the server, computes the score itself, and ignores any score the client claims. Daily seeds come from the UTC date (FNV-1a over `mnemorinne-daily-YYYY-MM-DD`), so every client and the server agree on the same current; on the server, seeds derived for other trial IDs hash `mnemorinne-trial-<trialId>`. Golden vectors in `internal/gamecore/testdata/trial_vectors.json` pin the Go simulator, and the TypeScript mirror in `src/core/trial.ts` implements the same rules. POST bodies are capped at 32 KB and submissions are rate-limited per IP.

**Audio: original MIDI score plus procedural cues.** The in-game background music is the original Hackathon Game soundtrack: `public/hackathon_game.mid` is embedded as a data URI in `src/client/midi.ts` and played by `src/client/bgm.ts` with the same Tone.js `FMSynth` arrangement the first game used (`tone` 15.1.22 and `@tonejs/midi` 2.0.28, loaded on the first user gesture so autoplay rules are respected and the first load stays light). Sound effects are synthesized procedurally with Web Audio. The Go `internal/audioforge` pipeline and its 44 committed OGG files under `public/audio/` remain for cues and offline or experimental tooling: `cmd/audioforge` renders stereo 44.1 kHz buffers in pure Go and encodes them with ffmpeg (`go run ./cmd/audioforge`). Building or playing the game never needs ffmpeg; only regenerating cues does. The runtime score is not an adaptive stem-mixed OGG soundtrack.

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
pnpm test         # Vitest: client rules, save migration, TypeScript/Go golden-vector parity
pnpm test:e2e     # Playwright: title, journey, mobile, Go-verified daily trial + leaderboard
go vet ./...
go test ./...     # Trial vectors, store, server, audio tooling
```

The same checks run in CI (`.github/workflows/ci.yml`), alongside a Playwright browser job, server smoke tests for both server builds, and an Android debug APK job. The Playwright suite starts the real standard server via `go run .`, plays a full Flow Trial, and checks that the Go verifier accepts the run and the leaderboard + share page reflect it. Desktop builds are smoke-tested locally with `wails3 build`; the Android debug APK is built with `wails3 task android:build && wails3 task android:assemble:apk` (requires `ANDROID_HOME` plus `ANDROID_NDK_HOME`).

## Roadmap

| Phase | Theme | What it covers | Status |
|---|---|---|---|
| M0 | Foundation | Pure-Go standard server, leaderboard store, Wails v3.2 entries, static `dist/`, pnpm 12 / Vite 8 / TypeScript 7 client, CI, release workflow, docs | In repo |
| M1 | Feel lab | Flight feel, fixed 240 Hz simulation with interpolation, uncapped rendering, classic Hackathon Game interface, original MIDI BGM + procedural SFX, quality governor, accessibility baseline, Flow Trial rules, golden vectors | In repo |
| M2 | Playable alpha | Heartroot and all seven realms, seals and Realmhearts, Atlas & Songbook, Flow Trials end to end, Showcase Run, Photo Mode, English and 简体中文, share pages/cards, save migration from the Lost Realms keys, five hidden eggs | In repo; public launch push pending |
| M3 | Act I polish | Verdant Hollow and Emberfall depth pass, desktop builds attached to Releases, balance pass with external playtests | Playable now; polish pending |
| M4 | Act II polish | Tidewreck, Stormpeak, Frostvault, and Stonewake depth pass; Android/iOS builds | Playable now; native polish + signed mobile builds pending |
| M5 | Finale + 1.0 | Skyreach finale in repo; remaining work is signed installers, store releases, accessibility/localization sign-off | Finale playable; release signing pending |
| M6 | Live | Flow Trial seasons, community showcases, store rollouts, operations | Planned |

The roadmap is a plan, not a shipping announcement. The browser build is deployed from `main` to GitHub Pages at [richie-rich90454.github.io/mnemorinne](https://richie-rich90454.github.io/mnemorinne/); a custom domain can be pointed at it later. Every realm, mode, and easter egg described above is playable in the repository today; signed store releases, notarized macOS builds, and iOS signing are later milestones and are not available today. Deliverables and exit gates for each phase live in [docs/ROADMAP.md](docs/ROADMAP.md), and current verification status lives in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Contributing

Contributions are welcome, whether it is code, a translation, an accessibility review, a balance opinion from playtesting, or a sharper Flow Trial strategy.

- Start with [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding standards, and the pull request process.
- Good places to jump in: issues labelled `good first issue`, translation and localization review (English and 简体中文), accessibility testing, arcade balance feedback, Flow Trial verifier edge cases, and documentation.
- Contributors are credited in release notes.
- By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Please report security issues privately as described in [SECURITY.md](SECURITY.md), never in a public issue.

Release history lives in [CHANGELOG.md](CHANGELOG.md). The rename from Lost Realms: Wildsong is documented in [REBRANDING.md](REBRANDING.md), [RENAME_AUDIT.md](RENAME_AUDIT.md), and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## License

[Apache License 2.0](LICENSE). You can play it, host it, study it, fork it, and build on it.

Built with [Go](https://go.dev), [Wails](https://wails.io), [PixiJS](https://pixijs.com), [Vite](https://vite.dev), and [pnpm](https://pnpm.io).

## A small ask

If Mnemorinne: The World We Left Behind made you smile, consider giving the repository a star. Stars are how other players and contributors find a small open-source game, and they help the project reach the people who will help it grow into all seven realms. That is the whole ask: no popups, no nagging.

[Star the repository](https://github.com/richie-rich90454/mnemorinne) · [Report an issue](https://github.com/richie-rich90454/mnemorinne/issues) · [Play now](https://richie-rich90454.github.io/mnemorinne/)
