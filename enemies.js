import * as THREE from 'three';

/**
 * Менеджер ворогів та хвиль DOOM-KOZAK (v4 — Прогресивна складність від простого до складного):
 * - Підтримує 2 типи анімованих 2D-спрайтових ворогів у 3D-просторі:
 *   1) «Бункерний Агент» (4 кадри — швидкий флангер/стрілець)
 *   2) «Штурмовик-Рейдер» (5 кадрів — важкий штурмовик із щільнішим вогнем)
 * - Прогресія хвиль: кожна наступна хвиля збільшує кількість ворогів, їхню живучість (HP),
 *   швидкість руху, щільність/темп вогню, влучність та шкоду (з поступовим зростанням частки Рейдерів).
 */
export class EnemyManager {
  constructor(scene, world, sound) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;

    this.enemies = [];
    this.enemyBullets = [];
    this.wave = 1;
    this.kills = 0;

    this.archetypes = {
      agent: {
        name: 'Бункерний Агент',
        frames: [],
        scale: [1.45, 2.05],
        baseHp: 85,
        speed: 5.4,
        fireRange: 24,
        fireInterval: 1.35,
        damage: 11,
        fps: 9,
      },
      raider: {
        name: 'Штурмовик-Рейдер',
        frames: [],
        scale: [1.65, 2.25],
        baseHp: 135,
        speed: 4.1,
        fireRange: 28,
        fireInterval: 0.95,
        damage: 14,
        fps: 11,
      },
    };

