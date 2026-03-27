// app.js — Keyboard Drum Machine

// State
let audioCtx = null;
let buffers = {};       // { code: AudioBuffer }
let ready = false;      // true when all samples loaded
let openHihatNode = null; // currently playing open hi-hat node
let masterGain = null;
let padGains = {};   // { code: GainNode } — Space aliased to KeyA

// Loop station state — 3 independent tracks
const NUM_TRACKS = 3;
const tracks = Array.from({ length: NUM_TRACKS }, () => ({
  state: 'idle',          // 'idle' | 'recording' | 'playing' | 'paused'
  events: [],             // [{ code, offsetSec }]
  durationSec: 0,
  recordStartAudioTime: 0,
  loopTimeoutId: null,
}));

// Master loop anchor — audio time when the first loop started playing.
// All subsequent loops snap their duration to a multiple of the master and
// start on the next master grid boundary so they stay phase-locked.
let masterAnchorTime = null;

// Key mapping — uses event.code (physical key, layout-independent)
const PAD_DEFINITIONS = [
  // Left hand
  { code: 'KeyA',     label: 'A', sound: 'Kick',         file: 'kick.wav',         hand: 'left'  },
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


async function loadSamples() {
  // Cache by filename using Promises (not resolved values) so concurrent
  // loads of the same file (Space + KeyA both use kick.wav) share one fetch.
  const fileCache = {}; // { filename: Promise<AudioBuffer> }

  function fetchAndDecode(filename) {
    if (!fileCache[filename]) {
      fileCache[filename] = fetch(`sounds/${filename}`)
        .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then(ab => new Promise((res, rej) => audioCtx.decodeAudioData(ab, res, rej)));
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

function readVolume(key, defaultVal) {
  const parsed = parseInt(localStorage.getItem(key) ?? String(defaultVal), 10);
  const val = Number.isFinite(parsed) ? parsed : defaultVal;
  return Math.min(100, Math.max(0, val));
}

function initSettings() {
  const masterVal = readVolume('drum-master-volume', 80);
  masterGain.gain.setTargetAtTime(masterVal / 100, audioCtx.currentTime, 0.015);

  for (const pad of PAD_DEFINITIONS) {
    if (pad.code === 'Space') continue;
    const val = readVolume(`drum-pad-volume-${pad.code}`, 100);
    padGains[pad.code].gain.setTargetAtTime(val / 100, audioCtx.currentTime, 0.015);
  }

  renderSettingsSliders();
}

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
  const masterVal = readVolume('drum-master-volume', 80);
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
    const val = readVolume(`drum-pad-volume-${pad.code}`, 100);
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

function toggleSettings() {
  const drawer = document.getElementById('settings-drawer');
  const backdrop = document.getElementById('settings-backdrop');
  const isOpen = drawer.classList.toggle('open');
  backdrop.style.display = isOpen ? 'block' : 'none';
}

function playSound(code) {
  if (!ready) return;
  // Re-resume if browser suspended the context (e.g. background tab on mobile)
  if (audioCtx.state === 'suspended') audioCtx.resume();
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

  // Capture hit into any actively recording tracks
  for (const track of tracks) {
    if (track.state === 'recording') {
      track.events.push({
        code,
        offsetSec: audioCtx.currentTime - track.recordStartAudioTime,
      });
    }
  }

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  const gain = padGains[code];
  if (!gain) return;
  source.connect(gain);
  source.start();

  // Track open hi-hat node for choking
  if (code === 'KeyL') {
    openHihatNode = source;
    source.onended = () => {
      if (openHihatNode === source) openHihatNode = null;
    };
  }
}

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

function startRecording(trackIndex) {
  if (!ready) return;
  const track = tracks[trackIndex];
  if (track.state !== 'idle') return;
  track.state = 'recording';
  track.recordStartAudioTime = audioCtx.currentTime;
  track.events = [];
  updateLoopUI(trackIndex);
}

// Estimate the median interval between consecutive beats
function estimateBeatUnit(events) {
  const intervals = [];
  for (let i = 1; i < events.length; i++) {
    const d = events[i].offsetSec - events[i - 1].offsetSec;
    if (d > 0.05) intervals.push(d);
  }
  if (intervals.length === 0) return 0.2;
  intervals.sort((a, b) => a - b);
  return intervals[Math.floor(intervals.length / 2)];
}

// Check if events align when shifted by `period` (same instruments, same timing ±tolerance)
function eventsAlignAtPeriod(events, period, tolerance = 0.12) {
  const firstCycle = events.filter(e => e.offsetSec < period);
  const secondCycle = events.filter(
    e => e.offsetSec >= period && e.offsetSec < period * 2
  );
  if (firstCycle.length < 2) return false;
  if (secondCycle.length !== firstCycle.length) return false;
  for (let i = 0; i < firstCycle.length; i++) {
    if (Math.abs(secondCycle[i].offsetSec - (firstCycle[i].offsetSec + period)) > tolerance) return false;
    if (firstCycle[i].code !== secondCycle[i].code) return false;
  }
  return true;
}

// Detect the intended musical loop length:
// 1) Trim leading silence — shift all events so first hit is at t=0.
// 2) If the user played a repeating pattern (2x, 3x, 4x), use that period.
// 3) Otherwise trim trailing silence to last beat + one beat unit.
function smartLoopDuration(events, rawDuration) {
  if (events.length < 2) return rawDuration;

  // Trim leading silence
  const leadOffset = events[0].offsetSec;
  if (leadOffset > 0.05) {
    for (const e of events) e.offsetSec -= leadOffset;
  }

  // Duration with trailing silence trimmed
  const trimmed = events[events.length - 1].offsetSec + estimateBeatUnit(events);

  // Try to detect a repeating pattern
  for (const divisor of [2, 3, 4]) {
    const period = trimmed / divisor;
    if (period >= 0.3 && eventsAlignAtPeriod(events, period)) {
      // Keep only the first cycle's events — the rest are duplicates
      const firstCycleCount = events.filter(e => e.offsetSec < period).length;
      events.splice(firstCycleCount);
      return period;
    }
  }

  return trimmed;
}

// Return the duration of the first already-playing loop (the master), excluding the given track.
function getMasterDuration(excludeIndex) {
  for (let i = 0; i < tracks.length; i++) {
    if (i === excludeIndex) continue;
    const t = tracks[i];
    if ((t.state === 'playing' || t.state === 'paused') && t.durationSec > 0) {
      return t.durationSec;
    }
  }
  return null;
}

// Find the nearest clean beat subdivision for BPMs 60–240.
// Covers straight notes (quarter/8th/16th) AND triplet subdivisions (1/3, 1/6, 1/12 of a beat).
function snapToClearBeatUnit(raw) {
  let best = raw;
  let bestDiff = Infinity;
  for (let bpm = 60; bpm <= 240; bpm++) {
    const quarter = 60 / bpm;
    const candidates = [
      quarter,          // quarter note
      quarter / 2,      // 8th note
      quarter / 4,      // 16th note
      quarter * 2 / 3,  // quarter-note triplet
      quarter / 3,      // 8th-note triplet
      quarter / 6,      // 16th-note triplet
    ];
    for (const unit of candidates) {
      if (unit < 0.05 || unit > 0.6) continue;
      const diff = Math.abs(raw - unit);
      if (diff < bestDiff) { bestDiff = diff; best = unit; }
    }
  }
  return best;
}

// Snap the loop duration to the nearest clean musical length, without touching
// individual event timings (preserves all rhythmic feel including swing/triplets).
//
// Strategy: try dividing the loop into N beats (2,3,4,6,8,12,16,24,32) and for
// each candidate beat unit, snap it to the nearest standard subdivision via
// snapToClearBeatUnit. Pick whichever (N, unit) pair produces the smallest
// deviation from the original duration.
function quantizeLoop(events, loopDuration) {
  const beatCounts = [2, 3, 4, 6, 8, 12, 16, 24, 32];
  let bestDuration = loopDuration;
  let bestDiff = Infinity;

  for (const n of beatCounts) {
    const rawUnit = loopDuration / n;
    if (rawUnit < 0.05 || rawUnit > 0.8) continue;
    const cleanUnit = snapToClearBeatUnit(rawUnit);
    const cleanDuration = n * cleanUnit;
    const diff = Math.abs(cleanDuration - loopDuration);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestDuration = cleanDuration;
    }
  }

  return bestDuration;
}

function stopRecording(trackIndex) {
  if (!ready) return;
  const track = tracks[trackIndex];
  if (track.state !== 'recording') return;
  const rawDuration = audioCtx.currentTime - track.recordStartAudioTime;
  if (rawDuration < 0.2) {
    // Too short — discard and return to idle
    track.state = 'idle';
    track.events = [];
    updateLoopUI(trackIndex);
    return;
  }
  const smartDur = smartLoopDuration(track.events, rawDuration);
  // Auto-correct to a clean beat grid derived from the user's own playing
  track.durationSec = quantizeLoop(track.events, smartDur);

  const masterDur = getMasterDuration(trackIndex);
  if (masterDur) {
    // Phase-align: start on the next master grid boundary
    const elapsed = audioCtx.currentTime - masterAnchorTime;
    const remainder = masterDur - (elapsed % masterDur);
    const startTime = audioCtx.currentTime + remainder;
    track.state = 'playing';
    updateLoopUI(trackIndex);
    scheduleLoop(trackIndex, startTime);
  } else {
    masterAnchorTime = audioCtx.currentTime + 0.02;
    track.state = 'playing';
    updateLoopUI(trackIndex);
    scheduleLoop(trackIndex, masterAnchorTime);
  }
}

function pauseTrack(trackIndex) {
  const track = tracks[trackIndex];
  if (track.state !== 'playing') return;
  if (track.loopTimeoutId !== null) {
    clearTimeout(track.loopTimeoutId);
    track.loopTimeoutId = null;
  }
  track.state = 'paused';
  updateLoopUI(trackIndex);
}

function resumeTrack(trackIndex) {
  const track = tracks[trackIndex];
  if (track.state !== 'paused') return;
  track.state = 'playing';
  updateLoopUI(trackIndex);
  scheduleLoop(trackIndex, audioCtx.currentTime + 0.02);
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
  // If no loops are playing anymore, reset the master anchor
  if (tracks.every(t => t.state === 'idle')) masterAnchorTime = null;
}

function updateLoopUI(trackIndex) {
  const track = tracks[trackIndex];
  const recBtn = document.getElementById(`loop-rec-${trackIndex}`);
  const pauseBtn = document.getElementById(`loop-pause-${trackIndex}`);
  const clearBtn = document.getElementById(`loop-clear-${trackIndex}`);
  if (!recBtn || !pauseBtn || !clearBtn) return;

  // Reset
  recBtn.classList.remove('is-recording', 'is-playing');
  recBtn.disabled = false;
  pauseBtn.disabled = true;
  pauseBtn.classList.remove('is-paused');
  clearBtn.disabled = true;

  if (track.state === 'idle') {
    recBtn.textContent = '● REC';
    pauseBtn.textContent = '⏸';
  } else if (track.state === 'recording') {
    recBtn.textContent = '■ STOP';
    recBtn.classList.add('is-recording');
    pauseBtn.textContent = '⏸';
  } else if (track.state === 'playing') {
    recBtn.textContent = '▶ PLAYING';
    recBtn.classList.add('is-playing');
    recBtn.disabled = true;
    pauseBtn.disabled = false;
    pauseBtn.textContent = '⏸';
    clearBtn.disabled = false;
  } else if (track.state === 'paused') {
    recBtn.textContent = '▶ PLAYING';
    recBtn.classList.add('is-playing');
    recBtn.disabled = true;
    pauseBtn.disabled = false;
    pauseBtn.textContent = '▶';
    pauseBtn.classList.add('is-paused');
    clearBtn.disabled = false;
  }
}

function flashPad(code) {
  const el = document.getElementById(`pad-${code}`);
  if (!el) return;

  el.classList.add('active');
  setTimeout(() => el.classList.remove('active'), 100);
}

function showGlobalError(msg) {
  const el = document.createElement('div');
  el.className = 'error-msg';
  el.textContent = msg;
  document.body.appendChild(el);
}

async function init() {
  masterGain = null;
  padGains = {};

  const overlay = document.getElementById('overlay');
  const loading = document.getElementById('loading');

  overlay.classList.add('hidden');
  loading.classList.remove('hidden');

  try {
    if (!window.AudioContext && !window.webkitAudioContext) {
      throw new Error('Web Audio API not supported');
    }
    audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });

    // Resume context in case browser suspended it despite user gesture
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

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
    const kickGain = padGains['KeyA'];
    if (!kickGain) throw new Error('padGains: KeyA must be defined before aliasing Space');
    padGains['Space'] = kickGain;

    await loadSamples();
    initSettings();
    loading.classList.add('hidden');
    ready = true;
    document.getElementById('settings-btn').classList.remove('hidden');
  } catch (err) {
    console.error(err);
    if (audioCtx) {
      audioCtx.close();
      audioCtx = null;
    }
    loading.classList.add('hidden');
    if (err.message === 'Web Audio API not supported') {
      showGlobalError('Your browser does not support Web Audio API. Please use Chrome, Firefox, or Safari.');
    } else {
      showGlobalError('Failed to load sounds. Is the local server running? (python3 -m http.server 8000)');
    }
  }
}

let initialized = false;

async function handleFirstInteraction() {
  if (initialized) return;
  initialized = true;
  try {
    await init();
  } catch (err) {
    // init() already shows a user-visible error; reset guard to allow retry
    initialized = false;
  }
}

// initialized guard handles deduplication; no { once: true } so retry is possible
document.addEventListener('click', handleFirstInteraction);

// Build the set once at module level for efficiency
const MAPPED_CODES = new Set(PAD_DEFINITIONS.map(p => p.code));

document.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') {
    e.preventDefault();
    toggleSettings();
    return;
  }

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

document.getElementById('settings-btn').addEventListener('click', toggleSettings);
document.getElementById('settings-close').addEventListener('click', toggleSettings);
document.getElementById('settings-backdrop').addEventListener('click', toggleSettings);

// Loop station button handlers
document.addEventListener('click', (e) => {
  const recBtn = e.target.closest('.loop-btn--rec');
  const pauseBtn = e.target.closest('.loop-btn--pause');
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

  if (pauseBtn && !pauseBtn.disabled) {
    const trackIndex = parseInt(pauseBtn.dataset.track, 10);
    const track = tracks[trackIndex];
    if (track.state === 'playing') pauseTrack(trackIndex);
    else if (track.state === 'paused') resumeTrack(trackIndex);
  }

  if (clearBtn && !clearBtn.disabled) {
    const trackIndex = parseInt(clearBtn.dataset.track, 10);
    clearTrack(trackIndex);
  }
});
