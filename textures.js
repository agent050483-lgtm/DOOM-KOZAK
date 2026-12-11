import * as THREE from 'three';

/**
 * Процедурний генератор PBR-текстур (Albedo, Normal/Bump, Roughness)
 * Забезпечує деталізацію поверхні на рівні сучасних рушіїв без зовнішніх залежностей.
 */
export class PBRTextureFactory {
  static createCanvas(size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  static makeTexture(canvas, isColor = true, repeatX = 1, repeatY = 1) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  }

  // 1. Український степовий ґрунт, бруківка та пил
  static createGroundPBR(repeat = 24) {
    const size = 512;
    const cMap = this.createCanvas(size);
    const cBump = this.createCanvas(size);
    const cRough = this.createCanvas(size);

    const ctxM = cMap.getContext('2d');
    const ctxB = cBump.getContext('2d');
    const ctxR = cRough.getContext('2d');

    ctxM.fillStyle = '#3b352c';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#d8d8d8';
    ctxR.fillRect(0, 0, size, size);

    // Зернистість ґрунту, трава та камінці
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 3.5 + 0.5;
      const tone = Math.random();

      if (tone < 0.45) {
        ctxM.fillStyle = 'rgba(42, 38, 30, 0.45)';
        ctxB.fillStyle = 'rgba(60, 60, 60, 0.4)';
      } else if (tone < 0.8) {
        ctxM.fillStyle = 'rgba(78, 69, 53, 0.4)';
        ctxB.fillStyle = 'rgba(170, 170, 170, 0.4)';
      } else {
        // Сухий степовий полин / травинки
        ctxM.fillStyle = 'rgba(92, 96, 58, 0.35)';
        ctxR.fillStyle = 'rgba(245, 245, 245, 0.5)';
      }

      ctxM.beginPath();
      ctxM.arc(x, y, r, 0, Math.PI * 2);
      ctxM.fill();

      ctxB.beginPath();
      ctxB.arc(x, y, r, 0, Math.PI * 2);
      ctxB.fill();
    }

