import * as THREE from 'three';
import type { BoardFamily, DetectedHardware } from '../../types/hardware';
import { getBoardPhysicalSpec } from '../../engine/casingCatalog';
import {
  WOKWI_PART_ART,
  createWokwiTexture,
  matchWokwiPin,
  pinToWorld,
  type WokwiPartArtSpec,
} from './wokwiArt';

export interface BuildCirczyInternalsParams {
  hardware: DetectedHardware;
  W: number;
  H: number;
  wall: number;
  pcbZ: number;
  internalsGroup: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  metalMat: THREE.MeshStandardMaterial;
  bezelMat: THREE.MeshStandardMaterial;
  onArtReady?: () => void;
}

/** Extra metadata exposed for the cinematic tour (functional parts only). */
export interface InternalsPartInfo {
  partId: string;
  label: string;
  description: string;
  color: string;
  center: THREE.Vector3;
  radius: number;
}

export interface BuildCirczyInternalsResult {
  cinematicParts: InternalsPartInfo[];
  boardCenter: THREE.Vector3;
}

const RESISTOR_DIGIT_COLORS = [
  '#111827', '#78350f', '#dc2626', '#f97316', '#eab308',
  '#16a34a', '#2563eb', '#9333ea', '#64748b', '#f8fafc',
];

function decodeResistorBands(rawVal: string): [string, string, string, string] {
  const s = (rawVal || '220').trim().toLowerCase();
  let ohms = 220;
  if (s.endsWith('m')) ohms = parseFloat(s) * 1_000_000;
  else if (s.endsWith('k')) ohms = parseFloat(s) * 1_000;
  else ohms = parseFloat(s) || 220;
  ohms = Math.max(10, Math.round(ohms));
  const digits = String(ohms);
  const d1 = Number(digits[0] ?? 2);
  const d2 = Number(digits[1] ?? 2);
  const mult = Math.max(0, Math.min(7, digits.length - 2));
  return [
    RESISTOR_DIGIT_COLORS[d1] ?? '#dc2626',
    RESISTOR_DIGIT_COLORS[d2] ?? '#dc2626',
    RESISTOR_DIGIT_COLORS[mult] ?? '#78350f',
    '#d97706',
  ];
}

/* ------------------------------------------------------------------ */
/* Diagram type → Wokwi art spec mapping                              */
/* ------------------------------------------------------------------ */

