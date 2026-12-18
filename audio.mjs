/**
 * Sample-based MP3 Audio Engine for Quarantine Cut (zero WebAudio oscillator synthesis).
 * Plays studio-processed MP3 assets via decoded AudioBuffers + seamless HTMLAudio BGM loop.
 */
const SFX_FILES = {
  uiClick: 'assets/audio/click.mp3',
  popupOpen: 'assets/audio/click.mp3',
  popupClose: 'assets/audio/click.mp3',
  beam: 'assets/audio/beam.mp3',
  split: 'assets/audio/split.mp3',
  hit: 'assets/audio/hit.mp3',
  shield: 'assets/audio/shield.mp3',
  booster: 'assets/audio/booster.mp3',
  coin: 'assets/audio/coin.mp3',
  win: 'assets/audio/win.mp3',
  fail: 'assets/audio/fail.mp3',
  rescue: 'assets/audio/revive.mp3',
};

export function createAudio({ sound = true, music = true, vibration = true } = {}) {
  let ctx = null;
  let sfxGain = null;
  let bgmEl = null;
  let paused = false;
  let muted = false;
  let unlocked = false;
  let activeVoices = 0;

  const flags = { sound: Boolean(sound), music: Boolean(music), vibration: Boolean(vibration) };
  const bufferCache = new Map();
  const loadingUrls = new Map();

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) {
        try {
          ctx = new Ctor();
          sfxGain = ctx.createGain();
          sfxGain.gain.value = flags.sound && !muted ? 0.85 : 0;
          sfxGain.connect(ctx.destination);
        } catch { ctx = null; }
      }
    }
    return ctx;
  }

  function ensureBgm() {
    if (typeof window === 'undefined' || bgmEl) return bgmEl;
    try {
      bgmEl = new Audio('assets/audio/bgm.mp3');
      bgmEl.loop = true;
      bgmEl.preload = 'auto';
      bgmEl.volume = 0.28;
    } catch { bgmEl = null; }
    return bgmEl;
  }

  function loadBuffer(url) {
    if (bufferCache.has(url)) return Promise.resolve(bufferCache.get(url));
    if (loadingUrls.has(url)) return loadingUrls.get(url);
    const audioCtx = ensureContext();
    if (!audioCtx || typeof fetch !== 'function') return Promise.resolve(null);
    const p = fetch(url)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(arr => (arr ? audioCtx.decodeAudioData(arr) : null))
      .then(buf => { if (buf) bufferCache.set(url, buf); loadingUrls.delete(url); return buf; })
      .catch(() => { loadingUrls.delete(url); return null; });
    loadingUrls.set(url, p);
    return p;
  }

  function preloadAll() {
    for (const url of new Set(Object.values(SFX_FILES))) loadBuffer(url);
  }

  function syncBgm() {
    const el = ensureBgm();
    if (!el) return;
    if (flags.music && !muted && !paused && unlocked && !document.hidden) {
      el.volume = 0.28;
      if (el.paused) el.play().catch(() => {});
    } else if (!el.paused) {
      el.pause();
    }
  }

  function unlock() {
    unlocked = true;
    const audioCtx = ensureContext();
    if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
    if (sfxGain && audioCtx) sfxGain.gain.setValueAtTime(flags.sound && !muted ? 0.85 : 0, audioCtx.currentTime);
    preloadAll();
    syncBgm();
  }

  function vibrate(pattern = 12) {
    if (!flags.vibration) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      navigator?.vibrate?.(pattern);
    } catch {}
  }

  function playBuffer(url, { rate = 1.0, vol = 0.9 } = {}) {
    const audioCtx = ensureContext();
    if (!audioCtx || !sfxGain || muted || activeVoices >= 12) return;
    const playNow = buf => {
      if (!buf || !flags.sound || muted || activeVoices >= 12) return;
      try {
        const src = audioCtx.createBufferSource();
        const gain = audioCtx.createGain();
        src.buffer = buf;
        src.playbackRate.value = Math.max(0.7, Math.min(1.5, rate));
        gain.gain.value = vol;
        src.connect(gain).connect(sfxGain);
        activeVoices++;
        src.onended = () => {
          try { src.disconnect(); gain.disconnect(); } catch {}
          activeVoices = Math.max(0, activeVoices - 1);
        };
        src.start(0);
      } catch {}
    };
    if (bufferCache.has(url)) playNow(bufferCache.get(url));
    else loadBuffer(url).then(playNow);
  }

  function playSfx(name, opts = {}) {
    if (!flags.sound || muted) return;
    unlock();
    const url = SFX_FILES[name] || SFX_FILES.uiClick;
    let rate = 1.0;
    let vol = 0.85;
    if (name === 'split') { rate = 0.96 + Math.min(0.28, (opts.pct || 0) * 0.0028); vol = 0.95; vibrate([12, 18]); }
    else if (name === 'beam') { rate = 1.05; vol = 0.72; vibrate(8); }
    else if (name === 'hit') { rate = 0.95; vol = 1.0; vibrate([24, 30, 24]); }
    else if (name === 'shield' || name === 'booster') { vol = 0.9; vibrate(14); }
    else if (name === 'win') { vol = 0.95; vibrate([16, 26, 28]); }
    else if (name === 'fail') { vol = 0.9; vibrate([28, 36, 28]); }
    else if (name === 'popupOpen') { rate = 1.08; vol = 0.55; }
    else if (name === 'popupClose') { rate = 0.92; vol = 0.5; }
    else if (name === 'uiClick') { vol = 0.6; }
    playBuffer(url, { rate, vol });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', syncBgm);
  }

  return {
    unlock,
    setFlags(next = {}) {
      if (typeof next.sound === 'boolean') flags.sound = next.sound;
      if (typeof next.music === 'boolean') flags.music = next.music;
      if (typeof next.vibration === 'boolean') flags.vibration = next.vibration;
      if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(flags.sound && !muted ? 0.85 : 0, ctx.currentTime, 0.02);
      syncBgm();
    },
    // Portal-level mute (e.g. CrazyGames mute setting): silences SFX + BGM without touching user flags
    setMuted(flag) {
      muted = Boolean(flag);
      if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(flags.sound && !muted ? 0.85 : 0, ctx.currentTime, 0.02);
      syncBgm();
    },
    isMuted: () => muted,
    setPaused(flag) { paused = Boolean(flag); syncBgm(); },
    playSfx,
    vibrate,
    destroy() {
      if (bgmEl) { try { bgmEl.pause(); bgmEl.src = ''; } catch {} bgmEl = null; }
      if (ctx) { try { ctx.close(); } catch {} ctx = null; }
    },
  };
}
