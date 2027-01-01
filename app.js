// 画面と進行。ルールは logic.js、判定基準は faces.js、顔は face.js + hair.js、地図は map3d.js。
import * as THREE from './vendor/three.min.js';
import { Logic as L } from './logic.js';
import { Faces as FX } from './faces.js';
import { loadAssets, Head, studio, HANDLES, IX, SL, BASES, BEARDS, MAKEUPS, EYES, HAIRCOL } from './face.js';
import { createPhoto } from './photo.js';
import { STYLES, quality } from './hair.js';
import { createMap } from './map3d.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id), lerp = (a, b, t) => a + (b - a) * t, { max, min, abs, sin, cos, PI, hypot, floor, round } = Math;
const app = $('app'), stage = $('stage'), gl = $('gl'), fx = $('fx'), fg = fx.getContext('2d'), top = $('top'), bot = $('bot'), ref = $('ref'), hud = $('hud'), sheet = $('sheet'), modal = $('modal'), news = $('news'), pins = $('pins'), views = $('views');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, pick = L.pick, clamp = L.clamp;
const months = d => d === 30 ? '半年' : `${d / 5}ヶ月`, yen = v => round(v).toLocaleString('ja-JP');
const LOOK = { base: BASES, hair: STYLES, color: HAIRCOL, beard: BEARDS, makeup: MAKEUPS, eye: EYES }, KING = { base: 0, hair: 0, color: 1, makeup: 1, eye: 0, beard: 0 };
const PIC = n => `assets/face/${n}.jpg`, IMG = ['doya', 'doya', 'doya', 'doya', 'doya', 'shobon', 'puku', 'suya'], face = (k, lose) => PIC(IMG[k] + (lose ? '_x' : ''));
let G = null, state = 'title', paused = false, time = 0, sel = -1, make = null, album = [], lastPose = null, best = 0, newsT = 0, lastYear = 0, me = PIC('ref_found');
try { best = +localStorage.getItem('kao2-best') || 0; } catch (e) {}

