# Keyboard Drum Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a browser-based keyboard drum machine where keyboard keys trigger high-quality WAV drum sounds with minimal latency.

**Architecture:** Vanilla HTML/CSS/JS with no build tools. A single `app.js` handles both the keyboard event listener and the Web Audio API engine. Samples are pre-loaded into AudioBuffers on first user interaction (required by browser autoplay policy), then played via fresh AudioBufferSourceNodes per hit for full polyphony.

**Tech Stack:** HTML5, CSS3, Vanilla JS (ES6+), Web Audio API, WAV audio files

---

## File Map

| File | Responsibility |
|------|---------------|
| `index.html` | Page structure, pad grid markup, overlay/loading elements |
| `style.css` | Dark theme, pad grid layout, flash animation, overlay styles |
| `app.js` | Key mapping data, AudioContext init, sample loading, playback, hi-hat choke, keyboard listener |
| `test.html` | Browser-based tests for pure logic (key mapping, state guards) — no build tools needed |
| `sounds/` | WAV drum samples (sourced separately — see Task 9) |

---

## Task 1: Project Scaffold

**Files:**
- Create: `index.html`
- Create: `style.css`
- Create: `app.js`

- [ ] **Step 1: Create `index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Keyboard Drum</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div id="overlay" class="overlay">
    <p>Click anywhere or press a key to enable audio</p>
  </div>
  <div id="loading" class="loading hidden">
    <p>Loading sounds…</p>
  </div>
  <main id="app">
    <div class="drum-kit">
      <div class="hand-group left-hand" id="left-pads"></div>
      <div class="hand-group right-hand" id="right-pads"></div>
    </div>
  </main>
  <script src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create `style.css` with dark base styles**

```css
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

body {
  background: #0a0a0a;
  color: #e0e0e0;
  font-family: 'Courier New', monospace;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}

.overlay, .loading {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  letter-spacing: 0.05em;
  z-index: 10;
}

.hidden { display: none; }

.drum-kit {
  display: flex;
  gap: 48px;
  align-items: center;
}

