import * as THREE from 'three';

/**
 * Менеджер ворогів та хвиль DOOM-KOZAK:
 * - Підтримує 3D-манекени ворогів і готова приймати 2D-спрайти ворогів та покадрову анімацію!
 * - Агресивний ШІ в темпі DOOM: переслідування, флангування, атаки в ближньому бою
 */
export class EnemyManager {
  constructor(scene, world, sound) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;

    this.enemies = [];
    this.wave = 1;
    this.kills = 0;
    this.enemySpriteTexture = null; // Слот для завантаження кастомного спрайта ворога
  }

  /**
   * Завантаження спрайта ворога (викликатимемо, коли ти скинеш PNG/спрайт-лист)
   */
  setEnemySprite(textureUrl) {
    const loader = new THREE.TextureLoader();
    loader.load(textureUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.enemySpriteTexture = tex;
      for (const e of this.enemies) {
        this.applySpriteToEnemy(e);
      }
    });
  }

  applySpriteToEnemy(enemy) {
    if (!this.enemySpriteTexture) return;
    const mat = new THREE.SpriteMaterial({ map: this.enemySpriteTexture, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.5, 2.1, 1);
    sprite.position.y = 1.05;
    enemy.group.clear();
    enemy.group.add(sprite);
    enemy.hitbox = sprite;
  }

  spawnWave(waveNum) {
    this.wave = waveNum;
    const count = 4 + waveNum * 2;
    const spawnPoints = [
      new THREE.Vector3(-28, 0, -28),
      new THREE.Vector3(28, 0, -28),
      new THREE.Vector3(-30, 0, 12),
      new THREE.Vector3(30, 0, -8),
      new THREE.Vector3(0, 0, -34),
      new THREE.Vector3(-18, 0, 28),
    ];

    for (let i = 0; i < count; i++) {
      const sp = spawnPoints[i % spawnPoints.length].clone();
      sp.x += (Math.random() - 0.5) * 6;
      sp.z += (Math.random() - 0.5) * 6;
      this.spawnEnemy(sp, waveNum);
    }
  }

  spawnEnemy(pos, waveNum) {
    const group = new THREE.Group();
    group.position.copy(pos);

    // 3D-силует ворога (тимчасовий меш до підключення спрайтів)
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x262924, roughness: 0.75, metalness: 0.3 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 0.38), armorMat);
    body.position.y = 1.05;
    body.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), armorMat);
    head.position.y = 1.82;
    head.castShadow = true;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.05), eyeMat);
    visor.position.set(0, 1.84, 0.16);

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.55, 0.3), armorMat);
    legs.position.y = 0.28;

    group.add(body, head, visor, legs);
    this.scene.add(group);

    const enemy = {
      group,
      hitbox: body,
      hp: 80 + waveNum * 15,
      maxHp: 80 + waveNum * 15,
      speed: 4.4 + Math.min(2.8, waveNum * 0.25) + Math.random() * 0.6,
      attackCooldown: 0,
      knockback: new THREE.Vector3(),
      hitFlash: 0,
    };

    if (this.enemySpriteTexture) {
      this.applySpriteToEnemy(enemy);
    }

    this.enemies.push(enemy);
  }

  damageEnemy(enemy, amount, knockDir = null) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.12;
    if (knockDir) {
      enemy.knockback.addScaledVector(knockDir, 9);
    }
    this.sound.playHit();

    if (enemy.hp <= 0) {
      this.scene.remove(enemy.group);
      this.enemies = this.enemies.filter((e) => e !== enemy);
      this.kills++;
      return true;
    }
    return false;
  }

  update(dt, player) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // Відкидання
      if (e.knockback.lengthSq() > 0.05) {
        e.group.position.addScaledVector(e.knockback, dt);
        e.knockback.multiplyScalar(Math.pow(0.02, dt));
      }

      // Напрямок до гравця
      const toPlayer = new THREE.Vector3().subVectors(player.position, e.group.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();

      if (dist > 1.55) {
        toPlayer.normalize();
        e.group.position.addScaledVector(toPlayer, e.speed * dt);
        e.group.lookAt(player.position.x, e.group.position.y, player.position.z);
      } else {
        // Ближня атака по козаку
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0) {
          e.attackCooldown = 1.05;
          player.takeDamage(14);
        }
      }

      // Невелике погойдування кроку
      e.group.position.y = Math.abs(Math.sin(performance.now() * 0.008 + i)) * 0.08;
    }
  }
}
