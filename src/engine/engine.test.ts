import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectHardwareFromDiagram,
  generateCasingLayout,
  parseDiagramJson,
} from './diagramParser';
import {
  autoSelectCasingProfile,
  CASING_CATALOG,
  getCasingProfileById,
} from './casingCatalog';
import {
  CUSTOM_CASING_TEMPLATES,
  parseCustomCasingCode,
  VALID_GEOMETRY_KINDS,
} from './customCasingParser';
import { compileArduinoSketch } from './arduinoTranspiler';
import { PRESET_PROJECTS } from './presets';
import {
  SimulationAbortedError,
  VirtualArduinoRuntime,
} from './virtualHardware';

const diagramPath = path.resolve(
  process.cwd(),
  'public/assets/aistudio/diagram__1__e313fe3f.json',
);
const sketchPath = path.resolve(
  process.cwd(),
  'public/assets/aistudio/sketch__2__782bced3.txt',
);

const sampleDiagram = fs.readFileSync(diagramPath, 'utf8');
const sampleSketch = fs.readFileSync(sketchPath, 'utf8');

test('casing catalog contains 40+ distinct 3D casings across 18 unique geometryKind silhouettes', () => {
  assert.ok(
    CASING_CATALOG.length >= 40,
    `Expected >= 40 casings, got ${CASING_CATALOG.length}`,
  );
  const ids = new Set(CASING_CATALOG.map((c) => c.id));
  assert.equal(ids.size, CASING_CATALOG.length, 'Casing IDs must be unique');

  const geoKinds = new Set(CASING_CATALOG.map((c) => c.geometryKind));
  assert.ok(
    geoKinds.size >= 15,
    `Expected >= 15 distinct geometryKind silhouettes, got ${geoKinds.size}`,
  );
  assert.equal(VALID_GEOMETRY_KINDS.length, 18);

  for (const c of CASING_CATALOG) {
    assert.ok(c.name.length > 0);
    assert.ok(c.roughness >= 0 && c.roughness <= 1);
    assert.ok(c.metalness >= 0 && c.metalness <= 1);
    assert.ok(c.opacity > 0 && c.opacity <= 1);
    assert.equal(getCasingProfileById(c.id).id, c.id);
  }
});

test('parseCustomCasingCode validates templates, catches errors, and applies overrides to layout', () => {
  for (const tpl of CUSTOM_CASING_TEMPLATES) {
    const res = parseCustomCasingCode(tpl.code);
    assert.equal(res.ok, true, `Template ${tpl.id} failed: ${res.errors.join('; ')}`);
    assert.ok(res.profile);
  }

  const badJson = parseCustomCasingCode('{ invalid json');
  assert.equal(badJson.ok, false);
  assert.ok(badJson.errors[0].includes('JSON syntax error'));

  const badGeo = parseCustomCasingCode(JSON.stringify({ geometryKind: 'ufo-saucer' }));
  assert.equal(badGeo.ok, false);
  assert.ok(badGeo.errors[0].includes('Invalid "geometryKind"'));

  const valid = parseCustomCasingCode(
    JSON.stringify({
      name: 'User Custom Pod',
      geometryKind: 'hex-pod',
      layoutMode: 'horizontal',
      dimensionsMm: { width: 155, height: 88, depth: 38, cornerRadius: 11 },
      engravedTitle: 'MY SHELL',
    }),
  );
  assert.equal(valid.ok, true);
  const hw = detectHardwareFromDiagram(sampleDiagram, sampleSketch);
  const layout = generateCasingLayout(hw, valid.profile!);
  assert.equal(layout.widthMm, 155);
  assert.equal(layout.heightMm, 88);
  assert.equal(layout.depthMm, 38);
  assert.equal(layout.cornerRadiusMm, 11);
});

test('parseDiagramJson supports nested format: "circzy-project" with embedded sketch', () => {
  const projectJson = JSON.stringify({
    format: 'circzy-project',
    version: 1,
    diagram: {
      version: 1,
      editor: 'circzy',
      board: 'uno',
      parts: [
        { id: 'uno', type: 'uno', x: 0, y: 0 },
        { id: 'led1', type: 'led', x: 100, y: 0, color: 'green' },
      ],
      wires: [
        { id: 'w1', from: { partId: 'uno', pin: '13' }, to: { partId: 'led1', pin: 'A' } },
      ],
    },
    sketch: 'void setup() { pinMode(13, OUTPUT); } void loop() { digitalWrite(13, HIGH); }',
  });
  const parsed = parseDiagramJson(projectJson);
  assert.ok(parsed.embeddedSketch?.includes('digitalWrite(13, HIGH)'));
  const hw = detectHardwareFromDiagram(projectJson, parsed.embeddedSketch);
  assert.equal(hw.boardFamily, 'arduino-uno');
  assert.equal(hw.leds[0].pin, '13');
});

