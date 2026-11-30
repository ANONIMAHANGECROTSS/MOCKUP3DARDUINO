import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import type {
  CasingLayoutSpec,
  CasingStyle,
  CasingTheme,
  DetectedButton,
  DetectedHardware,
  OledTint,
} from '../types/hardware';
import type { HardwareTelemetry, VirtualArduinoRuntime } from '../engine/virtualHardware';
import { OledDisplay } from './OledDisplay';
import { LcdDisplay } from './LcdDisplay';
import { InternalXRayView } from './InternalXRayView';

interface CasingRendererProps {
  hardware: DetectedHardware;
  layout: CasingLayoutSpec;
  runtime: VirtualArduinoRuntime;
  telemetry: HardwareTelemetry;
  casingStyle: CasingStyle;
  casingTheme: CasingTheme;
  oledTint: OledTint;
  powered: boolean;
  xrayMode: boolean;
  pressedButtons: Record<string, boolean>;
  potValues: Record<string, number>;
  switchValues: Record<string, boolean>;
  onButtonPressChange: (btn: DetectedButton, isDown: boolean) => void;
  onPotChange: (pin: string, value: number) => void;
  onSwitchToggle: (pin: string, activeLow: boolean) => void;
}

interface ThemeTokens {
  shellBg: string;
  shellBorder: string;
  shellInnerShadow: string;
  faceplateBg: string;
  accentBg: string;
  accentText: string;
  textPrimary: string;
  textMuted: string;
  btnBg: string;
  btnText: string;
  btnBorder: string;
  screwColor: string;
  isTranslucent?: boolean;
}

