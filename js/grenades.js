import * as THREE from 'three';
import { buildGrenadeModel } from './pickups.js';
import { glowTexture } from './gfx.js';
import { sfx } from './audio.js';

/** Granada lanzada con física de rebote y temporizador de explosión. */
export class Grenade {
  constructor(scene, pos, vel, floorY = 0, fuse = 1.6, onExplode = null) {
    this.scene = scene;
    this.vel = vel.clone();
    this.floorY = floorY;
    this.fuse = fuse;
    this.maxFuse = fuse;
    this.onExplode = onExplode;
    this.removed = false;

    const root = new THREE.Group();
    root.position.copy(pos);
    this.root = root;

    this.model = buildGrenadeModel();
    this.model.scale.setScalar(1.25);
    root.add(this.model);

    this.light = new THREE.PointLight(0xff2a2a, 2, 2.5);
    this.light.position.y = 0.1;
    root.add(this.light);

    this.led = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('255,60,40'),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }));
    this.led.position.y = 0.12;
    this.led.scale.setScalar(0.22);
    root.add(this.led);

    this.ang = new THREE.Vector3(6, 4, 5);
    scene.add(root);
  }

  update(dt) {
    if (this.removed) return;
    this.fuse -= dt;
    if (this.fuse <= 0) {
      const pos = this.root.position.clone();
      this.dispose();
      this.onExplode?.(pos);
      return;
    }

    this.vel.y -= 9.8 * dt;
    this.root.position.addScaledVector(this.vel, dt);
    this.model.rotation.x += this.ang.x * dt;
    this.model.rotation.y += this.ang.y * dt;
    this.model.rotation.z += this.ang.z * dt;

    if (this.root.position.y < this.floorY + 0.07) {
      this.root.position.y = this.floorY + 0.07;
      if (Math.abs(this.vel.y) > 1.0) sfx.bounce();
      this.vel.y = Math.abs(this.vel.y) * 0.35;
      this.vel.x *= 0.6;
      this.vel.z *= 0.6;
      this.ang.multiplyScalar(0.6);
    }

    // Parpadeo acelerado antes de explotar
    const progress = 1 - this.fuse / this.maxFuse;
    const freq = 10 + progress * 35;
    const on = Math.sin((this.maxFuse - this.fuse) * freq) > 0;
    this.light.intensity = on ? 3.5 : 0.2;
    this.led.visible = on;
  }

  dispose() {
    if (this.removed) return;
    this.removed = true;
    this.scene.remove(this.root);
    this.root.traverse(o => {
      if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    });
    this.led.material.dispose();
  }
}