function artSpecForType(t: string): { spec: WokwiPartArtSpec; kind: string } | null {
  // NOTE: order matters — 'ssd1306' contains 'd1', so display checks must run
  // before the MCU catch-all that matches 'd1' boards.
  if (t.includes('ssd1306') || t.includes('sh1106') || t.includes('oled')) {
    return { spec: WOKWI_PART_ART['ssd1306'], kind: 'display' };
  }
  if (t.includes('lcd1602') || (t.includes('lcd') && !t.includes('2004'))) {
    return { spec: WOKWI_PART_ART['lcd1602'], kind: 'display' };
  }
  if (t.includes('pushbutton') || t === 'button') {
    return { spec: WOKWI_PART_ART['pushbutton'], kind: 'button' };
  }
  if (t.includes('buzzer')) return { spec: WOKWI_PART_ART['buzzer'], kind: 'buzzer' };
  if (t === 'dht22' || t === 'dht11') return { spec: WOKWI_PART_ART['dht22'], kind: 'sensor' };
  if (t === 'hc-sr04') return { spec: WOKWI_PART_ART['hc-sr04'], kind: 'sensor' };
  if (t.includes('keypad')) return { spec: WOKWI_PART_ART['membrane-keypad'], kind: 'keypad' };
  if (t === 'ds1307') return { spec: WOKWI_PART_ART['ds1307'], kind: 'module' };
  if (t.includes('mpu')) return { spec: WOKWI_PART_ART['mpu6050'], kind: 'module' };
  if (t === 'potentiometer' || t.includes('pot')) {
    return { spec: WOKWI_PART_ART['potentiometer'], kind: 'pot' };
  }
  if (t === 'servo') return { spec: WOKWI_PART_ART['servo'], kind: 'actuator' };
  if (t === 'led') return { spec: WOKWI_PART_ART['led'], kind: 'led' };
  if (t === 'rgb-led') return { spec: WOKWI_PART_ART['led'], kind: 'led' };
  if (t.includes('arduino') || t.includes('esp') || t.includes('nodemcu') ||
      t.includes('pico') || t.includes('bluepill') || t.includes('d1')) {
    return { spec: WOKWI_PART_ART['arduino-uno'], kind: 'mcu' };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Main builder                                                       */
/* ------------------------------------------------------------------ */

export function buildCirczyInternals3D({
  hardware,
  W,
  H,
  wall,
  pcbZ,
  internalsGroup,
  disposables,
  metalMat,
  bezelMat,
  onArtReady,
}: BuildCirczyInternalsParams): BuildCirczyInternalsResult {
  const S = 0.1; // 1 mm = 0.1 scene units
  const boardSpec = getBoardPhysicalSpec(hardware.boardFamily, hardware.boardType);

  const cinematicParts: InternalsPartInfo[] = [];
  const registerCinematicPart = (
    partId: string,
    label: string,
    description: string,
    color: string,
    center: THREE.Vector3,
    radius: number,
  ) => {
    cinematicParts.push({
      partId, label, description, color,
      center: center.clone(),
      radius,
    });
  };

  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.88 });
  const blackPlasticMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.58, metalness: 0.08 });
  disposables.push(goldMat, blackPlasticMat);

  /** world-space pin endpoints: `${partId}:${PIN}` */
  const pinWorldMap = new Map<string, THREE.Vector3>();
  const mcuId = hardware.boardPart?.id ?? 'uno';

  const partBox = (
    w: number, h: number, d: number,
    topTex: THREE.CanvasTexture,
    sideColor: string,
  ): THREE.Mesh => {
    const side = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.55 });
    const top = new THREE.MeshStandardMaterial({
      map: topTex, roughness: 0.38, metalness: 0.12,
    });
    disposables.push(side, top);
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    return new THREE.Mesh(geo, [side, side, side, side, top, side]);
  };

  const ready = () => onArtReady?.();

  /* ============ 1. MCU BOARD (pure Wokwi art top) ============ */
  const unoSpec = WOKWI_PART_ART['arduino-uno'];
  const maxPcbW = W - 1.2;
  const maxPcbH = H - 1.0;
  const unoScale = Math.min(maxPcbW / unoSpec.wMm, maxPcbH / unoSpec.hMm, S);
  const pcbW = unoSpec.wMm * unoScale;
  const pcbH = unoSpec.hMm * unoScale;
  const pcbX = -W * 0.5 + wall + pcbW * 0.5 + 0.12;
  const pcbY = -H * 0.08;

  const unoTex = createWokwiTexture(unoSpec, { pxPerMm: 10, onReady: ready });
  const pcbMesh = partBox(pcbW, pcbH, unoSpec.thickness, unoTex, boardSpec.pcbColor);
  pcbMesh.position.set(pcbX, pcbY, pcbZ);
  internalsGroup.add(pcbMesh);

  // register MCU pins from the Wokwi table
  unoSpec.pins.forEach((p) => {
    const v = pinToWorld(
      new THREE.Vector3(pcbX, pcbY, pcbZ + unoSpec.thickness * 0.5),
      pcbW, pcbH, p, 0.06,
    );
    pinWorldMap.set(`${mcuId}:${p.name}`, v);
    // secondary aliases (Wokwi pin names vs diagram pin names)
    if (p.name === '3.3V') pinWorldMap.set(`${mcuId}:3V3`, v);
    if (p.name === 'GND.1') pinWorldMap.set(`${mcuId}:GND`, v);
    if (p.name === 'GND.2') pinWorldMap.set(`${mcuId}:GND.1`, v);
    if (p.name === 'GND.3') pinWorldMap.set(`${mcuId}:GND.2`, v);
  });

  registerCinematicPart(
    mcuId,
    boardSpec.label,
    hardware.boardFamily === 'esp32'
      ? 'The main brain. Dual-core 240 MHz Xtensa MCU with built-in WiFi and Bluetooth, running the sketch firmware.'
      : 'The main brain. ATmega328P 8-bit AVR at 16 MHz with 32 KB flash, executing the sketch from the DIP-28 package.',
    '#ff7315',
    new THREE.Vector3(pcbX, pcbY, pcbZ + 0.3),
    Math.max(pcbW, pcbH) * 0.62,
  );

  /* ============ 2. MODULES (Wokwi art + 3D relief) ============ */
  const layoutZone = {
    x0: pcbX + pcbW * 0.5 + 0.45,
    x1: W * 0.5 - wall - 0.3,
    y0: H * 0.42,
    y1: -H * 0.42,
  };
  let cursorX = layoutZone.x0;
  let cursorY = layoutZone.y0;

  const parts = hardware.diagram.parts;
  parts.forEach((p) => {
    const t = p.type.toLowerCase();
    // NOTE: use the ordered artSpecForType() mapping (displays before the
    // MCU catch-all — 'ssd1306' contains 'd1' and would be skipped here).
    const mappedEarly = artSpecForType(t);
    if (mappedEarly?.kind === 'mcu') {
      return;
    }

    // ---- resistor: keep the axial 3D body (Wokwi has no board art for it) ----
    if (t.includes('resistor')) {
      const bands = decodeResistorBands(p.value ?? '220');
      const bodyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.44, 12);
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#e6c89c', roughness: 0.5 });
      const resBody = new THREE.Mesh(bodyGeo, bodyMat);
      resBody.rotation.z = Math.PI / 2;
      resBody.position.set(cursorX + 0.4, cursorY, pcbZ + 0.2);
      const leadGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8);
      const lead = new THREE.Mesh(leadGeo, metalMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.copy(resBody.position);
      internalsGroup.add(resBody, lead);
      disposables.push(bodyGeo, bodyMat, leadGeo);
      bands.forEach((bandColor, bi) => {
        const bGeo = new THREE.CylinderGeometry(0.116, 0.116, 0.045, 12);
        const bMat = new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.4 });
        const bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.rotation.z = Math.PI / 2;
        bMesh.position.set(resBody.position.x - 0.13 + bi * 0.085, cursorY, pcbZ + 0.2);
        internalsGroup.add(bMesh);
        disposables.push(bGeo, bMat);
      });
      pinWorldMap.set(`${p.id}:1`, new THREE.Vector3(resBody.position.x - 0.42, cursorY, pcbZ + 0.2));
      pinWorldMap.set(`${p.id}:2`, new THREE.Vector3(resBody.position.x + 0.42, cursorY, pcbZ + 0.2));
      advanceCursor(1.0);
      return;
    }

    const mapped = artSpecForType(t);
    if (!mapped) {
      // generic miniature module PCB (unmapped types)
      const pos = nextPos(0.7);
      const miniGeo = new THREE.BoxGeometry(0.7, 0.7, 0.12);
      const miniMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.48 });
      const mini = new THREE.Mesh(miniGeo, miniMat);
      mini.position.set(pos.x, pos.y, pcbZ + 0.06);
      const chipGeo = new THREE.BoxGeometry(0.32, 0.32, 0.14);
      const chip = new THREE.Mesh(chipGeo, bezelMat);
      chip.position.set(pos.x, pos.y, pcbZ + 0.16);
      internalsGroup.add(mini, chip);
      disposables.push(miniGeo, miniMat, chipGeo);
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pcbZ + 0.18));
      return;
    }

    const { spec, kind } = mapped;

    // scale to fit the module zone
    const zoneW = layoutZone.x1 - layoutZone.x0;
    const maxW = Math.min(zoneW, spec.wMm * S * 1.6);
    const maxH = Math.min(H * 0.55, spec.hMm * S * 1.6);
    const scale = Math.min(maxW / (spec.wMm * S), maxH / (spec.hMm * S), 1.6);
    const wU = spec.wMm * S * scale;
    const hU = spec.hMm * S * scale;
    const pos = nextPos(Math.max(wU, 0.55));

    // color from diagram attrs (LEDs / buttons)
    const rawColor = (p as { color?: string }).color;
    const recolor = spec.tintable && rawColor && rawColor.startsWith('#') ? rawColor : undefined;

    const pxPerMm = Math.max(8, Math.min(16, 640 / Math.max(spec.wMm, spec.hMm)));
    const tex = createWokwiTexture(spec, { pxPerMm, recolor, onReady: ready });
    const mesh = partBox(wU, hU, spec.thickness, tex, kindSideColor(kind));
    mesh.position.set(pos.x, pos.y, pcbZ + spec.thickness * 0.5 + 0.02);

    // ---- 3D relief so parts are not flat stickers ----
    if (kind === 'button') {
      const capGeo = new THREE.CylinderGeometry(wU * 0.32, wU * 0.33, spec.relief!, 28);
      const capMat = new THREE.MeshStandardMaterial({
        color: recolor ?? '#dc2626', roughness: 0.32, metalness: 0.05,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! * 0.4);
      internalsGroup.add(cap);
      disposables.push(capGeo, capMat);
    } else if (kind === 'buzzer') {
      const domeGeo = new THREE.CylinderGeometry(wU * 0.48, wU * 0.48, spec.relief!, 32);
      const domeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.42 });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! * 0.5);
      const holeGeo = new THREE.CylinderGeometry(wU * 0.09, wU * 0.09, 0.02, 12);
      const hole = new THREE.Mesh(holeGeo, new THREE.MeshStandardMaterial({ color: '#6b7280' }));
      hole.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! + 0.005);
      internalsGroup.add(dome, hole);
      disposables.push(domeGeo, domeMat, holeGeo);
    } else if (kind === 'pot') {
      const knobGeo = new THREE.CylinderGeometry(wU * 0.36, wU * 0.38, spec.relief!, 28);
      const knobMat = new THREE.MeshStandardMaterial({ color: '#e4e8eb', roughness: 0.36 });
      const knob = new THREE.Mesh(knobGeo, knobMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! * 0.45);
      internalsGroup.add(knob);
      disposables.push(knobGeo, knobMat);
    } else if (kind === 'led') {
      const lensGeo = new THREE.SphereGeometry(Math.max(wU, 0.16) * 0.5, 18, 14);
      const ledHex = recolor ?? '#ef4444';
      const lensMat = new THREE.MeshStandardMaterial({
        color: ledHex, emissive: ledHex, emissiveIntensity: 0.25, roughness: 0.18,
      });
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(pos.x, pos.y, pcbZ + spec.thickness + 0.07);
      internalsGroup.add(lens);
      disposables.push(lensGeo, lensMat);
    } else if (kind === 'sensor' || kind === 'display' || kind === 'module' || kind === 'keypad') {
      if (spec.relief && spec.relief > 0.15) {
        const glassGeo = new THREE.BoxGeometry(wU * 0.9, hU * 0.55, 0.03);
        const glassMat = new THREE.MeshPhysicalMaterial({
          color: '#0b1220', transparent: true, opacity: 0.35, roughness: 0.1, clearcoat: 1,
        });
        const glass = new THREE.Mesh(glassGeo, glassMat);
        glass.position.set(pos.x, pos.y - hU * 0.05, pcbZ + spec.thickness + 0.03);
        internalsGroup.add(glass);
        disposables.push(glassGeo, glassMat);
      }
    }
    internalsGroup.add(mesh);

    // ---- pin endpoints from the Wokwi table ----
    const partCenter = new THREE.Vector3(pos.x, pos.y, pcbZ + spec.thickness * 0.5);
    spec.pins.forEach((pin) => {
      const v = pinToWorld(partCenter, wU, hU, pin, 0.05);
      pinWorldMap.set(`${p.id}:${pin.name}`, v);
    });
    pinWorldMap.set(`${p.id}:*`, partCenter.clone());

    // ---- cinematic tour entry ----
    const label = cinematicLabel(p, kind, t);
    const desc = cinematicDesc(p, kind, t, hardware);
    const fact = pinFact(p, hardware);
    registerCinematicPart(
      p.id,
      label,
      fact ? `${desc} ${fact}` : desc,
      kindColor(kind),
      new THREE.Vector3(pos.x, pos.y, pcbZ + spec.thickness + 0.12),
      Math.max(wU, hU) * 0.72 + 0.18,
    );

    advanceCursor(Math.max(wU, 0.55));
  });

  function nextPos(wU: number): THREE.Vector3 {
    return new THREE.Vector3(cursorX + wU * 0.5, cursorY, pcbZ);
  }
  function advanceCursor(wU: number) {
    cursorX += wU + 0.22;
    if (cursorX > layoutZone.x1 - 0.3) {
      cursorX = layoutZone.x0;
      cursorY -= 0.95;
      if (cursorY < layoutZone.y1) cursorY = layoutZone.y1;
    }
  }

  /* ============ 3. WIRES (pin-to-pin, Circzy colors) ============ */
  const resolveEndpoint = (partId: string, pin: string, fallbackIdx: number): THREE.Vector3 => {
    const up = pin.toUpperCase();
    const exact = pinWorldMap.get(`${partId}:${up}`);
    if (exact) return exact.clone();
    // fuzzy pin matching through the wokwi tables
    const partType = parts.find((pp) => pp.id === partId)?.type.toLowerCase() ?? '';
    const mapped = artSpecForType(partType);
    if (mapped) {
      const m = matchWokwiPin(mapped.spec, pin);
      if (m) {
        const hit = pinWorldMap.get(`${partId}:${m.name}`);
        if (hit) return hit.clone();
      }
    }
    const wildcard = pinWorldMap.get(`${partId}:*`);
    if (wildcard) {
      return wildcard.clone().add(new THREE.Vector3(((fallbackIdx % 3) - 1) * 0.12, 0, 0));
    }
    const cleanNum = pin.replace(/[^0-9]/g, '');
    if (cleanNum) {
      const mcuMatch = pinWorldMap.get(`${mcuId}:${cleanNum}`);
      if (mcuMatch) return mcuMatch.clone();
    }
    return new THREE.Vector3(
      -W * 0.15 + ((fallbackIdx % 5) / 4) * W * 0.45,
      ((fallbackIdx % 3) - 1) * (H * 0.22),
      pcbZ + 0.34,
    );
  };

  const isPowerWire = (w: { from: { pin: string }; to: { pin: string } }) => {
    const p = `${w.from.pin} ${w.to.pin}`.toUpperCase();
    return /(^|\s)(5V|3V3|3\.3V|VCC|VDD|V\+|VIN|VBUS)(\s|$|\.)/.test(p);
  };
  const isGndWire = (w: { from: { pin: string }; to: { pin: string } }) => {
    const p = `${w.from.pin} ${w.to.pin}`.toUpperCase();
    return /(^|\s)(GND|VSS|AGND)(\.\d+)?(\s|$)/.test(p);
  };

  const dupontGeo = new THREE.BoxGeometry(0.11, 0.11, 0.24);
  disposables.push(dupontGeo);

  hardware.diagram.wires.slice(0, 26).forEach((w, idx) => {
    const pStart = resolveEndpoint(w.from.partId, w.from.pin, idx);
    const pEnd = resolveEndpoint(w.to.partId, w.to.pin, idx + 3);

    const power = isPowerWire(w);
    const gnd = isGndWire(w);
    const lift = power || gnd ? 0.18 + (idx % 3) * 0.05 : 0.5 + (idx % 4) * 0.08;
    const sideBend = power || gnd ? (idx % 2 === 0 ? 1 : -1) * 0.14 : ((idx % 3) - 1) * 0.22;

    const mid = new THREE.Vector3(
      (pStart.x + pEnd.x) * 0.5 + sideBend,
      (pStart.y + pEnd.y) * 0.5,
      Math.max(pStart.z, pEnd.z) + lift,
    );
    const curve = new THREE.CatmullRomCurve3([pStart, mid, pEnd]);
    const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.042, 8, false);

    const wireColor = power
      ? '#d92b2b'
      : gnd
        ? '#1c1c1c'
        : w.color && w.color.startsWith('#')
          ? w.color
          : '#f07f13';
    const tubeMat = new THREE.MeshStandardMaterial({ color: wireColor, roughness: 0.38, metalness: 0.05 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);

    const bootA = new THREE.Mesh(dupontGeo, blackPlasticMat);
    bootA.position.copy(pStart);
    bootA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(0).normalize());
    const bootB = new THREE.Mesh(dupontGeo, blackPlasticMat);
    bootB.position.copy(pEnd);
    bootB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(1).multiplyScalar(-1).normalize());

    internalsGroup.add(tube, bootA, bootB);
    disposables.push(tubeGeo, tubeMat);
  });

  return {
    cinematicParts,
    boardCenter: new THREE.Vector3(pcbX, pcbY, pcbZ),
  };
}

