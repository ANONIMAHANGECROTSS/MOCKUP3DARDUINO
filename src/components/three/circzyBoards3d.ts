import * as THREE from 'three';
import type { BoardFamily, DetectedHardware } from '../../types/hardware';
import { getBoardPhysicalSpec } from '../../engine/casingCatalog';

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
  '#111827', // 0 Black
  '#78350f', // 1 Brown
  '#dc2626', // 2 Red
  '#f97316', // 3 Orange
  '#eab308', // 4 Yellow
  '#16a34a', // 5 Green
  '#2563eb', // 6 Blue
  '#9333ea', // 7 Violet
  '#64748b', // 8 Grey
  '#f8fafc', // 9 White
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
    '#d97706', // Gold 5%
  ];
}

/**
 * Realistic silkscreen texture modeled after the Circzy/Wokwi board art:
 * fiberglass substrate, copper pour, white legend, pin-1 dot, via field,
 * and board-family-specific labeling (Uno "MADE IN ITALY", ESP32 FCC text …).
 */
function createBoardSilkscreenTexture(
  family: BoardFamily,
  boardType: string,
  boardLabel: string,
  pcbColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d')!;

  // Fiberglass substrate with subtle weave
  ctx.fillStyle = pcbColor;
  ctx.fillRect(0, 0, 640, 400);
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 640; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(i, 0, 2, 400);
  }
  for (let i = 0; i < 400; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(0, i, 640, 2);
  }
  ctx.globalAlpha = 1;

  // Copper pour traces (realistic routed traces, not random scribbles)
  ctx.strokeStyle = 'rgba(218,165,32,0.13)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 11; i++) {
    ctx.beginPath();
    ctx.moveTo(70 + i * 48, 60);
    ctx.bezierCurveTo(110 + i * 40, 150, 90 + i * 46, 250, 150 + i * 38, 350);
    ctx.stroke();
  }
  // Via field
  ctx.fillStyle = 'rgba(218,165,32,0.30)';
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      ctx.arc(430 + (i % 4) * 14, 60 + j * 12 + Math.floor(i / 4) * 90, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Silkscreen outline + keepout
  ctx.strokeStyle = 'rgba(248,250,252,0.65)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(12, 12, 616, 376);

  // Mounting holes: plated ring + dark drill
  [[36, 36], [604, 36], [36, 364], [604, 364]].forEach(([mx, my]) => {
    const g = ctx.createRadialGradient(mx, my, 2, mx, my, 13);
    g.addColorStop(0, '#090d14');
    g.addColorStop(0.55, '#d4af37');
    g.addColorStop(1, 'rgba(212,175,55,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, 13, 0, Math.PI * 2);
    ctx.fill();
  });

  // Pin headers legend
  ctx.fillStyle = 'rgba(248,250,252,0.94)';
  ctx.font = 'bold 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';

  const topPins =
    family === 'esp32'
      ? ['3V3', 'EN', '36', '39', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND']
      : family === 'esp8266'
        ? ['D0', 'D1', 'D2', 'D3', 'D4', '3V3', 'GND', 'D5', 'D6', 'D7', 'D8', 'RX', 'TX', 'GND']
        : family === 'bluepill'
          ? ['PB12', 'PB13', 'PB14', 'PB15', 'PA8', 'PA9', 'PA10', 'PA11', 'PA12', 'PA15', 'PB3', 'PB4', 'PB5', 'PB6']
          : family === 'rpipico'
            ? ['GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND', 'GP6', 'GP7', 'GP8', 'GP9', 'GP10', 'GP11']
            : ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4'];

  const botPins =
    family === 'esp32'
      ? ['VIN', 'GND', '13', '15', '2', '4', '16', '17', '5', '18', '19', '21', 'RX0', '22']
      : family === 'esp8266'
        ? ['A0', 'RSV', 'SD3', 'SD2', 'SD1', 'CMD', 'SD0', 'CLK', 'GND', '3V3', 'EN', 'RST', 'GND', 'VIN']
        : family === 'bluepill'
          ? ['VBAT', 'PC13', 'PC14', 'PC15', 'PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1']
          : family === 'rpipico'
            ? ['VBUS', 'VSYS', 'GND', '3V3', 'ADC', 'GP28', 'GND', 'GP27', 'GP26', 'RUN', 'GP22', 'GP21', 'GP20', 'GP16']
            : ['IOREF', 'RST', '3.3V', '5V', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'TX', 'RX'];

  topPins.forEach((lbl, idx) => ctx.fillText(lbl, 100 + idx * 32, 46));
  botPins.forEach((lbl, idx) => ctx.fillText(lbl, 100 + idx * 32, 372));

  // Family branding
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  const title = boardType.toLowerCase().includes('d1')
    ? boardType.toUpperCase()
    : boardLabel.toUpperCase();
  ctx.fillText(title, 320, 168);
  ctx.font = 'bold 12px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  const tagline =
    family === 'esp32'
      ? 'ESP32-D0WDQ6 · 240MHz · WIFI+BT'
      : family === 'esp8266'
        ? 'ESP-12F · 80MHz · 802.11n'
        : family === 'bluepill'
          ? 'STM32F103C8T6 · 72MHz · CORTEX-M3'
          : family === 'rpipico'
            ? 'RP2040 · 133MHz · DUAL-CORE'
            : 'ATMEGA328P-PU · 16MHz · DIP-28';
  ctx.fillText(tagline, 320, 198);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillText('CIRCZY COMPATIBLE ENGINE', 320, 220);
  // Pin-1 marker
  ctx.beginPath();
  ctx.arc(80, 80, 5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBreadboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(16, 14, 480, 4);
  ctx.fillRect(16, 266, 480, 4);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(16, 48, 480, 4);
  ctx.fillRect(16, 302, 480, 4);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(12, 150, 488, 20);

  ctx.fillStyle = '#1e293b';
  for (let c = 0; c < 30; c++) {
    const x = 22 + c * 16;
    ctx.fillRect(x, 24, 5, 5);
    ctx.fillRect(x, 38, 5, 5);
    for (let r = 0; r < 5; r++) {
      ctx.fillRect(x, 66 + r * 15, 5, 5);
      ctx.fillRect(x, 182 + r * 15, 5, 5);
    }
    ctx.fillRect(x, 276, 5, 5);
    ctx.fillRect(x, 290, 5, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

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
}: BuildCirczyInternalsParams): BuildCirczyInternalsResult {
  const S = 0.1;
  const boardSpec = getBoardPhysicalSpec(hardware.boardFamily, hardware.boardType);
  const pcbW = Math.min(W - 1.0, boardSpec.pcbW * S);
  const pcbH = Math.min(H - 0.9, boardSpec.pcbH * S);
  const pcbOffsetX = -W * 0.5 + wall + pcbW * 0.5 + 0.12;
  const pcbOffsetY = 0;

  /** Functional parts collected for the cinematic tour. */
  const cinematicParts: InternalsPartInfo[] = [];
  const registerCinematicPart = (
    partId: string,
    label: string,
    description: string,
    color: string,
    center: THREE.Vector3,
    radius: number,
    fact?: string,
  ) => {
    cinematicParts.push({
      partId,
      label,
      description: fact ? `${description} ${fact}` : description,
      color,
      center: center.clone(),
      radius,
    });
  };

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.28,
    metalness: 0.88,
  });
  const blackPlasticMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.58,
    metalness: 0.08,
  });
  const chipMat = new THREE.MeshStandardMaterial({
    color: '#1a1a1d',
    roughness: 0.35,
    metalness: 0.25,
  });
  disposables.push(goldMat, blackPlasticMat, chipMat);

  // === 1. DETAILED CIRCZY MCU BOARD ===
  const pcbTex = createBoardSilkscreenTexture(
    hardware.boardFamily,
    hardware.boardType,
    boardSpec.label,
    boardSpec.pcbColor,
  );
  const pcbTopMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    roughness: 0.42,
    metalness: 0.16,
  });
  const pcbSideMat = new THREE.MeshStandardMaterial({
    color: boardSpec.pcbColor,
    roughness: 0.5,
  });
  const pcbGeo = new THREE.BoxGeometry(pcbW, pcbH, 0.16);
  const pcbMesh = new THREE.Mesh(pcbGeo, [
    pcbSideMat,
    pcbSideMat,
    pcbSideMat,
    pcbSideMat,
    pcbTopMat,
    pcbSideMat,
  ]);
  pcbMesh.position.set(pcbOffsetX, pcbOffsetY, pcbZ);
  internalsGroup.add(pcbMesh);
  disposables.push(pcbTex, pcbTopMat, pcbSideMat, pcbGeo);

  // Pin coordinate map for accurate wire routing
  const pinWorldMap = new Map<string, THREE.Vector3>();
  const mcuId = hardware.boardPart?.id ?? 'uno';

  // Pin Header Rows (Top & Bottom) + gold pin tips
  const hdrCount = 14;
  const hdrSpan = pcbW * 0.72;
  const hdrBodyGeo = new THREE.BoxGeometry(hdrSpan, 0.24, 0.28);
  const hdrTop = new THREE.Mesh(hdrBodyGeo, blackPlasticMat);
  hdrTop.position.set(pcbOffsetX + 0.15, pcbOffsetY + pcbH * 0.41, pcbZ + 0.2);
  const hdrBot = new THREE.Mesh(hdrBodyGeo, blackPlasticMat);
  hdrBot.position.set(pcbOffsetX + 0.15, pcbOffsetY - pcbH * 0.41, pcbZ + 0.2);
  internalsGroup.add(hdrTop, hdrBot);
  disposables.push(hdrBodyGeo);

  const pinTipGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.22, 6);
  const pinInst = new THREE.InstancedMesh(pinTipGeo, goldMat, hdrCount * 2);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < hdrCount; i++) {
    const px = pcbOffsetX + 0.15 - hdrSpan / 2 + ((i + 0.5) / hdrCount) * hdrSpan;
    dummy.position.set(px, pcbOffsetY + pcbH * 0.41, pcbZ + 0.34);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pinInst.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(px, pcbOffsetY - pcbH * 0.41, pcbZ + 0.34);
    dummy.updateMatrix();
    pinInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  internalsGroup.add(pinInst);
  disposables.push(pinTipGeo);

  const registerMcuPin = (names: string[], idx: number, isTop: boolean) => {
    const px = pcbOffsetX + 0.15 - hdrSpan / 2 + ((idx + 0.5) / hdrCount) * hdrSpan;
    const py = pcbOffsetY + (isTop ? pcbH * 0.41 : -pcbH * 0.41);
    const vec = new THREE.Vector3(px, py, pcbZ + 0.38);
    names.forEach((n) => pinWorldMap.set(`${mcuId}:${n.toUpperCase()}`, vec));
  };
  for (let i = 0; i < hdrCount; i++) {
    registerMcuPin([String(13 - i), `D${13 - i}`, `GP${i}`, `PB${15 - i}`], i, true);
    registerMcuPin(
      i < 6
        ? [`A${i}`, `3.3V`, `5V`, `VCC`, `3V3`, `GND`, `GND.${i + 1}`, `VIN`]
        : [`A${i - 6}`, `IO${14 + i}`, `PA${i}`, `PB${i}`],
      i,
      false,
    );
  }
  pinWorldMap.set(`${mcuId}:5V`, new THREE.Vector3(pcbOffsetX - hdrSpan * 0.25, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));
  pinWorldMap.set(`${mcuId}:3.3V`, new THREE.Vector3(pcbOffsetX - hdrSpan * 0.32, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));
  pinWorldMap.set(`${mcuId}:3V3`, new THREE.Vector3(pcbOffsetX - hdrSpan * 0.32, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));
  pinWorldMap.set(`${mcuId}:GND`, new THREE.Vector3(pcbOffsetX - hdrSpan * 0.18, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));
  pinWorldMap.set(`${mcuId}:GND.1`, new THREE.Vector3(pcbOffsetX - hdrSpan * 0.18, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));
  pinWorldMap.set(`${mcuId}:A4`, new THREE.Vector3(pcbOffsetX + hdrSpan * 0.25, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));
  pinWorldMap.set(`${mcuId}:A5`, new THREE.Vector3(pcbOffsetX + hdrSpan * 0.32, pcbOffsetY - pcbH * 0.41, pcbZ + 0.38));

  // MCU-specific 3D silicon / RF shield / USB jack / crystal / buttons
  const isWifiBoard = hardware.boardFamily === 'esp32' || hardware.boardFamily === 'esp8266';
  if (isWifiBoard) {
    // RF Metal Shield (ESP-WROOM-32 / ESP-12) with laser-etched apertures
    const shieldGeo = new THREE.BoxGeometry(1.55, 1.35, 0.28);
    const shield = new THREE.Mesh(shieldGeo, metalMat);
    shield.position.set(pcbOffsetX + pcbW * 0.18, pcbOffsetY, pcbZ + 0.22);
    internalsGroup.add(shield);
    const shieldMarkTex = (() => {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 224;
      const x = c.getContext('2d')!;
      x.fillStyle = '#9aa3ad'; x.fillRect(0, 0, 256, 224);
      x.fillStyle = '#6b7280';
      x.fillRect(16, 16, 224, 74);
      x.fillStyle = '#111827';
      x.font = 'bold 26px monospace';
      x.textAlign = 'center';
      x.fillText('ESP32-WROOM-32', 128, 62);
      x.font = '13px monospace';
      x.fillStyle = '#374151';
      x.fillText('FCC ID: 2AC7Z-ESPWROOM32', 128, 116);
      x.fillText('IC: 20967', 128, 136);
      x.fillText('2.4GHz WiFi + BT', 128, 156);
      return new THREE.CanvasTexture(c);
    })();
    shieldMarkTex.colorSpace = THREE.SRGBColorSpace;
    const shieldMarkMat = new THREE.MeshStandardMaterial({ map: shieldMarkTex, roughness: 0.32, metalness: 0.85 });
    const shieldMark = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), shieldMarkMat);
    shieldMark.rotation.x = -Math.PI / 2;
    shieldMark.position.set(pcbOffsetX + pcbW * 0.18, pcbOffsetY, pcbZ + 0.37);
    internalsGroup.add(shieldMark);
    // PCB Meander Gold WiFi Antenna trace extension
    const antTraceGeo = new THREE.BoxGeometry(0.65, 1.15, 0.04);
    const antTrace = new THREE.Mesh(antTraceGeo, goldMat);
    antTrace.position.set(pcbOffsetX + pcbW * 0.42, pcbOffsetY, pcbZ + 0.1);
    internalsGroup.add(antTrace);
    // Micro-USB silver connector on left edge
    const usbGeo = new THREE.BoxGeometry(0.55, 0.72, 0.26);
    const usb = new THREE.Mesh(usbGeo, metalMat);
    usb.position.set(pcbOffsetX - pcbW * 0.45, pcbOffsetY, pcbZ + 0.2);
    // EN + BOOT tactile micro-buttons
    const microBtnGeo = new THREE.BoxGeometry(0.24, 0.24, 0.14);
    const btnEn = new THREE.Mesh(microBtnGeo, blackPlasticMat);
    btnEn.position.set(pcbOffsetX - pcbW * 0.28, pcbOffsetY + 0.55, pcbZ + 0.15);
    const btnBoot = new THREE.Mesh(microBtnGeo, blackPlasticMat);
    btnBoot.position.set(pcbOffsetX - pcbW * 0.28, pcbOffsetY - 0.55, pcbZ + 0.15);
    internalsGroup.add(usb, btnEn, btnBoot);
    disposables.push(shieldGeo, shieldMarkTex, shieldMarkMat, shieldMark.geometry, antTraceGeo, usbGeo, microBtnGeo);

    registerCinematicPart(
      mcuId,
      boardSpec.label,
      hardware.boardFamily === 'esp32'
        ? 'The main brain. Dual-core 240 MHz Xtensa MCU with built-in WiFi and Bluetooth, running the sketch firmware.'
        : 'The main brain. 80 MHz ESP8266 with 802.11n WiFi, running the sketch firmware.',
      '#ff7315',
      new THREE.Vector3(pcbOffsetX, pcbOffsetY, pcbZ + 0.3),
      Math.max(pcbW, pcbH) * 0.62,
    );
  } else if (hardware.boardFamily === 'bluepill') {
    // Rotated 45° STM32 LQFP-48 chip + 8MHz silver crystal + yellow BOOT jumpers
    const mcuGeo = new THREE.BoxGeometry(0.75, 0.75, 0.16);
    const mcu = new THREE.Mesh(mcuGeo, blackPlasticMat);
    mcu.rotation.z = Math.PI / 4;
    mcu.position.set(pcbOffsetX, pcbOffsetY, pcbZ + 0.16);
    const bootGeo = new THREE.BoxGeometry(0.42, 0.22, 0.22);
    const bootMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 });
    const bootJumper = new THREE.Mesh(bootGeo, bootMat);
    bootJumper.position.set(pcbOffsetX + pcbW * 0.22, pcbOffsetY + 0.35, pcbZ + 0.18);
    const usbGeo = new THREE.BoxGeometry(0.5, 0.68, 0.22);
    const usb = new THREE.Mesh(usbGeo, metalMat);
    usb.position.set(pcbOffsetX - pcbW * 0.44, pcbOffsetY, pcbZ + 0.19);
    internalsGroup.add(mcu, bootJumper, usb);
    disposables.push(mcuGeo, bootGeo, bootMat, usbGeo);

    registerCinematicPart(
      mcuId,
      boardSpec.label,
      'The main brain. STM32F103C8 Cortex-M3 at 72 MHz with 64 KB flash, executing the compiled sketch.',
      '#ff7315',
      new THREE.Vector3(pcbOffsetX, pcbOffsetY, pcbZ + 0.3),
      Math.max(pcbW, pcbH) * 0.62,
    );
  } else if (hardware.boardFamily === 'rpipico') {
    // Green Pico RP2040 + white BOOTSEL button + Micro-USB
    const mcuGeo = new THREE.BoxGeometry(0.65, 0.65, 0.15);
    const mcu = new THREE.Mesh(mcuGeo, blackPlasticMat);
    mcu.position.set(pcbOffsetX, pcbOffsetY, pcbZ + 0.16);
    const bootselGeo = new THREE.BoxGeometry(0.32, 0.24, 0.14);
    const bootselMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    const bootsel = new THREE.Mesh(bootselGeo, bootselMat);
    bootsel.position.set(pcbOffsetX - pcbW * 0.22, pcbOffsetY + 0.2, pcbZ + 0.16);
    const usbGeo = new THREE.BoxGeometry(0.48, 0.65, 0.22);
    const usb = new THREE.Mesh(usbGeo, metalMat);
    usb.position.set(pcbOffsetX - pcbW * 0.45, pcbOffsetY, pcbZ + 0.19);
    internalsGroup.add(mcu, bootsel, usb);
    disposables.push(mcuGeo, bootselGeo, bootselMat, usbGeo);

    registerCinematicPart(
      mcuId,
      boardSpec.label,
      'The main brain. RP2040 dual-core Cortex-M0+ at 133 MHz with 264 KB SRAM, running the sketch.',
      '#ff7315',
      new THREE.Vector3(pcbOffsetX, pcbOffsetY, pcbZ + 0.3),
      Math.max(pcbW, pcbH) * 0.62,
    );
  } else {
    // Classic Arduino Uno / Mega / Nano: DIP-28 ATmega328P + USB-B + DC jack + 16MHz Crystal + Reset button
    const chipBodyGeo = new THREE.BoxGeometry(Math.min(pcbW * 0.42, 2.5), 0.72, 0.24);
    const chip = new THREE.Mesh(chipBodyGeo, chipMat);
    chip.position.set(pcbOffsetX + pcbW * 0.12, pcbOffsetY - 0.12, pcbZ + 0.18);
    // DIP legs (two rows of 14)
    const legGeo = new THREE.BoxGeometry(0.05, 0.09, 0.22);
    for (let i = 0; i < 14; i++) {
      const lx = chip.position.x - chipBodyGeo.parameters.width! / 2 + 0.12 + i * ((chipBodyGeo.parameters.width! - 0.24) / 13);
      const legL = new THREE.Mesh(legGeo, goldMat);
      legL.position.set(lx, chip.position.y + 0.42, pcbZ + 0.14);
      const legR = new THREE.Mesh(legGeo, goldMat);
      legR.position.set(lx, chip.position.y - 0.42, pcbZ + 0.14);
      internalsGroup.add(legL, legR);
    }
    const xtalGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.65, 10);
    const xtal = new THREE.Mesh(xtalGeo, metalMat);
    xtal.rotation.z = Math.PI / 2;
    xtal.position.set(pcbOffsetX - pcbW * 0.14, pcbOffsetY + 0.35, pcbZ + 0.16);
    const usbGeo = new THREE.BoxGeometry(1.15, 1.05, 0.72);
    const usb = new THREE.Mesh(usbGeo, metalMat);
    usb.position.set(pcbOffsetX - pcbW * 0.43, pcbOffsetY + pcbH * 0.22, pcbZ + 0.44);
    const dcGeo = new THREE.BoxGeometry(1.05, 0.85, 0.66);
    const dc = new THREE.Mesh(dcGeo, blackPlasticMat);
    dc.position.set(pcbOffsetX - pcbW * 0.43, pcbOffsetY - pcbH * 0.24, pcbZ + 0.4);
    const rstGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12);
    const rstMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
    const rst = new THREE.Mesh(rstGeo, rstMat);
    rst.rotation.x = Math.PI / 2;
    rst.position.set(pcbOffsetX - pcbW * 0.36, pcbOffsetY + pcbH * 0.41, pcbZ + 0.22);
    // Voltage regulator (SOT-223) + electrolytic caps
    const regGeo = new THREE.BoxGeometry(0.42, 0.3, 0.18);
    const reg = new THREE.Mesh(regGeo, blackPlasticMat);
    reg.position.set(pcbOffsetX - pcbW * 0.2, pcbOffsetY - pcbH * 0.3, pcbZ + 0.18);
    const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12);
    const capMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.35 });
    const cap1 = new THREE.Mesh(capGeo, capMat);
    cap1.position.set(pcbOffsetX + pcbW * 0.32, pcbOffsetY + pcbH * 0.3, pcbZ + 0.2);
    const cap2 = new THREE.Mesh(capGeo, capMat);
    cap2.position.set(pcbOffsetX + pcbW * 0.4, pcbOffsetY + pcbH * 0.3, pcbZ + 0.2);
    internalsGroup.add(chip, xtal, usb, dc, rst, reg, cap1, cap2);
    disposables.push(chipBodyGeo, legGeo, xtalGeo, usbGeo, dcGeo, rstGeo, rstMat, regGeo, capGeo, capMat);

    registerCinematicPart(
      mcuId,
      boardSpec.label,
      'The main brain. ATmega328P 8-bit AVR at 16 MHz with 32 KB flash, executing the sketch from the DIP-28 package.',
      '#ff7315',
      new THREE.Vector3(pcbOffsetX, pcbOffsetY, pcbZ + 0.3),
      Math.max(pcbW, pcbH) * 0.62,
    );
  }

  // === 2. BREADBOARD + INTERNAL CIRCZY MODULES ===
  const rightZoneX = Math.max(pcbOffsetX + pcbW * 0.5 + 0.5, W * 0.18);
  let moduleSlotIdx = 0;
  const nextModulePos = () => {
    const col = moduleSlotIdx % 2;
    const row = Math.floor(moduleSlotIdx / 2);
    moduleSlotIdx++;
    const x = Math.min(W * 0.38, rightZoneX + col * 1.45);
    const y = H * 0.24 - row * 1.35;
    return new THREE.Vector3(x, Math.max(-H * 0.32, y), pcbZ + 0.14);
  };

  const parts = hardware.diagram.parts;
  parts.forEach((p) => {
    const t = p.type.toLowerCase();
    if (
      t.includes('arduino') ||
      t.includes('esp') ||
      t.includes('nodemcu') ||
      t.includes('pico') ||
      t.includes('bluepill') ||
      t.includes('d1')
    ) {
      return;
    }

    if (t.includes('breadboard')) {
      const bbW = Math.min(W * 0.36, t.includes('mini') ? 2.6 : 4.2);
      const bbH = Math.min(H * 0.62, t.includes('mini') ? 2.1 : 3.2);
      const bbTex = createBreadboardTexture();
      const bbTopMat = new THREE.MeshStandardMaterial({ map: bbTex, roughness: 0.55 });
      const bbSideMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 });
      const bbGeo = new THREE.BoxGeometry(bbW, bbH, 0.34);
      const bbMesh = new THREE.Mesh(bbGeo, [
        bbSideMat,
        bbSideMat,
        bbSideMat,
        bbSideMat,
        bbTopMat,
        bbSideMat,
      ]);
      const bbX = Math.min(W * 0.28, rightZoneX + bbW * 0.25);
      bbMesh.position.set(bbX, 0, pcbZ + 0.14);
      internalsGroup.add(bbMesh);
      disposables.push(bbTex, bbTopMat, bbSideMat, bbGeo);
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(bbX, 0, pcbZ + 0.32));
      return;
    }

    const pos = nextModulePos();

    if (t.includes('resistor')) {
      const bands = decodeResistorBands(p.value ?? '220');
      const bodyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.44, 12);
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#e6c89c', roughness: 0.5 });
      const resBody = new THREE.Mesh(bodyGeo, bodyMat);
      resBody.rotation.z = Math.PI / 2;
      resBody.position.set(pos.x, pos.y, pos.z + 0.12);
      const leadGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8);
      const lead = new THREE.Mesh(leadGeo, metalMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.set(pos.x, pos.y, pos.z + 0.12);
      internalsGroup.add(resBody, lead);
      disposables.push(bodyGeo, bodyMat, leadGeo);
      bands.forEach((bandColor, bi) => {
        const bGeo = new THREE.CylinderGeometry(0.116, 0.116, 0.045, 12);
        const bMat = new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.4 });
        const bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.rotation.z = Math.PI / 2;
        bMesh.position.set(pos.x - 0.13 + bi * 0.085, pos.y, pos.z + 0.12);
        internalsGroup.add(bMesh);
        disposables.push(bGeo, bMat);
      });
      pinWorldMap.set(`${p.id}:1`, new THREE.Vector3(pos.x - 0.42, pos.y, pos.z + 0.12));
      pinWorldMap.set(`${p.id}:2`, new THREE.Vector3(pos.x + 0.42, pos.y, pos.z + 0.12));
      return;
    }

    if (t.includes('relay')) {
      const chCount = t.includes('4ch') ? 4 : t.includes('2ch') ? 2 : 1;
      const modW = Math.min(2.6, 0.65 + chCount * 0.45);
      const modPcbGeo = new THREE.BoxGeometry(modW, 1.15, 0.1);
      const modPcbMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.48 });
      const modPcb = new THREE.Mesh(modPcbGeo, modPcbMat);
      modPcb.position.set(pos.x, pos.y, pos.z);
      internalsGroup.add(modPcb);
      disposables.push(modPcbGeo, modPcbMat);

      const cubeGeo = new THREE.BoxGeometry(0.38, 0.56, 0.48);
      const cubeMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.32 });
      const termGeo = new THREE.BoxGeometry(0.36, 0.24, 0.28);
      const termMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.5 });
      disposables.push(cubeGeo, cubeMat, termGeo, termMat);

      for (let c = 0; c < chCount; c++) {
        const cx = pos.x - ((chCount - 1) * 0.44) / 2 + c * 0.44;
        const cube = new THREE.Mesh(cubeGeo, cubeMat);
        cube.position.set(cx, pos.y + 0.1, pos.z + 0.28);
        const term = new THREE.Mesh(termGeo, termMat);
        term.position.set(cx, pos.y - 0.42, pos.z + 0.18);
        internalsGroup.add(cube, term);
      }
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y + 0.5, pos.z + 0.2));
      registerCinematicPart(
        p.id,
        t.includes('4ch') ? 'Relay Module 4-Channel' : t.includes('2ch') ? 'Relay Module 2-Channel' : 'Relay Module',
        `Electromechanical switching module isolating the MCU from higher-voltage loads. ${chCount} channel${chCount > 1 ? 's' : ''}, driven active-LOW from the digital pins.`,
        '#38e4ff',
        pos.clone().setZ(pos.z + 0.3),
        0.95,
      );
      return;
    }

    if (t === 'dht22' || t === 'dht11') {
      const housingGeo = new THREE.BoxGeometry(0.75, 0.95, 0.36);
      const housingMat = new THREE.MeshStandardMaterial({
        color: t === 'dht22' ? '#f8fafc' : '#38bdf8',
        roughness: 0.45,
      });
      const mesh = new THREE.Mesh(housingGeo, housingMat);
      mesh.position.set(pos.x, pos.y, pos.z + 0.18);
      internalsGroup.add(mesh);
      disposables.push(housingGeo, housingMat);
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y - 0.45, pos.z + 0.15));
      registerCinematicPart(
        p.id,
        t.toUpperCase(),
        'Digital temperature and humidity sensor with a single-wire protocol, polled by the firmware for climate readings.',
        '#4af584',
        pos.clone().setZ(pos.z + 0.25),
        0.72,
      );
      return;
    }

    if (t === 'ds1307') {
      const rtcPcbGeo = new THREE.BoxGeometry(0.9, 0.9, 0.1);
      const rtcPcbMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45 });
      const rtcPcb = new THREE.Mesh(rtcPcbGeo, rtcPcbMat);
      rtcPcb.position.set(pos.x, pos.y, pos.z);
      const cellGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 20);
      const cell = new THREE.Mesh(cellGeo, metalMat);
      cell.rotation.x = Math.PI / 2;
      cell.position.set(pos.x, pos.y, pos.z + 0.12);
      internalsGroup.add(rtcPcb, cell);
      disposables.push(rtcPcbGeo, rtcPcbMat, cellGeo);
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x - 0.35, pos.y, pos.z + 0.12));
      registerCinematicPart(
        p.id,
        'DS1307 RTC',
        'Real-time clock backed by a CR2032 coin cell, keeping accurate time over I2C even when the main power is off.',
        '#38e4ff',
        pos.clone().setZ(pos.z + 0.25),
        0.72,
      );
      return;
    }

    if (t === 'ssd1306' || t === 'sh1106' || t === 'lcd1602' || t === 'lcd2004' || t.includes('lcd')) {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      registerCinematicPart(
        p.id,
        t.includes('lcd') ? 'LCD Display' : 'OLED Display',
        'The primary user interface: the firmware renders live telemetry and menus onto this display.',
        '#ffd166',
        pos.clone().setZ(pos.z + 0.25),
        0.75,
      );
      return;
    }

    if (t === 'buzzer') {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      registerCinematicPart(
        p.id,
        'Piezo Buzzer',
        'Audible feedback transducer driven by tone() PWM — beeps for alerts, confirmations and melodies.',
        '#ff6b6b',
        pos.clone().setZ(pos.z + 0.25),
        0.6,
      );
      return;
    }

    if (t === 'hc-sr04') {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      registerCinematicPart(
        p.id,
        'HC-SR04 Ultrasonic',
        'Time-of-flight distance sensor: TRIG emits a 40 kHz pulse train, ECHO returns the round-trip time.',
        '#4af584',
        pos.clone().setZ(pos.z + 0.25),
        0.75,
      );
      return;
    }

    if (t === 'servo') {
      const bodyGeo = new THREE.BoxGeometry(0.95, 0.52, 0.82);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.82,
        roughness: 0.32,
      });
      const gearGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.24, 16);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.set(pos.x, pos.y, pos.z + 0.22);
      const gear = new THREE.Mesh(gearGeo, metalMat);
      gear.rotation.x = Math.PI / 2;
      gear.position.set(pos.x + 0.22, pos.y, pos.z + 0.65);
      internalsGroup.add(body, gear);
      disposables.push(bodyGeo, bodyMat, gearGeo);
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x - 0.4, pos.y, pos.z + 0.15));
      registerCinematicPart(
        p.id,
        'Servo Motor',
        'Closed-loop positional actuator: the firmware sends PWM width in microseconds to rotate the output shaft 0–180°.',
        '#ffd166',
        pos.clone().setZ(pos.z + 0.3),
        0.85,
      );
      return;
    }

    if (t.includes('mpu') || t === 'bmp280' || t === 'bme280' || t === 'adxl345' || t === 'hmc5883l') {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      const names: Record<string, string> = {
        mpu6050: 'MPU-6050 IMU',
        bmp280: 'BMP280 Barometer',
        bme280: 'BME280 Env Sensor',
        adxl345: 'ADXL345 Accelerometer',
        hmc5883l: 'HMC5883L Magnetometer',
      };
      const descs: Record<string, string> = {
        mpu6050: '6-axis inertial measurement unit: 3-axis accelerometer + 3-axis gyroscope over I2C for motion tracking.',
        bmp280: 'Barometric pressure and altitude sensor communicating over I2C, used for weather trend calculations.',
        bme280: 'Combined humidity, pressure and temperature environmental sensor on the I2C bus.',
        adxl345: '3-axis ±2g accelerometer for tilt and tap detection over I2C.',
        hmc5883l: '3-axis digital magnetometer for compass heading over I2C.',
      };
      registerCinematicPart(
        p.id,
        names[t] ?? 'Sensor Module',
        descs[t] ?? 'I2C sensor module sampled by the firmware.',
        '#4af584',
        pos.clone().setZ(pos.z + 0.25),
        0.7,
      );
      return;
    }

    if (t.includes('keypad')) {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      registerCinematicPart(
        p.id,
        'Matrix Keypad',
        'Rows × columns scanned by the firmware to detect key presses with a minimal number of GPIO pins.',
        '#ffd166',
        pos.clone().setZ(pos.z + 0.25),
        0.75,
      );
      return;
    }

    if (t === 'potentiometer' || t.includes('pot')) {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      registerCinematicPart(
        p.id,
        'Potentiometer',
        'Analog input dial: the wiper voltage is read by the ADC and mapped to firmware parameters.',
        '#ffd166',
        pos.clone().setZ(pos.z + 0.25),
        0.65,
      );
      return;
    }

    if (t === 'led' || t === 'rgb-led' || t.includes('neopixel')) {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      registerCinematicPart(
        p.id,
        t.includes('neopixel') ? 'NeoPixel LED' : t === 'rgb-led' ? 'RGB LED' : 'Status LED',
        'Indicator light driven directly by the MCU GPIO (through a current-limiting resistor), showing firmware state at a glance.',
        '#ff6b6b',
        pos.clone().setZ(pos.z + 0.25),
        0.55,
      );
      return;
    }

    if (t.includes('rfid') || t === 'microsd' || t === 'hc05' || t === 'gps') {
      pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
      const names: Record<string, string> = {
        'rfid-rc522': 'RFID Reader RC522',
        microsd: 'microSD Card Slot',
        hc05: 'Bluetooth HC-05',
        gps: 'GPS NEO-6M',
      };
      const descs: Record<string, string> = {
        'rfid-rc522': '13.56 MHz NFC reader over SPI; taps are matched against authorized card UIDs.',
        microsd: 'SPI mass-storage socket for logging data and loading assets.',
        hc05: 'Classic Bluetooth SPP bridge for wireless serial commands.',
        gps: 'NMEA 0183 receiver delivering position fixes over UART at 9600 baud.',
      };
      registerCinematicPart(
        p.id,
        names[t] ?? 'Communication Module',
        descs[t] ?? 'Communication module wired to the MCU bus.',
        '#38e4ff',
        pos.clone().setZ(pos.z + 0.25),
        0.72,
      );
      return;
    }

    // Generic miniature Circzy module PCB
    const miniGeo = new THREE.BoxGeometry(0.7, 0.7, 0.12);
    const miniMat = new THREE.MeshStandardMaterial({
      color: t === 'bmp280' ? '#7e22ce' : t === 'hc05' ? '#1d4ed8' : '#0f172a',
      roughness: 0.48,
    });
    const mini = new THREE.Mesh(miniGeo, miniMat);
    mini.position.set(pos.x, pos.y, pos.z + 0.04);
    const chipGeo = new THREE.BoxGeometry(0.32, 0.32, 0.14);
    const chip = new THREE.Mesh(chipGeo, bezelMat);
    chip.position.set(pos.x, pos.y, pos.z + 0.14);
    internalsGroup.add(mini, chip);
    disposables.push(miniGeo, miniMat, chipGeo);
    pinWorldMap.set(`${p.id}:*`, new THREE.Vector3(pos.x, pos.y, pos.z + 0.18));
  });

  // === 3. PIN-TO-PIN ROUTED COLORED JUMPER WIRES + BLACK DUPONT CONNECTORS ===
  // Routing rules (Circzy-style, no spaghetti):
  //   * wires land on the exact registered pin position of each part
  //   * power (red) / GND (black) hug the PCB with a low arc
  //   * signal wires arc above with staggered heights so they never z-fight
  //   * horizontal midpoint offset keeps parallel runs separated
  const resolveEndpoint = (partId: string, pin: string, fallbackIdx: number): THREE.Vector3 => {
    const exact = pinWorldMap.get(`${partId}:${pin.toUpperCase()}`);
    if (exact) return exact.clone();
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
    return /(^|\s)(5V|3V3|3\.3V|VCC|VDD|V\+|VIN|VBUS)(\s|$)/.test(p);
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
    // Power/GND: flat service loop along the PCB. Signal: elevated arc.
    const lift = power || gnd ? 0.18 + (idx % 3) * 0.05 : 0.52 + (idx % 4) * 0.09;
    const sideBend = power || gnd ? ((idx % 2 === 0 ? 1 : -1) * 0.14) : ((idx % 3) - 1) * 0.22;

    const mid = new THREE.Vector3(
      (pStart.x + pEnd.x) * 0.5 + sideBend,
      (pStart.y + pEnd.y) * 0.5,
      Math.max(pStart.z, pEnd.z) + lift,
    );
    const curve = new THREE.CatmullRomCurve3([pStart, mid, pEnd]);
    const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.042, 8, false);

    // Circzy wire color conventions: red = power, black = GND, else wire color
    const wireColor = power
      ? '#d92b2b'
      : gnd
        ? '#1c1c1c'
        : w.color && w.color.startsWith('#')
          ? w.color
          : '#f07f13';
    const tubeMat = new THREE.MeshStandardMaterial({
      color: wireColor,
      roughness: 0.38,
      metalness: 0.05,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);

    // Black Dupont plastic connector boots, oriented along the wire tangent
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
    boardCenter: new THREE.Vector3(pcbOffsetX, pcbOffsetY, pcbZ),
  };
}
