import type {
  BoardFamily,
  ButtonRole,
  CasingCutout,
  CasingLayoutSpec,
  CasingProfile,
  CasingStyle,
  DetectedButton,
  DetectedBuzzer,
  DetectedDisplay,
  DetectedHardware,
  DetectedJoystick,
  DetectedKeypad,
  DetectedLed,
  DetectedPotentiometer,
  DetectedRgbLed,
  DetectedRotaryEncoder,
  DetectedSensor,
  DetectedServo,
  DetectedSwitch,
  DiagramPart,
  DiagramWire,
  HiddenInternalPart,
  ParsedDiagram,
} from '../types/hardware';
import {
  autoSelectCasingProfile,
  buildPortOpeningsForEnclosure,
} from './casingCatalog';

function normalizeType(rawType: string): string {
  return rawType.toLowerCase().replace(/^wokwi-/, '').replace(/^circzy-/, '');
}

function isBoardType(t: string): boolean {
  return (
    t.includes('arduino') ||
    t.includes('esp32') ||
    t.includes('esp8266') ||
    t.includes('nodemcu') ||
    t.includes('d1-mini') ||
    t.includes('d1_mini') ||
    t.includes('d1-uno32') ||
    t.includes('d1_uno32') ||
    t.includes('pi-pico') ||
    t.includes('rpipico') ||
    t.includes('pico') ||
    t.includes('bluepill') ||
    t.includes('stm32') ||
    t === 'uno' ||
    t === 'nano' ||
    t === 'mega'
  );
}

export function detectBoardFamily(boardTypeOrSlug: string): {
  family: BoardFamily;
  logicVoltage: 5 | 3.3;
  adcMax: 1023 | 4095;
} {
  const s = boardTypeOrSlug.toLowerCase();
  if (s.includes('mega')) {
    return { family: 'arduino-mega', logicVoltage: 5, adcMax: 1023 };
  }
  if (s.includes('nano')) {
    return { family: 'arduino-nano', logicVoltage: 5, adcMax: 1023 };
  }
  if (s.includes('esp32') || s.includes('d1-mini32') || s.includes('d1_mini32') || s.includes('d1-uno32') || s.includes('d1_uno32')) {
    return { family: 'esp32', logicVoltage: 3.3, adcMax: 4095 };
  }
  if (s.includes('esp8266') || s.includes('nodemcu') || s.includes('d1-mini') || s.includes('d1_mini')) {
    return { family: 'esp8266', logicVoltage: 3.3, adcMax: 1023 };
  }
  if (s.includes('pico') || s.includes('rp2040')) {
    return { family: 'rpipico', logicVoltage: 3.3, adcMax: 1023 };
  }
  if (s.includes('bluepill') || s.includes('stm32')) {
    return { family: 'bluepill', logicVoltage: 3.3, adcMax: 1023 };
  }
  return { family: 'arduino-uno', logicVoltage: 5, adcMax: 1023 };
}

function isGndPin(pin: string): boolean {
  const p = pin.toUpperCase();
  return p.startsWith('GND') || p === 'AGND' || p === 'VSS';
}

function isPowerPin(pin: string): boolean {
  const p = pin.toUpperCase();
  return (
    p === '5V' ||
    p === '3.3V' ||
    p === '3V3' ||
    p === 'VCC' ||
    p === 'VIN' ||
    p === 'VDD' ||
    p === 'VBUS' ||
    p === 'VSYS' ||
    p === 'V+' ||
    p === '+'
  );
}

const ESP8266_PIN_MAP: Record<string, string> = {
  D0: '16',
  D1: '5',
  D2: '4',
  D3: '0',
  D4: '2',
  D5: '14',
  D6: '12',
  D7: '13',
  D8: '15',
};

export function normalizeBoardPinName(pin: string, boardFamily?: BoardFamily): string {
  const clean = pin.trim().toUpperCase();
  if (clean === 'SVP' || clean === 'VP') return '36';
  if (clean === 'SVN' || clean === 'VN') return '39';
  if (clean === 'LED_BUILTIN') {
    if (boardFamily === 'bluepill') return 'PC13';
    if (boardFamily === 'esp32' || boardFamily === 'esp8266') return '2';
    if (boardFamily === 'rpipico') return '25';
    return '13';
  }
  if (boardFamily === 'esp8266' && ESP8266_PIN_MAP[clean]) {
    return clean; // Keep D1..D8 readable while runtime resolves both D1 & GPIO 5
  }
  if (/^GP\d+$/.test(clean)) return clean.slice(2); // Pico GP15 -> 15
  if (/^IO\d+$/.test(clean)) return clean.slice(2); // ESP32 IO21 -> 21
  if (boardFamily === 'esp32' && /^D\d+$/.test(clean)) return clean.slice(1); // DevKit V1 D21 -> 21
  if (/^D\d+$/.test(clean) && boardFamily !== 'esp8266') return clean.slice(1);
  if (/^A\d+$/.test(clean)) return clean;
  if (/^P[ABC]\d+$/.test(clean)) return clean; // STM32 PA0, PB12, PC13
  if (/^\d+$/.test(clean)) return clean;
  return clean;
}

function parseEndpointString(ep: string): { partId: string; pin: string } {
  const idx = ep.indexOf(':');
  if (idx === -1) return { partId: ep, pin: '' };
  return { partId: ep.slice(0, idx), pin: ep.slice(idx + 1) };
}

/**
 * Breadboard hole group key for Circzy/Wokwi breadboard conventions:
 * - Power rails: tp.12 / tn.5 / bp.1 / bn.8 -> rail:tp, rail:tn, rail:bp, rail:bn
 * - Columns: 17t.a..17t.e share net `col:17t`; 17b.f..17b.j share net `col:17b`
 */
