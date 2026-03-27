# Volume Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a master volume slider and per-pad volume sliders in a side settings drawer that slides in from the right without changing the existing drum pad UI.

**Architecture:** Two `GainNode`s inserted between `AudioBufferSourceNode` and `audioCtx.destination`: a per-pad gain and a shared master gain. A settings drawer (off-canvas panel) is toggled via `Tab` key or a ⚙ button. Slider values persist to `localStorage` and are restored on init. All changes are additive — no existing CSS or JS is removed.

**Tech Stack:** HTML5, CSS3, Vanilla JS (ES6+), Web Audio API (`GainNode`), `localStorage`

---

## File Map

| File | Change |
|------|--------|
| `index.html` | Add: `#settings-btn`, `#settings-backdrop`, `#settings-drawer` before `<script>` |
| `style.css` | Add: settings drawer styles (additions only, no existing rules touched) |
| `app.js` | Add state vars; modify `init()` and `playSound()`; add `initSettings`, `renderSettingsSliders`, `toggleSettings` |
| `test.html` | Add: volume logic assertions |

---

## Task 1: HTML Structure + CSS Styles

**Files:**
- Modify: `index.html`
- Modify: `style.css`

- [ ] **Step 1: Add settings HTML to `index.html`**

Insert the following block immediately before `<script src="app.js"></script>` (line 22):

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

- [ ] **Step 2: Add settings styles to the end of `style.css`**

```css
/* ── Settings button ───────────────────────────────────── */
#settings-btn {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 5;
  background: transparent;
  border: 1px solid #333;
  color: #555;
  font-size: 1rem;
  width: 32px;
  height: 32px;
  border-radius: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.1s, color 0.1s;
}

#settings-btn:hover {
  border-color: #666;
  color: #888;
}

/* ── Backdrop ──────────────────────────────────────────── */
#settings-backdrop {
  position: fixed;
  inset: 0;
  z-index: 7;
  display: none;
}

/* ── Drawer ────────────────────────────────────────────── */
#settings-drawer {
  position: fixed;
  right: 0;
  top: 0;
  height: 100vh;
  width: 280px;
  background: #111;
  border-left: 1px solid #333;
  transform: translateX(100%);
  transition: transform 0.25s ease;
  z-index: 8;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

#settings-drawer.open {
  transform: translateX(0);
}

.settings-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid #222;
  font-size: 0.85rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #666;
  flex-shrink: 0;
}

#settings-close {
  background: transparent;
  border: none;
  color: #555;
  font-size: 1rem;
  cursor: pointer;
  padding: 4px 8px;
}

#settings-close:hover {
  color: #888;
}

.settings-body {
  padding: 16px;
  flex: 1;
}

.volume-section-title {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #444;
  margin-bottom: 8px;
}

.volume-divider {
  border: none;
  border-top: 1px solid #222;
  margin: 16px 0;
}

.volume-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.volume-row .pad-key {
  font-size: 0.75rem;
  color: #666;
  font-weight: bold;
  width: 14px;
  flex-shrink: 0;
}

.volume-row .pad-name {
  font-size: 0.65rem;
  color: #444;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.volume-row input[type=range] {
  flex: 2;
  -webkit-appearance: none;
  appearance: none;
  height: 2px;
  background: #333;
  border-radius: 1px;
  outline: none;
  cursor: pointer;
}

.volume-row input[type=range]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #4a4aff;
  cursor: pointer;
}

.volume-row input[type=range]::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #4a4aff;
  cursor: pointer;
  border: none;
}

.volume-row .vol-value {
  font-size: 0.65rem;
  color: #444;
  width: 28px;
  text-align: right;
  flex-shrink: 0;
}
```

- [ ] **Step 3: Verify structure in browser (static check)**

Start server if not running: `python3 -m http.server 8000`

Open `http://localhost:8000`. Verify:
- ⚙ button is NOT visible (hidden class)
- Drawer is not visible (off-screen)
- Backdrop is not visible
- Existing drum UI is exactly as before

- [ ] **Step 4: Commit**

```bash
git add index.html style.css
git commit -m "feat: add settings drawer HTML and CSS"
```

---

## Task 2: GainNode Audio Chain

**Files:**
- Modify: `app.js`
- Modify: `test.html`

- [ ] **Step 1: Add state variables to `app.js`**

After line 7 (`let openHihatNode = null;`), add:

```js
let masterGain = null;
let padGains = {};   // { code: GainNode } — Space aliased to KeyA
```

- [ ] **Step 2: Modify `init()` — latencyHint + gain node creation**

Find this line in `init()`:
```js
audioCtx = new (window.AudioContext || window.webkitAudioContext)();
```

