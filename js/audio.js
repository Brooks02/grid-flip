/**
 * FLIP LAB — Lightweight Web Audio API Synthesizer
 */
(function (root) {
  'use strict';

  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type, gainPeak, offset, slideTo) {
    const audio = ensureContext();
    if (!audio) return;
    const start = audio.currentTime + (offset || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak || 0.08, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  root.SoundFX = {
    playFlip(isOn) {
      const f = isOn ? 410 : 540;
      tone(f, 0.085, 'sine', 0.085, 0, f * 0.86);
    },
    playEdit() {
      tone(460, 0.06, 'sine', 0.055, 0, 400);
    },
    playUndo() {
      tone(320, 0.08, 'sine', 0.06, 0, 250);
    },
    playSwitch() {
      tone(505, 0.065, 'sine', 0.055, 0, 460);
    },
    playHint() {
      tone(660, 0.11, 'sine', 0.065, 0, 740);
    },
    playWin() {
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
        tone(hz, 0.24, 'triangle', 0.075, i * 0.085);
      });
    },
    playError() {
      tone(190, 0.14, 'sawtooth', 0.04, 0, 150);
    },
    setMuted(val) {
      muted = Boolean(val);
    },
    isMuted() {
      return muted;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
