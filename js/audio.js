// Warm, playful Web Audio API synthesizer + optional Dutch Web Speech API voice

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.speechEnabled = false;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, { type = 'sine', start = 0, duration = 0.16, gain = 0.14, endFreq = null } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSelectColor(idx = 0) {
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99, 880];
    const freq = scale[idx % scale.length];
    this.tone(freq, { type: 'triangle', duration: 0.09, gain: 0.09 });
  }

  playCorrect(streak = 0) {
    // Gentle ascending marimba chord pop
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const base = pentatonic[Math.min(streak, pentatonic.length - 1)];
    this.tone(base, { type: 'sine', start: 0, duration: 0.18, gain: 0.15 });
    this.tone(base * 1.25, { type: 'triangle', start: 0.045, duration: 0.2, gain: 0.08 });
  }

  playPaintNeutral() {
    // Soft bubble pop for 'Zelf controleren' mode
    this.tone(420, { type: 'sine', duration: 0.11, gain: 0.11, endFreq: 600 });
  }

  playWrong() {
    // Friendly soft wooden tap — never a harsh buzzer!
    this.tone(240, { type: 'triangle', start: 0, duration: 0.13, gain: 0.11, endFreq: 190 });
    this.tone(185, { type: 'sine', start: 0.09, duration: 0.14, gain: 0.09, endFreq: 165 });
  }

  playColorComplete() {
    // Joyful 3-note chime arpeggio
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.tone(n, { type: 'triangle', start: i * 0.08, duration: 0.26, gain: 0.12 });
    });
  }

  playCheckGood() {
    this.tone(523.25, { type: 'sine', start: 0, duration: 0.18, gain: 0.13 });
    this.tone(659.25, { type: 'sine', start: 0.1, duration: 0.22, gain: 0.13 });
  }

  playVictory() {
    // Celebratory marimba fanfare
    const melody = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.13, d: 0.16 },
      { f: 783.99, t: 0.26, d: 0.16 },
      { f: 1046.5, t: 0.4, d: 0.36 },
      { f: 783.99, t: 0.56, d: 0.18 },
      { f: 1046.5, t: 0.72, d: 0.48 },
    ];
    melody.forEach((m) => {
      this.tone(m.f, { type: 'triangle', start: m.t, duration: m.d, gain: 0.14 });
      this.tone(m.f * 0.5, { type: 'sine', start: m.t, duration: m.d, gain: 0.06 });
    });
  }

  stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  speakDutch(text, { force = false } = {}) {
    if (!text) return;
    if (!force && !this.speechEnabled) return;
    if (!this.enabled && !force) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'nl-NL';
      utter.rate = 0.94;
      utter.pitch = 1.06;

      const voices = window.speechSynthesis.getVoices();
      const nlVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('nl'));
      if (nlVoice) utter.voice = nlVoice;

      window.speechSynthesis.speak(utter);
    } catch {
      // Gracefully ignore speech errors in unsupported browsers
    }
  }
}

export const sound = new SoundEngine();
