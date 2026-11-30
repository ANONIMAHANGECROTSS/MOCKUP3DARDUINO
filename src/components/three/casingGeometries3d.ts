import * as THREE from 'three';
import type { CasingGeometryKind, CasingProfile } from '../../types/hardware';

export function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.max(0.05, Math.min(r, hw * 0.85, hh * 0.85));
  shape.moveTo(-hw + rad, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + rad);
  shape.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return shape;
}

function createPolygonShape(
  w: number,
  h: number,
  sides: 6 | 8,
  insetScale = 1,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = (w / 2) * insetScale;
  const hh = (h / 2) * insetScale;
  if (sides === 6) {
    const ch = Math.min(hw * 0.28, hh * 0.42);
    shape.moveTo(-hw + ch, -hh);
    shape.lineTo(hw - ch, -hh);
    shape.lineTo(hw, 0);
    shape.lineTo(hw - ch, hh);
    shape.lineTo(-hw + ch, hh);
    shape.lineTo(-hw, 0);
    shape.closePath();
    return shape;
  }
  const c = Math.min(hw, hh) * 0.36;
  shape.moveTo(-hw + c, -hh);
  shape.lineTo(hw - c, -hh);
  shape.lineTo(hw, -hh + c);
  shape.lineTo(hw, hh - c);
  shape.lineTo(hw - c, hh);
  shape.lineTo(-hw + c, hh);
  shape.lineTo(-hw, hh - c);
  shape.lineTo(-hw, -hh + c);
  shape.closePath();
  return shape;
}

function createCircleShape(radius: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, 0, Math.max(0.2, radius), 0, Math.PI * 2, false);
  return s;
}

function createErgoGamepadShape(w: number, h: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.58, hh);
  shape.lineTo(hw * 0.58, hh);
  shape.bezierCurveTo(hw * 0.96, hh, hw * 1.06, hh * 0.35, hw * 0.98, -hh * 0.35);
  shape.bezierCurveTo(hw * 0.92, -hh * 1.05, hw * 0.52, -hh * 1.06, hw * 0.32, -hh * 0.72);
  shape.bezierCurveTo(hw * 0.14, -hh * 0.56, -hw * 0.14, -hh * 0.56, -hw * 0.32, -hh * 0.72);
  shape.bezierCurveTo(-hw * 0.52, -hh * 1.06, -hw * 0.92, -hh * 1.05, -hw * 0.98, -hh * 0.35);
  shape.bezierCurveTo(-hw * 1.06, hh * 0.35, -hw * 0.96, hh, -hw * 0.58, hh);
  shape.closePath();
  return shape;
}

function createFlipperDeckShape(w: number, h: number, r: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const rad = Math.max(0.08, Math.min(r, hw * 0.25, hh * 0.25));
  const notch = Math.min(hw * 0.14, 0.7);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + notch, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + notch * 1.35);
  shape.lineTo(-hw + notch, -hh);
  shape.closePath();
  return shape;
}

function createPendantGripShape(w: number, h: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const waist = hw * 0.72;
  const shape = new THREE.Shape();
  shape.moveTo(-waist, -hh + 0.35);
  shape.quadraticCurveTo(-waist, -hh, 0, -hh);
  shape.quadraticCurveTo(waist, -hh, waist, -hh + 0.35);
  shape.lineTo(waist, -hh * 0.12);
  shape.quadraticCurveTo(hw, 0.08, hw, hh * 0.32);
  shape.lineTo(hw, hh - 0.5);
  shape.quadraticCurveTo(hw, hh, hw - 0.5, hh);
  shape.lineTo(-hw + 0.5, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - 0.5);
  shape.lineTo(-hw, hh * 0.32);
  shape.quadraticCurveTo(-hw, 0.08, -waist, -hh * 0.12);
  shape.closePath();
  return shape;
}

