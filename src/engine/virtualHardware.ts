import { GLCD_FONT_5X7 } from './glcdFont';
import { normalizeBoardPinName } from './diagramParser';
import type { BoardFamily } from '../types/hardware';

export const PIN_INPUT = 0;
export const PIN_OUTPUT = 1;
export const PIN_INPUT_PULLUP = 2;

export const PIN_LOW = 0;
export const PIN_HIGH = 1;

export const SSD1306_BLACK = 0;
export const SSD1306_WHITE = 1;
export const SSD1306_INVERSE = 2;
export const SSD1306_SWITCHCAPVCC = 2;
export const SSD1306_EXTERNALVCC = 1;

export function decodeCStringBuffer(buf: Uint8Array | Int8Array): string {
  let out = '';
  for (let i = 0; i < buf.length; i++) {
    const code = buf[i] & 0xff;
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

export function formatPrintValue(val: unknown, decimals?: number): string {
  if (val instanceof Uint8Array || val instanceof Int8Array) {
    return decodeCStringBuffer(val);
  }
  if (typeof val === 'number') {
    if (decimals !== undefined && Number.isFinite(decimals)) {
      return val.toFixed(Math.max(0, Math.min(8, Math.trunc(decimals))));
    }
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  return String(val ?? '');
}

export function formatPrintf(fmt: string, args: unknown[]): string {
  let argIdx = 0;
  return String(fmt).replace(/%(-)?(0)?(\d+)?(?:\.(\d+))?(l|ll|h)?([sdulfxXc%])/g, (full, left, zero, widthStr, precStr, _len, spec) => {
    if (spec === '%') return '%';
    const raw = args[argIdx++];
    const width = widthStr ? parseInt(widthStr, 10) : 0;
    const prec = precStr ? parseInt(precStr, 10) : undefined;
    let out = '';
    switch (spec) {
      case 's': {
        out = raw instanceof Uint8Array || raw instanceof Int8Array ? decodeCStringBuffer(raw) : String(raw ?? '');
        if (prec !== undefined) out = out.slice(0, prec);
        break;
      }
      case 'c': {
        out = typeof raw === 'number' ? String.fromCharCode(raw & 0xff) : String(raw ?? '')[0] ?? '';
        break;
      }
      case 'd': {
        out = String(Math.trunc(Number(raw) || 0));
        break;
      }
      case 'u': {
        out = String((Math.trunc(Number(raw) || 0)) >>> 0);
        break;
      }
      case 'x': {
        out = ((Math.trunc(Number(raw) || 0)) >>> 0).toString(16);
        break;
      }
      case 'X': {
        out = ((Math.trunc(Number(raw) || 0)) >>> 0).toString(16).toUpperCase();
        break;
      }
      case 'f': {
        const n = Number(raw) || 0;
        out = n.toFixed(prec ?? 6);
        break;
      }
      default:
        out = String(raw ?? full);
    }
    if (width > out.length) {
      const padChar = !left && zero && spec !== 's' && spec !== 'c' ? '0' : ' ';
      const pad = padChar.repeat(width - out.length);
      if (left) {
        out = out + pad;
      } else if (padChar === '0' && out.startsWith('-')) {
        out = '-' + pad + out.slice(1);
      } else {
        out = pad + out;
      }
    }
    return out;
  });
}

export interface LcdSnapshot {
  cols: number;
  rows: number;
  lines: string[];
  backlight: boolean;
}

export interface HardwareTelemetry {
  pins: Record<string, number>;
  pwm: Record<string, number>;
  buzzerFreq: number;
  buzzerActive: boolean;
  servos: Record<string, number>;
  serialLines: string[];
  oledVersion: number;
  lcdVersion: number;
  tftVersion: number;
  neopixelVersion: number;
  tm1637Version: number;
  max7219Version: number;
  neopixels: Array<[number, number, number]>;
  tm1637Text: string;
  max7219Grid: number[]; // 8 rows of 8-bit bitmasks
}

export class VirtualSSD1306 {
  public readonly width: number;
  public readonly height: number;
  public buffer: Uint8Array;
  public frontBuffer: Uint8Array;
  public inverted = false;

  private cursorX = 0;
  private cursorY = 0;
  private textSize = 1;
  private textColor = SSD1306_WHITE;
  private textBg = SSD1306_WHITE;
  private textWrap = true;
  private onFlush?: () => void;

  constructor(width = 128, height = 64, onFlush?: () => void) {
    this.width = width;
    this.height = height;
    this.buffer = new Uint8Array(width * height);
    this.frontBuffer = new Uint8Array(width * height);
    this.onFlush = onFlush;
  }

  begin(_vcc = SSD1306_SWITCHCAPVCC, _addr = 0x3c): boolean {
    this.clearDisplay();
    return true;
  }

  setContrast(_c: number): void {}
  setRotation(_r: number): void {}

  clearDisplay(): void {
    this.buffer.fill(0);
  }

  display(): void {
    this.frontBuffer.set(this.buffer);
    this.onFlush?.();
  }

  invertDisplay(inv: boolean): void {
    this.inverted = Boolean(inv);
    this.onFlush?.();
  }

  setTextSize(s: number): void {
    this.textSize = Math.max(1, Math.min(8, Math.trunc(s)));
  }

  setTextColor(c: number, bg?: number): void {
    this.textColor = c;
    this.textBg = bg === undefined ? c : bg;
  }

  setCursor(x: number, y: number): void {
    this.cursorX = Math.trunc(x);
    this.cursorY = Math.trunc(y);
  }

  setTextWrap(w: boolean): void {
    this.textWrap = Boolean(w);
  }

  drawPixel(x: number, y: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const idx = iy * this.width + ix;
    if (color === SSD1306_INVERSE) {
      this.buffer[idx] = this.buffer[idx] ? 0 : 1;
    } else if (color === SSD1306_BLACK || color === 0) {
      this.buffer[idx] = 0;
    } else {
      this.buffer[idx] = 1;
    }
  }

  drawFastHLine(x: number, y: number, w: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    for (let i = 0; i < iw; i++) {
      this.drawPixel(ix + i, iy, color);
    }
  }

  drawFastVLine(x: number, y: number, h: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const ih = Math.trunc(h);
    for (let i = 0; i < ih; i++) {
      this.drawPixel(ix, iy + i, color);
    }
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, color = SSD1306_WHITE): void {
    let ix0 = Math.trunc(x0);
    let iy0 = Math.trunc(y0);
    const ix1 = Math.trunc(x1);
    const iy1 = Math.trunc(y1);
    const dx = Math.abs(ix1 - ix0);
    const sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0);
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.drawPixel(ix0, iy0, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  drawRect(x: number, y: number, w: number, h: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    const ih = Math.trunc(h);
    if (iw <= 0 || ih <= 0) return;
    this.drawFastHLine(ix, iy, iw, color);
    this.drawFastHLine(ix, iy + ih - 1, iw, color);
    this.drawFastVLine(ix, iy, ih, color);
    this.drawFastVLine(ix + iw - 1, iy, ih, color);
  }

  fillRect(x: number, y: number, w: number, h: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    const ih = Math.trunc(h);
    for (let i = ix; i < ix + iw; i++) {
      this.drawFastVLine(i, iy, ih, color);
    }
  }

  drawRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color = SSD1306_WHITE,
  ): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    const ih = Math.trunc(h);
    const ir = Math.min(Math.trunc(r), Math.floor(Math.min(iw, ih) / 2));
    this.drawFastHLine(ix + ir, iy, iw - 2 * ir, color);
    this.drawFastHLine(ix + ir, iy + ih - 1, iw - 2 * ir, color);
    this.drawFastVLine(ix, iy + ir, ih - 2 * ir, color);
    this.drawFastVLine(ix + iw - 1, iy + ir, ih - 2 * ir, color);
    this.drawCircleHelper(ix + ir, iy + ir, ir, 1, color);
    this.drawCircleHelper(ix + iw - ir - 1, iy + ir, ir, 2, color);
    this.drawCircleHelper(ix + iw - ir - 1, iy + ih - ir - 1, ir, 4, color);
    this.drawCircleHelper(ix + ir, iy + ih - ir - 1, ir, 8, color);
  }

  fillRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color = SSD1306_WHITE,
  ): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    const ih = Math.trunc(h);
    const ir = Math.min(Math.trunc(r), Math.floor(Math.min(iw, ih) / 2));
    this.fillRect(ix + ir, iy, iw - 2 * ir, ih, color);
    this.fillCircleHelper(ix + iw - ir - 1, iy + ir, ir, 1, ih - 2 * ir - 1, color);
    this.fillCircleHelper(ix + ir, iy + ir, ir, 2, ih - 2 * ir - 1, color);
  }

  private drawCircleHelper(x0: number, y0: number, r: number, corner: number, color: number): void {
    let f = 1 - r;
    let ddFx = 1;
    let ddFy = -2 * r;
    let x = 0;
    let y = r;
    while (x < y) {
      if (f >= 0) {
        y--;
        ddFy += 2;
        f += ddFy;
      }
      x++;
      ddFx += 2;
      f += ddFx;
      if (corner & 0x4) {
        this.drawPixel(x0 + x, y0 + y, color);
        this.drawPixel(x0 + y, y0 + x, color);
      }
      if (corner & 0x2) {
        this.drawPixel(x0 + x, y0 - y, color);
        this.drawPixel(x0 + y, y0 - x, color);
      }
      if (corner & 0x8) {
        this.drawPixel(x0 - y, y0 + x, color);
        this.drawPixel(x0 - x, y0 + y, color);
      }
      if (corner & 0x1) {
        this.drawPixel(x0 - y, y0 - x, color);
        this.drawPixel(x0 - x, y0 - y, color);
      }
    }
  }

  private fillCircleHelper(
    x0: number,
    y0: number,
    r: number,
    corners: number,
    delta: number,
    color: number,
  ): void {
    let f = 1 - r;
    let ddFx = 1;
    let ddFy = -2 * r;
    let x = 0;
    let y = r;
    let px = x;
    let py = y;
    delta++;
    while (x < y) {
      if (f >= 0) {
        y--;
        ddFy += 2;
        f += ddFy;
      }
      x++;
      ddFx += 2;
      f += ddFx;
      if (x < y + 1) {
        if (corners & 1) this.drawFastVLine(x0 + x, y0 - y, 2 * y + delta, color);
        if (corners & 2) this.drawFastVLine(x0 - x, y0 - y, 2 * y + delta, color);
      }
      if (y !== py) {
        if (corners & 1) this.drawFastVLine(x0 + py, y0 - px, 2 * px + delta, color);
        if (corners & 2) this.drawFastVLine(x0 - py, y0 - px, 2 * px + delta, color);
        py = y;
      }
      px = x;
    }
  }

  drawCircle(x0: number, y0: number, r: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x0);
    const iy = Math.trunc(y0);
    const ir = Math.trunc(r);
    let f = 1 - ir;
    let ddFx = 1;
    let ddFy = -2 * ir;
    let x = 0;
    let y = ir;
    this.drawPixel(ix, iy + ir, color);
    this.drawPixel(ix, iy - ir, color);
    this.drawPixel(ix + ir, iy, color);
    this.drawPixel(ix - ir, iy, color);
    while (x < y) {
      if (f >= 0) {
        y--;
        ddFy += 2;
        f += ddFy;
      }
      x++;
      ddFx += 2;
      f += ddFx;
      this.drawPixel(ix + x, iy + y, color);
      this.drawPixel(ix - x, iy + y, color);
      this.drawPixel(ix + x, iy - y, color);
      this.drawPixel(ix - x, iy - y, color);
      this.drawPixel(ix + y, iy + x, color);
      this.drawPixel(ix - y, iy + x, color);
      this.drawPixel(ix + y, iy - x, color);
      this.drawPixel(ix - y, iy - x, color);
    }
  }

  fillCircle(x0: number, y0: number, r: number, color = SSD1306_WHITE): void {
    const ix = Math.trunc(x0);
    const iy = Math.trunc(y0);
    const ir = Math.trunc(r);
    this.drawFastVLine(ix, iy - ir, 2 * ir + 1, color);
    this.fillCircleHelper(ix, iy, ir, 3, 0, color);
  }

  fillTriangle(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color = SSD1306_WHITE,
  ): void {
    let ax = Math.trunc(x0),
      ay = Math.trunc(y0);
    let bx = Math.trunc(x1),
      by = Math.trunc(y1);
    let cx = Math.trunc(x2),
      cy = Math.trunc(y2);
    if (ay > by) {
      [ay, by] = [by, ay];
      [ax, bx] = [bx, ax];
    }
    if (by > cy) {
      [by, cy] = [cy, by];
      [bx, cx] = [cx, bx];
    }
    if (ay > by) {
      [ay, by] = [by, ay];
      [ax, bx] = [bx, ax];
    }
    if (ay === cy) {
      let a = ax,
        b = ax;
      if (bx < a) a = bx;
      else if (bx > b) b = bx;
      if (cx < a) a = cx;
      else if (cx > b) b = cx;
      this.drawFastHLine(a, ay, b - a + 1, color);
      return;
    }
    const dx01 = bx - ax,
      dy01 = by - ay;
    const dx02 = cx - ax,
      dy02 = cy - ay;
    const dx12 = cx - bx,
      dy12 = cy - by;
    let sa = 0,
      sb = 0;
    const last = by === cy ? by : by - 1;
    let y = ay;
    for (; y <= last; y++) {
      let a = ax + Math.trunc(sa / dy01);
      let b = ax + Math.trunc(sb / dy02);
      sa += dx01;
      sb += dx02;
      if (a > b) [a, b] = [b, a];
      this.drawFastHLine(a, y, b - a + 1, color);
    }
    sa = dx12 * (y - by);
    sb = dx02 * (y - ay);
    for (; y <= cy; y++) {
      let a = bx + Math.trunc(sa / dy12);
      let b = ax + Math.trunc(sb / dy02);
      sa += dx12;
      sb += dx02;
      if (a > b) [a, b] = [b, a];
      this.drawFastHLine(a, y, b - a + 1, color);
    }
  }

  drawTriangle(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color = SSD1306_WHITE,
  ): void {
    this.drawLine(x0, y0, x1, y1, color);
    this.drawLine(x1, y1, x2, y2, color);
    this.drawLine(x2, y2, x0, y0, color);
  }

  drawBitmap(
    x: number,
    y: number,
    bitmap: ArrayLike<number>,
    w: number,
    h: number,
    color = SSD1306_WHITE,
  ): void {
    if (!bitmap) return;
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    const ih = Math.trunc(h);
    const byteWidth = Math.trunc((iw + 7) / 8);
    let b = 0;
    for (let j = 0; j < ih; j++) {
      for (let i = 0; i < iw; i++) {
        if ((i & 7) !== 0) b <<= 1;
        else b = bitmap[j * byteWidth + (i >> 3)] ?? 0;
        if (b & 0x80) this.drawPixel(ix + i, iy + j, color);
      }
    }
  }

  private drawChar(x: number, y: number, charCode: number): void {
    const glyph = GLCD_FONT_5X7[charCode] ?? GLCD_FONT_5X7[32];
    const size = this.textSize;
    for (let i = 0; i < 5; i++) {
      const line = glyph[i];
      for (let j = 0; j < 8; j++) {
        const bit = (line >> j) & 1;
        if (bit) {
          if (size === 1) this.drawPixel(x + i, y + j, this.textColor);
          else this.fillRect(x + i * size, y + j * size, size, size, this.textColor);
        } else if (this.textBg !== this.textColor) {
          if (size === 1) this.drawPixel(x + i, y + j, this.textBg);
          else this.fillRect(x + i * size, y + j * size, size, size, this.textBg);
        }
      }
    }
    if (this.textBg !== this.textColor) {
      if (size === 1) this.drawFastVLine(x + 5, y, 8, this.textBg);
      else this.fillRect(x + 5 * size, y, size, 8 * size, this.textBg);
    }
  }

  write(c: number | string): void {
    const code = typeof c === 'string' ? c.charCodeAt(0) : c & 0xff;
    if (code === 10) {
      this.cursorX = 0;
      this.cursorY += this.textSize * 8;
    } else if (code !== 13) {
      if (this.textWrap && this.cursorX + this.textSize * 6 > this.width) {
        this.cursorX = 0;
        this.cursorY += this.textSize * 8;
      }
      this.drawChar(this.cursorX, this.cursorY, code);
      this.cursorX += this.textSize * 6;
    }
  }

  print(val: unknown, decimals?: number): void {
    const text = formatPrintValue(val, decimals);
    for (let i = 0; i < text.length; i++) {
      this.write(text.charCodeAt(i));
    }
  }

  println(val: unknown = '', decimals?: number): void {
    this.print(val, decimals);
    this.write(10);
  }
}

