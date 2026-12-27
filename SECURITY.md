# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| `2.x` (Mnemorinne: The World We Left Behind, `main`) | Yes |
| `1.x` (original hackathon prototype) | No |

Only the latest `2.x` code on `main` and the most recent tagged release receive fixes. The `2.x` line was previously published under the working name Lost Realms: Wildsong.

## Reporting a vulnerability

Please do not open a public issue, discussion, or pull request for a security problem.

Report it privately through GitHub Security Advisories:

1. Go to the [Security tab](https://github.com/richie-rich90454/mnemorinne/security/advisories/new) of the repository.
2. Click **Report a vulnerability**.
3. Include:
   - a description of the issue and its impact,
   - the affected target (static web build, standard Go server, Wails server mode, Wails desktop, Wails mobile),
   - reproduction steps or a proof of concept, ideally against a local instance,
   - any suggested fix or mitigation.

If GitHub Security Advisories are unavailable to you, open a minimal issue asking the maintainer ([@richie-rich90454](https://github.com/richie-rich90454)) for a private channel without disclosing details.

### What to expect

This is a volunteer-maintained open-source project. There is no formal SLA and no bug bounty, and no payment is offered for reports. We aim to acknowledge reports as quickly as we can, keep you updated while we investigate, and credit you in the advisory and release notes unless you ask us not to. Please give us a reasonable window to ship a fix before publishing details.

## Scope

### In scope

- **Server and API** (`main.go`, `internal/server`, `internal/gamecore`, `internal/store`):
  - path traversal, symlink escape, arbitrary file read, directory listing, or open redirect through the static file handler;
  - a submitted Flow Trial input that produces a stored score different from what the game would score, a way to store a score without valid inputs, or a way to bypass the 32 KB body cap, input length checks, trial ID/name validation, the 5,000-entry-per-trial cap, or the per-IP rate limit on `POST /api/v1/scores`;
  - replay or leaderboard data exposure or tampering;
  - crashes, panics, or unbounded resource use reachable from an unauthenticated request;
  - cache poisoning or incorrect cache headers on server responses.
- **Share surface** (`/share/result`, `/api/v1/card.svg`): cross-site scripting or HTML/SVG/meta-attribute injection through `name`, `score`, `trial`, or `realm`; injection through the `Host` header or `X-Forwarded-Proto` into generated URLs; missing or bypassable `X-Content-Type-Options: nosniff` or referrer policy on these endpoints.
- **Persistence**: corrupting, truncating, or losing stored leaderboard entries through normal or concurrent API use; recovering data that should not be stored in the leaderboard file. In the client, losing local progress during save migration (`mnemorinne.save.v3` from the legacy `lostrealms.save.*` aliases), reading or writing outside the documented save and recovery keys, or losing a corrupt save that should have been preserved under `mnemorinne.save.recovery.<timestamp>`.
- **Wails targets** (`app_wails.go`, `app_wails_server.go`, `assets_wails.go`, `internal/app`): issues in embedded asset serving, the API middleware boundary in Wails server mode, or the native service exposed to the WebView (platform info, haptics).
- **Build and dependencies**: a realistic, exploitable issue in a pinned dependency, the Dockerfiles, or the CI/release workflows (for example, a workflow that could be made to publish unreviewed artifacts or leak secrets). Note that CI and release workflows do not currently run with repository write tokens except the release publish job, which only runs for tags and manual dispatches.

### Out of scope or lower priority

- **Cheating on the client.** Editing the client to change local visuals, local scores, or offline state is expected and is not a vulnerability by itself. The server recomputes every submitted Flow Trial score from the packed input bits and ignores client-claimed scores; a client-side change affects only that player's own copy unless it makes the server accept an invalid score, which is in scope.
- **Unverified share values.** `/share/result` and `/api/v1/card.svg` render the `name`, `score`, `trial`, and `realm` query parameters directly (sanitized and escaped). Anyone can put any text or number on a card; a card is not proof of a leaderboard entry and is not an endorsement. Injection through those values is in scope; "the numbers are not real" is not.
- **Static hosting of `dist/`.** The static build is fully public client code with no secrets. Anyone can host or modify a copy; trust in a deployed site comes from where it is hosted (TLS, integrity of the host).
- **Reports that require an already-compromised device, browser extension, or developer tools on the victim's own machine.**
- **Denial of service through raw traffic volume** (floods) that application-level rate limiting is not meant to absorb; that belongs to the hosting layer.
- **Automated scanner output** without a demonstrated, exploitable impact.
- **Missing optional hardening** on third-party hosts or reverse proxies that are outside this repository (for example, HSTS or TLS configuration).

## Security posture

- The client is public and untrusted. Flow Trial submissions are re-simulated by `internal/gamecore` from packed input bits; the stored score is the server's own result, never a client-supplied number.
- There are no accounts, no cookies, no sessions, and no privileged service in server mode. The public API, share routes, and static files are the whole surface.
- Submission handling is bounded: 32 KB request cap, strict JSON decoding, trial ID and name validation, minimum input length, a 5,000-entry cap per trial, and a per-IP rate limit (120 requests per minute on the score endpoint in the shipped binary, with `Retry-After` on `429`).
- CORS is same-origin only unless `ALLOWED_ORIGINS` explicitly lists other origins (or `*`). API and share responses set `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Share pages and SVG cards strip control characters, truncate and clamp inputs, and escape every interpolated value. The card is self-contained SVG with no scripts or external references. Neither route sets a Content-Security-Policy header today; adding one is welcome hardening, and missing CSP on the share page is in scope for reports when it enables a concrete attack.
- The static build holds no secrets, makes no third-party runtime requests, and can be self-hosted or played offline. Desktop and mobile Wails shells embed the assets, bind only a small native service (platform info, haptics), and open no network listener.

## Safe harbor

We consider good-faith security research that follows this policy authorized. Do not access data that is not yours, do not degrade the hosted service or other players' experience, and prefer testing against a local server (`go build .` or `wails3 dev`) before touching the public site. If you accidentally encounter other users' data, stop and report it.
