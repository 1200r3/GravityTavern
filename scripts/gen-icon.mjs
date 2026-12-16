#!/usr/bin/env node
/**
 * Zero-dependency custom app icon generator for GravityTavern (引力酒馆).
 * Produces:
 * - web/public/icon.svg (crisp vector UI/favicon emblem)
 * - web/public/icon-256.png (anti-aliased 256x256 RGBA PNG)
 * - assets/app-icon.ico (Windows multi-size 16/32/48/256 PNG-in-ICO)
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#191630" />
      <stop offset="55%" stop-color="#141224" />
      <stop offset="100%" stop-color="#221938" />
    </linearGradient>
    <radialGradient id="glowGrad" cx="50%" cy="48%" r="42%">
      <stop offset="0%" stop-color="#f2c484" stop-opacity="0.45" />
      <stop offset="60%" stop-color="#9e7bff" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#141224" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffe1ab" />
      <stop offset="55%" stop-color="#dca663" />
      <stop offset="100%" stop-color="#b87b3e" />
    </linearGradient>
    <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c1a6ff" />
      <stop offset="100%" stop-color="#e5b878" />
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="56" fill="url(#bgGrad)" stroke="url(#ringGrad)" stroke-width="4" stroke-opacity="0.65" />
  <circle cx="128" cy="126" r="102" fill="url(#glowGrad)" />
  <!-- Tilted Antigravity Orbit Ring -->
  <ellipse cx="128" cy="134" rx="86" ry="30" transform="rotate(-18 128 134)" fill="none" stroke="#9d83ff" stroke-width="5" stroke-opacity="0.55" />
  <!-- Cat-ear Lantern Silhouette -->
  <path d="M84 94 L94 64 L114 82 Q128 78 142 82 L162 64 L172 94 Q182 110 176 138 Q169 168 128 182 Q87 168 80 138 Q74 110 84 94 Z" fill="#231f3b" stroke="url(#goldGrad)" stroke-width="5.5" stroke-linejoin="round" />
  <!-- Inner Crescent & Starlight -->
  <path d="M138 106 A26 26 0 1 0 156 146 A21 21 0 1 1 138 106 Z" fill="url(#goldGrad)" />
  <circle cx="147" cy="117" r="4.5" fill="#fff3d1" />
  <!-- Floating Quill / Sparkles -->
  <path d="M192 66 L196 76 L206 80 L196 84 L192 94 L188 84 L178 80 L188 76 Z" fill="#ffe0a8" />
  <circle cx="66" cy="176" r="5" fill="#b49bff" />
  <circle cx="194" cy="172" r="3.5" fill="#f3c584" />
</svg>
`;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodePngRgba(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const chunk = (type, data) => {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay || 1e-6));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function blendPixel(buf, idx, r, g, b, a) {
  const sa = clamp01(a);
  if (sa <= 0) return;
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function renderIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 2.2 / size;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const v = ((py + 0.5) / size) * 2 - 1;
      const idx = (py * size + px) * 4;

      // Squircle base
      const boxD = sdRoundedBox(u, v, 0.92, 0.92, 0.42);
      const boxAlpha = 1 - smoothstep(-aa, aa, boxD);
      if (boxAlpha <= 0) continue;

      const gradT = clamp01((u + v + 2) * 0.25);
      let r = 24 + gradT * 16;
      let g = 20 + gradT * 8;
      let b = 44 + gradT * 18;

      // Soft warm lantern aura
      const distCenter = Math.hypot(u, v * 1.05);
      const aura = Math.exp(-distCenter * distCenter * 2.8);
      r += aura * 76;
      g += aura * 44;
      b += aura * 34;

      // Subtle purple aura
      const pAura = Math.exp(-(Math.hypot(u - 0.15, v + 0.1) ** 2) * 3.5);
      r += pAura * 22;
      g += pAura * 14;
      b += pAura * 48;

      rgba[idx] = Math.min(255, Math.round(r));
      rgba[idx + 1] = Math.min(255, Math.round(g));
      rgba[idx + 2] = Math.min(255, Math.round(b));
      rgba[idx + 3] = Math.round(boxAlpha * 255);

      // Border highlight
      const ringAlpha = (1 - smoothstep(0, aa * 1.8, Math.abs(boxD + 0.018))) * 0.65;
      blendPixel(rgba, idx, 198, 165, 255, ringAlpha * boxAlpha);

      // Tilted antigravity orbit ring
      const ang = -0.32;
      const rx = u * Math.cos(ang) - (v - 0.04) * Math.sin(ang);
      const ry = u * Math.sin(ang) + (v - 0.04) * Math.cos(ang);
      const orbitDist = Math.abs(Math.hypot(rx / 0.68, ry / 0.23) - 1) * 0.23;
      const orbitAlpha = (1 - smoothstep(0.012, 0.012 + aa * 1.5, orbitDist)) * 0.68;
      blendPixel(rgba, idx, 162, 136, 255, orbitAlpha * boxAlpha);

      // Cat-ear lantern outline (gold crest)
      const bodyD = Math.hypot(u / 0.44, (v - 0.06) / 0.41) - 1;
      const leftEar = Math.min(
        sdSegment(u, v, -0.35, -0.14, -0.25, -0.49),
        sdSegment(u, v, -0.25, -0.49, -0.10, -0.30)
      );
      const rightEar = Math.min(
        sdSegment(u, v, 0.35, -0.14, 0.25, -0.49),
        sdSegment(u, v, 0.25, -0.49, 0.10, -0.30)
      );
      const bodyStroke = Math.abs(bodyD) * 0.42;
      const strokeDist = Math.min(bodyStroke, leftEar, rightEar);
      const fillBody = 1 - smoothstep(-aa, aa, bodyD);
      if (fillBody > 0) {
        blendPixel(rgba, idx, 32, 27, 56, fillBody * 0.78);
      }
      const goldAlpha = 1 - smoothstep(0.025, 0.025 + aa * 1.6, strokeDist);
      blendPixel(rgba, idx, 232, 178, 108, goldAlpha);

      // Glowing golden crescent moon inside
      const moonOuter = Math.hypot(u + 0.01, v - 0.06) - 0.21;
      const moonCut = Math.hypot(u - 0.08, v - 0.02) - 0.17;
      const crescent = Math.max(moonOuter, -moonCut);
      const moonAlpha = 1 - smoothstep(-aa, aa, crescent);
      blendPixel(rgba, idx, 250, 206, 134, moonAlpha);

      // 4-point star at upper right
      const sx = Math.abs(u - 0.50);
      const sy = Math.abs(v + 0.38);
      const starD = Math.hypot(Math.pow(sx, 0.6), Math.pow(sy, 0.6)) - 0.14;
      const starAlpha = 1 - smoothstep(-aa, aa, starD);
      blendPixel(rgba, idx, 255, 234, 178, starAlpha);
    }
  }
  return rgba;
}

function buildIcoFromPngBuffers(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  const chunks = [header];
  for (let i = 0; i < count; i += 1) {
    const { size, png } = entries[i];
    const dirOff = 6 + i * 16;
    header[dirOff] = size >= 256 ? 0 : size;
    header[dirOff + 1] = size >= 256 ? 0 : size;
    header[dirOff + 2] = 0;
    header[dirOff + 3] = 0;
    header.writeUInt16LE(1, dirOff + 4);
    header.writeUInt16LE(32, dirOff + 6);
    header.writeUInt32LE(png.length, dirOff + 8);
    header.writeUInt32LE(offset, dirOff + 12);
    chunks.push(png);
    offset += png.length;
  }
  return Buffer.concat(chunks);
}

export async function generateAppIcons(rootDir = ROOT_DIR) {
  const pubDir = path.join(rootDir, "web", "public");
  const assetsDir = path.join(rootDir, "assets");
  await fsp.mkdir(pubDir, { recursive: true });
  await fsp.mkdir(assetsDir, { recursive: true });

  await fsp.writeFile(path.join(pubDir, "icon.svg"), ICON_SVG, "utf8");

  const sizes = [16, 32, 48, 256];
  const pngEntries = sizes.map((size) => {
    const rgba = renderIconRgba(size);
    return { size, png: encodePngRgba(size, size, rgba) };
  });

  const png256 = pngEntries.find((e) => e.size === 256)?.png;
  if (png256) {
    await fsp.writeFile(path.join(pubDir, "icon-256.png"), png256);
  }
  const icoBuf = buildIcoFromPngBuffers(pngEntries);
  const icoPath = path.join(assetsDir, "app-icon.ico");
  await fsp.writeFile(icoPath, icoBuf);
  return {
    svg: path.join(pubDir, "icon.svg"),
    png: path.join(pubDir, "icon-256.png"),
    ico: icoPath,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  generateAppIcons(ROOT_DIR)
    .then((res) => {
      console.log("Generated GravityTavern icons:", res);
    })
    .catch((err) => {
      console.error("Failed to generate icons:", err);
      process.exitCode = 1;
    });
}
