import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Film, Maximize2, Minimize2, X } from 'lucide-react';
import type {
  CasingLayoutSpec,
  CasingProfile,
  DetectedButton,
  DetectedHardware,
  DetectedSwitch,
  OledTint,
} from '../types/hardware';
import type { HardwareTelemetry, VirtualArduinoRuntime } from '../engine/virtualHardware';
import { getBoardPhysicalSpec } from '../engine/casingCatalog';
import { buildCasingShellGeometry } from './three/casingGeometries3d';
import { buildCirczyInternals3D } from './three/circzyBoards3d';
import {
  CinematicDirector,
  createCaptionTexture,
  createPartGlowMesh,
  type CinematicPart,
} from './three/cinematicRecorder';

interface Enclosure3DViewportProps {
  hardware: DetectedHardware;
  layout: CasingLayoutSpec;
  profile: CasingProfile;
  runtime: VirtualArduinoRuntime;
  telemetry: HardwareTelemetry;
  oledTint: OledTint;
  powered: boolean;
  xrayMode: boolean;
  pressedButtons: Record<string, boolean>;
  potValues: Record<string, number>;
  switchValues: Record<string, boolean>;
  onButtonPressChange: (btn: DetectedButton, isDown: boolean) => void;
  onSwitchToggle: (pin: string, activeLow: boolean) => void;
  onKeypadPress: (key: string) => void;
  cinematicRequestRef?: React.RefObject<{ start: () => void } | null>;
  onCinematicStateChange?: (state: { active: boolean; progress: number }) => void;
}

type CameraPreset = 'iso' | 'front' | 'ports' | 'top';

const OLED_TINT_RGB: Record<OledTint, { on: string; bg: string }> = {
  'flipper-amber': { on: '#ff9626', bg: '#160b02' },
  'ice-white': { on: '#e8f4ff', bg: '#05080f' },
  'phosphor-cyan': { on: '#3be6ff', bg: '#031218' },
  'matrix-green': { on: '#4cf588', bg: '#021409' },
};

