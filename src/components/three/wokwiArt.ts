/**
 * wokwiArt.ts — Pure Wokwi element art pipeline for the 3D scene.
 *
 * The SVG files under /public/assets/wokwi/ are extracted verbatim from the
 * upstream wokwi-elements repository (MIT © 2020 Uri Shaked):
 *   https://github.com/wokwi/wokwi-elements
 * Their coordinate system is 1 unit = 1 mm, which maps exactly onto the
 * scene scale used by buildCirczyInternals3D (S = 0.1 → 1 mm = 0.1 units).
 *
 * Rasterization model: createWokwiTexture() returns a CanvasTexture whose
 * canvas starts as a neutral fill; the SVG is fetched + decoded async and
 * painted onto the same canvas, then `onReady` fires so the caller can
 * request a re-render. Decoded images are cached, so rebuilds of the scene
 * (casing change, x-ray toggle…) paint synchronously from the cache.
 */

import * as THREE from 'three';

export interface WokwiPinSpec {
  /** Pin name as used in Circzy diagrams (uppercase) */
  name: string;
  /** Normalized position on the art (0..1 within width/height) */
  nx: number;
  ny: number;
}

export interface WokwiPartArtSpec {
  /** file under /assets/wokwi/ (no extension) */
  file: string;
  /** physical size in mm of the FULL art canvas (viewBox width/height) */
  wMm: number;
  hMm: number;
  /** the actual product footprint within the art, if smaller (mm from art
   *  left/top) — e.g. uno viewBox has 4mm of pin legs left of the board */
  body?: { xMm: number; yMm: number; wMm: number; hMm: number };
  /** base height (thickness) of the part body in scene units */
  thickness: number;
  /** raised features above the art surface (knob dome, buzzer cap…) */
  relief?: number;
  /** pins with normalized positions (y measured from top of art) */
  pins: WokwiPinSpec[];
  /** recolor neutral template zones to the diagram color (LEDs, buttons) */
  tintable?: boolean;
  /** screen cutout rectangle for displays (normalized) */
  screen?: { nx: number; ny: number; nw: number; nh: number };
}

/* ------------------------------------------------------------------ */
/* Upstream pin tables (from wokwi-elements *-element.ts pinInfo)     */
/* ------------------------------------------------------------------ */

/** Arduino Uno: pinInfo px-space 263.5 × 200.5 (10px per mm grid) */
const UNO_PX_W = 263.5;
const UNO_PX_H = 200.5;
const unoPins: WokwiPinSpec[] = (
  [
    ['A5.2', 87, 9], ['A4.2', 97, 9], ['AREF', 106, 9], ['GND.1', 115.5, 9],
    ['13', 125, 9], ['12', 134.5, 9], ['11', 144, 9], ['10', 153.5, 9],
    ['9', 163, 9], ['8', 173, 9], ['7', 189, 9], ['6', 198.5, 9],
    ['5', 208, 9], ['4', 217.5, 9], ['3', 227, 9], ['2', 236.5, 9],
    ['1', 246, 9], ['0', 255.5, 9],
    ['IOREF', 131, 191.5], ['RESET', 140.5, 191.5], ['3.3V', 150, 191.5],
    ['5V', 160, 191.5], ['GND.2', 169.5, 191.5], ['GND.3', 179, 191.5],
    ['VIN', 188.5, 191.5],
    ['A0', 208, 191.5], ['A1', 217.5, 191.5], ['A2', 227, 191.5],
    ['A3', 236.5, 191.5], ['A4', 246, 191.5], ['A5', 255.5, 191.5],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / UNO_PX_W, ny: y / UNO_PX_H }));

/** SSD1306 150×116 mm art, pinInfo mm-space */
const oledPins: WokwiPinSpec[] = (
  [
    ['DATA', 36.5, 12.5], ['CLK', 45.5, 12.5], ['DC', 54.5, 12.5],
    ['RST', 64.5, 12.5], ['CS', 74.5, 12.5], ['3V3', 83.5, 12.5],
    ['VIN', 93.5, 12.5], ['GND', 103.5, 12],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 150, ny: y / 116 }));

/** pushbutton: pinInfo px-space 67×45 (art body 12×12 mm) */
const btnPins: WokwiPinSpec[] = (
  [
    ['1.L', 0, 13], ['2.L', 0, 32], ['1.R', 67, 13], ['2.R', 67, 32],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 67, ny: y / 45 }));

/** buzzer: pinInfo px-space 45×100 (art 17×20 mm) */
const buzzPins: WokwiPinSpec[] = (
  [
    ['1', 27, 84], ['2', 37, 84],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 45, ny: y / 100 }));

