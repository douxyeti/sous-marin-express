// Contrôle à la première personne : clavier + souris (verrouillée ou glissée) et tactile.
import * as THREE from 'three';

const EYE = 1.62;

export class Player {
  constructor(camera, canvas, bounds) {
    this.cam = camera;
    this.canvas = canvas;
    this.bounds = bounds;
    this.pos = new THREE.Vector3(-1.5, 0, -2.4);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; // face au comptoir et aux clients
    this.pitch = -0.2;
    this.enabled = false;
    this.locked = false;
    this.keys = new Set();
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.look = { id: null, x: 0, y: 0, moved: 0, t: 0 };
    this.pad = { x: 0, y: 0, run: false }; // stick gauche de la manette
    this.padMode = false; // vrai quand on joue à la manette : on vise au centre de l'écran
    this.bob = 0;
    this.onTap = null; // (ndcX, ndcY) : clic ou toucher bref
    this.onLockChange = null;
    this.stickEl = document.getElementById('stick');
    this.knobEl = document.getElementById('knob');
    camera.rotation.order = 'YXZ';
    this.bind();
    this.apply();
  }

  bind() {
    const c = this.canvas;
    addEventListener('keydown', (e) => {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (this.locked && this.enabled) this.turn(e.movementX * 0.0022, e.movementY * 0.0022);
    });

    document.addEventListener('mouseup', () => {
      if (this.pressing) {
        this.pressing = false;
        this.onRelease?.();
      }
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    const begin = (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        if (e.button === 0) {
          if (this.onPress?.(0, 0)) this.pressing = true;
          else this.onTap?.(0, 0);
        }
        return;
      }
      const touch = e.pointerType === 'touch';
      const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
      if (touch && this.stick.id === null && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3) {
        Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
        this.stickEl.style.display = 'block';
        this.stickEl.style.left = e.clientX + 'px';
        this.stickEl.style.top = e.clientY + 'px';
        this.knobEl.style.transform = '';
      } else if (this.look.id === null && (touch || e.button === 0)) {
        // un appui capté (presser une sauce) remplace le regard pendant ce geste
        const capture = !!this.onPress?.(nx, ny);
        Object.assign(this.look, { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, drag: false, t: performance.now(), capture });
      } else return;
      try { c.setPointerCapture?.(e.pointerId); } catch { /* pointeur déjà relâché */ }
    };
    let lastDown = null;
    c.addEventListener('pointerdown', (e) => {
      lastDown = { pointerId: e.pointerId, pointerType: e.pointerType, button: e.button, clientX: e.clientX, clientY: e.clientY };
      begin(e);
    });
    // ----- filet de sécurité : les doigts fantômes -----
    // Il arrive que l'appareil n'envoie jamais le « doigt levé » d'un toucher. Sans rien faire, le regard (ou la
    // marche) resterait pris par ce doigt qui n'existe plus. On se fie donc au vrai nombre de doigts sur l'écran.
    const releaseAll = (keep = null) => {
      if (this.stick.id !== null && this.stick.id !== keep) {
        Object.assign(this.stick, { id: null, x: 0, y: 0 });
        this.stickEl.style.display = 'none';
      }
      if (this.look.id !== null && this.look.id !== keep) {
        this.look.id = null;
        if (this.look.capture) { this.look.capture = false; this.onRelease?.(); }
      }
      dispatchEvent(new CustomEvent('touchreset', { detail: { keep } }));
    };
    this.releaseTouches = releaseAll;
    let fingers = 0;
    addEventListener('touchstart', (e) => {
      fingers = e.touches.length;
      // un seul doigt sur l'écran, mais le jeu en croit un autre encore posé : l'ancien est relâché, le nouveau prend sa place
      if (fingers !== 1 || !lastDown || lastDown.pointerType !== 'touch') return;
      const id = lastDown.pointerId;
      const ghost = (this.look.id !== null && this.look.id !== id) || (this.stick.id !== null && this.stick.id !== id);
      if (!ghost) return;
      releaseAll(id);
      if (this.look.id !== id && this.stick.id !== id) begin(lastDown);
    }, { capture: true, passive: true });
    for (const type of ['touchend', 'touchcancel'])
      addEventListener(type, (e) => {
        fingers = e.touches.length;
        // plus aucun doigt : tout est relâché (un court délai laisse passer le « doigt levé » normal et son toucher)
        if (!fingers) setTimeout(() => { if (!fingers && (this.look.id !== null || this.stick.id !== null)) releaseAll(); else if (!fingers) dispatchEvent(new CustomEvent('touchreset', { detail: { keep: null } })); }, 80);
      }, { capture: true, passive: true });
    addEventListener('blur', () => releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    addEventListener('orientationchange', () => releaseAll());
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stick.id) {
        let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
        const len = Math.hypot(dx, dy), max = 50;
        if (len > max) { dx *= max / len; dy *= max / len; }
        this.stick.x = dx / max;
        this.stick.y = dy / max;
        this.knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      } else if (e.pointerId === this.look.id && this.look.capture) {
        this.onDrag?.((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      } else if (e.pointerId === this.look.id) {
        const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
        this.look.x = e.clientX;
        this.look.y = e.clientY;
        this.look.moved += Math.abs(dx) + Math.abs(dy);
        // Zone morte : un doigt qui tremble pendant un toucher ne doit pas tourner la vue.
        // Le regard ne démarre qu'une fois le doigt éloigné franchement du point de départ.
        if (!this.look.drag) {
          if (Math.hypot(e.clientX - this.look.sx, e.clientY - this.look.sy) < (e.pointerType === 'touch' ? 14 : 5)) return;
          this.look.drag = true;
          return;
        }
        const k = e.pointerType === 'touch' ? 0.0045 : 0.0035;
        this.turn(dx * k, dy * k); // glisser à droite = regarder à droite, glisser en haut = regarder en haut
      }
    });
    const up = (e) => {
      if (e.pointerId === this.stick.id) {
        Object.assign(this.stick, { id: null, x: 0, y: 0 });
        this.stickEl.style.display = 'none';
      } else if (e.pointerId === this.look.id) {
        const quick = !this.look.drag && performance.now() - this.look.t < 700;
        this.look.id = null;
        if (this.look.capture) {
          this.look.capture = false;
          this.onRelease?.();
        } else if (quick && e.type === 'pointerup' && this.enabled)
          this.onTap?.((this.look.sx / innerWidth) * 2 - 1, -(this.look.sy / innerHeight) * 2 + 1); // là où le doigt s'est posé
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  }

  // On vise au centre de l'écran : souris verrouillée, ou manette.
  get aimCenter() {
    return this.locked || this.padMode;
  }

  requestLock() {
    try {
      const p = this.canvas.requestPointerLock?.();
      p?.catch?.(() => {});
    } catch {
      /* sans verrouillage, on regarde en glissant la souris */
    }
  }

  turn(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  update(dt) {
    if (this.enabled) {
      const k = this.keys;
      let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.stick.y - this.pad.y;
      let r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x + this.pad.x;
      const len = Math.hypot(f, r);
      if (len > 1) { f /= len; r /= len; }
      const speed = k.has('ShiftLeft') || k.has('ShiftRight') || this.pad.run ? 3.3 : 2.1;
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      const tx = (-s * f + c * r) * speed, tz = (-c * f - s * r) * speed;
      const a = 1 - Math.exp(-12 * dt);
      this.vel.x += (tx - this.vel.x) * a;
      this.vel.z += (tz - this.vel.z) * a;
      // on avance axe par axe : contre un mur ou une table, on glisse le long au lieu de rester collé
      const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
      if (this.canStand(nx, this.pos.z)) this.pos.x = nx; else this.vel.x = 0;
      if (this.canStand(this.pos.x, nz)) this.pos.z = nz; else this.vel.z = 0;
      const before = this.bob;
      this.bob += Math.hypot(this.vel.x, this.vel.z) * dt * 6.5;
      if (Math.floor(before / Math.PI) !== Math.floor(this.bob / Math.PI)) this.onStep?.();
    }
    this.apply();
  }

  // Vrai si l'on peut se tenir à cet endroit : dans une zone de marche, hors des tables et chaises.
  canStand(x, z) {
    const w = this.bounds;
    return w.zones.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)
      && !w.blocks.some((b) => ((x - b.x) / b.rx) ** 2 + ((z - b.z) / b.rz) ** 2 < 1);
  }

  apply() {
    const moving = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 2);
    this.cam.position.set(this.pos.x, EYE + Math.sin(this.bob) * 0.012 * moving, this.pos.z);
    this.cam.rotation.set(this.pitch, this.yaw, 0);
  }
}
