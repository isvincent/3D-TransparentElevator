// 自動／手動導覽：語音（Web Speech API）＋字幕＋鏡頭＋動作。沒有語音的裝置會改用字幕計時。
import { TOUR } from './content.js';

export class Tour {
  constructor(app) { this.app = app; this.ch = 0; this.i = 0; this.active = false; this.playing = false; this.auto = true; this.voiceOn = true; this.rate = 1; this.voice = null; this.token = 0; this.synth = window.speechSynthesis || null; this.on = () => {}; this.loadVoices(); this.synth?.addEventListener?.('voiceschanged', () => this.loadVoices()); }
  loadVoices() {
    const all = this.synth?.getVoices() || []; const zh = all.filter(v => /zh|cmn/i.test(v.lang)); const score = v => (/TW|Hant/i.test(v.lang) ? 10 : /CN|Hans/i.test(v.lang) ? 4 : 1) + (/natural|online|google|曉|雅婷|Mei-?Jia|美佳|HsiaoChen/i.test(v.name) ? 3 : 0); this.voices = zh.sort((a, b) => score(b) - score(a)); this.voice ||= this.voices[0] || null; this.onVoices?.();
  }
  get beat() { return TOUR[this.ch].b[this.i]; }
  start(ch = 0, i = 0) { this.active = true; this.playing = true; this.go(ch, i, true); }
  stop() { this.active = false; this.playing = false; this.token++; this.synth?.cancel(); this.app.endTour(); this.on(); history.replaceState(null, '', location.pathname + location.search); }
  toggle() { if (!this.active) return this.start(0, 0); this.playing = !this.playing; if (this.playing) this.run(false); else { this.token++; this.synth?.cancel(); this.app.sound.apply(false); } this.on(); }
  go(ch, i = 0, fresh = false) { ch = Math.max(0, Math.min(TOUR.length - 1, ch)); if (ch !== this.ch) fresh = true; this.ch = ch; this.i = i; this.active = true; if (fresh) this.app.prepareChapter(ch); this.run(true); this.on(); history.replaceState(null, '', `#${ch + 1}-${i + 1}`); }
  next() { if (!this.active) return this.start(); if (this.i < TOUR[this.ch].b.length - 1) this.go(this.ch, this.i + 1); else if (this.ch < TOUR.length - 1) this.go(this.ch + 1, 0); else this.stop(); }
  prev() { if (!this.active) return this.start(); if (this.i > 0) this.go(this.ch, this.i - 1); else if (this.ch > 0) this.go(this.ch - 1, 0); else this.go(0, 0); }
  async run(act) {
    const my = ++this.token, b = this.beat; this.synth?.cancel(); if (act) { this.app.bubble(null); this.app.view(b.c); this.app.highlight(b.hl || null, false); if (b.a) this.app.action(b.a); } if (act && b.pre) await this.sync(b.pre, my); if (my !== this.token || !this.playing) return; await this.pause(act ? 500 : 60); if (my !== this.token) return;
    await this.speak(b.s, my); if (my !== this.token) return;
    if (b.wait?.startsWith('otis:')) { const t0 = performance.now(), s = b.wait.slice(5); while (my === this.token && performance.now() - t0 < 12000 && this.app.plaza.ot.state !== s) await this.pause(150); await this.pause(900); if (my !== this.token) return; } else if (b.wait) { const t0 = performance.now(), L = this.app.lift; while (my === this.token && performance.now() - t0 < 45000) { if (b.wait === 'normal' ? L.mode === 'normal' : L.phase === b.wait || (L.mode === 'normal' && !this.app.moveFn && !this.app.script.length && performance.now() - t0 > 3000)) break; await this.pause(200); } }
    await this.pause(700); if (my !== this.token) return; if (this.auto) this.next(); else { this.playing = false; this.on(); }
  }
  /** 快轉到指定的運動階段（acc 向上加速、const 等速、dec 向上減速），再放慢，讓畫面和旁白對得上 */
  async sync(want, my) {
    const L = this.app.lift, t0 = performance.now(), hit = () => want === 'acc' ? L.v > .02 && L.a > .3 : want === 'const' ? L.v > 1 && Math.abs(L.a) < .01 : L.v > .3 && L.a < -.3;
    this.app.setSpeed(3); while (my === this.token && performance.now() - t0 < 20000 && !hit()) await this.pause(16); if (my === this.token) this.app.setSpeed(want === 'const' ? .4 : .2);
  }
  pause(ms) { return new Promise(r => setTimeout(r, ms)); }
  /** 逐句朗讀：句子切短可避開部分瀏覽器約 15 秒就中斷的問題 */
  async speak(text, my) {
    this.app.sound.apply(this.voiceOn); const parts = text.match(/[^。！？]+[。！？]?/g) || [text];
    for (const p of parts) { if (my !== this.token) return; await (this.voiceOn && this.synth && (this.voice || !this.voices?.length) ? this.say(p, my) : this.pause(p.length * 215 / this.rate + 350)); } if (my === this.token) this.app.sound.apply(false);
  }
  say(p, my) {
    return new Promise(res => { const t0 = performance.now(), need = p.length * 200 / this.rate; let done = false; const fin = async ok => { if (done) return; done = true; clearTimeout(guard); clearInterval(poll); if (!ok && my === this.token) await this.pause(Math.max(0, need - (performance.now() - t0))); res(); };
      const u = new SpeechSynthesisUtterance(p.replace(/μα/g, 'mu alpha').replace(/P 波/g, 'P波')); u.lang = this.voice?.lang || 'zh-TW'; if (this.voice) u.voice = this.voice; u.rate = this.rate; u.onend = () => fin(performance.now() - t0 > need * .25); u.onerror = () => fin(false); this.utter = u;
      const guard = setTimeout(() => { this.synth.cancel(); fin(true); }, need * 2.6 + 6000), poll = setInterval(() => { if (my !== this.token) fin(true); else if (performance.now() - t0 > 3000 && !this.synth.speaking && !this.synth.pending) fin(false); }, 250); this.synth.speak(u); });
  }
}
