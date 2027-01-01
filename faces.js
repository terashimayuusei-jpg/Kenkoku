// 五つの「国顔」の判定基準。ゲームの根幹なので、調べた特徴をここだけに集めている。
// v は顔の特徴量。0 = 素の顔、±1 = 顔として成り立つぎりぎり。lo〜hi に入れば満点で、極端にしすぎると少し減点。
// src: 根拠。 [診断]=国顔診断サイトfasme [票]=All Aboutニュースの俳優アンケートの理由
//      [解説]=note・Mola・Lemon8などの解説 [推]=印象語からこのゲームで補った解釈
export const Faces = (() => {
  const INF = 9, MAX = .93;
  const F = {
    found: { name: '建国顔', color: '#a3713a', sub: '王道の覇王。太陽のカリスマ', rules: [
      { k: 'browTilt', lo: .5, hi: MAX, w: 22, say: '眉をつり上げる', part: '眉', src: '[診断]眉間がキリッと、意志が強そう [票]眉と目がしっかり' },
      { k: 'eyeOpen', lo: .4, hi: MAX, w: 20, say: '目を見開く', part: '目', src: '[診断]目ヂカラが強い [票]眼力があってキリッ' },
      { k: 'nose', lo: .5, hi: MAX, w: 18, say: '鼻を高くする', part: '鼻', src: '[解説]彫りが深く鼻筋が通る [票]彫りの深い顔立ち' },
      { k: 'jaw', lo: .5, hi: MAX, w: 20, say: 'エラを張る', part: 'エラ', src: '[診断]頬骨や顎のラインが直線的 [票]骨格がハッキリ' },
      { k: 'sym', lo: .8, hi: INF, w: 10, say: '左右対称', part: '左右のバランス', src: '[診断]黄金比 [解説]左右対称性がある' },
      { k: 'hairWarm', lo: 1, hi: INF, w: 10, say: '黒・茶・金の髪', part: '髪の色', src: '[解説]茶髪、黒髪と濃い目元' },
      { k: 'mkNatural', lo: 1, hi: INF, w: 8, say: 'ナチュラルメイク', part: 'メイク', src: '[解説]ナチュラルメイクとコーラルの唇' }],
      ng: [{ k: 'browTilt', below: -.25, say: '困り眉で威厳が消えた' }, { k: 'cheek', below: -.5, say: 'やつれて頼りない' }] },
    lure: { name: '傾国顔', color: '#87506f', sub: '儚い魔性。月の色気', rules: [
      { k: 'eyeOpen', lo: -.85, hi: -.2, w: 22, say: '目を伏せる', part: 'まぶた', src: '閉じすぎは減点。[診断]伏し目がちでミステリアス [解説]伏し目がちな表情' },
      { k: 'eyeWide', lo: .45, hi: MAX, w: 22, say: '目尻を外へ引く', part: '目尻', src: '[診断]目元が切れ長 [票]切れ長で美しい目元' },
      { k: 'cheek', lo: -MAX, hi: -.45, w: 18, say: 'ほほをこけさせる', part: 'ほほ', src: '[診断]面長・細面 [票]しゅっとした顔立ち' },
      { k: 'chin', lo: .45, hi: MAX, w: 18, say: 'アゴを下に伸ばす', part: 'アゴ', src: '[診断]顔の重心は下め、面長' },
      { k: 'mkSmoky', lo: 1, hi: INF, w: 10, say: '目もと強めのメイク', part: 'メイク', src: '[解説]スモーキーな目元とヌーディーな唇' },
      { k: 'hairMoon', lo: 1, hi: INF, w: 10, say: '長髪か、紫・青の髪', part: '髪', src: '[解説]紫髪、水色の長髪など非日常感' }],
      ng: [{ k: 'jaw', above: .3, say: 'エラが色気をさえぎった' }, { k: 'mouthOpen', above: .5, say: '大口で魔性がだいなし' }] },
    ruin: { name: '亡国顔', color: '#56637d', sub: '幸の薄さで国ごと道連れ', rules: [
      { k: 'eyeTilt', lo: -MAX, hi: -.45, w: 22, say: '目尻を下げる', part: '目尻', src: '[解説]目が垂れ気味' },
      { k: 'eyeOpen', lo: -.85, hi: -.15, w: 18, say: '目を伏せる', part: 'まぶた', src: '閉じすぎは減点。[解説]伏し目がち、目の下に影' },
      { k: 'browTilt', lo: -MAX, hi: -.45, w: 20, say: '眉を八の字に', part: '眉', src: '[推]幸薄い・哀愁・不憫' },
      { k: 'smile', lo: -MAX, hi: -.3, w: 20, say: '口角を下げる', part: '口角', src: '[解説]口元の力が抜けた、笑わない方がよい' },
      { k: 'mkBare', lo: 1, hi: INF, w: 10, say: '素肌メイク', part: 'メイク', src: '[解説]色素も線も薄い [票]線が細い、守ってあげたい' },
      { k: 'hairDim', lo: 1, hi: INF, w: 10, say: '黒・白・灰・青の髪', part: '髪の色', src: '[解説]黒髪、青みや灰みの髪色' }],
      ng: [{ k: 'smile', above: .25, say: '笑顔から希望がもれた' }, { k: 'jaw', above: .35, say: 'エラがたくましすぎる' }] },
    save: { name: '救国顔', color: '#5c8561', sub: 'まぶしい笑顔のウサギ系好青年', rules: [
      { k: 'smile', lo: .5, hi: MAX, w: 25, say: '口角を上げる', part: '口角', src: '[診断]誰もが振り向く笑顔 [票]柔らかく温かい笑顔' },
      { k: 'mouthOpen', lo: .4, hi: MAX, w: 18, say: '口を大きく開ける', part: '口', src: '[診断]笑顔が大きい' },
      { k: 'cheek', lo: .45, hi: MAX, w: 20, say: 'ほほをふくらます', part: 'ほほ', src: '[診断]輪郭に丸み、頬がふわっと上がる' },
      { k: 'eyeTilt', lo: -MAX, hi: -.4, w: 17, say: '目尻を下げる', part: '目尻', src: '[票]目尻が下がった無邪気な笑顔 [診断]笑うと目がなくなる' },
      { k: 'ear', lo: .5, hi: MAX, w: 10, say: '耳をウサギ級に', part: '耳', src: '[解説]ウサギ顔（を真に受けた）' },
      { k: 'mkFresh', lo: 1, hi: INF, w: 10, say: 'ひげなしで清潔に', part: '清潔感', src: '[票]清潔感、爽やか、好青年' }],
      ng: [{ k: 'browTilt', above: .45, say: 'つり眉がこわい' }, { k: 'smile', below: -.2, say: '口がへの字では救えない' }] },
    guard: { name: '護国顔', color: '#2f5470', sub: '骨太な軍人の漢前', rules: [
      { k: 'browPinch', lo: .45, hi: MAX, w: 22, say: '眉間に眉を寄せる', part: '眉間', src: '[診断]眉間にしわが寄りやすい' },
      { k: 'eyeOpen', lo: -.85, hi: -.15, w: 18, say: '目を細めてにらむ', part: '目', src: '閉じすぎは減点。[診断]大きすぎず鋭い、睨みがち [票]力強い眼差し' },
      { k: 'jaw', lo: .55, hi: MAX, w: 22, say: 'エラを強く張る', part: 'エラ', src: '[診断]フェイスラインに角 [票]骨太で引き締まった骨格' },
      { k: 'chin', lo: .4, hi: MAX, w: 16, say: 'アゴを下に伸ばす', part: 'アゴ', src: '[診断]額・眉・顎が強め' },
      { k: 'mouthWide', lo: .4, hi: MAX, w: 12, say: '口を横に引く', part: '口', src: '[診断]感情を表に出さず目で語る' },
      { k: 'hairBlack', lo: 1, hi: INF, w: 10, say: '黒い髪', part: '髪の色', src: '[票]黒髪で目力があり端正' },
      { k: 'mkClean', lo: 1, hi: INF, w: 8, say: '素肌かナチュラル', part: 'メイク', src: '[推]飾らない硬派さ' }],
      ng: [{ k: 'smile', above: .4, say: 'ニヤけて緊張感がない' }, { k: 'eyeOpen', above: .4, say: '驚いているように見える' }] },
  };
  // 相手国ごとの好み(加点)
  const TASTES = {
    nose: { k: 'nose', lo: .5, say: '長い鼻', order: '鼻を伸ばす' }, crown: { k: 'crown', lo: .4, say: '立派な王冠', order: '王冠を伸ばす' },
    hair: { k: 'hairBig', lo: .45, say: '盛った髪', order: '髪を盛る' }, ear: { k: 'ear', lo: .4, say: '大きな耳', order: '耳を伸ばす' }, lip: { k: 'mkStage', lo: 1, say: '赤いリップ', order: '赤リップ' }, beard: { k: 'beard', lo: 1, say: 'りっぱなひげ', order: 'ひげを生やす' },
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hit(r, f) { // 0〜1の達成度
    const v = f[r.k] || 0;
    if (v >= r.lo && v <= r.hi) return 1;
    if (over(r, f)) { const d = r.lo > 0 ? v - r.hi : r.lo - v; return clamp(1 - d / (r.lo <= -MAX || r.lo > 0 ? .2 : .3), .15, 1); } // やりすぎ
    return r.lo > 0 ? clamp(v / r.lo, 0, 1) ** 1.2 : clamp(v / r.hi, 0, 1) ** 1.2;                       // 足りない
  }
  const over = (r, f) => { const v = f[r.k] || 0; return r.lo > 0 ? v > r.hi : v < r.lo; };
  function raw(type, f, key) {
    let s = 0, w = 0;
    for (const r of F[type].rules) { const W = r.w * (r.k === key ? 1.6 : 1); s += hit(r, f) * W; w += W; }
    return s / w * 100;
  }
  // type:作るべき顔 f:特徴量 key:今日の決め手 taste:相手国の好み
  function judge(type, f, key, taste) {
    const D = F[type], all = {};
    for (const t in F) all[t] = Math.round(raw(t, f));
    const items = D.rules.map(r => ({ ...r, s: hit(r, f), over: over(r, f), key: r.k === key }));
    const ng = D.ng.filter(n => n.above !== undefined ? (f[n.k] || 0) > n.above : (f[n.k] || 0) < n.below);
    let s = raw(type, f, key) - ng.length * 8, bonus = 0;
    if (taste) { bonus = Math.round(12 * clamp((f[TASTES[taste].k] || 0) / TASTES[taste].lo, 0, 1)); s += bonus; }
    const top = Object.keys(all).sort((a, b) => all[b] - all[a])[0];
    const looks = top !== type && all[top] - all[type] > 12 ? top : null;    // 別の国顔に見える
    if (looks) s *= .75;
    const score = Math.round(clamp(s, 0, 100));
    const bad = items.slice().sort((a, b) => a.s - b.s || b.w - a.w)[0], good = items.slice().sort((a, b) => b.s * b.w - a.s * a.w)[0];
    const say = looks ? `これは${D.name}ではなく${F[looks].name}に見える。` : ng.length ? ng[0].say + '。' :
      score >= 90 ? `${good.part}が見事。教科書にのる${D.name}。` : bad.over ? `${bad.part}、やりすぎ。` :
      bad.s < .25 ? `${bad.part}が手つかず。` : bad.s < .6 ? `${bad.part}がもの足りない。` : bad.s < .95 ? `${bad.part}があと少し。` : `${good.part}がとくに良い。`;
    const rank = looks ? '顔違い' : score >= 90 ? '神顔' : score >= 72 ? '名顔' : score >= 48 ? '凡顔' : '珍顔';
    return { score, rank, say, items, ng, all, bonus, looks };
  }
  const pickKey = t => { const r = F[t].rules.filter(r => r.w > 10); return r[Math.floor(Math.random() * r.length)].k; };
  // 項目 → 直すときに開く部位とスライダー
  const WHERE = { browTilt: 'brow', browPinch: 'brow', eyeOpen: 'eye', eyeWide: 'eye', eyeTilt: 'eye', nose: 'nose', cheek: 'line', jaw: 'line', chin: 'line', smile: 'mouth', mouthOpen: 'mouth', mouthWide: 'mouth', ear: 'ear', crown: 'ear', hairBig: 'hair', hairWarm: 'hair', hairMoon: 'hair', hairDim: 'hair', hairBlack: 'hair', beard: 'beard', mkFresh: 'beard' };
  return { F, TASTES, WHERE, judge, pickKey, hit };
})();

