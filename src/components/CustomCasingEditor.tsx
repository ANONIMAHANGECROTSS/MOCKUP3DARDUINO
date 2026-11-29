import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Code2,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { CasingProfile } from '../types/hardware';
import {
  CUSTOM_CASING_TEMPLATES,
  VALID_GEOMETRY_KINDS,
  VALID_LAYOUT_MODES,
  parseCustomCasingCode,
} from '../engine/customCasingParser';

interface CustomCasingEditorProps {
  code: string;
  onChange: (nextCode: string) => void;
  onApplyCustom: (profile: CasingProfile) => void;
  onResetToCatalog: () => void;
  isCustomActive: boolean;
  compact?: boolean;
}

const GEOMETRY_DESCRIPTIONS: Array<[string, string]> = [
  ['flipper-deck', 'Chamfered handheld deck with angled wrist shoulders'],
  ['ergo-gamepad', 'Wide controller grip wings & recessed control wells'],
  ['hex-pod', '6-sided hexagonal cyber node'],
  ['octa-armor', '8-sided rugged tactical octagon shell'],
  ['circular-gauge', '360° circular smart dial / rotary gauge'],
  ['capsule-pill', 'Stadium-rounded pill enclosure'],
  ['walkie-tower', 'Vertical ruggedized radio handset'],
  ['sloped-bench', 'Tilted desktop lab benchtop instrument'],
  ['dual-tier-lab', 'Stepped dual-plane industrial enclosure'],
  ['arcade-cab', 'Bartop mini arcade cabinet silhouette'],
  ['eurorack-3u', 'Modular synth panel with rack ears'],
  ['din-rail-box', 'Clip-on industrial DIN rail enclosure'],
  ['split-clamshell', 'Pocket hinged clamshell deck'],
  ['t-deck-split', 'Wide split-deck cyber terminal'],
  ['wall-hub', 'Flush architectural smart wall hub'],
  ['crystal-prism', 'Faceted translucent jewel prism'],
  ['keyfob-drop', 'Ultra-compact teardrop keychain fob'],
  ['pendant-grip', 'Tapered industrial handheld pendant'],
];

