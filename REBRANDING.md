# Rebranding: Lost Realms: Wildsong to Mnemorinne: The World We Left Behind

This document records the rename of the project and the changes that ship with it: the naming rules, the visual and audio direction, the technical identifier map, the compatibility policy, the localization policy, and the GitHub and external actions that remain manual. The exhaustive old-to-new inventory and the list of intentionally preserved legacy strings live in [RENAME_AUDIT.md](RENAME_AUDIT.md); verification status lives in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Naming mandate

| Item | Value |
|---|---|
| Official title | **Mnemorinne** |
| Full title | **Mnemorinne: The World We Left Behind** |
| Subtitle | **The World We Left Behind** |
| Tagline | **A world remembers what its people have forgotten.** |
| Repository | `mnemorinne` |
| GitHub | https://github.com/richie-rich90454/mnemorinne |
| GitHub Pages | https://richie-rich90454.github.io/mnemorinne/ |
| Former name | Lost Realms: Wildsong (historical) |

Rules:

- **Mnemorinne is one word**, capital M, spelled the same way in every locale, package, binary, image, and store listing. Do not translate, hyphenate, or abbreviate it.
- The full title is used on first and formal mention: the README heading, the title screen, window and app titles, release names, share pages and cards, package descriptions, and page metadata such as `doc.title`. The subtitle alone may be used where the title is already established.
- Where a colon is awkward (HTML `<title>`, brand bars, i18n keys), the accepted variant is `Mnemorinne - The World We Left Behind` (hyphen). It denotes the same full title.
- **Lost Realms / Lost Realms: Wildsong** is historical. It appears only in "formerly" statements, the changelog, this document, [RENAME_AUDIT.md](RENAME_AUDIT.md), and legacy compatibility identifiers (old save keys, old GitHub URLs that redirect, the original soundtrack filename, git history). It is not used as the current product name in UI, docs, packages, artifacts, or release notes.
- **This is a project rename, not a legal claim.** Nothing here asserts trademark clearance for the name Mnemorinne, and the project claims no copyright over third-party materials. The project's own license remains Apache-2.0.

## Terminology

| Term | How to use it | Notes |
|---|---|---|
| Mnemorinne | Preferred short reference everywhere | Official title; never translated |
| Mnemorinne: The World We Left Behind | Full title on first/formal mention, title screen, share cards, release names | Colon form |
| Mnemorinne - The World We Left Behind | HTML title, brand bar, i18n `brand.title` / `doc.title` | Same title, hyphen form |
| The World We Left Behind | Subtitle when the title is already on screen | Localized per locale |
| 我们遗落的世界 | Chinese subtitle (chosen equivalent of "The World We Left Behind") | Keeps official title Mnemorinne unchanged |
| A world remembers what its people have forgotten. | English tagline | In-game tagline copy is localized; keep the meaning |
| Lost Realms: Wildsong | Historical only: "formerly", changelog, rebrand/audit docs | Old URLs redirect |
| `lostrealms.save.*` | Legacy localStorage keys, read-only | Compatibility only; never write to them |
| `hackathon_game.mid` | Original soundtrack source file | Legacy filename kept on purpose |
| `audioforge`, `legacy-*` OGG stems | Internal tooling and the legacy cue track | Not player-facing names |
| `lost-realms-*` (seed prefix, asset names) | Retired | Replaced by `mnemorinne-*`; see the identifier map |

Avoid: calling the game "Lost Realms" in new copy, using "Wildsong" as a current subtitle or product name, or introducing any new identifier, branch, package, image, or file that carries the old name.

## What changed

### Visual direction

The UI returns to the user's original Hackathon Game interface rather than the editorial overlay the rebuild had adopted:

- A solid `#28465C` header and title bar with the title centered, followed by notice strips (on phones only the title and links row remain, keeping the game above the fold).
- The colorful live world canvas under the header; the title modal uses a tinted translucent scrim, not a black or monochrome backdrop.
- A dark translucent left controls and statistics panel with a 1px `#1C94E9` border, now including Flow, **Speed** + fill meter, **Max**, Motes, Reactions, and Time alongside Seals and Aura. On touch screens and compact windows it collapses to a Flow/Speed strip that expands on tap.
- Solid `#1C94E9` buttons and round blue touch buttons.
- Blue-bordered `#28465C` panels for the start, pause, settings, Atlas, Trials, and result screens.
- **No CSS gradients or gradient-filled UI art.** Surfaces use flat old-Hackathon colors and translucent tints; only the procedural canvas world (and the allowed app icon) paints richer art.
- **Pure Noto Sans on every screen.** The self-hosted variable Noto Sans is the only UI typeface; EB Garamond and every serif display face are removed from the UI.
- **Mobile fit:** title panel fits 360×640 and 390×844 without scrolling, 44 px+ tap targets, compact header, banner positioned below the HUD strip and hidden while the stats panel is expanded.