/**
 * RGB565 Color TFT (ILI9341 240x320)
 */
export class VirtualTFT {
  public width = 240;
  public height = 320;
  public pixels: Uint32Array;
  private cursorX = 0;
  private cursorY = 0;
  private textSize = 1;
  private textColor = 0xffffff;
  private textBg = 0xffffff;
  private textWrap = true;
  private rotation = 0;
  private onFlush?: () => void;

  constructor(onFlush?: () => void) {
    this.pixels = new Uint32Array(240 * 320);
    this.onFlush = onFlush;
  }

  private rgb565ToRgb24(c: number): number {
    const v = c & 0xffff;
    const r = ((v >> 11) & 0x1f) * 255 / 31;
    const g = ((v >> 5) & 0x3f) * 255 / 63;
    const b = (v & 0x1f) * 255 / 31;
    return ((Math.round(r) & 0xff) << 16) | ((Math.round(g) & 0xff) << 8) | (Math.round(b) & 0xff);
  }

  begin(): void {
    this.fillScreen(0);
  }

  setRotation(r: number): void {
    this.rotation = r & 3;
    if (this.rotation === 1 || this.rotation === 3) {
      this.width = 320;
      this.height = 240;
    } else {
      this.width = 240;
      this.height = 320;
    }
    this.pixels = new Uint32Array(this.width * this.height);
    this.onFlush?.();
  }

