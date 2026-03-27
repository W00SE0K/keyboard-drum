# Volume Control — Design Spec

**Date:** 2026-03-27
**Feature:** Master volume + per-pad volume via a side settings drawer

---

## Goal

Add volume control without touching the existing drum pad UI. A settings drawer slides in from the right, containing a master volume slider and per-pad volume sliders. Volumes persist across page reloads via localStorage.

---

## Audio Architecture

### Signal Chain

Current:
```
AudioBufferSourceNode → audioCtx.destination
```

After:
```
AudioBufferSourceNode → perPadGainNode → masterGainNode → audioCtx.destination
```

### GainNodes

- **`masterGain`** (`GainNode`): single node, created in `init()` after AudioContext. Default `gain.value = 0.8`. Connected directly to `audioCtx.destination`.
- **`padGains`** (`{ [code]: GainNode }`): one per PAD_DEFINITIONS entry (including Space). Created in `init()` after `masterGain`. Default `gain.value = 1.0`. Each connected to `masterGain`.

### `playSound()` change

```js
source.connect(padGains[code]);
// (masterGain is already connected to destination)
```

### AudioContext latency hint

Change AudioContext creation to:
```js
audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
```

---

## Settings Drawer UI

### Trigger

- **⚙ button**: fixed top-right corner (`position: fixed; top: 16px; right: 16px`), small and subtle, `z-index: 20`
- **`Tab` key**: toggles drawer (Tab is not in MAPPED_CODES, no conflict with drum keys)
- **Click outside drawer**: closes drawer (click on backdrop overlay)

### Drawer structure (`#settings-drawer`)

```
position: fixed; right: 0; top: 0; height: 100vh; width: 280px;
background: #111; border-left: 1px solid #333;
transform: translateX(100%); transition: transform 0.25s ease;
z-index: 15; overflow-y: auto;
```

Open state: `.settings-drawer.open { transform: translateX(0); }`

Backdrop: `#settings-backdrop` — `position: fixed; inset: 0; z-index: 14; display: none`.
When drawer opens: backdrop shown, click on it closes drawer.

### Drawer contents

```
[Settings header with ✕ close button]
─────────────────────
Master Volume
[range input 0–100, default 80]   80%
─────────────────────
A  Kick          [range input 0–100, default 100]
S  Floor Tom     [range input 0–100, default 100]
D  Mid Tom       [range input 0–100, default 100]
F  High Tom      [range input 0–100, default 100]
H  Ride          [range input 0–100, default 100]
J  Snare         [range input 0–100, default 100]
K  Hi-hat ×      [range input 0–100, default 100]
L  Hi-hat ~      [range input 0–100, default 100]
;  Crash         [range input 0–100, default 100]
```

Space pad (duplicate kick) shares `KeyA`'s `padGains` entry — no separate slider.

### Slider → GainNode mapping

Slider value (0–100 integer) maps to GainNode value (0.0–1.0):
```js
gainNode.gain.value = sliderValue / 100;
```

### localStorage persistence

Keys:
- `drum-master-volume` — integer 0–100
- `drum-pad-volume-${code}` — integer 0–100 per pad (9 entries, Space excluded from UI)

Loaded in `initSettings()`, called at end of `init()` (after `ready = true`).
On each slider `input` event: update GainNode + save to localStorage.

---

## JS Functions (new / modified)

| Function | Change |
|----------|--------|
| `init()` | Add `latencyHint`, create `masterGain`, create `padGains`, call `initSettings()` |
| `playSound()` | Connect `source → padGains[code]` (masterGain already wired to destination) |
| `initSettings()` | Load localStorage values, apply to GainNodes, call `renderSettingsSliders()` |
| `renderSettingsSliders()` | Build master + per-pad slider DOM inside drawer |
| `toggleSettings()` | Toggle `.open` class on drawer + backdrop visibility |

---

## HTML Changes (`index.html`)

Add before `<script src="app.js">`:

```html
<button id="settings-btn" aria-label="Settings">⚙</button>
<div id="settings-backdrop"></div>
<aside id="settings-drawer">
  <div class="settings-header">
    <span>Settings</span>
    <button id="settings-close">✕</button>
  </div>
  <div class="settings-body">
    <!-- populated by renderSettingsSliders() -->
  </div>
</aside>
```

---

## CSS Changes (`style.css`)

Additions only — no existing rules modified:

- `#settings-btn` — fixed top-right, subtle style matching dark theme
- `#settings-backdrop` — full-screen transparent overlay behind drawer
- `#settings-drawer` — slide-in panel, dark theme
- `#settings-drawer.open` — visible state
- `.settings-header` — title + close button row
- `.settings-body` — scrollable content area
- `.volume-row` — label + slider + value display per row
- `input[type=range]` — styled to match dark theme (webkit/moz)

---

## Out of Scope

- Per-pad mute/solo buttons
- Volume presets / save/load
- MIDI control
- Animations on the slider thumb
