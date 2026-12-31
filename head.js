// ひっぱれる3Dの顔。全パーツを「つまみ」の影響場で一緒に変形させる。
const HeadKit = (() => {
  const { sin, cos, PI, sqrt, exp, abs, max, min, hypot } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const BUMPS = [[.56, -.22, .8, .1, .34], [-.56, -.22, .8, .1, .34], [0, -.86, .52, .13, .3], [.3, .34, .9, .05, .2], [-.3, .34, .9, .05, .2], [.33, .13, .93, -.07, .18], [-.33, .13, .93, -.07, .18], [0, -.46, .9, .06, .3]]
    .map(b => { const l = hypot(b[0], b[1], b[2]); return [b[0] / l, b[1] / l, b[2] / l, b[3], b[4]]; });
  function hp(x, y, z) { // 向き → 頭の表面
    const l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let r = 1;
    for (const b of BUMPS) { const d = (x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2; r += b[3] * exp(-d / (b[4] * b[4])); }
    const w = .88 + (y < 0 ? .1 * sin(min(1, -y * 1.3) * PI) : 0);
    return [x * r * w, y * r, z * r * .9];
  }
  function front(x, y) { // 正面から見た(x,y)の表面の点
    let a = x, b = y, p;
    for (let i = 0; i < 30; i++) { const z = sqrt(max(.01, 1 - a * a - b * b)); p = hp(a, b, z); a += (x - p[0]) * .7; b += (y - p[1]) * .7; }
    return p;
  }
  const EYE = front(.3, .14); EYE[2] -= .1; const ER = [.185, .215, .17];

  // name, 表示名, x, y, z(無しなら表面), 影響半径, 最大の引き, 左右ペアか
  const H = [
    ['browIn', '眉頭', .15, .44, .05, .15, .34, 1], ['browOut', '眉尻', .48, .42, .05, .17, .4, 1],
    ['eyeUp', '上まぶた', .29, .3, .05, .14, .3, 1], ['eyeLow', '下まぶた', .29, -.03, .05, .12, .24, 1], ['eyeOut', '目尻', .49, .14, .02, .13, .3, 1],
    ['cheek', 'ほほ', .62, -.2, 0, .27, .48, 1], ['ear', '耳', .98, .06, -99, .26, .8, 1],
    ['corner', '口角', .25, -.46, .03, .15, .4, 1], ['jaw', 'エラ', .62, -.62, 0, .29, .5, 1], ['stache', 'ヒゲ', .5, -.27, .1, .17, .6, 1],
    ['hairS', '髪', .98, .52, -98, .4, .85, 1], ['fringe', '前髪', 0, .7, .1, .28, .6, 0],
    ['nose', '鼻', 0, -.08, .3, .25, .8, 0], ['lipUp', '上くちびる', 0, -.41, .03, .12, .28, 0], ['lipLow', '下くちびる', 0, -.55, .03, .14, .45, 0],
    ['chin', 'アゴ', 0, -.92, .02, .33, .75, 0], ['crown', '王冠', 0, 1.14, -97, .42, .7, 0],
  ];
  const HANDLES = [];
  for (const [n, jp, x, y, dz, sig, mx, pair] of H) for (const sd of pair ? [1, -1] : [0]) {
    const p = dz === -99 ? [.98, .06, 0] : dz === -98 ? [.98, .52, .12] : dz === -97 ? [0, 1.14, .62] : front(x, y);
    if (dz > -9) p[2] += dz;
    HANDLES.push({ id: n + (sd > 0 ? 'R' : sd < 0 ? 'L' : ''), n, jp, sd, p: [p[0] * (sd || 1), p[1], p[2]], sig, max: mx });
  }
  HANDLES.forEach(h => h.mate = h.sd ? HANDLES.findIndex(o => o.n === h.n && o.sd === -h.sd) : -1);
  const IX = Object.fromEntries(HANDLES.map((h, i) => [h.id, i]));

  const HAIRS = ['くるくる', 'ロング', 'ツンツン', 'リーゼント', 'つるつる'];
  const COLORS = [['茶', '#7a421f'], ['黒', '#2a2630'], ['金', '#f4b92c'], ['白', '#f4f2ee'], ['紫', '#8d50d6'], ['水色', '#68c8ec'], ['灰', '#76849c'], ['桃', '#ff8fc0']];
  const BEARDS = ['カイゼル', 'もっさり', 'なし'];
  const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // 影響の強さをパーツごとに調整する
  function tune(tag, h, w, v, p) {
    const n = h.n;
    switch (tag) {
      case 'brow': return n === 'eyeUp' ? w * .25 : n === 'fringe' ? 0 : w;
      case 'eye': return n.startsWith('brow') ? w * .12 : n === 'eyeUp' || n === 'eyeLow' ? w * .55 : n === 'nose' || n === 'cheek' ? w * .4 : w;
      case 'stache': return n === 'lipUp' || n === 'corner' ? w * .25 : n === 'cheek' ? w * .5 : n === 'nose' ? w * .5 : w;
      case 'crown': return n === 'fringe' ? w * .3 : n === 'hairS' ? w * .3 : w;
      case 'hair': return n.startsWith('brow') || n === 'ear' ? w * .2 : w;
      case 'body': return 0;
      case 'mouth': {
        const g = exp(-((p[0] / .18) ** 2));
        if (n === 'lipUp') return g * (.5 + .5 * v); if (n === 'lipLow') return g * (.5 - .5 * v);
        if (n === 'corner') return h.sd * p[0] > 0 ? exp(-(((abs(p[0]) - .25) / .13) ** 2)) : 0;
        return n === 'nose' || n === 'stache' ? w * .2 : w;
      }
    }
    return w;
  }

  class Part {
    constructor(mat, uv) { this.mat = mat; this.p = []; this.c = []; this.i = []; this.uv = uv ? [] : null; this.tag = []; this.v = []; }
    vert(p, c, tag, v = 0) { this.p.push(p[0], p[1], p[2]); this.c.push(c[0], c[1], c[2]); this.tag.push(tag); this.v.push(v); return this.p.length / 3 - 1; }
    // 回転体に近い格子。fn(u,v) u:0..1一周 v:0..1
    grid(nu, nv, fn, col, tag, closed = true, vv) {
      const base = this.p.length / 3, W = closed ? nu : nu + 1;
      for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) { const p = fn(i / nu, j / nv); this.vert(p, typeof col === 'function' ? col(p) : col, tag, vv ? vv(i / nu, j / nv) : 0); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * W + i, b = base + j * W + (i + 1) % W, c = a + W, d = b + W; this.i.push(a, c, b, b, c, d); }
      return base;
    }
    ball(c, r, col, tag, nu = 14, nv = 10) { r = Array.isArray(r) ? r : [r, r, r]; return this.grid(nu, nv, (u, v) => { const a = u * 2 * PI, b = v * PI; return [c[0] + r[0] * sin(b) * -sin(a), c[1] + r[1] * cos(b), c[2] - r[2] * sin(b) * cos(a)]; }, col, tag); }
    // 太さの変わる管
    tube(pts, rad, col, tag, seg = 14, ring = 8, flat = 1) {
      const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), fr = cv.computeFrenetFrames(seg, false);
      const P = cv.getPoints(seg);
      return this.grid(ring, seg + 2, (u, v) => {
        const k = Math.round(v * (seg + 2)), i = clamp(k - 1, 0, seg), t = i / seg, e = k === 0 || k === seg + 2 ? 0 : 1;
        const x = t * (rad.length - 1), a = min(rad.length - 2, x | 0), r = (rad[a] + (rad[a + 1] - rad[a]) * (x - a)) * e, A = u * 2 * PI, N = fr.normals[i], B = fr.binormals[i];
        return [P[i].x + (N.x * cos(A) + B.x * sin(A)) * r, P[i].y + (N.y * cos(A) + B.y * sin(A)) * r, P[i].z + (N.z * cos(A) + B.z * sin(A)) * r * flat];
      }, col, tag);
    }
  }

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
  const eyeTex = iris => canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); const o = (r, c, x = 128, y = 128) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    o(62, '#1c2436'); o(56, iris); o(42, 'rgba(255,255,255,.18)', 128, 146); o(32, '#10131f'); o(15, '#fff', 150, 106); o(7, '#fff', 108, 148);
  });
  let mouthTex;
  const getMouthTex = () => mouthTex || (mouthTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#5a0f1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff7f8e'; g.beginPath(); g.ellipse(128, 124, 78, 46, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.fillRect(14, 0, 228, 44); g.fillStyle = '#ffd23f'; g.fillRect(156, 0, 27, 44);
    g.strokeStyle = '#cfd3dd'; g.lineWidth = 3; for (let x = 43; x < 240; x += 28.4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 44); g.stroke(); }
  }));

  class Head {
    constructor(cfg = {}) {
      this.cfg = { skin: '#ffc9a0', hair: 0, color: 0, beard: 0, crown: '#ffc928', robe: '#e23b3b', iris: '#2f7fe0', ...cfg };
      this.group = new THREE.Group(); this.T = HANDLES.map(() => [0, 0, 0]); this.X = HANDLES.map(() => [0, 0, 0]); this.V = HANDLES.map(() => [0, 0, 0]);
      this.gaze = [0, 0]; this.gz = [0, 0]; this.blink = 0; this.nextBlink = 2; this.t = 0; this.drag = -1; this.build();
    }
    set(o) { Object.assign(this.cfg, o); this.build(); }
    build() {
      this.meshes && this.meshes.forEach(m => { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); });
      const C = this.cfg, skin = rgb(C.skin), red = mix(skin, [1, .32, .28], .45), hc = rgb(COLORS[C.color][1]), hd = mix(hc, [0, 0, 0], .18), mat = (o = {}) => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: 0x222222, ...o });
      const S = new Part(mat()), A = new Part(mat({ shininess: 8, side: THREE.DoubleSide })), G = new Part(mat({ shininess: 90, specular: 0x998844, side: THREE.DoubleSide })), B = new Part(mat({ side: THREE.DoubleSide }));
      const E = new Part(new THREE.MeshPhongMaterial({ map: eyeTex(C.iris), shininess: 90, specular: 0x555555 }), true), M = new Part(new THREE.MeshBasicMaterial({ map: getMouthTex(), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, side: THREE.DoubleSide }), true);
      // 頭・ほほの赤み
      const blush = p => { const d = min(hypot(p[0] - .55, p[1] + .26, (p[2] - .62) * .7), hypot(p[0] + .55, p[1] + .26, (p[2] - .62) * .7)); return mix(skin, red, .75 * exp(-((d / .24) ** 2))); };
      S.grid(60, 44, (u, v) => { const a = u * 2 * PI, b = v * PI; return hp(sin(b) * -sin(a), cos(b), -sin(b) * cos(a)); }, blush, 'skin');
      const n0 = front(0, -.08); S.ball([0, -.08, n0[2] + .13], [.175, .15, .2], mix(skin, red, .5), 'nose', 20, 14);
      for (const s of [1, -1]) {
        S.ball([s * .13, -.13, n0[2] + .06], [.085, .075, .1], mix(skin, red, .5), 'nose', 12, 8);
        S.ball([s * .93, .02, -.02], [.12, .22, .14], skin, 'ear', 14, 10); S.ball([s * .985, .02, .06], [.07, .14, .08], red, 'ear', 10, 8);
      }
      S.ball([0, -1.05, -.12], [.42, .5, .4], mix(skin, red, .2), 'body', 16, 8);
      // まぶた(毎フレーム回す)
      this.lids = [];
      for (const s of [1, -1]) for (const up of [1, -1]) {
        const base = S.p.length / 3, nu = 18, nv = 7;
        S.grid(nu, nv, (u, v) => { const a = u * 2 * PI, b = v * PI / 2; return [EYE[0] * s + ER[0] * 1.07 * sin(b) * -sin(a) * (up > 0 ? 1 : -1), EYE[1] + ER[1] * 1.07 * cos(b) * up, EYE[2] + ER[2] * 1.12 * sin(b) * -cos(a)]; }, mix(skin, red, up > 0 ? .28 : .12), 'eye');
        const n = S.p.length / 3 - base, loc = []; for (let i = 0; i < n; i++) loc.push((S.p[(base + i) * 3 + 1] - EYE[1]) / ER[1], (S.p[(base + i) * 3 + 2] - EYE[2]) / ER[2]);
        this.lids.push({ base, n, loc, up });
      }
      // 目玉
      this.eyeDirs = [];
      for (const s of [1, -1]) { const b0 = E.ball([EYE[0] * s, EYE[1], EYE[2]], ER, [1, 1, 1], 'eye', 26, 20); for (let i = b0; i < E.p.length / 3; i++) { this.eyeDirs.push((E.p[i * 3] - EYE[0] * s) / ER[0], (E.p[i * 3 + 1] - EYE[1]) / ER[1], (E.p[i * 3 + 2] - EYE[2]) / ER[2]); E.uv.push(0, 0); } }
      // 口
      const my = u => -.475 + .035 * u * u, mh = u => .05 * sqrt(max(0, 1 - u * u)), mz = (x, y) => front(x, y)[2];
      M.grid(28, 10, (a, b) => { const u = a * 2 - 1, v = 1 - b * 2, x = u * .25, y = my(u) + v * mh(u); return [x, y, mz(x, y) + .015]; }, [1, 1, 1], 'mouth', false, (a, b) => 1 - b * 2);
      for (let j = 0; j <= 10; j++) for (let i = 0; i <= 28; i++) M.uv.push(i / 28, 1 - j / 10);
      const lip = mix(skin, [.92, .25, .3], .62), ringP = t => { const u = cos(t), v = clamp(sin(t) * 3, -1, 1), x = u * .26, y = my(u) + v * (mh(u) + .012); return [x, y, mz(x, y) + .02]; };
      S.grid(40, 8, (a, b) => { const t = a * 2 * PI, p = ringP(t), q = ringP(t + .05); let tx = q[0] - p[0], ty = q[1] - p[1], l = hypot(tx, ty) || 1; const nx = -ty / l, ny = tx / l, th = b * 2 * PI, r = sin(t) < 0 ? .04 : .032; return [p[0] + nx * cos(th) * r, p[1] + ny * cos(th) * r, p[2] + sin(th) * r]; }, lip, 'mouth', true, a => clamp(sin(a * 2 * PI) * 3, -1, 1));
      // 眉
      const F = (x, y, z = 0) => { const p = front(x, y); return [p[0], p[1], p[2] + z]; };
      const bc = C.hair === 4 || C.color === 3 ? mix(hc, [.3, .25, .25], .5) : hd;
      for (const s of [1, -1]) A.tube([F(.12 * s, .42, .04), F(.24 * s, .47, .06), F(.38 * s, .47, .05), F(.52 * s, .4, .02)], [.05, .075, .07, .03], bc, 'brow', 12, 8);
      // ヒゲ
      if (C.beard < 2) for (const s of [1, -1]) {
        if (C.beard === 0) A.tube([F(.01 * s, -.27, .07), F(.16 * s, -.3, .1), F(.34 * s, -.33, .1), F(.5 * s, -.27, .12), F(.56 * s, -.12, .14)], [.055, .085, .07, .045, .008], hc, 'stache', 18, 9);
        else A.tube([F(.01 * s, -.26, .06), F(.16 * s, -.31, .11), F(.32 * s, -.4, .1), F(.42 * s, -.56, .08), F(.42 * s, -.72, .1)], [.08, .12, .11, .08, .02], hc, 'stache', 16, 10);
      }
      if (C.beard === 0) A.tube([F(0, -.66, .02), F(0, -.8, .06), [0, -1.02, .72], [0, -1.16, .78]], [.05, .08, .05, .005], hc, 'stache', 10, 8);
      if (C.beard === 1) for (let k = -6; k <= 6; k++) { const a = k / 6 * 1.15, y = -.92 + abs(k) / 6 * .5; const p = hp(sin(a), y * 1.1, cos(a) * .7); A.ball([p[0], p[1], p[2]], .17, k % 2 ? hc : hd, 'stache', 9, 7); }
      // 髪
      const thr = z => z >= 0 ? .14 + .5 * z : .12 + .75 * z;
      const fib = n => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, r = sqrt(1 - y * y), a = i * 2.399963; return [r * cos(a), y, r * sin(a)]; });
      if (C.hair !== 4) {
        const base = A.p.length / 3, nu = 44, nv = 30, keep = [];
        for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const a = i / nu * 2 * PI, b = j / nv * PI, d = [sin(b) * -sin(a), cos(b), -sin(b) * cos(a)], p = hp(...d); A.vert(p.map(v => v * 1.055), hd, 'hair'); keep.push(d[1] > thr(d[2])); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = [j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu]; if (q.every(k => keep[k])) A.i.push(base + q[0], base + q[2], base + q[1], base + q[1], base + q[2], base + q[3]); }
      }
      if (C.hair === 0) fib(170).filter(d => d[1] > thr(d[2]) - .04 && d[1] < .8).forEach((d, i) => { const p = hp(...d); A.ball(p.map(v => v * 1.07), .15 + (i % 3) * .02, i % 2 ? hc : mix(hc, [1, 1, 1], .08), 'hair', 9, 7); });
      if (C.hair === 1) {
        for (let k = 0; k < 22; k++) { const a = (-.62 + k / 21 * 1.24) * PI + PI, s = sin(a), c = cos(a); A.tube([hp(s * .5, .85, c * .5), hp(s, .3, c), [s * 1.02, -.35, c * .95 - .04], [s * 1.08, -.95, c * .95 - .05], [s * 1.22, -1.35, c * 1.0]].map((p, i) => i < 2 ? p.map(v => v * 1.06) : p), [.1, .15, .16, .13, .02], k % 2 ? hc : hd, 'hair', 14, 7); }
        for (const s of [1, -1]) A.tube([[0, .86, .5], [.3 * s, .8, .72], [.66 * s, .55, .6], [.88 * s, .2, .32]], [.06, .12, .12, .03], hc, 'hair', 12, 8);
      }
      if (C.hair === 2) fib(84).filter(d => d[1] > thr(d[2]) + .02 && d[1] < .93).forEach((d, i) => { const p = hp(...d), u = d; A.tube([p, p.map((v, k) => v + u[k] * .28 + (k === 1 ? .05 : 0)), p.map((v, k) => v + u[k] * .58 + (k === 1 ? .16 : 0))], [.17, .1, .005], i % 2 ? hc : hd, 'hair', 6, 7); });
      if (C.hair === 3) {
        for (let k = -3; k <= 3; k++) { const x = k * .13; A.tube([[x, .62, .55], [x * 1.05, .74, 1.02], [x * .95, .96, 1.2 - abs(x) * .3], [x * .8, 1.12, .95], [x * .7, 1.0, .5]], [.13, .16, .17, .15, .06], k % 2 ? hc : mix(hc, [1, 1, 1], .1), 'hair', 14, 9); }
        for (const s of [1, -1]) for (let k = 0; k < 4; k++) A.tube([hp(s * .72, .52 - k * .11, .5).map(v => v * 1.05), hp(s, .42 - k * .12, 0).map(v => v * 1.09), hp(s * .6, .3 - k * .12, -.8).map(v => v * 1.08)], [.05, .11, .04], k % 2 ? hc : hd, 'hair', 10, 7);
      }
      // 王冠
      const gold = rgb(C.crown), N = 8, cy = .8;
      G.grid(64, 5, (u, v) => { const a = u * 2 * PI, sp = abs(((u * N) % 1) - .5) * 2, top = .2 + .26 * sp, r = .6 + .1 * v, z = cos(a) * r * .95; return [sin(a) * r, cy + v * top + z * .1, z - .02]; }, p => mix(gold, [1, 1, 1], p[1] > 1.1 ? .18 : 0), 'crown');
      G.grid(48, 6, (u, v) => { const a = u * 2 * PI, t = v * 2 * PI, r = .61 + .04 * cos(t), z = cos(a) * r * .95; return [sin(a) * r, cy + .01 + .045 * sin(t) + z * .1, z - .02]; }, mix(gold, [0, 0, 0], .12), 'crown');
      for (let k = 0; k < N; k++) { const a = k / N * 2 * PI, z = cos(a) * .665; G.ball([sin(a) * .7, cy + .48 + z * .1, z - .02], .055, rgb(k % 2 ? '#ff4d6d' : '#38c6ff'), 'crown', 9, 7); }
      for (const [x, c] of [[0, '#ff2e4d'], [.32, '#2ea8ff'], [-.32, '#2ea8ff']]) { const z = sqrt(.4 - x * x) * .97; G.ball([x, cy + .12 + z * .1, z], [.06, .07, .04], rgb(c), 'crown', 10, 8); }
      B.ball([0, .92, -.02], [.56, .2, .54], rgb(C.robe), 'crown', 18, 8);
      // 体
      B.grid(36, 8, (u, v) => { const a = u * 2 * PI, r = .5 + 1.0 * Math.pow(v, .7); return [sin(a) * r, -1.32 - v * 1.0, cos(a) * r * .72 - .15]; }, rgb(C.robe), 'body');
      for (let k = 0; k < 18; k++) { const a = k / 18 * 2 * PI; B.ball([sin(a) * .66, -1.36 - .06 * cos(a), cos(a) * .52 - .12], [.17, .14, .15], k % 3 ? [1, 1, 1] : [.93, .92, .95], 'body', 10, 7); }

      this.parts = [S, A, G, B, E, M]; this.S = S; this.E = E; this.meshes = this.parts.map(P => {
        const n = P.p.length / 3, g = new THREE.BufferGeometry(); P.rest = new Float32Array(P.p); P.out = new Float32Array(P.p); P.n = n;
        g.setAttribute('position', new THREE.BufferAttribute(P.out, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.c), 3)); if (P.uv) { P.uva = new Float32Array(P.uv); g.setAttribute('uv', new THREE.BufferAttribute(P.uva, 2)); } g.setIndex(P.i);
        P.start = new Uint32Array(n + 1); const wi = [], ww = [];
        for (let i = 0; i < n; i++) {
          P.start[i] = wi.length; if (P.tag[i] === 'body') continue; const p = [P.p[i * 3], P.p[i * 3 + 1], P.p[i * 3 + 2]];
          HANDLES.forEach((h, k) => { const d = (p[0] - h.p[0]) ** 2 + (p[1] - h.p[1]) ** 2 + ((p[2] - h.p[2]) * .8) ** 2; const w = tune(P.tag[i], h, exp(-d / (h.sig * h.sig)), P.v[i], p); if (w > .012) { wi.push(k); ww.push(w); } });
        }
        P.start[n] = wi.length; P.wi = new Uint8Array(wi); P.ww = new Float32Array(ww);
        const m = new THREE.Mesh(g, P.mat); m.frustumCulled = false; this.group.add(m); return m;
      });
      this.update();
    }
    active(i) { const n = HANDLES[i].n; return !(n === 'stache' && this.cfg.beard === 2) && !((n === 'hairS' || n === 'fringe') && this.cfg.hair === 4); }
    setPose(o, snap) { // {browOut:[dx,dy]} 左右ペアは外向きが+x
      this.T.forEach(t => t.fill(0));
      for (const k in o) HANDLES.forEach((h, i) => { if (h.n === k || h.id === k) { const [x, y, z = 0] = o[k]; this.T[i] = [x * (h.sd || 1), y, z]; } });
      if (snap) { this.X = this.T.map(t => t.slice()); this.V = this.T.map(() => [0, 0, 0]); this.update(); }
    }
    pull(i, x, y, sym) { // つまみiを(x,y)だけ引いた位置へ
      const h = HANDLES[i]; if (!h.sd) { if (sym) x *= h.n === 'nose' || h.n === 'crown' || h.n === 'fringe' ? 1 : .35; }
      const l = hypot(x, y), k = l > h.max ? h.max / l : 1; x *= k; y *= k; const z = h.n === 'nose' ? .45 * min(l, h.max) : h.n === 'stache' ? .1 * min(l, h.max) : 0;
      this.T[i] = [x, y, z]; if (sym && h.mate >= 0) this.T[h.mate] = [-x, y, z]; return min(1, l / h.max);
    }
    poke(s = 1) { this.V.forEach((v, i) => { const m = HANDLES[i].max; for (let k = 0; k < 2; k++) v[k] += (Math.random() - .5) * 9 * m * s; }); }
    step(dt) {
      this.t += dt; const n = max(1, Math.ceil(dt / .008)), h = dt / n;
      for (let s = 0; s < n; s++) for (let i = 0; i < this.X.length; i++) { const X = this.X[i], V = this.V[i], T = this.T[i], stiff = i === this.drag || (this.drag >= 0 && HANDLES[this.drag].mate === i); const k = stiff ? 700 : 230, c = stiff ? 40 : 9; for (let a = 0; a < 3; a++) { V[a] += ((T[a] - X[a]) * k - V[a] * c) * h; X[a] += V[a] * h; } }
      this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 1.8 + Math.random() * 3.5; } this.blink = max(0, this.blink - dt * 6);
      for (let k = 0; k < 2; k++) this.gz[k] += (this.gaze[k] - this.gz[k]) * min(1, dt * 9);
      this.update();
    }
    lidOpen(sd) { const u = this.X[IX['eyeUp' + sd]][1], l = this.X[IX['eyeLow' + sd]][1]; return clamp((u - l) / .4, -1, 1.2); }
    update() {
      const S = this.S, bl = sin(this.blink * PI);
      this.lids.forEach((L, k) => {
        const sd = k < 2 ? 'R' : 'L', o = this.lidOpen(sd) , open = clamp(1 + o * .95, 0, 2) * (1 - bl), th = L.up > 0 ? -open * .82 : open * .95, c = cos(th), s = sin(th);
        for (let i = 0; i < L.n; i++) { const y = L.loc[i * 2], z = L.loc[i * 2 + 1], j = (L.base + i) * 3; S.rest[j + 1] = EYE[1] + (y * c - z * s) * ER[1]; S.rest[j + 2] = EYE[2] + (y * s + z * c) * ER[2]; }
      });
      const g = [this.gz[0], this.gz[1], 1], gl = hypot(...g); g.forEach((v, i) => g[i] = v / gl); const ux = [g[2], 0, -g[0]], ul = hypot(...ux); ux.forEach((v, i) => ux[i] = v / ul); const vy = [g[1] * ux[2] - g[2] * ux[1], g[2] * ux[0] - g[0] * ux[2], g[0] * ux[1] - g[1] * ux[0]];
      const D = this.eyeDirs, U = this.E.uva; for (let i = 0; i < D.length / 3; i++) { const x = D[i * 3], y = D[i * 3 + 1], z = D[i * 3 + 2]; let a = x * ux[0] + y * ux[1] + z * ux[2], b = x * vy[0] + y * vy[1] + z * vy[2]; if (x * g[0] + y * g[1] + z * g[2] < 0) { const l = hypot(a, b) || 1; a /= l; b /= l; } U[i * 2] = .5 + a * .49; U[i * 2 + 1] = .5 + b * .49; }
      const X = this.X;
      this.parts.forEach((P, pi) => {
        const { rest, out, start, wi, ww, n } = P;
        for (let i = 0; i < n; i++) { let x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]; for (let k = start[i]; k < start[i + 1]; k++) { const d = X[wi[k]], w = ww[k]; x += d[0] * w; y += d[1] * w; z += d[2] * w; } out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z; }
        const G = this.meshes[pi].geometry; G.attributes.position.needsUpdate = true; if (P !== this.parts[5]) G.computeVertexNormals(); if (P.uva) G.attributes.uv.needsUpdate = true;
      });
    }
    handlePos(i) { const h = HANDLES[i], X = this.X; const o = h.p.slice(); HANDLES.forEach((k, j) => { const d = (h.p[0] - k.p[0]) ** 2 + (h.p[1] - k.p[1]) ** 2 + (h.p[2] - k.p[2]) ** 2, w = j === i ? 1 : exp(-d / (k.sig * k.sig)) * .6; if (w > .02) for (let a = 0; a < 3; a++) o[a] += X[j][a] * w; }); return o; }
    features() { // 判定に使う特徴量。目標位置(T)から計算するので、揺れている最中でもぶれない
      const T = this.T, C = this.cfg, R = n => T[IX[n + 'R']], L = n => T[IX[n + 'L']], O = n => T[IX[n]];
      const avgY = n => (R(n)[1] + L(n)[1]) / 2, out = n => (R(n)[0] - L(n)[0]) / 2, len = v => hypot(v[0], v[1]);
      let as = 0; HANDLES.forEach((h, i) => { if (h.sd > 0 && this.active(i)) { const a = T[i], b = T[h.mate]; as += hypot(a[0] + b[0], a[1] - b[1]) / h.max; } });
      const beard = C.beard === 2 ? 1 : 0, col = COLORS[C.color][0], bald = C.hair === 4;
      return {
        browTilt: (avgY('browOut') - avgY('browIn')) / .42, browPinch: -out('browIn') / .16, eyeOpen: (avgY('eyeUp') - avgY('eyeLow')) / .38, eyeTilt: avgY('eyeOut') / .24, eyeWide: out('eyeOut') / .27,
        nose: len(O('nose')) / .72, cheek: out('cheek') / .42, jaw: out('jaw') / .44, chin: -O('chin')[1] / .66, smile: avgY('corner') / .34, mouthWide: out('corner') / .34, mouthOpen: (O('lipUp')[1] - O('lipLow')[1]) / .5,
        ear: (len(R('ear')) + len(L('ear'))) / 1.4, crown: len(O('crown')) / .62, hairBig: bald ? 0 : max((len(R('hairS')) + len(L('hairS'))) / 1.5, len(O('fringe')) / .52),
        sym: clamp(1.15 - as * .45, 0, 1), shaved: beard, hairWarm: bald ? 0 : +['茶', '黒', '金'].includes(col), hairMoon: bald ? 0 : +(C.hair === 1 || ['紫', '水色'].includes(col)), hairDim: bald ? 0 : +['黒', '灰', '水色'].includes(col), hairBlack: bald ? 0 : +(col === '黒'),
      };
    }
  }
  // お手本(各国顔の理想形)
  const IDEAL = {
    found: { cfg: { hair: 3, color: 0, beard: 0 }, pose: { browOut: [.06, .27], browIn: [0, -.06], eyeUp: [0, .16], eyeLow: [0, -.06], nose: [0, .42], jaw: [.3, .02], corner: [.04, .05] } },
    lure: { cfg: { hair: 1, color: 4, beard: 2 }, pose: { eyeUp: [0, -.17], eyeOut: [.2, .04], cheek: [-.24, 0], chin: [0, -.42], browOut: [.1, .04] } },
    ruin: { cfg: { hair: 1, color: 6, beard: 2 }, pose: { eyeOut: [.03, -.18], eyeUp: [0, -.15], browOut: [.02, -.15], browIn: [0, .14], corner: [0, -.17], cheek: [-.08, 0] } },
    save: { cfg: { hair: 0, color: 2, beard: 2 }, pose: { corner: [.1, .24], lipLow: [0, -.27], cheek: [.24, .08], eyeOut: [0, -.12], ear: [.1, .6] } },
    guard: { cfg: { hair: 2, color: 1, beard: 0 }, pose: { browIn: [-.1, -.09], eyeUp: [0, -.14], jaw: [.36, -.02], chin: [0, -.28], corner: [.16, -.02] } },
  };
  return { Head, HANDLES, IX, HAIRS, COLORS, BEARDS, IDEAL };
})();