const THEME_MAP: Record<CasingTheme, ThemeTokens> = {
  'cyber-orange': {
    shellBg: 'bg-gradient-to-b from-[#f1f3f6] via-[#e4e7ec] to-[#d5dae2]',
    shellBorder: 'border-[#b9c0cc]',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.72),inset_0_2px_2px_rgba(255,255,255,0.9),inset_0_-4px_10px_rgba(0,0,0,0.14)]',
    faceplateBg: 'bg-[#e7eaef]',
    accentBg: 'bg-[#ff7315]',
    accentText: 'text-[#ff7315]',
    textPrimary: 'text-slate-900',
    textMuted: 'text-slate-600',
    btnBg: 'bg-gradient-to-b from-[#ffffff] to-[#dfe4ec]',
    btnText: 'text-slate-900',
    btnBorder: 'border-slate-400/70',
    screwColor: '#94a3b8',
  },
  obsidian: {
    shellBg: 'bg-gradient-to-b from-[#232834] via-[#1b202a] to-[#131720]',
    shellBorder: 'border-slate-700/80',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.12),inset_0_-4px_10px_rgba(0,0,0,0.5)]',
    faceplateBg: 'bg-[#191d26]',
    accentBg: 'bg-orange-500',
    accentText: 'text-orange-400',
    textPrimary: 'text-slate-100',
    textMuted: 'text-slate-400',
    btnBg: 'bg-gradient-to-b from-[#303746] to-[#212631]',
    btnText: 'text-slate-100',
    btnBorder: 'border-slate-600/80',
    screwColor: '#475569',
  },
  'retro-indigo': {
    shellBg: 'bg-gradient-to-b from-[#4c45b2] via-[#3e379a] to-[#2f297d]',
    shellBorder: 'border-indigo-400/40',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.8),inset_0_2px_2px_rgba(255,255,255,0.22),inset_0_-4px_10px_rgba(0,0,0,0.4)]',
    faceplateBg: 'bg-[#362f8b]',
    accentBg: 'bg-amber-400',
    accentText: 'text-amber-300',
    textPrimary: 'text-indigo-50',
    textMuted: 'text-indigo-200/80',
    btnBg: 'bg-gradient-to-b from-[#e2e8f0] to-[#cbd5e1]',
    btnText: 'text-slate-900',
    btnBorder: 'border-indigo-950/50',
    screwColor: '#a5b4fc',
  },
  'atomic-smoke': {
    shellBg: 'bg-gradient-to-b from-slate-800/70 via-slate-900/75 to-slate-950/85 backdrop-blur-md',
    shellBorder: 'border-slate-500/40',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_2px_rgba(255,255,255,0.16)]',
    faceplateBg: 'bg-slate-900/40',
    accentBg: 'bg-cyan-400',
    accentText: 'text-cyan-300',
    textPrimary: 'text-slate-100',
    textMuted: 'text-slate-400',
    btnBg: 'bg-gradient-to-b from-slate-700/90 to-slate-800/95',
    btnText: 'text-slate-100',
    btnBorder: 'border-slate-500/60',
    screwColor: '#64748b',
    isTranslucent: true,
  },
  'tactical-olive': {
    shellBg: 'bg-gradient-to-b from-[#495443] via-[#3d4738] to-[#2e362a]',
    shellBorder: 'border-[#65735d]/70',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.82),inset_0_1px_1px_rgba(255,255,255,0.15),inset_0_-4px_10px_rgba(0,0,0,0.45)]',
    faceplateBg: 'bg-[#363f31]',
    accentBg: 'bg-[#d97706]',
    accentText: 'text-amber-400',
    textPrimary: 'text-stone-100',
    textMuted: 'text-stone-300/80',
    btnBg: 'bg-gradient-to-b from-[#d6d3c9] to-[#b8b3a6]',
    btnText: 'text-stone-900',
    btnBorder: 'border-stone-700/70',
    screwColor: '#a8a29e',
  },
  'cyber-yellow': {
    shellBg: 'bg-gradient-to-b from-[#f5f0d8] via-[#e8dfb0] to-[#d6cb8e]',
    shellBorder: 'border-[#b3a55e]/70',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.7),inset_0_2px_2px_rgba(255,255,255,0.85),inset_0_-4px_10px_rgba(0,0,0,0.18)]',
    faceplateBg: 'bg-[#eae2bd]',
    accentBg: 'bg-amber-500',
    accentText: 'text-amber-600',
    textPrimary: 'text-stone-900',
    textMuted: 'text-stone-600',
    btnBg: 'bg-gradient-to-b from-[#fbf7e3] to-[#e3dab2]',
    btnText: 'text-stone-900',
    btnBorder: 'border-amber-700/50',
    screwColor: '#b0a268',
  },
  'tactical-orange': {
    shellBg: 'bg-gradient-to-b from-[#3a3a3c] via-[#2b2b2d] to-[#1e1e20]',
    shellBorder: 'border-[#c2410c]/60',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.1),inset_0_-4px_10px_rgba(0,0,0,0.5)]',
    faceplateBg: 'bg-[#262628]',
    accentBg: 'bg-orange-600',
    accentText: 'text-orange-400',
    textPrimary: 'text-stone-100',
    textMuted: 'text-stone-400',
    btnBg: 'bg-gradient-to-b from-[#4a4a4d] to-[#353538]',
    btnText: 'text-stone-100',
    btnBorder: 'border-orange-800/70',
    screwColor: '#57534e',
  },
  'slate-pro': {
    shellBg: 'bg-gradient-to-b from-[#4b5563] via-[#39414d] to-[#272d36]',
    shellBorder: 'border-slate-500/50',
    shellInnerShadow:
      'shadow-[0_28px_60px_-15px_rgba(0,0,0,0.82),inset_0_1px_1px_rgba(255,255,255,0.14),inset_0_-4px_10px_rgba(0,0,0,0.42)]',
    faceplateBg: 'bg-[#333a45]',
    accentBg: 'bg-sky-400',
    accentText: 'text-sky-300',
    textPrimary: 'text-slate-100',
    textMuted: 'text-slate-400',
    btnBg: 'bg-gradient-to-b from-[#5b6572] to-[#434c58]',
    btnText: 'text-slate-100',
    btnBorder: 'border-slate-500/60',
    screwColor: '#64748b',
  },
};

