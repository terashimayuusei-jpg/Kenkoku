// 画面と進行。ルールは logic.js、判定基準は faces.js、顔は face.js + hair.js、地図は map3d.js。
import * as THREE from './vendor/three.min.js';
import { Logic as L } from './logic.js';
import { Faces as FX } from './faces.js';
import { loadAssets, Head, studio, HANDLES, IX, MAKEUPS, EYES, HAIRCOL } from './face.js';
import { STYLES, quality } from './hair.js';
import { createMap } from './map3d.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id), { max, min, abs, sin, cos, PI, hypot, floor, round } = Math;
const app = $('app'), stage = $('stage'), gl = $('gl'), fx = $('fx'), fg = fx.getContext('2d'), top = $('top'), bot = $('bot'), ref = $('ref'), hud = $('hud'), sheet = $('sheet'), modal = $('modal'), news = $('news'), pins = $('pins');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, pick = L.pick, clamp = L.clamp;
const months = d => d === 30 ? '半年' : `${d / 5}ヶ月`, yen = v => round(v).toLocaleString('ja-JP');
const TYPES = [['メンズ', 0], ['中性', .5], ['ガールズ', 1]], LOOK = ['type', 'hair', 'color', 'makeup', 'eye'];
const PIC = n => `assets/face/${n}.jpg`, IMG = ['doya', 'doya', 'doya', 'doya', 'doya', 'shobon', 'puku', 'suya'], face = (k, lose) => PIC(IMG[k] + (lose ? '_x' : ''));
let G = null, state = 'title', paused = false, time = 0, sel = -1, make = null, album = [], lastPose = null, best = 0, newsT = 0, lastYear = 0, me = PIC('ref_found');
try { best = +localStorage.getItem('kao2-best') || 0; } catch (e) {}

// ───── 3D ─────
let R, scene, cam, map, head, upp = .01, W = 1, H = 1, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, free = [100, 500], dprMax = 2, slow = 0, frames = 0, odd = false;
const CAMZ = 15;
function init3D() {
  R = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene(); studio(scene, R); cam = new THREE.PerspectiveCamera(20, 1, 1, 40); cam.position.set(0, -.3, CAMZ); map = createMap(R);
}
const onMap = () => state === 'map' || state === 'end';
function layout() {
  if (!map) return;
  W = app.clientWidth; H = app.clientHeight; const dpr = min(dprMax, devicePixelRatio || 1); fx.width = W * dpr; fx.height = H * dpr; fg.setTransform(dpr, 0, 0, dpr, 0, 0); R.setPixelRatio(dpr); R.setSize(W, H, false);
  if (!stage.hidden) {
    const a = top.offsetTop + top.offsetHeight, b = bot.offsetTop + (state === 'title' ? 0 : 18); free = b - a > 120 ? [a, b] : [H * .3, H * .7]; const mk = state === 'make' && !(make && make.judged); upp = max((state === 'title' ? 3.42 : mk ? 3.15 : 3.2) / (free[1] - free[0]), 2.5 / W);
    cam.fov = 2 * Math.atan(H * upp / 2 / (CAMZ - 1)) * 180 / PI; cam.aspect = W / H; cam.position.y = state === 'title' ? -.16 : -.2; cam.setViewOffset(W, H, 0, H / 2 - (free[0] + free[1]) / 2, W, H); cam.updateProjectionMatrix(); ref.style.top = free[0] + 10 + 'px';
  }
  map.resize(W, H, 96, sheet.hidden ? 0 : sheet.offsetHeight);
}
function render() { const m = onMap(); R.shadowMap.autoUpdate = false; if (!m && (odd = !odd)) R.shadowMap.needsUpdate = true; R.toneMappingExposure = m ? 1 : .95; if (m) R.render(map.scene, map.cam); else R.render(scene, cam); }
function snap() { // いまの顔を切り抜く
  render(); const c = document.createElement('canvas'), S = 240; c.width = c.height = S; const x = c.getContext('2d'), s = 2.75 / upp, k = gl.width / W, cy = (free[0] + free[1]) / 2 + .05 / upp, C = new THREE.Color(FX.F[make.f].color), g = x.createRadialGradient(S / 2, S * .4, 10, S / 2, S * .45, S * .8), m = (q, t) => '#' + C.clone().lerp(new THREE.Color(q), t).getHexString();
  g.addColorStop(0, m('#ffffff', .72)); g.addColorStop(1, m('#8d877e', .25)); x.fillStyle = g; x.fillRect(0, 0, S, S); x.imageSmoothingQuality = 'high'; x.drawImage(gl, (W / 2 - s / 2) * k, (cy - s / 2) * k, s * k, s * k, 0, 0, S, S); return c.toDataURL('image/jpeg', .84);
}

