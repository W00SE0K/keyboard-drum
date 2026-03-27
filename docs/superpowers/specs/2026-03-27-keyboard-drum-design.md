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
├── app.js              # Keyboard listener + audio engine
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

To run: `python -m http.server 8000` (or any static file server) then open `http://localhost:8000`.

---

## Key Mapping

Split layout — left hand handles low/bass sounds, right hand handles attack/cymbal sounds:

| Key   | Sound         | Character |
|-------|---------------|-----------|
| A     | Kick drum     | 둥 (deep bass) |
| S     | Floor Tom     | 둥~ (low) |
| D     | Mid Tom       | 둥 (mid) |
| F     | High Tom      | 통 (high) |
| H     | Ride cymbal   | 칭~ |
| J     | Snare         | 탁 |
| K     | Hi-hat Closed | 치 |
| L     | Hi-hat Open   | 치이~ |
| ;     | Crash cymbal  | 쾅~ |
| Space | Kick (alt)    | 둥 (right foot feel) |

---

## Audio Engine

### Sample Loading (startup)
1. On page load, fetch all WAV files from `sounds/`
2. Decode each via `AudioContext.decodeAudioData()`
3. Store decoded `AudioBuffer` objects in a keyed map
4. Show "loading" state until all buffers are ready

### Playback (per key hit)
1. Create new `AudioBufferSourceNode` from the stored buffer
2. Connect to `AudioContext.destination`
3. Call `source.start()` — immediate playback, ~1–5ms latency
4. Each hit creates its own node → full polyphony (rapid repeated hits work correctly)

### Hi-hat Choking
- Track the currently playing open hi-hat node in a variable
- When Closed hi-hat (K) is triggered, call `openHihatNode.stop()` before starting the closed sound
- Simulates real hi-hat physics

### Key Repeat Prevention
- Use `keydown` event with `event.repeat` check — ignore held keys, only trigger on initial press
- Prevents machine-gun effect when a key is held down

---

## UI Design

- **Dark background** (#0a0a0a or similar) — studio / MPC aesthetic
- **Pad grid** displaying all mapped keys with their sound names
- **Active flash** — brief highlight animation on the pad when its key is pressed
- **Left/right visual split** — left pads grouped separately from right pads
- **Loading indicator** — shown while samples are being fetched and decoded
- No volume controls, no settings — purely play-focused in v1

---

## Sample Sourcing

Samples must be sourced separately and placed in `sounds/`. Recommended free sources:
- [Freesound.org](https://freesound.org) — CC0 licensed individual hits
- Hydrogen Drum Machine open-source kits
- MT-Power Drum Kit (free download)

Target quality: 24-bit WAV, 44.1kHz, single-hit samples (not loops).

---

## Error Handling

- If a sample fails to load → log warning, skip that pad (others still work)
- `AudioContext` suspended state (browser autoplay policy) → show "Click to enable audio" prompt on first interaction
- If `AudioContext` not supported → show browser compatibility message

---

## Success Criteria

- All mapped keys produce sound with no perceptible delay
- Rapid repeated hits (e.g. hi-hat rolls) play each hit independently
- Hi-hat open is silenced when closed hi-hat is hit
- App works while YouTube or music plays in another tab
- Page loads and is ready to play within 3 seconds on a normal connection
