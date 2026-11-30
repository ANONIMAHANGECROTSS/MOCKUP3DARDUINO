import type {
  CasingGeometryKind,
  CasingProfile,
  CasingStyle,
  CustomCasingOverrides,
} from '../types/hardware';

export const VALID_GEOMETRY_KINDS: CasingGeometryKind[] = [
  'flipper-deck',
  'ergo-gamepad',
  'hex-pod',
  'octa-armor',
  'circular-gauge',
  'capsule-pill',
  'walkie-tower',
  'sloped-bench',
  'dual-tier-lab',
  'arcade-cab',
  'eurorack-3u',
  'din-rail-box',
  'split-clamshell',
  't-deck-split',
  'wall-hub',
  'crystal-prism',
  'keyfob-drop',
  'pendant-grip',
];

export const VALID_LAYOUT_MODES = [
  'horizontal',
  'vertical',
  'wedge',
  'compact',
  'rack',
  'cube',
] as const;

export interface CustomCasingTemplate {
  id: string;
  label: string;
  description: string;
  code: string;
}

export const CUSTOM_CASING_TEMPLATES: CustomCasingTemplate[] = [
  {
    id: 'hex-cyber-lab',
    label: 'Hex Tactical Pod',
    description: '6-sided matte obsidian hull with cyan chamfered visor & stub antenna',
    code: JSON.stringify(
      {
        name: 'Custom Hex Cyber Pod',
        geometryKind: 'hex-pod',
        layoutMode: 'horizontal',
        dimensionsMm: { width: 132, height: 74, depth: 32, cornerRadius: 8 },
        tiltDeg: 4,
        colors: {
          base: '#1c212b',
          secondary: '#11151d',
          accent: '#06b6d4',
          bezel: '#070a10',
          button: '#e2e8f0',
          screw: '#38bdf8',
        },
        material: {
          roughness: 0.36,
          metalness: 0.32,
          clearcoat: 0.25,
          translucent: false,
          opacity: 1,
        },
        features: {
          ribs: true,
          antenna: true,
          lanyard: false,
          visor: true,
          bumpers: true,
          sideVents: true,
          handle: false,
          rackEars: false,
          crank: false,
          beltClip: false,
          standLegs: false,
          woodTrim: false,
        },
        engravedTitle: 'CUSTOM HEX-01',
      },
      null,
      2,
    ),
  },
  {
    id: 'clear-arcade',
    label: 'Crystal Arcade Bartop',
    description: 'Translucent amethyst bartop arcade silhouette showing internal PCB & wires',
    code: JSON.stringify(
      {
        name: 'Custom Crystal Arcade',
        geometryKind: 'arcade-cab',
        layoutMode: 'vertical',
        dimensionsMm: { width: 124, height: 108, depth: 40, cornerRadius: 6 },
        tiltDeg: 6,
        colors: {
          base: '#7c3aed',
          secondary: '#5b21b6',
          accent: '#facc15',
          bezel: '#0f172a',
          button: '#f43f5e',
          screw: '#e9d5ff',
        },
        material: {
          roughness: 0.14,
          metalness: 0.06,
          clearcoat: 0.92,
          translucent: true,
          opacity: 0.45,
        },
        features: {
          visor: true,
          ribs: false,
          antenna: false,
          lanyard: false,
          bumpers: false,
          sideVents: true,
        },
        engravedTitle: 'ARCADE X-CUSTOM',
      },
      null,
      2,
    ),
  },
  {
    id: 'sloped-oscilloscope',
    label: 'Sloped Bench Instrument',
    description: '14° tilted anodized silver lab box with carry bail & front feet',
    code: JSON.stringify(
      {
        name: 'Custom Bench Instrument',
        geometryKind: 'sloped-bench',
        layoutMode: 'wedge',
        dimensionsMm: { width: 148, height: 92, depth: 42, cornerRadius: 5 },
        tiltDeg: 14,
        colors: {
          base: '#d8dee6',
          secondary: '#94a3b8',
          accent: '#f97316',
          bezel: '#111827',
          button: '#1e293b',
          screw: '#475569',
        },
        material: {
          roughness: 0.28,
          metalness: 0.65,
          clearcoat: 0.25,
          translucent: false,
          opacity: 1,
        },
        features: {
          handle: true,
          standLegs: true,
          visor: true,
          sideVents: true,
        },
        engravedTitle: 'BENCH-PRO v2',
      },
      null,
      2,
    ),
  },
  {
    id: 'circular-dial',
    label: 'Rotary Circular Hub',
    description: 'Circular smart-gauge dial shell with brushed titanium rim',
    code: JSON.stringify(
      {
        name: 'Custom Circular Gauge',
        geometryKind: 'circular-gauge',
        layoutMode: 'compact',
        dimensionsMm: { width: 120, height: 120, depth: 30, cornerRadius: 24 },
        tiltDeg: 0,
        colors: {
          base: '#1e293b',
          secondary: '#0f172a',
          accent: '#22c55e',
          bezel: '#020617',
          button: '#e2e8f0',
          screw: '#94a3b8',
        },
        material: {
          roughness: 0.3,
          metalness: 0.55,
          clearcoat: 0.35,
          translucent: false,
          opacity: 1,
        },
        features: {
          lanyard: true,
          sideVents: false,
        },
        engravedTitle: 'DIAL-POD 360',
      },
      null,
      2,
    ),
  },
  {
    id: 'flipper-zero-diy',
    label: 'Flipper Zero DIY',
    description: 'Dolphin-grade matte white flipper deck with d-pad + rubber keypad look',
    code: JSON.stringify(
      {
        name: 'Custom Flipper Zero DIY',
        geometryKind: 'flipper-deck',
        layoutMode: 'vertical',
        dimensionsMm: { width: 100, height: 168, depth: 26, cornerRadius: 12 },
        tiltDeg: 2,
        colors: {
          base: '#f4f4f2',
          secondary: '#d9d9d4',
          accent: '#ff5a1f',
          bezel: '#16181d',
          button: '#26282e',
          screw: '#8b8f98',
        },
        material: {
          roughness: 0.42,
          metalness: 0.12,
          clearcoat: 0.28,
          translucent: false,
          opacity: 1,
        },
        features: {
          ribs: true,
          antenna: true,
          lanyard: true,
          bumpers: false,
          sideVents: false,
        },
        engravedTitle: 'FLIPPER DIY-0',
      },
      null,
      2,
    ),
  },
  {
    id: 'shark-byte-tactical',
    label: 'Shark Byte Tactical',
    description: 'Predator-charcoal split clamshell with fin ribs & orange strike accents',
    code: JSON.stringify(
      {
        name: 'Custom Shark Byte',
        geometryKind: 'split-clamshell',
        layoutMode: 'horizontal',
        dimensionsMm: { width: 156, height: 84, depth: 34, cornerRadius: 9 },
        tiltDeg: 3,
        colors: {
          base: '#23272e',
          secondary: '#171a20',
          accent: '#ff8c1a',
          bezel: '#0b0d11',
          button: '#e8eaed',
          screw: '#5b6470',
        },
        material: {
          roughness: 0.34,
          metalness: 0.38,
          clearcoat: 0.4,
          translucent: false,
          opacity: 1,
        },
        features: {
          ribs: true,
          antenna: true,
          lanyard: false,
          bumpers: true,
          sideVents: true,
        },
        engravedTitle: 'SHARK-BYTE v1',
      },
      null,
      2,
    ),
  },
  {
    id: 'cyberdeck-terminal',
    label: 'Cyberdeck Terminal',
    description: 'Split-deck cyberdeck with rack ears, belt clip and side I/O vents',
    code: JSON.stringify(
      {
        name: 'Custom Cyberdeck Terminal',
        geometryKind: 't-deck-split',
        layoutMode: 'horizontal',
        dimensionsMm: { width: 172, height: 96, depth: 38, cornerRadius: 7 },
        tiltDeg: 6,
        colors: {
          base: '#2b2f36',
          secondary: '#1b1f25',
          accent: '#38e4ff',
          bezel: '#0a0d12',
          button: '#d7dbe2',
          screw: '#64748b',
        },
        material: {
          roughness: 0.38,
          metalness: 0.3,
          clearcoat: 0.22,
          translucent: false,
          opacity: 1,
        },
        features: {
          rackEars: true,
          beltClip: true,
          sideVents: true,
          antenna: true,
        },
        engravedTitle: 'CYBERDECK-TERM',
      },
      null,
      2,
    ),
  },
];

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export interface CustomCasingParseResult {
  ok: boolean;
  profile: CasingProfile | null;
  errors: string[];
  warnings: string[];
}

