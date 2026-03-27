# Loop Feature — Design Spec

**Date:** 2026-03-27
**Status:** Approved

---

## Overview

Add a loop station feature to the keyboard drum machine, modeled after hardware loop pedals (e.g., Boss RC series) used by live performers and beatmakers. Users can record drum patterns into one of three independent loop tracks, then layer them together while continuing to play live.

---

## Goals

- Record a drum pattern into a loop track with a single click
- Automatically determine loop length based on when the user stops recording
- Play back loops continuously and independently per track
- Layer up to 3 independent loop tracks simultaneously
- Clear any individual track to re-record
- Mouse-driven UI — no additional keyboard shortcuts required for loop controls

## Non-Goals

- Overdub (adding to an existing playing loop)
- BPM quantization / tempo snap
- Export / save loops
- More than 3 tracks
- Cancel / abandon recording without producing a loop — *except* the automatic discard of accidental sub-200ms recordings (which silently returns to idle; this is the only permitted `recording → idle` path)

---

## Data Model

Each loop track holds:

```js
{
  state: 'idle' | 'recording' | 'playing',
  events: [{ code: string, offsetSec: number }],  // offsetSec is a float (sub-ms precision)
  durationSec: number,         // set when recording stops; 0 while idle/recording
  recordStartAudioTime: number, // audioCtx.currentTime at recording start
  loopTimeoutId: number | null, // single timeout ID for next iteration pre-schedule
}
```

Three tracks stored in a module-level array: `tracks[0..2]`.

Note: `offsetSec` (not `offsetMs`) is stored as seconds matching Web Audio API precision. Only one timeout is live at a time per track (not an array), since each `scheduleLoop` call replaces the previous one.

---

## State Machine (per track)

```
idle
 └─[REC clicked]  → recording
                     └─[REC clicked]  → playing
                                         └─[CLEAR clicked] → idle
```

There is **no recording → idle escape**: once recording starts, the user must click STOP and then CLEAR. This is intentional — consistent with hardware loop pedal behavior.

### Transitions

**idle → recording**
- Set `recordStartAudioTime = audioCtx.currentTime`
- Set `events = []`
- Update button UI: REC shows "■ STOP" with pulse animation

**recording → playing**
- Compute `durationSec = audioCtx.currentTime - recordStartAudioTime`
- Guard: if `durationSec < 0.2` (200ms), treat as no-op, return to idle (too short to be useful)
- Call `scheduleLoop(trackIndex, audioCtx.currentTime + 0.02)` — 20ms lookahead so first-iteration hits are not in the past
- Update button UI: REC shows "▶ PLAYING" (disabled), CLEAR becomes active

**playing → idle (clear)**
- Call `clearTimeout(track.loopTimeoutId)`, set `track.loopTimeoutId = null`
- Reset `events = []`, `durationSec = 0`
- Update button UI: REC back to "● REC", CLEAR disabled
- Note: audio nodes already dispatched to the Web Audio graph for the current iteration will play out (short drum hits, negligible tail). This is expected behavior.

---

## Core Functions

### `scheduleHit(code, audioTime)`

Creates and fires a single drum hit scheduled to play at `audioTime` on the Web Audio clock.

```js
function scheduleHit(code, audioTime) {
  if (!ready) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const buffer = buffers[code];
  if (!buffer) return;  // unavailable pad — skip silently

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;

  // Signal chain: follow volume control routing if padGains exists,
  // otherwise connect directly to destination.
  // When the volume control feature is implemented (padGains + masterGain),
  // this must be: source.connect(padGains[code])
  // For now (no volume control): source.connect(audioCtx.destination)
  const outputNode = (typeof padGains !== 'undefined' && padGains[code])
    ? padGains[code]
    : audioCtx.destination;
  source.connect(outputNode);

  source.start(audioTime);
}
```

Hi-hat choke is **not applied** for scheduled hits (looped playback). Open hi-hat tails from looped hits will not be choked by subsequent looped closed hi-hat hits. This is acceptable for v1.

### `scheduleLoop(trackIndex, loopStartAudioTime)`