// ───── 3D ─────
let R, photo, scene, cam, map, head, upp = .01, W = 1, H = 1, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, free = [100, 500], dprMax = 2, slow = 0, frames = 0, odd = false;
const CAMZ = 15, HOME = [0, -.2], EYE = [0, -.33], view = { z: 1, x: 0, y: -.2, u: .01, c: 400 }, goal3 = { ...view }; // view: 拡大、見ている所、1pxの長さ、画面での中心
function init3D() {
  R = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene(); studio(scene, R); photo = createPhoto(R); scene.add(photo.bg); cam = new THREE.PerspectiveCamera(20, 1, 1, 40); map = createMap(R);
}
const onMap = () => state === 'map' || state === 'end';
function layout(ev) {
  if (!map) return;
  W = app.clientWidth; H = app.clientHeight; const dpr = min(dprMax, devicePixelRatio || 1); fx.width = W * dpr; fx.height = H * dpr; fg.setTransform(dpr, 0, 0, dpr, 0, 0); R.setPixelRatio(dpr); R.setSize(W, H, false);
  if (!stage.hidden) {
    const a = top.offsetTop + top.offsetHeight, b = bot.offsetTop + (state === 'title' ? 0 : 20), mk = state === 'make' && !(make && make.judged); free = b - a > 120 ? [a, b] : [H * .3, H * .7];
    const vt = bot.offsetTop - 14 - (views.hidden ? 0 : 30); goal3.u = max(mk ? 2.75 / (vt - free[0]) : (state === 'title' ? 3.42 : 3.2) / (free[1] - free[0]), (mk ? 2.4 : 2.5) / W); goal3.c = (free[0] + free[1]) / 2; if (mk) goal3.c = min(goal3.c, vt - 1.56 / goal3.u); /* アゴの点がボタンに隠れないように */ if (ev !== 'soft') { view.u = goal3.u; view.c = goal3.c; } aim(0); ref.style.top = free[0] + 10 + 'px'; views.style.top = bot.offsetTop - 12 + 'px';
  }
  map.resize(W, H, 96, sheet.hidden ? 0 : sheet.offsetHeight);
}
function zoom(z, x = HOME[0], y = HOME[1]) { goal3.z = z; goal3.x = x; goal3.y = state === 'title' && z === 1 ? -.16 : y; views.querySelector('[data-i="3"]').classList.toggle('on', z > 1.25); }
function aim(dt) { // カメラを目標へ寄せる
  const k = dt ? min(1, dt * 9) : 1; for (const q of ['z', 'x', 'y', ...(dt ? ['u', 'c'] : [])]) view[q] += (goal3[q] - view[q]) * k; upp = view.u * (1 + .1 * sin(yaw) ** 2) / view.z;
  cam.fov = 2 * Math.atan(H * upp / 2 / (CAMZ - 1)) * 180 / PI; cam.aspect = W / H; cam.position.set(view.x, view.y, CAMZ); cam.setViewOffset(W, H, 0, H / 2 - view.c, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
function render() { const m = onMap(); R.shadowMap.autoUpdate = false; if (m) { R.toneMappingExposure = 1; R.render(map.scene, map.cam); return; } if ((odd = !odd)) R.shadowMap.needsUpdate = true; photo.render(scene, cam, 1 - view.c / H + .06); }
function snap() { // いまの顔を写真に撮る
  render(); const c = document.createElement('canvas'), S = 240, x = c.getContext('2d'), s = 2.75 / upp, k = gl.width / W, cy = view.c + .05 / upp; c.width = c.height = S; x.imageSmoothingQuality = 'high'; x.fillStyle = '#dddcda'; x.fillRect(0, 0, S, S); x.drawImage(gl, (W / 2 - s / 2) * k, (cy - s / 2) * k, s * k, s * k, 0, 0, S, S); return c.toDataURL('image/jpeg', .86);
}

// ───── 指の操作: 点をつまんで引っぱると形が変わり、顔のまわりをなぞると回る。2本の指で拡大。地図は動かす ─────
let grab = null, rot = null, pinch = null, split = false, undo = [], hint = null, ptr = [195, 420]; const tmp = new THREE.Vector3(), nrm = new THREE.Vector3(), fingers = new Map(); let gest = null;
const VIEW = [['正面', 0], ['ななめ', -.72], ['横顔', -1.45], ['目もと']], turn = (a, b = 0) => { yawT = a + round((yaw - a) / (2 * PI)) * 2 * PI; pitchT = b; };
const OUT = { jaw: .8, ear: .8, hairS: .8, cheek: .55 }, LIFT = { brow: -19, browIn: -17, browOut: -17, eyeLow: 9 }, REACH = () => clamp(W * .21, 72, 104); // LIFT: 目と重ならないよう、眉のつまみは少し上に出す。REACH: いっぱいまで引くのに指を動かす長さ
function scr(i) { const p = head.handlePos(i), h = HANDLES[i], a = h.sd * (OUT[h.n] || .35); nrm.set(a, 0, Math.sqrt(1 - a * a)).transformDirection(head.group.matrixWorld); tmp.set(p[0], p[1], p[2]).applyMatrix4(head.group.matrixWorld).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H + (LIFT[h.n] || 0), nrm.z]; }
const seen = (i, p) => p[2] > (HANDLES[i].sd ? .03 : -.25) && p[1] > (state === 'make' ? free[0] - 14 : 0) && p[1] < free[1] + 6; // 裏側や、文字の下にまわった点は出さない
const canPull = () => (state === 'title' || state === 'make') && !(make && make.judged), xy = e => [e.clientX, e.clientY];
function unturn(dx, dy) { const c = cos(pitch), s = sin(pitch), z = -dy * s; return [dx * cos(yaw) - z * sin(yaw), dy * c, dx * sin(yaw) + z * cos(yaw)]; } // 画面の動き → 顔から見た動き
const tug = (dx, dy) => { const q = (a, b) => Math.sign(a) * max(0, abs(a) - abs(b) * .42) / REACH(); return unturn(q(dx, dy), -q(dy, dx)); }; // ほぼまっすぐ引いたら、ななめのぶれは無視する
function endHint() { if (!hint) return; if (hint.T) head.T = { ...hint.T }; hint = null; }
gl.addEventListener('pointerdown', e => {
  Sound.start(); ptr = xy(e); if (state === 'scene') { mash(e); return; }
  if (state === 'map') { gl.setPointerCapture(e.pointerId); fingers.set(e.pointerId, xy(e)); gest = fingers.size === 1 ? { x: e.clientX, y: e.clientY, mv: 0 } : { mv: 99, d: spread() }; return; }
  if (!canPull()) return; endHint(); gl.setPointerCapture(e.pointerId); if (state === 'make') fingers.set(e.pointerId, xy(e));
  if (fingers.size === 2) { if (grab) { head.T = { ...grab.t }; undo.pop(); head.drop(); grab = null; } rot = null; pinch = { d: spread(), m: middle() }; sync(); return; } if (grab || rot || pinch) return;
  let b = -1, bd = clamp(.27 / upp, 26, 46); HANDLES.forEach((h, i) => { if (!head.active(i)) return; const p = scr(i); if (!seen(i, p)) return; const d = hypot(p[0] - e.clientX, p[1] - e.clientY) * (lit[h.n] ? .8 : 1); if (d < bd) { bd = d; b = i; } });
  if (b >= 0) { keep(); grab = { id: e.pointerId, i: b, x: e.clientX, y: e.clientY, fx: e.clientX, fy: e.clientY, t: { ...head.T }, o: { l: 0 } }; Sound.tap(); } else rot = { id: e.pointerId, x: e.clientX, y: e.clientY, a: yawT, b: pitchT };
});
const two = () => [...fingers.values()], spread = () => { const f = two(); return f.length < 2 ? 1 : max(20, hypot(f[0][0] - f[1][0], f[0][1] - f[1][1])); }, middle = () => { const f = two(); return [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2]; };
addEventListener('pointermove', e => {
  ptr = xy(e);
  if (gest && fingers.has(e.pointerId)) { const o = fingers.get(e.pointerId), dx = e.clientX - o[0], dy = e.clientY - o[1]; fingers.set(e.pointerId, xy(e)); gest.mv += hypot(dx, dy); if (fingers.size > 1) { const d = spread(); map.zoom(gest.d / d); gest.d = d; map.pan(dx / 2, dy / 2); } else if (gest.mv > 9) map.pan(dx, dy); return; }
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, xy(e));
  if (pinch && fingers.size === 2) { const d = spread(), m = middle(), u0 = view.u / goal3.z, z = clamp(goal3.z * d / pinch.d, 1, 2.6), u1 = view.u / z, r = 1 - 1 / z, x = goal3.x + (pinch.m[0] - W / 2) * u0 - (m[0] - W / 2) * u1, y = goal3.y - (pinch.m[1] - view.c) * u0 + (m[1] - view.c) * u1; zoom(z, clamp(x, -1.5 * r, 1.5 * r), clamp(y, HOME[1] - 2 * r, HOME[1] + 1.6 * r)); pinch = { d, m }; return; }
  if (grab && grab.id === e.pointerId) { grab.fx = e.clientX; grab.fy = e.clientY; grab.o = head.pull(grab.i, tug(e.clientX - grab.x, e.clientY - grab.y), grab.t, yaw, !split); Sound.stretch(grab.o.l); sync(); }
  else if (rot && rot.id === e.pointerId) { yawT = rot.a + (e.clientX - rot.x) * .0095 / view.z; pitchT = clamp(rot.b + (e.clientY - rot.y) * .005 / view.z, -.55, .55); }
});
function drop(e) {
  if (gest && fingers.has(e.pointerId)) { const t = fingers.size === 1 && gest.mv < 9 && e.type === 'pointerup'; fingers.delete(e.pointerId); if (!fingers.size) gest = null; if (t) tapMap(e); return; }
  fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) pinch = null; return; }
  if (grab && grab.id === e.pointerId) { const l = grab.o.l; Sound.boing(l); for (const k in head.held) head.V[k] += (head.T[k] - grab.t[k]) * 3; head.drop(); if (state === 'title') head.T = { ...grab.t }; else if (l) remember(); else undo.pop(); grab = null; } if (rot && rot.id === e.pointerId) { rot = null; if (state === 'title') turn(0); }
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop); gl.addEventListener('wheel', e => { if (state === 'map') { e.preventDefault(); map.zoom(Math.exp(e.deltaY * .0012)); } else if (state === 'make' && canPull()) { e.preventDefault(); const z = clamp(goal3.z * Math.exp(-e.deltaY * .0012), 1, 2.6), d = view.u / goal3.z - view.u / z, r = 1 - 1 / z; zoom(z, clamp(goal3.x + (e.clientX - W / 2) * d, -1.5 * r, 1.5 * r), clamp(goal3.y - (e.clientY - view.c) * d, HOME[1] - 2 * r, HOME[1] + 1.6 * r)); } }, { passive: false });
function tapMap(e) { if (!G || G.act || paused) return; const i = map.pick(e.clientX, e.clientY); if (i < 0 || i === sel) { closeSheet(); return; } Sound.tap(); openSheet(i); }
const look = () => Object.fromEntries(Object.keys(LOOK).map(k => [k, head.cfg[k]])), save = () => ({ T: { ...head.T }, c: look() }), keep = () => { undo.push(save()); if (undo.length > 60) undo.shift(); };
function restore(s) { head.T = { ...s.T }; if (Object.keys(LOOK).some(k => head.cfg[k] !== s.c[k])) head.set(s.c); }

