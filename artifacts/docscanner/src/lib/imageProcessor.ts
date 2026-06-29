import { PageEdits, FilterMode } from './db';

export interface Point { x: number; y: number; }

// ─── Utilities ───────────────────────────────────────────────────────────────

function clamp(v: number, lo = 0, hi = 255) { return Math.max(lo, Math.min(hi, v)); }

// Simple LRU image cache — avoids re-decoding base64 on every slider move
const _imgCache = new Map<string, HTMLImageElement>();
export async function loadImage(src: string): Promise<HTMLImageElement> {
  if (_imgCache.has(src)) return _imgCache.get(src)!;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (_imgCache.size >= 6) {
        const oldest = _imgCache.keys().next().value;
        if (oldest !== undefined) _imgCache.delete(oldest);
      }
      _imgCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

// ─── Gaussian Blur ───────────────────────────────────────────────────────────

function gaussianKernel(radius: number): number[] {
  const sigma = radius / 3;
  const size = radius * 2 + 1;
  const k: number[] = [];
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const x = i - radius;
    k[i] = Math.exp(-(x * x) / (2 * sigma * sigma));
    sum += k[i];
  }
  return k.map(v => v / sum);
}

function separableBlur(data: Float32Array, w: number, h: number, radius: number): Float32Array {
  const kernel = gaussianKernel(radius);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const px = clamp(x + k, 0, w - 1);
        sum += data[y * w + px] * kernel[k + radius];
      }
      tmp[y * w + x] = sum;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const py = clamp(y + k, 0, h - 1);
        sum += tmp[py * w + x] * kernel[k + radius];
      }
      out[y * w + x] = sum;
    }
  }
  return out;
}

// ─── Sobel Edge Detection ────────────────────────────────────────────────────

function sobelMagnitude(gray: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx =
        -gray[(y - 1) * w + (x - 1)] + gray[(y - 1) * w + (x + 1)] +
        -2 * gray[y * w + (x - 1)] + 2 * gray[y * w + (x + 1)] +
        -gray[(y + 1) * w + (x - 1)] + gray[(y + 1) * w + (x + 1)];
      const gy =
        -gray[(y - 1) * w + (x - 1)] - 2 * gray[(y - 1) * w + x] - gray[(y - 1) * w + (x + 1)] +
        gray[(y + 1) * w + (x - 1)] + 2 * gray[(y + 1) * w + x] + gray[(y + 1) * w + (x + 1)];
      out[y * w + x] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return out;
}

// ─── Document Corner Detection ────────────────────────────────────────────────

function findCorner(
  sobel: Float32Array, w: number, h: number,
  x1: number, y1: number, x2: number, y2: number,
  type: 'tl' | 'tr' | 'br' | 'bl',
  threshold: number
): Point {
  let bestScore = Infinity;
  const cx = type === 'tl' || type === 'bl' ? x1 + (x2 - x1) * 0.15 : x2 - (x2 - x1) * 0.15;
  const cy = type === 'tl' || type === 'tr' ? y1 + (y2 - y1) * 0.15 : y2 - (y2 - y1) * 0.15;
  let bx = cx, by = cy;
  for (let y = Math.round(y1); y < Math.round(y2); y++) {
    for (let x = Math.round(x1); x < Math.round(x2); x++) {
      if (sobel[y * w + x] > threshold) {
        const score =
          type === 'tl' ? x + y :
          type === 'tr' ? (w - x) + y :
          type === 'br' ? (w - x) + (h - y) :
          x + (h - y);
        if (score < bestScore) { bestScore = score; bx = x; by = y; }
      }
    }
  }
  return { x: bx, y: by };
}

