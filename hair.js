// 髪。毛束の道すじを頭の形にそって計算し、幅のある束と細い毛の2層で作る。
import * as THREE from './vendor/three.min.js';
const { sin, cos, PI, sqrt, exp, abs, max, min, hypot, atan2, floor } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const C0 = [0, 0, -.02];
// 生え際の高さ(face.js の GLSL と同じ式)
const hairline = (x, y, z) => { const a = abs(atan2(x, z + .05)); let h = lerp(.5, .44, ss(0, .6, a)); h = lerp(h, -.05, ss(.62, 1.12, a)); h = lerp(h, -.02, ss(1.2, 1.5, a)) - .24 * ss(1.14, 1.27, a) * ss(1.5, 1.38, a); h = lerp(h, -.95, ss(1.65, 2.1, a)); return y - h; };
// 頭の半径表(耳は除く)
function headTable(b, n) {
  const NA = 72, NE = 48, R = new Float32Array(NA * NE); for (let i = 0; i < n; i++) { const x = b[i * 3] - C0[0], y = b[i * 3 + 1] - C0[1], z = b[i * 3 + 2] - C0[2]; if (abs(x) > .88 && y < .12 && y > -1 && z > -.5 && z < .5) continue; if (y < -2.2) continue; const r = hypot(x, y, z), a = (atan2(x, z) / (2 * PI) + .5) * NA | 0, e = (Math.acos(clamp(y / r, -1, 1)) / PI) * NE | 0; const k = min(NE - 1, e) * NA + a % NA; if (r > R[k]) R[k] = r; }
  for (let it = 0; it < 14; it++) { const q = R.slice(); for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { if (R[e * NA + a]) continue; let s = 0, c = 0; for (const [da, de] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const E = e + de; if (E < 0 || E >= NE) continue; const v = R[E * NA + (a + da + NA) % NA]; if (v) { s += v; c++; } } if (c) q[e * NA + a] = s / c; } R.set(q); }
  for (let it = 0; it < 2; it++) { const q = R.slice(); for (let e = 1; e < NE - 1; e++) for (let a = 0; a < NA; a++) q[e * NA + a] = max(R[e * NA + a] * .995, (R[e * NA + a] * 2 + R[e * NA + (a + 1) % NA] + R[e * NA + (a + NA - 1) % NA] + R[(e + 1) * NA + a] + R[(e - 1) * NA + a]) / 6); R.set(q); }
  return (x, y, z) => { const r = hypot(x, y, z) || 1, a = (atan2(x, z) / (2 * PI) + .5) * NA - .5, e = Math.acos(clamp(y / r, -1, 1)) / PI * NE - .5, a0 = floor(a), e0 = clamp(floor(e), 0, NE - 2), fa = a - a0, fe = clamp(e - e0, 0, 1), g = (i, j) => R[j * NA + (i + NA * 2) % NA]; return (g(a0, e0) * (1 - fa) + g(a0 + 1, e0) * fa) * (1 - fe) + (g(a0, e0 + 1) * (1 - fa) + g(a0 + 1, e0 + 1) * fa) * fe; };
}

