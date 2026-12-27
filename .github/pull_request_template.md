## Summary

<!-- What does this change, and why? Link the issue it closes, for example: Closes #123 -->

## How it was tested

<!-- Commands, browsers, devices, display refresh rates, realms or modes visited. -->

## Screenshots or clips

<!-- For visible changes: UI, HUD, realms, reactions, overlays, share pages, cards. Before and after is ideal. -->

## Checklist

- [ ] `pnpm build` passes (type-check and production build)
- [ ] `pnpm test` passes for client changes
- [ ] `go vet ./...` and `go test ./...` pass for Go changes
- [ ] Verified in a browser or Wails target that matches the change
- [ ] The change stays focused; unrelated cleanups are in separate PRs
- [ ] Determinism is intact: nothing in the 240 Hz simulation or Flow Trial path reads wall-clock time, unseeded randomness, or locale-dependent state
- [ ] Rendering stays uncapped; quality changes never introduce a frame-rate cap
- [ ] Accessibility is not regressed (keyboard, touch, gamepad, reduced motion, contrast, focus)
- [ ] New or changed player-facing text exists in both the English and Simplified Chinese maps in `src/core/i18n.ts`, with the official title Mnemorinne kept as-is in both
- [ ] Save keys, seed prefixes, and trial ID formats are unchanged, or legacy save migration and Go/TypeScript seed-parity tests were updated alongside them
- [ ] No player-facing or packaging text falls back to the former Lost Realms name outside justified historical or compatibility strings (see `RENAME_AUDIT.md`)
- [ ] Docs updated if a command, API route, build target, or simulation rule changed