function breadboardNetKey(partId: string, pin: string): string | null {
  const p = pin.trim().toLowerCase();
  const railMatch = /^(tp|tn|bp|bn)\./.exec(p);
  if (railMatch) return `${partId}:rail:${railMatch[1]}`;
  const colMatch = /^(\d+[tb])\.[a-j]$/.exec(p);
  if (colMatch) return `${partId}:col:${colMatch[1]}`;
  // Fallback e.g. 17t.c or 17.a
  const genericCol = /^(\d+[tb]?)\.[a-j]$/.exec(p);
  if (genericCol) return `${partId}:col:${genericCol[1]}`;
  return null;
}

export function parseDiagramJson(rawText: string): ParsedDiagram {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Invalid diagram.json syntax: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let embeddedSketch: string | undefined;
  let raw = parsed;
  if (
    parsed &&
    typeof parsed === 'object' &&
    parsed.diagram &&
    typeof parsed.diagram === 'object' &&
    !Array.isArray(parsed.parts)
  ) {
    raw = parsed.diagram as Record<string, unknown>;
    if (typeof parsed.sketch === 'string') {
      embeddedSketch = parsed.sketch;
    }
  }

  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.parts)) {
    throw new Error('diagram.json must contain a "parts" array.');
  }

  const parts: DiagramPart[] = raw.parts.map((p: Record<string, unknown>, idx: number) => ({
    id: String(p.id ?? `part_${idx}`),
    type: String(p.type ?? 'unknown'),
    x: Number(p.x ?? p.left ?? 0),
    y: Number(p.y ?? p.top ?? 0),
    rotate: p.rotate !== undefined ? Number(p.rotate) : 0,
    flip: Boolean(p.flip),
    color: p.color
      ? String(p.color)
      : p.attrs && typeof p.attrs === 'object' && 'color' in p.attrs
        ? String((p.attrs as Record<string, unknown>).color)
        : '',
    value: p.value ? String(p.value) : '',
    level: p.level !== undefined ? Number(p.level) : 0,
    attrs: p.attrs && typeof p.attrs === 'object' ? (p.attrs as Record<string, string>) : undefined,
    params:
      p.params && typeof p.params === 'object'
        ? (p.params as Record<string, number | string | boolean>)
        : undefined,
  }));

  const wires: DiagramWire[] = [];
  const rawConnections = Array.isArray(raw.wires)
    ? raw.wires
    : Array.isArray(raw.connections)
      ? raw.connections
      : [];

  rawConnections.forEach((w: unknown, idx: number) => {
    if (Array.isArray(w) && w.length >= 2) {
      wires.push({
        id: `w_${idx}`,
        from: parseEndpointString(String(w[0])),
        to: parseEndpointString(String(w[1])),
        color: w[2] ? String(w[2]) : '#64748b',
        points: Array.isArray(w[3]) ? w[3] : [],
      });
    } else if (w && typeof w === 'object') {
      const obj = w as Record<string, unknown>;
      const from = obj.from as Record<string, unknown> | undefined;
      const to = obj.to as Record<string, unknown> | undefined;
      if (from && to) {
        wires.push({
          id: String(obj.id ?? `w_${idx}`),
          from: { partId: String(from.partId ?? ''), pin: String(from.pin ?? '') },
          to: { partId: String(to.partId ?? ''), pin: String(to.pin ?? '') },
          color: String(obj.color ?? '#64748b'),
          points: Array.isArray(obj.points) ? obj.points : [],
        });
      }
    }
  });

  return {
    version: Number(raw.version ?? 1),
    editor: String(raw.editor ?? 'circzy'),
    board: String(raw.board ?? parsed.board ?? 'uno'),
    parts,
    wires,
    embeddedSketch,
  };
}

export function extractPinHintsFromSketch(sketchCode: string): Record<string, string> {
  const hints: Record<string, string> = {};
  if (!sketchCode) return hints;

  const pinToken = '(?:A\\d+|D\\d+|GP\\d+|IO\\d+|P[ABC]\\d+|\\d+)';
  const defineRegex = new RegExp(
    `^\\s*#define\\s+([A-Za-z_][A-Za-z0-9_]*)\\s+(${pinToken})\\b`,
    'gm',
  );
  let match: RegExpExecArray | null;
  while ((match = defineRegex.exec(sketchCode)) !== null) {
    const name = match[1];
    const pin = normalizeBoardPinName(match[2]);
    if (
      !hints[pin] &&
      /btn|tombol|pin|key|led|merah|kuning|hijau|biru|buzz|pot|sw|servo|relay|trig|echo|dht|ds|ldr|ntc|pir|on|ok|left|right|back|up|down|neo|ring|clk|dio/i.test(
        name,
      )
    ) {
      hints[pin] = name;
    }
  }

  const constRegex = new RegExp(
    `\\b(?:const\\s+)?(?:uint8_t|int|byte)\\s+([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*(${pinToken})\\s*;`,
    'g',
  );
  while ((match = constRegex.exec(sketchCode)) !== null) {
    const name = match[1];
    const pin = normalizeBoardPinName(match[2]);
    if (!hints[pin]) {
      hints[pin] = name;
    }
  }

  return hints;
}

function inferPinFromSketchForPart(
  partId: string,
  sketchHints: Record<string, string>,
  boardFamily: BoardFamily,
  fallbackPin: string,
): string {
  const target = partId.toLowerCase();
  for (const [rawPin, sym] of Object.entries(sketchHints)) {
    const s = sym.toLowerCase();
    if (s === target || s.endsWith(`_${target}`) || s.includes(target)) {
      return normalizeBoardPinName(rawPin, boardFamily);
    }
  }
  return fallbackPin;
}

