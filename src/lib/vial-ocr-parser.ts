import type { MedicationId } from './types.js';

export interface ParsedVialLabel {
  medication?: MedicationId;
  blend?: string;
  concentrationValue?: number;
  concentrationFormat?: 'mg/mL' | 'mg/0.5mL';
  totalVolumeMl?: number;
  pharmacy?: string;
  lotNumber?: string;
  expiryDate?: string; // YYYY-MM-DD
  rawText: string;
}

export interface CapturedVialPhoto {
  id: string;
  dataUrl: string;
  rotation: number; // 0 | 90 | 180 | 270
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

/**
 * Renders a single photo with its chosen rotation (0/90/180/270) onto a canvas
 * scaled to a target height, optionally inverting colors for white-on-black text.
 */
async function renderRotatedCanvas(
  dataUrl: string,
  rotation: number,
  maxDim = 1200,
  invertContrast = false
): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl);
  const rad = ((rotation % 360) * Math.PI) / 180;
  const swapped = rotation % 180 !== 0;
  const srcW = swapped ? img.height : img.width;
  const srcH = swapped ? img.width : img.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f1016';
  ctx.fillRect(0, 0, outW, outH);
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  if (invertContrast) {
    ctx.filter = 'grayscale(1) invert(1) contrast(1.4)';
  }
  ctx.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale);
  ctx.restore();
  return canvas;
}

/**
 * Combines 1..N rotated vial photos into a single crisp composite label sheet
 * suitable for both Vision OCR and permanent archival under the vial's Supply details.
 */
export async function combineVialPhotos(photos: CapturedVialPhoto[]): Promise<string> {
  if (photos.length === 0) return '';

  const targetH = 680;
  const pad = 16;
  const headerH = 26;
  const rendered: HTMLCanvasElement[] = [];

  for (const p of photos) {
    const c = await renderRotatedCanvas(p.dataUrl, p.rotation, 1000, false);
    const scale = targetH / c.height;
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(120, Math.round(c.width * scale));
    scaled.height = targetH;
    const sctx = scaled.getContext('2d')!;
    sctx.drawImage(c, 0, 0, scaled.width, scaled.height);
    rendered.push(scaled);
  }

  // Up to 3 photos in one horizontal panoramic strip; 4+ wraps into 2 rows
  const cols = rendered.length <= 3 ? rendered.length : Math.ceil(rendered.length / 2);
  const rows = Math.ceil(rendered.length / cols);

  const rowWidths: number[] = [];
  for (let r = 0; r < rows; r++) {
    let w = pad;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (idx < rendered.length) {
        w += rendered[idx].width + pad;
      }
    }
    rowWidths.push(w);
  }

  const totalW = Math.min(2400, Math.max(...rowWidths));
  const rawMaxW = Math.max(...rowWidths);
  const fitScale = rawMaxW > totalW ? totalW / rawMaxW : 1;
  const totalH = Math.round((rows * (targetH + headerH + pad) + pad) * fitScale);

  const out = document.createElement('canvas');
  out.width = Math.round(rawMaxW * fitScale);
  out.height = totalH;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#0e0f15';
  ctx.fillRect(0, 0, out.width, out.height);

  ctx.save();
  ctx.scale(fitScale, fitScale);
  for (let r = 0; r < rows; r++) {
    let x = pad;
    const yTop = pad + r * (targetH + headerH + pad);
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (idx >= rendered.length) continue;
      const panel = rendered[idx];
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 15px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`Angle ${idx + 1}`, x + 4, yTop + 17);
      ctx.drawImage(panel, x, yTop + headerH);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, yTop + headerH, panel.width, panel.height);
      x += panel.width + pad;
    }
  }
  ctx.restore();

  return out.toDataURL('image/jpeg', 0.86);
}

interface TesseractGlobal {
  recognize: (
    image: HTMLCanvasElement | string,
    lang: string
  ) => Promise<{ data: { text: string } }>;
}

let tesseractPromise: Promise<TesseractGlobal> | null = null;

function loadTesseractFromCdn(): Promise<TesseractGlobal> {
  const w = window as unknown as { Tesseract?: TesseractGlobal };
  if (w.Tesseract) return Promise.resolve(w.Tesseract);
  if (tesseractPromise) return tesseractPromise;

  tesseractPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.onload = () => {
      if (w.Tesseract) resolve(w.Tesseract);
      else reject(new Error('OCR engine loaded but did not initialize.'));
    };
    script.onerror = () => {
      tesseractPromise = null;
      reject(new Error('Could not load offline browser OCR engine. Configure AI Vision in Settings or check internet connectivity.'));
    };
    document.head.appendChild(script);
  });

  return tesseractPromise;
}

