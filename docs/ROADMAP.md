# Roadmap

Mnemorinne: The World We Left Behind is being rebuilt in phases from a single-realm hackathon prototype into a seven-realm, multi-target open-source game. This page lists what each phase delivers, how we will know it is done, and where the project actually stands. Formerly published as Lost Realms: Wildsong; see [REBRANDING.md](../REBRANDING.md) for the rename.

## Current status

- **In the repository (M0-M2):** standard pure-Go server (`dist/` + `/api/v1` + share pages/cards), atomic leaderboard store, Wails v3.2 entries for Wails server mode, desktop, and mobile, static `dist/` deployment to GitHub Pages, pnpm 12.31 / Vite 8.4 / TypeScript 7.1 / PixiJS 8.24 client toolchain with `tone` 15.1.22 and `@tonejs/midi` 2.0.28 for the MIDI soundtrack, CI (web, e2e, Go, server smoke tests, Android debug build) + release workflow (web, server matrix, desktop matrix, Android, iOS simulator, GHCR images, SHA256SUMS) + Pages deploy workflow, Dockerfiles, and docs.
- **Playable now:** all seven realms plus Heartroot with a Next Realm stop prompt after each restoration, 11 Weaves + 4 Blooms + Chords, selectable Classic (four target-score levels ending at 10,000 Flow), Reaction Rush (reaction-combination goals) and Endless modes with saved levels and bests, Atlas & Songbook, Flow Trials with Go-verified submissions and leaderboard, Showcase Run, Photo Mode, the original Hackathon Game MIDI theme as in-game background music with procedural Web Audio sound effects, the classic Hackathon Game interface in pure Noto Sans, English + 简体中文, accessibility controls, local saves with legacy Lost Realms migration, five hidden eggs, and 240 Hz deterministic simulation with uncapped rendering.
- **Verified before the rebrand (baseline, pre-rename):** Vitest suite (including Go golden-vector parity), Go tests (gamecore, store, server, audioforge), Playwright E2E (including a server-verified daily trial), `go build .`, Wails desktop build + launch smoke, Wails server-mode build + smoke, and an Android debug APK build (x86_64 emulator, minSdk 24). Final post-rebrand verification is recorded in [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md) and [RENAME_AUDIT.md](../RENAME_AUDIT.md). macOS/Linux desktop and iOS builds are produced by CI and have not been run on the Windows development machine.
- **Remaining for 1.0:** external playtests and balance/accessibility sign-off, signed Windows/macOS installers (notarized on macOS), Play Store/App Store signing and release, owned hosting for online leaderboards, and a public launch push.
- **Not available today:** signed installers, notarized macOS builds, store releases, a hosted public online API, or real player/star counts. Container images are published to GHCR by the release workflow on tags only. No dates are promised.