function inferButtonMetadata(
  part: DiagramPart,
  pin: string,
  sketchHint?: string,
  index = 0,
): { label: string; shortLabel: string; role: ButtonRole; keyHint: string } {
  const combined = `${part.id} ${part.attrs?.label ?? ''} ${sketchHint ?? ''}`.toLowerCase();

  if (/\b(on|pwr|power|boot|start)\b|btn[-_]?on|pin[-_]?on/.test(combined)) {
    return { label: 'Power / ON', shortLabel: 'ON', role: 'power', keyHint: 'O' };
  }
  if (/left|kiri|prev|\bl\b/.test(combined)) {
    return { label: 'Left', shortLabel: '◀', role: 'left', keyHint: 'ArrowLeft' };
  }
  if (/right|kanan|next|\br\b/.test(combined)) {
    return { label: 'Right', shortLabel: '▶', role: 'right', keyHint: 'ArrowRight' };
  }
  if (/\bup\b|btn[-_]?up|pin[-_]?up|atas/.test(combined)) {
    return { label: 'Up', shortLabel: '▲', role: 'up', keyHint: 'ArrowUp' };
  }
  if (/down|bawah/.test(combined)) {
    return { label: 'Down', shortLabel: '▼', role: 'down', keyHint: 'ArrowDown' };
  }
  if (/\bok\b|btn[-_]?ok|pin[-_]?ok|select|enter|jump|fire|shoot|action|mode/.test(combined)) {
    return { label: 'OK / Select', shortLabel: 'OK', role: 'ok', keyHint: 'Enter' };
  }
  if (/back|esc|cancel|menu|return|kembali|reset/.test(combined)) {
    return { label: 'Back', shortLabel: 'BACK', role: 'back', keyHint: 'Escape' };
  }

  const cleanId = part.id.replace(/^btn[-_]?/i, '').toUpperCase() || `BTN${index + 1}`;
  const keyNumber = index < 9 ? String(index + 1) : '';
  return {
    label: `${cleanId} (D${pin})`,
    shortLabel: cleanId.slice(0, 5),
    role: 'action',
    keyHint: keyNumber,
  };
}