export function detectDocumentCorners(canvas: HTMLCanvasElement): Point[] {
  const scale = Math.min(1, 800 / Math.max(canvas.width, canvas.height));
  const sw = Math.round(canvas.width * scale);
  const sh = Math.round(canvas.height * scale);
  const small = document.createElement('canvas');
  small.width = sw; small.height = sh;
  const sCtx = small.getContext('2d')!;
  sCtx.drawImage(canvas, 0, 0, sw, sh);
  const imgd = sCtx.getImageData(0, 0, sw, sh).data;
  const gray = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) {
    gray[i] = 0.299 * imgd[i * 4] + 0.587 * imgd[i * 4 + 1] + 0.114 * imgd[i * 4 + 2];
  }
  const blurred = separableBlur(gray, sw, sh, 3);
  const sobel = sobelMagnitude(blurred, sw, sh);
  let maxE = 0;
  for (const v of sobel) if (v > maxE) maxE = v;
  const threshold = maxE * 0.12;
  const mg = 0.05;
  const corners = [
    findCorner(sobel, sw, sh, sw * mg, sh * mg, sw * 0.5, sh * 0.5, 'tl', threshold),
    findCorner(sobel, sw, sh, sw * 0.5, sh * mg, sw * (1 - mg), sh * 0.5, 'tr', threshold),
    findCorner(sobel, sw, sh, sw * 0.5, sh * 0.5, sw * (1 - mg), sh * (1 - mg), 'br', threshold),
    findCorner(sobel, sw, sh, sw * mg, sh * 0.5, sw * 0.5, sh * (1 - mg), 'bl', threshold),
  ];
  return corners.map(c => ({ x: c.x / scale, y: c.y / scale }));
}

// ─── Homography (DLT) ────────────────────────────────────────────────────────

function gaussianElimination(A: number[][], b: number[]): number[] {
  const n = A.length;
  for (let i = 0; i < n; i++) { A[i] = [...A[i], b[i]]; }
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    const dv = A[col][col];
    if (Math.abs(dv) < 1e-12) continue;
    for (let j = col; j <= n; j++) A[col][j] /= dv;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const f = A[row][col];
      for (let j = col; j <= n; j++) A[row][j] -= f * A[col][j];
    }
  }
  return A.map(row => row[n]);
}

function computeHomography(src: Point[], dst: Point[]): number[] {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(u); b.push(v);
  }
  const h = gaussianElimination(A, b);
  return [...h, 1]; // 3x3 as flat array row-major, last elem = 1
}

function invertMatrix3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) return m;
  const inv = [
    (e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det,
    (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det,
    (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det,
  ];
  return inv;
}

export function applyPerspectiveTransform(
  srcCanvas: HTMLCanvasElement,
  corners: Point[], // [TL, TR, BR, BL]
  outW?: number,
  outH?: number
): HTMLCanvasElement {
  const w = srcCanvas.width, h = srcCanvas.height;
  const ow = outW ?? w;
  const oh = outH ?? h;
  const dst: Point[] = [
    { x: 0, y: 0 }, { x: ow, y: 0 }, { x: ow, y: oh }, { x: 0, y: oh }
  ];
  const H = computeHomography(corners, dst);
  const Hi = invertMatrix3(H);
  const result = document.createElement('canvas');
  result.width = ow; result.height = oh;
  const dCtx = result.getContext('2d')!;
  const sCtx = srcCanvas.getContext('2d')!;
  const sData = sCtx.getImageData(0, 0, w, h).data;
  const dImg = dCtx.createImageData(ow, oh);
  const dd = dImg.data;
  for (let dy = 0; dy < oh; dy++) {
    for (let dx = 0; dx < ow; dx++) {
      const denom = Hi[6] * dx + Hi[7] * dy + Hi[8];
      const sx = (Hi[0] * dx + Hi[1] * dy + Hi[2]) / denom;
      const sy = (Hi[3] * dx + Hi[4] * dy + Hi[5]) / denom;
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const x1 = x0 + 1, y1 = y0 + 1;
      if (x0 < 0 || x1 >= w || y0 < 0 || y1 >= h) continue;
      const fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
      const di = (dy * ow + dx) * 4;
      for (let c = 0; c < 4; c++) {
        dd[di + c] = Math.round(
          sData[i00 + c] * (1 - fx) * (1 - fy) +
          sData[i10 + c] * fx * (1 - fy) +
          sData[i01 + c] * (1 - fx) * fy +
          sData[i11 + c] * fx * fy
        );
      }
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  return result;
}

// ─── Fast Box Blur via Summed Area Table (O(n) regardless of radius) ─────────

function boxBlurSAT(gray: Float32Array, w: number, h: number, radius: number): Float32Array {
  const sat = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      sat[y * w + x] = gray[y * w + x]
        + (x > 0 ? sat[y * w + x - 1] : 0)
        + (y > 0 ? sat[(y - 1) * w + x] : 0)
        - (x > 0 && y > 0 ? sat[(y - 1) * w + x - 1] : 0);
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - radius), y2 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - radius), x2 = Math.min(w - 1, x + radius);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum = sat[y2 * w + x2]
        - (x1 > 0 ? sat[y2 * w + x1 - 1] : 0)
        - (y1 > 0 ? sat[(y1 - 1) * w + x2] : 0)
        + (x1 > 0 && y1 > 0 ? sat[(y1 - 1) * w + x1 - 1] : 0);
      out[y * w + x] = sum / area;
    }
  }
  return out;
}