    return {
      map: this.makeTexture(cMap, true, repeat, repeat),
      bumpMap: this.makeTexture(cBump, false, repeat, repeat),
      roughnessMap: this.makeTexture(cRough, false, repeat, repeat),
    };
  }

  // 2. Білена мазанка з тріщинами та фактурою глини (для козацьких хат)
  static createPlasterPBR(repeatX = 2, repeatY = 1) {
    const size = 512;
    const cMap = this.createCanvas(size);
    const cBump = this.createCanvas(size);
    const ctxM = cMap.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxM.fillStyle = '#ded8c8';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);

    // Нерівності ручної мазанки
    for (let i = 0; i < 4000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rad = Math.random() * 18 + 4;
      const light = Math.random() > 0.5;
      ctxM.fillStyle = light ? 'rgba(255,252,242,0.08)' : 'rgba(155,142,120,0.09)';
      ctxB.fillStyle = light ? 'rgba(210,210,210,0.12)' : 'rgba(50,50,50,0.12)';
      ctxM.beginPath();
      ctxM.arc(x, y, rad, 0, Math.PI * 2);
      ctxM.fill();
      ctxB.beginPath();
      ctxB.arc(x, y, rad, 0, Math.PI * 2);
      ctxB.fill();
    }

    // Бойові сколи та тріщини
    ctxM.strokeStyle = 'rgba(75, 65, 52, 0.45)';
    ctxB.strokeStyle = 'rgba(20, 20, 20, 0.75)';
    for (let c = 0; c < 14; c++) {
      let cx = Math.random() * size;
      let cy = Math.random() * size;
      ctxM.lineWidth = Math.random() * 2 + 0.5;
      ctxB.lineWidth = ctxM.lineWidth + 1;
      ctxM.beginPath();
      ctxB.beginPath();
      ctxM.moveTo(cx, cy);
      ctxB.moveTo(cx, cy);
      for (let s = 0; s < 8; s++) {
        cx += (Math.random() - 0.5) * 40;
        cy += Math.random() * 35;
        ctxM.lineTo(cx, cy);
        ctxB.lineTo(cx, cy);
      }
      ctxM.stroke();
      ctxB.stroke();
    }

    return {
      map: this.makeTexture(cMap, true, repeatX, repeatY),
      bumpMap: this.makeTexture(cBump, false, repeatX, repeatY),
    };
  }

  // 3. Дубові колоди частоколу / зрубу
  static createWoodPBR(repeatX = 1, repeatY = 1) {
    const size = 512;
    const cMap = this.createCanvas(size);
    const cBump = this.createCanvas(size);
    const ctxM = cMap.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxM.fillStyle = '#4a321f';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);

    for (let x = 0; x < size; x += 2) {
      const wave = Math.sin(x * 0.08) * 12;
      const shade = Math.floor(45 + Math.random() * 35);
      ctxM.fillStyle = `rgb(${shade + 28}, ${shade + 10}, ${Math.max(15, shade - 8)})`;
      ctxM.fillRect(x, 0, 2, size);

      const bumpVal = Math.floor(100 + Math.sin(x * 0.25 + wave * 0.1) * 45 + (Math.random() - 0.5) * 30);
      ctxB.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      ctxB.fillRect(x, 0, 2, size);
    }

    return {
      map: this.makeTexture(cMap, true, repeatX, repeatY),
      bumpMap: this.makeTexture(cBump, false, repeatX, repeatY),
    };
  }

  // 4. Тактичний бетон / укріплення бастіону з обпалом
  static createConcretePBR(repeatX = 2, repeatY = 2) {
    const size = 512;
    const cMap = this.createCanvas(size);
    const cBump = this.createCanvas(size);
    const ctxM = cMap.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxM.fillStyle = '#55585c';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 12000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = Math.floor(65 + Math.random() * 45);
      ctxM.fillStyle = `rgba(${v},${v},${v + 3},0.35)`;
      ctxM.fillRect(x, y, 2, 2);

      const bv = Math.floor(90 + Math.random() * 75);
      ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.4)`;
      ctxB.fillRect(x, y, 2, 2);
    }

    // Шви плит
    ctxM.strokeStyle = 'rgba(25, 27, 30, 0.7)';
    ctxB.strokeStyle = 'rgb(20, 20, 20)';
    ctxM.lineWidth = 3;
    ctxB.lineWidth = 4;
    ctxM.strokeRect(2, 2, size - 4, size - 4);
    ctxB.strokeRect(2, 2, size - 4, size - 4);

    return {
      map: this.makeTexture(cMap, true, repeatX, repeatY),
      bumpMap: this.makeTexture(cBump, false, repeatX, repeatY),
    };
  }

  // 5. Очеретяна стріха (дах хати)
  static createThatchPBR(repeatX = 4, repeatY = 4) {
    const size = 512;
    const cMap = this.createCanvas(size);
    const cBump = this.createCanvas(size);
    const ctxM = cMap.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxM.fillStyle = '#6b5836';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#707070';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 5000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 18 + Math.random() * 24;
      const angle = (Math.random() - 0.5) * 0.25;
      const bright = Math.random() > 0.4;

      ctxM.strokeStyle = bright ? 'rgba(155, 130, 78, 0.65)' : 'rgba(58, 46, 26, 0.65)';
      ctxB.strokeStyle = bright ? 'rgba(220, 220, 220, 0.7)' : 'rgba(30, 30, 30, 0.7)';
      ctxM.lineWidth = 2;
      ctxB.lineWidth = 2.5;

      ctxM.beginPath();
      ctxM.moveTo(x, y);
      ctxM.lineTo(x + Math.sin(angle) * len, y + Math.cos(angle) * len);
      ctxM.stroke();

      ctxB.beginPath();
      ctxB.moveTo(x, y);
      ctxB.lineTo(x + Math.sin(angle) * len, y + Math.cos(angle) * len);
      ctxB.stroke();
    }

    return {
      map: this.makeTexture(cMap, true, repeatX, repeatY),
      bumpMap: this.makeTexture(cBump, false, repeatX, repeatY),
    };
  }
}
