import * as THREE from 'three';

/** Sistema de partículas GPU con THREE.Points y ShaderMaterial. */
export class ParticleSystem {
  constructor(scene, { max = 800, blending = THREE.AdditiveBlending, texture, pixelRatio = 1 } = {}) {
    this.max = max;
    this.pool = [];
    this.cursor = 0;

    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.alphas = new Float32Array(max);
    this.sizes = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('pcolor', colAttr);
    geo.setAttribute('alpha', alphaAttr);
    geo.setAttribute('size', sizeAttr);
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
  }

  setScale(heightPx) {
    this.material.uniforms.scale.value = heightPx / 2;
  }

  emit({ pos, vel, color = 0xffffff, size = 0.1, sizeEnd = 0, life = 0.4, gravity = 0, drag = 0, alphaStart = 1 }) {
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    const p = {
      x: pos.x, y: pos.y, z: pos.z,
      vx: vel.x, vy: vel.y, vz: vel.z,
      r: c.r, g: c.g, b: c.b,
      size, sizeEnd, life, maxLife: life,
      gravity, drag, alphaStart,
    };
    if (this.pool.length < this.max) {
      this.pool.push(p);
    } else {
      this.pool[this.cursor] = p;
      this.cursor = (this.cursor + 1) % this.max;
    }
  }

  update(dt) {
    let n = this.pool.length;
    for (let i = n - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pool[i] = this.pool[--n];
        this.pool.pop();
        continue;
      }
      p.vy -= p.gravity * dt;
      if (p.drag > 0) {
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d; p.vy *= d; p.vz *= d;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const k = p.life / p.maxLife;
      const i3 = i * 3;
      this.positions[i3] = p.x;
      this.positions[i3 + 1] = p.y;
      this.positions[i3 + 2] = p.z;
      this.colors[i3] = p.r;
      this.colors[i3 + 1] = p.g;
      this.colors[i3 + 2] = p.b;
      this.alphas[i] = p.alphaStart * k;
      this.sizes[i] = p.sizeEnd + (p.size - p.sizeEnd) * k;
    }

    this.geo.setDrawRange(0, n);
    if (n > 0) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.pcolor.needsUpdate = true;
      this.geo.attributes.alpha.needsUpdate = true;
      this.geo.attributes.size.needsUpdate = true;
    }
  }
}