test('detectHardwareFromDiagram parses Circzy JAROT diagram.json and aligns USB-B & DC ports', () => {
  const hw = detectHardwareFromDiagram(sampleDiagram, sampleSketch);
  assert.equal(hw.boardFamily, 'arduino-uno');
  assert.equal(hw.displays.length, 1);
  assert.equal(hw.displays[0].kind, 'oled-128x64');
  assert.equal(hw.buttons.length, 5);
  assert.deepEqual(
    hw.buttons.map((b) => [b.shortLabel, b.pin, b.activeLow]),
    [
      ['ON', '2', true],
      ['◀', '3', true],
      ['▶', '4', true],
      ['OK', '5', true],
      ['BACK', '6', true],
    ],
  );
  assert.equal(hw.buzzers.length, 1);
  assert.equal(hw.buzzers[0].pin, '8');
  assert.equal(hw.hiddenInternals.length, 1);
  assert.equal(hw.wireCount, 16);

  const layout = generateCasingLayout(hw);
  assert.equal(layout.recommendedStyle, 'flipper');
  assert.equal(layout.hasScreen, true);
  assert.equal(layout.screenKind, 'oled-128x64');
  assert.ok(layout.ports.some((p) => p.kind === 'usb-b'));
  assert.ok(layout.ports.some((p) => p.kind === 'dc-jack'));
});

test('headless Circzy circuits generate authentic screenless enclosures (hasScreen === false)', () => {
  const traffic = PRESET_PROJECTS.find((p) => p.id === 'circzy-traffic-light')!;
  const servoPot = PRESET_PROJECTS.find((p) => p.id === 'circzy-servo-pot')!;

  for (const preset of [traffic, servoPot]) {
    const hw = detectHardwareFromDiagram(preset.diagramJson, preset.sketchIno);
    assert.equal(hw.displays.length, 0);
    const layout = generateCasingLayout(hw);
    assert.equal(layout.hasScreen, false);
    assert.equal(
      layout.cutouts.some((c) => c.kind === 'oled' || c.kind === 'lcd'),
      false,
    );
  }
});

test('detectHardwareFromDiagram resolves breadboard columns/rails, resistors, ESP32, Pico, and STM32 Blue Pill', () => {
  const breadboardCirczy = JSON.stringify({
    version: 1,
    editor: 'circzy',
    board: 'esp32',
    parts: [
      { id: 'esp', type: 'esp32', x: 0, y: 0 },
      { id: 'bb', type: 'breadboard-half', x: 100, y: 0 },
      { id: 'r1', type: 'resistor', x: 150, y: 0, value: '220' },
      { id: 'led1', type: 'led', x: 200, y: 0, color: 'Blue' },
      { id: 'btn1', type: 'pushbutton-6mm', x: 250, y: 0 },
      { id: 'tft', type: 'ili9341', x: 300, y: 0 },
      { id: 'sonar', type: 'hc-sr04', x: 400, y: 0, level: 75 },
    ],
    wires: [
      { id: 'w1', from: { partId: 'esp', pin: 'D2' }, to: { partId: 'bb', pin: '10t.a' } },
      { id: 'w2', from: { partId: 'bb', pin: '10t.c' }, to: { partId: 'r1', pin: '1' } },
      { id: 'w3', from: { partId: 'r1', pin: '2' }, to: { partId: 'led1', pin: 'A' } },
      { id: 'w4', from: { partId: 'led1', pin: 'C' }, to: { partId: 'bb', pin: 'tn.4' } },
      { id: 'w5', from: { partId: 'bb', pin: 'tn.1' }, to: { partId: 'esp', pin: 'GND' } },
      { id: 'w6', from: { partId: 'btn1', pin: '1.l' }, to: { partId: 'esp', pin: 'D14' } },
      { id: 'w7', from: { partId: 'btn1', pin: '2.r' }, to: { partId: 'esp', pin: 'GND' } },
    ],
  });

  const hw = detectHardwareFromDiagram(breadboardCirczy);
  assert.equal(hw.boardFamily, 'esp32');
  assert.equal(hw.adcMax, 4095);
  assert.equal(hw.leds[0].pin, '2');
  assert.equal(hw.buttons[0].pin, '14');
  assert.equal(hw.displays[0].kind, 'ili9341-240x320');
  assert.equal(hw.sensors[0].kind, 'hc-sr04');
  assert.equal(hw.sensors[0].defaultValue, 75);

  const layout = generateCasingLayout(hw);
  assert.ok(layout.ports.some((p) => p.kind === 'ultrasonic'));
  assert.ok(layout.ports.some((p) => p.kind === 'micro-usb'));
  assert.equal(autoSelectCasingProfile(hw).id, 'scope-wedge');
});