// ─── Adaptive Threshold (O(n) via SAT) ───────────────────────────────────────

function adaptiveThreshold(data: Uint8ClampedArray, w: number, h: number, blockSize = 25, C = 10): Uint8ClampedArray {
  const half = Math.floor(blockSize / 2);
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  const mean = boxBlurSAT(gray, w, h, half);
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < w * h; i++) {
    const val = gray[i] > mean[i] - C ? 255 : 0;
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = val;
    out[i * 4 + 3] = 255;
  }
  return out;
}

// ─── Background Normalization ─────────────────────────────────────────────────
// Estimates paper/background color via large-radius box blur, then divides each
// pixel by the estimate so the background becomes white. Dark text/ink stays
// dark; colored stamps & signatures KEEP their hue — no binary threshold.

function backgroundNormalize(
  data: Uint8ClampedArray, w: number, h: number,
  radius: number, satBoost = 1.0
): Uint8ClampedArray {
  // Use luminance channel for bg estimation (single pass = faster)
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  const bg = boxBlurSAT(lum, w, h, radius);

  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < w * h; i++) {
    const bgVal = Math.max(bg[i], 16);
    const scale = 248 / bgVal; // normalize bg → near-white (248 not 255 to avoid blown-out)
    const r = clamp(data[i * 4] * scale);
    const g = clamp(data[i * 4 + 1] * scale);
    const b = clamp(data[i * 4 + 2] * scale);

    if (satBoost > 1.0) {
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      out[i * 4]     = clamp(l + (r - l) * satBoost);
      out[i * 4 + 1] = clamp(l + (g - l) * satBoost);
      out[i * 4 + 2] = clamp(l + (b - l) * satBoost);
    } else {
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b;
    }
    out[i * 4 + 3] = data[i * 4 + 3];
  }
  return out;
}

// ─── Unsharp Mask ─────────────────────────────────────────────────────────────

function applySharpen(data: Uint8ClampedArray, w: number, h: number, amount: number): Uint8ClampedArray {
  if (amount === 0) return data;
  const strength = amount / 100;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  const blurred = separableBlur(gray, w, h, 1);
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < w * h; i++) {
    const edge = gray[i] - blurred[i];
    for (let c = 0; c < 3; c++) {
      out[i * 4 + c] = clamp(data[i * 4 + c] + edge * strength * 2.5);
    }
  }
  return out;
}

// ─── Denoise (Box Filter) ────────────────────────────────────────────────────

function applyDenoise(data: Uint8ClampedArray, w: number, h: number, amount: number): Uint8ClampedArray {
  if (amount === 0) return data;
  const radius = Math.ceil(amount / 40);
  const out = new Uint8ClampedArray(data);
  for (let y = radius; y < h - radius; y++) {
    for (let x = radius; x < w - radius; x++) {
      let r = 0, g = 0, b = 0, count = 0;
      for (let ky = -radius; ky <= radius; ky++) {
        for (let kx = -radius; kx <= radius; kx++) {
          const ki = ((y + ky) * w + (x + kx)) * 4;
          r += data[ki]; g += data[ki + 1]; b += data[ki + 2];
          count++;
        }
      }
      const idx = (y * w + x) * 4;
      out[idx] = Math.round(r / count);
      out[idx + 1] = Math.round(g / count);
      out[idx + 2] = Math.round(b / count);
    }
  }
  return out;
}

// ─── Vignette ────────────────────────────────────────────────────────────────

function applyVignette(data: Uint8ClampedArray, w: number, h: number, amount: number): Uint8ClampedArray {
  if (amount === 0) return data;
  const cx = w / 2, cy = h / 2;
  const maxDist = Math.sqrt(cx * cx + cy * cy);
  const strength = amount / 100;
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxDist;
      const factor = 1 - strength * dist * dist;
      const idx = (y * w + x) * 4;
      out[idx] = clamp(data[idx] * factor);
      out[idx + 1] = clamp(data[idx + 1] * factor);
      out[idx + 2] = clamp(data[idx + 2] * factor);
    }
  }
  return out;
}

