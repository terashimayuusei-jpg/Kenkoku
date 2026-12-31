// 効果音とBGM。すべてその場で合成する。
const Sound = (() => {
  let ac, out, on = true, st, mode = null, step = 0, timer = 0;
  try { on = localStorage.getItem('kao-mute') !== '1'; } catch (e) {}
  function start() { if (ac) { ac.resume && ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? .5 : 0; out.connect(ac.destination); timer = setInterval(seq, 90); } catch (e) { ac = null; } }
  function tone(f, d = .15, type = 'square', v = .15, to = f, at = 0) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); }
  const N = n => 440 * 2 ** ((n - 69) / 12);
  // 行進曲風のくり返し(自作)
  const MEL = [67, 0, 67, 69, 71, 0, 67, 0, 74, 0, 72, 71, 69, 0, 0, 0, 65, 0, 65, 67, 69, 0, 65, 0, 71, 0, 69, 67, 64, 0, 62, 0], BAS = [43, 50, 43, 50, 45, 52, 45, 52, 41, 48, 41, 48, 43, 50, 47, 50];
  let next = 0;
  function seq() { if (!ac || !mode || !on) { next = 0; return; } const b = mode === 'make' ? .17 : .145; if (next < ac.currentTime) next = ac.currentTime + .05; while (next < ac.currentTime + .2) { const at = next - ac.currentTime, m = MEL[step % 32]; if (m && mode !== 'make') tone(N(m), .16, 'square', .035, N(m), at); if (step % 2 === 0) tone(N(BAS[(step >> 1) % 16]), .14, 'triangle', .11, N(BAS[(step >> 1) % 16]), at); if (mode === 'make' && step % 4 === 2) tone(N(BAS[(step >> 1) % 16] + 24), .06, 'square', .03, undefined, at); next += b; step++; } }
  return {
    start, bgm: m => mode = m, get on() { return on; },
    toggle() { on = !on; if (out) out.gain.value = on ? .5 : 0; try { localStorage.setItem('kao-mute', on ? '0' : '1'); } catch (e) {} return on; },
    stretch(l) { if (ac && ac.currentTime - (st || 0) > .05) { st = ac.currentTime; tone(130 + l * 420, .05, 'sawtooth', .035, 150 + l * 460); } },
    boing(l = .5) { tone(180 + 260 * l, .32, 'sine', .3, 90); tone(300 + 300 * l, .2, 'triangle', .12, 110, .06); },
    tap() { tone(520, .06, 'square', .06, 700); }, hit(k = 0) { tone(150 + k * 300, .1, 'sawtooth', .12, 80); tone(700 + k * 500, .05, 'square', .05); },
    tick(s) { tone(s ? 780 : 240, .09, 'square', .08, s ? 1040 : 180); }, coin() { tone(988, .07, 'square', .07); tone(1319, .22, 'square', .07, 1319, .07); },
    win() { [67, 71, 74, 79].forEach((n, i) => tone(N(n), .22, 'square', .09, N(n), i * .1)); }, lose() { [62, 61, 60, 55].forEach((n, i) => tone(N(n), .3, 'sawtooth', .07, N(n) * .97, i * .17)); }, alarm() { for (let i = 0; i < 4; i++) tone(i % 2 ? 620 : 880, .16, 'square', .1, undefined, i * .17); },
  };
})();