    this.preloadSprites();
  }

  preloadSprites() {
    const loader = new THREE.TextureLoader();

    const loadFrame = (filename) => {
      const tex = loader.load(filename);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    };

    // 4 кадри анімації першого ворога (корінь репозиторію, без папок)
    for (let i = 1; i <= 4; i++) {
      this.archetypes.agent.frames.push(loadFrame(`enemy_agent_${i}.png`));
    }

    // 5 кадрів анімації другого ворога (корінь репозиторію, без папок)
    for (let i = 1; i <= 5; i++) {
      this.archetypes.raider.frames.push(loadFrame(`enemy_raider_${i}.png`));
    }
  }

  /**
   * Обчислює параметри складності для конкретної хвилі (w = 1, 2, 3...)
   */
  getWaveDifficulty(waveNum) {
    const w = Math.max(1, waveNum);
    // Хвиля 1 — проста розминка (5 ворогів), далі стабільне наростання кількості й складності
    const count = 3 + w * 2 + Math.floor((w * (w - 1)) / 4);
    // Частка важких Штурмовиків-Рейдерів зростає з кожною хвилею (від ~20% на 1-й до ~70% на високих хвилях)
    const raiderRatio = Math.min(0.72, 0.2 + (w - 1) * 0.08);
    // Множники характеристик ворогів
    const hpMult = 1 + (w - 1) * 0.24;
    const speedBonus = Math.min(3.8, (w - 1) * 0.32);
    const fireRateMult = 1 + Math.min(1.1, (w - 1) * 0.11); // вище = частіші постріли (менший інтервал)
    const damageMult = 1 + (w - 1) * 0.14;
    const bulletSpeed = Math.min(54, 32 + (w - 1) * 2.2);
    // Зменшення розкиду ворожого вогню з ростом хвилі (вороги ціляться точніше, але залишається вікно ухилення)
    const spreadScale = Math.max(0.45, 1.0 - (w - 1) * 0.065);
    const animFpsBonus = Math.min(6, Math.floor((w - 1) * 0.75));

    let tierLabel = 'ПРОСТИЙ РІВЕНЬ';
    if (w >= 7) tierLabel = 'ПЕКЕЛЬНИЙ НАТИСК';
    else if (w >= 5) tierLabel = 'ВИСОКА СКЛАДНІСТЬ';
    else if (w >= 3) tierLabel = 'СЕРЕДНЯ СКЛАДНІСТЬ';
    else if (w === 2) tierLabel = 'ПІДВИЩЕНА ЗАГРОЗА';

    return {
      wave: w,
      count,
      raiderRatio,
      hpMult,
      speedBonus,
      fireRateMult,
      damageMult,
      bulletSpeed,
      spreadScale,
      animFpsBonus,
      tierLabel,
    };
  }

  spawnWave(waveNum) {
    this.wave = waveNum;
    const diff = this.getWaveDifficulty(waveNum);

    const spawnPoints = [
      new THREE.Vector3(-28, 0, -28),
      new THREE.Vector3(28, 0, -28),
      new THREE.Vector3(-30, 0, 12),
      new THREE.Vector3(30, 0, -8),
      new THREE.Vector3(0, 0, -34),
      new THREE.Vector3(-18, 0, 28),
      new THREE.Vector3(22, 0, 26),
      new THREE.Vector3(4, 0, -32),
      new THREE.Vector3(-26, 0, 4),
      new THREE.Vector3(26, 0, 6),
    ];

    for (let i = 0; i < diff.count; i++) {
      const sp = spawnPoints[i % spawnPoints.length].clone();
      sp.x += (Math.random() - 0.5) * 5.5;
      sp.z += (Math.random() - 0.5) * 5.5;

      // На 1-й хвилі переважно агенти для плавного входу, далі — зростаюча частка рейдерів
      const pickRaider = waveNum === 1 ? i % 4 === 3 : Math.random() < diff.raiderRatio;
      const typeKey = pickRaider ? 'raider' : 'agent';
      this.spawnEnemy(sp, diff, typeKey);
    }

    return diff;
  }

  spawnEnemy(pos, diffOrWave, typeKey = 'agent') {
    const diff = typeof diffOrWave === 'number' ? this.getWaveDifficulty(diffOrWave) : diffOrWave;
    const cfg = this.archetypes[typeKey] || this.archetypes.agent;
    const group = new THREE.Group();
    group.position.copy(pos);

    const startFrame = Math.floor(Math.random() * cfg.frames.length);
    const spriteMat = new THREE.SpriteMaterial({
      map: cfg.frames[startFrame],
      transparent: true,
      alphaTest: 0.15,
      color: 0xffffff,
    });

    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(cfg.scale[0], cfg.scale[1], 1);
    sprite.position.y = cfg.scale[1] * 0.5;
    group.add(sprite);

    // Невидимий об'ємний хітбокс для точного рейкастингу куль під будь-яким кутом
    const hitboxGeo = new THREE.CylinderGeometry(0.48, 0.48, cfg.scale[1] * 0.92, 8);
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
    hitbox.position.y = cfg.scale[1] * 0.46;
    group.add(hitbox);

    // Тінь під ногами білборда
    const shadowGeo = new THREE.CircleGeometry(0.55, 16);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    group.add(shadowDisc);

    this.scene.add(group);

    const hpScaled = Math.round(cfg.baseHp * diff.hpMult);
    const scaledFireInterval = Math.max(0.42, cfg.fireInterval / diff.fireRateMult);
    const scaledDamage = Math.round(cfg.damage * diff.damageMult);
    const strafeSign = Math.random() < 0.5 ? -1 : 1;

    const enemy = {
      typeKey,
      cfg,
      diff,
      group,
      sprite,
      spriteMat,
      hitbox,
      hp: hpScaled,
      maxHp: hpScaled,
      speed: cfg.speed + diff.speedBonus + Math.random() * 0.55,
      fireInterval: scaledFireInterval,
      fireTimer: 0.55 + Math.random() * scaledFireInterval,
      damage: scaledDamage,
      fps: cfg.fps + diff.animFpsBonus,
      strafeSign,
      strafePhase: Math.random() * Math.PI * 2,
      animTime: Math.random() * 5,
      frameIndex: startFrame,
      knockback: new THREE.Vector3(),
      hitFlash: 0,
    };

    this.enemies.push(enemy);
  }

  damageEnemy(enemy, amount, knockDir = null) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.12;
    enemy.spriteMat.color.setHex(0xff5544);

    if (knockDir) {
      enemy.knockback.addScaledVector(knockDir, 8.5);
    }
    this.sound.playHit();

    if (enemy.hp <= 0) {
      this.scene.remove(enemy.group);
      enemy.hitbox.geometry.dispose();
      enemy.hitbox.material.dispose();
      enemy.spriteMat.dispose();
      this.enemies = this.enemies.filter((e) => e !== enemy);
      this.kills++;
      return true;
    }
    return false;
  }

  spawnEnemyShot(enemy, player) {
    const start = enemy.group.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    const target = player.position.clone().add(new THREE.Vector3(0, player.currentHeight * 0.85, 0));

    // З кожною хвилею вороги ціляться точніше, але гравець може ухилитися стрейфом або ривком
    const spreadScale = enemy.diff ? enemy.diff.spreadScale : 1.0;
    target.x += (Math.random() - 0.5) * 1.65 * spreadScale;
    target.y += (Math.random() - 0.5) * 0.7 * spreadScale;
    target.z += (Math.random() - 0.5) * 1.65 * spreadScale;

    const dir = new THREE.Vector3().subVectors(target, start).normalize();
    const speed = enemy.diff ? enemy.diff.bulletSpeed : 34;

    const bulletGeo = new THREE.SphereGeometry(0.085, 6, 6);
    const bulletMat = new THREE.MeshBasicMaterial({ color: enemy.typeKey === 'raider' ? 0xff3b1f : 0xff7722 });
    const mesh = new THREE.Mesh(bulletGeo, bulletMat);
    mesh.position.copy(start);
    this.scene.add(mesh);

    this.enemyBullets.push({
      mesh,
      vel: dir.multiplyScalar(speed),
      damage: enemy.damage ?? enemy.cfg.damage,
      life: 1.7,
    });
  }

  resolveEnemyWallCollision(pos) {
    const r = 0.45;
    pos.x = Math.max(-40, Math.min(40, pos.x));
    pos.z = Math.max(-40, Math.min(40, pos.z));

    for (const box of this.world.colliders) {
      if (pos.x + r > box.minX && pos.x - r < box.maxX && pos.z + r > box.minZ && pos.z - r < box.maxZ) {
        const overlapLeft = pos.x + r - box.minX;
        const overlapRight = box.maxX - (pos.x - r);
        const overlapTop = pos.z + r - box.minZ;
        const overlapBottom = box.maxZ - (pos.z - r);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

        if (minOverlap === overlapLeft) pos.x = box.minX - r;
        else if (minOverlap === overlapRight) pos.x = box.maxX + r;
        else if (minOverlap === overlapTop) pos.z = box.minZ - r;
        else if (minOverlap === overlapBottom) pos.z = box.maxZ + r;
      }
    }
  }

  update(dt, player) {
    // 1. Оновлення ворогів та покадрової анімації спрайтів
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // Відновлення кольору після спалаху влучання
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        if (e.hitFlash <= 0) {
          e.spriteMat.color.setHex(0xffffff);
        }
      }

      // Покадрова анімація спрайта
      e.animTime += dt;
      const frameDuration = 1 / (e.fps || e.cfg.fps);
      if (e.animTime >= frameDuration) {
        e.animTime %= frameDuration;
        e.frameIndex = (e.frameIndex + 1) % e.cfg.frames.length;
        e.spriteMat.map = e.cfg.frames[e.frameIndex];
        e.spriteMat.needsUpdate = true;
      }

      // Відкидання від пострілів/шаблі
      if (e.knockback.lengthSq() > 0.05) {
        e.group.position.addScaledVector(e.knockback, dt);
        e.knockback.multiplyScalar(Math.pow(0.02, dt));
      }

      // Рух до гравця з тактичним стрейфом на середніх хвилях і вище
      const toPlayer = new THREE.Vector3().subVectors(player.position, e.group.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();

      const stopDist = e.typeKey === 'raider' ? 6.5 : 4.2;
      if (dist > 0.001) {
        const dir = toPlayer.clone().normalize();
        const moveVec = new THREE.Vector3();

        if (dist > stopDist) {
          moveVec.addScaledVector(dir, e.speed);
        }

        // Починаючи з 2-ї хвилі вороги додають бічний маневр (стрейф)
        if (this.wave >= 2 && dist < 26) {
          e.strafePhase += dt * (2.2 + Math.min(2.5, this.wave * 0.25));
          const perp = new THREE.Vector3(-dir.z, 0, dir.x);
          const strafeStrength = e.speed * Math.min(0.65, 0.2 + this.wave * 0.05) * Math.sin(e.strafePhase) * e.strafeSign;
          moveVec.addScaledVector(perp, strafeStrength);
        }

        e.group.position.addScaledVector(moveVec, dt);
      }

      // Розштовхування між ворогами, щоб не злипалися в одну точку
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j) continue;
        const other = this.enemies[j];
        const diff = new THREE.Vector3().subVectors(e.group.position, other.group.position);
        diff.y = 0;
        const d = diff.length();
        if (d > 0.001 && d < 1.15) {
          diff.normalize();
          e.group.position.addScaledVector(diff, (1.15 - d) * 3.5 * dt);
        }
      }

      this.resolveEnemyWallCollision(e.group.position);

      // Постріли ворога по козаку
      e.fireTimer -= dt;
      if (dist <= e.cfg.fireRange && e.fireTimer <= 0) {
        e.fireTimer = e.fireInterval;
        this.spawnEnemyShot(e, player);
      }
    }

    // 2. Оновлення ворожих куль
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      // Перевірка влучання в гравця
      const playerCenter = player.position.clone().add(new THREE.Vector3(0, player.currentHeight * 0.6, 0));
      if (b.mesh.position.distanceTo(playerCenter) < 0.65) {
        player.takeDamage(b.damage);
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.enemyBullets.splice(i, 1);
        continue;
      }

      // Перевірка влучання у стіни/укриття
      let hitWall = false;
      for (const box of this.world.colliders) {
        if (
          b.mesh.position.y <= box.height &&
          b.mesh.position.x >= box.minX &&
          b.mesh.position.x <= box.maxX &&
          b.mesh.position.z >= box.minZ &&
          b.mesh.position.z <= box.maxZ
        ) {
          hitWall = true;
          break;
        }
      }

      if (hitWall || b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.enemyBullets.splice(i, 1);
      }
    }
  }
}