// ─── Filter Modes ────────────────────────────────────────────────────────────

function applyFilterMode(data: Uint8ClampedArray, w: number, h: number, mode: FilterMode): Uint8ClampedArray {
  // bg radius: ~1/6 of shorter side, clamped to reasonable range
  const bgRadius = Math.max(20, Math.min(120, Math.floor(Math.min(w, h) / 6)));

  switch (mode) {

    // ── Document: paper → pure white, text stays dark, stamps/sigs keep color ──
    case 'document': {
      // Step 1: background normalize (preserves color info)
      const norm = backgroundNormalize(data, w, h, bgRadius, 1.0);
      // Step 2: convert to grayscale + mild contrast push so text is crisp
      const out = new Uint8ClampedArray(data.length);
      for (let i = 0; i < w * h; i++) {
        const g = 0.299 * norm[i * 4] + 0.587 * norm[i * 4 + 1] + 0.114 * norm[i * 4 + 2];
        // S-curve: darken sub-200 tones, keep near-white as white
        const v = clamp(g < 210 ? g * 0.82 : g);
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
        out[i * 4 + 3] = 255;
      }
      return out;
    }

    // ── ID Card: full colour, background → white, stamps/photos preserved ──────
    case 'id_card': {
      return backgroundNormalize(data, w, h, bgRadius, 1.0);
    }

    // ── Magic Color: Clear-Scanner style — white bg + vivid color pop ──────────
    case 'magic_color': {
      // Background normalize keeps colors; saturation boost makes them pop
      return backgroundNormalize(data, w, h, bgRadius, 1.5);
    }

    // ── B & W: cleanest binary scan — fast adaptive threshold via SAT ─────────
    case 'bw': {
      return adaptiveThreshold(data, w, h, 25, 12);
    }

    // ── Grayscale ──────────────────────────────────────────────────────────────
    case 'grayscale': {
      const out = new Uint8ClampedArray(data);
      for (let i = 0; i < w * h; i++) {
        const g = clamp(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = g;
        out[i * 4 + 3] = data[i * 4 + 3];
      }
      return out;
    }

    // ── Sepia ──────────────────────────────────────────────────────────────────
    case 'sepia': {
      const out = new Uint8ClampedArray(data);
      for (let i = 0; i < w * h; i++) {
        const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
        out[i * 4]     = clamp(r * 0.393 + g * 0.769 + b * 0.189);
        out[i * 4 + 1] = clamp(r * 0.349 + g * 0.686 + b * 0.168);
        out[i * 4 + 2] = clamp(r * 0.272 + g * 0.534 + b * 0.131);
        out[i * 4 + 3] = data[i * 4 + 3];
      }
      return out;
    }

    // ── Photocopy: high-contrast grayscale ─────────────────────────────────────
    case 'photocopy': {
      const out = new Uint8ClampedArray(data);
      for (let i = 0; i < w * h; i++) {
        const g = clamp(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
        const stretched = clamp((g - 90) * 2.8 + 128);
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = stretched;
        out[i * 4 + 3] = 255;
      }
      return out;
    }

    // ── Receipt: tight adaptive threshold for thin thermal print ──────────────
    case 'receipt': {
      return adaptiveThreshold(data, w, h, 15, 6);
    }

    default:
      return data;
  }
}

// ─── Pixel-Level Adjustments ─────────────────────────────────────────────────

function applyPixelAdjustments(data: Uint8ClampedArray, w: number, h: number, edits: PageEdits): Uint8ClampedArray {
  const n = w * h;
  const out = new Uint8ClampedArray(data);

  // Precompute tone curves
  const temp = edits.temperature * 0.8;  // -100..100 -> warm/cool shift
  const tint = edits.tint * 0.5;
  const gamma = edits.gamma ?? 1;
  const exposure = edits.exposure ?? 0;
  const expFactor = Math.pow(2, exposure);
  const shadows = (edits.shadows ?? 0) / 100;
  const highlights = (edits.highlights ?? 0) / 100;

  // Build LUT for gamma + exposure
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let v = (i / 255) * expFactor;
    v = Math.pow(clamp(v, 0, 1), 1 / Math.max(0.01, gamma));
    lut[i] = clamp(Math.round(v * 255));
  }

  for (let i = 0; i < n; i++) {
    let r = out[i * 4], g = out[i * 4 + 1], b = out[i * 4 + 2];

    // Temperature (warm = +R +G -B, cool = -R +B)
    r = clamp(r + temp * 1.2);
    b = clamp(b - temp * 0.8);

    // Tint (magenta/green)
    g = clamp(g - tint);
    r = clamp(r + tint * 0.5);
    b = clamp(b + tint * 0.5);

    // Shadows / Highlights tone curve
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const shadowFactor = shadows * Math.max(0, 1 - luminance * 2);
    const highlightFactor = highlights * Math.max(0, luminance * 2 - 1);
    const adjust = (shadowFactor + highlightFactor) * 60;
    r = clamp(r + adjust);
    g = clamp(g + adjust);
    b = clamp(b + adjust);

    // Gamma + Exposure via LUT
    r = lut[r]; g = lut[g]; b = lut[b];

    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
  }
  return out;
}

// ─── Build CSS Filter String ──────────────────────────────────────────────────

export function buildCssFilter(edits: PageEdits): string {
  const parts: string[] = [];
  const brightness = edits.brightness ?? 100;
  const contrast = edits.contrast ?? 100;
  const saturation = edits.saturation ?? 100;
  const blur = edits.blur ?? 0;
  if (brightness !== 100) parts.push(`brightness(${brightness}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast}%)`);
  if (saturation !== 100) parts.push(`saturate(${saturation}%)`);
  if (blur > 0) parts.push(`blur(${(blur * 0.08).toFixed(1)}px)`);
  // grayscale/sepia handled in pixel pass to allow stacking with threshold
  return parts.join(' ') || 'none';
}

// ─── Main Edit Pipeline ────────────────────────────────────────────────────────

export async function applyEdits(
  canvas: HTMLCanvasElement,
  originalImageData: string,
  edits: PageEdits
): Promise<void> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const img = await loadImage(originalImageData);

  // Handle rotation (swap dims for 90/270)
  const rot = ((edits.rotation ?? 0) % 360 + 360) % 360;
  const needsSwap = rot === 90 || rot === 270;
  canvas.width = needsSwap ? img.height : img.width;
  canvas.height = needsSwap ? img.width : img.height;

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1);

  // Apply CSS filter before drawing
  ctx.filter = buildCssFilter(edits);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.filter = 'none';
  ctx.restore();

  // Crop first if specified
  if (edits.cropRect) {
    const { x, y, width, height } = edits.cropRect;
    const croppedData = ctx.getImageData(
      Math.round(x), Math.round(y),
      Math.round(width), Math.round(height)
    );
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    ctx.putImageData(croppedData, 0, 0);
  }

  // Pixel-level adjustments
  const hasPixelWork =
    (edits.temperature ?? 0) !== 0 ||
    (edits.tint ?? 0) !== 0 ||
    (edits.gamma ?? 1) !== 1 ||
    (edits.exposure ?? 0) !== 0 ||
    (edits.shadows ?? 0) !== 0 ||
    (edits.highlights ?? 0) !== 0 ||
    (edits.denoise ?? 0) > 0 ||
    (edits.sharpen ?? 0) > 0 ||
    (edits.vignette ?? 0) > 0 ||
    (edits.filterMode && edits.filterMode !== 'original' && edits.filterMode !== 'photo');

  if (!hasPixelWork) return;

  const cw = canvas.width, ch = canvas.height;
  let pixelData = ctx.getImageData(0, 0, cw, ch).data as Uint8ClampedArray;

  // Denoise before other effects
  if ((edits.denoise ?? 0) > 0) {
    pixelData = applyDenoise(pixelData, cw, ch, edits.denoise!);
  }

  // Pixel adjustments (temperature, tint, gamma, exposure, shadows, highlights)
  pixelData = applyPixelAdjustments(pixelData, cw, ch, edits);

  // Filter mode
  if (edits.filterMode && edits.filterMode !== 'original' && edits.filterMode !== 'photo') {
    pixelData = applyFilterMode(pixelData, cw, ch, edits.filterMode);
  }

  // Sharpen after filter mode
  if ((edits.sharpen ?? 0) > 0) {
    pixelData = applySharpen(pixelData, cw, ch, edits.sharpen!);
  }

  // Vignette last
  if ((edits.vignette ?? 0) > 0) {
    pixelData = applyVignette(pixelData, cw, ch, edits.vignette!);
  }

  const outData = new ImageData(new Uint8ClampedArray(pixelData), cw, ch);
  ctx.putImageData(outData, 0, 0);
}

