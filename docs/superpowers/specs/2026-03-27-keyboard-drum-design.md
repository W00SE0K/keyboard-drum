# Keyboard Drum — Design Spec

**Date:** 2026-03-27
**Status:** Approved

---

## Overview

A browser-based keyboard drum machine that lets users play high-quality drum sounds in real time using their keyboard. Designed to be used alongside other audio (music, YouTube) with minimal latency and a clean, distraction-free UI.

---

## Goals

- Press keyboard keys → hear professional-quality drum sounds instantly (~1–5ms latency)
- Comfortable two-hand ergonomic layout (left = bass/toms, right = snare/cymbals)
- Works alongside other browser tabs (YouTube, Spotify) without audio conflict
- No installation required — open `index.html` via a local HTTP server

## Non-Goals (v1)

- Recording / playback
- Loop / layering
- Custom sample upload
- MIDI support

---

## Tech Stack

- **Vanilla HTML + CSS + JavaScript** — no framework, no build step
- **Web Audio API** — AudioBuffer-based sample playback for minimal latency
- **WAV samples** — 24-bit / 44.1kHz professional quality, stored in `sounds/`

---

## File Structure

```
keyboard-drum/
├── index.html          # Entry point, UI markup
├── style.css           # All styles (dark theme, pad grid, animations)
├── app.js              # Keyboard listener + audio engine (single file, intentional)
└── sounds/             # High-quality WAV drum samples
    ├── kick.wav
    ├── snare.wav
    ├── hihat-closed.wav
    ├── hihat-open.wav
    ├── tom-high.wav
    ├── tom-mid.wav
    ├── tom-floor.wav
    ├── crash.wav
    └── ride.wav
```

`app.js` intentionally combines the keyboard listener and audio engine in a single file. No additional JS files are expected in v1.

To run: `python -m http.server 8000` (or any static file server), then open `http://localhost:8000`.

---

## Key Mapping

All key detection uses `event.code` (physical key position, layout-independent) not `event.key`. This ensures consistent behavior across keyboard locales.

Split layout — left hand handles low/bass sounds, right hand handles attack/cymbal sounds:

| event.code      | Key Label | Sound         | Character |
|-----------------|-----------|---------------|-----------|
| `KeyA`          | A         | Kick drum     | 둥 (deep bass) |
| `KeyS`          | S         | Floor Tom     | 둥~ (low) |
| `KeyD`          | D         | Mid Tom       | 둥 (mid) |
| `KeyF`          | F         | High Tom      | 통 (high) |
| `KeyH`          | H         | Ride cymbal   | 칭~ |
| `KeyJ`          | J         | Snare         | 탁 |
| `KeyK`          | K         | Hi-hat Closed | 치 |
| `KeyL`          | L         | Hi-hat Open   | 치이~ |
| `Semicolon`     | ;         | Crash cymbal  | 쾅~ |
| `Space`         | Space     | Kick (alt)    | 둥 (right foot feel) |

`event.preventDefault()` must be called for `Space` (prevents page scroll) and should be called for all mapped keys to avoid unintended browser behaviors (e.g., find-in-page, scrolling).

---

## Initialization Flow

Browser autoplay policy requires `AudioContext` to be created after a user gesture. The initialization happens in two phases:

**Phase 1 — Page load:**
- Render the UI immediately with all pads shown
- Display an overlay or prompt: "Click anywhere or press a key to enable audio"
- Do not create `AudioContext` yet

**Phase 2 — First interaction (click or keydown):**
- Create `AudioContext`
- Show loading indicator (e.g., "Loading sounds…")
- Fetch all 9 WAV files and decode via `decodeAudioData()`
- When all buffers are ready: hide loading indicator, enable playback
- Dismiss the "enable audio" prompt

If the user presses a key before samples finish loading, ignore the hit (do not attempt playback).

---

## Audio Engine

### Sample Loading
1. Fetch all WAV files from `sounds/` via `fetch()`
2. Decode each via `AudioContext.decodeAudioData()`
3. Store decoded `AudioBuffer` objects in a keyed map (`{ code: AudioBuffer }`)
4. Track load progress; mark app as ready only when all buffers are decoded

### Playback (per key hit)
1. Create new `AudioBufferSourceNode` from the stored buffer
2. Connect to `AudioContext.destination`
3. Call `source.start()` — immediate playback, ~1–5ms latency
4. Each hit creates its own node → full polyphony (rapid repeated hits play independently)

### Hi-hat Choking (one direction only)
- When **Closed hi-hat** (`KeyK`) is triggered: stop the currently playing open hi-hat node (if any), then play the closed sound
- When **Open hi-hat** (`KeyL`) is triggered: play normally, no choking of closed hi-hat (real hi-hat behavior)
- Guard: wrap `openHihatNode.stop()` in a try/catch (or check a `playing` flag) to handle the case where the open hi-hat has already finished playing naturally, which would otherwise throw a `DOMException`
- Store the open hi-hat `AudioBufferSourceNode` reference in a module-level variable; set it to `null` after it ends or is stopped

### Key Repeat Prevention
- Listen on `keydown` event; check `event.repeat === true` and return early if so
- Prevents machine-gun effect when a key is held

---

## UI Design

- **Background:** very dark (#0a0a0a or similar)
- **Pad grid:** two groups of pads — left group (A S D F) and right group (H J K L ; ) — laid out to visually reflect the two-hand split
- Each pad shows: the key label (e.g., "A") and the sound name (e.g., "Kick")
- **Active flash:** on keypress, the pad highlights for ~100ms (background color or border glow), then returns to default. Implemented via a CSS class toggled in JS with a `setTimeout` to remove it.
- **Loading indicator:** text or spinner shown during sample decoding phase
- **"Enable audio" prompt:** shown on initial page load before first interaction; dismissed on first click/keydown

No volume controls, no settings, no other interactive elements in v1.

---

## Sample Sourcing

Samples must be sourced separately and placed in `sounds/`. Recommended free sources:
- [Freesound.org](https://freesound.org) — CC0 licensed individual hits
- Hydrogen Drum Machine open-source kits
- MT-Power Drum Kit (free download)

Target quality: 24-bit WAV, 44.1kHz, single-hit samples (not loops). Keep individual file sizes reasonable (ideally under 500KB each) to ensure fast load times on localhost.

---

## Error Handling

- **Individual sample load failure:** log a warning to console, mark that pad as unavailable; all other pads still work
- **All samples fail to load** (e.g., `sounds/` directory missing or server not running): show a visible error message on the page explaining that sounds could not be loaded and how to fix it (check server setup)
- **`AudioContext` not supported:** show a browser compatibility message (Chrome/Firefox/Safari all support it; this is a last-resort fallback)
- **`AudioContext` suspended:** handled by the initialization flow — context is only created after a user gesture, so suspension is unlikely; if it occurs anyway, resume via `audioContext.resume()`

---

## Success Criteria

- All mapped keys produce sound with no perceptible delay after the initialization phase
- Rapid repeated hits (e.g., hi-hat rolls) play each hit independently without cutting each other off
- Hi-hat open sound is silenced when closed hi-hat is triggered; the reverse does not choke
- App works while YouTube or music plays in another tab
- Individual sample files are kept under 500KB to ensure fast loading on localhost
