import * as THREE from 'three';

function radialTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, outer);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Efectos visuales: fogonazo, trazadoras e impactos. */
export class FX {
  constructor(scene) {
    this.scene = scene;
    this.flashTex = radialTexture('rgba(255,255,230,1)', 'rgba(255,170,60,0.8)');
    this.sparkTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,200,80,0.7)');
    this.items = [];
  }

  /** Fogonazo pegado a la boca del arma (muzzle es hijo de la cámara). */
  createMuzzleFlash(muzzle) {
    const mat = new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(0.12);
    sprite.visible = false;
    sprite.renderOrder = 20;
    muzzle.add(sprite);
    const light = new THREE.PointLight(0xffb060, 0, 3);
    muzzle.add(light);
    return { sprite, light, t: 0 };
  }

  showMuzzleFlash(flash, size = 0.12) {
    flash.t = 0.05;
    flash.sprite.visible = true;
    flash.sprite.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    flash.sprite.material.rotation = Math.random() * Math.PI;
    flash.light.intensity = 3;
  }

  updateMuzzleFlash(flash, dt) {
    if (flash.t > 0) {
      flash.t -= dt;
      if (flash.t <= 0) { flash.sprite.visible = false; flash.light.intensity = 0; }
    }
  }

  tracer(from, to, color = 0xffe08a) {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.items.push({ obj: line, life: 0.07, max: 0.07, kind: 'line' });
  }

  impact(point, color = 0xffd080, size = 0.18) {
    const mat = new THREE.SpriteMaterial({ map: this.sparkTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const s = new THREE.Sprite(mat);
    s.position.copy(point);
    s.scale.setScalar(size * 0.4);
    this.scene.add(s);
    this.items.push({ obj: s, life: 0.18, max: 0.18, kind: 'sprite', size });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      const k = Math.max(0, it.life / it.max);
      it.obj.material.opacity = k;
      if (it.kind === 'sprite') it.obj.scale.setScalar(it.size * (1.2 - k * 0.8));
      if (it.life <= 0) {
        this.scene.remove(it.obj);
        it.obj.material.dispose();
        if (it.obj.geometry && it.kind === 'line') it.obj.geometry.dispose();
        this.items.splice(i, 1);
      }
    }
  }
}