export function detectHardwareFromDiagram(
  rawDiagramText: string,
  sketchCode = '',
): DetectedHardware {
  const diagram = parseDiagramJson(rawDiagramText);
  const pinHints = extractPinHintsFromSketch(sketchCode);

  const boardPart =
    diagram.parts.find((p) => isBoardType(normalizeType(p.type))) ?? null;
  const boardTypeRaw = boardPart?.type ?? diagram.board ?? 'arduino-uno';
  const boardInfo = detectBoardFamily(boardTypeRaw);
  const boardId = boardPart?.id ?? 'uno';

  const partMap = new Map(diagram.parts.map((p) => [p.id, p]));

  // Build full netlist adjacency graph supporting resistors, diodes, and breadboard internal tracks!
  const adjacency = new Map<string, Set<string>>();
  const addEdge = (nodeA: string, nodeB: string) => {
    let setA = adjacency.get(nodeA);
    if (!setA) {
      setA = new Set();
      adjacency.set(nodeA, setA);
    }
    setA.add(nodeB);
  };

  for (const w of diagram.wires) {
    const a = `${w.from.partId}:${w.from.pin}`;
    const b = `${w.to.partId}:${w.to.pin}`;
    addEdge(a, b);
    addEdge(b, a);

    // Connect breadboard holes that share the same column or power rail
    for (const ep of [w.from, w.to]) {
      const p = partMap.get(ep.partId);
      if (p && normalizeType(p.type).includes('breadboard')) {
        const net = breadboardNetKey(ep.partId, ep.pin);
        if (net) {
          addEdge(`${ep.partId}:${ep.pin}`, net);
          addEdge(net, `${ep.partId}:${ep.pin}`);
        }
      }
    }
  }

  // Also link 2-pin passives (resistor, diode) internally for signal tracing
  for (const part of diagram.parts) {
    const t = normalizeType(part.type);
    if (t.includes('resistor') || t === 'diode') {
      addEdge(`${part.id}:1`, `${part.id}:2`);
      addEdge(`${part.id}:2`, `${part.id}:1`);
      addEdge(`${part.id}:A`, `${part.id}:C`);
      addEdge(`${part.id}:C`, `${part.id}:A`);
    }
  }

  // Multi-hop BFS from a part's pins through breadboards & passives to reach board pins
  const tracePartConnections = (partId: string) => {
    const connections: Array<{ partPin: string; boardPin: string }> = [];
    const directWires = diagram.wires.filter(
      (w) => w.from.partId === partId || w.to.partId === partId,
    );
    const seenPairs = new Set<string>();

    for (const w of directWires) {
      const partPin = w.from.partId === partId ? w.from.pin : w.to.pin;
      const startOther = w.from.partId === partId ? w.to : w.from;
      const startNode = `${startOther.partId}:${startOther.pin}`;

      const queue: string[] = [startNode];
      const visited = new Set<string>([`${partId}:${partPin}`, startNode]);

      while (queue.length > 0) {
        const curr = queue.shift()!;
        const colonIdx = curr.indexOf(':');
        const cPartId = colonIdx >= 0 ? curr.slice(0, colonIdx) : curr;
        const cPin = colonIdx >= 0 ? curr.slice(colonIdx + 1) : '';
        const cPart = partMap.get(cPartId);
        const cType = cPart ? normalizeType(cPart.type) : '';

        if (cPartId === boardId || isBoardType(cType)) {
          const normPin = normalizeBoardPinName(cPin, boardInfo.family);
          const pairKey = `${partPin}->${normPin}`;
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            connections.push({ partPin, boardPin: normPin });
          }
          continue;
        }

        // Continue traversing through breadboards, passives, or power distribution rails
        const isPassthrough =
          curr.includes(':rail:') ||
          curr.includes(':col:') ||
          cType.includes('breadboard') ||
          cType.includes('resistor') ||
          cType === 'diode' ||
          cType.includes('power-supply') ||
          cType.includes('lm2596');

        if (!isPassthrough) continue;

        const neighbors = adjacency.get(curr);
        if (!neighbors) continue;
        for (const nxt of neighbors) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
    }
    return connections;
  };

  const displays: DetectedDisplay[] = [];
  const buttons: DetectedButton[] = [];
  const buzzers: DetectedBuzzer[] = [];
  const leds: DetectedLed[] = [];
  const rgbLeds: DetectedRgbLed[] = [];
  const potentiometers: DetectedPotentiometer[] = [];
  const switches: DetectedSwitch[] = [];
  const servos: DetectedServo[] = [];
  const keypads: DetectedKeypad[] = [];
  const joysticks: DetectedJoystick[] = [];
  const encoders: DetectedRotaryEncoder[] = [];
  const sensors: DetectedSensor[] = [];
  const hiddenInternals: HiddenInternalPart[] = [];

  for (const part of diagram.parts) {
    const t = normalizeType(part.type);
    const conns = tracePartConnections(part.id);
    const pinMap: Record<string, string> = {};
    for (const c of conns) {
      pinMap[c.partPin.toUpperCase()] = c.boardPin;
    }

    if (isBoardType(t)) {
      hiddenInternals.push({ id: part.id, type: part.type, category: 'mcu' });
      continue;
    }

    if (
      t.includes('resistor') ||
      t.includes('breadboard') ||
      t.includes('capacitor') ||
      t === 'diode'
    ) {
      hiddenInternals.push({ id: part.id, type: part.type, category: 'passive' });
      continue;
    }

    if (
      t.includes('battery') ||
      t === 'power-supply' ||
      t === 'dc-adaptor' ||
      t === 'lm2596' ||
      t === 'ac-source'
    ) {
      hiddenInternals.push({ id: part.id, type: part.type, category: 'power' });
      continue;
    }

    if (
      t.startsWith('gate-') ||
      t.startsWith('flipflop-') ||
      t.startsWith('ic-') ||
      t === 'hc595' ||
      t === 'hc165' ||
      t === 'mux-4051' ||
      t === 'pcf8574' ||
      t === 'mcp23017' ||
      t === 'a4988' ||
      t === 'l298n' ||
      t === 'uln2003' ||
      t === 'hc05' ||
      t === 'ac-lamp' ||
      t === 'ac-fan'
    ) {
      hiddenInternals.push({ id: part.id, type: part.type, category: 'ic' });
      continue;
    }

    // === DISPLAYS ===
    if (t === 'sh1106') {
      displays.push({
        id: part.id,
        kind: 'sh1106-128x64',
        cols: 128,
        rows: 64,
        interfaceType: 'i2c',
        i2cAddr: 0x3c,
        pins: pinMap,
      });
      continue;
    }

    if (t.includes('ssd1306') || t.includes('oled')) {
      const is128x32 = t.includes('32') || part.attrs?.height === '32';
      displays.push({
        id: part.id,
        kind: is128x32 ? 'oled-128x32' : 'oled-128x64',
        cols: 128,
        rows: is128x32 ? 32 : 64,
        interfaceType: 'i2c',
        i2cAddr: part.attrs?.i2cAddress ? Number(part.attrs.i2cAddress) : 0x3c,
        pins: pinMap,
      });
      continue;
    }

    if (t === 'nokia5110') {
      displays.push({
        id: part.id,
        kind: 'nokia5110-84x48',
        cols: 84,
        rows: 48,
        interfaceType: 'spi',
        i2cAddr: 0,
        pins: pinMap,
      });
      continue;
    }

    if (t === 'ili9341') {
      displays.push({
        id: part.id,
        kind: 'ili9341-240x320',
        cols: 240,
        rows: 320,
        interfaceType: 'spi',
        i2cAddr: 0,
        pins: pinMap,
      });
      continue;
    }

    if (t.includes('lcd1602') || t.includes('lcd2004') || t.includes('lcd')) {
      const is2004 = t.includes('2004');
      const isI2c =
        t.includes('-i2c') ||
        part.attrs?.pins === 'i2c' ||
        'SDA' in pinMap ||
        'SCL' in pinMap ||
        'SCK' in pinMap;
      displays.push({
        id: part.id,
        kind: is2004 ? 'lcd-2004' : 'lcd-1602',
        cols: is2004 ? 20 : 16,
        rows: is2004 ? 4 : 2,
        interfaceType: isI2c ? 'i2c' : 'parallel',
        i2cAddr: part.attrs?.i2cAddress ? Number(part.attrs.i2cAddress) : 0x27,
        pins: pinMap,
        color: part.color || part.attrs?.color || undefined,
      });
      continue;
    }

    if (t === 'tm1637') {
      displays.push({
        id: part.id,
        kind: 'tm1637',
        cols: 4,
        rows: 1,
        interfaceType: 'direct',
        i2cAddr: 0,
        pins: pinMap,
        color: part.color || '#ef4444',
      });
      continue;
    }

    if (t === '7segment-4' || t === '7segment') {
      displays.push({
        id: part.id,
        kind: t === '7segment-4' ? '7segment-4' : '7segment',
        cols: t === '7segment-4' ? 4 : 1,
        rows: 1,
        interfaceType: 'direct',
        i2cAddr: 0,
        pins: pinMap,
        color: part.color || '#ef4444',
      });
      continue;
    }

    if (t === 'max7219' || t === 'led-matrix') {
      displays.push({
        id: part.id,
        kind: t === 'max7219' ? 'max7219-8x8' : 'led-matrix-8x8',
        cols: 8,
        rows: 8,
        interfaceType: t === 'max7219' ? 'spi' : 'direct',
        i2cAddr: 0,
        pins: pinMap,
        color: part.color || '#ef4444',
      });
      continue;
    }

    if (t === 'neopixel' || t === 'neopixel-ring' || t === 'neopixel-matrix') {
      const count = t === 'neopixel-matrix' ? 64 : t === 'neopixel-ring' ? 16 : 1;
      displays.push({
        id: part.id,
        kind: t,
        cols: t === 'neopixel-matrix' ? 8 : count,
        rows: t === 'neopixel-matrix' ? 8 : 1,
        interfaceType: 'single-wire',
        i2cAddr: 0,
        pins: pinMap,
        count,
      });
      continue;
    }

    if (t === 'led-bar-graph') {
      displays.push({
        id: part.id,
        kind: 'led-bar-graph',
        cols: 10,
        rows: 1,
        interfaceType: 'direct',
        i2cAddr: 0,
        pins: pinMap,
      });
      continue;
    }

    // === INPUTS ===
    if (t.includes('pushbutton') || t === 'button') {
      const signalConn = conns.find((c) => !isGndPin(c.boardPin) && !isPowerPin(c.boardPin));
      const hasGnd = conns.some((c) => isGndPin(c.boardPin));
      const hasPower = conns.some((c) => isPowerPin(c.boardPin));
      const fallbackPin = inferPinFromSketchForPart(
        part.id,
        pinHints,
        boardInfo.family,
        String(2 + buttons.length),
      );
      const pin = signalConn?.boardPin ?? fallbackPin;
      const activeLow = hasGnd || !hasPower;
      const meta = inferButtonMetadata(part, pin, pinHints[pin], buttons.length);
      buttons.push({
        id: part.id,
        label: meta.label,
        shortLabel: meta.shortLabel,
        role: meta.role,
        pin,
        activeLow,
        keyHint: meta.keyHint,
        color: part.color || part.attrs?.color || undefined,
      });
      continue;
    }

    if (t === 'keypad' || t === 'keypad-3x4' || t === 'keypad-1x4') {
      if (t === 'keypad-1x4') {
        // 1x4 membrane keys act as individual tactile buttons K1..K4
        ['K1', 'K2', 'K3', 'K4'].forEach((kName, idx) => {
          const pin = pinMap[kName] ?? String(2 + idx);
          buttons.push({
            id: `${part.id}_${kName}`,
            label: `${part.id} ${kName}`,
            shortLabel: kName,
            role: 'action',
            pin,
            activeLow: true,
            keyHint: String(idx + 1),
          });
        });
      } else {
        const rowPins = ['R1', 'R2', 'R3', 'R4'].map((r, i) => pinMap[r] ?? String(9 - i));
        const colCount = t === 'keypad-3x4' ? 3 : 4;
        const colPins = ['C1', 'C2', 'C3', 'C4']
          .slice(0, colCount)
          .map((c, i) => pinMap[c] ?? String(5 - i));
        keypads.push({
          id: part.id,
          kind: t === 'keypad-3x4' ? '3x4' : '4x4',
          rowPins,
          colPins,
        });
      }
      continue;
    }

    if (t === 'joystick') {
      joysticks.push({
        id: part.id,
        label: part.id,
        vertPin: pinMap['VERT'] ?? 'A0',
        horzPin: pinMap['HORZ'] ?? 'A1',
        selPin: pinMap['SEL'] ?? '2',
      });
      continue;
    }

    if (t === 'rotary-encoder') {
      encoders.push({
        id: part.id,
        label: part.id,
        clkPin: pinMap['CLK'] ?? '2',
        dtPin: pinMap['DT'] ?? '3',
        swPin: pinMap['SW'] ?? '4',
      });
      continue;
    }

    if (t.includes('potentiometer')) {
      const signalConn = conns.find((c) => !isGndPin(c.boardPin) && !isPowerPin(c.boardPin));
      const pin = signalConn?.boardPin ?? inferPinFromSketchForPart(part.id, pinHints, boardInfo.family, 'A0');
      potentiometers.push({
        id: part.id,
        label: pinHints[pin] || part.id,
        pin,
        isSlide: t.includes('slide'),
        defaultLevel: part.level && part.level > 0 ? part.level : undefined,
      });
      continue;
    }

    if (
      t.includes('slide-switch') ||
      t === 'dip-switch-8' ||
      t === 'touch-sensor' ||
      t === 'hall-sensor' ||
      t === 'reed-switch'
    ) {
      const signalConn = conns.find((c) => !isGndPin(c.boardPin) && !isPowerPin(c.boardPin));
      const pin = signalConn?.boardPin ?? inferPinFromSketchForPart(part.id, pinHints, boardInfo.family, '7');
      const hasGnd = conns.some((c) => isGndPin(c.boardPin));
      switches.push({
        id: part.id,
        label: pinHints[pin] || part.id,
        pin,
        activeLow: t === 'touch-sensor' ? false : hasGnd || t === 'hall-sensor' || t === 'reed-switch',
        kind:
          t === 'dip-switch-8'
            ? 'dip-8'
            : t === 'touch-sensor'
              ? 'touch'
              : t === 'hall-sensor'
                ? 'hall'
                : t === 'reed-switch'
                  ? 'reed'
                  : 'slide',
      });
      continue;
    }

    // === SENSORS ===
    if (t === 'hc-sr04') {
      sensors.push({
        id: part.id,
        kind: 'hc-sr04',
        label: 'HC-SR04 Distance',
        unit: 'cm',
        min: 2,
        max: 400,
        defaultValue: part.level && part.level > 0 ? part.level : 50,
        pins: pinMap,
      });
      continue;
    }

    if (t === 'dht22' || t === 'dht11') {
      const tempParam = Number(part.params?.temperature);
      const humParam = Number(part.params?.humidity);
      sensors.push({
        id: part.id,
        kind: t,
        label: t.toUpperCase(),
        unit: '°C',
        min: t === 'dht22' ? -40 : 0,
        max: t === 'dht22' ? 80 : 50,
        defaultValue: Number.isFinite(tempParam) ? tempParam : 26,
        secondaryDefault: Number.isFinite(humParam) ? humParam : 58,
        secondaryLabel: 'Humidity',
        secondaryUnit: '%',
        pins: pinMap,
      });
      continue;
    }

    if (t === 'ds18b20' || t === 'ntc' || t === 'max6675') {
      sensors.push({
        id: part.id,
        kind: t,
        label: t.toUpperCase(),
        unit: '°C',
        min: t === 'max6675' ? 0 : -20,
        max: t === 'max6675' ? 600 : 100,
        defaultValue: 28,
        pins: pinMap,
      });
      continue;
    }

    if (t === 'bmp280' || t === 'bme280' || t === 'adxl345' || t === 'hmc5883l') {
      sensors.push({
        id: part.id,
        kind: t,
        label: t.toUpperCase(),
        unit: '°C',
        min: -20,
        max: 65,
        defaultValue: 25,
        secondaryDefault: 1013,
        secondaryLabel: 'Pressure',
        secondaryUnit: 'hPa',
        pins: pinMap,
      });
      continue;
    }

    if (t === 'photoresistor') {
      sensors.push({
        id: part.id,
        kind: 'photoresistor',
        label: 'LDR Light',
        unit: 'lux',
        min: 1,
        max: 2000,
        defaultValue: 650,
        pins: pinMap,
      });
      continue;
    }

    if (t === 'pir' || t === 'hc-sr505' || t === 'tilt' || t === 'ir-obstacle' || t === 'vibration' || t === 'rfid-rc522') {
      sensors.push({
        id: part.id,
        kind: t,
        label: t.toUpperCase(),
        unit: '',
        min: 0,
        max: 1,
        defaultValue: 0,
        isToggle: true,
        pins: pinMap,
      });
      continue;
    }

    if (
      t === 'gas' ||
      t === 'mq135' ||
      t === 'flame' ||
      t === 'sound' ||
      t === 'small-sound' ||
      t === 'soil-moisture' ||
      t === 'rain-sensor' ||
      t === 'water-level' ||
      t === 'soil-capacitive' ||
      t === 'heart-beat' ||
      t === 'mpu6050' ||
      t === 'ds1307' ||
      t === 'hx711' ||
      t === 'ina219' ||
      t === 'acs712'
    ) {
      sensors.push({
        id: part.id,
        kind: t === 'small-sound' ? 'sound' : t === 'soil-capacitive' ? 'soil-moisture' : t,
        label: part.id.toUpperCase(),
        unit: t === 'gas' || t === 'mq135' ? 'ppm' : t === 'heart-beat' ? 'BPM' : '%',
        min: 0,
        max: t === 'gas' || t === 'mq135' ? 1000 : t === 'heart-beat' ? 200 : 100,
        defaultValue: t === 'heart-beat' ? 72 : 35,
        pins: pinMap,
      });
      continue;
    }

    // === OUTPUTS / ACTUATORS ===
    if (t.includes('buzzer')) {
      const signalConn = conns.find((c) => !isGndPin(c.boardPin) && !isPowerPin(c.boardPin));
      const pin = signalConn?.boardPin ?? inferPinFromSketchForPart(part.id, pinHints, boardInfo.family, '8');
      buzzers.push({
        id: part.id,
        label: pinHints[pin] || part.id,
        pin,
      });
      continue;
    }

    if (t === 'rgb-led') {
      rgbLeds.push({
        id: part.id,
        label: part.id,
        rPin: pinMap['R'] ?? '9',
        gPin: pinMap['G'] ?? '10',
        bPin: pinMap['B'] ?? '11',
      });
      continue;
    }

    if (t === 'led' || t === 'laser') {
      const signalConn = conns.find((c) => !isGndPin(c.boardPin) && !isPowerPin(c.boardPin));
      const pin = signalConn?.boardPin ?? inferPinFromSketchForPart(part.id, pinHints, boardInfo.family, '13');
      const hasPower = conns.some((c) => isPowerPin(c.boardPin));
      leds.push({
        id: part.id,
        label: pinHints[pin] || part.id,
        pin,
        color:
          t === 'laser'
            ? '#ef4444'
            : part.color ||
              part.attrs?.color ||
              (/green|hijau/i.test(part.id)
                ? '#22c55e'
                : /yellow|kuning|amber/i.test(part.id)
                  ? '#eab308'
                  : /blue|biru/i.test(part.id)
                    ? '#3b82f6'
                    : '#ef4444'),
        activeHigh: !hasPower,
      });
      continue;
    }

    if (
      t.includes('servo') ||
      t.includes('stepper') ||
      t === 'dc-motor' ||
      t.startsWith('relay') ||
      t === 'ssr' ||
      t === 'water-pump' ||
      t === 'solenoid-lock'
    ) {
      const isRelay = t.includes('relay') || t === 'ssr';
      const channelPins: string[] = [];
      if (isRelay) {
        for (const key of ['IN', 'IN1', 'IN2', 'IN3', 'IN4']) {
          if (pinMap[key]) channelPins.push(pinMap[key]);
        }
      }
      const signalConn = conns.find((c) => !isGndPin(c.boardPin) && !isPowerPin(c.boardPin));
      const pin =
        channelPins[0] ??
        signalConn?.boardPin ??
        inferPinFromSketchForPart(part.id, pinHints, boardInfo.family, '9');
      servos.push({
        id: part.id,
        label: pinHints[pin] || part.id,
        pin,
        kind: t.includes('servo')
          ? 'servo'
          : t.includes('stepper')
            ? 'stepper'
            : isRelay
              ? 'relay'
              : 'dc-motor',
        channels:
          channelPins.length > 0
            ? channelPins
            : t === 'relay-4ch'
              ? ['D5', 'D6', 'D7', 'D0']
              : t === 'relay-2ch'
                ? ['4', '5']
                : undefined,
      });
      continue;
    }
  }

  return {
    boardPart,
    boardType: boardTypeRaw,
    boardFamily: boardInfo.family,
    logicVoltage: boardInfo.logicVoltage,
    adcMax: boardInfo.adcMax,
    displays,
    buttons,
    buzzers,
    leds,
    rgbLeds,
    potentiometers,
    switches,
    servos,
    keypads,
    joysticks,
    encoders,
    sensors,
    hiddenInternals,
    wireCount: diagram.wires.length,
    diagram,
  };
}

