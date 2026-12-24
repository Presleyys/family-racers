// All the sound and music, made on the spot by the browser and played through the TV page. No sound files are needed.
// sound.update(S, map) is called with every update from the server and works out what to play from what has changed.
// ---- How loud each part is ----
const MUSIC = 0.75, EFFECTS = 2, ENGINES = 1.3;

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10] };
// Tunes are written in steps of the scale: 1 is the home note, 8 the same note higher up, 0 or less goes below.
// Each group of 8 is one bar. "." is a rest and "-" holds the last note. chords has one chord for each bar.
const SONGS = {
  lobby: { bpm: 104, root: 60, scale: 'major', lead: 'pluck', beat: 'light', bass: '1 . 5 . 1 . 5 .', chords: '1 6 4 5 1 6 4 5',
    tune: '3 . 5 . 8 . 5 .|6 - 5 3 . 1 . .|4 . 6 . 8 . 6 .|5 - - . 2 3 4 .|3 . 5 . 8 . 10 .|8 - 6 5 . 3 . .|4 . 6 8 6 . 4 .|5 . 7 . 8 - - .' },
  beach: { bpm: 126, root: 62, scale: 'major', lead: 'steel', beat: 'island', bass: '1 . . 1 . 5 1 .', chords: '1 1 4 5 1 6 4 5 4 5 1 6 4 5 1 1',
    tune: '5 . 5 3 . 5 8 .|. 8 7 5 . 3 5 .|6 . 6 4 . 6 8 .|7 - 5 . 2 . 5 .|5 . 5 3 . 5 8 .|10 . 8 6 . 3 6 .|6 . 8 . 6 4 6 .|5 . 7 . 9 . 7 .|8 . 6 4 . 6 8 .|9 . 7 5 . 7 9 .|10 - 8 . 5 . 3 .|6 - 3 . 1 . 3 .|4 4 . 6 8 . 6 .|5 5 . 7 9 . 7 .|8 . 5 . 3 . 5 .|8 - - . . . . .' },
  canyon: { bpm: 138, root: 57, scale: 'minor', lead: 'twang', beat: 'gallop', bass: '1 . 1 1 5 . 5 5', chords: '1 1 7 1 1 6 7 1 4 1 6 7 4 1 7 1',
    tune: '1 . 3 5 - . 4 3|5 - - . 3 . 1 .|2 . 4 7 - . 5 4|5 - - - . . . .|1 . 3 5 - . 8 7|6 - 5 6 . 3 . .|7 . 4 . 2 . 4 .|1 - - - . . . .|8 - 6 . 4 . 6 .|5 - 3 . 1 . 3 .|6 . 8 . 6 . 3 .|7 - 4 . 2 . . .|4 . 6 8 - . 6 4|5 . 8 5 - . 3 .|4 . 2 . 0 . 2 .|1 - - - . . . .' },
  candy: { bpm: 144, root: 65, scale: 'major', lead: 'toy', beat: 'bounce', bass: '1 . 5 . 3 . 5 .', chords: '1 4 5 1 6 2 5 5 4 4 1 1 2 5 1 1',
    tune: '1 3 5 . 5 3 5 .|4 6 8 . 8 6 8 .|7 . 5 . 2 . 5 .|3 . 1 . . . 5 .|6 . 8 6 3 . 6 .|4 . 6 4 2 . 4 .|5 . 7 5 9 . 7 .|5 . . 5 6 7 . .|8 . 8 6 4 . 6 .|8 . 10 8 6 . 4 .|5 . 5 3 1 . 3 .|5 . 8 5 3 . 1 .|2 . 4 . 6 . 4 .|5 . 7 . 9 . 7 .|8 . 5 . 3 . 5 .|8 . 8 . . . . .' },
  space: { bpm: 122, root: 57, scale: 'minor', lead: 'synth', beat: 'dance', bass: '1 1 1 1 1 1 1 1', arp: true, chords: '1 1 6 6 3 3 7 7 4 4 1 1 6 7 1 1',
    tune: '5 - - - 3 - 1 -|5 - - 7 8 - - -|6 - - - 3 - 1 -|3 - - - - - . .|5 - - - 7 - 5 -|3 - - 5 7 - - -|9 - - - 7 - 4 -|7 - - - - - . .|8 - - - 6 - 4 -|6 - - 8 11 - - -|10 - - - 8 - 5 -|8 - - - - - . .|8 - 6 - 3 - 6 -|9 - 7 - 4 - 7 -|8 - - - - - - -|5 - - - . . . .' },
  christmas: { bpm: 132, root: 67, scale: 'major', lead: 'bell', beat: 'sleigh', bass: '1 . 5 . 1 . 5 .', chords: '1 5 6 3 4 1 2 5 4 5 3 6 4 5 1 1',
    tune: '8 . 5 . 3 . 5 .|7 . 5 . 2 - . .|6 . 8 . 10 . 8 .|7 - 5 - 3 - . .|4 . 6 . 8 . 6 .|5 . 3 . 1 - . .|2 . 4 . 6 . 4 .|5 - 7 - 9 - . .|8 8 . 6 4 . 6 .|9 9 . 7 5 . 7 .|10 . 7 . 5 . 7 .|8 - 6 - 3 - . .|4 . 6 . 8 . 10 .|9 . 7 . 5 . 7 .|8 - - . 5 . 3 .|8 - - . . . . .' },
  silverstone: { bpm: 140, root: 60, scale: 'mixo', lead: 'twang', beat: 'dance', bass: '1 . 1 5 1 . 5 1', chords: '1 1 7 4 1 1 7 1 4 4 1 1 7 4 1 1',
    tune: '1 . 5 . 8 - 7 5|8 - - . 5 . 7 .|7 . 9 7 4 . 2 .|4 - 6 - 8 - . .|1 . 5 . 8 - 7 5|10 - 8 . 5 . 3 .|4 . 2 . 7 . 9 .|8 - - - . . . .|11 . 8 . 6 - 8 .|11 - 10 8 6 . . .|10 . 8 . 5 - 8 .|10 - 9 8 5 . . .|9 . 7 . 4 . 7 .|8 . 6 . 4 . 6 .|5 . 5 7 8 - 5 .|8 - - . . . . .' },
  harbour: { bpm: 128, root: 65, scale: 'major', lead: 'pluck', beat: 'island', bass: '1 . 5 1 . 5 1 .', chords: '1 6 2 5 1 6 4 5 4 3 2 1 4 5 1 1',
    tune: '3 . 4 5 . 8 . 5|6 . 5 3 . 1 . .|2 . 3 4 . 6 . 4|5 - 4 2 . . . .|3 . 4 5 . 8 . 10|8 . 6 5 . 3 . .|4 . 6 8 . 6 4 .|5 - 7 9 - . . .|11 . 10 8 . 6 . .|10 . 9 7 . 5 . .|9 . 8 6 . 4 . .|8 - 5 3 . . . .|6 . 8 6 . 4 6 .|7 . 9 7 . 5 7 .|8 . 5 3 . 5 8 .|8 - - . . . . .' },
  forest: { bpm: 134, root: 62, scale: 'mixo', lead: 'toy', beat: 'gallop', bass: '1 . 5 . 1 . 5 .', chords: '1 1 7 1 4 1 7 1 5 4 1 7 4 5 1 1',
    tune: '1 3 5 3 5 . 8 .|5 . 3 1 3 . . .|2 4 7 4 2 . 4 .|5 . 3 . 1 . . .|4 6 8 6 8 . 11 .|10 . 8 5 3 . . .|9 7 4 7 9 . 7 .|8 - - . . . . .|9 . 9 7 5 . 7 .|8 . 8 6 4 . 6 .|5 . 8 . 10 . 8 .|7 . 9 . 7 . 4 .|6 8 6 4 6 . 8 .|7 9 7 5 7 . 9 .|8 . 5 . 3 . 5 .|8 . 8 . . . . .' },
  funfair: { bpm: 150, root: 60, scale: 'major', lead: 'steel', beat: 'bounce', bass: '1 . 5 . 1 . 5 .', chords: '1 5 5 1 1 2 5 1 4 1 5 1 6 2 5 1',
    tune: '5 . 8 . 10 . 8 .|9 8 7 6 5 . . .|7 . 9 . 12 . 9 .|10 9 8 7 8 . . .|5 . 8 . 10 . 8 .|11 10 9 8 6 . . .|7 6 5 4 2 . 7 .|8 . 5 . 1 . . .|6 . 8 . 11 . 8 .|10 . 8 . 5 . . .|9 . 7 . 5 . 7 .|8 . 10 . 8 . . .|10 . 8 . 6 . 8 .|9 . 11 . 9 . 6 .|7 8 9 7 5 . 7 .|8 . 8 . 8 . . .' },
  airport: { bpm: 136, root: 63, scale: 'major', lead: 'bell', beat: 'dance', bass: '1 . 1 5 . 1 5 .', chords: '1 4 1 5 6 4 2 5 4 1 5 6 4 5 1 1',
    tune: '1 . 3 . 5 - 8 .|6 . 8 . 6 - 4 .|5 . 3 . 8 - 5 .|7 - - . 5 . . .|6 . 8 . 10 - 8 .|11 . 10 . 8 - 6 .|4 . 6 . 9 - 8 .|7 - - . . . . .|8 8 . 6 . 4 6 .|8 . 5 . 3 . 5 .|9 9 . 7 . 5 7 .|10 - 8 . 6 . . .|6 . 8 . 11 . 10 .|9 . 7 . 5 . 7 .|8 . 5 . 3 . 5 .|8 - - . . . . .' },
};

