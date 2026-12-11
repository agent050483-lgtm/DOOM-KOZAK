import * as THREE from 'three';

/**
 * Контролер Гравця DOOM-KOZAK:
 * - Миттєве перемикання камери: 1-ша особа (FPS) <-> 3-тя особа (TPS з плеча) [V]
 * - Тактичний рух у стилі CS (точні стрейфи, присідання, стрибки) + драйв DOOM (ривок Shift, підкат C)
 * - Арсенал: Автомат АК-74 «Січ» (віддача, розкид, спалах дула) + Козацька шабля (ближній бій + характерницький імпульс [F])
 * - Підготовлений слот playerSpriteMesh для підключення 2D-спрайтів героя
 */
export class PlayerController {
  constructor(camera, scene, world, sound, hud) {
    this.camera = camera;
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.hud = hud;

    // Фізика та позиція
    this.position = new THREE.Vector3(0, 0, 22);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;

    this.standHeight = 1.75;
    this.crouchHeight = 1.05;
    this.currentHeight = this.standHeight;
    this.radius = 0.45;
    this.onGround = true;

    // Характеристики виживання
    this.hp = 100;
    this.maxHp = 100;
    this.armor = 100;
    this.maxArmor = 100;

    // Витривалість / Ривок (DOOM Dash)
    this.dashEnergy = 100;
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3();
    this.psiCooldown = 0;

    // Режим камери: 'FPS' або 'TPS'
    this.viewMode = 'FPS';

    // Стан вводу
    this.keys = {};
    this.isFiring = false;
    this.isAiming = false;

    // Зброя
    this.currentWeapon = 1; // 1 = АК-74 «Січ», 2 = Козацька Шабля
    this.ammo = 30;
    this.maxAmmo = 30;
    this.reserveAmmo = 150;
    this.isReloading = false;
    this.fireCooldown = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.spread = 0;
    this.meleeSwingTimer = 0;

    this.buildViewmodels();
    this.buildThirdPersonAvatar();
    this.bindEvents();
  }

