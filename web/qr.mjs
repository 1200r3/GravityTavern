/**
 * Pure Node.js zero-dependency QR Code encoder (Versions 1..8, Byte mode, EC Level M/L).
 * Generates both crisp SVG markup (for Web Console) and Unicode half-block strings (for Terminal).
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(dataBytes, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(dataBytes.length + ecLen);
  res.set(dataBytes);
  for (let i = 0; i < dataBytes.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(dataBytes.length);
}

// Version specs for Error Correction Level L (ecFormatBits = 0b01 -> mask 0b101 => format bits)
// [version, size, totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCoords]
const QR_VERSIONS_L = [
  [1, 21, 26, 7, 1, 19, 0, 0, []],
  [2, 25, 44, 10, 1, 34, 0, 0, [6, 18]],
  [3, 29, 70, 15, 1, 55, 0, 0, [6, 22]],
  [4, 33, 100, 20, 1, 80, 0, 0, [6, 26]],
  [5, 37, 134, 26, 1, 108, 0, 0, [6, 30]],
  [6, 41, 172, 18, 2, 68, 0, 0, [6, 34]],
  [7, 45, 196, 20, 2, 78, 0, 0, [6, 22, 38]],
  [8, 49, 242, 24, 2, 97, 0, 0, [6, 24, 42]],
];

function encodeDataCodewords(bytes, spec) {
  const [ver, , , , b1, d1, b2, d2] = spec;
  const totalData = b1 * d1 + b2 * d2;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalData * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < totalData) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }
  return Uint8Array.from(codewords);
}

function interleaveBlocks(dataBytes, spec) {
  const [, , , ecPerBlock, b1, d1, b2, d2] = spec;
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < b1; i += 1) {
    const blk = dataBytes.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, ecPerBlock));
  }
  for (let i = 0; i < b2; i += 1) {
    const blk = dataBytes.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, ecPerBlock));
  }

  const out = [];
  const maxDataLen = Math.max(d1, d2);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const blk of ecBlocks) out.push(blk[i]);
  }
  return out;
}

function computeFormatBits(maskIdx) {
  // EC level L = 0b01
  const data = (0b01 << 3) | maskIdx;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function computeVersionBits(ver) {
  let rem = ver << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >> i) & 1) rem ^= poly << (i - 12);
  }
  return (ver << 12) | rem;
}

function buildQrMatrix(text) {
  const bytes = Buffer.from(String(text || ""), "utf8");
  const spec = QR_VERSIONS_L.find((s) => {
    const totalDataBytes = s[4] * s[5] + s[6] * s[7];
    return bytes.length + 2 <= totalDataBytes;
  });
  if (!spec) {
    throw new Error("二维码内容过长");
  }
  const [ver, size, , , , , , , alignCoords] = spec;
  const dataBytes = encodeDataCodewords(bytes, spec);
  const allCodewords = interleaveBlocks(dataBytes, spec);

  const bitStream = [];
  for (const cw of allCodewords) {
    for (let i = 7; i >= 0; i -= 1) bitStream.push((cw >> i) & 1);
  }

  const base = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isReserved = Array.from({ length: size }, () => new Uint8Array(size));

  const setMod = (r, c, val, reserved = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    base[r][c] = val ? 1 : 0;
    if (reserved) isReserved[r][c] = 1;
  };

  const placeFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const dark =
          dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setMod(r, c, dark, true);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  if (alignCoords.length > 0) {
    for (const rCenter of alignCoords) {
      for (const cCenter of alignCoords) {
        if (isReserved[rCenter][cCenter]) continue;
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setMod(rCenter + dr, cCenter + dc, dark, true);
          }
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i += 1) {
    if (!isReserved[6][i]) setMod(6, i, i % 2 === 0, true);
    if (!isReserved[i][6]) setMod(i, 6, i % 2 === 0, true);
  }
  setMod(size - 8, 8, 1, true); // dark module

  // Reserve format info & version info areas
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      isReserved[8][i] = 1;
      isReserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    isReserved[8][size - 1 - i] = 1;
    isReserved[size - 1 - i][8] = 1;
  }
  if (ver >= 7) {
    const vBits = computeVersionBits(ver);
    for (let i = 0; i < 18; i += 1) {
      const bit = (vBits >> i) & 1;
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      setMod(r, c, bit, true);
      setMod(c, r, bit, true);
    }
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (!isReserved[r][c]) {
          base[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx] : 0;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  const applyMaskAndScore = (maskIdx) => {
    const mat = base.map((row) => Int8Array.from(row));
    const fn = maskFns[maskIdx];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isReserved[r][c] && fn(r, c)) {
          mat[r][c] ^= 1;
        }
      }
    }
    const fmt = computeFormatBits(maskIdx);
    for (let i = 0; i < 15; i += 1) {
      const bit = (fmt >> i) & 1;
      // Bit 0 starts above the left finder intersection. Skip timing row/column 6.
      if (i < 8) mat[i < 6 ? i : i + 1][8] = bit;
      else mat[8][i === 8 ? 7 : 14 - i] = bit;
      if (i < 8) mat[8][size - 1 - i] = bit;
      else mat[size - 15 + i][8] = bit;
    }

    // Rule 1 + light rule 4 penalty
    let penalty = 0;
    let darkCount = 0;
    for (let r = 0; r < size; r += 1) {
      let runLen = 1;
      for (let c = 0; c < size; c += 1) {
        if (mat[r][c]) darkCount += 1;
        if (c > 0 && mat[r][c] === mat[r][c - 1]) runLen += 1;
        else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c += 1) {
      let runLen = 1;
      for (let r = 1; r < size; r += 1) {
        if (mat[r][c] === mat[r - 1][c]) runLen += 1;
        else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    const pct = Math.abs((darkCount * 100) / (size * size) - 50);
    penalty += Math.floor(pct / 5) * 10;
    return { mat, penalty };
  };

  let best = null;
  for (let m = 0; m < 8; m += 1) {
    const res = applyMaskAndScore(m);
    if (!best || res.penalty < best.penalty) best = res;
  }
  return best.mat;
}

export function renderQrSvg(text, { margin = 4 } = {}) {
  const mat = buildQrMatrix(text);
  const size = mat.length;
  const full = size + margin * 2;
  const rects = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (mat[r][c] === 1) {
        rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><g fill="#111111">${rects.join("")}</g></svg>`;
}

export function renderQrTerminal(text, { margin = 4, ansi = Boolean(process.stdout?.isTTY) } = {}) {
  const mat = buildQrMatrix(text);
  const size = mat.length;
  const total = size + margin * 2;
  const getCell = (r, c) => {
    const rr = r - margin;
    const cc = c - margin;
    if (rr < 0 || cc < 0 || rr >= size || cc >= size) return 0;
    return mat[rr][cc] === 1 ? 1 : 0;
  };
  const lines = [];
  if (ansi && (!process.stdout.columns || process.stdout.columns > 2 * total + 2)) {
    // Two ASCII spaces with crisp black/white ANSI backgrounds preserve 1:1 module aspect ratio across CJK Windows fonts
    const WHITE = "\x1b[107m  \x1b[0m";
    const BLACK = "\x1b[40m  \x1b[0m";
    for (let r = 0; r < total; r += 1) {
      let line = "  ";
      for (let c = 0; c < total; c += 1) {
        line += getCell(r, c) ? BLACK : WHITE;
      }
      lines.push(line);
    }
    return lines.join("\n");
  }
  for (let r = 0; r < total; r += 2) {
    let line = "";
    for (let c = 0; c < total; c += 1) {
      const top = getCell(r, c);
      const bot = r + 1 < total ? getCell(r + 1, c) : 0;
      if (!top && !bot) line += "█";
      else if (!top && bot) line += "▀";
      else if (top && !bot) line += "▄";
      else line += " ";
    }
    lines.push(line);
  }
  return lines.join("\n");
}