The title screen and menus show **Mnemorinne: The World We Left Behind** (Chinese subtitle `我们遗落的世界`). This is a 1:1 return to the classic Hackathon Game look, made responsive and accessible, not a new editorial style.

Screenshots are kept at `docs/media/hero.png` and `docs/media/gameplay.png` and are recaptured from the current build with the new UI and title; README alt text describes the new interface.

### Music

- **In-game background music is the original Hackathon Game MIDI theme.** `public/hackathon_game.mid` is embedded as a data URI in `src/client/midi.ts` and played by `src/client/bgm.ts` with the original Tone.js `FMSynth` arrangement, 3/4 transport, and first-pass scheduling (`tone` 15.1.22, `@tonejs/midi` 2.0.28). Tone and the MIDI parse during boot; the first tap/click/key calls `Tone.start()` synchronously and schedules all notes immediately, and every later gesture retries resume until the context is running (mobile-safe).
- **Sound effects remain procedural Web Audio** (`src/client/audio.ts`).
- **`internal/audioforge` and its 44 committed OGG files remain in the repository** for cues and offline/experimental tooling (`cmd/audioforge` regenerates them with ffmpeg). The runtime score is no longer an adaptive stem-mixed OGG soundtrack, and documentation must not describe it as one.

### Controls and feel

- **Story and Showcase:** drag or hold the mouse or a finger on the canvas to steer the collector directly through a fast, overshoot-free spring. `W`/`S`, `↑`/`↓`, or `Space`/`S` also fly and dive; `A`/`D` trim forward speed; `E`, right-click, or the on-screen button weaves. Gamepad keeps the same verbs (`A`/`RT` soar, `B`/`LT` dive, `X`/`RB` weave, D-pad or left stick trims speed, `Start` pauses).
- **Flow Trials:** the deterministic single-bit hold-to-soar input is unchanged (`Space`, left mouse, or the left screen half holds soar; release falls; `E`, right-click, a right-side quick tap, or the right touch button weaves).
- **Physics and rendering:** fixed 240 Hz simulation, interpolated render, no artificial FPS cap, and the WebGL pass rendered in the same `requestAnimationFrame` as the simulation with no second automatic ticker. The pickup magnet radius is 54 px in Story, Showcase and Arcade, camera snaps on teleports and Endless wraps, and pending weave inputs are preserved across zero-step high-refresh frames.

### Game modes and round progression