  fillScreen(color565: number): void {
    this.pixels.fill(this.rgb565ToRgb24(color565));
    this.onFlush?.();
  }

  drawPixel(x: number, y: number, color565 = 0xffff): void {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    this.pixels[iy * this.width + ix] = this.rgb565ToRgb24(color565);
  }

  drawFastHLine(x: number, y: number, w: number, color565: number): void {
    const c = this.rgb565ToRgb24(color565);
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const iw = Math.trunc(w);
    if (iy < 0 || iy >= this.height) return;
    for (let i = Math.max(0, ix); i < Math.min(this.width, ix + iw); i++) {
      this.pixels[iy * this.width + i] = c;
    }
    this.onFlush?.();
  }

  drawFastVLine(x: number, y: number, h: number, color565: number): void {
    const c = this.rgb565ToRgb24(color565);
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    const ih = Math.trunc(h);
    if (ix < 0 || ix >= this.width) return;
    for (let j = Math.max(0, iy); j < Math.min(this.height, iy + ih); j++) {
      this.pixels[j * this.width + ix] = c;
    }
    this.onFlush?.();
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, color565: number): void {
    let ix0 = Math.trunc(x0);
    let iy0 = Math.trunc(y0);
    const ix1 = Math.trunc(x1);
    const iy1 = Math.trunc(y1);
    const dx = Math.abs(ix1 - ix0);
    const sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0);
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.drawPixel(ix0, iy0, color565);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
    this.onFlush?.();
  }

  drawRect(x: number, y: number, w: number, h: number, color565: number): void {
    this.drawFastHLine(x, y, w, color565);
    this.drawFastHLine(x, y + h - 1, w, color565);
    this.drawFastVLine(x, y, h, color565);
    this.drawFastVLine(x + w - 1, y, h, color565);
  }

  fillRect(x: number, y: number, w: number, h: number, color565: number): void {
    const c = this.rgb565ToRgb24(color565);
    const ix = Math.max(0, Math.trunc(x));
    const iy = Math.max(0, Math.trunc(y));
    const ex = Math.min(this.width, Math.trunc(x + w));
    const ey = Math.min(this.height, Math.trunc(y + h));
    for (let py = iy; py < ey; py++) {
      const row = py * this.width;
      for (let px = ix; px < ex; px++) {
        this.pixels[row + px] = c;
      }
    }
    this.onFlush?.();
  }

  fillRoundRect(x: number, y: number, w: number, h: number, _r: number, color565: number): void {
    this.fillRect(x, y, w, h, color565);
  }

  drawRoundRect(x: number, y: number, w: number, h: number, _r: number, color565: number): void {
    this.drawRect(x, y, w, h, color565);
  }

  drawCircle(x0: number, y0: number, r: number, color565: number): void {
    const ix = Math.trunc(x0);
    const iy = Math.trunc(y0);
    const ir = Math.trunc(r);
    let f = 1 - ir,
      ddFx = 1,
      ddFy = -2 * ir,
      x = 0,
      y = ir;
    this.drawPixel(ix, iy + ir, color565);
    this.drawPixel(ix, iy - ir, color565);
    this.drawPixel(ix + ir, iy, color565);
    this.drawPixel(ix - ir, iy, color565);
    while (x < y) {
      if (f >= 0) {
        y--;
        ddFy += 2;
        f += ddFy;
      }
      x++;
      ddFx += 2;
      f += ddFx;
      this.drawPixel(ix + x, iy + y, color565);
      this.drawPixel(ix - x, iy + y, color565);
      this.drawPixel(ix + x, iy - y, color565);
      this.drawPixel(ix - x, iy - y, color565);
      this.drawPixel(ix + y, iy + x, color565);
      this.drawPixel(ix - y, iy + x, color565);
      this.drawPixel(ix + y, iy - x, color565);
      this.drawPixel(ix - y, iy - x, color565);
    }
    this.onFlush?.();
  }

  fillCircle(x0: number, y0: number, r: number, color565: number): void {
    const ix = Math.trunc(x0);
    const iy = Math.trunc(y0);
    const ir = Math.trunc(r);
    const c = this.rgb565ToRgb24(color565);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        if (dx * dx + dy * dy <= ir * ir) {
          const px = ix + dx;
          const py = iy + dy;
          if (px >= 0 && px < this.width && py >= 0 && py < this.height) {
            this.pixels[py * this.width + px] = c;
          }
        }
      }
    }
    this.onFlush?.();
  }

  setTextSize(s: number): void {
    this.textSize = Math.max(1, Math.min(8, Math.trunc(s)));
  }

  setTextColor(c565: number, bg565?: number): void {
    this.textColor = c565;
    this.textBg = bg565 === undefined ? c565 : bg565;
  }

  setCursor(x: number, y: number): void {
    this.cursorX = Math.trunc(x);
    this.cursorY = Math.trunc(y);
  }

  setTextWrap(w: boolean): void {
    this.textWrap = Boolean(w);
  }

  private drawChar(x: number, y: number, charCode: number): void {
    const glyph = GLCD_FONT_5X7[charCode] ?? GLCD_FONT_5X7[32];
    const size = this.textSize;
    for (let i = 0; i < 5; i++) {
      const line = glyph[i];
      for (let j = 0; j < 8; j++) {
        const bit = (line >> j) & 1;
        if (bit) {
          this.fillRect(x + i * size, y + j * size, size, size, this.textColor);
        } else if (this.textBg !== this.textColor) {
          this.fillRect(x + i * size, y + j * size, size, size, this.textBg);
        }
      }
    }
    if (this.textBg !== this.textColor) {
      this.fillRect(x + 5 * size, y, size, 8 * size, this.textBg);
    }
  }

  write(c: number | string): void {
    const code = typeof c === 'string' ? c.charCodeAt(0) : c & 0xff;
    if (code === 10) {
      this.cursorX = 0;
      this.cursorY += this.textSize * 8;
    } else if (code !== 13) {
      if (this.textWrap && this.cursorX + this.textSize * 6 > this.width) {
        this.cursorX = 0;
        this.cursorY += this.textSize * 8;
      }
      this.drawChar(this.cursorX, this.cursorY, code);
      this.cursorX += this.textSize * 6;
    }
  }

  print(val: unknown, decimals?: number): void {
    const text = formatPrintValue(val, decimals);
    for (let i = 0; i < text.length; i++) this.write(text.charCodeAt(i));
    this.onFlush?.();
  }

  println(val: unknown = '', decimals?: number): void {
    this.print(val, decimals);
    this.write(10);
  }
}