// ───── 指の操作: 顔はひっぱる、地図は動かす ─────
let grab = null, rot = null, sym = true, undo = [], hint = null, ptr = [195, 420]; const tmp = new THREE.Vector3(), fingers = new Map(); let gest = null;
function scr(i) { const p = head.handlePos(i); tmp.set(...p).applyMatrix4(head.group.matrixWorld).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H]; }
const canPull = () => (state === 'title' || state === 'make') && !(make && make.judged), xy = e => [e.clientX, e.clientY];
gl.addEventListener('pointerdown', e => {
  Sound.start(); ptr = xy(e); if (state === 'scene') { mash(e); return; }
  if (state === 'map') { gl.setPointerCapture(e.pointerId); fingers.set(e.pointerId, xy(e)); gest = fingers.size === 1 ? { x: e.clientX, y: e.clientY, mv: 0 } : { mv: 99, d: spread() }; return; }
  if (!canPull()) return; hint = null; head.drag = -1; gl.setPointerCapture(e.pointerId);
  let b = -1, bd = min(60, .36 / upp); HANDLES.forEach((h, i) => { if (!head.active(i)) return; const p = scr(i), d = hypot(p[0] - e.clientX, p[1] - e.clientY); if (d < bd) { bd = d; b = i; } });
  if (b >= 0) { keep(); grab = { i: b, x: e.clientX, y: e.clientY, t: head.T[b].slice(), l: 0 }; head.drag = b; Sound.tap(); } else rot = { x: e.clientX, y: e.clientY, a: yawT, b: pitchT };
});
const spread = () => { const f = [...fingers.values()]; return f.length < 2 ? 1 : max(20, hypot(f[0][0] - f[1][0], f[0][1] - f[1][1])); };
addEventListener('pointermove', e => {
  ptr = xy(e);
  if (gest && fingers.has(e.pointerId)) { const o = fingers.get(e.pointerId), dx = e.clientX - o[0], dy = e.clientY - o[1]; fingers.set(e.pointerId, xy(e)); gest.mv += hypot(dx, dy); if (fingers.size > 1) { const d = spread(); map.zoom(gest.d / d); gest.d = d; map.pan(dx / 2, dy / 2); } else if (gest.mv > 9) map.pan(dx, dy); return; }
  if (grab) { const k = upp * .95, dx = (e.clientX - grab.x) * k / max(.7, cos(yaw)), dy = -(e.clientY - grab.y) * k; grab.l = head.pull(grab.i, grab.t[0] + dx, grab.t[1] + dy, sym); Sound.stretch(grab.l); }
  else if (rot) { yawT = clamp(rot.a + (e.clientX - rot.x) * .007, -1.1, 1.1); pitchT = clamp(rot.b + (e.clientY - rot.y) * .004, -.35, .35); }
});
function drop(e) {
  if (gest && fingers.has(e.pointerId)) { const t = fingers.size === 1 && gest.mv < 9 && e.type === 'pointerup'; fingers.delete(e.pointerId); if (!fingers.size) gest = null; if (t) tapMap(e); return; }
  if (grab) { Sound.boing(grab.l); const T = head.T[grab.i], V = head.V[grab.i]; V[0] += T[0] * 5; V[1] += T[1] * 5; head.drag = -1; grab = null; } if (rot) { rot = null; yawT = pitchT = 0; }
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop); gl.addEventListener('wheel', e => { if (state === 'map') { e.preventDefault(); map.zoom(Math.exp(e.deltaY * .0012)); } }, { passive: false });
function tapMap(e) { if (!G || G.act || paused) return; const i = map.pick(e.clientX, e.clientY); if (i < 0 || i === sel) { closeSheet(); return; } Sound.tap(); openSheet(i); }
const look = () => Object.fromEntries(LOOK.map(k => [k, head.cfg[k]])), save = () => ({ T: head.T.map(t => t.slice()), c: look() }), keep = () => { undo.push(save()); if (undo.length > 40) undo.shift(); };
function restore(s) { head.T = s.T.map(t => t.slice()); if (LOOK.some(k => head.cfg[k] !== s.c[k])) head.set(s.c); }

// ───── 画面の切り替え ─────
const theme = t => app.style.setProperty('--c', FX.F[t].color);
function show(s) { state = s; stage.hidden = s === 'map' || s === 'end'; stage.className = s; hud.hidden = s === 'title' || s === 'end'; hud.className = s === 'map' ? '' : s === 'scene' ? 'face scene-on' : 'face'; pins.hidden = s !== 'map'; if (s !== 'map') closeSheet(); if (s !== 'title') hint = null; if (s !== 'make') ref.hidden = true; news.classList.remove('on'); yawT = pitchT = 0; grab = rot = gest = null; fingers.clear(); if (head) head.drag = -1; Sound.bgm(s === 'make' ? 'make' : s === 'title' || s === 'end' ? null : 'map'); }
function say(s, d = 3.8) { news.textContent = s; news.classList.add('on'); newsT = d; }
const btn = (el, f) => el.addEventListener('click', e => { Sound.start(); Sound.tap(); f(e); });

function title() {
  G = null; make = null; show('title'); theme('found'); head.setPose({}, false); const sv = loadSave();
  top.innerHTML = `<h1 class="in">建国顔<small>で建国</small></h1>`;
  bot.innerHTML = `${best ? `<p class="lead" style="text-align:center">最高記録 ${yen(best)}万</p>` : ''}<button class="main" id="go">建国をはじめる</button>${sv ? '<button class="main sub" id="cont">つづきから</button>' : ''}<button class="main sub" id="zu">国顔ずかんと遊びかた</button>`;
  btn($('go'), () => { clearSave(); G = L.newGame(); album = []; lastYear = 0; make = null; openMake({ kind: 'start', face: 'found' }); }); btn($('zu'), zukan);
  if (sv) btn($('cont'), () => { G = sv; G.act = null; G.ev = []; album = []; lastYear = floor(G.t / 60); if (sv.look) head.set(sv.look); me = sv.me || me; toMap(); say('おかえりなさい、王様'); }); layout(); hint = { t: 0 };
}

