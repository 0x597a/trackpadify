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

## Test

Run `node --test maps.test.cjs` with Node.js 20 or later.

For a browser check, open a map at a known zoom, pan in each direction and verify the center changes while the zoom stays fixed. Repeat with slow, small movements. Check pinch zoom and scrolling a search results list separately.
