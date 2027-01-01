// リアルな3Dの顔。土台はMakeHuman(CC0)の形データ。
// 眉・目・鼻・口・輪郭は、それぞれ専用の形の変化で動く。となりのパーツは巻きこまない。
import * as THREE from './vendor/three.min.js';
import { makeHair, makeCrown, hairMaterial, ribbons, STYLES, quality, hairRes } from './hair.js';
const { sin, cos, PI, sqrt, exp, abs, max, min, hypot, atan2 } = Math;
export const clamp = (v, a, b) => max(a, min(b, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;

// ───── 動くところ: 名前, 表示名, マイナス側, プラス側, 左右別々に動くか, 最小値 ─────
export const PARTS = [
  ['jaw', 'エラ', '細い', '張っている'], ['chinL', 'アゴの長さ', '短い', '長い'], ['cheek', 'ほほ', 'こけている', 'ふっくら', 1], ['chinW', 'アゴ先の幅', '細い', '広い'], ['bone', '頬骨', '低い', '高い', 1], ['chinF', 'アゴの前後', '引いている', '出ている'],
  ['browY', '眉と目の距離', 'せまい', 'ひろい', 1], ['browT', '眉の角度', '下がり眉', 'つり眉', 1], ['browX', '眉間', '寄せている', '離れている', 1], ['browW', '眉の太さ', '細い', '太い'],
  ['eyeO', '目の開き', '細めている', '見開いている', 1], ['eyeT', '目尻', '下がっている', '上がっている', 1], ['eyeW', '目の長さ', '丸い', '切れ長', 1], ['eyeS', '目の大きさ', '小さい', '大きい', 1], ['eyeX', '目の間隔', 'せまい', 'ひろい', 1], ['lid', 'まぶた', '一重', '二重', 1],
  ['noseH', '鼻の高さ', '低い', '高い'], ['noseL', '鼻の長さ', '短い', '長い'], ['noseW', '小鼻', '細い', '広い'], ['noseT', '鼻先', '下向き', '上向き'],
  ['smile', '口角', '下がっている', '上がっている', 1], ['open', '口の開き', 'とじている', 'あいている', 0, 0], ['mouthW', '口の幅', '小さい', '大きい'], ['lip', 'くちびる', '薄い', '厚い'], ['mouthY', '口の位置', '下', '上'],
  ['ear', '耳の大きさ', '小さい', '大きい', 1], ['wing', '耳の開き', 'ねている', '立っている', 1], ['crown', '王冠の高さ', '低い', '高い', 0, 0],
  ['hairV', '髪のボリューム', 'ひかえめ', '盛っている'], ['fringe', '前髪', '短い', '長い'], ['beardD', 'ひげ', '薄い', '濃い'], ['age', '年齢感', '若い', '渋い', 0, 0], ['deep', '彫り', '浅い', '深い'], ['tone', '肌の色', '色白', '日焼け'],
].map(([id, jp, lo, hi, pair = 0, mn = -1]) => ({ id, jp, lo, hi, pair, min: mn }));
export const SL = Object.fromEntries(PARTS.map(s => [s.id, s]));
const KEYS = PARTS.flatMap(s => s.pair ? [s.id + 'R', s.id + 'L'] : [s.id]), zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));
const keysOf = id => SL[id].pair ? [id + 'R', id + 'L'] : [id];

// ───── 顔立ち: 素の顔を決める土台 ─────
export const BASES = [
  { name: 'しょうゆ顔', f: 0, p: { jaw: -.4, chinL: -.2, chinW: -.15, cheek: -.1, lip: -.45, mouthW: -.05, noseW: -.25, eyeO: -.10, browW: .05, browY: .16, browT: -.06 }, tone: -.1, lash: .7 },
  { name: '塩顔', f: 0, p: { deep: -.3, lid: -.9, eyeS: -.28, eyeO: -.12, eyeW: .35, noseH: -.1, noseW: -.2, lip: -.6, jaw: -.3, bone: -.3, browW: -.35, mouthW: -.1 }, tone: -.5, lash: .35 },
  { name: 'ソース顔', f: 0, p: { deep: .4, lid: .9, eyeS: .3, noseH: .45, jaw: .35, bone: .35, lip: 0, browW: .55, browY: -.3, chinW: .2 }, tone: .55, lash: .8 },
  { name: 'シブ顔', f: 0, p: { age: .7, deep: .2, browW: .2, browY: -.2, cheek: -.45, jaw: .2, eyeO: -.2, lip: -.45, noseL: .15, chinW: .15, smile: -.08 }, tone: .35, lash: .4 },
  { name: '女優顔', f: 1, p: { eyeS: .12, browW: -.45 }, tone: -.35, lash: .9 },
];
export const BEARDS = ['なし', '無精ひげ', '口ひげ', 'あごひげ', '口ひげとあごひげ', 'フルひげ'];

// ───── つまみ: 引っぱると、対応するところが動く。[動くところ, 向き] ─────
const H = [ // 名前, 部位, x, y, 左右ペア, 外へ引く, 上へ引く, 横顔で前へ引く
  ['browIn', 'brow', .17, -.25, 1, ['browX', 1], ['browT', -1], ['deep', 1]], ['brow', 'brow', .41, -.215, 1, null, ['browY', 1], ['deep', 1]], ['browOut', 'brow', .63, -.245, 1, ['browW', 1], ['browT', 1], ['deep', 1]],
  ['eye', 'eye', .374, -.37, 1, ['eyeX', 1], ['eyeO', 1]], ['eyeLow', 'eye', .38, -.46, 1, null, ['eyeS', -1]], ['eyeOut', 'eye', .57, -.37, 1, ['eyeW', 1], ['eyeT', 1]],
  ['cheek', 'line', .72, -.88, 1, ['cheek', 1], ['bone', 1], ['bone', 1]], ['jaw', 'line', .74, -1.24, 1, ['jaw', 1], null, ['jaw', -1]], ['chin', 'line', 0, -1.66, 0, ['chinW', 1], ['chinL', -1], ['chinF', 1]],
  ['nose', 'nose', 0, -.85, 0, null, ['noseH', 1], ['noseH', 1]], ['wing', 'nose', .17, -.9, 1, ['noseW', 1]],
  ['corner', 'mouth', .26, -1.275, 1, ['mouthW', 1], ['smile', 1]], ['lipUp', 'mouth', 0, -1.18, 0, null, ['lip', 1], ['lip', 1]], ['lipLow', 'mouth', 0, -1.38, 0, null, ['open', -1], ['lip', 1]],
  ['ear', 'ear', 1.09, -.5, 1, ['wing', 1], ['ear', 1], ['ear', -1]], ['hairS', 'hair', 1.08, .08, 1, ['hairV', 1], ['hairV', 1]], ['fringe', 'hair', 0, .34, 0, null, ['fringe', -1]], ['crown', 'ear', 0, 1.02, 0, null, ['crown', 1]],
];
export const HANDLES = [];
for (const [n, tab, x, y, pair, mx, my, mz] of H) for (const sd of pair ? [1, -1] : [0]) HANDLES.push({ id: n + (sd > 0 ? 'R' : sd < 0 ? 'L' : ''), n, tab, sd, x: x * (sd || 1), y, mx, my, mz });
export const IX = Object.fromEntries(HANDLES.map((h, i) => [h.id, i]));

// ───── 髪と王冠だけを動かす影響場。顔には使わない ─────
const FIELDS = [['hairSR', 1.05, -.05, .25, .55], ['hairSL', -1.05, -.05, .25, .55], ['top', 0, 1, -.1, .7], ['fringe', 0, .42, 1.32, .36], ['crown', 0, 1.02, .75, .5], ['cheekR', .9, -.85, .5, .36], ['cheekL', -.9, -.85, .5, .36], ['jawR', .85, -1.3, .35, .36], ['jawL', -.85, -1.3, .35, .36], ['earR', 1.12, -.6, .05, .36], ['earL', -1.12, -.6, .05, .36]];
const FX = Object.fromEntries(FIELDS.map((f, i) => [f[0], i])), NF = FIELDS.length;
const TUNE = { hair: n => n === 'crown' ? .2 : 1, crown: n => ({ crown: 1, top: .9 }[n] ?? 0) };