export function generateCasingLayout(
  hardware: DetectedHardware,
  profileOverride?: CasingProfile,
): CasingLayoutSpec {
  const primaryDisplay = hardware.displays[0] ?? null;
  const hasScreen = Boolean(primaryDisplay);
  const isLcd =
    primaryDisplay?.kind === 'lcd-1602' || primaryDisplay?.kind === 'lcd-2004';
  const isTft = primaryDisplay?.kind === 'ili9341-240x320';

  const autoProfile = profileOverride ?? autoSelectCasingProfile(hardware);
  const recommendedStyle: CasingStyle = autoProfile.styleGroup;
  const custom = autoProfile.customOverrides;

  const extraControls =
    hardware.potentiometers.length +
    hardware.switches.length +
    hardware.encoders.length +
    hardware.joysticks.length +
    Math.ceil(hardware.leds.length / 2) +
    hardware.sensors.length +
    hardware.servos.length;

  let widthMm = 118;
  let heightMm = 66;
  let depthMm = 28;

  if (!hasScreen) {
    // Dedicated headless geometry — tight, authentic industrial / controller dimensions without blank screen dead space
    if (autoProfile.layoutMode === 'vertical') {
      widthMm = Math.max(76, 68 + hardware.buttons.length * 6);
      heightMm = Math.max(104, 88 + hardware.leds.length * 14 + hardware.servos.length * 10);
      depthMm = 32;
    } else if (autoProfile.geometryKind === 'circular-gauge') {
      widthMm = 94;
      heightMm = 94;
      depthMm = 30;
    } else {
      widthMm = Math.max(106, 98 + extraControls * 10 + hardware.leds.length * 6);
      heightMm = Math.max(66, 60 + hardware.sensors.length * 8 + (hardware.servos.length ? 8 : 0));
      depthMm = 30 + (hardware.servos.some((s) => s.kind === 'relay') ? 6 : 0);
    }
  } else if (autoProfile.layoutMode === 'vertical' || autoProfile.geometryKind === 'arcade-cab') {
    widthMm = Math.max(92, 84 + (hardware.keypads.length ? 26 : 0));
    heightMm = Math.max(122, 112 + extraControls * 6);
    depthMm = autoProfile.geometryKind === 'arcade-cab' ? 46 : 28;
  } else if (autoProfile.layoutMode === 'cube') {
    widthMm = 92;
    heightMm = 92;
    depthMm = 38;
  } else if (autoProfile.geometryKind === 'circular-gauge') {
    widthMm = 104;
    heightMm = 104;
    depthMm = 32;
  } else if (recommendedStyle === 'flipper') {
    widthMm = 122 + Math.max(0, hardware.buttons.length - 5) * 7 + (hardware.keypads.length ? 30 : 0);
    heightMm = 64 + extraControls * 6 + (hardware.keypads.length ? 18 : 0);
    depthMm = 28;
  } else if (recommendedStyle === 'handheld') {
    widthMm = 118 + (hardware.keypads.length ? 20 : 0);
    heightMm = 82 + extraControls * 4;
    depthMm = 26;
  } else {
    widthMm = isLcd || isTft ? 148 : 128;
    heightMm = isLcd || isTft ? 96 : 82;
    depthMm = 34;
  }

  if (hardware.boardFamily === 'arduino-mega') {
    widthMm = Math.max(widthMm, 146);
    heightMm = Math.max(heightMm, 86);
  }

  depthMm = Math.max(20, depthMm + autoProfile.depthExtraMm);

  if (custom?.widthMm) widthMm = Math.max(58, Math.min(260, custom.widthMm));
  if (custom?.heightMm) heightMm = Math.max(52, Math.min(220, custom.heightMm));
  if (custom?.depthMm) depthMm = Math.max(16, Math.min(110, custom.depthMm));

  const cutouts: CasingCutout[] = [];
  const clampCutout = (x: number, y: number, w: number, h: number) => ({
    xMm: Math.max(7, Math.min(widthMm - w - 7, x)),
    yMm: Math.max(7, Math.min(heightMm - h - 7, y)),
  });

  if (primaryDisplay) {
    let wMm = 40;
    let hMm = 24;
    let label = '128×64 OLED';
    switch (primaryDisplay.kind) {
      case 'lcd-2004':
        wMm = 78;
        hMm = 28;
        label = '20×4 LCD';
        break;
      case 'lcd-1602':
        wMm = 72;
        hMm = 25;
        label = '16×2 LCD';
        break;
      case 'ili9341-240x320':
        wMm = 54;
        hMm = 44;
        label = 'ILI9341 TFT';
        break;
      case 'nokia5110-84x48':
        wMm = 42;
        hMm = 30;
        label = 'Nokia 5110';
        break;
      case 'tm1637':
      case '7segment-4':
        wMm = 44;
        hMm = 18;
        label = '4-Digit 7-Seg';
        break;
      case '7segment':
        wMm = 18;
        hMm = 24;
        label = '7-Segment';
        break;
      case 'max7219-8x8':
      case 'led-matrix-8x8':
      case 'neopixel-matrix':
        wMm = 34;
        hMm = 34;
        label = '8×8 Matrix';
        break;
      case 'neopixel-ring':
        wMm = 36;
        hMm = 36;
        label = 'NeoPixel Ring 16';
        break;
      case 'oled-128x32':
        wMm = 38;
        hMm = 14;
        label = '128×32 OLED';
        break;
      default:
        wMm = 40;
        hMm = 24;
        label = primaryDisplay.kind === 'sh1106-128x64' ? 'SH1106 OLED' : '128×64 OLED';
    }

    const pos =
      autoProfile.layoutMode === 'vertical' || autoProfile.layoutMode === 'cube' || autoProfile.geometryKind === 'circular-gauge'
        ? clampCutout((widthMm - wMm) / 2, 11, wMm, hMm)
        : clampCutout(12, 10, wMm, hMm);

    cutouts.push({
      id: primaryDisplay.id,
      kind: 'display',
      label,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm,
      hMm,
      shape: primaryDisplay.kind === 'neopixel-ring' ? 'circle' : 'rect',
    });
  }

  const navBtns = hardware.buttons.filter((b) => b.role !== 'power' && b.role !== 'back');
  const sysBtns = hardware.buttons.filter((b) => b.role === 'power' || b.role === 'back');

  navBtns.forEach((btn, idx) => {
    const bw = btn.role === 'ok' ? 10 : 9;
    const bh = btn.role === 'ok' ? 10 : 9;
    const rawX =
      autoProfile.layoutMode === 'vertical'
        ? 14 + (idx % 3) * 18
        : (hasScreen ? 64 : 16) + (idx % 3) * 15;
    const rawY =
      autoProfile.layoutMode === 'vertical'
        ? (hasScreen ? 56 : 18) + Math.floor(idx / 3) * 15
        : 12 + Math.floor(idx / 3) * 14;
    const pos = clampCutout(rawX, rawY, bw, bh);
    cutouts.push({
      id: btn.id,
      kind: 'button',
      label: btn.shortLabel,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: bw,
      hMm: bh,
      shape: 'circle',
    });
  });

  sysBtns.forEach((btn, idx) => {
    const pos = clampCutout((hasScreen ? 64 : 16) + idx * 14, heightMm - 22, 11, 7);
    cutouts.push({
      id: btn.id,
      kind: 'button',
      label: btn.shortLabel,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: 11,
      hMm: 7,
      shape: 'pill',
    });
  });

  hardware.keypads.forEach((kp, idx) => {
    const pos = clampCutout(widthMm - 48 - idx * 48, hasScreen && autoProfile.layoutMode === 'vertical' ? 46 : 12, 38, 42);
    cutouts.push({
      id: kp.id,
      kind: 'keypad',
      label: `Keypad ${kp.kind}`,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: 38,
      hMm: 42,
      shape: 'rect',
    });
  });

  hardware.buzzers.forEach((bz, idx) => {
    const pos = clampCutout(widthMm - 22, heightMm - 20 - idx * 14, 13, 8);
    cutouts.push({
      id: bz.id,
      kind: 'speaker',
      label: 'SPKR',
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: 13,
      hMm: 8,
      shape: 'rect',
    });
  });

  hardware.leds.forEach((led, idx) => {
    const size = hasScreen ? 4 : 9;
    const pos = hasScreen
      ? clampCutout(14 + idx * 10, heightMm - 11, size, size)
      : autoProfile.layoutMode === 'vertical'
        ? clampCutout(widthMm / 2 - size / 2, 16 + idx * 18, size, size)
        : clampCutout(18 + idx * 20, heightMm / 2 - size / 2, size, size);
    cutouts.push({
      id: led.id,
      kind: 'led',
      label: led.label,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: size,
      hMm: size,
      shape: 'circle',
    });
  });

  hardware.potentiometers.forEach((pot, idx) => {
    const pos = clampCutout(
      hasScreen ? 92 + idx * 18 : 20 + idx * 24,
      hasScreen ? 22 : heightMm / 2 - 7,
      14,
      14,
    );
    cutouts.push({
      id: pot.id,
      kind: 'pot',
      label: pot.label,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: 14,
      hMm: 14,
      shape: 'circle',
    });
  });

  hardware.switches.forEach((sw, idx) => {
    const pos = clampCutout(14 + idx * 16, heightMm - 14, 10, 6);
    cutouts.push({
      id: sw.id,
      kind: 'switch',
      label: sw.label,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: 10,
      hMm: 6,
      shape: 'rect',
    });
  });

  hardware.sensors.forEach((s, idx) => {
    const sw = s.kind === 'hc-sr04' ? 42 : 16;
    const sh = s.kind === 'hc-sr04' ? 18 : 14;
    const pos = clampCutout(14 + idx * 28, hasScreen ? 44 : 16, sw, sh);
    cutouts.push({
      id: s.id,
      kind: 'sensor',
      label: s.label,
      xMm: pos.xMm,
      yMm: pos.yMm,
      wMm: sw,
      hMm: sh,
      shape: s.kind === 'pir' || s.kind === 'hc-sr505' ? 'circle' : 'rect',
    });
  });

  const baseLayout: CasingLayoutSpec = {
    recommendedStyle,
    recommendedModelId: autoProfile.id,
    widthMm,
    heightMm,
    depthMm,
    cornerRadiusMm: custom?.cornerRadiusMm ?? autoProfile.cornerRadiusMm,
    cutouts,
    ports: [],
    hasScreen: Boolean(primaryDisplay),
    screenKind: primaryDisplay?.kind ?? null,
  };

  baseLayout.ports = buildPortOpeningsForEnclosure(hardware, baseLayout);
  if (custom?.extraPorts && custom.extraPorts.length > 0) {
    custom.extraPorts.forEach((ep, idx) => {
      baseLayout.ports.push({
        id: `custom-port-${idx}`,
        kind: 'vent',
        edge: ep.edge ?? 'left',
        label: ep.label,
        offsetMm: Math.max(8, Math.min(widthMm - 14, ep.offsetMm)),
        zMm: ep.zMm ?? 0,
        wMm: ep.wMm,
        hMm: ep.hMm,
      });
    });
  }
  return baseLayout;
}
