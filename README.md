# MOCKUP3DARDUINO — CaseForge Studio

Realistic 3D enclosure mockup studio for Circzy-compatible Arduino / ESP32 / ESP8266 / Pico / STM32 projects. Paste a `diagram.json` + `sketch.ino`, and the engine detects the hardware, auto-designs a custom casing, and renders it as an explorable, cinematic 3D mockup — modeled after the visual language of the Circzy simulator (Wokwi-accurate board art, silkscreen legends, Dupont-routed wire colors).

## What's inside

- **Circzy-accurate 3D internals** — per-family PCB silkscreen textures (ATmega328P DIP-28 with legs, ESP32-WROOM-32 RF shield with FCC laser marking, STM32 LQFP-48, RP2040), black pin headers with gold tips, USB/DC jacks, crystals, regulators, mounting holes, via fields.
- **Routed wiring, not spaghetti** — wires land on the exact pin coordinates of each part. Power (red) and GND (black) hug the PCB in flat service loops; signal wires arc at staggered heights with oriented Dupont boots, following Circzy's wire color conventions (`#d92b2b` power, `#1c1c1c` GND, signal colors from the diagram).
- **Fullscreen 3D** — the viewport enters the Fullscreen API with the HUD intact.
- **Cinematic tour (NEW)** — one click records a product-film-style video of your build:
  1. Low-left hero orbit on the closed case
  2. Top lid lifts off with eased, Blender-like motion
  3. Per functional part (MCU, sensors, buzzers, servos, relay, display…): camera glides to a close-up, a pulsing glow outline traces the part, and a cartoon-style callout bubble explains what it does (cables are routed but not highlighted — they're supporters)
  4. Finale: parts reassemble, pull-back reveal
  
  The tour is captured with `MediaRecorder` (VP9 WebM @ 60fps) and **auto-downloads** as `caseforge-cinematic-<timestamp>.webm` when it finishes.
- **Custom casing DSL** — edit casing JSON directly. Presets include Flipper Zero DIY, Shark Byte Tactical, Cyberdeck Terminal, Hex Tactical Pod, Sloped Bench Instrument, Circular Dial Hub.
- **Wokwi-elements parity** — board pin maps, part sizes (mm) and wire styling are derived from the same sources Circzy uses (wokwi-elements SVG geometry).

## Develop

```bash
npm install --legacy-peer-deps
npm run dev        # vite dev server on :3000
npm run lint       # tsc --noEmit
npm test           # node --test via tsx (13 engine tests)
npm run build      # production build
```

## Engine tests

```bash
npx tsx src/engine/engine.test.ts
```

Covers: diagram parsing (all boards + breadboard column/rail resolution), hardware detection, casing layout generation, sketch transpilation and virtual runtime execution for every preset project.

## Architecture

```
src/
  engine/
    diagramParser.ts      # circzy diagram.json → DetectedHardware
    arduinoTranspiler.ts  # .ino → JS for the virtual runtime
    virtualHardware.ts    # MCU + peripherals (OLED/LCD/TFT/NeoPixel/servo/keypad…)
    casingCatalog.ts      # 45+ casing profiles + board physical specs
    customCasingParser.ts # custom casing DSL + templates
    presets.ts            # example projects (diagram + sketch pairs)
    engine.test.ts        # unit tests
  components/
    Enclosure3DViewport.tsx    # three.js viewport: fullscreen, cinematic, HUD
    three/circzyBoards3d.ts    # realistic internals + cinematic part registry
    three/cinematicRecorder.ts # CinematicDirector, glow meshes, caption textures
    three/casingGeometries3d.ts# 18 distinct shell silhouettes
    CasingRenderer.tsx         # 2D SVG casing preview
    ...
```

## Cinematic video notes

- Requires a browser with `MediaRecorder` + `canvas.captureStream` (Chrome/Edge/Firefox desktop). If unavailable, the tour still plays live.
- On software-rendered GPUs (headless/VM) the recording throttles the frame rate; on real hardware the ~25s tour records in real time.
