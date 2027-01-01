// リアルな3Dの顔。土台はMakeHuman(CC0)のデータ。表情モーフ + つまみの影響場(GPU)で変形する。
import * as THREE from './vendor/three.min.js';
import { makeHair, makeCrown, hairMaterial } from './hair.js';
const { sin, cos, PI, sqrt, exp, abs, max, min, hypot, atan2 } = Math;
export const clamp = (v, a, b) => max(a, min(b, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ───── つまみ: 名前, 表示名, x, y, z, 影響半径, 最大の引き, 左右ペア, 影響場の倍率(残りは表情モーフが受けもつ) ─────
const H = [
  ['browIn', '眉頭', .17, -.27, 1.27, .17, .34, 1, .55], ['browOut', '眉尻', .6, -.22, 1.1, .2, .42, 1, .8],
  ['eyeUp', '上まぶた', .4, -.27, 1.24, .14, .3, 1, .28], ['eyeLow', '下まぶた', .4, -.47, 1.2, .13, .26, 1, .35], ['eyeOut', '目尻', .6, -.38, 1.08, .15, .32, 1, .75],
  ['cheek', 'ほほ', .68, -.85, .95, .32, .5, 1, .8], ['ear', '耳', 1.1, -.35, 0, .34, .8, 1, 1],
  ['corner', '口角', .26, -1.27, 1.17, .16, .4, 1, .55], ['jaw', 'エラ', .7, -1.2, .45, .36, .5, 1, .8],
  ['hairS', '髪', 1.05, -.05, .25, .5, .85, 1, 1], ['fringe', '前髪', 0, .42, 1.32, .36, .6, 0, 1],
  ['nose', '鼻', 0, -.85, 1.5, .24, .8, 0, 1], ['lipUp', '上くちびる', 0, -1.18, 1.38, .13, .26, 0, .6], ['lipLow', '下くちびる', 0, -1.38, 1.36, .16, .46, 0, .25],
  ['chin', 'アゴ', 0, -1.62, 1.1, .34, .75, 0, 1], ['crown', '王冠', 0, 1.02, .75, .5, .7, 0, 1],
];
export const HANDLES = [];
for (const [n, jp, x, y, z, sig, mx, pair, k] of H) for (const sd of pair ? [1, -1] : [0]) HANDLES.push({ id: n + (sd > 0 ? 'R' : sd < 0 ? 'L' : ''), n, jp, sd, p: [x * (sd || 1), y, z], sig, max: mx, k });
HANDLES.forEach(h => h.mate = h.sd ? HANDLES.findIndex(o => o.n === h.n && o.sd === -h.sd) : -1);
export const IX = Object.fromEntries(HANDLES.map((h, i) => [h.id, i]));
const NH = HANDLES.length, zOf = (h, l) => h.n === 'nose' ? 1.15 * l : 0; // 鼻は引いたぶん前に高くなる
// 顔立ちの仕上げ: 目は大きく、鼻すじは細く、くちびるは小さめ、アゴ先はすっきり(k: 0=メンズ 1=ガールズ)
function refine(b, n, k) {
  const g = (x, w) => exp(-(x / w) * (x / w));
  for (let i = 0; i < n; i++) {
    const q = i * 3, sd = b[q] < 0 ? -1 : 1; let x = abs(b[q]), y = b[q + 1], z = b[q + 2]; if (z < .2 || y < -2.1 || y > .1) continue; const fr = sm(.45, .9, z);
    const ex = x - .41, ey = y + .375, f = g(ex, .27) * g(ey, .17) * fr; y += ey * (.24 - .05 * k) * f; x += ex * .11 * f;
    const nf = g(y + .86, .15) * g(x, .26) * sm(.9, 1.15, z); x *= 1 - (.25 - .07 * k) * nf; z += .03 * g(x, .07) * g(y + .6, .17) * fr;
    const m = y + 1.275, lf = g(x, .32) * g(m, .15) * fr; y -= m * (.15 - .07 * k) * lf; x *= 1 - .05 * lf;
    const j = sm(-.8, -1.4, y) * (1 - sm(-1.72, -2.05, y)); x *= 1 - (.05 + .02 * k) * j;
    b[q] = x * sd; b[q + 1] = y; b[q + 2] = z;
  }
}
// パーツごとの効き方
const TUNE = {
  skin: () => 1, suit: () => 0,
  hair: n => ({ browIn: .15, browOut: .15, eyeUp: .2, eyeLow: .2, eyeOut: .2, corner: .2, ear: .35, hairS: 1.15, fringe: 1.15, crown: .45 }[n] ?? .7),
  brow: n => ({ eyeUp: .2, eyeLow: 0, fringe: 0, hairS: 0 }[n] ?? 1), lash: () => 1, eye: n => ({ eyeUp: 0, eyeLow: 0, browIn: 0, browOut: 0, eyeOut: .3, cheek: .5, nose: .4 }[n] ?? .6),
  teeth: n => ({ nose: 0, cheek: .2, jaw: .2 }[n] ?? .8), crown: n => ({ crown: 1, fringe: .3, hairS: .15 }[n] ?? .3),
};
const skinTune = n => n === 'hairS' || n === 'fringe' || n === 'crown' ? .12 : 1;

// ───── 変形シェーダー ─────
export const field = { hP: { value: HANDLES.map(h => new THREE.Vector4(...h.p, 1 / (h.sig * h.sig))) } };
export const DEFORM = `
uniform vec4 hP[${NH}]; uniform vec3 hD[${NH}]; uniform float hK[${NH}];
void kaoDeform(inout vec3 p, inout vec3 n, inout vec3 t){
  vec3 q=p; mat3 J=mat3(1.);
  for(int i=0;i<${NH};i++){ vec3 d=hD[i]*hK[i]; if(dot(d,d)<1e-7) continue; vec3 r=q-hP[i].xyz; r.z*=.8; float w=exp(-dot(r,r)*hP[i].w); if(w<.004) continue; p+=w*d; r.z*=.8; J+=outerProduct(d,-2.*hP[i].w*w*r); }
  n=normalize(transpose(inverse(J))*n); t=normalize(J*t);
}`;
export function deformable(mat, tune, hD, key, extra) { // 材質に変形を仕込む
  const hK = { value: new Float32Array(HANDLES.map(h => tune(h.n) )) };
  mat.onBeforeCompile = s => {
    s.uniforms.hP = field.hP; s.uniforms.hD = hD; s.uniforms.hK = hK;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + DEFORM);
    if (!mat.isMeshDepthMaterial) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 kP=position, kN=normal, kT=vec3(1.,0.,0.); kaoDeform(kP,kN,kT); vec3 objectNormal=kN;\n#ifdef USE_TANGENT\nvec3 objectTangent=tangent.xyz;\n#endif').replace('#include <begin_vertex>', 'vec3 transformed=kP;');
    else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 kP=position, kN=vec3(0.,0.,1.), kT=vec3(1.,0.,0.); kaoDeform(kP,kN,kT); vec3 transformed=kP;');
    if (extra) extra(s);
  };
  mat.customProgramCacheKey = () => key; return mat;
}
const depthMat = (tune, hD, key, map) => deformable(new THREE.MeshDepthMaterial(Object.assign({ depthPacking: THREE.RGBADepthPacking }, map)), tune, hD, 'd' + key);

// ───── 生え際(hair.js と共用) ─────
export const HAIRLINE = `float sq(float x){return x*x;} float hairline(vec3 p){ float a=abs(atan(p.x,p.z+.05)); float y=mix(.5,.44,smoothstep(.0,.6,a)); y=mix(y,-.05,smoothstep(.62,1.12,a)); y=mix(y,-.02,smoothstep(1.2,1.5,a)); y=mix(y,-.95,smoothstep(1.65,2.1,a)); return p.y-y; }`;

// ───── 肌 ─────
const SSS = s => s.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  /void RE_Direct_Physical\([\s\S]*?\n}\n/, `void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float nl=dot(geometryNormal,directLight.direction); vec3 W=vec3(.40,.17,.12); vec3 wrap=clamp((vec3(nl)+W)/(1.+W),0.,1.); wrap*=wrap*(3.-2.*wrap)*.35+.65;
  float dotNL=saturate(nl); vec3 irradiance=dotNL*directLight.color;
  #ifdef USE_CLEARCOAT
    float dotNLcc=saturate(dot(geometryClearcoatNormal,directLight.direction)); clearcoatSpecularDirect+=dotNLcc*directLight.color*BRDF_GGX_Clearcoat(directLight.direction,geometryViewDir,geometryClearcoatNormal,material);
  #endif
  PhysicalMaterial m2=material; m2.roughness=min(1.,material.roughness*1.7);
  reflectedLight.directSpecular+=irradiance*(BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material)*.55+BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,m2)*.65);
  reflectedLight.directDiffuse+=wrap*directLight.color*BRDF_Lambert(material.diffuseContribution);
}
`));
export const MAKEUPS = [
  { name: '素肌', lip: '#b9776f', lipIn: '#9c5552', lipA: .35, shadow: '#b98a78', shA: .0, liner: .25, blush: 0, bag: .5, gloss: .42, tone: [1.03, 1.03, 1.05], lash: 0 },
  { name: 'ナチュラル', lip: '#cb7068', lipIn: '#a83c3c', lipA: .58, shadow: '#d99a7c', shA: .35, liner: .55, blush: .3, bag: .8, gloss: .22, tone: [1.04, 1.01, 1], lash: 0 },
  { name: 'スモーキー', lip: '#a85a52', lipIn: '#8e3d3c', lipA: .7, shadow: '#4b3138', shA: .85, liner: 1, blush: .1, bag: .55, gloss: .34, tone: [1, .99, 1.02], lash: 1 },
  { name: 'ステージ', lip: '#d8344a', lipIn: '#a8142c', lipA: .88, shadow: '#b4586a', shA: .7, liner: 1, blush: .4, bag: 1, gloss: .14, tone: [1.05, 1.01, 1.02], lash: 1 },
];
function skinMaterial(tex, pore, hD, U) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex, normalMap: pore, roughness: .43, specularIntensity: .85, envMapIntensity: .8, sheen: .0 }); m.normalScale.set(.55, .55);
  return deformable(m, skinTune, hD, 'skin', s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aM; varying vec4 vM; varying vec3 vR;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvM=aM; vR=position;`).replace('#include <uv_vertex>', '#include <uv_vertex>').replace('vec3 transformed=kP;', 'vec3 transformed=kP; vM=aM; vR=position;');
    s.fragmentShader = SSS(s.fragmentShader).replace('#include <common>', `#include <common>\n${HAIRLINE}
      varying vec4 vM; varying vec3 vR; uniform vec3 uLip,uLipIn,uShadow,uTone,uHair; uniform float uLipA,uShA,uLiner,uBlush,uBag,uGloss,uScalp,uPale; float kLip,kWet;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c=diffuseColor.rgb; float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,.74); c=pow(c,vec3(.80)); c*=vec3(1.05,1.005,.985)*uTone; c=mix(c,vec3(.93,.90,.91),uPale);
        float ax=abs(vR.x); float ey=vR.y+.38; float front=smoothstep(.5,.9,vR.z);
        float bl=exp(-(sq((ax-.58)/.24)+sq((vR.y+.78)/.17)))*front; c=mix(c,c*vec3(1.06,.72,.72),bl*(.22+uBlush)*.75);
        float ns=exp(-(sq(vR.x/.14)+sq((vR.y+.86)/.13)))*front; c*=mix(vec3(1.),vec3(1.02,.93,.92),ns*.6);
        c*=mix(vec3(1.),vec3(1.0,.90,.87),exp(-sq((vR.y+1.27)/.16)-sq(ax/.36))*front*.35);
        float nz=smoothstep(1.0,1.16,vR.z); // 鼻すじのシェーディングとハイライト
        c*=mix(vec3(1.),vec3(.80,.70,.67),exp(-sq((ax-.135)/.05))*smoothstep(-.92,-.72,vR.y)*smoothstep(-.28,-.42,vR.y)*front*.72);
        c*=mix(vec3(1.),vec3(.80,.68,.65),exp(-sq((ax-.19)/.07)-sq((vR.y+.33)/.09))*front*.45);
        c=mix(c,min(c*1.13,vec3(1.)),exp(-sq(vR.x/.038))*smoothstep(-.88,-.74,vR.y)*smoothstep(-.34,-.48,vR.y)*nz*.5);
        c*=mix(vec3(1.),vec3(.88,.79,.76),exp(-sq((ax-.86)/.14)-sq((vR.y+1.06)/.26))*.5);
        c*=mix(vec3(1.),vec3(.86,.76,.74),exp(-sq(ax/.16)-sq((vR.y+1.47)/.035))*front*.45);
        float up=smoothstep(.0,.05,vM.w-vM.z); // 上まぶた側
        float du=vM.z, dl=vM.w;
        float sh=exp(-pow(du/.145,3.))*up; float outer=smoothstep(.25,.62,ax); c=mix(c,mix(c*uShadow*1.3,uShadow,.55),sh*uShA*(.62+.38*outer));
        c=mix(c,c*vec3(.86,.74,.72),exp(-sq(dl/.05))*(1.-up)*.28);
        c=mix(c,uShadow*.9,exp(-sq(dl/.045))*(1.-up)*(.35+.65*outer)*uShA*.75);
        float bag=exp(-sq((dl-.058)/.030))*(1.-up)*front; c=mix(c,min(c*1.16,vec3(1.)),bag*uBag*.6); c*=1.-exp(-sq((dl-.112)/.018))*(1.-up)*front*uBag*.10*smoothstep(.56,.4,ax)*smoothstep(.2,.3,ax);
        c*=1.-exp(-sq((du-.062)/.010))*up*smoothstep(.2,.28,ax)*.30; // 二重の線
        float wing=smoothstep(.022,.006,abs((vR.y+.372)-(ax-.56)*.40))*smoothstep(.52,.56,ax)*smoothstep(.72,.62,ax)*step(.7,vR.z);
        float ln=max(smoothstep(.014+.022*uLiner,.004+.018*uLiner,du)*up,wing*step(.5,uLiner)); c=mix(c,vec3(.045,.03,.03),ln*clamp(uLiner+.25,.0,1.)*.95);
        c=mix(c,vec3(.10,.06,.055),smoothstep(.012,.0,dl)*(1.-up)*outer*uLiner*.5);
        kLip=smoothstep(-.010,.014,vM.y); float in1=smoothstep(.02,.085,vM.y); vec3 lc=mix(uLip,uLipIn,in1); vec3 nat=c*vec3(.93,.66,.64); c=mix(c,mix(nat,lc,uLipA),kLip);
        c=mix(c,vec3(.16,.03,.035),smoothstep(.10,.16,vM.y));
        float hl=hairline(vR); c=mix(c,mix(c*.5,uHair*.55,.8),smoothstep(-.02,.16,hl)*uScalp);
        kWet=smoothstep(.012,.0,min(du,dl));
        diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; { float tz=exp(-(sq(vR.x/.2)))*step(.6,vR.z); roughnessFactor-=tz*.07; roughnessFactor=mix(roughnessFactor,uGloss,kLip*.9); roughnessFactor=mix(roughnessFactor,.16,kWet*.6); roughnessFactor=mix(roughnessFactor,.8,smoothstep(0.,.1,hairline(vR))*uScalp); }`)
      .replace('#include <aomap_fragment>', `{ float a=clamp(vM.x*1.15,0.,1.); vec3 ac=pow(vec3(a),vec3(.86,1.08,1.14)); reflectedLight.indirectDiffuse*=ac; reflectedLight.directDiffuse*=mix(vec3(1.),ac,.72); reflectedLight.indirectSpecular*=a*a; reflectedLight.directSpecular*=mix(1.,a,.8); }`);
  });
}
const LASH = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('vec3 transformed=kP;', 'vec3 transformed=kP; vR=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=mix(.42,1.,smoothstep(-.42,-.38,vR.y));'); };
// ───── 目 ─────
function eyeMaterial(hD, U, sd) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .09, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: .75, specularIntensity: .5 });
  return deformable(m, TUNE.eye, hD, 'eye', s => {
    Object.assign(s.uniforms, U, { uC: U['uC' + sd], uSc: U['uSc' + sd] });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying vec3 vR; varying vec3 vVe; uniform mat3 uGaze; uniform vec3 uC; uniform float uSc;')
      .replace('vec3 kP=position, kN=normal', 'vD=position/.193; vR=uC+uGaze*(position+normal*.010*smoothstep(.82,.97,vD.z))*uSc; vec3 kP=vR, kN=uGaze*normal')
      .replace('vec3 transformed=kP;', 'vec3 transformed=kP; vVe=transpose(uGaze)*transpose(mat3(modelViewMatrix))*normalize(-(modelViewMatrix*vec4(kP,1.)).xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vD; varying vec3 vR; varying vec3 vVe; float sq(float x){return x*x;} uniform vec3 uIris; uniform sampler2D tIris; uniform vec3 uC; uniform float uPupil,uRi;`)
      .replace('#include <map_fragment>', `{ vec3 d=normalize(vD); vec3 v=normalize(vVe); float R=uRi; vec2 q=d.xy; float r0=length(q)/R; float dep=.16*smoothstep(1.,.3,r0); q-=v.xy/max(.4,v.z)*dep*.55*R; float r=length(q)/R; float a=atan(q.y,q.x);
        vec3 scl=mix(vec3(.86,.85,.85),vec3(.74,.60,.57),smoothstep(.55,1.0,abs(vD.x))*.55); float inn=-vD.x*sign(uC.x); scl=mix(scl,vec3(.78,.42,.40),smoothstep(.66,.84,inn)*.75); scl*=1.-.10*smoothstep(1.,1.5,r0);
        vec4 t=texture2D(tIris,vec2(a/6.2831853+.5,clamp(r,0.,.99))); vec3 ir=uIris*(.75+2.1*t.r*t.r); ir*=mix(.45,1.55,smoothstep(.45,-.8,q.y/R)); ir+=uIris*.45*exp(-sq((r-.52)/.14))*t.g;
        ir*=smoothstep(1.02,.80,r)*.88+.12; ir=mix(vec3(.008),ir,smoothstep(uPupil,uPupil+.07,r));
        vec3 c=mix(ir,scl,smoothstep(.955,1.045,r0)); c*=mix(1.,.55,smoothstep(1.12,.98,r0)*smoothstep(.9,1.0,r0)*.5);
        float ly=(vR.y-uC.y)/.19; c*=mix(1.,.34,smoothstep(.02,.62,ly)); c*=mix(1.,.72,smoothstep(-.35,-.7,ly)); diffuseColor.rgb=c; }`)
      .replace('#include <opaque_fragment>', `{ vec3 n=normalize(vNormal); vec3 rf=reflect(-normalize(vViewPosition),n); vec2 k=rf.xy/max(.2,rf.z+1.); vec2 b=abs(k-vec2(-.17,.235)); float hl=smoothstep(.095,.075,b.x)*smoothstep(.075,.055,b.y); vec2 b2=abs(k-vec2(.22,-.20)); hl+=.35*smoothstep(.05,.02,length(b2)); float ly=(vR.y-uC.y)/.19; outgoingLight+=vec3(1.05,1.05,1.1)*hl*smoothstep(.75,.35,ly)*1.3; }\n#include <opaque_fragment>`);
  });
}
function canvasTex(w, h, draw, srgb) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function irisTex() { return canvasTex(1024, 128, (g, w, h) => { const im = g.createImageData(w, h); let s = 7; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647; const mk = (n, a) => { const o = Array.from({ length: n }, rn); return x => { const t = x * n, i = t | 0, f = t - i, u = f * f * (3 - 2 * f); return (o[i % n] * (1 - u) + o[(i + 1) % n] * u) * a; }; }; const N1 = mk(220, .55), N2 = mk(70, .4), N3 = mk(420, .3), N4 = mk(34, 1); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = 1 - y / h, u = ((x / w) + sin(r * 9) * .004 + 1) % 1, k = (y * w + x) * 4; const f = N1(u) + N2(u) + N3((u + r * .01) % 1); const cr = .5 + .5 * sin(r * 26 + N4(u) * 7); im.data[k] = clamp((f * .8 + cr * .12) * 255, 0, 255); im.data[k + 1] = clamp(N4(u) * (.5 + f) * 200, 0, 255); im.data[k + 3] = 255; } g.putImageData(im, 0, 0); }); }
function poreTex() { return canvasTex(512, 512, (g, w, h) => { const a = new Float32Array(w * h); let s = 11; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9000; i++) { const x = rn() * w | 0, y = rn() * h | 0, r = 1 + rn() * 1.6, d = .5 + rn() * .5; for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const e = exp(-(j * j + k * k) / (r * r)); a[((y + j + h) % h) * w + (x + k + w) % w] -= e * d; } } for (let i = 0; i < a.length; i++) a[i] += (rn() - .5) * .25; const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (X, Y) => a[((Y + h) % h) * w + (X + w) % w], dx = q(x + 1, y) - q(x - 1, y), dy = q(x, y + 1) - q(x, y - 1), l = hypot(dx, dy, 2.2), k = (y * w + x) * 4; im.data[k] = (-dx / l * .5 + .5) * 255; im.data[k + 1] = (dy / l * .5 + .5) * 255; im.data[k + 2] = (2.2 / l * .5 + .5) * 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); }); }

