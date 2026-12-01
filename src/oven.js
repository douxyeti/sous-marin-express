// Le four rapide : porte, grillage en temps réel, afficheur.
import * as THREE from 'three';

const TOAST_SECONDS = 12; // durée pour un grillage parfait
const WARM_SECONDS = 20; // grillé à point : le four le garde au chaud ce temps-là, puis il recommence à cuire et finit par brûler
const DOOR_OPEN = 1.5;

export class Oven {
  constructor(game, parts) {
    this.game = game;
    Object.assign(this, parts); // group, door, window, elementMat, light, slot (position monde), displayMat
    this.open = false;
    this.angle = 0;
    this.sandwich = null;
    this.heat = 0;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 128;
    this.canvas.height = 52;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.displayMat.map = this.displayMat.emissiveMap = this.tex;
    this.displayMat.color.set(0xffffff);
    this.displayMat.emissive.set(0xffffff);
    this.displayMat.emissiveIntensity = 1;
    this.displayMat.needsUpdate = true;
    this.shown = null;
    this.door.userData.owner = { door: this };
    this.draw();
  }

  get running() {
    return !this.open && this.angle < 0.05 && !!this.sandwich;
  }

  holds(s) {
    return this.sandwich === s;
  }

  toggle() {
    this.open = !this.open;
    this.game.sound?.play('porte');
  }

  insert(s) {
    const R = this.game.physics.R, b = s.ent.body;
    this.sandwich = s;
    b.setBodyType(R.RigidBodyType.Fixed, true);
    b.setTranslation({ x: this.slot.x, y: this.slot.y, z: this.slot.z }, true);
    b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  eject() {
    const s = this.sandwich;
    if (!s) return null;
    // on le sort devant la porte : hors du caisson, la main le reprend aussitôt
    s.ent.body.setTranslation({ x: this.slot.x, y: this.slot.y + 0.07, z: this.slot.z + 0.42 }, true);
    s.ent.body.setBodyType(this.game.physics.R.RigidBodyType.Dynamic, true);
    this.sandwich = null;
    return s;
  }

  update(dt) {
    const goal = this.open ? DOOR_OPEN : 0;
    if (this.angle !== goal) {
      this.angle = goal > this.angle ? Math.min(goal, this.angle + dt * 4) : Math.max(goal, this.angle - dt * 4);
      this.door.rotation.x = this.angle;
    }
    // Le four chauffe jusqu'à « grillé à point », sonne, puis garde le sous-marin au chaud 20 secondes : le temps
    // d'aller faire autre chose et de revenir. Oublié plus longtemps, il recommence à cuire et finit par brûler.
    const s = this.sandwich, shut = this.running;
    const holding = shut && s.toast >= 1 && s.toast < 1.0001 && (s.warm || 0) < WARM_SECONDS;
    const on = shut && !holding;
    if (holding) {
      const before = s.warm || 0;
      s.warm = before + dt;
      if (before < WARM_SECONDS - 8 && s.warm >= WARM_SECONDS - 8) {
        this.game.sound?.play('ding');
        this.game.msg?.('Le four : plus que 8 secondes au chaud. Sors le sous-marin, sinon il va brûler.');
      }
    } else if (on) {
      const before = s.toast;
      const next = before + dt / TOAST_SECONDS;
      s.setToast(before < 1 ? Math.min(1, next) : Math.max(next, 1.0002));
      if (before < 1 && s.toast >= 1) {
        this.game.sound?.play('ding'); // grillé à point
        this.game.msg?.(`Le four a sonné : grillé à point. Il reste au chaud ${WARM_SECONDS} secondes, puis il brûle.`);
      }
      if (before <= 1.2 && s.toast > 1.2) this.game.msg?.('Le sous-marin est trop grillé : sors-le du four !');
    }
    this.game.sound?.oven(this.heat);
    this.heat += ((on ? 1 : 0) - this.heat) * (1 - Math.exp(-3 * dt));
    this.elementMat.emissiveIntensity = 0.05 + this.heat * 5;
    this.light.intensity = this.heat * 1.6;
    this.window.material.emissive.setRGB(1, 0.42, 0.1);
    this.window.material.emissiveIntensity = this.heat * 0.9;
    this.draw();
  }

  draw() {
    const s = this.sandwich;
    let text = '--:--', col = '#3dff8a';
    if (this.open) text = 'OUVERT';
    else if (s) {
      // compte à rebours : il reste tant de secondes avant « grillé à point »
      const left = Math.ceil((1 - s.toast) * TOAST_SECONDS - 1e-6);
      if (left > 0) text = '0:' + String(left).padStart(2, '0');
      else {
        // au chaud : « PRÊT » et les secondes qu'il reste avant qu'il recommence à cuire
        const over = Math.floor((s.toast - 1) * TOAST_SECONDS), hold = Math.ceil(WARM_SECONDS - (s.warm || 0));
        const warm = s.toast < 1.0001 && hold > 0;
        text = warm ? 'PRÊT ' + hold : '+0:' + String(over).padStart(2, '0');
        col = s.toast > 1.2 ? '#ff4a3a' : warm ? (hold <= 8 ? '#ffd23a' : '#3dff8a') : '#ffd23a';
      }
    }
    if (text + col === this.shown) return;
    this.shown = text + col;
    const g = this.canvas.getContext('2d');
    g.fillStyle = '#04100a';
    g.fillRect(0, 0, 128, 52);
    g.fillStyle = col;
    g.font = '700 30px Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 28);
    this.tex.needsUpdate = true;
  }
}

export { TOAST_SECONDS };
