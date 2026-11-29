import React, { useEffect, useRef } from 'react';
import type { VirtualSSD1306 } from '../engine/virtualHardware';
import type { OledTint } from '../types/hardware';

interface OledDisplayProps {
  oled: VirtualSSD1306;
  version: number;
  tint: OledTint;
  powered: boolean;
}

const TINT_STYLES: Record<
  OledTint,
  {
    bg: string;
    onColor: [number, number, number];
    offColor: [number, number, number];
    glow: string;
    bezelGlow: string;
  }
> = {
  'flipper-amber': {
    bg: '#1c0f02',
    onColor: [255, 146, 36],
    offColor: [42, 22, 5],
    glow: 'shadow-[inset_0_0_24px_rgba(255,140,30,0.22)]',
    bezelGlow: 'rgba(249,115,22,0.18)',
  },
  'ice-white': {
    bg: '#080c14',
    onColor: [232, 244, 255],
    offColor: [14, 21, 34],
    glow: 'shadow-[inset_0_0_24px_rgba(186,230,253,0.18)]',
    bezelGlow: 'rgba(186,230,253,0.14)',
  },
  'phosphor-cyan': {
    bg: '#041219',
    onColor: [56, 228, 255],
    offColor: [9, 32, 42],
    glow: 'shadow-[inset_0_0_24px_rgba(34,211,238,0.2)]',
    bezelGlow: 'rgba(34,211,238,0.16)',
  },
  'matrix-green': {
    bg: '#04140a',
    onColor: [74, 245, 132],
    offColor: [8, 34, 18],
    glow: 'shadow-[inset_0_0_24px_rgba(74,222,128,0.2)]',
    bezelGlow: 'rgba(74,222,128,0.16)',
  },
};

export const OledDisplay: React.FC<OledDisplayProps> = ({
  oled,
  version,
  tint,
  powered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const litCountRef = useRef(0);
  const style = TINT_STYLES[tint];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = oled.width;
    const h = oled.height;
    const scale = 3;
    if (canvas.width !== w * scale || canvas.height !== h * scale) {
      canvas.width = w * scale;
      canvas.height = h * scale;
    }

    const img = ctx.createImageData(w * scale, h * scale);
    const data = img.data;
    const buf = oled.frontBuffer;
    const [onR, onG, onB] = style.onColor;
    const [offR, offG, offB] = style.offColor;

    let lit = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const rawBit = buf[y * w + x] ? 1 : 0;
        const isOn = powered ? (oled.inverted ? rawBit ^ 1 : rawBit) : 0;
        if (isOn) lit++;

        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = x * scale + sx;
            const py = y * scale + sy;
            const pIdx = (py * w * scale + px) * 4;
            // Subtle pixel matrix gap on subpixels for crisp authentic OLED look
            const matrixDim = sx === scale - 1 || sy === scale - 1 ? 0.88 : 1;
            if (isOn) {
              data[pIdx] = Math.round(onR * matrixDim);
              data[pIdx + 1] = Math.round(onG * matrixDim);
              data[pIdx + 2] = Math.round(onB * matrixDim);
              data[pIdx + 3] = 255;
            } else {
              data[pIdx] = offR;
              data[pIdx + 1] = offG;
              data[pIdx + 2] = offB;
              data[pIdx + 3] = 255;
            }
          }
        }
      }
    }
    litCountRef.current = lit;
    canvas.dataset.litPixels = String(lit);
    ctx.putImageData(img, 0, 0);
  }, [oled, version, tint, powered, style]);

  return (
    <div
      className="relative rounded-xl p-3 bg-[#090B0E] border border-black/80 shadow-[inset_0_3px_10px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.18)]"
      style={{
        boxShadow: powered
          ? `inset 0 3px 10px rgba(0,0,0,0.9), 0 0 28px ${style.bezelGlow}`
          : undefined,
      }}
    >
      <div
        className={`relative overflow-hidden rounded-md border border-white/10 ${style.glow}`}
        style={{ backgroundColor: style.bg }}
      >
        <canvas
          ref={canvasRef}
          data-testid="oled-canvas"
          className="block w-full h-auto"
          style={{
            aspectRatio: `${oled.width} / ${oled.height}`,
            imageRendering: 'pixelated',
          }}
        />
        {/* Subtle glass reflection overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-black/25"
        />
      </div>
    </div>
  );
};
