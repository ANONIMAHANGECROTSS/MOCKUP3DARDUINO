import React from 'react';
import { Volume2 } from 'lucide-react';
import type {
  DetectedButton,
  DetectedHardware,
} from '../types/hardware';
import type { HardwareTelemetry } from '../engine/virtualHardware';

interface InteractiveControlsDockProps {
  hardware: DetectedHardware;
  telemetry: HardwareTelemetry;
  powered: boolean;
  pressedButtons: Record<string, boolean>;
  potValues: Record<string, number>;
  switchValues: Record<string, boolean>;
  sensorValues: Record<string, number>;
  onButtonPressChange: (btn: DetectedButton, isDown: boolean) => void;
  onPotChange: (pin: string, value: number) => void;
  onSwitchToggle: (pin: string, activeLow: boolean) => void;
  onKeypadPress: (key: string) => void;
  onSensorChange: (key: string, value: number) => void;
}

export const InteractiveControlsDock: React.FC<InteractiveControlsDockProps> = ({
  hardware,
  telemetry,
  powered,
  pressedButtons,
  potValues,
  switchValues,
  sensorValues,
  onButtonPressChange,
  onPotChange,
  onSwitchToggle,
  onKeypadPress,
  onSensorChange,
}) => {
  const hasAnything =
    hardware.buttons.length > 0 ||
    hardware.keypads.length > 0 ||
    hardware.potentiometers.length > 0 ||
    hardware.switches.length > 0 ||
    hardware.sensors.length > 0 ||
    hardware.buzzers.length > 0 ||
    hardware.servos.length > 0;

  if (!hasAnything) return null;

  return (
    <div className="w-full rounded-xl bg-[#0F1218] border border-slate-800/90 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
      {/* Tactile Quick-Press Buttons */}
      {hardware.buttons.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-[11px] font-mono text-slate-400 mr-0.5">Keys:</span>
          {hardware.buttons.map((btn) => {
            const isDown = Boolean(pressedButtons[btn.id]);
            const keyLabel = btn.keyHint
              ? btn.keyHint
                  .replace('ArrowLeft', '←')
                  .replace('ArrowRight', '→')
                  .replace('ArrowUp', '↑')
                  .replace('ArrowDown', '↓')
                  .replace('Escape', 'Esc')
              : '';
            return (
              <button
                key={btn.id}
                type="button"
                data-testid={`dock-btn-${btn.id}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  onButtonPressChange(btn, true);
                }}
                onPointerUp={() => onButtonPressChange(btn, false)}
                onPointerLeave={() => {
                  if (isDown) onButtonPressChange(btn, false);
                }}
                onPointerCancel={() => onButtonPressChange(btn, false)}
                className={`px-3 py-2 min-h-[40px] rounded-lg border text-xs font-mono font-semibold transition-all cursor-pointer select-none whitespace-nowrap ${
                  isDown
                    ? 'bg-orange-500 text-slate-950 border-orange-400 translate-y-[1px]'
                    : btn.role === 'power' || btn.role === 'ok'
                      ? 'bg-orange-500/15 text-orange-300 border-orange-500/50 hover:bg-orange-500/25'
                      : 'bg-[#151a24] text-slate-200 border-slate-700 hover:border-slate-500'
                }`}
              >
                {btn.shortLabel}
                {keyLabel && (
                  <span className="hidden sm:inline ml-1.5 text-[10px] opacity-70">[{keyLabel}]</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 4x4 / 3x4 Keypad Strip */}
      {hardware.keypads.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono text-slate-400">Keypad:</span>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
            {(hardware.keypads[0].kind === '3x4'
              ? ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']
              : ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D']
            ).map((k) => (
              <button
                key={k}
                type="button"
                data-testid={`dock-kp-${k}`}
                onClick={() => onKeypadPress(k)}
                className="w-9 h-9 sm:w-8 sm:h-8 rounded bg-[#161b26] hover:bg-orange-500 hover:text-slate-950 border border-slate-700 text-xs font-mono font-bold text-slate-200 transition-colors cursor-pointer"
              >
                {k}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Potentiometers & Switches */}
      {(hardware.potentiometers.length > 0 || hardware.switches.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          {hardware.potentiometers.map((pot) => {
            const defaultVal =
              pot.defaultLevel !== undefined
                ? Math.round((pot.defaultLevel / 100) * hardware.adcMax)
                : Math.round(hardware.adcMax / 2);
            const val = potValues[pot.pin] ?? defaultVal;
            return (
              <div key={pot.id} className="flex items-center gap-2 min-h-[36px]">
                <label
                  htmlFor={`dock-pot-${pot.id}`}
                  className="text-[11px] font-mono text-slate-300 whitespace-nowrap"
                >
                  {pot.label} ({pot.pin}): <span className="text-orange-300">{val}</span>
                </label>
                <input
                  id={`dock-pot-${pot.id}`}
                  data-testid={`dock-pot-${pot.id}`}
                  type="range"
                  min={0}
                  max={hardware.adcMax}
                  value={val}
                  onChange={(e) => onPotChange(pot.pin, Number(e.target.value))}
                  className="w-24 sm:w-28 accent-orange-500 cursor-pointer"
                />
              </div>
            );
          })}

          {hardware.switches.map((sw) => {
            const isOn = Boolean(switchValues[sw.pin]);
            return (
              <button
                key={sw.id}
                type="button"
                onClick={() => onSwitchToggle(sw.pin, sw.activeLow)}
                className={`px-3 py-1.5 min-h-[36px] rounded-md border text-[11px] font-mono cursor-pointer ${
                  isOn
                    ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                    : 'bg-[#151a24] border-slate-700 text-slate-400'
                }`}
              >
                {sw.label}: {isOn ? 'ON' : 'OFF'}
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Circzy Sensor Toolbar (HC-SR04 cm, DHT22 temp/hum, LDR lux, PIR toggle) */}
      {hardware.sensors.length > 0 && (
        <div className="flex flex-wrap items-center gap-4">
          {hardware.sensors.map((sensor) => {
            if (sensor.kind === 'hc-sr04') {
              const val = sensorValues['hc-sr04'] ?? sensor.defaultValue;
              return (
                <div key={sensor.id} className="flex items-center gap-2.5">
                  <label
                    htmlFor={`sensor-${sensor.id}`}
                    className="text-[11px] font-mono text-slate-300 whitespace-nowrap"
                  >
                    Ultrasonic: <span className="text-cyan-300 font-semibold">{val} cm</span>
                  </label>
                  <input
                    id={`sensor-${sensor.id}`}
                    data-testid={`sensor-${sensor.id}`}
                    type="range"
                    min={sensor.min}
                    max={sensor.max}
                    value={val}
                    onChange={(e) => onSensorChange('hc-sr04', Number(e.target.value))}
                    className="w-28 accent-cyan-400 cursor-pointer"
                  />
                </div>
              );
            }
            if (sensor.kind === 'dht22' || sensor.kind === 'dht11') {
              const temp = sensorValues['dht-temp'] ?? sensor.defaultValue;
              const hum = sensorValues['dht-hum'] ?? (sensor.secondaryDefault ?? 58);
              return (
                <div key={sensor.id} className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`sensor-temp-${sensor.id}`}
                      className="text-[11px] font-mono text-slate-300 whitespace-nowrap"
                    >
                      Temp: <span className="text-orange-300">{temp}°C</span>
                    </label>
                    <input
                      id={`sensor-temp-${sensor.id}`}
                      type="range"
                      min={sensor.min}
                      max={sensor.max}
                      value={temp}
                      onChange={(e) => onSensorChange('dht-temp', Number(e.target.value))}
                      className="w-20 accent-orange-500 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`sensor-hum-${sensor.id}`}
                      className="text-[11px] font-mono text-slate-300 whitespace-nowrap"
                    >
                      Hum: <span className="text-cyan-300">{hum}%</span>
                    </label>
                    <input
                      id={`sensor-hum-${sensor.id}`}
                      type="range"
                      min={0}
                      max={100}
                      value={hum}
                      onChange={(e) => onSensorChange('dht-hum', Number(e.target.value))}
                      className="w-20 accent-cyan-400 cursor-pointer"
                    />
                  </div>
                </div>
              );
            }
            const sKey = sensor.kind === 'ds18b20' ? 'ds18b20-temp' : sensor.id;
            const val = sensorValues[sKey] ?? sensor.defaultValue;
            return (
              <div key={sensor.id} className="flex items-center gap-2">
                <label className="text-[11px] font-mono text-slate-300 whitespace-nowrap">
                  {sensor.label}: <span className="text-cyan-300">{val}{sensor.unit}</span>
                </label>
                <input
                  type="range"
                  min={sensor.min}
                  max={sensor.max}
                  value={val}
                  onChange={(e) => onSensorChange(sKey, Number(e.target.value))}
                  className="w-20 accent-cyan-400 cursor-pointer"
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Telemetry Readouts (Buzzer + Servo) */}
      {(hardware.buzzers.length > 0 || hardware.servos.length > 0) && (
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
          {hardware.buzzers.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Volume2
                className={`w-3.5 h-3.5 ${
                  powered && telemetry.buzzerActive ? 'text-orange-400' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              {powered && telemetry.buzzerActive
                ? `${telemetry.buzzerFreq} Hz`
                : `SPKR D${hardware.buzzers[0].pin}`}
            </span>
          )}
          {hardware.servos.map((s) => (
            <span key={s.id} className="text-cyan-300">
              {s.label}: {telemetry.servos[s.pin] ?? 90}°
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
