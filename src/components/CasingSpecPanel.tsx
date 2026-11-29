import React from 'react';
import { Download } from 'lucide-react';
import type { CasingLayoutSpec, CasingProfile, DetectedHardware } from '../types/hardware';

interface CasingSpecPanelProps {
  hardware: DetectedHardware;
  layout: CasingLayoutSpec;
  profile?: CasingProfile;
}

function generateSvgBlueprint(layout: CasingLayoutSpec): string {
  const pad = 10;
  const vbW = layout.widthMm + pad * 2;
  const vbH = layout.heightMm + pad * 2;

  const cutoutShapes = layout.cutouts
    .map((c) => {
      const x = pad + c.xMm;
      const y = pad + c.yMm;
      if (c.shape === 'circle') {
        const r = c.wMm / 2;
        return `<circle cx="${x + r}" cy="${y + r}" r="${r}" fill="none" stroke="#f97316" stroke-width="0.4" />`;
      }
      const rx = c.shape === 'pill' ? c.hMm / 2 : 1.5;
      return `<rect x="${x}" y="${y}" width="${c.wMm}" height="${c.hMm}" rx="${rx}" fill="none" stroke="#f97316" stroke-width="0.4" />`;
    })
    .join('\n  ');

  const portShapes = layout.ports
    .map((p) => {
      if (p.edge === 'left') {
        const py = pad + layout.heightMm / 2 + p.offsetMm - p.wMm / 2;
        return `<rect x="${pad - 1.5}" y="${py}" width="3" height="${p.wMm}" fill="none" stroke="#22d3ee" stroke-width="0.4" />`;
      }
      if (p.edge === 'right') {
        const py = pad + layout.heightMm / 2 + p.offsetMm - p.wMm / 2;
        return `<rect x="${pad + layout.widthMm - 1.5}" y="${py}" width="3" height="${p.wMm}" fill="none" stroke="#22d3ee" stroke-width="0.4" />`;
      }
      const px = pad + layout.widthMm / 2 + p.offsetMm - p.wMm / 2;
      return `<rect x="${px}" y="${pad - 1.5}" width="${p.wMm}" height="3" fill="none" stroke="#22d3ee" stroke-width="0.4" />`;
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${vbW}mm" height="${vbH}mm">
  <rect x="${pad}" y="${pad}" width="${layout.widthMm}" height="${layout.heightMm}" rx="${layout.cornerRadiusMm}" fill="none" stroke="#06b6d4" stroke-width="0.5" />
  ${cutoutShapes}
  ${portShapes}
</svg>`;
}

function generateOpenScad(layout: CasingLayoutSpec, profile?: CasingProfile): string {
  const cuts = layout.cutouts
    .map((c) => {
      if (c.shape === 'circle') {
        const r = (c.wMm / 2).toFixed(2);
        return `  // ${c.label}\n  translate([${(c.xMm + c.wMm / 2).toFixed(2)}, ${(layout.heightMm - c.yMm - c.hMm / 2).toFixed(2)}, -1]) cylinder(h=6, r=${r}, $fn=32);`;
      }
      return `  // ${c.label}\n  translate([${c.xMm.toFixed(2)}, ${(layout.heightMm - c.yMm - c.hMm).toFixed(2)}, -1]) cube([${c.wMm.toFixed(2)}, ${c.hMm.toFixed(2)}, 6]);`;
    })
    .join('\n');

  const portCuts = layout.ports
    .map((p) => {
      if (p.edge === 'left') {
        const y = (layout.heightMm / 2 + p.offsetMm - p.wMm / 2).toFixed(2);
        return `  // ${p.label} (left rim)\n  translate([-1, ${y}, ${p.zMm.toFixed(2)}]) cube([WALL + 2, ${p.wMm.toFixed(2)}, ${p.hMm.toFixed(2)}]);`;
      }
      if (p.edge === 'right') {
        const y = (layout.heightMm / 2 + p.offsetMm - p.wMm / 2).toFixed(2);
        return `  // ${p.label} (right rim)\n  translate([W - WALL - 1, ${y}, ${p.zMm.toFixed(2)}]) cube([WALL + 2, ${p.wMm.toFixed(2)}, ${p.hMm.toFixed(2)}]);`;
      }
      const x = (layout.widthMm / 2 + p.offsetMm - p.wMm / 2).toFixed(2);
      return `  // ${p.label} (top rim)\n  translate([${x}, H - WALL - 1, ${p.zMm.toFixed(2)}]) cube([${p.wMm.toFixed(2)}, WALL + 2, ${p.hMm.toFixed(2)}]);`;
    })
    .join('\n');

  const depth = layout.depthMm + (profile?.depthExtraMm ?? 0);

  return `// Auto-generated Parametric Enclosure (CaseForge Studio)
// Profile: ${profile?.name ?? 'Custom Shell'}
// Dimensions: ${layout.widthMm}mm x ${layout.heightMm}mm x ${depth}mm

W = ${layout.widthMm};
H = ${layout.heightMm};
D = ${depth};
WALL = 2.4;

difference() {
  // Outer shell body
  linear_extrude(height = D)
    offset(r = ${profile?.cornerRadiusMm ?? layout.cornerRadiusMm})
      offset(delta = -${profile?.cornerRadiusMm ?? layout.cornerRadiusMm})
        square([W, H]);

  // Inner cavity for MCU & wiring
  translate([WALL, WALL, WALL])
    cube([W - WALL*2, H - WALL*2, D]);

  // Top faceplate cutouts
  translate([0, 0, D - WALL]) {
${cuts}
  }

  // Aligned board & sensor perimeter port openings
${portCuts}
}
`;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const CasingSpecPanel: React.FC<CasingSpecPanelProps> = ({
  hardware,
  layout,
  profile,
}) => {
  const depthMm = layout.depthMm + (profile?.depthExtraMm ?? 0);

  return (
    <div className="max-w-[1280px] w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold text-slate-100">
            Enclosure Blueprint{profile ? ` — ${profile.name}` : ''}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {profile?.geometryKind ?? 'flipper-deck'} · {layout.widthMm}×{layout.heightMm}×{depthMm}mm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                'enclosure-faceplate.svg',
                generateSvgBlueprint(layout),
                'image/svg+xml',
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium bg-[#131720] hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            SVG Cutout
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                'enclosure-shell.scad',
                generateOpenScad(layout, profile),
                'text/plain',
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-400 text-slate-950 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            OpenSCAD (.scad)
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-3.5 rounded-xl bg-[#131720] border border-slate-800">
          <div className="text-[11px] text-slate-400">Footprint</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-slate-100 mt-0.5">
            {layout.widthMm} × {layout.heightMm} <span className="text-xs text-slate-400">mm</span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#131720] border border-slate-800">
          <div className="text-[11px] text-slate-400">Shell Depth</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-slate-100 mt-0.5">
            {depthMm} <span className="text-xs text-slate-400">mm</span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#131720] border border-slate-800">
          <div className="text-[11px] text-slate-400">Cutouts &amp; Ports</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-slate-100 mt-0.5">
            {layout.cutouts.length} <span className="text-xs text-slate-400">top</span> ·{' '}
            {layout.ports.length} <span className="text-xs text-cyan-400">ports</span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#131720] border border-slate-800">
          <div className="text-[11px] text-slate-400">Enclosed Internals</div>
          <div className="text-lg sm:text-xl font-mono font-semibold text-slate-100 mt-0.5">
            {hardware.hiddenInternals.length}p · {hardware.wireCount}w
          </div>
        </div>
      </div>

      {/* Blueprint Vector Preview + Cutout & Port Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <div className="lg:col-span-2 p-4 rounded-xl bg-[#131720] border border-slate-800 flex flex-col justify-between gap-3">
          <div className="text-xs font-medium text-slate-300">
            Faceplate &amp; Edge Ports (1:1 Ratio)
          </div>
          <svg
            viewBox={`-10 -10 ${layout.widthMm + 20} ${layout.heightMm + 20}`}
            className="w-full h-auto bg-[#0B0D11] rounded-lg border border-slate-800/80 p-2"
          >
            <rect
              x={0}
              y={0}
              width={layout.widthMm}
              height={layout.heightMm}
              rx={profile?.cornerRadiusMm ?? layout.cornerRadiusMm}
              fill="rgba(15, 23, 42, 0.7)"
              stroke="#38bdf8"
              strokeWidth={0.7}
            />
            {layout.cutouts.map((c) =>
              c.shape === 'circle' ? (
                <g key={c.id}>
                  <circle
                    cx={c.xMm + c.wMm / 2}
                    cy={c.yMm + c.hMm / 2}
                    r={c.wMm / 2}
                    fill="rgba(249,115,22,0.12)"
                    stroke="#f97316"
                    strokeWidth={0.6}
                  />
                  <text
                    x={c.xMm + c.wMm / 2}
                    y={c.yMm + c.hMm + 4}
                    fontSize="2.8"
                    fill="#94a3b8"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {c.label}
                  </text>
                </g>
              ) : (
                <g key={c.id}>
                  <rect
                    x={c.xMm}
                    y={c.yMm}
                    width={c.wMm}
                    height={c.hMm}
                    rx={c.shape === 'pill' ? c.hMm / 2 : 1.5}
                    fill="rgba(249,115,22,0.12)"
                    stroke="#f97316"
                    strokeWidth={0.6}
                  />
                  <text
                    x={c.xMm + c.wMm / 2}
                    y={c.yMm + c.hMm / 2 + 1}
                    fontSize="3"
                    fill="#e2e8f0"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {c.label}
                  </text>
                </g>
              ),
            )}

            {/* Aligned Edge Port Indicators */}
            {layout.ports.map((p) => {
              if (p.edge === 'left') {
                const py = layout.heightMm / 2 + p.offsetMm - p.wMm / 2;
                return (
                  <g key={p.id}>
                    <rect
                      x={-2}
                      y={py}
                      width={4}
                      height={p.wMm}
                      fill="rgba(34,211,238,0.22)"
                      stroke="#22d3ee"
                      strokeWidth={0.6}
                    />
                  </g>
                );
              }
              if (p.edge === 'right') {
                const py = layout.heightMm / 2 + p.offsetMm - p.wMm / 2;
                return (
                  <g key={p.id}>
                    <rect
                      x={layout.widthMm - 2}
                      y={py}
                      width={4}
                      height={p.wMm}
                      fill="rgba(34,211,238,0.22)"
                      stroke="#22d3ee"
                      strokeWidth={0.6}
                    />
                  </g>
                );
              }
              const px = layout.widthMm / 2 + p.offsetMm - p.wMm / 2;
              return (
                <g key={p.id}>
                  <rect
                    x={px}
                    y={-2}
                    width={p.wMm}
                    height={4}
                    fill="rgba(34,211,238,0.22)"
                    stroke="#22d3ee"
                    strokeWidth={0.6}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-4 min-w-0">
          <div className="rounded-xl bg-[#131720] border border-slate-800 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F131B] text-slate-400">
                  <th className="py-2.5 px-3 sm:px-4 font-medium">Cutout ID</th>
                  <th className="py-2.5 px-3 sm:px-4 font-medium">Component</th>
                  <th className="py-2.5 px-3 sm:px-4 font-medium text-right">X / Y (mm)</th>
                  <th className="py-2.5 px-3 sm:px-4 font-medium text-right">Size (mm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {layout.cutouts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 sm:px-4 text-slate-200">{c.id}</td>
                    <td className="py-2.5 px-3 sm:px-4 text-slate-300 font-sans">
                      {c.label} · {c.kind}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right text-slate-400">
                      {c.xMm.toFixed(1)}, {c.yMm.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right text-orange-300">
                      {c.wMm.toFixed(1)} × {c.hMm.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-[#131720] border border-slate-800 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F131B] text-slate-400">
                  <th className="py-2.5 px-3 sm:px-4 font-medium">Aligned Port</th>
                  <th className="py-2.5 px-3 sm:px-4 font-medium">Edge</th>
                  <th className="py-2.5 px-3 sm:px-4 font-medium text-right">Offset / Z (mm)</th>
                  <th className="py-2.5 px-3 sm:px-4 font-medium text-right">Opening (mm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {layout.ports.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 sm:px-4 text-cyan-300 font-sans font-medium">
                      {p.label}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-slate-300 uppercase">{p.edge}</td>
                    <td className="py-2.5 px-3 sm:px-4 text-right text-slate-400">
                      {p.offsetMm.toFixed(1)} / Z {p.zMm.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right text-cyan-300">
                      {p.wMm.toFixed(1)} × {p.hMm.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
