/**
 * Управління бойовим інтерфейсом (HUD) DOOM-KOZAK
 */
export class HUDManager {
  constructor() {
    this.hpBar = document.getElementById('hp-bar');
    this.hpVal = document.getElementById('hp-val');
    this.armorBar = document.getElementById('armor-bar');
    this.armorVal = document.getElementById('armor-val');
    this.dashBar = document.getElementById('dash-bar');

    this.weaponName = document.getElementById('weapon-name');
    this.ammoCur = document.getElementById('ammo-cur');
    this.ammoRes = document.getElementById('ammo-res');
    this.slot1 = document.getElementById('slot-1');
    this.slot2 = document.getElementById('slot-2');

    this.waveVal = document.getElementById('wave-val');
    this.killsVal = document.getElementById('kills-val');
    this.viewModeVal = document.getElementById('view-mode-val');

    this.chTop = document.querySelector('.ch-top');
    this.chBottom = document.querySelector('.ch-bottom');
    this.chLeft = document.querySelector('.ch-left');
    this.chRight = document.querySelector('.ch-right');
    this.hitmarker = document.getElementById('hitmarker');

    this.damageVignette = document.getElementById('damage-vignette');
    this.dashLines = document.getElementById('dash-lines');
    this.announceEl = document.getElementById('announce');
    this.announceTimeout = null;
  }

  updateVitals(player) {
    this.hpBar.style.width = `${(player.hp / player.maxHp) * 100}%`;
    this.hpVal.textContent = Math.ceil(player.hp);

    this.armorBar.style.width = `${(player.armor / player.maxArmor) * 100}%`;
    this.armorVal.textContent = Math.ceil(player.armor);

    this.dashBar.style.width = `${player.dashEnergy}%`;
  }

  updateWeaponUI(player) {
    if (player.currentWeapon === 1) {
      this.weaponName.textContent = 'АК-74 «СІЧ»';
      this.ammoCur.textContent = player.ammo;
      this.ammoRes.textContent = player.reserveAmmo;
      this.slot1.classList.add('active');
      this.slot2.classList.remove('active');
    } else {
      this.weaponName.textContent = 'КОЗАЦЬКА ШАБЛЯ';
      this.ammoCur.textContent = '∞';
      this.ammoRes.textContent = 'КРИЦЯ';
      this.slot1.classList.remove('active');
      this.slot2.classList.add('active');
    }
  }

  updateCrosshair(gap) {
    const offset = Math.min(26, Math.max(0, gap));
    this.chTop.style.transform = `translateY(${-offset}px)`;
    this.chBottom.style.transform = `translateY(${offset}px)`;
    this.chLeft.style.transform = `translateX(${-offset}px)`;
    this.chRight.style.transform = `translateX(${offset}px)`;
  }

  showHitmarker() {
    this.hitmarker.classList.add('show');
    clearTimeout(this.hmTimeout);
    this.hmTimeout = setTimeout(() => {
      this.hitmarker.classList.remove('show');
    }, 110);
  }

  flashDamage() {
    this.damageVignette.style.boxShadow = 'inset 0 0 120px rgba(235, 25, 25, 0.78)';
    setTimeout(() => {
      this.damageVignette.style.boxShadow = 'inset 0 0 110px rgba(220, 20, 20, 0)';
    }, 180);
  }

  flashDash() {
    this.dashLines.style.boxShadow = 'inset 0 0 95px rgba(255, 215, 0, 0.45)';
    setTimeout(() => {
      this.dashLines.style.boxShadow = 'inset 0 0 90px rgba(0, 170, 255, 0)';
    }, 180);
  }

  updateScore(wave, kills) {
    this.waveVal.textContent = `ХВИЛЯ ${wave}`;
    this.killsVal.textContent = kills;
  }

  updateViewMode(label) {
    this.viewModeVal.textContent = label;
  }

  showAnnouncement(text) {
    this.announceEl.textContent = text;
    this.announceEl.classList.remove('hidden');
    clearTimeout(this.announceTimeout);
    this.announceTimeout = setTimeout(() => {
      this.announceEl.classList.add('hidden');
    }, 1700);
  }
}