  buildViewmodels() {
    // Контейнер зброї для 1-ї особи (прикріплений до камери)
    this.fpRig = new THREE.Group();
    this.camera.add(this.fpRig);

    // 1. Модель автомата АК-74 «Січ»
    this.rifleGroup = new THREE.Group();
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.35, metalness: 0.88 });
    const gunWood = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.65, metalness: 0.1 });
    const goldInlay = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.95 });

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.48), gunMetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.36, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.38);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.085, 0.24), gunWood);
    handguard.position.set(0, 0.005, -0.26);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.09), gunMetal);
    mag.position.set(0, -0.13, -0.08);
    mag.rotation.x = 0.22;

    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 0.06), goldInlay);
    sight.position.set(0, 0.07, -0.05);

    // Дульний спалах
    this.muzzleFlash = new THREE.PointLight(0xffaa33, 0, 7);
    this.muzzleFlash.position.set(0, 0.03, -0.62);
    const flashGeo = new THREE.SphereGeometry(0.06, 6, 6);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0 });
    this.muzzleMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleMesh.position.copy(this.muzzleFlash.position);

    this.rifleGroup.add(receiver, barrel, handguard, mag, sight, this.muzzleFlash, this.muzzleMesh);
    this.rifleGroup.position.set(0.24, -0.22, -0.42);
    this.fpRig.add(this.rifleGroup);

    // 2. Козацька Шабля (вигнутий клинок з золотим ефесом)
    this.saberGroup = new THREE.Group();
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      roughness: 0.18,
      metalness: 0.96,
    });
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.16, 8), gunWood);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.03), goldInlay);
    guard.position.set(0, 0.08, 0);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.78, 0.048), bladeMat);
    blade.position.set(0, 0.47, -0.02);
    blade.rotation.x = -0.08;

    this.saberGroup.add(hilt, guard, blade);
    this.saberGroup.position.set(0.32, -0.34, -0.45);
    this.saberGroup.rotation.set(0.35, -0.2, 0.25);
    this.saberGroup.visible = false;
    this.fpRig.add(this.saberGroup);
  }

  buildThirdPersonAvatar() {
    // 3D-тіло козака для режиму 3-ї особи (легко замінюється на білборд-спрайт героя!)
    this.avatarGroup = new THREE.Group();

    const coatMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3a, roughness: 0.75 }); // Жупан / тактичний кітель
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x8b1e1e, roughness: 0.65 }); // Червоний пояс
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.6 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1815, roughness: 0.8 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.32), coatMat);
    torso.position.y = 1.05;
    torso.castShadow = true;

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.34), beltMat);
    belt.position.y = 0.68;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), skinMat);
    head.position.y = 1.66;
    head.castShadow = true;

    // Козацький оселедець
    const oseledets = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.01, 0.26, 6), hairMat);
    oseledets.position.set(0.06, 1.76, -0.06);
    oseledets.rotation.z = -0.45;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.22), coatMat);
    legL.position.set(-0.15, 0.31, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.22), coatMat);
    legR.position.set(0.15, 0.31, 0);

    this.avatarGroup.add(torso, belt, head, oseledets, legL, legR);
    this.avatarGroup.visible = false; // У 1-й особі приховано
    this.scene.add(this.avatarGroup);
  }

  /**
   * Метод для підключення завантаженого спрайта героя у наступному кроці
   */
  applyHeroSprite(textureUrl) {
    const loader = new THREE.TextureLoader();
    loader.load(textureUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(1.3, 1.9, 1);
      sprite.position.y = 0.95;
      this.avatarGroup.clear();
      this.avatarGroup.add(sprite);
    });
  }

  bindEvents() {
    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;

      if (e.code === 'Digit1') this.switchWeapon(1);
      if (e.code === 'Digit2') this.switchWeapon(2);
      if (e.code === 'KeyQ') this.switchWeapon(this.currentWeapon === 1 ? 2 : 1);
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'KeyV') this.toggleViewMode();
      if (e.code === 'ShiftLeft') this.triggerDash();
      if (e.code === 'KeyF') this.triggerPsiPulse();
      if (e.code === 'Space' && this.onGround) {
        this.velocity.y = 7.4;
        this.onGround = false;
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== document.body) return;
      const sens = this.isAiming ? 0.0012 : 0.0021;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      const limit = Math.PI / 2 - 0.08;
      this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    });

    document.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== document.body) return;
      if (e.button === 0) {
        this.isFiring = true;
        if (this.currentWeapon === 2) {
          this.performSaberAttack();
        }
      }
      if (e.button === 2) {
        this.isAiming = true;
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isFiring = false;
      if (e.button === 2) this.isAiming = false;
    });

    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toggleViewMode() {
    this.viewMode = this.viewMode === 'FPS' ? 'TPS' : 'FPS';
    const isFPS = this.viewMode === 'FPS';
    this.fpRig.visible = isFPS;
    this.avatarGroup.visible = !isFPS;
    this.hud.updateViewMode(isFPS ? '1-ША ОСОБА [V]' : '3-ТЯ ОСОБА [V]');
  }

  switchWeapon(slot) {
    if (this.currentWeapon === slot || this.isReloading) return;
    this.currentWeapon = slot;
    this.rifleGroup.visible = slot === 1;
    this.saberGroup.visible = slot === 2;
    this.hud.updateWeaponUI(this);
  }

  triggerDash() {
    if (this.dashEnergy < 35 || this.dashTimer > 0) return;
    this.dashEnergy -= 35;
    this.dashTimer = 0.18;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const dir = new THREE.Vector3();

    if (this.keys['KeyW']) dir.add(forward);
    if (this.keys['KeyS']) dir.sub(forward);
    if (this.keys['KeyD']) dir.add(right);
    if (this.keys['KeyA']) dir.sub(right);
    if (dir.lengthSq() === 0) dir.copy(forward);

    this.dashDir.copy(dir.normalize());
    this.sound.playDash();
    this.hud.flashDash();
  }

  triggerPsiPulse() {
    if (this.psiCooldown > 0) return;
    this.psiCooldown = 6.0;
    this.sound.playPsiPulse();
    this.hud.showAnnouncement('ХАРАКТЕРНИЦЬКИЙ ІМПУЛЬС!');
    if (this.onPsiPulse) {
      this.onPsiPulse(this.position.clone());
    }
  }

  reload() {
    if (this.isReloading || this.currentWeapon !== 1 || this.ammo === this.maxAmmo || this.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.sound.playReload();
    this.hud.showAnnouncement('ПЕРЕЗАРЯДКА...');

    setTimeout(() => {
      const needed = this.maxAmmo - this.ammo;
      const take = Math.min(needed, this.reserveAmmo);
      this.ammo += take;
      this.reserveAmmo -= take;
      this.isReloading = false;
      this.hud.updateWeaponUI(this);
    }, 1100);
  }

  performSaberAttack() {
    if (this.meleeSwingTimer > 0) return;
    this.meleeSwingTimer = 0.36;
    this.sound.playSaberSlash();
    if (this.onMeleeAttack) {
      const forward = new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      ).normalize();
      this.onMeleeAttack(this.position.clone().add(new THREE.Vector3(0, 1.3, 0)), forward);
    }
  }

  takeDamage(amount) {
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, amount * 0.65);
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.hud.flashDamage();
    this.hud.updateVitals(this);
  }

  resolveHorizontalCollisions(nextX, nextZ) {
    let x = nextX;
    let z = nextZ;
    const r = this.radius;

    // Межі арени
    x = Math.max(-40.5, Math.min(40.5, x));
    z = Math.max(-40.5, Math.min(40.5, z));

    for (const box of this.world.colliders) {
      if (this.position.y >= box.height - 0.1) continue;
      if (x + r > box.minX && x - r < box.maxX && z + r > box.minZ && z - r < box.maxZ) {
        const overlapLeft = x + r - box.minX;
        const overlapRight = box.maxX - (x - r);
        const overlapTop = z + r - box.minZ;
        const overlapBottom = box.maxZ - (z - r);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

        if (minOverlap === overlapLeft) x = box.minX - r;
        else if (minOverlap === overlapRight) x = box.maxX + r;
        else if (minOverlap === overlapTop) z = box.minZ - r;
        else if (minOverlap === overlapBottom) z = box.maxZ + r;
      }
    }

    this.position.x = x;
    this.position.z = z;
  }

  update(dt, elapsed) {
    // Відновлення витривалості та кулдаунів
    this.dashEnergy = Math.min(100, this.dashEnergy + dt * 22);
    if (this.psiCooldown > 0) this.psiCooldown = Math.max(0, this.psiCooldown - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Присід / підкат (C або ControlLeft)
    const wantsCrouch = this.keys['KeyC'] || this.keys['ControlLeft'];
    const targetHeight = wantsCrouch ? this.crouchHeight : this.standHeight;
    this.currentHeight += (targetHeight - this.currentHeight) * Math.min(1, dt * 14);

    // Вектор руху (тактичний CS-мувмент)
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const moveDir = new THREE.Vector3();

    if (this.keys['KeyW']) moveDir.add(forward);
    if (this.keys['KeyS']) moveDir.sub(forward);
    if (this.keys['KeyD']) moveDir.add(right);
    if (this.keys['KeyA']) moveDir.sub(right);
    if (moveDir.lengthSq() > 0) moveDir.normalize();

    const baseSpeed = wantsCrouch ? 5.2 : 9.4;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.velocity.x = this.dashDir.x * 26;
      this.velocity.z = this.dashDir.z * 26;
    } else {
      const accel = this.onGround ? 16.0 : 5.0;
      this.velocity.x += (moveDir.x * baseSpeed - this.velocity.x) * Math.min(1, dt * accel);
      this.velocity.z += (moveDir.z * baseSpeed - this.velocity.z) * Math.min(1, dt * accel);
    }

    // Гравітація
    this.velocity.y -= 20.5 * dt;

    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    this.resolveHorizontalCollisions(nextX, nextZ);

    this.position.y += this.velocity.y * dt;
    if (this.position.y <= 0) {
      this.position.y = 0;
      this.velocity.y = 0;
      this.onGround = true;
    }

    // Стрільба з автомата АК-74 «Січ»
    if (this.isFiring && this.currentWeapon === 1 && !this.isReloading && this.fireCooldown <= 0) {
      if (this.ammo > 0) {
        this.ammo--;
        this.fireCooldown = 0.095; // ~630 постр/хв
        this.sound.playRifleShot();

        // Віддача (CS recoil pattern)
        this.recoilPitch += 0.024;
        this.recoilYaw += (Math.random() - 0.5) * 0.016;
        this.spread = Math.min(0.06, this.spread + 0.008);

        // Дульний спалах
        this.muzzleFlash.intensity = 5.5;
        this.muzzleMesh.material.opacity = 0.95;
        this.rifleGroup.position.z = -0.35;

        this.hud.updateWeaponUI(this);
        if (this.onRifleFire) {
          this.onRifleFire();
        }
      } else {
        this.reload();
      }
    }

    // Затухання віддачі та спалаху
    this.recoilPitch *= Math.pow(0.04, dt);
    this.recoilYaw *= Math.pow(0.04, dt);
    this.spread = Math.max(0, this.spread - dt * 0.045);
    this.muzzleFlash.intensity *= Math.pow(0.001, dt);
    this.muzzleMesh.material.opacity *= Math.pow(0.001, dt);

    // Анімація зброї (погойдування при ходьбі, прицілювання ПКМ, удар шаблею)
    const speedHoriz = Math.hypot(this.velocity.x, this.velocity.z);
    const bob = speedHoriz > 0.5 ? Math.sin(elapsed * 12) * 0.012 : 0;

    if (this.currentWeapon === 1) {
      const aimX = this.isAiming ? 0.0 : 0.24;
      const aimY = this.isAiming ? -0.155 : -0.22;
      const aimZ = this.isAiming ? -0.34 : -0.42;
      this.rifleGroup.position.x += (aimX - this.rifleGroup.position.x) * Math.min(1, dt * 16);
      this.rifleGroup.position.y += (aimY + bob - this.rifleGroup.position.y) * Math.min(1, dt * 16);
      this.rifleGroup.position.z += (aimZ - this.rifleGroup.position.z) * Math.min(1, dt * 16);
    } else if (this.currentWeapon === 2) {
      if (this.meleeSwingTimer > 0) {
        this.meleeSwingTimer -= dt;
        const progress = 1 - this.meleeSwingTimer / 0.36;
        this.saberGroup.rotation.x = 0.35 + Math.sin(progress * Math.PI) * 1.45;
        this.saberGroup.rotation.z = 0.25 - Math.sin(progress * Math.PI) * 0.9;
      } else {
        this.saberGroup.rotation.x = 0.35;
        this.saberGroup.rotation.z = 0.25;
        this.saberGroup.position.y = -0.34 + bob;
      }
    }

    // FOV зуму при прицілюванні або ривку
    const targetFov = this.dashTimer > 0 ? 86 : this.isAiming && this.currentWeapon === 1 ? 56 : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }

    // Оновлення позиції камери (1-ша або 3-тя особа)
    const finalPitch = this.pitch + this.recoilPitch;
    const finalYaw = this.yaw + this.recoilYaw;
    const euler = new THREE.Euler(finalPitch, finalYaw, 0, 'YXZ');

    this.avatarGroup.position.copy(this.position);
    this.avatarGroup.rotation.y = finalYaw;

    if (this.viewMode === 'FPS') {
      this.camera.position.set(this.position.x, this.position.y + this.currentHeight, this.position.z);
      this.camera.quaternion.setFromEuler(euler);
    } else {
      // Камера з-за правого плеча (TPS)
      const headPos = new THREE.Vector3(this.position.x, this.position.y + this.currentHeight + 0.15, this.position.z);
      const backOffset = new THREE.Vector3(0.55, 0.2, 3.1).applyEuler(new THREE.Euler(finalPitch * 0.6, finalYaw, 0, 'YXZ'));
      this.camera.position.copy(headPos).add(backOffset);
      this.camera.quaternion.setFromEuler(euler);
    }

    this.hud.updateCrosshair(this.spread * 320 + speedHoriz * 0.9);
    this.hud.updateVitals(this);
  }
}