export const CustomCasingEditor: React.FC<CustomCasingEditorProps> = ({
  code,
  onChange,
  onApplyCustom,
  onResetToCatalog,
  isCustomActive,
  compact = false,
}) => {
  const [subView, setSubView] = useState<'editor' | 'docs'>('editor');

  const validation = useMemo(() => parseCustomCasingCode(code), [code]);

  const handleLoadTemplate = (templateCode: string) => {
    onChange(templateCode);
    const res = parseCustomCasingCode(templateCode);
    if (res.ok && res.profile) {
      onApplyCustom(res.profile);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Switch: Code Editor vs Schema Docs */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[#0B0E14] border border-slate-800 p-0.5">
          <button
            type="button"
            data-testid="custom-tab-editor"
            onClick={() => setSubView('editor')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-h-[34px] ${
              subView === 'editor'
                ? 'bg-orange-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            Custom JSON
          </button>
          <button
            type="button"
            data-testid="custom-tab-docs"
            onClick={() => setSubView('docs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-h-[34px] ${
              subView === 'docs'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            Format Docs
          </button>
        </div>

        {isCustomActive && (
          <button
            type="button"
            onClick={onResetToCatalog}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer min-h-[34px]"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Catalog
          </button>
        )}
      </div>

      {subView === 'editor' ? (
        <>
          {/* Quick Starter Templates */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-slate-400">
              Starter Templates (auto-applies 3D shell):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_CASING_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  data-testid={`custom-tpl-${tpl.id}`}
                  onClick={() => handleLoadTemplate(tpl.code)}
                  title={tpl.description}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-[#141821] hover:bg-slate-800 border border-slate-800 hover:border-orange-500/60 text-slate-200 transition-colors cursor-pointer min-h-[34px]"
                >
                  <Sparkles className="w-3 h-3 text-orange-400 shrink-0" aria-hidden="true" />
                  <span>{tpl.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Code Textarea */}
          <div className="rounded-xl bg-[#0B0E14] border border-slate-800 overflow-hidden">
            <textarea
              aria-label="Custom casing JSON editor"
              data-testid="custom-casing-textarea"
              value={code}
              onChange={(e) => onChange(e.target.value)}
              spellCheck={false}
              className={`w-full ${
                compact ? 'h-[210px]' : 'h-[320px] sm:h-[360px]'
              } p-3 bg-transparent text-slate-100 font-mono text-xs leading-relaxed resize-y focus:outline-none`}
            />
          </div>

          {/* Validation Summary */}
          {validation.errors.length > 0 ? (
            <div
              role="alert"
              data-testid="custom-casing-error"
              className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/50 text-rose-200 text-xs font-mono"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                {validation.errors.map((err, i) => (
                  <div key={i}>{err}</div>
                ))}
              </div>
            </div>
          ) : (
            validation.profile && (
              <div
                data-testid="custom-casing-valid"
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-950/35 border border-emerald-500/30 text-xs"
              >
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Valid: {validation.profile.name}
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {validation.profile.geometryKind} ·{' '}
                  {validation.profile.customOverrides?.widthMm ?? 'auto'}×
                  {validation.profile.customOverrides?.heightMm ?? 'auto'}mm
                </span>
              </div>
            )
          )}

          {validation.warnings.length > 0 && (
            <div className="text-[11px] font-mono text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-1.5">
              {validation.warnings.join(' · ')}
            </div>
          )}

          {/* Apply Button */}
          <button
            type="button"
            data-testid="apply-custom-casing"
            disabled={!validation.ok || !validation.profile}
            onClick={() => {
              if (validation.ok && validation.profile) {
                onApplyCustom(validation.profile);
              }
            }}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            Apply Custom Casing to 3D Shell
          </button>
        </>
      ) : (
        /* Built-in Schema Documentation */
        <div
          data-testid="custom-casing-docs"
          className="rounded-xl bg-[#0B0E14] border border-slate-800 p-3.5 sm:p-4 text-xs text-slate-300 space-y-3 max-h-[460px] overflow-y-auto"
        >
          <div>
            <h3 className="font-display text-sm font-bold text-slate-100">
              Custom Casing JSON Format (v1)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Define any custom 3D enclosure silhouette, dimensions, PBR material, and hardware accents via JSON. Cutouts and edge ports from your circuit are automatically aligned inside your shell bounds.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-orange-300 uppercase tracking-wide">
              1. Core Keys
            </div>
            <ul className="space-y-1 font-mono text-[11px] text-slate-300">
              <li>
                <span className="text-cyan-300">"name"</span>: string (display name, max 40 chars)
              </li>
              <li>
                <span className="text-cyan-300">"geometryKind"</span>: one of {VALID_GEOMETRY_KINDS.length} 3D silhouettes (see below)
              </li>
              <li>
                <span className="text-cyan-300">"layoutMode"</span>: {VALID_LAYOUT_MODES.map((m) => `"${m}"`).join(' | ')}
              </li>
              <li>
                <span className="text-cyan-300">"tiltDeg"</span>: number 0..28 (front viewing wedge angle)
              </li>
              <li>
                <span className="text-cyan-300">"engravedTitle"</span>: string (laser-etched onto top shell)
              </li>
            </ul>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-orange-300 uppercase tracking-wide">
              2. dimensionsMm &amp; colors &amp; material
            </div>
            <pre className="p-2.5 rounded-lg bg-[#12161f] border border-slate-800/80 font-mono text-[11px] text-slate-200 overflow-x-auto">{`"dimensionsMm": { "width": 132, "height": 74, "depth": 32, "cornerRadius": 8 },
"colors": {
  "base": "#1c212b", "secondary": "#11151d", "accent": "#06b6d4",
  "bezel": "#070a10", "button": "#e2e8f0", "screw": "#38bdf8"
},
"material": {
  "roughness": 0.36, "metalness": 0.32, "clearcoat": 0.25,
  "translucent": false, "opacity": 1
}`}</pre>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-orange-300 uppercase tracking-wide">
              3. features (all boolean flags)
            </div>
            <div className="font-mono text-[11px] text-slate-300 leading-relaxed">
              ribs · antenna · lanyard · visor · bumpers · sideVents · handle · rackEars · crank · beltClip · standLegs · woodTrim
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-orange-300 uppercase tracking-wide">
              4. Supported geometryKind Silhouettes (18)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {GEOMETRY_DESCRIPTIONS.map(([kind, desc]) => (
                <div
                  key={kind}
                  className="px-2 py-1.5 rounded bg-[#12161f] border border-slate-800/70"
                >
                  <div className="font-mono text-[11px] text-cyan-300">{kind}</div>
                  <div className="text-[10px] text-slate-400">{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