export class VirtualLCD {
  public cols: number;
  public rows: number;
  public grid: string[][];
  public backlightOn = true;
  private cursorCol = 0;
  private cursorRow = 0;
  private onUpdate?: () => void;

  constructor(cols = 16, rows = 2, onUpdate?: () => void) {
    this.cols = cols;
    this.rows = rows;
    this.onUpdate = onUpdate;
    this.grid = Array.from({ length: rows }, () => Array(cols).fill(' '));
  }

  init(): void {
    this.clear();
    this.backlight();
  }

  begin(cols?: number, rows?: number): void {
    if (cols && rows) {
      this.cols = cols;
      this.rows = rows;
      this.grid = Array.from({ length: rows }, () => Array(cols).fill(' '));
    }
    this.clear();
  }

  backlight(): void {
    this.backlightOn = true;
    this.onUpdate?.();
  }

  noBacklight(): void {
    this.backlightOn = false;
    this.onUpdate?.();
  }

  clear(): void {
    for (let r = 0; r < this.rows; r++) {
      this.grid[r].fill(' ');
    }
    this.cursorCol = 0;
    this.cursorRow = 0;
    this.onUpdate?.();
  }

  home(): void {
    this.cursorCol = 0;
    this.cursorRow = 0;
  }

  setCursor(col: number, row: number): void {
    this.cursorCol = Math.max(0, Math.min(this.cols - 1, Math.trunc(col)));
    this.cursorRow = Math.max(0, Math.min(this.rows - 1, Math.trunc(row)));
  }

  write(ch: number | string): void {
    const s = typeof ch === 'string' ? ch[0] ?? ' ' : String.fromCharCode(ch & 0xff);
    if (s === '\n') {
      this.cursorRow = (this.cursorRow + 1) % this.rows;
      this.cursorCol = 0;
    } else if (this.cursorRow >= 0 && this.cursorRow < this.rows) {
      if (this.cursorCol >= 0 && this.cursorCol < this.cols) {
        this.grid[this.cursorRow][this.cursorCol] = s;
      }
      this.cursorCol++;
    }
    this.onUpdate?.();
  }

  print(val: unknown, decimals?: number): void {
    const str = formatPrintValue(val, decimals);
    for (let i = 0; i < str.length; i++) {
      this.write(str[i]);
    }
  }

  println(val: unknown = '', decimals?: number): void {
    this.print(val, decimals);
    this.write('\n');
  }

  getLines(): string[] {
    return this.grid.map((row) => row.join(''));
  }
}

export class VirtualNeoPixel {
  private pixels: Array<[number, number, number]>;
  private brightness = 255;
  private onShow?: (pixels: Array<[number, number, number]>) => void;

  constructor(count = 16, onShow?: (pixels: Array<[number, number, number]>) => void) {
    this.pixels = Array.from({ length: Math.max(1, count) }, () => [0, 0, 0]);
    this.onShow = onShow;
  }

