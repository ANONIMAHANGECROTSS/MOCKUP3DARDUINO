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
  /** inner depth of the enclosure (scene units) — parts must stay below it */
  D?: number;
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
  D = 3.0,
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
  // The PCB BODY must fit inside the inner cavity with breathing room on
  // both sides (wall thickness counted twice + padding) — this is what
  // stops the board corners from poking through the case walls.
  const innerW = W - 2 * wall - 0.3;
  const innerH = H - 2 * wall - 0.3;
  const maxPcbW = Math.min(W - 1.2, innerW);
  const maxPcbH = Math.min(H - 1.0, innerH);
  const unoScale = Math.min(maxPcbW / unoBody.wMm, maxPcbH / unoBody.hMm, S);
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
  // vertical clamp: the PCB body must stay inside the cavity's Y range too
  const pcbBodyTop = pcbY + artToBodyDy + bodyH / 2;
  const pcbBodyBottom = pcbY + artToBodyDy - bodyH / 2;
  const innerTop = H * 0.5 - wall - 0.15;
  const innerBottom = -(H * 0.5 - wall - 0.15);
  const pcbDrift =
    pcbBodyTop > innerTop
      ? innerTop - pcbBodyTop
      : pcbBodyBottom < innerBottom
        ? innerBottom - pcbBodyBottom
        : 0;

  const unoTex = createWokwiTexture(unoSpec, { pxPerMm: 10, onReady: ready });
  const pcbMesh = partBox(pcbW, pcbH, unoSpec.thickness, unoTex, boardSpec.pcbColor);
  pcbMesh.position.set(pcbX, pcbY + pcbDrift, pcbZ);
  internalsGroup.add(pcbMesh);

  /* ---- real 3D component relief on the Uno. EVERY dimension is physical
     mm scaled by unoScale — positions AND sizes, so a small case shrinks the
     parts with the board instead of letting fixed-size blocks pile up into
     a white blob (user-reported bug). Wokwi art coordinates (viewBox mm):
       USB-B jack  : x 0..11,  y 9.7..21.7  (left edge, vertical)
       barrel jack : x ~2..7,  y 48.5..53    (bottom-left)
       ATmega DIP  : center (34.2, 35.9)     (below the logo, horizontal)
       reset button: (14.1, 4.4) + 6.2x6.0   (top edge)
     headers follow the Wokwi pinInfo rows (px/10 → mm). ---- */
  {
    const driftY = pcbY + pcbDrift;
    // helper: art-space mm → world offset from the board center
    const ax = (mm: number) => (mm - unoSpec.wMm / 2) * unoScale;
    const ay = (mm: number) => -(mm - unoSpec.hMm / 2) * unoScale;
    // physical mm → scene units (same scale as the board art)
    const u = (mm: number) => mm * unoScale;

    // USB-B jack (silver shield, black insert) — left edge, vertical.
    const usbBase = new THREE.Mesh(
      new THREE.BoxGeometry(u(10.5), u(16), u(2)),
      new THREE.MeshStandardMaterial({ color: '#8f959d', roughness: 0.4, metalness: 0.8 }),
    );
    usbBase.position.set(pcbX + ax(4.1), driftY + ay(15.7), pcbZ + unoSpec.thickness + u(1));
    const usbHouse = new THREE.Mesh(
      new THREE.BoxGeometry(u(10.5), u(16), u(3)),
      new THREE.MeshStandardMaterial({ color: '#cfd4da', roughness: 0.28, metalness: 0.92 }),
    );
    usbHouse.position.set(pcbX + ax(4.1), driftY + ay(15.7), pcbZ + unoSpec.thickness + u(3));
    const usbHole = new THREE.Mesh(
      new THREE.BoxGeometry(u(6.2), u(12.8), u(0.6)),
      new THREE.MeshStandardMaterial({ color: '#07090d', roughness: 0.75 }),
    );
    usbHole.position.set(pcbX + ax(4.1), driftY + ay(15.7), pcbZ + unoSpec.thickness + u(5.5));
    internalsGroup.add(usbBase, usbHouse, usbHole);
    disposables.push(usbBase.geometry, usbBase.material as THREE.Material,
      usbHouse.geometry, usbHouse.material as THREE.Material,
      usbHole.geometry, usbHole.material as THREE.Material);

    // Barrel power jack — bottom-left: dark cylinder in a square housing
    // with a silver collar ring (classic Uno look).
    const barrelHousing = new THREE.Mesh(
      new THREE.BoxGeometry(u(12.5), u(15), u(4.4)),
      new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.45 }),
    );
    barrelHousing.position.set(pcbX + ax(4.6), driftY + ay(50.4), pcbZ + unoSpec.thickness + u(2.2));
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(u(4.2), u(4.2), u(4), 20),
      new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.4 }),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(pcbX + ax(4.6), driftY + ay(50.4), pcbZ + unoSpec.thickness + u(5));
    const barrelCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(u(5.2), u(5.2), u(0.8), 20),
      new THREE.MeshStandardMaterial({ color: '#aeb4bc', roughness: 0.3, metalness: 0.88 }),
    );
    barrelCollar.rotation.x = Math.PI / 2;
    barrelCollar.position.set(pcbX + ax(4.6), driftY + ay(50.4), pcbZ + unoSpec.thickness + u(6.4));
    const barrelPin = new THREE.Mesh(
      new THREE.CylinderGeometry(u(1.3), u(1.3), u(3), 10),
      metalMat,
    );
    barrelPin.rotation.x = Math.PI / 2;
    barrelPin.position.set(pcbX + ax(4.6), driftY + ay(50.4), pcbZ + unoSpec.thickness + u(7));
    internalsGroup.add(barrelHousing, barrel, barrelCollar, barrelPin);
    disposables.push(barrelHousing.geometry, barrelHousing.material as THREE.Material,
      barrel.geometry, barrel.material as THREE.Material,
      barrelCollar.geometry, barrelCollar.material as THREE.Material, barrelPin.geometry);

    // ATmega328P DIP-28 — horizontal, center of the lower board
    const dipBody = new THREE.Mesh(
      new THREE.BoxGeometry(u(35), u(9), u(2.8)),
      new THREE.MeshStandardMaterial({ color: '#0b0d12', roughness: 0.42 }),
    );
    dipBody.position.set(pcbX + ax(34.2), driftY + ay(35.9), pcbZ + unoSpec.thickness + u(1.6));
    // DIP legs: two rows flanking the body
    const legGeo = new THREE.CylinderGeometry(u(0.28), u(0.28), u(2.2), 6);
    for (let i = 0; i < 14; i++) {
      const lx = ax(34.2 - 16 + i * 2.45);
      for (const lyMm of [35.0, 36.8]) {
        const leg = new THREE.Mesh(legGeo, metalMat);
        leg.position.set(pcbX + lx, driftY + ay(lyMm), pcbZ + unoSpec.thickness + u(1.4));
        internalsGroup.add(leg);
      }
    }
    // notch (pin-1 marker) on the DIP left end
    const notch = new THREE.Mesh(
      new THREE.CylinderGeometry(u(1.1), u(1.1), u(0.5), 10),
      new THREE.MeshStandardMaterial({ color: '#1a1e26', roughness: 0.6 }),
    );
    notch.rotation.z = Math.PI / 2;
    notch.position.set(pcbX + ax(32.4), driftY + ay(35.9), pcbZ + unoSpec.thickness + u(3.1));
    internalsGroup.add(dipBody, notch);
    disposables.push(dipBody.geometry, dipBody.material as THREE.Material,
      notch.geometry, notch.material as THREE.Material, legGeo);

    // Header rows: black female socket strips with gold contacts —
    // the Wokwi art shows them at the top (digital) and bottom (power/analog)
    const hdrGeo = new THREE.BoxGeometry(u(2.6), u(2.6), u(4.2));
    const hdrMat = new THREE.MeshStandardMaterial({ color: '#0c0e12', roughness: 0.45 });
    const hdrPinGeo = new THREE.CylinderGeometry(u(0.6), u(0.6), u(1), 8);
    const topRowXs = [8.7, 9.7, 10.6, 11.55, 12.5, 13.45, 14.4, 15.35, 16.3, 17.3,
                      18.9, 19.85, 20.85, 21.75, 22.7, 23.65, 24.6, 25.55];
    topRowXs.forEach((mm) => {
      const h = new THREE.Mesh(hdrGeo, hdrMat);
      h.position.set(pcbX + ax(mm), driftY + ay(2.6), pcbZ + unoSpec.thickness + u(2.4));
      const pin = new THREE.Mesh(hdrPinGeo, goldMat);
      pin.position.set(pcbX + ax(mm), driftY + ay(2.6), pcbZ + unoSpec.thickness + u(4.8));
      internalsGroup.add(h, pin);
    });
    const botRowXs = [13.1, 14.05, 15.0, 16.0, 16.95, 17.9, 18.85, 19.3,
                      20.8, 21.75, 22.75, 23.65, 24.6, 25.55];
    botRowXs.forEach((mm) => {
      const h = new THREE.Mesh(hdrGeo, hdrMat);
      h.position.set(pcbX + ax(mm), driftY + ay(50.9), pcbZ + unoSpec.thickness + u(2.4));
      const pin = new THREE.Mesh(hdrPinGeo, goldMat);
      pin.position.set(pcbX + ax(mm), driftY + ay(50.9), pcbZ + unoSpec.thickness + u(4.8));
      internalsGroup.add(h, pin);
    });
    disposables.push(hdrGeo, hdrMat, hdrPinGeo);

    // 16 MHz crystal (silver capsule) + two electrolytic caps
    const xtal = new THREE.Mesh(
      new THREE.CylinderGeometry(u(1.3), u(1.3), u(5), 12),
      new THREE.MeshStandardMaterial({ color: '#c7ccd3', roughness: 0.25, metalness: 0.9 }),
    );
    xtal.rotation.z = Math.PI / 2;
    xtal.position.set(pcbX + ax(41.5), driftY + ay(33.5), pcbZ + unoSpec.thickness + u(1.7));
    internalsGroup.add(xtal);
    disposables.push(xtal.geometry, xtal.material as THREE.Material);
    [21.5, 24.5].forEach((mm, i) => {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(u(1.8), u(1.8), u(4), 14),
        new THREE.MeshStandardMaterial({
          color: i === 0 ? '#1e293b' : '#0f172a', roughness: 0.35,
        }),
      );
      cap.position.set(pcbX + ax(mm), driftY + ay(40.5 + i * 2), pcbZ + unoSpec.thickness + u(2.4));
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(u(1.85), u(1.85), u(1), 14),
        new THREE.MeshStandardMaterial({ color: '#d8dee9', roughness: 0.5 }),
      );
      stripe.position.copy(cap.position);
      stripe.position.y -= u(1.3);
      internalsGroup.add(cap, stripe);
      disposables.push(cap.geometry, cap.material as THREE.Material, stripe.geometry,
        stripe.material as THREE.Material);
    });

    // Reset button (silver tact) at the art's reset position
    const rst = new THREE.Mesh(
      new THREE.BoxGeometry(u(6.2), u(6), u(2)),
      new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.35, metalness: 0.8 }),
    );
    rst.position.set(pcbX + ax(14.1 + 3.1), driftY + ay(4.4 + 3.0), pcbZ + unoSpec.thickness + u(1.2));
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
    const cy = pcbY + pcbDrift + artToBodyDy;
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
      new THREE.Vector3(pcbX, pcbY + pcbDrift, pcbZ + unoSpec.thickness * 0.5),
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
    new THREE.Vector3(pcbX, pcbY + pcbDrift, pcbZ + 0.3),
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

  // INTERIOR CONSTRAINTS — nothing may pierce the casing walls anymore:
  // every part center is clamped so its whole footprint (± half size + a
  // breathing gap) stays inside the inner cavity rectangle, and part height
  // stays below the lid ceiling.
  const wallPad = wall + 0.12;
  const innerHalfW = W * 0.5 - wallPad;
  const innerHalfH = H * 0.5 - wallPad;
  const ceilingZ = D * 0.5 - 0.1; // lid interior plane (approx)
  const clampX = (x: number, halfW: number) =>
    Math.max(-innerHalfW + halfW, Math.min(innerHalfW - halfW, x));
  const clampY = (y: number, halfH: number) =>
    Math.max(-innerHalfH + halfH, Math.min(innerHalfH - halfH, y));

  // Wire-routing obstacles: every placed module registers its X/Y footprint
  // so jumper curves deflect around parts instead of slicing through them.
  const obstacles: Array<{ x0: number; x1: number; y0: number; y1: number; z: number }> = [];

  const layoutZone = {
    x0: pcbX + pcbW * 0.5 + 0.45,
    x1: W * 0.5 - wall - 0.3,
    // spare-parts rows follow the (possibly drifted) board top edge
    y0: Math.min(H * 0.42, pcbY + pcbDrift + bodyH * 0.5 + 0.5),
    y1: -H * 0.42,
  };
  let cursorX = layoutZone.x0;
  let cursorY = layoutZone.y0;
  /** clamp the spare-parts cursor back inside the cavity too */
  const clampCursor = () => {
    cursorX = Math.max(layoutZone.x0, Math.min(layoutZone.x1 - 0.4, cursorX));
    cursorY = Math.max(layoutZone.y1, Math.min(layoutZone.y0, cursorY));
  };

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
      const resY = clampY(cursorY, 0.15);
      const resX = clampX(cursorX + 0.4, 0.55);
      const bodyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.44, 12);
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#e6c89c', roughness: 0.5 });
      const resBody = new THREE.Mesh(bodyGeo, bodyMat);
      resBody.rotation.z = Math.PI / 2;
      resBody.position.set(resX, resY, pcbZ + 0.2);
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
        bMesh.position.set(resX - 0.13 + bi * 0.085, resY, pcbZ + 0.2);
        internalsGroup.add(bMesh);
        disposables.push(bGeo, bMat);
      });
      pinWorldMap.set(`${p.id}:1`, new THREE.Vector3(resX - 0.42, resY, pcbZ + 0.2));
      pinWorldMap.set(`${p.id}:2`, new THREE.Vector3(resX + 0.42, resY, pcbZ + 0.2));
      advanceCursor(1.0);
      return;
    }

    const mapped = artSpecForType(t);
    if (!mapped) {
      // generic miniature module PCB (unmapped types: battery holders,
      // breadboard mini, breakout boards…) — clamped inside the cavity and
      // registered as a wire obstacle like every other module
      const pos = nextPos(0.7);
      const gs = Math.min(0.7, (innerHalfW - Math.abs(clampX(pos.x, 0.35)) - 0.05) * 2,
        (innerHalfH - Math.abs(clampY(pos.y, 0.35)) - 0.05) * 2);
      const size = Math.max(0.4, gs);
      const cx = clampX(pos.x, size / 2);
      const cy = clampY(pos.y, size / 2);
      const miniGeo = new THREE.BoxGeometry(size, size, 0.12);
      const miniMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.48 });
      const mini = new THREE.Mesh(miniGeo, miniMat);
      mini.position.set(cx, cy, pcbZ + 0.06);
      const chipGeo = new THREE.BoxGeometry(size * 0.46, size * 0.46, 0.14);
      const chip = new THREE.Mesh(chipGeo, bezelMat);
      chip.position.set(cx, cy, pcbZ + 0.16);
      internalsGroup.add(mini, chip);
      disposables.push(miniGeo, miniMat, chipGeo);
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(cx, cy, pcbZ + 0.18));
      obstacles.push({
        x0: cx - size / 2, x1: cx + size / 2,
        y0: cy - size / 2, y1: cy + size / 2,
        z: pcbZ + 0.2,
      });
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
    // Nothing may poke through the walls: if even the smallest sane size
    // (0.6× the natural size) cannot fit the cavity, shrink to fit.
    const minScale = 0.6 * Math.min(maxW / (spec.wMm * S), maxH / (spec.hMm * S));
    const maxFootW = (innerHalfW - 0.1) * 2;
    const maxFootH = (innerHalfH - 0.1) * 2;
    if (spec.wMm * S * scale > maxFootW || spec.hMm * S * scale > maxFootH) {
      scale = Math.min(
        scale,
        maxFootW / (spec.wMm * S),
        maxFootH / (spec.hMm * S),
        Math.max(minScale, 0.2),
      );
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
    // CLAMP inside the cavity — with the body footprint, not the art canvas,
    // so legs can overhang slightly while the product stays fully inside.
    const bodyHalfW = (body.wMm * S * scale) / 2;
    const bodyHalfH = (body.hMm * S * scale) / 2;
    pos.x = clampX(pos.x, bodyHalfW);
    pos.y = clampY(pos.y, bodyHalfH);
    // register this module as a wire-routing obstacle
    obstacles.push({
      x0: pos.x - wU * 0.5,
      x1: pos.x + wU * 0.5,
      y0: pos.y - hU * 0.5,
      y1: pos.y + hU * 0.5,
      z: pcbZ + spec.thickness,
    });
    // relief must stay under the lid ceiling
    const reliefBudget = Math.max(0.12, ceilingZ - pcbZ - spec.thickness - 0.06);
    const cappedRelief = spec.relief ? Math.min(spec.relief, reliefBudget) : spec.relief;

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
      const domeGeo = new THREE.CylinderGeometry(canR, canR, cappedRelief!, 32);
      const domeMat = new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.42 });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.set(pos.x, pos.y, pcbZ + spec.thickness + cappedRelief! * 0.5 + 0.02);
      const holeGeo = new THREE.CylinderGeometry(canR * 0.16, canR * 0.16, 0.03, 12);
      const hole = new THREE.Mesh(holeGeo, new THREE.MeshStandardMaterial({ color: '#4b5563' }));
      hole.position.set(pos.x, pos.y, pcbZ + spec.thickness + cappedRelief! + 0.025);
      // fine wire-mesh dome over the piezo — INSIDE the can radius (visible
      // through the faceplate grille holes) and strictly below the ceiling
      const meshR = Math.min(canR * 0.8, innerHalfW - Math.abs(pos.x) - 0.05,
        innerHalfH - Math.abs(pos.y) - 0.05);
      const meshGeo = meshR > 0.05
        ? new THREE.SphereGeometry(meshR, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.35)
        : null;
      const meshMat = new THREE.MeshStandardMaterial({
        color: '#3a4048', roughness: 0.55, metalness: 0.6,
        wireframe: true,
      });
      const meshDome = meshGeo
        ? new THREE.Mesh(meshGeo, meshMat)
        : null;
      if (meshDome && meshGeo) {
        meshDome.rotation.x = Math.PI;
        meshDome.position.set(pos.x, pos.y, pcbZ + spec.thickness + cappedRelief! + 0.01);
        internalsGroup.add(meshDome);
        disposables.push(meshGeo, meshMat);
      }
      const legGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6);
      for (const dx of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(legGeo, dx > 0 ? goldMat : metalMat);
        leg.position.set(pos.x + dx, pos.y + canR + 0.1, pcbZ + 0.18);
        internalsGroup.add(leg);
      }
      internalsGroup.add(dome, hole);
      disposables.push(domeGeo, domeMat, holeGeo, hole.material as THREE.Material, legGeo);
    } else if (kind === 'pot') {
      const knobGeo = new THREE.CylinderGeometry(wU * 0.36, wU * 0.38, cappedRelief!, 28);
      const knobMat = new THREE.MeshStandardMaterial({ color: '#e4e8eb', roughness: 0.36 });
      const knob = new THREE.Mesh(knobGeo, knobMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(pos.x, pos.y, pcbZ + spec.thickness + cappedRelief! * 0.45);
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
        const gridGeo = new THREE.BoxGeometry(wU * 0.34, hU * 0.4, cappedRelief! * 0.5);
        const gridMat = new THREE.MeshStandardMaterial({ color: '#e8eaed', roughness: 0.65 });
        const grid = new THREE.Mesh(gridGeo, gridMat);
        grid.position.set(pos.x, pos.y, pcbZ + spec.thickness + cappedRelief! * 0.25);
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

  // harness midpoints for zip-tie placement
  const wireMidpoints: THREE.Vector3[] = [];

  hardware.diagram.wires.slice(0, 26).forEach((w, idx) => {
    const pStart = resolveEndpoint(w.from.partId, w.from.pin, idx);
    const pEnd = resolveEndpoint(w.to.partId, w.to.pin, idx + 3);

    const power = isPowerWire(w);
    const gnd = isGndWire(w);
    // Dupont harness routing: the wire rises from each pin and runs ABOVE
    // the tallest obstacle it must cross (clearance + module height), so it
    // visibly passes OVER parts with a soft catenary on both sides. The
    // per-wire variance is tiny so parallel runs in one bundle stay even.
    const lift = 0.3 + (idx % 2) * 0.03;
    const sideBend = power || gnd ? (idx % 2 === 0 ? 1 : -1) * 0.2 : ((idx % 3) - 1) * 0.3;

    // Jumper path with a natural sag: pin → up a touch → sagging mid → pin
    const sagZ = Math.max(pStart.z, pEnd.z) + lift;
    const a = pStart.clone();
    const b = pEnd.clone();
    a.z += 0.1;
    b.z += 0.1;

    // OBSTACLE-AWARE ROUTING — the wire must never slice through a module:
    // sample the straight path; for every interior sample point inside an
    // obstacle's X/Y footprint, push it out along the shorter escape axis
    // (past the footprint edge) and raise it above the module top so the
    // strand visibly crosses over the part instead of through it.
    const deflect = (pt: THREE.Vector3, weight: number) => {
      for (const ob of obstacles) {
        if (pt.x > ob.x0 - 0.1 && pt.x < ob.x1 + 0.1 &&
            pt.y > ob.y0 - 0.1 && pt.y < ob.y1 + 0.1) {
          // escape along the axis with the least penetration
          const dLeft = pt.x - (ob.x0 - 0.1);
          const dRight = (ob.x1 + 0.1) - pt.x;
          const dDown = pt.y - (ob.y0 - 0.1);
          const dUp = (ob.y1 + 0.1) - pt.y;
          const minD = Math.min(dLeft, dRight, dDown, dUp);
          if (minD === dLeft) pt.x = ob.x0 - 0.1;
          else if (minD === dRight) pt.x = ob.x1 + 0.1;
          else if (minD === dDown) pt.y = ob.y0 - 0.1;
          else {
            pt.y = ob.y1 + 0.1;
            // escaping upward: also lift the wire over the module top
            pt.z = Math.max(pt.z, ob.z + 0.22);
          }
        }
      }
      // keep the deflected point inside the cavity with routing clearance
      // from the walls (no zero-clearance kisses against the shell)
      pt.x = clampX(pt.x, 0.22);
      pt.y = clampY(pt.y, 0.22);
      pt.z = Math.min(pt.z, ceilingZ - 0.1);
      return pt;
    };
    // build a 5-point spline: endpoints + 3 interior samples, all deflected
    // (small per-wire sag variance keeps parallel runs visually tidy)
    const interior = [0.22, 0.5, 0.78].map((tPos) => {
      const pt = a.clone().lerp(b, tPos);
      pt.z = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(a.z, sagZ, Math.min(1, tPos * 2)),
        THREE.MathUtils.lerp(sagZ, b.z, Math.max(0, (tPos - 0.5) * 2)),
        1,
      );
      if (tPos === 0.5) {
        pt.x += sideBend;
        pt.y += sideBend * 0.5;
      } else {
        pt.x += sideBend * 0.4;
      }
      return deflect(pt, 1);
    });
    const curve = new THREE.CatmullRomCurve3([a, ...interior, b]);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.055, 8, false);

    const wireColor = power
      ? '#d92b2b'
      : gnd
        ? '#1c1c1c'
        : w.color && w.color.startsWith('#')
          ? w.color
          : '#f07f13';
    const tubeMat = new THREE.MeshStandardMaterial({ color: wireColor, roughness: 0.38, metalness: 0.05 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);

    // Dupont boots: housing shells seated ON the pins (aligned with the
    // wire's exit direction), gold crimps exactly at the pin endpoints —
    // no wire terminates in mid-air.
    const bootGeo = new THREE.BoxGeometry(0.12, 0.12, 0.26);
    const crimpGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6);
    const bootA = new THREE.Mesh(bootGeo, blackPlasticMat);
    const dirA = interior[0].clone().sub(a).normalize();
    bootA.position.copy(a).addScaledVector(dirA, 0.1);
    bootA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirA);
    const crimpA = new THREE.Mesh(crimpGeo, goldMat);
    crimpA.position.copy(pStart);
    crimpA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirA);
    const bootB = new THREE.Mesh(bootGeo, blackPlasticMat);
    const dirB = interior[interior.length - 1].clone().sub(b).normalize();
    bootB.position.copy(b).addScaledVector(dirB, 0.1);
    bootB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirB);
    const crimpB = new THREE.Mesh(crimpGeo, goldMat);
    crimpB.position.copy(pEnd);
    crimpB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirB);

    // Solder joints: visible domed blobs slightly ABOVE each pin endpoint,
    // large enough to read at product-zoom — the wire visually anchors to
    // hardware instead of melting into the board texture.
    const solderGeo = new THREE.SphereGeometry(0.105, 12, 10);
    const solderMat = new THREE.MeshStandardMaterial({
      color: '#e8ebef', roughness: 0.28, metalness: 0.9,
    });
    const solderA = new THREE.Mesh(solderGeo, solderMat);
    solderA.position.copy(pStart);
    solderA.position.z += 0.045;
    const solderB = new THREE.Mesh(solderGeo, solderMat);
    solderB.position.copy(pEnd);
    solderB.position.z += 0.045;

    wireMidpoints.push(interior[Math.floor(interior.length / 2)].clone());

    internalsGroup.add(tube, bootA, bootB, crimpA, crimpB, solderA, solderB);
    disposables.push(tubeGeo, tubeMat, bootGeo, crimpGeo, solderGeo, solderMat);
  });

  /* ---- Cable management: zip ties gather the harness where multiple
     wires run parallel — the finishing touch real builders use ---- */
  {
    // greedy clustering: pick the densest neighborhood (radius 1.6), tie
    // it, remove those wires, repeat — up to 3 ties, min 2 wires each
    const pts = wireMidpoints.map((m) => m.clone());
    const clusters: THREE.Vector3[][] = [];
    while (pts.length >= 2 && clusters.length < 3) {
      let bestIdx = 0;
      let bestCount = -1;
      for (let i = 0; i < pts.length; i++) {
        const c = pts.filter(
          (q) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y) < 1.6,
        ).length;
        if (c > bestCount) {
          bestCount = c;
          bestIdx = i;
        }
      }
      if (bestCount < 2) break;
      const center = pts[bestIdx];
      const members = pts.filter(
        (q) => Math.hypot(q.x - center.x, q.y - center.y) < 1.6,
      );
      clusters.push(members);
      for (const m of members) {
        const at = pts.indexOf(m);
        if (at >= 0) pts.splice(at, 1);
      }
    }
    clusters.forEach((members) => {
      const c = members
        .reduce((acc, v) => acc.add(v), new THREE.Vector3())
        .divideScalar(members.length);
      // tie ring sized to wrap the gathered bundle — thick, light-gray
      // (contrast against both dark and light wire colors), head block
      // exactly on the bundle centerline
      const tieGeo = new THREE.TorusGeometry(
        0.15 + members.length * 0.026, 0.05, 10, 20,
      );
      const tieMat = new THREE.MeshStandardMaterial({
        color: '#2a3140', roughness: 0.5, metalness: 0.12,
      });
      const tie = new THREE.Mesh(tieGeo, tieMat);
      tie.position.set(c.x, c.y, c.z);
      const headGeo = new THREE.BoxGeometry(0.12, 0.07, 0.2);
      const head = new THREE.Mesh(headGeo, tieMat);
      head.position.set(c.x, c.y + 0.2, c.z);
      internalsGroup.add(tie, head);
      disposables.push(tieGeo, tieMat, headGeo);
    });
  }

  return {
    cinematicParts,
    boardCenter: new THREE.Vector3(pcbX, pcbY + pcbDrift, pcbZ),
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
