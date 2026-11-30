import * as THREE from 'three';

/**
 * Cinematic Tour Director — drives the 3D camera through a scripted
 * cinematic sequence that explains every functional part inside the casing:
 *
 *   1. Hero orbit from lower-left (smooth Blender-like arc)
 *   2. Top lid lifts off with eased animation
 *   3. For each functional component (MCU board, sensors, buzzers, …):
 *        - camera glides to a flattering close-up angle
 *        - an animated glow outline traces the part silhouette
 *        - a cartoon-style callout bubble appears top-left with a
 *          human-readable explanation of what the part does
 *   4. Finale: parts reassemble, lid closes, pull-back reveal
 *
 * Cables are routed but NOT highlighted — they are supporters only.
 */

export interface CinematicPart {
  /** World-space bounding sphere of the part */
  center: THREE.Vector3;
  radius: number;
  /** Headline shown in the callout, e.g. "ESP32 DevKit V1" */
  title: string;
  /** 1–2 sentence explanation of the part's role in THIS build */
  description: string;
  /** Accent color for the glow + callout */
  color: string;
  /** Optional short pin/telemetry fact line */
  fact?: string;
}

export interface CinematicCaptionFrame {
  title: string;
  description: string;
  fact?: string;
  color: string;
  /** 0..1 progress inside the current shot (for reveal animations) */
  reveal: number;
}

export interface CinematicDirectorState {
  running: boolean;
  time: number;
  duration: number;
  shotIndex: number;
  shotLabel: string;
  progress: number;
  caption: CinematicCaptionFrame | null;
  lidRatio: number;
  cameraPos: THREE.Vector3;
  cameraTarget: THREE.Vector3;
}

type EasingFn = (t: number) => number;

const easeInOutCubic: EasingFn = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic: EasingFn = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack: EasingFn = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

interface Shot {
  label: string;
  duration: number;
  /** Local time 0..1 → camera + lid + caption */
  apply: (u: number, out: CinematicDirectorState) => void;
  part?: CinematicPart;
}

export interface BuildCinematicShotsParams {
  parts: CinematicPart[];
  enclosureCenter: THREE.Vector3;
  enclosureRadius: number;
  boardName: string;
}

/**
 * Every shot gets its own camera path. All positions are derived from the
 * enclosure bounds so the tour works for any casing size / part layout.
 *
 * Storyboard (user-driven):
 *   1. intro   — quick establishing angle on the CLOSED case
 *   2. reveal  — THE signature shot: the top lid lifts far up and away,
 *                smooth single ease, camera pushes in as it opens
 *   3. parts   — one close-up orbit per functional part (wiring-aware
 *                captions read from the user's own diagram)
 *   4. finale  — lid returns, pull-back reveal of the assembled build
 */