// ───── 髪型 ─────
// 各根元について {d:最初の向き, tip:毛先の高さ, short:長さ, ...} を返す。x,y,z は根元、a は正面からの角度(0〜π)、s は左右、r は乱数
const dn = y => lerp(-.95, .0, ss(.05, .6, y)), nape = (x, z, r) => ({ d: [x * .5, -.55, -.5], tip: -.88 - r() * .2, sil: -.03, w: .012, thin: 1 });
// つむじから流れる短い髪。えりあしと耳まわりは短く刈る
const flow = (x, y, z, r, L = 1, vol = 1) => ({ d: [x - .08, (y - 1) * .7 - .1, z + .42], tip: -1.05, short: lerp(.30, .64, ss(-.35, .8, y)) * lerp(.55, 1, ss(-.75, -.25, y)) * L * (.72 + r() * .42), sil: -.012 * (y < .1), lift: lerp(.0, .075, ss(.1, .75, y)) * vol, w: lerp(.004, .022, ss(0, .6, y)), thin: y < .1 ? 1 : 0, cov: 1 });
const side = (x, y, z, s, r, L = 1, w = .014) => ({ d: [s * .5, .05, -.25 - r() * .5], tip: -.25, short: lerp(.30, .46, ss(.3, .7, y)) * L * (.7 + r() * .5), sil: -.006, lift: lerp(.012, .05, ss(.35, .7, y)), w, cov: 1 });
const burn = (s, y, r, L = 1) => ({ d: [s * .15, -1, -.16], tip: -1, short: (y > .25 ? .36 : .22) * L * (.8 + r() * .4), sil: -.01, lift: .01 + .03 * ss(.2, .5, y), w: .006, thin: 1, burn: 1 });
// こめかみにかぶさる毛束
const lock = (s, y, r, L = 1) => ({ d: [s * .25, -1, .10 - r() * .25], tip: -.42, short: lerp(.26, .42, ss(-.05, .3, y)) * L * (.75 + r() * .45), sil: .0, lift: .022 + .03 * ss(.1, .4, y), w: .016, flare: .15, cov: 1 });
export const STYLES = [
  { name: 'ナチュラルショート', vol: .07, make(x, y, z, a, s, r) {
    if (y > .40 && z > .1 && abs(x) < .74) { const c = clamp((x + .30) / .9, 0, 1), g = r(), q = sin(x * 15 + 1) * .5 + .5; return { d: [.72 + x * .35 + (r() - .5) * .3, .42, .9], tip: lerp(.16, .0, c) - g * .10 - q * .11 - .10 * x * x, sil: .0, lift: .095, w: .036, bang: 1, sweep: .30 + q * .12, thin: r() < .6 ? 1 : 0 }; }
    if (a < 1.5 && y < .34) return y > -.06 ? lock(s, y, r, 1) : burn(s, y, r, 1.05); if (a < 1.55 && y < .74) return side(x, y, z, s, r, 1.05, .022); return flow(x, y, z, r, 1, 1.15); } },
  { name: 'センターパート', vol: .065, make(x, y, z, a, s, r) {
    if (a < 1.45 && y > .30) { const f = ss(.95, .35, a); return { d: [s * 1, .55 - abs(x) * .6, lerp(.05, .7, ss(.3, .95, z))], tip: lerp(-.20, -.02, f) - r() * lerp(.22, .34, f), sil: .012, lift: .06 + f * .08, flare: .5 * f + .15, w: .036 }; }
    if (a < 1.5) return burn(s, y, r, 1.3); return flow(x, y, z, r, 1.08); } },
  { name: '七三分け', vol: .05, make(x, y, z, a, s, r) { const pt = -.34;
    if (y > .36 && z > -.05 && a < 1.45) { if (x > pt) { const f = ss(pt, .5, x); return { d: [1, lerp(1.0, .25, f), lerp(.45, .05, f)], tip: lerp(.14, -.10, f) - r() * .1, sil: .0, lift: lerp(.15, .06, f), w: .012 }; } return { d: [-1, -.1, -.15], tip: -.1 - r() * .08, short: .5, lift: .035, w: .006 }; }
    if (a < 1.5 && y < .3) return y > 0 ? lock(s, y, r, .8) : burn(s, y, r, .9); if (a < 1.55 && y < .7) return side(x, y, z, s, r, 1, .006); return { ...flow(x, y, z, r, .95, .8), w: .008 }; } },
  { name: '無造作パーマ', vol: .11, K: 26, make(x, y, z, a, s, r) {
    if (y > .40 && z > .1 && abs(x) < .74) { const q = x > -.12 ? 1 : -1; return { d: [q * (.45 + r() * .7), .5, .75], tip: .06 - r() * .30 - abs(x) * .25, sil: .0, lift: .13, w: .062, wave: 1, bang: 1, flare: .4 }; }
    if (a < 1.5 && y < .46) return { ...burn(s, y, r, 1.9), w: .035, wave: 1, lift: .05 }; if (a < 1.55 && y < .74) return { ...side(x, y, z, s, r, 1.45, .05), wave: 1, lift: .09 }; const o = flow(x, y, z, r, 1.3, 1.6); return { ...o, w: .055, wave: 1, thin: 0 }; } },
  { name: '短髪', vol: .035, make(x, y, z, a, s, r) {
    if (y > .44 + r() * .2) { const f = ss(.1, .95, z); return { up: 1, d: [x * .55 + (r() - .5) * .35, lerp(.75, 1, f), lerp(-.45, .75, f) + (r() - .5) * .3], len: lerp(.24, .34, f) * (.8 + r() * .4), w: .012, lift: .05 }; }
    if (a < 1.5 && y < .3) return burn(s, y, r, .72); if (a < 1.55) return side(x, y, z, s, r, .72, .006); return flow(x, y, z, r, .72, .3); } },
  { name: 'オールバック', vol: .05, make(x, y, z, a, s, r) {
    if (y > .25 && a < 1.7) return { d: [x * .25, y > .42 ? .95 : .15, -.75], tip: -.75, short: 1.15 + r() * .35, sil: .0, lift: .09 * ss(.3, .55, y) + .012, w: .008 };
    if (a < 1.5) return { d: [s * .1, -.35, -1], tip: -1, short: .34 + r() * .1, w: .004, thin: 1 }; return { ...flow(x, y, z, r, 1.05, .5), w: .006 }; } },
  { name: 'マッシュ', vol: .075, make(x, y, z, a, s, r) {
    if (y > .40 && z > .0 && abs(x) < .70) return { d: [x * .5 + .22, .25, 1], tip: .0 - r() * .2 - x * x * .5, sil: .0, lift: .07, w: .02, bang: 1, sweep: .3 };
    if (a < 1.5 && y <= .15) return y > -.08 ? lock(s, y, r, 1.15) : burn(s, y, r, 1.3); if (a <= 1.5) return { d: [s * .7, .0, .6], tip: -.3 - r() * .22, sil: .0, lift: .045, curlIn: .25, w: .02 }; return flow(x, y, z, r, 1.15, 1.2); } },
  { name: 'セミロング', vol: .07, long: 1, lg: 1, make(x, y, z, a, s, r) {
    if (a < 1.5 && y > .28) return { d: [s, .5, lerp(0, .45, ss(.3, .95, z))], tip: -1.25 - r() * .5, sil: .01, lift: .08, w: .035, front: 1, flare: .5 };
    return { d: [x * .6, dn(y) - .2, z * .3 - .3], tip: -1.55 - r() * .45, sil: .0, lift: .06, w: .03, flare: .5 }; } },
  { name: 'ロング', vol: .07, long: 1, lg: 1, K: 40, make(x, y, z, a, s, r) {
    if (y > .47 && z > .45 && abs(x) < .40 && r() < .55) return { d: [x * 1.1, .2, 1], tip: .0 - r() * .17 - abs(x) * .75, sil: .0, lift: .07, w: .018, bang: 1, thin: 1 };
    if (a < 1.5 && y > .28) return { d: [s, .45, lerp(0, .45, ss(.3, .95, z))], tip: -2.1 - r() * .65, sil: .03, lift: .085, w: .04, wave: 1, front: 1 };
    return { d: [x * .6, dn(y) - .2, z * .3 - .3], tip: -2.2 - r() * .6, sil: .04, lift: .07, w: .04, wave: 1 }; } },
  { name: 'ボブ', vol: .065, make(x, y, z, a, s, r) {
    if (y > .47 && z > .45 && abs(x) < .42 && r() < .7) return { d: [x * .8, .15, 1], tip: -.05 - r() * .1 - abs(x) * .3, sil: .0, lift: .06, w: .01, bang: 1, thin: 1 };
    if (a < 1.5 && y > .28) return { d: [s, .4, lerp(0, .4, ss(.3, .95, z))], tip: -1.32 - r() * .1, sil: .05, lift: .08, curlIn: 1, w: .01, front: 1 };
    return { d: [x * .6, dn(y) - .2, z * .3 - .3], tip: -1.3 - r() * .12, sil: .05, lift: .07, curlIn: 1, w: .01 }; } },
  { name: 'ひとつ結び', vol: .03, long: 1, lg: 1, pony: [0, .42, -1.2], make(x, y, z, a, s, r) {
    if (abs(x) > .36 && abs(x) < .60 && z > .55 && y < .62 && r() < .45) return { d: [s * .9, .05, .55], tip: -.9 - r() * .4, sil: .0, lift: .05, w: .03, front: 1, thin: 1 };
    return { pony: 1, sil: .0, w: .004 }; } },
];

