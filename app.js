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
  state: 'idle',          // 'idle' | 'recording' | 'playing'
  events: [],             // [{ code, offsetSec }]
  durationSec: 0,
  recordStartAudioTime: 0,
  loopTimeoutId: null,
}));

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
