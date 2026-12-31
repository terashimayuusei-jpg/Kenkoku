// 画面と進行。ルールは logic.js、判定基準は faces.js、顔は head.js。
(() => {
  const L = Logic, FX = Faces, $ = id => document.getElementById(id), { max, min, abs, sin, cos, PI, hypot } = Math;
  const app = $('app'), stage = $('stage'), gl = $('gl'), fx = $('fx'), fg = fx.getContext('2d'), top = $('top'), bot = $('bot'), hud = $('hud'), sheet = $('sheet'), modal = $('modal'), news = $('news');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, pick = L.pick;
  const FACE_OF = { grow: 'found' }, months = d => d === 30 ? '半年' : `${d / 5}ヶ月`;
  const yen = v => Math.round(v).toLocaleString('ja-JP');
  let G = null, state = 'title', paused = false, time = 0, sel = -1, make = null, album = [], lastPose = null, best = 0, tut = {}, newsT = 0, lastYear = 0;
  try { best = +localStorage.getItem('kao-best') || 0; } catch (e) {}

  // ───── 3D ─────
  let R, scene, cam, head, upp = .01, W = 1, H = 1, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, free = [100, 500];
  function init3D() {
    R = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true }); scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc9a48c, .72)); const d = new THREE.DirectionalLight(0xffffff, .55); d.position.set(2.5, 3.5, 5); scene.add(d);
    cam = new THREE.PerspectiveCamera(30, 1, .5, 40); cam.position.set(0, 0, 8);
  }
  
  function layout() {
    W = app.clientWidth; H = app.clientHeight; const dpr = min(2, devicePixelRatio || 1); fx.width = W * dpr; fx.height = H * dpr; fg.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!stage.hidden) {
      const a = top.offsetTop + top.offsetHeight, b = bot.offsetTop; free = b - a > 120 ? [a, b] : [H * .3, H * .7]; const mk = state === 'make' && !(make && make.judged); upp = max((mk ? 2.95 : 3.5) / (free[1] - free[0]), 2.75 / W);
      R.setPixelRatio(dpr); R.setSize(W, H, false); cam.fov = 2 * Math.atan(H * upp / 2 / 8) * 180 / PI; cam.aspect = W / H; cam.setViewOffset(W, H, 0, H / 2 - (free[0] + free[1]) / 2, W, H); cam.position.y = mk ? .08 : -.05; cam.updateProjectionMatrix();
      stage.querySelector('.rays').style.top = (free[0] + free[1]) / 2 + 'px'; const ref = stage.querySelector('.ref'); if (ref) ref.style.top = free[0] + 8 + 'px';
    }
    MapView.pad.b = 26; MapView.resize();
  }
  // 肖像を撮る(各国の王と、お手本)
  const NPC = [
    [{ skin: '#d98a58', hair: 2, color: 1, beard: 0, crown: '#ff7a5c', iris: '#7a3b12' }, { jaw: [.42, 0], chin: [0, -.25], browOut: [0, .18], browIn: [-.05, -.08], eyeUp: [0, -.06] }],
    [{ skin: '#b7d58c', hair: 1, color: 4, beard: 0, crown: '#c79bff', iris: '#8a2fd0' }, { nose: [0, -.42], corner: [.12, .16], eyeUp: [0, -.1], cheek: [-.18, 0], stache: [.2, .2] }],
    [{ skin: '#ffd2a6', hair: 3, color: 2, beard: 2, crown: '#6f8bff', iris: '#1b6b3a' }, { browOut: [.05, .2], browIn: [0, .1], corner: [.12, .15], nose: [0, .3], eyeLow: [0, .08], jaw: [.12, 0] }],
    [{ skin: '#cde0f2', hair: 1, color: 5, beard: 2, crown: '#7fe0f0', iris: '#3a6fb0' }, { browOut: [0, -.18], browIn: [0, .14], corner: [0, -.16], eyeOut: [0, -.12], chin: [0, -.15] }],
    [{ skin: '#ffe8dc', hair: 4, color: 7, beard: 2, crown: '#ffb0cc', iris: '#c0476f' }, { cheek: [.44, .05], jaw: [.3, 0], eyeUp: [0, -.03], corner: [-.05, .08], eyeLow: [0, .04] }],
    [{ skin: '#a96c42', hair: 0, color: 3, beard: 1, crown: '#ffc06a', iris: '#5a3a1a' }, { eyeUp: [0, -.3], eyeLow: [0, .1], ear: [.4, .1], corner: [.05, .08], lipLow: [0, -.1] }],
  ];
  const LOSE = { eyeUp: [0, .2], eyeLow: [0, -.08], browOut: [0, -.12], browIn: [0, .26], lipLow: [0, -.32], lipUp: [0, .05] };
  const faces = [], loseSrc = [], refs = {}; const me = new Image();
  function portraits() {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(220, 220, false); const c = new THREE.PerspectiveCamera(26, 1, .5, 40), h = new HeadKit.Head(); c.position.set(0, .06, 7);
    scene.add(h.group); const shot = (cfg, pose, ry = 0) => { h.set(cfg); h.setPose(pose, true); h.group.rotation.y = ry; r.render(scene, c); return r.domElement.toDataURL('image/png'); };
    NPC.forEach(([cfg, pose], k) => { faces[k] = new Image(); faces[k].src = shot(cfg, pose, .12); loseSrc[k] = shot(cfg, { ...pose, ...LOSE }, 0); });
    for (const t in HeadKit.IDEAL) refs[t] = shot({ skin: '#ffc9a0', crown: '#ffc928', iris: '#2f7fe0', ...HeadKit.IDEAL[t].cfg }, HeadKit.IDEAL[t].pose);
    me.src = shot({ hair: 0, color: 0, beard: 0 }, { corner: [.05, .1] });
    scene.remove(h.group); h.meshes.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); r.dispose(); r.forceContextLoss && r.forceContextLoss();
  }
  function snap(q = .82) { // いまの顔を切り抜く
    R.render(scene, cam); const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'), s = min(free[1] - free[0], W) * 1.02, k = gl.width / W, cy = (free[0] + free[1]) / 2;
    x.fillStyle = getComputedStyle(stage).getPropertyValue('--c'); x.fillRect(0, 0, 200, 200); x.drawImage(gl, (W / 2 - s / 2) * k, (cy - s / 2) * k, s * k, s * k, 0, 0, 200, 200); return c.toDataURL('image/jpeg', q);
  }

  // ───── 顔をひっぱる ─────
  let grab = null, rot = null, sym = true, undo = [], hint = null, ptr = [0, 0], lastGrab = 0; const tmp = window.THREE ? new THREE.Vector3() : null;
  function scr(i) { const p = head.handlePos(i); tmp.set(...p).applyMatrix4(head.group.matrixWorld).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H]; }
  const canPull = () => (state === 'title' || state === 'make') && !(make && make.judged);
  gl.addEventListener('pointerdown', e => {
    Sound.start(); ptr = [e.clientX, e.clientY]; if (state === 'scene') { mash(e); return; } if (!canPull()) return; hint = null; head.drag = -1; gl.setPointerCapture(e.pointerId);
    let b = -1, bd = min(64, .42 / upp); HeadKit.HANDLES.forEach((h, i) => { if (!head.active(i)) return; const p = scr(i), d = hypot(p[0] - e.clientX, p[1] - e.clientY); if (d < bd) { bd = d; b = i; } });
    if (b >= 0) { undo.push(save()); if (undo.length > 40) undo.shift(); grab = { i: b, x: e.clientX, y: e.clientY, t: head.T[b].slice(), l: 0 }; head.drag = b; Sound.tap(); } else rot = { x: e.clientX, y: e.clientY, a: yawT, b: pitchT };
  });
  addEventListener('pointermove', e => {
    ptr = [e.clientX, e.clientY];
    if (grab) { const k = upp * .93, dx = (e.clientX - grab.x) * k / max(.7, cos(yaw)), dy = -(e.clientY - grab.y) * k; grab.l = head.pull(grab.i, grab.t[0] + dx, grab.t[1] + dy, sym); Sound.stretch(grab.l); }
    else if (rot) { yawT = max(-.75, min(.75, rot.a + (e.clientX - rot.x) * .006)); pitchT = max(-.3, min(.3, rot.b + (e.clientY - rot.y) * .004)); }
  });
  const drop = () => { if (grab) { Sound.boing(grab.l); if (head.V[grab.i]) { const T = head.T[grab.i]; head.V[grab.i][1] += T[1] * 6; head.V[grab.i][0] += T[0] * 6; } head.drag = -1; grab = null; lastGrab = time; } if (rot) { rot = null; yawT = 0; pitchT = 0; } };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  const save = () => ({ T: head.T.map(t => t.slice()), c: { hair: head.cfg.hair, color: head.cfg.color, beard: head.cfg.beard } });
  function restore(s) { head.T = s.T.map(t => t.slice()); const c = head.cfg; if (c.hair !== s.c.hair || c.color !== s.c.color || c.beard !== s.c.beard) head.set(s.c); }

  // ───── 画面の切り替え ─────
  function theme(t) { const f = FX.F[t]; stage.style.setProperty('--c', f.color); stage.style.setProperty('--d', f.dark); }
  function show(s) { state = s; stage.hidden = s === 'map' || s === 'end'; stage.className = s; hud.hidden = s === 'title'; hud.classList.toggle('stop', s === 'make'); if (s !== 'map') { sheet.hidden = true; sel = -1; } if (s !== 'title') hint = null; news.classList.remove('on'); yawT = pitchT = 0; grab = rot = null; head.drag = -1; Sound.bgm(s === 'make' ? 'make' : s === 'title' || s === 'end' ? null : 'map'); }
  function say(s, d = 3.6) { news.textContent = s; news.classList.add('on'); newsT = d; }
  const btn = (el, f) => el.addEventListener('click', e => { Sound.start(); Sound.tap(); f(e); });

  function title() {
    G = null; make = null; show('title'); theme('found'); head.setPose({}, false);
    const sv = loadSave(); top.innerHTML = `<h1 class="pop">建国顔<br><span>で建国</span></h1><p class="sub">顔をひっぱって国を動かせ！${best ? `<br>最高記録 ${yen(best)}万` : ''}</p>`;
    bot.innerHTML = `<button class="big" id="go">建国をはじめる</button>${sv ? '<button class="big w" id="cont">つづきから</button>' : ''}<button class="big w" id="zu">国顔ずかん・あそびかた</button>`;
    btn($('go'), () => { clearSave(); head.set({ hair: 0, color: 0, beard: 0 }); G = L.newGame(); album = []; tut = {}; lastYear = 0; make = null; openMake({ kind: 'start', face: 'found' }); }); if (sv) btn($('cont'), () => { G = sv; G.act = null; G.ev = []; album = []; lastYear = Math.floor(G.t / 60); toMap(); say('おかえりなさい、王様'); }); btn($('zu'), zukan);
    layout(); hint = { t: 0 };
  }

  const MOOD = [['むくみ顔で起きた', { cheek: [.16, 0], eyeUp: [0, -.12] }], ['寝ぐせがひどい', { hairSR: [.35, .4], fringe: [.15, .3] }], ['虫歯で右ほほが腫れた', { cheekR: [.32, .02], cornerR: [.02, -.1] }], ['寝ちがえて眉がズレた', { browOutL: [0, -.2], browInR: [0, .15] }], ['くしゃみが出そう', { nose: [0, .22], eyeUp: [0, -.12], lipUp: [0, .1] }], ['アゴが外れかけている', { lipLow: [0, -.22], chin: [.04, -.24] }], ['変顔のまま寝てしまった', { cornerR: [.2, .2], eyeUpL: [0, -.2], browOutR: [0, .2] }], ['蚊にさされた', { nose: [.12, -.18], earL: [.15, .15] }]];
  function openMake(a) {
    const f = a.face, D = FX.F[f], n = a.nation >= 0 ? G.nations[a.nation] : null, taste = n ? n.taste : null, key = FX.pickKey(f); make = { a, f, key, taste, judged: null }; show('make'); theme(f); undo = [];
    const mood = a.kind === 'start' ? null : pick(MOOD); head.setPose(mood ? mood[1] : {}, false); make.start = save();
    const who = a.kind === 'start' ? 'この顔で国をひらく' : n ? `相手は${n.name}` : { found: '新しい土地へ', grow: '町を大きくする' }[a.kind];
    top.innerHTML = `<h2 class="pop">${D.name}をつくれ！</h2><ul class="rules">${D.rules.map(r => `<li class="${r.k === key ? 'k' : ''}">${r.k === key ? '<em>決め手</em>' : ''}<span>${r.say}</span></li>`).join('')}${taste ? `<li class="t"><em>好み</em><span>${FX.TASTES[taste].order}</span></li>` : ''}</ul><p class="sub">${mood ? `${who}。今日の王様は、${mood[0]}` : who}</p>`;
    bot.innerHTML = `<div class="tools"><button id="tH"></button><button id="tC"></button><button id="tB"></button><button id="tS"></button><button id="tU"><b>もどす</b>1つ前</button></div><button class="big" id="ok">この顔で行く！</button>`;
    let ref = stage.querySelector('.ref'); if (!ref) { ref = document.createElement('button'); ref.className = 'ref'; stage.append(ref); ref.addEventListener('click', () => ref.classList.toggle('x')); } ref.classList.remove('x'); ref.innerHTML = `<img src="${refs[f]}" alt="${D.name}のお手本">お手本`; ref.hidden = false;
    const tools = () => { const c = head.cfg; $('tH').innerHTML = `<b>髪型</b>${HeadKit.HAIRS[c.hair]}`; $('tC').innerHTML = `<b>髪色</b>${HeadKit.COLORS[c.color][0]}`; $('tB').innerHTML = `<b>ヒゲ</b>${HeadKit.BEARDS[c.beard]}`; $('tS').innerHTML = `<b>左右</b>${sym ? '一緒' : '別々'}`; $('tS').className = sym ? '' : 'off'; }; tools();
    const cyc = (id, k, N) => btn($(id), () => { undo.push(save()); head.set({ [k]: (head.cfg[k] + 1) % N }); head.poke(.25); tools(); }); cyc('tH', 'hair', HeadKit.HAIRS.length); cyc('tC', 'color', HeadKit.COLORS.length); cyc('tB', 'beard', HeadKit.BEARDS.length);
    btn($('tS'), () => { sym = !sym; tools(); }); btn($('tU'), () => { restore(undo.pop() || make.start); tools(); Sound.boing(.2); }); btn($('ok'), submit); layout(); if (a.kind === 'start') hint = { t: 0 };
  }

  const MARK = s => s >= .95 ? ['◎', '#0fae55'] : s >= .6 ? ['○', '#2f8df5'] : s >= .25 ? ['△', '#f09a00'] : ['×', '#e23b3b'];
  function submit() {
    if (make.judged) return; const { a, f, key, taste } = make, D = FX.F[f], j = make.judged = FX.judge(f, head.features(), key, taste); hint = null; lastPose = save();
    const pic = snap(); me.src = pic; album.push({ pic, f, s: j.score, t: G.t }); stage.querySelector('.ref').hidden = true;
    top.innerHTML = `<div class="score"><b id="num">0</b><span id="rk" hidden>${j.rank}</span></div>`;
    const row = r => { const m = MARK(r.s); return `<li><span class="mk" style="background:${m[1]}">${m[0]}</span><span>${r.part}${r.over ? '（やりすぎ）' : ''}${r.key ? '★' : ''}</span></li>`; };
    bot.innerHTML = `<div class="card"><p class="say" id="cm">判定中…</p><ul class="res">${j.items.map(row).join('')}${taste ? `<li><span class="mk" style="background:${j.bonus ? '#0fae55' : '#8fa2ba'}">+${j.bonus}</span><span>好み：${FX.TASTES[taste].say}</span></li>` : ''}${j.ng.map(n => `<li><span class="mk" style="background:#e23b3b">-8</span><span>${n.say}</span></li>`).join('')}</ul>
      <div class="kao">${Object.keys(FX.F).map(t => `<div><span>${FX.F[t].name}</span><i style="--k:${FX.F[t].color};--w:0%" data-w="${j.all[t]}"></i><span>${j.all[t]}</span></div>`).join('')}</div></div><button class="big" id="next">${a.kind === 'start' ? '建国！' : '出発！'}</button>`;
    layout(); const li = [...bot.querySelectorAll('.res li')], go = $('next'); let done = false; btn(go, () => { if (!done) { fin(); return; } leave(a, j); });
    li.forEach((el, i) => setTimeout(() => { if (done || !el.isConnected) return; el.classList.add('on'); head.poke(.12); const it = j.items[i]; Sound.tick(it ? it.s > .6 : true); }, 200 + i * 170));
    bot.querySelectorAll('.kao i').forEach(i => requestAnimationFrame(() => i.style.setProperty('--w', i.dataset.w + '%')));
    const t0 = performance.now(), D2 = 300 + li.length * 170; (function up() { const n = $('num'); if (!n || done) return; const k = min(1, (performance.now() - t0) / D2); n.textContent = Math.round(j.score * k); k < 1 ? requestAnimationFrame(up) : fin(); })();
    function fin() { if (done) return; done = true; li.forEach(e => e.classList.add('on')); $('num').textContent = j.score; const r = $('rk'); r.hidden = false; r.classList.add('pop'); $('cm').textContent = j.say; if (j.score >= 72) { Sound.win(); confetti(j.score >= 90 ? 90 : 40); } else if (j.score < 48) Sound.lose(); else Sound.coin(); head.poke(j.score / 90); }
  }
  function leave(a, j) {
    if (a.kind === 'start') { G.money = 80 + j.score; if (j.score >= 72) { const near = L.neighbors(L.HOME).filter(i => G.tiles[i].own < 0).slice(0, j.score >= 90 ? 2 : 1); near.forEach(i => { Object.assign(G.tiles[i], { own: 0, prog: 100, lv: 1 }); MapView.jump[i] = 1; }); L.refreshCastle(G); } toMap(); say(`${j.rank}で建国！ 光っている＋のマスをタップ`, 6); return; }
    a.rank = j.rank; beginAct(a, j.score);
  }

  // ───── 地図 ─────
  function toMap() { make = null; show('map'); layout(); saveGame(); }
  const PK = [['mil', '武力', '#ff5a4f'], ['mood', '民心', '#2f8df5'], ['rich', '富', '#ffb400'], ['bond', '絆', '#ff4f9a']];
  function need(a) { const n = G.nations[a.nation]; if (a.kind === 'ruin') return Math.ceil((n.p.mil * .6 + n.p.mood * .4 + 2 - G.castle * .3 - .9) * 10); if (a.kind === 'guard') return Math.ceil((n.p.mil * .7 + 1.5 - G.castle * .2 - .9) * 10); }
  function goal(v) { return v > 100 ? 'いまは無理。先に傾国顔' : `めやす ${max(0, v)}点以上`; }
  function openSheet(i) {
    sel = i; const t = G.tiles[i], n = t.own > 0 ? G.nations[t.own - 1] : null, A = L.actionsFor(G, i); let h = '';
    if (n) h = `<header style="--n:${n.color}"><img src="${faces[t.own - 1].src}" alt=""><div><h3>${n.name}<span class="tag ${n.foe ? '' : 'f'}">${n.foe ? '敵' : '味方'}</span></h3><p>${n.king}。${FX.TASTES[n.taste].say}が好き${n.crisis ? '<br>SOS発信中！' : ''}</p></div></header><div class="st">${PK.map(([k, l, c]) => `<div><span>${l}<b>${n.p[k]}</b></span><i style="--k:${c};--w:${n.p[k] * 10}%"></i></div>`).join('')}</div>`;
    else if (i === L.HOME) h = `<header><img src="${me.src}" alt=""><div><h3>王の城 レベル${G.castle}</h3><p>となり合う3マスを建国すると城が育ち、税収と守りが上がる</p></div></header>`;
    else h = `<header><div><h3>${t.own === 0 ? ['', '村', '町', '都'][t.lv] : '未開の'}${t.own === 0 ? `（${L.TERRAIN[t.ter].name}）` : L.TERRAIN[t.ter].name}</h3><p>${t.own === 0 ? `年 +${L.tileIncome(G, i)}万` : A.length ? `建国すると年 +${L.TERRAIN[t.ter].inc}万${t.prog ? `。いま${t.prog}%` : ''}` : 'まだ遠い。領土のとなりから建国できる'}</p></div></header>`;
    h += A.length ? `<div class="acts">${A.map((a, k) => { const f = a.face && FX.F[a.face]; return `<button class="big ${f ? 'c' : 'w'}" data-k="${k}" ${a.ok ? '' : 'disabled'} style="${f ? `--c:${f.color};--d:${f.dark}` : ''}">${f ? f.name : '移動'}${a.kind === 'grow' ? 'で発展' : a.kind === 'ruin' && !n.foe ? 'で裏切る' : ''}<small>${a.ok ? `${months(a.dur)}・-${a.cost}万` : a.why}</small><small>${a.kind === 'ruin' ? goal(need(a)) : a.note}</small></button>`; }).join('')}</div>` : '';
    sheet.innerHTML = h; sheet.hidden = false; MapView.lift(MapView.base(i) + MapView.S * 1.7 - (H - sheet.offsetHeight)); sheet.querySelectorAll('[data-k]').forEach(b => btn(b, () => { const a = A[b.dataset.k]; if (a.face) openMake(a); else beginAct(a, 60); }));
  }
  MapView.cv.addEventListener('pointerdown', e => { Sound.start(); if (state !== 'map' || !G || G.act || paused) return; const i = MapView.pick(e.clientX, e.clientY); if (i < 0 || i === sel) { sel = -1; sheet.hidden = true; return; } Sound.tap(); openSheet(i); });

  // ───── 行動の進行(3ヶ月 = 15秒) ─────
  const ROAD = ['王、ヒゲに小鳥が巣をつくる', '王、顔が重くて馬車が傾く', '沿道の子ども、王を見て泣きやむ', '王の顔をひと目見ようと渋滞が発生', '王、向かい風でほほが波うつ', '道中のヤギに二度見される', '王、顔パスで関所を通過', '従者、王の眉でぞうきんをしぼる', '王の寝顔で山賊が改心', '王、アゴで干し肉を切る', 'お供の犬が王の鼻で遊んでいる', '王の影の形がおかしいと話題に'];
  const YEAR = ['王、顔の筋肉痛で公務を休む', '国民的行事「顔はめ祭り」開催', '王の顔のせんべいが大ヒット', '新しい法律「まばたき税」は却下', '全国の鏡が値上がり', '王の顔を彫った山が観光地に', '国民の7割が変顔で通勤', '王、写真写りについて会見', '隣国の新聞「あの顔はまだ伸びる」'];
  const SC = {
    found: ['住民「あの顔は…国ができる顔だ！」', '顔をたたいて杭を打て！'], grow: ['大工「王の顔を見てたら家を建てたくなった」', '顔をたたいて町を広げろ！'],
    lure: ['{k}「な、なんだ…この胸のざわめきは…」', '顔をゆらして魅了しろ！'], ruin: ['{k}「その顔、なにがあったの…？ つらい…」', '顔をゆらして悲しみを広げろ！'],
    save: ['{k}「もうダメだ…うわっ、まぶしい！」', '顔をゆらして希望を届けろ！'], guard: ['{n}の兵「門の上に…巨大な顔が！」', '顔をたたいて敵をはじけ！'] };
  const BACK = { found: ['住民「顔が村になった！」', '住民「柱しか建たない顔だった」'], grow: ['住民「町長も変顔になりました」', '住民「見なかったことにしよう」'], lure: ['{k}「もう、なにもかも貢ぎます…」', '{k}「ちょっと好みじゃないかな」'], ruin: ['{k}「うわぁぁん！ 国なんてもういらない！」', '{k}「ぐすん…でも国は渡さん！」'], save: ['{k}「生きる！ その顔で100年いける！」', '{k}「うん…気持ちだけもらっとくね…」'], guard: ['{n}の兵「無理無理無理！ 帰ろう！」', '{n}の兵「よく見たらただのおじさんだ！」'] };
  let ph = '', res = null, taps = 0, coins = [];
  function beginAct(a, score) { L.begin(G, a, score); ph = ''; res = null; taps = 0; make = null; show('map'); layout(); say(a.kind === 'guard' ? `${G.nations[a.nation].name}の軍が近づいてくる！` : pick(ROAD), 4); }
  function phase(a) {
    const k = a.el / a.dur, mv = a.kind === 'move', p = k >= 1 ? 'end' : k >= .7 ? 'result' : mv ? 'march' : k >= .45 ? 'push' : k >= .3 ? 'intro' : 'march';
    if (p === ph) { if (p === 'march' && a.dur > 15 && !news.classList.contains('on')) say(pick(ROAD), 4); return; } ph = p; const n = a.nation >= 0 ? G.nations[a.nation] : null, fill = s => s.replace('{k}', n ? n.king : '').replace('{n}', n ? n.name : '');
    if (p === 'intro' || (p === 'push' && state !== 'scene')) { show('scene'); theme(a.face); restore(lastPose || save()); const r = stage.querySelector('.ref'); if (r) r.hidden = true; }
    if (p === 'intro') { top.innerHTML = n ? `<div class="foe pop" style="--n:${n.color}"><img id="fi" src="${faces[a.nation].src}" alt=""><div class="bub">${fill(SC[a.kind][0])}</div></div>` : `<div class="bub pop">${SC[a.kind][0]}</div>`; bot.innerHTML = `<h2>${a.score}点の${FX.F[a.face].name}</h2>`; layout(); head.poke(1); Sound.hit(1); }
    if (p === 'push') { bot.innerHTML = `<h2 class="pop">連打！</h2><p class="sub">${SC[a.kind][1]}</p><div class="gauge"><i id="gg"></i></div>`; layout(); }
    if (p === 'result') {
      a.push = min(1, taps / 14); const before = G.castle; res = L.resolve(G); res.win && !mv ? Sound.win() : mv ? Sound.coin() : Sound.lose();
      if (mv) { say(`${res.title} ${res.lines[0]}${res.money ? ` +${res.money}万` : ''}`, 4.2); if (res.money) coinBurst(...MapView.pos(a.tile), 14); }
      else {
        const fi = $('fi'), bb = top.querySelector('.bub'); if (bb) bb.textContent = fill(BACK[a.kind][res.win ? 0 : 1]); if (fi && res.win) { fi.src = loseSrc[a.nation]; fi.classList.add('pop'); }
        bot.innerHTML = `<div class="card res2 pop"><h3>${res.title}</h3>${res.money ? `<div class="m ${res.money < 0 ? 'neg' : ''}">${res.money > 0 ? '+' : '-'}${yen(abs(res.money))}万</div>` : ''}${res.lines.map(s => `<p>${s}</p>`).join('')}</div>`; layout();
        if (res.win) { confetti(70); head.poke(1.2); } if (res.money > 0) coinBurst(W / 2, H * .7, 16); if (G.castle > before) confetti(60);
      }
      if ((a.kind === 'found' && res.win) || a.kind === 'grow') MapView.jump[a.tile] = 1;
    }
    if (p === 'end') { const up = res && res.up; G.act = null; ph = ''; if (!G.over) { toMap(); if (up > 0) say(`城がレベル${G.castle}になった！`, 3); if (up) MapView.jump[L.HOME] = 1; } }
  }
  function mash(e) { if (ph !== 'push') { head.poke(.35); Sound.boing(.3); return; } taps++; head.poke(.7); Sound.hit(min(1, taps / 14)); rings.push({ x: e.clientX, y: e.clientY, r: 12, a: 1 }); const g = $('gg'); if (g) g.style.width = min(100, taps / 14 * 100) + '%'; if (taps === 14) { confetti(40); Sound.win(); } }

  function attack(k) {
    const n = G.nations[k], a = L.attackAction(G, k); if (!n.alive || !n.foe) return; paused = true; sheet.hidden = true; sel = -1; Sound.alarm();
    box(`<h2 class="pop">敵襲！</h2><div class="panel"><div class="foe" style="--n:${n.color}"><img src="${faces[k].src}" alt=""><div><b style="font-size:18px;display:block;text-wrap:balance">${n.name}が攻めてきた</b><p>武力 ${n.p.mil}。${goal(need(a)).replace('いまは無理。先に傾国顔', 'かなり強い。満点で連打せよ')}</p></div></div></div><button class="big c" id="gd" style="--c:${FX.F.guard.color};--d:${FX.F.guard.dark}">護国顔をつくる</button>`);
    btn($('gd'), () => { closeBox(); openMake(a); });
  }
  function box(h) { modal.innerHTML = `<div>${h}</div>`; modal.hidden = false; modal.scrollTop = 0; } function closeBox() { modal.hidden = true; modal.innerHTML = ''; paused = false; }

  const RULES = `<div class="panel"><ol><li>マップのマスをタップして、行き先と使う顔を選ぶ。</li><li>顔をひっぱって注文どおりの国顔をつくる。作っている間は時間が止まる。</li><li>「この顔で行く！」で判定。1回の行動に3ヶ月（15秒）か半年（30秒）かかる。</li><li>敵の国には傾国顔で弱らせ、亡国顔でとどめ。味方には救国顔、攻められたら護国顔。</li><li>となり合う3マスを建国しきると城が育つ。</li><li>10年（10分）後のお金が得点。領土の税収と、味方からの仕送りで増える。</li></ol></div>`;
  function zukan() {
    paused = true; box(`<h2>あそびかた</h2>${RULES}<h2>国顔ずかん</h2>${Object.entries(FX.F).map(([t, D]) => `<div class="panel zk" style="--c:${D.color}"><img src="${refs[t]}" alt="${D.name}のお手本"><div><h3>${D.name}</h3>${D.sub}<ul>${D.rules.map(r => `<li>${r.say} <b class="pt">${r.w}点</b><small>${r.src}</small></li>`).join('')}</ul></div></div>`).join('')}
      <div class="panel" style="font-size:14px"><p>［診断］は国顔診断サイト、［票］は俳優アンケートに寄せられた理由、［解説］は解説記事、［推］は印象の言葉からこのゲームが補った解釈です。決め手に選ばれた項目は配点が1.6倍になります。</p><p>参考：<a href="https://fasme.asia/etc/kokugao-3/">fasme国顔診断</a>、<a href="https://news.allabout.co.jp/articles/o/126232/">All About ニュース</a>、<a href="https://note.com/dethos_2025/n/n1be70de92067">note 国顔7タイプ診断</a>、<a href="https://mo-la.jp/trend/140452/">Mola</a></p></div><button class="big" id="cl">とじる</button>`); btn($('cl'), closeBox);
  }
  function pause() { if (!G || G.over) return; paused = true; box(`<h2>ひとやすみ</h2><button class="big" id="cl">つづける</button><button class="big w" id="zu2">国顔ずかん・あそびかた</button><button class="big w" id="ti">タイトルへもどる</button>`); btn($('cl'), closeBox); btn($('zu2'), zukan); btn($('ti'), () => { saveGame(); closeBox(); title(); }); }

  function ending() {
    show('end'); const m = Math.round(G.money), rec = m > best; if (rec) { best = m; try { localStorage.setItem('kao-best', m); } catch (e) {} } clearSave();
    const S = [['領土の税収', G.src.land, '#ffb400'], ['味方の仕送り', G.src.ally, '#1fc46b'], ['うばった財宝', G.src.loot, '#6f63d9'], ['ひろいもの', G.src.luck, '#2f8df5']], mx = max(1, ...S.map(s => s[1])), top3 = album.slice().sort((a, b) => b.s - a.s);
    box(`<h2 class="pop">建国10周年！</h2><div class="panel"><div class="total">${yen(m)}<small>万</small></div><p style="text-align:center;font-size:22px;font-weight:900">${L.rankOf(m)}${rec ? '（自己ベスト）' : `<br><span style="font-size:15px">最高記録 ${yen(best)}万</span>`}</p><div class="src">${S.map(([l, v, c]) => `<div><span>${l}</span><i style="--k:${c};--w:${v / mx * 100}%"></i><span>${yen(v)}万</span></div>`).join('')}</div>
      <p style="margin-top:12px;font-size:15px">城レベル${G.castle}、滅ぼした国${G.stat.ruined}、救った回数${G.stat.saved}、守った回数${G.stat.guarded}、建国した土地${G.stat.built}${G.stat.betrayed ? `、裏切り${G.stat.betrayed}` : ''}</p></div>
      ${top3.length ? `<div class="panel"><p>歴代の顔</p><div class="alb">${top3.map(a => `<div><img src="${a.pic}" alt="">${FX.F[a.f].name}<br>${a.s}点</div>`).join('')}</div></div>` : ''}<button class="big" id="re">もう一度、建国する</button><button class="big w" id="cp">結果をコピー</button>`); confetti(140); Sound.win();
    btn($('re'), () => { closeBox(); title(); }); btn($('cp'), async () => { let ok = true; try { await navigator.clipboard.writeText(`建国顔で建国：10年で${yen(m)}万かせいで「${L.rankOf(m)}」になった。最高の顔は${top3[0] ? FX.F[top3[0].f].name + top3[0].s + '点' : 'なし'}。`); } catch (e) { ok = false; } const c = $('cp'); if (c) c.textContent = ok ? 'コピーしました' : 'コピーできませんでした'; });
  }

  // ───── 保存 ─────
  const pack = () => G && !G.over && state !== 'title' ? { ...G, act: null, ev: [] } : null;
  function saveGame() { const s = pack(); if (s) try { localStorage.setItem('kao-save', JSON.stringify(s)); } catch (e) {} } function clearSave() { try { localStorage.removeItem('kao-save'); } catch (e) {} }
  function loadSave() { try { const s = JSON.parse(localStorage.getItem('kao-save')); return s && s.tiles && s.t > 0 && s.t < L.END ? s : null; } catch (e) { return null; } }

  // ───── 演出 ─────
  let bits = [], rings = [];
  function confetti(n) { if (calm) n = min(n, 12); const C = ['#ff5a4f', '#ffd93b', '#2f8df5', '#1fc46b', '#ff4f9a', '#fff']; for (let i = 0; i < n; i++) bits.push({ x: W / 2 + (Math.random() - .5) * W * .5, y: H * .42, vx: (Math.random() - .5) * 620, vy: -260 - Math.random() * 520, r: Math.random() * 6, s: 6 + Math.random() * 8, c: pick(C), l: 2.4 }); }
  function coinBurst(x, y, n) { Sound.coin(); for (let i = 0; i < n; i++) coins.push({ x: x + (Math.random() - .5) * 90, y: y + (Math.random() - .5) * 60, t: -i * .035 }); }
  function glove(x, y, shut) { fg.save(); fg.translate(x, y); fg.lineWidth = 3; fg.strokeStyle = '#22304a'; fg.fillStyle = '#fff'; fg.lineJoin = 'round'; const c = (a, b, r, q = r) => { fg.beginPath(); fg.ellipse(a, b, r, q, 0, 0, 7); fg.fill(); fg.stroke(); }; if (shut) { c(14, 22, 19, 17); for (let i = 0; i < 4; i++) c(1 + i * 9, 10, 7, 9); c(-3, 20, 8, 7); fg.beginPath(); fg.ellipse(14, 24, 16, 13, 0, 0, 7); fg.fill(); } else { for (let i = 0; i < 4; i++) c(3 + i * 10, 2 + abs(i - 1.2) * 4, 6, 14); c(-9, 24, 11, 6); c(16, 26, 20, 17); } fg.beginPath(); fg.ellipse(18, 46, 17, 7, 0, 0, 7); fg.fill(); fg.stroke(); fg.restore(); }
  function drawFx(dt) {
    fg.clearRect(0, 0, W, H);
    if (!stage.hidden && canPull()) {
      if (!grab) HeadKit.HANDLES.forEach((h, i) => { if (!head.active(i)) return; const p = scr(i), a = .5 + .25 * sin(time * 3 + i); fg.beginPath(); fg.arc(p[0], p[1], H < 700 ? 4.5 : 6, 0, 7); fg.fillStyle = `rgba(255,255,255,${a + .2})`; fg.fill(); fg.lineWidth = 2; fg.strokeStyle = `rgba(34,48,74,${a * .7})`; fg.stroke(); });
      else { const p = scr(grab.i), h = HeadKit.HANDLES[grab.i], lv = grab.l > .92 ? '限界！' : grab.l > .55 ? 'ぐいーん' : grab.l > .15 ? 'のびー' : ''; glove(p[0], p[1], true); const s = `${h.jp} ${lv}`; fg.font = '900 20px "M PLUS Rounded 1c",sans-serif'; fg.textAlign = 'center'; const w = fg.measureText(s).width / 2 + 6, x = max(w, min(W - w, p[0])); fg.lineWidth = 6; fg.strokeStyle = '#22304a'; fg.lineJoin = 'round'; fg.strokeText(s, x, p[1] - 26); fg.fillStyle = '#fff'; fg.fillText(s, x, p[1] - 26); }
    }
    for (const r of rings) { r.r += dt * 420; r.a -= dt * 2; fg.strokeStyle = `rgba(255,255,255,${max(0, r.a)})`; fg.lineWidth = 8; fg.beginPath(); fg.arc(r.x, r.y, r.r, 0, 7); fg.stroke(); } rings = rings.filter(r => r.a > 0);
    for (const b of bits) { b.vy += 900 * dt; b.vx *= .99; b.x += b.vx * dt; b.y += b.vy * dt; b.r += dt * 8; b.l -= dt; fg.save(); fg.translate(b.x, b.y); fg.rotate(b.r); fg.fillStyle = b.c; fg.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2 + 2); fg.restore(); } bits = bits.filter(b => b.l > 0 && b.y < H + 20);
    for (const c of coins) { c.t += dt * 1.5; if (c.t < 0) continue; const k = c.t * c.t, x = c.x + (34 - c.x) * k, y = c.y + (30 - c.y) * k; fg.beginPath(); fg.arc(x, y, 10, 0, 7); fg.fillStyle = '#ffcf2e'; fg.fill(); fg.lineWidth = 3; fg.strokeStyle = '#f2a900'; fg.stroke(); } coins = coins.filter(c => c.t < 1);
  }
  function demo(dt) { // 触られるまで鼻をひっぱって見せる
    if (!hint) return; hint.t += dt; const i = HeadKit.IX.nose, t = hint.t % 3.4; if (t > 1 && t < 2.2) { const k = min(1, (t - 1) / .7); head.pull(i, .5 * k, -.12 * k, true); hint.on = 1; } else if (hint.on) { hint.on = 0; head.T[i] = [0, 0, 0]; if (state === 'title' || make) Sound.boing(.5); }
    const p = scr(i); if (t > .5 && t < 2.6) glove(p[0], p[1], t > 1 && t < 2.2);
  }

  // ───── 毎フレーム ─────
  let hudKey = '';
  function updateHud() {
    const y = min(10, Math.floor(G.t / 60) + 1), mo = min(12, Math.floor(G.t % 60 / 5) + 1), inc = L.income(G), left = max(0, Math.ceil(L.END - G.t)), k = [y, mo, Math.round(G.money), inc.land + inc.ally, state, left].join(); if (k === hudKey) return; hudKey = k;
    $('money').textContent = yen(G.money); $('inc').textContent = `年 +${yen(inc.land + inc.ally)}`; $('tbar').style.width = G.t / L.END * 100 + '%'; $('date').textContent = state === 'make' ? '時間停止中' : `${y}年目${mo}月　のこり${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (y - 1 > lastYear) { lastYear = y - 1; if (!news.classList.contains('on') && state === 'map') say(`${y}年目：${pick(YEAR)}`, 4); }
  }
  function kingView() {
    const a = G.act, P = MapView.pos, V = { sel, time, faces, me, king: null, army: null }, off = p => [p[0], p[1] - MapView.S * .1]; const at = i => i === L.HOME || (G.tiles[i].own > 0) ? [P(i)[0] + MapView.S * .5, P(i)[1] - MapView.S * .35] : off(P(i));
    let p = at(G.king); if (a && !a.done) { const k = min(1, a.el / (a.dur * (a.kind === 'move' ? .7 : .3))), e = k * k * (3 - 2 * k), hop = abs(sin(k * PI * max(2, L.dist(a.from, a.tile) * 2))) * MapView.S * .35; if (a.kind === 'guard') { const s = P(G.nations[a.nation].cap), d = P(L.HOME); V.army = { k: a.nation, x: s[0] + (d[0] - s[0]) * e * .8, y: s[1] + (d[1] - s[1]) * e * .8 - hop }; } else { const s = at(a.from), d = at(a.tile); p = [s[0] + (d[0] - s[0]) * e, s[1] + (d[1] - s[1]) * e - hop]; } }
    V.king = p; return V;
  }
  function advance(dt) { // 時計を進める
    L.tick(G, dt); if (G.over) { G.act = null; ending(); return; }
    if (G.act) phase(G.act);
    if (!G || G.over) return; const ev = G.ev.splice(0); for (const e of ev) { if (e.k === 'news') { say(e.s, 5); if (state === 'map') Sound.tick(0); } if (e.k === 'attack' && state === 'map' && !G.act) attack(e.n); }
    if (sel >= 0 && state === 'map' && ev.length && !sheet.hidden) openSheet(sel);
  }
  let last = 0, saveT = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = min(.25, (now - last) / 1000 || 0); last = now; time += dt;
    if (G && !paused && !G.over && (state === 'map' || state === 'scene')) { advance(dt); saveT += dt; if (saveT > 5 && G && !G.act && state === 'map') { saveT = 0; saveGame(); } }
    if (newsT > 0 && (newsT -= dt) <= 0) news.classList.remove('on');
    if (G) updateHud(); if (G && stage.hidden) MapView.draw(G, kingView());
    if (!stage.hidden && modal.hidden) {
      yaw += (yawT + sin(time * .7) * (grab ? 0 : .05) - yaw) * min(1, dt * 8); pitch += (pitchT + sin(time * .9) * .02 - pitch) * min(1, dt * 8); head.group.rotation.set(pitch, yaw, 0); const c = (free[0] + free[1]) / 2; head.gaze = state === 'scene' ? [0, .15] : [max(-.7, min(.7, (ptr[0] - W / 2) / W * 1.6)), max(-.5, min(.5, -(ptr[1] - c) / H * 1.6))];
      head.step(min(dt, .05)); head.group.updateMatrixWorld(); drawFx(dt); demo(dt); R.render(scene, cam);
    } else drawFx(dt);
  }
  const ICON = { 1: '<path d="M4 9v6h4l6 5V4L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#22304a" stroke-width="2"/>', 0: '<path d="M4 9v6h4l6 5V4L8 9z"/><path d="M17 9l5 6m0-6l-5 6" stroke="#22304a" stroke-width="2.4"/>' }, snd = () => $('bSnd').innerHTML = `<svg viewBox="0 0 24 24">${ICON[Sound.on ? 1 : 0]}</svg>`;
  snd(); $('bSnd').addEventListener('click', () => { Sound.start(); Sound.toggle(); snd(); }); btn($('bPause'), pause);
  addEventListener('resize', layout); document.addEventListener('visibilitychange', () => { if (document.hidden) { saveGame(); if (state !== 'title' && modal.hidden && G) pause(); } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && modal.hidden && state !== 'title') pause(); });
  document.addEventListener('contextmenu', e => e.preventDefault());

  function boot(d) {
    try { init3D(); portraits(); head = new HeadKit.Head(); scene.add(head.group); } catch (e) { $('load').textContent = 'この端末では3D表示が使えないため、王様が出てこられません。'; console.error(e); return; }
    $('load').remove(); if (d && d.G && d.G.tiles) { try { localStorage.setItem('kao-save', JSON.stringify(d.G)); } catch (e) {} } title(); requestAnimationFrame(frame); (document.fonts && document.fonts.ready || Promise.resolve()).then(layout);
  }
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ G: pack() }));
  window.__scr = i => scr(i); window.__kao = { get G() { return G; }, get head() { return head; }, get state() { return state; }, advance, openSheet, get paused() { return paused; } };
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