function guide(root, st, o, R, r) { // 1本の道すじを積分する
  const P = [root.slice()], rr = R(root[0] - C0[0], root[1] - C0[1], root[2] - C0[2]); let p = root.slice(); const nr = root.map((v, i) => (v - C0[i]) / rr), out = o.layer; let v, L = 0; const ds = .055;
  if (o.pony) { const q = st.pony, top = [q[0], q[1], q[2]], n = 12; for (let i = 1; i <= n; i++) { const t = i / n; let c = root.map((a, k) => lerp(a, top[k], t)); const d = c.map((a, k) => a - C0[k]), l = hypot(...d), h = R(...d) + .018 + out * .035 + sin(t * PI) * .012; if (l < h || t < .9) c = c.map((a, k) => C0[k] + d[k] / l * max(lerp(h, l, ss(.75, 1, t)), t > .9 ? 0 : h)); P.push(c); } const a = r() * 2 * PI, sp = sqrt(r()) * .15; p = [top[0] + cos(a) * sp * .5, top[1] + .05 + sin(a) * sp * .5, top[2] - .05]; P.push(p.slice()); v = [cos(a) * .35, .55 + sin(a) * .25, -1]; let l = hypot(...v); v = v.map(k => k / l); for (let i = 0; i < 40; i++) { v[1] -= .13; l = hypot(...v); v = v.map(k => k / l); const t = i / 40; p = p.map((k, j) => k + v[j] * ds * 1.1); p[0] += sin(t * 9 + a) * .006; P.push(p.slice()); if (p[1] < -1.5 - sp) break; } return P; }
  v = o.d.slice(); let l = hypot(...v); v = v.map(k => k / l); const dt = v[0] * nr[0] + v[1] * nr[1] + v[2] * nr[2]; v = v.map((k, i) => k - dt * nr[i]); l = hypot(...v) || 1; v = v.map((k, i) => k / l + nr[i] * (o.lift || .03) * 2.2 * ss(-.1, .4, root[1])); const side = root[0] >= 0 ? 1 : -1, base = .012 + out * st.vol, lift = (o.lift || 0) * (.35 + .65 * out);
  if (o.up) { const ds2 = .045, n = o.len / ds2; for (let i = 0; i < n; i++) { const t = i / n; l = hypot(...v); v = v.map(k => k / l); p = p.map((k, j) => k + v[j] * ds2); const d = p.map((k, j) => k - C0[j]), rl = hypot(...d), e = R(...d) + .03 + out * .06 - rl; if (e > 0) p = p.map((k, j) => k + d[j] / rl * e); P.push(p.slice()); v[1] -= .02 + .17 * t; v[2] -= .03 + .17 * t; v[0] += .03 + x0(p) * .05; } return P; }
  for (let i = 0; i < 80; i++) {
    l = hypot(...v); v = v.map(k => k / l); p = p.map((k, j) => k + v[j] * ds); L += ds;
    const d = p.map((k, j) => k - C0[j]), rl = hypot(...d), hr = R(...d), want = hr + base * ss(0, .35, L) + lift * (.5 + .5 * ss(.06, .5, abs(p[0]))) * ss(0, .2, L) * ss(-.9, .3, p[1]) + (o.sil || 0) * ss(.3, 1.1, L);
    if (p[1] > -1.3) { const e = want - rl; if (e > 0) { const kk = p[1] > -.8 ? .75 : .35; p = p.map((k, j) => k + d[j] / rl * e * kk); const vn = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / rl; if (vn < 0) v = v.map((k, j) => k - d[j] / rl * vn); } else if (p[1] > -.2 || o.thin) { const g = min(.4, -e * (o.thin ? 2.2 : 1.1)); v = v.map((k, j) => k - d[j] / rl * g); } }
    v[1] -= .15 + .12 * ss(.3, 1, L); if (o.sweep) v[0] += o.sweep * .12;
    if (p[1] < -.75 && (st.long || o.curlIn)) { const rho = hypot(p[0], p[2] + .05) || 1, tgt = lerp(lerp(.98, .78, ss(-.8, -1.5, p[1])), .98, ss(-1.8, -2.2, p[1])) + .22 * ss(-2.1, -2.8, p[1]) + (o.sil || 0) + out * .1; const e = clamp(tgt - rho, -.2, .2); p[0] += p[0] / rho * e * .12; p[2] += (p[2] + .05) / rho * e * .12; v[0] *= .84; v[2] *= .84; if (o.front) p[2] += .006 * ss(-1.2, -2, p[1]); }
    const near = p[1] - o.tip; if (o.curlIn && near < .36) { const q = 1 - near / .36; v[0] -= side * .16 * o.curlIn * q * min(1, abs(p[0]) * 1.6); v[2] -= (p[2] > 0 ? .1 : -.1) * o.curlIn * q; } if (o.flare && near < .26) { const q = (1 - near / .26) * o.flare; v[0] += side * .16 * q; v[1] += .07 * q; v[2] += (p[2] < 0 ? -.1 : .03) * q; }
    P.push(p.slice()); if (p[1] < o.tip || L > (o.short || 9)) break;
  }
  return P;
}
const x0 = p => clamp(p[0], -.5, .5);
function resample(P, K) { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); const L = s[s.length - 1], o = []; let j = 0; for (let k = 0; k < K; k++) { const t = L * k / (K - 1); while (j < s.length - 2 && s[j + 1] < t) j++; const f = (t - s[j]) / max(1e-6, s[j + 1] - s[j]); o.push([0, 1, 2].map(a => lerp(P[j][a], P[j + 1][a], clamp(f, 0, 1)))); } return [o, L]; }

