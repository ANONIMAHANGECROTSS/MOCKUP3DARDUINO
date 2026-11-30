export type CasingStyle = 'flipper' | 'handheld' | 'benchtop' | 'translucent';

export type CasingCategory =
  | 'handheld'
  | 'tactical'
  | 'lab'
  | 'retro';

export type CasingGeometryKind =
  | 'flipper-deck'
  | 'ergo-gamepad'
  | 'hex-pod'
  | 'octa-armor'
  | 'circular-gauge'
  | 'capsule-pill'
  | 'walkie-tower'
  | 'sloped-bench'
  | 'dual-tier-lab'
  | 'arcade-cab'
  | 'eurorack-3u'
  | 'din-rail-box'
  | 'split-clamshell'
  | 't-deck-split'
  | 'wall-hub'
  | 'crystal-prism'
  | 'keyfob-drop'
  | 'pendant-grip';

export type CasingTheme =
  | 'cyber-orange'
  | 'obsidian'
  | 'retro-indigo'
  | 'atomic-smoke'
  | 'tactical-olive'
  | 'cyber-yellow'
  | 'tactical-orange'
  | 'slate-pro';

export type OledTint = 'ice-white' | 'flipper-amber' | 'phosphor-cyan' | 'matrix-green';

export interface DiagramEndpoint {
  partId: string;
  pin: string;
}

export interface DiagramWire {
  id: string;
  from: DiagramEndpoint;
  to: DiagramEndpoint;
  color: string;
  points?: Array<{ x: number; y: number } | unknown>;
}

export interface DiagramPart {
  id: string;
  type: string;
  x: number;
  y: number;
  rotate?: number;
  flip?: boolean;
  color?: string;
  value?: string;
  level?: number;
  params?: Record<string, number | string | boolean>;
  attrs?: Record<string, string>;
}

export interface ParsedDiagram {
  version: number;
  editor: string;
  board: string;
  parts: DiagramPart[];
  wires: DiagramWire[];
  embeddedSketch?: string;
}

export type DisplayKind =
  | 'oled-128x64'
  | 'oled-128x32'
  | 'sh1106-128x64'
  | 'nokia5110-84x48'
  | 'ili9341-240x320'
  | 'lcd-1602'
  | 'lcd-2004'
  | '7segment'
  | '7segment-4'
  | 'tm1637'
  | 'max7219-8x8'
  | 'led-matrix-8x8'
  | 'neopixel'
  | 'neopixel-ring'
  | 'neopixel-matrix'
  | 'led-bar-graph';

export interface DetectedDisplay {
  id: string;
  kind: DisplayKind;
  cols: number;
  rows: number;
  interfaceType: 'i2c' | 'spi' | 'parallel' | 'single-wire' | 'direct';
  i2cAddr: number;
  pins: Record<string, string>;
  color?: string;
  count?: number;
}

export type ButtonRole =
  | 'power'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'ok'
  | 'back'
  | 'action';

export interface DetectedButton {
  id: string;
  label: string;
  shortLabel: string;
  role: ButtonRole;
  pin: string;
  activeLow: boolean;
  keyHint: string;
  color?: string;
}

export interface DetectedBuzzer {
  id: string;
  label: string;
  pin: string;
}

export interface DetectedLed {
  id: string;
  label: string;
  pin: string;
  color: string;
  activeHigh: boolean;
}

export interface DetectedRgbLed {
  id: string;
  label: string;
  rPin: string;
  gPin: string;
  bPin: string;
}

export interface DetectedPotentiometer {
  id: string;
  label: string;
  pin: string;
  isSlide?: boolean;
  defaultLevel?: number;
}

export interface DetectedSwitch {
  id: string;
  label: string;
  pin: string;
  activeLow: boolean;
  kind?: 'slide' | 'dip-8' | 'touch' | 'hall' | 'reed';
}

export interface DetectedServo {
  id: string;
  label: string;
  pin: string;
  kind?: 'servo' | 'stepper' | 'dc-motor' | 'relay' | 'laser';
  channels?: number | string[];
}

export interface DetectedKeypad {
  id: string;
  kind: '4x4' | '3x4' | '1x4';
  rowPins: string[];
  colPins: string[];
}

export interface DetectedJoystick {
  id: string;
  label: string;
  vertPin: string;
  horzPin: string;
  selPin: string;
}

export interface DetectedRotaryEncoder {
  id: string;
  label: string;
  clkPin: string;
  dtPin: string;
  swPin: string;
}

