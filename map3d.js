// 3Dの地図。地形は高さの場として作り、国境・選択・予告はシェーダーで描く。
import * as THREE from './vendor/three.min.js';
import { Logic as L } from './logic.js';
const { sin, cos, PI, sqrt, exp, abs, max, min, hypot, floor } = Math, Q3 = sqrt(3);
const clamp = (v, a, b) => max(a, min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const CX = (c, r) => (c - (L.COLS - 1) / 2 + .5 * (((r % 2) + 2) % 2) - .25) * Q3, CZ = r => (r - (L.ROWS - 1) / 2) * 1.5;
const center = i => { const c = i % L.COLS, r = floor(i / L.COLS); return [CX(c, r), CZ(r)]; };
const inGrid = (c, r) => c >= 0 && r >= 0 && c < L.COLS && r < L.ROWS;
// なめらかな乱数の場
const hash = (x, y) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); };
const noise = (x, y) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1 + 7, y * 2.1) * .27 + noise(x * 4.3, y * 4.3 + 3) * .15 + noise(x * 8.9, y * 8.9) * .08;
const BASE = { plain: .17, forest: .2, mount: .26, gold: .26 };

const GLSL = `
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3)*.15+vn(p*8.9)*.08; }
vec2 hc(vec2 cr){ return vec2((cr.x-${((L.COLS - 1) / 2).toFixed(1)}+.5*mod(cr.y,2.)-.25)*1.7320508,(cr.y-${((L.ROWS - 1) / 2).toFixed(1)})*1.5); }
vec4 cell(sampler2D t,vec2 cr){ if(cr.x<-.5||cr.y<-.5||cr.x>${L.COLS - .5}||cr.y>${L.ROWS - .5}) return vec4(0.); return texture2D(t,(cr+.5)/vec2(${L.COLS}.,${L.ROWS}.)); }`;

