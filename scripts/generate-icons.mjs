/**
 * Generates the PWA icons in public/ using only Node built-ins (no deps).
 * Produces solid, rounded-square PNG icons in the app's monochrome palette:
 * near-black background with a lighter "P" glyph for light theme, and the
 * inverse for dark.
 *
 * Usage: node scripts/generate-icons.mjs
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public");
mkdirSync(outDir, { recursive: true });

/** Minimal PNG encoder: RGB (no alpha) rows with a filter byte. */
function encodePng(width, height, pixelFn) {
  const bytesPerPixel = 3;
  const stride = width * bytesPerPixel;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y, width);
      const offset = rowStart + 1 + x * bytesPerPixel;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
    }
  }

  const crcTable = makeCrcTable();
  const chunk = (type, data) => {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcTable, Buffer.concat([typeBuf, data])) >>> 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeCrcTable() {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
}

function crc32(table, buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return c ^ 0xffffffff;
}

// Monochrome palette (matches globals.css tokens).
const LIGHT_BG = [255, 255, 255];
const DARK_BG = [23, 23, 23];
const DARK_FG = [250, 250, 250];

/** Rounded-square background with a centered "P" glyph. */
function iconPixelFn(bg, fg) {
  return (x, y, size) => {
    const radius = size * 0.22;
    const cx = x + 0.5;
    const cy = y + 0.5;
    const half = size / 2;
    const dx = Math.max(Math.abs(cx - half) - (half - radius), 0);
    const dy = Math.max(Math.abs(cy - half) - (half - radius), 0);
    const inside = Math.sqrt(dx * dx + dy * dy) <= radius;
    if (!inside) return LIGHT_BG;

    // Simple block "P" glyph: vertical bar + top loop.
    const u = cx / size;
    const v = cy / size;
    const bar = u > 0.32 && u < 0.44 && v > 0.2 && v < 0.8;
    const loop = u > 0.44 && u < 0.66 && v > 0.2 && v < 0.46;
    if (bar || loop) return fg;
    return bg;
  };
}

/**
 * Maskable icon: full-bleed background (no rounded corners) with the glyph
 * kept inside the central 80% safe zone so it survives platform masking.
 */
function maskablePixelFn(bg, fg) {
  return (x, y, size) => {
    const cx = x + 0.5;
    const cy = y + 0.5;
    const u = cx / size;
    const v = cy / size;
    const bar = u > 0.38 && u < 0.47 && v > 0.3 && v < 0.7;
    const loop = u > 0.47 && u < 0.63 && v > 0.3 && v < 0.47;
    if (bar || loop) return fg;
    return bg;
  };
}

const sizes = [
  { size: 192, file: "icon-192.png", fn: iconPixelFn(DARK_BG, DARK_FG) },
  { size: 512, file: "icon-512.png", fn: iconPixelFn(DARK_BG, DARK_FG) },
  { size: 512, file: "icon-maskable-512.png", fn: maskablePixelFn(DARK_BG, DARK_FG) },
  { size: 180, file: "apple-touch-icon.png", fn: iconPixelFn(DARK_BG, DARK_FG) },
];

for (const { size, file, fn } of sizes) {
  const png = encodePng(size, size, fn);
  writeFileSync(join(outDir, file), png);
  console.log(`✓ wrote public/${file} (${size}×${size}, ${png.length} bytes)`);
}
