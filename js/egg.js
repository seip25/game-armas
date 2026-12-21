import * as THREE from 'three';
import { eggGeometry, makeEnemyMaterial } from './enemyModels.js';
import { ENEMY_TYPES } from './enemies.js';

const HATCH = 6; // segundos hasta que nace la araña
const CFG = { ...ENEMY_TYPES.reina, name: 'Huevo', boss: false, points: 40, summon: null, death: 'debris', explode: false };

/** Huevo de la reina araña. Se comporta como un enemigo para el resto del juego (tiros, granadas, oleada). */
export class Egg {
  constructor(scene, pos, onHatch) {
    this.scene = scene;
    this.onHatch = onHatch;
    this.cfg = CFG;
    this.typeKey = 'huevo';
    this.isEgg = true;
    this.isBoss = false;
    this.alive = true;
    this.removed = false;
    this.hidden = false;
    this.frozen = false;
    this.shield = 0;
    this.maxHp = this.hp = 45;
    this.t = 0;
    this.frozenT = 0;
    this.mat = makeEnemyMaterial(CFG);
    this.root = new THREE.Group();
    this.root.position.copy(pos);
    this.mesh = new THREE.Mesh(eggGeometry(), this.mat);
    this.mesh.castShadow = true;
    this.mesh.scale.setScalar(0.01);
    this.mesh.userData = { enemy: this, part: 'body' };
    this.root.add(this.mesh);
    this.hitMeshes = [this.mesh];
    scene.add(this.root);
  }

  get headHeight() { return 0.55; }
  get telegraphing() { return this.t > HATCH - 1.5; }
  centerWorld(out = new THREE.Vector3()) { out.copy(this.root.position); out.y += 0.27; return out; }
  hideTelegraph() {}
  react() { return null; }
  stun() {}
  freeze(t) { this.frozenT = Math.max(this.frozenT, t); }

  hit(amount) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.flash = 0.08;
    if (this.hp > 0) return false;
    this.alive = false;
    this.broken = true;
    return true;
  }

  update(dt, ctx) {
    if (!this.alive) {
      if (this.broken) {
        const c = this.centerWorld();
        ctx.fx.blood(c, 0x9a1040, 18, 0.06);
        ctx.fx.impact(c, CFG.emissive, 0.35);
      }
      this.dispose();
      return;
    }
    if (this.frozenT > 0) this.frozenT -= dt; else this.t += dt;
    const k = this.t / HATCH, grow = Math.min(1, this.t * 3);
    const beat = Math.sin(this.t * (4 + k * k * 22)) * (0.03 + k * 0.07);
    this.mesh.scale.set(grow * (1 + beat), grow * (1 - beat * 0.7), grow * (1 + beat));
    this.flash = Math.max(0, (this.flash || 0) - dt);
    this.mat.emissive.setHex(this.flash > 0 ? 0xffffff : this.frozenT > 0 ? 0x9fe8ff : CFG.emissive);
    this.mat.emissiveIntensity = this.flash > 0 ? 0.9 : this.frozenT > 0 ? 0.6 : Math.max(0, beat) * 4 * k;
    if (this.t >= HATCH) {
      this.alive = false;
      this.onHatch(this.root.position);
      this.dispose();
    }
  }

  dispose() {
    if (this.removed) return;
    this.removed = true;
    this.scene.remove(this.root);
    this.mat.dispose();
  }
}