export function ribbons(list, K, strand) { // 毛の列を1つの形にまとめる
  const I8 = (v, n) => max(-1, min(1, v)) * n;
    const nS = list.length, V = nS * K * 2, pos = new Float32Array(V * 3), tan = new Int8Array(V * 4), nor = new Int8Array(V * 4), inf = new Int16Array(V * 4), uv = new Uint16Array(V * 2), idx = new Uint32Array(nS * (K - 1) * 6); let v = 0, q = 0;
    for (const { P, w0, w1, rd, lay, U } of list) { const b = v; for (let k = 0; k < K; k++) { const a = P[max(0, k - 1)], c = P[min(K - 1, k + 1)], p = P[k]; let t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const l = hypot(...t) || 1; t = t.map(x => x / l); const ho = [p[0], (p[1] > -.1 ? p[1] - C0[1] : 0) * .9, p[2] + .05], hl = hypot(...ho) || 1, n = ho.map(x => x / hl), u = k / (K - 1), w = lerp(w0, w1, strand ? u * u : ss(.5, 1, u)) * (strand ? .25 + .75 * ss(0, .1, u) : ss(-.05, .2, u) * .7 + .3);
      for (const sd of [-1, 1]) { pos.set(p, v * 3); tan.set(t.map(x => I8(x, 127)), v * 4); nor.set(n.map(x => I8(x, 127)), v * 4); inf.set([sd * w * 327670, rd * 32767, lay * 32767, u * 32767], v * 4); uv.set(strand ? [32767, u * 65535] : [(U + (sd * .5 + .5) * .25) * 65535, u * 65535], v * 2); v++; } if (k < K - 1) { const e = b + k * 2; idx.set([e, e + 1, e + 2, e + 1, e + 3, e + 2], q); q += 6; } } }
    const G = new THREE.BufferGeometry(), at = (n, a, c, nm) => G.setAttribute(n, new THREE.BufferAttribute(a, c, nm)); at('position', pos, 3); at('normal', nor, 4, true); at('aT', tan, 4, true); at('aI', inf, 4, true); at('uv', uv, 2, true); G.setIndex(new THREE.BufferAttribute(idx, 1)); return G;
}

