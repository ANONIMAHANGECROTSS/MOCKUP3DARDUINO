import React from 'react';
import type { DetectedHardware } from '../types/hardware';

interface InternalXRayViewProps {
  hardware: DetectedHardware;
}

export const InternalXRayView: React.FC<InternalXRayViewProps> = ({ hardware }) => {
  const wires = hardware.diagram.wires.slice(0, 24);
  const parts = hardware.diagram.parts;

  // Normalize part coordinates into a neat schematic box inside the casing
  const xs = parts.map((p) => p.x);
  const ys = parts.map((p) => p.y);
  const minX = Math.min(...xs, 0) - 40;
  const maxX = Math.max(...xs, 300) + 120;
  const minY = Math.min(...ys, -180) - 40;
  const maxY = Math.max(...ys, 120) + 120;
  const vw = Math.max(360, maxX - minX);
  const vh = Math.max(220, maxY - minY);

  const partCenter = (id: string) => {
    const p = parts.find((item) => item.id === id);
    if (!p) return { x: minX + vw / 2, y: minY + vh / 2 };
    return { x: p.x + 28, y: p.y + 18 };
  };

  return (
    <div
      data-testid="xray-overlay"
      className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] overflow-hidden bg-slate-950/80 backdrop-blur-[1.5px] border border-cyan-400/40"
    >
      <svg
        viewBox={`${minX} ${minY} ${vw} ${vh}`}
        className="w-full h-full opacity-90"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id="xrayGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="rgba(34,211,238,0.08)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect x={minX} y={minY} width={vw} height={vh} fill="url(#xrayGrid)" />

        {/* Wires from diagram.json */}
        {wires.map((w, idx) => {
          const a = partCenter(w.from.partId);
          const b = partCenter(w.to.partId);
          const midY = (a.y + b.y) / 2 + ((idx % 5) - 2) * 8;
          return (
            <path
              key={w.id}
              d={`M ${a.x} ${a.y} L ${a.x} ${midY} L ${b.x} ${midY} L ${b.x} ${b.y}`}
              fill="none"
              stroke={w.color || '#38bdf8'}
              strokeWidth="2.4"
              strokeOpacity="0.82"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* Arduino Uno PCB Silhouette */}
        {hardware.boardPart && (
          <g transform={`translate(${hardware.boardPart.x}, ${hardware.boardPart.y})`}>
            <rect
              x="0"
              y="0"
              width="136"
              height="96"
              rx="4"
              fill="#0b3b49"
              stroke="#22d3ee"
              strokeWidth="1.5"
            />
            {/* USB Port */}
            <rect x="-8" y="16" width="18" height="22" rx="2" fill="#94a3b8" />
            {/* DC Barrel Jack */}
            <rect x="-6" y="64" width="20" height="18" rx="2" fill="#1e293b" stroke="#64748b" />
            {/* ATmega328P DIP IC */}
            <rect x="44" y="48" width="62" height="18" rx="2" fill="#0f172a" stroke="#475569" />
            <text x="52" y="60" fontSize="8" fill="#67e8f9" fontFamily="monospace">
              ATMEGA328P
            </text>
            {/* Header rails */}
            <rect x="26" y="4" width="96" height="7" rx="1" fill="#020617" />
            <rect x="26" y="85" width="96" height="7" rx="1" fill="#020617" />
          </g>
        )}

        {/* Peripheral footprints */}
        {parts
          .filter((p) => p.id !== hardware.boardPart?.id)
          .map((p) => (
            <g key={p.id} transform={`translate(${p.x}, ${p.y})`}>
              <rect
                x="0"
                y="0"
                width="56"
                height="36"
                rx="4"
                fill="rgba(15, 23, 42, 0.85)"
                stroke="#38bdf8"
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <text x="6" y="15" fontSize="8.5" fill="#e2e8f0" fontFamily="monospace">
                {p.id}
              </text>
              <text x="6" y="27" fontSize="7" fill="#67e8f9" fontFamily="monospace">
                {p.type}
              </text>
            </g>
          ))}
      </svg>

      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-cyan-300 bg-slate-950/90 border border-cyan-500/30 rounded-md px-3 py-1.5">
        <span>
          Enclosed PCB: {hardware.boardType} · {hardware.wireCount} routed wires
        </span>
        <span>Hidden parts: {hardware.hiddenInternals.length}</span>
      </div>
    </div>
  );
};
