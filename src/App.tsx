import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Power,
  Volume2,
  VolumeX,
  Upload,
  Layers,
  Cpu,
  AlertTriangle,
  Box,
  Square,
  Plug,
  Code2,
  Ruler,
  Sliders,
} from 'lucide-react';
import type {
  CasingCategory,
  CasingProfile,
  CasingStyle,
  CasingTheme,
  DetectedButton,
  DetectedHardware,
  OledTint,
} from './types/hardware';
import {
  detectHardwareFromDiagram,
  generateCasingLayout,
  parseDiagramJson,
} from './engine/diagramParser';
import {
  CASING_CATALOG,
  autoSelectCasingProfile,
  getBoardPhysicalSpec,
  getCasingProfileById,
} from './engine/casingCatalog';
import { CUSTOM_CASING_TEMPLATES } from './engine/customCasingParser';
import { compileArduinoSketch } from './engine/arduinoTranspiler';
import {
  SimulationAbortedError,
  VirtualArduinoRuntime,
  type HardwareTelemetry,
} from './engine/virtualHardware';
import { PRESET_PROJECTS } from './engine/presets';
import { TopHeader, type WorkspaceTab } from './components/TopHeader';
import { CasingRenderer } from './components/CasingRenderer';
import { Enclosure3DViewport } from './components/Enclosure3DViewport';
import { InteractiveControlsDock } from './components/InteractiveControlsDock';
import { SourceEditorPanel } from './components/SourceEditorPanel';
import { CasingSpecPanel } from './components/CasingSpecPanel';
import { CustomCasingEditor } from './components/CustomCasingEditor';

const CASING_CATEGORIES: Array<{ id: 'all' | CasingCategory; label: string }> = [
  { id: 'all', label: `All (${CASING_CATALOG.length})` },
  { id: 'handheld', label: 'Handheld' },
  { id: 'tactical', label: 'Tactical' },
  { id: 'lab', label: 'Lab' },
  { id: 'retro', label: 'Retro' },
];

const CASING_THEMES: Array<{ id: CasingTheme; label: string; swatch: string }> = [
  { id: 'cyber-orange', label: 'Cyber Orange', swatch: '#ff7315' },
  { id: 'obsidian', label: 'Obsidian', swatch: '#1e2430' },
  { id: 'retro-indigo', label: 'Retro Indigo', swatch: '#4c45b2' },
  { id: 'atomic-smoke', label: 'Smoke Clear', swatch: '#475569' },
  { id: 'tactical-olive', label: 'Field Olive', swatch: '#495443' },
  { id: 'cyber-yellow', label: 'Cyber Yellow', swatch: '#eab308' },
  { id: 'tactical-orange', label: 'Tactical Orange', swatch: '#ea580c' },
  { id: 'slate-pro', label: 'Slate Pro', swatch: '#475569' },
];

const OLED_TINTS: Array<{ id: OledTint; label: string; dot: string }> = [
  { id: 'flipper-amber', label: 'Flipper Amber', dot: '#ff9224' },
  { id: 'ice-white', label: 'Ice White', dot: '#e8f4ff' },
  { id: 'phosphor-cyan', label: 'Cyan', dot: '#38e4ff' },
  { id: 'matrix-green', label: 'Matrix Green', dot: '#4af584' },
];

function extractDefaultSensors(hw: DetectedHardware): Record<string, number> {
  const next: Record<string, number> = {
    'hc-sr04': 42,
    'dht-temp': 26,
    'dht-hum': 58,
    'ds18b20-temp': 28.5,
  };
  for (const s of hw.sensors) {
    if (s.kind === 'hc-sr04') {
      next['hc-sr04'] = s.defaultValue;
    } else if (s.kind === 'dht22' || s.kind === 'dht11') {
      next['dht-temp'] = s.defaultValue;
      next['dht-hum'] = s.secondaryDefault ?? 58;
    } else if (s.kind === 'ds18b20') {
      next['ds18b20-temp'] = s.defaultValue;
    } else {
      next[s.id] = s.defaultValue;
    }
  }
  return next;
}

function extractDefaultPots(hw: DetectedHardware): Record<string, number> {
  const next: Record<string, number> = {};
  for (const pot of hw.potentiometers) {
    const level = pot.defaultLevel !== undefined ? pot.defaultLevel : 50;
    next[pot.pin] = Math.round((level / 100) * hw.adcMax);
  }
  return next;
}