/** dht22: pinInfo px-space 59×120 (art 15.1×30.9 mm) */
const dhtPins: WokwiPinSpec[] = (
  [
    ['VCC', 15, 114.9], ['SDA', 24.5, 114.9], ['NC', 34.1, 114.9], ['GND', 43.8, 114.9],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 59, ny: y / 120 }));

/** hc-sr04: pinInfo px-space 136×120 (art 45×25 mm) */
const hcsrPins: WokwiPinSpec[] = (
  [
    ['VCC', 71.3, 94.5], ['TRIG', 81.3, 94.5], ['ECHO', 91.3, 94.5], ['GND', 101.3, 94.5],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 136, ny: y / 120 }));

/** membrane keypad 3-col: pinInfo px-space 226×413 */
const keypadPins: WokwiPinSpec[] = (
  [
    ['R1', 76.5, 338], ['R2', 86, 338], ['R3', 95.75, 338], ['R4', 105.25, 338],
    ['C1', 115, 338], ['C2', 124.5, 338], ['C3', 134, 338],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 226, ny: y / 413 }));

/** ds1307: pinInfo px-space 79×79 (art 25.8×22.2 mm) */
const ds1307Pins: WokwiPinSpec[] = (
  [
    ['GND', 9.5, 15], ['5V', 9.5, 25], ['SDA', 9.5, 34.5], ['SCL', 9.5, 44], ['SQW', 9.5, 54],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 79, ny: y / 79 }));

/** mpu6050: pinInfo px-space 81.6×61.2 (art 40.8×30.6 mm) */
const mpuPins: WokwiPinSpec[] = (
  [
    ['INT', 7.28, 5.78], ['AD0', 16.9, 5.78], ['XCL', 26.4, 5.78], ['XDA', 36.0, 5.78],
    ['SDA', 45.6, 5.78], ['SCL', 55.2, 5.78], ['GND', 64.8, 5.78], ['VCC', 74.4, 5.78],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 81.6, ny: y / 61.2 }));

/** potentiometer 20×20 mm art, labels at bottom */
const potPins: WokwiPinSpec[] = (
  [
    ['GND', 6.4, 16.6], ['SIG', 9.4, 16.63], ['VCC', 11.7, 16.59],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 20, ny: y / 20 }));

/** servo: pinInfo px-space 100×100 mapped to left edge */
const servoPins: WokwiPinSpec[] = (
  [
    ['GND', 0, 50], ['V+', 59.5 / 100, 59.5], ['PWM', 0, 69],
  ] as [string, number, number][]
).map(([name, _x, y]) => ({ name, nx: 0.02, ny: y / 100 }));

/** led 5mm: anode/cathode legs (px-space 40×50) */
const ledPins: WokwiPinSpec[] = [
  { name: 'A', nx: 25 / 40, ny: 42 / 50 },
  { name: 'C', nx: 15 / 40, ny: 42 / 50 },
];

/** lcd1602 152×63 mm, i2c backpack pins on the left edge */
const lcdPins: WokwiPinSpec[] = (
  [
    ['GND', 4, 32], ['VCC', 4, 41.5], ['SDA', 4, 51], ['SCL', 4, 60.5],
  ] as [string, number, number][]
).map(([name, x, y]) => ({ name, nx: x / 152, ny: y / 63 }));

/* ------------------------------------------------------------------ */
/* Part registry                                                      */
/* ------------------------------------------------------------------ */

