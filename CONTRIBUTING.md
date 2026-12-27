# Contributing to Mnemorinne: The World We Left Behind

Thanks for being here. Mnemorinne: The World We Left Behind (official title **Mnemorinne**) is an open-source living-world flight adventure built in the open, and it gets better with every player who reports a rough edge, every translator, every accessibility reviewer, and every developer who sends a focused pull request.

This guide covers setup, the commands you will use, the standards we hold code to, and how changes get merged.

By participating in this project you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security issue, follow [SECURITY.md](SECURITY.md) and never open a public issue for it.

The project was formerly published as Lost Realms: Wildsong. [REBRANDING.md](REBRANDING.md) covers the naming rules, [RENAME_AUDIT.md](RENAME_AUDIT.md) maps old identifiers to new ones, and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) tracks what is verified.

## What we are building

- A game client in TypeScript (strict), PixiJS v8 (WebGL), and Web Audio, with the original Hackathon Game MIDI soundtrack as background music and procedural sound effects. It is the same client on the web, on desktop, and on mobile.
- A pure-Go runtime: standard library HTTP server, leaderboard store, Flow Trial verifier, audioforge synthesis tooling, Wails v3.2 shells, and tooling. No Rust, no Tauri, no Fiber, no Node server.
- One static `dist/` output that every target serves or embeds. The root layout of the repo is intentional; keep it that way.
- The classic Hackathon Game visual identity: `#28465C` header and title bar, notice strips, full-bleed black canvas, dark translucent left controls and statistics panel with a 1px `#1C94E9` border, solid `#1C94E9` buttons, blue-bordered `#28465C` panels, and round blue touch buttons, all in pure Noto Sans.

## Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Go | 1.26 or newer | Server, verifier, store, shells, audioforge tooling |
| Node.js | 24 | Building and testing the client |
| pnpm | 12.31 | Package manager; the version is pinned in `packageManager` in `package.json` |
| Wails CLI | v3.2.0 | Desktop and mobile builds only: `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0` |
| Linux GTK/WebKit dev packages | `libgtk-4-dev`, `libwebkitgtk-6.0-dev` | Wails desktop builds on Linux only |
| ffmpeg | any recent | Regenerating OGG cues with the audioforge tooling only (never needed to build or play) |

## Getting set up

```bash
git clone https://github.com/richie-rich90454/mnemorinne.git
cd mnemorinne
pnpm install
pnpm dev
```

`pnpm dev` starts the Vite dev server for the client. To run the full local game with the Go server, build the client and start the server:

```bash
pnpm build      # tsc --noEmit + vite build -> dist/
pnpm start      # go run . -> http://localhost:6008
```

`pnpm app` (`wails3 dev`) runs the desktop app against the Vite dev server; `pnpm app:build` (`wails3 build`) produces the desktop build for your current OS.

## Useful commands

| Command | What it does |
|---|---|
| `pnpm dev` | Vite dev server for the client |
| `pnpm build` | Type-check and build `dist/` |
| `pnpm test` | Client test suite (Vitest), including save-migration and golden-vector parity tests |
| `pnpm test:e2e` | Playwright browser E2E, including a Go-verified daily Flow Trial |
| `pnpm start` | `go run .`: standard server at http://localhost:6008 (honours `PORT`) |
| `go build -o mnemorinne-server .` | Standard server binary; serves `DIST_DIR` (default `./dist`) and `/api/v1` |
| `CGO_ENABLED=0 go build -tags "wails,server" -o mnemorinne-wails-server .` | Wails server mode with embedded assets |
| `go vet ./...` | Go static checks |
| `go test ./...` | Go tests (Trial vectors, store, server, audioforge) |
| `gofmt -l .` | List Go files that need formatting |
| `pnpm app` / `pnpm app:build` | Run or build the Wails desktop app (`mnemorinne` binary) |
| `wails3 task android:run` / `android:package` | Android targets (needs Android SDK/NDK) |
| `wails3 task ios:run` / `ios:package` | iOS targets (needs macOS with Xcode) |
| `go run ./cmd/audioforge` | Regenerate committed audioforge OGG cues (needs ffmpeg) |