// ───── 変形シェーダー ─────
const field = { hP: { value: FIELDS.map(f => new THREE.Vector4(f[1], f[2], f[3], 1 / (f[4] * f[4]))) } };
const DEFORM = `
uniform vec4 hP[${NF}]; uniform vec3 hD[${NF}]; uniform float hK[${NF}];
void kaoDeform(inout vec3 p, inout vec3 n, inout vec3 t){
  vec3 q=p; mat3 J=mat3(1.);
  for(int i=0;i<${NF};i++){ vec3 d=hD[i]*hK[i]; if(dot(d,d)<1e-7) continue; vec3 r=q-hP[i].xyz; r.z*=.8; float w=exp(-dot(r,r)*hP[i].w); if(w<.004) continue; p+=w*d; r.z*=.8; J+=outerProduct(d,-2.*hP[i].w*w*r); }
  n=normalize(transpose(inverse(J))*n); t=normalize(J*t);
}`, STILL = '\nvoid kaoDeform(inout vec3 p, inout vec3 n, inout vec3 t){}';
export function deformable(mat, tune, hD, key, extra) { // 材質に変形を仕込む(tune が無ければ動かさない)
  const hK = tune && { value: new Float32Array(FIELDS.map(f => tune(f[0].replace(/[RL]$/, '')))) };
  mat.onBeforeCompile = s => {
    if (tune) { s.uniforms.hP = field.hP; s.uniforms.hD = hD; s.uniforms.hK = hK; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + (tune ? DEFORM : STILL));
    if (!mat.isMeshDepthMaterial) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 kP=position, kN=normal, kT=vec3(1.,0.,0.); kaoDeform(kP,kN,kT); vec3 objectNormal=kN;\n#ifdef USE_TANGENT\nvec3 objectTangent=tangent.xyz;\n#endif').replace('#include <begin_vertex>', 'vec3 transformed=kP;');
    else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 kP=position, kN=vec3(0.,0.,1.), kT=vec3(1.,0.,0.); kaoDeform(kP,kN,kT); vec3 transformed=kP;');
    if (extra) extra(s);
  };
  mat.customProgramCacheKey = () => key + (tune ? '' : '0'); return mat;
}

// ───── 生え際(hair.js と共用) ─────
export const HAIRLINE = `float sq(float x){return x*x;} float hairline(vec3 p){ float a=abs(atan(p.x,p.z+.05)); float y=mix(.5,.44,smoothstep(.0,.6,a)); y=mix(y,-.05,smoothstep(.62,1.12,a)); y=mix(y,-.02,smoothstep(1.2,1.5,a))-.24*smoothstep(1.14,1.27,a)*smoothstep(1.5,1.38,a); y=mix(y,-.95,smoothstep(1.65,2.1,a)); return p.y-y; }`;

