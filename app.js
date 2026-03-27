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
