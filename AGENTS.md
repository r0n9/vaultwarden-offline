# Repository Guidelines

## Project Structure & Module Organization

- `src/core/`: browser-independent crypto, vault, autofill, generators, TOTP, and import/export logic.
- `src/platform/`: browser API adapters, storage, messaging, and logging.
- `src/background/`: Manifest V3 event handling; `src/content/`: injected page scripts.
- `src/popup/`: Svelte 5 views, components, and styles.
- Tests sit beside source as `*.spec.ts`; `test/pages/` provides manual autofill fixtures.
- `public/` holds the manifest and images; `scripts/` handles builds and asset generation. `docs/` contains feature and privacy documentation. Bundles go into `dist/`.

## Build, Test, and Development Commands

Use Node.js 22, matching release CI, and install dependencies with `npm ci`.

- `npm run dev`: start popup UI development with HMR; extension APIs require a loaded extension.
- `npm run build`: build Chrome/Edge/Opera into `dist/` and verify network restrictions.
- `npm run build:firefox`: build Firefox into `dist/`, replacing previous output.
- `npm run check` / `npm run check:svelte`: check TypeScript and Svelte components.
- `npm test` / `npm run test:watch`: run Vitest once or continuously.
- `npm run verify:offline`: scan existing `dist/` bundles for prohibited network calls.

Load `dist/` through Chrome's “Load unpacked,” or `dist/manifest.json` through Firefox's temporary add-on loader.

## Coding Style & Naming Conventions

Follow existing two-space indentation, double quotes, and semicolons. Use strict TypeScript, explicit type imports, and `@/` for imports rooted at `src/`. Name TypeScript files in kebab-case and Svelte components in PascalCase. Use Svelte 5 runes. No dedicated formatter or linter is configured; run both type checks.

## Testing Guidelines

Vitest defaults to Node; DOM tests declare `// @vitest-environment jsdom`. Add adjacent `*.spec.ts` regression tests for behavior changes, including failure paths. No coverage threshold is configured. Run the full suite before submitting. Verify layout-sensitive autofill behavior using locally served `test/pages/`; jsdom cannot validate browser layout.

## Commit & Pull Request Guidelines

History generally uses `type(scope): description`, such as `fix(overlay): ...`, with optional scopes and often Chinese descriptions. Keep commits focused. PRs should explain the problem, resulting behavior, linked issues, and validation commands. Include screenshots for UI changes and browser testing for extension changes.

## Architecture & Security Rules

Route browser APIs through `src/platform/browser-api.ts`, except lightweight content scripts. Remove listeners on teardown. Register background listeners synchronously at module scope; persist state needed across worker restarts in `storage.session`. Preserve offline behavior and bundled resources; favicon fetching is the documented exception, with third-party fallback disabled by default. Never commit real vault exports, passwords, or keys.