const MOOD = [['むくみ顔で起きた', { cheek: [.18, 0], eyeUp: [0, -.1] }], ['寝ぐせがひどい', { hairSR: [.35, .4], fringe: [.15, .3] }], ['虫歯で右ほほが腫れた', { cheekR: [.34, .02], cornerR: [.02, -.1] }], ['寝ちがえて眉がズレた', { browOutL: [0, -.2], browInR: [0, .2] }], ['くしゃみが出そう', { nose: [0, .22], eyeUp: [0, -.12], lipUp: [0, .1] }], ['アゴが外れかけている', { lipLow: [0, -.24], chin: [.04, -.24] }], ['変顔のまま寝てしまった', { cornerR: [.2, .2], eyeUpL: [0, -.2], browOutR: [0, .2] }], ['蚊にさされた', { nose: [.12, -.18], earL: [.15, .15] }]];
const TABS = [['hair', '髪型', STYLES.map(s => s.name)], ['color', '髪色', HAIRCOL.map(c => [c[0], c[1], c[2]])], ['makeup', 'メイク', MAKEUPS.map(m => m.name)], ['eye', '瞳', EYES.map(c => [c[0], c[1], new THREE.Color(c[1]).lerp(new THREE.Color('#ffffff'), .45).getStyle()])], ['type', '顔立ち', TYPES.map(t => t[0])]]; let tab = 0;
function openMake(a) {
  const f = a.face, D = FX.F[f], n = a.nation >= 0 ? G.nations[a.nation] : null, taste = n ? n.taste : null, key = FX.pickKey(f); make = { a, f, key, taste, judged: null }; show('make'); theme(f); undo = [];
  const mood = a.kind === 'start' ? null : pick(MOOD); head.setPose(mood ? mood[1] : {}, false); make.start = save();
  const who = a.kind === 'start' ? 'この顔で国をひらく' : n ? `相手は${n.name}` : { found: '新しい土地へ', grow: '町を大きくする' }[a.kind];
  top.innerHTML = `<div class="in"><h2>${D.name}をつくる</h2><ul class="rules">${D.rules.map(r => `<li class="${r.k === key ? 'k' : ''}">${r.k === key ? '<em>決め手</em>' : ''}${r.say}</li>`).join('')}${taste ? `<li class="t"><em>好み</em>${FX.TASTES[taste].order}</li>` : ''}</ul><p class="lead">${mood ? `${who}。今日の王様は、${mood[0]}` : who}</p></div>`;
  bot.innerHTML = `<div class="opts" id="opts"></div><nav class="tabs" id="tabs">${TABS.map((t, i) => `<button data-i="${i}">${t[1]}</button>`).join('')}</nav><div class="pair"><button class="mini" id="tS"></button><button class="mini" id="tU"><b>もどす</b>1つ前</button><button class="main" id="ok">この顔で行く！</button></div>`;
  ref.classList.remove('x'); ref.innerHTML = `<img src="${PIC('ref_' + f)}" alt="${D.name}のお手本">お手本`; ref.hidden = false;
  const draw = () => {
    const [k, , N] = TABS[tab], cur = k === 'type' ? TYPES.findIndex(t => abs(t[1] - head.cfg.type) < .26) : head.cfg[k], sw = Array.isArray(N[0]); $('tabs').querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === tab)); $('tS').innerHTML = `<b>左右</b>${sym ? '一緒' : '別々'}`;
    $('opts').innerHTML = (sw ? `<span class="nm">${N[cur][0]}</span>` : '') + N.map((v, i) => `<button data-i="${i}" class="${sw ? 'sw ' : ''}${i === cur ? 'on' : ''}" ${sw ? `style="--a:${v[1]};--b:${v[2]}" aria-label="${v[0]}"` : ''}>${sw ? '' : v}</button>`).join('');
    $('opts').querySelectorAll('button').forEach(b => btn(b, () => { const i = +b.dataset.i; if (i === cur) return; keep(); const x = $('opts').scrollLeft; head.set({ [k]: k === 'type' ? TYPES[i][1] : i }); head.poke(.18); draw(); $('opts').scrollLeft = x; })); const on = $('opts').querySelector('.on'); if (on) $('opts').scrollLeft = on.offsetLeft - $('opts').clientWidth / 2;
  };
  $('tabs').querySelectorAll('button').forEach(b => btn(b, () => { tab = +b.dataset.i; draw(); })); draw();
  btn($('tS'), () => { sym = !sym; draw(); }); btn($('tU'), () => { restore(undo.pop() || make.start); draw(); Sound.boing(.2); }); btn($('ok'), submit); layout(); if (a.kind === 'start') hint = { t: 0 };
}
ref.addEventListener('click', () => ref.classList.toggle('x'));

const MARK = s => s >= .95 ? '◎' : s >= .6 ? '○' : s >= .25 ? '△' : '×';
function submit() {
  if (make.judged) return; const { a, f, key, taste } = make, j = FX.judge(f, head.features(), key, taste), pic = snap(); make.judged = j; hint = null; lastPose = save(); me = pic; album.push({ pic, f, s: j.score, t: G.t }); ref.hidden = true;
  top.innerHTML = `<div class="score"><b id="num">0</b><span id="rk" hidden>${j.rank}</span></div>`;
  bot.innerHTML = `<p class="say" id="cm">判定しています</p><ul class="res">${j.items.map(r => `<li class="${r.s >= .6 ? 'g' : ''}"><span>${r.part}${r.key ? '（決め手）' : ''}${r.over ? '（やりすぎ）' : ''}</span><i>${MARK(r.s)}</i></li>`).join('')}${taste ? `<li class="${j.bonus ? 'g' : ''}"><span>好み・${FX.TASTES[taste].say}</span><i>+${j.bonus}</i></li>` : ''}${j.ng.map(n => `<li class="n w"><span>${n.say}</span><i>-8</i></li>`).join('')}</ul>
    <div class="five">${Object.keys(FX.F).map(t => `<div>${FX.F[t].name}<u style="--k:${FX.F[t].color};--w:0%" data-w="${j.all[t]}"></u><b>${j.all[t]}</b></div>`).join('')}</div><button class="main" id="next">${a.kind === 'start' ? '建国する' : '出発する'}</button>`;
  layout(); const li = [...bot.querySelectorAll('.res li')]; let done = false; btn($('next'), () => { if (!done) { fin(); return; } leave(a, j); });
  li.forEach((el, i) => setTimeout(() => { if (done || !el.isConnected) return; el.classList.add('on'); head.poke(.08); const it = j.items[i]; Sound.tick(it ? it.s > .6 : true); }, 200 + i * 170));
  requestAnimationFrame(() => bot.querySelectorAll('.five u').forEach(u => u.style.setProperty('--w', u.dataset.w + '%')));
  const t0 = performance.now(), D2 = 300 + li.length * 170; (function up() { const n = $('num'); if (!n || done) return; const k = min(1, (performance.now() - t0) / D2); n.textContent = round(j.score * k); k < 1 ? requestAnimationFrame(up) : fin(); })();
  function fin() { if (done) return; done = true; li.forEach(e => e.classList.add('on')); $('num').textContent = j.score; const r = $('rk'); r.hidden = false; r.classList.add('in'); $('cm').textContent = j.say; if (j.score >= 72) { Sound.win(); foil(j.score >= 90 ? 70 : 30); } else if (j.score < 48) Sound.lose(); else Sound.coin(); head.poke(j.score / 110); }
}
function leave(a, j) {
  if (a.kind === 'start') { G.money = 80 + j.score; if (j.score >= 72) { L.neighbors(L.HOME).filter(i => G.tiles[i].own < 0).slice(0, j.score >= 90 ? 2 : 1).forEach(i => Object.assign(G.tiles[i], { own: 0, prog: 100, lv: 1 })); L.refreshCastle(G); } map.focus(L.HOME, 8.6); toMap(); say(`${j.rank}で建国。＋のついた土地を選んで国を広げよう`, 6); return; }
  a.rank = j.rank; beginAct(a, j.score);
}

