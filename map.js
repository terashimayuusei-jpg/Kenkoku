// 六角形マップの描画
const MapView = (() => {
  const L = Logic, cv = document.getElementById('map'), g = cv.getContext('2d'); let W = 0, H = 0, S = 30, ox = 0, oy = 0, D = 8, dpr = 1; const pad = { t: 104, b: 26 }; let up = 0, upT = 0;
  const shade = (h, k) => { const n = parseInt(h.slice(1), 16), f = c => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
  const jump = {}; // タイルのはね
  function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; S = Math.min((W - 14) / (Math.sqrt(3) * (L.COLS + .5)), (H - pad.t - pad.b) / (1.5 * (L.ROWS - 1) + 2.5), 62); D = S * .3; const w = Math.sqrt(3) * S * (L.COLS + .5), h = S * (1.5 * (L.ROWS - 1) + 2) + D; ox = (W - w) / 2 + Math.sqrt(3) * S / 2; oy = pad.t + (H - pad.t - pad.b - h) / 2 + S; }
  const pos = i => { const c = i % L.COLS, r = (i / L.COLS) | 0; return [ox + Math.sqrt(3) * S * (c + (r & 1) * .5), oy - up + 1.5 * S * r]; };
  function pick(x, y) { let b = -1, bd = S * S; for (let i = 0; i < L.COLS * L.ROWS; i++) { const p = pos(i), d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; }
  function hex(x, y, s) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + s * Math.cos(a), y + s * Math.sin(a)); } g.closePath(); }
  const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
  const disc = (c, x, y, r, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
  const rr = (c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
  function tree(x, y, s) { rr('#8a5a34', x - s * .1, y - s * .3, s * .2, s * .4, 1); disc('#1f9d55', x, y - s * .55, s * .4); disc('#35bd6c', x - s * .1, y - s * .65, s * .24); }
  function house(x, y, s, roof) { rr('#fff7e8', x - s * .32, y - s * .4, s * .64, s * .5, 2); poly(roof, x - s * .44, y - s * .36, x, y - s * .82, x + s * .44, y - s * .36); rr('#7a4a28', x - s * .09, y - s * .16, s * .18, s * .26, 1); }
  function castle(x, y, s, lv, wall, roof) {
    const n = Math.min(4, 1 + Math.floor(lv / 3)), k = s * (.62 + lv * .055); disc('rgba(0,0,0,.14)', x, y + k * .16, k * .95, k * .3);
    const tw = (tx, ty, w, h) => { rr(wall, tx - w / 2, ty - h, w, h, 2); g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(tx + w * .12, ty - h, w * .38, h); poly(roof, tx - w * .68, ty - h + 1, tx, ty - h - w * 1.15, tx + w * .68, ty - h + 1); };
    for (let i = n; i >= 1; i--) { const dx = k * (.3 + i * .17); tw(x - dx, y + k * .02, k * .3, k * (.95 - i * .12)); tw(x + dx, y + k * .02, k * .3, k * (.95 - i * .12)); }
    rr(wall, x - k * .42, y - k * .55, k * .84, k * .68, 2); for (let i = 0; i < 4; i++) g.fillRect; tw(x, y - k * .42, k * .4, k * (.4 + lv * .06)); rr('#7a4a28', x - k * .13, y - k * .2, k * .26, k * .33, k * .12);
    const fy = y - k * (.42 + .4 + lv * .06) - k * .46; g.strokeStyle = '#5b6780'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, fy); g.lineTo(x, fy - k * .3); g.stroke(); poly('#ff3d57', x, fy - k * .3, x + k * .32, fy - k * .19, x, fy - k * .08);
  }
  function face(img, x, y, r, col) { disc('rgba(0,0,0,.18)', x, y + r * .95, r * .8, r * .25); disc(col, x, y, r); if (img && img.complete && img.naturalWidth) { g.save(); g.beginPath(); g.arc(x, y, r * .86, 0, 7); g.clip(); g.fillStyle = '#e8f6ff'; g.fillRect(x - r, y - r, r * 2, r * 2); g.drawImage(img, x - r, y - r, r * 2, r * 2); g.restore(); } }
  function draw(G, V) { // V:{sel,time,king:[x,y],army,faces,me}
    if (V.sel < 0) upT = 0; up += (upT - up) * .18; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#3dbbf5'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#5ac9fa'; for (let k = 0; k < 14; k++) { const x = (k * 137 + V.time * 6) % (W + 80) - 40, y = (k * 211) % H; g.beginPath(); g.ellipse(x, y, 26, 4, 0, 0, 7); g.fill(); }
    const T = G.tiles, n = T.length, build = i => T[i].own < 0 && L.neighbors(i).some(j => T[j].own === 0 && T[j].prog >= 100);
    for (let i = 0; i < n; i++) { const [x, y] = pos(i); g.fillStyle = 'rgba(12,70,130,.22)'; hex(x, y + D * 1.7, S * 1.04); g.fill(); }
    for (let i = 0; i < n; i++) {
      const t = T[i], [x, y0] = pos(i); let y = y0; if (jump[i] > 0) { y -= Math.sin((1 - jump[i]) * Math.PI) * S * .7; jump[i] -= .03; } if (V.sel === i) y -= S * .16;
      const base = t.own === 0 ? '#ffd93b' : t.own > 0 ? shade(G.nations[t.own - 1].color, .28) : t.ter === 'mount' ? '#cfd8c4' : t.ter === 'forest' ? '#b5e08c' : t.ter === 'gold' ? '#e9e3b0' : '#cdee9f';
      const side = t.own === 0 ? '#dc9d12' : t.own > 0 ? shade(G.nations[t.own - 1].color, -.22) : '#86b35c';
      g.fillStyle = side; hex(x, y + D, S * .97); g.fill(); g.fillRect(x - S * .84, y, S * 1.68, D); g.fillStyle = base; hex(x, y, S * .97); g.fill();
      if (V.sel === i) { g.strokeStyle = '#fff'; g.lineWidth = 4; hex(x, y, S * .9); g.stroke(); }
      if (t.ter === 'mount') { poly('#8995a8', x - S * .56, y + S * .3, x - S * .1, y - S * .52, x + S * .3, y + S * .3); poly('#a9b4c5', x - S * .05, y + S * .3, x + S * .28, y - S * .22, x + S * .62, y + S * .3); poly('#fff', x - S * .25, y - S * .25, x - S * .1, y - S * .52, x + S * .03, y - S * .25); }
      if (t.ter === 'forest') { tree(x - S * .42, y + S * .02, S * .72); tree(x + S * .42, y - S * .02, S * .72); if (!t.lv) tree(x, y + S * .42, S * .8); }
      if (t.ter === 'gold') for (const [a, b, q] of [[-.38, .28, .8], [.4, .2, .9], [0, -.05, 1.1]]) { const X = x + a * S, Y = y + b * S, q2 = q * S * .3; poly('#ffb800', X - q2, Y, X, Y - q2 * 1.5, X + q2, Y, X, Y + q2 * .6); poly('#ffe27a', X - q2, Y, X, Y - q2 * 1.5, X - q2 * .1, Y); }
      if (t.own < 0 && t.prog > 0) { rr('#fff', x - S * .5, y + S * .42, S, S * .2, 4); rr('#ff9d00', x - S * .5, y + S * .42, S * t.prog / 100, S * .2, 4); rr('#a86a34', x - S * .3, y - S * .3, S * .08, S * .6, 0); rr('#a86a34', x + S * .22, y - S * .3, S * .08, S * .6, 0); rr('#c98a4c', x - S * .38, y - S * .3, S * .76, S * .1, 0); }
      const cap = t.own > 0 && G.nations[t.own - 1].cap === i && G.nations[t.own - 1].alive;
      if (t.own >= 0 && t.prog >= 100 && i !== L.HOME && !cap) { const roof = t.own === 0 ? '#ff5a4f' : shade(G.nations[t.own - 1].color, -.15), hs = S * .62; if (t.lv >= 3) house(x - S * .36, y + S * .06, hs, roof); if (t.lv >= 2) house(x + S * .36, y + S * .1, hs, roof); house(x, y + S * .4, hs, roof); }
      if (t.chest && t.own <= 0) { rr('#b06a2c', x - S * .24, y - S * .2, S * .48, S * .36, 3); rr('#d98c3f', x - S * .26, y - S * .32, S * .52, S * .18, 4); rr('#ffd93b', x - S * .06, y - S * .2, S * .12, S * .14, 1); }
      else if (!G.act && build(i) && !t.prog) { const p = 1 + Math.sin(V.time * 4 + i) * .07, r = S * .25 * p; disc('rgba(255,255,255,.94)', x, y, r); g.fillStyle = '#0fae55'; g.fillRect(x - r * .55, y - r * .14, r * 1.1, r * .28); g.fillRect(x - r * .14, y - r * .55, r * .28, r * 1.1); }
    }
    for (const t of L.doneTriads(G)) { const p = t.map(pos), x = (p[0][0] + p[1][0] + p[2][0]) / 3, y = (p[0][1] + p[1][1] + p[2][1]) / 3, s = S * .3; rr('#fff', x - s * .5, y - s * 1.1, s, s * 1.4, 2); poly('#ff5a4f', x - s * .75, y - s, x, y - s * 2, x + s * .75, y - s); }
    const [hx, hy] = pos(L.HOME); castle(hx, hy + S * .34, S, G.castle, '#fffaf0', '#ff5a4f');
    G.nations.forEach((o, k) => {
      if (!o.alive) return; const [x, y] = pos(o.cap); castle(x, y + S * .1, S * .8, 3, '#fff', shade(o.color, -.15)); face(V.faces[k], x, y + S * .28, S * .52, o.color);
      if (o.crisis) { const b = Math.abs(Math.sin(V.time * 4)) * S * .16; rr('#ff3d57', x - S * .52, y - S * 1.32 - b, S * 1.04, S * .5, 6); poly('#ff3d57', x - S * .14, y - S * .84 - b, x + S * .14, y - S * .84 - b, x, y - S * .64 - b); g.fillStyle = '#fff'; g.font = `900 ${S * .38}px "M PLUS Rounded 1c",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SOS', x, y - S * 1.06 - b); }
    });
    if (V.army) face(V.faces[V.army.k], V.army.x, V.army.y, S * .62, '#ff3d57');
    if (V.king) face(V.me, V.king[0], V.king[1], S * .55, '#fff');
  }
  return { cv, resize, lift: v => upT = Math.max(0, v), base: i => pos(i)[1] + up, pos, pick, draw, pad, jump, get S() { return S; } };
})();