export const WOKWI_PART_ART: Record<string, WokwiPartArtSpec> = {
  'arduino-uno': {
    file: 'arduino-uno',
    wMm: 72.58, // viewBox includes 4mm of pin legs left of the PCB
    hMm: 53.34,
    body: { xMm: 4, yMm: 0, wMm: 68.58, hMm: 53.34 }, // the real PCB outline
    thickness: 0.16,
    relief: 0.24,
    pins: unoPins,
  },
  ssd1306: {
    file: 'ssd1306',
    wMm: 15.0,
    hMm: 11.6,
    thickness: 0.12,
    relief: 0.1,
    pins: oledPins,
    screen: { nx: 11.5 / 150, ny: 27 / 116, nw: 128 / 150, nh: 64 / 116 },
  },
  pushbutton: {
    file: 'pushbutton',
    wMm: 18, // viewBox -3 0 18 12: body 12x12 at x=0, legs stick out ±3
    hMm: 12,
    body: { xMm: 3, yMm: 0, wMm: 12, hMm: 12 },
    thickness: 0.35,
    relief: 0.42,
    pins: btnPins,
    tintable: true,
  },
  buzzer: {
    file: 'buzzer',
    wMm: 17,
    hMm: 20, // 17mm can + 3.5mm solder legs below
    body: { xMm: 0, yMm: 0, wMm: 17, hMm: 16.5 },
    thickness: 0.1,
    relief: 0.55,
    pins: buzzPins,
  },
  dht22: {
    file: 'dht22',
    wMm: 15.1,
    hMm: 25.5,
    thickness: 0.16,
    relief: 0.5,
    pins: dhtPins,
  },
  'hc-sr04': {
    file: 'hc-sr04',
    wMm: 45,
    hMm: 20,
    thickness: 0.12,
    relief: 0.5,
    pins: hcsrPins,
  },
  'membrane-keypad': {
    file: 'membrane-keypad',
    wMm: 56,
    hMm: 68,
    thickness: 0.08,
    relief: 0.2,
    pins: keypadPins,
  },
  ds1307: {
    file: 'ds1307',
    wMm: 25.8,
    hMm: 22.2,
    thickness: 0.12,
    relief: 0.28,
    pins: ds1307Pins,
  },
  mpu6050: {
    file: 'mpu6050',
    wMm: 40.8,
    hMm: 30.6,
    thickness: 0.12,
    relief: 0.24,
    pins: mpuPins,
  },
  potentiometer: {
    file: 'potentiometer',
    wMm: 20,
    hMm: 20,
    thickness: 0.14,
    relief: 0.62,
    pins: potPins,
  },
  servo: {
    file: 'servo',
    wMm: 34,
    hMm: 23.9,
    thickness: 0.2,
    relief: 0.6,
    pins: servoPins,
  },
  led: {
    file: 'led',
    wMm: 5,
    hMm: 5,
    thickness: 0.1,
    relief: 0.5,
    pins: ledPins,
    tintable: true,
  },
  lcd1602: {
    file: 'lcd1602',
    wMm: 72,
    hMm: 24.8,
    thickness: 0.14,
    relief: 0.2,
    pins: lcdPins,
    screen: { nx: 0.08, ny: 0.16, nw: 0.84, nh: 0.68 },
  },
};

/* ------------------------------------------------------------------ */
/* SVG → canvas rasterization (async decode, cached)                  */
/* ------------------------------------------------------------------ */

interface CachedArt {
  img: HTMLImageElement;
  /** recolored variant images keyed by color */
  variants: Map<string, HTMLImageElement>;
}

const artCache = new Map<string, CachedArt>();
const inflight = new Map<string, Promise<CachedArt>>();
/** decoded canvases per (file, w, h, recolor) — used to paint synchronously */
const paintedCache = new Map<string, HTMLCanvasElement>();

function loadSvgImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`wokwi art load failed: ${url}`));
    img.src = url;
  });
}

async function loadArt(spec: WokwiPartArtSpec): Promise<CachedArt> {
  const existing = artCache.get(spec.file);
  if (existing) return existing;
  const pending = inflight.get(spec.file);
  if (pending) return pending;
  const url = `${import.meta.env.BASE_URL}assets/wokwi/${spec.file}.svg`;
  const p = (async () => {
    const img = await loadSvgImage(url);
    const entry: CachedArt = { img, variants: new Map() };
    artCache.set(spec.file, entry);
    inflight.delete(spec.file);
    return entry;
  })();
  inflight.set(spec.file, p);
  return p;
}

/** Fetch raw SVG text (for recoloring) and produce a variant image. */
async function loadRecolored(
  spec: WokwiPartArtSpec,
  color: string,
): Promise<HTMLImageElement> {
  const entry = await loadArt(spec);
  const key = color.toLowerCase();
  const hit = entry.variants.get(key);
  if (hit) return hit;
  const url = `${import.meta.env.BASE_URL}assets/wokwi/${spec.file}.svg`;
  const text = await (await fetch(url)).text();
  const recolored = recolorSvg(text, color, spec.file);
  const blobUrl = URL.createObjectURL(
    new Blob([recolored], { type: 'image/svg+xml' }),
  );
  const img = await loadSvgImage(blobUrl);
  URL.revokeObjectURL(blobUrl);
  entry.variants.set(key, img);
  return img;
}

/**
 * Create a CanvasTexture painted with the pure Wokwi art.
 *
 * Blink-free guarantee: the finished raster for (file, size, recolor) is
 * cached, so any scene rebuild (casing change, power toggle, diagram edit)
 * paints the real art SYNCHRONOUSLY before this function returns. Only the
 * very first creation of a given art goes through the async decode path,
 * and it paints as soon as decoding finishes (then triggers onReady).
 */