function createKeyfobDropShape(w: number, h: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const shape = new THREE.Shape();
  shape.moveTo(0, hh);
  shape.bezierCurveTo(hw * 0.92, hh * 0.96, hw, hh * 0.25, hw * 0.88, -hh * 0.45);
  shape.bezierCurveTo(hw * 0.72, -hh * 0.98, hw * 0.25, -hh, 0, -hh);
  shape.bezierCurveTo(-hw * 0.25, -hh, -hw * 0.72, -hh * 0.98, -hw * 0.88, -hh * 0.45);
  shape.bezierCurveTo(-hw, hh * 0.25, -hw * 0.92, hh * 0.96, 0, hh);
  shape.closePath();
  return shape;
}

function createTDeckSplitShape(w: number, h: number, r: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const lowerW = hw * 0.86;
  const rad = Math.max(0.1, Math.min(r, 0.65));
  const shape = new THREE.Shape();
  shape.moveTo(-lowerW + rad, -hh);
  shape.lineTo(lowerW - rad, -hh);
  shape.quadraticCurveTo(lowerW, -hh, lowerW, -hh + rad);
  shape.lineTo(lowerW, -0.05);
  shape.lineTo(hw, 0.22);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, 0.22);
  shape.lineTo(-lowerW, -0.05);
  shape.lineTo(-lowerW, -hh + rad);
  shape.quadraticCurveTo(-lowerW, -hh, -lowerW + rad, -hh);
  shape.closePath();
  return shape;
}

function createWalkieTowerShape(w: number, h: number, inset = 0): THREE.Shape {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const topW = hw * 0.84;
  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.86, -hh);
  shape.lineTo(hw * 0.86, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + 0.5);
  shape.lineTo(hw * 0.94, hh * 0.35);
  shape.lineTo(topW, hh - 0.35);
  shape.quadraticCurveTo(topW, hh, topW - 0.45, hh);
  shape.lineTo(-topW + 0.45, hh);
  shape.quadraticCurveTo(-topW, hh, -topW, hh - 0.35);
  shape.lineTo(-hw * 0.94, hh * 0.35);
  shape.lineTo(-hw, -hh + 0.5);
  shape.quadraticCurveTo(-hw, -hh, -hw * 0.86, -hh);
  shape.closePath();
  return shape;
}

export function getShapeForGeometryKind(
  kind: CasingGeometryKind,
  w: number,
  h: number,
  r: number,
  inset = 0,
): THREE.Shape {
  const iw = Math.max(0.8, w - inset * 2);
  const ih = Math.max(0.8, h - inset * 2);
  const ir = Math.max(0.08, r - inset * 0.6);

  switch (kind) {
    case 'circular-gauge':
      return createCircleShape(Math.min(iw, ih) / 2);
    case 'capsule-pill':
      return createRoundedRectShape(iw, ih, Math.min(iw, ih) * 0.48);
    case 'hex-pod':
      return createPolygonShape(iw, ih, 6, 1);
    case 'octa-armor':
    case 'crystal-prism':
      return createPolygonShape(iw, ih, 8, 1);
    case 'ergo-gamepad':
      return createErgoGamepadShape(w, h, inset);
    case 'flipper-deck':
      return createFlipperDeckShape(w, h, ir, inset);
    case 'pendant-grip':
      return createPendantGripShape(w, h, inset);
    case 'keyfob-drop':
      return createKeyfobDropShape(w, h, inset);
    case 't-deck-split':
      return createTDeckSplitShape(w, h, ir, inset);
    case 'walkie-tower':
      return createWalkieTowerShape(w, h, inset);
    default:
      return createRoundedRectShape(iw, ih, ir);
  }
}

export interface BuildCasingShellParams {
  profile: CasingProfile;
  W: number;
  H: number;
  D: number;
  R: number;
  bottomGroup: THREE.Group;
  topLidGroup: THREE.Group;
  shellMat: THREE.MeshPhysicalMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  bezelMat: THREE.MeshStandardMaterial;
  metalMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
  isSoftwareGl: boolean;
}