// ───── 肌 ─────
const SSS = s => s.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  /void RE_Direct_Physical\([\s\S]*?\n}\n/, `void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float nl=dot(geometryNormal,directLight.direction); vec3 W=vec3(.34,.20,.155); vec3 wrap=clamp((vec3(nl)+W)/(1.+W),0.,1.); wrap*=wrap*(3.-2.*wrap)*.35+.65;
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
  { name: 'なし', lip: '#a8695f', lipIn: '#8c4c47', lipA: .42, shadow: '#b98a78', shA: 0, liner: .24, blush: 0, bag: .25, gloss: .52, tone: [1, 1, 1], lash: 0 },
  { name: 'ナチュラル', lip: '#c0705f', lipIn: '#9c4640', lipA: .6, shadow: '#c48f74', shA: .3, liner: .5, manL: .75, blush: .3, bag: .55, gloss: .28, tone: [1.04, 1.02, 1.02], lash: 0 },
  { name: '目もと強め', lip: '#a05c52', lipIn: '#87413e', lipA: .65, shadow: '#3f2c2e', shA: .85, liner: 1, blush: .1, bag: .45, gloss: .36, tone: [1.01, 1, 1.02], lash: 1 },
  { name: '赤リップ', lip: '#b3202e', lipIn: '#8a1020', lipA: .88, shadow: '#a5655c', shA: .55, liner: .9, blush: .3, bag: .5, gloss: .2, tone: [1.05, 1.03, 1.03], lash: 1 },
];
function skinMaterial(tex, pore, hD, U) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex, normalMap: pore, roughness: .50, specularIntensity: .62, envMapIntensity: .9, sheen: .0 }); m.normalScale.set(.30, .30);
  return deformable(m, null, null, 'skin', s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aM; attribute vec3 aR; varying vec4 vM; varying vec3 vR;`).replace('vec3 transformed=kP;', 'vec3 transformed=kP; vM=aM; vR=aR;');
    s.fragmentShader = SSS(s.fragmentShader).replace('#include <common>', `#include <common>\n${HAIRLINE} ${BROW_GL} ${BEARD_GL} float hash2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      varying vec4 vM; varying vec3 vR; uniform vec3 uLip,uLipIn,uShadow,uTone,uHair; uniform float uLift; uniform float uLipA,uShA,uLiner,uBlush,uBag,uGloss,uScalp,uPale,uTan,uAge,uBrow,uBrowW,uLid,uMan; uniform vec3 uFur,uBeard; float kLip,kWet;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c=diffuseColor.rgb; c=mix(c,textureLod(map,vec2(.06,vMapUv.y),3.).rgb,smoothstep(.34,.16,abs(vR.x))*step(vR.z,-.1)); { float lf=smoothstep(.02,.45,uLift)*smoothstep(.16,.24,abs(vR.x))*smoothstep(.68,.58,abs(vR.x))*smoothstep(-.335,-.300,vR.y)*smoothstep(-.235,-.262,vR.y)*step(.7,vR.z); c=mix(c,pow(textureLod(map,vMapUv+vec2(0.,.012),5.).rgb,vec3(1.))*.97,lf*.85); } // 眉を上げて伸びたまぶたは、しわの柄を伸ばさない
        c*=uTone; c*=uTan>0.?mix(vec3(1.),vec3(.80,.68,.58),uTan):mix(vec3(1.),vec3(1.05,1.07,1.09),-uTan); c=mix(c,vec3(.93,.90,.91),uPale);
        float ax=abs(vR.x); float ey=vR.y+.38; float front=smoothstep(.5,.9,vR.z);
        float bl=exp(-(sq((ax-.58)/.24)+sq((vR.y+.78)/.17)))*front; c=mix(c,c*vec3(1.04,.80,.79),bl*(.20+uBlush)*.7);
        float ns=exp(-(sq(vR.x/.14)+sq((vR.y+.86)/.13)))*front; c*=mix(vec3(1.),vec3(1.02,.93,.92),ns*.5);
        c*=mix(vec3(1.),vec3(1.0,.94,.92),exp(-sq((vR.y+1.27)/.16)-sq(ax/.36))*front*.3);
        float nz=smoothstep(1.0,1.16,vR.z); // 鼻すじのシェーディングとハイライト
        c*=mix(vec3(1.),vec3(.84,.76,.73),exp(-sq((ax-.135)/.05))*smoothstep(-.92,-.72,vR.y)*smoothstep(-.28,-.42,vR.y)*front*.30);
        c*=mix(vec3(1.),vec3(.82,.73,.70),exp(-sq((ax-.19)/.07)-sq((vR.y+.33)/.09))*front*.30);
        c=mix(c,min(c*1.13,vec3(1.)),exp(-sq(vR.x/.038))*smoothstep(-.88,-.74,vR.y)*smoothstep(-.34,-.48,vR.y)*nz*.25);
        c*=mix(vec3(1.),vec3(.92,.86,.84),exp(-sq((ax-.86)/.14)-sq((vR.y+1.06)/.26))*.3);
        c*=mix(vec3(1.),vec3(.88,.80,.78),exp(-sq(ax/.16)-sq((vR.y+1.47)/.045))*front*.35);
        float up=smoothstep(.0,.05,vM.w-vM.z); // 上まぶた側
        float du=vM.z, dl=vM.w;
        float sh=exp(-pow(du/.145,3.))*up; float outer=smoothstep(.25,.62,ax); c=mix(c,mix(c*uShadow*1.3,uShadow,.55),sh*uShA*(.62+.38*outer));
        c=mix(c,c*vec3(.86,.74,.72),exp(-sq(dl/.05))*(1.-up)*.28);
        c=mix(c,uShadow*.9,exp(-sq(dl/.045))*(1.-up)*(.35+.65*outer)*uShA*.75);
        float bag=exp(-sq((dl-.058)/.030))*(1.-up)*front; c=mix(c,min(c*1.16,vec3(1.)),bag*uBag*.6); c*=1.-exp(-sq((dl-.112)/.018))*(1.-up)*front*uBag*.10*smoothstep(.56,.4,ax)*smoothstep(.2,.3,ax);
        c*=1.-exp(-sq((du-.060)/.010))*up*smoothstep(.2,.28,ax)*.55*uLid*(1.-.9*smoothstep(.05,.5,uLift)); // 二重の線
        { float fd=exp(-sq((ax-(.20+.36*(-.93-vR.y)))/.020))*smoothstep(-1.24,-1.12,vR.y)*(1.-smoothstep(-1.0,-.93,vR.y))*front; c*=mix(vec3(1.),vec3(.78,.68,.64),fd*(.10+.62*uAge)); // ほうれい線
          float cr=0.; for(int i=0;i<3;i++){ float f=float(i)-1.; cr+=exp(-sq((vR.y+.375-f*.05-(ax-.6)*f*.55)/.0055)); } c*=1.-cr*smoothstep(.57,.63,ax)*(1.-smoothstep(.72,.80,ax))*front*.30*uAge; // 目尻のしわ
          float fw=exp(-sq((vR.y-.10-.02*cos(ax*5.))/.008))+exp(-sq((vR.y-.22-.02*cos(ax*5.))/.008)); c*=1.-fw*smoothstep(.55,.2,ax)*front*.20*uAge; c*=1.-exp(-sq((ax-.055)/.010))*smoothstep(-.33,-.27,vR.y)*smoothstep(-.14,-.20,vR.y)*front*.28*uAge;
          float sp=hash2(floor(vMapUv*520.)); c*=1.-step(.985,sp)*.10*uAge*front; }
        float wing=smoothstep(.022,.006,abs((vR.y+.372)-(ax-.56)*.40))*smoothstep(.52,.56,ax)*smoothstep(.72,.62,ax)*step(.7,vR.z);
        float ln=max(smoothstep(.014+.022*uLiner,.004+.018*uLiner,du)*up,wing*step(.5,uLiner)); c=mix(c,vec3(.045,.03,.03),ln*clamp(uLiner+.25,.0,1.)*.95);
        c=mix(c,vec3(.10,.06,.055),smoothstep(.012,.0,dl)*(1.-up)*outer*uLiner*.5);
        float low=smoothstep(-1.26,-1.34,vR.y); kLip=smoothstep(-.022+.030*low,.030+.034*low,vM.y+.008*(hash2(floor(vMapUv*260.))-.5)); float in1=smoothstep(.02,.095,vM.y); vec3 lc=mix(uLip,uLipIn,in1); float ll=dot(c,vec3(.3,.6,.1)); vec3 nat=mix(vec3(ll),c,.78)*vec3(.90,.775,.72); nat.b=min(nat.b,nat.g*.96); c=mix(c,mix(nat,lc*(.55+ll*.9),uLipA),kLip*mix(.72,1.,uLipA)); c*=mix(vec3(1.),vec3(.80,.66,.66),smoothstep(.055,.10,vM.y)*.8);
        c=mix(c,vec3(.16,.03,.035),smoothstep(.10,.16,vM.y));
        { vec3 bm=beardMask(vR,step(.05,uBeard.x)); float bd=clamp(dot(bm,uBeard),0.,1.)*(1.-kLip); float dt=mix(.72,1.,step(.45,hash2(floor(vMapUv*900.)))); c=mix(c,mix(c*vec3(.62,.64,.68),uFur*1.6+c*.16,.55),bd*.62*dt); }
        c=mix(c,uFur*1.2+c*.26,browMask(vR,uBrowW)*uBrow);
        { float inn=(1.-smoothstep(.30,.36,abs(vR.x)))*(1.-smoothstep(.68,.86,vR.z))*smoothstep(-.4,-.3,vR.z)*smoothstep(-1.62,-1.56,vR.y)*(1.-smoothstep(-1.02,-.96,vR.y)); c=mix(c,vec3(.018,.004,.004),inn); } float hl=hairline(vR); c=mix(c,mix(c*.3,uHair*.3,.9),smoothstep(-.02,.16,hl)*uScalp);
        kWet=smoothstep(.012,.0,min(du,dl));
        diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; { float tz=exp(-(sq(vR.x/.2)))*step(.6,vR.z); roughnessFactor-=tz*.07; roughnessFactor=mix(roughnessFactor,uGloss,kLip*.9); roughnessFactor=mix(roughnessFactor,.16,kWet*.6); roughnessFactor=mix(roughnessFactor,.8,smoothstep(0.,.1,hairline(vR))*uScalp); }`)
      .replace('#include <aomap_fragment>', `{ float a=clamp(vM.x*1.15,0.,1.); vec3 ac=pow(vec3(a),vec3(.80,.94,.98)); reflectedLight.indirectDiffuse*=ac; reflectedLight.directDiffuse*=mix(vec3(1.),ac,.72); reflectedLight.indirectSpecular*=a*a; reflectedLight.directSpecular*=mix(1.,a,.8); }`);
  });
}
// ───── 目 ─────
function eyeMaterial(hD, U, sd) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .09, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: .75, specularIntensity: .5 });
  return deformable(m, null, null, 'eye', s => {
    Object.assign(s.uniforms, U, { uC: U['uC' + sd], uSc: U['uSc' + sd] });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying vec3 vR; varying vec3 vVe; uniform mat3 uGaze; uniform vec3 uC; uniform float uSc;')
      .replace('vec3 kP=position, kN=normal', 'vD=position/.193; vR=uC+uGaze*(position+normal*.010*smoothstep(.82,.97,vD.z))*uSc; vec3 kP=vR, kN=uGaze*normal')
      .replace('vec3 transformed=kP;', 'vec3 transformed=kP; vVe=transpose(uGaze)*transpose(mat3(modelViewMatrix))*normalize(-(modelViewMatrix*vec4(kP,1.)).xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vD; varying vec3 vR; varying vec3 vVe; float sq(float x){return x*x;} uniform vec3 uIris; uniform sampler2D tIris; uniform vec3 uC; uniform float uPupil,uRi;`)
      .replace('#include <map_fragment>', `{ vec3 d=normalize(vD); vec3 v=normalize(vVe); float R=uRi; vec2 q=d.xy; float r0=length(q)/R; float dep=.16*smoothstep(1.,.3,r0); q-=v.xy/max(.4,v.z)*dep*.55*R; float r=length(q)/R; float a=atan(q.y,q.x);
        vec3 scl=mix(vec3(.60,.58,.57),vec3(.56,.44,.41),smoothstep(.55,1.0,abs(vD.x))*.55); float inn=-vD.x*sign(uC.x); scl=mix(scl,vec3(.60,.33,.31),smoothstep(.50,.76,inn)*.8); scl*=1.-.10*smoothstep(1.,1.5,r0);
        vec4 t=texture2D(tIris,vec2(a/6.2831853+.5,clamp(r,0.,.99))); vec3 ir=uIris*(.75+2.1*t.r*t.r); ir*=mix(.45,1.55,smoothstep(.45,-.8,q.y/R)); ir+=uIris*.45*exp(-sq((r-.52)/.14))*t.g;
        ir*=smoothstep(1.02,.80,r)*.88+.12; ir=mix(vec3(.008),ir,smoothstep(uPupil,uPupil+.07,r));
        vec3 c=mix(ir,scl,smoothstep(.90,1.09,r0)); c*=mix(1.,.62,smoothstep(1.12,.98,r0)*smoothstep(.9,1.0,r0)*.5);
        float ly=(vR.y-uC.y)/.19; c*=mix(1.,.22,smoothstep(-.10,.60,ly)); c*=mix(1.,.66,smoothstep(-.30,-.7,ly)); diffuseColor.rgb=c; }`)
      .replace('#include <opaque_fragment>', `{ vec3 n=normalize(vNormal); vec3 rf=reflect(-normalize(vViewPosition),n); vec2 k=rf.xy/max(.2,rf.z+1.); vec2 b=abs(k-vec2(-.17,.235)); float hl=smoothstep(.10,.055,b.x)*smoothstep(.085,.045,b.y); vec2 b2=abs(k-vec2(.05,-.27)); hl+=.07*smoothstep(.22,.05,b2.x)*smoothstep(.09,.02,b2.y); float ly=(vR.y-uC.y)/.19; outgoingLight+=vec3(1.05,1.05,1.1)*hl*smoothstep(.75,.35,ly)*1.9; }\n#include <opaque_fragment>`);
  });
}
function canvasTex(w, h, draw, srgb) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function irisTex() { return canvasTex(1024, 128, (g, w, h) => { const im = g.createImageData(w, h); let s = 7; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647; const mk = (n, a) => { const o = Array.from({ length: n }, rn); return x => { const t = x * n, i = t | 0, f = t - i, u = f * f * (3 - 2 * f); return (o[i % n] * (1 - u) + o[(i + 1) % n] * u) * a; }; }; const N1 = mk(220, .55), N2 = mk(70, .4), N3 = mk(420, .3), N4 = mk(34, 1); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = 1 - y / h, u = ((x / w) + sin(r * 9) * .004 + 1) % 1, k = (y * w + x) * 4; const f = N1(u) + N2(u) + N3((u + r * .01) % 1); const cr = .5 + .5 * sin(r * 26 + N4(u) * 7); im.data[k] = clamp((f * .8 + cr * .12) * 255, 0, 255); im.data[k + 1] = clamp(N4(u) * (.5 + f) * 200, 0, 255); im.data[k + 3] = 255; } g.putImageData(im, 0, 0); }); }
function poreTex() { return canvasTex(512, 512, (g, w, h) => { const a = new Float32Array(w * h); let s = 11; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9000; i++) { const x = rn() * w | 0, y = rn() * h | 0, r = 1 + rn() * 1.6, d = .5 + rn() * .5; for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const e = exp(-(j * j + k * k) / (r * r)); a[((y + j + h) % h) * w + (x + k + w) % w] -= e * d; } } for (let i = 0; i < a.length; i++) a[i] += (rn() - .5) * .25; const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (X, Y) => a[((Y + h) % h) * w + (X + w) % w], dx = q(x + 1, y) - q(x - 1, y), dy = q(x, y + 1) - q(x, y - 1), l = hypot(dx, dy, 2.2), k = (y * w + x) * 4; im.data[k] = (-dx / l * .5 + .5) * 255; im.data[k + 1] = (dy / l * .5 + .5) * 255; im.data[k + 2] = (2.2 / l * .5 + .5) * 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); }); }