export const quality = { hair: 1 };
export function makeHair(si, base, part, X) {
  const st = STYLES[si], r = rng(77 + si * 13), R = headTable(base, part.n), NC = 640, K = st.K || (st.long ? 26 : 15), g = new THREE.Group(), clumps = [];
  for (let i = 0; i < NC * 2.2; i++) { const y = 1 - 2 * (i + .5) / (NC * 2.2), q = sqrt(1 - y * y), a = i * 2.399963, d = [q * sin(a), y, q * cos(a)], rr = R(...d), p = d.map((v, k) => C0[k] + v * rr); if (hairline(...p) >= 0) clumps.push(p); }
  const gd = clumps.map(p => { const a = abs(atan2(p[0], p[2] + .05)), s = p[0] >= 0 ? 1 : -1, o = st.make(p[0], p[1], p[2], a, s, r); o.edge = hairline(...p) < (p[1] > .3 ? .085 : .05); o.layer = clamp(r() * .75 + (p[1] > .5 ? .25 : 0), 0, 1); const [P, L] = resample(guide(p, st, o, R, r), K); if (o.w) { const ph = o.wave ? (atan2(p[0], p[2]) * 1.2 + r() * .9) : r() * 6.28, f = o.wave ? 3.6 + r() * .6 : 3 + r() * 3; for (let k = 1; k < K; k++) { const t = k / (K - 1), am = o.w * (o.wave ? ss(.22, .7, t) : ss(.12, .6, t)), th = ph + max(0, t * L - .5) * f, q = P[k], ho = hypot(q[0], q[2]) || 1, c = cos(th) * am, e = sin(th) * am; q[0] += q[0] / ho * max(c, -.02) + q[2] / ho * e; q[2] += q[2] / ho * max(c, -.02) - q[0] / ho * e; } } return { P, L, o }; });
  const shell = new Float32Array(48); // 王冠をのせる高さでの髪のふくらみ
  for (const { P } of gd) for (const p of P) if (p[1] > CROWN_Y - .1 && p[1] < CROWN_Y + .1) { const k = ((atan2(p[0], p[2] + .1) / (2 * PI) + .5) * 48 | 0) % 48; shell[k] = max(shell[k], hypot(p[0], p[2] + .1)); }
  g.userData.shell = shell;
  const build = (list, strand) => ribbons(list, K, strand);
  const cut = (P, f) => P.map((_, k) => { const t = k * f, i = min(K - 2, floor(t)), g = t - i; return [0, 1, 2].map(a => lerp(P[i][a], P[i + 1][a], g)); });
  const cards = [], fine = [], off = (c, am, up = 0) => { const a = r() * 6.283, m = sqrt(r()) * am, e = [cos(a) * m, sin(a) * m], conv = c.o.burn ? .05 : c.o.wave ? .45 : .6; return c.P.map((p, k) => { const t = k / (K - 1), ho = hypot(p[0], p[2]) || 1, sp = (1 - conv * ss(.1, .95, t)) * (c.o.edge ? 1 : ss(-.25, .2, t + .02)), q = e[0] * sp, h = abs(e[1]) * .4 * sp + up * ss(.02, .2, t); return [p[0] + p[2] / ho * q + p[0] / ho * h, p[1] + e[1] * sp * (p[1] > .3 ? .8 : .15), p[2] - p[0] / ho * q + p[2] / ho * h]; }); };
  for (const c of gd) { const { o } = c, nC = o.edge ? (o.bang ? 1 : 0) : o.cov ? 7 : o.burn ? 0 : o.thin ? 2 : 3, k0 = o.edge ? .5 : o.cov ? .9 : o.thin ? .6 : 1; for (let k = 0; k < nC; k++) cards.push({ P: cut(off(c, .075 * k0), (st.long ? 1 : .92) - r() * (st.long ? .16 : .24)), w0: (o.cov ? .040 : .066) * k0, w1: o.bang ? .006 : st.long ? .018 * k0 : .004, rd: r(), lay: .38 + o.layer * .34, U: floor(r() * 4) * .25 });
    const nF = (st.K ? 12 : st.long ? 18 : 30) * (o.burn ? 4 : o.edge ? 2.6 * max(1, .8 / quality.hair) : o.thin ? 1.5 : 1) * quality.hair | 0; for (let k = 0; k < nF; k++) { const P = off(c, o.burn ? .15 : o.edge ? .115 : .115 * k0, .014), fly = r() < .06 ? .09 : .02, fx = (r() - .5) * fly, fy = (r() - .5) * fly, fz = (r() - .5) * fly; P.forEach((p, i) => { const t = (i / (K - 1)) ** 1.5 * 2; p[0] += fx * t; p[1] += fy * t; p[2] += fz * t; }); fine.push({ P: cut(P, 1 - r() * r() * .34), w0: .0021, w1: .0008, rd: r(), lay: o.burn ? .62 + r() * .3 : clamp(.3 + o.layer * .4 + r() * .35, 0, 1), U: 0 }); } }
  for (const [list, strand] of [[cards, 0], [fine, 1]]) { const m = new THREE.Mesh(build(list, strand), strand ? X.mat.strand : X.mat); m.frustumCulled = false; m.receiveShadow = true; if (!strand) { m.castShadow = true; m.customDepthMaterial = X.mat.userData.dm || (X.mat.userData.dm = hairDepth(X, 0)); } g.add(m); }
  return g;
}
export const CROWN_Y = .74;
export const hairRes = { value: new THREE.Vector2(800, 800) };
const EXPAND = (strand, cov) => `vec3 kV=normalize((inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-kP); vec3 kS=${strand ? 'normalize(cross(kT,kV))' : 'normalize(cross(kT,mix(kN,kV,.35)))'}; ${cov ? 'float kw=abs(aI.x)*.1, kx=-(modelViewMatrix*vec4(kP,1.)).z*1.3/(projectionMatrix[1][1]*uRes.y); vCv=min(1.,kw/kx); kP+=kS*sign(aI.x)*max(kw,kx);' : 'kP+=kS*aI.x*.1;'}`;
let cardTex; function strandTex() { if (cardTex) return cardTex; const S = 1024, W = S / 4, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); }, g = mk(), m = mk(), r = rng(5); g.fillStyle = 'rgb(130,128,0)'; g.fillRect(0, 0, S, S); m.fillStyle = '#000'; m.fillRect(0, 0, S, S); m.strokeStyle = '#fff'; g.lineCap = m.lineCap = 'round';
  for (let q = 0; q < 4; q++) for (let i = 0; i < 230; i++) { const X = q * W, u = r(), x = X + 14 + u * (W - 28), e = abs(u * 2 - 1), core = e < .72 && i < 110, len = (core ? .6 + r() * .3 : .55 + r() * .45) * (1 - e * .22) * S, st = r() * r() * (40 + e * 200), cx = X + W / 2, pull = .18 + r() * .25, lw = core ? 2.6 + r() * 3.2 : 1.3 + r() * 1.5, j = (r() - .5) * 18, X1 = x + (cx - x) * pull + j, y1 = S - len, k = (r() - .5) * 20; g.strokeStyle = `rgb(${core ? 75 + r() * 85 | 0 : 120 + r() * 135 | 0},${r() * 255 | 0},0)`; for (const c of [g, m]) { const z = c === g ? 1.6 : 0; c.lineWidth = lw + z; c.beginPath(); c.moveTo(x, S - st); c.bezierCurveTo(x + j, 720, x + k, 380, X1, y1 + 90); c.stroke(); c.lineWidth = lw * .55 + z; c.lineTo(X1 + j * .2, y1 + 30); c.stroke(); c.lineWidth = lw * .28 + z; c.lineTo(X1 + j * .3, y1); c.stroke(); } }
  const A = g.getImageData(0, 0, S, S).data, B = m.getImageData(0, 0, S, S).data, D = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (y * S + x) * 4, b = ((S - 1 - y) * S + x) * 4; D[b] = A[a]; D[b + 1] = A[a + 1]; D[b + 3] = B[a]; }
  cardTex = new THREE.DataTexture(D, S, S); cardTex.magFilter = THREE.LinearFilter; cardTex.minFilter = THREE.LinearMipmapLinearFilter; cardTex.generateMipmaps = true; cardTex.anisotropy = 8; cardTex.needsUpdate = true; return cardTex; }