class Sound {
  constructor() { this.on = true; try { this.on = localStorage.getItem('racer-sound') !== 'off'; } catch {} this.before = null; this.engines = new Map(); this.song = null; }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  // Browsers only allow sound after a click or key press on the page
  wake() { if (!this.ctx) this.build(new AudioContext()); if (this.ctx.state !== 'running') this.ctx.resume(); }
  toggle() { this.on = !this.on; try { localStorage.setItem('racer-sound', this.on ? 'on' : 'off'); } catch {} if (this.ctx) this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.05); }
  build(ctx) {
    this.ctx = ctx; const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 5; const wall = ctx.createWaveShaper(); wall.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i/1024 - 1, a = Math.abs(x)*2; return Math.sign(x)*(a < 0.6 ? a : 0.6 + 0.38*Math.tanh((a - 0.6)/0.38)); }); const half = gain(0.5, wall); squash.connect(half); wall.connect(ctx.destination); // stops it all getting too loud at once, and rounds off anything that still is
    this.master = gain(this.on ? 0.8 : 0, squash); this.music = gain(MUSIC, this.master); this.fx = gain(EFFECTS, this.master); this.motor = gain(ENGINES, this.master);
    this.hiss = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1;
    if (ctx instanceof AudioContext) this.timer = setInterval(() => this.playAhead(), 40);
  }

  // ---- Two building blocks: a note and a burst of noise ----
  note(freq, { at = 0, len = 0.2, vol = 0.2, type = 'sine', to, pan = 0, bus = this.fx, attack = 0.004, cut, when } = {}) {
    const c = this.ctx, t = when ?? c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0, t + attack, Math.max(0.012, len*0.34)); let end = o;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; end.connect(f); end = f; } end.connect(g); this.out(g, pan, bus); o.start(t); o.stop(t + len*1.7 + 0.1);
  }
  noise({ at = 0, len = 0.2, vol = 0.2, kind = 'bandpass', freq = 1000, to, q = 1, pan = 0, bus = this.fx, attack = 0.003, when } = {}) {
    const c = this.ctx, t = when ?? c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; s.loop = true; f.type = kind; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0, t + attack, Math.max(0.012, len*0.34)); s.connect(f); f.connect(g); this.out(g, pan, bus); s.start(t, Math.random()); s.stop(t + len*1.7 + 0.1);
  }
  out(g, pan, bus) { if (!pan) return g.connect(bus); const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); }

  // ---- Music ----
  play(name, vol = 1) { // null stops the music
    if (this.song === name) return; this.song = name; this.step = 0; this.hurry = false; if (!name) return;
    this.next = this.ctx.currentTime + 0.08; this.music.gain.setTargetAtTime(MUSIC*vol, this.ctx.currentTime, 0.1);
  }
  playAhead() { // keeps a little music queued up
    if (!this.song || !this.ready) return; if (this.next < this.ctx.currentTime - 0.3) this.next = this.ctx.currentTime + 0.05; // the tab was asleep
    while (this.next < this.ctx.currentTime + 0.16) this.next += this.playStep(SONGS[this.song], this.step++, this.next);
  }
  playStep(song, step, t) { // one half-beat. Returns how long it lasts
    if (!song.bars) { song.bars = song.tune.split('|').map(b => b.trim().split(/\s+/)); song.low = song.bass.split(' '); song.roots = song.chords.split(' ').map(Number); }
    const half = 30/song.bpm/(this.hurry ? 1.16 : 1), lift = this.hurry ? 1 : 0, scale = SCALES[song.scale], k = step % 8, bar = Math.floor(step/8) % song.bars.length, bus = this.music;
    const pitch = (n, down = 0) => 440*2**((song.root + lift - down + scale[((n - 1) % 7 + 7) % 7] + 12*Math.floor((n - 1)/7) - 69)/12), root = song.roots[bar], when = t + (song.beat === 'bounce' && k % 2 ? half*0.18 : 0);
    const n = song.bars[bar][k]; if (n !== '.' && n !== '-') { let hold = 1; while (k + hold < 8 && song.bars[bar][k + hold] === '-') hold++; this.voice(song.lead, pitch(+n), when, half*hold); }
    const b = song.low[k]; if (b !== '.') { const f = pitch(root + (+b - 1), 24); this.note(f, { when, len: half*1.3, vol: 0.3, type: 'triangle', bus }); this.note(f, { when, len: half*0.8, vol: 0.07, type: 'square', cut: 500, bus }); }
    if (song.arp) for (const q of [0, 1]) { const f = pitch(root + [0, 2, 4, 7][(step*2 + q) % 4]); this.note(f, { when: t + q*half/2, len: half*0.6, vol: 0.045, type: 'sawtooth', cut: 1500, bus, pan: q ? 0.4 : -0.4 }); }
    else if (k % 4 === 2 || song.beat === 'island' && k % 4 === 3) for (const c of [0, 2, 4]) this.note(pitch(root + c, 12), { when, len: half*0.9, vol: 0.05, type: 'triangle', bus, pan: (c - 2)*0.2 });
    this.drums(song.beat, k, when, half); return half;
  }
  voice(kind, f, when, len) {
    const bus = this.music, n = (freq, o) => this.note(freq, { when, bus, ...o });
    if (kind === 'steel') { n(f, { len: 0.42, vol: 0.2 }); n(f*2, { len: 0.22, vol: 0.09 }); n(f*3.01, { len: 0.1, vol: 0.05 }); }
    if (kind === 'pluck') { n(f, { len: 0.35, vol: 0.17, type: 'triangle' }); n(f*2, { len: 0.12, vol: 0.05 }); }
    if (kind === 'twang') { n(f, { len: Math.max(0.3, len*1.1), vol: 0.12, type: 'sawtooth', cut: 1700 }); n(f*1.005, { len: Math.max(0.25, len), vol: 0.08, type: 'square', cut: 1200 }); }
    if (kind === 'toy') { n(f*2, { len: 0.26, vol: 0.13, type: 'triangle' }); n(f*6, { len: 0.06, vol: 0.035 }); n(f, { len: 0.12, vol: 0.06, type: 'square', cut: 1600 }); }
    if (kind === 'synth') { n(f, { len: len*1.05, vol: 0.11, type: 'sawtooth', cut: 2200, attack: 0.03 }); n(f*1.007, { len: len*1.05, vol: 0.09, type: 'sawtooth', cut: 1800, attack: 0.03, pan: 0.3 }); }
    if (kind === 'bell') { n(f, { len: 0.6, vol: 0.16 }); n(f*2.76, { len: 0.25, vol: 0.04 }); n(f*2, { len: 0.4, vol: 0.07 }); }
  }
  drums(beat, k, when, half) {
    const bus = this.music, kick = (v = 0.5) => this.note(140, { when, to: 42, len: 0.16, vol: v, bus }), snare = (v = 0.17) => { this.noise({ when, len: 0.13, vol: v, freq: 1900, q: 0.7, bus }); this.note(210, { when, to: 120, len: 0.08, vol: v*0.6, type: 'triangle', bus }); }, hat = (v = 0.07, late = 0) => this.noise({ when: when + late, len: 0.045, vol: v, kind: 'highpass', freq: 7500, bus, pan: 0.2 });
    if (beat === 'light') { if (k % 4 === 0) kick(0.3); if (k % 4 === 2) hat(0.07); }
    if (beat === 'island') { if (k === 0 || k === 3 || k === 6) kick(k ? 0.32 : 0.45); if (k === 4) snare(0.13); hat(k % 2 ? 0.06 : 0.035); if (k === 3 || k === 7) this.note(880, { when, to: 700, len: 0.06, vol: 0.05, bus, pan: -0.4 }); }
    if (beat === 'gallop') { if (k % 4 === 0) kick(0.45); if (k % 4 === 2) snare(0.13); for (const [late, v] of [[0, 0.07], [half/2, 0.045]]) this.noise({ when: when + late, len: 0.03, vol: v, freq: 1100, q: 5, bus, pan: 0.25 }); }
    if (beat === 'bounce') { if (k % 4 === 0) kick(0.42); if (k % 4 === 2) snare(0.12); hat(k % 2 ? 0.05 : 0.03); }
    if (beat === 'dance') { if (k % 2 === 0) kick(0.45); else hat(0.08); if (k % 4 === 2) snare(0.15); }
    if (beat === 'sleigh') { if (k % 4 === 0) kick(0.36); if (k % 4 === 2) snare(0.09); for (const f of [5200, 6900, 8300]) this.note(f, { when, len: 0.07, vol: k % 2 ? 0.012 : 0.022, bus, pan: -0.25 }); this.noise({ when, len: 0.05, vol: k % 2 ? 0.025 : 0.05, kind: 'highpass', freq: 6000, bus, pan: -0.25 }); }
  }
  tune(list, { type = 'triangle', vol = 0.22, gap = 0.12 } = {}) { list.forEach((n, i) => n !== null && [0, 4, 7].slice(0, i === list.length - 1 ? 3 : 1).forEach(c => this.note(440*2**((n + c - 69)/12), { at: i*gap, len: i === list.length - 1 ? 0.7 : gap*1.5, vol: vol/(i === list.length - 1 ? 1.8 : 1), type }))); }

  // ---- One effect for each thing that happens. v is how loud, pan is left or right ----
  coin(pan, v, run) { const f = 988*2**(Math.min(run, 8)/12); this.note(f, { len: 0.07, vol: 0.1*v, type: 'square', pan, cut: 4000 }); this.note(f*1.335, { at: 0.06, len: 0.22, vol: 0.1*v, type: 'square', pan, cut: 4000 }); }
  jet() { if (!this.ready) return; this.noise({ len: 3.4, vol: 0.2, kind: 'lowpass', freq: 260, to: 900, q: 0.7, attack: 1.3, pan: -0.3 }); this.noise({ at: 0.9, len: 3, vol: 0.13, freq: 1500, to: 480, q: 0.8, attack: 0.9, pan: 0.3 }); } // a jet passing low overhead
  train() { if (!this.ready) return; for (const [at, len] of [[0, 0.22], [0.34, 0.7]]) for (const f of [622, 740, 932]) this.note(f, { at, len, vol: 0.05, type: 'square', cut: 1800, attack: 0.04 }); for (let k = 0; k < 14; k++) this.noise({ at: 0.7 + k*0.2, len: 0.09, vol: 0.12, kind: 'lowpass', freq: 900, to: 300, q: 0.8 }); } // the toy train: a toot, then puffing
  whoosh(pan, v) { this.noise({ len: 0.55, vol: 0.55*v, freq: 500, to: 3200, q: 1.2, pan, attack: 0.05 }); this.note(170, { to: 520, len: 0.4, vol: 0.09*v, type: 'sawtooth', pan, cut: 1400 }); }
  boing(pan, v) { this.note(190, { to: 620, len: 0.26, vol: 0.3*v, pan, type: 'triangle' }); }
  land(pan, v) { this.note(110, { to: 50, len: 0.13, vol: 0.28*v, pan }); this.noise({ len: 0.09, vol: 0.12*v, kind: 'lowpass', freq: 700, pan }); }
  crash(pan, v) { this.noise({ len: 0.16 + v*0.12, vol: 0.38*v, freq: 1300, to: 350, q: 0.6, pan }); this.note(150, { to: 48, len: 0.2, vol: 0.4*v, pan }); for (const f of [523, 817, 1290]) this.note(f, { len: 0.14 + v*0.15, vol: 0.05*v, type: 'square', pan, cut: 3500 }); }
  spin(pan, v) { for (let i = 0; i < 5; i++) this.note(900 - i*120, { at: i*0.13, to: 420 - i*50, len: 0.13, vol: 0.13*v, type: 'triangle', pan }); this.note(120, { to: 45, len: 0.22, vol: 0.35*v, pan }); }
  drop(pan, v) { this.note(1250, { to: 130, len: 0.95, vol: 0.14*v, pan }); }
  got(pan, v) { [784, 988, 1175].forEach((f, i) => this.note(f, { at: i*0.055, len: 0.12, vol: 0.11*v, type: 'triangle', pan })); }
  tick(pan, v) { this.note(1500, { len: 0.025, vol: 0.035*v, type: 'square', pan }); }
  charge(pan, v, level) { this.note(level > 1 ? 1320 : 880, { len: 0.12, vol: 0.09*v, type: 'triangle', pan, to: level > 1 ? 1760 : 1100 }); }
  alarm(pan, v) { this.note(1050, { len: 0.11, vol: 0.1*v, type: 'square', pan, cut: 2600 }); this.note(790, { at: 0.13, len: 0.11, vol: 0.1*v, type: 'square', pan, cut: 2600 }); }
  use(item, pan, v) {
    if (item === 'ball') { this.noise({ len: 0.26, vol: 0.8*v, freq: 2200, to: 500, q: 1.4, pan }); this.note(520, { to: 210, len: 0.16, vol: 0.12*v, type: 'triangle', pan }); }; if (item === 'slick') { this.note(320, { to: 90, len: 0.2, vol: 0.22*v, pan }); this.noise({ at: 0.08, len: 0.14, vol: 0.13*v, kind: 'lowpass', freq: 900, pan }); }
    if (item === 'shield') [523, 659, 784, 1047, 1319].forEach((f, i) => this.note(f, { at: i*0.045, len: 0.4, vol: 0.07*v, pan })); if (item === 'giant') [110, 147, 196, 262].forEach((f, i) => this.note(f, { at: i*0.1, to: f*1.3, len: 0.17, vol: 0.17*v, type: 'sawtooth', cut: 1300, pan }));
    if (item === 'paint') for (let i = 0; i < 4; i++) this.noise({ at: i*0.07, len: 0.12, vol: 0.24*v, kind: 'lowpass', freq: 1500 - i*250, q: 4, pan }); if (item === 'pie') this.note(280, { to: 1150, len: 0.5, vol: 0.13*v, type: 'sawtooth', cut: 2200, pan });
  }
  thud(pan, v) { this.note(85, { to: 32, len: 0.4, vol: 0.5*v, pan }); this.noise({ len: 0.3, vol: 0.3*v, kind: 'lowpass', freq: 650, to: 120, pan }); }

  // ---- Working out what has happened ----
  update(S, map) {
    if (!this.ready || !map || S.world !== map.world) { this.before = null; return; }
    const was = this.before && this.before.world === S.world && this.before; this.before = S; this.mood(S, was, map);
    const people = S.players.filter(p => !p.bot), cols = people.length <= 1 ? 1 : people.length <= 4 ? 2 : 3, pans = new Map(people.map((p, i) => [p.colour, cols === 1 ? 0 : ((i % cols)/(cols - 1) - 0.5)*1.1]));
    this.motors(S, people, pans, map); if (!was || S.phase !== 'race' && S.phase !== 'countdown') return;
    const v = people.length > 3 ? 0.75 : 1, old = new Map(was.players.map(p => [p.colour, p]));
    for (const p of people) {
      const o = old.get(p.colour), pan = pans.get(p.colour); if (!o || o.name !== p.name) continue; const e = this.engines.get(p.colour), now = this.ctx.currentTime;
      if (p.coins > o.coins) { e.run = now - (e.lastCoin || 0) < 0.8 ? (e.run || 0) + 1 : 0; e.lastCoin = now; this.coin(pan, v, e.run); }
      if (p.boost && !o.boost) this.whoosh(pan, v); if (p.air && !o.air && p.vh > 200) this.boing(pan, v); if (!p.air && o.air && !p.fall) this.land(pan, v);
      if (p.fall && !o.fall) this.drop(pan, v); if (p.spin > 0 && !o.spin) this.spin(pan, v); if (p.item && o.roll && !p.roll) this.got(pan, v); if (p.roll && now - (e.ticked || 0) > 0.09) { e.ticked = now; this.tick(pan, v); }
      if (p.uses > o.uses) this.use(p.used, pan, v); if (p.charge > o.charge) this.charge(pan, v, p.charge); if (p.warn && now - (e.warned || 0) > 0.45) { e.warned = now; this.alarm(pan, v); }
      if (o.shield && !p.shield && !p.spin) this.note(1400, { to: 300, len: 0.25, vol: 0.12*v, type: 'triangle', pan }); if (p.lap > o.lap && p.lap < map.laps) this.tune([72, 79], { vol: 0.14, gap: 0.09 });
      if (p.finished !== null && o.finished === null) this.tune(p.place === 1 ? [67, 72, 76, 79, null, 76, 79] : [67, 72, 76], { vol: 0.2, gap: 0.11 });
    }
    const last = Math.max(0, ...was.bumps.map(b => b.id), this.lastBump || 0); for (const b of S.bumps) if (b.id > last) { this.lastBump = b.id; const mine = [b.a, b.b].filter(c => pans.has(c)); if (mine.length) this.crash(pans.get(mine[0]), v*(0.35 + 0.65*b.power)); }
    S.hazards.forEach((z, i) => { const o = was.hazards[i]; if (!o || !(z[5] >= 1) || o[5] >= 1) return; const near = Math.min(...people.map(p => Math.hypot(p.x - z[0], p.y - z[1]))); if (near < 1100) this.thud(0, v*(1 - near/1300)); }); // something has fallen from the sky
  }
  mood(S, was, map) { // the music, the countdown and the fanfares
    const race = S.phase === 'race', count = S.phase === 'countdown' ? Math.ceil(S.clock) : 0;
    if (S.phase === 'countdown') { this.play(null); if (was && count <= 3 && count !== Math.ceil(was.clock)) this.note(440, { len: 0.28, vol: 0.26, type: 'square', cut: 1800 }); }
    if (race && was && was.phase === 'countdown') { this.note(880, { len: 0.6, vol: 0.28, type: 'square', cut: 2600 }); this.note(1320, { len: 0.6, vol: 0.12, type: 'triangle' }); }
    if (race) { this.play(map.id); const left = S.players.filter(p => !p.bot && p.finished === null); if (!this.hurry && S.raceTime > 5 && (left.length ? left : S.players).some(p => p.lap === map.laps)) { this.hurry = true; this.tune([79, 79, 79, 84], { vol: 0.2, gap: 0.1, type: 'square' }); } } // faster on the last lap
    if (S.phase === 'lobby') this.play('lobby', 0.7); if (S.phase === 'results' || S.phase === 'podium') this.play('lobby', 0.8);
    if (!was) return; const start = S.phase !== was.phase && S.phase;
    if (start === 'results') this.tune([60, 64, 67, 72, 67, 72], { vol: 0.24, gap: 0.13 }); if (start === 'podium') this.tune([67, 67, 67, 72, null, 67, 72, 76, 79], { vol: 0.26, gap: 0.14 });
    if (start === 'awards') { this.play(null); this.roll = this.ctx.currentTime; for (let i = 0; i < 26; i++) this.noise({ at: i*0.045, len: 0.05, vol: 0.05 + i*0.006, freq: 420, q: 0.8 }); [72, 76, 79, 84].forEach((n, i) => this.note(440*2**((n - 69)/12), { at: 1.2 + i*0.04, len: 0.9, vol: 0.13, type: 'triangle' })); }
    if (S.phase === 'awards' && this.roll && this.ctx.currentTime - this.roll > 2.6) this.play('lobby', 0.8);
    if (S.news && (!was.news || was.news.id !== S.news.id) || start === 'results' && S.results.some(r => r.raceRecord)) this.tune([72, 76, 79, 84, 79, 84, 88], { vol: 0.2, gap: 0.085, type: 'square' });
  }
  motors(S, people, pans, map) { // every person's engine, tyres and rumble
    const c = this.ctx, t = c.currentTime, live = S.phase === 'race' || S.phase === 'countdown', each = 0.05/Math.sqrt(Math.max(1, people.length));
    for (const [colour, e] of this.engines) if (!people.some(p => p.colour === colour)) { e.level.gain.setTargetAtTime(0, t, 0.05); e.grip.gain.setTargetAtTime(0, t, 0.05); [e.a, e.b, e.s].forEach(o => o.stop(t + 0.4)); this.engines.delete(colour); }
    people.forEach((p, i) => {
      let e = this.engines.get(p.colour);
      if (!e) { e = {}; const pan = c.createStereoPanner(), f = c.createBiquadFilter(); pan.connect(this.motor); f.type = 'lowpass'; e.pan = pan; e.cut = f; e.level = c.createGain(); e.level.gain.value = 0; f.connect(e.level); e.level.connect(pan); [e.a, e.b] = ['sawtooth', 'square'].map(type => { const o = c.createOscillator(); o.type = type; o.connect(f); o.start(); return o; });
        e.s = c.createBufferSource(); e.s.buffer = this.hiss; e.s.loop = true; e.tyre = c.createBiquadFilter(); e.tyre.type = 'bandpass'; e.tyre.Q.value = 3; e.grip = c.createGain(); e.grip.gain.value = 0; e.s.connect(e.tyre); e.tyre.connect(e.grip); e.grip.connect(pan); e.s.start(); this.engines.set(p.colour, e); }
      const speed = Math.abs(p.v)/460, f = (48 + 78*speed + (p.boost ? 26 : 0))*(1 + i*0.035)*(p.size > 2 ? 0.7 : 1)*(p.air ? 1.12 : 1), road = map.paths[p.path].track[p.idx] || {}, rumble = (road.rough || Math.abs(p.off || 0) > road.half) && !p.air && speed > 0.2, on = live && p.finished === null && !p.fall;
      e.pan.pan.setTargetAtTime(pans.get(p.colour), t, 0.1); e.a.frequency.setTargetAtTime(f, t, 0.05); e.b.frequency.setTargetAtTime(f*0.502, t, 0.05); e.cut.frequency.setTargetAtTime(260 + 620*speed, t, 0.06); e.level.gain.setTargetAtTime(on ? each*(0.6 + 0.6*speed) : 0, t, 0.08);
      e.tyre.frequency.setTargetAtTime(p.drift ? 1900 : 170, t, 0.03); e.grip.gain.setTargetAtTime(!on ? 0 : p.drift && !p.air ? 0.05 : rumble ? 0.22 : 0, t, 0.04);
    });
  }
}