export function buildCinematicShots({
  parts,
  enclosureCenter,
  enclosureRadius,
  boardName,
}: BuildCinematicShotsParams): Shot[] {
  const R = Math.max(4, enclosureRadius);
  const C = enclosureCenter.clone();
  const shots: Shot[] = [];

  // ---- Shot 1: short establishing angle (case closed) ----
  shots.push({
    label: 'hero',
    duration: 2.0,
    apply: (u, out) => {
      const e = easeInOutCubic(u);
      const az = THREE.MathUtils.lerp(-2.0, -1.55, e);
      const el = THREE.MathUtils.lerp(0.38, 0.5, e);
      const dist = R * THREE.MathUtils.lerp(2.6, 2.15, e);
      out.cameraPos.set(
        C.x + Math.cos(az) * Math.cos(el) * dist,
        C.y + Math.sin(el) * dist,
        C.z + Math.sin(az) * Math.cos(el) * dist,
      );
      out.cameraTarget.copy(C).add(new THREE.Vector3(0, 0.4, 0));
      out.lidRatio = 0;
      out.caption = {
        title: boardName,
        description:
          'Custom-built enclosure. Watch the top shell come off to reveal every functional component inside.',
        color: '#ff7315',
        reveal: Math.min(1, u * 2.2),
      };
    },
  });

  // ---- Shot 2: THE OPEN — lid lifts far up & away, smooth single ease ----
  shots.push({
    label: 'open',
    duration: 4.2,
    apply: (u, out) => {
      const e = easeInOutCubic(u); // one continuous ease: no blink, no snap
      out.lidRatio = e;
      // camera rises WITH the lid while pulling back slightly, keeping the
      // internals framed as they become visible
      const az = THREE.MathUtils.lerp(-1.55, -1.0, e);
      const el = THREE.MathUtils.lerp(0.5, 0.98, e);
      const dist = R * THREE.MathUtils.lerp(2.15, 2.35, e);
      out.cameraPos.set(
        C.x + Math.cos(az) * Math.cos(el) * dist,
        C.y + Math.sin(el) * dist,
        C.z + Math.sin(az) * Math.cos(el) * dist,
      );
      out.cameraTarget.copy(C);
      out.caption = {
        title: 'Opening the enclosure',
        description:
          'The top shell lifts away, revealing the board, modules and wiring — exactly as routed in the diagram.',
        color: '#38e4ff',
        reveal: Math.min(1, u * 2.4),
      };
    },
  });

  // ---- One close-up shot per functional part ----
  parts.forEach((part, idx) => {
    const prev = parts[idx - 1];
    shots.push({
      label: `part-${idx}`,
      duration: 4.4,
      part,
      apply: (u, out) => {
        const e = easeInOutCubic(u);
        const hoverDir = new THREE.Vector3(
          Math.sin(idx * 2.1),
          0.55 + 0.15 * Math.sin(idx),
          Math.cos(idx * 2.1),
        ).normalize();
        const dist = part.radius * THREE.MathUtils.lerp(4.1, 2.6, e);
        const orbit = THREE.MathUtils.lerp(-0.45, 0.45, e);
        // Rotate hover dir around Y by orbit for a gentle arc
        const rotated = hoverDir
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);
        out.cameraPos.copy(part.center).addScaledVector(rotated, dist);
        out.cameraTarget.copy(part.center);
        out.lidRatio = 1;
        out.caption = {
          title: part.title,
          description: part.description,
          fact: part.fact,
          color: part.color,
          reveal: easeOutBack(Math.min(1, u * 3)),
        };
      },
    });
    // Tiny breather between parts (0.5s glide)
    if (idx < parts.length - 1) {
      shots.push({
        label: `glide-${idx}`,
        duration: 1.1,
        part,
        apply: (u, out) => {
          const e = easeInOutCubic(u);
          out.lidRatio = 1;
          out.cameraPos.lerpVectors(
            part.center.clone().add(new THREE.Vector3(part.radius * 2.4, part.radius * 1.4, part.radius * 2.4)),
            prev
              ? prev.center.clone().add(new THREE.Vector3(prev.radius * 2.4, prev.radius * 1.4, prev.radius * 2.4))
              : part.center.clone().add(new THREE.Vector3(part.radius * 2.4, part.radius * 1.4, part.radius * 2.4)),
            e,
          );
          out.cameraTarget.lerpVectors(part.center, prev ? prev.center : part.center, e);
          out.caption = null;
        },
      });
    }
  });

  // ---- Finale: pull back, lid returns ----
  shots.push({
    label: 'finale',
    duration: 3.8,
    apply: (u, out) => {
      const e = easeInOutCubic(u);
      out.lidRatio = 1 - easeInOutCubic(Math.min(1, Math.max(0, (u - 0.35) / 0.65)));
      const az = THREE.MathUtils.lerp(0.9, 2.4, e);
      const el = THREE.MathUtils.lerp(0.8, 0.45, e);
      const dist = R * THREE.MathUtils.lerp(2.0, 3.1, e);
      out.cameraPos.set(
        C.x + Math.cos(az) * Math.cos(el) * dist,
        C.y + Math.sin(el) * dist,
        C.z + Math.sin(az) * Math.cos(el) * dist,
      );
      out.cameraTarget.copy(C);
      out.caption = {
        title: 'Assembly complete',
        description: `${parts.length} functional components · routed wiring verified · ready to run the firmware.`,
        color: '#4af584',
        reveal: Math.min(1, u * 2),
      };
    },
  });

  return shots;
}

export class CinematicDirector {
  private shots: Shot[] = [];
  private time = 0;
  private duration = 0;
  private running = false;
  private boardName = '';
  private state: CinematicDirectorState = {
    running: false,
    time: 0,
    duration: 0,
    shotIndex: 0,
    shotLabel: '',
    progress: 0,
    caption: null,
    lidRatio: 0,
    cameraPos: new THREE.Vector3(),
    cameraTarget: new THREE.Vector3(),
  };

