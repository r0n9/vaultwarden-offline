# Vaultwarden Offline

A fully offline password vault browser extension. **No accounts, no sync, zero telemetry.**

Data comes from Bitwarden / Vaultwarden export files. After import it is stored locally in the browser
using Bitwarden's cipher format, and can be exported back to Vaultwarden at any time —
your data is never locked into this extension.

> English · [中文](README.md)

**📦 Available on the Chrome Web Store — [install it here](https://chromewebstore.google.com/detail/vaultwarden-offline/fkjcmkalggimmckbjndlbgpcmfbmpfpp)**

---

<img src="vaultwarden-offline.png" alt="Vaultwarden Offline preview" width="100%">

---

## Features

- **Fully offline** — no accounts, no sync, no telemetry; data lives only on your device
  (the one exception is site favicon fetching, whose third-party fallback is **off by default**;
  see [Offline Guarantee](#offline-guarantee))
- **100% compatible with Bitwarden / Vaultwarden** — cipher format and export files can be imported back
- **Local encryption** — AES-256-CBC + HMAC-SHA256 (same as Bitwarden), unlock with master password or PIN
- **Full autofill pipeline** — form collection (incl. Shadow DOM / iframes), field matching, fill execution,
  context menu, `Ctrl+Shift+L` shortcut, save/update notification bar, site-match sorting
- **Generator & TOTP** — password / passphrase / username generators; TOTP codes
  (verified against RFC 6238 official vectors, incl. Steam codes)
- **Complete item management** — 8 item types, folders, trash, search & filters, favorites,
  password history, item-level re-prompt
- **Chinese and English UI** — follows the browser language by default; choose Chinese or English
  under Settings → Language to apply and save your preference immediately
- **Real site favicons** — three modes (off / same-origin only / same-origin + third-party
  fallback), defaulting to same-origin only; falls back to a local per-type default icon

## Who It's For

The **fully offline** edition fits these situations:

- **Privacy-sensitive users** — no password data (even encrypted) leaves your device;
  no dependency on any cloud service
- **Disconnected / weak-network environments** — intranets, travel, restricted networks;
  everything runs locally, no server needed
- **Migrating from Bitwarden / Vaultwarden** — import your export file directly;
  cipher formats are interoperable and you can export back anytime
- **Regulated / high-security environments** — places where data must not leave the
  network, or where an open-source tool is required to replace commercial closed source
- **Minimalists** — no accounts, no sync, no telemetry; open the extension and use it

Not a fit for: **automatic sync across devices**, **team sharing**, or **online password
recovery** (a forgotten master password is unrecoverable — that is the price of offline).

## Why Open Source & Offline (Security & Privacy)

- **Auditable code** — the whole project is open (GPL-3.0); encryption, storage, and
  network behavior are all inspectable — no "trust us, it's secure" needed
- **Verifiable format** — ciphertext is identical to Bitwarden's official format
  (AES-256-CBC + HMAC-SHA256), interoperable and cross-checkable, no black box
- **Zero telemetry** — no analytics, no crash reporting; the only network call is
  site favicon fetching (see [Offline Guarantee](#offline-guarantee)), auditable and
  switchable off — and the tier that touches third parties ships disabled
- **Keys never leave your device** — master password, PIN, and UserKey are derived and
  used locally; no server ever sees the keys
- **Portable** — export back to Vaultwarden / Bitwarden anytime; you're never locked in

## Quick Start (No Build Required)

### Option 1: Chrome Web Store (recommended)

Open the [Chrome Web Store page](https://chromewebstore.google.com/detail/vaultwarden-offline/fkjcmkalggimmckbjndlbgpcmfbmpfpp)
→ click "Add to Chrome". It works right away and the browser keeps it updated.

> Chromium-based browsers such as Edge and Opera can install from the Chrome Web Store
> too (Edge first needs "Allow extensions from other stores" enabled on its extensions page).

### Option 2: Manual load (Firefox, or if you'd rather skip the store)

1. Open the [Releases page](https://github.com/r0n9/vaultwarden-offline/releases)
2. Download the zip for your browser (`-chrome.zip` for Chrome/Edge/Opera,
   `-firefox.zip` for Firefox)
3. Extract it to a local directory
4. **Chrome / Edge**: open `chrome://extensions` → enable "Developer mode" →
   "Load unpacked" → select the extracted directory
   **Firefox**: open `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on" →
   select `manifest.json` in the extracted directory

> Firefox temporary loading resets when the browser restarts; Chrome's unpacked
> mode persists.

**First run**: after installation, open the extension and create your local vault — **either way**:
> - **Import from a Bitwarden / Vaultwarden export file** — ideal for migration:
>   pick the file, set a local master password, data lands in your vault
> - **Create an empty vault directly** — start from scratch, then add items manually
>   or via autofill-save prompts
>
> You can always import/export later under **Settings → Data**.

> Prefer building manually? See the next section.

## Building (Developers)

```bash
npm install
npm run build          # Chrome / Edge / Opera (MV3) → dist/
npm run build:firefox  # Firefox (MV3 event page) → dist/
```

## Loading into a Browser

**Chrome / Edge**
1. Open `chrome://extensions` (`edge://extensions` for Edge)
2. Enable "Developer mode" in the top-right corner
3. Click "Load unpacked" and select the `dist/` directory

**Firefox**
1. Open `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on" and select `dist/manifest.json`

## Other Commands

| Command | Purpose |
|---|---|
| `npm run dev` | HMR dev server for the popup UI only (no extension runtime) |
| `npm run check` | TypeScript type checking |
| `npm run check:svelte` | Svelte component type checking |
| `npm test` | Unit tests |
| `npm run icons` | Regenerate icon PNGs |
| `npm run verify:offline` | Run the offline check against `dist/` alone |

## Autofill Test Pages

`test/pages/` contains a set of self-hosted pages covering common form layouts
(standard labels, placeholder-only, table layouts, Shadow DOM, iframes, dynamic insertion,
hidden traps, checkout forms).

```bash
npx serve test/pages     # or any static server
```

Open a page and use the extension's **Settings → Autofill → Detect fields on current page**
to inspect the collection results. `test/pages/index.html` lists the expected results per page.

Opening via `file://` also works, but iframe and Shadow DOM pages are restricted in some browsers —
a local server is recommended.

---

## Offline Guarantee

Not a verbal promise but three enforced mechanisms:

1. **Runtime lockdown** — the manifest CSP hard-codes `connect-src 'none'` (with favicon-exception
   domains only); any fetch/XHR/WebSocket from the extension page or service worker is blocked
   by the browser itself.
2. **Build-time verification** — `scripts/check-no-network.mjs` scans the **bundled output**
   (not the source); any `fetch(` / `XMLHttpRequest` / `WebSocket` / `sendBeacon` / `importScripts`
   fails the build. Scanning the bundle means network calls smuggled in by third-party dependencies
   are caught too.
3. **No remote resources** — wordlists and WASM are bundled; nothing is downloaded at runtime.

Content scripts run under the host page's CSP and are not covered by #1 — that is exactly what #2 is for.

### The One Network Exception: Site Favicons

Fetching real site icons is the one exception. How it fetches is chosen under
Settings → General → Site icons, and the default is **same-origin only — the
third-party fallback is off unless the user explicitly enables it**:

| Option | Behaviour |
|---|---|
| Off | No icon request at all; everything shows its per-type default icon |
| Same-origin only (default) | Asks only the site being visited for its own icon; no third party |
| Same-origin + third-party fallback | Falls back to Google / DuckDuckGo when same-origin yields nothing |

- **Site first** (runs in both enabled modes) — the content script fetches same-origin
  (no CORS needed), preferring the `<link rel="icon">` address, falling back to
  `/favicon.ico`. The user is already on that site, so nothing extra is disclosed
- **Fallback** (opt-in) — Google s2 favicon service (`www.google.com/s2/favicons`),
  CORS-enabled, nearly 100% available; the trade-off is that domains are sent to Google
- **Second fallback** (likewise) — DuckDuckGo icons (`icons.duckduckgo.com/ip3/{domain}.ico`,
  better reachability in mainland China, no redirects)
- **Failure cooldown** — after the whole chain fails, no retry for 6 hours
  (avoid hammering unreachable networks); a success clears the cooldown. If the failure
  happened while the third-party fallback was off, enabling it retries immediately
  instead of waiting the cooldown out
- Timing: when adding an item or when a site match appears (silent, cached)
- Cache: `storage.local` under `vwo:favicons:{domain}`; display checks the cache first,
  falling back to a local per-type default icon. The settings screen clears the whole cache

The CSP and build-time checker allow exactly those icon-service domains (the code path always
exists, it just does not run by default): `www.google.com` (s2),
`*.gstatic.com` (Google's favicon redirect targets — the redirect can land on any `tN` subdomain),
and `icons.duckduckgo.com`.

> For the full account of where data is stored, how it is encrypted, what each permission is for,
> and the network exception above, see the
> **[Privacy Policy](https://r0n9.github.io/vaultwarden-offline/?lang=en)**
> ([Markdown version](docs/PRIVACY.md)).

---

## Architecture

```
src/
├── background/     background service worker (MV3, can be killed anytime)
├── content/        scripts injected into pages, built as self-contained IIFEs
├── popup/          Svelte 5 extension pages
├── platform/       browser API abstraction + message bus + logging
└── core/           browser-agnostic domain logic
    ├── crypto/     encryption
    ├── state/      storage keys & state definitions
    ├── vault/      item models & repository
    ├── autofill/   autofill (collect / qualify / fill)
    ├── generator/  generators
    ├── totp/       TOTP codes
    └── import-export/  import & export
```

### Three Hard Rules

1. **Business code must never call `chrome.*` / `browser.*` directly** — always go through
   `src/platform/browser-api.ts`. The one exception is content scripts, which need minimal
   injection size and don't pull in the platform layer.
2. **Listeners must be registered via `addListener()` and removed on teardown**.
   Safari does not clean up popup-context listeners; not removing them is a memory leak.
3. **The background page must not hold long-lived state in module scope.** An MV3 service
   worker can be killed at any time; anything that must survive across events goes into
   `storage.session`.

### Key Hierarchy (Same as Bitwarden)

```
Master password ──KDF(PBKDF2-600k or Argon2id)──▶ MasterKey(32B)
                                                       │
                                               HKDF-Expand(enc/mac)
                                                       ▼
                                                StretchedKey(64B)
                                                       │
                                               unwraps the wrapped key
                                                       ▼
                                                  UserKey(64B = 32B enc ‖ 32B mac)
                                                       │
                                       AES-256-CBC + HMAC-SHA256 per-field encryption
                                                       ▼
                                                  Plaintext items
```

An item may carry its own `key` (per-cipher key); when present, its fields are encrypted with
that key instead of the UserKey. PIN unlock wraps the same UserKey with a PIN-derived key —
the encryption strength of the data is unchanged.

---

## Friends

- [LINUX DO](https://linux.do/)

---

## Support the Project

If this project helps you, feel free to buy me a coffee ☕

| WeChat | Alipay |
|---|---|
| <img src="public/sponsor/wechat.jpeg" width="220" alt="WeChat"> | <img src="public/sponsor/alipay.jpeg" width="220" alt="Alipay"> |

- Donations are pure gratitude — **no feature privileges**; this project stays
  free, ad-free, and membership-free forever.

---

## License

This project is open source under the **GNU GPL-3.0**, see [LICENSE](LICENSE).

Why GPL: the project heavily borrows from Bitwarden (icons, wordlists, field-matching
logic), which is itself GPL — GPL keeps these contributions permanently open. For a
password manager, auditable code matters more than "closed-source promises".