  begin(): void {}
  setBrightness(b: number): void {
    this.brightness = Math.max(0, Math.min(255, Math.trunc(b)));
  }
  numPixels(): number {
    return this.pixels.length;
  }
  clear(): void {
    for (let i = 0; i < this.pixels.length; i++) this.pixels[i] = [0, 0, 0];
  }
  Color(r: number, g: number, b: number): number {
    return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
  }
  ColorHSV(hue: number, sat = 255, val = 255): number {
    const h = ((hue >>> 0) % 65536) / 65536;
    const s = Math.max(0, Math.min(255, sat)) / 255;
    const v = Math.max(0, Math.min(255, val)) / 255;
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    let r = 0,
      g = 0,
      b = 0;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      case 5: r = v; g = p; b = q; break;
    }
    return this.Color(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255));
  }
  gamma32(c: number): number {
    return c;
  }
  setPixelColor(n: number, rOrColor: number, g?: number, b?: number): void {
    const idx = Math.trunc(n);
    if (idx < 0 || idx >= this.pixels.length) return;
    if (g !== undefined && b !== undefined) {
      this.pixels[idx] = [rOrColor & 0xff, g & 0xff, b & 0xff];
    } else {
      const c = Math.trunc(rOrColor) >>> 0;
      this.pixels[idx] = [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];
    }
  }
  fill(color = 0, first = 0, count = 0): void {
    const end = count > 0 ? Math.min(this.pixels.length, first + count) : this.pixels.length;
    for (let i = Math.max(0, first); i < end; i++) {
      this.setPixelColor(i, color);
    }
  }
  show(): void {
    const scale = this.brightness / 255;
    const scaled = this.pixels.map(
      ([r, g, b]): [number, number, number] => [
        Math.round(r * scale),
        Math.round(g * scale),
        Math.round(b * scale),
      ],
    );
    this.onShow?.(scaled);
  }
}

export class VirtualTM1637 {
  private onUpdate?: (text: string) => void;
  constructor(onUpdate?: (text: string) => void) {
    this.onUpdate = onUpdate;
  }
  setBrightness(_b: number, _on = true): void {}
  clear(): void {
    this.onUpdate?.('    ');
  }
  showNumberDec(num: number, leadingZero = false, length = 4, pos = 0): void {
    const val = Math.trunc(num);
    let s = String(Math.abs(val)).slice(-length);
    s = s.padStart(length, leadingZero ? '0' : ' ');
    if (val < 0 && s.startsWith(' ')) s = '-' + s.slice(1);
    const out = ('    '.slice(0, pos) + s).padEnd(4, ' ').slice(0, 4);
    this.onUpdate?.(out);
  }
  showNumberDecEx(num: number, dots = 0, leadingZero = false, length = 4, pos = 0): void {
    this.showNumberDec(num, leadingZero, length, pos);
    void dots;
  }
  setSegments(_seg: unknown): void {}
}

export class VirtualMAX7219 {
  private rows = new Array<number>(8).fill(0);
  private onUpdate?: (rows: number[]) => void;
  constructor(onUpdate?: (rows: number[]) => void) {
    this.onUpdate = onUpdate;
  }
  shutdown(_addr: number, _status: boolean): void {}
  setIntensity(_addr: number, _val: number): void {}
  clearDisplay(_addr: number): void {
    this.rows.fill(0);
    this.onUpdate?.([...this.rows]);
  }
  setLed(_addr: number, row: number, col: number, state: boolean): void {
    if (row < 0 || row > 7 || col < 0 || col > 7) return;
    if (state) this.rows[row] |= 1 << (7 - col);
    else this.rows[row] &= ~(1 << (7 - col));
    this.onUpdate?.([...this.rows]);
  }
  setRow(_addr: number, row: number, value: number): void {
    if (row < 0 || row > 7) return;
    this.rows[row] = value & 0xff;
    this.onUpdate?.([...this.rows]);
  }
  setColumn(_addr: number, col: number, value: number): void {
    if (col < 0 || col > 7) return;
    for (let r = 0; r < 8; r++) {
      const bit = (value >> (7 - r)) & 1;
      this.setLed(0, r, col, Boolean(bit));
    }
  }
}

export class VirtualKeypad {
  private queue: number[] = [];
  enqueueKey(ch: string): void {
    if (ch.length > 0) this.queue.push(ch.charCodeAt(0));
  }
  getKey(): number {
    return this.queue.shift() ?? 0;
  }
}

export class VirtualServo {
  private pin: string | null = null;
  private angle = 90;
  private onChange?: (pin: string, angle: number) => void;

  constructor(onChange?: (pin: string, angle: number) => void) {
    this.onChange = onChange;
  }

  attach(pin: number | string): void {
    this.pin = normalizeBoardPinName(String(pin));
    this.onChange?.(this.pin, this.angle);
  }

  write(angle: number): void {
    this.angle = Math.max(0, Math.min(180, Math.trunc(angle)));
    if (this.pin) this.onChange?.(this.pin, this.angle);
  }

  read(): number {
    return this.angle;
  }
}

export class SimulationAbortedError extends Error {
  constructor() {
    super('Simulation aborted');
    this.name = 'SimulationAbortedError';
  }
}

const ESP8266_D_TO_GPIO: Record<string, string> = {
  D0: '16',
  D1: '5',
  D2: '4',
  D3: '0',
  D4: '2',
  D5: '14',
  D6: '12',
  D7: '13',
  D8: '15',
};

/** One AudioContext for the whole app, unlocked once by a user gesture. */
let sharedAudioCtx: AudioContext | null = null;

export class VirtualArduinoRuntime {
  private pinModes = new Map<string, number>();
  private digitalValues = new Map<string, number>();
  private inputValues = new Map<string, number>();
  private analogValues = new Map<string, number>();
  private pwmValues = new Map<string, number>();
  private servoAngles = new Map<string, number>();
  private sensorValues = new Map<string, number>();
  private interrupts = new Map<string, { mode: number; cb: () => void | Promise<void> }>();
  private tzOffsetSec = 0;
  private eeprom = new Uint8Array(512);

  private boardFamily: BoardFamily = 'arduino-uno';
  private startTime = Date.now();
  private randState = 123456789;
  private abortController = new AbortController();
  private loopTickCounter = 0;

  // Audio synthesis — the AudioContext is a module-level singleton shared by
  // every runtime instance. A fresh context per runtime meant the browser's
  // autoplay policy suspended each new one (no user gesture had unlocked
  // IT), silently killing the buzzer sound. Sharing one context keeps the
  // unlock valid across re-runs of the simulation.
  private audioCtx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private toneTimer: ReturnType<typeof setTimeout> | null = null;
  private muted = false;
  public buzzerFreq = 0;
  public buzzerActive = false;

  // Peripherals
  public oled: VirtualSSD1306;
  public lcd: VirtualLCD;
  public tft: VirtualTFT;
  public neopixels: Array<[number, number, number]> = [];
  public tm1637Text = '    ';
  public max7219Grid: number[] = new Array<number>(8).fill(0);
  public keypad: VirtualKeypad;
  public serialLines: string[] = [];
  private serialBuffer = '';

