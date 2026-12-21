import * as THREE from 'three';

const geoCache = new Map();
const glowCache = new Map();
const surfaceCanvasCache = new Map();
const surfaceTexCache = new Map();

// Mismo tamaño para los reflejos fijos y los de la cámara: si difieren, three.js recompila TODOS los shaders al cambiar.
const ENV_SIZE = 128;

/** Configura el renderer con tone mapping ACES y sombras PCF. */
export function setupRenderer(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

/** Genera un mapa de entorno procedural tipo estudio para reflejos PBR. */
export function createEnvTexture(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const room = new THREE.Mesh(
    new THREE.BoxGeometry(12, 8, 12),
    new THREE.MeshStandardMaterial({ color: 0x3a4352, roughness: 0.9, side: THREE.BackSide })
  );
  envScene.add(room);

  const panel = (w, h, color, pos, rot) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.rotation.set(...rot);
    envScene.add(m);
  };

  // Softboxes de estudio con bordes definidos para reflejos nítidos en metales
  panel(7, 7, new THREE.Color(1, 1, 1).multiplyScalar(7.5), [0, 3.92, 0], [Math.PI / 2, 0, 0]);
  panel(6, 1.4, new THREE.Color(1, 0.98, 0.95).multiplyScalar(5.0), [0, 3.2, -4.5], [0.4, 0, 0]);
  panel(4.5, 3.2, new THREE.Color(4.2, 2.0, 0.8), [5.92, 0.8, 0], [0, -Math.PI / 2, 0]);
  panel(4.5, 3.2, new THREE.Color(0.7, 1.8, 4.0), [-5.92, 0.8, 0], [0, Math.PI / 2, 0]);
  panel(5.5, 2.6, new THREE.Color(1.5, 1.65, 1.9), [0, 1.0, 5.92], [0, Math.PI, 0]);
  panel(4.5, 2.2, new THREE.Color(1.1, 1.25, 1.5), [0, 1.0, -5.92], [0, 0, 0]);
  // Rebote tenue en el piso para no dejar la parte inferior de los metales negra
  panel(9, 9, new THREE.Color(0.35, 0.38, 0.45), [0, -3.92, 0], [-Math.PI / 2, 0, 0]);

  const light = new THREE.PointLight(0xffffff, 24, 24);
  light.position.set(0, 2.5, 0);
  envScene.add(light);

  const rt = pmrem.fromScene(envScene, 0.035, 0.1, 100, { size: ENV_SIZE });
  pmrem.dispose();
  envScene.traverse(o => {
    if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
  });
  return rt.texture;
}

/**
 * Mapa de reflejos (IBL) en vivo a partir del video de la cámara trasera.
 * Cada 6 s muestrea el entorno real en un canvas equirectangular chico
 * y genera un PMREM liviano para que cromo, oro y metales reflejen el lugar real.
 */
export class CameraEnvProbe {
  constructor(renderer, fallbackEnv) {
    this.renderer = renderer;
    this.fallbackEnv = fallbackEnv;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.canvas = document.createElement('canvas');
    this.canvas.width = ENV_SIZE * 4;
    this.canvas.height = ENV_SIZE * 2;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.mapping = THREE.EquirectangularReflectionMapping;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.currentRT = null;
    this.timer = 0.2;
    this.active = false;
  }

  update(dt, videoEl, scene, enabled) {
    if (!enabled || !videoEl || videoEl.readyState < 2) {
      if (this.active) {
        this.active = false;
        scene.environment = this.fallbackEnv;
      }
      return;
    }
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 6;
    try {
      const ctx = this.ctx;
      // Franja central: video reflejado en espejo para continuidad horizontal 360°
      ctx.save();
      ctx.scale(this.canvas.width / 64, this.canvas.height / 32);
      ctx.save();
      ctx.filter = 'blur(1.5px) saturate(1.15) brightness(1.15)';
      ctx.drawImage(videoEl, 0, 0, 32, 32);
      ctx.translate(64, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoEl, 0, 0, 32, 32);
      ctx.restore();
      // Suave refuerzo de luz superior y piso oscuro para reflejos metálicos nítidos
      const topGrd = ctx.createLinearGradient(0, 0, 0, 12);
      topGrd.addColorStop(0, 'rgba(255,255,255,0.45)');
      topGrd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = topGrd;
      ctx.fillRect(0, 0, 64, 12);
      const botGrd = ctx.createLinearGradient(0, 22, 0, 32);
      botGrd.addColorStop(0, 'rgba(0,0,0,0)');
      botGrd.addColorStop(1, 'rgba(10,12,18,0.45)');
      ctx.fillStyle = botGrd;
      ctx.fillRect(0, 22, 64, 10);
      ctx.restore();

      this.tex.needsUpdate = true;
      this.currentRT = this.pmrem.fromEquirectangular(this.tex, this.currentRT);
      scene.environment = this.currentRT.texture;
      this.active = true;
    } catch {
      // ignorar si el frame de video no está listo
    }
  }
}

