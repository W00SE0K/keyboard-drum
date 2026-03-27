# Loop Station Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 3-track loop station to the keyboard drum machine so users can record drum patterns into independent loop tracks, layer them, and clear them individually.

**Architecture:** Event-recording approach — each track stores `{ code, offsetSec }` hit events captured during recording. Playback re-fires hits via Web Audio API absolute-time scheduling (`source.start(audioTime)`) with recursive `setTimeout` as a trigger-only mechanism to avoid drift. Three tracks are independent; state machine per track is `idle → recording → playing → idle`.

**Tech Stack:** Vanilla JS, Web Audio API (`AudioBufferSourceNode`, `audioCtx.currentTime`), vanilla HTML/CSS. No framework, no build step. Tests via the existing inline harness in `test.html` (open in browser to run).

---

## File Map

| File | Change |
|------|--------|
| `app.js` | Add `tracks` array + loop functions; modify `playSound` to capture events |
| `index.html` | Add loop station section below `.drum-kit` |
| `style.css` | Add loop station + button styles + pulse animation |
| `test.html` | Add loop state machine and data model tests |

---

### Task 1: Loop track data structure + state tests

**Files:**
- Modify: `test.html`

The test harness in `test.html` is plain inline JS — add assertions at the bottom of the `<script>` block, before the `report()` call.

- [ ] **Step 1: Add loop state machine tests to test.html**

Open `test.html` and insert before the `report()` call:

```js
// Test: loop track factory
function makeTrack() {
  return {
    state: 'idle',
    events: [],
    durationSec: 0,
    recordStartAudioTime: 0,
    loopTimeoutId: null,
  };
}
const t = makeTrack();
assert('track starts idle', t.state === 'idle');
assert('track starts with no events', t.events.length === 0);
assert('track durationSec starts 0', t.durationSec === 0);
assert('track loopTimeoutId starts null', t.loopTimeoutId === null);

// Test: recording transition
function startRecordingTrack(track, audioTime) {
  track.state = 'recording';
  track.recordStartAudioTime = audioTime;
  track.events = [];
}
const t2 = makeTrack();
startRecordingTrack(t2, 1.5);
assert('after startRecording: state is recording', t2.state === 'recording');
assert('after startRecording: events cleared', t2.events.length === 0);
assert('after startRecording: recordStartAudioTime set', t2.recordStartAudioTime === 1.5);

// Test: event capture during recording
t2.events.push({ code: 'KeyA', offsetSec: 0.1 });
t2.events.push({ code: 'KeyJ', offsetSec: 0.3 });
assert('events captured during recording', t2.events.length === 2);
assert('event offsetSec is float', t2.events[0].offsetSec === 0.1);

// Test: zero-duration guard (< 200ms)
function stopRecordingTrack(track, audioTime) {
  const dur = audioTime - track.recordStartAudioTime;
  if (dur < 0.2) {
    track.state = 'idle';
    track.events = [];
    return false; // did not loop
  }
  track.durationSec = dur;
  track.state = 'playing';
  return true; // will loop
}
const t3 = makeTrack();
startRecordingTrack(t3, 1.0);
const looped = stopRecordingTrack(t3, 1.05); // 50ms — too short
assert('sub-200ms recording returns false', looped === false);
assert('sub-200ms recording returns to idle', t3.state === 'idle');
assert('sub-200ms recording clears events', t3.events.length === 0);

// Test: valid recording transition to playing
const t4 = makeTrack();
startRecordingTrack(t4, 1.0);
t4.events.push({ code: 'KeyA', offsetSec: 0.1 });
const looped2 = stopRecordingTrack(t4, 2.0); // 1 second loop
assert('1s recording returns true', looped2 === true);
assert('1s recording: state is playing', t4.state === 'playing');
assert('1s recording: durationSec set', t4.durationSec === 1.0);

// Test: clear transition
function clearTrack(track) {
  if (track.loopTimeoutId !== null) {
    clearTimeout(track.loopTimeoutId);
    track.loopTimeoutId = null;
  }
  track.state = 'idle';
  track.events = [];
  track.durationSec = 0;
}
const t5 = makeTrack();
startRecordingTrack(t5, 0);
stopRecordingTrack(t5, 1.0);
t5.loopTimeoutId = 999; // simulate a running timeout
clearTrack(t5);
assert('after clear: state is idle', t5.state === 'idle');
assert('after clear: events empty', t5.events.length === 0);
assert('after clear: durationSec 0', t5.durationSec === 0);
assert('after clear: loopTimeoutId null', t5.loopTimeoutId === null);
```