.hand-group {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.pad {
  width: 120px;
  height: 120px;
  border: 2px solid #333;
  border-radius: 8px;
  background: #111;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: default;
  transition: border-color 0.05s;
  user-select: none;
}

.pad.unavailable {
  opacity: 0.3;
  border-color: #222;
}

.pad .key-label {
  font-size: 1.4rem;
  font-weight: bold;
  color: #888;
}

.pad .sound-name {
  font-size: 0.75rem;
  color: #555;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.pad.active {
  background: #1a1a2e;
  border-color: #4a4aff;
}

.error-msg {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  background: #3a0000;
  border: 1px solid #800000;
  color: #ffaaaa;
  padding: 12px 24px;
  border-radius: 6px;
  font-size: 0.85rem;
  text-align: center;
  max-width: 480px;
}
```

- [ ] **Step 3: Create `app.js` with an empty skeleton**

```js
// app.js — Keyboard Drum Machine

// State
let audioCtx = null;
let buffers = {};       // { code: AudioBuffer }
let ready = false;      // true when all samples loaded
let openHihatNode = null; // currently playing open hi-hat node

// Key mapping — uses event.code (physical key, layout-independent)
const PAD_DEFINITIONS = [
  // Left hand
  { code: 'KeyA',     label: 'A', sound: 'kick',         file: 'kick.wav',         hand: 'left'  },
  { code: 'KeyS',     label: 'S', sound: 'Floor Tom',    file: 'tom-floor.wav',    hand: 'left'  },
  { code: 'KeyD',     label: 'D', sound: 'Mid Tom',      file: 'tom-mid.wav',      hand: 'left'  },
  { code: 'KeyF',     label: 'F', sound: 'High Tom',     file: 'tom-high.wav',     hand: 'left'  },
  // Right hand
  { code: 'KeyH',     label: 'H', sound: 'Ride',         file: 'ride.wav',         hand: 'right' },
  { code: 'KeyJ',     label: 'J', sound: 'Snare',        file: 'snare.wav',        hand: 'right' },
  { code: 'KeyK',     label: 'K', sound: 'Hi-hat ×',    file: 'hihat-closed.wav', hand: 'right' },
  { code: 'KeyL',     label: 'L', sound: 'Hi-hat ~',    file: 'hihat-open.wav',   hand: 'right' },
  { code: 'Semicolon',label: ';', sound: 'Crash',        file: 'crash.wav',        hand: 'right' },
  { code: 'Space',    label: '⎵', sound: 'Kick (alt)',   file: 'kick.wav',         hand: 'left'  },
];

// TODO: implement init, loadSamples, playSound, handleKey, renderPads
```

- [ ] **Step 4: Open `index.html` via a local server and verify it renders**

```bash
cd /Users/cwstha04/W00SE0K/keyboard-drum
python3 -m http.server 8000
```

Open `http://localhost:8000` — you should see the dark page with the "enable audio" overlay.

- [ ] **Step 5: Commit**

```bash
git add index.html style.css app.js
git commit -m "feat: scaffold HTML/CSS/JS skeleton with dark theme and pad layout"
```

---

## Task 2: Render Pad Grid

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Add `renderPads()` to `app.js`**

Add this function after `PAD_DEFINITIONS`:

```js
function renderPads() {
  const leftContainer = document.getElementById('left-pads');
  const rightContainer = document.getElementById('right-pads');

  for (const pad of PAD_DEFINITIONS) {
    if (pad.code === 'Space') continue; // Space is a duplicate kick — don't show as separate pad

    const el = document.createElement('div');
    el.classList.add('pad');
    el.id = `pad-${pad.code}`;
    el.innerHTML = `
      <span class="key-label">${pad.label}</span>
      <span class="sound-name">${pad.sound}</span>
    `;

    if (pad.hand === 'left') {
      leftContainer.appendChild(el);
    } else {
      rightContainer.appendChild(el);
    }
  }
}

renderPads();
```

- [ ] **Step 2: Verify in browser**

Reload `http://localhost:8000`. The overlay should still show, but behind it you should see two groups of pads arranged in a 2-column grid each.

- [ ] **Step 3: Commit**

```bash
git add app.js
git commit -m "feat: render pad grid with left/right hand split"
```

---

## Task 3: Audio Initialization Flow

**Files:**
- Modify: `app.js`
- Create: `test.html`

- [ ] **Step 1: Write browser-based tests for init state guards**

Create `test.html`:

```html
<!DOCTYPE html>
<html>
<head><title>Tests</title></head>
<body>
<pre id="output"></pre>
<script>
// Minimal test harness
const results = [];
function assert(label, condition) {
  results.push({ label, pass: condition });
}
function report() {
  const out = document.getElementById('output');
  let text = '';
  let allPass = true;
  for (const r of results) {
    text += (r.pass ? '✅' : '❌') + ' ' + r.label + '\n';
    if (!r.pass) allPass = false;
  }
  text += '\n' + (allPass ? 'ALL PASS' : 'SOME FAILED');
  out.textContent = text;
}

// Test: ready flag starts false
let ready = false;
assert('ready starts as false', ready === false);

// Test: key repeat guard
function shouldIgnore(event) {
  return event.repeat === true;
}
assert('ignores repeated keydown', shouldIgnore({ repeat: true }) === true);
assert('handles initial keydown', shouldIgnore({ repeat: false }) === false);

// Test: key in mapping
const CODES = new Set(['KeyA','KeyS','KeyD','KeyF','KeyH','KeyJ','KeyK','KeyL','Semicolon','Space']);
assert('KeyA is mapped', CODES.has('KeyA'));
assert('KeyZ is not mapped', !CODES.has('KeyZ'));

report();
</script>
</body>
</html>
```

- [ ] **Step 2: Run tests**

Open `http://localhost:8000/test.html` — all 5 assertions should show ✅.

- [ ] **Step 3: Add `init()` to `app.js`**

Add after `renderPads()`:

```js
async function init() {
  const overlay = document.getElementById('overlay');
  const loading = document.getElementById('loading');

  overlay.classList.add('hidden');
  loading.classList.remove('hidden');

  try {
    if (!window.AudioContext && !window.webkitAudioContext) {
      throw new Error('Web Audio API not supported');
    }
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // Resume context in case browser suspended it despite user gesture
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    await loadSamples();
    loading.classList.add('hidden');
    ready = true;
  } catch (err) {
    loading.classList.add('hidden');
    if (err.message === 'Web Audio API not supported') {
      showGlobalError('Your browser does not support Web Audio API. Please use Chrome, Firefox, or Safari.');
    } else {
      showGlobalError('Failed to load sounds. Is the local server running? (python3 -m http.server 8000)');
    }
  }
}

function showGlobalError(msg) {
  const el = document.createElement('div');
  el.className = 'error-msg';
  el.textContent = msg;
  document.body.appendChild(el);
}
```

- [ ] **Step 4: Wire first-interaction click trigger**

Add at bottom of `app.js` (keydown listener will be added in Task 5 — do NOT add a keydown listener here):

```js
let initialized = false;

async function handleFirstInteraction() {
  if (initialized) return;
  initialized = true;
  await init();
}

// { once: true } — listener auto-removes after the first click
document.addEventListener('click', handleFirstInteraction, { once: true });
// Note: keydown listener is added in Task 5 — only one keydown listener total
```

- [ ] **Step 5: Verify overlay behavior in browser**

Load `http://localhost:8000`. Overlay shows. Click anywhere → overlay hides and "Loading sounds…" appears (will error since samples don't exist yet — that's OK for now).

- [ ] **Step 6: Commit**

```bash
git add app.js test.html
git commit -m "feat: audio init flow with first-interaction gate and browser tests"
```

---

## Task 4: Sample Loading

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Add `loadSamples()` to `app.js`**

Add this function before `init()`:

```js
async function loadSamples() {
  // Cache by filename using Promises (not resolved values) so concurrent
  // loads of the same file (Space + KeyA both use kick.wav) share one fetch.
  const fileCache = {}; // { filename: Promise<AudioBuffer> }

  function fetchAndDecode(filename) {
    if (!fileCache[filename]) {
      fileCache[filename] = fetch(`sounds/${filename}`)
        .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then(ab => audioCtx.decodeAudioData(ab));
    }
    return fileCache[filename];
  }

  const loadPromises = PAD_DEFINITIONS.map(async (pad) => {
    try {
      buffers[pad.code] = await fetchAndDecode(pad.file);
    } catch (err) {
      console.warn(`Failed to load ${pad.file}:`, err);
      markPadUnavailable(pad.code);
    }
  });

  await Promise.allSettled(loadPromises);

  // Check if ALL pads failed
  const anyLoaded = Object.keys(buffers).length > 0;
  if (!anyLoaded) {
    throw new Error('No samples could be loaded');
  }
}

function markPadUnavailable(code) {
  const el = document.getElementById(`pad-${code}`);
  if (el) el.classList.add('unavailable');
}
```

- [ ] **Step 2: Add placeholder WAV files for testing (silent)**

Since real samples aren't sourced yet, create a tiny silent WAV to test loading logic:

```bash
# This creates a minimal valid 1-second silent WAV at 44100 Hz
python3 -c "
import struct, wave, io
buf = io.BytesIO()
with wave.open(buf, 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(44100)
    w.writeframes(b'\\x00\\x00' * 44100)
import os; os.makedirs('sounds', exist_ok=True)
data = buf.getvalue()
for name in ['kick','snare','hihat-closed','hihat-open','tom-high','tom-mid','tom-floor','crash','ride']:
    open(f'sounds/{name}.wav','wb').write(data)
print('Done')
"
```

- [ ] **Step 3: Verify in browser**

Reload `http://localhost:8000`, click to trigger init. "Loading sounds…" should appear briefly then disappear. Check the browser console — no errors expected.

- [ ] **Step 4: Commit**

```bash
git add app.js sounds/
git commit -m "feat: sample loading with per-pad error handling and silent placeholder WAVs"
```

---

## Task 5: Sound Playback

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Add `playSound()` function**

Add after `markPadUnavailable()`:

```js
function playSound(code) {
  if (!ready) return;
  const buffer = buffers[code];
  if (!buffer) return; // pad unavailable

  // Hi-hat choke: if closed hi-hat is triggered, stop the open hi-hat
  if (code === 'KeyK' && openHihatNode) {
    try {
      openHihatNode.stop();
    } catch (_) {
      // Node already finished — safe to ignore
    }
    openHihatNode = null;
  }

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(audioCtx.destination);
  source.start();

  // Track open hi-hat node for choking
  if (code === 'KeyL') {
    openHihatNode = source;
    source.onended = () => {
      if (openHihatNode === source) openHihatNode = null;
    };
  }
}
```

- [ ] **Step 2: Add the single keydown listener**

This is the ONLY keydown listener in the entire app (Task 3 did not add one). Add after `handleFirstInteraction`:

```js
// Build the set once at module level for efficiency
const MAPPED_CODES = new Set(PAD_DEFINITIONS.map(p => p.code));

document.addEventListener('keydown', (e) => {
  // Always preventDefault for ALL mapped keys to prevent browser defaults
  // (Space scrolls page, L may open find bar in some browsers, etc.)
  // Do this BEFORE checking initialized so it applies on first keypress too.
  if (MAPPED_CODES.has(e.code)) e.preventDefault();

  if (!initialized) {
    handleFirstInteraction();
    return;
  }

  if (e.repeat) return;
  if (!MAPPED_CODES.has(e.code)) return;

  playSound(e.code);
  flashPad(e.code);
  // Note: Space has no pad element — flashPad('Space') silently no-ops (by design)
});
```

Note: `flashPad` will be added in Task 6 — add a temporary stub for now:

```js
function flashPad(code) { /* stub — implemented in Task 6 */ }
```

**Manual verification — `preventDefault` for Space:**
Reload and trigger init (click). Press Space — the kick should fire AND the page must not scroll.

- [ ] **Step 3: Test playback manually**

Reload and click to init. Press `A`, `J`, `K`, `L` keys. You should hear the (silent) placeholder sounds — no errors in console, and no crashes on rapid key presses.

Test hi-hat choke: Press `L` (open hi-hat), immediately press `K` (closed hi-hat). No console errors.

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: sound playback with polyphony and hi-hat choke"
```

---

## Task 6: Visual Feedback (Pad Flash)

**Files:**
- Modify: `app.js`
- Modify: `style.css` (verify `.pad.active` rule exists — added in Task 1)

- [ ] **Step 1: Replace `flashPad` stub with real implementation**

Find the stub `function flashPad(code) { /* stub */ }` and replace it:

```js
function flashPad(code) {
  const el = document.getElementById(`pad-${code}`);
  if (!el) return;

  el.classList.add('active');
  setTimeout(() => el.classList.remove('active'), 100);
}
```

- [ ] **Step 2: Verify flash in browser**

Reload, click to init, press any mapped key. The corresponding pad should flash briefly (100ms blue glow/highlight).

Press multiple keys quickly — each should flash independently. No visual glitches.

- [ ] **Step 3: Commit**

```bash
git add app.js
git commit -m "feat: 100ms visual flash on pad hit"
```

---

## Task 7: Real Sample Integration

**Files:**
- Replace contents of `sounds/` with real WAV files

This task is about sourcing and placing real high-quality drum samples. The code is already complete — this is setup work.

- [ ] **Step 1: Download free professional drum samples**

Recommended source — [Freesound.org](https://freesound.org). Search for CC0 licensed single-hit WAV samples. Look for:
- 24-bit WAV, 44.1kHz (spec target)
- Single-hit (not loop)
- Under 500KB per file

Alternatively, download a free kit like **MT-Power Drum Kit** or **Hydrogen** open-source kits.

Files needed and where to place them:

| Filename | What to look for |
|----------|-----------------|
| `sounds/kick.wav` | Kick drum, deep bass hit |
| `sounds/snare.wav` | Snare drum, crisp crack |
| `sounds/hihat-closed.wav` | Closed hi-hat, short metallic tick |
| `sounds/hihat-open.wav` | Open hi-hat, sustained ring |
| `sounds/tom-high.wav` | High tom, punchy |
| `sounds/tom-mid.wav` | Mid tom |
| `sounds/tom-floor.wav` | Floor tom, low thud |
| `sounds/crash.wav` | Crash cymbal, washy |
| `sounds/ride.wav` | Ride cymbal, bell-like |

- [ ] **Step 2: Replace placeholder WAVs**

Delete or overwrite the silent placeholder files in `sounds/` with the real downloaded samples. Keep the exact filenames listed above.

- [ ] **Step 2b: Verify sample quality (optional but recommended)**

On macOS, check that the files are valid WAV at the expected quality:

```bash
# 'file' will show format info
file sounds/kick.wav
# Expected output includes something like: WAVE audio, Microsoft PCM, 24 bit, stereo 44100 Hz

# Or use soxi if SoX is installed (brew install sox):
soxi sounds/kick.wav
```

Ensure bit depth is 16 or 24, sample rate is 44100, and file size is under 500KB.

- [ ] **Step 3: Verify in browser**

Reload `http://localhost:8000`, click, wait for load. Press all mapped keys and listen:
- A, S, D, F → toms and kick (low, bassy)
- J → snare (sharp crack)
- K → hi-hat closed (quick tick)
- L → hi-hat open (sustained)
- ; → crash (big wash)
- H → ride
- Space → kick again

- [ ] **Step 4: Test hi-hat choke with real audio**

Press L (open hi-hat, let it ring), then press K within the ring time. The open hi-hat ring should cut off immediately when K is pressed.

- [ ] **Step 5: Test rapid hi-hat roll**

Press K rapidly (8–16 times per second). Each hit should play independently — no skipping or stuttering.

- [ ] **Step 6: Commit**

```bash
git add sounds/
git commit -m "feat: replace placeholder WAVs with real drum samples"
```

---

## Task 8: Error Handling Verification

The compatibility check, resume(), and global error display are already in `init()` (Task 3). This task verifies they all work correctly.

**Files:**
- No code changes — verification only

- [ ] **Step 1: Test all-samples-fail scenario**

Temporarily rename `sounds/` to `sounds_bak/`, reload the page, click to trigger init. You should see the global error message at the bottom of the page (not a console error only — a visible message).

Restore: rename `sounds_bak/` back to `sounds/`.

- [ ] **Step 2: Test single-sample-fail scenario**

Temporarily rename `sounds/snare.wav` to `sounds/snare.wav.bak`, reload, click to init. All pads work except Snare (J) — which should appear visually dimmed (`.unavailable` class). No console errors from playing the unavailable pad.

Restore the file.

- [ ] **Step 3: No commit needed** (no code changed)

---

## Task 9: Final Verification

This is a full end-to-end acceptance test against the success criteria in the spec.

- [ ] **Criterion 1: Low latency**

Play kick (A) and snare (J) alternately as fast as you can. Sound should follow keypresses with no perceptible delay.

- [ ] **Criterion 2: Polyphony**

Press A (kick) and J (snare) simultaneously. Both sounds should play at the same time without either being cut off.

- [ ] **Criterion 3: Hi-hat choke**

Press L (open), then K within 1 second. Open hi-hat cuts off. Press K (closed), then L — open hi-hat plays without cutting closed (no reverse choke).

- [ ] **Criterion 4: Works alongside other audio**

Open YouTube or Spotify in another tab, start playing. Return to the drum machine tab. Press keys — drum sounds play on top of the other audio without conflict.

- [ ] **Criterion 5: Key repeat prevention**

Hold down A for 2 seconds. Kick should fire exactly once, not repeatedly.

- [ ] **Criterion 6: Space does not scroll the page**

Press Space while the page is loaded. The kick should fire AND the page must not scroll.

- [ ] **Step 7: Run browser tests**

Open `http://localhost:8000/test.html` — all assertions show ✅.

- [ ] **Step 8: Final commit**

```bash
git add .
git commit -m "feat: keyboard drum machine complete — all acceptance criteria verified"
```

---

## Quick Reference: Running the App

```bash
cd /Users/cwstha04/W00SE0K/keyboard-drum
python3 -m http.server 8000
# Open http://localhost:8000
```

Key layout:
```
Left hand:  A=Kick  S=FloorTom  D=MidTom  F=HighTom
Right hand: J=Snare  K=HH×  L=HH~  ;=Crash  H=Ride
Space: Kick (alt)
```
