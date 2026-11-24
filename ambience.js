// An original, sparsely voiced organ score. Times are in seconds and pitches are MIDI notes.
const phrases = [
  [[0, 50, 3.7], [0.75, 57, 3.2], [3.8, 64, 2.5], [6.6, 62, 3.4]],
  [[0, 53, 3.6], [1.2, 60, 2.8], [4.3, 65, 2.8], [6.7, 64, 3.5]],
  [[0, 48, 3.2], [1.1, 55, 3.3], [4.8, 62, 2.8], [7.4, 60, 2.9]],
  [[0, 55, 4.0], [0.9, 62, 3.2], [4.5, 65, 2.2], [6.9, 64, 3.1]],
  [[0, 50, 3.8], [1.0, 57, 3.2], [4.4, 60, 2.3], [7.0, 62, 4.0]]
];

function makeReverb(context) {
  const duration = 5.3;
  const length = Math.ceil(context.sampleRate * duration);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const samples = impulse.getChannelData(channel);
    let last = 0;
    const decayPerSample = Math.exp(-6.6 / length);
    let decay = 1;
    for (let i = 0; i < length; i++) {
      last = 0.67 * last + 0.33 * (Math.random() * 2 - 1);
      samples[i] = last * decay;
      decay *= decayPerSample;
    }
  }
  const reverb = context.createConvolver();
  reverb.buffer = impulse;
  return reverb;
}

export default class Ambience {
  constructor() {
    this.enabled = false;
    this.context = null;
    this.master = null;
    this.instrument = null;
    this.wave = null;
    this.phraseIndex = 0;
    this.playing = false;
    this.suspendTimer = null;
    this.onVisibilityChange = () => {
      this.syncPlayback().catch(() => {});
    };
  }

  initialize() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error('浏览器不支持 Web Audio');
    const context = new Context();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(context.destination);

    this.instrument = context.createGain();
    this.instrument.gain.value = 0.72;
    this.instrument.connect(this.master);
    const predelay = context.createDelay(0.1);
    predelay.delayTime.value = 0.042;
    const reverb = makeReverb(context);
    const reflection = context.createGain();
    reflection.gain.value = 0.67;
    this.instrument.connect(predelay).connect(reverb).connect(reflection).connect(this.master);

    const harmonics = new Float32Array([0, 1, 0.24, 0.11, 0.047, 0.022, 0.014]);
    this.wave = context.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  async setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.context && this.enabled) this.initialize();
    await this.syncPlayback();
  }

  async syncPlayback() {
    const context = this.context;
    if (!context || context.state === 'closed') return;
    clearTimeout(this.suspendTimer);
    this.suspendTimer = null;

    if (document.hidden) {
      await context.suspend();
      return;
    }

    const volume = this.master.gain;
    const now = context.currentTime;
    // A new target picks up at the instantaneous gain during rapid toggles.
    if (this.enabled) {
      volume.setTargetAtTime(0.84, now, 0.46);
      await context.resume();
      if (context !== this.context || !this.enabled || document.hidden) return;
      if (!this.playing) {
        this.playing = true;
        this.playPhrase(0.08);
      }
    } else {
      volume.setTargetAtTime(0, now, 0.115);
      this.suspendTimer = setTimeout(() => {
        if (!this.enabled && context === this.context && context.state !== 'closed') {
          context.suspend().catch(() => {});
        }
      }, 750);
    }
  }

  playPhrase(rest) {
    const context = this.context;
    const start = context.currentTime + rest;
    const phrase = phrases[this.phraseIndex];
    this.phraseIndex = (this.phraseIndex + 1) % phrases.length;
    // The audio clock pauses with the tab, including these rests.
    phrase.forEach(([offset, pitch, duration], index) => {
      const at = start + offset;
      const voice = context.createOscillator();
      voice.setPeriodicWave(this.wave);
      voice.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      const envelope = context.createGain();
      const level = pitch < 56 ? 0.087 : 0.105;
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.linearRampToValueAtTime(level, at + 0.48);
      envelope.gain.linearRampToValueAtTime(level * 0.78, at + duration * 0.7);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      voice.connect(envelope).connect(this.instrument);
      voice.onended = () => {
        voice.disconnect();
        envelope.disconnect();
        if (index === phrase.length - 1 && context === this.context && context.state !== 'closed') {
          this.playPhrase(3.5 + this.phraseIndex * 0.5);
        }
      };
      voice.start(at);
      voice.stop(at + duration + 0.01);
    });
  }

  dispose() {
    clearTimeout(this.suspendTimer);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    const context = this.context;
    this.enabled = false;
    this.playing = false;
    this.context = this.instrument = this.master = this.wave = null;
    if (context && context.state !== 'closed') return context.close();
  }
}