// ─── Auto Enhance ────────────────────────────────────────────────────────────

export function autoEnhance(canvas: HTMLCanvasElement): Partial<PageEdits> {
  const ctx = canvas.getContext('2d')!;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const n = canvas.width * canvas.height;
  let rMin = 255, gMin = 255, bMin = 255;
  let rMax = 0, gMax = 0, bMax = 0;
  let rSum = 0, gSum = 0, bSum = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    if (r < rMin) rMin = r; if (r > rMax) rMax = r;
    if (g < gMin) gMin = g; if (g > gMax) gMax = g;
    if (b < bMin) bMin = b; if (b > bMax) bMax = b;
    rSum += r; gSum += g; bSum += b;
  }
  const rAvg = rSum / n, gAvg = gSum / n, bAvg = bSum / n;
  const avgLum = (rAvg + gAvg + bAvg) / 3;
  const brightnessAdj = avgLum < 100 ? Math.round(100 + (100 - avgLum) * 0.8) :
    avgLum > 170 ? Math.round(100 - (avgLum - 170) * 0.5) : 100;
  const rangeR = rMax - rMin, rangeG = gMax - gMin, rangeB = bMax - bMin;
  const avgRange = (rangeR + rangeG + rangeB) / 3;
  const contrastAdj = avgRange < 100 ? Math.round(100 + (100 - avgRange) * 0.6) : 100;
  return {
    brightness: clamp(brightnessAdj, 50, 180),
    contrast: clamp(contrastAdj, 80, 160),
    sharpen: 25,
  };
}