Replace with:
```js
audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
```

Then find the block after `await audioCtx.resume()` (just before `await loadSamples()`). Add the gain node setup immediately before `await loadSamples()`:

```js
    // Create master gain node
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.8;
    masterGain.connect(audioCtx.destination);

    // Create per-pad gain nodes (Space aliased to KeyA)
    for (const pad of PAD_DEFINITIONS) {
      if (pad.code === 'Space') continue;
      const g = audioCtx.createGain();
      g.gain.value = 1.0;
      g.connect(masterGain);
      padGains[pad.code] = g;
    }
    padGains['Space'] = padGains['KeyA'];
```

- [ ] **Step 3: Modify `playSound()` — route through padGains**

Find in `playSound()`:
```js
  source.connect(audioCtx.destination);
```

Replace with:
```js
  source.connect(padGains[code]);
```

- [ ] **Step 4: Add tests to `test.html`**

Find the `report();` call at the end of the `<script>` block in `test.html`. Add these assertions before `report()`:

```js
// Test: gain slider math
function sliderToGain(v) { return v / 100; }
assert('slider 0 → gain 0.0',   sliderToGain(0)   === 0.0);
assert('slider 50 → gain 0.5',  sliderToGain(50)  === 0.5);
assert('slider 80 → gain 0.8',  sliderToGain(80)  === 0.8);
assert('slider 100 → gain 1.0', sliderToGain(100) === 1.0);

// Test: localStorage key names
function masterKey()  { return 'drum-master-volume'; }
function padKey(code) { return `drum-pad-volume-${code}`; }
assert('master localStorage key', masterKey() === 'drum-master-volume');
assert('pad localStorage key (KeyA)', padKey('KeyA') === 'drum-pad-volume-KeyA');
assert('pad localStorage key (Semicolon)', padKey('Semicolon') === 'drum-pad-volume-Semicolon');
```

- [ ] **Step 5: Open `http://localhost:8000/test.html` — all assertions pass**

Expected: all existing assertions + 7 new ones all show ✅, "ALL PASS"

- [ ] **Step 6: Verify audio still works in browser**

Reload `http://localhost:8000`, click to init. Press keys — sounds play. No console errors.

- [ ] **Step 7: Commit**

```bash
git add app.js test.html
git commit -m "feat: GainNode audio chain with latencyHint and per-pad/master volume nodes"
```

---

## Task 3: initSettings + renderSettingsSliders

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Add `initSettings()` function**

Add this function after `markPadUnavailable()` in `app.js`:

```js
function initSettings() {
  const masterVal = parseInt(localStorage.getItem('drum-master-volume') ?? '80', 10);
  masterGain.gain.setTargetAtTime(masterVal / 100, audioCtx.currentTime, 0.015);

  for (const pad of PAD_DEFINITIONS) {
    if (pad.code === 'Space') continue;
    const val = parseInt(localStorage.getItem(`drum-pad-volume-${pad.code}`) ?? '100', 10);
    padGains[pad.code].gain.setTargetAtTime(val / 100, audioCtx.currentTime, 0.015);
  }

  renderSettingsSliders();
}
```

- [ ] **Step 2: Add `renderSettingsSliders()` function**

Add immediately after `initSettings()`:

```js
function renderSettingsSliders() {
  const body = document.querySelector('.settings-body');
  body.innerHTML = '';

  // Master volume
  const masterTitle = document.createElement('div');
  masterTitle.className = 'volume-section-title';
  masterTitle.textContent = 'Master Volume';
  body.appendChild(masterTitle);

  const masterRow = document.createElement('div');
  masterRow.className = 'volume-row';
  const masterVal = parseInt(localStorage.getItem('drum-master-volume') ?? '80', 10);
  masterRow.innerHTML = `
    <input type="range" min="0" max="100" value="${masterVal}" id="slider-master">
    <span class="vol-value">${masterVal}%</span>
  `;
  body.appendChild(masterRow);

  const masterSlider = masterRow.querySelector('input');
  const masterValEl = masterRow.querySelector('.vol-value');
  masterSlider.addEventListener('input', () => {
    const v = parseInt(masterSlider.value, 10);
    masterGain.gain.setTargetAtTime(v / 100, audioCtx.currentTime, 0.015);
    masterValEl.textContent = `${v}%`;
    localStorage.setItem('drum-master-volume', String(v));
  });

  const divider = document.createElement('hr');
  divider.className = 'volume-divider';
  body.appendChild(divider);

  // Per-pad sliders (Space excluded)
  for (const pad of PAD_DEFINITIONS) {
    if (pad.code === 'Space') continue;
    const val = parseInt(localStorage.getItem(`drum-pad-volume-${pad.code}`) ?? '100', 10);
    const row = document.createElement('div');
    row.className = 'volume-row';
    row.innerHTML = `
      <span class="pad-key">${pad.label}</span>
      <span class="pad-name">${pad.sound}</span>
      <input type="range" min="0" max="100" value="${val}">
      <span class="vol-value">${val}%</span>
    `;
    body.appendChild(row);

    const slider = row.querySelector('input');
    const valEl = row.querySelector('.vol-value');
    slider.addEventListener('input', () => {
      const v = parseInt(slider.value, 10);
      padGains[pad.code].gain.setTargetAtTime(v / 100, audioCtx.currentTime, 0.015);
      valEl.textContent = `${v}%`;
      localStorage.setItem(`drum-pad-volume-${pad.code}`, String(v));
    });
  }
}
```