function createTextLabelTexture(
  text: string,
  fg = '#e2e8f0',
  bg = 'rgba(10,14,22,0.82)',
  opts?: { width?: number; height?: number; fontSize?: number },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = opts?.width ?? 256;
  canvas.height = opts?.height ?? 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 14);
    ctx.fill();
  }
  ctx.fillStyle = fg;
  const fontSize = opts?.fontSize ?? 30;
  ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1, canvas.width - 20);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGroundShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function drawScreenToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hardware: DetectedHardware,
  runtime: VirtualArduinoRuntime,
  telemetry: HardwareTelemetry,
  oledTint: OledTint,
  powered: boolean,
): void {
  const disp = hardware.displays[0];
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, w, h);

  if (!powered) {
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POWER OFF', w / 2, h / 2);
    return;
  }

  if (!disp) return;

  if (
    disp.kind === 'oled-128x64' ||
    disp.kind === 'oled-128x32' ||
    disp.kind === 'sh1106-128x64' ||
    disp.kind === 'nokia5110-84x48'
  ) {
    const palette =
      disp.kind === 'nokia5110-84x48'
        ? { on: '#182b18', bg: '#84a97c' }
        : OLED_TINT_RGB[oledTint];
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, w, h);
    const cols = runtime.oled.width;
    const rows = runtime.oled.height;
    const fb = runtime.oled.frontBuffer;
    const inv = runtime.oled.inverted;
    const cellW = w / cols;
    const cellH = h / rows;
    ctx.fillStyle = palette.on;
    for (let y = 0; y < rows; y++) {
      const rowOffset = y * cols;
      for (let x = 0; x < cols; x++) {
        const lit = inv ? !fb[rowOffset + x] : Boolean(fb[rowOffset + x]);
        if (lit) {
          ctx.fillRect(
            Math.floor(x * cellW),
            Math.floor(y * cellH),
            Math.ceil(cellW),
            Math.ceil(cellH),
          );
        }
      }
    }
    return;
  }

  if (disp.kind === 'ili9341-240x320') {
    const tw = runtime.tft.width;
    const th = runtime.tft.height;
    const off = document.createElement('canvas');
    off.width = tw;
    off.height = th;
    const octx = off.getContext('2d')!;
    const img = octx.createImageData(tw, th);
    const px = runtime.tft.pixels;
    for (let i = 0; i < px.length; i++) {
      const c = px[i];
      img.data[i * 4] = (c >> 16) & 0xff;
      img.data[i * 4 + 1] = (c >> 8) & 0xff;
      img.data[i * 4 + 2] = c & 0xff;
      img.data[i * 4 + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, w, h);
    return;
  }

  if (disp.kind === 'lcd-1602' || disp.kind === 'lcd-2004') {
    const isBlue = disp.color?.toLowerCase().includes('blue');
    const bgOn = isBlue ? '#0d3d8c' : '#588c1e';
    const bgOff = isBlue ? '#09162e' : '#2a3b14';
    const fg = isBlue ? '#e0f2fe' : '#101d04';
    ctx.fillStyle = runtime.lcd.backlightOn ? bgOn : bgOff;
    ctx.fillRect(0, 0, w, h);

    const lines = runtime.lcd.getLines();
    const cols = runtime.lcd.cols;
    const rows = runtime.lcd.rows;
    const padX = 18;
    const padY = 18;
    const cellW = (w - padX * 2) / cols;
    const cellH = (h - padY * 2) / rows;
    const fontSize = Math.floor(Math.min(cellW * 1.45, cellH * 0.72));
    ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let r = 0; r < rows; r++) {
      const line = lines[r] ?? '';
      for (let c = 0; c < cols; c++) {
        const cx = padX + c * cellW;
        const cy = padY + r * cellH;
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(cx + 2, cy + 3, cellW - 4, cellH - 6);
        const ch = line[c] ?? ' ';
        if (ch !== ' ') {
          ctx.fillStyle = fg;
          ctx.fillText(ch, cx + cellW / 2, cy + cellH / 2 + 1);
        }
      }
    }
    return;
  }

  if (
    disp.kind === 'neopixel-ring' ||
    disp.kind === 'neopixel-matrix' ||
    disp.kind === 'neopixel'
  ) {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);
    const pixels = telemetry.neopixels;
    if (disp.kind === 'neopixel-ring') {
      const count = Math.max(1, pixels.length || 16);
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.36;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(ang) * radius;
        const py = cy + Math.sin(ang) * radius;
        const [r, g, b] = pixels[i] ?? [0, 0, 0];
        ctx.fillStyle = r + g + b > 5 ? `rgb(${r},${g},${b})` : '#1e293b';
        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const side = disp.kind === 'neopixel-matrix' ? 8 : Math.max(1, pixels.length);
      const rows = disp.kind === 'neopixel-matrix' ? 8 : 1;
      const stepX = w / (side + 1);
      const stepY = h / (rows + 1);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < side; c++) {
          const [rv, gv, bv] = pixels[r * side + c] ?? [0, 0, 0];
          ctx.fillStyle = rv + gv + bv > 5 ? `rgb(${rv},${gv},${bv})` : '#1e293b';
          ctx.beginPath();
          ctx.arc((c + 1) * stepX, (r + 1) * stepY, Math.min(stepX, stepY) * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return;
  }

  if (disp.kind === 'tm1637' || disp.kind === '7segment-4' || disp.kind === '7segment') {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = disp.color || '#ef4444';
    ctx.font = 'bold 120px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(telemetry.tm1637Text || '0000', w / 2, h / 2 + 4);
    return;
  }

  if (disp.kind === 'max7219-8x8' || disp.kind === 'led-matrix-8x8') {
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, w, h);
    const cell = Math.min(w, h) / 9;
    const ox = (w - cell * 8) / 2;
    const oy = (h - cell * 8) / 2;
    for (let r = 0; r < 8; r++) {
      const mask = telemetry.max7219Grid[r] ?? 0;
      for (let c = 0; c < 8; c++) {
        const lit = Boolean((mask >> (7 - c)) & 1);
        ctx.fillStyle = lit ? disp.color || '#ef4444' : '#1e293b';
        ctx.beginPath();
        ctx.arc(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, cell * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export const Enclosure3DViewport: React.FC<Enclosure3DViewportProps> = ({
  hardware,
  layout,
  profile,
  runtime,
  telemetry,
  oledTint,
  powered,
  xrayMode,
  pressedButtons,
  potValues,
  switchValues,
  onButtonPressChange,
  onSwitchToggle,
  onKeypadPress,
  cinematicRequestRef,
  onCinematicStateChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [explodeRatio, setExplodeRatio] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [cinematicActive, setCinematicActive] = useState<boolean>(false);
  const [cinematicProgress, setCinematicProgress] = useState<number>(0);
  const [cinematicRecording, setCinematicRecording] = useState<boolean>(false);
  const [cinematicStatus, setCinematicStatus] = useState<string | null>(null);

  const liveRef = useRef({
    hardware,
    runtime,
    telemetry,
    oledTint,
    powered,
    xrayMode,
    explodeRatio,
    pressedButtons,
    potValues,
    switchValues,
    onButtonPressChange,
    onSwitchToggle,
    onKeypadPress,
  });
  liveRef.current = {
    hardware,
    runtime,
    telemetry,
    oledTint,
    powered,
    xrayMode,
    explodeRatio,
    pressedButtons,
    potValues,
    switchValues,
    onButtonPressChange,
    onSwitchToggle,
    onKeypadPress,
  };

  useEffect(() => {
    setExplodeRatio(xrayMode ? 1 : 0);
  }, [xrayMode]);

  // === Fullscreen handling (container-level, HUD stays visible) ===
  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      // Leaving fullscreen while the cinematic tour is running should not
      // leave the page stuck in tour mode.
      if (!active && cinematicActiveRef.current) {
        stopCinematicRef.current?.();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen().catch(() => {});
    }
  }, []);

  // Esc closes cinematic mode too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cinematicActiveRef.current) {
        stopCinematicRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const cameraCtrlRef = useRef<{
    setPreset: (preset: CameraPreset) => void;
    startCinematic: (record: boolean) => void;
    stopCinematic: () => void;
  } | null>(null);

  const cinematicActiveRef = useRef(false);
  const stopCinematicRef = useRef<(() => void) | null>(null);
  const onCinematicStateChangeRef = useRef(onCinematicStateChange);
  onCinematicStateChangeRef.current = onCinematicStateChange;

  // Allow parent (App) to trigger the cinematic tour via ref
  useEffect(() => {
    if (cinematicRequestRef) {
      cinematicRequestRef.current = {
        start: () => cameraCtrlRef.current?.startCinematic(true),
      };
    }
  }, [cinematicRequestRef]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a0d14');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 120);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 7;
    controls.maxDistance = 38;

    const S = 0.1;
    const W = layout.widthMm * S;
    const H = layout.heightMm * S;
    const D = layout.depthMm * S;
    const R = Math.min(layout.cornerRadiusMm * S, W * 0.24, H * 0.24);

    const setCameraTarget = (preset: CameraPreset) => {
      const span = Math.max(W, H * 1.25);
      if (preset === 'front') {
        camera.position.set(0, span * 0.65, span * 1.48);
        controls.target.set(0, 0.25, 0);
      } else if (preset === 'ports') {
        camera.position.set(-span * 1.32, span * 0.5, span * 0.8);
        controls.target.set(-W * 0.14, 0.2, 0);
      } else if (preset === 'top') {
        camera.position.set(0, span * 1.62, span * 0.3);
        controls.target.set(0, 0.15, 0);
      } else {
        camera.position.set(span * 0.45, span * 0.92, span * 1.46);
        controls.target.set(0, 0.3, 0);
      }
      controls.update();
    };
    setCameraTarget(cameraPreset);

    const hemi = new THREE.HemisphereLight('#dbeafe', '#0f172a', 0.48);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.85);
    keyLight.position.set(10, 16, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 45;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.65);
    rimLight.position.set(-12, 8, -10);
    scene.add(rimLight);

    const deskGeo = new THREE.PlaneGeometry(80, 80);
    const deskMat = new THREE.MeshStandardMaterial({
      color: '#0d111a',
      roughness: 0.9,
      metalness: 0.05,
    });
    const deskMesh = new THREE.Mesh(deskGeo, deskMat);
    deskMesh.rotation.x = -Math.PI / 2;
    deskMesh.position.y = -D * 0.65;
    if (!isSoftwareGl) deskMesh.receiveShadow = true;
    scene.add(deskMesh);

    const gridHelper = new THREE.GridHelper(44, 44, 0x1e293b, 0x141926);
    gridHelper.position.y = -D * 0.645;
    scene.add(gridHelper);

    const shadowTex = createGroundShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.48, H * 1.48),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -D * 0.64;
    scene.add(contactPlane);

    const deviceRoot = new THREE.Group();
    const tiltRad = THREE.MathUtils.degToRad(Math.max(24, profile.tiltDeg + 28));
    deviceRoot.rotation.x = -Math.PI / 2 + tiltRad;
    deviceRoot.position.y = Math.sin(tiltRad) * (H * 0.36);
    scene.add(deviceRoot);

    const disposables: Array<{ dispose: () => void }> = [envTex, shadowTex, deskGeo, deskMat];

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: profile.baseColor,
      roughness: profile.roughness,
      metalness: profile.metalness,
      clearcoat: profile.clearcoat,
      clearcoatRoughness: 0.18,
      transparent: profile.isTranslucent,
      opacity: profile.opacity,
    });
    const secondaryMat = new THREE.MeshStandardMaterial({
      color: profile.secondaryColor,
      roughness: Math.min(1, profile.roughness + 0.1),
      metalness: profile.metalness,
      transparent: profile.isTranslucent,
      opacity: profile.isTranslucent ? 0.55 : 1,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: profile.accentColor,
      roughness: 0.35,
      metalness: 0.15,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: profile.bezelColor,
      roughness: 0.55,
      metalness: 0.1,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.88,
    });
    const blackPlasticMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.58,
      metalness: 0.08,
    });
    disposables.push(shellMat, secondaryMat, accentMat, bezelMat, metalMat, blackPlasticMat);

    const bottomGroup = new THREE.Group();
    const internalsGroup = new THREE.Group();
    const topLidGroup = new THREE.Group();
    deviceRoot.add(bottomGroup, internalsGroup, topLidGroup);

    // === 1. DISTINCT 3D SILHOUETTE SHELL GEOMETRY (ALL 18 KINDS) ===
    const { faceZ, wall } = buildCasingShellGeometry({
      profile,
      W,
      H,
      D,
      R,
      bottomGroup,
      topLidGroup,
      shellMat,
      secondaryMat,
      accentMat,
      bezelMat,
      metalMat,
      disposables,
      isSoftwareGl,
    });

    // === 2. CIRCZY-ACCURATE 3D INTERNALS (pure Wokwi art textures) ===
    // Faceplate layout (computed ONCE, shared by internals + lid controls so
    // the parts inside line up exactly with the controls outside):
    //   screen window ↔ display module, button caps ↔ button modules,
    //   buzzer grille ↔ piezo. Pure math — no geometry needed here.
    const disp = hardware.displays[0];
    const isVertical = profile.layoutMode === 'vertical';
    const hasControlsRight =
      Boolean(disp) &&
      !isVertical &&
      (hardware.buttons.length > 0 ||
        hardware.keypads.length > 0 ||
        hardware.potentiometers.length > 0);

    const btnZoneCenterX = hasControlsRight ? W * 0.26 : 0;
    const btnZoneCenterY = isVertical ? -H * 0.2 : disp ? H * 0.06 : 0.15;
    const screenCenterX = hasControlsRight ? -W * 0.2 : 0;
    const screenCenterY = isVertical ? H * 0.2 : H * 0.06;

    const faceplateSlots = {
      screen: disp
        ? new THREE.Vector3(screenCenterX, screenCenterY, 0)
        : undefined,
      buttons: hardware.buttons.map((_, idx) => {
        const cols = Math.min(3, hardware.buttons.length);
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return new THREE.Vector3(
          btnZoneCenterX + (col - (cols - 1) / 2) * 1.38,
          btnZoneCenterY + (0.65 - row * 1.25),
          0,
        );
      }),
      buzzer: hardware.buzzers[0]
        ? new THREE.Vector3(
            hasControlsRight ? W * 0.26 : W * 0.36,
            hasControlsRight ? -H * 0.3 : -H * 0.35,
            0,
          )
        : undefined,
      keypad: hardware.keypads[0]
        ? new THREE.Vector3(btnZoneCenterX, btnZoneCenterY, 0)
        : undefined,
    };

    const pcbZ = -D * 0.5 + 0.34;
    const internalsResult = buildCirczyInternals3D({
      hardware,
      W,
      H,
      D,
      wall,
      pcbZ,
      internalsGroup,
      disposables,
      metalMat,
      bezelMat,
      faceplateSlots,
      onArtReady: () => {
        needsRender = true;
      },
    });

    // === 2b. CINEMATIC TOUR INFRASTRUCTURE ===
    // The director drives camera + lid + captions; the glow mesh and caption
    // sprite are (re)created per shot. MediaRecorder captures the canvas
    // stream so the finished tour auto-downloads as a .webm video.
    const boardCenterWorld = internalsResult.boardCenter.clone();
    const enclosureRadius = Math.max(W, H) * 0.75;
    const boardName = getBoardPhysicalSpec(hardware.boardFamily, hardware.boardType).label;

    const cinematicParts: CinematicPart[] = internalsResult.cinematicParts.map((p) => ({
      center: p.center,
      radius: p.radius,
      title: p.label,
      description: p.description,
      color: p.color,
    }));

    const director = new CinematicDirector();
    director.configure(cinematicParts, boardCenterWorld, enclosureRadius, boardName);

    const cinematicOverlay = new THREE.Group();
    cinematicOverlay.visible = false;
    deviceRoot.add(cinematicOverlay);

    let activeGlow: { group: THREE.Group; dispose: () => void } | null = null;
    let captionSprite: THREE.Sprite | null = null;
    let captionTex: THREE.CanvasTexture | null = null;
    let mediaRecorder: MediaRecorder | null = null;
    let recorderChunks: Blob[] = [];

    const clearCinematicOverlay = () => {
      if (activeGlow) {
        cinematicOverlay.remove(activeGlow.group);
        activeGlow.dispose();
        activeGlow = null;
      }
      if (captionSprite) {
        cinematicOverlay.remove(captionSprite);
        captionSprite = null;
      }
      if (captionTex) {
        captionTex.dispose();
        captionTex = null;
      }
    };

    const applyCinematicFrame = (
      state: ReturnType<CinematicDirector['update']>,
    ) => {
      // Lid follows the director (exploded opening). The lift is PURELY
      // VERTICAL (no tilt, no lateral shift): with a tilted lid, the
      // faceplate controls project away from the internal parts under them
      // at any off-axis camera — that parallax made the inside look
      // misaligned with the outside even when the X/Y matched exactly.
      const lidT = state.lidRatio;
      currentLidZ = lidT * 11.0;
      topLidGroup.position.set(0, 0, currentLidZ);
      topLidGroup.rotation.x = 0;
      // Fade shell so internals are visible during the tour
      shellMat.transparent = lidT > 0.01;
      shellMat.opacity = lidT > 0.01 ? 0.4 : 1;
      shellMat.depthWrite = lidT <= 0.01;
      shellMat.needsUpdate = true;
      secondaryMat.transparent = lidT > 0.01;
      secondaryMat.opacity = lidT > 0.01 ? 0.45 : 1;
      secondaryMat.depthWrite = lidT <= 0.01;
      secondaryMat.needsUpdate = true;

      // Camera
      camera.position.copy(state.cameraPos);
      controls.target.copy(state.cameraTarget);
      controls.update();

      // Per-part glow + caption sprite (world-anchored, top-left of the part)
      const shotPart = cinematicParts[state.shotIndex - 2];
      if (state.caption && state.shotLabel.startsWith('part-') && shotPart) {
        if (!activeGlow || activeGlow.group.userData.partIndex !== state.shotIndex) {
          clearCinematicOverlay();
          activeGlow = createPartGlowMesh(shotPart);
          activeGlow.group.userData.partIndex = state.shotIndex;
          cinematicOverlay.add(activeGlow.group);
        }
        // Pulsing glow
        const pulse = 0.55 + 0.45 * Math.sin(state.time * 4.5);
        const s = shotPart.radius * (1.28 + 0.06 * pulse);
        activeGlow.group.scale.setScalar(s / (shotPart.radius * 1.35));
        const glowLineMat = activeGlow.group.children[0] as THREE.LineSegments;
        (glowLineMat.material as THREE.LineBasicMaterial).opacity = 0.55 + 0.4 * pulse;

        if (!captionSprite) {
          captionTex = createCaptionTexture(state.caption);
          const mat = new THREE.SpriteMaterial({
            map: captionTex,
            transparent: true,
            depthTest: false,
          });
          captionSprite = new THREE.Sprite(mat);
          captionSprite.scale.set(3.6, 1.24, 1);
          captionSprite.renderOrder = 999;
          cinematicOverlay.add(captionSprite);
          disposables.push(mat);
        } else if (captionTex) {
          captionTex.dispose();
          captionTex = createCaptionTexture(state.caption);
          (captionSprite.material as THREE.SpriteMaterial).map = captionTex;
          (captionSprite.material as THREE.SpriteMaterial).needsUpdate = true;
        }
        // Anchor caption above-left of the part, facing the camera
        const toCam = camera.position.clone().sub(shotPart.center).normalize();
        captionSprite.position
          .copy(shotPart.center)
          .addScaledVector(toCam, shotPart.radius * 1.15)
          .add(new THREE.Vector3(-shotPart.radius * 0.5, shotPart.radius * 0.75, 0));
      } else if (state.caption && state.caption.title === boardName && !captionSprite) {
        // Hero shot intro caption
        captionTex = createCaptionTexture(state.caption);
        const mat = new THREE.SpriteMaterial({ map: captionTex, transparent: true, depthTest: false });
        captionSprite = new THREE.Sprite(mat);
        captionSprite.scale.set(4.2, 1.45, 1);
        captionSprite.renderOrder = 999;
        captionSprite.position.copy(boardCenterWorld).add(new THREE.Vector3(0, H * 0.85, 1.4));
        cinematicOverlay.add(captionSprite);
        disposables.push(mat);
      } else if (state.caption && captionSprite && captionTex) {
        captionTex.dispose();
        captionTex = createCaptionTexture(state.caption);
        (captionSprite.material as THREE.SpriteMaterial).map = captionTex;
        (captionSprite.material as THREE.SpriteMaterial).needsUpdate = true;
        if (!state.shotLabel.startsWith('part-')) {
          captionSprite.position
            .copy(boardCenterWorld)
            .add(new THREE.Vector3(0, H * 0.85, 1.4));
        }
      }
    };

    const startCinematic = (record: boolean) => {
      clearCinematicOverlay();
      cinematicOverlay.visible = true;
      controls.enabled = false;
      director.start();
      cinematicActiveRef.current = true;
      setCinematicActive(true);
      setCinematicProgress(0);
      onCinematicStateChangeRef.current?.({ active: true, progress: 0 });

      if (record && 'MediaRecorder' in window && typeof renderer.domElement.captureStream === 'function') {
        try {
          const stream = renderer.domElement.captureStream(60);
          const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(
            (m) => MediaRecorder.isTypeSupported(m),
          );
          recorderChunks = [];
          mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined);
          mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) recorderChunks.push(e.data);
          };
          mediaRecorder.onstop = () => {
            const blob = new Blob(recorderChunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `caseforge-cinematic-${Date.now()}.webm`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            recorderChunks = [];
          };
          mediaRecorder.start(250);
          setCinematicRecording(true);
          setCinematicStatus('Recording cinematic…');
        } catch {
          mediaRecorder = null;
          setCinematicStatus('Recording unsupported — playing tour only');
        }
      } else if (record) {
        setCinematicStatus('Recording unsupported — playing tour only');
      }
      needsRender = true;
    };

    const stopCinematic = () => {
      director.stop();
      cinematicActiveRef.current = false;
      setCinematicActive(false);
      setCinematicRecording(false);
      setCinematicStatus(null);
      onCinematicStateChangeRef.current?.({ active: false, progress: 1 });
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.requestData();
        mediaRecorder.stop();
      }
      mediaRecorder = null;
      clearCinematicOverlay();
      cinematicOverlay.visible = false;
      // Restore shell + lid + camera
      shellMat.transparent = profile.isTranslucent;
      shellMat.opacity = profile.opacity;
      shellMat.depthWrite = !profile.isTranslucent;
      shellMat.needsUpdate = true;
      secondaryMat.transparent = profile.isTranslucent;
      secondaryMat.opacity = profile.isTranslucent ? 0.55 : 1;
      secondaryMat.depthWrite = !profile.isTranslucent;
      secondaryMat.needsUpdate = true;
      currentLidZ = 0;
      topLidGroup.position.set(0, 0, 0);
      topLidGroup.rotation.x = 0;
      controls.enabled = true;
      setCameraTarget('iso');
      needsRender = true;
    };

    stopCinematicRef.current = stopCinematic;

    // === 3. ALIGNED SIDE / EDGE PORTS & ACTUATORS ===
    let servoHornPivot: THREE.Group | null = null;
    layout.ports.forEach((port) => {
      if (port.edge === 'left') {
        const yPos = Math.max(-H * 0.38, Math.min(H * 0.38, port.offsetMm * S));
        const pw = port.wMm * S;
        const ph = port.hMm * S;
        // Recessed pocket: dark cavity sunk INTO the wall, then a raised
        // bezel lip around the opening (reads as a molded cutout, not a
        // block glued to the side).
        const cavityGeo = new THREE.BoxGeometry(0.3, pw + 0.1, ph + 0.1);
        const cavityMat = new THREE.MeshStandardMaterial({
          color: '#05070b', roughness: 0.85,
        });
        const cavity = new THREE.Mesh(cavityGeo, cavityMat);
        cavity.position.set(-W / 2 + 0.16, yPos, pcbZ + 0.32);
        bottomGroup.add(cavity);
        disposables.push(cavityGeo, cavityMat);

        const lipGeo = new THREE.BoxGeometry(0.22, pw + 0.26, ph + 0.26);
        const lipMat = new THREE.MeshStandardMaterial({
          color: profile.bezelColor, roughness: 0.45, metalness: 0.15,
        });
        const lip = new THREE.Mesh(lipGeo, lipMat);
        lip.position.set(-W / 2 + 0.06, yPos, pcbZ + 0.32);
        bottomGroup.add(lip);
        disposables.push(lipGeo, lipMat);

        // connector shell inside the pocket (USB-B / barrel silhouette)
        const connGeo = new THREE.BoxGeometry(0.5, pw * 0.8, ph * 0.8);
        const conn = new THREE.Mesh(
          connGeo,
          port.kind === 'dc-jack' ? blackPlasticMat : metalMat,
        );
        conn.position.set(-W / 2 + 0.1, yPos, pcbZ + 0.32);
        internalsGroup.add(conn);
        disposables.push(connGeo);
      } else if (port.edge === 'top' && port.kind === 'ultrasonic') {
        const xCenter = -W * 0.15 + port.offsetMm * S;
        const barrelGeo = new THREE.CylinderGeometry(0.76, 0.76, 1.35, 22);
        const meshCoreGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.38, 18);
        const ringGeo = new THREE.TorusGeometry(0.82, 0.1, 10, 24);
        disposables.push(barrelGeo, meshCoreGeo, ringGeo);

        [-1.3, 1.3].forEach((dx) => {
          const barrel = new THREE.Mesh(barrelGeo, metalMat);
          barrel.position.set(xCenter + dx, H / 2 + 0.46, 0.08);
          const core = new THREE.Mesh(meshCoreGeo, bezelMat);
          core.position.set(xCenter + dx, H / 2 + 0.48, 0.08);
          const ring = new THREE.Mesh(ringGeo, accentMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(xCenter + dx, H / 2 + 0.06, 0.08);
          bottomGroup.add(barrel, core, ring);
        });
      } else if (port.edge === 'right' && port.kind === 'vent') {
        const ventGeo = new THREE.BoxGeometry(0.26, 0.14, 0.8);
        disposables.push(ventGeo);
        for (let k = -2; k <= 2; k++) {
          const slat = new THREE.Mesh(ventGeo, bezelMat);
          slat.position.set(W / 2 - 0.06, port.offsetMm * S + k * 0.26, 0.05);
          bottomGroup.add(slat);
        }
      } else if (port.edge === 'right' && port.kind === 'servo-shaft') {
        const hubGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.5, 16);
        const hub = new THREE.Mesh(hubGeo, bezelMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(W / 2 + 0.06, port.offsetMm * S, 0.06);
        bottomGroup.add(hub);

        const pivot = new THREE.Group();
        pivot.position.set(W / 2 + 0.32, port.offsetMm * S, 0.06);
        const armGeo = new THREE.BoxGeometry(0.14, 1.65, 0.34);
        const arm = new THREE.Mesh(armGeo, accentMat);
        arm.position.y = 0.55;
        pivot.add(arm);
        bottomGroup.add(pivot);
        servoHornPivot = pivot;
        disposables.push(hubGeo, armGeo);
      }
    });

    // === 4. CORNER SCREWS, MODEL BADGE & POWER LED ===
    // Real countersunk Phillips screws: conical head sinking into the lid,
    // a cruz slot cut via geometry (two thin boxes), brushed-steel material.
    const screwMat = new THREE.MeshStandardMaterial({
      color: profile.screwColor,
      roughness: 0.28,
      metalness: 0.9,
    });
    const screwHeadGeo = new THREE.CylinderGeometry(0.16, 0.085, 0.1, 20); // cone
    const screwSlotGeo = new THREE.BoxGeometry(0.2, 0.028, 0.11);
    const slotMat = new THREE.MeshStandardMaterial({
      color: '#0b0e14',
      roughness: 0.6,
      metalness: 0.4,
    });
    const isCircle = profile.geometryKind === 'circular-gauge';
    const insetX = isCircle ? W * 0.28 : W / 2 - 0.56;
    const insetY = isCircle ? H * 0.28 : H / 2 - 0.56;
    [
      [-insetX, insetY],
      [insetX, insetY],
      [-insetX, -insetY],
      [insetX, -insetY],
    ].forEach(([sx, sy]) => {
      const head = new THREE.Mesh(screwHeadGeo, screwMat);
      head.rotation.x = Math.PI / 2;
      head.position.set(sx, sy, faceZ + 0.0);
      topLidGroup.add(head);
      const slotA = new THREE.Mesh(screwSlotGeo, slotMat);
      slotA.position.set(sx, sy, faceZ + 0.035);
      topLidGroup.add(slotA);
      const slotB = new THREE.Mesh(screwSlotGeo, slotMat);
      slotB.rotation.z = Math.PI / 2;
      slotB.position.set(sx, sy, faceZ + 0.035);
      topLidGroup.add(slotB);
    });
    disposables.push(screwHeadGeo, screwSlotGeo, screwMat, slotMat);

    const boardSpec = getBoardPhysicalSpec(hardware.boardFamily, hardware.boardType);
    const badgeColor =
      parseInt(profile.baseColor.replace('#', ''), 16) > 0x999999 ? '#1e293b' : '#cbd5e1';
    const titleLabel =
      profile.customOverrides?.engravedTitle?.trim() ||
      `${profile.name.toUpperCase()} · ${boardSpec.label.toUpperCase()}`;
    const badgeTex = createTextLabelTexture(titleLabel, badgeColor, 'transparent', {
      width: 640,
      height: 64,
      fontSize: 26,
    });
    const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true });
    const badgeGeo = new THREE.PlaneGeometry(Math.min(W * 0.66, 7.0), 0.52);
    const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
    badgeMesh.position.set(0, H / 2 - 0.44, faceZ + 0.03);
    topLidGroup.add(badgeMesh);
    disposables.push(badgeTex, badgeMat, badgeGeo);

    const pwrLedGeo = new THREE.SphereGeometry(0.13, 12, 12);
    const pwrLedMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: powered ? 1.4 : 0.05,
      roughness: 0.2,
    });
    const pwrLedMesh = new THREE.Mesh(pwrLedGeo, pwrLedMat);
    pwrLedMesh.position.set(isCircle ? W * 0.22 : W / 2 - 1.05, H / 2 - 0.44, faceZ + 0.03);
    topLidGroup.add(pwrLedMesh);
    disposables.push(pwrLedGeo, pwrLedMat);

    // === 5. DISPLAY WINDOW (ONLY WHEN CIRCUIT ACTUALLY HAS A DISPLAY!) OR HEADLESS FACEPLATE ===
    // (disp / isVertical / hasControlsRight / screen & button zone centers
    // are computed once above and shared with the internals builder)

    let screenCanvas: HTMLCanvasElement | null = null;
    let screenCtx: CanvasRenderingContext2D | null = null;
    let screenTex: THREE.CanvasTexture | null = null;

    if (disp) {
      let screenW =
        disp.kind === 'lcd-2004'
          ? 7.2
          : disp.kind === 'lcd-1602'
            ? 6.4
            : disp.kind === 'ili9341-240x320'
              ? 5.2
              : disp.kind === 'neopixel-ring' || disp.kind === 'neopixel-matrix'
                ? 4.2
                : 4.8;
      let screenH =
        disp.kind === 'lcd-2004' || disp.kind === 'lcd-1602'
          ? 2.8
          : disp.kind === 'ili9341-240x320'
            ? 4.2
            : disp.kind === 'oled-128x32'
              ? 1.8
              : disp.kind === 'neopixel-ring' || disp.kind === 'neopixel-matrix'
                ? 4.2
                : 2.8;

      screenW = Math.min(screenW, W * (hasControlsRight ? 0.5 : 0.76));
      screenH = Math.min(screenH, H * (isVertical ? 0.42 : 0.6));

      const screenCenterX = hasControlsRight ? -W * 0.2 : 0;
      const screenCenterY = isVertical ? H * 0.2 : H * 0.06;

      const bezelFrameGeo = new THREE.BoxGeometry(screenW + 0.66, screenH + 0.66, 0.2);
      const bezelFrame = new THREE.Mesh(bezelFrameGeo, bezelMat);
      bezelFrame.position.set(screenCenterX, screenCenterY, faceZ - 0.02);
      topLidGroup.add(bezelFrame);
      disposables.push(bezelFrameGeo);

      screenCanvas = document.createElement('canvas');
      screenCanvas.width = 512;
      screenCanvas.height = Math.round(512 * (screenH / screenW));
      screenCtx = screenCanvas.getContext('2d')!;
      screenTex = new THREE.CanvasTexture(screenCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTex.anisotropy = isSoftwareGl ? 1 : 4;
      // crisp OLED pixel structure (nearest-neighbour like a real panel)
      screenTex.magFilter = THREE.NearestFilter;
      const screenGeo = new THREE.PlaneGeometry(screenW, screenH);
      const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
      const screenMesh = new THREE.Mesh(screenGeo, screenMat);
      screenMesh.position.set(screenCenterX, screenCenterY, faceZ + 0.09);
      topLidGroup.add(screenMesh);
      disposables.push(screenTex, screenGeo, screenMat);

      const glassGeo = new THREE.PlaneGeometry(screenW + 0.22, screenH + 0.22);
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.1,
        roughness: 0.08,
        clearcoat: 1,
      });
      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.position.set(screenCenterX, screenCenterY, faceZ + 0.115);
      topLidGroup.add(glassMesh);
      disposables.push(glassGeo, glassMat);
    } else {
      // Authentic Headless Engraved Spec Plate (NO blank fake screen!)
      const plateGeo = new THREE.BoxGeometry(W * 0.56, 0.9, 0.08);
      const plate = new THREE.Mesh(plateGeo, bezelMat);
      plate.position.set(0, -H * 0.34, faceZ + 0.02);
      const plateTex = createTextLabelTexture(
        `${boardSpec.label.toUpperCase()} CONTROLLER`,
        profile.accentColor,
        'transparent',
        { width: 512, height: 96, fontSize: 30 },
      );
      const plateLblMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true });
      const plateLblGeo = new THREE.PlaneGeometry(W * 0.52, 0.72);
      const plateLbl = new THREE.Mesh(plateLblGeo, plateLblMat);
      plateLbl.position.set(0, -H * 0.34, faceZ + 0.07);
      topLidGroup.add(plate, plateLbl);
      disposables.push(plateGeo, plateTex, plateLblMat, plateLblGeo);
    }

    // === 6. INTERACTIVE 3D CONTROLS & INDICATORS ===
    interface InteractiveTarget {
      mesh: THREE.Mesh;
      label: string;
      kind: 'button' | 'switch' | 'keypad';
      button?: DetectedButton;
      sw?: DetectedSwitch;
      keyChar?: string;
      restZ: number;
    }
    const interactiveTargets: InteractiveTarget[] = [];
    const buttonMeshes = new Map<string, { mesh: THREE.Mesh; restZ: number }>();
    const ledMeshes = new Map<string, { mat: THREE.MeshStandardMaterial; color: string }>();
    const potMeshes = new Map<string, { group: THREE.Group }>();
    const switchMeshes = new Map<string, { knob: THREE.Mesh; baseX: number }>();
    let speakerDotsMat: THREE.MeshStandardMaterial | null = null;

    hardware.buttons.forEach((btn, idx) => {
      // bx/by reuse the shared faceplate layout → the external cap sits
      // exactly above the internal pushbutton module
      const cols = Math.min(3, hardware.buttons.length);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = btnZoneCenterX + (col - (cols - 1) / 2) * 1.38;
      const by = btnZoneCenterY + (0.65 - row * 1.25);

      // Recessed collar (bezel pocket the cap sits in)
      const collarGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 24);
      const collar = new THREE.Mesh(collarGeo, bezelMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(bx, by, faceZ + 0.01);
      topLidGroup.add(collar);
      disposables.push(collarGeo);

      // Cap: dished top (cone frustum, narrow side up) + stem below
      const isAccent = btn.role === 'power' || btn.role === 'ok';
      const capColor = isAccent ? profile.accentColor : profile.buttonColor;
      const capMat = new THREE.MeshStandardMaterial({
        color: capColor,
        roughness: 0.35,
        metalness: 0.08,
      });
      const capGeo = new THREE.CylinderGeometry(0.3, 0.4, 0.26, 22);
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.rotation.x = Math.PI / 2;
      const restZ = faceZ + 0.17;
      capMesh.position.set(bx, by, restZ);
      topLidGroup.add(capMesh);
      disposables.push(capMat, capGeo);
      // Stem connecting cap to the internal switch below
      const stemGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.4, 10);
      const stem = new THREE.Mesh(stemGeo, blackPlasticMat);
      stem.rotation.x = Math.PI / 2;
      stem.position.set(bx, by, faceZ - 0.14);
      topLidGroup.add(stem);
      disposables.push(stemGeo);

      const lblTex = createTextLabelTexture(
        btn.shortLabel,
        '#f8fafc',
        'rgba(15,23,42,0.88)',
        { width: 256, height: 64, fontSize: 36 },
      );
      const lblMat = new THREE.MeshBasicMaterial({ map: lblTex, transparent: true });
      const lblGeo = new THREE.PlaneGeometry(1.12, 0.32);
      const lblMesh = new THREE.Mesh(lblGeo, lblMat);
      lblMesh.position.set(bx, by - 0.58, faceZ + 0.04);
      topLidGroup.add(lblMesh);
      disposables.push(lblTex, lblMat, lblGeo);

      buttonMeshes.set(btn.id, { mesh: capMesh, restZ });
      interactiveTargets.push({
        mesh: capMesh,
        label: `${btn.label} (D${btn.pin})`,
        kind: 'button',
        button: btn,
        restZ,
      });
    });

    if (hardware.keypads.length > 0) {
      const kp = hardware.keypads[0];
      const keysGrid =
        kp.kind === '3x4'
          ? ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#']
          : ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
      const kCols = kp.kind === '3x4' ? 3 : 4;
      const padBaseGeo = new THREE.BoxGeometry(kCols * 0.92 + 0.35, 4 * 0.85 + 0.35, 0.14);
      const padBase = new THREE.Mesh(padBaseGeo, bezelMat);
      padBase.position.set(btnZoneCenterX, btnZoneCenterY, faceZ + 0.02);
      topLidGroup.add(padBase);
      disposables.push(padBaseGeo);

      keysGrid.forEach((kChar, idx) => {
        const c = idx % kCols;
        const r = Math.floor(idx / kCols);
        const kx = btnZoneCenterX + (c - (kCols - 1) / 2) * 0.9;
        const ky = btnZoneCenterY + (1.5 - r) * 0.82;
        const kGeo = new THREE.BoxGeometry(0.72, 0.66, 0.24);
        const kMat = new THREE.MeshStandardMaterial({
          color: kChar === '#' || kChar === '*' ? profile.accentColor : profile.buttonColor,
          roughness: 0.4,
        });
        const kMesh = new THREE.Mesh(kGeo, kMat);
        const restZ = faceZ + 0.16;
        kMesh.position.set(kx, ky, restZ);
        topLidGroup.add(kMesh);

        const kTex = createTextLabelTexture(kChar, '#0f172a', 'transparent', {
          width: 128,
          height: 128,
          fontSize: 70,
        });
        const kLblMat = new THREE.MeshBasicMaterial({ map: kTex, transparent: true });
        const kLblGeo = new THREE.PlaneGeometry(0.56, 0.56);
        const kLbl = new THREE.Mesh(kLblGeo, kLblMat);
        kLbl.position.set(0, 0, 0.13);
        kMesh.add(kLbl);
        disposables.push(kGeo, kMat, kTex, kLblMat, kLblGeo);

        interactiveTargets.push({
          mesh: kMesh,
          label: `Keypad [${kChar}]`,
          kind: 'keypad',
          keyChar: kChar,
          restZ,
        });
      });
    }

    // Potentiometers (centered cleanly when headless!)
    hardware.potentiometers.forEach((pot, idx) => {
      const px = disp
        ? -W * 0.32 + idx * 1.65
        : (idx - (hardware.potentiometers.length - 1) / 2) * 2.1;
      const py = disp ? -H * 0.34 : 0.35;
      const dialGroup = new THREE.Group();
      dialGroup.position.set(px, py, faceZ + (disp ? 0.24 : 0.34));
      const radius = disp ? 0.48 : 0.72;
      const knobGeo = new THREE.CylinderGeometry(radius * 0.92, radius, disp ? 0.44 : 0.58, 28);
      const knob = new THREE.Mesh(knobGeo, bezelMat);
      knob.rotation.x = Math.PI / 2;
      const pointerGeo = new THREE.BoxGeometry(0.1, radius * 0.75, 0.1);
      const pointer = new THREE.Mesh(pointerGeo, accentMat);
      pointer.position.set(0, radius * 0.4, disp ? 0.22 : 0.3);
      dialGroup.add(knob, pointer);
      topLidGroup.add(dialGroup);
      potMeshes.set(pot.pin, { group: dialGroup });
      disposables.push(knobGeo, pointerGeo);
    });

    // Slide Switches
    hardware.switches.forEach((sw, idx) => {
      const sx = -W * 0.3 + idx * 1.4;
      const sy = -H * 0.35;
      const slotGeo = new THREE.BoxGeometry(0.9, 0.42, 0.14);
      const slot = new THREE.Mesh(slotGeo, bezelMat);
      slot.position.set(sx, sy, faceZ + 0.04);
      const knobGeo = new THREE.BoxGeometry(0.38, 0.34, 0.28);
      const knob = new THREE.Mesh(knobGeo, accentMat);
      knob.position.set(sx - 0.18, sy, faceZ + 0.16);
      topLidGroup.add(slot, knob);
      disposables.push(slotGeo, knobGeo);
      switchMeshes.set(sw.pin, { knob, baseX: sx });
      interactiveTargets.push({
        mesh: knob,
        label: `Toggle ${sw.label}`,
        kind: 'switch',
        sw,
        restZ: faceZ + 0.16,
      });
    });

    // LEDs — large collared beacon domes when headless, crisp status lenses when display exists
    const ledsCount = hardware.leds.length;
    hardware.leds.forEach((led, idx) => {
      let lx = W * 0.12 + idx * 0.85;
      let ly = -H * 0.36;
      const isHeadless = !disp;
      if (isHeadless) {
        if (isVertical) {
          lx = 0;
          ly = (ledsCount - 1) * 0.85 - idx * 1.7 + 0.4;
        } else {
          lx = (idx - (ledsCount - 1) / 2) * 1.9;
          ly = 0.45;
        }
      }
      const radius = isHeadless ? 0.48 : 0.18;
      const ringGeo = new THREE.TorusGeometry(radius + 0.06, isHeadless ? 0.09 : 0.05, 10, 24);
      const ring = new THREE.Mesh(ringGeo, bezelMat);
      ring.position.set(lx, ly, faceZ + 0.04);
      const lensGeo = new THREE.SphereGeometry(radius, 20, 14);
      const ledHex = led.color.startsWith('#') ? led.color : '#ef4444';
      const lensMat = new THREE.MeshStandardMaterial({
        color: ledHex,
        emissive: ledHex,
        emissiveIntensity: 0.15,
        roughness: 0.18,
      });
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(lx, ly, faceZ + (isHeadless ? 0.12 : 0.06));
      topLidGroup.add(ring, lens);
      ledMeshes.set(led.pin, { mat: lensMat, color: ledHex });
      disposables.push(ringGeo, lensGeo, lensMat);
    });

    if (hardware.buzzers.length > 0) {
      // grille center = the shared buzzer slot → the piezo inside sits
      // exactly under these holes
      const gx = faceplateSlots.buzzer!.x;
      const gy = faceplateSlots.buzzer!.y;
      speakerDotsMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: profile.accentColor,
        emissiveIntensity: 0,
        roughness: 0.6,
      });
      // Countersunk dimples: dark cone + thin ring, reads as molded
      // perforation depth rather than a flat sticker.
      const dotGeo = new THREE.CylinderGeometry(0.085, 0.05, 0.09, 12);
      const ringGeo = new THREE.TorusGeometry(0.085, 0.016, 8, 18);
      disposables.push(speakerDotsMat, dotGeo, ringGeo);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const px = gx + (c - 1.5) * 0.24;
          const py = gy + (r - 1) * 0.24;
          const dot = new THREE.Mesh(dotGeo, speakerDotsMat);
          dot.rotation.x = Math.PI / 2;
          dot.position.set(px, py, faceZ + 0.025);
          const ring = new THREE.Mesh(ringGeo, bezelMat);
          ring.position.set(px, py, faceZ + 0.055);
          topLidGroup.add(dot, ring);
        }
      }
    }

    // === 7. INTERACTIVE 3D RAYCASTING ===
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let activePressTarget: InteractiveTarget | null = null;
    const hitMeshes = interactiveTargets.map((t) => t.mesh);

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const target = interactiveTargets.find((t) => t.mesh === hits[0].object) ?? null;
        renderer.domElement.style.cursor = target ? 'pointer' : 'grab';
        setHoveredLabel(target ? target.label : null);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      updatePointer(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const target = interactiveTargets.find((t) => t.mesh === hits[0].object) ?? null;
        if (target) {
          controls.enabled = false;
          activePressTarget = target;
          if (target.kind === 'button' && target.button) {
            liveRef.current.onButtonPressChange(target.button, true);
          } else if (target.kind === 'switch' && target.sw) {
            liveRef.current.onSwitchToggle(target.sw.pin, target.sw.activeLow);
          } else if (target.kind === 'keypad' && target.keyChar) {
            liveRef.current.onKeypadPress(target.keyChar);
            target.mesh.position.z = target.restZ - 0.1;
            setTimeout(() => {
              target.mesh.position.z = target.restZ;
            }, 130);
          }
        }
      }
    };

    const onPointerUp = () => {
      if (activePressTarget?.kind === 'button' && activePressTarget.button) {
        liveRef.current.onButtonPressChange(activePressTarget.button, false);
      }
      activePressTarget = null;
      controls.enabled = true;
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let lastTime = performance.now();
    let lastScreenSig = '';
    let lastStateSig = '';
    let lastCineProgress = -1;
    let currentLidZ = 0;
    let disposed = false;
    let needsRender = true;
    let pendingFence = false;
    const gl2 = gl instanceof WebGL2RenderingContext ? gl : null;

    const requestRender = () => {
      needsRender = true;
    };

    cameraCtrlRef.current = {
      setPreset: (preset: CameraPreset) => {
        setCameraTarget(preset);
        requestRender();
      },
      startCinematic,
      stopCinematic,
    };

    controls.addEventListener('change', requestRender);

    const resizeObs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const rw = Math.max(200, Math.floor(entry.contentRect.width));
      const rh = Math.max(200, Math.floor(entry.contentRect.height));
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
      renderer.render(scene, camera);
      needsRender = false;
    });
    resizeObs.observe(container);

    if (screenCtx && screenCanvas && screenTex) {
      drawScreenToCanvas(
        screenCtx,
        screenCanvas.width,
        screenCanvas.height,
        liveRef.current.hardware,
        liveRef.current.runtime,
        liveRef.current.telemetry,
        liveRef.current.oledTint,
        liveRef.current.powered,
      );
      screenTex.needsUpdate = true;
    }
    renderer.render(scene, camera);

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const st = liveRef.current;

      // === Cinematic tour tick (drives camera, lid, glow, captions) ===
      if (director.isRunning) {
        const cine = director.update(dt);
        applyCinematicFrame(cine);
        if (Math.abs(cine.progress - lastCineProgress) > 0.004) {
          lastCineProgress = cine.progress;
          setCinematicProgress(cine.progress);
          onCinematicStateChangeRef.current?.({ active: true, progress: cine.progress });
        }
        if (!director.isRunning) {
          // Tour finished on its own → stop recorder (triggers download) & restore
          if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.requestData();
            mediaRecorder.stop();
          }
          mediaRecorder = null;
          cinematicActiveRef.current = false;
          setCinematicActive(false);
          setCinematicRecording(false);
          setCinematicStatus('Cinematic saved ✓');
          setTimeout(() => setCinematicStatus(null), 3500);
          onCinematicStateChangeRef.current?.({ active: false, progress: 1 });
          clearCinematicOverlay();
          cinematicOverlay.visible = false;
          shellMat.transparent = profile.isTranslucent;
          shellMat.opacity = profile.opacity;
          shellMat.depthWrite = !profile.isTranslucent;
          shellMat.needsUpdate = true;
          secondaryMat.transparent = profile.isTranslucent;
          secondaryMat.opacity = profile.isTranslucent ? 0.55 : 1;
          secondaryMat.depthWrite = !profile.isTranslucent;
          secondaryMat.needsUpdate = true;
          currentLidZ = 0;
          topLidGroup.position.set(0, 0, 0);
          topLidGroup.rotation.x = 0;
          controls.enabled = true;
          setCameraTarget('iso');
        }
        needsRender = true;
      }

      if (screenCtx && screenCanvas && screenTex) {
        const sig = `${st.powered}-${st.oledTint}-${st.telemetry.oledVersion}-${st.telemetry.lcdVersion}-${st.telemetry.tftVersion}-${st.telemetry.neopixelVersion}-${st.telemetry.tm1637Version}-${st.telemetry.max7219Version}`;
        if (sig !== lastScreenSig) {
          lastScreenSig = sig;
          drawScreenToCanvas(
            screenCtx,
            screenCanvas.width,
            screenCanvas.height,
            st.hardware,
            st.runtime,
            st.telemetry,
            st.oledTint,
            st.powered,
          );
          screenTex.needsUpdate = true;
          needsRender = true;
        }
      }

      const stateSig = `${st.powered}-${st.xrayMode}-${st.explodeRatio}-${st.telemetry.buzzerActive}-${JSON.stringify(st.pressedButtons)}-${JSON.stringify(st.potValues)}-${JSON.stringify(st.switchValues)}-${JSON.stringify(st.telemetry.pwm)}-${JSON.stringify(st.telemetry.servos)}`;
      if (stateSig !== lastStateSig) {
        lastStateSig = stateSig;
        needsRender = true;
      }

      // While the cinematic director is running it owns the lid, the shell
      // opacity and the camera — the explode/opacity dampers below would fight
      // it every frame (that was the blinking lid). Skip them entirely.
      if (!director.isRunning) {
        // Pure vertical lift (no tilt): keeps faceplate controls projected
        // exactly over the internal parts at any camera angle.
        const targetLidRatio = st.explodeRatio;
        const targetLidZ = targetLidRatio * 4.4;
        if (Math.abs(currentLidZ - targetLidZ) > 0.002) {
          currentLidZ = THREE.MathUtils.damp(currentLidZ, targetLidZ, 10, dt);
          topLidGroup.position.set(0, 0, currentLidZ);
          topLidGroup.rotation.x = 0;
          needsRender = true;
        } else if (currentLidZ !== targetLidZ) {
          currentLidZ = targetLidZ;
          topLidGroup.position.set(0, 0, currentLidZ);
          topLidGroup.rotation.x = 0;
          needsRender = true;
        }

        const targetOpacity =
          st.xrayMode
            ? 0.22
            : st.explodeRatio > 0.35
              ? 0.25
              : profile.isTranslucent
                ? profile.opacity
                : 1;
        const wantTransparent = targetOpacity < 0.99;
        if (shellMat.transparent !== wantTransparent) {
          shellMat.transparent = wantTransparent;
          shellMat.depthWrite = !wantTransparent;
          shellMat.needsUpdate = true;
          secondaryMat.transparent = wantTransparent || profile.isTranslucent;
          secondaryMat.opacity = wantTransparent ? Math.max(0.32, targetOpacity + 0.12) : 1;
          secondaryMat.depthWrite = !(wantTransparent || profile.isTranslucent);
          secondaryMat.needsUpdate = true;
          needsRender = true;
        }
        if (Math.abs(shellMat.opacity - targetOpacity) > 0.002) {
          shellMat.opacity = THREE.MathUtils.damp(shellMat.opacity, targetOpacity, 12, dt);
          needsRender = true;
        } else if (shellMat.opacity !== targetOpacity) {
          shellMat.opacity = targetOpacity;
          needsRender = true;
        }
      }

      pwrLedMat.emissiveIntensity = st.powered ? 1.5 : 0.05;

      buttonMeshes.forEach(({ mesh, restZ }, btnId) => {
        const targetZ = st.pressedButtons[btnId] ? restZ - 0.12 : restZ;
        if (Math.abs(mesh.position.z - targetZ) > 0.001) {
          mesh.position.z = THREE.MathUtils.damp(mesh.position.z, targetZ, 24, dt);
          needsRender = true;
        }
      });

      ledMeshes.forEach(({ mat }, pin) => {
        const pwm = st.powered ? st.telemetry.pwm[pin] ?? 0 : 0;
        mat.emissiveIntensity = 0.08 + (pwm / 255) * 2.4;
      });

      potMeshes.forEach(({ group }, pin) => {
        const val = st.potValues[pin] ?? Math.round(st.hardware.adcMax / 2);
        const angle = THREE.MathUtils.degToRad(135 - (val / st.hardware.adcMax) * 270);
        if (Math.abs(group.rotation.z - angle) > 0.002) {
          group.rotation.z = THREE.MathUtils.damp(group.rotation.z, angle, 16, dt);
          needsRender = true;
        }
      });

      switchMeshes.forEach(({ knob, baseX }, pin) => {
        const isOn = Boolean(st.switchValues[pin]);
        const targetX = baseX + (isOn ? 0.18 : -0.18);
        if (Math.abs(knob.position.x - targetX) > 0.002) {
          knob.position.x = THREE.MathUtils.damp(knob.position.x, targetX, 18, dt);
          needsRender = true;
        }
      });

      if (speakerDotsMat) {
        speakerDotsMat.emissiveIntensity =
          st.powered && st.telemetry.buzzerActive ? 1.15 : 0;
      }

      if (servoHornPivot) {
        const firstServoPin = st.hardware.servos[0]?.pin ?? '9';
        const deg = st.telemetry.servos[firstServoPin] ?? 90;
        const targetRot = THREE.MathUtils.degToRad(deg - 90);
        if (Math.abs(servoHornPivot.rotation.x - targetRot) > 0.002) {
          servoHornPivot.rotation.x = THREE.MathUtils.damp(
            servoHornPivot.rotation.x,
            targetRot,
            14,
            dt,
          );
          needsRender = true;
        }
      }

      if (controls.update()) {
        needsRender = true;
      }

      if (needsRender && !pendingFence) {
        renderer.render(scene, camera);
        needsRender = false;
        if (isSoftwareGl && gl2) {
          pendingFence = true;
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          const pollFence = () => {
            if (disposed || !sync) {
              pendingFence = false;
              return;
            }
            const status = gl2.clientWaitSync(sync, 0, 0);
            if (status === gl2.TIMEOUT_EXPIRED) {
              requestAnimationFrame(pollFence);
            } else {
              gl2.deleteSync(sync);
              pendingFence = false;
            }
          };
          requestAnimationFrame(pollFence);
        }
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      }
      mediaRecorder = null;
      clearCinematicOverlay();
      cinematicActiveRef.current = false;
      cameraCtrlRef.current = null;
      stopCinematicRef.current = null;
      controls.dispose();
      pmrem.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [hardware, layout, profile]);

  const handleCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    cameraCtrlRef.current?.setPreset(preset);
  };

  const handleStartCinematic = () => {
    cameraCtrlRef.current?.startCinematic(true);
  };

  const handleStopCinematic = () => {
    cameraCtrlRef.current?.stopCinematic();
  };

  return (
    <div ref={rootRef} className={`relative w-full flex flex-col ${isFullscreen ? 'h-full bg-[#0a0d14]' : ''}`}>
      <div
        className={`relative w-full ${isFullscreen ? 'h-full' : 'h-[360px] sm:h-[440px] lg:h-[520px]'} rounded-2xl overflow-hidden border border-slate-800 bg-[#0a0d14]`}
      >
        <div
          ref={mountRef}
          data-testid="enclosure-3d-canvas"
          className="w-full h-full touch-none"
        />

        {/* Top HUD Bar: Camera Presets + Exploded Lid Slider (zero overlap on 390px mobile) */}
        {!cinematicActive && (
        <div className="absolute top-2 inset-x-2 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 bg-[#0e121a] border border-slate-700/80 rounded-lg p-1">
            {(['iso', 'front', 'ports', 'top'] as CameraPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                data-testid={`cam-${p}`}
                onClick={() => handleCameraPreset(p)}
                className={`min-h-[32px] sm:min-h-[34px] px-2 sm:px-2.5 py-1 rounded text-[10px] sm:text-[11px] font-mono uppercase transition-colors cursor-pointer ${
                  cameraPreset === p
                    ? 'bg-orange-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {p === 'ports' ? 'Ports' : p}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 sm:gap-2 bg-[#0e121a] border border-slate-700/80 rounded-lg px-2 sm:px-2.5 py-1 min-h-[36px]">
              <label
                htmlFor="lid-explode-range"
                className="text-[10px] sm:text-[11px] font-mono text-slate-300 whitespace-nowrap"
              >
                Lid
              </label>
              <input
                id="lid-explode-range"
                data-testid="lid-explode-slider"
                type="range"
                min={0}
                max={100}
                value={Math.round(explodeRatio * 100)}
                onChange={(e) => setExplodeRatio(Number(e.target.value) / 100)}
                className="w-14 sm:w-20 accent-orange-500 cursor-pointer"
              />
              <span className="text-[10px] sm:text-[11px] font-mono text-orange-300 w-7 sm:w-8 text-right">
                {Math.round(explodeRatio * 100)}%
              </span>
            </div>

            {/* Cinematic trigger — outside the canvas so it never occludes the 3D scene */}
            <button
              type="button"
              data-testid="cinematic-button"
              onClick={handleStartCinematic}
              title="Record a cinematic tour video of this build (auto-downloads .webm)"
              className="pointer-events-auto min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-[#0e121a] border border-orange-500/60 text-orange-300 hover:bg-orange-500/15 hover:text-orange-200 inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Cinematic</span>
              <span className="sm:hidden">Rec</span>
            </button>

            <button
              type="button"
              data-testid="fullscreen-button"
              onClick={toggleFullscreen}
              title="Fullscreen 3D view"
              className="pointer-events-auto min-h-[36px] w-9 sm:w-10 rounded-lg bg-[#0e121a] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        )}

        {/* Cinematic overlay UI: progress bar + stop button + recording badge */}
        {cinematicActive && (
          <>
            <div className="absolute top-0 inset-x-0 h-1 bg-slate-800/80">
              <div
                className="h-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-400 transition-[width] duration-100"
                style={{ width: `${Math.round(cinematicProgress * 100)}%` }}
              />
            </div>
            <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
              {cinematicRecording && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-600/90 text-white text-[11px] font-mono font-bold">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  REC
                </span>
              )}
              <button
                type="button"
                data-testid="cinematic-stop"
                onClick={handleStopCinematic}
                className="min-h-[34px] px-3 rounded-md bg-[#0e121a]/95 border border-slate-600 text-slate-200 hover:text-white hover:border-slate-400 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Stop
              </button>
            </div>
          </>
        )}

        {/* Cinematic status toast */}
        {cinematicStatus && !cinematicActive && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-[#0e121a]/95 border border-slate-700 text-[11px] font-mono text-emerald-300 pointer-events-none">
            {cinematicStatus}
          </div>
        )}

        {/* Bottom-Left Hover Target / Interaction Hint */}
        <div className="hidden sm:block absolute bottom-2.5 left-2.5 bg-[#0e121a] border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] font-mono text-slate-300 pointer-events-none">
          {hoveredLabel
            ? `Click: ${hoveredLabel}`
            : 'Drag to orbit · Scroll to zoom · Slide Lid to inspect PCB'}
        </div>

        {/* Bottom-Right Profile Badge */}
        <div className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 bg-[#0e121a] border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] sm:text-[11px] font-mono text-slate-300 pointer-events-none max-w-[85%] truncate">
          {profile.name} · {layout.ports.length} ports
        </div>
      </div>
    </div>
  );
};