export type SensorKind =
  | 'hc-sr04'
  | 'dht22'
  | 'dht11'
  | 'ds18b20'
  | 'photoresistor'
  | 'ntc'
  | 'pir'
  | 'hc-sr505'
  | 'tilt'
  | 'gas'
  | 'mq135'
  | 'flame'
  | 'sound'
  | 'mpu6050'
  | 'ds1307'
  | 'bmp280'
  | 'bme280'
  | 'soil-moisture'
  | 'rain-sensor'
  | 'water-level'
  | 'ir-obstacle'
  | 'vibration'
  | 'heart-beat'
  | 'max6675'
  | 'ina219'
  | 'acs712'
  | 'hx711'
  | 'rfid-rc522'
  | 'adxl345'
  | 'hmc5883l'
  | 'generic';

export interface DetectedSensor {
  id: string;
  kind: SensorKind;
  label: string;
  unit: string;
  min: number;
  max: number;
  defaultValue: number;
  secondaryDefault?: number;
  secondaryLabel?: string;
  secondaryUnit?: string;
  isToggle?: boolean;
  pins: Record<string, string>;
}

export interface HiddenInternalPart {
  id: string;
  type: string;
  category: 'mcu' | 'passive' | 'wiring' | 'power' | 'ic';
}

export type BoardFamily =
  | 'arduino-uno'
  | 'arduino-nano'
  | 'arduino-mega'
  | 'esp32'
  | 'esp8266'
  | 'rpipico'
  | 'bluepill';

export interface DetectedHardware {
  boardPart: DiagramPart | null;
  boardType: string;
  boardFamily: BoardFamily;
  logicVoltage: 5 | 3.3;
  adcMax: 1023 | 4095;
  displays: DetectedDisplay[];
  buttons: DetectedButton[];
  buzzers: DetectedBuzzer[];
  leds: DetectedLed[];
  rgbLeds: DetectedRgbLed[];
  potentiometers: DetectedPotentiometer[];
  switches: DetectedSwitch[];
  servos: DetectedServo[];
  keypads: DetectedKeypad[];
  joysticks: DetectedJoystick[];
  encoders: DetectedRotaryEncoder[];
  sensors: DetectedSensor[];
  hiddenInternals: HiddenInternalPart[];
  wireCount: number;
  diagram: ParsedDiagram;
}

export interface CasingCutout {
  id: string;
  kind:
    | 'display'
    | 'button'
    | 'speaker'
    | 'led'
    | 'pot'
    | 'switch'
    | 'servo'
    | 'keypad'
    | 'sensor'
    | 'joystick'
    | 'encoder';
  label: string;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  shape: 'rect' | 'circle' | 'pill';
}

export interface CasingPortOpening {
  id: string;
  kind: 'usb-b' | 'usb-c' | 'micro-usb' | 'dc-jack' | 'ultrasonic' | 'vent' | 'servo-shaft' | 'sd-slot';
  label: string;
  edge: 'left' | 'right' | 'top' | 'bottom' | 'front';
  offsetMm: number;
  zMm: number;
  wMm: number;
  hMm: number;
}

export interface CasingLayoutSpec {
  recommendedStyle: CasingStyle;
  recommendedModelId: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  cornerRadiusMm: number;
  cutouts: CasingCutout[];
  ports: CasingPortOpening[];
  hasScreen: boolean;
  screenKind: DisplayKind | null;
}

export interface CustomCasingOverrides {
  widthMm?: number;
  heightMm?: number;
  depthMm?: number;
  wallMm?: number;
  cornerRadiusMm?: number;
  engravedTitle?: string;
  extraPorts?: CasingPortOpening[];
}

export interface CasingProfile {
  id: string;
  name: string;
  category: CasingCategory;
  styleGroup: CasingStyle;
  geometryKind: CasingGeometryKind;
  tagline: string;
  layoutMode: 'horizontal' | 'vertical' | 'wedge' | 'compact' | 'rack' | 'cube';
  baseColor: string;
  secondaryColor: string;
  accentColor: string;
  bezelColor: string;
  buttonColor: string;
  screwColor: string;
  roughness: number;
  metalness: number;
  opacity: number;
  clearcoat: number;
  isTranslucent: boolean;
  cornerRadiusMm: number;
  depthExtraMm: number;
  tiltDeg: number;
  hasRibs?: boolean;
  hasLanyard?: boolean;
  hasAntenna?: boolean;
  hasHandle?: boolean;
  hasRackEars?: boolean;
  hasCrank?: boolean;
  hasWoodTrim?: boolean;
  hasVisor?: boolean;
  hasBumpers?: boolean;
  hasBeltClip?: boolean;
  hasStandLegs?: boolean;
  hasSideVents?: boolean;
  customOverrides?: CustomCasingOverrides;
}

export interface HardwareProject {
  id: string;
  name: string;
  description: string;
  boardBadge?: string;
  diagramJson: string;
  sketchIno: string;
  defaultStyle?: CasingStyle;
  defaultModelId?: string;
  defaultTheme?: CasingTheme;
}