export function buildCasingShellGeometry({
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
}: BuildCasingShellParams): { faceZ: number; wall: number } {
  const kind = profile.geometryKind;
  const wall = 0.24;
  const baseDepth = D * 0.56;
  const lidThickness = D * 0.36;

  // Base plate + hollow walls
  const outerShape = getShapeForGeometryKind(kind, W, H, R, 0);
  const basePlateGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: kind === 'crystal-prism' ? 0.16 : 0.08,
    bevelSize: kind === 'crystal-prism' ? 0.18 : 0.08,
    bevelSegments: 2,
  });
  const basePlate = new THREE.Mesh(basePlateGeo, secondaryMat);
  basePlate.position.z = -D * 0.5;
  if (!isSoftwareGl) basePlate.castShadow = true;
  bottomGroup.add(basePlate);
  disposables.push(basePlateGeo);

  const rimShape = getShapeForGeometryKind(kind, W, H, R, 0);
  const innerHole = getShapeForGeometryKind(kind, W, H, R, wall);
  rimShape.holes.push(innerHole);
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: baseDepth,
    bevelEnabled: false,
  });
  const rimMesh = new THREE.Mesh(rimGeo, secondaryMat);
  rimMesh.position.z = -D * 0.5 + 0.22;
  bottomGroup.add(rimMesh);
  disposables.push(rimGeo);

  // Removable / Explodable Top Lid
  const lidShape = getShapeForGeometryKind(kind, W, H, R, 0);
  const lidBevel = kind === 'crystal-prism' ? 0.2 : kind === 'wall-hub' ? 0.06 : 0.12;
  const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
    depth: lidThickness,
    bevelEnabled: true,
    bevelThickness: lidBevel,
    bevelSize: lidBevel * 0.85,
    bevelSegments: 3,
  });
  const lidMesh = new THREE.Mesh(lidGeo, shellMat);
  lidMesh.position.z = D * 0.5 - lidThickness;
  if (!isSoftwareGl) lidMesh.castShadow = true;
  topLidGroup.add(lidMesh);
  disposables.push(lidGeo);

  const faceZ = D * 0.5 + lidBevel;

  // === DISTINCT ARCHITECTURAL SILHOUETTE FEATURES PER GEOMETRY KIND ===
  if (kind === 'circular-gauge') {
    const outerRadius = Math.min(W, H) / 2;
    const knurlRingGeo = new THREE.TorusGeometry(outerRadius + 0.06, 0.16, 12, 42);
    const knurlRing = new THREE.Mesh(knurlRingGeo, metalMat);
    knurlRing.position.set(0, 0, faceZ - 0.08);
    topLidGroup.add(knurlRing);
    disposables.push(knurlRingGeo);
  } else if (kind === 'sloped-bench') {
    // Wedge riser base underneath bottom back so it genuinely reads like a tilted instrument bench
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-H * 0.48, 0);
    wedgeShape.lineTo(H * 0.48, 0);
    wedgeShape.lineTo(H * 0.48, D * 0.48);
    wedgeShape.lineTo(-H * 0.48, 0.08);
    wedgeShape.closePath();
    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: W * 0.92, bevelEnabled: false });
    const wedgeMesh = new THREE.Mesh(wedgeGeo, secondaryMat);
    wedgeMesh.rotation.y = Math.PI / 2;
    wedgeMesh.rotation.z = Math.PI / 2;
    wedgeMesh.position.set(-W * 0.46, 0, -D * 0.5);
    bottomGroup.add(wedgeMesh);
    disposables.push(wedgeGeo);
  } else if (kind === 'arcade-cab') {
    // Side cabinet cheek wings + overhanging marquee header hood!
    const wingShape = new THREE.Shape();
    wingShape.moveTo(-H * 0.52, -D * 0.55);
    wingShape.lineTo(H * 0.52, -D * 0.55);
    wingShape.lineTo(H * 0.52, D * 0.85);
    wingShape.lineTo(H * 0.25, D * 0.85);
    wingShape.lineTo(H * 0.14, D * 0.56);
    wingShape.lineTo(-H * 0.34, D * 0.56);
    wingShape.lineTo(-H * 0.52, D * 0.22);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.22, bevelEnabled: false });
    const leftWing = new THREE.Mesh(wingGeo, accentMat);
    leftWing.rotation.y = Math.PI / 2;
    leftWing.rotation.x = Math.PI / 2;
    leftWing.position.set(-W / 2 - 0.18, 0, 0);
    const rightWing = new THREE.Mesh(wingGeo, accentMat);
    rightWing.rotation.y = Math.PI / 2;
    rightWing.rotation.x = Math.PI / 2;
    rightWing.position.set(W / 2 - 0.04, 0, 0);
    // Marquee light box header on top
    const marqueeGeo = new THREE.BoxGeometry(W + 0.12, 1.05, D * 0.52);
    const marquee = new THREE.Mesh(marqueeGeo, bezelMat);
    marquee.position.set(0, H / 2 - 0.25, D * 0.52);
    bottomGroup.add(leftWing, rightWing);
    topLidGroup.add(marquee);
    disposables.push(wingGeo, marqueeGeo);
  } else if (kind === 'dual-tier-lab') {
    // Lower stepped plinth collar + glowing accent trim ring
    const tierGeo = new THREE.BoxGeometry(W + 0.55, H + 0.55, D * 0.28);
    const tierMesh = new THREE.Mesh(tierGeo, bezelMat);
    tierMesh.position.set(0, 0, -D * 0.38);
    const trimGeo = new THREE.BoxGeometry(W + 0.16, H + 0.16, 0.12);
    const trimMesh = new THREE.Mesh(trimGeo, accentMat);
    trimMesh.position.set(0, 0, -D * 0.02);
    bottomGroup.add(tierMesh, trimMesh);
    disposables.push(tierGeo, trimGeo);
  } else if (kind === 'split-clamshell') {
    // Mid-seam accent gasket + dual side locking clasps
    const gasketGeo = new THREE.BoxGeometry(W + 0.12, H + 0.12, 0.12);
    const gasketMesh = new THREE.Mesh(gasketGeo, accentMat);
    gasketMesh.position.set(0, 0, D * 0.12);
    const claspGeo = new THREE.BoxGeometry(0.24, 1.2, 0.52);
    const claspL = new THREE.Mesh(claspGeo, metalMat);
    claspL.position.set(-W / 2 - 0.12, 0, D * 0.12);
    const claspR = new THREE.Mesh(claspGeo, metalMat);
    claspR.position.set(W / 2 + 0.12, 0, D * 0.12);
    bottomGroup.add(gasketMesh, claspL, claspR);
    disposables.push(gasketGeo, claspGeo);
  } else if (kind === 'din-rail-box') {
    // Rear DIN snap rail bracket + stepped terminal shoulders
    const dinRailGeo = new THREE.BoxGeometry(W * 0.88, 1.6, 0.32);
    const dinRail = new THREE.Mesh(dinRailGeo, metalMat);
    dinRail.position.set(0, 0, -D * 0.58);
    const stepGeo = new THREE.BoxGeometry(W * 0.94, H * 0.24, 0.42);
    const stepTop = new THREE.Mesh(stepGeo, bezelMat);
    stepTop.position.set(0, H * 0.44, D * 0.24);
    const stepBot = new THREE.Mesh(stepGeo, bezelMat);
    stepBot.position.set(0, -H * 0.44, D * 0.24);
    bottomGroup.add(dinRail, stepTop, stepBot);
    disposables.push(dinRailGeo, stepGeo);
  } else if (kind === 'eurorack-3u') {
    // Brushed top/bottom rail bars + slotted rack mounting holes
    const railGeo = new THREE.BoxGeometry(W + 1.2, 0.32, 0.18);
    const railTop = new THREE.Mesh(railGeo, metalMat);
    railTop.position.set(0, H / 2 - 0.12, faceZ + 0.04);
    const railBot = new THREE.Mesh(railGeo, metalMat);
    railBot.position.set(0, -H / 2 + 0.12, faceZ + 0.04);
    topLidGroup.add(railTop, railBot);
    disposables.push(railGeo);
  } else if (kind === 'wall-hub') {
    // Ultra-crisp architectural shadow-gap outer frame
    const frameGeo = new THREE.BoxGeometry(W + 0.52, H + 0.52, 0.14);
    const frameMesh = new THREE.Mesh(frameGeo, bezelMat);
    frameMesh.position.set(0, 0, -D * 0.46);
    bottomGroup.add(frameMesh);
    disposables.push(frameGeo);
  }

  // === MOLDED FEATURE MODIFIERS ===
  if (profile.hasVisor) {
    const visorGeo = new THREE.BoxGeometry(W * 0.88, 0.22, 0.88);
    const visor = new THREE.Mesh(visorGeo, bezelMat);
    visor.position.set(0, H / 2 - 0.12, faceZ + 0.36);
    topLidGroup.add(visor);
    disposables.push(visorGeo);
  }

  if (profile.hasBumpers) {
    const bumpGeo = new THREE.BoxGeometry(0.92, 0.92, D * 0.96);
    disposables.push(bumpGeo);
    const bx = W / 2 - 0.22;
    const by = H / 2 - 0.22;
    [
      [-bx, by],
      [bx, by],
      [-bx, -by],
      [bx, -by],
    ].forEach(([x, y]) => {
      const b = new THREE.Mesh(bumpGeo, accentMat);
      b.position.set(x, y, 0);
      bottomGroup.add(b);
    });
  }

  if (profile.hasSideVents) {
    const ventGeo = new THREE.BoxGeometry(0.14, 0.2, baseDepth * 0.68);
    disposables.push(ventGeo);
    for (let i = -3; i <= 3; i++) {
      const vL = new THREE.Mesh(ventGeo, bezelMat);
      vL.position.set(-W / 2 - 0.02, i * 0.42, -D * 0.12);
      const vR = new THREE.Mesh(ventGeo, bezelMat);
      vR.position.set(W / 2 + 0.02, i * 0.42, -D * 0.12);
      bottomGroup.add(vL, vR);
    }
  }

  if (profile.hasStandLegs) {
    const legGeo = new THREE.BoxGeometry(0.38, 0.85, 0.42);
    disposables.push(legGeo);
    [-W * 0.36, W * 0.36].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, bezelMat);
      leg.position.set(lx, -H * 0.32, -D * 0.56);
      bottomGroup.add(leg);
    });
  }

  if (profile.hasHandle) {
    const bailGeo = new THREE.TorusGeometry(W * 0.32, 0.13, 10, 24, Math.PI);
    const bail = new THREE.Mesh(bailGeo, metalMat);
    bail.position.set(0, H / 2 + 0.05, 0);
    bottomGroup.add(bail);
    disposables.push(bailGeo);
  }

  if (profile.hasBeltClip) {
    const clipGeo = new THREE.BoxGeometry(1.4, H * 0.56, 0.22);
    const clip = new THREE.Mesh(clipGeo, bezelMat);
    clip.position.set(0, 0, -D * 0.62);
    bottomGroup.add(clip);
    disposables.push(clipGeo);
  }

  if (profile.hasRibs) {
    const ribGeo = new THREE.BoxGeometry(0.1, 0.26, baseDepth * 0.72);
    disposables.push(ribGeo);
    for (let i = -3; i <= 3; i++) {
      const ribL = new THREE.Mesh(ribGeo, accentMat);
      ribL.position.set(-W / 2 - 0.03, i * 0.45, -D * 0.14);
      const ribR = new THREE.Mesh(ribGeo, accentMat);
      ribR.position.set(W / 2 + 0.03, i * 0.45, -D * 0.14);
      bottomGroup.add(ribL, ribR);
    }
  }

  if (profile.hasLanyard) {
    const loopGeo = new THREE.TorusGeometry(0.32, 0.08, 10, 20);
    const loopMesh = new THREE.Mesh(loopGeo, metalMat);
    loopMesh.position.set(-W / 2 - 0.14, H / 2 - 0.65, -0.05);
    bottomGroup.add(loopMesh);
    disposables.push(loopGeo);
  }

  if (profile.hasAntenna) {
    // Telescopic antenna: knurled base joint, two metal segments with
    // coupling rings, a dark rubber grip collar and a steel tip ball.
    const antX = W / 2 - 1.1;
    const antBaseGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.5, 16);
    const gripGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.35, 16);
    const seg1Geo = new THREE.CylinderGeometry(0.13, 0.16, 1.15, 14);
    const ringGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.09, 14);
    const seg2Geo = new THREE.CylinderGeometry(0.09, 0.12, 1.05, 12);
    const seg3Geo = new THREE.CylinderGeometry(0.05, 0.08, 0.85, 10);
    const tipGeo = new THREE.SphereGeometry(0.12, 12, 12);
    const antBase = new THREE.Mesh(antBaseGeo, metalMat);
    antBase.position.set(antX, H / 2 + 0.22, -0.05);
    const grip = new THREE.Mesh(gripGeo, bezelMat);
    grip.position.set(antX, H / 2 + 0.55, -0.05);
    const seg1 = new THREE.Mesh(seg1Geo, metalMat);
    seg1.position.set(antX, H / 2 + 1.22, -0.05);
    const ring1 = new THREE.Mesh(ringGeo, bezelMat);
    ring1.position.set(antX, H / 2 + 1.78, -0.05);
    const seg2 = new THREE.Mesh(seg2Geo, metalMat);
    seg2.position.set(antX, H / 2 + 2.3, -0.05);
    const ring2 = new THREE.Mesh(ringGeo, bezelMat);
    ring2.position.set(antX, H / 2 + 2.8, -0.05);
    const seg3 = new THREE.Mesh(seg3Geo, metalMat);
    seg3.position.set(antX, H / 2 + 3.2, -0.05);
    const tip = new THREE.Mesh(tipGeo, accentMat);
    tip.position.set(antX, H / 2 + 3.65, -0.05);
    bottomGroup.add(antBase, grip, seg1, ring1, seg2, ring2, seg3, tip);
    disposables.push(antBaseGeo, gripGeo, seg1Geo, ringGeo, seg2Geo, seg3Geo, tipGeo);
  }

  if (profile.hasRackEars) {
    const earGeo = new THREE.BoxGeometry(0.85, H, 0.22);
    const earL = new THREE.Mesh(earGeo, metalMat);
    earL.position.set(-W / 2 - 0.42, 0, D * 0.12);
    const earR = new THREE.Mesh(earGeo, metalMat);
    earR.position.set(W / 2 + 0.42, 0, D * 0.12);
    bottomGroup.add(earL, earR);
    disposables.push(earGeo);
  }

  if (profile.hasCrank) {
    const crankArmGeo = new THREE.BoxGeometry(0.22, 1.8, 0.18);
    const crankKnobGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.55, 14);
    const arm = new THREE.Mesh(crankArmGeo, metalMat);
    arm.position.set(W / 2 + 0.16, -0.4, 0);
    const knob = new THREE.Mesh(crankKnobGeo, accentMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(W / 2 + 0.44, -1.1, 0);
    bottomGroup.add(arm, knob);
    disposables.push(crankArmGeo, crankKnobGeo);
  }

  if (profile.hasWoodTrim) {
    const woodGeo = new THREE.BoxGeometry(W * 0.9, H * 0.16, 0.08);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 });
    const woodMesh = new THREE.Mesh(woodGeo, woodMat);
    woodMesh.position.set(0, -H * 0.39, faceZ + 0.02);
    topLidGroup.add(woodMesh);
    disposables.push(woodGeo, woodMat);
  }

  return { faceZ, wall };
}