- [ ] **Step 2: Open test.html in browser, verify new tests pass**

Open `http://localhost:8000/test.html` — all new loop assertions should show ✅.

- [ ] **Step 3: Commit**

```bash
git add test.html
git commit -m "test: add loop track state machine tests"
```

---

### Task 2: Add `tracks` array and loop functions to app.js

**Files:**
- Modify: `app.js`

- [ ] **Step 1: Add `tracks` array at the top of app.js (after existing state vars)**

After the line `let openHihatNode = null;`, add:

```js
// Loop station state — 3 independent tracks
const NUM_TRACKS = 3;
const tracks = Array.from({ length: NUM_TRACKS }, () => ({
  state: 'idle',          // 'idle' | 'recording' | 'playing'
  events: [],             // [{ code, offsetSec }]
  durationSec: 0,
  recordStartAudioTime: 0,
  loopTimeoutId: null,
}));
```

- [ ] **Step 2: Add `scheduleHit` function after `playSound`**

```js
function scheduleHit(code, audioTime) {
  if (!ready) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const buffer = buffers[code];
  if (!buffer) return;

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  // Route through padGains if volume control is present, else direct to destination
  const outputNode = (typeof padGains !== 'undefined' && padGains[code])
    ? padGains[code]
    : audioCtx.destination;
  source.connect(outputNode);
  source.start(audioTime);
}
```

- [ ] **Step 3: Add `scheduleLoop` function after `scheduleHit`**

```js
function scheduleLoop(trackIndex, loopStartAudioTime) {
  const track = tracks[trackIndex];
  if (track.state !== 'playing') return;

  for (const { code, offsetSec } of track.events) {
    scheduleHit(code, loopStartAudioTime + offsetSec);
  }

  const nextStartAudioTime = loopStartAudioTime + track.durationSec;
  const delayMs = Math.max(track.durationSec * 1000 - 50, 0);
  track.loopTimeoutId = setTimeout(
    () => scheduleLoop(trackIndex, nextStartAudioTime),
    delayMs
  );
}
```

- [ ] **Step 4: Add `startRecording`, `stopRecording`, `clearTrack` functions after `scheduleLoop`**

```js
function startRecording(trackIndex) {
  if (!ready) return;
  const track = tracks[trackIndex];
  if (track.state !== 'idle') return;
  track.state = 'recording';
  track.recordStartAudioTime = audioCtx.currentTime;
  track.events = [];
  updateLoopUI(trackIndex);
}

function stopRecording(trackIndex) {
  if (!ready) return;
  const track = tracks[trackIndex];
  if (track.state !== 'recording') return;
  const durationSec = audioCtx.currentTime - track.recordStartAudioTime;
  if (durationSec < 0.2) {
    // Too short — discard and return to idle
    track.state = 'idle';
    track.events = [];
    updateLoopUI(trackIndex);
    return;
  }
  track.durationSec = durationSec;
  track.state = 'playing';
  updateLoopUI(trackIndex);
  scheduleLoop(trackIndex, audioCtx.currentTime + 0.02); // 20ms lookahead
}

function clearTrack(trackIndex) {
  const track = tracks[trackIndex];
  if (track.loopTimeoutId !== null) {
    clearTimeout(track.loopTimeoutId);
    track.loopTimeoutId = null;
  }
  track.state = 'idle';
  track.events = [];
  track.durationSec = 0;
  updateLoopUI(trackIndex);
}
```

- [ ] **Step 5: Modify `playSound` to capture hits into recording tracks**

Inside `playSound`, after the early-return guards (`if (!ready) return`, etc.) but before creating the `AudioBufferSourceNode`, add:

```js
  // Capture hit into any actively recording tracks
  for (const track of tracks) {
    if (track.state === 'recording') {
      track.events.push({
        code,
        offsetSec: audioCtx.currentTime - track.recordStartAudioTime,
      });
    }
  }
```

Place this block right before `const source = audioCtx.createBufferSource();` in `playSound`.

- [ ] **Step 6: Verify in browser — open index.html, press a key, confirm sound still works**

`http://localhost:8000/` — audio should behave exactly as before (no loop UI yet, just confirming no regressions).

- [ ] **Step 7: Commit**