Schedules all hits for one loop iteration and pre-schedules itself for the next.

```js
function scheduleLoop(trackIndex, loopStartAudioTime) {
  const track = tracks[trackIndex];
  if (track.state !== 'playing') return;

  for (const { code, offsetSec } of track.events) {
    scheduleHit(code, loopStartAudioTime + offsetSec);
  }

  const nextStartAudioTime = loopStartAudioTime + track.durationSec;
  const lookaheadMs = 50; // fire this many ms before the next iteration starts
  const delayMs = (track.durationSec * 1000) - lookaheadMs;

  track.loopTimeoutId = setTimeout(
    () => scheduleLoop(trackIndex, nextStartAudioTime),
    Math.max(delayMs, 0)
  );
}
```

`nextStartAudioTime` accumulates in audio-clock space (not wall-clock), so timing does not drift over many iterations.

### `startRecording(trackIndex)` / `stopRecording(trackIndex)` / `clearTrack(trackIndex)`

Implement the three state transitions above. Called from button click handlers.

---

## Integrating with `playSound`

When any track is in `recording` state, `playSound(code)` must additionally record the hit:

```js
for (const track of tracks) {
  if (track.state === 'recording') {
    track.events.push({
      code,
      offsetSec: audioCtx.currentTime - track.recordStartAudioTime,
    });
  }
}
```

Multiple tracks can be recording simultaneously (unusual but valid — all get the same hit).

---

## UI

A "Loop Station" section is added below `.drum-kit` in `index.html`.

### Layout

```
╔══════════════════════════════════════╗
║  LOOP STATION                        ║
║  ┌─────────────────────────────────┐ ║
║  │ LOOP 1   [● REC]   [✕ CLEAR]   │ ║
║  │ LOOP 2   [● REC]   [✕ CLEAR]   │ ║
║  │ LOOP 3   [● REC]   [✕ CLEAR]   │ ║
║  └─────────────────────────────────┘ ║
╚══════════════════════════════════════╝
```

### Button States

| Track State | REC button label | REC button style    | REC `disabled` attr | CLEAR `disabled` attr |
|-------------|-----------------|---------------------|---------------------|-----------------------|
| idle        | `● REC`         | dim red outline     | no                  | yes                   |
| recording   | `■ STOP`        | bright red, pulsing | no                  | yes                   |
| playing     | `▶ PLAYING`     | green               | **yes**             | no                    |

The REC button carries the HTML `disabled` attribute (not just CSS) in `playing` state to prevent invalid transitions from any input method.

---

## Error Handling

- **Loop controls clicked before audio is initialized**: the button click bubbles to `document`, triggering `handleFirstInteraction()` naturally. Loop state changes are guarded by `if (!ready) return` in `scheduleHit` and `startRecording`.
- **Zero/short-duration loop** (< 200ms): `stopRecording` returns to idle without looping.
- **Unavailable pad in recorded events**: `scheduleHit` guards `if (!buffer) return` — missing pads are silently skipped during playback.
- **AudioContext suspended during loop iteration**: `scheduleHit` calls `audioCtx.resume()` if suspended. Loop timing may slip one iteration after resume; this is acceptable.

---

## File Changes

| File         | Change |
|--------------|--------|
| `app.js`     | Add `tracks` array, `scheduleHit`, `scheduleLoop`, `startRecording`, `stopRecording`, `clearTrack`; modify `playSound` to record into active tracks |
| `index.html` | Add loop station section below `.drum-kit` |
| `style.css`  | Add `.loop-station`, `.loop-track`, `.loop-btn`, `.loop-btn--recording` (pulse), `.loop-btn--playing` |

---

## Success Criteria

- Recording a pattern and clicking STOP immediately produces a correctly timed loop
- Three tracks run simultaneously without interference
- CLEAR stops a track cleanly — `loopTimeoutId` cancelled, state reset
- Loop timing is stable over many iterations (no drift, audio-clock accumulation)
- UI clearly reflects track state; REC button is HTML-disabled while playing
- `scheduleHit` routes through `padGains` if volume control is present
