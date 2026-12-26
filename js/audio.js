// Tone.js 音效：全部即時合成，不需要音檔
import * as Tone from '../vendor/tone.min.js';
export class Sound {
  constructor() { this.on = false; this.music = false; this.ready = false; }
  async start() {
    if (this.ready) return; this.ready = true; await Tone.start();
    const m = this.master = new Tone.Gain(.8).toDestination(), rv = new Tone.Freeverb({ roomSize: .6, dampening: 3500, wet: .25 }).connect(m);
    this.humF = new Tone.Filter(260, 'lowpass').connect(this.humG = new Tone.Gain(0).connect(m)); this.hum = new Tone.Oscillator(48, 'sawtooth').connect(this.humF).start(); this.hum2 = new Tone.Oscillator(96, 'triangle').connect(this.humF).start();
    this.windG = new Tone.Gain(0).connect(m); this.wind = new Tone.Noise('pink').connect(new Tone.Filter(420, 'bandpass').connect(this.windG)).start();
    this.doorG = new Tone.Gain(0).connect(m); this.doorN = new Tone.Noise('brown').connect(new Tone.Filter(700, 'bandpass').connect(this.doorG)).start();
    this.chime = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'sine' }, envelope: { attack: .004, decay: .9, sustain: 0, release: 1.2 }, volume: -9 }).connect(rv);
    this.clickS = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: .001, decay: .05, sustain: 0, release: .02 }, volume: -14 }).connect(m);
    this.thud = new Tone.MembraneSynth({ pitchDecay: .02, octaves: 3, envelope: { attack: .001, decay: .18, sustain: 0 }, volume: -10 }).connect(m);
    this.buzz = new Tone.Synth({ oscillator: { type: 'square' }, envelope: { attack: .01, decay: .1, sustain: .5, release: .05 }, volume: -20 }).connect(m);
    this.scG = new Tone.Gain(0).connect(m); this.sc = new Tone.Noise('white').connect(new Tone.Filter({ frequency: 3100, type: 'bandpass', Q: 6 }).connect(this.scG)).start();
    this.rumG = new Tone.Gain(0).connect(m); this.rum = new Tone.Noise('brown').connect(new Tone.Filter(90, 'lowpass').connect(this.rumG)).start();
    this.musG = new Tone.Gain(0).connect(rv); this.keys = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 2, modulationIndex: 1.2, envelope: { attack: .02, decay: 1.4, sustain: .1, release: 2 }, volume: -20 }).connect(this.musG);
    const ch = [['F3', 'A3', 'C4', 'E4'], ['D3', 'F3', 'A3', 'C4'], ['G3', 'Bb3', 'D4', 'F4'], ['C3', 'E3', 'Bb3', 'D4']], mel = ['C5', 'A4', 'G4', 'F4', 'D5', 'E5']; let i = 0;
    this.loop = new Tone.Loop(t => { const c = ch[(i >> 2) % 4]; if (i % 4 === 0) this.keys.triggerAttackRelease(c, '1m', t, .5); if (Math.random() > .45) this.keys.triggerAttackRelease(mel[Math.random() * 6 | 0], '8n', t + .02, .35); i++; }, '4n'); Tone.getTransport().bpm.value = 76; this.loop.start(0); Tone.getTransport().start(); this.apply();
  }
  apply(duck = this.duck) { this.duck = duck; if (!this.ready) return; this.master.gain.rampTo(this.on ? (duck ? .34 : .8) : 0, .2); this.musG.gain.rampTo(this.music ? 1 : 0, .4); }
  play(f) { if (this.ready && this.on) try { f(); } catch { /* 觸發過密時略過 */ } }
  click() { this.play(() => this.clickS.triggerAttackRelease('A5', .03)); }
  ding(dir) { this.play(() => { const t = Tone.now(); if (dir >= 0) this.chime.triggerAttackRelease('E5', .6, t); else { this.chime.triggerAttackRelease('E5', .5, t); this.chime.triggerAttackRelease('C5', .7, t + .38); } }); }
  brake() { this.play(() => this.thud.triggerAttackRelease('C2', .1)); }
  buzzer() { this.play(() => this.buzz.triggerAttackRelease('A4', .4)); }
  alarm() { this.play(() => { const t = Tone.now(); for (let i = 0; i < 8; i++) this.chime.triggerAttackRelease(i % 2 ? 'B5' : 'G5', .08, t + i * .11); }); }
  update(L) { if (!this.ready || !this.on) return; const s = Math.min(1.5, Math.abs(L.v) / 1.75), P = L.physics; this.hum.frequency.rampTo(46 + s * 74, .08); this.hum2.frequency.rampTo(92 + s * 148, .08); this.humG.gain.rampTo(L.moving && L.power ? .02 + s * .045 : 0, .12); this.windG.gain.rampTo(s * s * .05, .12); this.doorG.gain.rampTo(['opening', 'closing'].includes(L.doorState) ? .16 : 0, .08); this.scG.gain.rampTo(L.wedge > .9 && L.v < -.05 ? .3 : 0, .03); this.rumG.gain.rampTo(L.quake * 1.1, .2); }
}
