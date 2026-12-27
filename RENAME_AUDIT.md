# Rename Audit: Lost Realms: Wildsong to Mnemorinne: The World We Left Behind

Audit date: 2026-12-27 (documentation freeze for the rebrand commit). This file records what changed, what deliberately did not change, and what was verified versus what still needs a final run or an external action. Narrative rules and rationale live in [REBRANDING.md](REBRANDING.md); the completion checklist lives in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

> **Do not treat the old name as eliminated.** Several old strings remain on purpose: legacy save keys, the original soundtrack filename, historical changelog entries, "formerly" notes, tests that prove legacy saves still load, and generated/build artifacts. They are listed with justifications in [Remaining old references](#remaining-old-references-and-justifications). Final test counts and CI results are filled in by the primary agent in [Verification results](#verification-results-primary-agent-to-update-with-final-counts).

## Method

- Static scan of tracked and untracked source, config, tests, build files, workflows, and docs for: `Lost Realms`, `Wildsong`, `lost-realms`, `lostrealms`, `lost_realms`, the old automation handle, `HackathonGame`, `Hackathon Game`, `EB Garamond`.
- Identifier checks: `go.mod`, `package.json`, `build/config.yml`, `build/**`, `Dockerfile`, `build/docker/Dockerfile.server`, `Taskfile.yml`, `.github/workflows/*.yml`, `internal/server`, `internal/gamecore`, `src/core`, `src/client`, `tests/e2e`.
- Documentation pass: all files owned by the documentation task (`README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `docs/**`, `.github/ISSUE_TEMPLATE/**`, `.github/pull_request_template.md`, and the three new root docs).
- Commands used (run from the repository root; exclude generated output and dependencies):

```bash
git grep -n -E "Lost Realms|Wildsong|lost-realms|lostrealms|lost_realms|HackathonGame"
git grep -c -E "Lost Realms|Wildsong|lost-realms|lostrealms|lost_realms"
rg -n --hidden -g '!node_modules' -g '!dist' -g '!bin' -g '!.git' "EB Garamond|Lost Realms|Wildsong|lost-realms|lostrealms"
```

Rename of the GitHub repository itself, Pages settings, social preview upload, and store/signing accounts are external actions and are tracked separately below.

## Inventory by category

Status legend: **Done** = updated in the rebrand working tree and confirmed by static inspection at freeze; **Intentional** = old name kept on purpose; **Pending** = belongs to the primary agent or an external actor.

| Category | Files / areas | What changed | Status at freeze |
|---|---|---|---|
| Source: client UI & strings | `src/index.html`, `src/rules.html`, `src/style.css`, `src/core/i18n.ts`, `src/client/ui.ts`, `src/main.ts` | Titles, metadata, menu and rules copy, brand bar, share links, official title and localized subtitle; classic Hackathon Game interface in pure Noto Sans; `#28465C` / `#1C94E9` palette; old serif styles removed | Done |
| Source: audio | `src/client/bgm.ts` (new), `src/client/midi.ts` (new, embeds `public/hackathon_game.mid` as data URI), `src/client/audio.ts` | Original MIDI theme restored as background music via Tone.js FMSynth (`tone` 15.1.22, `@tonejs/midi` 2.0.28, loaded on first gesture); procedural Web Audio SFX retained; audioforge manifest/cues no longer drive the score | Done |
| Source: saves & migration | `src/core/save.ts` | New key `mnemorinne.save.v3`; legacy keys `lostrealms.save.v3`, `.v2`, `.v1` kept read-only; sanitize + migrate on first load; recovery key `mnemorinne.save.recovery.<timestamp>`; idempotent | Done (**Intentional** legacy constants) |
| Source: Flow Trial seeds | `src/core/trial.ts` | Daily seed input `mnemorinne-daily-YYYY-MM-DD` (matches Go); local derivation for the daily trial only | Done |
| Source: controls & feel | `src/client/input.ts`, `src/client/app.ts`, `src/core/world.ts`, renderers | Drag/hold direct steering for Story/Showcase/Arcade; keyboard/gamepad verbs; Flow Trial single-bit hold; single-rAF WebGL pass; 54 px pickup magnet radius; pending weave carried across zero-step frames; camera snaps on teleports/wraps | Done |
| Source: modes & progression | `src/client/app.ts`, `src/core/world.ts`, `src/core/save.ts`, `src/index.html`, `src/core/i18n.ts`, `src/rules.html` | Story restoration stop summary with Next Realm / Stay / Title; Classic 4 target-score levels (1,000 → 3,000 → 5,000 → 10,000); Reaction Rush 3 reaction-goal levels; Endless looping fully restored arena; arcade levels/bests saved; EN + ZH copy; rules page updated | Done |
| Source: layout, mobile, HUD meters, MIDI reliability | `src/style.css`, `src/index.html`, `src/rules.html`, `src/core/i18n.ts`, `src/core/world.ts`, `src/client/ui.ts`, `src/client/app.ts`, `src/client/audio.ts`, `src/client/bgm.ts`, `internal/server/share.go`, `public/favicon.svg` | Old-UI solid palette with zero CSS linear gradients/SVG gradient fills in UI; two-column desktop title, single-column mobile sheet fitting 360×640 and 390×844; compact mobile header; collapsed Flow/Speed strip expanding to Controls + Statistics with Speed fill meter, Max, Flow, Motes, Reactions, Time, Seals, Aura; MIDI preloads and starts synchronously on first gesture with retry and immediate note scheduling | Done |
| Config & packaging | `go.mod`, `package.json`, `build/config.yml`, `build/windows/**`, `build/darwin/**`, `build/linux/**`, `build/android/**`, `build/ios/**`, `Taskfile.yml`, `build/Taskfile.yml`, `Taskfile` platform files | Module `github.com/richie-rich90454/mnemorinne`; npm name `mnemorinne`; product `Mnemorinne`, identifier `com.richardsblogs.mnemorinne`; Windows MSIX/NSIS metadata, Linux desktop/nFPM names, Android `applicationId`/`app_name`, iOS bundle/display name, binary and app names | Done |
| Config: Go entries & server | `main.go`, `app_wails.go`, `app_wails_server.go`, `assets_wails.go`, `internal/server/*.go`, `internal/gamecore/*.go`, `cmd/audioforge/**`, `internal/audioforge/**` | Default `REPO_URL`, log/error strings, share page/card titles and copy, default card values (`Wanderer`, `mnemorinne`, `Heartroot`), daily seed prefix, fallback trial seed prefix, CLI comments/messages | Done (**Intentional** `hackathon_game.mid` / `legacy` track names) |
| Docs | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` (reviewed, no brand strings), `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `REBRANDING.md`, `RENAME_AUDIT.md`, `IMPLEMENTATION_STATUS.md` | New name, links, badges, binary/artifact names, save migration, controls, audio, UI, CI/release jobs, roadmap status; "formerly" notes and legacy strings explained | Done |
| Tests | `src/core/save.test.ts`, `src/core/trial.test.ts`, `src/core/i18n.test.ts`, `tests/e2e/**`, Go `*_test.go` | New save key and legacy migration tests; daily seed parity test updated to `mnemorinne-daily-`; E2E helpers use `mnemorinne.save.v3` and the renamed automation handle; title/share assertions target the new name | Done at freeze; final run pending |
| Build & containers | `Dockerfile`, `build/docker/Dockerfile.server`, `build/docker/Dockerfile.cross`, `.dockerignore` | Image build arguments/paths/labels aligned to `mnemorinne` binaries (`mnemorinne-server`, `mnemorinne-wails-server`) | Done |
| GitHub: workflows | `.github/workflows/ci.yml`, `release.yml`, `deploy.yml` | Binary/artifact names `mnemorinne-*`, release name/body, GHCR images from `github.repository`, Pages deploy unchanged in mechanism | Done |
| GitHub: community files | `.github/ISSUE_TEMPLATE/config.yml`, `bug_report.yml`, `feature_request.yml`, `.github/pull_request_template.md` | New Pages/issues/discussions/advisories URLs, new product name, optional save-migration field, checklist items for naming, seed parity, and saves | Done |
| Assets | `public/favicon*`, `public/apple-touch-icon.png`, `public/site.webmanifest`, `public/robots.txt`, `public/sitemap.xml`, `public/sw.js`, `build/appicon.png`, `build/appicon.icon`, `build/android/**/res`, `build/ios/**`, `build/linux/icons/*`, `build/windows/icon.ico`, `src/assets/fonts/`, `docs/media/*.png`, `.github/social-preview.png` | New icons/favicons and manifest/sitemap/robots URLs; service worker cache prefix `mnemorinne-`; EB Garamond font files deleted; Noto Sans retained; screenshots and social preview recaptured from the current build | Done |
| Public audio assets | `public/audio/*.ogg` (44 files), `public/audio/manifest.json` | Unchanged files; kept for cues and offline/experimental tooling. The `legacy-*` stems and manifest `legacy` track keep their names | **Intentional** |
| Root docs (new) | `REBRANDING.md`, `RENAME_AUDIT.md`, `IMPLEMENTATION_STATUS.md` | Naming mandate, identifier map, migration/compatibility policy, audit, and status checklist | Done |

## Old to new identifier mapping

| Identifier | Old | New | Where it lives |
|---|---|---|---|
| Repository | `richie-rich90454/lost-realms` | `richie-rich90454/mnemorinne` | GitHub (renamed; description, homepage, topics, Discussions and local `origin` updated) |
| GitHub URL | `https://github.com/richie-rich90454/lost-realms` | `https://github.com/richie-rich90454/mnemorinne` | README, docs, workflows, server default |
| Pages URL | `https://richie-rich90454.github.io/lost-realms/` | `https://richie-rich90454.github.io/mnemorinne/` | README, manifest/sitemap/robots, docs |
| Go module | `github.com/richie-rich90454/lost-realms` | `github.com/richie-rich90454/mnemorinne` | `go.mod` and all Go imports (generated Wails bindings under `src/bindings/` are untracked; the directory was removed after the rename and is regenerated by Wails from the new module path) |
| npm package name | `lost-realms` | `mnemorinne` | `package.json` |
| Package description | `Lost Realms: Wildsong - ...` | `Mnemorinne: The World We Left Behind - a living-world elemental flight adventure.` | `package.json`, Wails config, nFPM, Windows metadata |
| Wails product name | `Lost Realms: Wildsong` | `Mnemorinne` | `build/config.yml`, `app_wails.go` |
| Product identifier / bundle ID | `com.richardsblogs.lostrealms` | `com.richardsblogs.mnemorinne` | Wails config, Android `applicationId`, iOS, Windows MSIX, Linux desktop |
| Desktop binary / app bundle | `lost-realms` / `lost-realms.app` | `mnemorinne` / `mnemorinne.app` | Taskfiles, release workflow |
| Standard server binary | `lostrealms-server` | `mnemorinne-server` | CI, release workflow, docs |
| Wails server-mode binary | `lostrealms-wails-server` | `mnemorinne-wails-server` | CI, docs |
| CI Android debug APK | `bin/lost-realms.apk` | `bin/mnemorinne.apk` | `.github/workflows/ci.yml` |
| Release web zip | `lost-realms-web-<tag>.zip` | `mnemorinne-web-<tag>.zip` | `.github/workflows/release.yml` |
| Release server assets | `lostrealms-server-<os>-<arch>` | `mnemorinne-server-<os>-<arch>` | `release.yml` |
| Release desktop assets | `lostrealms-desktop-<slug>` | `mnemorinne-desktop-<slug>` | `release.yml` |
| Release Android assets | `lost-realms-android-arm64.apk` / `.aab` | `mnemorinne-android-arm64.apk` / `.aab` | `release.yml` |
| Release iOS simulator asset | `lost-realms-ios-simulator.zip` | `mnemorinne-ios-simulator.zip` | `release.yml` |
| GHCR standard server image | `ghcr.io/richie-rich90454/lost-realms` | `ghcr.io/richie-rich90454/mnemorinne` | `release.yml` (from `github.repository`) |
| GHCR Wails server image | `ghcr.io/richie-rich90454/lost-realms-wails` | `ghcr.io/richie-rich90454/mnemorinne-wails` | `release.yml` |
| `REPO_URL` default | `https://github.com/richie-rich90454/lost-realms` | `https://github.com/richie-rich90454/mnemorinne` | `main.go` (and `server.DefaultRepoURL`) |
| Client save key | `lostrealms.save.v3` | `mnemorinne.save.v3` | `src/core/save.ts`, tests, docs |
| Legacy save keys (read-only) | `lostrealms.save.v3`, `.v2`, `.v1` | Unchanged as legacy aliases | `LEGACY_SAVE_KEYS` in `src/core/save.ts` |
| Save recovery key | (none) | `mnemorinne.save.recovery.<timestamp>` | `src/core/save.ts` |
| Daily seed input | `lost-realms-daily-YYYY-MM-DD` | `mnemorinne-daily-YYYY-MM-DD` | `internal/gamecore/gamecore.go`, `src/core/trial.ts`, tests |
| Fallback trial seed input (server) | `lost-realms-trial-<trialId>` | `mnemorinne-trial-<trialId>` | `internal/server/server.go` |
| Share page / card brand defaults | trial `wildsong`, realm `Wildsong` | trial `mnemorinne`, realm `Heartroot` | `internal/server/share.go` |
| Share page / card / OG titles | `Lost Realms: Wildsong` | `Mnemorinne: The World We Left Behind` | `internal/server/share.go`, `src/index.html` |
| Title screen / window title | `Lost Realms: Wildsong` | `Mnemorinne` + subtitle `The World We Left Behind` (zh: `我们遗落的世界`); HTML title `Mnemorinne - The World We Left Behind` | `src/core/i18n.ts`, `src/index.html`, `app_wails.go` |
| PWA / manifest | old app name | `Mnemorinne: The World We Left Behind` / short name `Mnemorinne`; service worker cache prefix `mnemorinne-` | `public/site.webmanifest`, `public/sw.js` |
| Service worker cache names | old prefix | `mnemorinne-shell-v2.0.0` | `public/sw.js` |
| Browser automation handle | old handle (removed) | renamed handle used by `tests/e2e/**` | `src/main.ts`, `tests/e2e/helpers.ts` (intentionally not documented outside code) |
| Fonts | EB Garamond + Noto Sans | Noto Sans only; EB Garamond font files deleted | `src/style.css`, `src/rules.html`, `src/assets/fonts/`, `public/` |
| License | Apache-2.0 | Apache-2.0 | `LICENSE` (unchanged) |

## Compatibility measures

- **Legacy save aliases.** `lostrealms.save.v3`, `lostrealms.save.v2`, `lostrealms.save.v1` stay readable and are never written. Schema v3 stays backward compatible: the new `arcade` progress block is additive and defaults for older saves, so no field remapping is needed; values are sanitized by the existing save parser before use.
- **New-key precedence.** A valid `mnemorinne.save.v3` always wins; legacy keys are consulted only when the new key is absent or corrupt.
- **Recovery copy.** When the new key holds corrupt data and a valid legacy save exists, the raw corrupt value is stored under `mnemorinne.save.recovery.<timestamp>` (the timestamp is an ISO string with `:` and `.` replaced by `-`) before the migrated save overwrites the new key.
- **Idempotency.** Migration writes the sanitized save to the new key and returns it; running `loadSave` again returns the new-key save directly. The legacy key is left byte-for-byte untouched (asserted in `src/core/save.test.ts`).
- **Old GitHub URLs.** GitHub redirects the renamed repository; release tags created before the rename keep their historical asset names.
- **Server API stability.** Routes, payloads, status codes, limits, headers, and CORS behavior are unchanged. Only brand strings, share/card defaults, and the default `REPO_URL` moved.
- **Explicit non-compatibility.** Daily seeds use the new prefix, so old daily leaderboard entries do not merge with new ones (they were keyed by `daily-YYYY-MM-DD` with the old seed). Fallback derived seeds also changed. There is no alias between old and new seed strings, by design, to keep Go/TypeScript parity and golden vectors honest.

## Data migration behavior (client saves)

| Situation | Behavior |
|---|---|
| Valid save in `mnemorinne.save.v3` | Returned as-is. Legacy keys ignored. |
| New key absent, valid `lostrealms.save.v3` present | Parsed/sanitized, written to `mnemorinne.save.v3`, legacy value untouched. |
| New key absent, only `lostrealms.save.v2` or `.v1` present | Same as above, first valid legacy key in order `.v3`, `.v2`, `.v1`. |
| New key absent, all legacy values corrupt | Nothing is migrated; a fresh default save is used. Legacy keys untouched. |
| New key corrupt, no valid legacy save | No recovery copy is written (there is nothing valid to recover); a fresh default save is used, and the corrupt new-key value remains until the next successful save overwrites it. |
| New key corrupt, valid legacy save present | Corrupt raw value copied to `mnemorinne.save.recovery.<timestamp>` (if that key is free), then the migrated legacy save is written to `mnemorinne.save.v3` and returned. Legacy value untouched. |
| Storage unavailable or full | Migration result is still returned in memory; the write is skipped on failure. |
| Repeat load | No-op with respect to legacy keys; new-key save is authoritative. |

This behavior is implemented in `loadSave` / `LEGACY_SAVE_KEYS` / `RECOVERY_KEY_PREFIX` in `src/core/save.ts` and covered by the "Mnemorinne storage migration" tests in `src/core/save.test.ts`.

## Verification results (final local run, 2026-12-27)

Earlier, pre-rebrand baseline (recorded in the previous README/roadmap) had passed Go tests, Vitest, Playwright E2E, `go build .`, Wails desktop/server smoke, and an Android debug APK before the rename and UI/audio/controls changes. The final rebrand tree was then verified locally as follows:

| Check | Command | Result |
|---|---|---|
| Dependency install | `pnpm install --frozen-lockfile` | Passed (pnpm 12.31.0, lockfile up to date) |
| Type-check + production build | `pnpm build` | Passed (`tsc --noEmit` + Vite 8.4.6, `dist/`) |
| Vitest (incl. save migration + daily seed parity) | `pnpm test` | 5 files, 61 tests passed, 0 failed |
| Playwright E2E | `pnpm test:e2e` | 19 passed, 0 failed, 0 skipped (2.0 min), incl. 4 new mode/progression tests; atlas/persistence/photo specs re-ran 3× each (9/9 passed) |
| Go format / vet / tests | `gofmt -l .`, `go vet ./...`, `go test ./...` | Clean / passed (`audioforge`, `gamecore`, `server`, `store`) |
| Actionlint | `actionlint` | Passed |
| Standard server build | `CGO_ENABLED=0 go build -trimpath -o bin/mnemorinne-server .` | Passed |
| Wails server-mode build | `CGO_ENABLED=0 go build -tags "wails,server,production" -trimpath -o bin/mnemorinne-wails-server .` | Passed |
| Server smoke tests | start both binaries, `GET /health`, `/`, `/rules.html`, `/api/v1/daily` | All 200 on both; `/health` = `{"status":"ok"}` |
| Wails desktop build + launch smoke | `wails3 build` (Windows, v3.2.0) | Passed; `bin/mnemorinne.exe` launched and stayed alive |
| Android debug APK | `wails3 task android:build && wails3 task android:assemble:apk` | Passed; `bin/mnemorinne.apk` produced (host x86_64 emulator debug build) |
| Residual old-name scan | `rg`/`git grep` for `Lost Realms\|Wildsong\|lost-realms\|lostrealms\|lost_realms\|HackathonGame\|EB Garamond` | Non-doc hits are only intentional legacy save keys/tests, the original `hackathon_game.mid` soundtrack references, and comments naming the original Hackathon Game theme; docs hits are historical/rebrand references listed below |
| CI on `main` | `.github/workflows/ci.yml` (web, e2e, go, server, android) | Passed — [run 52062572477](https://github.com/richie-rich90454/mnemorinne/actions/runs/52062572477) on `7fa9197`, all 5 jobs green |
| Deploy to Pages | `.github/workflows/deploy.yml` | Passed — [run 52062572479](https://github.com/richie-rich90454/mnemorinne/actions/runs/52062572479); live `https://richie-rich90454.github.io/mnemorinne/` verified 200 (title, mode buttons, rules modes copy, `sw.js`) |
| Release dry run (next `v*` tag or manual dispatch) | `.github/workflows/release.yml` | Not run — verify new asset names, release body, GHCR image names, `SHA256SUMS.txt` when cutting a release |

## Remaining old references and justifications

These are the old-name strings that remain after the rebrand. They are intentional; a future grep must not flag them as leftovers unless the policy changes.

| Where | What remains | Why it stays |
|---|---|---|
| `src/core/save.ts` | `LEGACY_SAVE_KEYS` = `lostrealms.save.v3`, `lostrealms.save.v2`, `lostrealms.save.v1`; comments describing migration from the "Lost Realms era" | Read-only compatibility aliases. Removing them would strand existing players' saves. |
| `src/core/save.test.ts` | Test names and fixtures using `lostrealms.save.v3`, `.v1` | They prove legacy saves still load, migrate, and stay untouched. |
| `CHANGELOG.md` | The 2.0.0 section (written under the working name Lost Realms: Wildsong, including "Repository renamed to `lost-realms`") and the 1.0.0 hackathon entry | Changelog is history and is not rewritten. The [Unreleased] section documents the rename. |
| `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` | "Formerly published as Lost Realms: Wildsong", legacy save key names, migration and seed-schedule notes | Required to explain where old saves and URLs come from and what changed. |
| `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/pull_request_template.md` | "Lost Realms era" save hint; checklist line about the former name | Helps triage migration bugs and prevents accidental regressions. |
| `REBRANDING.md`, `RENAME_AUDIT.md`, `IMPLEMENTATION_STATUS.md` | Old names throughout the mapping/justification tables | These files exist to document the rename. |
| `public/hackathon_game.mid`, `src/client/midi.ts`, `src/client/bgm.ts`, `cmd/audioforge/main.go`, `internal/audioforge/render.go`, `internal/audioforge/tracks*.go`, `audio_test.go`, `public/audio/legacy-*.ogg`, `public/audio/manifest.json` (`legacy` track) | `hackathon_game.mid` filename; `legacy` track/stems; comments naming the original hackathon theme | The original Hackathon Game MIDI theme and its audioforge stems are kept under their original names as the source tune and tooling. Renaming the MIDI file would break the "restored original soundtrack" provenance and several code paths for no benefit. |
| `build/android/app/build/**` (local, gitignored) | Stale merged Android intermediates with `com.richardsblogs.lostrealms` / "Lost Realms" from an earlier local build | Generated build output, not source; ignored by git; the next `wails3 task android:build` / `assemble:apk` regenerates them with `com.richardsblogs.mnemorinne` / "Mnemorinne". Optionally delete `build/android/app/build` to avoid confusion. |
| `build/android/overlay.json` | Absolute workspace path containing the local folder name `hackathon-game` | Machine workspace path generated by Wails, not a product identifier. Nothing user-facing depends on it. |
| Git history, old tags/releases, old GitHub/Pages URLs | Historic commits, the pre-rename release (if any), pre-rename URL forms | History is not rewritten. GitHub redirects the old repository URL after the rename. |
| `.github/social-preview.png`, `docs/media/hero.png`, `docs/media/gameplay.png` | Refreshed images | Recaptured from the current classic-interface build; files committed. Uploading the social preview in GitHub Settings remains a manual external action. |

Everything else that is player-facing, packaged, published, or wired into a URL, binary, image, or API default uses Mnemorinne naming.

## Outstanding external actions

| Action | Owner | Notes |
|---|---|---|
| Rename GitHub repository to `mnemorinne`, update description, website, topics, and local remotes | Done (primary) | Renamed via `gh`; description, homepage `https://richie-rich90454.github.io/mnemorinne/`, 17 topics, and local `origin` updated; old URLs redirect |
| Recapture `docs/media/hero.png` and `docs/media/gameplay.png`, refresh `.github/social-preview.png` | Done (primary) | Committed; hero/gameplay 1440×900, social preview 1280×640 |
| Upload social preview image in GitHub Settings | Maintainer (manual) | File is ready in `.github/social-preview.png`; GitHub has no API for social preview |
| Confirm Pages deployment from `main` at `https://richie-rich90454.github.io/mnemorinne/` | Done (primary) | Deploy run 52062572479 passed; live URL verified 200 with the new build |
| Enable Discussions so the issue chooser link resolves | Done (primary) | `hasDiscussionsEnabled: true` |
| Signed Windows installer and macOS Developer ID signing/notarization | Maintainer | Requires certificates/accounts; current desktop builds are unsigned/ad-hoc |
| Play Store / App Store release | Maintainer | Needs release keystore, Play Console / Apple Developer accounts; CI AAB is debug-keystore-signed and the iOS package is Simulator-only |
| Custom domain DNS and Pages custom-domain setting | Maintainer | Optional |
| Production hosting for the online API and leaderboard storage | Maintainer | Server and GHCR images exist; no public instance is operated by CI |
| Real-device checks: high-refresh displays, gamepads, physical mobile devices, audio listening | Maintainer / testers | Not covered by automated tests |
| Trademark clearance for "Mnemorinne" | Maintainer | Not claimed or performed by this rebrand |

## Verified vs incomplete vs externally blocked

- **Verified locally on the final tree:** old names removed from tracked source/config/tests/build/workflows except the deliberate compatibility references listed above; docs and community files updated; EB Garamond font files removed and unreferenced; new save key, legacy aliases, recovery prefix, seed prefixes, share defaults, `REPO_URL`, artifact names, and `package.json`/`go.mod` identifiers present; Story mode progression + Classic / Reaction Rush / Endless modes implemented with tests; `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm test` (61/61), `pnpm test:e2e` (19/19), `gofmt`, `go vet`, `go test`, `actionlint`, standard and Wails server builds + smoke tests, Wails desktop build + launch smoke, and Android debug APK build all passed; screenshots and social preview recaptured.
- **Verified on GitHub:** CI run 52062572477 passed all 5 jobs (web, go, android, server, Playwright) and Deploy run 52062572479 published `https://richie-rich90454.github.io/mnemorinne/` (live 200, new UI/modes/sw verified).
- **Pending:** release dry run / first tagged release with the new asset names and GHCR images; manual GitHub social-preview upload.
- **Externally blocked:** signed installers/notarization, store publishing, custom domain, public API hosting, and physical-device/audio/gamepad/high-refresh testing.