Server environment variables you may need while testing: `PORT` (default `6008`), `DIST_DIR` (default `./dist`), `LEADERBOARD_PATH` (default `./data/leaderboard.json`; empty keeps the leaderboard in memory), `ALLOWED_ORIGINS` (CORS allowlist; same-origin by default), and `REPO_URL` (link on share pages and cards; default `https://github.com/richie-rich90454/mnemorinne`). Wails server mode uses `WAILS_SERVER_HOST` and `WAILS_SERVER_PORT` instead of `PORT`.

## Repository map

```text
src/                  TypeScript game client (Vite root: index.html, rules.html, style.css, main.ts)
src/core/             Elements, reactions, realms, world simulation, Trial sim, save (+ legacy migration), i18n (en, zh)
src/client/           PixiJS renderers, procedural textures, FX, MIDI BGM (bgm.ts, midi.ts), procedural SFX, input, UI
tests/e2e/            Playwright smoke, mobile and Go-verified trial tests
public/               Noto Sans fonts, audioforge OGG cues, original MIDI theme (hackathon_game.mid), icons, manifest
internal/server/      HTTP API, share pages, SVG cards, static dist hosting
internal/gamecore/    Deterministic Trial rules, reactions, daily seed, verifier, testdata vectors
internal/store/       Leaderboard JSON store with atomic writes
internal/audioforge/  Synthesis toolkit, DSP, reverb and delay (cues and offline tooling)
internal/app/         Native platform info and haptics for Wails shells
cmd/audioforge/       CLI that regenerates OGG cues (uses ffmpeg)
main.go               Standard server entry (go build .)
app_wails.go          Wails desktop/mobile entry (wails tag)
app_wails_server.go   Wails server-mode entry (wails,server tag)
assets_wails.go       Embeds dist/ for Wails targets (wails tag)
build/                Wails config, platform Taskfiles, Dockerfiles, icons
Dockerfile            Standard server container image
Taskfile.yml          Wails task definitions
docs/                 Architecture, roadmap, media
```

`dist/` is generated. Never edit it by hand and do not commit it.

## Coding standards

These are the rules that keep the project coherent. Read them before your first pull request; reviewers will point to them.

### General

- Keep changes focused. One topic per pull request; put drive-by cleanups in their own PR.
- Do not add a runtime dependency without a reason stated in the PR. Prefer the platform, the standard library, or something already in the repo. Discuss new dependencies in an issue first when in doubt.
- No new services or runtimes: the stack is Go for everything outside the WebView and TypeScript inside it.
- Never commit secrets, analytics, trackers, or third-party runtime requests. The client must stay safe to self-host and play offline.
- Contracts to preserve: the save key `mnemorinne.save.v3` with its legacy Lost Realms aliases, the daily seed prefix `mnemorinne-daily-YYYY-MM-DD` (Go and TypeScript must agree) and the server fallback prefix `mnemorinne-trial-`, the product identifier `com.richardsblogs.mnemorinne`, and the public `/api/v1` routes. Change them only with migration code and tests.

### TypeScript client

- Strict TypeScript. No `any` escape hatches where a real type belongs; no `@ts-ignore` without a comment explaining why.
- Keep rendering, audio, input, simulation, and UI in their own modules. Simulation code must not import rendering or DOM APIs.
- Every player-facing string goes through `src/core/i18n.ts`, in both the `en` and `zh` maps. No hard-coded text in UI or HUD code. The official title **Mnemorinne** is kept as-is in every locale; the subtitle is localized (`The World We Left Behind` / `我们遗落的世界`).
- Inputs must work for keyboard, touch, and gamepad. If you add an action, cover all of them or explain why one does not apply.
- Accessibility is part of the feature: focus states, reduced-motion behavior, contrast, and text scaling are not optional polish.
- Audio goes through the existing Web Audio layer (`src/client/audio.ts`, `src/client/bgm.ts`); do not create ad-hoc `AudioContext` instances or schedule sounds off the audio clock.
- Save storage goes through `src/core/save.ts`. Never remove the legacy save key readers without a migration path; a corrupt new-key save must be preserved under `mnemorinne.save.recovery.<timestamp>` before recovery.