export function createWokwiTexture(
  spec: WokwiPartArtSpec,
  opts?: {
    pxPerMm?: number;
    recolor?: string;
    placeholder?: string;
    onReady?: () => void;
  },
): THREE.CanvasTexture {
  const pxPerMm = opts?.pxPerMm ?? 12;
  const w = Math.max(8, Math.round(spec.wMm * pxPerMm));
  const h = Math.max(8, Math.round(spec.hMm * pxPerMm));
  const cacheKey = `${spec.file}|${w}x${h}|${(opts?.recolor ?? '').toLowerCase()}`;

  const paint = (img: HTMLImageElement, w2 = w, h2 = h): HTMLCanvasElement => {
    let canvas = paintedCache.get(cacheKey) ?? null;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = w2;
      canvas.height = h2;
      paintedCache.set(cacheKey, canvas);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0b0f16';
    ctx.fillRect(0, 0, w2, h2);
    ctx.drawImage(img, 0, 0, w2, h2);
    return canvas;
  };

  let canvas: HTMLCanvasElement;
  const cachedImg =
    opts?.recolor
      ? artCache.get(spec.file)?.variants.get(opts.recolor.toLowerCase())
      : artCache.get(spec.file)?.img;

  if (cachedImg) {
    // synchronous path — no placeholder frame, no blink on rebuilds
    canvas = paint(cachedImg);
  } else {
    // first time: neutral placeholder, real art paints in as soon as decoded
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = opts?.placeholder ?? '#1e293b';
    ctx.fillRect(0, 0, w, h);
    const loader = opts?.recolor
      ? loadRecolored(spec, opts.recolor)
      : loadArt(spec).then((e) => e.img);
    void loader
      .then((img) => {
        paint(img);
        opts?.onReady?.();
      })
      .catch(() => {
        /* keep placeholder on failure */
      });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Recolor the neutral template zones of an SVG for LED/button colors.
 * Wokwi itself recolors via CSS custom properties; we rewrite the handful
 * of literal template colors instead (the extracted files bake the default).
 */
function recolorSvg(svg: string, color: string, file: string): string {
  if (file === 'led' || file === 'rgb-led') {
    return svg
      .replace(/fill="rgb\(235,235,235\)"/g, `fill="${color}"`)
      .replace(/fill="red"/g, `fill="${color}"`);
  }
  if (file === 'pushbutton') {
    return svg
      .replace(/stop-color="red"/g, `stop-color="${color}"`)
      .replace(/fill="red"/g, `fill="${color}"`);
  }
  return svg;
}

/* ------------------------------------------------------------------ */
/* Pin matching helpers                                               */
/* ------------------------------------------------------------------ */

const PIN_ALIASES: Record<string, string> = {
  VDD: 'VIN', VCC: 'VIN', '3.3V': '3V3', SCK: 'CLK', SCL: 'CLK',
  'GND.1': 'GND', 'GND.2': 'GND', 'GND.3': 'GND', GND1: 'GND',
  OUT: 'SIG', K: 'C', '2.L': '2.L', VPLUS: 'V+',
};

/** Resolve a Circzy wire pin name against a part's Wokwi pin table. */
export function matchWokwiPin(
  spec: WokwiPartArtSpec,
  pin: string,
): WokwiPinSpec | null {
  const up = pin.toUpperCase();
  const direct = spec.pins.find((p) => p.name === up);
  if (direct) return direct;
  const target = PIN_ALIASES[up];
  if (target) return spec.pins.find((p) => p.name === target) ?? null;
  // numeric pins on pushbuttons/buzzers ("2", "1.l", "1.r"…)
  const num = up.replace(/\./g, '.');
  const fuzzy = spec.pins.find(
    (p) => p.name.replace('.', '').replace('L', '.L').replace('R', '.R') === num.replace('.', '') || p.name === up,
  );
  return fuzzy ?? null;
}

/** Convert normalized art coords to world position on a laid-out part. */
export function pinToWorld(
  center: THREE.Vector3,
  wUnits: number,
  hUnits: number,
  pinSpec: WokwiPinSpec,
  zLift: number,
): THREE.Vector3 {
  return new THREE.Vector3(
    center.x + (pinSpec.nx - 0.5) * wUnits,
    center.y - (pinSpec.ny - 0.5) * hUnits,
    center.z + zLift,
  );
}
