// Original concentric breathing rings icon for Breath Pacer (pure Node PNG encoder).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function mix(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

mkdirSync('icons', { recursive: true });

const bgTop = [43, 84, 72];      // #2b5448 deep calm spruce
const bgBot = [56, 102, 88];     // #386658 subtle vertical warmth
const ringOuter = [215, 229, 223]; // #d7e5df soft mist ring
const ringMid = [244, 243, 237];   // #f4f3ed warm linen core ring
const coreGlow = [143, 184, 170];  // #8fb8aa breathing aura

for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  const half = n / 2;
  const aa = Math.max(1, n * 0.008);

  for (let y = 0; y < n; y++) {
    const rowStart = y * (n * 3 + 1);
    raw[rowStart] = 0;
    const ny = (y + 0.5) / n;
    const base = mix(bgTop, bgBot, ny);

    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - half;
      const dy = y + 0.5 - half;
      const r = Math.hypot(dx, dy);

      let col = base;

      // Subtle atmospheric aura behind rings
      const auraT = (1 - smoothstep(n * 0.06, n * 0.43, r)) * 0.28;
      col = mix(col, coreGlow, auraT);

      // Outer thin breathing circle (r = 0.34n)
      const dOuter = Math.abs(r - n * 0.345) - n * 0.017;
      const outerA = 1 - smoothstep(-aa, aa, dOuter);
      col = mix(col, ringOuter, outerA * 0.52);

      // Middle clear ring (r = 0.24n)
      const dMid = Math.abs(r - n * 0.235) - n * 0.022;
      const midA = 1 - smoothstep(-aa, aa, dMid);
      col = mix(col, ringMid, midA * 0.88);

      // Calm inner dot (r = 0.088n)
      const dotA = 1 - smoothstep(n * 0.082 - aa, n * 0.082 + aa, r);
      col = mix(col, ringMid, dotA * 0.96);

      const p = rowStart + 1 + x * 3;
      raw[p] = col[0];
      raw[p + 1] = col[1];
      raw[p + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${n}.png`, png);
}
console.log('Generated icons/app-{180,192,512}.png');
