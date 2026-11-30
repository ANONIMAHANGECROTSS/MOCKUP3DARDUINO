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
  /**
   * Faceplate slot positions (world X/Y) the viewport computed for each
   * control it renders on the lid — screen center, button grid centers,
   * buzzer grille spot. Internal parts are placed AT these positions so
   * the inside of the build lines up exactly with the outside controls.
   */
  faceplateSlots?: {
    screen?: THREE.Vector3;
    buttons: THREE.Vector3[];
    buzzer?: THREE.Vector3;
    keypad?: THREE.Vector3;
  };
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
  faceplateSlots,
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

  /* ============ 1. MCU BOARD (pure Wokwi art top + real 3D relief) ============ */
  const unoSpec = WOKWI_PART_ART['arduino-uno'];
  const unoBody = unoSpec.body ?? { xMm: 0, yMm: 0, wMm: unoSpec.wMm, hMm: unoSpec.hMm };
  const maxPcbW = W - 1.2;
  const maxPcbH = H - 1.0;
  const unoScale = Math.min(maxPcbW / unoSpec.wMm, maxPcbH / unoSpec.hMm, S);
  const artW = unoSpec.wMm * unoScale;
  const artH = unoSpec.hMm * unoScale;
  const bodyW = unoBody.wMm * unoScale;
  const bodyH = unoBody.hMm * unoScale;
  // art center offset so the PCB BODY (not the leg margin) is what we place
  const artToBodyDx = (unoBody.xMm + unoBody.wMm / 2 - unoSpec.wMm / 2) * unoScale;
  const artToBodyDy = (unoBody.yMm + unoBody.hMm / 2 - unoSpec.hMm / 2) * unoScale;
  const pcbW = artW;
  const pcbH = artH;
  const pcbX = -W * 0.5 + wall + pcbW * 0.5 + 0.12 - artToBodyDx;
  const pcbY = -H * 0.08 - artToBodyDy;

  const unoTex = createWokwiTexture(unoSpec, { pxPerMm: 10, onReady: ready });
  const pcbMesh = partBox(pcbW, pcbH, unoSpec.thickness, unoTex, boardSpec.pcbColor);
  pcbMesh.position.set(pcbX, pcbY, pcbZ);
  internalsGroup.add(pcbMesh);

  /* ---- real 3D component relief on the Uno — positions measured from the
     Wokwi art itself (mm in viewBox space, origin top-left):
       USB-B jack  : x 0..11,  y 9.7..21.7  (left edge, vertical)
       barrel jack : x ~2..7,  y 48.5..53    (bottom-left)
       ATmega DIP  : center (34.2, 35.9)     (below the logo, horizontal)
       reset button: (14.1, 4.4) + 6.2x6.0   (top edge)
     headers follow the Wokwi pinInfo rows (px/10 → mm). ---- */
  {
    // helper: art-space mm → world offset from the board center
    const ax = (mm: number) => (mm - unoSpec.wMm / 2) * unoScale;
    const ay = (mm: number) => -(mm - unoSpec.hMm / 2) * unoScale;

    // USB-B jack (silver shield, black insert) — left edge, vertical.
    // Split into 3 stacked boxes: metal base, silver "house", dark insert.
    const usbBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 1.6, 0.2),
      new THREE.MeshStandardMaterial({ color: '#8f959d', roughness: 0.4, metalness: 0.8 }),
    );
    usbBase.position.set(pcbX + ax(4.1), pcbY + ay(15.7), pcbZ + 0.2);
    const usbHouse = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 1.6, 0.3),
      new THREE.MeshStandardMaterial({ color: '#cfd4da', roughness: 0.28, metalness: 0.92 }),
    );
    usbHouse.position.set(pcbX + ax(4.1), pcbY + ay(15.7), pcbZ + 0.42);
    const usbHole = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 1.28, 0.06),
      new THREE.MeshStandardMaterial({ color: '#07090d', roughness: 0.75 }),
    );
    usbHole.position.set(pcbX + ax(4.1), pcbY + ay(15.7), pcbZ + 0.585);
    internalsGroup.add(usbBase, usbHouse, usbHole);
    disposables.push(usbBase.geometry, usbBase.material as THREE.Material,
      usbHouse.geometry, usbHouse.material as THREE.Material,
      usbHole.geometry, usbHole.material as THREE.Material);

    // Barrel power jack — bottom-left: dark cylinder recessed in a square
    // housing with a silver collar ring facing the user (classic Uno look).
    const barrelHousing = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 1.5, 0.44),
      new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.45 }),
    );
    barrelHousing.position.set(pcbX + ax(4.6), pcbY + ay(50.4), pcbZ + 0.24);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.4, 20),
      new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.4 }),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(pcbX + ax(4.6), pcbY + ay(50.4), pcbZ + 0.52);
    const barrelCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.08, 20),
      new THREE.MeshStandardMaterial({ color: '#aeb4bc', roughness: 0.3, metalness: 0.88 }),
    );
    barrelCollar.rotation.x = Math.PI / 2;
    barrelCollar.position.set(pcbX + ax(4.6), pcbY + ay(50.4), pcbZ + 0.66);
    const barrelPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.3, 10),
      metalMat,
    );
    barrelPin.rotation.x = Math.PI / 2;
    barrelPin.position.set(pcbX + ax(4.6), pcbY + ay(50.4), pcbZ + 0.72);
    internalsGroup.add(barrelHousing, barrel, barrelCollar, barrelPin);
    disposables.push(barrelHousing.geometry, barrelHousing.material as THREE.Material,
      barrel.geometry, barrel.material as THREE.Material,
      barrelCollar.geometry, barrelCollar.material as THREE.Material, barrelPin.geometry);

    // ATmega328P DIP-28 — horizontal, center of the lower board
    const dipBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.9, 0.28),
      new THREE.MeshStandardMaterial({ color: '#0b0d12', roughness: 0.42 }),
    );
    dipBody.position.set(pcbX + ax(34.2), pcbY + ay(35.9), pcbZ + 0.26);
    // DIP legs: two rows flanking the body
    const legGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.22, 6);
    for (let i = 0; i < 14; i++) {
      const lx = ax(34.2 - 1.6 + i * 0.245);
      for (const lyMm of [35.0, 36.8]) {
        const leg = new THREE.Mesh(legGeo, metalMat);
        leg.position.set(pcbX + lx, pcbY + ay(lyMm), pcbZ + 0.2);
        internalsGroup.add(leg);
      }
    }
    // notch (pin-1 marker) on the DIP left end
    const notch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: '#1a1e26', roughness: 0.6 }),
    );
    notch.rotation.z = Math.PI / 2;
    notch.position.set(pcbX + ax(32.4), pcbY + ay(35.9), pcbZ + 0.40);
    internalsGroup.add(dipBody, notch);
    disposables.push(dipBody.geometry, dipBody.material as THREE.Material,
      notch.geometry, notch.material as THREE.Material, legGeo);

    // Header rows: black female socket strips with gold contacts inside —
    // the Wokwi art shows them at the top (digital) and bottom (power/analog)
    const hdrGeo = new THREE.BoxGeometry(0.26, 0.26, 0.42);
    const hdrMat = new THREE.MeshStandardMaterial({ color: '#0c0e12', roughness: 0.45 });
    const hdrPinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8);
    const topRowXs = [8.7, 9.7, 10.6, 11.55, 12.5, 13.45, 14.4, 15.35, 16.3, 17.3,
                      18.9, 19.85, 20.85, 21.75, 22.7, 23.65, 24.6, 25.55];
    topRowXs.forEach((mm) => {
      const h = new THREE.Mesh(hdrGeo, hdrMat);
      h.position.set(pcbX + ax(mm), pcbY + ay(2.6), pcbZ + 0.36);
      const pin = new THREE.Mesh(hdrPinGeo, goldMat);
      pin.position.set(pcbX + ax(mm), pcbY + ay(2.6), pcbZ + 0.56);
      internalsGroup.add(h, pin);
    });
    const botRowXs = [13.1, 14.05, 15.0, 16.0, 16.95, 17.9, 18.85, 19.3,
                      20.8, 21.75, 22.75, 23.65, 24.6, 25.55];
    botRowXs.forEach((mm) => {
      const h = new THREE.Mesh(hdrGeo, hdrMat);
      h.position.set(pcbX + ax(mm), pcbY + ay(50.9), pcbZ + 0.36);
      const pin = new THREE.Mesh(hdrPinGeo, goldMat);
      pin.position.set(pcbX + ax(mm), pcbY + ay(50.9), pcbZ + 0.56);
      internalsGroup.add(h, pin);
    });
    disposables.push(hdrGeo, hdrMat, hdrPinGeo);

    // 16 MHz crystal (silver capsule) near the ATmega + two electrolytic caps
    const xtal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.5, 12),
      new THREE.MeshStandardMaterial({ color: '#c7ccd3', roughness: 0.25, metalness: 0.9 }),
    );
    xtal.rotation.z = Math.PI / 2;
    xtal.position.set(pcbX + ax(41.5), pcbY + ay(33.5), pcbZ + 0.24);
    internalsGroup.add(xtal);
    disposables.push(xtal.geometry, xtal.material as THREE.Material);
    [21.5, 24.5].forEach((mm, i) => {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.4, 14),
        new THREE.MeshStandardMaterial({
          color: i === 0 ? '#1e293b' : '#0f172a', roughness: 0.35,
        }),
      );
      cap.position.set(pcbX + ax(mm), pcbY + ay(40.5 + i * 2), pcbZ + 0.28);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.185, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 }),
      );
      stripe.position.copy(cap.position);
      stripe.position.y -= 0.13;
      internalsGroup.add(cap, stripe);
      disposables.push(cap.geometry, cap.material as THREE.Material, stripe.geometry,
        stripe.material as THREE.Material);
    });

    // Reset button (silver tact) at the art's reset position
    const rst = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.6, 0.2),
      new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.35, metalness: 0.8 }),
    );
    rst.position.set(pcbX + ax(14.1 + 3.1), pcbY + ay(4.4 + 3.0), pcbZ + 0.26);
    internalsGroup.add(rst);
    disposables.push(rst.geometry, rst.material as THREE.Material);
  }

  /* ---- PCB standoffs: brass hex spacers screwing the board to the case
     floor — the board no longer floats (VLM issue #24) ---- */
  {
    const standoffMat = new THREE.MeshStandardMaterial({
      color: '#c9a227', roughness: 0.35, metalness: 0.85,
    });
    const standoffGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.42, 6);
    const screwGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10);
    const hw = bodyW / 2 - 0.35;
    const hh = bodyH / 2 - 0.35;
    const cx = pcbX + artToBodyDx;
    const cy = pcbY + artToBodyDy;
    [
      [cx - hw, cy + hh], [cx + hw, cy + hh],
      [cx - hw, cy - hh], [cx + hw, cy - hh],
    ].forEach(([sx, sy]) => {
      const spacer = new THREE.Mesh(standoffGeo, standoffMat);
      spacer.position.set(sx, sy, pcbZ - 0.29);
      const screw = new THREE.Mesh(screwGeo, metalMat);
      screw.position.set(sx, sy, pcbZ + 0.12);
      internalsGroup.add(spacer, screw);
    });
    disposables.push(standoffGeo, standoffMat, screwGeo);
  }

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
  // Faceplate alignment: the viewport tells us where each external control
  // sits on the lid (screen window, button caps, buzzer grille). Internal
  // parts snap to those exact X/Y positions so the inside matches the
  // outside — button under button, display under its window.
  const slots: NonNullable<BuildCirczyInternalsParams['faceplateSlots']> =
    faceplateSlots ?? { buttons: [] };
  let buttonSlotIdx = 0;

  const layoutZone = {
    x0: pcbX + pcbW * 0.5 + 0.45,
    x1: W * 0.5 - wall - 0.3,
    y0: H * 0.42,
    y1: -H * 0.42,
  };
  let cursorX = layoutZone.x0;
  let cursorY = layoutZone.y0;

  /** Where should this part go? Faceplate slot first, cursor otherwise. */
  const slotFor = (kind: string): { x: number; y: number } => {
    if (kind === 'display' && slots.screen) {
      return { x: slots.screen.x, y: slots.screen.y };
    }
    if (kind === 'button' && buttonSlotIdx < slots.buttons.length) {
      return { x: slots.buttons[buttonSlotIdx].x, y: slots.buttons[buttonSlotIdx].y };
    }
    if (kind === 'buzzer' && slots.buzzer) {
      return { x: slots.buzzer.x, y: slots.buzzer.y };
    }
    if (kind === 'keypad' && slots.keypad) {
      return { x: slots.keypad.x, y: slots.keypad.y };
    }
    return { x: cursorX, y: cursorY };
  };
  const consumeSlot = (kind: string) => {
    if (kind === 'button') buttonSlotIdx++;
  };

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

    // scale to fit the module zone (based on the real product footprint)
    const body = spec.body ?? { xMm: 0, yMm: 0, wMm: spec.wMm, hMm: spec.hMm };
    const zoneW = layoutZone.x1 - layoutZone.x0;
    const maxW = Math.min(zoneW, spec.wMm * S * 1.6);
    const maxH = Math.min(H * 0.55, spec.hMm * S * 1.6);
    let scale = Math.min(maxW / (spec.wMm * S), maxH / (spec.hMm * S), 1.6);
    // Slotted buttons mirror the EXTERNAL cap size (~0.84 wide incl. collar):
    // a 12mm tactile footprint would swallow the faceplate grid.
    const isSlottedButton =
      kind === 'button' && buttonSlotIdx < slots.buttons.length;
    if (isSlottedButton) {
      scale = Math.min(scale, 0.84 / (body.wMm * S));
    }
    const wU = spec.wMm * S * scale;
    const hU = spec.hMm * S * scale;
    // center the product BODY on the slot (legs/margins hang off)
    const bodyDx = (body.xMm + body.wMm / 2 - spec.wMm / 2) * S * scale;
    const bodyDy = (body.yMm + body.hMm / 2 - spec.hMm / 2) * S * scale;
    // snap to the matching faceplate slot when one exists (inside ↔ outside)
    const slot = slotFor(kind);
    const pos = { x: slot.x - bodyDx, y: slot.y + bodyDy };
    const hadSlot =
      (kind === 'display' && !!slots.screen) ||
      (kind === 'button' && buttonSlotIdx < slots.buttons.length) ||
      (kind === 'buzzer' && !!slots.buzzer) ||
      (kind === 'keypad' && !!slots.keypad);
    if (hadSlot) {
      consumeSlot(kind);
    } else {
      // no slot for this part: lay it out on the spare cursor area so it
      // never stacks on top of a slotted part
      pos.x = cursorX + wU * 0.5;
      pos.y = cursorY;
      advanceCursor(Math.max(wU, 0.55));
    }

    // color from diagram attrs (LEDs / buttons)
    const rawColor = (p as { color?: string }).color;
    const recolor = spec.tintable && rawColor && rawColor.startsWith('#') ? rawColor : undefined;

    const pxPerMm = Math.max(8, Math.min(16, 640 / Math.max(spec.wMm, spec.hMm)));
    const tex = createWokwiTexture(spec, { pxPerMm, recolor, onReady: ready });
    const mesh = partBox(wU, hU, spec.thickness, tex, kindSideColor(kind));
    mesh.position.set(pos.x, pos.y, pcbZ + spec.thickness * 0.5 + 0.02);

    // ---- 3D relief so parts are not flat stickers ----
    if (kind === 'button') {
      // tactile switch: black base + colored plunger aimed at the faceplate cap
      const baseGeo = new THREE.BoxGeometry(body.wMm * S * scale * 0.92, body.hMm * S * scale * 0.92, 0.16);
      const base = new THREE.Mesh(baseGeo, blackPlasticMat);
      base.position.set(pos.x, pos.y, pcbZ + spec.thickness + 0.09);
      const plungerGeo = new THREE.CylinderGeometry(wU * 0.14, wU * 0.15, 0.3, 20);
      const plungerMat = new THREE.MeshStandardMaterial({
        color: '#181c24', roughness: 0.45,
      });
      const plunger = new THREE.Mesh(plungerGeo, plungerMat);
      plunger.rotation.x = Math.PI / 2;
      plunger.position.set(pos.x, pos.y, pcbZ + spec.thickness + 0.3);
      internalsGroup.add(base, plunger);
      disposables.push(baseGeo, plungerGeo, plungerMat);
    } else if (kind === 'buzzer') {
      // piezo: black cylindrical can with a central sound hole, plus the
      // two solder legs from the Wokwi art (red = positive)
      const canR = (body.wMm / 2) * S * scale;
      const domeGeo = new THREE.CylinderGeometry(canR, canR, spec.relief!, 32);
      const domeMat = new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.42 });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! * 0.5 + 0.02);
      const holeGeo = new THREE.CylinderGeometry(canR * 0.16, canR * 0.16, 0.03, 12);
      const hole = new THREE.Mesh(holeGeo, new THREE.MeshStandardMaterial({ color: '#4b5563' }));
      hole.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! + 0.025);
      // fine wire-mesh dome over the piezo — visible through the faceplate
      // grille holes, adding perforation depth
      const meshGeo = new THREE.SphereGeometry(
        canR * 0.98, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.35,
      );
      const meshMat = new THREE.MeshStandardMaterial({
        color: '#3a4048', roughness: 0.55, metalness: 0.6,
        wireframe: true,
      });
      const meshDome = new THREE.Mesh(meshGeo, meshMat);
      meshDome.rotation.x = Math.PI;
      meshDome.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! + 0.01);
      const legGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6);
      for (const dx of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(legGeo, dx > 0 ? goldMat : metalMat);
        leg.position.set(pos.x + dx, pos.y + canR + 0.1, pcbZ + 0.18);
        internalsGroup.add(leg);
      }
      internalsGroup.add(dome, hole, meshDome);
      disposables.push(domeGeo, domeMat, holeGeo, hole.material as THREE.Material,
        meshGeo, meshMat, legGeo);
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
    } else if (kind === 'sensor') {
      // DHT22 / HC-SR04: raised sensor element matching the Wokwi art
      if (spec.relief && spec.relief > 0.15) {
        const gridGeo = new THREE.BoxGeometry(wU * 0.34, hU * 0.4, spec.relief! * 0.5);
        const gridMat = new THREE.MeshStandardMaterial({ color: '#e8eaed', roughness: 0.65 });
        const grid = new THREE.Mesh(gridGeo, gridMat);
        grid.position.set(pos.x, pos.y, pcbZ + spec.thickness + spec.relief! * 0.25);
        internalsGroup.add(grid);
        disposables.push(gridGeo, gridMat);
      }
    }
    // NOTE: displays keep their pure Wokwi art surface — the screen area is
    // already drawn on it; an extra glass box would only dim the art.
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

  hardware.diagram.wires.slice(0, 26).forEach((w, idx) => {
    const pStart = resolveEndpoint(w.from.partId, w.from.pin, idx);
    const pEnd = resolveEndpoint(w.to.partId, w.to.pin, idx + 3);

    const power = isPowerWire(w);
    const gnd = isGndWire(w);
    // Dupont harness routing: low along the board with a clear catenary
    // sag between endpoints (real jumpers droop, they never run straight).
    const lift = 0.16 + (idx % 4) * 0.05;
    const sideBend = power || gnd ? (idx % 2 === 0 ? 1 : -1) * 0.16 : ((idx % 3) - 1) * 0.24;

    // Jumper path with a natural sag: pin → up a touch → sagging mid → pin
    const sagZ = Math.max(pStart.z, pEnd.z) + lift;
    const a = pStart.clone();
    const b = pEnd.clone();
    a.z += 0.08;
    b.z += 0.08;
    const mid = new THREE.Vector3(
      (a.x + b.x) * 0.5 + sideBend,
      (a.y + b.y) * 0.5 + sideBend * 0.5,
      sagZ,
    );
    // two intermediate points make the droop read clearly at any length
    const q1 = a.clone().lerp(mid, 0.42);
    q1.z += 0.1;
    const q2 = b.clone().lerp(mid, 0.42);
    q2.z += 0.1;
    const curve = new THREE.CatmullRomCurve3([a, q1, mid, q2, b]);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.04, 8, false);

    const wireColor = power
      ? '#d92b2b'
      : gnd
        ? '#1c1c1c'
        : w.color && w.color.startsWith('#')
          ? w.color
          : '#f07f13';
    const tubeMat = new THREE.MeshStandardMaterial({ color: wireColor, roughness: 0.38, metalness: 0.05 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);

    // Dupont boots: 1x1 housing shell, then a visible gold crimp/solder
    // stub bridging boot → part so no wire terminates in mid-air
    const bootGeo = new THREE.BoxGeometry(0.12, 0.12, 0.26);
    const crimpGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6);
    const bootA = new THREE.Mesh(bootGeo, blackPlasticMat);
    bootA.position.copy(a);
    bootA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(0).normalize());
    const crimpA = new THREE.Mesh(crimpGeo, goldMat);
    crimpA.position.copy(pStart);
    const bootB = new THREE.Mesh(bootGeo, blackPlasticMat);
    bootB.position.copy(b);
    bootB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(1).multiplyScalar(-1).normalize());
    const crimpB = new THREE.Mesh(crimpGeo, goldMat);
    crimpB.position.copy(pEnd);

    internalsGroup.add(tube, bootA, bootB, crimpA, crimpB);
    disposables.push(tubeGeo, tubeMat, bootGeo, crimpGeo);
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