const HexScrew: React.FC<{ color: string }> = ({ color }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="opacity-70">
    <circle cx="6" cy="6" r="5" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="0.9" />
    <polygon
      points="6,3 8.5,4.5 8.5,7.5 6,9 3.5,7.5 3.5,4.5"
      fill="rgba(0,0,0,0.45)"
    />
  </svg>
);

export const CasingRenderer: React.FC<CasingRendererProps> = ({
  hardware,
  layout,
  runtime,
  telemetry,
  casingStyle,
  casingTheme,
  oledTint,
  powered,
  xrayMode,
  pressedButtons,
  potValues,
  switchValues,
  onButtonPressChange,
  onPotChange,
  onSwitchToggle,
}) => {
  const effectiveTheme: CasingTheme =
    casingStyle === 'translucent' ? 'atomic-smoke' : casingTheme;
  const theme = THEME_MAP[effectiveTheme];
  const primaryDisplay = hardware.displays[0] ?? null;
  const [draggingPot, setDraggingPot] = useState<string | null>(null);

  const renderTactileButton = (btn: DetectedButton, variant: 'circle' | 'pill' | 'dpad' = 'circle') => {
    const isDown = Boolean(pressedButtons[btn.id]);
    const isPower = btn.role === 'power';
    const isOk = btn.role === 'ok';

    const sizeClass =
      variant === 'pill'
        ? 'h-9 px-3.5 rounded-full text-[11px] font-bold tracking-wide'
        : variant === 'dpad'
          ? 'w-11 h-11 rounded-xl text-sm font-bold'
          : isOk
            ? 'w-12 h-12 rounded-full text-xs font-bold'
            : 'w-10 h-10 rounded-full text-xs font-bold';

    const buttonSurface = isPower
      ? 'bg-gradient-to-b from-orange-400 to-orange-600 text-slate-950 border-orange-700'
      : isOk
        ? `${theme.accentBg} text-slate-950 border-black/30`
        : `${theme.btnBg} ${theme.btnText} ${theme.btnBorder}`;

    return (
      <div key={btn.id} className="flex flex-col items-center gap-1">
        <button
          type="button"
          data-testid={`casing-btn-${btn.id}`}
          aria-label={`Press ${btn.label} (Pin D${btn.pin}${btn.keyHint ? `, Key ${btn.keyHint}` : ''})`}
          onPointerDown={(e) => {
            e.preventDefault();
            onButtonPressChange(btn, true);
          }}
          onPointerUp={() => onButtonPressChange(btn, false)}
          onPointerLeave={() => {
            if (isDown) onButtonPressChange(btn, false);
          }}
          onPointerCancel={() => onButtonPressChange(btn, false)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              onButtonPressChange(btn, true);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              onButtonPressChange(btn, false);
            }
          }}
          className={`relative select-none border transition-transform duration-75 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${sizeClass} ${buttonSurface} ${
            isDown
              ? 'translate-y-[2px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.45)] brightness-95'
              : 'shadow-[0_4px_0_rgba(0,0,0,0.35),0_6px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-105'
          }`}
        >
          <span className="whitespace-nowrap">{btn.shortLabel}</span>
        </button>
        <span className={`text-[10px] font-mono ${theme.textMuted} select-none whitespace-nowrap`}>
          D{btn.pin}
          {btn.keyHint
            ? ` · ${btn.keyHint
                .replace('ArrowLeft', '←')
                .replace('ArrowRight', '→')
                .replace('ArrowUp', '↑')
                .replace('ArrowDown', '↓')
                .replace('Escape', 'Esc')}`
            : ''}
        </span>
      </div>
    );
  };

  const renderDisplayUnit = () => {
    if (!primaryDisplay) {
      return (
        <div className="rounded-xl p-4 bg-[#0e1117] border border-slate-800 text-center">
          <p className="text-xs font-mono text-slate-400">
            Headless Enclosure · No Screen in diagram.json
          </p>
        </div>
      );
    }
    if (primaryDisplay.kind === 'lcd-1602' || primaryDisplay.kind === 'lcd-2004') {
      return (
        <LcdDisplay
          lcd={runtime.lcd}
          version={telemetry.lcdVersion}
          powered={powered}
        />
      );
    }
    return (
      <OledDisplay
        oled={runtime.oled}
        version={telemetry.oledVersion}
        tint={oledTint}
        powered={powered}
      />
    );
  };

  const renderSpeakerGrille = () => {
    if (hardware.buzzers.length === 0) return null;
    return (
      <div
        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-black/20 border border-black/25"
        title={
          telemetry.buzzerActive
            ? `Buzzer active at ${telemetry.buzzerFreq} Hz`
            : 'Piezo Speaker Grille'
        }
      >
        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <span
              key={i}
              className={`w-1.5 h-1.5 rounded-full transition-colors duration-100 ${
                telemetry.buzzerActive ? 'bg-orange-400' : 'bg-black/65'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1 text-[10px] font-mono">
          <Volume2
            className={`w-3.5 h-3.5 ${
              telemetry.buzzerActive ? theme.accentText : theme.textMuted
            }`}
            aria-hidden="true"
          />
          <span className={theme.textMuted}>
            {telemetry.buzzerActive ? `${telemetry.buzzerFreq} Hz` : `D${hardware.buzzers[0].pin}`}
          </span>
        </div>
      </div>
    );
  };

  const renderIndicatorsAndAux = () => {
    const hasAux =
      hardware.leds.length > 0 ||
      hardware.potentiometers.length > 0 ||
      hardware.switches.length > 0 ||
      hardware.servos.length > 0;
    if (!hasAux) return null;

    return (
      <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-black/15">
        {hardware.leds.map((led) => {
          const pwm = powered ? telemetry.pwm[led.pin] ?? 0 : 0;
          const intensity = pwm / 255;
          const ledHex = led.color.startsWith('#')
            ? led.color
            : led.color === 'green'
              ? '#22c55e'
              : led.color === 'blue' || led.color === 'cyan'
                ? '#38bdf8'
                : led.color === 'yellow'
                  ? '#eab308'
                  : '#ef4444';

          return (
            <div key={led.id} className="flex items-center gap-2">
              <div
                data-testid={`casing-led-${led.id}`}
                data-lit={intensity > 0.2 ? 'true' : 'false'}
                className="w-4 h-4 rounded-full border border-black/50 transition-all duration-100"
                style={{
                  backgroundColor: intensity > 0.05 ? ledHex : '#1e293b',
                  opacity: intensity > 0.05 ? 0.35 + intensity * 0.65 : 0.45,
                  boxShadow:
                    intensity > 0.15
                      ? `0 0 ${Math.round(12 * intensity)}px ${ledHex}`
                      : 'inset 0 1px 2px rgba(0,0,0,0.6)',
                }}
              />
              <span className={`text-[11px] font-mono ${theme.textMuted}`}>
                {led.label} (D{led.pin})
              </span>
            </div>
          );
        })}

        {hardware.potentiometers.map((pot) => {
          const val = potValues[pot.pin] ?? 512;
          const deg = -135 + (val / 1023) * 270;
          return (
            <div key={pot.id} className="flex items-center gap-2.5">
              <div
                className="relative w-10 h-10 rounded-full bg-gradient-to-b from-slate-700 to-slate-900 border border-black/60 shadow-md flex items-center justify-center"
                title={`${pot.label}: ${val}`}
              >
                <div
                  className="w-full h-full flex items-start justify-center pt-1 transition-transform duration-75"
                  style={{ transform: `rotate(${deg}deg)` }}
                >
                  <span className="w-1 h-3 rounded-full bg-orange-400" />
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <label
                  htmlFor={`pot-${pot.id}`}
                  className={`text-[10px] font-mono ${theme.textMuted}`}
                >
                  {pot.label} ({pot.pin}): {val}
                </label>
                <input
                  id={`pot-${pot.id}`}
                  data-testid={`casing-pot-${pot.id}`}
                  type="range"
                  min={0}
                  max={1023}
                  value={val}
                  onChange={(e) => onPotChange(pot.pin, Number(e.target.value))}
                  onPointerDown={() => setDraggingPot(pot.id)}
                  onPointerUp={() => setDraggingPot(null)}
                  className={`w-24 accent-orange-500 cursor-pointer ${
                    draggingPot === pot.id ? 'opacity-100' : 'opacity-90'
                  }`}
                />
              </div>
            </div>
          );
        })}

        {hardware.switches.map((sw) => {
          const isOn = Boolean(switchValues[sw.pin]);
          return (
            <div key={sw.id} className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={isOn}
                aria-label={`Toggle ${sw.label}`}
                onClick={() => onSwitchToggle(sw.pin, sw.activeLow)}
                className={`w-10 h-5 rounded-full p-0.5 border border-black/40 transition-colors cursor-pointer ${
                  isOn ? 'bg-orange-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                    isOn ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className={`text-[11px] font-mono ${theme.textMuted}`}>
                {sw.label} (D{sw.pin})
              </span>
            </div>
          );
        })}

        {hardware.servos.map((servo) => {
          const angle = telemetry.servos[servo.pin] ?? 90;
          return (
            <div key={servo.id} className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-slate-900 border border-slate-600 relative flex items-center justify-center">
                <div
                  className="w-6 h-1.5 rounded-full bg-orange-400 origin-center transition-transform duration-100"
                  style={{ transform: `rotate(${angle - 90}deg)` }}
                />
              </div>
              <span className={`text-[11px] font-mono ${theme.textMuted}`}>
                {servo.label}: {angle}°
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // Partition buttons for Flipper / Handheld ergonomics
  const powerAndBackBtns = hardware.buttons.filter(
    (b) => b.role === 'power' || b.role === 'back',
  );
  const navAndActionBtns = hardware.buttons.filter(
    (b) => b.role !== 'power' && b.role !== 'back',
  );

  const isFlipper = casingStyle === 'flipper' || casingStyle === 'translucent';
  const isHandheld = casingStyle === 'handheld';
  const isBenchtop = casingStyle === 'benchtop';

  const shellRadius = isBenchtop
    ? 'rounded-2xl'
    : isHandheld
      ? 'rounded-[28px]'
      : 'rounded-[34px]';

  const shellWidth = isHandheld
    ? 'max-w-[440px] w-full'
    : isBenchtop
      ? 'max-w-[740px] w-full'
      : 'max-w-[760px] w-full';

  return (
    <div className="w-full flex flex-col items-center gap-4">
      {/* Main Physical Enclosure Body */}
      <div
        data-testid="hardware-casing"
        data-casing-style={casingStyle}
        data-casing-theme={effectiveTheme}
        className={`relative ${shellWidth} ${shellRadius} border-2 ${theme.shellBg} ${theme.shellBorder} ${theme.shellInnerShadow} p-5 md:p-6 transition-all duration-300`}
      >
        {/* Translucent PCB faint bleed-through for Atomic Smoke */}
        {theme.isTranslucent && !xrayMode && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded-[24px] opacity-20 overflow-hidden"
          >
            <InternalXRayView hardware={hardware} />
          </div>
        )}

        {/* Full X-Ray Cutaway Mode */}
        {xrayMode && <InternalXRayView hardware={hardware} />}

        {/* Top molded rim: screws, model engraving, lanyard slot */}
        <div className="relative z-10 flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <HexScrew color={theme.screwColor} />
            {isFlipper && (
              <div
                aria-hidden="true"
                className="w-6 h-2.5 rounded-full bg-black/35 border border-white/15 shadow-inner"
                title="Lanyard Slot"
              />
            )}
            <span className={`text-[11px] font-display font-bold tracking-wider uppercase ${theme.textMuted}`}>
              {hardware.boardType.replace(/^wokwi-/, '').toUpperCase()} · {layout.widthMm}×{layout.heightMm}mm
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {/* Power indicator light-pipe */}
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full transition-all ${
                  powered
                    ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                    : 'bg-slate-600'
                }`}
              />
              <span className={`text-[10px] font-mono ${theme.textMuted}`}>
                {powered ? 'PWR' : 'OFF'}
              </span>
            </div>
            <HexScrew color={theme.screwColor} />
          </div>
        </div>

        {/* Enclosure Faceplate Layout */}
        {isHandheld ? (
          /* VERTICAL / COMPACT POCKET HANDHELD LAYOUT */
          <div className="relative z-10 flex flex-col gap-5">
            {/* Upper Screen Bay */}
            <div className="w-full">{renderDisplayUnit()}</div>

            {/* Lower Control Deck */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3 flex-wrap">
                {navAndActionBtns.map((btn) => renderTactileButton(btn, 'dpad'))}
              </div>
              <div className="flex flex-col items-end gap-3">
                <div className="flex items-center gap-2">
                  {powerAndBackBtns.map((btn) => renderTactileButton(btn, 'pill'))}
                </div>
                {renderSpeakerGrille()}
              </div>
            </div>

            {renderIndicatorsAndAux()}
          </div>
        ) : (
          /* FLIPPER CYBERDECK / BENCHTOP LAB HORIZONTAL LAYOUT */
          <div className="relative z-10 flex flex-col gap-4">
            <div className="flex flex-col md:flex-row items-stretch gap-5">
              {/* Left Side: Recessed Display Window */}
              <div className="flex-1 min-w-[260px] flex flex-col justify-center">
                {renderDisplayUnit()}
              </div>

              {/* Right Side: Tactile Button Cluster & Speaker Grille */}
              {(hardware.buttons.length > 0 || hardware.buzzers.length > 0) && (
                <div
                  className={`md:w-[250px] shrink-0 rounded-2xl p-3.5 border border-black/15 flex flex-col justify-between gap-3 ${theme.faceplateBg} shadow-inner`}
                >
                  {/* Primary Directional / OK Pad */}
                  {navAndActionBtns.length > 0 && (
                    <div className="flex items-center justify-center gap-3 flex-wrap">
                      {navAndActionBtns.map((btn) =>
                        renderTactileButton(
                          btn,
                          btn.role === 'left' || btn.role === 'right' ? 'dpad' : 'circle',
                        ),
                      )}
                    </div>
                  )}

                  {/* Bottom Pill Keys (ON / BACK) + Speaker Grille */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/10">
                    <div className="flex items-center gap-2">
                      {powerAndBackBtns.map((btn) => renderTactileButton(btn, 'pill'))}
                    </div>
                    {renderSpeakerGrille()}
                  </div>
                </div>
              )}
            </div>

            {renderIndicatorsAndAux()}
          </div>
        )}

        {/* Bottom corner screws + rubber bumper accent */}
        <div className="relative z-10 flex items-center justify-between mt-4 pt-2 border-t border-black/10">
          <HexScrew color={theme.screwColor} />
          <div className="flex items-center gap-1.5">
            <span className={`w-8 h-1 rounded-full ${theme.accentBg} opacity-75`} />
            <span className={`text-[10px] font-mono ${theme.textMuted}`}>
              {hardware.wireCount} internal wires enclosed
            </span>
          </div>
          <HexScrew color={theme.screwColor} />
        </div>
      </div>
    </div>
  );
};