- **Story:** restoring a realm ends the round with a summary and **Next Realm / Stay a While / Return to Title** choices; after the final realm the ending appears and you can keep wandering.
- **Classic:** four target-score levels ending at 1,000 → 3,000 → 5,000 → **10,000 Flow** (the original Hackathon Game's 10,000-point finish line). Reaching the target stops the run, records the best Flow and unlocks the next level.
- **Reaction Rush:** three reaction-combination levels: Steamburst + Wildfire, then Frostburn + Voltflow + Stoneguard, then any Bloom (Shockbloom, Wildgrowth, Flamebloom or Surgebloom). Goals show as seals in the HUD with live check marks.
- **Endless:** a looping, fully restored arena with no finish; the best Endless Flow is saved.
- Arcade runs use a throwaway world snapshot, so they never alter story seals, Realmhearts, easter eggs or journal restoration. Classic/Reaction Rush levels and arcade bests persist in the additive `arcade` block of `mnemorinne.save.v3`.

### Saves, seeds, and compatibility

- Client saves move to `mnemorinne.save.v3`. Schema v3 stays backward compatible; the key and seed prefixes moved, and the new `arcade` progress block (Classic/Reaction Rush levels and bests) is additive with defaults for older saves.
- Legacy keys `lostrealms.save.v3`, `lostrealms.save.v2`, and `lostrealms.save.v1` remain as **read-only** compatibility aliases. With no valid new-key save, the first valid legacy save is sanitized and migrated into the new key on first load, and the legacy value is left untouched. If the new key is corrupt while a legacy save is valid, the corrupt value is first preserved under `mnemorinne.save.recovery.<timestamp>`, then the legacy save is recovered. Migration is idempotent.
- Daily trial seeds hash `mnemorinne-daily-YYYY-MM-DD` (UTC) in both Go and TypeScript; the server's fallback seeds for other trial IDs hash `mnemorinne-trial-<trialId>`. Daily leaderboards from the Lost Realms era use a different seed schedule and are not comparable; new daily boards start fresh.

### CI, releases, and containers

- CI runs `web` (build + Vitest), `e2e` (Playwright), `go` (gofmt, vet, test), `server` (standard and Wails server builds plus smoke tests), and `android` (debug APK build).
- The release workflow runs `web` (static zip), `server` (cross-compiled matrix), `desktop` (Windows, macOS, Linux), `android` (arm64 APK/AAB, debug-keystore signed unless signing secrets are configured), `ios` (best-effort, unsigned, Simulator only), `docker` (GHCR images for both server modes), and `release` (GitHub Release with `SHA256SUMS.txt`).
- Signed Windows/macOS installers, notarized macOS builds, Play Store/App Store publishing, and a hosted public API are still external actions and remain unavailable.

## Technical identifier map

| Identifier | Before (Lost Realms) | After (Mnemorinne) |
|---|---|---|
| Repository | `richie-rich90454/lost-realms` | `richie-rich90454/mnemorinne` |
| GitHub URL | `https://github.com/richie-rich90454/lost-realms` | `https://github.com/richie-rich90454/mnemorinne` |
| Pages URL | `https://richie-rich90454.github.io/lost-realms/` | `https://richie-rich90454.github.io/mnemorinne/` |
| Go module | `github.com/richie-rich90454/lost-realms` | `github.com/richie-rich90454/mnemorinne` |
| npm package name | `lost-realms` | `mnemorinne` |
| Wails product name | `Lost Realms: Wildsong` | `Mnemorinne` (description: `Mnemorinne: The World We Left Behind - a living-world elemental flight adventure.`) |
| Product identifier / bundle ID | `com.richardsblogs.lostrealms` | `com.richardsblogs.mnemorinne` |
| Desktop app / binary | `lost-realms` / `lost-realms.app` | `mnemorinne` / `mnemorinne.app` |
| Standard server binary | `lostrealms-server` | `mnemorinne-server` |
| Wails server-mode binary | `lostrealms-wails-server` | `mnemorinne-wails-server` |
| CI Android debug APK path | `bin/lost-realms.apk` | `bin/mnemorinne.apk` |
| Release web bundle | `lost-realms-web-<tag>.zip` | `mnemorinne-web-<tag>.zip` |
| Release server assets | `lostrealms-server-<os>-<arch>` | `mnemorinne-server-<os>-<arch>` |
| Release desktop assets | `lostrealms-desktop-<slug>` | `mnemorinne-desktop-<slug>` |
| Release Android assets | `lost-realms-android-arm64.apk` / `.aab` | `mnemorinne-android-arm64.apk` / `.aab` |
| Release iOS simulator asset | `lost-realms-ios-simulator.zip` | `mnemorinne-ios-simulator.zip` |
| GHCR standard server image | `ghcr.io/richie-rich90454/lost-realms` | `ghcr.io/richie-rich90454/mnemorinne` |
| GHCR Wails server image | `ghcr.io/richie-rich90454/lost-realms-wails` | `ghcr.io/richie-rich90454/mnemorinne-wails` |
| `REPO_URL` default | `https://github.com/richie-rich90454/lost-realms` | `https://github.com/richie-rich90454/mnemorinne` |
| Client save key | `lostrealms.save.v3` | `mnemorinne.save.v3` |
| Save recovery key | none | `mnemorinne.save.recovery.<timestamp>` |
| Daily seed input | `lost-realms-daily-YYYY-MM-DD` | `mnemorinne-daily-YYYY-MM-DD` |
| Fallback trial seed input (server) | `lost-realms-trial-<trialId>` | `mnemorinne-trial-<trialId>` |
| Share/card brand defaults | `wildsong` / `Wildsong` | `mnemorinne` / `Heartroot` |
| Browser automation handle | old handle removed | renamed; tests use the new handle (not documented here by design) |
| License | Apache-2.0 | Apache-2.0 (unchanged) |

## Compatibility and migration policy

1. **Old GitHub and Pages URLs redirect.** Repository rename on GitHub keeps redirects from `lost-realms` to `mnemorinne`; release tags and assets created before the rename stay attached to their original release. New releases use the new artifact names listed above.
2. **Legacy saves are readable, never written.** `lostrealms.save.v3`, `.v2`, and `.v1` are read-only aliases in `src/core/save.ts`. Migration runs only when the new key is missing or invalid, writes `mnemorinne.save.v3`, leaves the legacy value in place, and is safe to repeat (idempotent). A valid new-key save always wins over a legacy one.
3. **Corrupt new saves are never silently discarded.** If `mnemorinne.save.v3` is corrupt and a valid legacy save exists, the corrupt raw value is preserved under `mnemorinne.save.recovery.<timestamp>` before the migrated save replaces it.
4. **Seed schedules are not migrated.** Daily and fallback trial seeds use the new prefixes; server leaderboards are keyed by trial ID and seed, so old daily boards do not mix with the new ones. Do not translate or alias old `lost-realms-*` seed strings to the new ones; that would break Go/TypeScript parity and the golden-vector contract.
5. **Server API contract is unchanged** (`/health`, `/api/v1/*`, `/share/result`, `/api/v1/card.svg`). Only brand strings, defaults, and links changed.
6. **Old identifiers in surviving tests are deliberate.** Tests that reference `lostrealms.save.*` exist to prove the legacy aliases still work. They are compatibility fixtures, not stale naming.

## Localization policy

- The official title **Mnemorinne** is preserved verbatim in every locale, including Simplified Chinese (`zh`). It is never transliterated or translated.
- The subtitle is localized. English: *The World We Left Behind*. Simplified Chinese: **我们遗落的世界** (the chosen equivalent).
- The English tagline is "A world remembers what its people have forgotten." The in-game tagline, menu labels, and rules copy are localized through `src/core/i18n.ts`; keep the meaning and keep both `en` and `zh` maps complete.
- Where the full title appears in Chinese UI (`brand.title`, `doc.title`), it reads `Mnemorinne - 我们遗落的世界`.
- "Lost Realms" / "Wildsong" is not part of the localized brand; historical references stay in English documentation only.

## GitHub presentation actions

Already in the repository (applied in the rebrand commit):

- README title, tagline, badges (CI, Deploy, Release, license, Go 1.26+, Wails v3.2, pnpm 12, PRs welcome), and links point at `richie-rich90454/mnemorinne` and `https://richie-rich90454.github.io/mnemorinne/`.
- Issue templates, issue chooser links, security policy, security advisory links, and the pull request template point at the new repository and Pages URL.
- Release workflow sets the release name and body to "Mnemorinne: The World We Left Behind <tag>" and documents the new artifact names and GHCR package paths.
- Screenshots `docs/media/hero.png`, `docs/media/gameplay.png` and `.github/social-preview.png` are recaptured from the current build.
- The GitHub repository is renamed to `mnemorinne`; description, homepage (`https://richie-rich90454.github.io/mnemorinne/`), topics, Discussions, and the local `origin` remote are updated.

Manual actions on GitHub / release (owner):

- Upload the social preview image (Settings → General → Social preview, 1280x640 PNG from `.github/social-preview.png`). GitHub has no API for this; it is a manual upload.
- Pages is deployed from `main` by GitHub Actions and `https://richie-rich90454.github.io/mnemorinne/` is live; old Pages URLs redirect after the repository rename.
- Check that the GHCR package names follow the new repository (`ghcr.io/richie-rich90454/mnemorinne`, `ghcr.io/richie-rich90454/mnemorinne-wails`) on the next tagged release.
- Publish the first release under the new name and confirm the release body, asset names, and `SHA256SUMS.txt`.

## External actions (not in the repository)

These require accounts, credentials, hardware, or decisions outside the codebase and are not claimed as done:

- **Signed desktop releases:** Windows code signing and macOS Developer ID signing plus notarization. Current desktop artifacts are unsigned (the macOS bundle is ad-hoc signed).
- **Mobile store releases:** Play Store upload needs a release keystore and a signed AAB (the CI AAB is debug-keystore-signed); App Store / TestFlight needs an Apple Developer account, signing certificates, provisioning, and a device build (CI only produces an unsigned Simulator package).
- **Custom domain:** pointing a domain (for example `hg.richardsblogs.com`) at GitHub Pages needs DNS records and a Pages custom-domain setting.
- **Production API hosting:** running `mnemorinne-server` or `mnemorinne-wails-server` (or the GHCR images) on infrastructure with persistent leaderboard storage, TLS, and backups.
- **Verification on real hardware:** high-refresh displays, physical Android/iOS devices, gamepads, and listening checks of the MIDI score and sound effects on real speakers/headphones.
- **Legal review:** trademark clearance for the new name remains the owner's call; this rebrand does not provide or imply it.