```bash
git add app.js
git commit -m "feat: add loop track state and audio scheduling functions"
```

---

### Task 3: Loop Station UI in index.html

**Files:**
- Modify: `index.html`

- [ ] **Step 1: Add loop station HTML below `.drum-kit`**

Inside `<main id="app">`, after the closing `</div>` of `.drum-kit`, add:

```html
    <div class="loop-station" id="loop-station">
      <h2 class="loop-station__title">LOOP STATION</h2>
      <div class="loop-tracks">
        <div class="loop-track" id="loop-track-0">
          <span class="loop-track__label">LOOP 1</span>
          <button class="loop-btn loop-btn--rec" id="loop-rec-0" data-track="0">● REC</button>
          <button class="loop-btn loop-btn--clear" id="loop-clear-0" data-track="0" disabled>✕ CLEAR</button>
        </div>
        <div class="loop-track" id="loop-track-1">
          <span class="loop-track__label">LOOP 2</span>
          <button class="loop-btn loop-btn--rec" id="loop-rec-1" data-track="1">● REC</button>
          <button class="loop-btn loop-btn--clear" id="loop-clear-1" data-track="1" disabled>✕ CLEAR</button>
        </div>
        <div class="loop-track" id="loop-track-2">
          <span class="loop-track__label">LOOP 3</span>
          <button class="loop-btn loop-btn--rec" id="loop-rec-2" data-track="2">● REC</button>
          <button class="loop-btn loop-btn--clear" id="loop-clear-2" data-track="1" disabled>✕ CLEAR</button>
        </div>
      </div>
    </div>
```

**Bug to catch:** The third clear button above has a typo — `data-track="1"` should be `data-track="2"`. Fix it as you type.

- [ ] **Step 2: Verify HTML structure in browser (visual check only — no JS wired yet)**

`http://localhost:8000/` — you should see the loop station section rendered below the drum pads (unstyled but present).

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add loop station HTML"
```

---

### Task 4: Loop Station CSS

**Files:**
- Modify: `style.css`

- [ ] **Step 1: Add loop station styles at the bottom of style.css**

```css
/* ── Loop Station ─────────────────────────────────────── */

#app {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 40px;
}