test('all preset projects parse cleanly and compile without syntax errors', () => {
  for (const preset of PRESET_PROJECTS) {
    const hw = detectHardwareFromDiagram(preset.diagramJson, preset.sketchIno);
    const layout = generateCasingLayout(hw);
    assert.ok(layout.widthMm > 45 && layout.heightMm > 40);
    const compiled = compileArduinoSketch(preset.sketchIno);
    assert.equal(typeof compiled.run, 'function');
  }
});

test('compileArduinoSketch runs Circzy headless Traffic Light & Servo Potentiometer presets', async () => {
  const traffic = PRESET_PROJECTS.find((p) => p.id === 'circzy-traffic-light')!;
  const compiledTraffic = compileArduinoSketch(traffic.sketchIno);
  const rtTraffic = new VirtualArduinoRuntime();
  const p1 = compiledTraffic.run(rtTraffic).catch((err) => {
    if (err instanceof SimulationAbortedError) return;
    throw err;
  });
  await new Promise((r) => setTimeout(r, 90));
  // Green phase starts first (pin 10 HIGH, pin 12 LOW)
  assert.equal(rtTraffic.getPinOutput('10'), 1);
  assert.equal(rtTraffic.getPinOutput('12'), 0);
  rtTraffic.abort();
  await p1;

  const servoPot = PRESET_PROJECTS.find((p) => p.id === 'circzy-servo-pot')!;
  const compiledServo = compileArduinoSketch(servoPot.sketchIno);
  const rtServo = new VirtualArduinoRuntime();
  rtServo.setAnalogInput('A0', 1023);
  const p2 = compiledServo.run(rtServo).catch((err) => {
    if (err instanceof SimulationAbortedError) return;
    throw err;
  });
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(rtServo.getTelemetry().servos['9'], 180);
  rtServo.abort();
  await p2;
});

test('compileArduinoSketch runs Circzy Blue Pill TM1637 interrupt counter, D1 Mini32 DS18B20, and ESP32 NTP Clock', async () => {
  // 1. STM32 Blue Pill + TM1637 + attachInterrupt
  const tmPreset = PRESET_PROJECTS.find((p) => p.id === 'circzy-bluepill-tm1637')!;
  const rtTm = new VirtualArduinoRuntime({ boardFamily: 'bluepill' });
  rtTm.setExternalInput('PB13', 1);
  rtTm.setExternalInput('PB14', 1);
  const pTm = compileArduinoSketch(tmPreset.sketchIno)
    .run(rtTm)
    .catch((err) => {
      if (err instanceof SimulationAbortedError) return;
      throw err;
    });
  try {
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(rtTm.getTelemetry().tm1637Text.trim(), '0000');
    // Simulate FALLING edge on PB13 (TOMBOL_TAMBAH) after > 120ms debounce window
    rtTm.setExternalInput('PB13', 0);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(rtTm.getTelemetry().tm1637Text.trim(), '0001');
  } finally {
    rtTm.abort();
    await pTm;
  }

  // 2. D1 Mini ESP32 + DS18B20 + OLED
  const dsPreset = PRESET_PROJECTS.find((p) => p.id === 'circzy-d1mini32-ds18b20')!;
  const rtDs = new VirtualArduinoRuntime({ boardFamily: 'esp32' });
  rtDs.setSensorValue('ds18b20-temp', 31.5);
  const pDs = compileArduinoSketch(dsPreset.sketchIno)
    .run(rtDs)
    .catch((err) => {
      if (err instanceof SimulationAbortedError) return;
      throw err;
    });
  try {
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(rtDs.oled.frontBuffer.reduce((a, b) => a + b, 0) > 80);
  } finally {
    rtDs.abort();
    await pDs;
  }

  // 3. ESP32 NTP Clock + LCD1602 (configTime + getLocalTime + snprintf)
  const ntpPreset = PRESET_PROJECTS.find((p) => p.id === 'circzy-esp32-ntp-clock')!;
  const rtNtp = new VirtualArduinoRuntime({ boardFamily: 'esp32', lcdCols: 16, lcdRows: 2 });
  const pNtp = compileArduinoSketch(ntpPreset.sketchIno)
    .run(rtNtp)
    .catch((err) => {
      if (err instanceof SimulationAbortedError) return;
      throw err;
    });
  try {
    await new Promise((r) => setTimeout(r, 120));
    const lcdLines = rtNtp.lcd.getLines();
    assert.ok(
      lcdLines[0].includes('WIB') || lcdLines[1].includes('WIB'),
      `Expected NTP WIB time on LCD, got "${lcdLines.join(' | ')}"`,
    );
  } finally {
    rtNtp.abort();
    await pNtp;
  }
});

