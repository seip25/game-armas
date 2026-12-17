import * as THREE from 'three';
import { roundedBox, glowTexture } from './gfx.js';

export const ENEMY_TYPES = {
  soldado: {
    name: 'Soldado',
    armor: 0xe8672a,
    accent: 0x29323d,
    emissive: 0x00e5ff,
    hp: 100,
    scale: 1.0,
    speedMult: 1.0,
    aimMult: 1.0,
    dmgMult: 1.0,
    burst: 1,
  },
  explorador: {
    name: 'Explorador',
    armor: 0xd8e4ea,
    accent: 0x16c0b0,
    emissive: 0x40ff9a,
    hp: 60,
    scale: 0.9,
    speedMult: 1.6,
    aimMult: 0.8,
    dmgMult: 0.7,
    burst: 1,
    slim: true,
    zigzag: true,
  },
  pesado: {
    name: 'Pesado',
    armor: 0x8a1c24,
    accent: 0x4a5058,
    emissive: 0xff2a6a,
    hp: 250,
    scale: 1.25,
    speedMult: 0.6,
    aimMult: 1.15,
    dmgMult: 1.5,
    burst: 3,
    heavy: true,
  },
  jefe: {
    name: 'JEFE',
    armor: 0x7a1620,
    accent: 0xd4a017,
    emissive: 0xffb020,
    hp: 600,
    scale: 1.5,
    speedMult: 0.5,
    aimMult: 1.0,
    dmgMult: 1.8,
    burst: 5,
    heavy: true,
    boss: true,
  },
};

const shared = {
  dark: new THREE.MeshStandardMaterial({ color: 0x1c2128, metalness: 0.55, roughness: 0.5 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x3b424b, metalness: 0.7, roughness: 0.35 }),
  gunMetal: new THREE.MeshStandardMaterial({ color: 0x181c22, metalness: 0.8, roughness: 0.35 }),
  shadowTex: null,
  armorCache: new Map(),
  accentCache: new Map(),
};

function getArmorMat(hex) {
  if (!shared.armorCache.has(hex)) {
    shared.armorCache.set(hex, new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.3,
      roughness: 0.4,
      clearcoat: 0.6,
      clearcoatRoughness: 0.3,
    }));
  }
  return shared.armorCache.get(hex).clone();
}

function getAccentMat(hex) {
  if (!shared.accentCache.has(hex)) {
    shared.accentCache.set(hex, new THREE.MeshStandardMaterial({
      color: hex,
      metalness: 0.45,
      roughness: 0.4,
    }));
  }
  return shared.accentCache.get(hex);
}

