// Pure-JS QR code decoder fallback (used when BarcodeDetector is unavailable)
(() => {
  'use strict';

  // GF(256) with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }
  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
  const gfDiv = (a, b) => (a === 0 ? 0 : EXP[(LOG[a] - LOG[b] + 255) % 255]);

  // Reed-Solomon error correction (Berlekamp-Massey + Chien + Forney)
  const rsCorrect = (data, nsym) => {
    const n = data.length;
    const syn = new Uint8Array(nsym);
    let hasErr = false;
    for (let i = 0; i < nsym; i++) {
      let s = 0;
      const root = EXP[i];
      for (let j = 0; j < n; j++) s = gfMul(s, root) ^ data[j];
      syn[i] = s;
      if (s !== 0) hasErr = true;
    }
    if (!hasErr) return data;

    // Berlekamp-Massey
    let C = [1];
    let B = [1];
    let L = 0;
    let m = 1;
    let b = 1;
    for (let nIdx = 0; nIdx < nsym; nIdx++) {
      let d = syn[nIdx];
      for (let i = 1; i <= L; i++) d ^= gfMul(C[i], syn[nIdx - i]);
      if (d === 0) {
        m++;
      } else {
        const T = C.slice();
        const coef = gfDiv(d, b);
        while (C.length < B.length + m) C.push(0);
        for (let i = 0; i < B.length; i++) C[i + m] ^= gfMul(coef, B[i]);
        if (2 * L <= nIdx) {
          L = nIdx + 1 - L;
          B = T;
          b = d;
          m = 1;
        } else {
          m++;
        }
      }
    }
    if (L * 2 > nsym) return null;

    // Chien search for error positions
    const errPos = [];
    for (let i = 0; i < n; i++) {
      const xInv = EXP[(255 - i) % 255];
      let val = 0;
      for (let j = 0; j < C.length; j++) val = gfMul(val, xInv) ^ C[C.length - 1 - j];
      // Evaluate C(xInv) directly
      let evalC = 0;
      for (let j = C.length - 1; j >= 0; j--) evalC = gfMul(evalC, xInv) ^ C[j];
      if (evalC === 0) errPos.push(n - 1 - i);
    }
    if (errPos.length !== L) return null;

    // Error evaluator Omega = (S * C) mod x^nsym
    const omega = new Uint8Array(nsym);
    for (let i = 0; i < nsym; i++) {
      let sum = 0;
      for (let j = 0; j < C.length && j <= i; j++) sum ^= gfMul(C[j], syn[i - j]);
      omega[i] = sum;
    }

    const out = new Uint8Array(data);
    for (const pos of errPos) {
      const xInv = EXP[(255 - (n - 1 - pos)) % 255];
      let num = 0;
      for (let j = nsym - 1; j >= 0; j--) num = gfMul(num, xInv) ^ omega[j];
      let den = 0;
      for (let j = 1; j < C.length; j += 2) {
        den ^= gfMul(C[j], EXP[(LOG[xInv] * (j - 1)) % 255]);
      }
      if (den === 0) return null;
      out[pos] ^= gfDiv(num, den);
    }
    return out;
  };

  // Alignment pattern center coordinates for versions 2..40
  const ALIGN_POS = [
    [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62],
    [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
    [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170],
  ];

  // EC block tables for versions 1..15 (L=1, M=0, Q=3, H=2 in QR format bits)
  // Format: [ecPerBlock, g1Count, g1Data, g2Count, g2Data]
  // ecIndex: 0=L, 1=M, 2=Q, 3=H
  const RS_BLOCKS = {
    1:  [[7,1,19,0,0],[10,1,16,0,0],[13,1,13,0,0],[17,1,9,0,0]],
    2:  [[10,1,34,0,0],[16,1,28,0,0],[22,1,22,0,0],[28,1,16,0,0]],
    3:  [[15,1,55,0,0],[26,1,44,0,0],[18,2,17,0,0],[22,2,13,0,0]],
    4:  [[20,1,80,0,0],[18,2,32,0,0],[26,2,24,0,0],[16,4,9,0,0]],
    5:  [[26,1,108,0,0],[24,2,43,0,0],[18,2,15,2,16],[22,2,11,2,12]],
    6:  [[18,2,68,0,0],[16,4,27,0,0],[24,4,19,0,0],[28,4,15,0,0]],
    7:  [[20,2,78,0,0],[18,4,31,0,0],[18,2,14,4,15],[26,4,13,1,14]],
    8:  [[24,2,97,0,0],[22,2,38,2,39],[22,4,18,2,19],[26,4,14,2,15]],
    9:  [[30,2,116,0,0],[22,3,36,2,37],[20,4,16,4,17],[24,4,12,4,13]],
    10: [[18,2,68,2,69],[26,4,43,1,44],[24,6,19,2,20],[28,6,15,2,16]],
    11: [[20,4,81,0,0],[30,1,50,4,51],[28,4,22,4,23],[24,3,12,8,13]],
    12: [[24,2,92,2,93],[22,6,36,2,37],[26,4,20,6,21],[28,7,14,4,15]],
    13: [[26,4,107,0,0],[22,8,37,1,38],[24,8,20,4,21],[22,12,11,4,12]],
    14: [[30,3,115,1,116],[24,4,40,5,41],[20,11,16,5,17],[24,11,12,5,13]],
    15: [[22,5,87,1,88],[24,5,41,5,42],[30,5,24,7,25],[24,11,12,7,13]],
  };

  // Format info lookup (BCH(15,5) masked with 0x5412)
  const FORMAT_LUT = [
    [0x5412, 0, 0], [0x5125, 0, 1], [0x5e7c, 0, 2], [0x5b4b, 0, 3],
    [0x45f9, 0, 4], [0x40ce, 0, 5], [0x4f97, 0, 6], [0x4aa0, 0, 7],
    [0x77c4, 1, 0], [0x72f3, 1, 1], [0x7daa, 1, 2], [0x789d, 1, 3],
    [0x662f, 1, 4], [0x6318, 1, 5], [0x6c41, 1, 6], [0x6976, 1, 7],
    [0x1689, 2, 0], [0x13be, 2, 1], [0x1ce7, 2, 2], [0x19d0, 2, 3],
    [0x0762, 2, 4], [0x0255, 2, 5], [0x0d0c, 2, 6], [0x083b, 2, 7],
    [0x355f, 3, 0], [0x3068, 3, 1], [0x3f31, 3, 2], [0x3a06, 3, 3],
    [0x24b4, 3, 4], [0x2183, 3, 5], [0x2eda, 3, 6], [0x2bed, 3, 7],
  ];
  // Map QR EC bits (00=M, 01=L, 10=H, 11=Q) -> our RS_BLOCKS index (0=L, 1=M, 2=Q, 3=H)
  const EC_MAP = [1, 0, 3, 2];

  const popcnt = (x) => {
    let c = 0;
    while (x) { c += x & 1; x >>>= 1; }
    return c;
  };

  const decodeFormat = (bits) => {
    let best = null;
    let bestDist = 4;
    for (const [val, ec, mask] of FORMAT_LUT) {
      const d = popcnt(bits ^ val);
      if (d < bestDist) { bestDist = d; best = { ec: EC_MAP[ec], mask }; }
    }
    return best;
  };

  const MASK_FN = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  const buildFuncMask = (version, dim) => {
    const f = new Uint8Array(dim * dim);
    const mark = (r0, c0, h, w) => {
      for (let r = Math.max(0, r0); r < Math.min(dim, r0 + h); r++) {
        for (let c = Math.max(0, c0); c < Math.min(dim, c0 + w); c++) f[r * dim + c] = 1;
      }
    };
    mark(0, 0, 9, 9);
    mark(0, dim - 8, 9, 8);
    mark(dim - 8, 0, 8, 9);
    for (let i = 8; i < dim - 8; i++) { f[6 * dim + i] = 1; f[i * dim + 6] = 1; }
    const ap = ALIGN_POS[version] || [];
    for (const r of ap) {
      for (const c of ap) {
        if ((r < 9 && c < 9) || (r < 9 && c > dim - 9) || (r > dim - 9 && c < 9)) continue;
        mark(r - 2, c - 2, 5, 5);
      }
    }
    if (version >= 7) {
      mark(0, dim - 11, 6, 3);
      mark(dim - 11, 0, 3, 6);
    }
    return f;
  };

  const ALPHANUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

  const decodeDataBytes = (bytes, version) => {
    let bitPos = 0;
    const totalBits = bytes.length * 8;
    const readBits = (n) => {
      if (bitPos + n > totalBits) return null;
      let v = 0;
      for (let i = 0; i < n; i++) {
        v = (v << 1) | ((bytes[bitPos >> 3] >> (7 - (bitPos & 7))) & 1);
        bitPos++;
      }
      return v;
    };

    const chunks = [];
    const lenBits = (mode) => {
      if (mode === 1) return version <= 9 ? 10 : version <= 26 ? 12 : 14;
      if (mode === 2) return version <= 9 ? 9 : version <= 26 ? 11 : 13;
      if (mode === 4) return version <= 9 ? 8 : 16;
      return 8;
    };

    while (bitPos + 4 <= totalBits) {
      const mode = readBits(4);
      if (mode === 0 || mode === null) break;
      if (mode === 7) { // ECI
        const b1 = readBits(8);
        if (b1 === null) break;
        if ((b1 & 0x80) !== 0) {
          if ((b1 & 0xc0) === 0x80) readBits(8);
          else if ((b1 & 0xe0) === 0xc0) readBits(16);
        }
        continue;
      }
      const count = readBits(lenBits(mode));
      if (count === null) break;

      if (mode === 1) { // Numeric
        for (let i = 0; i < count; i += 3) {
          const rem = Math.min(3, count - i);
          const v = readBits(rem === 3 ? 10 : rem === 2 ? 7 : 4);
          if (v === null) return null;
          chunks.push(String(v).padStart(rem, '0'));
        }
      } else if (mode === 2) { // Alphanumeric
        for (let i = 0; i < count; i += 2) {
          if (i + 1 < count) {
            const v = readBits(11);
            if (v === null) return null;
            chunks.push(ALPHANUM[Math.floor(v / 45)] + ALPHANUM[v % 45]);
          } else {
            const v = readBits(6);
            if (v === null) return null;
            chunks.push(ALPHANUM[v]);
          }
        }
      } else if (mode === 4) { // Byte
        const arr = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
          const v = readBits(8);
          if (v === null) return null;
          arr[i] = v;
        }
        chunks.push(new TextDecoder().decode(arr));
      } else {
        return null;
      }
    }
    return chunks.length ? chunks.join('') : null;
  };

  // Decode a dim x dim binary matrix (1 = dark, 0 = light)
  const decodeMatrix = (mat, dim) => {
    const version = Math.round((dim - 17) / 4);
    if (version < 1 || version > 15 || 4 * version + 17 !== dim) return null;

    // Read format bits (top-left)
    let f1 = 0;
    for (let c = 0; c <= 5; c++) f1 = (f1 << 1) | mat[8 * dim + c];
    f1 = (f1 << 1) | mat[8 * dim + 7];
    f1 = (f1 << 1) | mat[8 * dim + 8];
    f1 = (f1 << 1) | mat[7 * dim + 8];
    for (let r = 5; r >= 0; r--) f1 = (f1 << 1) | mat[r * dim + 8];

    let f2 = 0;
    for (let r = dim - 1; r >= dim - 7; r--) f2 = (f2 << 1) | mat[r * dim + 8];
    for (let c = dim - 8; c < dim; c++) f2 = (f2 << 1) | mat[8 * dim + c];

    const fmt = decodeFormat(f1) || decodeFormat(f2);
    if (!fmt) return null;

    const func = buildFuncMask(version, dim);
    const maskFn = MASK_FN[fmt.mask];

    // Read codewords in zig-zag order
    const codewords = [];
    let curByte = 0;
    let curBits = 0;
    let dirUp = true;
    for (let right = dim - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < dim; i++) {
        const r = dirUp ? dim - 1 - i : i;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (func[r * dim + c]) continue;
          const bit = mat[r * dim + c] ^ (maskFn(r, c) ? 1 : 0);
          curByte = (curByte << 1) | bit;
          if (++curBits === 8) {
            codewords.push(curByte);
            curByte = 0;
            curBits = 0;
          }
        }
      }
      dirUp = !dirUp;
    }

    const [ecPerBlock, g1Count, g1Data, g2Count, g2Data] = RS_BLOCKS[version][fmt.ec];
    const totalBlocks = g1Count + g2Count;
    const blocks = [];
    for (let b = 0; b < totalBlocks; b++) {
      const dLen = b < g1Count ? g1Data : g2Data;
      blocks.push({ dataLen: dLen, cw: new Uint8Array(dLen + ecPerBlock) });
    }

    let idx = 0;
    const maxData = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxData; i++) {
      for (let b = 0; b < totalBlocks; b++) {
        if (i < blocks[b].dataLen && idx < codewords.length) blocks[b].cw[i] = codewords[idx++];
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < totalBlocks; b++) {
        if (idx < codewords.length) blocks[b].cw[blocks[b].dataLen + i] = codewords[idx++];
      }
    }

    const dataOut = [];
    for (const blk of blocks) {
      const fixed = rsCorrect(blk.cw, ecPerBlock);
      if (!fixed) return null;
      for (let i = 0; i < blk.dataLen; i++) dataOut.push(fixed[i]);
    }
    return decodeDataBytes(new Uint8Array(dataOut), version);
  };

  // Binarize ImageData using adaptive local threshold
  const binarize = (imgData, invert = false) => {
    const { width: w, height: h, data } = imgData;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const j = i * 4;
      const lum = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
      gray[i] = invert ? 255 - lum : lum;
    }

    // Integral image for fast local mean
    const integ = new Int32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      for (let x = 0; x < w; x++) {
        rowSum += gray[y * w + x];
        integ[(y + 1) * (w + 1) + (x + 1)] = integ[y * (w + 1) + (x + 1)] + rowSum;
      }
    }

    const radius = Math.max(8, Math.floor(Math.min(w, h) / 16));
    const bin = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y1 = Math.max(0, y - radius);
      const y2 = Math.min(h - 1, y + radius);
      for (let x = 0; x < w; x++) {
        const x1 = Math.max(0, x - radius);
        const x2 = Math.min(w - 1, x + radius);
        const count = (x2 - x1 + 1) * (y2 - y1 + 1);
        const sum = integ[(y2 + 1) * (w + 1) + (x2 + 1)]
          - integ[y1 * (w + 1) + (x2 + 1)]
          - integ[(y2 + 1) * (w + 1) + x1]
          + integ[y1 * (w + 1) + x1];
        bin[y * w + x] = gray[y * w + x] * count < sum * 0.88 ? 1 : 0;
      }
    }
    return bin;
  };

  // Locate finder patterns (1:1:3:1:1 ratio)
  const findPatterns = (bin, w, h) => {
    const checkRatio = (c) => {
      const total = c[0] + c[1] + c[2] + c[3] + c[4];
      if (total < 7) return false;
      const mod = total / 7;
      const tol = mod * 0.55;
      return Math.abs(c[0] - mod) < tol
        && Math.abs(c[1] - mod) < tol
        && Math.abs(c[2] - 3 * mod) < 3 * tol
        && Math.abs(c[3] - mod) < tol
        && Math.abs(c[4] - mod) < tol;
    };

    const crossCheckY = (cx, cy, maxC) => {
      const c = [0, 0, 0, 0, 0];
      let y = cy;
      while (y >= 0 && bin[y * w + cx] === 1) { c[2]++; y--; }
      if (y < 0) return NaN;
      while (y >= 0 && bin[y * w + cx] === 0 && c[1] <= maxC) { c[1]++; y--; }
      if (y < 0 || c[1] > maxC) return NaN;
      while (y >= 0 && bin[y * w + cx] === 1 && c[0] <= maxC) { c[0]++; y--; }
      if (c[0] > maxC) return NaN;

      y = cy + 1;
      while (y < h && bin[y * w + cx] === 1) { c[2]++; y++; }
      if (y >= h) return NaN;
      while (y < h && bin[y * w + cx] === 0 && c[3] <= maxC) { c[3]++; y++; }
      if (y >= h || c[3] > maxC) return NaN;
      while (y < h && bin[y * w + cx] === 1 && c[4] <= maxC) { c[4]++; y++; }
      if (c[4] > maxC) return NaN;

      return checkRatio(c) ? y - c[4] - c[3] - c[2] / 2 : NaN;
    };

    const centers = [];
    const step = Math.max(1, Math.floor(h / 120));
    for (let y = 0; y < h; y += step) {
      const c = [0, 0, 0, 0, 0];
      let state = 0;
      for (let x = 0; x < w; x++) {
        const v = bin[y * w + x];
        if (v === 1) {
          if ((state & 1) === 1) state++;
          c[state]++;
        } else {
          if ((state & 1) === 0) {
            if (state === 4) {
              if (checkRatio(c)) {
                const mod = (c[0] + c[1] + c[2] + c[3] + c[4]) / 7;
                const cx = x - c[4] - c[3] - c[2] / 2;
                const cy = crossCheckY(Math.round(cx), y, c[2]);
                if (Number.isFinite(cy)) {
                  const found = centers.find((p) => Math.hypot(p.x - cx, p.y - cy) < mod * 2);
                  if (found) {
                    found.x = (found.x * found.n + cx) / (found.n + 1);
                    found.y = (found.y * found.n + cy) / (found.n + 1);
                    found.mod = (found.mod * found.n + mod) / (found.n + 1);
                    found.n++;
                  } else {
                    centers.push({ x: cx, y: cy, mod, n: 1 });
                  }
                }
              }
              c[0] = c[2]; c[1] = c[3]; c[2] = c[4]; c[3] = 1; c[4] = 0;
              state = 3;
            } else {
              c[++state]++;
            }
          } else {
            c[state]++;
          }
        }
      }
    }
    return centers.sort((a, b) => b.n - a.n);
  };

  const tryDecodeBinary = (bin, w, h) => {
    const pts = findPatterns(bin, w, h);
    if (pts.length < 3) return null;

    // Try top candidates to form (TL, TR, BL)
    const limit = Math.min(pts.length, 6);
    for (let i = 0; i < limit; i++) {
      for (let j = i + 1; j < limit; j++) {
        for (let k = j + 1; k < limit; k++) {
          const tri = [pts[i], pts[j], pts[k]];
          const d01 = Math.hypot(tri[0].x - tri[1].x, tri[0].y - tri[1].y);
          const d12 = Math.hypot(tri[1].x - tri[2].x, tri[1].y - tri[2].y);
          const d02 = Math.hypot(tri[0].x - tri[2].x, tri[0].y - tri[2].y);
          let tl, p1, p2;
          if (d12 >= d01 && d12 >= d02) { tl = tri[0]; p1 = tri[1]; p2 = tri[2]; }
          else if (d02 >= d01 && d02 >= d12) { tl = tri[1]; p1 = tri[0]; p2 = tri[2]; }
          else { tl = tri[2]; p1 = tri[0]; p2 = tri[1]; }

          // Cross product (p1 - tl) x (p2 - tl): if < 0, swap so p1=TR, p2=BL
          const cross = (p1.x - tl.x) * (p2.y - tl.y) - (p1.y - tl.y) * (p2.x - tl.x);
          const tr = cross > 0 ? p1 : p2;
          const bl = cross > 0 ? p2 : p1;

          const mod = (tl.mod + tr.mod + bl.mod) / 3;
          const span = Math.hypot(tr.x - tl.x, tr.y - tl.y);
          const rawDim = Math.round(span / mod) + 7;
          const baseDim = Math.round((rawDim - 17) / 4) * 4 + 17;

          for (const dim of [baseDim, baseDim - 4, baseDim + 4]) {
            if (dim < 21 || dim > 77) continue;
            const spanMods = dim - 7;
            const ux = (tr.x - tl.x) / spanMods;
            const uy = (tr.y - tl.y) / spanMods;
            const vx = (bl.x - tl.x) / spanMods;
            const vy = (bl.y - tl.y) / spanMods;

            const mat = new Uint8Array(dim * dim);
            for (let r = 0; r < dim; r++) {
              for (let c = 0; c < dim; c++) {
                const px = Math.round(tl.x + (c - 3) * ux + (r - 3) * vx);
                const py = Math.round(tl.y + (c - 3) * uy + (r - 3) * vy);
                if (px >= 0 && px < w && py >= 0 && py < h) {
                  mat[r * dim + c] = bin[py * w + px];
                }
              }
            }
            const res = decodeMatrix(mat, dim);
            if (res) return res;
          }
        }
      }
    }
    return null;
  };

  window.UnmaskQR = {
    decodeImageData: (imgData) => {
      const { width: w, height: h } = imgData;
      return tryDecodeBinary(binarize(imgData, false), w, h)
        || tryDecodeBinary(binarize(imgData, true), w, h);
    },
    decodeMatrix,
  };
})();
