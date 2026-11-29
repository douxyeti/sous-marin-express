// Génère les icônes PNG du jeu sans dépendance : node tools/make-icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const png = (size, rgba) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

// Distance signée à une capsule horizontale (rayon r, demi-longueur h).
const capsule = (x, y, cx, cy, h, r) => Math.hypot(Math.max(Math.abs(x - cx) - h, 0), y - cy) - r;
const roundRect = (x, y, half, rad) => {
  const qx = Math.abs(x) - half + rad;
  const qy = Math.abs(y) - half + rad;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
};

// Couleur d'un point (u, v dans [-1, 1]) ; `scale` rétrécit le dessin pour l'icône masquable.
function shade(u, v, scale, maskable) {
  const bg = [28, 26, 25];
  if (!maskable && roundRect(u, v, 1, 0.42) > 0) return [0, 0, 0, 0];
  const x = u / scale;
  const y = v / scale;
  let c = bg;
  // halo chaud derrière le sandwich
  const glow = Math.max(0, 1 - Math.hypot(x, y * 1.4) / 1.05);
  c = [bg[0] + 40 * glow, bg[1] + 22 * glow, bg[2] + 10 * glow];
  // pain du dessous
  if (capsule(x, y, 0, 0.27, 0.5, 0.13) < 0) c = [214, 150, 78];
  // viande
  if (capsule(x, y, 0, 0.13, 0.52, 0.055) < 0) c = [226, 132, 128];
  // fromage
  if (capsule(x, y, 0, 0.05, 0.55, 0.035) < 0) c = [244, 196, 66];
  // tomates
  for (const tx of [-0.36, -0.12, 0.12, 0.36]) if (capsule(x, y, tx, -0.035, 0.07, 0.045) < 0) c = [210, 65, 47];
  // laitue ondulée
  const wave = -0.115 + Math.sin(x * 19) * 0.028;
  if (Math.abs(x) < 0.6 && y > wave - 0.045 && y < wave + 0.035) c = [112, 178, 72];
  // pain du dessus, plus bombé
  if (capsule(x, y, 0, -0.27, 0.46, 0.17) < 0 && y < -0.16) {
    c = [224, 160, 84];
    if (y < -0.33) c = [232, 174, 100];
    // graines
    for (const [sx, sy] of [[-0.34, -0.33], [-0.12, -0.38], [0.1, -0.33], [0.32, -0.37], [-0.02, -0.29]])
      if (Math.hypot((x - sx) / 1.8, y - sy) < 0.016) c = [250, 232, 190];
  }
  return [c[0], c[1], c[2], 255];
}

function render(size, { scale = 1, maskable = false } = {}) {
  const out = Buffer.alloc(size * size * 4);
  const SS = 3;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = ((px + (sx + 0.5) / SS) / size) * 2 - 1;
          const v = ((py + (sy + 0.5) / SS) / size) * 2 - 1;
          const c = shade(u, v, scale, maskable);
          r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
        }
      }
      const i = (py * size + px) * 4;
      if (a > 0) { out[i] = r / a; out[i + 1] = g / a; out[i + 2] = b / a; }
      out[i + 3] = a / (SS * SS);
    }
  }
  return png(size, out);
}

const dir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon-192.png'), render(192, { scale: 0.92 }));
fs.writeFileSync(path.join(dir, 'icon-512.png'), render(512, { scale: 0.92 }));
fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), render(512, { scale: 0.68, maskable: true }));
console.log('Icônes écrites dans', dir);