export default function App() {
  const initialPreset = PRESET_PROJECTS[0];

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('simulator');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [diagramJson, setDiagramJson] = useState<string>(initialPreset.diagramJson);
  const [sketchIno, setSketchIno] = useState<string>(initialPreset.sketchIno);

  const [casingModelId, setCasingModelId] = useState<string>(
    initialPreset.defaultModelId ?? 'flipper-zero-cyber',
  );
  const [customCasingCode, setCustomCasingCode] = useState<string>(
    CUSTOM_CASING_TEMPLATES[0].code,
  );
  const [customCasingProfile, setCustomCasingProfile] = useState<CasingProfile | null>(null);
  const [sidebarShellMode, setSidebarShellMode] = useState<'catalog' | 'custom'>('catalog');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CasingCategory>('all');
  const [casingStyle, setCasingStyle] = useState<CasingStyle>(
    initialPreset.defaultStyle ?? 'flipper',
  );
  const [casingTheme, setCasingTheme] = useState<CasingTheme>(
    initialPreset.defaultTheme ?? 'cyber-orange',
  );
  const [oledTint, setOledTint] = useState<OledTint>('flipper-amber');
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [powered, setPowered] = useState<boolean>(true);
  const cinematicRequestRef = useRef<{ start: () => void } | null>(null);
  const [muted, setMuted] = useState<boolean>(false);

  const [compileError, setCompileError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [pressedButtons, setPressedButtons] = useState<Record<string, boolean>>({});
  const [potValues, setPotValues] = useState<Record<string, number>>({ A0: 512 });
  const [switchValues, setSwitchValues] = useState<Record<string, boolean>>({});
  const [sensorValues, setSensorValues] = useState<Record<string, number>>({
    'hc-sr04': 42,
    'dht-temp': 26,
    'dht-hum': 58,
    'ds18b20-temp': 28.5,
  });

  // Parse diagram hardware deterministically
  const parsedState = useMemo<{
    hardware: DetectedHardware | null;
    error: string | null;
  }>(() => {
    try {
      const hw = detectHardwareFromDiagram(diagramJson, sketchIno);
      return { hardware: hw, error: null };
    } catch (err) {
      return {
        hardware: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [diagramJson, sketchIno]);

  const hardware = parsedState.hardware;
  const activeProfile = useMemo(
    () => customCasingProfile ?? getCasingProfileById(casingModelId),
    [customCasingProfile, casingModelId],
  );
  const layout = useMemo(
    () => (hardware ? generateCasingLayout(hardware, activeProfile) : null),
    [hardware, activeProfile],
  );

  const filteredCasings = useMemo(() => {
    if (categoryFilter === 'all') return CASING_CATALOG;
    return CASING_CATALOG.filter((c) => c.category === categoryFilter);
  }, [categoryFilter]);

  // Runtime & Telemetry
  const runtimeRef = useRef<VirtualArduinoRuntime | null>(null);
  const rafQueuedRef = useRef<boolean>(false);

  if (!runtimeRef.current) {
    runtimeRef.current = new VirtualArduinoRuntime({
      boardFamily: 'arduino-uno',
      oledWidth: 128,
      oledHeight: 64,
      lcdCols: 16,
      lcdRows: 2,
      muted: false,
    });
  }

  const [telemetry, setTelemetry] = useState<HardwareTelemetry>(() =>
    runtimeRef.current!.getTelemetry(),
  );

  const syncTelemetry = useCallback(() => {
    if (rafQueuedRef.current) return;
    rafQueuedRef.current = true;
    requestAnimationFrame(() => {
      rafQueuedRef.current = false;
      if (runtimeRef.current) {
        setTelemetry(runtimeRef.current.getTelemetry());
      }
    });
  }, []);

  const startSimulation = useCallback(
    (
      targetDiagram: string,
      targetSketch: string,
      shouldPowerOn = true,
      overrideSensors?: Record<string, number>,
      overridePots?: Record<string, number>,
    ) => {
      if (runtimeRef.current) {
        runtimeRef.current.abort();
      }

      let hw: DetectedHardware;
      try {
        hw = detectHardwareFromDiagram(targetDiagram, targetSketch);
      } catch (err) {
        setCompileError(err instanceof Error ? err.message : String(err));
        setIsRunning(false);
        return;
      }

      const disp = hw.displays[0];
      const neopixelDisp = hw.displays.find((d) => d.kind.startsWith('neopixel'));
      const rt = new VirtualArduinoRuntime({
        boardFamily: hw.boardFamily,
        oledWidth:
          disp &&
          (disp.kind.startsWith('oled') ||
            disp.kind === 'sh1106-128x64' ||
            disp.kind === 'nokia5110-84x48')
            ? disp.cols
            : 128,
        oledHeight:
          disp &&
          (disp.kind.startsWith('oled') ||
            disp.kind === 'sh1106-128x64' ||
            disp.kind === 'nokia5110-84x48')
            ? disp.rows
            : 64,
        lcdCols: disp && disp.kind.startsWith('lcd') ? disp.cols : 16,
        lcdRows: disp && disp.kind.startsWith('lcd') ? disp.rows : 2,
        neopixelCount: neopixelDisp?.count ?? 16,
        muted,
        onChange: syncTelemetry,
      });

      const activePots = overridePots ?? potValues;
      for (const btn of hw.buttons) {
        rt.setExternalInput(btn.pin, btn.activeLow ? 1 : 0);
      }
      for (const pot of hw.potentiometers) {
        const defaultPot =
          pot.defaultLevel !== undefined
            ? Math.round((pot.defaultLevel / 100) * hw.adcMax)
            : Math.round(hw.adcMax / 2);
        rt.setAnalogInput(pot.pin, activePots[pot.pin] ?? defaultPot);
      }
      for (const sw of hw.switches) {
        const on = Boolean(switchValues[sw.pin]);
        rt.setExternalInput(sw.pin, sw.activeLow ? (on ? 0 : 1) : on ? 1 : 0);
      }

      const activeSensors = overrideSensors ?? sensorValues;
      Object.entries(activeSensors).forEach(([k, v]) => {
        rt.setSensorValue(k, v);
      });

      runtimeRef.current = rt;
      setPressedButtons({});

      if (!shouldPowerOn) {
        setIsRunning(false);
        setTelemetry(rt.getTelemetry());
        return;
      }

      try {
        const compiled = compileArduinoSketch(targetSketch);
        setCompileError(null);
        setIsRunning(true);
        setTelemetry(rt.getTelemetry());

        void compiled
          .run(rt)
          .catch((err) => {
            if (err instanceof SimulationAbortedError) return;
            setCompileError(
              `Runtime error: ${err instanceof Error ? err.message : String(err)}`,
            );
            setIsRunning(false);
          })
          .finally(() => {
            if (runtimeRef.current === rt) {
              setTelemetry(rt.getTelemetry());
            }
          });
      } catch (err) {
        setCompileError(err instanceof Error ? err.message : String(err));
        setIsRunning(false);
      }
    },
    [muted, potValues, switchValues, sensorValues, syncTelemetry],
  );

  // Boot initial simulation on mount
  useEffect(() => {
    startSimulation(initialPreset.diagramJson, initialPreset.sketchIno, true);
    return () => {
      runtimeRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    runtimeRef.current?.setMuted(muted);
  }, [muted]);

  const handleDiagramChange = useCallback((nextDiagramText: string) => {
    setDiagramJson(nextDiagramText);
    try {
      const parsed = parseDiagramJson(nextDiagramText);
      if (parsed.embeddedSketch && parsed.embeddedSketch.trim().length > 0) {
        setSketchIno(parsed.embeddedSketch);
      }
    } catch {
      // Let live validator display JSON error
    }
  }, []);

  const handleSelectCasingModel = (modelId: string) => {
    const profile = getCasingProfileById(modelId);
    setCustomCasingProfile(null);
    setCasingModelId(profile.id);
    setCasingStyle(profile.styleGroup);
  };

  const handleApplyCustomCasing = (profile: CasingProfile) => {
    setCustomCasingProfile(profile);
    setCasingStyle(profile.styleGroup);
    setActiveTab('simulator');
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = PRESET_PROJECTS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setDiagramJson(preset.diagramJson);
    setSketchIno(preset.sketchIno);
    setCustomCasingProfile(null);

    let nextSensors = sensorValues;
    let nextPots = potValues;
    let recommendedModel = preset.defaultModelId;
    try {
      const hw = detectHardwareFromDiagram(preset.diagramJson, preset.sketchIno);
      nextSensors = extractDefaultSensors(hw);
      nextPots = extractDefaultPots(hw);
      setSensorValues(nextSensors);
      setPotValues(nextPots);
      if (!recommendedModel) {
        recommendedModel = autoSelectCasingProfile(hw).id;
      }
    } catch {
      // Fallback below
    }

    if (recommendedModel) {
      const profile = getCasingProfileById(recommendedModel);
      setCasingModelId(profile.id);
      setCasingStyle(profile.styleGroup);
    } else if (preset.defaultStyle) {
      setCasingStyle(preset.defaultStyle);
    }
    if (preset.defaultTheme) setCasingTheme(preset.defaultTheme);
    setPowered(true);
    startSimulation(preset.diagramJson, preset.sketchIno, true, nextSensors, nextPots);
  };

  const handleBuildAndRun = (autoPickCasing = false) => {
    runtimeRef.current?.unlockAudio();
    if (parsedState.error) {
      setCompileError(parsedState.error);
      return;
    }
    let nextSensors = sensorValues;
    let nextPots = potValues;
    if (hardware) {
      nextSensors = extractDefaultSensors(hardware);
      nextPots = extractDefaultPots(hardware);
      setSensorValues(nextSensors);
      setPotValues(nextPots);
      if (autoPickCasing) {
        setCustomCasingProfile(null);
        const autoProfile = autoSelectCasingProfile(hardware);
        setCasingModelId(autoProfile.id);
        setCasingStyle(autoProfile.styleGroup);
      }
    }
    setPowered(true);
    setActiveTab('simulator');
    startSimulation(diagramJson, sketchIno, true, nextSensors, nextPots);
  };

  const handleTogglePower = () => {
    runtimeRef.current?.unlockAudio();
    const nextPowered = !powered;
    setPowered(nextPowered);
    startSimulation(diagramJson, sketchIno, nextPowered);
  };

  const handleButtonPressChange = useCallback((btn: DetectedButton, isDown: boolean) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.unlockAudio();
    const signalLevel = isDown ? (btn.activeLow ? 0 : 1) : btn.activeLow ? 1 : 0;
    rt.setExternalInput(btn.pin, signalLevel);
    setPressedButtons((prev) => {
      if (Boolean(prev[btn.id]) === isDown) return prev;
      return { ...prev, [btn.id]: isDown };
    });
  }, []);

  const handlePotChange = useCallback((pin: string, value: number) => {
    setPotValues((prev) => ({ ...prev, [pin]: value }));
    runtimeRef.current?.setAnalogInput(pin, value);
  }, []);

  const handleSwitchToggle = useCallback((pin: string, activeLow: boolean) => {
    setSwitchValues((prev) => {
      const next = !prev[pin];
      runtimeRef.current?.setExternalInput(
        pin,
        activeLow ? (next ? 0 : 1) : next ? 1 : 0,
      );
      return { ...prev, [pin]: next };
    });
  }, []);

  const handleKeypadPress = useCallback((key: string) => {
    runtimeRef.current?.unlockAudio();
    runtimeRef.current?.enqueueKeypadKey(key);
  }, []);

  const handleSensorChange = useCallback((key: string, value: number) => {
    setSensorValues((prev) => ({ ...prev, [key]: value }));
    runtimeRef.current?.setSensorValue(key, value);
  }, []);

  useEffect(() => {
    if (activeTab !== 'simulator' || !hardware) return;

    const findButtonForKey = (key: string): DetectedButton | undefined => {
      const k = key.toLowerCase();
      return hardware.buttons.find((btn) => {
        if (btn.keyHint && btn.keyHint.toLowerCase() === k) return true;
        if (btn.role === 'ok' && (key === ' ' || key === 'Enter')) return true;
        if (btn.role === 'back' && (key === 'Escape' || key === 'Backspace')) return true;
        return false;
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (e.repeat) return;
      const btn = findButtonForKey(e.key);
      if (btn) {
        if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
        handleButtonPressChange(btn, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      const btn = findButtonForKey(e.key);
      if (btn) {
        handleButtonPressChange(btn, false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeTab, hardware, handleButtonPressChange]);

  const activeError = compileError || parsedState.error;
  const boardSpec = hardware ? getBoardPhysicalSpec(hardware.boardFamily) : null;
  const activePreset = PRESET_PROJECTS.find((p) => p.id === activePresetId);

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D11] text-slate-100 pb-14 md:pb-0">
      <TopHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onFlashAndBuild={() => handleBuildAndRun(false)}
        isRunning={isRunning}
        casingCount={CASING_CATALOG.length}
      />

      {activeTab === 'simulator' && (
        <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Desktop Left Parameter & 44-Casing Sidebar */}
          <aside className="hidden lg:flex w-[328px] shrink-0 border-r border-slate-800/80 bg-[#0F1218] p-4 flex-col gap-3.5 overflow-y-auto max-h-[calc(100vh-3.5rem)]">
            {/* Project Presets */}
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300 tracking-wide uppercase">
                  Projects
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('source')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 cursor-pointer"
                >
                  <Upload className="w-3 h-3" aria-hidden="true" />
                  Import Code
                </button>
              </div>
              <div className="flex flex-col gap-1.5 max-h-[168px] overflow-y-auto pr-1">
                {PRESET_PROJECTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`preset-${p.id}`}
                    onClick={() => handleSelectPreset(p.id)}
                    className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      activePresetId === p.id
                        ? 'bg-orange-500/12 border-orange-500/60 text-slate-50'
                        : 'bg-[#141821] border-slate-800/90 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{p.name}</span>
                      {p.boardBadge && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 shrink-0">
                          {p.boardBadge}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {p.description}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 44 Shell Library OR Custom Code Toggle */}
            <section className="flex flex-col gap-2 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-[#0B0E14] border border-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setSidebarShellMode('catalog')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      sidebarShellMode === 'catalog'
                        ? 'bg-orange-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {CASING_CATALOG.length} Shells
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidebarShellMode('custom')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      sidebarShellMode === 'custom'
                        ? 'bg-orange-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Custom Code
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('casings')}
                  className="text-[11px] font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  Full Gallery
                </button>
              </div>

              {sidebarShellMode === 'catalog' ? (
                <>
                  <div className="flex flex-wrap gap-1">
                    {CASING_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`cat-${cat.id}`}
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          categoryFilter === cat.id
                            ? 'bg-orange-500 text-slate-950 border-orange-400 font-semibold'
                            : 'bg-[#141821] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div
                    data-testid="casing-catalog-list"
                    className="grid grid-cols-1 gap-1.5 max-h-[205px] overflow-y-auto pr-1"
                  >
                    {filteredCasings.map((c) => {
                      const selected = !customCasingProfile && c.id === activeProfile.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          data-testid={`casing-opt-${c.id}`}
                          onClick={() => handleSelectCasingModel(c.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-center gap-2.5 ${
                            selected
                              ? 'bg-orange-500/14 border-orange-500/70 text-slate-50'
                              : 'bg-[#141821] border-slate-800/80 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-md border border-white/20 shrink-0 relative overflow-hidden"
                            style={{ backgroundColor: c.baseColor }}
                          >
                            <span
                              className="absolute bottom-0 right-0 w-2.5 h-2.5"
                              style={{ backgroundColor: c.accentColor }}
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-medium truncate">{c.name}</span>
                              <span className="text-[10px] font-mono text-slate-500 uppercase shrink-0">
                                {c.geometryKind.split('-')[0]}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {c.tagline}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <CustomCasingEditor
                  code={customCasingCode}
                  onChange={setCustomCasingCode}
                  onApplyCustom={handleApplyCustomCasing}
                  onResetToCatalog={() => setCustomCasingProfile(null)}
                  isCustomActive={Boolean(customCasingProfile)}
                  compact
                />
              )}
            </section>

            {/* 2D Material Swatches */}
            {viewMode === '2d' && (
              <section className="flex flex-col gap-2 pt-3 border-t border-slate-800/80">
                <h2 className="text-xs font-semibold text-slate-300 tracking-wide uppercase">
                  2D Shell Material
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {CASING_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      aria-label={`Select ${th.label} shell`}
                      onClick={() => {
                        if (casingStyle === 'translucent') setCasingStyle('flipper');
                        setCasingTheme(th.id);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                        casingTheme === th.id && casingStyle !== 'translucent'
                          ? 'border-orange-500 bg-slate-800/80 text-slate-100'
                          : 'border-slate-800 bg-[#141821] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: th.swatch }}
                      />
                      <span>{th.label}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* OLED Backlight Tint */}
            {hardware?.displays[0]?.kind.startsWith('oled') && (
              <section className="flex flex-col gap-2 pt-3 border-t border-slate-800/80">
                <h2 className="text-xs font-semibold text-slate-300 tracking-wide uppercase">
                  OLED Phosphor
                </h2>
                <div className="grid grid-cols-2 gap-1.5">
                  {OLED_TINTS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setOledTint(t.id)}
                      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs border transition-colors cursor-pointer ${
                        oledTint === t.id
                          ? 'border-orange-500/70 bg-orange-500/10 text-slate-100'
                          : 'border-slate-800 bg-[#141821] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: t.dot }}
                      />
                      <span className="truncate">{t.label}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Device Controls */}
            <section className="flex flex-col gap-2 pt-3 border-t border-slate-800/80">
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  data-testid="toggle-xray"
                  onClick={() => setXrayMode((v) => !v)}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    xrayMode
                      ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                      : 'bg-[#141821] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {xrayMode ? (
                      <Eye className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    )}
                    X-Ray Internals
                  </span>
                  <span className="font-mono text-[11px]">
                    {xrayMode ? 'OPEN' : 'SEALED'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePower}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      powered
                        ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#141821] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    {powered ? 'Power On' : 'Power Off'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      !muted
                        ? 'bg-[#141821] border-slate-800 text-slate-200 hover:border-slate-700'
                        : 'bg-rose-500/12 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {muted ? 'Muted' : 'Audio On'}
                  </button>
                </div>
              </div>
            </section>

            {/* Auto-Casing Hardware Map */}
            {hardware && layout && (
              <section className="flex flex-col gap-1.5 pt-3 border-t border-slate-800/80 text-xs">
                <div className="flex items-center justify-between text-slate-300 font-semibold">
                  <span className="inline-flex items-center gap-1.5 uppercase tracking-wide">
                    <Layers className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
                    Hardware Map
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {layout.widthMm}×{layout.heightMm}mm
                  </span>
                </div>
                <div className="space-y-1.5 text-[11px] text-slate-400 font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0">Display</span>
                    <span className="text-slate-200 truncate text-right">
                      {hardware.displays[0]?.kind ?? 'Headless'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0">Panel I/O</span>
                    <span className="text-slate-200 truncate text-right">
                      {hardware.buttons.length} btn
                      {hardware.keypads.length > 0 ? ` · ${hardware.keypads[0].kind}` : ''}
                      {hardware.potentiometers.length > 0
                        ? ` · ${hardware.potentiometers.length} pot`
                        : ''}
                      {hardware.leds.length > 0 ? ` · ${hardware.leds.length} led` : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0">Ports</span>
                    <span className="text-cyan-300 inline-flex items-center justify-end gap-1 min-w-0">
                      <Plug className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {layout.ports.map((p) => p.kind).join(' · ')}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0">MCU</span>
                    <span className="text-slate-200 inline-flex items-center justify-end gap-1 min-w-0">
                      <Cpu className="w-3 h-3 text-cyan-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {boardSpec?.label ?? hardware.boardType} ({hardware.wireCount}w)
                      </span>
                    </span>
                  </div>
                </div>
              </section>
            )}
          </aside>

          {/* Main Interactive 3D / 2D Casing Stage */}
          <section className="flex-1 studio-grid-bg relative flex flex-col items-center justify-start p-3 sm:p-4 md:p-6 overflow-y-auto lg:max-h-[calc(100vh-3.5rem)]">
            {activeError && (
              <div
                role="alert"
                className="max-w-[980px] w-full mb-3 flex items-start gap-2.5 p-3 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-mono"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1">{activeError}</div>
                <button
                  type="button"
                  onClick={() => setActiveTab('source')}
                  className="text-orange-300 underline shrink-0 cursor-pointer"
                >
                  Edit
                </button>
              </div>
            )}

            {/* Mobile Quick App Strip (shown on < lg so 3D Viewport stays immediately above the fold) */}
            <div className="lg:hidden max-w-[980px] w-full mb-2.5 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <label htmlFor="mobile-preset-select" className="sr-only">
                  Select Circuit Project
                </label>
                <select
                  id="mobile-preset-select"
                  value={activePresetId}
                  onChange={(e) => handleSelectPreset(e.target.value)}
                  className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[#12161f] border border-slate-800 text-xs font-medium text-slate-100 focus:outline-none focus:border-orange-500"
                >
                  {PRESET_PROJECTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.boardBadge ? `(${p.boardBadge})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setActiveTab('casings')}
                  className="min-h-[40px] px-3 rounded-lg bg-[#12161f] border border-slate-800 text-xs font-medium text-orange-300 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{activeProfile.name.split(' ')[0]}</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="cinematic-global-button"
                  onClick={() => cinematicRequestRef.current?.start()}
                  className="flex-1 min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer bg-orange-500/15 border-orange-500/60 text-orange-200 hover:bg-orange-500/25"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Cinematic</span>
                </button>
                <button
                  type="button"
                  onClick={() => setXrayMode((v) => !v)}
                  className={`flex-1 min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    xrayMode
                      ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                      : 'bg-[#12161f] border-slate-800 text-slate-300'
                  }`}
                >
                  {xrayMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{xrayMode ? 'X-Ray On' : 'X-Ray'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTogglePower}
                  className={`flex-1 min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    powered
                      ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#12161f] border-slate-800 text-slate-400'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{powered ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className={`flex-1 min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    !muted
                      ? 'bg-[#12161f] border-slate-800 text-slate-200'
                      : 'bg-rose-500/12 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{muted ? 'Muted' : 'Audio'}</span>
                </button>
              </div>
            </div>

            {hardware && layout && runtimeRef.current ? (
              <div className="max-w-[980px] w-full flex flex-col gap-3">
                {/* Stage Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-display text-sm sm:text-base font-bold text-slate-100 truncate">
                        {activePreset?.name ?? 'Custom Project'}
                      </h1>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#141923] border border-slate-800 text-orange-300 truncate max-w-[190px] sm:max-w-none">
                        {activeProfile.name}
                      </span>
                      {!layout.hasScreen && (
                        <span
                          data-testid="headless-badge"
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300"
                        >
                          HEADLESS
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 3D Shell / 2D Flat Stage Switch */}
                  <div className="inline-flex items-center rounded-lg bg-[#0F1218] border border-slate-800 p-0.5 shrink-0">
                    <button
                      type="button"
                      data-testid="view-mode-3d"
                      onClick={() => setViewMode('3d')}
                      className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        viewMode === '3d'
                          ? 'bg-orange-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>3D</span>
                    </button>
                    <button
                      type="button"
                      data-testid="view-mode-2d"
                      onClick={() => setViewMode('2d')}
                      className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        viewMode === '2d'
                          ? 'bg-orange-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>2D</span>
                    </button>
                  </div>
                </div>

                {/* Active Enclosure Viewport */}
                {viewMode === '3d' ? (
                  <Enclosure3DViewport
                    hardware={hardware}
                    layout={layout}
                    profile={activeProfile}
                    runtime={runtimeRef.current}
                    telemetry={telemetry}
                    oledTint={oledTint}
                    powered={powered}
                    xrayMode={xrayMode}
                    pressedButtons={pressedButtons}
                    potValues={potValues}
                    switchValues={switchValues}
                    onButtonPressChange={handleButtonPressChange}
                    onSwitchToggle={handleSwitchToggle}
                    onKeypadPress={handleKeypadPress}
                    cinematicRequestRef={cinematicRequestRef}
                  />
                ) : (
                  <div className="w-full flex flex-col items-center py-2 overflow-x-auto">
                    <CasingRenderer
                      hardware={hardware}
                      layout={layout}
                      runtime={runtimeRef.current}
                      telemetry={telemetry}
                      casingStyle={casingStyle}
                      casingTheme={casingTheme}
                      oledTint={oledTint}
                      powered={powered}
                      xrayMode={xrayMode}
                      pressedButtons={pressedButtons}
                      potValues={potValues}
                      switchValues={switchValues}
                      onButtonPressChange={handleButtonPressChange}
                      onPotChange={handlePotChange}
                      onSwitchToggle={handleSwitchToggle}
                    />
                  </div>
                )}

                {/* Physical Controls & Sensor Stimulus Dock */}
                <InteractiveControlsDock
                  hardware={hardware}
                  telemetry={telemetry}
                  powered={powered}
                  pressedButtons={pressedButtons}
                  potValues={potValues}
                  switchValues={switchValues}
                  sensorValues={sensorValues}
                  onButtonPressChange={handleButtonPressChange}
                  onPotChange={handlePotChange}
                  onSwitchToggle={handleSwitchToggle}
                  onKeypadPress={handleKeypadPress}
                  onSensorChange={handleSensorChange}
                />

                {/* Serial Monitor Output */}
                {telemetry.serialLines.length > 0 && (
                  <div className="w-full rounded-xl bg-[#0F1218] border border-slate-800 p-3">
                    <div className="text-[11px] font-medium text-slate-400 mb-1">
                      Serial Monitor
                    </div>
                    <pre className="text-xs font-mono text-emerald-300 max-h-24 overflow-y-auto leading-relaxed">
                      {telemetry.serialLines.join('\n')}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="max-w-md text-center p-6 rounded-xl bg-[#131720] border border-slate-800 mt-8">
                <p className="text-sm font-medium text-slate-200">
                  Invalid diagram.json schematic
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Open Code &amp; Diagram to inspect and fix the JSON.
                </p>
              </div>
            )}
          </section>
        </main>
      )}

      {activeTab === 'casings' && (
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1360px] w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 7 cols: Full 44-Casing Gallery */}
            <section className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-display text-lg font-bold text-slate-100">
                    3D Casing Gallery ({CASING_CATALOG.length} Distinct Shells)
                  </h1>
                  <p className="text-xs text-slate-400">
                    18 unique 3D geometries — tap any shell to wrap your live circuit
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CASING_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      categoryFilter === cat.id
                        ? 'bg-orange-500 text-slate-950 border-orange-400 font-semibold'
                        : 'bg-[#131720] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredCasings.map((c) => {
                  const selected = !customCasingProfile && c.id === activeProfile.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-testid={`gallery-casing-${c.id}`}
                      onClick={() => {
                        handleSelectCasingModel(c.id);
                        setActiveTab('simulator');
                      }}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 min-h-[68px] ${
                        selected
                          ? 'bg-orange-500/14 border-orange-500/70 text-slate-50'
                          : 'bg-[#131720] border-slate-800 text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-lg border border-white/20 shrink-0 relative overflow-hidden mt-0.5"
                        style={{ backgroundColor: c.baseColor }}
                      >
                        <span
                          className="absolute bottom-0 right-0 w-4 h-4"
                          style={{ backgroundColor: c.accentColor }}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-semibold text-xs truncate">{c.name}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/90 text-cyan-300 shrink-0">
                            {c.geometryKind}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                          {c.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right 5 cols: Custom Casing via Code + Schema Docs */}
            <section className="lg:col-span-5 flex flex-col gap-3 rounded-xl bg-[#131720] border border-slate-800 p-4 h-fit">
              <div>
                <h2 className="font-display text-base font-bold text-slate-100">
                  Custom Casing via Code
                </h2>
                <p className="text-xs text-slate-400">
                  Author custom shell dimensions, 3D geometry, materials, and engraved text
                </p>
              </div>
              <CustomCasingEditor
                code={customCasingCode}
                onChange={setCustomCasingCode}
                onApplyCustom={handleApplyCustomCasing}
                onResetToCatalog={() => setCustomCasingProfile(null)}
                isCustomActive={Boolean(customCasingProfile)}
              />
            </section>
          </div>
        </main>
      )}

      {activeTab === 'source' && (
        <main className="flex-1 overflow-y-auto">
          <SourceEditorPanel
            presets={PRESET_PROJECTS}
            activePresetId={activePresetId}
            diagramJson={diagramJson}
            sketchIno={sketchIno}
            hardware={hardware}
            compileError={activeError}
            onSelectPreset={handleSelectPreset}
            onDiagramChange={handleDiagramChange}
            onSketchChange={setSketchIno}
            onApplyAndRun={() => handleBuildAndRun(true)}
          />
        </main>
      )}

      {activeTab === 'blueprint' && hardware && layout && (
        <main className="flex-1 overflow-y-auto">
          <CasingSpecPanel
            hardware={hardware}
            layout={layout}
            profile={activeProfile}
          />
        </main>
      )}

      {/* Fixed Mobile Bottom App Navigation Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-14 bg-[#0E1117] border-t border-slate-800 z-40 grid grid-cols-4"
      >
        {(
          [
            { id: 'simulator', label: 'Shell', Icon: Box },
            { id: 'casings', label: 'Casings', Icon: Layers },
            { id: 'source', label: 'Code', Icon: Code2 },
            { id: 'blueprint', label: 'Blueprint', Icon: Ruler },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`mobile-nav-${id}`}
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-orange-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