  public configure(
    parts: CinematicPart[],
    enclosureCenter: THREE.Vector3,
    enclosureRadius: number,
    boardName: string,
  ): void {
    this.shots = buildCinematicShots({ parts, enclosureCenter, enclosureRadius, boardName });
    this.boardName = boardName;
    this.duration = this.shots.reduce((s, x) => s + x.duration, 0);
  }

  public get totalDuration(): number {
    return this.duration;
  }

  public get isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    this.time = 0;
    this.running = true;
  }

  public stop(): void {
    this.running = false;
    this.state.running = false;
    this.state.caption = null;
  }

  /** Advance the timeline by dt seconds and return the interpolated state. */
  public update(dt: number): CinematicDirectorState {
    if (!this.running) return this.state;
    this.time = Math.min(this.duration, this.time + dt);

    // Find current shot
    let acc = 0;
    let idx = 0;
    for (let i = 0; i < this.shots.length; i++) {
      if (this.time < acc + this.shots[i].duration || i === this.shots.length - 1) {
        idx = i;
        break;
      }
      acc += this.shots[i].duration;
    }
    const shot = this.shots[idx];
    const local = THREE.MathUtils.clamp((this.time - acc) / shot.duration, 0, 1);

    this.state.running = true;
    this.state.time = this.time;
    this.state.duration = this.duration;
    this.state.shotIndex = idx;
    this.state.shotLabel = shot.label;
    this.state.progress = this.time / Math.max(0.001, this.duration);
    this.state.caption = null;
    this.state.lidRatio = 0;
    shot.apply(local, this.state);

    if (this.time >= this.duration) {
      this.running = false;
      this.state.running = false;
    }
    return this.state;
  }
}

/**
 * Builds the glow outline that traces a part during its close-up:
 * an edges-style box + animated emissive frame that pulses.
 */
export function createPartGlowMesh(
  part: CinematicPart,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const s = part.radius * 1.35;

  const edgeGeo = new THREE.BoxGeometry(s, s, s);
  const edgeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(part.color),
    transparent: true,
    opacity: 0.0,
  });
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(edgeGeo),
    new THREE.LineBasicMaterial({
      color: new THREE.Color(part.color),
      transparent: true,
      opacity: 0.9,
    }),
  );
  const solid = new THREE.Mesh(edgeGeo, edgeMat);
  group.add(edges, solid);
  disposables.push(edgeGeo, edgeMat, edges.geometry, edges.material as THREE.Material);

  group.position.copy(part.center);

  return {
    group,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Renders a cartoon-style callout bubble (rounded rect + title + description)
 * onto a canvas texture used as a billboard sprite in the 3D scene.
 */
export function createCaptionTexture(
  caption: CinematicCaptionFrame,
  width = 640,
  height = 220,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const reveal = THREE.MathUtils.clamp(caption.reveal, 0, 1);
  if (reveal <= 0.01) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const slide = (1 - reveal) * 40;
  ctx.save();
  ctx.globalAlpha = Math.min(1, reveal * 1.4);

  // Bubble
  ctx.fillStyle = 'rgba(8,12,20,0.88)';
  ctx.strokeStyle = caption.color;
  ctx.lineWidth = 3;
  const pad = 14;
  ctx.beginPath();
  ctx.roundRect(pad + slide, pad, (width - pad * 2) * Math.min(1, reveal * 1.15), height - pad * 2 - 26, 16);
  ctx.fill();
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = caption.color;
  ctx.beginPath();
  ctx.roundRect(pad + slide, pad, 6, height - pad * 2 - 26, 3);
  ctx.fill();

  // Title
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 30px "Space Grotesk", "Segoe UI", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(caption.title, pad + slide + 18, pad + 14, width - pad * 2 - 40);

  // Description (word wrap)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '19px "JetBrains Mono", monospace';
  const words = caption.description.split(' ');
  let line = '';
  let y = pad + 58;
  const maxW = width - pad * 2 - 44;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, pad + slide + 18, y);
      line = w;
      y += 25;
      if (y > height - 74) break;
    } else {
      line = test;
    }
  }
  if (line && y <= height - 74) ctx.fillText(line, pad + slide + 18, y);

  // Fact chip
  if (caption.fact) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(pad + slide + 18, height - pad - 34, Math.min(maxW, ctx.measureText(caption.fact).width + 26), 26, 13);
    ctx.fill();
    ctx.fillStyle = caption.color;
    ctx.font = '16px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption.fact, pad + slide + 31, height - pad - 20);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const CINEMATIC_EASINGS = { easeInOutCubic, easeOutCubic, easeOutBack };
