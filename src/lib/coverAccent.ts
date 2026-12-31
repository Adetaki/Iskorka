/**
 * Извлекает акцентный цвет из обложки трека.
 * Работает через canvas: если CDN не отдаёт CORS-заголовки, честно
 * возвращает null, и интерфейс остаётся на палитре выбранной темы.
 */

export interface CoverAccent {
  accent: string;
  accent2: string;
  rgb: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue(p, q, h + 1 / 3) * 255),
    Math.round(hue(p, q, h) * 255),
    Math.round(hue(p, q, h - 1 / 3) * 255),
  ];
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось загрузить обложку'));
    img.src = url;
  });
}

export async function extractCoverAccent(url: string): Promise<CoverAccent | null> {
  if (typeof document === 'undefined' || !url.trim()) return null;

  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } catch {
    return null;
  }

  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  let pixels: Uint8ClampedArray;
  try {
    ctx.drawImage(img, 0, 0, size, size);
    pixels = ctx.getImageData(0, 0, size, size).data;
  } catch {
    // canvas «испорчен» кросс-доменной картинкой без CORS
    return null;
  }

  // Взвешенное голосование по оттенкам: насыщенные средние тона важнее
  // чёрных теней и белых бликов.
  const bucketWeight = new Array<number>(12).fill(0);
  const bucketRgb = Array.from({ length: 12 }, () => [0, 0, 0]);

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const a = pixels[i + 3];
    if (a < 128) continue;
    const [h, s, l] = rgbToHsl(r, g, b);
    if (l < 0.08 || l > 0.94 || s < 0.08) continue;
    const weight = s * (1 - Math.abs(l - 0.5)) * 2;
    const bucket = Math.min(11, Math.floor(h * 12));
    bucketWeight[bucket] += weight;
    bucketRgb[bucket][0] += r * weight;
    bucketRgb[bucket][1] += g * weight;
    bucketRgb[bucket][2] += b * weight;
  }

  let best = -1;
  for (let i = 0; i < bucketWeight.length; i++) {
    if (bucketWeight[i] > 0 && (best === -1 || bucketWeight[i] > bucketWeight[best])) best = i;
  }
  if (best === -1) return null;

  const w = bucketWeight[best];
  const [r, g, b] = bucketRgb[best].map((v) => v / w);
  const [h, s] = rgbToHsl(r, g, b);

  // Доводим до пастельного акцента, читаемого на тёмном фоне.
  const accentSat = clamp(s * 0.9 + 0.18, 0.35, 0.8);
  const accentLight = 0.66;
  const accentRgb = hslToRgb(h, accentSat, accentLight);
  const accent2Rgb = hslToRgb(h, clamp(accentSat * 0.8, 0.25, 0.7), 0.82);

  return {
    accent: rgbToHex(...accentRgb),
    accent2: rgbToHex(...accent2Rgb),
    rgb: accentRgb.map((n) => Math.round(n)).join(', '),
  };
}