export function createMap(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 1, 160), uT = { value: 0 }; scene.background = new THREE.Color('#9fb3bd'); scene.fog = new THREE.Fog('#a9bac1', 40, 95);
  // 空の環境光
  { const e = new THREE.Scene(), s = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true })), p = s.geometry.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20, k = y > 0 ? [lerp(1.5, .45, sqrt(y)), lerp(1.45, .7, sqrt(y)), lerp(1.35, 1.1, sqrt(y))] : [.28, .3, .3]; c.set(k, i * 3); } s.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); e.add(s); const sun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(30, 25, 18) })); sun.position.set(-9, 11, -6); e.add(sun); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(e, .01).texture; scene.environmentIntensity = .5; }
  const sun = new THREE.DirectionalLight(0xffe6c4, 3.1); sun.position.set(-11, 13, -5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 2, far: 42 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3; scene.add(sun, sun.target);

  // ───── 地形 ─────
  const GW = 168, GH = 212, SX = 17.5, SZ = 21, tex = n => { const d = new Uint8Array(L.COLS * L.ROWS * 4), t = new THREE.DataTexture(d, L.COLS, L.ROWS); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }, tOwn = tex(), tFlag = tex();
  const hd = new Uint8Array(GW * GH * 4), tH = new THREE.DataTexture(hd, GW, GH); tH.magFilter = tH.minFilter = THREE.LinearFilter;
  const geo = new THREE.PlaneGeometry(SX, SZ, GW - 1, GH - 1).rotateX(-PI / 2), bio = new Float32Array(GW * GH * 3); geo.setAttribute('aB', new THREE.BufferAttribute(bio, 3));
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .7 })); land.receiveShadow = true; land.castShadow = true; scene.add(land);
  land.material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tOwn: { value: tOwn }, tFlag: { value: tFlag }, uT });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aB; varying vec3 vB; varying vec3 vW; varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=aB; vW=position; vN2=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; varying vec3 vW; varying vec3 vN2; uniform sampler2D tOwn,tFlag; uniform float uT; float kGlow; ${GLSL}`).replace('#include <map_fragment>', `{
      vec2 p=vW.xz; float n1=fb(p*1.7), n2=fb(p*9.+3.), n3=vn(p*38.); 
      vec3 g=mix(vec3(.118,.150,.050),vec3(.235,.235,.085),smoothstep(.25,.75,n1)); g=mix(g,vec3(.33,.29,.13),smoothstep(.55,.85,fb(p*2.6+11.))*.55); g*=.72+.55*n2; g*=.86+.28*n3;
      vec3 fo=mix(vec3(.045,.070,.028),vec3(.085,.105,.042),n2); vec3 c=mix(g,fo,smoothstep(.25,.7,vB.x+.25*(n2-.5)));
      float sl=1.-vN2.y; vec3 ro=mix(vec3(.17,.155,.14),vec3(.36,.335,.305),n2)*(.75+.5*n3); ro*=.8+.4*smoothstep(.3,.7,vn(vec2(vW.y*16.+n1*4.,p.x*2.)));
      c=mix(c,ro,clamp(smoothstep(.10,.28,sl+.10*(n2-.5))+smoothstep(.42,.72,vW.y+.2*(n1-.5)),0.,1.)*smoothstep(.05,.4,vB.y+vB.z));
      c=mix(c,mix(vec3(.30,.22,.10),vec3(.55,.42,.18),n2)*(.8+.5*n3),vB.z*smoothstep(.35,.65,n2+.1)*.85);
      c=mix(c,vec3(.80,.83,.88),smoothstep(.74,.92,vW.y+.30*(n2-.5))*smoothstep(.55,.25,sl));
      c=mix(mix(vec3(.42,.35,.23),vec3(.52,.45,.31),n3),c,smoothstep(.055,.12,vW.y+.05*(n2-.5))); c*=mix(.35,1.,smoothstep(-.12,.02,vW.y));
      c*=mix(.72,1.06,smoothstep(.34,.56,fb(p*.16+vec2(uT*.012,uT*.006)))); // 雲の影
      // 六角形のマス
      float r0=floor(p.y/1.5+${((L.ROWS - 1) / 2).toFixed(1)}); vec2 C[8]; float D[8]; int b=0; float bd=1e9; int k=0;
      for(int a=0;a<4;a++){ float r=r0-1.+float(a); float c0=floor(p.x/1.7320508+${((L.COLS - 1) / 2 + .25).toFixed(2)}-.5*mod(r,2.)); for(int q=0;q<2;q++){ C[k]=vec2(c0+float(q),r); vec2 e=p-hc(C[k]); D[k]=dot(e,e); if(D[k]<bd){bd=D[k];b=k;} k++; } }
      vec4 me=cell(tOwn,C[b]), fl=cell(tFlag,C[b]); float e0=9., eo=9.; for(int j=0;j<8;j++){ if(j==b) continue; float e=(D[j]-D[b])/3.4641; e0=min(e0,e); vec4 o=cell(tOwn,C[j]); if(distance(o,me)>.02) eo=min(eo,e); }
      bool in1=C[b].x>-.5&&C[b].y>-.5&&C[b].x<${L.COLS - .5}&&C[b].y<${L.ROWS - .5}; float aa=fwidth(e0)+.002; kGlow=0.;
      if(in1){ c=mix(c,c*.70+.05,(1.-smoothstep(.006,.006+aa*1.5,e0))*.55);
        if(me.a>.1){ vec3 oc=pow(me.rgb,vec3(2.2)); c=mix(c,c*.72+oc*.34,.55*(1.-smoothstep(.05,.62,eo))+.10); float ln=smoothstep(.022-aa,.022+aa,eo)*(1.-smoothstep(.072-aa,.072+aa,eo)); c=mix(c,oc*1.15+.015,ln); kGlow+=ln*.06; }
        vec2 q=p-hc(C[b]); float pulse=.62+.38*sin(uT*2.6);
        if(fl.r>.5){ float rg=abs(length(q)-.25); float w=fwidth(length(q)); float a=1.-smoothstep(.014,.014+w,rg); vec2 aq=abs(q); float pl=1.-smoothstep(.014,.014+w,min(max(aq.x-.10,aq.y),max(aq.y-.10,aq.x))); float in2=1.-smoothstep(.012,.012+aa,abs(e0-.085)); float al=max(max(a,pl),in2*.55)*pulse; c=mix(c,vec3(1.,.97,.88),al); kGlow+=al*.8; }
        if(fl.g>.5){ float al=1.-smoothstep(.055,.055+aa,abs(e0-.05)); c=mix(c,vec3(1.,.95,.82),al); kGlow+=al*1.1; c*=1.12; } }
      diffuseColor.rgb=c; }`).replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,diffuseColor.rgb*1.6,clamp(kGlow,0.,1.)*.8);\n#include <opaque_fragment>');
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(150, 150, 1, 1).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b4554, roughness: .16, envMapIntensity: .9 })); sea.receiveShadow = true; scene.add(sea);
  sea.material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tH: { value: tH }, uT }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D tH; uniform float uT; ${GLSL}`).replace('#include <map_fragment>', `{ vec2 uv=vW.xz/vec2(${SX.toFixed(1)},${SZ.toFixed(1)})+.5; float h=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?0.:texture2D(tH,uv).r; float sh=smoothstep(.02,.5,h); vec3 c=mix(vec3(.016,.060,.085),vec3(.07,.24,.25),sh); c=mix(c,vec3(.16,.34,.31),smoothstep(.35,.52,h)); float f=vn(vW.xz*7.+uT*.35)*.6+vn(vW.xz*17.-uT*.5)*.4; float w=sin((h*26.)-uT*1.3+f*3.); c=mix(c,vec3(.72,.78,.76),smoothstep(.55,.95,w*f*1.6)*smoothstep(.34,.52,h)*.55); diffuseColor.rgb=c; }`)
      .replace('#include <normal_fragment_maps>', `{ vec2 p=vW.xz; float e=.05; vec2 o=vec2(uT*.11,uT*.07); float a=fb(p*2.2+o)+.5*fb(p*5.1-o*1.7), b=fb((p+vec2(e,0.))*2.2+o)+.5*fb((p+vec2(e,0.))*5.1-o*1.7), d=fb((p+vec2(0.,e))*2.2+o)+.5*fb((p+vec2(0.,e))*5.1-o*1.7); vec3 wn=normalize(vec3(-(b-a)/e*.085,1.,-(d-a)/e*.085)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`);
  };
  let tiles = null; const ter = (c, r) => inGrid(c, r) ? tiles[r * L.COLS + c] : null;
  function field(x, z) { // 高さと、森・岩・金の割合
    const r0 = floor(z / 1.5 + (L.ROWS - 1) / 2 + .5); let S = 0, H = 0, f = 0, k = 0, g = 0, pk = 0;
    for (let r = r0 - 1; r <= r0 + 1; r++) { const c0 = floor(x / Q3 + (L.COLS - 1) / 2 + .25 - .5 * (((r % 2) + 2) % 2) + .5); for (let c = c0 - 1; c <= c0 + 1; c++) { const d = hypot(x - CX(c, r), z - CZ(r)), w = exp(-d * d * 2.4), t = ter(c, r); S += w; if (!t) { H += w * -.42; continue; } H += w * BASE[t.ter]; if (t.ter === 'forest') f += w; if (t.ter === 'mount') { k += w; pk += max(0, 1 - d / .98) ** 1.25 * 1.02; } if (t.ter === 'gold') { g += w; pk += max(0, 1 - d / .8) * .2; } } }
    const n = fbm(x * 1.5 + 5, z * 1.5), q = fbm(x * 3.2, z * 3.2 + 9), rid = 1 - abs(2 * fbm(x * 2.1 + 3, z * 2.1) - 1) * 1.6; let h = H / S + (n - .5) * .12; if (h < .1) h += (q - .5) * .1; h += pk * (.55 + .75 * rid * q * 1.6) + pk * (q - .5) * .55; return [h, f / S, k / S, g / S];
  }
  function terrain() {
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), F = field(x, z); p.setY(i, F[0]); bio[i * 3] = F[1]; bio[i * 3 + 1] = F[2]; bio[i * 3 + 2] = F[3]; hd[i * 4] = clamp((F[0] + .42) / .84, 0, 1) * 255; hd[i * 4 + 3] = 255; }
    p.needsUpdate = true; geo.attributes.aB.needsUpdate = true; geo.computeVertexNormals(); geo.attributes.normal.needsUpdate = true; tH.needsUpdate = true;
  }
  const hAt = (x, z) => max(.02, field(x, z)[0]);

  // ───── 建物と木(基本の形を並べて作る) ─────
  const prism = (() => { const g = new THREE.BufferGeometry(), v = [[-.5, 0, .5], [.5, 0, .5], [.5, 1, 0], [-.5, 1, 0], [-.5, 0, -.5], [.5, 0, -.5]], F = [[0, 1, 2], [0, 2, 3], [5, 4, 3], [5, 3, 2], [4, 0, 3], [1, 5, 2]]; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(F.flat().flatMap(i => v[i])), 3)); g.computeVertexNormals(); return g; })();
  const pine = (() => { const P = [], C = []; const add = (g, c0, c1) => { const q = g.toNonIndexed(), p = q.attributes.position; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); const k = clamp(hypot(p.getX(i), p.getZ(i)) * 3, 0, 1); C.push(...c0.map((a, j) => a + (c1[j] - a) * k)); } }; add(new THREE.CylinderGeometry(.04, .06, .3, 5).translate(0, .12, 0), [.16, .1, .06], [.16, .1, .06]); [[.34, .5, .42], [.27, .46, .68], [.18, .42, .94]].forEach(([r, h, y]) => add(new THREE.ConeGeometry(r, h, 8).translate(0, y, 0), [.035, .065, .03], [.10, .15, .06])); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); g.computeVertexNormals(); return g; })();
  const leaf = (() => { const P = [], C = [], r = rng(9); const add = (g, c) => { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); const k = .55 + clamp(p.getY(i), 0, 1) * .6; C.push(...c.map(v => v * k)); } }; add(new THREE.CylinderGeometry(.035, .05, .4, 5).translate(0, .18, 0), [.2, .13, .08]); for (let i = 0; i < 5; i++) { const g = new THREE.IcosahedronGeometry(.2 + r() * .1, 1); g.translate((r() - .5) * .34, .5 + r() * .25, (r() - .5) * .34); add(g, [.11 + r() * .04, .16 + r() * .03, .05]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); g.computeVertexNormals(); return g; })();
  const wallMat = new THREE.MeshStandardMaterial({ roughness: .85 }); wallMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNo;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(instanceMatrix*vec4(position,1.)).xyz; vNo=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vNo; ${GLSL}`).replace('#include <color_fragment>', '#include <color_fragment>\n{ float t=abs(vNo.x)>.5?vW.z:vW.x; vec2 g=vec2(fract(t/.052),fract(vW.y/.066)); float w=step(.34,g.x)*step(g.x,.66)*step(.3,g.y)*step(g.y,.78)*step(abs(vNo.y),.4); diffuseColor.rgb*=.86+.28*vn(vW.xz*40.+vW.y*31.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.045,.045),w*.72); }'); };
  const stoneMat = new THREE.MeshStandardMaterial({ roughness: .8 }), goldMat = new THREE.MeshStandardMaterial({ roughness: .28, metalness: 1 }), plantMat = new THREE.MeshStandardMaterial({ roughness: .95, vertexColors: true, envMapIntensity: .5 });
  const KIT = { box: [new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), wallMat, 1400], roof: [prism, stoneMat, 1000], cyl: [new THREE.CylinderGeometry(.5, .54, 1, 14).translate(0, .5, 0), stoneMat, 700], cone: [new THREE.ConeGeometry(.5, 1, 14).translate(0, .5, 0), stoneMat, 500], gold: [new THREE.ConeGeometry(.5, 1, 8).translate(0, .5, 0), goldMat, 260], orb: [new THREE.SphereGeometry(.5, 12, 8), goldMat, 260], pine: [pine, plantMat, 1400], leaf: [leaf, plantMat, 700] }, K = {};
  for (const k in KIT) { const [g, m, n] = KIT[k]; const q = K[k] = new THREE.InstancedMesh(g, m, n); q.setColorAt(0, new THREE.Color()); q.count = 0; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; scene.add(q); }
  const mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), vp = new THREE.Vector3(), vs = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  function put(k, x, y, z, sx, sy, sz, rot = 0, c = '#fff', j = 0) { const q = K[k]; if (q.count >= KIT[k][2]) return; mtx.compose(vp.set(x, y, z), qt.setFromAxisAngle(up, rot), vs.set(sx, sy, sz)); q.setMatrixAt(q.count, mtx); col.set(c); if (j) col.offsetHSL((j - .5) * .03, 0, (j - .5) * .09); q.setColorAt(q.count++, col); }
  const ROOFS = ['#6b3b2c', '#5f352a', '#754833', '#57402f'];
  function house(x, z, rot, s, r, roof) { const y = hAt(x, z) - .03, w = (.15 + r() * .06) * s, d = (.11 + r() * .03) * s, h = (.11 + r() * .05) * s; put('box', x, y, z, w, h + .03, d, rot, '#a89a80', r()); put('roof', x, y + h + .03, z, w * 1.16, h * .72, d * 1.3, rot, roof || ROOFS[floor(r() * 4)], r()); if (r() < .4) put('box', x + cos(rot) * w * .28, y + h, z - sin(rot) * w * .28, .022 * s, h * .8, .022 * s, rot, '#7d7268'); }
  function tower(x, y, z, r, h, stone, roof, tip) { put('cyl', x, y, z, r * 2, h, r * 2, 0, stone, .5); put('cyl', x, y + h * .93, z, r * 2.3, h * .09, r * 2.3, 0, stone, .7); put('cone', x, y + h * 1.0, z, r * 2.35, r * 3.6, r * 2.35, 0, roof, .5); if (tip) put('gold', x, y + h + r * 3.3, z, .018, .09, .018, 0, tip); }
  function castle(x, z, lv, stone, roof, tip) {
    const y = hAt(x, z) - .05, s = .98 + lv * .022, w = .30 * s, h = (.22 + lv * .034) * s, N = 6, R = .60; if (lv >= 3) put('cyl', x, y, z, R * 2.06, .075, R * 2.06, 0, '#6f6656', .5); else put('cyl', x, y, z, .78, .075, .7, 0, '#766c5a', .5);
    const y1 = y + .07; put('box', x, y1, z, w * 1.25, h * .8, w * 1.05, 0, stone, .6); put('box', x, y1, z - w * .2, w * .78, h * 1.5, w * .7, 0, stone, .8); put('roof', x, y1 + h * 1.5, z - w * .2, w * .9, h * .5, w * .84, 0, roof, .5); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) tower(x + a * w * .66, y1, z + b * w * .55, .042 * s, h * (b < 0 ? 1.35 : 1.05), stone, roof, tip);
    if (lv >= 3) for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, a2 = a + 2 * PI / N, x1 = x + sin(a) * R, z1 = z + cos(a) * R, x2 = x + sin(a2) * R, z2 = z + cos(a2) * R; tower(x1, y, z1, .05, .2 + lv * .012, stone, roof, lv > 5 && tip); put('box', (x1 + x2) / 2, y, (z1 + z2) / 2, hypot(x2 - x1, z2 - z1), .17, .035, -Math.atan2(z2 - z1, x2 - x1), stone, .4); }
    if (lv >= 5) tower(x, y1, z - w * .2, .07 * s, h * 2.3, stone, roof, tip); if (lv >= 7) { tower(x - w * 1.15, y1, z - w * .3, .055 * s, h * 1.75, stone, roof, tip); tower(x + w * 1.15, y1, z - w * .3, .055 * s, h * 1.75, stone, roof, tip); } if (lv >= 9) { tower(x, y1, z - w * .95, .08 * s, h * 2.9, stone, roof, tip); put('orb', x, y1 + h * 2.9 + .36, z - w * .95, .08, .08, .08, 0, tip); }
  }
  const dull = c => '#' + col.set(c).lerp(new THREE.Color('#2e2622'), .42).getHexString();
  function village(i, lv, mount, roof) { const [cx, cz] = center(i), r = rng(i * 97 + 13), n = [0, 6, 11, 17][lv]; for (let k = 0; k < n; k++) { const a = k * 2.4 + r() * .5, R = mount ? .52 + r() * .22 : sqrt((k + .5) / n) * .62; const x = cx + sin(a) * R, z = cz + cos(a) * R * (mount ? 1 : .95); house(x, z, r() * PI, lv > 2 ? 1.12 : 1, r, roof); } if (!mount) { const y = hAt(cx, cz) - .03; if (lv >= 2) { put('box', cx, y, cz, .15, .22, .15, .3, '#aa9d86'); put('cone', cx, y + .22, cz, .2, .26, .2, 0, '#46505f'); put('gold', cx, y + .47, cz, .016, .07, .016, 0, '#e6c070'); } if (lv >= 3) { put('box', cx + .2, y, cz, .26, .15, .13, .3, '#aa9d86'); put('roof', cx + .2, y + .15, cz, .28, .1, .17, .3, '#46505f'); } } }

  let sig = '', gid = null;
  function sync(G, sel, flags) { // 状態が変わったときだけ作り直す
    if (gid !== G.tiles) { gid = G.tiles; tiles = G.tiles; terrain(); sig = ''; }
    const s = G.tiles.map(t => `${t.own},${t.lv},${t.prog},${t.chest}`).join('|') + (flags || []).join() + G.castle + G.nations.map(n => n.alive + '' + n.foe).join(); const o = tOwn.image.data, f = tFlag.image.data;
    G.tiles.forEach((t, i) => { col.set(t.own === 0 ? '#d8ac3c' : t.own > 0 ? G.nations[t.own - 1].color : '#000'); const own = t.own >= 0 && t.prog >= 100; const id = t.own === 0 ? 1 : G.nations[t.own - 1]?.emp ? 2 : t.own + 2; o.set(own ? [...['r', 'g', 'b'].map(k => Math.round(Math.pow(col[k], 1 / 2.2) * 255)), 120 + id * 8] : [0, 0, 0, 0], i * 4); f.set([flags && flags.includes(i) ? 255 : 0, i === sel ? 255 : 0, 0, 255], i * 4); }); tOwn.needsUpdate = tFlag.needsUpdate = true;
    if (s === sig) return; sig = s; for (const k in K) K[k].count = 0;
    G.tiles.forEach((t, i) => {
      const [cx, cz] = center(i), r = rng(i * 131 + 7), cap = G.nations.findIndex(n => n.cap === i), town = t.prog >= 100 && t.own >= 0, home = i === L.HOME;
      const trees = { forest: 30, plain: 5, mount: 9, gold: 3 }[t.ter]; for (let k = 0; k < trees; k++) { const a = r() * 2 * PI, R = sqrt(r()) * .92, x = cx + sin(a) * R, z = cz + cos(a) * R, v = r(), w = r(); if ((town || cap >= 0 || home) && R < .70) continue; if (t.ter === 'mount' && R < .6) continue; if (R < .36 && flags && flags.includes(i)) continue; const y = field(x, z)[0]; if (y < .09 || y > .62) continue; const S = (t.ter === 'forest' ? .30 : .24) * (.75 + v * .5); put(w < (t.ter === 'plain' ? .25 : .78) ? 'pine' : 'leaf', x, y - .02, z, S, S * (.9 + v * .3), S, v * 6, '#fff', w); }
      if (home) { castle(cx, cz, G.castle, '#a89d89', '#2c3848', '#e6c070'); return; }
      if (cap >= 0) { const n = G.nations[cap], emp = n.emp; if (n.alive) { castle(cx, cz, n.main ? 9 : emp ? 4 : 5, emp ? '#5d5550' : '#a59a86', dull(n.color), emp ? '#b9b0a4' : '#e6c070'); return; } }
      if (town) village(i, clamp(t.lv, 1, 3), t.ter === 'mount', t.own > 0 ? dull(G.nations[t.own - 1].color) : null);
      else if (t.prog > 0) { const y = hAt(cx, cz + .3); for (let k = 0; k < 9; k++) put('box', cx + (k % 3 - 1) * .2, y - .03, cz + .3 + (floor(k / 3) - 1) * .17, .022, .1 + t.prog / 600 * (1 + r()), .022, 0, '#a58a63'); put('box', cx, y - .03, cz + .3, .5, .05, .42, 0, '#a99c86'); }
      if (t.chest && t.own !== 0) { const x = cx + .32, z = cz + .36, y = hAt(x, z); put('box', x, y - .01, z, .15, .07, .1, .4, '#6b4526'); put('cyl', x, y + .055, z, .15, .05, .105, .4, '#7a4f2b'); put('orb', x + .025, y + .07, z + .052, .035, .035, .035, 0, '#f0cf7e'); }
      if (t.ter === 'gold') for (let k = 0; k < 9; k++) { const a = r() * 6.28, R = .15 + r() * .5, x = cx + sin(a) * R, z = cz + cos(a) * R; put('orb', x, field(x, z)[0] + .01, z, .05 + r() * .06, .05 + r() * .05, .05 + r() * .06, r() * 6, '#dcae4e'); }
    });
    for (const k in K) { K[k].instanceMatrix.needsUpdate = true; K[k].instanceColor.needsUpdate = true; } renderer.shadowMap.needsUpdate = true;
  }

  // ───── カメラ ─────
  let W = 1, H = 1, pad = [0, 0]; const view = { x: 0, z: 1, w: 8.6, tx: 0, tz: 1, tw: 8.6 }, PITCH = .93, v3 = new THREE.Vector3();
  const halfTan = () => Math.tan(cam.fov * PI / 360), dist = () => view.w / (2 * halfTan() * cam.aspect);
  function lim() { view.tw = clamp(view.tw, 5, max(15.5, 15.5 * cam.aspect)); const hw = max(0, 7.2 - view.tw / 2), vh = view.tw / cam.aspect / sin(PITCH) * (1 - (pad[0] + pad[1]) / H), hz = max(0, 9.2 - vh / 2); view.tx = clamp(view.tx, -hw, hw); view.tz = clamp(view.tz, -hz - .5, hz + .8); }
  function place() { const D = dist(), off = ((pad[0] - pad[1]) / 2) / H * view.w / cam.aspect / sin(PITCH); const z = view.z - off; cam.position.set(view.x, sin(PITCH) * D, z + cos(PITCH) * D); cam.lookAt(view.x, 0, z); cam.near = max(1, D - 26); cam.far = D + 70; scene.fog.near = D + 6; scene.fog.far = D + 48; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  const api = {
    scene, cam, center, sync, view,
    resize(w, h, top, bottom) { W = w; H = h; pad = [top, bottom]; cam.aspect = w / h; if (w > h) view.tw = max(view.tw, 13 * min(1.6, w / h)); lim(); view.w = view.tw; place(); },
    update(dt) { uT.value += dt; const k = min(1, dt * 9); view.x += (view.tx - view.x) * k; view.z += (view.tz - view.z) * k; view.w += (view.tw - view.w) * k; place(); },
    pan(dx, dy) { const u = view.w / W; view.tx -= dx * u; view.tz -= dy * u / sin(PITCH); lim(); view.x = view.tx; view.z = view.tz; },
    zoom(f) { view.tw *= f; lim(); }, focus(i, w) { [view.tx, view.tz] = center(i); if (w) view.tw = w; lim(); },
    setPad(a, b) { pad = [a, b]; lim(); },
    screen(i, h = .2) { const [x, z] = Array.isArray(i) ? i : center(i); v3.set(x, h, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H]; },
    height: i => hAt(...center(i)),
    pick(px, py) { v3.set(px / W * 2 - 1, 1 - py / H * 2, .5).unproject(cam).sub(cam.position); const t = (.22 - cam.position.y) / v3.y, x = cam.position.x + v3.x * t, z = cam.position.z + v3.z * t; let b = -1, bd = 1.05; for (let i = 0; i < L.COLS * L.ROWS; i++) { const c = center(i), d = hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; b = i; } } return b; },
  };
  return api;
  function lerp(a, b, t) { return a + (b - a) * t; }
}