// ───── 顔の記憶: つくった顔はリセットしない。国顔ごとに最後の形もおぼえておき、次はその続きから ─────
let mem = { T: {}, c: {}, f: {} };
const okT = o => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => k in head.T && v >= -1 && v <= 1)), okC = o => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => LOOK[k] && LOOK[k][v]));
function remember(f) { mem.T = { ...head.T }; mem.c = look(); if (f) mem.f[f] = { ...head.T }; try { localStorage.setItem('kao4-face', JSON.stringify(mem)); } catch (e) {} }
function recall() { let s = null; try { s = JSON.parse(localStorage.getItem('kao4-face')); if (!s) { const o = JSON.parse(localStorage.getItem('kao3-save')); if (o) s = { T: o.face, c: o.look }; } } catch (e) {} if (s) { mem.T = okT(s.T); mem.c = okC(s.c); for (const f in FX.F) if (s.f && s.f[f]) mem.f[f] = okT(s.f[f]); } head.set({ ...KING, ...mem.c }); head.setPose(mem.T, true); }

// ───── 画面の切り替え ─────
const theme = t => { app.style.setProperty('--c', FX.F[t].color); photo.backdrop(FX.F[t].color); };
function show(s) { state = s; stage.hidden = s === 'map' || s === 'end'; stage.className = s; hud.hidden = s === 'title' || s === 'end'; hud.className = s === 'map' ? '' : s === 'scene' ? 'face scene-on' : 'face'; pins.hidden = s !== 'map'; if (s !== 'map') closeSheet(); endHint(); sync = () => {}; if (s !== 'make') ref.hidden = views.hidden = true; news.classList.remove('on'); turn(0); zoom(1); lit = {}; grab = rot = gest = pinch = null; fingers.clear(); if (head) head.drop(); Sound.bgm(s === 'make' ? 'make' : s === 'title' || s === 'end' ? null : 'map'); }
function say(s, d = 3.8) { news.textContent = s; news.classList.add('on'); newsT = d; }
const btn = (el, f) => el.addEventListener('click', e => { Sound.start(); Sound.tap(); f(e); });