// ─── Thumbnail ────────────────────────────────────────────────────────────────

export async function generateThumbnail(imageDataUrl: string, maxSize = 300): Promise<string> {
  const img = await loadImage(imageDataUrl);
  let w = img.width, h = img.height;
  if (w > h && w > maxSize) { h = Math.round(h * maxSize / w); w = maxSize; }
  else if (h >= w && h > maxSize) { w = Math.round(w * maxSize / h); h = maxSize; }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.75);
}

// ─── Deskew ───────────────────────────────────────────────────────────────────

export async function deskewCanvas(srcCanvas: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  // Detect dominant angle using Hough-like approach, then rotate to correct
  const ctx = srcCanvas.getContext('2d')!;
  const w = srcCanvas.width, h = srcCanvas.height;
  const scale = Math.min(1, 600 / Math.max(w, h));
  const sw = Math.round(w * scale), sh = Math.round(h * scale);
  const small = document.createElement('canvas');
  small.width = sw; small.height = sh;
  small.getContext('2d')!.drawImage(srcCanvas, 0, 0, sw, sh);
  const imgd = small.getContext('2d')!.getImageData(0, 0, sw, sh).data;
  const gray = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) {
    gray[i] = 0.299 * imgd[i * 4] + 0.587 * imgd[i * 4 + 1] + 0.114 * imgd[i * 4 + 2];
  }
  const edges = sobelMagnitude(separableBlur(gray, sw, sh, 2), sw, sh);
  // Simple angle voting: look at strong edge orientations
  const angleVotes = new Float32Array(180);
  for (let y = 1; y < sh - 1; y++) {
    for (let x = 1; x < sw - 1; x++) {
      if (edges[y * sw + x] > 30) {
        const gx = -gray[(y - 1) * sw + (x - 1)] + gray[(y - 1) * sw + (x + 1)]
          - 2 * gray[y * sw + (x - 1)] + 2 * gray[y * sw + (x + 1)]
          - gray[(y + 1) * sw + (x - 1)] + gray[(y + 1) * sw + (x + 1)];
        const gy = -gray[(y - 1) * sw + (x - 1)] - 2 * gray[(y - 1) * sw + x] - gray[(y - 1) * sw + (x + 1)]
          + gray[(y + 1) * sw + (x - 1)] + 2 * gray[(y + 1) * sw + x] + gray[(y + 1) * sw + (x + 1)];
        let angle = Math.atan2(gy, gx) * 180 / Math.PI;
        while (angle < 0) angle += 180;
        while (angle >= 180) angle -= 180;
        angleVotes[Math.round(angle) % 180]++;
      }
    }
  }
  let maxVotes = 0, dominantAngle = 0;
  for (let a = 0; a < 180; a++) {
    if (angleVotes[a] > maxVotes) { maxVotes = angleVotes[a]; dominantAngle = a; }
  }
  // Convert to skew angle (deviation from 0 or 90)
  let skew = dominantAngle;
  if (skew > 90) skew -= 180;
  if (Math.abs(skew) < 0.5 || Math.abs(skew) > 45) return srcCanvas;
  // Rotate to correct skew
  const result = document.createElement('canvas');
  result.width = w; result.height = h;
  const rCtx = result.getContext('2d')!;
  rCtx.translate(w / 2, h / 2);
  rCtx.rotate(-skew * Math.PI / 180);
  rCtx.drawImage(srcCanvas, -w / 2, -h / 2);
  return result;
}