// ───── データ読みこみ ─────
export let DATA = null;
export async function loadAssets(base, onProgress = () => {}) {
  const files = { json: 'head.json', skin: 'skin.jpg', lashA: 'lashA.png', lashB: 'lashB.png', brow: 'brow.png', teeth: 'teeth.jpg', suit_n: 'suit_n.jpg' }, out = {}, got = {}; const TOTAL = 2038679;
  const img = f => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(Error(f)); i.src = base + f; }); // fetch が使えない場所では img で読む
  await Promise.all(Object.entries(files).map(async ([k, f]) => { let r; try { r = await fetch(base + f); } catch (e) { if (k === 'json') throw e; out[k] = await img(f); return; } if (!r.ok) throw Error(f); const rd = r.body.getReader(), ch = []; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); got[k] = (got[k] || 0) + value.length; onProgress(min(1, Object.values(got).reduce((a, b) => a + b, 0) / TOTAL)); } out[k] = new Blob(ch); }));
  const J = JSON.parse(await out.json.text()), B = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, TY = { i2: Int16Array, u2: Uint16Array, u1: Uint8Array }, rd = r => new TY[r[2]](B, r[0], r[1]);
  const tex = async (b, srgb) => { const t = new THREE.Texture(await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })); t.flipY = false; t.needsUpdate = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const P = {}; for (const [n, p] of Object.entries(J.parts)) { const pos = r => Float32Array.from(rd(r), v => v / 32767 * 4); P[n] = { n: p.n, m: pos(p.m), f: pos(p.f), uv: Float32Array.from(rd(p.uv), v => v / 65535), idx: rd(p.idx), mo: {} }; for (const [k, [i, d, sc]] of Object.entries(p.mo)) P[n].mo[k] = { i: rd(i), d: Float32Array.from(rd(d), v => v / 32767 * sc) }; for (const [k, [a, lo, hi]] of Object.entries(p.at || {})) (P[n].at = P[n].at || {})[k] = Float32Array.from(rd(a), v => lo + v / 255 * (hi - lo)); }
  DATA = { eye: J.eye, parts: P, tex: { skin: await tex(out.skin, 1), lashA: await tex(out.lashA), lashB: await tex(out.lashB), brow: await tex(out.brow), teeth: await tex(out.teeth, 1), suit_n: await tex(out.suit_n), iris: irisTex(), pore: poreTex() } };
  DATA.tex.pore.repeat.set(9, 7); // UVの継ぎ目で法線が割れないよう、同じ位置の頂点を覚えておく
  const s = P.skin, mp = new Map(); s.rep = new Uint32Array(s.n); for (let i = 0; i < s.n; i++) { const k = Math.round(s.m[i * 3] * 4000) + ',' + Math.round(s.m[i * 3 + 1] * 4000) + ',' + Math.round(s.m[i * 3 + 2] * 4000); if (!mp.has(k)) mp.set(k, i); s.rep[i] = mp.get(k); }
  return DATA;
}
function normals(pos, idx, rep) { const n = new Float32Array(pos.length); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ax = pos[b] - pos[a], ay = pos[b + 1] - pos[a + 1], az = pos[b + 2] - pos[a + 2], bx = pos[c] - pos[a], by = pos[c + 1] - pos[a + 1], bz = pos[c + 2] - pos[a + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; for (const k of [a, b, c]) { const r = rep ? rep[k / 3] * 3 : k; n[r] += x; n[r + 1] += y; n[r + 2] += z; } } for (let i = 0; i < n.length; i += 3) { const r = rep ? rep[i / 3] * 3 : i; if (r !== i) { n[i] = n[r]; n[i + 1] = n[r + 1]; n[i + 2] = n[r + 2]; continue; } const l = hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; }

export const EYES = [['ダークブラウン', '#3a1d0e'], ['ヘーゼル', '#6b4320'], ['グレー', '#565d66'], ['アイスブルー', '#3f647f'], ['バイオレット', '#4d3c6b']];

export class Head {
  constructor(cfg = {}) {
    this.cfg = { type: 0, hair: 0, color: 0, makeup: 1, eye: 0, crown: 1, ...cfg }; this.group = new THREE.Group();
    this.hD = { value: HANDLES.map(() => new THREE.Vector3()) };
    this.T = HANDLES.map(() => [0, 0, 0]); this.X = HANDLES.map(() => [0, 0, 0]); this.V = HANDLES.map(() => [0, 0, 0]);
    this.gaze = [0, 0]; this.gz = [0, 0]; this.blink = 0; this.nextBlink = 2; this.t = 0; this.drag = -1; this.w = {}; this.tw = {};
    const c3 = () => ({ value: new THREE.Color() }), f = v => ({ value: v });
    this.U = { uLip: c3(), uLipIn: c3(), uShadow: c3(), uTone: { value: new THREE.Vector3(1, 1, 1) }, uHair: c3(), uLipA: f(.5), uShA: f(0), uLiner: f(0), uBlush: f(0), uBag: f(0), uGloss: f(.3), uScalp: f(1), uPale: f(0) };
    this.E = { uGaze: { value: new THREE.Matrix3() }, uIris: c3(), tIris: { value: DATA.tex.iris }, uPupil: f(.36), uRi: f(.54), uSc1: f(1), 'uSc-1': f(1), uC1: { value: new THREE.Vector3() }, 'uC-1': { value: new THREE.Vector3() } };
    this.uOpen = { value: 0 }; const T = DATA.tex, mk = (n, mat, tune, key, dm) => { const p = DATA.parts[n], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; if (dm !== false) { m.castShadow = true; m.customDepthMaterial = depthMat(tune, this.hD, key, dm); } m.receiveShadow = true; this.group.add(m); return m; };
    this.M = {
      skin: mk('skin', skinMaterial(T.skin, T.pore, this.hD, this.U), skinTune, 'skin'),
      teeth: mk('teeth', deformable(new THREE.MeshPhysicalMaterial({ map: T.teeth, roughness: .22, color: 0xf4efe9, envMapIntensity: .5 }), TUNE.teeth, this.hD, 'teeth', s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('vec3 transformed=kP;', 'vec3 transformed=kP; vR=position;'); s.uniforms.uOpen = this.uOpen; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform float uOpen;').replace('#include <opaque_fragment>', 'outgoingLight*=smoothstep(.55,1.12,vR.z)*(.03+.92*uOpen);\n#include <opaque_fragment>'); }), TUNE.teeth, 'teeth', false),
      brow: mk('brow', deformable(new THREE.MeshStandardMaterial({ alphaMap: null, map: T.brow, transparent: true, depthWrite: false, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.DoubleSide, envMapIntensity: .4 }), TUNE.brow, this.hD, 'brow', s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('vec3 transformed=kP;', 'vec3 transformed=kP; vR=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a=min(1.,pow(diffuseColor.a,.8)*1.15)*mix(.35,1.,smoothstep(.10,.27,abs(vR.x)));'); }), TUNE.brow, 'brow', false),
      lashA: mk('lashA', deformable(new THREE.MeshStandardMaterial({ map: T.lashA, color: 0x0a0706, transparent: true, depthWrite: false, roughness: .6, side: THREE.DoubleSide, envMapIntensity: .2 }), TUNE.lash, this.hD, 'lash', LASH), TUNE.lash, 'lash', false),
    };
    this.M.lashB = mk('lashB', this.M.lashA.material.clone(), TUNE.lash, 'lash', false); deformable(this.M.lashB.material, TUNE.lash, this.hD, 'lash', LASH); this.M.lashB.material.map = T.lashB;
    this.M.brow.renderOrder = 2; this.M.lashA.renderOrder = this.M.lashB.renderOrder = 3;
    const sg = new THREE.SphereGeometry(.193, 64, 48).rotateX(PI / 2); this.eyes = [1, -1].map(sd => { const m = new THREE.Mesh(sg, eyeMaterial(this.hD, this.E, sd)); m.material.customProgramCacheKey = () => 'eye'; m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); return m; });
    const sp = DATA.parts.suit, suitG = new THREE.BufferGeometry(); suitG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp.n * 3), 3)); suitG.setAttribute('uv', new THREE.BufferAttribute(sp.uv, 2)); suitG.setIndex(new THREE.BufferAttribute(sp.idx, 1)); this.M.suit = new THREE.Mesh(suitG, new THREE.MeshPhysicalMaterial({ color: 0x08080a, normalMap: T.suit_n, roughness: .62, sheen: .25, sheenRoughness: .35, sheenColor: new THREE.Color(0x2a2c36), side: THREE.DoubleSide, envMapIntensity: .55 })); this.M.suit.receiveShadow = true; this.M.suit.frustumCulled = false; this.group.add(this.M.suit);
    this.build(); this.look();
  }
  set(o) { const c = { ...this.cfg }; Object.assign(this.cfg, o); if (c.type !== this.cfg.type) this.build(); else if (c.hair !== this.cfg.hair || c.crown !== this.cfg.crown) this.buildHair(); this.look(); this.dirty = true; }
  build() { // 顔の型(0=メンズ 1=ガールズ 中間も可)
    const k = this.cfg.type, at = DATA.parts.skin.at; this.base = {};
    for (const n of ['skin', 'brow', 'lashA', 'lashB', 'teeth', 'suit']) { const p = DATA.parts[n], b = new Float32Array(p.n * 3); for (let i = 0; i < b.length; i++) b[i] = p.m[i] + (p.f[i] - p.m[i]) * k; if (n === 'brow') for (let i = 0; i < p.n; i++) { const q = i * 3, u = clamp((abs(b[q]) - .12) / .62, 0, 1); b[q + 1] -= .030 * sin(u * PI) * (u > .3 ? 1 : .8) + .016 * (1 - u); b[q + 2] += .006; } if (n !== 'suit') refine(b, p.n, k); const nr = normals(b, p.idx, p.rep); this.base[n] = { b, nr, mo: {} }; }
    const s = DATA.parts.skin, sb = this.base.skin, tmp = new Float32Array(sb.b); // モーフごとの法線差分
    for (const [m, { i, d }] of Object.entries(s.mo)) { for (let q = 0; q < i.length; q++) for (let a = 0; a < 3; a++) tmp[i[q] * 3 + a] = sb.b[i[q] * 3 + a] + d[q * 3 + a]; const nn = normals(tmp, s.idx, s.rep), dn = new Float32Array(d.length); for (let q = 0; q < i.length; q++) for (let a = 0; a < 3; a++) { dn[q * 3 + a] = nn[i[q] * 3 + a] - sb.nr[i[q] * 3 + a]; tmp[i[q] * 3 + a] = sb.b[i[q] * 3 + a]; } sb.mo[m] = dn; }
    const e = DATA.eye.m.map((v, i) => v + (DATA.eye.f[i] - v) * k); this.eyeR = e[3] / .199; this.E.uRi.value = .54 - .03 * k; for (const q of [1, -1]) this.E['uC' + q].value.set(e[0] * q, e[1], e[2] + e[5] - .193 * this.eyeR - .002);
    const aM = new Float32Array(s.n * 4); for (let i = 0; i < s.n; i++) { aM[i * 4] = at.ao[i]; aM[i * 4 + 1] = at.lip[i]; aM[i * 4 + 2] = at.lidU[i]; aM[i * 4 + 3] = at.lidL[i]; } this.M.skin.geometry.setAttribute('aM', new THREE.BufferAttribute(aM, 4));
    const sg = this.M.suit.geometry; sg.attributes.position.array.set(this.base.suit.b); sg.attributes.position.needsUpdate = true; sg.computeVertexNormals();
    this.dirty = true; this.buildHair();
  }
  buildHair() {
    if (this.hair) { this.group.remove(this.hair); this.hair.traverse(o => o.geometry && o.geometry.dispose()); }
    this.hair = makeHair(this.cfg.hair, this.base.skin.b, DATA.parts.skin, { deformable, depthMat, tune: TUNE.hair, hD: this.hD, mat: this.hairMat || (this.hairMat = hairMaterial(deformable, TUNE.hair, this.hD)) }); this.group.add(this.hair);
    if (this.crown) this.group.remove(this.crown); this.crown = null; if (this.cfg.crown) { this.crown = makeCrown(deformable, TUNE.crown, this.hD, this.hair.userData.shell); this.group.add(this.crown); }
  }
  look() {
    const m = MAKEUPS[this.cfg.makeup], U = this.U, col = HAIRCOL[this.cfg.color]; U.uLip.value.set(m.lip); U.uLipIn.value.set(m.lipIn); U.uShadow.value.set(m.shadow); U.uTone.value.set(...m.tone); U.uLipA.value = m.lipA; U.uShA.value = m.shA; U.uLiner.value = m.liner; U.uBlush.value = m.blush; U.uBag.value = m.bag; U.uGloss.value = m.gloss; U.uPale.value = this.cfg.pale || 0;
    U.uHair.value.set(col[1]); this.hairMat.userData.set(col[1], col[2]); this.E.uIris.value.set(EYES[this.cfg.eye][1]); const bc = new THREE.Color(col[1]).lerp(new THREE.Color('#2a1a12'), .68); this.M.brow.material.color.copy(bc).multiplyScalar(.58); this.M.lashA.visible = !m.lash; this.M.lashB.visible = !!m.lash;
  }
  active(i) { return !(HANDLES[i].n === 'crown' && !this.cfg.crown); }
  setPose(o, snap) { this.T.forEach(t => t.fill(0)); for (const k in o) HANDLES.forEach((h, i) => { if (h.n === k || h.id === k) { const [x, y] = o[k]; this.T[i] = [x * (h.sd || 1), y, zOf(h, hypot(x, y))]; } }); if (snap) { this.X = this.T.map(t => t.slice()); this.V = this.T.map(() => [0, 0, 0]); this.update(); } }
  pull(i, x, y, sym) { const h = HANDLES[i]; if (!h.sd && sym && !['nose', 'crown', 'fringe'].includes(h.n)) x *= .35; const l = hypot(x, y), k = l > h.max ? h.max / l : 1; x *= k; y *= k; const z = zOf(h, min(l, h.max)); this.T[i] = [x, y, z]; if (sym && h.mate >= 0) this.T[h.mate] = [-x, y, z]; return min(1, l / h.max); }
  poke(s = 1) { this.V.forEach((v, i) => { const m = HANDLES[i].max; for (let k = 0; k < 2; k++) v[k] += (Math.random() - .5) * 7 * m * s; }); }
  step(dt) {
    this.t += dt; const n = max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let s = 0; s < n; s++) for (let i = 0; i < NH; i++) { const X = this.X[i], V = this.V[i], T = this.T[i], st = i === this.drag || (this.drag >= 0 && HANDLES[this.drag].mate === i), k = st ? 700 : 210, c = st ? 40 : 10; for (let a = 0; a < 3; a++) { V[a] += ((T[a] - X[a]) * k - V[a] * c) * h; X[a] += V[a] * h; } }
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 2 + Math.random() * 4; } this.blink = max(0, this.blink - dt * 5.5); for (let k = 0; k < 2; k++) this.gz[k] += (this.gaze[k] - this.gz[k]) * min(1, dt * 8);
    this.update();
  }
  weights() { // つまみの位置 → 表情モーフの強さ
    const X = n => this.X[IX[n]], W = {}, bl = sin(this.blink * PI);
    for (const s of ['R', 'L']) {
      const u = X('eyeUp' + s)[1] / .28, l = X('eyeLow' + s)[1] / .24, o = X('eyeOut' + s)[1] / .3, bi = X('browIn' + s)[1] / .32, bo = X('browOut' + s)[1] / .38, c = X('corner' + s)[1] / .36, ck = X('cheek' + s)[0] * (s === 'R' ? 1 : -1) / .45;
      const cl = clamp(-u * .88, 0, .97); W['close' + s] = max(cl, bl * .99); W['wide' + s] = clamp(u, 0, 1) * 1.5; W['big' + s] = clamp(u, 0, 1) * 1.7 + clamp(-l, 0, 1) * 1.1; W['slit' + s] = clamp(l, 0, 1.1) * 1.1; W['tiltUp' + s] = clamp(o, 0, 1) * 2; W['tiltDn' + s] = clamp(-o, 0, 1) * 2.2;
      W['browIn' + s] = clamp(bi, 0, 1) * 1.6; W['browDn' + s] = clamp(-bi, 0, 1) * 1.5; W['browOut' + s] = clamp(bo, 0, 1) * 1.5; W['smile' + s] = clamp(c + .09, 0, 1.1) * 1.5; W['frown' + s] = clamp(-c, 0, 1.1) * 1.9; W['puff' + s] = clamp(ck, 0, 1) * 1.8; W['slim' + s] = clamp(-ck, 0, 1) * 1.9;
    }
    W.open = clamp(-X('lipLow')[1] / .44, 0, 1.05) * .95 - .05; W.upUp = clamp(X('lipUp')[1] / .25, 0, 1) * 1.1; return W;
  }
  update() {
    HANDLES.forEach((h, i) => { const X = this.X[i], n = h.n === 'nose'; this.hD.value[i].set(X[0] * h.k * (n ? .75 : 1), X[1] * h.k * (n ? .32 : 1), X[2] * h.k); });
    const W = this.weights(); this.uOpen.value = sm(.02, .2, max(W.open, W.upUp * .6)); let ch = this.dirty; for (const k in W) if (abs(W[k] - (this.w[k] || 0)) > .0015) { ch = true; break; }
    if (ch) { this.w = W; this.dirty = false; for (const n of ['skin', 'brow', 'lashA', 'lashB', 'teeth']) { if ((n === 'lashA' || n === 'lashB') && !this.M[n].visible) continue; const B = this.base[n], g = this.M[n].geometry, p = g.attributes.position, q = g.attributes.normal; p.array.set(B.b); q.array.set(B.nr); const mo = DATA.parts[n].mo; for (const k in W) { const w = W[k], m = mo[k]; if (!m || abs(w) < .002) continue; const { i, d } = m, dn = B.mo[k]; for (let j = 0; j < i.length; j++) { const a = i[j] * 3, b = j * 3; p.array[a] += d[b] * w; p.array[a + 1] += d[b + 1] * w; p.array[a + 2] += d[b + 2] * w; if (dn) { q.array[a] += dn[b] * w; q.array[a + 1] += dn[b + 1] * w; q.array[a + 2] += dn[b + 2] * w; } } } p.needsUpdate = q.needsUpdate = true; } }
    const e = new THREE.Euler(-this.gz[1] * .5, this.gz[0] * .5, 0), m4 = new THREE.Matrix4().makeRotationFromEuler(e); this.E.uGaze.value.setFromMatrix4(m4); this.E.uSc1.value = this.eyeR + .11 * (W.bigR || 0); this.E['uSc-1'].value = this.eyeR + .11 * (W.bigL || 0);
  }
  handlePos(i) { const h = HANDLES[i], o = h.p.slice(); HANDLES.forEach((k, j) => { const X = this.X[j]; const d = (h.p[0] - k.p[0]) ** 2 + (h.p[1] - k.p[1]) ** 2 + ((h.p[2] - k.p[2]) * .8) ** 2, w = j === i ? .92 : exp(-d / (k.sig * k.sig)) * k.k * .7; if (w > .02) for (let a = 0; a < 3; a++) o[a] += X[a] * w; }); return o; }
}
// 判定に使う特徴量。目標位置(T)から計算するので、揺れている最中でもぶれない
Head.prototype.features = function () {
  const T = this.T, C = this.cfg, R = n => T[IX[n + 'R']], L = n => T[IX[n + 'L']], O = n => T[IX[n]], avgY = n => (R(n)[1] + L(n)[1]) / 2, out = n => (R(n)[0] - L(n)[0]) / 2, len = v => hypot(v[0], v[1]), M = n => HANDLES[IX[n] ?? IX[n + 'R']].max;
  let as = 0; HANDLES.forEach((h, i) => { if (h.sd > 0) { const a = T[i], b = T[h.mate]; as += hypot(a[0] + b[0], a[1] - b[1]) / h.max; } });
  const col = HAIRCOL[C.color][3], is = (...a) => +a.includes(col);
  return {
    browTilt: (avgY('browOut') - avgY('browIn')) / .58, browPinch: -out('browIn') / .2, eyeOpen: (avgY('eyeUp') - avgY('eyeLow')) / .44, eyeTilt: avgY('eyeOut') / .27, eyeWide: out('eyeOut') / .27,
    nose: len(O('nose')) / .7, cheek: out('cheek') / .42, jaw: out('jaw') / .44, chin: -O('chin')[1] / .66, smile: avgY('corner') / .34, mouthWide: out('corner') / .34, mouthOpen: (O('lipUp')[1] - O('lipLow')[1]) / .6,
    ear: (len(R('ear')) + len(L('ear'))) / 1.4, crown: C.crown ? len(O('crown')) / .62 : 0, hairBig: max((len(R('hairS')) + len(L('hairS'))) / 1.5, len(O('fringe')) / .52), sym: clamp(1.15 - as * .45, 0, 1),
    hairWarm: is('black', 'brown', 'gold'), hairMoon: +([2, 4, 5].includes(C.hair) || !!is('purple', 'blue')), hairDim: is('black', 'gray', 'blue', 'white'), hairBlack: is('black'),
    mkNatural: +(C.makeup === 1), mkSmoky: +(C.makeup === 2), mkBare: +(C.makeup === 0), mkClean: +(C.makeup < 2), mkStage: +(C.makeup === 3),
  };
};
// お手本(各国顔の理想形)
export const IDEAL = {
  found: { cfg: { type: 0, hair: 0, color: 1, makeup: 1, eye: 0 }, pose: { browOut: [.05, .3], browIn: [-.02, -.12], eyeUp: [0, .2], eyeLow: [0, -.06], nose: [0, -.4], jaw: [.27, .0], corner: [.03, .03] } },
  lure: { cfg: { type: .6, hair: 4, color: 6, makeup: 2, eye: 4 }, pose: { eyeUp: [0, -.14], eyeOut: [.17, .07], cheek: [-.22, 0], chin: [0, -.32], browOut: [.08, .05] } },
  ruin: { cfg: { type: .35, hair: 2, color: 5, makeup: 0, eye: 2 }, pose: { eyeOut: [.02, -.2], eyeUp: [0, -.12], browOut: [.02, -.14], browIn: [0, .2], corner: [0, -.17], cheek: [-.08, 0] } },
  save: { cfg: { type: 0, hair: 1, color: 3, makeup: 1, eye: 1 }, pose: { corner: [.1, .24], lipLow: [0, -.27], cheek: [.22, .08], eyeOut: [0, -.13], ear: [.12, .5] } },
  guard: { cfg: { type: 0, hair: 3, color: 0, makeup: 0, eye: 0 }, pose: { browIn: [-.12, -.13], eyeUp: [0, -.12], jaw: [.3, -.02], chin: [0, -.28], corner: [.16, -.03] } },
};
// 名前, 色, 毛先の色, 系統(判定用)
export const HAIRCOL = [['ブラック', '#100d0d', '#1b1614', 'black'], ['ダークブラウン', '#2b1a12', '#4a2d1e', 'brown'], ['アッシュブラウン', '#5a4332', '#8a6b50', 'brown'], ['ハニーブロンド', '#a87c48', '#d9b57a', 'gold'], ['プラチナ', '#cfc4b2', '#efe8da', 'white'], ['シルバーグレー', '#71757d', '#aab0ba', 'gray'], ['ラベンダー', '#7d6a9c', '#b5a2d2', 'purple'], ['アイスブルー', '#6f96b4', '#b3d3e6', 'blue'], ['ローズピンク', '#b3687c', '#e5a5b2', 'pink'], ['ワインレッド', '#5b1420', '#8c2634', 'red']];
// 撮影スタジオ風の照明
export function studio(scene, renderer, light = {}) {
  const env = new THREE.Scene(); env.background = new THREE.Color(0x1a1b1f); const box = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  box(0, 5, 6, 7, 4, 0xffffff, 7); box(-7, 1.5, 2, 2.4, 7, 0xf2f5ff, 4); box(7, 1.5, 2, 2.4, 7, 0xfff3ea, 4.5); box(0, -5, 4, 8, 3, 0xffeee4, 1.5); box(-4, 3, -6, 2, 6, 0xffffff, 5); box(4, 3, -6, 2, 6, 0xffffff, 5); box(0, 8, 0, 6, 3, 0xffffff, 3);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .02).texture; scene.environmentIntensity = .5;
  const key = new THREE.DirectionalLight(0xfff4ea, 2.35); key.position.set(-1.9, 2.5, 4.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2.1, right: 2.1, top: 2.1, bottom: -2.4, near: 1, far: 11 }); key.shadow.bias = -.0012; key.shadow.normalBias = .018; key.shadow.radius = 9; key.shadow.intensity = .78; key.target.position.set(0, -.3, 0); scene.add(key, key.target);
  const rimL = new THREE.DirectionalLight(0xdfe8ff, 2.2), rimR = new THREE.DirectionalLight(0xffe9dc, 2); rimL.position.set(-4, 1.8, -2.4); rimR.position.set(4, 1.6, -2.2); scene.add(rimL, rimR); return { key, rimL, rimR };
}