// ───── データ読みこみ ─────
export let DATA = null;
export async function loadAssets(base, onProgress = () => {}) {
  const files = { json: 'head.json', skin: 'skin.jpg', lashA: 'lashA.png', lashB: 'lashB.png', teeth: 'teeth.jpg', suit_n: 'suit_n.jpg' }, out = {}, got = {}; const TOTAL = 3245000;
  const img = f => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(Error(f)); i.src = base + f; }); // fetch が使えない場所では img で読む
  await Promise.all(Object.entries(files).map(async ([k, f]) => { let r; try { r = await fetch(base + f); } catch (e) { if (k === 'json') throw e; out[k] = await img(f); return; } if (!r.ok) throw Error(f); const rd = r.body.getReader(), ch = []; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); got[k] = (got[k] || 0) + value.length; onProgress(min(1, Object.values(got).reduce((a, b) => a + b, 0) / TOTAL)); } out[k] = new Blob(ch); }));
  const J = JSON.parse(await out.json.text()), B = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, TY = { i2: Int16Array, u2: Uint16Array, u1: Uint8Array }, rd = r => new TY[r[2]](B, r[0], r[1]);
  const tex = async (b, srgb) => { const t = new THREE.Texture(await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })); t.flipY = false; t.needsUpdate = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const P = {}; for (const [n, p] of Object.entries(J.parts)) { const pos = r => Float32Array.from(rd(r), v => v / 32767 * 4); P[n] = { n: p.n, m: pos(p.m), f: pos(p.f), uv: Float32Array.from(rd(p.uv), v => v / 65535), idx: rd(p.idx), mo: {} }; for (const [k, [i, d, sc]] of Object.entries(p.mo)) P[n].mo[k] = { i: rd(i), d: Float32Array.from(rd(d), v => v / 32767 * sc) }; for (const [k, [a, lo, hi]] of Object.entries(p.at || {})) (P[n].at = P[n].at || {})[k] = Float32Array.from(rd(a), v => lo + v / 255 * (hi - lo)); }
  const S0 = P.skin, mir = rd(J.mir); for (const k of Object.keys(S0.mo)) if (k.endsWith('R')) { const { i, d } = S0.mo[k]; const at = new Int32Array(S0.n).fill(-1); i.forEach((v, q) => at[v] = q); const I2 = []; for (let v = 0; v < S0.n; v++) if (at[mir[v]] >= 0) I2.push(v); S0.mo[k.slice(0, -1) + 'L'] = { i: Uint16Array.from(I2), d: Float32Array.from(I2.flatMap(v => { const q = at[mir[v]] * 3; return [-d[q], d[q + 1], d[q + 2]]; })) }; } // 左は右の鏡うつし
  DATA = { eye: J.eye, eyeMo: J.eyeMo, parts: P, tex: { skin: await tex(out.skin, 1), lashA: await tex(out.lashA), lashB: await tex(out.lashB), teeth: await tex(out.teeth, 1), suit_n: await tex(out.suit_n), iris: irisTex(), pore: poreTex() } };
  DATA.tex.pore.repeat.set(9, 7); // UVの継ぎ目で法線が割れないよう、同じ位置の頂点を覚えておく
  const s = P.skin, mp = new Map(); s.rep = new Uint32Array(s.n); for (let i = 0; i < s.n; i++) { const k = Math.round(s.m[i * 3] * 4000) + ',' + Math.round(s.m[i * 3 + 1] * 4000) + ',' + Math.round(s.m[i * 3 + 2] * 4000); if (!mp.has(k)) mp.set(k, i); s.rep[i] = mp.get(k); }
  return DATA;
}
function normals(pos, idx, rep, n) { n = n ? n.fill(0) : new Float32Array(pos.length); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ax = pos[b] - pos[a], ay = pos[b + 1] - pos[a + 1], az = pos[b + 2] - pos[a + 2], bx = pos[c] - pos[a], by = pos[c + 1] - pos[a + 1], bz = pos[c + 2] - pos[a + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; for (const k of [a, b, c]) { const r = rep ? rep[k / 3] * 3 : k; n[r] += x; n[r + 1] += y; n[r + 2] += z; } } for (let i = 0; i < n.length; i += 3) { const r = rep ? rep[i / 3] * 3 : i; if (r !== i) { n[i] = n[r]; n[i + 1] = n[r + 1]; n[i + 2] = n[r + 2]; continue; } const l = hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; }

export const EYES = [['ダークブラウン', '#2b190f'], ['ブラック', '#150e0a'], ['ライトブラウン', '#5a3519'], ['グレー', '#4c5258'], ['ブルー', '#35566f']];
// ───── 眉とひげ: 肌に植えた毛。肌が動くと一緒に動く ─────
const browY = u => -.268 + .042 * sm(0, .5, u) - .036 * sm(.66, 1.06, u), browH = (u, t) => (.036 * sm(-.04, .16, u) * (1 - .82 * sm(.45, 1.02, u)) + .004) * (1 + .62 * t);
const BROW_GL = `float browMask(vec3 p,float t){ float u=(abs(p.x)-.125)/.55; float yc=-.268+.042*smoothstep(0.,.5,u)-.036*smoothstep(.66,1.06,u); float h=(.036*smoothstep(-.04,.16,u)*(1.-.82*smoothstep(.45,1.02,u))+.004)*(1.+.62*t); return smoothstep(1.25,.35,abs(p.y-yc)/h)*smoothstep(-.06,.10,u)*smoothstep(1.06,.9,u)*step(.7,p.z); }`;
// ひげの生える場所: x=口ひげ y=アゴ z=ほほからモミアゲ
function beardMask(x, y, z, mu) {
  const a = abs(x), fr = sm(.55, .85, z), must = sm(-1.15, -1.10, y) * sm(-.965, -1.06, y + .16 * a) * sm(.37, .16, a) * sm(.0, .035, a + .02) * fr;
  const chin = (sm(-1.47, -1.52, y) * sm(.34, .22, a) + .8 * sm(-1.44, -1.46, y) * sm(.08, .04, a) + mu * .0 * sm(.24, .33, a) * sm(.42, .33, a) * sm(-1.08, -1.16, y)) * sm(-2.02, -1.88, y) * sm(.2, .5, z);
  const ln = lerp(-.55, -1.22, sm(.98, .42, a)), side = sm(ln + .1, ln - .08, y) * sm(.3, .42, a) * sm(-2.0, -1.8, y) * sm(-.02, .12, z) * sm(-.35, -.5, y) * sm(1.0, .93, a); return [must, min(1, chin), side];
}
const BEARD_GL = `vec3 beardMask(vec3 p,float mu){ float a=abs(p.x), fr=smoothstep(.55,.85,p.z); float must=smoothstep(-1.15,-1.11,p.y)*(1.-smoothstep(-1.02,-.985,p.y))*(1.-smoothstep(.28,.36,a))*fr;
  float ch=((1.-smoothstep(-1.53,-1.45,p.y))*(1.-smoothstep(.2,.36,a))+.8*(1.-smoothstep(-1.47,-1.43,p.y))*(1.-smoothstep(.04,.09,a))+mu*.0*smoothstep(.24,.33,a)*(1.-smoothstep(.33,.42,a))*(1.-smoothstep(-1.17,-1.07,p.y)))*smoothstep(-2.02,-1.88,p.y)*smoothstep(.2,.5,p.z);
  float ln=mix(-.55,-1.22,1.-smoothstep(.42,.98,a)); float sd=(1.-smoothstep(ln-.09,ln+.11,p.y))*smoothstep(.28,.42,a)*smoothstep(-2.,-1.8,p.y)*smoothstep(-.02,.12,p.z)*(1.-smoothstep(-.5,-.35,p.y))*(1.-smoothstep(.93,1.,a)); return vec3(must,min(1.,ch),sd); }`;
const BEARD_W = [[0, 0, 0], [1, 1, .7], [1, 0, 0], [0, 1, 0], [1, 1, 0], [1, 1, 1]];
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l); };