function hairDepth(X, strand) { const m = X.deformable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...(strand ? {} : { map: strandTex(), alphaTest: .4 }) }), X.tune, X.hD, 'hd' + strand, s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec4 aI;').replace('kT=vec3(1.,0.,0.); kaoDeform(kP,kN,kT);', `kT=aT.xyz; kaoDeform(kP,kN,kT); ${EXPAND(strand)}`); }); return m; }
export function hairMaterial(deformable, tune, hD, tag = 'hair') {
  const U = { uRes: hairRes, uRoot: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uGray: { value: 0 } };
  const mk = strand => deformable(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, side: THREE.DoubleSide, envMapIntensity: .5, ...(strand ? { transparent: true, depthWrite: false } : { alphaToCoverage: true, map: strandTex(), alphaTest: .3 }) }), tune, hD, tag + strand, s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec4 aI; varying vec3 vT; varying vec4 vI; varying vec3 vR; varying float vCv; uniform vec2 uRes;').replace('kT=vec3(1.,0.,0.); kaoDeform(kP,kN,kT);', `kT=aT.xyz; kaoDeform(kP,kN,kT); vCv=1.; ${EXPAND(strand, strand)} vT=normalize(normalMatrix*kT); vI=aI; vR=position;`); if (tag === 'fur') s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=projectionMatrix*(mvPosition+vec4(0.,0.,.035,0.)); gl_Position.z=q.z/q.w*gl_Position.w; }'); // 眉とひげは、肌が動いても埋もれないように
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT; varying vec4 vI; varying vec3 vR; varying float vCv; uniform vec3 uRoot,uTip; uniform float uGray; float kNoise; vec3 kCol;')
      .replace('#include <map_fragment>', `${strand ? 'float tx=.75; diffuseColor.a=min(1.,vCv*1.25)*(1.-.8*smoothstep(.70,1.,vI.w)); if(diffuseColor.a<.02) discard;' : 'vec4 sm=texture2D(map,vMapUv); diffuseColor.a*=sm.a; float tx=sm.r;'} kNoise=${strand ? 'mix(.25,.8,fract(vI.y*7.31))' : 'fract(vI.y*7.31+sm.g*.9)'}; float u=vI.w; vec3 c=mix(uRoot,uTip,smoothstep(.05,.85,u)*.8+kNoise*.2); c=mix(c,vec3(.50,.49,.47),step(1.-uGray,fract(vI.y*13.7+${strand ? '0.' : 'sm.g*3.1'}))*.85); c*=mix(.66,1.22,kNoise)*mix(.80,1.06,tx); c*=mix(.20,1.,vI.z*.75+.25*smoothstep(.0,.3,u)); kCol=c; diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(/void RE_Direct_Physical\([\s\S]*?\n}\n/, `float kk(vec3 T,vec3 H,float e){ float d=dot(T,H); return smoothstep(-1.,0.,d)*pow(max(0.,1.-d*d),e*.5); }
      void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
        vec3 T=normalize(vT), L=directLight.direction, Hv=normalize(L+geometryViewDir); float tl=dot(T,L); float nl=clamp((dot(geometryNormal,L)+.35)/1.35,0.,1.); float df=mix(nl,sqrt(max(0.,1.-tl*tl)),.35)*nl;
        float j=(kNoise-.5)*.22; vec3 T1=normalize(T+geometryNormal*(-.10+j)), T2=normalize(T+geometryNormal*(.16+j*1.4)); float a=mix(.25,1.,vI.z);
        reflectedLight.directDiffuse+=directLight.color*df*kCol*.40; reflectedLight.directSpecular+=directLight.color*nl*a*(vec3(${strand ? '.030' : '.040'})*kk(T1,Hv,${strand ? '46.' : '80.'})+(kCol*1.1+.012)*.72*kk(T2,Hv,22.));
        float bk=pow(clamp(dot(-geometryViewDir,L)*.5+.5,0.,1.),3.); reflectedLight.directDiffuse+=directLight.color*kCol*bk*.10*a; }
      `)).replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular*=.06*vI.z; reflectedLight.indirectDiffuse*=mix(.30,.85,vI.z);');
  });
  const m = mk(0); m.strand = mk(1); m.userData.dens = { value: 1 }; m.userData.set = (a, b, gray = 0) => { U.uRoot.value.set(a); U.uTip.value.set(b); U.uGray.value = gray; }; return m;
}
// ───── 王冠 ─────
export function makeCrown(deformable, tune, hD, shell) {
  const g = new THREE.Group(), N = 16, cy = CROWN_Y, tilt = .13; const gold = deformable(new THREE.MeshPhysicalMaterial({ color: 0xe3b96e, metalness: 1, roughness: .22, envMapIntensity: 1.3, side: THREE.DoubleSide }), tune, hD, 'crown'), gem = deformable(new THREE.MeshPhysicalMaterial({ color: 0x7a0a1c, roughness: .04, metalness: .1, clearcoat: 1, envMapIntensity: 2.2 }), tune, hD, 'gem'), dia = deformable(new THREE.MeshPhysicalMaterial({ color: 0xf4f7ff, roughness: .03, metalness: .35, clearcoat: 1, envMapIntensity: 2.4 }), tune, hD, 'dia');
  let sh = Array.from(shell, v => clamp(v || .9, .78, 1.12)); for (let i = 0; i < 6; i++) sh = sh.map((v, k) => (sh[(k + 47) % 48] + v * 2 + sh[(k + 1) % 48]) / 4); const avg = sh.reduce((a, b) => a + b) / 48; sh = sh.map(v => v * .6 + avg * .4 + .03);
  const at = (a, y, out = 0) => { const f = (((a + PI) / (2 * PI) * 48 - .5) % 48 + 48) % 48, i = floor(f), rr = lerp(sh[i % 48], sh[(i + 1) % 48], f - i) + out, z = cos(a) * rr; return [sin(a) * rr, cy + y + z * tilt, z - .1]; }; const add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.castShadow = true; q.customDepthMaterial = deformable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tune, hD, 'dcrown'); g.add(q); };
  const tube = (f, rad, seg = 160, closed = true) => { const pts = Array.from({ length: seg }, (_, i) => new THREE.Vector3(...f(i / (closed ? seg : seg - 1)))); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg * 2, rad, 10, closed); };
  add(tube(t => at(t * 2 * PI, 0), .022), gold); add(tube(t => at(t * 2 * PI, .10), .014), gold);
  add(tube(t => { const k = t * N, f = (k % 1), pk = floor(k) % 2 === 0; const h = pow4(sin(f * PI)) * (pk ? .34 : .18); return at(t * 2 * PI, .10 + h, h * .12); }, .0135, 640), gold);
  add(tube(t => { const k = t * N, f = (k % 1); return at(t * 2 * PI, .05 + .032 * sin(f * 2 * PI), .006); }, .008, 480), gold);
  for (let i = 0; i < N; i++) { const a = (i + .5) / N * 2 * PI, big = i % 2 === 0, h = .10 + (big ? .34 : .18), p = at(a, h + .03, h * .12), s = new THREE.SphereGeometry(big ? .030 : .020, 18, 12); s.translate(...p); add(s, dia); const q = at(a, .10 + (big ? .13 : .06), .02), o = new THREE.OctahedronGeometry(big ? .055 : .03, 2); o.scale(.72, 1.15, .5); o.rotateY(a); o.translate(...q); add(o, big ? gem : dia); }
  return g;
}
const pow4 = x => Math.pow(max(0, x), 2.2);
