# Trackpadify

Trackpad gestures for Chrome, one site at a time. Google Maps is the first supported site.

## Install

1. Download the repository ZIP and extract it to a permanent folder.
2. Open `chrome://extensions` and enable Developer mode.
3. Click **Load unpacked** and select the `extension` folder containing `manifest.json`.
4. Reload [Google Maps](https://www.google.com/maps/).

## Controls

Gestures are enabled by default. To change a site setting, open `chrome://extensions`, select **Trackpadify → Details → Extension options** and switch the site on or off. Changes apply to open tabs immediately.

### Google Maps

- Scroll horizontally, vertically or diagonally over the map to pan.
- Pinch and Ctrl+scroll pass through to Maps. You can also zoom with the + and − buttons.
- Scrolling over the results panel keeps its normal behavior.

Chrome can report mouse wheels and trackpads in the same pixel units. Pixel-based wheels may pan too. Small movements accumulate until one axis reaches 16 pixels to avoid accidental double-click zoom. Shorter gestures can be ignored.

The extension matches HTTPS Maps paths on Google country domains (for example, `www.google.com.tw/maps/` and `google.co.uk/maps`) and their dedicated `maps.` subdomains. It leaves Search pages alone. Chrome may ask you to approve additional Google hosts after updating. Reload the extension and refresh any open Maps tabs. The storage permission saves only the on/off preference for each site in Chrome's local storage. The extension sends no data to a server.

## Development

Use Node.js 26.15.1 (see `.node-version`) and pnpm 12.31.0. The extension has no runtime dependencies.

```sh
pnpm install --frozen-lockfile
pnpm check
```

Run `pnpm dev` to start WXT with Vite and a development browser. Edit `src/sites/google-maps.ts` to change Maps gestures. For a manually installed copy, run `pnpm build`, reload the extension at `chrome://extensions` and refresh Maps.

| Command          | Purpose                                                          |
| ---------------- | ---------------------------------------------------------------- |
| `pnpm build`     | Build Chrome MV3 and refresh the installable `extension/` folder |
| `pnpm zip`       | Package the Chrome extension in `.output/`                       |
| `pnpm test`      | Rebuild and test the compiled script with Node's test runner     |
| `pnpm typecheck` | Check source and test types                                      |
| `pnpm lint`      | Run type-aware Oxlint                                            |
| `pnpm format`    | Format the project with Oxfmt                                    |
| `pnpm check`     | Check formatting, types and lint rules, then build and test      |

Commit the generated `extension/` folder alongside source changes so the repository ZIP stays installable. CI checks for differences after rebuilding.

For a browser check, open a map at a known zoom, pan in each direction and verify the center changes while the zoom stays fixed. Repeat with slow, small movements. Check pinch zoom and scrolling a search results list separately.

## Google country domains

The build generates content script matches from a checked-in snapshot of [Google's domain list](https://www.google.com/supported_domains). Run `pnpm domains:update` to refresh it, review the changes and run `pnpm check`. The extension never fetches the list at runtime.

Run `pnpm exec playwright install chromium --no-shell` and `pnpm test:browser` after building. Chromium loads the unpacked extension and visits local test pages at intercepted Google URLs. The tests cover map overlays, continuous trackpad input, native sidebar scrolling and URL scoping. Hardware testing on a real map is still useful.

## Add a site

1. Add a stable ID, display name and narrow HTTPS match patterns to `src/sites/index.ts`. The options page uses this list and the ID identifies the saved preference.
2. Write the handler in `src/sites/<id>.ts`. Accept an `AbortSignal`, pass it to event listeners and clean up timers or active gestures on abort.
3. Add `src/entrypoints/<id>.content.ts` following the Google Maps example. Use the same ID in the filename, match lookup and `watchSite` call. Import only that site's handler. WXT generates the manifest and bundles each entry separately.
4. Add `tests/<id>.test.ts`, run `pnpm check` and confirm the new site toggles independently. The manifest test checks every registered site's bundle and match patterns.

Keep selectors and gesture handling inside the site module until another site needs the same logic. Shared preference handling lives in `src/core/site.ts`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(maps): support horizontal panning` or `fix(maps): ignore zoom gestures`.

CI checks commit messages with commitlint. Run `git config --local core.hooksPath .githooks` once per clone to enable the same check before committing locally.
