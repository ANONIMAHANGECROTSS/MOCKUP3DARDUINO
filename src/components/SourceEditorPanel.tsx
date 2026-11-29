import React, { useRef } from 'react';
import { Upload, Play, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { DetectedHardware, HardwareProject } from '../types/hardware';

interface SourceEditorPanelProps {
  presets: HardwareProject[];
  activePresetId: string;
  diagramJson: string;
  sketchIno: string;
  hardware: DetectedHardware | null;
  compileError: string | null;
  onSelectPreset: (presetId: string) => void;
  onDiagramChange: (val: string) => void;
  onSketchChange: (val: string) => void;
  onApplyAndRun: () => void;
}

export const SourceEditorPanel: React.FC<SourceEditorPanelProps> = ({
  presets,
  activePresetId,
  diagramJson,
  sketchIno,
  hardware,
  compileError,
  onSelectPreset,
  onDiagramChange,
  onSketchChange,
  onApplyAndRun,
}) => {
  const diagramInputRef = useRef<HTMLInputElement | null>(null);
  const sketchInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (content: string) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        cb(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-[1360px] w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 flex flex-col gap-4">
      {/* Top Toolbar: Presets & Apply */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPreset(p.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activePresetId === p.id
                  ? 'bg-orange-500/15 border-orange-500/60 text-orange-300'
                  : 'bg-[#131720] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onApplyAndRun}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-400 text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          Apply &amp; Build Casing
        </button>
      </div>

      {/* Diagnostic Banner */}
      {compileError ? (
        <div
          role="alert"
          className="flex items-start gap-3 p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs font-mono"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{compileError}</span>
        </div>
      ) : hardware ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#131720] border border-slate-800 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-slate-100">
                {hardware.displays.length > 0
                  ? hardware.displays.map((d) => d.kind.toUpperCase()).join(', ')
                  : 'Headless Enclosure'}
              </strong>{' '}
              · {hardware.buttons.length} btn · {hardware.leds.length} LED ·{' '}
              {hardware.potentiometers.length} pot
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {hardware.boardType} · {hardware.wireCount} wires
          </span>
        </div>
      ) : null}

      {/* Dual Code Editors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* diagram.json */}
        <section className="flex flex-col rounded-xl bg-[#131720] border border-slate-800 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800 bg-[#0F131B]">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100">diagram.json</h2>
              <p className="text-[11px] text-slate-400 truncate">
                Wokwi, Circzy diagram, or circzy-project JSON
              </p>
            </div>
            <div>
              <input
                ref={diagramInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleFileUpload(e, onDiagramChange)}
              />
              <button
                type="button"
                onClick={() => diagramInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload
              </button>
            </div>
          </div>
          <textarea
            aria-label="diagram.json editor"
            value={diagramJson}
            onChange={(e) => onDiagramChange(e.target.value)}
            spellCheck={false}
            className="w-full h-[300px] sm:h-[440px] p-3.5 bg-[#0B0E14] text-slate-200 font-mono text-xs leading-relaxed resize-y focus:outline-none"
          />
        </section>

        {/* sketch.ino */}
        <section className="flex flex-col rounded-xl bg-[#131720] border border-slate-800 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800 bg-[#0F131B]">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100">sketch.ino</h2>
              <p className="text-[11px] text-slate-400 truncate">
                Arduino / ESP32 / STM32 / Pico C++ code
              </p>
            </div>
            <div>
              <input
                ref={sketchInputRef}
                type="file"
                accept=".ino,.txt,.cpp,.c"
                className="hidden"
                onChange={(e) => handleFileUpload(e, onSketchChange)}
              />
              <button
                type="button"
                onClick={() => sketchInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload
              </button>
            </div>
          </div>
          <textarea
            aria-label="sketch.ino editor"
            value={sketchIno}
            onChange={(e) => onSketchChange(e.target.value)}
            spellCheck={false}
            className="w-full h-[300px] sm:h-[440px] p-3.5 bg-[#0B0E14] text-slate-200 font-mono text-xs leading-relaxed resize-y focus:outline-none"
          />
        </section>
      </div>
    </div>
  );
};
