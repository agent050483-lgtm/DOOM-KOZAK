import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { GameWorld } from './world.js';
import { PlayerController } from './player.js';
import { EnemyManager } from './enemies.js';
import { SoundEngine } from './audio.js';
import { HUDManager } from './hud.js';

/**
 * Головний рушій DOOM-KOZAK
 * Ініціалізує рендер рівня UE5 (ACESFilmicToneMapping, тіні PCFSoft, UnrealBloom),
 * рейкастинг пострілів, ближній бій шаблею та хвилі ворогів.
 */
class DoomKozakGame {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
    this.scene.add(this.camera);

    // Рендерер з кінематографічною тональною корекцією
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    document.body.appendChild(this.renderer.domElement);

    // Пост-обробка (світіння спалахів, вогню та іскор)
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.42, // сила світіння
      0.65, // радіус
      0.84  // поріг яскравості
    );
    this.composer.addPass(this.bloomPass);

    // Підсистеми
    this.sound = new SoundEngine();
    this.hud = new HUDManager();
    this.world = new GameWorld(this.scene);
    this.player = new PlayerController(this.camera, this.scene, this.world, this.sound, this.hud);
    this.enemies = new EnemyManager(this.scene, this.world, this.sound);

    this.raycaster = new THREE.Raycaster();
    this.tracers = [];
    this.clock = new THREE.Clock();
    this.isPaused = true;

    this.setupCombatCallbacks();
    this.setupUIEvents();
    this.enemies.spawnWave(1);
    this.hud.updateScore(1, 0);

    // Глобальний доступ для швидкого підключення твоїх спрайтів у наступному етапі
    window.DOOM_KOZAK = this;

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  setupCombatCallbacks() {
    // 1. Постріл з АК-74 «Січ» (рейкастинг + трасер кулі)
    this.player.onRifleFire = () => {
      const spreadX = (Math.random() - 0.5) * this.player.spread;
      const spreadY = (Math.random() - 0.5) * this.player.spread;

      this.raycaster.setFromCamera(new THREE.Vector2(spreadX, spreadY), this.camera);

      // Збираємо всі хітбокси ворогів та стіни світу
      const enemyTargets = this.enemies.enemies.map((e) => e.hitbox);
      const allTargets = [...enemyTargets, ...this.world.shootableMeshes];
      const hits = this.raycaster.intersectObjects(allTargets, false);

      let endPoint = this.raycaster.ray.origin.clone().addScaledVector(this.raycaster.ray.direction, 75);

      if (hits.length > 0) {
        const hit = hits[0];
        endPoint.copy(hit.point);

        const hitEnemy = this.enemies.enemies.find((e) => e.hitbox === hit.object || e.group.children.includes(hit.object));
        if (hitEnemy) {
          this.hud.showHitmarker();
          const killed = this.enemies.damageEnemy(hitEnemy, 34, this.raycaster.ray.direction);
          if (killed) {
            this.hud.updateScore(this.enemies.wave, this.enemies.kills);
          }
        }
      }

      // Візуальний трасер кулі
      const startPoint = this.camera.position.clone().add(new THREE.Vector3(0, -0.12, 0));
      this.spawnTracer(startPoint, endPoint);
    };

    // 2. Удар козацькою шаблею (широкий сектор ураження спереду)
    this.player.onMeleeAttack = (origin, forward) => {
      for (let i = this.enemies.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies.enemies[i];
        const toEnemy = new THREE.Vector3().subVectors(e.group.position, this.player.position);
        const dist = toEnemy.length();
        if (dist <= 3.4) {
          toEnemy.normalize();
          if (forward.dot(toEnemy) > 0.35) {
            this.hud.showHitmarker();
            const killed = this.enemies.damageEnemy(e, 95, toEnemy);
            if (killed) {
              this.hud.updateScore(this.enemies.wave, this.enemies.kills);
            }
          }
        }
      }
    };

    // 3. Характерницький імпульс [F] (відкидає та приголомшує ворогів навколо)
    this.player.onPsiPulse = (center) => {
      for (let i = this.enemies.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies.enemies[i];
        const diff = new THREE.Vector3().subVectors(e.group.position, center);
        const dist = diff.length();
        if (dist < 10) {
          diff.normalize();
          this.hud.showHitmarker();
          const killed = this.enemies.damageEnemy(e, 55, diff.multiplyScalar(2.4));
          if (killed) {
            this.hud.updateScore(this.enemies.wave, this.enemies.kills);
          }
        }
      }
    };
  }

  spawnTracer(start, end) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffd269, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.06 });
  }

  setupUIEvents() {
    const blocker = document.getElementById('blocker');
    const hud = document.getElementById('hud');
    const startBtn = document.getElementById('start-btn');

    startBtn.addEventListener('click', () => {
      this.sound.init();
      document.body.requestPointerLock();
    });

    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === document.body) {
        this.isPaused = false;
        blocker.classList.add('hidden');
        hud.classList.remove('hidden');
      } else {
        this.isPaused = true;
        blocker.classList.remove('hidden');
        hud.classList.add('hidden');
      }
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  animate() {
    requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.world.update(dt, elapsed);

    if (!this.isPaused) {
      this.player.update(dt, elapsed);
      this.enemies.update(dt, this.player);

      // Перехід до наступної хвилі після зачистки рубежу
      if (this.enemies.enemies.length === 0) {
        const nextWave = this.enemies.wave + 1;
        const diff = this.enemies.spawnWave(nextWave);
        this.player.reserveAmmo += 60 + nextWave * 10;
        this.player.armor = Math.min(100, this.player.armor + 35);
        this.hud.updateScore(nextWave, this.enemies.kills);
        this.hud.updateWeaponUI(this.player);
        this.hud.showAnnouncement(`ХВИЛЯ ${nextWave} (${diff.tierLabel}) — ВОРОГІВ: ${diff.count}!`);
      }

      // Перезапуск при загибелі героя
      if (this.player.hp <= 0) {
        this.player.hp = 100;
        this.player.armor = 100;
        this.player.ammo = 30;
        this.player.reserveAmmo = 150;
        this.player.position.set(0, 0, 22);
        this.hud.showAnnouncement('ХАРАКТЕРНИК ВІДНОВИВСЯ — У БІЙ!');
      }
    }

    // Затухання трасерів куль
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / 0.06);
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    this.composer.render();
  }
}

new DoomKozakGame();
