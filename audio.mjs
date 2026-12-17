/**
 * Web Audio synthesizer for Acre by Acre (Dark Neon Synthwave SFX + Ambient BGM).
 */
export function createAudio({ sound = true, music = true, vibration = true } = {}) {
  let ctx = null;
  let sfxGain = null;
  let bgmGain = null;
  let voices = 0;
  let bgmTimer = 0;
  let bgmStep = 0;
  let paused = false;

  const flags = { sound: Boolean(sound), music: Boolean(music), vibration: Boolean(vibration) };
  // Atmospheric neon synth arpeggio (D minor / F major glow)
  const BGM_NOTES = [
    293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 440.0,
    261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 349.23,
  ];

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtor();
        sfxGain = ctx.createGain();
        sfxGain.gain.value = flags.sound ? 0.6 : 0;
        sfxGain.connect(ctx.destination);
        bgmGain = ctx.createGain();
        bgmGain.gain.value = flags.music && !paused ? 0.04 : 0;
        bgmGain.connect(ctx.destination);
      } catch { ctx = null; }
    }
    return ctx;
  }

  function syncGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (sfxGain) sfxGain.gain.setTargetAtTime(flags.sound ? 0.6 : 0, now, 0.02);
    if (bgmGain) bgmGain.gain.setTargetAtTime(flags.music && !paused ? 0.04 : 0, now, 0.06);
  }

  function unlock() {
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    syncGains();
    if (flags.music && !bgmTimer && !paused) startMusic();
  }

  function tone(f0, f1, dur, vol = 0.12, delay = 0, type = 'sine', dest = 'sfx') {
    if (!ctx || voices >= 18) return;
    if (dest === 'sfx' && !flags.sound) return;
    if (dest === 'bgm' && (!flags.music || paused)) return;
    const target = dest === 'bgm' ? bgmGain : sfxGain;
    if (!target) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const t = ctx.currentTime + Math.max(0, delay);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + Math.max(0.01, dur));
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, dur));
    osc.connect(env).connect(target);
    voices++;
    osc.onended = () => {
      try { osc.disconnect(); env.disconnect(); } catch {}
      voices = Math.max(0, voices - 1);
    };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function startMusic() {
    if (bgmTimer || typeof window === 'undefined') return;
    ensureContext();
    syncGains();
    bgmTimer = window.setInterval(() => {
      if (!ctx || ctx.state !== 'running' || !flags.music || paused || document.hidden) return;
      const note = BGM_NOTES[bgmStep++ % BGM_NOTES.length];
      tone(note, note * 0.998, 0.3, 0.34, 0, 'triangle', 'bgm');
      if (bgmStep % 4 === 1) tone(note * 0.5, note * 0.5, 0.52, 0.3, 0, 'sine', 'bgm');
    }, 360);
  }

  function stopMusic() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = 0; }
  }

  function vibrate(pattern = 12) {
    if (!flags.vibration) return;
    try { navigator?.vibrate?.(pattern); } catch {}
  }

  function playSfx(name, opts = {}) {
    if (!flags.sound) return;
    unlock();
    if (!ctx) return;
    switch (name) {
      case 'beam':
        tone(340, 680, 0.09, 0.11, 0, 'sine');
        vibrate(8);
        break;
      case 'split': {
        const boost = Math.min(260, (opts.pct || 0) * 2.5);
        tone(440 + boost, 880 + boost, 0.14, 0.14, 0, 'triangle');
        tone(660 + boost, 1180 + boost, 0.18, 0.1, 0.04, 'sine');
        vibrate([12, 18]);
        break;
      }
      case 'hit':
        tone(220, 72, 0.22, 0.18, 0, 'sawtooth');
        tone(140, 60, 0.26, 0.14, 0.04, 'triangle');
        vibrate([26, 32, 26]);
        break;
      case 'shield':
        tone(620, 1240, 0.16, 0.13, 0, 'sine');
        tone(920, 1480, 0.14, 0.09, 0.05, 'triangle');
        vibrate(14);
        break;
      case 'booster':
        tone(360, 960, 0.2, 0.13, 0, 'triangle');
        vibrate(12);
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          tone(f, f * 1.01, 0.26, 0.12, i * 0.075, 'triangle'));
        vibrate([16, 26, 28]);
        break;
      case 'fail':
        [340, 260, 185].forEach((f, i) => tone(f, f - 45, 0.2, 0.12, i * 0.09, 'sawtooth'));
        vibrate([30, 40, 30]);
        break;
      case 'rescue':
        tone(340, 880, 0.22, 0.14, 0, 'sine');
        tone(520, 1120, 0.2, 0.1, 0.07, 'triangle');
        break;
      case 'coin':
        tone(988, 1318, 0.11, 0.11);
        tone(1318, 1568, 0.15, 0.09, 0.055);
        break;
      case 'popupOpen':
        tone(390, 640, 0.09, 0.075);
        break;
      case 'popupClose':
        tone(510, 310, 0.08, 0.065);
        break;
      default:
        tone(580, 760, 0.05, 0.07);
        break;
    }
  }

  return {
    unlock,
    setFlags(next = {}) {
      if (typeof next.sound === 'boolean') flags.sound = next.sound;
      if (typeof next.music === 'boolean') flags.music = next.music;
      if (typeof next.vibration === 'boolean') flags.vibration = next.vibration;
      syncGains();
      if (flags.music && !bgmTimer && ctx) startMusic();
    },
    setPaused(flag) { paused = Boolean(flag); syncGains(); },
    playSfx,
    startMusic,
    stopMusic,
    vibrate,
    destroy() { stopMusic(); if (ctx) { try { ctx.close(); } catch {} ctx = null; } },
  };
}