### Go

- Standard library first. Follow standard Go style: `gofmt`, `go vet`, small interfaces defined where they are used, errors wrapped with context (`fmt.Errorf("...: %w", err)`).
- The module path is `github.com/richie-rich90454/mnemorinne`.
- `internal/gamecore` is pure and deterministic: no I/O, no clock access, no global mutable state.
- `internal/store` owns leaderboard persistence behind its own API: writes go through `Submit`, are atomic (temp file, fsync, rename), and never expose partially written files.
- HTTP handlers (`internal/server`): cap request bodies, validate everything from the client, return JSON errors for `/api/*`, never redirect `/api/*` to HTML, and never leak stack traces or file paths. Share pages and SVG cards escape every interpolated value and keep values truncated and sanitized.
- Static file serving stays confined to the configured `dist` root, rejects `..`, backslashes, NUL, and colons, and never lists directories.
- Never panic on a request path. Return errors.
- Server code runs fine as an unprivileged process: no shelling out, no privileged filesystem access, no ambient network calls.

### Determinism (important)

Flow Trials are verified by re-simulating packed input bits in `internal/gamecore`. That only works if the TypeScript simulation (`src/core/trial.ts`) and the Go verifier agree exactly.

- A trial is 14,400 ticks at 240 Hz. The only input is one bit per tick (soar held or released), packed LSB-first into 1,800 bytes. Nothing in the simulation may read wall-clock time, use unseeded randomness, depend on locale, or iterate over unordered maps or object keys.
- Keep floating-point operation order identical on both sides. The trial rules avoid transcendental functions; do not introduce `sin`, `cos`, `pow`, or `Math.random()` into the trial path.
- Daily seeds are a parity contract: daily trials hash `mnemorinne-daily-YYYY-MM-DD` (UTC) in both Go and TypeScript. The server derives fallback seeds for other trial IDs from `mnemorinne-trial-<trialId>`. Change either prefix only in a coordinated change with refreshed parity tests.
- Golden vectors live in `internal/gamecore/testdata/trial_vectors.json` (seed, base64 inputs, expected score, collected, final y, reaction counts). If you change trial rules that affect scores, change the Go simulator, the golden vectors, and the TypeScript mirror together, and make sure the client tests check the TypeScript simulation against the same vectors. Regenerate vectors only with intent: `go test ./internal/gamecore -run TestTrialVectors -update-vectors`. Never hand-edit an expected value without understanding why it moved.
- Do not cap the frame rate. Rendering happens on every `requestAnimationFrame`, with the WebGL pass in the same frame as the simulation and no second auto ticker; the quality governor may adjust resolution and visual effects only.

### Audio

- The in-game background music is the original Hackathon Game MIDI theme. `public/hackathon_game.mid` is embedded as a data URI in `src/client/midi.ts` (generated from the MIDI file — keep both in sync) and played by `src/client/bgm.ts` with Tone.js FMSynth (`tone` 15.1.22, `@tonejs/midi` 2.0.28, both loaded on the first user gesture). Do not replace it with an adaptive OGG stem player.
- Sound effects are synthesized procedurally in `src/client/audio.ts` with Web Audio.
- `internal/audioforge` (`tracks*.go`, `voices.go`, `cues.go`) and `cmd/audioforge` remain as synthesis tooling and cue renderer. If you change them, run `go run ./cmd/audioforge` to regenerate the OGG files and manifest under `public/audio/` (ffmpeg required). Do not hand-edit generated audio files; commit the output and manifest together.

### Docs

