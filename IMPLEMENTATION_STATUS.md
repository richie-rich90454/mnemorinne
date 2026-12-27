# Implementation Status: Mnemorinne Rebrand

Status snapshot for the rename from Lost Realms: Wildsong to **Mnemorinne: The World We Left Behind**. This file separates what is verified in the repository from what still needs a final run, and from what needs an account, credential, or hardware outside the repository. Rules live in [REBRANDING.md](REBRANDING.md); the identifier inventory and residual-string list live in [RENAME_AUDIT.md](RENAME_AUDIT.md).

Snapshot date: 2026-12-27 (final local verification plus CI and Pages runs on `main` at `448bb2e`). Legend: **Verified** = confirmed by static inspection or a recorded local/CI test or build run; **Pending** = implemented but needs a tag, manual action, or external setup; **Externally blocked** = requires GitHub settings, accounts, credentials, DNS, or physical hardware.

## Completion checklist

### 1. Identity and documentation

| Item | Status | Evidence / command |
|---|---|---|
| Official title, subtitle, tagline, and repository/Pages URLs documented everywhere | Verified | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `REBRANDING.md`, `RENAME_AUDIT.md`, `IMPLEMENTATION_STATUS.md` |
| README hero/gameplay images (`docs/media/hero.png`, `docs/media/gameplay.png`) and `.github/social-preview.png` recaptured from the current build | Verified | PNGs committed: hero/gameplay 1440×900, social preview 1280×640; images show the classic Hackathon Game interface in pure Noto Sans |
| README badges: CI, Deploy, Release, license, Go 1.26+, Wails v3.2, pnpm 12, PRs welcome on the new repo | Verified | `README.md` badge block |
| "Formerly Lost Realms: Wildsong" note appears only where justified (README, contributing, security, changelog, rebrand/audit docs, issue templates) | Verified | see residual list in `RENAME_AUDIT.md` |
| Issue chooser links (Pages, Discussions, Security Advisories) updated | Verified | `.github/ISSUE_TEMPLATE/config.yml` |
| Bug report template updated (new product name, new advisory links, Pages target, saves field) | Verified | `.github/ISSUE_TEMPLATE/bug_report.yml` |
| Feature request template and PR template updated | Verified | `.github/ISSUE_TEMPLATE/feature_request.yml`, `.github/pull_request_template.md` |
| Code of Conduct reviewed (no brand strings; unchanged) | Verified | `CODE_OF_CONDUCT.md` |
| New docs created: `REBRANDING.md`, `RENAME_AUDIT.md`, `IMPLEMENTATION_STATUS.md` | Verified | repository root |
| Old-name scan of docs/community files shows only justified historical/compatibility mentions | Verified | `git grep -n -E "Lost Realms\|Wildsong\|lost-realms\|lostrealms\|lost_realms" -- '*.md' '.github/**'` |

### 2. Technical identifiers and code (applied by the primary agent)