function title() {
  G = null; make = null; show('title'); theme('found'); const sv = loadSave();
  top.innerHTML = `<h1 class="in">建国顔<small>で建国</small></h1>`;
  bot.innerHTML = `${best ? `<p class="lead" style="text-align:center">最高記録 ${yen(best)}万</p>` : ''}<button class="main" id="go">建国をはじめる</button>${sv ? '<button class="main sub" id="cont">つづきから</button>' : ''}<button class="main sub" id="zu">国顔ずかんと遊びかた</button>`;
  btn($('go'), () => { clearSave(); G = L.newGame(); album = []; lastYear = 0; make = null; openMake({ kind: 'start', face: 'found' }); }); btn($('zu'), zukan);
  if (sv) btn($('cont'), () => { G = sv; G.act = null; G.ev = []; album = []; lastYear = floor(G.t / 60); me = sv.me || me; toMap(); say('おかえりなさい、王様'); }); layout(); hint = { t: 0, T: { ...head.T } };
}

// 注文 → 引っぱる点と、プラスになる向き(横, 縦)。横は外向きが +
const GUIDE = { browTilt: ['browOut', 0, -1], browPinch: ['browIn', -1, 0], browDist: ['brow', 0, -1], eyeOpen: ['eye', 0, -1], eyeWide: ['eyeOut', 1, 0], eyeTilt: ['eyeOut', 0, -1], nose: ['nose', 0, -1], cheek: ['cheek', 1, 0], jaw: ['jaw', 1, 0], chin: ['chin', 0, 1], smile: ['corner', 0, -1], mouthOpen: ['lipLow', 0, 1], ear: ['ear', 0, -1], crown: ['crown', 0, -1], hairBig: ['hairS', 1, 0] };
const NEAR = { browTilt: 1, browPinch: 1, browDist: 1, eyeOpen: 1, eyeWide: 1, eyeTilt: 1 }; // 目もとを拡大して見せる注文
const sw2 = c => [c[1], new THREE.Color(c[1]).lerp(new THREE.Color('#ffffff'), .45).getStyle()], TABS = [['hair', '髪型'], ['color', '髪色'], ['base', '顔立ち'], ['beard', 'ひげ'], ['makeup', 'メイク'], ['eye', '瞳'], ['way', '引き方']], SWATCH = { color: c => [c[1], c[2]], eye: sw2 }, NAME = v => v.name || (Array.isArray(v) ? v[0] : v);
let tab = 'hair', lit = {}, sync = () => {}, setTab = () => {}; // lit: いま引くとよい点
function openMake(a) {
  endHint();
  const f = a.face, D = FX.F[f], n = a.nation >= 0 ? G.nations[a.nation] : null, taste = n ? n.taste : null, first = a.kind === 'start', had = mem.f[f]; if (had) head.T = { ...zeroT(), ...had }; const key = FX.pickKey(f, head.features(), taste), deg = FX.DEG[key.d].name; make = { a, f, key, taste, judged: null }; bits = []; show('make'); theme(f); undo = []; make.start = save();
  const who = n ? `相手は${n.name}。` : { found: '新しい土地へ。', grow: '町を大きくする。' }[a.kind] || '', go = (r, c, em, t) => `<li class="${c}"><button data-k="${r}">${em ? `<em>${em}</em>` : ''}${t}</button></li>`;
  top.innerHTML = `<div class="in"><h2>${D.name}をつくる</h2><ul class="rules">${go(key.k, 'k', '決め手', `${D.rules.find(r => r.k === key.k).say}<b>${deg}</b>`)}${D.rules.filter(r => r.k !== key.k).map(r => go(r.k, '', '', r.say)).join('')}${taste ? go(FX.TASTES[taste].k, 't', '好み', FX.TASTES[taste].order) : ''}${D.ng.map((q, i) => `<li class="ng" id="ng${i}" hidden><button data-k="${q.k}">${q.fix}</button></li>`).join('')}</ul><p class="lead">${had ? `${who}前につくった${D.name}のまま。決め手を合わせよう` : first ? '点をつまんで引っぱる。まわりをなぞると回る' : `${who}いまの顔から${D.name}へ`}</p></div>`;
  bot.innerHTML = `<div class="panel" id="panel" hidden><nav class="tabs" id="tabs">${TABS.map(t => `<button data-i="${t[0]}">${t[1]}</button>`).join('')}</nav><div class="opts" id="opts"></div></div><div class="pair"><button class="mini" id="tL" aria-expanded="false"><b>見た目</b>髪・ひげ</button><button class="mini" id="tU"><b>もどす</b>1つ前</button><button class="main" id="ok">この顔で行く！</button></div>`;
  ref.classList.remove('x'); ref.innerHTML = `<img src="${PIC('ref_' + f)}" alt="${D.name}のお手本">お手本`; ref.hidden = views.hidden = false;
  const want = [...D.rules.filter(r => r.k !== key.k), ...(taste ? [{ k: FX.TASTES[taste].k, up: 1, min: FX.TASTES[taste].lo, w: 0 }] : [])];
  let grew = 0; sync = () => { // 注文に合ったものから印がつく。決め手の加減だけは自分の目でたしかめる
    const v = head.features(); lit = {}; const arrow = (r, hit) => { const g = GUIDE[r.k]; if (g && !hit) lit[g[0]] = { x: g[1] * r.up, y: g[2] * r.up, key: r.k === key.k }; };
    for (const r of want) { const hit = FX.hit(r, v, -1) >= 1, li = top.querySelector(`.rules li:not(.ng) [data-k="${r.k}"]`); if (li) li.parentNode.classList.toggle('ok', hit); arrow(r, hit); } const bad = FX.bad(f, v); D.ng.forEach((q, i) => { const on = bad.includes(q), el = $('ng' + i); if (el.hidden === on) { el.hidden = !on; grew = 1; } if (on) arrow({ k: q.k, up: q.above !== undefined ? -1 : 1 }, false); }); const kr = D.rules.find(r => r.k === key.k); arrow(kr, (v[kr.k] || 0) * kr.up > .16); if (grew) { grew = 0; layout('soft'); }
  };
  const P = $('panel'), O = $('opts'), open = on => { if (P.hidden === !on) return; P.hidden = !on; views.hidden = on; $('tL').classList.toggle('on', on); $('tL').setAttribute('aria-expanded', on); if (on) setTab(tab); layout('soft'); };
  setTab = id => {
    tab = id; $('tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.i === id)); const on0 = $('tabs').querySelector('.on'); $('tabs').scrollLeft = on0.offsetLeft - $('tabs').clientWidth / 2 + on0.offsetWidth / 2;
    if (id === 'way') { O.innerHTML = `<button data-w="0" class="${split ? '' : 'on'}">左右いっしょ</button><button data-w="1" class="${split ? 'on' : ''}">片側だけ</button><button data-w="2">素の顔にもどす</button>`; O.scrollLeft = 0; O.querySelectorAll('button').forEach(b => btn(b, () => { const w = +b.dataset.w; if (w === 2) { keep(); head.setPose({}, false); Sound.boing(.4); remember(); sync(); } else { split = !!w; setTab(id); } })); return; }
    const S = SWATCH[id], cur = head.cfg[id]; O.innerHTML = `${S ? `<span class="nm">${NAME(LOOK[id][cur])}</span>` : ''}${LOOK[id].map((v, i) => `<button data-i="${i}" class="${S ? 'sw ' : ''}${i === cur ? 'on' : ''}" ${S ? `style="--a:${S(v)[0]};--b:${S(v)[1]}" aria-label="${NAME(v)}"` : ''}>${S ? '' : NAME(v)}</button>`).join('')}`;
    const on = O.querySelector('.on'); O.scrollLeft = on ? on.offsetLeft - O.clientWidth / 2 + on.offsetWidth / 2 : 0;
    O.querySelectorAll('button').forEach(b => btn(b, () => { const i = +b.dataset.i; if (i === head.cfg[id]) return; endHint(); keep(); head.set({ [id]: i }); head.poke(.1); remember(); const x = O.scrollLeft; setTab(id); O.scrollLeft = x; sync(); }));
  };
  top.querySelectorAll('.rules button').forEach(b => btn(b, () => { const k = b.dataset.k; endHint(); if (k === 'mkStage' || k === 'beard') { turn(0); zoom(1); tab = k === 'beard' ? 'beard' : 'makeup'; open(false); open(true); return; } const side = k === 'nose' || k === 'chin'; turn(side ? VIEW[2][1] : 0); NEAR[k] ? zoom(1.75, ...EYE) : zoom(1); make.blink = { n: GUIDE[k] && GUIDE[k][0], t: 1.6 }; }));
  $('tabs').querySelectorAll('button').forEach(b => btn(b, () => setTab(b.dataset.i)));
  btn($('tL'), () => { endHint(); zoom(1); open(P.hidden); }); btn($('tU'), () => { endHint(); restore(undo.pop() || make.start); if (!P.hidden) setTab(tab); Sound.boing(.2); remember(); sync(); }); btn($('ok'), submit); sync(); layout(); if (first && !had) hint = { t: 0, show: 1, T: { ...head.T } };
}
const zeroT = () => Object.fromEntries(Object.keys(head.T).map(k => [k, 0]));
views.innerHTML = VIEW.map((v, i) => `<button data-i="${i}">${v[0]}</button>`).join(''); views.querySelectorAll('button').forEach(b => btn(b, () => { const a = VIEW[b.dataset.i][1]; endHint(); if (a === undefined) { goal3.z > 1.25 ? zoom(1) : (turn(abs(yawT) > .9 ? 0 : yawT), zoom(1.75, ...EYE)); return; } zoom(1); turn(a && abs(yawT - a) < .05 ? -a : a); })); // 同じ向きをもう一度押すと反対側
ref.addEventListener('click', () => ref.classList.toggle('x'));

const MARK = s => s >= .95 ? '◎' : s >= .6 ? '○' : s >= .25 ? '△' : '×';
function submit() {
  if (make.judged) return; endHint(); head.drop(); const { a, f, key, taste } = make, j = FX.judge(f, head.features(), key, taste); turn(0); zoom(1); aim(0); yaw = pitch = 0; head.group.rotation.set(0, 0, 0); head.group.position.x = 0; head.X = { ...head.T }; head.blink = 0; head.update(); head.group.updateMatrixWorld(); const pic = snap(); make.judged = j; lit = {}; sync = () => {}; remember(f); lastPose = save(); me = pic; album.push({ pic, f, s: j.score, t: G.t }); ref.hidden = views.hidden = true;
  top.innerHTML = `<div class="score"><b id="num">0</b><span id="rk" hidden>${j.rank}</span></div>`;
  bot.innerHTML = `<p class="say" id="cm">判定しています</p><ul class="res">${j.items.map(r => `<li class="${r.s >= .6 ? 'g' : ''}"><span>${r.part}${r.key || r.gap > 0 ? `<small>${[r.key && '決め手', r.s < .97 && (r.gap > 0 ? 'やりすぎ' : r.key && '足りない')].filter(Boolean).join('・')}</small>` : ''}</span><i>${MARK(r.s)}</i></li>`).join('')}${taste ? `<li class="${j.bonus ? 'g' : ''}"><span>好み・${FX.TASTES[taste].say}</span><i>+${j.bonus}</i></li>` : ''}${j.plus ? `<li class="g"><span>見た目</span><i>+${j.plus}</i></li>` : ''}${j.ng.map(n => `<li class="n w"><span>${n.say}</span><i>-8</i></li>`).join('')}</ul>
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

const RULES = `<ol><li>地図の土地を選び、行き先と使う顔を決める。ドラッグで移動、2本の指で拡大。</li><li>顔の点をつまんで引っぱり、注文どおりの国顔をつくる。まわりをなぞると360度まわり、2本の指か「目もと」で拡大できる。この間は時間が止まる。</li><li>合っている注文には印がつく。「決め手」だけは、ひかえめ・しっかり・思いきりの加減まで見られるので、目でたしかめる。</li><li>つくった顔はリセットされない。同じ国顔は、次も前の続きから始まる。髪型やひげは「見た目」でいつでも変えられる。</li><li>「この顔で行く！」で判定。1回の行動に3ヶ月（15秒）か半年（30秒）かかる。</li><li>敵は、各地に拠点を持つドヤ帝国ひとつ。傾国顔で弱らせ、亡国顔でとどめ。全拠点を落とすと600万。</li><li>味方には救国顔、攻められたら護国顔。放っておいた味方は帝国に寝返る。</li><li>となり合う3マスを建国しきると城が育つ。</li><li>10年（10分）後のお金が得点。</li></ol>`;
function zukan() {
  const was = paused; paused = true; box(`<h2>遊びかた</h2>${RULES}<h2>国顔ずかん</h2>${Object.entries(FX.F).map(([t, D]) => `<div class="zk" style="--c:${D.color}"><img src="${PIC('ref_' + t)}" alt="${D.name}のお手本"><div><h3>${D.name}</h3><p class="note">${D.sub}</p><ul>${D.rules.map(r => `<li>${r.say}<b>${r.w}点</b><small>${r.src}</small></li>`).join('')}${D.look.map(r => `<li>${r.say}<b>+2点</b><small>${r.src}</small></li>`).join('')}</ul></div></div>`).join('')}
    <p class="note">［診断］は国顔診断サイト、［票］は俳優アンケートに寄せられた理由、［解説］は解説記事、［推］は印象の言葉からこのゲームが補った解釈です。決め手は加減まで見るので、外すと点が半分ほどまで下がります。</p><p class="note">参考：<a href="https://fasme.asia/etc/kokugao-3/">fasme国顔診断</a>、<a href="https://news.allabout.co.jp/articles/o/126232/">All About ニュース</a>、<a href="https://note.com/dethos_2025/n/n1be70de92067">note 国顔7タイプ診断</a>、<a href="https://mo-la.jp/trend/140452/">Mola</a></p><p class="note">登場する顔はすべて架空です。顔の土台にMakeHumanのCC0データ、3D表示にthree.jsを使っています。</p><button class="main" id="cl">とじる</button>`); btn($('cl'), was && G ? pause : closeBox);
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
const pack = () => G && !G.over && state !== 'title' ? { ...G, act: null, ev: [], me } : null;
function saveGame() { const s = pack(); if (s) try { localStorage.setItem('kao3-save', JSON.stringify(s)); } catch (e) {} } function clearSave() { try { localStorage.removeItem('kao3-save'); } catch (e) {} }
function loadSave() { try { const s = JSON.parse(localStorage.getItem('kao3-save')); return s && s.tiles && s.tiles.length === L.COLS * L.ROWS && s.t > 0 && s.t < L.END ? s : null; } catch (e) { return null; } }

// ───── 演出(金箔・光の粒・指のしるし) ─────
let bits = [], rings = [];
function foil(n) { if (calm) n = min(n, 8); const C = ['#c9a55a', '#e6cf95', '#a9813a', '#f3e6c2']; if (bits.length > 160) return; for (let i = 0; i < n; i++) bits.push({ x: Math.random() * W, y: -20 - Math.random() * H * .5, v: 70 + Math.random() * 90, p: Math.random() * 6, s: 3 + Math.random() * 6, c: pick(C), l: 7 }); }
function sparks(x, y, n) { Sound.coin(); for (let i = 0; i < n; i++) coins.push({ x: x + (Math.random() - .5) * 90, y: y + (Math.random() - .5) * 60, t: -i * .04 }); }
function finger(x, y, on) { fg.beginPath(); fg.arc(x, y, on ? 19 : 25, 0, 7); fg.fillStyle = on ? '#ffffffb8' : '#ffffff66'; fg.fill(); fg.lineWidth = 1.5; fg.strokeStyle = '#1b191699'; fg.stroke(); }
function thread(x0, y0, x1, y1, o) { // つまんだ点から指まで、ゴムのように伸びる糸と、いま動いているところの名前
  const l = hypot(x1 - x0, y1 - y0), w = clamp(7 - l / 34, 2, 7), nx = -(y1 - y0) / (l || 1), ny = (x1 - x0) / (l || 1); fg.beginPath(); fg.moveTo(x0 + nx * w, y0 + ny * w); fg.quadraticCurveTo((x0 + x1) / 2 + nx * w * .25, (y0 + y1) / 2 + ny * w * .25, x1 + nx * w, y1 + ny * w); fg.lineTo(x1 - nx * w, y1 - ny * w); fg.quadraticCurveTo((x0 + x1) / 2 - nx * w * .25, (y0 + y1) / 2 - ny * w * .25, x0 - nx * w, y0 - ny * w); fg.closePath(); fg.fillStyle = '#ffffffb0'; fg.fill();
  fg.beginPath(); fg.arc(x0, y0, 6.5, 0, 7); fg.fillStyle = '#fff'; fg.fill(); finger(x1, y1, 1); const P = SL[o.id]; if (!P) return; const s = `${P.jp}　${o.l > .985 ? 'いっぱい' : o.v < -.05 ? P.lo : o.v > .05 ? P.hi : 'ふつう'}`;
  fg.font = '700 15px "Zen Kaku Gothic New",sans-serif'; fg.textAlign = 'center'; const q = fg.measureText(s).width / 2 + 12, x = clamp(x1, q + 8, W - q - 8), y = max(free[0] + 16, min(y0, y1) - 62); fg.fillStyle = '#16191bd9'; fg.beginPath(); fg.roundRect ? fg.roundRect(x - q, y - 15, q * 2, 30, 4) : fg.rect(x - q, y - 15, q * 2, 30); fg.fill(); fg.fillStyle = '#fbf9f5'; fg.fillText(s, x, y + 5.5);
}
function dots(dt) { // つまめる点。注文にまだ届いていない点は色つき、決め手には引く向きの矢印
  const col = FX.F[make ? make.f : 'found'].color, B = make && make.blink; if (B && (B.t -= dt) < 0) make.blink = null;
  HANDLES.forEach((h, i) => {
    if (!head.active(i)) return; const p = scr(i), L = lit[h.n]; if (!seen(i, p)) return; const up = LIFT[h.n]; if (up) { fg.beginPath(); fg.moveTo(p[0], p[1]); fg.lineTo(p[0], p[1] - up * .8); fg.strokeStyle = '#ffffff9c'; fg.lineWidth = 1.3; fg.stroke(); }
    fg.beginPath(); fg.arc(p[0], p[1], L ? 6 : 3.6, 0, 7); fg.shadowColor = '#0007'; fg.shadowBlur = 5; fg.fillStyle = L ? col : `rgba(255,255,255,${.72 + .12 * sin(time * 2.2 + i)})`; fg.fill(); fg.shadowBlur = 0; if (L) { fg.strokeStyle = '#fff'; fg.lineWidth = 2; fg.stroke(); }
    if (L && L.key) { const dx = L.x * (h.sd || 1) * cos(yaw), dy = L.y, t = (time * .9) % 1; for (let q = 0; q < 2; q++) { const d = 15 + q * 8 + t * 5, x = p[0] + dx * d, y = p[1] + dy * d; fg.beginPath(); fg.moveTo(x - dx * 5 - dy * 6, y - dy * 5 - dx * 6); fg.lineTo(x, y); fg.lineTo(x - dx * 5 + dy * 6, y - dy * 5 + dx * 6); fg.lineWidth = 5; fg.strokeStyle = '#ffffffd0'; fg.lineJoin = fg.lineCap = 'round'; fg.stroke(); fg.lineWidth = 2.6; fg.strokeStyle = col; fg.stroke(); } }
    if (B && B.n === h.n) { const q = 1 - (B.t % .8) / .8; fg.beginPath(); fg.arc(p[0], p[1], 8 + q * 22, 0, 7); fg.strokeStyle = `rgba(255,255,255,${1 - q})`; fg.lineWidth = 3; fg.stroke(); }
  });
}
function drawFx(dt) {
  fg.clearRect(0, 0, W, H);
  if (!stage.hidden && canPull()) { if (grab) { const p = scr(grab.i); thread(p[0], p[1], grab.fx, grab.fy, grab.o); } else dots(dt); }
  for (const r of rings) { r.r += dt * 260; r.a -= dt * 2; fg.strokeStyle = `rgba(255,255,255,${max(0, r.a)})`; fg.lineWidth = 2.5; fg.beginPath(); fg.arc(r.x, r.y, r.r, 0, 7); fg.stroke(); } rings = rings.filter(r => r.a > 0);
  for (const b of bits) { b.y += b.v * dt; b.p += dt * 2.6; b.l -= dt; b.x += sin(b.p) * 26 * dt; fg.save(); fg.translate(b.x, b.y); fg.rotate(b.p * .6); fg.scale(1, .25 + .75 * abs(sin(b.p * 1.3))); fg.globalAlpha = min(1, b.l); fg.fillStyle = b.c; fg.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * .8); fg.restore(); } bits = bits.filter(b => b.l > 0 && b.y < H + 20);
  for (const c of coins) { c.t += dt * 1.3; if (c.t < 0) continue; const k = c.t * c.t, x = c.x + (50 - c.x) * k, y = c.y + (34 - c.y) * k - sin(c.t * PI) * 40; fg.beginPath(); fg.arc(x, y, 4.5, 0, 7); fg.fillStyle = '#e6c070'; fg.shadowColor = '#e6c070'; fg.shadowBlur = 10; fg.fill(); fg.shadowBlur = 0; } coins = coins.filter(c => c.t < 1);
}
function demo(dt) { // 触られるまで手本を見せる: 眉を引き上げる → 横を向かせる → 鼻を高くする(タイトルではほほ)
  if (!hint || rot || grab || pinch) return; const t = hint.t += dt, k = (a, b) => { const q = clamp((t - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); }, C = hint.show ? 9.6 : 4.2;
  const act = (id, h, ux, uy, a, sg = 1) => { // a 秒めから、つまんで、引いて、はなす
    if (t < a - .5 || t > a + 2) return; const p = scr(IX[h]), v = k(a, a + .9) * (t < a + 1.6 ? 1 : 0), i0 = hint.T[id + 'R'] ?? hint.T[id], v1 = clamp(i0 + sg * .9 * v, SL[id].min, 1); head.slide(id, v1, ''); if (!hint.p) hint.p = p; if (t > a && t < a + 1.6) thread(p[0], p[1], hint.p[0] + ux * v * REACH() * .9, hint.p[1] + uy * v * REACH() * .9, { id, v: v1, l: abs(v1) }); else finger(p[0], p[1], 0);
    if (t > a + 1.6) { if (hint.b !== a) { hint.b = a; Sound.boing(.4); } hint.p = null; }
  };
  if (!hint.show) act('cheek', 'cheekR', 1, 0, 1.2); else { act('browY', 'browR', 0, -1, 1.2); if (t > 3.5 && t < 4.9) { finger(W * lerp(.86, .36, k(3.7, 4.7)), lerp(free[0], free[1], .8), t > 3.7 && t < 4.7); yawT = -1.45 * k(3.7, 4.7); } act('noseH', 'nose', -1, 0, 5.6); if (t > 7.9) turn(0); }
  sync(); if (t > C) { hint.t = 0; hint.b = 0; hint.p = null; head.T = { ...hint.T }; }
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
    const idle = grab || rot || pinch ? 0 : state === 'make' ? .012 : .07; yaw += (yawT + sin(time * .7) * idle - yaw) * min(1, dt * 9); pitch += (pitchT + sin(time * .9) * idle * .3 - pitch) * min(1, dt * 9); head.group.rotation.set(pitch, yaw, 0); head.group.position.x = -.6 * sin(yaw); aim(dt); const c = view.c; head.gaze = state === 'scene' ? [0, 0] : [clamp((ptr[0] - W / 2) / W * 1.3, -.6, .6), clamp(-(ptr[1] - c) / H * 1.2, -.4, .4)];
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
    await loadAssets('assets/', v => $('lbar').style.width = v * 92 + '%'); await new Promise(r => setTimeout(r, 30)); init3D(); head = new Head(KING, photo.res); scene.add(head.group); recall();
  } catch (e) { $('load').innerHTML = '<p>王様が出てこられません。<br>3D表示に対応したブラウザで開き直してください。</p>'; console.error(e); return; }
  if (d && d.G && d.G.tiles) { try { localStorage.setItem('kao3-save', JSON.stringify(d.G)); } catch (e) {} } title(); requestAnimationFrame(frame); $('lbar').style.width = '100%'; setTimeout(() => { $('load').classList.add('bye'); setTimeout(() => $('load').remove(), 600); }, 250); (document.fonts && document.fonts.ready || Promise.resolve()).then(layout);
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ G: pack() }));
window.__kao = { get G() { return G; }, get head() { return head; }, get state() { return state; }, get paused() { return paused; }, get map() { return map; }, get R() { return R; }, get make() { return make; }, get view() { return view; }, get grab() { return grab; }, get touch() { return { pinch, rot, grab, n: fingers.size, yawT }; }, advance, openSheet, scr };
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
