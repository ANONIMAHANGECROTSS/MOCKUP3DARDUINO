import React from 'react';
import type { VirtualLCD } from '../engine/virtualHardware';

interface LcdDisplayProps {
  lcd: VirtualLCD;
  version: number;
  powered: boolean;
}

export const LcdDisplay: React.FC<LcdDisplayProps> = ({ lcd, version: _v, powered }) => {
  const lines = lcd.getLines();
  const isLit = powered && lcd.backlightOn;

  return (
    <div className="relative rounded-xl p-3 bg-[#0a0d10] border border-black/90 shadow-[inset_0_3px_10px_rgba(0,0,0,0.92),0_1px_0_rgba(255,255,255,0.14)]">
      <div
        data-testid="lcd-screen"
        className="relative overflow-hidden rounded-md px-3.5 py-3 border border-black/60 transition-colors duration-200"
        style={{
          backgroundColor: isLit ? '#8ab81e' : '#1b2414',
          boxShadow: isLit
            ? 'inset 0 0 20px rgba(20, 40, 0, 0.35), 0 0 22px rgba(138, 184, 30, 0.25)'
            : 'inset 0 0 18px rgba(0, 0, 0, 0.7)',
        }}
      >
        <div className="flex flex-col gap-1.5 font-mono select-none">
          {lines.map((line, rIdx) => (
            <div key={rIdx} className="flex gap-[3px]">
              {Array.from({ length: lcd.cols }).map((_, cIdx) => {
                const ch = line[cIdx] ?? ' ';
                return (
                  <span
                    key={cIdx}
                    className="inline-flex items-center justify-center w-[15px] h-[22px] rounded-[1px] text-[15px] font-bold leading-none"
                    style={{
                      backgroundColor: isLit
                        ? 'rgba(18, 36, 4, 0.08)'
                        : 'rgba(0, 0, 0, 0.22)',
                      color: isLit ? '#112203' : '#2f3f1d',
                    }}
                  >
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.12] via-transparent to-black/15"
        />
      </div>
    </div>
  );
};
