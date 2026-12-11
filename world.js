import * as THREE from 'three';
import { PBRTextureFactory } from './textures.js';

/**
 * Побудова 3D-арени «Козацький Хутір-Бастіон»:
 * - Реалістичне PBR-освітлення (сутінкове сонце, небесне світло, динамічні вогні/багаття, об'ємний туман)
 * - Козацька хата під очеретяною стріхою, частокіл, тактичні укриття, бастіонні блоки та сторожові вежі
 * - Система колізій AABB для швидкого руху, ривків та прострілів
 */
export class GameWorld {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // { minX, maxX, minZ, maxZ, height }
    this.shootableMeshes = [];
    this.torches = [];
    this.sparks = null;

    this.setupAtmosphereAndLighting();
    this.buildArena();
    this.createAmbientParticles();
  }

  setupAtmosphereAndLighting() {
    // Похмуре передгрозове небо над степом із золотистим горизонтом
    this.scene.background = new THREE.Color(0x161a22);
    this.scene.fog = new THREE.FogExp2(0x181c24, 0.0155);

    // Півсферне освітлення (холодне небо + теплий відблиск землі)
    const hemiLight = new THREE.HemisphereLight(0x7c96b8, 0x3a2e22, 0.75);
    hemiLight.position.set(0, 40, 0);
    this.scene.add(hemiLight);

    // Головне низьке сонце (Golden Hour / Передгроззя у стилі UE5)
    const dirLight = new THREE.DirectionalLight(0xffb86c, 2.8);
    dirLight.position.set(36, 44, -28);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 140;
    const d = 48;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    this.scene.add(dirLight);

    // Контрове холодне підсвічування для об'єму силуетів
    const rimLight = new THREE.DirectionalLight(0x4a7ab5, 0.85);
    rimLight.position.set(-35, 22, 35);
    this.scene.add(rimLight);
  }

  addBox(x, y, z, w, h, d, material, castShadow = true, receiveShadow = true, isCollider = true) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    this.scene.add(mesh);
    this.shootableMeshes.push(mesh);

    if (isCollider) {
      this.colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        height: y + h / 2,
      });
    }
    return mesh;
  }

  buildArena() {
    const groundTex = PBRTextureFactory.createGroundPBR(26);
    const plasterTex = PBRTextureFactory.createPlasterPBR(2, 1);
    const woodTex = PBRTextureFactory.createWoodPBR(1, 1);
    const concreteTex = PBRTextureFactory.createConcretePBR(2, 2);
    const thatchTex = PBRTextureFactory.createThatchPBR(3, 3);

    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex.map,
      bumpMap: groundTex.bumpMap,
      bumpScale: 0.18,
      roughnessMap: groundTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.05,
    });

    const plasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      bumpMap: plasterTex.bumpMap,
      bumpScale: 0.12,
      roughness: 0.86,
      metalness: 0.02,
    });

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.15,
      roughness: 0.78,
      metalness: 0.06,
    });

    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex.map,
      bumpMap: concreteTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.72,
      metalness: 0.15,
    });

    const thatchMat = new THREE.MeshStandardMaterial({
      map: thatchTex.map,
      bumpMap: thatchTex.bumpMap,
      bumpScale: 0.25,
      roughness: 0.95,
      metalness: 0.0,
    });

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x2d3238,
      roughness: 0.38,
      metalness: 0.85,
    });

    // Основний степовий майданчик 96x96 м
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(96, 96), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.shootableMeshes.push(ground);

    // Периметр укріплень (частокіл + бетонні бастіони)
    const arenaHalf = 42;
    this.addBox(0, 2.5, -arenaHalf, 86, 5, 1.8, woodMat);
    this.addBox(0, 2.5, arenaHalf, 86, 5, 1.8, woodMat);
    this.addBox(-arenaHalf, 2.5, 0, 1.8, 5, 86, woodMat);
    this.addBox(arenaHalf, 2.5, 0, 1.8, 5, 86, woodMat);

    // 1. Козацька хата-мазанка під очеретяною стріхою (західний сектор)
    this.buildKozakHata(-18, -14, plasterMat, woodMat, thatchMat);

    // 2. Друга хата-штаб (південно-східний сектор)
    this.buildKozakHata(20, 18, plasterMat, woodMat, thatchMat);

    // 3. Центральний тактичний редут (зона перестрілок у стилі CS: укриття, простріли, мішки/блоки)
    this.addBox(0, 0.75, -5.5, 4.2, 1.5, 0.9, concreteMat);
    this.addBox(0, 0.75, 5.5, 4.2, 1.5, 0.9, concreteMat);
    this.addBox(-6.5, 1.1, 0, 1.1, 2.2, 3.6, concreteMat);
    this.addBox(6.5, 1.1, 0, 1.1, 2.2, 3.6, concreteMat);

    // Сталеві бочки та ящики боєприпасів для ривків і флангування
    this.addBox(-11, 0.85, 11, 1.7, 1.7, 1.7, woodMat);
    this.addBox(-9.5, 0.6, 12.2, 1.2, 1.2, 1.2, metalMat);
    this.addBox(12, 0.85, -12, 1.7, 1.7, 1.7, woodMat);
    this.addBox(13.6, 1.3, -10.5, 1.4, 2.6, 1.4, concreteMat);

    // Козацький межовий камінь / обеліск у центрі площі з факелами
    this.addBox(0, 1.6, 0, 1.4, 3.2, 1.4, concreteMat);
    this.addTorch(0, 3.5, 0, 0xff8c24, 5.5);
    this.addTorch(-13.5, 2.6, -14, 0xff7711, 4.0);
    this.addTorch(15.5, 2.6, 18, 0xff7711, 4.0);
  }

  buildKozakHata(cx, cz, plasterMat, woodMat, thatchMat) {
    // Основні стіни хати
    this.addBox(cx, 1.8, cz, 8.2, 3.6, 6.4, plasterMat);
    // Темний цоколь (призьба)
    this.addBox(cx, 0.35, cz, 8.5, 0.7, 6.7, woodMat);

    // Чотирисхила очеретяна стріха (пірамідальний дах)
    const roofGeo = new THREE.ConeGeometry(6.4, 2.6, 4);
    const roofMesh = new THREE.Mesh(roofGeo, thatchMat);
    roofMesh.position.set(cx, 4.85, cz);
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    this.scene.add(roofMesh);
    this.shootableMeshes.push(roofMesh);

    // Димохід
    this.addBox(cx + 2.1, 5.5, cz - 1.2, 0.75, 1.8, 0.75, plasterMat, true, true, false);
  }

  addTorch(x, y, z, color = 0xff7b1c, intensity = 4.0) {
    const light = new THREE.PointLight(color, intensity, 18, 1.6);
    light.position.set(x, y, z);
    this.scene.add(light);

    const flameGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffcc55 });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(x, y, z);
    this.scene.add(flame);

    this.torches.push({ light, flame, baseIntensity: intensity, phase: Math.random() * 10 });
  }

  createAmbientParticles() {
    // Іскри вогнищ та степовий попіл у повітрі
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 76;
      positions[i * 3 + 1] = Math.random() * 11 + 0.3;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 76;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xffaa44,
      size: 0.14,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.sparks = new THREE.Points(geo, mat);
    this.scene.add(this.sparks);
  }

  update(dt, elapsed) {
    // Живе мерехтіння факелів
    for (const t of this.torches) {
      const flicker = Math.sin(elapsed * 11 + t.phase) * 0.25 + Math.cos(elapsed * 19 + t.phase) * 0.15;
      t.light.intensity = t.baseIntensity + flicker;
      const s = 1 + flicker * 0.18;
      t.flame.scale.set(s, s * 1.25, s);
    }

    // Дрейф іскор у повітрі
    if (this.sparks) {
      const pos = this.sparks.geometry.attributes.position.array;
      for (let i = 0; i < pos.length; i += 3) {
        pos[i + 1] += dt * 0.65;
        pos[i] += Math.sin(elapsed + i) * dt * 0.25;
        if (pos[i + 1] > 12) {
          pos[i + 1] = 0.4;
        }
      }
      this.sparks.geometry.attributes.position.needsUpdate = true;
    }
  }
}
