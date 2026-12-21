import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tScene, vUv);
    float luma = max(c.r, max(c.g, c.b));
    float soft = clamp((luma - uThreshold + 0.25) / 0.5, 0.0, 1.0);
    soft = soft * soft * (3.0 - 2.0 * soft);
    float contrib = max(luma - uThreshold, 0.0) + soft * 0.12;
    vec3 outCol = luma > 0.0001 ? c.rgb * (contrib / luma) : vec3(0.0);
    gl_FragColor = vec4(min(outCol, vec3(4.0)), 1.0);
  }
`;

const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
    sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
    sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uStrength;
  uniform float uExposure;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSRGB(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec4 base = texture2D(tScene, vUv);
    vec3 bloom = texture2D(tBloom, vUv).rgb * uStrength;
    vec3 hdr = (base.rgb + bloom) * uExposure;
    vec3 srgb = linearToSRGB(acesFilm(hdr));
    // Preserva la transparencia de la cámara y proyecta el bloom de forma aditiva sobre el video
    gl_FragColor = vec4(srgb, base.a);
  }
`;

/**
 * Bloom selectivo liviano y compatible con fondo transparente (cámara trasera).
 * Renderiza en HalfFloat, extrae altas luces a 1/4 de resolución y aplica desenfoque gaussiano separable.
 */
export class SelectiveBloom {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = false;
    this.strength = 0.55;
    this.threshold = 0.92;

    const opts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    };
    const bOpts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };

    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.bloomRT1 = new THREE.WebGLRenderTarget(1, 1, bOpts);
    this.bloomRT2 = new THREE.WebGLRenderTarget(1, 1, bOpts);

    // Triángulo fullscreen sin cámara compleja
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.brightMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_FRAG,
      uniforms: { tScene: { value: null }, uThreshold: { value: this.threshold } },
      depthTest: false, depthWrite: false,
    });
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uStrength: { value: this.strength },
        uExposure: { value: 1.05 },
      },
      depthTest: false, depthWrite: false,
    });

    this.quad = new THREE.Mesh(geo, this.brightMat);
    this.fsScene = new THREE.Scene();
    this.fsScene.add(this.quad);
    this._w = 0;
    this._h = 0;
  }

  resize(w, h, pr) {
    const rw = Math.max(2, Math.floor(w * pr));
    const rh = Math.max(2, Math.floor(h * pr));
    if (rw === this._w && rh === this._h) return;
    this._w = rw;
    this._h = rh;
    this.sceneRT.setSize(rw, rh);
    const bw = Math.max(2, rw >> 2);
    const bh = Math.max(2, rh >> 2);
    this.bloomRT1.setSize(bw, bh);
    this.bloomRT2.setSize(bw, bh);
  }

  render(scene, camera) {
    const r = this.renderer;
    if (!this.enabled || r.xr.isPresenting) {
      r.render(scene, camera);
      return;
    }
    const sz = r.getDrawingBufferSize(new THREE.Vector2());
    if (sz.x !== this._w || sz.y !== this._h) {
      this.resize(sz.x, sz.y, 1);
    }

    const prevTM = r.toneMapping;
    const prevAutoClear = r.autoClear;
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = true;

    // 1. Escena HDR -> sceneRT
    r.setRenderTarget(this.sceneRT);
    r.clear(true, true, false);
    r.render(scene, camera);

    // 2. Extracción de altas luces -> bloomRT1
    this.quad.material = this.brightMat;
    this.brightMat.uniforms.tScene.value = this.sceneRT.texture;
    this.brightMat.uniforms.uThreshold.value = this.threshold;
    r.setRenderTarget(this.bloomRT1);
    r.render(this.fsScene, this.fsCam);

    // 3. Desenfoque horizontal -> bloomRT2
    const bw = this.bloomRT1.width;
    const bh = this.bloomRT1.height;
    this.quad.material = this.blurMat;
    this.blurMat.uniforms.tInput.value = this.bloomRT1.texture;
    this.blurMat.uniforms.uDir.value.set(1.5 / bw, 0);
    r.setRenderTarget(this.bloomRT2);
    r.render(this.fsScene, this.fsCam);

    // 4. Desenfoque vertical -> bloomRT1
    this.blurMat.uniforms.tInput.value = this.bloomRT2.texture;
    this.blurMat.uniforms.uDir.value.set(0, 1.5 / bh);
    r.setRenderTarget(this.bloomRT1);
    r.render(this.fsScene, this.fsCam);

    // 5. Composición ACES + sRGB preservando alpha -> pantalla
    this.quad.material = this.compMat;
    this.compMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compMat.uniforms.tBloom.value = this.bloomRT1.texture;
    this.compMat.uniforms.uStrength.value = this.strength;
    this.compMat.uniforms.uExposure.value = r.toneMappingExposure;
    r.setRenderTarget(null);
    r.clear(true, true, false);
    r.render(this.fsScene, this.fsCam);

    r.toneMapping = prevTM;
    r.autoClear = prevAutoClear;
  }
}