// ───── 地図 ─────
let canBuild = [];
function toMap() { make = null; show('map'); layout(); syncMap(); saveGame(); }
function syncMap() { canBuild = G.tiles.map((_, i) => i).filter(i => G.tiles[i].own < 0 && (G.tiles[i].prog > 0 || L.neighbors(i).some(j => G.tiles[j].own === 0 && G.tiles[j].prog >= 100))); map.sync(G, sel, G.act ? [] : canBuild); drawPins(); }
let pinList = [];
function drawPins() {
  const P = []; G.nations.forEach((n, k) => { if (!n.alive) return; const big = n.main || !n.emp; P.push({ big, i: n.cap, h: n.main ? 1.5 : .8, html: `<div class="tag2">${n.crisis ? '<i class="sos">助けて</i>' : ''}${big ? `<img src="${face(k)}" alt="" style="--n:${n.color}">` : ''}<b>${n.name}</b></div>` }); });
  G.tiles.forEach((t, i) => { if (t.own < 0 && t.prog > 0) P.push({ i, h: .35, c: 'pc', html: `<div class="tag2"><b>${t.prog}%</b></div>` }); }); P.push({ king: 1, c: 'king', html: `<div class="tag2"><img src="${me}" alt="王"></div>` }, { army: 1, html: `<div class="tag2"><img src="${PIC('doya')}" alt="" style="--n:#93283a"><b>帝国軍</b></div>` });
  pins.innerHTML = P.map(p => `<div class="pin ${p.c || ''}">${p.html}</div>`).join(''); pinList = P.map((p, k) => ({ ...p, el: pins.children[k] }));
}
function movePins() {
  const a = G.act, lerp2 = (p, q, e) => [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e]; let kg = map.center(G.king), army = null, hop = 0, onCap = L.HOME === G.king || G.tiles[G.king].own > 0;
  if (a && !a.done) { const k = min(1, a.el / (a.dur * (a.kind === 'move' ? .7 : .3))), e = k * k * (3 - 2 * k); hop = abs(sin(k * PI * max(2, L.dist(a.from, a.tile) * 2))) * .22; if (a.kind === 'guard') army = lerp2(map.center(G.nations[a.nation].cap), map.center(L.HOME), e * .72); else { kg = lerp2(map.center(a.from), map.center(a.tile), e); onCap = false; } }
  for (const p of pinList) { let s; if (p.king) s = map.screen(onCap ? [kg[0] + .62, kg[1] + .42] : kg, .25 + hop); else if (p.army) { p.el.style.visibility = army ? '' : 'hidden'; if (!army) continue; s = map.screen(army, .3); } else s = map.screen(p.i, p.h); p.el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px)`; p.el.style.opacity = s[1] < (p.big ? 150 : 112) ? 0 : 1; p.el.style.zIndex = p.king ? 999 : max(0, s[1] | 0); }
}
const PK = [['mil', '武力'], ['mood', '民心'], ['rich', '富'], ['bond', '絆']];
const goal = (v, n) => v > 100 ? (n && n.main && L.bases(G).length > 2 ? 'いまは無理。先に各地の拠点を' : 'いまは無理。先に傾国顔') : `めやす ${max(0, v)}点以上`;
function closeSheet() { if (sheet.hidden && sel < 0) return; sheet.hidden = true; sel = -1; if (map) map.setPad(96, 0); if (G && state === 'map') syncMap(); }
function openSheet(i) {
  const fresh = sel !== i; sel = i; const t = G.tiles[i], n = t.own > 0 ? G.nations[t.own - 1] : null, A = L.actionsFor(G, i); let h = '';
  if (n) h = `<header><img src="${face(t.own - 1)}" alt=""><div><h3>${n.name}<span class="tag ${n.foe ? '' : 'f'}">${n.emp ? '敵・ドヤ帝国' : '味方'}</span></h3><p>${n.emp && IMG[t.own - 1] === 'doya' ? (n.main ? `${n.king}の本拠地。拠点が残るほど堅い` : `拠点は残り${L.bases(G).length}`) : n.king}。${FX.TASTES[n.taste].say}が好き${n.crisis ? '<br>助けを求めている' : ''}</p></div></header><div class="st">${PK.map(([k, l]) => `<div><span>${l}<b>${n.p[k]}</b></span><u style="--w:${n.p[k] * 10}%"></u></div>`).join('')}</div>`;
  else if (i === L.HOME) h = `<header><img src="${me}" alt=""><div><h3>王の城 レベル${G.castle}</h3><p>となり合う3マスを建国すると城が育ち、税収と守りが上がる</p></div></header>`;
  else h = `<header><div><h3>${t.own === 0 ? `${['', '村', '町', '都'][t.lv]}（${L.TERRAIN[t.ter].name}）` : `未開の${L.TERRAIN[t.ter].name}`}</h3><p>${t.own === 0 ? `年 +${L.tileIncome(G, i)}万` : canBuild.includes(i) ? `建国すると年 +${L.TERRAIN[t.ter].inc}万${t.prog ? `。いま${t.prog}%` : ''}` : 'まだ遠い。領土のとなりから建国できる'}</p></div></header>`;
  h += A.length ? `<div class="acts">${A.map((a, k) => { const f = a.face && FX.F[a.face]; return `<button class="act" data-k="${k}" ${a.ok ? '' : 'disabled'} style="--c:${f ? f.color : '#8d877c'}"><b>${f ? f.name : '移動する'}${a.kind === 'grow' ? 'で発展' : a.kind === 'found' ? 'で建国' : a.kind === 'lure' ? 'でまどわす' : a.kind === 'save' ? (n.crisis ? 'で助ける' : 'ではげます') : a.kind === 'ruin' ? (n.foe ? 'で滅ぼす' : 'で裏切る') : ''}</b><small class="r">${a.ok ? months(a.dur) : ''}</small><small>${a.ok ? (a.kind === 'ruin' ? goal(L.need(G, a), n) : a.note) : a.why}</small><small class="r">${a.cost ? `-${a.cost}万` : ''}</small></button>`; }).join('')}</div>` : '';
  sheet.innerHTML = h; sheet.hidden = false; map.setPad(96, sheet.offsetHeight); if (fresh) map.focus(i); syncMap(); sheet.querySelectorAll('[data-k]').forEach(b => btn(b, () => { const a = A[b.dataset.k]; if (a.face) openMake(a); else beginAct(a, 60); }));
}

// ───── 行動の進行(3ヶ月 = 15秒) ─────
const ROAD = ['王、前髪に小鳥が巣をつくる', '王、顔が重くて馬車が傾く', '沿道の子ども、王を見て泣きやむ', '王の顔をひと目見ようと渋滞が発生', '王、向かい風でほほが波うつ', '道中のヤギに二度見される', '王、顔パスで関所を通過', '従者、王の眉でぞうきんをしぼる', '王の寝顔で山賊が改心', '王、アゴで干し肉を切る', 'お供の犬が王の鼻で遊んでいる', '王の影の形がおかしいと話題に'];
const YEAR = ['王、顔の筋肉痛で公務を休む', '国民的行事「顔はめ祭り」開催', '王の顔のせんべいが大ヒット', '新しい法律「まばたき税」は却下', '全国の鏡が値上がり', '王の顔を彫った山が観光地に', '国民の7割が変顔で通勤', '王、写真写りについて会見', '隣国の新聞「あの顔はまだ伸びる」'];
const SC = { found: ['住民「あの顔は…国ができる顔だ！」', '顔をたたいて杭を打て'], grow: ['大工「王の顔を見てたら家を建てたくなった」', '顔をたたいて町を広げろ'], lure: ['{k}「な、なんだ…この胸のざわめきは…」', '顔をゆらして魅了しろ'], ruin: ['{k}「その顔、なにがあったの…？ つらい…」', '顔をゆらして悲しみを広げろ'], save: ['{k}「もうダメだ…うわっ、まぶしい！」', '顔をゆらして希望を届けろ'], guard: ['帝国兵「門の上に…巨大な顔が！」', '顔をたたいて敵をはじけ'] };
const BACK = { found: ['住民「顔が村になった！」', '住民「柱しか建たない顔だった」'], grow: ['住民「町長も変顔になりました」', '住民「見なかったことにしよう」'], lure: ['{k}「もう、なにもかも貢ぎます…」', '{k}「ちょっと好みじゃないかな」'], ruin: ['{k}「うわぁぁん！ こんな城もういらない！」', '{k}「ぐすん…でも城は渡さん！」'], save: ['{k}「生きる！ その顔で100年いける！」', '{k}「うん…気持ちだけもらっとくね…」'], guard: ['帝国兵「無理無理無理！ 帰ろう！」', '帝国兵「よく見たらただの顔のいい人だ！」'] };
let ph = '', res = null, taps = 0, coins = [];
function beginAct(a, score) { L.begin(G, a, score); ph = ''; res = null; taps = 0; make = null; show('map'); map.focus(a.kind === 'guard' ? L.HOME : a.tile); layout(); syncMap(); say(a.kind === 'guard' ? `${G.nations[a.nation].name}から帝国軍が近づいてくる` : pick(ROAD), 4); }
function phase(a) {
  const k = a.el / a.dur, mv = a.kind === 'move', p = k >= 1 ? 'end' : k >= .7 ? 'result' : mv ? 'march' : k >= .45 ? 'push' : k >= .3 ? 'intro' : 'march';
  if (p === ph) { if (p === 'march' && a.dur > 15 && !news.classList.contains('on')) say(pick(ROAD), 4); return; } ph = p; const n = a.nation >= 0 ? G.nations[a.nation] : null, fill = s => s.replace('{k}', n ? n.king + '<br>' : '');
  if (p === 'intro' || (p === 'push' && state !== 'scene')) { show('scene'); theme(a.face); restore(lastPose || save()); }
  if (p === 'intro') { top.innerHTML = n ? `<div class="foe in"><img id="fi" src="${face(a.nation)}" alt=""><p class="line">${fill(SC[a.kind][0])}</p></div>` : `<p class="line solo in">${SC[a.kind][0]}</p>`; bot.innerHTML = `<h2 class="in">${FX.F[a.face].name}　${a.score}点</h2>`; layout(); head.poke(.8); Sound.hit(1); }
  if (p === 'push') { bot.innerHTML = `<h2 class="in">連打</h2><p class="lead">${SC[a.kind][1]}</p><div class="gauge"><i id="gg"></i></div>`; layout(); }
  if (p === 'result') {
    a.push = min(1, taps / 14); const before = G.castle; res = L.resolve(G); res.win && !mv ? Sound.win() : mv ? Sound.coin() : Sound.lose();
    if (mv) { syncMap(); say(`${res.title}。${res.lines[0]}${res.money ? ` +${res.money}万` : ''}`, 4.2); if (res.money) sparks(...map.screen(a.tile), 12); }
    else {
      const fi = $('fi'), ln = top.querySelector('.line'); if (ln) ln.innerHTML = fill(BACK[a.kind][res.win ? 0 : 1]); if (fi && res.win) { fi.src = face(a.nation, 1); fi.classList.add('in'); }
      bot.innerHTML = `<div class="result in"><h3>${res.title}</h3>${res.money ? `<div class="m ${res.money < 0 ? 'neg' : ''}">${res.money > 0 ? '+' : '-'}${yen(abs(res.money))}万</div>` : ''}${res.lines.map(s => `<p>${s}</p>`).join('')}</div>`; layout(); if (res.win) { foil(G.castle > before ? 80 : 40); head.poke(.9); } if (res.money > 0) sparks(W / 2, H * .72, 14);
    }
  }
  if (p === 'end') { const up = res && res.up; G.act = null; ph = ''; if (!G.over) { toMap(); if (up > 0) { map.focus(L.HOME); say(`城がレベル${G.castle}になった`, 3); } } }
}
function mash(e) { if (ph !== 'push') { head.poke(.3); Sound.boing(.3); return; } taps++; head.poke(.55); Sound.hit(min(1, taps / 14)); rings.push({ x: e.clientX, y: e.clientY, r: 10, a: 1 }); const g = $('gg'); if (g) g.style.width = min(100, taps / 14 * 100) + '%'; if (taps === 14) { foil(30); Sound.win(); } }

function attack(k) {
  const n = G.nations[k], a = L.attackAction(G, k); if (!n.alive || !n.foe) return; closeSheet(); paused = true; Sound.alarm();
  box(`<h2>敵襲</h2><div class="foe"><img src="${PIC('doya')}" alt=""><div><p class="line">ドヤ帝国が、${n.name}から攻めてきた</p><p class="note">武力 ${n.p.mil}。${goal(L.need(G, a)).replace('いまは無理。先に傾国顔', 'かなり強い。高得点と連打で守れ')}</p></div></div><button class="main" id="gd" style="background:${FX.F.guard.color}">護国顔をつくる</button>`); btn($('gd'), () => { closeBox(); openMake(a); });
}
function box(h) { modal.innerHTML = `<div>${h}</div>`; modal.hidden = false; modal.scrollTop = 0; } function closeBox() { modal.hidden = true; modal.innerHTML = ''; paused = false; }

const RULES = `<ol><li>地図の土地を選び、行き先と使う顔を決める。ドラッグで移動、2本の指で拡大。</li><li>顔をひっぱり、髪やメイクも選んで、注文どおりの国顔をつくる。この間は時間が止まる。</li><li>「この顔で行く！」で判定。1回の行動に3ヶ月（15秒）か半年（30秒）かかる。</li><li>敵は、各地に拠点を持つドヤ帝国ひとつ。傾国顔で弱らせ、亡国顔でとどめ。全拠点を落とすと600万。</li><li>味方には救国顔、攻められたら護国顔。放っておいた味方は帝国に寝返る。</li><li>となり合う3マスを建国しきると城が育つ。</li><li>10年（10分）後のお金が得点。</li></ol>`;
function zukan() {
  const was = paused; paused = true; box(`<h2>遊びかた</h2>${RULES}<h2>国顔ずかん</h2>${Object.entries(FX.F).map(([t, D]) => `<div class="zk" style="--c:${D.color}"><img src="${PIC('ref_' + t)}" alt="${D.name}のお手本"><div><h3>${D.name}</h3><p class="note">${D.sub}</p><ul>${D.rules.map(r => `<li>${r.say}<b>${r.w}点</b><small>${r.src}</small></li>`).join('')}</ul></div></div>`).join('')}
    <p class="note">［診断］は国顔診断サイト、［票］は俳優アンケートに寄せられた理由、［解説］は解説記事、［推］は印象の言葉からこのゲームが補った解釈です。決め手に選ばれた項目は配点が1.6倍になります。</p><p class="note">参考：<a href="https://fasme.asia/etc/kokugao-3/">fasme国顔診断</a>、<a href="https://news.allabout.co.jp/articles/o/126232/">All About ニュース</a>、<a href="https://note.com/dethos_2025/n/n1be70de92067">note 国顔7タイプ診断</a>、<a href="https://mo-la.jp/trend/140452/">Mola</a></p><p class="note">登場する顔はすべて架空です。顔の土台にMakeHumanのCC0データ、3D表示にthree.jsを使っています。</p><button class="main" id="cl">とじる</button>`); btn($('cl'), was && G ? pause : closeBox);
}
function pause() { if (!G || G.over) return; paused = true; box(`<h2>ひとやすみ</h2><button class="main" id="cl">つづける</button><button class="main sub" id="zu2">国顔ずかんと遊びかた</button><button class="main sub" id="ti">タイトルへもどる</button>`); btn($('cl'), closeBox); btn($('zu2'), zukan); btn($('ti'), () => { saveGame(); closeBox(); title(); }); }

function ending() {
  show('end'); map.focus(L.HOME, 11); map.sync(G, -1, []); const m = round(G.money), rec = m > best; if (rec) { best = m; try { localStorage.setItem('kao2-best', m); } catch (e) {} } clearSave();
  const S = [['領土の税収', G.src.land, '#a3713a'], ['味方の仕送り', G.src.ally, '#5c8561'], ['うばった財宝', G.src.loot, '#56637d'], ['ひろいもの', G.src.luck, '#87506f']], mx = max(1, ...S.map(s => s[1])), top3 = album.slice().sort((a, b) => b.s - a.s).filter((a, i, A) => A.findIndex(b => b.f === a.f) === i);
  box(`<h2>建国10周年</h2><div class="total"><b>${yen(m)}</b>万</div><p class="rank">${L.rankOf(m)}</p><p class="note" style="text-align:center">${rec ? '自己ベスト更新' : `最高記録 ${yen(best)}万`}</p><div class="src">${S.map(([l, v, c]) => `<div><span>${l}</span><u style="--k:${c};--w:${v / mx * 100}%"></u><span>${yen(v)}万</span></div>`).join('')}</div>
    <p class="note">城レベル${G.castle}、落とした拠点と国${G.stat.ruined}、救った回数${G.stat.saved}、守った回数${G.stat.guarded}、建国した土地${G.stat.built}${G.stat.betrayed ? `、裏切り${G.stat.betrayed}` : ''}${G.stat.unified ? '。大陸統一を達成' : ''}</p>${top3.length ? `<h3>歴代の顔</h3><div class="alb">${top3.map(a => `<div><img src="${a.pic}" alt="">${FX.F[a.f].name}<br>${a.s}点</div>`).join('')}</div>` : ''}<button class="main" id="re">もう一度、建国する</button><button class="main sub" id="cp">結果をコピー</button>`); foil(90); Sound.win();
  btn($('re'), () => { closeBox(); title(); }); btn($('cp'), async () => { let ok = true; try { await navigator.clipboard.writeText(`建国顔で建国：10年で${yen(m)}万かせいで「${L.rankOf(m)}」になった。最高の顔は${top3[0] ? FX.F[top3[0].f].name + top3[0].s + '点' : 'なし'}。`); } catch (e) { ok = false; } const c = $('cp'); if (c) c.textContent = ok ? 'コピーしました' : 'コピーできませんでした'; });
}

// ───── 保存 ─────
const pack = () => G && !G.over && state !== 'title' ? { ...G, act: null, ev: [], look: look(), me } : null;
function saveGame() { const s = pack(); if (s) try { localStorage.setItem('kao2-save', JSON.stringify(s)); } catch (e) {} } function clearSave() { try { localStorage.removeItem('kao2-save'); } catch (e) {} }
function loadSave() { try { const s = JSON.parse(localStorage.getItem('kao2-save')); return s && s.tiles && s.tiles.length === L.COLS * L.ROWS && s.t > 0 && s.t < L.END ? s : null; } catch (e) { return null; } }

// ───── 演出(金箔・光の粒・指のしるし) ─────
let bits = [], rings = [];
function foil(n) { if (calm) n = min(n, 8); const C = ['#c9a55a', '#e6cf95', '#a9813a', '#f3e6c2']; if (bits.length > 160) return; for (let i = 0; i < n; i++) bits.push({ x: Math.random() * W, y: -20 - Math.random() * H * .5, v: 70 + Math.random() * 90, p: Math.random() * 6, s: 3 + Math.random() * 6, c: pick(C), l: 7 }); }
function sparks(x, y, n) { Sound.coin(); for (let i = 0; i < n; i++) coins.push({ x: x + (Math.random() - .5) * 90, y: y + (Math.random() - .5) * 60, t: -i * .04 }); }
function finger(x, y, on) { fg.beginPath(); fg.arc(x, y, on ? 19 : 25, 0, 7); fg.fillStyle = on ? '#ffffffb8' : '#ffffff66'; fg.fill(); fg.lineWidth = 1.5; fg.strokeStyle = '#1b191699'; fg.stroke(); }
function drawFx(dt) {
  fg.clearRect(0, 0, W, H);
  if (!stage.hidden && canPull()) {
    if (!grab) HANDLES.forEach((h, i) => { if (!head.active(i)) return; const p = scr(i), r = H < 700 ? 3.6 : 4.4; fg.beginPath(); fg.arc(p[0], p[1], r, 0, 7); fg.fillStyle = `rgba(255,255,255,${.62 + .2 * sin(time * 2.2 + i)})`; fg.shadowColor = '#0008'; fg.shadowBlur = 5; fg.fill(); fg.shadowBlur = 0; });
    else { const p = scr(grab.i), h = HANDLES[grab.i], s = h.jp + (grab.l > .95 ? '　限界' : ''); finger(p[0], p[1], 1); fg.font = '700 15px "Zen Kaku Gothic New",sans-serif'; fg.textAlign = 'center'; const w = fg.measureText(s).width / 2 + 12, x = clamp(p[0], w + 6, W - w - 6), y = p[1] - 46; fg.fillStyle = '#16191bd9'; fg.beginPath(); fg.roundRect ? fg.roundRect(x - w, y - 14, w * 2, 28, 3) : fg.rect(x - w, y - 14, w * 2, 28); fg.fill(); fg.fillStyle = '#fbf9f5'; fg.fillText(s, x, y + 5.5); }
  }
  for (const r of rings) { r.r += dt * 260; r.a -= dt * 2; fg.strokeStyle = `rgba(255,255,255,${max(0, r.a)})`; fg.lineWidth = 2.5; fg.beginPath(); fg.arc(r.x, r.y, r.r, 0, 7); fg.stroke(); } rings = rings.filter(r => r.a > 0);
  for (const b of bits) { b.y += b.v * dt; b.p += dt * 2.6; b.l -= dt; b.x += sin(b.p) * 26 * dt; fg.save(); fg.translate(b.x, b.y); fg.rotate(b.p * .6); fg.scale(1, .25 + .75 * abs(sin(b.p * 1.3))); fg.globalAlpha = min(1, b.l); fg.fillStyle = b.c; fg.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * .8); fg.restore(); } bits = bits.filter(b => b.l > 0 && b.y < H + 20);
  for (const c of coins) { c.t += dt * 1.3; if (c.t < 0) continue; const k = c.t * c.t, x = c.x + (50 - c.x) * k, y = c.y + (34 - c.y) * k - sin(c.t * PI) * 40; fg.beginPath(); fg.arc(x, y, 4.5, 0, 7); fg.fillStyle = '#e6c070'; fg.shadowColor = '#e6c070'; fg.shadowBlur = 10; fg.fill(); fg.shadowBlur = 0; } coins = coins.filter(c => c.t < 1);
}
function demo(dt) { // 触られるまで、ほほをひっぱって見せる
  if (!hint || rot) return; hint.t += dt; const i = IX.cheekR, t = hint.t % 4.2; if (t > 1.2 && t < 2.6) { const k = min(1, (t - 1.2) / .8); head.pull(i, .46 * k, .06 * k, true); hint.on = 1; } else if (hint.on) { hint.on = 0; head.T[i] = [0, 0, 0]; head.T[IX.cheekL] = [0, 0, 0]; Sound.boing(.4); } if (t > .7 && t < 2.9) { const p = scr(i); finger(p[0], p[1], t > 1.2 && t < 2.6); }
}

// ───── 毎フレーム ─────
let hudKey = '', natKey = '';
function updateHud() {
  const y = min(10, floor(G.t / 60) + 1), mo = min(12, floor(G.t % 60 / 5) + 1), inc = L.income(G), left = max(0, Math.ceil(L.END - G.t)), k = [y, mo, round(G.money), inc.land + inc.ally, state, left].join(); if (k === hudKey) return; hudKey = k;
  $('money').textContent = yen(G.money); $('inc').textContent = state === 'make' ? '時間は止まっています' : `年 +${yen(inc.land + inc.ally)}万`; $('tbar').style.width = G.t / L.END * 100 + '%'; $('date').textContent = `${y}年目 ${mo}月　のこり ${floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  if (y - 1 > lastYear) { lastYear = y - 1; if (!news.classList.contains('on') && state === 'map') say(`${y}年目。${pick(YEAR)}`, 4); }
}
function advance(dt) { // 時計を進める
  L.tick(G, dt); if (G.over) { G.act = null; ending(); return; } if (G.act) phase(G.act); if (!G || G.over) return;
  const ev = G.ev.splice(0); for (const e of ev) { if (e.k === 'news') { say(e.s, 5); if (state === 'map') Sound.tick(0); } if (e.k === 'attack' && state === 'map' && !G.act) attack(e.n); }
  const nk = G.nations.map(n => [n.alive, n.foe, n.crisis > 0]).join('|') + !!G.act; if (nk !== natKey) { natKey = nk; if (state === 'map') syncMap(); } if (sel >= 0 && state === 'map' && ev.length && !sheet.hidden) openSheet(sel);
}
function adapt(dt) { // 重い端末では解像度を下げる
  if (document.hidden || dt > .2) return; frames++; slow += dt; if (frames < 45) return; const a = slow / frames; frames = slow = 0; if (a < .031) return; if (dprMax > 1.25) { dprMax = max(1.2, min(dprMax, devicePixelRatio || 1) - .3); layout(); } else if (a > .045 && quality.hair > .3 && !onMap()) { quality.hair = .25; head.buildHair(); }
}
let last = 0, saveT = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = min(.25, (now - last) / 1000 || 0); last = now; time += dt;
  if (G && !paused && !G.over && (state === 'map' || state === 'scene')) { advance(dt); saveT += dt; if (saveT > 5 && G && !G.act && state === 'map') { saveT = 0; saveGame(); } }
  if (newsT > 0 && (newsT -= dt) <= 0) news.classList.remove('on'); if (G) updateHud(); adapt(dt);
  if (!stage.hidden) {
    yaw += (yawT + sin(time * .7) * (grab ? 0 : .07) - yaw) * min(1, dt * 8); pitch += (pitchT + sin(time * .9) * .02 - pitch) * min(1, dt * 8); head.group.rotation.set(pitch, yaw, 0); const c = (free[0] + free[1]) / 2; head.gaze = state === 'scene' ? [0, 0] : [clamp((ptr[0] - W / 2) / W * 1.3, -.6, .6), clamp(-(ptr[1] - c) / H * 1.2, -.4, .4)];
    if (modal.hidden) { head.step(min(dt, .05)); head.group.updateMatrixWorld(); drawFx(dt); demo(dt); render(); }
  } else { map.update(dt); if (G && state === 'map') movePins(); drawFx(dt); render(); }
}
const ICON = { 1: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', 0: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l4.5 5m0-5l-4.5 5"/>' }, snd = () => $('bSnd').innerHTML = `<svg viewBox="0 0 24 24">${ICON[Sound.on ? 1 : 0]}</svg>`;
snd(); $('bSnd').addEventListener('click', () => { Sound.start(); Sound.toggle(); snd(); }); btn($('bPause'), pause); let wide = false; btn($('bAll'), () => { if (state !== 'map') return; closeSheet(); wide = map.view.tw < 13; map.focus(wide ? L.HOME : G.king, wide ? 15.5 : 8.6); });
addEventListener('resize', layout); document.addEventListener('visibilitychange', () => { if (document.hidden) { saveGame(); if (state !== 'title' && modal.hidden && G) pause(); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && modal.hidden && state !== 'title') pause(); }); document.addEventListener('contextmenu', e => e.preventDefault());

async function boot(d) {
  try {
    if (matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4) quality.hair = .5;
    await loadAssets('assets/', v => $('lbar').style.width = v * 92 + '%'); await new Promise(r => setTimeout(r, 30)); init3D(); head = new Head({ type: 0, hair: 1, color: 0, makeup: 1, eye: 0 }); scene.add(head.group);
  } catch (e) { $('load').innerHTML = '<p>王様が出てこられません。<br>3D表示に対応したブラウザで開き直してください。</p>'; console.error(e); return; }
  if (d && d.G && d.G.tiles) { try { localStorage.setItem('kao2-save', JSON.stringify(d.G)); } catch (e) {} } title(); requestAnimationFrame(frame); $('lbar').style.width = '100%'; setTimeout(() => { $('load').classList.add('bye'); setTimeout(() => $('load').remove(), 600); }, 250); (document.fonts && document.fonts.ready || Promise.resolve()).then(layout);
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ G: pack() }));
window.__kao = { get G() { return G; }, get head() { return head; }, get state() { return state; }, get paused() { return paused; }, get map() { return map; }, get R() { return R; }, advance, openSheet, scr };
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
