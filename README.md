# Trackpadify

Trackpad gestures for Chrome, one site at a time. Supports Google Maps, Booking.com and optional embedded Google maps.

## Install

1. Download the repository ZIP and extract it to a permanent folder.
2. Open `chrome://extensions` and enable Developer mode.
3. Click **Load unpacked** and select the `extension` folder containing `manifest.json`.
4. Reload [Google Maps](https://www.google.com/maps/).

## Controls

Gestures are enabled by default. To change a site setting, open `chrome://extensions`, select **Trackpadify → Details → Extension options** and switch the site on or off. Changes apply to open tabs immediately.

### Google Maps

- Scroll horizontally, vertically or diagonally over the map to pan.
- In Street View, keep scrolling sideways to turn through a full circle.
- Pinch and Ctrl+scroll pass through to Maps. You can also zoom with the + and − buttons.
- Scrolling over the results panel keeps its normal behavior.

Chrome can report mouse wheels and trackpads in the same pixel units. Pixel-based wheels may pan too. Small movements accumulate until one axis reaches 16 pixels to avoid accidental double-click zoom. Shorter gestures can be ignored.

The extension matches HTTPS Maps paths on Google country domains (for example, `www.google.com.tw/maps/` and `google.co.uk/maps`) and their dedicated `maps.` subdomains. It leaves Search pages alone. Chrome may ask you to approve additional Google hosts after updating. Reload the extension and refresh any open Maps tabs. Chrome stores switches and domain rules locally. The extension sends no data to a server.

### Booking.com

On accommodation search and property pages, scroll with two fingers over the interactive Google map to pan. Pinch or Ctrl+scroll to zoom smoothly between levels when the map supports fractional zoom. The nearby list, map controls and static previews keep their normal behavior. Use the separate Booking.com switch in extension options to disable this integration.

After updating, approve access to `www.booking.com` if Chrome asks, then reload any open Booking.com tabs.

### Google Maps on other sites

Open extension options, turn on **Enable on other sites**, choose a policy and click **Save rules**. Approve Chrome’s optional HTTP and HTTPS site access and refresh existing tabs. Turning this feature off and saving removes the dynamic scripts and their optional access.

- **Blocklist** enables embedded maps except on listed domains.
- **Allowlist** enables them only on listed domains. An empty allowlist enables none.

Enter the outer website’s domain or URL, one per line. Subdomains match too. The two lists are saved separately. The dedicated Google Maps and Booking.com pages retain their own switches. This policy filters gestures locally. Chrome requests access to all HTTP and HTTPS sites in either mode because a map frame can come from a different origin.

Supports interactive Google Maps JavaScript API maps, including `gmp-map` and accessible HTTP(S) frames. Custom renderers, static images, disabled dragging and browser-restricted pages may not work. Smooth pinch depends on the map exposing fractional zoom.

## Development

Use Node.js 26.15.1 (see `.node-version`) and pnpm 12.31.0. The extension has no runtime dependencies.

```sh
pnpm install --frozen-lockfile
pnpm check
```

Run `pnpm dev` to start WXT with Vite and a development browser. Site modules in `src/sites/` identify their maps. The shared drag logic lives in `src/core/map-pan.ts`. For a manually installed copy, run `pnpm build`, reload the extension at `chrome://extensions` and refresh Maps.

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

Run `pnpm exec playwright install chromium --no-shell` once, then `pnpm test:browser` for local Chromium tests. They intercept navigation and compare drag paths across domains, renderer changes and Street View camera values including `76a`.

For live testing, `pnpm test:live` opens Google Maps, checks pan distance and zoom, then samples the Street View compass throughout each sweep. It uses simulated wheel input and changes the camera value in the URL while keeping the loaded panorama. The live CI workflow runs manually.

## Google country domains

The build generates content script matches from a checked-in snapshot of [Google's domain list](https://www.google.com/supported_domains). Run `pnpm domains:update` to refresh it, review the changes and run `pnpm check`. The extension never fetches the list at runtime.

## Add a site

1. Add a stable ID and name to `src/sites/index.ts`. Define its HTTPS paths in `src/sites/matches.ts`. WXT uses them only at build time.
2. Write the handler in `src/sites/<id>.ts`. Register listeners with the supplied `AbortSignal` before the page loads. Return a function that enables gestures or stops them immediately. Clean up pending timers on abort.
3. Add `src/entrypoints/<id>.content.ts` following the Google Maps example. Use the same ID in the filename and `watchSite` call. Import only that site's handler. WXT generates the manifest and bundles each entry separately.
4. Add `tests/<id>.test.ts`, run `pnpm check` and confirm the new site toggles independently. The manifest test checks every registered site's bundle and match patterns.

Keep selectors and gesture handling inside the site module until another site needs the same logic. Shared preference handling lives in `src/core/site.ts`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(maps): support horizontal panning` or `fix(maps): ignore zoom gestures`.

CI checks commit messages with commitlint. Run `git config --local core.hooksPath .githooks` once per clone to enable the same check before committing locally.
