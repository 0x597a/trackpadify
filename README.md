# Trackpadify

Pan Google Maps with two-finger scrolling in Chrome.

## Install

1. Download the repository ZIP and extract it to a permanent folder.
2. Open `chrome://extensions` and enable Developer mode.
3. Click **Load unpacked** and select the `extension` folder containing `manifest.json`.
4. Reload [Google Maps](https://www.google.com/maps/).

## Controls

- Scroll horizontally, vertically or diagonally over the map to pan.
- Pinch and Ctrl+scroll pass through to Maps. You can also zoom with the + and − buttons.
- Scrolling over the results panel keeps its normal behavior.

Chrome can report mouse wheels and trackpads in the same pixel units. Pixel-based wheels may pan too. Small movements accumulate until one axis reaches 16 pixels to avoid accidental double-click zoom. Shorter gestures can be ignored.

The content script runs on www.google.com/maps/ and maps.google.com. It uses the map's current canvas and tile selectors, which can change when Google updates Maps. It does not store or transmit data.

## Development

Use Node.js 26.15.1 (see `.node-version`) and pnpm 12.31.0. The extension has no runtime dependencies.

```sh
pnpm install --frozen-lockfile
pnpm check
```

Edit `src/maps.ts` and run `pnpm dev` to rebuild on save. Reload the extension at `chrome://extensions` and refresh Maps to pick up changes.

| Command          | Purpose                                                      |
| ---------------- | ------------------------------------------------------------ |
| `pnpm build`     | Compile TypeScript to the Chrome content script              |
| `pnpm test`      | Rebuild and test the compiled script with Node's test runner |
| `pnpm typecheck` | Check source and test types                                  |
| `pnpm lint`      | Run type-aware Oxlint                                        |
| `pnpm format`    | Format the project with Oxfmt                                |
| `pnpm check`     | Check formatting, types and lint rules, then build and test  |

Commit the generated `extension/maps.js` alongside source changes so the repository ZIP stays installable. CI checks for differences after rebuilding.

For a browser check, open a map at a known zoom, pan in each direction and verify the center changes while the zoom stays fixed. Repeat with slow, small movements. Check pinch zoom and scrolling a search results list separately.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(maps): support horizontal panning` or `fix(maps): ignore zoom gestures`.

CI checks commit messages with commitlint. Run `git config --local core.hooksPath .githooks` once per clone to enable the same check before committing locally.
