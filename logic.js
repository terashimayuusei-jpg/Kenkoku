// ゲームのルール(画面に依存しない)。時間の単位は秒。60秒 = 1年、600秒 = 10年。
export const Logic = (() => {
  const END = 600, COLS = 7, ROWS = 11;
  const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const p10 = v => clamp(Math.round(v), 1, 10);

  // 敵は「ドヤ帝国」ひとつだけ。拠点が各地に散らばっている。民心は帝国全体で共有する
  const EMPIRE = { name: 'ドヤ帝国', king: 'ドヤ顔皇帝ドヤール', color: '#93283a' };
  const base = (name, at, mil, rich, taste, main) => ({ name, king: EMPIRE.king, foe: 1, emp: 1, main, at, color: EMPIRE.color, p: { mil, mood: 6, rich, bond: 1 }, taste });
  const NATIONS = [
    base('帝都ドヤポリス', [3, 0], 8, 9, 'crown', 1), base('西の見張り砦', [0, 2], 6, 4, 'ear'), base('東の港町', [6, 2], 4, 8, 'lip'), base('南東の鉱山町', [6, 8], 5, 7, 'beard'), base('南の飛び地', [1, 9], 3, 5, 'hair'),
    { name: 'ションボリ王国', king: '涙王ショボーン', foe: 0, at: [0, 6], color: '#2f7f8c', p: { mil: 2, mood: 3, rich: 6, bond: 5 }, taste: 'hair' },
    { name: 'モチモチ共和国', king: 'もち大統領プクー', foe: 0, at: [4, 9], color: '#b76a80', p: { mil: 3, mood: 7, rich: 4, bond: 6 }, taste: 'nose' },
    { name: 'オヒルネ諸島', king: '寝太郎酋長スヤァ', foe: 0, at: [6, 5], color: '#b3803a', p: { mil: 4, mood: 9, rich: 5, bond: 4 }, taste: 'ear' },
  ];
  const HOME = [3, 5];
  const TERRAIN = { plain: { name: '平原', inc: 12, hard: 1 }, forest: { name: '森', inc: 10, hard: 1 }, mount: { name: '山', inc: 9, hard: .7 }, gold: { name: '金鉱', inc: 30, hard: .7 } };

  const id = (c, r) => r * COLS + c;
  function neighbors(i) {
    const c = i % COLS, r = (i / COLS) | 0, o = r & 1;
    return [[c - 1, r], [c + 1, r], [c - 1 + o, r - 1], [c + o, r - 1], [c - 1 + o, r + 1], [c + o, r + 1]]
      .filter(([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS).map(([x, y]) => id(x, y));
  }
  const cube = i => { const c = i % COLS, r = (i / COLS) | 0, q = c - ((r - (r & 1)) >> 1); return [q, r, -q - r]; };
  const dist = (a, b) => { const A = cube(a), B = cube(b); return Math.max(...A.map((v, k) => Math.abs(v - B[k]))); };
  // 一点を共有する3枚組の一覧
  const TRIADS = [];
  for (let a = 0; a < COLS * ROWS; a++) for (const b of neighbors(a)) if (b > a) for (const c of neighbors(b)) if (c > b && neighbors(a).includes(c)) TRIADS.push([a, b, c]);

  function newGame() {
    const tiles = Array.from({ length: COLS * ROWS }, () => ({ own: -1, ter: pick(['plain', 'plain', 'forest', 'forest', 'mount']), prog: 0, lv: 0, chest: 0 }));
    const G = { t: 0, money: 0, tiles, king: id(...HOME), castle: 1, act: null, nextAttack: 55, nextCrisis: 30, nextGrow: 50, nextCool: 75, ev: [], log: [], src: { land: 0, ally: 0, loot: 0, luck: 0 }, stat: { ruined: 0, saved: 0, guarded: 0, built: 0, betrayed: 0 }, over: false };
    const home = G.king;
    Object.assign(tiles[home], { own: 0, ter: 'plain', prog: 100, lv: 1 });
    G.nations = NATIONS.map(n => ({ ...n, p: { ...n.p }, cap: id(...n.at), alive: 1, crisis: 0 }));
    G.nations.forEach((n, k) => { Object.assign(tiles[n.cap], { own: k + 1, ter: 'plain', prog: 100, lv: 2 }); });
    G.nations.forEach((n, k) => {
      neighbors(n.cap).filter(i => tiles[i].own < 0 && dist(i, home) > 1).sort(() => Math.random() - .5).slice(0, n.main ? 3 : 2)
        .forEach(i => Object.assign(tiles[i], { own: k + 1, prog: 100, lv: 1 }));
    });
    const free = tiles.map((_, i) => i).filter(i => tiles[i].own < 0).sort(() => Math.random() - .5);
    free.slice(0, 4).forEach(i => tiles[i].ter = 'gold');
    free.slice(4, 9).forEach(i => tiles[i].chest = 1);
    return G;
  }
  const bases = G => G.nations.filter(n => n.emp && n.alive);
  function mood(G, n, d) { const v = p10(n.p.mood + d); if (n.emp) bases(G).forEach(o => o.p.mood = v); n.p.mood = v; }
  function defect(G, n) { const b = bases(G)[0]; n.foe = 1; n.emp = 1; n.crisis = 0; n.p.bond = 1; n.color = EMPIRE.color; if (b) n.p.mood = b.p.mood; } // 味方が帝国に寝返る
  const mine = G => G.tiles.map((_, i) => i).filter(i => G.tiles[i].own === 0 && G.tiles[i].prog >= 100);
  const doneTriads = G => TRIADS.filter(t => t.every(i => G.tiles[i].own === 0 && G.tiles[i].prog >= 100));
  function refreshCastle(G) {
    const lv = Math.min(10, 1 + doneTriads(G).length), up = lv - G.castle;
    G.castle = lv; return up;
  }
  const tileIncome = (G, i) => { const t = G.tiles[i]; return TERRAIN[t.ter].inc * t.lv * (i === id(...HOME) ? 2 : 1); };
  function income(G) {
    const land = mine(G).reduce((s, i) => s + tileIncome(G, i), 0) * (1 + (G.castle - 1) * .1);
    const ally = G.nations.reduce((s, n) => s + (n.alive && !n.foe ? n.p.rich * n.p.bond * 1.1 : 0), 0);
    return { land: Math.round(land), ally: Math.round(ally) };
  }
  function gain(G, v, src) { v = Math.round(v); G.money = Math.max(0, G.money + v); if (src && v > 0) G.src[src] += v; return v; }

  const COST = { found: 15, grow: 30, move: 5, lure: 20, ruin: 50, save: 20, guard: 0 };
  function actionsFor(G, i) {
    const t = G.tiles[i], out = [], far = dist(G.king, i) > 3;
    const add = (kind, face, label, base, note) => {
      const dur = Math.min(30, base + (far && kind !== 'guard' ? 15 : 0)); // 3ヶ月(15秒)か半年(30秒)
      out.push({ kind, face, label, dur, note, cost: COST[kind], tile: i, nation: t.own > 0 ? t.own - 1 : -1, ok: G.t + dur <= END, why: '残り時間が足りない' });
    };
    if (t.own === 0 && t.prog >= 100) { if (t.lv < 3) add('grow', 'found', 'もっと発展させる', 15, '収入が増える'); }
    else if (t.own <= 0) {
      const near = neighbors(i).some(j => G.tiles[j].own === 0 && G.tiles[j].prog >= 100);
      if (near || t.prog > 0) add('found', 'found', t.prog ? '建国のつづき' : 'ここに建国する', 15, '領土にする');
    } else {
      const n = G.nations[t.own - 1];
      if (n.foe) { add('lure', 'lure', '傾国顔でまどわす', 15, '弱らせて貢がせる'); add('ruin', 'ruin', '亡国顔で滅ぼす', 30, '勝てば領土を全部もらう'); }
      else { add('save', 'save', n.crisis ? '救国顔で危機を救う' : '救国顔ではげます', 15, '絆と仕送りアップ'); add('ruin', 'ruin', '裏切って滅ぼす', 30, '他の味方にも嫌われる'); }
    }
    if (i !== G.king && (t.own <= 0)) add('move', null, 'ここへ移動', 15, t.chest ? '宝箱がある' : '次の行動先に近づく');
    return out;
  }
  const atkOf = n => n.p.mil * .64 + 1.4, 
    wall = (G, n) => n.main && n.emp ? (bases(G).length - 1) * .7 : 0, // 帝都は、ほかの拠点が残るほど守りが固い
    defOf = (G, n) => n.p.mil * .6 + n.p.mood * .4 + 2 + wall(G, n);
  // 勝つのに必要な顔の点数(連打ボーナスが6割入る前提)
  const need = (G, a) => { const n = G.nations[a.nation]; return Math.ceil((a.kind === 'ruin' ? defOf(G, n) - G.castle * .3 - .9 : atkOf(n) - G.castle * .2 - .9) * 10); };
  function begin(G, a, score) { G.act = { ...a, score, push: 0, el: 0, from: G.king, done: false }; gain(G, -a.cost); return G.act; }

  function takeover(G, k, owner) { G.tiles.forEach(t => { if (t.own === k + 1) { t.own = owner; t.prog = 100; t.lv = Math.max(1, t.lv); } }); G.nations[k].alive = 0; G.nations[k].crisis = 0; }
  // 行動の結果を確定し、物語の材料を返す
  function resolve(G) {
    const a = G.act, S = a.score / 10 + a.push * 1.5, t = G.tiles[a.tile], n = a.nation >= 0 ? G.nations[a.nation] : null;
    a.done = true; const r = { win: true, money: 0, lines: [], up: 0 };
    if (a.kind !== 'guard') G.king = a.tile;
    if (a.kind === 'found') {
      const add = Math.round(S * 14 * TERRAIN[t.ter].hard); t.prog = Math.min(100, t.prog + add); t.own = t.prog >= 100 ? 0 : -1;
      if (t.prog >= 100) { t.lv = 1; G.stat.built++; r.title = '建国完了！'; r.lines.push(`${TERRAIN[t.ter].name}に村ができた。住民は全員、王の顔のお面をかぶっている。`); if (t.chest) { t.chest = 0; r.money += gain(G, 60, 'luck'); r.lines.push('土の中から宝箱も出た。'); } }
      else { r.win = false; r.title = `建国 ${t.prog}%`; r.lines.push('顔の説得力が足りず、柱だけ建った。つづきが必要。'); }
    } else if (a.kind === 'grow') {
      if (S >= 5) { t.lv++; r.title = '町が大きくなった！'; r.lines.push('王の顔をかたどった噴水が完成。鼻から水が出る。'); } else { r.win = false; r.title = '発展せず'; r.lines.push('住民は顔を見て、そっと窓を閉めた。'); }
    } else if (a.kind === 'move') {
      r.title = '到着'; if (t.chest) { t.chest = 0; const m = 50 + rnd(5) * 10; r.money += gain(G, m, 'luck'); r.title = '宝箱発見！'; r.lines.push('中には金貨と、だれかの入れ歯。'); } else r.lines.push('空気がおいしい。とくに何も起きなかった。');
    } else if (a.kind === 'lure') {
      const m = Math.round(S / 4.5), w = Math.round(S / 3.5); mood(G, n, -m); n.p.mil = p10(n.p.mil - w);
      r.money += gain(G, n.p.rich * S * .9, 'loot'); if (S > 5) n.p.rich = p10(n.p.rich - 1);
      r.win = S >= 4; r.title = r.win ? '国が傾いた！' : 'あまり傾かなかった'; r.lines.push(r.win ? `${n.king}は仕事を放り出し、ポエムを書きはじめた。` : `${n.king}は3秒だけ見とれた。`); r.lines.push(`この拠点の武力-${w}、帝国全体の民心-${m}`);
    } else if (a.kind === 'ruin') {
      const def = defOf(G, n), atk = S + G.castle * .3;
      r.win = atk >= def;
      if (r.win) {
        const friend = !n.foe; r.money += gain(G, n.p.rich * 22, 'loot'); takeover(G, a.nation, 0); G.stat.ruined++;
        r.title = n.emp ? `${n.name}、陥落！` : `${n.name}、滅亡！`; r.lines.push('あまりの幸の薄さに全国民がもらい泣きし、涙の洪水で城が流れた。領土は全部もらった。');
        if (n.emp) { const left = bases(G); if (left.length) { left.forEach(o => o.p.mil = p10(o.p.mil + (n.main ? -2 : 1))); r.lines.push(n.main ? '皇帝は荷馬車で逃げた。残る拠点の武力-2' : `帝国の拠点は残り${left.length}。警戒が強まり、武力+1`); } else { G.stat.unified = 1; r.money += gain(G, 600, 'loot'); r.title = 'ドヤ帝国、完全消滅！'; r.lines.push('最後の拠点も落ちた。大陸統一のお祝い金 600万。'); } }
        if (friend) { G.stat.betrayed++; G.nations.forEach(o => { if (o.alive && !o.foe) o.p.bond = p10(o.p.bond - 3); }); r.lines.push('他の味方がドン引きしている。絆-3'); }
      } else {
        n.p.mil = p10(n.p.mil - 1); mood(G, n, -1); if (!n.foe) { defect(G, n); r.lines.push('裏切りがバレて、ドヤ帝国に寝返られた。'); }
        r.title = '滅ぼしきれず！'; r.lines.push(`顔の圧 ${atk.toFixed(1)} に対し、守り ${def.toFixed(1)}。先に傾国顔で弱らせよう。`);
      }
    } else if (a.kind === 'save') {
      const b = Math.round(S / 3) + (n.crisis ? 1 : 0); r.win = S >= 4;
      if (r.win) { n.p.bond = p10(n.p.bond + b); n.p.mood = p10(n.p.mood + 1); if (n.crisis) n.p.rich = p10(n.p.rich + 1); r.money += gain(G, n.p.rich * S * (n.crisis ? 1.2 : .6), 'ally'); n.crisis = 0; G.stat.saved++; r.title = '国が救われた！'; r.lines.push(`${n.king}は泣きながら王の顔を国旗にした。`, `絆+${b}`); }
      else { r.title = '救えなかった'; r.lines.push('「お気持ちだけで」と言われた。'); }
    } else if (a.kind === 'guard') {
      const atk = atkOf(n), def = S + G.castle * .2; r.win = def >= atk;
      if (r.win) { n.p.mil = p10(n.p.mil - 1); r.money += gain(G, n.p.rich * 5, 'loot'); G.stat.guarded++; r.title = '国を守りきった！'; r.lines.push(`帝国兵は顔を見て回れ右。落とした財布を回収した。`); }
      else {
        const lost = mine(G).filter(i => i !== id(...HOME)).sort((x, y) => dist(x, n.cap) - dist(y, n.cap))[0];
        const loss = Math.round(G.money * .12); gain(G, -loss); r.money = -loss; r.title = '守りきれず！'; r.lines.push(`顔の圧 ${def.toFixed(1)} に対し、敵の勢い ${atk.toFixed(1)}。`);
        if (lost !== undefined) { G.tiles[lost].own = a.nation + 1; r.lines.push('領土をひとつ奪われた。'); }
      }
    }
    r.up = refreshCastle(G); if (r.up > 0) r.lines.push(`城がレベル${G.castle}に大きくなった！`); if (r.up < 0) r.lines.push(`城がレベル${G.castle}に縮んだ…`);
    G.log.push({ t: G.t, title: r.title }); return r;
  }
  function tick(G, dt) {
    if (G.over) return;
    dt = Math.min(dt, END - G.t); G.t += dt;
    const inc = income(G); G.money += (inc.land + inc.ally) * dt / 60; G.src.land += inc.land * dt / 60; G.src.ally += inc.ally * dt / 60;
    if (G.act) G.act.el += dt;
    const live = G.nations.filter(n => n.alive), foes = live.filter(n => n.foe), pals = live.filter(n => !n.foe);
    if (G.t >= G.nextGrow) { G.nextGrow += 45; if (foes.length) { const n = pick(foes); if (Math.random() < .6) n.p.mil = p10(n.p.mil + 1); else mood(G, n, 1); } }
    if (G.t >= G.nextCool) {
      G.nextCool += 75;
      pals.forEach(n => { n.p.bond = p10(n.p.bond - 1); if (n.p.bond <= 1) { defect(G, n); n.p.mil = p10(n.p.mil + 2); G.ev.push({ k: 'news', s: `ほったらかしにされた${n.name}が、ドヤ帝国に寝返った` }); } });
    }
    if (G.t >= G.nextCrisis) {
      G.nextCrisis = G.t + 60; const c = pals.filter(n => !n.crisis);
      if (c.length && G.t < 540) { const n = pick(c); n.crisis = G.t + 75; G.ev.push({ k: 'news', s: `${n.name}で${pick(['おやつ不足', '王様の失恋', '巨大ナメクジ騒動', '集団ねぶそく', '全国民しゃっくり'])}が発生！ 救国顔を待っている`, i: n.cap }); }
    }
    pals.forEach(n => { if (n.crisis && G.t > n.crisis && !(G.act && G.act.nation >= 0 && G.nations[G.act.nation] === n)) { n.crisis = 0; n.p.bond = p10(n.p.bond - 2); n.p.rich = p10(n.p.rich - 1); G.ev.push({ k: 'news', s: `${n.name}は自力で耐えた。ちょっと根に持っている。絆-2` }); } });
    if (!G.act && G.t >= G.nextAttack && G.t <= END - 15) {
      G.nextAttack = G.t + 62 + rnd(16);
      if (foes.length) { const n = foes.slice().sort((a, b) => b.p.mil + Math.random() * 5 - a.p.mil - Math.random() * 5)[0]; G.ev.push({ k: 'attack', n: G.nations.indexOf(n) }); }
    }
    if (G.t >= END - 1e-6) { G.t = END; G.over = true; G.money = Math.round(G.money); }
  }
  const attackAction = (G, k) => ({ kind: 'guard', face: 'guard', label: '護国顔で守る', dur: 15, cost: 0, tile: id(...HOME), nation: k, ok: true });
  const RANKS = [[0, '顔だけ村長'], [1000, '半熟国王'], [2200, '一人前の顔面君主'], [3800, '大陸の名物顔'], [5600, '顔面大帝'], [7500, '伝説の顔面神']];
  const rankOf = m => RANKS.filter(r => m >= r[0]).pop()[1];
  return { need, END, COLS, ROWS, EMPIRE, NATIONS, bases, TERRAIN, HOME: id(...HOME), RANKS, id, neighbors, dist, newGame, tick, actionsFor, begin, resolve, income, tileIncome, doneTriads, refreshCastle, attackAction, rankOf, clamp, pick };
})();
