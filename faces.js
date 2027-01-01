// 五つの「国顔」の判定基準。ゲームの根幹なので、調べた特徴をここだけに集めている。
// 点数になるのは、顔を引っぱって作れる形だけ。髪やメイクは「見た目」の小さな加点にとどめる。
// v は顔の特徴量。0 = 素の顔、±1 = いっぱいまで引いた顔。up: 1 なら上げるほど、-1 なら下げるほど近づく。min を越えれば満点。
// 毎回ひとつだけ「決め手」を選び、ひかえめ・しっかり・思いきり のどれかの加減まで見る。
// src: 根拠。 [診断]=国顔診断サイトfasme [票]=All Aboutニュースの俳優アンケートの理由
//      [解説]=note・Mola・Lemon8などの解説 [推]=印象語からこのゲームで補った解釈
export const Faces = (() => {
  const F = {
    found: { name: '建国顔', color: '#a3713a', sub: '王道の覇王。太陽のカリスマ', rules: [
      { k: 'browTilt', up: 1, w: 26, say: '眉をつり上げる', part: '眉', src: '[診断]眉間がキリッと、意志が強そう [票]眉と目がしっかり' },
      { k: 'eyeOpen', up: 1, w: 24, say: '目を見開く', part: '目', src: '[診断]目ヂカラが強い [票]眼力があってキリッ' },
      { k: 'nose', up: 1, w: 24, say: '鼻を高くする', part: '鼻', src: '[解説]彫りが深く鼻筋が通る [票]彫りの深い顔立ち' },
      { k: 'jaw', up: 1, w: 26, say: 'エラを張る', part: 'エラ', src: '[診断]頬骨や顎のラインが直線的 [票]骨格がハッキリ' }],
      look: [{ k: 'hairWarm', say: '黒・茶・金の髪', src: '[解説]茶髪、黒髪と濃い目元' }, { k: 'mkNatural', say: 'ナチュラルメイク', src: '[解説]ナチュラルメイクとコーラルの唇' }],
      ng: [{ k: 'sym', below: .8, say: '左右がずれて黄金比がくずれた', fix: '左右をそろえる' }, { k: 'cheek', below: -.7, say: 'やつれて頼りない', fix: 'ほほを戻す' }] },
    lure: { name: '傾国顔', color: '#87506f', sub: '儚い魔性。月の色気', rules: [
      { k: 'eyeOpen', up: -1, min: .18, max: .9, w: 26, say: '目を伏せる', part: 'まぶた', src: '[診断]伏し目がちでミステリアス [解説]伏し目がちな表情。閉じきると減点' },
      { k: 'eyeWide', up: 1, w: 26, say: '目尻を外へ引く', part: '目尻', src: '[診断]目元が切れ長 [票]切れ長で美しい目元' },
      { k: 'cheek', up: -1, w: 24, say: 'ほほをこけさせる', part: 'ほほ', src: '[診断]面長・細面 [票]しゅっとした顔立ち' },
      { k: 'chin', up: 1, w: 24, say: 'アゴを下に伸ばす', part: 'アゴ', src: '[診断]顔の重心は下め、面長' }],
      look: [{ k: 'mkSmoky', say: '目もと強めのメイク', src: '[解説]スモーキーな目元とヌーディーな唇' }, { k: 'hairMoon', say: '長髪か、紫・青の髪', src: '[解説]紫髪、水色の長髪など非日常感' }],
      ng: [{ k: 'jaw', above: .45, say: 'エラが色気をさえぎった', fix: 'エラをひっこめる' }, { k: 'mouthOpen', above: .5, say: '大口で魔性がだいなし', fix: '口をとじる' }] },
    ruin: { name: '亡国顔', color: '#56637d', sub: '幸の薄さで国ごと道連れ', rules: [
      { k: 'eyeTilt', up: -1, w: 26, say: '目尻を下げる', part: '目尻', src: '[解説]目が垂れ気味' },
      { k: 'eyeOpen', up: -1, min: .18, max: .9, w: 22, say: '目を伏せる', part: 'まぶた', src: '[解説]伏し目がち、目の下に影。閉じきると減点' },
      { k: 'browTilt', up: -1, w: 26, say: '眉を八の字に', part: '眉', src: '[推]幸薄い・哀愁・不憫' },
      { k: 'smile', up: -1, min: .24, w: 26, say: '口角を下げる', part: '口角', src: '[解説]口元の力が抜けた、笑わない方がよい' }],
      look: [{ k: 'mkBare', say: 'メイクなし', src: '[解説]色素も線も薄い [票]線が細い、守ってあげたい' }, { k: 'hairDim', say: '黒・白・灰・青の髪', src: '[解説]黒髪、青みや灰みの髪色' }],
      ng: [{ k: 'mouthOpen', above: .6, say: '大口で元気に見える', fix: '口をとじる' }, { k: 'jaw', above: .6, say: 'エラがたくましすぎる', fix: 'エラをひっこめる' }] },
    save: { name: '救国顔', color: '#5c8561', sub: 'まぶしい笑顔のウサギ系好青年', rules: [
      { k: 'smile', up: 1, w: 26, say: '口角を上げる', part: '口角', src: '[診断]誰もが振り向く笑顔 [票]柔らかく温かい笑顔' },
      { k: 'mouthOpen', up: 1, min: .22, w: 20, say: '口を大きく開ける', part: '口', src: '[診断]笑顔が大きい' },
      { k: 'cheek', up: 1, w: 20, say: 'ほほをふくらます', part: 'ほほ', src: '[診断]輪郭に丸み、頬がふわっと上がる' },
      { k: 'eyeTilt', up: -1, w: 20, say: '目尻を下げる', part: '目尻', src: '[票]目尻が下がった無邪気な笑顔 [診断]笑うと目がなくなる' },
      { k: 'ear', up: 1, w: 14, say: '耳をウサギ級に', part: '耳', src: '[解説]ウサギ顔（を真に受けた）' }],
      look: [{ k: 'mkFresh', say: 'ひげなしで清潔に', src: '[票]清潔感、爽やか、好青年' }],
      ng: [{ k: 'browTilt', above: .6, say: 'つり眉がこわい', fix: 'つり眉をゆるめる' }] },
    guard: { name: '護国顔', color: '#2f5470', sub: '骨太な軍人の漢前', rules: [
      { k: 'browDist', up: -1, w: 20, say: '眉を目に近づける', part: '眉と目の距離', src: '[診断]鋭く睨みがち [推]眉と目が近いほど精悍' },
      { k: 'browPinch', up: 1, w: 20, say: '眉間に眉を寄せる', part: '眉間', src: '[診断]眉間にしわが寄りやすい' },
      { k: 'eyeOpen', up: -1, min: .18, max: .9, w: 18, say: '目を細めてにらむ', part: '目', src: '[診断]大きすぎず鋭い [票]力強い眼差し。閉じきると減点' },
      { k: 'jaw', up: 1, w: 24, say: 'エラを強く張る', part: 'エラ', src: '[診断]フェイスラインに角 [票]骨太で引き締まった骨格' },
      { k: 'chin', up: 1, w: 18, say: 'アゴを下に伸ばす', part: 'アゴ', src: '[診断]額・眉・顎が強め' }],
      look: [{ k: 'hairBlack', say: '黒い髪', src: '[票]黒髪で目力があり端正' }, { k: 'mkClean', say: '派手なメイクをしない', src: '[推]飾らない硬派さ' }],
      ng: [{ k: 'smile', above: .45, say: 'ニヤけて緊張感がない', fix: '口角を戻す' }, { k: 'mouthOpen', above: .6, say: '口があいて締まらない', fix: '口をとじる' }] },
  };
  // 決め手の加減。a〜b の中なら満点、外れるほど下がる
  const DEG = [{ name: 'ひかえめ', a: .20, b: .46 }, { name: 'しっかり', a: .48, b: .74 }, { name: '思いきり', a: .80, b: 1 }];
  // 相手国ごとの好み(加点)
  const TASTES = {
    nose: { k: 'nose', lo: .5, say: '高い鼻', order: '鼻を高く' }, crown: { k: 'crown', lo: .4, say: '立派な王冠', order: '王冠を伸ばす' },
    hair: { k: 'hairBig', lo: .45, say: '盛った髪', order: '髪を盛る' }, ear: { k: 'ear', lo: .4, say: '大きな耳', order: '耳を伸ばす' }, lip: { k: 'mkStage', lo: 1, say: '赤いリップ', order: '赤リップ' }, beard: { k: 'beard', lo: 1, say: 'りっぱなひげ', order: 'ひげを生やす' },
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // 0〜1の達成度。key は決め手の加減(DEGの番号)。gap は 足りない(-1)・ちょうど(0)・やりすぎ(1)
  function look(r, f, key) {
    const v = (f[r.k] || 0) * r.up, D = key >= 0 ? DEG[key] : null, a = D ? D.a : r.min || .28, b = D ? D.b : r.max || 9;
    if (v >= a && v <= b) return { s: 1, gap: 0 };
    if (D) return { s: clamp(1 - Math.abs(v < a ? a - v : v - b) / .24, 0, 1), gap: v < a ? -1 : 1 };
    return v < a ? { s: clamp(v / a, 0, 1), gap: -1 } : { s: .5, gap: 1 };
  }
  const hit = (r, f, key) => look(r, f, key).s;
  function raw(type, f, key) { // 注文をどれだけ満たしたか。key = { k, d } が決め手で、加減を外すと半分ほどまで下がる
    let s = 0, w = 0, m = 1;
    for (const r of F[type].rules) { let h = hit(r, f, -1); if (key && r.k === key.k) { const q = hit(r, f, key.d); m = .48 + .52 * q; h = Math.max(h, q); } s += h * r.w; w += r.w; }
    return s / w * 100 * m;
  }
  const bad4 = (type, f) => F[type].ng.filter(n => n.above !== undefined ? (f[n.k] || 0) > n.above : (f[n.k] || 0) < n.below); // 雰囲気をこわすもの
  // type:作るべき顔 f:特徴量 key:今日の決め手 taste:相手国の好み
  function judge(type, f, key, taste) {
    const D = F[type], all = {};
    for (const t in F) all[t] = Math.round(raw(t, f));
    const items = D.rules.map(r => { const K = !!key && r.k === key.k, q = look(r, f, K ? key.d : -1); return { ...r, s: q.s, gap: q.gap, key: K }; });
    const ng = bad4(type, f), plus = D.look.filter(l => f[l.k]).length * 2;
    let s = raw(type, f, key) - ng.length * 8 + plus, bonus = 0;
    if (taste) { bonus = Math.round(8 * clamp((f[TASTES[taste].k] || 0) / TASTES[taste].lo, 0, 1)); s += bonus; }
    const top = Object.keys(all).sort((a, b) => all[b] - all[a])[0];
    const looks = top !== type && all[top] - all[type] > 20 ? top : null;    // 別の国顔に見える
    if (looks) s *= .75;
    const score = Math.round(clamp(s, 0, 100));
    const bad = items.slice().sort((a, b) => a.s - b.s || b.w - a.w)[0], good = items.slice().sort((a, b) => b.s * b.w - a.s * a.w)[0], K = items.find(r => r.key);
    const say = looks ? `これは${D.name}ではなく${F[looks].name}に見える。` : ng.length ? ng[0].say + '。' : bad.s >= .97 ? `${(K || good).part}の加減まで完璧。教科書にのる${D.name}。` :
      bad.gap > 0 ? `${bad.part}、やりすぎ。` : bad.s < .25 ? `${bad.part}が手つかず。` : bad.s < .6 ? `${bad.part}がもの足りない。` : `${bad.part}があと少し。`;
    const rank = looks ? '顔違い' : score >= 90 ? '神顔' : score >= 72 ? '名顔' : score >= 48 ? '凡顔' : '珍顔';
    return { score, rank, say, items, ng, all, bonus, plus, looks };
  }
  // 決め手を選ぶ。いまの顔ですでに満点の加減や、好みとぶつかるものは選ばない
  function pickKey(type, f, taste) {
    const A = []; for (const r of F[type].rules) for (let d = 0; d < 3; d++) { if (taste && TASTES[taste].k === r.k && d < 1) continue; if (f && hit(r, f, d) > .7) continue; A.push({ k: r.k, d }); }
    return A[Math.floor(Math.random() * A.length)];
  }
  return { F, DEG, TASTES, judge, pickKey, hit, look, bad: bad4 };
})();