/** Plano transparente que solo recibe sombras sobre el video/AR. */
export function createShadowCatcher() {
  const geo = new THREE.PlaneGeometry(60, 60);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShadowMaterial({ opacity: 0.38 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}

/** Caja con bordes redondeados cacheada (no disponer desde enemigos). */
export function roundedBox(w, h, d, r = 0.02, seg = 2) {
  const rClamped = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const key = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${rClamped.toFixed(4)},${seg}`;
  if (geoCache.has(key)) return geoCache.get(key);

  const hw = Math.max(0.001, w / 2 - rClamped);
  const hh = Math.max(0.001, h / 2 - rClamped);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const depth = Math.max(0.001, d - 2 * rClamped);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: rClamped,
    bevelSize: rClamped,
    bevelSegments: seg,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  geoCache.set(key, geo);
  return geo;
}

/** Geometría cacheada por clave: se sube a la GPU una sola vez y se comparte entre enemigos. */
export function cachedGeo(key, factory) {
  let g = geoCache.get(key);
  if (!g) {
    g = factory();
    g.userData.shared = true;
    geoCache.set(key, g);
  }
  return g;
}

/** Geometría de revolución (torno) cacheada a partir de pares [radio, y]. */
export function latheGeo(key, points2D, seg = 16) {
  return cachedGeo(key, () => new THREE.LatheGeometry(
    points2D.map(([r, y]) => new THREE.Vector2(r, y)),
    seg
  ));
}

function makeSurfaceCanvas(kind) {
  if (surfaceCanvasCache.has(kind)) return surfaceCanvasCache.get(kind);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rand = mulberry32(kind.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17));

  if (kind === 'brushedMetal') {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const v = 108 + Math.floor(rand() * 40);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, 256, 1);
    }
    for (let i = 0; i < 600; i++) {
      const x = rand() * 256, y = rand() * 256, w = 16 + rand() * 48;
      const v = rand() < 0.5 ? 165 : 92;
      g.fillStyle = `rgba(${v},${v},${v},0.28)`;
      g.fillRect(x, y, w, 1);
    }
  } else if (kind === 'stippledPolymer') {
    g.fillStyle = '#787878';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const v = 85 + Math.floor(rand() * 90);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x + (y % 8 === 0 ? 0 : 2), y, 2, 2);
      }
    }
  } else if (kind === 'woodColor' || kind === 'woodBump') {
    const isColor = kind === 'woodColor';
    g.fillStyle = isColor ? '#6e3f1f' : '#808080';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const wave = Math.sin(y * 0.08) * 14 + Math.sin(y * 0.23) * 6;
      const shade = 0.72 + rand() * 0.45 + Math.sin((y + wave) * 0.16) * 0.18;
      if (isColor) {
        const r = Math.min(255, Math.round(115 * shade));
        const gr = Math.min(255, Math.round(66 * shade));
        const b = Math.min(255, Math.round(32 * shade));
        g.fillStyle = `rgb(${r},${gr},${b})`;
      } else {
        const v = Math.max(40, Math.min(220, Math.round(128 * shade)));
        g.fillStyle = `rgb(${v},${v},${v})`;
      }
      g.fillRect(0, y, 256, 2);
    }
  } else if (kind === 'hexArmor') {
    g.fillStyle = '#8a8a8a';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#525252';
    g.lineWidth = 2;
    const r = 16, dx = r * 1.5, dy = r * Math.sqrt(3);
    for (let row = -1; row < 12; row++) {
      for (let col = -1; col < 14; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 ? dy / 2 : 0);
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
    }
  } else if (kind === 'zombieSkin') {
    g.fillStyle = '#848880';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 256, y = rand() * 256, rad = 3 + rand() * 14;
      const v = rand() < 0.5 ? 95 : 165;
      g.fillStyle = `rgba(${v},${v + 6},${v},0.16)`;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(55,60,52,0.35)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 36; i++) {
      let x = rand() * 256, y = rand() * 256;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 24; y += (rand() - 0.5) * 24;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  } else { // clothWeave
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const v = 105 + Math.floor(rand() * 45);
      g.fillStyle = `rgba(${v},${v},${v},0.55)`;
      g.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += 3) {
      const v = 105 + Math.floor(rand() * 45);
      g.fillStyle = `rgba(${v},${v},${v},0.55)`;
      g.fillRect(x, 0, 1, 256);
    }
  }

  surfaceCanvasCache.set(kind, c);
  return c;
}

function wrapSurfaceTex(kind, rx, ry, srgb = false) {
  const key = `${kind},${rx},${ry},${srgb ? 1 : 0}`;
  if (surfaceTexCache.has(key)) return surfaceTexCache.get(key);
  const tex = new THREE.CanvasTexture(makeSurfaceCanvas(kind));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  surfaceTexCache.set(key, tex);
  return tex;
}

/** Genera y cachea texturas PBR procedurales (metal, polímero, madera, armadura, piel, tela). */
export function surfaceTex(kind, repeatX = 1, repeatY = 1) {
  if (kind === 'woodGrain') {
    return {
      map: wrapSurfaceTex('woodColor', repeatX, repeatY, true),
      bump: wrapSurfaceTex('woodBump', repeatX, repeatY, false),
    };
  }
  return wrapSurfaceTex(kind, repeatX, repeatY, false);
}

// Una sola función compartida => todos los materiales con borde comparten el mismo programa GPU.
function rimOnBeforeCompile(shader) {
  shader.uniforms.rimColor = { value: this.userData.rimColor };
  shader.uniforms.rimPower = { value: this.userData.rimPower };
  shader.fragmentShader = 'uniform vec3 rimColor;\nuniform float rimPower;\n' + shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `{
      float rimF = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
      outgoingLight += rimColor * pow( rimF, rimPower );
    }
    #include <opaque_fragment>`
  );
}

/**
 * Agrega luz de borde (rim light / fresnel) a un material estándar o físico.
 * Hace que los enemigos se despeguen del video de la cámara sin necesitar post-procesado.
 */
export function applyRim(material, color = 0x88ccff, strength = 0.6, power = 2.6) {
  material.userData.rimColor = new THREE.Color(color).multiplyScalar(strength);
  material.userData.rimPower = power;
  material.onBeforeCompile = rimOnBeforeCompile;
  material.customProgramCacheKey = () => 'rim1';
  return material;
}

/** Textura radial suave cacheada para halos aditivos. */
export function glowTexture(color = '255,255,255') {
  if (glowCache.has(color)) return glowCache.get(color);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${color}, 1)`);
  grd.addColorStop(0.3, `rgba(${color}, 0.55)`);
  grd.addColorStop(0.7, `rgba(${color}, 0.12)`);
  grd.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  glowCache.set(color, tex);
  return tex;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFloorTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2f36';
  g.fillRect(0, 0, 512, 512);

  const rand = mulberry32(42);
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 34 + Math.floor(rand() * 24);
    g.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    g.fillRect(x, y, 2, 2);
  }

  // Franja de precaución diagonal sutil
  g.save();
  g.strokeStyle = 'rgba(215, 155, 45, 0.25)';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(0, 512);
  g.lineTo(128, 384);
  g.stroke();
  g.restore();

  // Juntas de baldosas cada 128 px
  g.fillStyle = '#1a1d22';
  for (let p = 0; p < 512; p += 128) {
    g.fillRect(p, 0, 3, 512);
    g.fillRect(0, p, 512, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(35, 35);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  return tex;
}

function makeBuildingTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0c1119';
  g.fillRect(0, 0, 128, 256);
  const rand = mulberry32(99);
  for (let y = 12; y < 244; y += 16) {
    for (let x = 10; x < 118; x += 18) {
      if (rand() < 0.45) {
        g.fillStyle = rand() < 0.8 ? '#ffd27a' : '#7ae7ff';
        g.fillRect(x, y, 10, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Construye la arena 3D completa para el modo sin cámara / menú. */
export function createArena(renderer) {
  const arena = new THREE.Group();
  arena.userData.fog = new THREE.Fog(0x2a4566, 18, 60);

  // Domo de cielo con gradiente y resplandor en el horizonte
  const skyGeo = new THREE.SphereGeometry(70, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x0b1430) },
      horizon: { value: new THREE.Color(0x3d6a96) },
      glow: { value: new THREE.Color(0xff8a4a) },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 glow;
      varying vec3 vLocalPos;
      void main() {
        float h = normalize(vLocalPos).y;
        vec3 col = mix(horizon, top, smoothstep(0.0, 0.5, max(h, 0.0)));
        col += glow * pow(max(0.0, 1.0 - abs(h) * 4.0), 3.0) * 0.35;
        if (h < 0.0) col = horizon * 0.6;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  arena.add(sky);

  // Suelo de hormigón
  const floorGeo = new THREE.PlaneGeometry(140, 140);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: makeFloorTexture(renderer),
    roughness: 0.85,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  arena.add(floor);

  // Anillos tácticos en el piso
  const ring1 = new THREE.Mesh(
    new THREE.RingGeometry(11.4, 11.55, 128).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.72, 0.24), toneMapped: false })
  );
  ring1.position.y = 0.01;
  arena.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.RingGeometry(2.96, 3.02, 96).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.35 })
  );
  ring2.position.y = 0.01;
  arena.add(ring2);

  // Utilería en anillo de 13–26 m (no bloquea spawns ni disparos)
  const rand = mulberry32(7);
  const crateMatA = new THREE.MeshStandardMaterial({ color: 0x6b5a3a, roughness: 0.7, metalness: 0.15 });
  const crateMatB = new THREE.MeshStandardMaterial({ color: 0x3e4a3a, roughness: 0.65, metalness: 0.2 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xff6a24 });
  const concMat = new THREE.MeshStandardMaterial({ color: 0x555c66, roughness: 0.9, metalness: 0.05 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.45, metalness: 0.6 });
  const cyanEmissive = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 2, toneMapped: false });
  const orangeEmissive = new THREE.MeshStandardMaterial({ color: 0xff6a24, emissive: 0xff6a24, emissiveIntensity: 2, toneMapped: false });

  // Cajas
  for (let i = 0; i < 18; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 13 + rand() * 12;
    const s = 1.0 + rand() * 0.6;
    const grp = new THREE.Group();
    const box = new THREE.Mesh(roundedBox(s, s, s, 0.04), i % 2 === 0 ? crateMatA : crateMatB);
    box.position.y = s / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    grp.add(box);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(s + 0.01, s * 0.12, s + 0.01), stripeMat);
    stripe.position.y = s * 0.72;
    grp.add(stripe);
    grp.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    grp.rotation.y = rand() * Math.PI;
    arena.add(grp);
  }

  // Barreras de hormigón (perfil trapezoidal)
  const bShape = new THREE.Shape();
  bShape.moveTo(-0.35, 0);
  bShape.lineTo(0.35, 0);
  bShape.lineTo(0.16, 1.05);
  bShape.lineTo(-0.16, 1.05);
  bShape.closePath();
  const barrierGeo = new THREE.ExtrudeGeometry(bShape, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  barrierGeo.translate(0, 0, -1.2);
  barrierGeo.computeVertexNormals();
  barrierGeo.userData.shared = true;

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    const dist = 13.5 + rand() * 7;
    const m = new THREE.Mesh(barrierGeo, concMat);
    m.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    m.rotation.y = ang + Math.PI / 2;
    m.castShadow = true;
    m.receiveShadow = true;
    arena.add(m);
  }

  // Pilares altos con tiras emisivas
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.5;
    const dist = 18 + rand() * 7;
    const h = 4 + rand() * 3;
    const grp = new THREE.Group();
    const col = new THREE.Mesh(roundedBox(0.9, h, 0.9, 0.05), pillarMat);
    col.position.y = h / 2;
    col.castShadow = true;
    col.receiveShadow = true;
    grp.add(col);
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, h * 0.75, 0.12),
      i % 2 === 0 ? cyanEmissive : orangeEmissive
    );
    strip.position.y = h * 0.5;
    grp.add(strip);
    grp.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    grp.lookAt(0, 0, 0);
    arena.add(grp);
  }

  // Torres lejanas en el horizonte
  const winTex = makeBuildingTexture();
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    emissiveMap: winTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.9,
    roughness: 0.8,
  });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.18;
    const dist = 42 + rand() * 12;
    const w = 4 + rand() * 4;
    const h = 14 + rand() * 18;
    const d = 4 + rand() * 4;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
    tower.position.set(Math.cos(ang) * dist, h / 2, Math.sin(ang) * dist);
    tower.rotation.y = rand() * Math.PI;
    arena.add(tower);
  }

  return arena;
}