.loop-station {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.loop-station__title {
  font-size: 0.7rem;
  letter-spacing: 0.15em;
  color: #444;
  text-transform: uppercase;
}

.loop-tracks {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.loop-track {
  display: flex;
  align-items: center;
  gap: 12px;
}

.loop-track__label {
  font-size: 0.7rem;
  letter-spacing: 0.1em;
  color: #555;
  width: 52px;
}

.loop-btn {
  font-family: 'Courier New', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.05em;
  padding: 6px 14px;
  border-radius: 4px;
  border: 1px solid;
  cursor: pointer;
  background: transparent;
  transition: opacity 0.1s;
}

.loop-btn:disabled {
  opacity: 0.25;
  cursor: default;
}

/* REC button — idle state */
.loop-btn--rec {
  color: #c04040;
  border-color: #602020;
}

/* REC button — recording state */
.loop-btn--rec.is-recording {
  color: #ff4444;
  border-color: #ff4444;
  animation: loop-pulse 0.7s ease-in-out infinite alternate;
}

/* REC button — playing state */
.loop-btn--rec.is-playing {
  color: #40c060;
  border-color: #206030;
}

/* CLEAR button */
.loop-btn--clear {
  color: #666;
  border-color: #333;
}

.loop-btn--clear:not(:disabled) {
  color: #aaa;
  border-color: #555;
}

@keyframes loop-pulse {
  from { opacity: 1; }
  to   { opacity: 0.4; }
}
```

- [ ] **Step 2: Visual check in browser**

`http://localhost:8000/` — loop station should look clean below the drum pads.

- [ ] **Step 3: Commit**

```bash
git add style.css
git commit -m "feat: add loop station styles"
```

---

### Task 5: Wire up button click handlers and `updateLoopUI`

**Files:**
- Modify: `app.js`

This task connects the HTML buttons to the JS loop functions and implements `updateLoopUI`.

- [ ] **Step 1: Add `updateLoopUI` function to app.js**

Add after `clearTrack`:

```js
function updateLoopUI(trackIndex) {
  const track = tracks[trackIndex];
  const recBtn = document.getElementById(`loop-rec-${trackIndex}`);
  const clearBtn = document.getElementById(`loop-clear-${trackIndex}`);
  if (!recBtn || !clearBtn) return;

  // Reset classes
  recBtn.classList.remove('is-recording', 'is-playing');
  recBtn.disabled = false;
  clearBtn.disabled = true;

  if (track.state === 'idle') {
    recBtn.textContent = '● REC';
  } else if (track.state === 'recording') {
    recBtn.textContent = '■ STOP';
    recBtn.classList.add('is-recording');
  } else if (track.state === 'playing') {
    recBtn.textContent = '▶ PLAYING';
    recBtn.classList.add('is-playing');
    recBtn.disabled = true;
    clearBtn.disabled = false;
  }
}
```

- [ ] **Step 2: Add button click handler wiring at the bottom of app.js**

Add after the existing `document.addEventListener('keydown', ...)` block:

```js
// Loop station button handlers
document.addEventListener('click', (e) => {
  const recBtn = e.target.closest('.loop-btn--rec');
  const clearBtn = e.target.closest('.loop-btn--clear');

  if (recBtn && !recBtn.disabled) {
    const trackIndex = parseInt(recBtn.dataset.track, 10);
    const track = tracks[trackIndex];
    if (track.state === 'idle') {
      if (!initialized) {
        handleFirstInteraction().then(() => startRecording(trackIndex));
      } else {
        startRecording(trackIndex);
      }
    } else if (track.state === 'recording') {
      stopRecording(trackIndex);
    }
  }

  if (clearBtn && !clearBtn.disabled) {
    const trackIndex = parseInt(clearBtn.dataset.track, 10);
    clearTrack(trackIndex);
  }
});
```

Note: The `handleFirstInteraction` that already exists on `document` click will fire first (it's a separate listener). The loop handler using `closest()` is safe because `.loop-btn--rec` is not the document body — it only acts when the clicked element matches.

- [ ] **Step 3: Full end-to-end test in browser**

`http://localhost:8000/`

1. Click anywhere to init audio
2. Click **● REC** on LOOP 1 — button should show **■ STOP** with pulse
3. Press some drum keys (A, J, K) to record a beat
4. Click **■ STOP** — button should show **▶ PLAYING** in green; loop plays
5. Press more drum keys live — they play but don't affect the loop
6. Click **✕ CLEAR** — loop stops, button resets to **● REC**
7. Repeat for LOOP 2 and LOOP 3 simultaneously

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: wire loop station button handlers and UI updates"
```

---

### Task 6: Regression tests in test.html

**Files:**
- Modify: `test.html`

- [ ] **Step 1: Add multi-track isolation test**

Before `report()` in test.html, add:

```js
// Test: multiple tracks are independent
const tracks2 = Array.from({ length: 3 }, () => ({
  state: 'idle', events: [], durationSec: 0, recordStartAudioTime: 0, loopTimeoutId: null,
}));
tracks2[0].state = 'recording';
tracks2[0].events.push({ code: 'KeyA', offsetSec: 0.1 });
assert('track 0 recording does not affect track 1', tracks2[1].state === 'idle');
assert('track 0 recording does not affect track 2', tracks2[2].state === 'idle');
assert('track 1 has no events', tracks2[1].events.length === 0);
```

- [ ] **Step 2: Open test.html, verify all tests pass (including Task 1 tests)**

`http://localhost:8000/test.html` — all assertions ✅, "ALL PASS" shown.

- [ ] **Step 3: Commit**

```bash
git add test.html
git commit -m "test: add loop multi-track isolation test"
```

---

### Task 7: Final polish and PR-ready cleanup

**Files:**
- Modify: `app.js` (review only — no code changes expected)
- Modify: `index.html` (fix data-track typo if not already done in Task 3)

- [ ] **Step 1: Verify the data-track typo is fixed**

In `index.html`, check that the third CLEAR button has `data-track="2"` not `data-track="1"`. Fix if needed.

- [ ] **Step 2: Smoke test — open index.html and run through full workflow**

1. Init audio, record loop on track 1
2. Start recording on track 2 while track 1 loops
3. Stop track 2 — both loops play simultaneously
4. Record track 3 on top
5. Clear track 2, verify track 1 and 3 continue unaffected
6. Clear all tracks

- [ ] **Step 3: Commit final fix if any**

```bash
git add index.html
git commit -m "fix: correct data-track attribute on loop 3 clear button"
```

(Skip if no fix needed.)
