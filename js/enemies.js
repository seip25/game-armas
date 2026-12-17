import * as THREE from 'three';

// Bots de entrenamiento hechos con primitivas. Miden ~1,75 m en escala real (metros).
const shared = {
  armor: new THREE.MeshStandardMaterial({ color: 0xe8672a, metalness: 0.35, roughness: 0.45 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1e2329, metalness: 0.5, roughness: 0.55 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.6, roughness: 0.4 }),
  shadowTex: null,
};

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

export class Enemy {
  constructor(scene, position, opts = {}) {
    this.scene = scene;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.removed = false;
    this.stopDist = opts.stopDist ?? 3;
    this.speed = opts.speed ?? 0.7;
    this.damage = opts.damage ?? 10;
    this.aimTime = opts.aimTime ?? 1.3;
    this.state = 'spawn';
    this.timer = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.flash = 0;
    this.deathT = 0;
    this.lockedAim = new THREE.Vector3();
    this.hitMeshes = [];

    // Materiales propios para poder hacer destellos por enemigo
    this.visorMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x00e5ff, emissiveIntensity: 1.5 });
    this.armorMat = shared.armor.clone();

    const root = new THREE.Group();
    root.position.copy(position);
    this.root = root;

    const body = new THREE.Group(); // todo menos sombra, se puede tumbar al morir
    root.add(body);
    this.body = body;

    const add = (mesh, part, parent = body) => {
      mesh.userData = { enemy: this, part };
      parent.add(mesh);
      if (part) this.hitMeshes.push(mesh);
      return mesh;
    };

    // Piernas (pivote en la cadera para animar)
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.1 * side, 0.85, 0);
      body.add(hip);
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.32, 4, 8), shared.dark), 'body', hip).position.y = -0.22;
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), this.armorMat), 'body', hip).position.y = -0.62;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.2), shared.dark), 'body', hip).position.set(0, -0.82, -0.04);
      this.legs.push(hip);
    }

    // Torso
    add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.2), shared.dark), 'body').position.y = 0.92;
    const chest = add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.26), this.armorMat), 'body');
    chest.position.y = 1.2;
    const plate = add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.04), shared.dark), 'body');
    plate.position.set(0, 1.22, -0.14);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), shared.joint), 'body').position.y = 1.43;

    // Cabeza (zona de headshot)
    const head = new THREE.Group();
    head.position.y = 1.58;
    body.add(head);
    this.head = head;
    add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), this.armorMat), 'head', head);
    const visor = add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.08), this.visorMat), 'head', head);
    visor.position.set(0, 0.01, -0.1);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), shared.joint), null, head).position.set(0.08, 0.15, 0);

    // Brazos: el derecho sostiene un arma apuntando hacia adelante (-Z)
    this.arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(0.27 * side, 1.33, 0);
      body.add(sh);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), shared.joint), 'body', sh);
      const upper = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 4, 8), this.armorMat), 'body', sh);
      upper.position.y = -0.17;
      const fore = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8), shared.dark), 'body', sh);
      fore.position.set(0, -0.32, -0.12);
      fore.rotation.x = Math.PI / 2.4;
      this.arms.push(sh);
    }
    const gun = new THREE.Group();
    gun.position.set(0.0, -0.36, -0.28);
    this.arms[1].add(gun);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.28), shared.dark), 'body', gun);
    this.gunTip = new THREE.Object3D();
    this.gunTip.position.set(0, 0.01, -0.16);
    gun.add(this.gunTip);
    this.arms[0].rotation.x = -0.6;
    this.arms[1].rotation.x = -0.2;

    // Fogonazo del enemigo
    this.muzzle = new THREE.PointLight(0xffaa44, 0, 2);
    this.gunTip.add(this.muzzle);

    // Láser de aviso antes de disparar
    const laserGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 6);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, 0.5);
    this.laser = new THREE.Mesh(laserGeo, new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, depthWrite: false }));
    this.laser.visible = false;
    scene.add(this.laser);

    // Sombra en el piso
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.005;
    root.add(shadow);
    this.shadow = shadow;

    // Aparece desde el piso
    root.scale.setScalar(0.01);
    scene.add(root);
  }

  /** Aplica daño. Devuelve true si este disparo lo mató. */
  hit(amount) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.flash = 0.08;
    if (this.state === 'aim' && Math.random() < 0.35) {
      // A veces un impacto interrumpe la puntería
      this.setState('cooldown', 0.6 + Math.random() * 0.6);
    }
    if (this.hp <= 0) {
      this.alive = false;
      this.setState('dead', 0);
      this.laser.visible = false;
      this.visorMat.emissive.setHex(0x330000);
      return true;
    }
    return false;
  }

  setState(s, t) { this.state = s; this.timer = t; }

  /**
   * @param ctx { playerPos, dodgeable, onFire(enemy, didHit), onAimStart(enemy) }
   */
  update(dt, ctx) {
    const root = this.root;
    this.timer -= dt;

    // Destello blanco al recibir un impacto
    if (this.flash > 0) {
      this.flash -= dt;
      this.armorMat.emissive.setHex(this.flash > 0 ? 0xffffff : 0x000000);
      this.armorMat.emissiveIntensity = this.flash > 0 ? 0.8 : 0;
    }
    if (this.muzzle.intensity > 0) this.muzzle.intensity = Math.max(0, this.muzzle.intensity - dt * 60);

    if (this.state === 'dead') {
      this.deathT += dt;
      this.body.rotation.x = Math.min(Math.PI / 2, this.deathT * 4) * -1;
      this.body.position.y = Math.max(-0.1, -this.deathT * 0.2);
      if (this.deathT > 1.6) {
        const s = Math.max(0.01, 1 - (this.deathT - 1.6) * 3);
        root.scale.setScalar(s);
        if (s <= 0.01) this.dispose();
      }
      return;
    }

    // Mirar al jugador (solo giro horizontal)
    tmpV.copy(ctx.playerPos).sub(root.position);
    tmpV.y = 0;
    const dist = tmpV.length();
    const targetYaw = Math.atan2(-tmpV.x, -tmpV.z);
    let dy = targetYaw - root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    root.rotation.y += dy * Math.min(1, dt * 6);

    // Mover el brazo del arma hacia la cabeza del jugador
    const headH = ctx.playerPos.y - root.position.y;
    const pitch = Math.atan2(headH - 1.3, Math.max(dist, 0.5));
    this.arms[1].rotation.x = THREE.MathUtils.lerp(this.arms[1].rotation.x, (this.state === 'aim' ? pitch : -0.2), Math.min(1, dt * 8));
    this.head.rotation.x = pitch * 0.5;

    let walking = false;

    switch (this.state) {
      case 'spawn': {
        const s = Math.min(1, root.scale.x + dt * 2.5);
        root.scale.setScalar(s);
        if (s >= 1) this.setState('approach', 1.5 + Math.random() * 2.5);
        break;
      }
      case 'approach': {
        if (dist > this.stopDist) {
          tmpV.normalize().multiplyScalar(this.speed * dt);
          root.position.add(tmpV);
          walking = true;
        }
        if (this.timer <= 0) this.startAim(ctx);
        break;
      }
      case 'aim': {
        // Láser de aviso: se fija a donde estabas cuando empezó a apuntar
        this.updateLaser(ctx);
        if (this.timer <= 0) this.fire(ctx);
        break;
      }
      case 'cooldown': {
        if (this.timer <= 0) this.setState('approach', 1.2 + Math.random() * 2.5);
        break;
      }
    }

    // Animación de caminar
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
    // En AR el jugador puede esquivar moviéndose; se fija el punto de mira
    this.lockedAim.copy(ctx.playerPos);
    this.lockedAim.y -= 0.1;
    this.laser.visible = true;
    this.visorMat.emissive.setHex(0xff2020);
    ctx.onAimStart?.(this);
  }

  updateLaser(ctx) {
    const progress = 1 - Math.max(0, this.timer) / this.aimTime;
    this.gunTip.getWorldPosition(tmpV2);
    // Si el jugador no puede esquivar (modo giroscopio), el láser sigue al jugador
    const target = ctx.dodgeable ? this.lockedAim : tmpV.copy(ctx.playerPos).setY(ctx.playerPos.y - 0.1);
    this.laser.position.copy(tmpV2);
    this.laser.lookAt(target);
    this.laser.scale.set(1, 1, tmpV2.distanceTo(target));
    const blink = progress > 0.7 ? (Math.sin(progress * 80) > 0 ? 1 : 0.3) : 1;
    this.laser.material.opacity = (0.25 + progress * 0.6) * blink;
  }

  fire(ctx) {
    this.laser.visible = false;
    this.visorMat.emissive.setHex(0x00e5ff);
    this.muzzle.intensity = 6;
    let didHit;
    if (ctx.dodgeable) {
      // Acierta si seguís cerca de donde estabas cuando te apuntó
      const moved = tmpV.copy(ctx.playerPos).setY(ctx.playerPos.y - 0.1).distanceTo(this.lockedAim);
      didHit = moved < 0.45;
    } else {
      const d = this.root.position.distanceTo(ctx.playerPos);
      didHit = Math.random() < THREE.MathUtils.clamp(0.8 - d * 0.05, 0.4, 0.8);
    }
    ctx.onFire?.(this, didHit);
    this.setState('cooldown', 1.2 + Math.random() * 1.8);
  }

  dispose() {
    if (this.removed) return;
    this.removed = true;
    this.scene.remove(this.root);
    this.scene.remove(this.laser);
    this.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    this.laser.geometry.dispose();
    this.laser.material.dispose();
    this.visorMat.dispose();
    this.armorMat.dispose();
  }
}
