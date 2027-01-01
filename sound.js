// 効果音とBGM。すべてその場で合成する。やわらかい音だけを使い、軽い残響をかける。
export const Sound = (() => {
  let ac, out, wet, on = true, st = 0, mode = null, step = 0, next = 0;
  try { on = localStorage.getItem('kao-mute') !== '1'; } catch (e) {}
  const VOL = .55, N = n => 440 * 2 ** ((n - 69) / 12);
  function start() {
    if (ac) { ac.resume && ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? VOL : 0; out.connect(ac.destination);
      const len = ac.sampleRate * 1.8 | 0, b = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; } const cv = ac.createConvolver(); cv.buffer = b; wet = ac.createGain(); wet.gain.value = .22; wet.connect(cv).connect(out); setInterval(seq, 120);
    } catch (e) { ac = null; }
  }
  function tone(f, d = .3, v = .12, { type = 'sine', to = f, at = 0, a = .004, lp = 0 } = {}) {
    if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    let n = o; if (lp) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q); n = q; } n.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + d + .03);
  }
  const key = (n, at = 0, v = .1, d = 1.1) => { tone(N(n), d, v, { at }); tone(N(n + 12), d * .5, v * .28, { at }); tone(N(n), d * .7, v * .25, { type: 'triangle', at, lp: 1400 }); };
  // ゆったりした分散和音のくり返し(自作)
  const CH = [[48, 55, 64, 67, 71], [45, 52, 60, 64, 67], [41, 48, 57, 60, 64], [43, 50, 57, 60, 65], [40, 47, 55, 62, 64], [45, 52, 60, 64, 71], [38, 45, 53, 57, 64], [43, 50, 55, 62, 65]], PT = [0, 2, 3, 4, 3, 2, 4, 3];
  function seq() { if (!ac || !mode || !on) { next = 0; return; } const b = mode === 'make' ? .36 : .3; if (next < ac.currentTime) next = ac.currentTime + .05; while (next < ac.currentTime + .3) { const at = next - ac.currentTime, c = CH[(step >> 3) % 8], i = step % 8; if (i === 0) key(c[0], at, .075, 2.4); if (mode !== 'make' || i % 2 === 0) key(c[PT[i]] + (mode === 'make' ? 12 : 0), at, i === 0 ? .03 : .032, 1.3); next += b; step++; } }
  return {
    start, bgm: m => mode = m, get on() { return on; },
    toggle() { on = !on; if (out) out.gain.value = on ? VOL : 0; try { localStorage.setItem('kao-mute', on ? '0' : '1'); } catch (e) {} return on; },
    stretch(l) { if (ac && ac.currentTime - st > .06) { st = ac.currentTime; tone(120 + l * 300, .09, .05, { type: 'triangle', to: 130 + l * 330, lp: 900 }); } },
    boing(l = .5) { tone(150 + 190 * l, .4, .26, { to: 78 }); tone(320 + 240 * l, .22, .05, { type: 'triangle', to: 120, at: .05, lp: 1200 }); },
    tap() { tone(880, .07, .05, { to: 1100 }); }, hit(k = 0) { tone(92 + k * 90, .22, .32, { to: 48 }); tone(520 + k * 420, .1, .05, { type: 'triangle' }); },
    tick(s) { s ? key(79, 0, .06, .5) : tone(196, .25, .08, { type: 'triangle', to: 170, lp: 900 }); }, coin() { key(83, 0, .05, .7); key(88, .08, .05, .9); },
    win() { [60, 64, 67, 71, 76].forEach((n, i) => key(n + 7, i * .085, .08, 1.6)); }, lose() { [62, 60, 56, 53].forEach((n, i) => key(n, i * .2, .08, 1.2)); }, alarm() { [0, .32, .64].forEach(at => { tone(110, .5, .26, { at, to: 70 }); key(56, at, .07, .6); key(57, at, .05, .6); }); },
  };
})();