  public oledVersion = 0;
  public lcdVersion = 0;
  public tftVersion = 0;
  public neopixelVersion = 0;
  public tm1637Version = 0;
  public max7219Version = 0;
  private onChange?: () => void;

  constructor(options?: {
    boardFamily?: BoardFamily;
    oledWidth?: number;
    oledHeight?: number;
    lcdCols?: number;
    lcdRows?: number;
    neopixelCount?: number;
    onChange?: () => void;
    muted?: boolean;
  }) {
    this.boardFamily = options?.boardFamily ?? 'arduino-uno';
    this.onChange = options?.onChange;
    this.muted = options?.muted ?? false;
    this.oled = new VirtualSSD1306(
      options?.oledWidth ?? 128,
      options?.oledHeight ?? 64,
      () => {
        this.oledVersion++;
        this.onChange?.();
      },
    );
    this.lcd = new VirtualLCD(options?.lcdCols ?? 16, options?.lcdRows ?? 2, () => {
      this.lcdVersion++;
      this.onChange?.();
    });
    this.tft = new VirtualTFT(() => {
      this.tftVersion++;
      this.onChange?.();
    });
    this.neopixels = Array.from(
      { length: options?.neopixelCount ?? 0 },
      () => [0, 0, 0] as [number, number, number],
    );
    this.keypad = new VirtualKeypad();
    // Attach to the already-unlocked shared AudioContext when it exists so a
    // simulation re-run keeps buzzer audio without needing a new gesture.
    if (sharedAudioCtx) {
      this.audioCtx = sharedAudioCtx;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.gainNode && this.audioCtx) {
      this.gainNode.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.01);
    }
  }

  public unlockAudio(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      try {
        sharedAudioCtx = new AudioCtx();
      } catch {
        return; // headless / no audio support
      }
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    // (re)attach this runtime to the shared context
    this.audioCtx = sharedAudioCtx;
  }

  public abort(): void {
    this.abortController.abort();
    this.noTone();
  }

  public resetSignal(): void {
    this.abortController = new AbortController();
    this.startTime = Date.now();
    this.pinModes.clear();
    this.digitalValues.clear();
    this.pwmValues.clear();
    this.servoAngles.clear();
    this.interrupts.clear();
    this.serialLines = [];
    this.serialBuffer = '';
    this.oled.clearDisplay();
    this.oled.display();
    this.lcd.clear();
    this.tft.fillScreen(0);
    this.noTone();
  }

  private pinKey(pin: number | string): string {
    const s = String(pin).trim().toUpperCase();
    if (this.boardFamily === 'esp8266' && ESP8266_D_TO_GPIO[s]) {
      return ESP8266_D_TO_GPIO[s];
    }
    if (s === 'A0') return '14';
    if (s === 'A1') return '15';
    if (s === 'A2') return '16';
    if (s === 'A3') return '17';
    if (s === 'A4') return '18';
    if (s === 'A5') return '19';
    return normalizeBoardPinName(s, this.boardFamily);
  }

  public setExternalInput(pin: number | string, level: number): void {
    const key = this.pinKey(pin);
    const prev = this.inputValues.get(key) ?? (this.pinModes.get(key) === PIN_INPUT_PULLUP ? 1 : 0);
    const next = level ? 1 : 0;
    this.inputValues.set(key, next);
    const irq = this.interrupts.get(key);
    if (irq && prev !== next) {
      // 1 = CHANGE, 2 = FALLING, 3 = RISING
      if (
        irq.mode === 1 ||
        (irq.mode === 2 && prev === 1 && next === 0) ||
        (irq.mode === 3 && prev === 0 && next === 1)
      ) {
        void Promise.resolve(irq.cb()).catch(() => {});
      }
    }
  }

  public setAnalogInput(pin: number | string, value: number): void {
    const maxAdc = this.boardFamily === 'esp32' ? 4095 : 1023;
    const clamped = Math.max(0, Math.min(maxAdc, Math.trunc(value)));
    this.analogValues.set(this.pinKey(pin), clamped);
  }

  public setSensorValue(key: string, value: number): void {
    this.sensorValues.set(key, value);
    this.onChange?.();
  }

  public getSensorValue(key: string, fallback = 0): number {
    return this.sensorValues.get(key) ?? fallback;
  }

  public enqueueKeypadKey(key: string): void {
    this.keypad.enqueueKey(key);
  }

  public getPinOutput(pin: number | string): number {
    const key = this.pinKey(pin);
    return this.digitalValues.get(key) ?? 0;
  }

  public getPwmOutput(pin: number | string): number {
    const key = this.pinKey(pin);
    return this.pwmValues.get(key) ?? (this.getPinOutput(key) ? 255 : 0);
  }

  public getTelemetry(): HardwareTelemetry {
    const pins: Record<string, number> = {};
    this.digitalValues.forEach((v, k) => {
      pins[k] = v;
    });
    const pwm: Record<string, number> = {};
    this.pwmValues.forEach((v, k) => {
      pwm[k] = v;
    });
    const servos: Record<string, number> = {};
    this.servoAngles.forEach((v, k) => {
      servos[k] = v;
    });
    return {
      pins,
      pwm,
      buzzerFreq: this.buzzerFreq,
      buzzerActive: this.buzzerActive,
      servos,
      serialLines: this.serialLines.slice(-40),
      oledVersion: this.oledVersion,
      lcdVersion: this.lcdVersion,
      tftVersion: this.tftVersion,
      neopixelVersion: this.neopixelVersion,
      tm1637Version: this.tm1637Version,
      max7219Version: this.max7219Version,
      neopixels: this.neopixels,
      tm1637Text: this.tm1637Text,
      max7219Grid: this.max7219Grid,
    };
  }

  // Arduino Core API
  pinMode(pin: number | string, mode: number): void {
    const key = this.pinKey(pin);
    this.pinModes.set(key, mode);
    if (mode === PIN_INPUT_PULLUP && !this.inputValues.has(key)) {
      this.inputValues.set(key, 1);
    }
  }

  digitalWrite(pin: number | string, val: number): void {
    const key = this.pinKey(pin);
    const v = val ? 1 : 0;
    this.digitalValues.set(key, v);
    this.pwmValues.set(key, v ? 255 : 0);
    this.onChange?.();
  }

  digitalRead(pin: number | string): number {
    const key = this.pinKey(pin);
    const mode = this.pinModes.get(key) ?? PIN_INPUT;
    if (mode === PIN_OUTPUT) {
      return this.digitalValues.get(key) ?? 0;
    }
    if (this.inputValues.has(key)) {
      return this.inputValues.get(key)!;
    }
    return mode === PIN_INPUT_PULLUP ? 1 : 0;
  }

  analogRead(pin: number | string): number {
    const key = this.pinKey(pin);
    if (this.analogValues.has(key)) {
      return this.analogValues.get(key)!;
    }
    return this.boardFamily === 'esp32' ? 2048 : 512;
  }

  analogWrite(pin: number | string, val: number): void {
    const key = this.pinKey(pin);
    const clamped = Math.max(0, Math.min(255, Math.trunc(val)));
    this.pwmValues.set(key, clamped);
    this.digitalValues.set(key, clamped > 127 ? 1 : 0);
    this.onChange?.();
  }

  pulseIn(_pin: number | string, _state = 1, _timeout = 1000000): number {
    const distCm = this.getSensorValue('hc-sr04', 50);
    return Math.round(distCm * 58.2);
  }

  millis(): number {
    return Date.now() - this.startTime;
  }

  micros(): number {
    return (Date.now() - this.startTime) * 1000;
  }

  async delay(ms: number): Promise<void> {
    if (this.abortController.signal.aborted) throw new SimulationAbortedError();
    const wait = Math.max(0, Math.trunc(ms));
    if (wait === 0) {
      await this.yieldFrame();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new SimulationAbortedError());
      };
      const timer = setTimeout(() => {
        this.abortController.signal.removeEventListener('abort', onAbort);
        resolve();
      }, wait);
      this.abortController.signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  async delayMicroseconds(_us: number): Promise<void> {
    if (this.abortController.signal.aborted) throw new SimulationAbortedError();
  }

  private async yieldFrame(): Promise<void> {
    if (this.abortController.signal.aborted) throw new SimulationAbortedError();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.abortController.signal.aborted) throw new SimulationAbortedError();
  }

  async tick(): Promise<void> {
    if (this.abortController.signal.aborted) throw new SimulationAbortedError();
    this.loopTickCounter++;
    if (this.loopTickCounter >= 350) {
      this.loopTickCounter = 0;
      await this.yieldFrame();
    }
  }

  tone(_pin: number | string, freq: number, duration?: number): void {
    if (this.toneTimer) {
      clearTimeout(this.toneTimer);
      this.toneTimer = null;
    }
    const f = Math.max(20, Math.min(12000, Math.trunc(freq)));
    this.buzzerFreq = f;
    this.buzzerActive = true;
    this.onChange?.();

    if (!this.muted && typeof window !== 'undefined' && this.audioCtx) {
      try {
        if (this.audioCtx.state === 'suspended') {
          void this.audioCtx.resume().catch(() => {});
        }
        if (!this.oscillator) {
          this.oscillator = this.audioCtx.createOscillator();
          this.gainNode = this.audioCtx.createGain();
          this.oscillator.type = 'square';
          this.oscillator.connect(this.gainNode);
          this.gainNode.connect(this.audioCtx.destination);
          this.oscillator.start();
        }
        this.oscillator.frequency.setValueAtTime(f, this.audioCtx.currentTime);
        this.gainNode?.gain.setTargetAtTime(0.035, this.audioCtx.currentTime, 0.004);
      } catch {
        // Ignore audio errors in headless environments
      }
    }

    if (duration !== undefined && duration > 0) {
      this.toneTimer = setTimeout(() => {
        this.noTone();
      }, duration);
    }
  }

  noTone(_pin?: number | string): void {
    if (this.toneTimer) {
      clearTimeout(this.toneTimer);
      this.toneTimer = null;
    }
    this.buzzerActive = false;
    this.buzzerFreq = 0;
    if (this.gainNode && this.audioCtx) {
      try {
        this.gainNode.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.008);
      } catch {
        // Ignore
      }
    }
    this.onChange?.();
  }

  randomSeed(seed: number): void {
    this.randState = (seed >>> 0) || 123456789;
  }

  random(minOrMax: number, max?: number): number {
    this.randState = (Math.imul(1664525, this.randState) + 1013904223) >>> 0;
    const norm = this.randState / 4294967296;
    if (max === undefined) {
      const m = Math.trunc(minOrMax);
      return m <= 0 ? 0 : Math.floor(norm * m);
    }
    const lo = Math.trunc(minOrMax);
    const hi = Math.trunc(max);
    if (hi <= lo) return lo;
    return lo + Math.floor(norm * (hi - lo));
  }

  map(x: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
    return Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
  }

  constrain(x: number, a: number, b: number): number {
    return x < a ? a : x > b ? b : x;
  }

  strlen_P(s: string | Uint8Array): number {
    return typeof s === 'string' ? s.length : s.length;
  }

  pgm_read_byte(arr: ArrayLike<number>, idx = 0): number {
    return arr[idx] ?? 0;
  }

  cast(typeName: string, val: unknown): number | string {
    if (
      typeof val === 'string' &&
      /^(?:[AD]\d+|P[ABC]\d+|GP\d+)$/i.test(val.trim()) &&
      (typeName === 'int' ||
        typeName === 'uint8_t' ||
        typeName === 'byte' ||
        typeName === 'int16_t' ||
        typeName === 'uint16_t' ||
        typeName === 'int32_t' ||
        typeName === 'uint32_t')
    ) {
      return val.trim();
    }
    const n = Number(val) || 0;
    switch (typeName) {
      case 'uint8_t':
      case 'byte':
        return Math.trunc(n) & 0xff;
      case 'int8_t':
      case 'char':
        return (Math.trunc(n) << 24) >> 24;
      case 'uint16_t':
      case 'word':
        return Math.trunc(n) & 0xffff;
      case 'int16_t':
      case 'short':
        return (Math.trunc(n) << 16) >> 16;
      case 'uint32_t':
        return Math.trunc(n) >>> 0;
      case 'int32_t':
      case 'int':
      case 'long':
        return Math.trunc(n) | 0;
      case 'bool':
      case 'boolean':
        return n ? 1 : 0;
      case 'float':
      case 'double':
        return n;
      default:
        return Math.trunc(n);
    }
  }

  digitalPinToInterrupt(pin: number | string): string {
    return this.pinKey(pin);
  }

  attachInterrupt(pin: number | string, cb: () => void | Promise<void>, mode = 2): void {
    this.interrupts.set(this.pinKey(pin), { mode, cb });
  }

  detachInterrupt(pin: number | string): void {
    this.interrupts.delete(this.pinKey(pin));
  }

  configTime(gmtOffsetSec = 0, _daylightOffsetSec = 0): void {
    this.tzOffsetSec = Number(gmtOffsetSec) || 0;
  }

  getLocalTime(tmObj: Record<string, number>): boolean {
    if (!tmObj || typeof tmObj !== 'object') return false;
    const now = new Date(Date.now() + this.tzOffsetSec * 1000);
    // Use UTC components of shifted timestamp if tzOffset was specified, else local
    const useUtc = this.tzOffsetSec !== 0;
    tmObj.tm_sec = useUtc ? now.getUTCSeconds() : now.getSeconds();
    tmObj.tm_min = useUtc ? now.getUTCMinutes() : now.getMinutes();
    tmObj.tm_hour = useUtc ? now.getUTCHours() : now.getHours();
    tmObj.tm_mday = useUtc ? now.getUTCDate() : now.getDate();
    tmObj.tm_mon = useUtc ? now.getUTCMonth() : now.getMonth();
    tmObj.tm_year = (useUtc ? now.getUTCFullYear() : now.getFullYear()) - 1900;
    tmObj.tm_wday = useUtc ? now.getUTCDay() : now.getDay();
    return true;
  }

  snprintf(buf: Uint8Array | Int8Array | number[] | string, size: number, fmt: string, ...args: unknown[]): number {
    const formatted = formatPrintf(fmt, args);
    const limit = Math.max(0, Math.trunc(size) - 1);
    const clipped = formatted.slice(0, limit);
    if (buf instanceof Uint8Array || buf instanceof Int8Array || Array.isArray(buf)) {
      const target = buf as number[] | Uint8Array | Int8Array;
      for (let i = 0; i < clipped.length; i++) {
        target[i] = clipped.charCodeAt(i) & 0xff;
      }
      if (clipped.length < size) {
        target[clipped.length] = 0;
      }
    }
    return formatted.length;
  }

  sizeof(val: unknown): number {
    if (val instanceof Uint8Array || val instanceof Int8Array || Array.isArray(val)) {
      return val.length;
    }
    if (typeof val === 'string') return val.length + 1;
    return 4;
  }

  toInt(val: unknown): number {
    const n = parseInt(String(val ?? ''), 10);
    return Number.isFinite(n) ? n : 0;
  }

  toFloat(val: unknown): number {
    const n = parseFloat(String(val ?? ''));
    return Number.isFinite(n) ? n : 0;
  }

  serialPrint(val: unknown, decimals?: number): void {
    this.serialBuffer += formatPrintValue(val, decimals);
    if (this.serialBuffer.includes('\n')) {
      const parts = this.serialBuffer.split('\n');
      this.serialBuffer = parts.pop() ?? '';
      for (const line of parts) {
        this.serialLines.push(line);
      }
      if (this.serialLines.length > 200) {
        this.serialLines.splice(0, this.serialLines.length - 200);
      }
      this.onChange?.();
    }
  }

  serialPrintln(val: unknown = '', decimals?: number): void {
    this.serialPrint(`${formatPrintValue(val, decimals)}\n`);
  }

  serialPrintf(fmt: string, ...args: unknown[]): void {
    this.serialPrint(formatPrintf(fmt, args));
  }

  createServo(): VirtualServo {
    return new VirtualServo((pin, angle) => {
      this.servoAngles.set(pin, angle);
      this.onChange?.();
    });
  }

  createNeoPixel(count = 16): VirtualNeoPixel {
    if (this.neopixels.length === 0) {
      this.neopixels = Array.from({ length: count }, () => [0, 0, 0]);
    }
    return new VirtualNeoPixel(count, (pixels) => {
      this.neopixels = pixels;
      this.neopixelVersion++;
      this.onChange?.();
    });
  }

  createTM1637(): VirtualTM1637 {
    return new VirtualTM1637((text) => {
      this.tm1637Text = text;
      this.tm1637Version++;
      this.onChange?.();
    });
  }

  createMAX7219(): VirtualMAX7219 {
    return new VirtualMAX7219((rows) => {
      this.max7219Grid = rows;
      this.max7219Version++;
      this.onChange?.();
    });
  }

  createDHT() {
    return {
      begin: () => {},
      readTemperature: (isFahrenheit = false) => {
        const c = this.getSensorValue('dht-temp', 26);
        return isFahrenheit ? c * 1.8 + 32 : c;
      },
      readHumidity: () => this.getSensorValue('dht-hum', 58),
      computeHeatIndex: (t: number, h: number) => t + 0.05 * h,
    };
  }

  createDallasTemp() {
    return {
      begin: () => {},
      requestTemperatures: () => {},
      getTempCByIndex: () => this.getSensorValue('ds18b20-temp', 28.5),
      getTempFByIndex: () => this.getSensorValue('ds18b20-temp', 28.5) * 1.8 + 32,
    };
  }

  createBMP280() {
    return {
      begin: () => true,
      readTemperature: () => this.getSensorValue('bmp-temp', 25.4),
      readPressure: () => this.getSensorValue('bmp-press', 1013) * 100,
      readHumidity: () => this.getSensorValue('dht-hum', 55),
      readAltitude: () => 42.0,
    };
  }

  createRTC() {
    return {
      begin: () => true,
      isrunning: () => true,
      adjust: () => {},
      now: () => {
        const d = new Date();
        return {
          year: () => d.getFullYear(),
          month: () => d.getMonth() + 1,
          day: () => d.getDate(),
          hour: () => d.getHours(),
          minute: () => d.getMinutes(),
          second: () => d.getSeconds(),
          dayOfTheWeek: () => d.getDay(),
        };
      },
    };
  }

  createEEPROM() {
    return {
      begin: () => {},
      read: (addr: number) => this.eeprom[addr & 511] ?? 0,
      write: (addr: number, val: number) => {
        this.eeprom[addr & 511] = val & 0xff;
      },
      update: (addr: number, val: number) => {
        this.eeprom[addr & 511] = val & 0xff;
      },
      commit: () => true,
    };
  }

  createPubSubClient() {
    let connected = false;
    return {
      setServer: () => {},
      setCallback: () => {},
      connected: () => connected,
      connect: (_id: string) => {
        connected = true;
        return true;
      },
      subscribe: () => true,
      publish: (topic: string, payload: unknown) => {
        this.serialPrintln(`[MQTT] ${topic}: ${formatPrintValue(payload)}`);
        return true;
      },
      loop: () => {},
    };
  }

  createWebServer() {
    const routes = new Map<string, () => void | Promise<void>>();
    return {
      on: (path: string, handler: () => void | Promise<void>) => {
        routes.set(path, handler);
      },
      begin: () => {},
      handleClient: () => {},
      send: () => {},
      sendHeader: () => {},
      arg: () => '0',
      hasArg: () => false,
    };
  }

  createSoftwareSerial() {
    return {
      begin: () => {},
      available: () => 0,
      read: () => -1,
      print: (v: unknown, d?: number) => this.serialPrint(v, d),
      println: (v: unknown = '', d?: number) => this.serialPrintln(v, d),
      write: (v: unknown) => this.serialPrint(typeof v === 'number' ? String.fromCharCode(v & 0xff) : v),
    };
  }

  createMPU6050() {
    return {
      begin: () => true,
      initialize: () => {},
      testConnection: () => true,
      getAcceleration: () => {},
      getMotion6: () => {},
    };
  }

  createHX711() {
    return {
      begin: () => {},
      set_scale: () => {},
      tare: () => {},
      is_ready: () => true,
      get_units: () => this.getSensorValue('hx711', 420),
      read: () => Math.round(this.getSensorValue('hx711', 420) * 100),
    };
  }

  createMAX6675() {
    return {
      readCelsius: () => this.getSensorValue('max6675', 240),
      readFahrenheit: () => this.getSensorValue('max6675', 240) * 1.8 + 32,
    };
  }
}