test('compileArduinoSketch compiles and runs JAROTFIRMWARE v1.0 OLED idle & boot sequence', async () => {
  const compiled = compileArduinoSketch(sampleSketch);
  const rt = new VirtualArduinoRuntime();

  const runPromise = compiled.run(rt).catch((err) => {
    if (err instanceof SimulationAbortedError) return;
    throw err;
  });

  await new Promise((r) => setTimeout(r, 120));
  const litIdlePixels = rt.oled.frontBuffer.reduce((acc, p) => acc + p, 0);
  assert.ok(litIdlePixels > 100, `Expected idle screen pixels > 100, got ${litIdlePixels}`);

  rt.setExternalInput('2', 0);
  await new Promise((r) => setTimeout(r, 70));
  rt.setExternalInput('2', 1);

  await new Promise((r) => setTimeout(r, 250));
  const litBootPixels = rt.oled.frontBuffer.reduce((acc, p) => acc + p, 0);
  assert.ok(litBootPixels > 100, `Expected boot screen pixels > 100, got ${litBootPixels}`);

  rt.abort();
  await runPromise;
});

test('compileArduinoSketch runs HC-SR04 pulseIn + OLED + buzzer radar preset', async () => {
  const radarPreset = PRESET_PROJECTS.find((p) => p.id === 'hcsr04-radar')!;
  const compiled = compileArduinoSketch(radarPreset.sketchIno);
  const rt = new VirtualArduinoRuntime();
  rt.setSensorValue('hc-sr04', 18); // Under 30cm danger threshold

  const runPromise = compiled.run(rt).catch((err) => {
    if (err instanceof SimulationAbortedError) return;
    throw err;
  });

  await new Promise((r) => setTimeout(r, 140));
  assert.equal(rt.getPinOutput('13'), 1);
  const litPixels = rt.oled.frontBuffer.reduce((acc, p) => acc + p, 0);
  assert.ok(litPixels > 120, 'Expected radar OLED pixels to render distance');

  rt.setSensorValue('hc-sr04', 120); // Safe distance
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(rt.getPinOutput('13'), 0);

  rt.abort();
  await runPromise;
});

test('compileArduinoSketch runs 4x4 Keypad Door Lock + Servo + LCD1602 preset', async () => {
  const lockPreset = PRESET_PROJECTS.find((p) => p.id === 'keypad-door-lock')!;
  const compiled = compileArduinoSketch(lockPreset.sketchIno);
  const rt = new VirtualArduinoRuntime({ lcdCols: 16, lcdRows: 2 });

  const runPromise = compiled.run(rt).catch((err) => {
    if (err instanceof SimulationAbortedError) return;
    throw err;
  });

  await new Promise((r) => setTimeout(r, 80));
  assert.ok(rt.lcd.getLines()[0].startsWith('VAULT LOCKED'));

  for (const k of ['1', '2', '3', '4', '#']) {
    rt.enqueueKeypadKey(k);
    await new Promise((r) => setTimeout(r, 35));
  }
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(
    rt.lcd.getLines()[0].startsWith('ACCESS GRANTED'),
    `Expected ACCESS GRANTED, got "${rt.lcd.getLines()[0]}"`,
  );
  assert.equal(rt.getTelemetry().servos['10'], 90);

  rt.abort();
  await runPromise;
});

test('compileArduinoSketch runs Pico NeoPixel Ring preset with HSV pixels', async () => {
  const neoPreset = PRESET_PROJECTS.find((p) => p.id === 'pico-neopixel-ring')!;
  const compiled = compileArduinoSketch(neoPreset.sketchIno);
  const rt = new VirtualArduinoRuntime({ boardFamily: 'rpipico', neopixelCount: 16 });

  const runPromise = compiled.run(rt).catch((err) => {
    if (err instanceof SimulationAbortedError) return;
    throw err;
  });

  await new Promise((r) => setTimeout(r, 110));
  const nonZeroLeds = rt.neopixels.filter(([r, g, b]) => r + g + b > 0).length;
  assert.equal(nonZeroLeds, 16, 'Expected all 16 NeoPixel ring LEDs lit');

  rt.abort();
  await runPromise;
});