- [ ] **Step 3: Wire `initSettings()` into `init()` — before `ready = true`**

Find in `init()`:
```js
    await loadSamples();
    loading.classList.add('hidden');
    ready = true;
```

Replace with:
```js
    await loadSamples();
    initSettings();
    loading.classList.add('hidden');
    ready = true;
    document.getElementById('settings-btn').classList.remove('hidden');
```

- [ ] **Step 4: Verify in browser**

Reload, click to init. After sounds load:
- ⚙ button appears top-right
- Drag master slider — volume changes in real time
- Drag per-pad slider (e.g., Kick) — only that pad's volume changes
- Reload — slider values are restored from localStorage

- [ ] **Step 5: Commit**

```bash
git add app.js
git commit -m "feat: initSettings and renderSettingsSliders with localStorage persistence"
```

---

## Task 4: toggleSettings + All Interactions

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Add `toggleSettings()` function**

Add after `renderSettingsSliders()`:

```js
function toggleSettings() {
  const drawer = document.getElementById('settings-drawer');
  const backdrop = document.getElementById('settings-backdrop');
  const isOpen = drawer.classList.toggle('open');
  backdrop.style.display = isOpen ? 'block' : 'none';
}
```

- [ ] **Step 2: Wire button + backdrop event listeners**

Add at the bottom of `app.js` (after the `keydown` listener):

```js
document.getElementById('settings-btn').addEventListener('click', toggleSettings);
document.getElementById('settings-close').addEventListener('click', toggleSettings);
document.getElementById('settings-backdrop').addEventListener('click', toggleSettings);
```

- [ ] **Step 3: Add Tab key handler to existing `keydown` listener**

Find the existing `keydown` listener. It starts with:
```js
document.addEventListener('keydown', (e) => {
  // Always preventDefault for ALL mapped keys...
  if (MAPPED_CODES.has(e.code)) e.preventDefault();
```

Add the Tab handler as the first thing inside the listener (before the `MAPPED_CODES` check):

```js
document.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') {
    e.preventDefault();
    toggleSettings();
    return;
  }

  // Always preventDefault for ALL mapped keys...
  if (MAPPED_CODES.has(e.code)) e.preventDefault();
  // ... rest unchanged
```

- [ ] **Step 4: Full end-to-end verification**

Reload `http://localhost:8000`, click to init.

**Test toggle:**
- Press `Tab` → drawer slides in from right ✓
- Press `Tab` again → drawer slides out ✓
- Click ⚙ button → drawer opens ✓
- Click ✕ → drawer closes ✓
- Click outside (backdrop) → drawer closes ✓

**Test that Tab doesn't trigger drum:**
- With drawer closed, press `Tab` → no sound, drawer opens ✓

**Test pre-init Tab:**
- Hard-reload (Cmd+Shift+R), do NOT click — overlay is showing
- Press `Tab` → drawer slides in (no audio needed) ✓

**Test volume persistence:**
- Drag Master Volume to 50%, Kick to 30%
- Hard-reload, click to init
- Open drawer → sliders still at 50% and 30% ✓
- Kick sounds quieter than other pads ✓

**Test Space key uses Kick volume:**
- Set Kick slider to 10%
- Press `A` (Kick) → quiet ✓
- Press `Space` (alt Kick) → same quiet level ✓

**Test hi-hat choke still works:**
- Press `L` (open hi-hat), immediately press `K` (closed) → open cuts off ✓

- [ ] **Step 5: Run `test.html`**

Open `http://localhost:8000/test.html` — all assertions show ✅ "ALL PASS"

- [ ] **Step 6: Commit**

```bash
git add app.js
git commit -m "feat: toggleSettings with Tab key, gear button, close button, and backdrop"
```
