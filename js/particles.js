import * as THREE from 'three';

const tmpColor = new THREE.Color();

/**
 * Sistema de partículas GPU con THREE.Points y ShaderMaterial.
 * Todo vive en arrays tipados preasignados: emitir y actualizar no crea objetos
 * (sin basura para el recolector = sin micro cortes al disparar seguido).
 */
export class ParticleSystem {
  constructor(scene, { max = 800, blending = THREE.AdditiveBlending, texture, pixelRatio = 1 } = {}) {
    this.max = max;
    this.density = 1;
    this.count = 0;

    // Estado de simulación (SoA)
    this.px = new Float32Array(max); this.py = new Float32Array(max); this.pz = new Float32Array(max);
    this.vx = new Float32Array(max); this.vy = new Float32Array(max); this.vz = new Float32Array(max);
    this.cr = new Float32Array(max); this.cg = new Float32Array(max); this.cb = new Float32Array(max);
    this.size0 = new Float32Array(max); this.size1 = new Float32Array(max);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.alpha0 = new Float32Array(max);

    // Buffers de GPU
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.alphas = new Float32Array(max);
    this.sizes = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      fog: false,
      uniforms: {
        map: { value: texture },
        scale: { value: (window.innerHeight * pixelRatio) / 2 },
      },
      vertexShader: `
        attribute float size;
        attribute float alpha;
        attribute vec3 pcolor;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float scale;
        void main() {
          vColor = pcolor;
          vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / max(0.05, -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D map;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
        }
      `,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 15;
    scene.add(this.points);
    this.geo = geo;
    this.cursor = 0;
  }

  setScale(heightPx) {
    this.material.uniforms.scale.value = heightPx / 2;
  }

  emit({ pos, vel, color = 0xffffff, size = 0.1, sizeEnd = 0, life = 0.4, gravity = 0, drag = 0, alphaStart = 1 }) {
    if (this.density < 1 && Math.random() > this.density) return;
    let i;
    if (this.count < this.max) {
      i = this.count++;
    } else {
      // Pool lleno: reemplaza en ronda
      i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
    }
    this.px[i] = pos.x; this.py[i] = pos.y; this.pz[i] = pos.z;
    this.vx[i] = vel.x; this.vy[i] = vel.y; this.vz[i] = vel.z;
    if (typeof color === 'number') tmpColor.setHex(color); else tmpColor.copy(color);
    this.cr[i] = tmpColor.r; this.cg[i] = tmpColor.g; this.cb[i] = tmpColor.b;
    this.size0[i] = size; this.size1[i] = sizeEnd;
    this.life[i] = life; this.maxLife[i] = life;
    this.grav[i] = gravity; this.drag[i] = drag; this.alpha0[i] = alphaStart;
  }

  _copy(from, to) {
    this.px[to] = this.px[from]; this.py[to] = this.py[from]; this.pz[to] = this.pz[from];
    this.vx[to] = this.vx[from]; this.vy[to] = this.vy[from]; this.vz[to] = this.vz[from];
    this.cr[to] = this.cr[from]; this.cg[to] = this.cg[from]; this.cb[to] = this.cb[from];
    this.size0[to] = this.size0[from]; this.size1[to] = this.size1[from];
    this.life[to] = this.life[from]; this.maxLife[to] = this.maxLife[from];
    this.grav[to] = this.grav[from]; this.drag[to] = this.drag[from]; this.alpha0[to] = this.alpha0[from];
  }

  update(dt) {
    // 1) Simulación + compactado (los vivos quedan contiguos al inicio)
    let n = this.count;
    let i = 0;
    while (i < n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        n--;
        if (i !== n) this._copy(n, i);
        continue; // reprocesa el índice i con la partícula movida
      }
      this.vy[i] -= this.grav[i] * dt;
      const d = this.drag[i];
      if (d > 0) {
        const k = Math.max(0, 1 - d * dt);
        this.vx[i] *= k; this.vy[i] *= k; this.vz[i] *= k;
      }
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      i++;
    }
    this.count = n;
    if (this.cursor >= n) this.cursor = 0;

    // 2) Volcado a los buffers de GPU
    const pos = this.positions, col = this.colors;
    for (let j = 0; j < n; j++) {
      const j3 = j * 3;
      pos[j3] = this.px[j]; pos[j3 + 1] = this.py[j]; pos[j3 + 2] = this.pz[j];
      col[j3] = this.cr[j]; col[j3 + 1] = this.cg[j]; col[j3 + 2] = this.cb[j];
      const k = this.life[j] / this.maxLife[j];
      this.alphas[j] = this.alpha0[j] * k;
      this.sizes[j] = this.size1[j] + (this.size0[j] - this.size1[j]) * k;
    }

    this.geo.setDrawRange(0, n);
    if (n > 0 || this._hadParticles) {
      const a = this.geo.attributes;
      a.position.needsUpdate = true;
      a.pcolor.needsUpdate = true;
      a.alpha.needsUpdate = true;
      a.size.needsUpdate = true;
      // Sube solo la parte usada
      a.position.clearUpdateRanges?.(); a.position.addUpdateRange?.(0, n * 3);
      a.pcolor.clearUpdateRanges?.(); a.pcolor.addUpdateRange?.(0, n * 3);
      a.alpha.clearUpdateRanges?.(); a.alpha.addUpdateRange?.(0, n);
      a.size.clearUpdateRanges?.(); a.size.addUpdateRange?.(0, n);
    }
    this._hadParticles = n > 0;
  }
}