// ─── Background Cleanup ──────────────────────────────────────────────────────

export function cleanBackground(data: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  // Sample the 4 corners to estimate background color
  const corners = [
    [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]
  ];
  let rBg = 0, gBg = 0, bBg = 0;
  for (const [cx, cy] of corners) {
    const i = (cy * w + cx) * 4;
    rBg += data[i]; gBg += data[i + 1]; bBg += data[i + 2];
  }
  rBg /= 4; gBg /= 4; bBg /= 4;
  const out = new Uint8ClampedArray(data);
  const threshold = 40;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const dist = Math.abs(r - rBg) + Math.abs(g - gBg) + Math.abs(b - bBg);
    if (dist < threshold) {
      out[i * 4] = 255; out[i * 4 + 1] = 255; out[i * 4 + 2] = 255;
    }
  }
  return out;
}

// ─── TIFF Export ─────────────────────────────────────────────────────────────

export function encodeTiff(canvas: HTMLCanvasElement): ArrayBuffer {
  const ctx = canvas.getContext('2d')!;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = canvas.width, h = canvas.height;
  // Convert to RGB (drop alpha)
  const rgbData = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    rgbData[i * 3] = data[i * 4];
    rgbData[i * 3 + 1] = data[i * 4 + 1];
    rgbData[i * 3 + 2] = data[i * 4 + 2];
  }
  const ifdEntries = 12;
  const ifdOffset = 8;
  const ifdSize = 2 + ifdEntries * 12 + 4;
  const dataOffset = ifdOffset + ifdSize;
  const totalSize = dataOffset + rgbData.length;
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const setU16 = (o: number, v: number) => view.setUint16(o, v, true);
  const setU32 = (o: number, v: number) => view.setUint32(o, v, true);
  // Header
  setU16(0, 0x4949); // Little-endian
  setU16(2, 42);     // TIFF magic
  setU32(4, ifdOffset);
  // IFD count
  let o = ifdOffset;
  setU16(o, ifdEntries); o += 2;
  const entry = (tag: number, type: number, count: number, val: number) => {
    setU16(o, tag); setU16(o + 2, type); setU32(o + 4, count); setU32(o + 8, val);
    o += 12;
  };
  entry(256, 4, 1, w);              // ImageWidth
  entry(257, 4, 1, h);              // ImageLength
  entry(258, 3, 1, 8);              // BitsPerSample = 8
  entry(259, 3, 1, 1);              // Compression = None
  entry(262, 3, 1, 2);              // PhotometricInterpretation = RGB
  entry(273, 4, 1, dataOffset);     // StripOffsets
  entry(277, 3, 1, 3);              // SamplesPerPixel = 3
  entry(278, 4, 1, h);              // RowsPerStrip
  entry(279, 4, 1, rgbData.length); // StripByteCounts
  entry(282, 5, 1, ifdOffset + ifdSize - 16); // XResolution (placeholder)
  entry(283, 5, 1, ifdOffset + ifdSize - 8);  // YResolution
  entry(296, 3, 1, 2);              // ResolutionUnit = inch
  setU32(o, 0); // Next IFD offset = 0 (no more IFDs)
  // Write XRes/YRes as rationals (72/1)
  const ratOffset = ifdOffset + ifdSize - 16;
  setU32(ratOffset, 72); setU32(ratOffset + 4, 1);
  setU32(ratOffset + 8, 72); setU32(ratOffset + 12, 1);
  // Write RGB data
  const uint8 = new Uint8Array(buf);
  uint8.set(rgbData, dataOffset);
  return buf;
}
