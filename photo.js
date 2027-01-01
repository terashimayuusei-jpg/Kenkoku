// 写真らしい仕上げ。顔の場面をいったん内部に描き、やわらかい光のにじみ、フィルムの階調、粒子を重ねて画面に出す。
import * as THREE from './vendor/three.min.js';
const VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function createPhoto(R) {
  const gl = R.getContext(), ext = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const can = (fmt, n) => { const f = gl.createFramebuffer(), b = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, 8, 8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, b); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && !gl.getError(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(b); return ok; };
  const half = ext && can(gl.RGBA16F, 0), type = half ? THREE.HalfFloatType : THREE.UnsignedByteType, msaa = [4, 2].find(n => can(half ? gl.RGBA16F : gl.RGBA8, n)) || 0; R.resetState(); // 端末が描けるいちばん良い形式を選ぶ
  const mk = (samples, depth) => new THREE.WebGLRenderTarget(4, 4, { type, samples, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), rt = mk(msaa, true), a = mk(0, false), b = mk(0, false);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene(); quad.frustumCulled = false; scene.add(quad);
  const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vU;' + fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const blur = mat('uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=texture2D(t,vU).rgb*.227; c+=(texture2D(t,vU+d*1.385).rgb+texture2D(t,vU-d*1.385).rgb)*.3162; c+=(texture2D(t,vU+d*3.231).rgb+texture2D(t,vU-d*3.231).rgb)*.0703; gl_FragColor=vec4(min(c,vec3(4.)),1.); }', { t: { value: null }, d: { value: new THREE.Vector2() } });
  const out = mat(`uniform sampler2D t,g; uniform float uT; uniform vec2 uR;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    vec3 film(vec3 x){ float s=.76,d=.15; float mn=min(x.r,min(x.g,x.b)); float o=mn<.08?mn-6.25*mn*mn:.04; x-=o; float p=max(x.r,max(x.g,x.b)); if(p>=s){ float q=1.-s; float n=1.-q*q/(p+q-s); x*=n/p; float w=1.-1./(d*(p-n)+1.); x=mix(x,vec3(n),w); } return x; }
    vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); }
    void main(){ vec3 c=texture2D(t,vU).rgb, b=texture2D(g,vU).rgb; c=mix(c,max(c,b),.16)+b*.035; c=srgb(clamp(film(c*1.22),0.,1.));
      c=mix(c,c*c*(3.-2.*c),.30); c=.014+c*.98; float l=dot(c,vec3(.3,.59,.11)); c+=(h(gl_FragCoord.xy+uT)-.5)*.022*(1.-.6*l); gl_FragColor=vec4(c,1.); }`, { t: { value: null }, g: { value: null }, uT: { value: 0 }, uR: { value: new THREE.Vector2() } });
  // 背景のスクリーン: 奥の光だまりと、色の気配
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vU; uniform vec3 uA,uB; uniform vec2 uC; uniform float uAs; void main(){ vec2 p=(vU-uC)*vec2(uAs,1.); float r=length(p); gl_FragColor=vec4(mix(uA,uB,smoothstep(.05,1.05,r)),1.); }', uniforms: { uA: { value: new THREE.Color('#e9e9e7') }, uB: { value: new THREE.Color('#b9b9b8') }, uC: { value: new THREE.Vector2(.5, .6) }, uAs: { value: .6 } }, depthTest: false, depthWrite: false, toneMapped: false })); bg.renderOrder = -100; bg.frustumCulled = false;
  let w = 0, h = 0; const S = new THREE.Vector2(), draw = (m, target) => { quad.material = m; R.setRenderTarget(target); R.render(scene, cam); };
  return {
    bg, res: { value: new THREE.Vector2(800, 800) },
    backdrop(color) { const c = new THREE.Color(color); bg.material.uniforms.uA.value.set('#eeedeb').lerp(c, .07); bg.material.uniforms.uB.value.set('#bdbcba').lerp(c, .20); },
    render(sc, cm, center = .6) {
      R.getDrawingBufferSize(S); if (S.x !== w || S.y !== h) { w = S.x; h = S.y; rt.setSize(w, h); a.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); b.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); this.res.value.set(w, h); bg.material.uniforms.uAs.value = w / h; } bg.material.uniforms.uC.value.y = center;
      const tm = R.toneMapping, au = R.shadowMap.autoUpdate; R.toneMapping = 0; R.setRenderTarget(rt); R.render(sc, cm); R.shadowMap.autoUpdate = false; const B = blur.uniforms, px = Math.min(w, h) / 420; B.t.value = rt.texture; B.d.value.set(px * 1.2 / w * 2, 0); draw(blur, a); B.t.value = a.texture; B.d.value.set(0, px * 1.2 / h * 2); draw(blur, b); B.t.value = b.texture; B.d.value.set(px * 3 / w * 2, 0); draw(blur, a); B.t.value = a.texture; B.d.value.set(0, px * 3 / h * 2); draw(blur, b);
      out.uniforms.t.value = rt.texture; out.uniforms.g.value = b.texture; out.uniforms.uT.value = (out.uniforms.uT.value + 7.13) % 97; draw(out, null); R.toneMapping = tm; R.shadowMap.autoUpdate = au;
    },
  };
}