export function parseCustomCasingCode(rawJson: string): CustomCasingParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let doc: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, profile: null, errors: ['Root value must be a JSON object { ... }.'], warnings };
    }
    doc = parsed as Record<string, unknown>;
  } catch (err) {
    return {
      ok: false,
      profile: null,
      errors: [`JSON syntax error: ${err instanceof Error ? err.message : String(err)}`],
      warnings,
    };
  }

  const name =
    typeof doc.name === 'string' && doc.name.trim().length > 0
      ? doc.name.trim().slice(0, 40)
      : 'Custom Code Shell';

  const rawGeo = String(doc.geometryKind ?? 'hex-pod').trim() as CasingGeometryKind;
  if (!VALID_GEOMETRY_KINDS.includes(rawGeo)) {
    errors.push(
      `Invalid "geometryKind": "${rawGeo}". Allowed: ${VALID_GEOMETRY_KINDS.join(', ')}`,
    );
  }
  const geometryKind: CasingGeometryKind = VALID_GEOMETRY_KINDS.includes(rawGeo)
    ? rawGeo
    : 'hex-pod';

  const rawLayout = String(doc.layoutMode ?? 'horizontal').trim();
  const validLayouts: readonly string[] = VALID_LAYOUT_MODES;
  if (!validLayouts.includes(rawLayout)) {
    errors.push(
      `Invalid "layoutMode": "${rawLayout}". Allowed: ${VALID_LAYOUT_MODES.join(', ')}`,
    );
  }
  const layoutMode = (validLayouts.includes(rawLayout)
    ? rawLayout
    : 'horizontal') as CasingProfile['layoutMode'];

  const colors = (doc.colors && typeof doc.colors === 'object'
    ? doc.colors
    : {}) as Record<string, unknown>;

  const pickColor = (key: string, fallback: string): string => {
    const v = colors[key];
    if (v === undefined) return fallback;
    if (!isValidHexColor(v)) {
      warnings.push(`colors.${key} ("${String(v)}") is not 6-digit #RRGGBB hex; using ${fallback}`);
      return fallback;
    }
    return v.trim();
  };

  const material = (doc.material && typeof doc.material === 'object'
    ? doc.material
    : {}) as Record<string, unknown>;
  const isTranslucent = Boolean(material.translucent);
  const opacity = isTranslucent
    ? clampNum(material.opacity, 0.2, 0.85, 0.42)
    : clampNum(material.opacity, 0.2, 1, 1);

  const dims = (doc.dimensionsMm && typeof doc.dimensionsMm === 'object'
    ? doc.dimensionsMm
    : {}) as Record<string, unknown>;
  const customOverrides: CustomCasingOverrides = {};
  if (dims.width !== undefined) customOverrides.widthMm = clampNum(dims.width, 70, 260, 128);
  if (dims.height !== undefined) customOverrides.heightMm = clampNum(dims.height, 48, 220, 74);
  if (dims.depth !== undefined) customOverrides.depthMm = clampNum(dims.depth, 16, 90, 32);
  if (dims.wall !== undefined) customOverrides.wallMm = clampNum(dims.wall, 1.2, 6, 2.4);
  if (typeof doc.engravedTitle === 'string' && doc.engravedTitle.trim()) {
    customOverrides.engravedTitle = doc.engravedTitle.trim().slice(0, 36);
  }

  const features = (doc.features && typeof doc.features === 'object'
    ? doc.features
    : {}) as Record<string, unknown>;

  const styleGroup: CasingStyle = isTranslucent
    ? 'translucent'
    : layoutMode === 'wedge' || layoutMode === 'rack'
      ? 'benchtop'
      : geometryKind === 'flipper-deck' || geometryKind === 'hex-pod'
        ? 'flipper'
        : 'handheld';

  const profile: CasingProfile = {
    id: '__custom__',
    name,
    category: styleGroup === 'benchtop' ? 'lab' : styleGroup === 'translucent' ? 'retro' : 'tactical',
    styleGroup,
    geometryKind,
    tagline: `User custom casing (${geometryKind})`,
    layoutMode,
    baseColor: pickColor('base', '#1f242d'),
    secondaryColor: pickColor('secondary', '#131720'),
    accentColor: pickColor('accent', '#ff7315'),
    bezelColor: pickColor('bezel', '#090d14'),
    buttonColor: pickColor('button', '#f1f5f9'),
    screwColor: pickColor('screw', '#94a3b8'),
    roughness: clampNum(material.roughness, 0.05, 1, 0.36),
    metalness: clampNum(material.metalness, 0, 1, 0.25),
    clearcoat: clampNum(material.clearcoat, 0, 1, 0.3),
    opacity,
    isTranslucent,
    cornerRadiusMm: clampNum(dims.cornerRadius, 1, 30, 8),
    depthExtraMm: 0,
    tiltDeg: clampNum(doc.tiltDeg, 0, 28, 0),
    hasRibs: Boolean(features.ribs),
    hasLanyard: Boolean(features.lanyard),
    hasAntenna: Boolean(features.antenna),
    hasHandle: Boolean(features.handle),
    hasRackEars: Boolean(features.rackEars),
    hasCrank: Boolean(features.crank),
    hasWoodTrim: Boolean(features.woodTrim),
    hasVisor: Boolean(features.visor),
    hasBumpers: Boolean(features.bumpers),
    hasBeltClip: Boolean(features.beltClip),
    hasStandLegs: Boolean(features.standLegs),
    hasSideVents: Boolean(features.sideVents),
    customOverrides,
  };

  return {
    ok: errors.length === 0,
    profile,
    errors,
    warnings,
  };
}