/**
 * Runs client-side Tesseract OCR across each rotated angle (plus an inverted-contrast pass
 * so white-on-black LOT/BUD pharmacy boxes are read accurately).
 */
export async function runBrowserVialOcr(
  photos: CapturedVialPhoto[],
  onProgress?: (status: string) => void
): Promise<string> {
  onProgress?.('Loading OCR engine...');
  const Tesseract = await loadTesseractFromCdn();
  const chunks: string[] = [];

  for (let i = 0; i < photos.length; i++) {
    onProgress?.(`Reading photo ${i + 1} of ${photos.length}...`);
    const normalCanvas = await renderRotatedCanvas(photos[i].dataUrl, photos[i].rotation, 1200, false);
    const res1 = await Tesseract.recognize(normalCanvas, 'eng');
    if (res1?.data?.text) chunks.push(res1.data.text);

    // Second pass with inverted contrast helps white-on-black LOT / BUD stamps
    const invertedCanvas = await renderRotatedCanvas(photos[i].dataUrl, photos[i].rotation, 1200, true);
    const res2 = await Tesseract.recognize(invertedCanvas, 'eng');
    if (res2?.data?.text) chunks.push(res2.data.text);
  }

  return chunks.join('\n').trim();
}

const KNOWN_PHARMACIES = [
  'Wells Pharmacy Network',
  'Hallandale Pharmacy',
  'Red Rock Pharmacy',
  'Empower Pharmacy',
  'Strive Pharmacy',
  'Olympia Pharmacy',
  'BPI Labs',
  'Revive Rx',
  'Southend Pharmacy',
  'Boothwyn Pharmacy',
  'University Compounding',
  'LillyDirect',
  'NovoCare',
  'Beaker Pharmacy',
  'PQ Pharmacy',
  'Aequita Pharmacy',
  'Ousia Pharmacy'
];

const KNOWN_ADDITIVES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /niacinamide|vitamin\s*b3|\bb3\b/i, label: 'Niacinamide' },
  { pattern: /cyanocobalamin|methylcobalamin|vitamin\s*b12|\bb12\b/i, label: 'B12' },
  { pattern: /pyridoxine|vitamin\s*b6|\bb6\b/i, label: 'B6' },
  { pattern: /glycine/i, label: 'Glycine' },
  { pattern: /l-?carnitine|levocarnitine/i, label: 'L-Carnitine' },
  { pattern: /nad\+?/i, label: 'NAD+' }
];

function normalizeDateIso(raw: string): string | undefined {
  const cleaned = raw.trim().replace(/[.\-]/g, '/');
  // YYYY/MM/DD
  const isoMatch = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(cleaned);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // MM/DD/YYYY or MM/DD/YY
  const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(cleaned);
  if (usMatch) {
    const [, m, d, yRaw] = usMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const mo = Number(m);
    const dy = Number(d);
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
    }
  }
  // MM/YYYY (default to last day or 28th of month)
  const myMatch = /^(\d{1,2})\/(\d{4})$/.exec(cleaned);
  if (myMatch) {
    const [, m, y] = myMatch;
    const mo = Number(m);
    if (mo >= 1 && mo <= 12) {
      return `${y}-${String(mo).padStart(2, '0')}-28`;
    }
  }
  return undefined;
}

/**
 * Parses combined OCR text from multiple vial label photos into structured Supply fields.
 * Handles curved/wrapped text, dual-ingredient compounded strengths (e.g. 16.6MG/2MG/ML),
 * multi-dose volumes (e.g. 4.5mL), LOT numbers, and BUD dates.
 */