/* ------------------------------------------------------------------ */
/* Cinematic copy (grounded in the user's actual diagram)             */
/* ------------------------------------------------------------------ */

function kindSideColor(kind: string): string {
  switch (kind) {
    case 'mcu': return '#2b6b99';
    case 'display': return '#025caf';
    case 'button': return '#464646';
    case 'buzzer': return '#1a1a1a';
    case 'sensor': return '#0f766e';
    case 'module': return '#1e3a8a';
    case 'keypad': return '#1f2937';
    default: return '#334155';
  }
}

function kindColor(kind: string): string {
  switch (kind) {
    case 'mcu': return '#ff7315';
    case 'display': return '#ffd166';
    case 'button': return '#ff6b6b';
    case 'buzzer': return '#ff6b6b';
    case 'sensor': return '#4af584';
    case 'module': return '#38e4ff';
    case 'keypad': return '#ffd166';
    case 'pot': return '#ffd166';
    case 'led': return '#ff6b6b';
    case 'actuator': return '#ffd166';
    default: return '#38e4ff';
  }
}

function cinematicLabel(p: { id: string; type: string; value?: string }, kind: string, t: string): string {
  if (kind === 'mcu') return 'MCU Board';
  if (kind === 'display') return t.includes('lcd') ? 'LCD 1602 Display' : 'SSD1306 OLED 128×64';
  if (kind === 'button') return 'Push Button';
  if (kind === 'buzzer') return 'Piezo Buzzer';
  if (kind === 'sensor') return t === 'hc-sr04' ? 'HC-SR04 Ultrasonic' : 'DHT22 Temp/Humidity';
  if (kind === 'keypad') return 'Membrane Keypad';
  if (kind === 'module') return t === 'ds1307' ? 'DS1307 RTC' : 'MPU-6050 IMU';
  if (kind === 'pot') return 'Potentiometer';
  if (kind === 'actuator') return 'Servo Motor';
  if (kind === 'led') return 'LED';
  return p.type;
}