The static build is served by GitHub Pages at [richie-rich90454.github.io/mnemorinne](https://richie-rich90454.github.io/mnemorinne/) via `.github/workflows/deploy.yml`; a custom domain can be pointed at it later. The online API runs wherever the Go server binary (`mnemorinne-server` or `mnemorinne-wails-server`) is deployed (`PORT`, `LEADERBOARD_PATH`, `ALLOWED_ORIGINS`).

## Milestones

| Phase | Theme | Status |
|---|---|---|
| M0 | Foundation | In repo |
| M1 | Feel lab | In repo |
| M2 | Playable alpha | In repo; public launch push pending |
| M3 | Act I polish | Playable; playtest depth pass pending |
| M4 | Act II | All four realms playable; native polish + signed mobile pending |
| M5 | Finale + 1.0 | Finale playable; signed release + sign-off pending |
| M6 | Live | Planned |

### M0 - Foundation

**Deliverables:** standard pure-Go HTTP server (`dist/` + `/api/v1` + `/health`, share page, SVG card), JSON leaderboard store with atomic writes, Wails v3.2 server mode with embedded assets, Wails desktop and mobile entries, static `dist/` deployment to GitHub Pages, pnpm/Vite/TypeScript client toolchain, CI and release workflows (including Android debug build, Android/iOS release packaging, and GHCR images), Dockerfiles, and the community and architecture docs.

**Exit gate:** from a clean clone, `pnpm install`, `pnpm build`, `pnpm test`, `go vet ./...`, `go test ./...`, `go build -o mnemorinne-server .`, and `CGO_ENABLED=0 go build -tags "wails,server" .` all succeed; the static build deploys to Pages and plays; both server binaries answer `/health` and serve the game; CI is green on `main`.

### M1 - Feel lab

**Deliverables:** tuned flight model (Story/Showcase drag steering, soar, dive, weave, speed steering; Flow Trials single-bit hold), fixed 240 Hz simulation with render interpolation and a single-frame WebGL pass (no second auto ticker), uncapped rendering verified on 60 Hz through 360 Hz displays, quality governor that adjusts resolution and effects only, the classic Hackathon Game interface in pure Noto Sans, the original Hackathon Game MIDI soundtrack as in-game music with procedural Web Audio effects, audioforge synthesis tooling and committed cues, accessibility baseline (reduced motion, contrast, legibility, keyboard-only operation), and the Flow Trial specification with shared golden vectors.

**Exit gate:** flight feel reviewed on at least 60 Hz, 120 Hz, and 240 Hz or faster displays; no mode or setting imposes a frame-rate cap; the TypeScript mirror and Go verifier agree on every golden vector and on the daily seed derivation; the MIDI score starts on first gesture and follows the music setting; settings can be driven entirely from the keyboard.

### M2 - Vertical slice / Public Alpha

**Deliverables:** Heartroot hub and Verdant Hollow playable end to end; mote collection, aura carrying, seals, and the Realmheart loop; the first Weaves, Blooms, and Chords; Atlas & Songbook recording discoveries; Flow Trials end to end (Daily Current and Free Run, submission, server verification, leaderboard, replay, share page and SVG card); Showcase Run and Photo Mode; English and 简体中文; local saves with migration from the legacy Lost Realms keys.

**Exit gate:** a new player can complete the slice with no outside instructions; every reaction in the slice is discoverable and recorded; forged or edited Flow Trial submissions cannot reach the leaderboard; verified scores appear on the leaderboard and produce working share links and cards; a legacy Lost Realms save migrates without data loss and leaves the legacy value untouched; the alpha runs in desktop and mobile browsers.

### M3 - Realms 1-2

**Deliverables:** Verdant Hollow and Emberfall content-complete with their full reaction sets and world reactions; desktop builds for Windows, macOS, and Linux published to GitHub Releases; container images for both server modes; a balance pass informed by playtest feedback.

**Exit gate:** both realms are completable start to finish; every reaction in the pair is discoverable; desktop artifacts from the release workflow install and run without a development toolchain; leaderboards remain stable under a playtest surge.

### M4 - Act II

**Deliverables:** Tidewreck (Aqua), Stormpeak (Voltis), Frostvault (Glacia), and Stonewake (Terra) with their reaction families, realm arcs, and audio cues; Android and iOS builds through Wails v3.2 (Android arm64 APK/AAB and an iOS Simulator package from CI; device-installable iOS builds need signing); touch and gamepad parity; accessibility and localization coverage across all Act II text.

**Exit gate:** each Act II realm has a complete restore arc; the full reaction matrix for Act II is complete and discoverable; touch and gamepad cover every action available on keyboard; performance targets hold on mid-range phones; Android and iOS packages are produced from CI or documented local toolchains.

### M5 - Finale + 1.0

**Deliverables:** Skyreach (Aero) finale; the complete set of 15+ reactions (11 Weaves, 4 Blooms, and Chords); complete Atlas & Songbook; accessibility audit and localization proofing for English and 简体中文; signed Windows and macOS installers (notarized on macOS) and signed Linux packages where applicable; mobile store submissions once signing credentials and store accounts are in place; the 1.0 release.

**Exit gate:** the campaign is completable from the first Spark to the finale; every reaction is discoverable; release artifacts are signed where the platform expects it; no open severity-1 or severity-2 security findings; save compatibility from the public alpha is documented.

### M6 - Live

**Deliverables:** seasonal Flow Trial programming on top of the daily seed, community showcases, store rollouts as they are approved, leaderboard moderation tooling, and operational monitoring for the hosted server.

**Exit gate:** a published release cadence, a documented moderation process, and monitored availability and error budget for the hosted endpoints.

## How this roadmap changes

Milestones are adjusted in public pull requests. Material scope changes are noted in [CHANGELOG.md](../CHANGELOG.md) and linked from the relevant issue. If you want to help move a milestone, check the issues labelled `roadmap` and `good first issue`.