| Item | Status | Evidence / command |
|---|---|---|
| Go module `github.com/richie-rich90454/mnemorinne` | Verified at freeze | `go.mod`; no remaining `github.com/richie-rich90454/lost-realms` imports in `*.go`/`*.ts` |
| npm package name `mnemorinne`, description updated | Verified at freeze | `package.json` |
| Wails product name `Mnemorinne`, product identifier `com.richardsblogs.mnemorinne`, updated description | Verified at freeze | `build/config.yml`, `build/windows/**`, `build/linux/**`, `build/android/**`, `build/ios/**` |
| Default `REPO_URL`, server logs, share page/card brand, card defaults (`mnemorinne` / `Heartroot`) | Verified at freeze | `main.go`, `internal/server/server.go`, `internal/server/share.go` |
| Binary and artifact names (`mnemorinne`, `mnemorinne-server`, `mnemorinne-wails-server`, `mnemorinne-*` release assets) | Verified at freeze | `Taskfile.yml`, `build/**`, `.github/workflows/ci.yml`, `.github/workflows/release.yml` |
| UI strings, title screen, HTML/rules pages, manifest, sitemap, robots, service worker prefix | Verified at freeze | `src/core/i18n.ts`, `src/index.html`, `src/rules.html`, `public/site.webmanifest`, `public/sitemap.xml`, `public/robots.txt`, `public/sw.js` |
| Classic Hackathon Game UI: `#28465C` header/title bar, notice strips, black canvas, dark translucent left controls/statistics panel with 1px `#1C94E9` border, solid `#1C94E9` buttons, blue-bordered `#28465C` panels, round blue touch buttons | Verified at freeze | `src/style.css`, `src/index.html` |
| Pure Noto Sans on every screen; EB Garamond font files and references removed | Verified at freeze | no `EB Garamond`/`Garamond` references in `*.css`/`*.html`; font files deleted from `public/` and `src/assets/fonts/` |
| Original Hackathon Game MIDI BGM restored (`public/hackathon_game.mid` data URI in `src/client/midi.ts`, `src/client/bgm.ts` with Tone.js FMSynth, `tone` 15.1.22, `@tonejs/midi` 2.0.28, first-gesture load) | Verified at freeze | `package.json`, `src/client/midi.ts`, `src/client/bgm.ts`, `src/client/audio.ts` |
| Procedural Web Audio SFX retained; `internal/audioforge` + 44 committed OGG files kept for cues/tooling; runtime score no longer described as adaptive OGG | Verified at freeze | `src/client/audio.ts`, `public/audio/` (44 `.ogg` files + `manifest.json`), `internal/audioforge`, `cmd/audioforge` |
| Controls: Story/Showcase/Arcade drag/hold direct steering + keyboard/gamepad verbs; Flow Trials single-bit hold; 54 px magnet radius; pending weave preserved across zero-step frames; single-rAF WebGL pass, no second auto ticker; uncapped FPS; latest position saved on unload/return to title | Verified (code + unit/E2E); physical feel needs device runs | `src/client/input.ts`, `src/client/app.ts`, `src/core/world.ts` (`COLLECT_RADIUS = 54`), renderer files |
| Game modes and round progression: Story restoration stops the flight with a Next Realm / Stay / Title summary; Classic has four target-score levels (1,000 → 3,000 → 5,000 → 10,000 Flow); Reaction Rush has three reaction-combination levels (Steamburst + Wildfire; Frostburn + Voltflow + Stoneguard; any Bloom); Endless loops a fully restored arena with no finish; levels/bests persist | Verified | `src/client/app.ts`, `src/core/world.ts` (`arcade` arena), `src/core/save.ts` (`arcade` block), `src/index.html`, `src/core/i18n.ts` (EN + ZH), `src/rules.html`, `tests/e2e/modes.spec.ts` |
| Layout + mobile + HUD meters + MIDI reliability: old-UI solid palette with zero CSS gradients; two-column desktop title panel and single-column mobile sheet fitting 360×640 / 390×844 without scroll; compact mobile header; collapsed Flow/Speed HUD strip expanding to Controls + Statistics with Speed fill meter, Max, Flow, Motes, Reactions, Time, Seals, Aura; MIDI score preloads, starts synchronously on first tap/click/key, retries on every gesture, schedules all 1,389 notes with 3/4 transport | Verified | `src/style.css`, `src/index.html`, `src/rules.html`, `src/core/i18n.ts`, `src/core/world.ts`, `src/client/ui.ts`, `src/client/app.ts`, `src/client/audio.ts`, `src/client/bgm.ts`, `internal/server/share.go` (gradient-free card), `public/favicon.svg` (gradient-free stroke), `tests/e2e/audio-layout.spec.ts` |
| Save key `mnemorinne.save.v3`, legacy read-only aliases (`lostrealms.save.v3/.v2/.v1`), recovery key `mnemorinne.save.recovery.<timestamp>`, idempotent migration; schema v3 backward compatible with additive `arcade` block | Verified | `src/core/save.ts`, `src/core/save.test.ts`; 5 migration tests + arcade sanitize/reset tests pass |
| Daily seed `mnemorinne-daily-YYYY-MM-DD` (Go + TypeScript parity), fallback trial seed `mnemorinne-trial-<id>` (server) | Verified | `internal/gamecore/gamecore.go`, `src/core/trial.ts`, `internal/server/server.go`, `src/core/trial.test.ts`, Go golden vectors |
| Old names absent from source/config/tests/build/workflows except intentional compatibility strings | Verified | `rg` result recorded in `RENAME_AUDIT.md`; only legacy save keys/tests, original `hackathon_game.mid` references, and comments naming the original Hackathon Game theme remain among non-doc files |
| Screenshots and social preview refreshed | Verified | `docs/media/hero.png`, `docs/media/gameplay.png`, `.github/social-preview.png` recaptured from the current build |