function cinematicDesc(
  p: { id: string; type: string },
  kind: string,
  t: string,
  hw: DetectedHardware,
): string {
  switch (kind) {
    case 'display':
      return 'The primary user interface — the firmware renders live telemetry and menus onto this display over I2C.';
    case 'button':
      return 'Momentary tactile switch pulling a digital input LOW when pressed (INPUT_PULLUP in the sketch).';
    case 'buzzer':
      return 'Audible feedback transducer driven by tone() PWM — beeps for alerts, confirmations and melodies.';
    case 'sensor':
      return t === 'hc-sr04'
        ? 'Time-of-flight distance sensor: TRIG emits a 40 kHz pulse train, ECHO returns the round-trip time.'
        : 'Digital temperature and humidity sensor with a single-wire protocol, polled by the firmware for climate readings.';
    case 'keypad':
      return 'Rows × columns matrix scanned by the firmware to detect key presses with a minimal number of GPIO pins.';
    case 'module':
      return t === 'ds1307'
        ? 'Real-time clock backed by a CR2032 coin cell, keeping accurate time over I2C even when main power is off.'
        : '6-axis inertial measurement unit: 3-axis accelerometer + 3-axis gyroscope over I2C for motion tracking.';
    case 'pot':
      return 'Analog input dial: the wiper voltage is read by the ADC and mapped to firmware parameters.';
    case 'actuator':
      return 'Closed-loop positional actuator: the firmware sends PWM width in microseconds to rotate the shaft 0–180°.';
    case 'led':
      return 'Indicator light driven directly by MCU GPIO through a current-limiting resistor, showing firmware state at a glance.';
    default:
      return 'Component wired into the build.';
  }
}

/** Real wiring fact for this part, read from the user's diagram. */
function pinFact(p: { id: string }, hw: DetectedHardware): string | null {
  const wires = hw.diagram.wires.filter(
    (w) => w.from.partId === p.id || w.to.partId === p.id,
  );
  if (wires.length === 0) return null;
  const facts = wires.slice(0, 3).map((w) => {
    const mine = w.from.partId === p.id ? w.from.pin : w.to.pin;
    const other = w.from.partId === p.id ? w.to : w.from;
    const otherType = hw.diagram.parts.find((pp) => pp.id === other.partId)?.type ?? '';
    const otherIsMcu = /arduino|esp|nodemcu|pico|bluepill|d1/i.test(otherType);
    const dest = otherIsMcu ? `MCU ${other.pin.toUpperCase()}` : other.pin.toUpperCase();
    return `${mine.toUpperCase()} → ${dest}`;
  });
  return `Wired: ${facts.join(' · ')}`;
}