- If you change a command, an API route, a build target, an environment variable, a simulation rule, a save key, or a seed prefix, update `docs/ARCHITECTURE.md` or the relevant doc in the same PR.
- README claims must stay true. No invented numbers, benchmarks, or feature promises.
- Naming rules live in [REBRANDING.md](REBRANDING.md). Use **Mnemorinne** / **Mnemorinne: The World We Left Behind** for the current product. Lost Realms: Wildsong belongs only in historical notes, the changelog, the rebrand and audit docs, and legacy identifiers that must stay for compatibility.

## Before you open a pull request

Run the checks that match your change, and say in the PR what you ran:

```bash
pnpm build        # type-check + production build (client changes)
pnpm test         # client tests (client changes)
gofmt -l .        # should print nothing (Go changes)
go vet ./...      # Go changes
go test ./...     # Go changes
```

For visible changes (HUD, realms, reactions, overlays, share pages, cards), include a screenshot or clip. For feel changes, say which browser or device you tested on and at what display refresh rate.

## Where to help

You do not need to write code to make a real difference here.

- **Playtesting and balance:** How does the flight feel with a keyboard, a gamepad, or a thumb on a phone? Does drag steering in Story and Showcase feel responsive? Are seal hints readable? Which realms or Flow Trial seeds feel unfair, and why?
- **Translations:** English and 简体中文 ship in the game (`src/core/i18n.ts`). The official title Mnemorinne stays the same in every locale; the subtitle is localized (`我们遗落的世界`). Review the 简体中文 strings for tone, terminology, and layout fit, or proofread the English copy. New locales are not set up yet; if you would like to add a language, open an issue first.
- **Accessibility:** Try the game with a screen reader on the menus, keyboard only, reduced motion, high contrast, zoomed text, and one-handed play. Report what breaks.
- **Flow Trial strategies and verifier edge cases:** Find inputs the simulation mishandles, suggest daily seed ideas, or check that share cards and leaderboards behave on edge-case scores. Report actual security problems privately per [SECURITY.md](SECURITY.md).
- **Save migration:** Try loading an old Lost Realms save, a corrupt new-key save, and both at once; tell us if anything is lost or duplicated.
- **Showcase and Photo Mode:** Ideas for the guided tour, shots worth framing, or clips that show the game at its best.
- **Art and audio ideas:** Share compositions, sound direction, or visual references in a feature request.
- **Documentation:** Fix unclear setup steps, write tutorials, improve error messages, or help triage issues.
- **Code:** Look for issues labelled `good first issue`. If one is unclaimed, comment that you are picking it up so nobody duplicates the work.

## Issues

Use the issue templates. For bug reports, include the target (browser, static build, standard server, Wails server, desktop, mobile), your OS and browser or device, your display refresh rate, the quality setting and FPS from the FPS overlay if available, and exact reproduction steps. A clip or screenshot is worth a lot. If the bug involves saves, mention whether the old Lost Realms save was present.

- Search existing issues before filing a new one.
- Keep one problem per issue.
- Feature requests: describe the problem first, then the idea. Ideas that fit the world, the accessibility goals, or the engineering constraints are the easiest to green-light.
- Security vulnerabilities go through [SECURITY.md](SECURITY.md), never the public tracker.

## Pull requests

1. Fork the repo and create a topic branch from `main`.
2. Make the change and run the checks above.
3. Fill in the pull request template, including the testing you did and screenshots for visible changes.
4. Link the issue it closes (`Closes #123`).

Reviews are best-effort by volunteers. Small, focused PRs with clear descriptions get merged fastest. You do not need a DCO sign-off or a contributor license agreement. By opening a pull request you agree that your contribution is licensed under the [Apache License 2.0](LICENSE), like the rest of the repository.

### Commit messages

There is no strict commit format and no enforced lint on messages. Short imperative subjects are appreciated, and a `client:`, `server:`, `gamecore:`, `store:`, `audio:`, or `docs:` prefix helps when scanning history. For example:

```text
gamecore: keep Galeweave one-directional in Trial checks
client: keep the HUD legible at 1.5x touch targets
```

Pull requests are squash-merged, so the PR title becomes the commit subject.

## Credits

Contributors are credited in release notes. If you would like to be listed differently, tell us when your contribution is merged.