### 3. Build, test, and release verification

| Item | Status | Command / where to record |
|---|---|---|
| Type-check + production build | Verified | `pnpm build` — passed |
| Vitest (rules, save migration, daily seed parity, golden-vector parity) | Verified | `pnpm test` — 61/61 passed |
| Playwright E2E | Verified | `pnpm test:e2e` — 19/19 passed |
| Go format, vet, tests | Verified | `gofmt -l .` clean, `go vet ./...` passed, `go test ./...` all `ok` |
| Standard server build + smoke | Verified | `bin/mnemorinne-server.exe`; `/health`, `/`, `/rules.html`, `/api/v1/daily` all 200 |
| Wails server-mode build + smoke | Verified | `bin/mnemorinne-wails-server.exe`; `/health`, `/`, `/rules.html`, `/api/v1/daily` all 200 |
| Wails desktop build + launch smoke | Verified | `wails3 build` passed; `bin/mnemorinne.exe` launched and stayed alive |
| Android debug APK build | Verified | `wails3 task android:build` + `android:assemble:apk` passed; `bin/mnemorinne.apk` produced |
| CI green on `main` (web, e2e, go, server, android) | Verified | [CI run 52065499245](https://github.com/richie-rich90454/mnemorinne/actions/runs/52065499245) on `448bb2e`: all 5 jobs passed (web 14s, go 15s, android 2m2s, server 28s, Playwright 3m54s) |
| Pages deploy serving the new build | Verified | [Deploy run 52065499239](https://github.com/richie-rich90454/mnemorinne/actions/runs/52065499239) passed; live `https://richie-rich90454.github.io/mnemorinne/` returns 200 with classic UI + Classic/Reaction Rush/Endless buttons, `rules.html` modes copy, and `sw.js` cache prefix `mnemorinne-` |
| Release run with new asset names, GHCR images, `SHA256SUMS.txt` | Pending tag / manual dispatch | `.github/workflows/release.yml` |
| Pre-rebrand baseline (historical, not valid for the new commit) | Verified earlier (local, before rename) | Go tests, Vitest, Playwright E2E, `go build .`, Wails desktop/server smoke, Android debug APK build |

## Verification results (final local run, 2026-12-27)

Local commands were run against the final working tree at `448bb2e`; CI and Pages results are from the push of that commit.

| Check | Command | Result / counts | Notes |
|---|---|---|---|
| Dependency install | `pnpm install --frozen-lockfile` | Passed | pnpm 12.31.0, lockfile up to date |
| Web build | `pnpm build` | Passed | `tsc --noEmit` + Vite 8.4.6 production build (`dist/`) |
| Vitest | `pnpm test` | 5 files passed, 61 tests passed, 0 failed | Includes save migration/migration alias tests, arcade save sanitize/reset, daily-seed parity, Go golden-vector parity, world arcade arena + HUD counters |
| Playwright | `pnpm test:e2e` | 22 passed, 0 failed, 0 skipped (1.7 min local; 3m54s CI) | 11 spec files incl. `audio-layout.spec.ts`: MIDI starts on first gesture with all 1,389 notes + 3/4 transport, mobile 390×844 and 360×640 title fit, 44 px tap targets, compact Flow/Speed strip + expanded Speed/Motes/Reactions/Time meters, touch audio unlock |
| Go checks | `gofmt -l .`, `go vet ./...`, `go test ./...` | Clean / passed | `audioforge`, `gamecore`, `server`, `store` all `ok`; `build/ios/scripts/deps/install_deps.go` trailing newline fixed |
| Actionlint | `actionlint` | Passed | `.github/workflows/*.yml` clean |
| Standard server | `CGO_ENABLED=0 go build -trimpath -o bin/mnemorinne-server .` + smoke | Passed | `/health` 200 `{"status":"ok"}`, `/` 200, `/rules.html` 200, `/api/v1/daily` 200 |
| Wails server mode | `CGO_ENABLED=0 go build -tags "wails,server,production" -trimpath -o bin/mnemorinne-wails-server .` + smoke | Passed | `/health`, `/`, `/rules.html`, `/api/v1/daily` all 200 |
| Wails desktop | `wails3 build` (v3.2.0) + launch smoke | Passed | Windows x64 binary `bin/mnemorinne.exe` built; process stayed alive during launch smoke |
| Android debug APK | `wails3 task android:build && wails3 task android:assemble:apk` | Passed | `bin/mnemorinne.apk` (~41 MB, host-architecture x86_64 emulator debug build) |
| CI run | GitHub Actions `ci.yml` on `448bb2e` | Passed — [run 52065499245](https://github.com/richie-rich90454/mnemorinne/actions/runs/52065499245) | All 5 jobs green (web, go, android, server, Playwright) |
| Pages deploy | GitHub Actions `deploy.yml`; live `https://richie-rich90454.github.io/mnemorinne/` | Passed — [run 52065499239](https://github.com/richie-rich90454/mnemorinne/actions/runs/52065499239) | Live 200: title, mode buttons, rules page modes copy, `sw.js` cache prefix `mnemorinne-` verified |
| Residual scan | `rg -n --hidden ... "Lost Realms\|Wildsong\|lost-realms\|lostrealms\|lost_realms\|HackathonGame\|EB Garamond"` + `git grep` | Reviewed | Non-doc hits are limited to legacy save keys/tests, the preserved `hackathon_game.mid` theme and comments naming the original Hackathon Game; docs hits are historical/rebrand/audit references |
| Release dry run (optional before a real tag) | `release.yml` via manual dispatch | Not run | Needs a tag/manual dispatch; verify new asset names, release body, GHCR names, `SHA256SUMS.txt` |

## External actions

Actions outside the repository; completed items are marked Done, and remaining items are not claimed as done.

| Action | Status | Owner | What "done" looks like |
|---|---|---|---|
| Rename GitHub repository `lost-realms` → `mnemorinne` (description, website, topics, local remotes) | Done | Primary | `https://github.com/richie-rich90454/mnemorinne` resolves with Description + homepage + 17 topics; local `origin` updated; old URLs redirect |
| Enable Discussions so the issue chooser link resolves | Done | Primary | `hasDiscussionsEnabled: true` |
| Enable/confirm Pages source = GitHub Actions and verify `https://richie-rich90454.github.io/mnemorinne/` | Done | Primary | Pages source = workflow; `deploy.yml` passed; live URL returns 200 serving the Mnemorinne build with mode buttons |
| Upload social preview image (Settings → General → Social preview from `.github/social-preview.png`, 1280x640) | Externally blocked (manual, no API) | Maintainer | Refreshed PNG committed; preview appears on GitHub link shares after manual upload |
| Signed Windows installer and signed/notarized macOS build | Externally blocked | Maintainer | Artifacts signed with release certificates; Gatekeeper passes |
| Android release signing + Play Store listing; iOS device signing + App Store/TestFlight | Externally blocked | Maintainer | Signed AAB/APK and iOS archive uploaded with store accounts; current CI output is debug-keystore APK/AAB and an unsigned Simulator package |
| Custom domain DNS + Pages custom-domain setting | Externally blocked | Maintainer | Domain resolves and serves the game over HTTPS |
| Production hosting for the online API (`mnemorinne-server` / `mnemorinne-wails-server` or GHCR images) with TLS and persistent leaderboard storage | Externally blocked | Maintainer | Public API URL with `/health` and leaderboard persistence |
| Physical-device checks: high-refresh displays (120/144/240/360 Hz), gamepads, Android/iOS devices, audio listening test of MIDI BGM and SFX on speakers/headphones | Externally blocked | Maintainer / testers | Notes recorded in the release checklist |
| Screenshot recapture (`docs/media/hero.png`, `docs/media/gameplay.png`) and `.github/social-preview.png` refresh with the new UI | Done | Primary | Committed PNGs visibly show the classic Mnemorinne interface (hero/gameplay 1440×900, social preview 1280×640) |
| Trademark clearance for "Mnemorinne" | Externally blocked | Maintainer | Legal review; not claimed by this rebrand |