export class Head {
  constructor(cfg = {}, res) {
    if (res) hairRes.value = res.value;
    this.cfg = { base: 0, hair: 0, color: 0, makeup: 0, eye: 0, beard: 0, crown: 1, ...cfg }; this.group = new THREE.Group();
    this.hD = { value: FIELDS.map(() => new THREE.Vector3()) }; this.T = zero(); this.X = zero(); this.V = zero();
    this.gaze = [0, 0]; this.gz = [0, 0]; this.blink = 0; this.nextBlink = 2; this.t = 0; this.held = {}; this.W = {};
    const c3 = () => ({ value: new THREE.Color() }), f = v => ({ value: v }), v3 = () => ({ value: new THREE.Vector3() });
    this.U = { uLip: c3(), uLipIn: c3(), uShadow: c3(), uTone: { value: new THREE.Vector3(1, 1, 1) }, uHair: c3(), uFur: c3(), uLipA: f(.5), uShA: f(0), uLiner: f(0), uBlush: f(0), uBag: f(0), uGloss: f(.3), uScalp: f(1), uPale: f(0), uTan: f(0), uAge: f(0), uBrow: f(0), uBrowW: f(0), uLid: f(0), uMan: f(1), uLift: f(0), uBeard: v3() };
    this.E = { uGaze: { value: new THREE.Matrix3() }, uIris: c3(), tIris: { value: DATA.tex.iris }, uPupil: f(.36), uRi: f(.505), uSc1: f(1), 'uSc-1': f(1), uC1: v3(), 'uC-1': v3() };
    this.uOpen = { value: 0 }; const T = DATA.tex, mk = (n, mat, dm) => { const p = DATA.parts[n], g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'aR']) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(p.n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; if (dm) m.castShadow = true; m.receiveShadow = true; this.group.add(m); return m; };
    const REST = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR; varying vec3 vR;').replace('vec3 transformed=kP;', 'vec3 transformed=kP; vR=aR;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;'); };
    const lash = map => deformable(new THREE.MeshStandardMaterial({ map, color: 0x0a0706, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0 }), null, null, 'lash', s => { REST(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=projectionMatrix*(mvPosition-vec4(0.,0.,.038,0.)); gl_Position.z=q.z/q.w*gl_Position.w; }'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=mix(.42,1.,smoothstep(-.42,-.38,vR.y));'); });
    this.M = {
      skin: mk('skin', skinMaterial(T.skin, T.pore, null, this.U), 1),
      teeth: mk('teeth', deformable(new THREE.MeshPhysicalMaterial({ map: T.teeth, roughness: .22, color: 0xf4efe9, envMapIntensity: .5 }), null, null, 'teeth', s => { REST(s); s.uniforms.uOpen = this.uOpen; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOpen;').replace('#include <opaque_fragment>', 'outgoingLight*=vec3(1.04,1.,.93)*smoothstep(.55,1.12,vR.z)*(.03+1.3*uOpen)*(vR.x>5.?vec3(.09,.04,.036):vec3(1.12));\n#include <opaque_fragment>'); })),
      lashA: mk('lashA', lash(T.lashA)), lashB: mk('lashB', lash(T.lashB)),
    };
    this.M.lashA.renderOrder = this.M.lashB.renderOrder = 3;
    const sg = new THREE.SphereGeometry(.193, 64, 48).rotateX(PI / 2); this.eyes = [1, -1].map(sd => { const m = new THREE.Mesh(sg, eyeMaterial(null, this.E, sd)); m.material.customProgramCacheKey = () => 'eye'; m.frustumCulled = false; this.group.add(m); return m; });
    const sp = DATA.parts.suit, suitG = new THREE.BufferGeometry(); suitG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp.n * 3), 3)); suitG.setAttribute('uv', new THREE.BufferAttribute(sp.uv, 2)); suitG.setIndex(new THREE.BufferAttribute(sp.idx, 1)); this.M.suit = new THREE.Mesh(suitG, new THREE.MeshPhysicalMaterial({ color: 0x08080a, normalMap: T.suit_n, roughness: .62, sheen: .25, sheenRoughness: .35, sheenColor: new THREE.Color(0x2a2c36), side: THREE.DoubleSide, envMapIntensity: .55 })); this.M.suit.receiveShadow = true; this.M.suit.frustumCulled = false; this.group.add(this.M.suit);
    this.furMat = hairMaterial(deformable, null, null, 'fur'); this.hairMat = hairMaterial(deformable, TUNE.hair, this.hD); this.fur = {};
    this.build(); this.look();
  }
  set(o) { const c = { ...this.cfg }; Object.assign(this.cfg, o); const n = this.cfg; if (c.base !== n.base) BASES[c.base].f !== BASES[n.base].f ? this.build() : this.grow(); else { if (c.hair !== n.hair || c.crown !== n.crown) this.buildHair(); if (c.beard !== n.beard) this.buildBeard(); } this.look(); this.dirty = true; }
  build() { // 土台の形(0=男性 1=女性)
    const k = BASES[this.cfg.base].f, at = DATA.parts.skin.at; this.base = {};
    for (const n of ['skin', 'lashA', 'lashB', 'teeth', 'suit']) { const p = DATA.parts[n], b = new Float32Array(p.n * 3); for (let i = 0; i < b.length; i++) b[i] = p.m[i] + (p.f[i] - p.m[i]) * k; this.base[n] = b; if (n === 'suit') continue; const g = this.M[n].geometry; g.attributes.aR.array.set(b); if (n === 'teeth') for (const k in p.mo) if (/open/i.test(k)) p.mo[k].i.forEach(v => g.attributes.aR.array[v * 3] = 10); g.attributes.aR.needsUpdate = true; if (n !== 'skin') { normals(b, p.idx, null, g.attributes.normal.array); g.attributes.normal.needsUpdate = true; } }
    const e = DATA.eye.m.map((v, i) => v + (DATA.eye.f[i] - v) * k); this.eyeR = e[3] / .199; this.eyeC = [e[0], e[1], e[2] + e[5] - .193 * this.eyeR - .002];
    const s = DATA.parts.skin, aM = new Float32Array(s.n * 4); for (let i = 0; i < s.n; i++) { aM[i * 4] = at.ao[i]; aM[i * 4 + 1] = at.lip[i]; aM[i * 4 + 2] = at.lidU[i]; aM[i * 4 + 3] = at.lidL[i]; } this.M.skin.geometry.setAttribute('aM', new THREE.BufferAttribute(aM, 4));
    const sg = this.M.suit.geometry; sg.attributes.position.array.set(this.base.suit); sg.attributes.position.needsUpdate = true; sg.computeVertexNormals();
    // つまみをつける肌の点と、毛を植えるための面の表
    const b = this.base.skin, idx = s.idx; this.pin = HANDLES.map(h => { if (['hair', 'crown'].includes(h.tab) || h.n === 'crown') return -1; let bd = 9, bi = 0; for (let i = 0; i < s.n; i++) { const z = b[i * 3 + 2]; if (h.n !== 'ear' && z < (h.n === 'jaw' ? .15 : .5)) continue; const d = (b[i * 3] - h.x) ** 2 + (b[i * 3 + 1] - h.y) ** 2 - (h.n === 'ear' ? 0 : z * .004); if (d < bd) { bd = d; bi = i; } } return bi; });
    this.nr0 = normals(b, idx, s.rep); const C = this.cell = new Map(); for (let t = 0; t < idx.length; t += 3) { const [i, j, k2] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], x = (b[i] + b[j] + b[k2]) / 3, y = (b[i + 1] + b[j + 1] + b[k2 + 1]) / 3, z = (b[i + 2] + b[j + 2] + b[k2 + 2]) / 3; if (z < .75 || y > 0 || y < -.45) continue; for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) { const q = Math.floor(x / .06) + u + ',' + (Math.floor(y / .06) + w); C.has(q) ? C.get(q).push(t) : C.set(q, [t]); } }
    this.dirty = true; this.grow();
  }
  surf(x, y) { // 正面から見た(x,y)にある肌の面
    const b = this.base.skin, I = DATA.parts.skin.idx; let best = null; for (const t of this.cell.get(Math.floor(x / .06) + ',' + Math.floor(y / .06)) || []) { const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3, d = (b[j] - b[i]) * (b[k + 1] - b[i + 1]) - (b[k] - b[i]) * (b[j + 1] - b[i + 1]); if (abs(d) < 1e-9) continue; const u = ((x - b[i]) * (b[k + 1] - b[i + 1]) - (b[k] - b[i]) * (y - b[i + 1])) / d, v = ((b[j] - b[i]) * (y - b[i + 1]) - (x - b[i]) * (b[j + 1] - b[i + 1])) / d; if (u < -.01 || v < -.01 || u + v > 1.01) continue; const w = [1 - u - v, u, v], z = b[i + 2] * w[0] + b[j + 2] * w[1] + b[k + 2] * w[2]; if (!best || z > best.z) best = { z, i: [i, j, k], w }; } return best;
  }
  grow() { this.buildHair(); this.buildBrow(); this.buildBeard(); this.dirty = true; }
  plant(name, list, K) { // 毛をまとめて1つの形にする
    const o = this.fur[name]; if (o) { this.group.remove(o.m); o.m.geometry.dispose(); } this.fur[name] = null; if (!list.length) return; const g = ribbons(list, K, 1), m = new THREE.Mesh(g, this.furMat.strand); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m);
    this.fur[name] = { m, K, rest: g.attributes.position.array.slice(), root: new Uint32Array(list.flatMap(s => s.i)), w: new Float32Array(list.flatMap(s => s.w)) };
  }
  buildBrow() {
    const B = BASES[this.cfg.base], t = clamp((B.p.browW || 0) + this.T.browW, -1.2, 1.4), r = rng(41), K = 6, out = [], n = round(1250 * (1 + .35 * t)); this.browT = t;
    for (const s of [1, -1]) for (let q = 0; q < n; q++) {
      const u = r() ** .86, v = (r() + r() + r() - 1.5) * .9 * (.75 + .5 * r()), x = .125 + .55 * u, h = browH(u, t), y = browY(u) + v * h; let a = lerp(1.0, .2, sm(0, .24, u)) + (v < 0 ? .30 : -.24) * sm(.05, .3, u) - .42 * sm(.55, 1, u) + (r() - .5) * .34; const len = (.058 + r() * .034) * lerp(.55, 1, sm(0, .3, u)) * (1 - .35 * sm(.8, 1, u)), P = []; let px = x, py = y, hit0 = null, lz = 0;
      for (let k = 0; k < K; k++) { const f = this.surf(s * px, py); if (f) { lz = f.z; hit0 = hit0 || f; } P.push([s * px, py, lz + .004 + .012 * sin(k / (K - 1) * PI * .8)]); a -= .05; px += cos(a) * len / (K - 1); py += sin(a) * len / (K - 1); }
      if (hit0) out.push({ P, w0: .0012, w1: .0005, rd: r(), lay: .6 + r() * .2, i: hit0.i, w: hit0.w });
    }
    this.plant('brow', out, K);
  }
  buildBeard() {
    const ty = this.cfg.beard, W = BEARD_W[ty], r = rng(97), K = 5, out = []; if (ty) {
      const b = this.base.skin, N = this.nr0, I = DATA.parts.skin.idx, lp = DATA.parts.skin.at.lip, dens = ty === 1 ? 6500 : 24000;
      for (let t = 0; t < I.length; t += 3) {
        const i = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], c = [0, 1, 2].map(a => (b[i[0] + a] + b[i[1] + a] + b[i[2] + a]) / 3); if (c[1] > -.35 || c[1] < -2.05 || c[2] < -.05) continue; const m = beardMask(...c, W[0]); if (lp[I[t]] > -.012 && c[2] > .9) continue; const g = m[0] * W[0] + m[1] * W[1] + m[2] * W[2]; if (g < .03) continue;
        const e = sub([b[i[1]], b[i[1] + 1], b[i[1] + 2]], [b[i[0]], b[i[0] + 1], b[i[0] + 2]]), f = sub([b[i[2]], b[i[2] + 1], b[i[2] + 2]], [b[i[0]], b[i[0] + 1], b[i[0] + 2]]), ar = hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2, num = ar * dens * min(1, g) * (.55 + .45 * quality2()); let n = Math.floor(num + r());
        while (n--) {
          let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = [1 - u - v, u, v], p = [0, 1, 2].map(a => b[i[0] + a] * w[0] + b[i[1] + a] * w[1] + b[i[2] + a] * w[2]), no = unit([0, 1, 2].map(a => N[i[0] + a] * w[0] + N[i[1] + a] * w[1] + N[i[2] + a] * w[2])), sd = p[0] >= 0 ? 1 : -1, mu = m[0] > .3 && W[0];
          let d = mu ? [sd * (.55 + abs(p[0]) * 2.2), -1, .1] : p[1] < -1.66 ? [-p[0] * .2, -.75, .55] : [sd * .05, -1, .12]; d = d.map((q, a) => q + (r() - .5) * .7); const dn = d[0] * no[0] + d[1] * no[1] + d[2] * no[2]; d = unit(d.map((q, a) => q - no[a] * dn)); const full = ty === 1 ? .010 + r() * .012 : mu ? .05 + r() * .03 : m[1] > .4 ? .06 + r() * .05 : .035 + r() * .03, P = [];
          for (let k = 0; k < K; k++) { const q = k / (K - 1), up = ty === 1 ? .35 * q : .55 * q - .42 * q * q; P.push([0, 1, 2].map(a => p[a] + d[a] * full * q + no[a] * (.002 + full * up) - (a === 1 ? full * .18 * q * q : 0))); }
          if (r() > .25 + g * .9) continue; out.push({ P, w0: ty === 1 ? .0010 : quality.hair < 1 ? .0030 : .0024, w1: .0008, rd: r(), lay: ty === 1 ? .12 + r() * .15 : .4 + r() * .4, i, w });
        }
      }
    }
    this.plant('beard', out, K);
  }
  buildHair() {
    if (this.hair) { this.group.remove(this.hair); this.hair.traverse(o => o.geometry && o.geometry.dispose()); }
    this.hair = makeHair(this.cfg.hair, this.base.skin, DATA.parts.skin, { deformable, tune: TUNE.hair, hD: this.hD, mat: this.hairMat }); this.group.add(this.hair);
    if (this.crown) this.group.remove(this.crown); this.crown = null; if (this.cfg.crown) { this.crown = makeCrown(deformable, TUNE.crown, this.hD, this.hair.userData.shell); this.group.add(this.crown); }
  }
  look() {
    const C = this.cfg, B = BASES[C.base], m = MAKEUPS[C.makeup], U = this.U, col = HAIRCOL[C.color]; const plain = C.makeup < 2; U.uLip.value.set(m.lip); U.uLipIn.value.set(m.lipIn); U.uShadow.value.set(m.shadow); U.uTone.value.set(...m.tone); U.uShA.value = m.shA; U.uBag.value = m.bag; U.uGloss.value = m.gloss; U.uPale.value = C.pale || 0;
    U.uMan.value = 1 - B.f; U.uLipA.value = (plain ? (C.makeup ? .22 : .0) : m.lipA); U.uLiner.value = m.liner * (B.f ? 1 : m.manL ?? 1); U.uBlush.value = m.blush * (B.f ? 1 : .5);
    U.uHair.value.set(col[1]); this.hairMat.userData.set(col[1], col[2], col[4]); this.E.uIris.value.set(EYES[C.eye][1]); const fc = new THREE.Color(col[1]).lerp(new THREE.Color('#2a201a'), .7), ft = new THREE.Color(col[2]).lerp(new THREE.Color('#3f3129'), .7); this.furMat.userData.set(fc, ft, (col[4] || 0) * .7); U.uFur.value.copy(fc);
    this.M.lashA.visible = !m.lash; this.M.lashB.visible = !!m.lash; this.M.lashA.material.opacity = C.makeup ? .95 : B.lash; this.dirty = true;
  }
  active(i) { return !(HANDLES[i].n === 'crown' && !this.cfg.crown); }
  setPose(o, snap) { this.T = zero(); for (const k in o) { const v = o[k]; if (k in this.T) this.T[k] = v; else if (SL[k]) keysOf(k).forEach((q, i) => this.T[q] = Array.isArray(v) ? v[i] : v); } if (snap) { this.X = { ...this.T }; this.V = zero(); this.update(); } }
  slide(id, v, side) { v = clamp(v, SL[id].min, 1); for (const k of side && SL[id].pair ? [id + side] : keysOf(id)) this.T[k] = v; }
  val(id, side) { return SL[id].pair ? side ? this.T[id + side] : (this.T[id + 'R'] + this.T[id + 'L']) / 2 : this.T[id]; }
  // つまみを引く。d は顔の向きをもどした動き [横, 縦, 前後] で、1 がいっぱいまで引いた長さ。t0 はつまんだ時の値、yaw は顔の向き
  pull(i, d, t0, yaw, sym) {
    const h = HANDLES[i], s = h.sd || 1, side = sym || !h.sd ? '' : s > 0 ? 'R' : 'L', fr = cos(yaw) ** 2, prof = fr < (h.n === 'nose' ? .85 : .4), y = d[1], A = {}, out = { l: 0, id: '', v: 0 }; this.held = {};
    const go = (q, v) => { if (q && v) A[q[0]] = (A[q[0]] || 0) + v * q[1]; };
    if (prof && h.mz) go(h.mz, d[2] / max(.35, 1 - fr)); else go(h.mx, d[0] * s / max(.35, fr));
    if (h.n !== 'nose') go(h.my, y); else if (prof) go(['noseT', 1], y); // 正面: 上に引くと高く、下に引くと長く。反対に引くと、まず元にもどる
    else { const [p, q] = y < 0 ? ['noseH', 'noseL'] : ['noseL', 'noseH'], a = abs(y), k = min(a, max(0, t0[p])); go([p, -1], k); go([q, 1], a - k); }
    let big = 0; for (const id in A) { const v = clamp(t0[SL[id].pair ? id + (s > 0 ? 'R' : 'L') : id] + A[id], SL[id].min, 1); this.slide(id, v, side); for (const k of keysOf(id)) this.held[k] = 1; if (abs(A[id]) > big) { big = abs(A[id]); out.id = id; out.v = v; } if (abs(A[id]) > .03) out.l = max(out.l, abs(v)); }
    return out;
  }
  drop() { this.held = {}; }
  poke(s = 1) { for (const k in this.V) this.V[k] += (Math.random() - .5) * 9 * s; }
  step(dt) {
    this.t += dt; const n = max(1, Math.ceil(dt / .01)), h = dt / n, { X, V, T } = this; for (const k of KEYS) { if (X[k] === T[k] && V[k] === 0) continue; const st = this.held[k], K = st ? 800 : 230, c = st ? 46 : 15; for (let s = 0; s < n; s++) { V[k] += ((T[k] - X[k]) * K - V[k] * c) * h; X[k] += V[k] * h; } X[k] = clamp(X[k], -1.12, 1.12); if (abs(T[k] - X[k]) < .0006 && abs(V[k]) < .004) { X[k] = T[k]; V[k] = 0; } }
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 2 + Math.random() * 4; } this.blink = max(0, this.blink - dt * 5.5); for (let k = 0; k < 2; k++) this.gz[k] += (this.gaze[k] - this.gz[k]) * min(1, dt * 8);
    this.update();
  }
  weights() { // 引っぱった量 → 形の変化の強さ。組み合わせで不自然になるところはここで止める
    const b = BASES[this.cfg.base].p, X = this.X, W = {}, bl = sin(this.blink * PI), e = (id, s = '') => clamp((b[id] || 0) + X[id + s], -1.15, 1.18);
    for (const s of ['R', 'L']) {
      const P = Object.fromEntries(['browY', 'browT', 'browX', 'eyeO', 'eyeS', 'eyeT', 'eyeX', 'eyeW', 'lid', 'cheek', 'bone', 'ear', 'wing', 'smile'].map(id => [id, e(id, s)]));
      P.browY = max(P.browY, -1.05 + .55 * max(0, P.eyeO) + .25 * max(0, P.eyeS)); // 眉は上まぶたより下がらない
      if (P.eyeO < 0) P.eyeO *= 1 - .18 * max(0, -P.eyeT); if (P.smile > .3) P.eyeO -= (P.smile - .3) * .16; P.cheek -= .12 * max(0, e('open'));
      if (P.lid < 0) P.eyeO = min(P.eyeO, .8);
      for (const k in P) { W[k + '+' + s] = max(0, P[k]); W[k + '-' + s] = max(0, -P[k]); } W['close' + s] = bl * (1 - .5 * max(0, -P.eyeO)) * .99;
    }
    for (const id of ['jaw', 'chinL', 'chinW', 'chinF', 'noseH', 'noseL', 'noseW', 'noseT', 'mouthW', 'lip', 'mouthY', 'deep']) { const v = e(id); W[id + '+'] = max(0, v); W[id + '-'] = max(0, -v); }
    // 輪郭・鼻・口は、3つ以上を同時に端まで動かしたときだけ、ほどよく丸める
    for (const [lim, ids] of [[1.45, ['jaw', 'chinL', 'chinW', 'chinF', 'cheek', 'bone']], [1.4, ['noseH', 'noseL', 'noseW', 'noseT']], [1.35, ['mouthW', 'lip', 'mouthY', 'smile']]]) {
      const ks = ids.flatMap(id => SL[id].pair ? ['+R', '-R', '+L', '-L'].map(q => id + q) : [id + '+', id + '-']), n = sqrt(ks.reduce((a, k) => a + W[k] ** 2 * (/[RL]$/.test(k) ? .5 : 1), 0)); if (n > lim) { const q = (lim / n) ** .85; for (const k of ks) W[k] *= q; }
    }
    for (const s of ['R', 'L']) { W['cheek-' + s] *= 1 - .4 * W['jaw+']; W['smile-' + s] *= .82 - .2 * W['mouthW+']; }
    W['noseL+'] *= 1 - .35 * W['mouthY+']; W['noseT-'] *= 1 - .5 * min(1, W['noseL+']);
    W['mouthY+'] = min(W['mouthY+'], 1 - .75 * W['noseL+']); W['mouthY-'] *= 1 - .3 * W['chinL-']; W['age+'] = max(0, e('age')); W.open = clamp(e('open'), 0, 1.1); return W;
  }
  update() {
    const W = this.weights(), X = this.X, D = this.hD.value, hv = X.hairV, pos = v => max(0, v);
    D[FX.hairSR].set(hv * (hv > 0 ? .40 : .07), hv * .05, 0); D[FX.hairSL].set(-D[FX.hairSR].x, D[FX.hairSR].y, 0); D[FX.top].set(0, hv * (hv > 0 ? .34 : .05), 0); D[FX.fringe].set(0, -X.fringe * .17, .02 * abs(X.fringe)); D[FX.crown].set(0, X.crown * .5, 0);
    for (const s of ['R', 'L']) { const g = s === 'R' ? 1 : -1; D[FX['cheek' + s]].set(g * .13 * W['cheek+' + s], 0, .02 * W['cheek+' + s]); D[FX['jaw' + s]].set(g * .12 * W['jaw+'], 0, 0); D[FX['ear' + s]].set(g * (.05 * W['ear+' + s] + .10 * W['wing+' + s]), 0, 0); }
    this.uOpen.value = sm(.03, .25, W.open + .22 * max(0, W['smile+R'] + W['smile+L'] - .7)); let ch = this.dirty; for (const k in W) if (abs(W[k] - (this.W[k] || 0)) > .0012) { ch = true; break; }
    const B = BASES[this.cfg.base], U = this.U; U.uTan.value = clamp(B.tone + X.tone * .9, -1, 1.3); U.uAge.value = W['age+']; U.uBrowW.value = this.browT; U.uLift.value = max(W['browY+R'], W['browY+L']) + .6 * max(W['browT+R'], W['browT-R']); U.uBrow.value = .30 + .12 * this.browT; U.uLid.value = clamp(((B.p.lid || 0) + X.lidR) * .5 + .45, 0, 1); const bw = BEARD_W[this.cfg.beard], bd = .62 + .38 * X.beardD; U.uBeard.value.set(...bw.map((v, i) => max(v * bd * (this.cfg.beard === 1 ? .7 : .95), (1 - B.f) * .1)));
    if (this.fur.beard) this.furMat.userData.dens.value = 1; if (abs(clamp((B.p.browW || 0) + this.T.browW, -1.2, 1.4) - this.browT) > .04) this.buildBrow(), ch = true;
    if (ch) {
      this.W = W; this.dirty = false;
      for (const n of ['skin', 'lashA', 'lashB', 'teeth']) { if (!this.M[n].visible) continue; const g = this.M[n].geometry, p = g.attributes.position, a = p.array, mo = DATA.parts[n].mo; a.set(this.base[n]); for (const k in W) { const w = W[k], m = mo[k]; if (!m || w < .002) continue; const { i, d } = m; for (let j = 0, q = 0; j < i.length; j++, q += 3) { const v = i[j] * 3; a[v] += d[q] * w; a[v + 1] += d[q + 1] * w; a[v + 2] += d[q + 2] * w; } } p.needsUpdate = true; if (n === 'skin') { normals(a, DATA.parts.skin.idx, DATA.parts.skin.rep, g.attributes.normal.array); g.attributes.normal.needsUpdate = true; } }
      const a = this.M.skin.geometry.attributes.position.array, r = this.base.skin; for (const n in this.fur) { const f = this.fur[n]; if (!f) continue; const P = f.m.geometry.attributes.position, V = f.K * 2; for (let s = 0, q = 0; s < f.root.length / 3; s++) { const i = f.root[s * 3], j = f.root[s * 3 + 1], k = f.root[s * 3 + 2], u = f.w[s * 3], v = f.w[s * 3 + 1], w = f.w[s * 3 + 2]; const dx = (a[i] - r[i]) * u + (a[j] - r[j]) * v + (a[k] - r[k]) * w, dy = (a[i + 1] - r[i + 1]) * u + (a[j + 1] - r[j + 1]) * v + (a[k + 1] - r[k + 1]) * w, dz = (a[i + 2] - r[i + 2]) * u + (a[j + 2] - r[j + 2]) * v + (a[k + 2] - r[k + 2]) * w; for (let c = 0; c < V; c++, q += 3) { P.array[q] = f.rest[q] + dx; P.array[q + 1] = f.rest[q + 1] + dy; P.array[q + 2] = f.rest[q + 2] + dz; } } P.needsUpdate = true; }
      for (const [s, g, o] of [['R', 1, 0], ['L', -1, 4]]) { const c = [this.eyeC[0] * g, this.eyeC[1], this.eyeC[2]]; for (const k in DATA.eyeMo) { const w = W[k]; if (w) for (let q = 0; q < 3; q++) c[q] += DATA.eyeMo[k][o + q] * w; } this.E['uC' + g].value.set(...c); this.E['uSc' + g].value = this.eyeR * (1 + .13 * W['eyeS+' + s] - .07 * W['eyeS-' + s] + .05 * W['eyeO+' + s]); }
    }
    const e = new THREE.Euler(-this.gz[1] * .5, this.gz[0] * .5, 0), m4 = new THREE.Matrix4().makeRotationFromEuler(e); this.E.uGaze.value.setFromMatrix4(m4);
  }
  handlePos(i) { // つまみの今の位置と、肌の向き
    const h = HANDLES[i]; if (h.n === 'eye') { const c = this.E['uC' + h.sd].value; return [c.x, c.y, c.z + .19, 0, 0, 1]; }
    const v = this.pin[i] * 3; if (v >= 0) { const g = this.M.skin.geometry.attributes, a = g.position.array, n = g.normal.array; return [a[v], a[v + 1], a[v + 2], n[v], n[v + 1], n[v + 2]]; }
    const D = this.hD.value; if (h.n === 'hairS') { const d = D[h.sd > 0 ? FX.hairSR : FX.hairSL]; return [h.x + d.x, h.y + d.y, .2, h.sd, 0, .5]; } if (h.n === 'fringe') return [0, h.y + D[FX.fringe].y, 1.35, 0, .2, 1]; return [0, h.y + .12 + D[FX.crown].y + D[FX.top].y * .6, .85, 0, .3, 1];
  }
}
const STYLES_LONG = STYLES.flatMap((s, i) => s.lg ? [i] : []), quality2 = () => quality.hair < 1 ? .1 : 1, round = Math.round;
// 判定に使う特徴量。引っぱった先の値から計算するので、揺れている最中でもぶれない
Head.prototype.features = function () {
  const T = this.T, C = this.cfg, v = id => this.val(id); let as = 0; for (const s of PARTS) if (s.pair) as += abs(T[s.id + 'R'] - T[s.id + 'L']) ** 1.2;
  const col = HAIRCOL[C.color][3], is = (...a) => +a.includes(col), long = STYLES_LONG.includes(C.hair);
  return {
    browDist: v('browY'), browTilt: v('browT'), browPinch: -v('browX'), eyeOpen: clamp(v('eyeO') + .25 * v('eyeS'), -1, 1), eyeTilt: v('eyeT'), eyeWide: v('eyeW'), nose: v('noseH'), cheek: v('cheek'), jaw: v('jaw'), chin: v('chinL'), smile: v('smile'), mouthWide: v('mouthW'), mouthOpen: v('open'),
    ear: max(v('ear'), v('wing') * .8), crown: C.crown ? v('crown') : 0, hairBig: v('hairV'), sym: clamp(1.15 - as * .55, 0, 1), beard: +(C.beard > 1),
    hairWarm: is('black', 'brown', 'gold'), hairMoon: +(long || !!is('purple', 'blue')), hairDim: is('black', 'gray', 'blue', 'white'), hairBlack: is('black'),
    mkNatural: +(C.makeup === 1), mkSmoky: +(C.makeup === 2), mkBare: +(C.makeup === 0), mkClean: +(C.makeup < 2), mkFresh: +(C.makeup < 2 && C.beard === 0), mkStage: +(C.makeup === 3),
  };
};
export const IDEAL = {
  found: { cfg: { base: 0, hair: 2, color: 1, makeup: 1, eye: 0, beard: 0 }, pose: { browT: .55, browY: -.15, eyeO: .40, noseH: .5, jaw: .6, deep: .4, smile: .1, chinW: .2 } },
  lure: { cfg: { base: 1, hair: 7, color: 0, makeup: 2, eye: 0, beard: 0 }, pose: { eyeO: -.28, eyeW: .6, cheek: -.5, chinL: .42, browT: .15, browY: .1, jaw: -.3, chinW: -.3, noseH: .2 } },
  ruin: { cfg: { base: 1, hair: 3, color: 0, makeup: 0, eye: 0, beard: 0 }, pose: { eyeT: -.6, eyeO: -.25, browT: -.7, browY: .35, smile: -.4, cheek: -.3 } },
  save: { cfg: { base: 0, hair: 0, color: 2, makeup: 1, eye: 0, beard: 0 }, pose: { smile: .55, open: .30, cheek: .42, eyeT: -.5, browY: .5, browT: -.2, ear: .42 } },
  guard: { cfg: { base: 0, hair: 4, color: 0, makeup: 0, eye: 0, beard: 1 }, pose: { browY: -.6, browX: -.5, browT: .2, browW: .4, eyeO: -.24, jaw: .6, chinL: .4, mouthW: .25, smile: -.1 } },
};
// 名前, 色, 毛先の色, 系統(判定用)
export const HAIRCOL = [['ブラック', '#161313', '#262120', 'black', 0], ['ダークブラウン', '#211813', '#3b2c24', 'brown', 0], ['ライトブラウン', '#3d2b1f', '#6a5039', 'brown', 0], ['ブロンド', '#8d6a3e', '#c9a468', 'gold', 0], ['ロマンスグレー', '#1f1d1d', '#35322f', 'gray', .42], ['白髪', '#8f8c86', '#d9d5cc', 'white', .5], ['アッシュ', '#55575a', '#85888c', 'gray', .1], ['ブルーブラック', '#0f141d', '#1b2738', 'blue', 0], ['プラム', '#1f1521', '#3b2640', 'purple', 0], ['ボルドー', '#281013', '#471b20', 'red', 0]];
// 撮影スタジオ風の照明
export function studio(scene, renderer, light = {}) {
  const env = new THREE.Scene(); env.background = new THREE.Color(0x6c6c6e); const box = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  box(-2.5, 4, 6, 9, 6, 0xffffff, 3.2); box(-7, 1, 2, 3, 8, 0xf6f8ff, 1.6); box(7, 1, 2, 3, 8, 0xfffaf5, 1.4); box(0, -5, 4, 9, 4, 0xfff6f0, 1.5); box(-4, 3, -6, 3, 6, 0xffffff, 2.2); box(4, 3, -6, 3, 6, 0xffffff, 2.2); box(0, 8, 0, 8, 5, 0xffffff, 1.6);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .02).texture; scene.environmentIntensity = .52;
  const key = new THREE.DirectionalLight(0xfffaf4, 1.75); key.position.set(-2.1, 2.5, 4.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2.1, right: 2.1, top: 2.1, bottom: -2.4, near: 1, far: 11 }); key.shadow.bias = -.0012; key.shadow.normalBias = .018; key.shadow.radius = 11; key.shadow.intensity = .85; key.target.position.set(0, -.3, 0); scene.add(key, key.target);
  const rimL = new THREE.DirectionalLight(0xf2f6ff, 1.0), rimR = new THREE.DirectionalLight(0xfff6ee, .9); rimL.position.set(-4, 1.8, -2.4); rimR.position.set(4, 1.6, -2.2); scene.add(rimL, rimR); return { key, rimL, rimR };
}