function shadowTexture() {
  if (shared.shadowTex) return shared.shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  shared.shadowTex = new THREE.CanvasTexture(c);
  return shared.shadowTex;
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpSide = new THREE.Vector3();

export class Enemy {
  constructor(scene, position, opts = {}) {
    const typeKey = opts.boss ? 'jefe' : (opts.type || 'soldado');
    const cfg = ENEMY_TYPES[typeKey] || ENEMY_TYPES.soldado;

    this.scene = scene;
    this.typeKey = typeKey;
    this.cfg = cfg;
    this.isBoss = !!cfg.boss;
    this.showcase = !!opts.showcase;

    this.maxHp = cfg.hp;
    this.hp = cfg.hp;
    this.alive = true;
    this.removed = false;
    this.scale = cfg.scale;
    this.stopDist = opts.stopDist ?? 3;
    this.speed = (opts.speed ?? 0.7) * cfg.speedMult;
    this.damage = Math.round((opts.damage ?? 10) * cfg.dmgMult);
    this.aimTime = (opts.aimTime ?? 1.3) * cfg.aimMult;

    this.state = this.showcase ? 'idle' : 'spawn';
    this.timer = 0;
    this.spawnT = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.zigzagPhase = Math.random() * Math.PI * 2;
    this.flash = 0;
    this.deathT = 0;
    this.hpBarTimer = this.isBoss ? 9999 : 0;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.burstDidHit = false;
    this.lockedAim = new THREE.Vector3();
    this.hitMeshes = [];
    this.debris = [];

    // Materiales por enemigo
    this.armorMat = getArmorMat(cfg.armor);
    this.accentMat = getAccentMat(cfg.accent);
    this.emissiveColor = new THREE.Color(cfg.emissive);
    this.visorMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: cfg.emissive,
      emissiveIntensity: 2.2,
      toneMapped: false,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: cfg.emissive,
      emissive: cfg.emissive,
      emissiveIntensity: 3.0,
      toneMapped: false,
    });
    this.antennaMat = new THREE.MeshStandardMaterial({
      color: cfg.emissive,
      emissive: cfg.emissive,
      emissiveIntensity: 2.0,
      toneMapped: false,
    });

    const root = new THREE.Group();
    root.position.copy(position);
    this.root = root;

    const body = new THREE.Group();
    body.scale.setScalar(this.scale);
    root.add(body);
    this.body = body;

    const slim = cfg.slim ? 0.85 : 1.0;
    const bulk = cfg.heavy ? 1.18 : 1.0;

    const add = (mesh, part, parent = body, shadow = true) => {
      mesh.userData = { enemy: this, part };
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      parent.add(mesh);
      if (part) this.hitMeshes.push(mesh);
      return mesh;
    };

    // Piernas articuladas
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.11 * side * slim, 0.85, 0);
      body.add(hip);
      // Muslo
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.062 * slim, 0.28, 4, 10), shared.dark), 'body', hip).position.y = -0.2;
      // Rodillera
      add(new THREE.Mesh(roundedBox(0.11 * slim, 0.1, 0.11, 0.02), this.accentMat), 'body', hip).position.set(0, -0.4, -0.02);
      // Canilla blindada
      add(new THREE.Mesh(roundedBox(0.12 * slim, 0.32, 0.13, 0.025), this.armorMat), 'body', hip).position.y = -0.6;
      // Franja emisiva en pierna
      add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.14), this.coreMat), null, hip, false).position.set(0.055 * side * slim, -0.6, 0);
      // Pie
      add(new THREE.Mesh(roundedBox(0.12 * slim, 0.07, 0.22, 0.02), shared.dark), 'body', hip).position.set(0, -0.81, -0.04);
      this.legs.push(hip);
    }

    // Cadera + faldón
    add(new THREE.Mesh(roundedBox(0.32 * slim * bulk, 0.14, 0.22 * bulk, 0.02), shared.dark), 'body').position.y = 0.88;
    add(new THREE.Mesh(roundedBox(0.34 * slim * bulk, 0.08, 0.24 * bulk, 0.015), this.accentMat), 'body').position.y = 0.92;

    // Abdomen segmentado
    add(new THREE.Mesh(roundedBox(0.28 * slim * bulk, 0.08, 0.2, 0.015), shared.joint), 'body').position.y = 1.0;
    add(new THREE.Mesh(roundedBox(0.3 * slim * bulk, 0.08, 0.21, 0.015), shared.dark), 'body').position.y = 1.07;

    // Pecho + placa pectoral + núcleo emisivo
    const chest = add(new THREE.Mesh(roundedBox(0.44 * slim * bulk, 0.34, 0.28 * bulk, 0.03), this.armorMat), 'body');
    chest.position.y = 1.24;
    const plate = add(new THREE.Mesh(roundedBox(0.32 * slim * bulk, 0.2, 0.06, 0.02), this.accentMat), 'body');
    plate.position.set(0, 1.25, -0.14 * bulk);

    const coreGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18);
    coreGeo.rotateX(Math.PI / 2);
    const coreMesh = add(new THREE.Mesh(coreGeo, this.coreMat), 'body', body, false);
    coreMesh.position.set(0, 1.26, -0.17 * bulk);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTexture('255,255,255'),
      color: cfg.emissive,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.75,
    });
    this.coreHalo = new THREE.Sprite(haloMat);
    this.coreHalo.position.set(0, 1.26, -0.19 * bulk);
    this.coreHalo.scale.setScalar(0.26);
    body.add(this.coreHalo);

    // Mochila trasera con rejillas y luz
    const packW = cfg.heavy ? 0.36 : 0.26;
    const packH = cfg.heavy ? 0.34 : 0.26;
    const pack = add(new THREE.Mesh(roundedBox(packW, packH, 0.14, 0.02), shared.dark), 'body');
    pack.position.set(0, 1.24, 0.18 * bulk);
    for (const sx of [-0.07, 0.07]) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.02), shared.joint), 'body').position.set(sx, 1.25, 0.25 * bulk);
    }
    add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.02), this.coreMat), null, body, false).position.set(0, 1.36, 0.25 * bulk);

    // Cuello
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.09, 12), shared.joint), 'body').position.y = 1.44;

    // Cabeza (zona de headshot)
    const head = new THREE.Group();
    head.position.y = 1.58;
    body.add(head);
    this.head = head;
    const helmet = add(new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), this.armorMat), 'head', head);
    helmet.scale.set(0.95, 0.92, 1.05);
    add(new THREE.Mesh(roundedBox(0.18, 0.09, 0.16, 0.02), this.accentMat), 'head', head).position.set(0, -0.05, -0.03);

    // Visera curva alrededor de -Z
    const visorGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.055, 24, 1, true, Math.PI - 1.1, 2.2);
    const visor = add(new THREE.Mesh(visorGeo, this.visorMat), 'head', head, false);
    visor.position.set(0, 0.01, -0.01);
    this.visorMat.side = THREE.DoubleSide;

    const visorHaloMat = new THREE.SpriteMaterial({
      map: glowTexture('255,255,255'),
      color: cfg.emissive,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.45,
    });
    this.visorHalo = new THREE.Sprite(visorHaloMat);
    this.visorHalo.position.set(0, 0.01, -0.15);
    this.visorHalo.scale.set(0.32, 0.14, 1);
    head.add(this.visorHalo);

    // Antena
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.14, 6), shared.joint), null, head).position.set(0.09, 0.14, 0.02);
    const tip = add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), this.antennaMat), null, head, false);
    tip.position.set(0.09, 0.21, 0.02);

    // Brazos y arma
    this.arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.28 * side * slim * bulk, 1.35, 0);
      body.add(sh);
      const pauldronSize = cfg.heavy ? 0.16 : 0.11;
      add(new THREE.Mesh(roundedBox(pauldronSize, pauldronSize, pauldronSize * 1.1, 0.025), this.accentMat), 'body', sh);
      const upper = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.048 * slim, 0.2, 4, 8), this.armorMat), 'body', sh);
      upper.position.y = -0.17;
      const fore = add(new THREE.Mesh(roundedBox(0.09 * slim, 0.24, 0.09 * slim, 0.02), shared.dark), 'body', sh);
      fore.position.set(0, -0.32, -0.1);
      fore.rotation.x = Math.PI / 2.4;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.095 * slim), this.coreMat), null, sh, false).position.set(0.042 * side * slim, -0.32, -0.1);
      add(new THREE.Mesh(roundedBox(0.06, 0.06, 0.07, 0.015), shared.joint), 'body', sh).position.set(0, -0.37, -0.23);
      this.arms.push(sh);
    }

    const gun = new THREE.Group();
    gun.position.set(0, -0.36, -0.3);
    this.arms[1].add(gun);
    add(new THREE.Mesh(roundedBox(0.065, 0.085, 0.3, 0.015), shared.gunMetal), 'body', gun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 10), shared.joint);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.22);
    add(barrel, 'body', gun);
    add(new THREE.Mesh(roundedBox(0.032, 0.11, 0.05, 0.008), shared.dark), 'body', gun).position.set(0, -0.07, -0.04);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.22), this.coreMat), null, gun, false).position.set(0, 0.02, -0.04);

    this.gunTip = new THREE.Object3D();
    this.gunTip.position.set(0, 0.015, -0.34);
    gun.add(this.gunTip);

    this.arms[0].rotation.x = -0.6;
    this.arms[1].rotation.x = -0.2;

    // Fogonazo del bot
    this.muzzle = new THREE.PointLight(0xffaa44, 0, 2.5);
    this.gunTip.add(this.muzzle);
    const muzzleSpriteMat = new THREE.SpriteMaterial({
      map: glowTexture('255,210,120'),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    this.muzzleSprite = new THREE.Sprite(muzzleSpriteMat);
    this.muzzleSprite.scale.setScalar(0.24);
    this.muzzleSprite.visible = false;
    this.gunTip.add(this.muzzleSprite);
    this.muzzleT = 0;

    // Láser de aviso + glow
    const laserGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 6);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, 0.5);
    this.laser = new THREE.Mesh(laserGeo, new THREE.MeshBasicMaterial({
      color: 0xff2020, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    }));
    this.laser.visible = false;

    const laserGlowGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 6);
    laserGlowGeo.rotateX(Math.PI / 2);
    laserGlowGeo.translate(0, 0, 0.5);
    this.laserGlow = new THREE.Mesh(laserGlowGeo, new THREE.MeshBasicMaterial({
      color: 0xff3030, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.laserGlow.visible = false;

    if (!this.showcase) {
      scene.add(this.laser);
      scene.add(this.laserGlow);
    }

    // Sombra blanda auxiliar
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95 * this.scale, 0.95 * this.scale),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.7 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.005;
    root.add(shadow);
    this.shadow = shadow;

    // Barra de vida flotante
    if (!this.showcase) {
      this.hpGroup = new THREE.Group();
      this.hpGroup.visible = this.isBoss;
      this.hpBg = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0x0a0d12, transparent: true, opacity: 0.75, depthTest: false,
      }));
      this.hpBg.scale.set(0.54, 0.065, 1);
      this.hpBg.renderOrder = 30;
      this.hpGroup.add(this.hpBg);

      this.hpFill = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0x36d26b, depthTest: false,
      }));
      this.hpFill.center.set(0, 0.5);
      this.hpFill.position.set(-0.25, 0, 0);
      this.hpFill.scale.set(0.5, 0.04, 1);
      this.hpFill.renderOrder = 31;
      this.hpGroup.add(this.hpFill);
      scene.add(this.hpGroup);
    }

    if (!this.showcase) {
      body.scale.set(this.scale, 0.01, this.scale);
      this.armorMat.emissive.copy(this.emissiveColor);
      this.armorMat.emissiveIntensity = 2.0;
    }
    scene.add(root);
  }

  /** Animación pasiva para el menú principal. */
  idle(dt, t) {
    this.head.rotation.y = Math.sin(t * 0.9 + this.walkPhase) * 0.25;
    this.body.position.y = Math.sin(t * 2.0 + this.walkPhase) * 0.015;
    const pulse = 0.8 + 0.2 * Math.sin(t * 4 + this.walkPhase);
    this.coreHalo.scale.setScalar(0.26 * pulse);
    this.antennaMat.emissiveIntensity = Math.sin(t * 5 + this.walkPhase) > 0 ? 2.2 : 0.3;
  }

  /** Aplica daño. Devuelve true si este disparo lo mató. */
  hit(amount, impulseDir = null, headshot = false) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.flash = 0.08;
    this.hpBarTimer = this.isBoss ? 9999 : 3.0;
    if (this.hpFill) {
      const ratio = Math.max(0, this.hp / this.maxHp);
      this.hpFill.scale.x = Math.max(0.001, 0.5 * ratio);
      if (ratio > 0.5) this.hpFill.material.color.setHex(0x36d26b);
      else if (ratio > 0.25) this.hpFill.material.color.setHex(0xffd23f);
      else this.hpFill.material.color.setHex(0xff2d2d);
    }
    if (this.state === 'aim' && !this.isBoss && Math.random() < 0.35) {
      this.setState('cooldown', 0.6 + Math.random() * 0.6);
      this.laser.visible = false;
      this.laserGlow.visible = false;
    }
    if (this.hp <= 0) {
      this.alive = false;
      this.setState('dead', 0);
      this.laser.visible = false;
      this.laserGlow.visible = false;
      this.coreHalo.visible = false;
      this.visorHalo.visible = false;
      if (this.hpGroup) this.hpGroup.visible = false;
      this.visorMat.emissive.setHex(0x330000);
      this._pendingBreak = { impulseDir: impulseDir ? impulseDir.clone() : null, headshot };
      return true;
    }
    return false;
  }

  breakApart(impulseDir, headshot, floorY = 0, fx = null) {
    const meshes = [];
    this.body.traverse(o => { if (o.isMesh) meshes.push(o); });
    const headSet = new Set();
    this.head.traverse(o => { if (o.isMesh) headSet.add(o); });

    for (const m of meshes) {
      this.scene.attach(m);
      const isHead = headSet.has(m);
      const sp = 1.5 + Math.random() * 2.5;
      const ang = Math.random() * Math.PI * 2;
      const vel = new THREE.Vector3(
        Math.cos(ang) * sp,
        (isHead && headshot ? 4.2 : 2.0) + Math.random() * 2.2,
        Math.sin(ang) * sp
      );
      if (impulseDir) vel.addScaledVector(impulseDir, 2.2);
      this.debris.push({
        mesh: m,
        vel,
        ang: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
        baseScale: m.scale.clone(),
        floorY,
      });
    }
    this.shadow.visible = false;

    if (fx) {
      tmpV.copy(this.root.position);
      tmpV.y += 1.0 * this.scale;
      fx.impact(tmpV, this.cfg.emissive, 0.45 * this.scale);
      for (let i = 0; i < 6; i++) {
        fx.smoke.emit({
          pos: tmpV,
          vel: { x: (Math.random() - 0.5) * 1.5, y: 0.8 + Math.random() * 1.2, z: (Math.random() - 0.5) * 1.5 },
          color: 0x444850,
          size: 0.2,
          sizeEnd: 0.7,
          life: 0.7 + Math.random() * 0.4,
          alphaStart: 0.45,
        });
      }
    }
  }

  setState(s, t) { this.state = s; this.timer = t; }

  update(dt, ctx) {
    const root = this.root;
    this.timer -= dt;
    const floorY = ctx.floorY ?? 0;

    if (this._pendingBreak) {
      const b = this._pendingBreak;
      this._pendingBreak = null;
      this.breakApart(b.impulseDir, b.headshot, floorY, ctx.fx);
    }

    if (this.muzzle.intensity > 0) this.muzzle.intensity = Math.max(0, this.muzzle.intensity - dt * 60);
    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      if (this.muzzleT <= 0) this.muzzleSprite.visible = false;
    }

    if (this.state === 'dead') {
      this.deathT += dt;
      const shrink = this.deathT > 1.6 ? Math.max(0.001, 1 - (this.deathT - 1.6) / 0.6) : 1;
      for (const d of this.debris) {
        d.vel.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.ang.x * dt;
        d.mesh.rotation.y += d.ang.y * dt;
        d.mesh.rotation.z += d.ang.z * dt;
        if (d.mesh.position.y < d.floorY + 0.04) {
          d.mesh.position.y = d.floorY + 0.04;
          d.vel.y = Math.abs(d.vel.y) * 0.3;
          d.vel.x *= 0.65;
          d.vel.z *= 0.65;
          d.ang.multiplyScalar(0.5);
        }
        if (shrink < 1) d.mesh.scale.copy(d.baseScale).multiplyScalar(shrink);
      }
      if (this.deathT >= 2.2) this.dispose();
      return;
    }

    // Destello de impacto o holograma de spawn
    if (this.flash > 0) {
      this.flash -= dt;
      this.armorMat.emissive.setHex(this.flash > 0 ? 0xffffff : 0x000000);
      this.armorMat.emissiveIntensity = this.flash > 0 ? 0.9 : 0;
    } else if (this.state !== 'spawn') {
      this.armorMat.emissiveIntensity = 0;
    }

    // Pulso del núcleo y antena
    const now = performance.now() * 0.001;
    const pulse = 0.8 + 0.2 * Math.sin(now * 4 + this.walkPhase);
    this.coreHalo.scale.setScalar(0.26 * pulse);
    this.antennaMat.emissiveIntensity = Math.sin(now * 6 + this.walkPhase) > 0 ? 2.2 : 0.3;

    // Barra de vida mirando a cámara
    if (this.hpGroup) {
      if (!this.isBoss && this.hpBarTimer > 0) this.hpBarTimer -= dt;
      this.hpGroup.visible = this.isBoss || this.hpBarTimer > 0;
      if (this.hpGroup.visible && ctx.camera) {
        this.hpGroup.position.set(root.position.x, root.position.y + 2.0 * this.scale, root.position.z);
        this.hpGroup.quaternion.copy(ctx.camera.quaternion);
      }
    }

    // Mirar al jugador
    tmpV.copy(ctx.playerPos).sub(root.position);
    tmpV.y = 0;
    const dist = tmpV.length();
    const targetYaw = Math.atan2(-tmpV.x, -tmpV.z);
    let dy = targetYaw - root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    root.rotation.y += dy * Math.min(1, dt * 6);

    const headH = ctx.playerPos.y - root.position.y;
    const pitch = Math.atan2(headH - 1.3 * this.scale, Math.max(dist, 0.5));
    this.arms[1].rotation.x = THREE.MathUtils.lerp(
      this.arms[1].rotation.x,
      this.state === 'aim' ? pitch : -0.2,
      Math.min(1, dt * 8)
    );
    this.head.rotation.x = pitch * 0.45;

    let walking = false;

    switch (this.state) {
      case 'spawn': {
        this.spawnT += dt;
        const k = Math.min(1, this.spawnT / 0.5);
        this.body.scale.set(this.scale, Math.max(0.01, k) * this.scale, this.scale);
        this.armorMat.emissive.copy(this.emissiveColor);
        this.armorMat.emissiveIntensity = (1 - k) * 2.0;
        if (k >= 1) {
          this.armorMat.emissiveIntensity = 0;
          this.setState('approach', 1.2 + Math.random() * 2.0);
        }
        break;
      }
      case 'approach': {
        if (dist > this.stopDist) {
          tmpV.normalize();
          root.position.addScaledVector(tmpV, this.speed * dt);
          if (this.cfg.zigzag) {
            this.zigzagPhase += dt * 3;
            tmpSide.set(-tmpV.z, 0, tmpV.x);
            root.position.addScaledVector(tmpSide, Math.sin(this.zigzagPhase) * this.speed * 0.9 * dt);
          }
          walking = true;
        }
        if (this.timer <= 0) this.startAim(ctx);
        break;
      }
      case 'aim': {
        this.updateLaser(ctx);
        if (this.timer <= 0) {
          this.burstLeft = this.cfg.burst;
          this.burstTimer = 0;
          this.burstDidHit = this.computeHit(ctx);
          this.fireOne(ctx);
          if (this.burstLeft > 0) this.setState('burst', 0.12);
        }
        break;
      }
      case 'burst': {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this.fireOne(ctx);
          this.burstTimer = 0.12;
        }
        break;
      }
      case 'cooldown': {
        if (this.timer <= 0) this.setState('approach', 1.2 + Math.random() * 2.2);
        break;
      }
    }

    if (walking) {
      this.walkPhase += dt * this.speed * 9;
      const sw = Math.sin(this.walkPhase) * 0.5;
      this.legs[0].rotation.x = sw;
      this.legs[1].rotation.x = -sw;
      this.arms[0].rotation.x = -0.6 - sw * 0.4;
      this.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.03;
    } else {
      this.legs[0].rotation.x *= 0.85;
      this.legs[1].rotation.x *= 0.85;
      this.body.position.y *= 0.85;
    }
  }

  startAim(ctx) {
    this.setState('aim', this.aimTime);
    this.lockedAim.copy(ctx.playerPos);
    this.lockedAim.y -= 0.1;
    this.laser.visible = true;
    this.laserGlow.visible = true;
    this.visorMat.emissive.setHex(0xff2020);
    ctx.onAimStart?.(this);
  }

  updateLaser(ctx) {
    const progress = 1 - Math.max(0, this.timer) / this.aimTime;
    this.gunTip.getWorldPosition(tmpV2);
    const target = ctx.dodgeable ? this.lockedAim : tmpV.copy(ctx.playerPos).setY(ctx.playerPos.y - 0.1);
    const dist = tmpV2.distanceTo(target);
    this.laser.position.copy(tmpV2);
    this.laser.lookAt(target);
    this.laser.scale.set(1, 1, dist);
    this.laserGlow.position.copy(tmpV2);
    this.laserGlow.lookAt(target);
    this.laserGlow.scale.set(1, 1, dist);

    const blink = progress > 0.7 ? (Math.sin(progress * 80) > 0 ? 1 : 0.3) : 1;
    const op = (0.25 + progress * 0.6) * blink;
    this.laser.material.opacity = op;
    this.laserGlow.material.opacity = op * 0.35;
  }

  computeHit(ctx) {
    if (ctx.dodgeable) {
      const moved = tmpV.copy(ctx.playerPos).setY(ctx.playerPos.y - 0.1).distanceTo(this.lockedAim);
      return moved < 0.45;
    }
    const d = this.root.position.distanceTo(ctx.playerPos);
    return Math.random() < THREE.MathUtils.clamp(0.8 - d * 0.05, 0.4, 0.8);
  }

  fireOne(ctx) {
    this.laser.visible = false;
    this.laserGlow.visible = false;
    this.visorMat.emissive.copy(this.emissiveColor);
    this.muzzle.intensity = 6;
    this.muzzleSprite.visible = true;
    this.muzzleT = 0.05;

    const factor = this.cfg.burst > 1 ? 0.45 : 1;
    const hit = this.cfg.burst > 1 ? this.computeHit(ctx) : this.burstDidHit;
    ctx.onFire?.(this, hit, factor);

    this.burstLeft--;
    if (this.burstLeft <= 0) {
      this.setState('cooldown', 1.2 + Math.random() * 1.6);
    }
  }

  dispose() {
    if (this.removed) return;
    this.removed = true;
    this.scene.remove(this.root);
    this.scene.remove(this.laser);
    this.scene.remove(this.laserGlow);
    if (this.hpGroup) {
      this.scene.remove(this.hpGroup);
      this.hpBg.material.dispose();
      this.hpFill.material.dispose();
    }
    for (const d of this.debris) {
      this.scene.remove(d.mesh);
      if (d.mesh.geometry && !d.mesh.geometry.userData?.shared) d.mesh.geometry.dispose();
    }
    this.root.traverse(o => {
      if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    });
    this.laser.geometry.dispose();
    this.laser.material.dispose();
    this.laserGlow.geometry.dispose();
    this.laserGlow.material.dispose();
    this.muzzleSprite.material.dispose();
    this.coreHalo.material.dispose();
    this.visorHalo.material.dispose();
    this.visorMat.dispose();
    this.coreMat.dispose();
    this.antennaMat.dispose();
    this.armorMat.dispose();
  }
}