export function parseVialLabelText(rawText: string): ParsedVialLabel {
  const text = rawText.replace(/\r/g, '\n');
  const result: ParsedVialLabel = { rawText: text };

  // 1. Medication (supports partial curved-label wraps like TIRZEPATID / PATIDE)
  if (/tirzepatid|zepbound|mounjaro|tirz\b/i.test(text)) {
    result.medication = 'Tirzepatide';
  } else if (/semaglutid|wegovy|ozempic|sema\b/i.test(text)) {
    result.medication = 'Semaglutide';
  } else if (/retatrutid|ly3437943|reta\b/i.test(text)) {
    result.medication = 'Retatrutide';
  } else if (/liraglutid|saxenda|victoza/i.test(text)) {
    result.medication = 'Liraglutide';
  }

  // 2. Blend / Additive
  const foundAdditives = KNOWN_ADDITIVES.filter((a) => a.pattern.test(text)).map((a) => a.label);
  if (foundAdditives.length > 0) {
    const base = result.medication || 'GLP-1';
    result.blend = `${base} + ${foundAdditives.join(' + ')}`;
  }

  // 3. Concentration
  // Dual-ingredient compounded format: e.g. "16.6MG/2MG/ML" or "16.6 mg / 2 mg / mL" -> primary GLP-1 is 16.6 mg/mL
  const dualHalfMl = /(\d+(?:\.\d+)?)\s*mg\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|mcg)\s*\/\s*0\.5\s*ml/i.exec(text);
  const dualMl = /(\d+(?:\.\d+)?)\s*mg\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|mcg)\s*\/\s*ml/i.exec(text);
  const singleHalfMl = /(\d+(?:\.\d+)?)\s*mg\s*\/\s*0\.5\s*ml/i.exec(text);
  const singleMl = /(\d+(?:\.\d+)?)\s*mg\s*\/\s*(?:1\s*)?ml/i.exec(text);

  if (dualHalfMl) {
    result.concentrationValue = Number(dualHalfMl[1]);
    result.concentrationFormat = 'mg/0.5mL';
  } else if (dualMl) {
    result.concentrationValue = Number(dualMl[1]);
    result.concentrationFormat = 'mg/mL';
  } else if (singleHalfMl) {
    result.concentrationValue = Number(singleHalfMl[1]);
    result.concentrationFormat = 'mg/0.5mL';
  } else if (singleMl) {
    result.concentrationValue = Number(singleMl[1]);
    result.concentrationFormat = 'mg/mL';
  }

  // 4. Total Volume (mL) — look for explicit volume like "4.5mL Multiple Dose", "3 mL vial", avoiding "0.5 mL" concentration suffix
  const volMatches = Array.from(text.matchAll(/(?<![/\d])(\d+(?:\.\d+)?)\s*ml\b/gi));
  for (const m of volMatches) {
    const val = Number(m[1]);
    const idx = m.index ?? 0;
    const before = text.slice(Math.max(0, idx - 8), idx);
    if (before.includes('/')) continue; // skip mg/mL or mg/0.5mL
    if (val >= 0.5 && val <= 30) {
      result.totalVolumeMl = val;
      break;
    }
  }

  // 5. LOT Number (e.g. "LOT: 10222026@5", "LOT # 12345A")
  const lotMatch = /\blot(?:\s*(?:no|num|number|#|:))?\s*[:#-]?\s*([A-Z0-9@._-]{4,28})/i.exec(text);
  if (lotMatch) {
    result.lotNumber = lotMatch[1].trim();
  }

  // 6. BUD / Expiration Date (e.g. "BUD: 01/20/2027", "EXP: 12/2026")
  const budMatch =
    /\b(?:bud|beyond\s*use\s*date|exp(?:iration|ires|iry)?)\s*[:#-]?\s*(\d{1,4}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?)/i.exec(
      text
    );
  if (budMatch) {
    const parsed = normalizeDateIso(budMatch[1]);
    if (parsed) result.expiryDate = parsed;
  }

  // 7. Pharmacy Name
  for (const known of KNOWN_PHARMACIES) {
    const firstWord = known.split(' ')[0];
    if (new RegExp(`\\b${firstWord}\\b`, 'i').test(text)) {
      if (known.toLowerCase().includes('pharmacy') && !/pharmacy|network|rx/i.test(text) && firstWord.length < 6) {
        continue;
      }
      result.pharmacy = known;
      break;
    }
  }
  if (!result.pharmacy) {
    const lineMatch = text
      .split('\n')
      .map((l) => l.trim())
      .find((l) => /pharmacy|compounding|rx\b/i.test(l) && l.length >= 5 && l.length <= 50);
    if (lineMatch) {
      result.pharmacy = lineMatch.replace(/[^a-zA-Z0-9 &.'-]/g, '').trim();
    }
  }

  return result;
}
