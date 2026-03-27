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
- **`padGains`** (`{ [code]: GainNode }`): one per PAD_DEFINITIONS entry including `Space`. Created in `init()` after `masterGain`. Default `gain.value = 1.0`. Each connected to `masterGain`.
- **Space aliasing**: `padGains['Space']` is set to the same `GainNode` instance as `padGains['KeyA']` (they share one node since both trigger `kick.wav`). This means `playSound('Space')` naturally routes through the same gain as `playSound('KeyA')`.

### `playSound()` change

```js
source.connect(padGains[code]);
// padGains[code] is already connected to masterGain → destination
```

### Slider → GainNode value mapping

Slider value (0–100 integer) maps to GainNode gain value (0.0–1.0). To avoid audible clicks when dragging, use `setTargetAtTime` instead of direct assignment:

```js
gainNode.gain.setTargetAtTime(sliderValue / 100, audioCtx.currentTime, 0.015);
// 15ms time constant: perceptually instant but click-free
```

### Initialization order

In `init()`, after creating GainNodes, call `initSettings()` (load localStorage + wire sliders) **before** setting `ready = true`. This ensures the gain chain is fully configured before any sound can play.

```
create AudioContext → create masterGain + padGains → initSettings() → ready = true
```

### AudioContext latency hint

Change AudioContext creation to:
```js
audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
```

---

## Settings Drawer UI

### Trigger

- **⚙ button** (`#settings-btn`): fixed top-right corner, small and subtle. Hidden (`class="hidden"`) until audio is initialized — revealed at end of `init()`. `z-index: 5` (below overlay `z-index: 10`).
- **`Tab` key**: toggles drawer. Handled in the existing `keydown` listener, placed before the `MAPPED_CODES` check. Always calls `e.preventDefault()` to suppress browser tab-cycling. Works even before audio is initialized (drawer is UI-only, no audio needed). Tab is not in `MAPPED_CODES` so it does not conflict with drum keys.
- **Click outside drawer**: closes drawer via backdrop click.

### Drawer structure (`#settings-drawer`)

```
position: fixed; right: 0; top: 0; height: 100vh; width: 280px;
background: #111; border-left: 1px solid #333;
transform: translateX(100%); transition: transform 0.25s ease;
z-index: 8; overflow-y: auto;
```

Open state: `#settings-drawer.open { transform: translateX(0); }`

Backdrop (`#settings-backdrop`): `position: fixed; inset: 0; z-index: 7; display: none`.
When drawer opens: backdrop displayed, click on it calls `toggleSettings()`.

### Drawer contents

```
[Settings header with ✕ close button]
─────────────────────
Master Volume
[range input 0–100, default 80]   80%
─────────────────────
A  Kick          [range input 0–100, default 100]   (code: KeyA)
S  Floor Tom     [range input 0–100, default 100]   (code: KeyS)
D  Mid Tom       [range input 0–100, default 100]   (code: KeyD)
F  High Tom      [range input 0–100, default 100]   (code: KeyF)
H  Ride          [range input 0–100, default 100]   (code: KeyH)
J  Snare         [range input 0–100, default 100]   (code: KeyJ)
K  Hi-hat ×      [range input 0–100, default 100]   (code: KeyK)
L  Hi-hat ~      [range input 0–100, default 100]   (code: KeyL)
;  Crash         [range input 0–100, default 100]   (code: Semicolon)
```

Each slider is keyed by `pad.code` (e.g., `'Semicolon'`), not by `pad.label`. Space is excluded from the slider list (it shares `KeyA`'s gain node and `KeyA`'s slider).

### localStorage persistence

Keys:
- `drum-master-volume` — integer 0–100, default 80
- `drum-pad-volume-${code}` — integer 0–100 per pad, 9 entries (Space excluded; uses `KeyA` value)

Loaded in `initSettings()`, called before `ready = true` in `init()`.
On each slider `input` event: update GainNode via `setTargetAtTime` + save integer to localStorage.

---

## JS Functions (new / modified)

| Function | Change |
|----------|--------|
| `init()` | Add `latencyHint: 'interactive'`, create `masterGain`, create `padGains` (with Space aliased to KeyA), call `initSettings()` before `ready = true`, reveal `#settings-btn` |
| `playSound()` | Connect `source → padGains[code]` instead of directly to destination |
| `initSettings()` | Load localStorage values, apply to GainNodes via `setTargetAtTime`, call `renderSettingsSliders()` |
| `renderSettingsSliders()` | Build master + per-pad slider DOM inside `.settings-body`; bind `input` events |
| `toggleSettings()` | Toggle `.open` class on `#settings-drawer` + toggle `#settings-backdrop` display |

Tab key handling addition to existing `keydown` listener:
```js
if (e.code === 'Tab') {
  e.preventDefault();
  toggleSettings();
  return;
}
```
Place this block before the `MAPPED_CODES.has(e.code)` check.

---

## HTML Changes (`index.html`)

Add before `<script src="app.js">`:

```html
<button id="settings-btn" class="hidden" aria-label="Settings">⚙</button>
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

- `#settings-btn` — fixed top-right (`top: 16px; right: 16px`), `z-index: 5`, subtle dark style
- `#settings-backdrop` — `position: fixed; inset: 0; z-index: 7; display: none`
- `#settings-drawer` — slide-in panel, `z-index: 8`, dark theme matching existing palette
- `#settings-drawer.open` — `transform: translateX(0)`
- `.settings-header` — flex row, title + close button
- `.settings-body` — padding, scrollable
- `.volume-row` — flex row: key label + sound name + slider + percentage value
- `input[type=range]` — webkit/moz styling to match dark theme

---

## Out of Scope

- Per-pad mute/solo buttons
- Volume presets / save/load
- MIDI control
- Animations on the slider thumb
- Reset-to-defaults button (can be added later)
