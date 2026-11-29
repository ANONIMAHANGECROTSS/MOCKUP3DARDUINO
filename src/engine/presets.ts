import type { HardwareProject } from '../types/hardware';

export const JAROT_DIAGRAM_JSON = `{
  "version": 1,
  "editor": "circzy",
  "board": "uno",
  "parts": [
    { "id": "uno",     "type": "arduino-uno", "x": 0,   "y": 0,    "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "oled",    "type": "ssd1306",     "x": 60,  "y": -180, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "btnOn",   "type": "pushbutton",  "x": 260, "y": -160, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "btnLeft", "type": "pushbutton",  "x": 340, "y": -160, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "btnRight","type": "pushbutton",  "x": 420, "y": -160, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "btnOk",   "type": "pushbutton",  "x": 500, "y": -160, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "btnBack", "type": "pushbutton",  "x": 580, "y": -160, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "bz",      "type": "buzzer",      "x": 660, "y": -160, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 }
  ],
  "wires": [
    { "id": "w1",  "from": { "partId": "oled", "pin": "VDD" }, "to": { "partId": "uno", "pin": "5V" },    "color": "#d92b2b", "points": [] },
    { "id": "w2",  "from": { "partId": "oled", "pin": "GND" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w3",  "from": { "partId": "oled", "pin": "SDA" }, "to": { "partId": "uno", "pin": "A4" },    "color": "#1f9d48", "points": [] },
    { "id": "w4",  "from": { "partId": "oled", "pin": "SCK" }, "to": { "partId": "uno", "pin": "A5" },    "color": "#f2c80f", "points": [] },
    { "id": "w5",  "from": { "partId": "btnOn",    "pin": "1.l" }, "to": { "partId": "uno", "pin": "2" },     "color": "#f07f13", "points": [] },
    { "id": "w6",  "from": { "partId": "btnOn",    "pin": "2.r" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w7",  "from": { "partId": "btnLeft",  "pin": "1.l" }, "to": { "partId": "uno", "pin": "3" },     "color": "#f07f13", "points": [] },
    { "id": "w8",  "from": { "partId": "btnLeft",  "pin": "2.r" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w9",  "from": { "partId": "btnRight", "pin": "1.l" }, "to": { "partId": "uno", "pin": "4" },     "color": "#f07f13", "points": [] },
    { "id": "w10", "from": { "partId": "btnRight", "pin": "2.r" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w11", "from": { "partId": "btnOk",    "pin": "1.l" }, "to": { "partId": "uno", "pin": "5" },     "color": "#f07f13", "points": [] },
    { "id": "w12", "from": { "partId": "btnOk",    "pin": "2.r" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w13", "from": { "partId": "btnBack",  "pin": "1.l" }, "to": { "partId": "uno", "pin": "6" },     "color": "#f07f13", "points": [] },
    { "id": "w14", "from": { "partId": "btnBack",  "pin": "2.r" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w15", "from": { "partId": "bz", "pin": "2" }, "to": { "partId": "uno", "pin": "8" },     "color": "#1f9d48", "points": [] },
    { "id": "w16", "from": { "partId": "bz", "pin": "1" }, "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] }
  ]
}`;

export const JAROT_SKETCH_INO = `/* =====================================================================
   JAROTFIRMWARE v1.0  -  JAROT GAME CONSOLE  (Circzy / Arduino Uno)
   ---------------------------------------------------------------------
   Board  : Arduino Uno
   Layar  : OLED SSD1306 128x64, I2C alamat 0x3C  (SDA=A4, SCK/SCL=A5)
   Tombol : ON=D2  LEFT=D3  RIGHT=D4  OK=D5  BACK=D6  (kaki satunya ke GND)
   Buzzer : D8  (melodi nada C mayor pentatonik)
   ===================================================================== */

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define PIN_ON    2
#define PIN_LEFT  3
#define PIN_RIGHT 4
#define PIN_OK    5
#define PIN_BACK  6
#define PIN_BUZZ  8

#define SCR_W     128
#define SCR_H     64
#define OLED_ADDR 0x3C
#define N_GAME    6

Adafruit_SSD1306 display(SCR_W, SCR_H, &Wire, -1);

const uint8_t LOGO_BMP[1024] PROGMEM = {
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x10, 0x0F, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x30, 0x3C, 0x00, 0x04,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x60, 0xF0, 0x00, 0x1C, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0xC3, 0xE0, 0x00, 0x78, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xC7, 0x80, 0x01, 0xE0,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03,
  0x8F, 0x40, 0x1F, 0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x07, 0x1E, 0xFF, 0xFF, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1E, 0x3D, 0xFF, 0xF8, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3D,
  0xFF, 0xFF, 0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x7F, 0x7B, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFE, 0xFA, 0x08, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1F, 0xFF,
  0xF1, 0xFF, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x3F, 0xFF, 0xF0, 0x3F, 0xFC, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x7F, 0xFF, 0xC3, 0x7F, 0xFF, 0x80,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xFE,
  0x7D, 0xFF, 0xDF, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x01, 0xFE, 0xFF, 0xFF, 0xFF, 0xE1, 0xF0, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xFF, 0xFF, 0xE1, 0xFF, 0xF8, 0x3C,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0xDF, 0xFF,
  0x07, 0xFF, 0xFC, 0x0E, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x0F, 0xFF, 0xFF, 0xF1, 0xFF, 0xFE, 0x01, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x03, 0x7F, 0xFF, 0xFF, 0xF8, 0x7F, 0x7F, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0xFF, 0xE0, 0xFE,
  0x00, 0x1F, 0xBF, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x07, 0xFF, 0x00, 0xF8, 0x06, 0x0F, 0x9F, 0xC0, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x07, 0xFE, 0x01, 0xF0, 0x03, 0x87, 0xDF, 0xC0,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0xF3, 0x01, 0xFF,
  0x83, 0x87, 0xCF, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x03, 0xB8, 0x03, 0xFC, 0x01, 0x63, 0xCF, 0xE0, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x01, 0xC8, 0x03, 0xE0, 0x02, 0x73, 0xCF, 0xE0,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xC0, 0x07, 0x80,
  0x00, 0x63, 0xC6, 0xF0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x3F, 0x00, 0x00, 0xE7, 0xC6, 0xF0, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xBE, 0x00, 0x01, 0xC7, 0x84, 0x70,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFC, 0x00,
  0x03, 0xCF, 0xAC, 0x70, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x03, 0xF8, 0x00, 0x0F, 0x1F, 0x60, 0x70, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xF8, 0x00, 0x3E, 0x7F, 0xC0, 0x70,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xF8, 0x00,
  0x60, 0xFF, 0xC0, 0x70, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x60, 0x00, 0x0F, 0xFF, 0x00, 0x70, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x30, 0x01, 0xFF, 0xFF, 0x20, 0x70,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF,
  0xFF, 0xFC, 0xE0, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x0F, 0xFF, 0xFF, 0xFF, 0xC0, 0xE0, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3F, 0xFF, 0xFF, 0xFF, 0xC1, 0xC0,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xFE,
  0xFF, 0xFF, 0x81, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x01, 0xFF, 0xF3, 0xFF, 0xFF, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0xFF, 0xCF, 0xC0, 0x1F, 0x02, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0x7F, 0x1E,
  0x00, 0x1E, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x0C, 0xFE, 0x38, 0x00, 0x1E, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0xFC, 0x60, 0x00, 0x3C, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x11, 0xF8, 0x40,
  0x00, 0x78, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x01, 0xF0, 0x00, 0x00, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xF0, 0x00, 0x01, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xF0, 0x00,
  0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0xF0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xF8, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x7C, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x7C, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1E, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0F, 0x80,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x07, 0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xF0, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFC,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0x80, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x70, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
};

enum { B_ON, B_LEFT, B_RIGHT, B_OK, B_BACK, N_BTN };
const uint8_t BTN_PIN[N_BTN] = { PIN_ON, PIN_LEFT, PIN_RIGHT, PIN_OK, PIN_BACK };
bool     bLvl[N_BTN];
bool     bEdge[N_BTN];
uint32_t bTm[N_BTN];

void btnInit() {
  for (uint8_t i = 0; i < N_BTN; i++) {
    pinMode(BTN_PIN[i], INPUT_PULLUP);
    bLvl[i] = false; bEdge[i] = false; bTm[i] = 0;
  }
}

void btnPoll() {
  uint32_t now = millis();
  for (uint8_t i = 0; i < N_BTN; i++) {
    bool raw = (digitalRead(BTN_PIN[i]) == LOW);
    if (raw != bLvl[i] && (now - bTm[i]) >= 20) {
      bTm[i]  = now;
      bLvl[i] = raw;
      if (raw) bEdge[i] = true;
    }
  }
}

bool pressed(uint8_t i) {
  if (bEdge[i]) { bEdge[i] = false; return true; }
  return false;
}
bool held(uint8_t i) { return bLvl[i]; }

void frameEnd(uint32_t t0, uint16_t ms) {
  for (uint8_t i = 0; i < N_BTN; i++) bEdge[i] = false;
  uint32_t spent = millis() - t0;
  if (spent < ms) delay(ms - spent);
}

void btnSync() {
  uint32_t now = millis();
  for (uint8_t i = 0; i < N_BTN; i++) {
    bLvl[i]  = (digitalRead(BTN_PIN[i]) == LOW);
    bEdge[i] = false;
    bTm[i]   = now;
  }
}

void textCenter(int16_t y, const char *s, uint8_t size) {
  display.setTextSize(size);
  display.setCursor((SCR_W - (int16_t)strlen_P(s) * 6 * (int16_t)size) / 2, y);
  display.print(s);
}

void numCenter(int16_t y, uint8_t size, uint32_t v, const char *suffix) {
  uint8_t d = 1;
  uint32_t t = v;
  while (t >= 10) { t /= 10; d++; }
  int16_t w = (int16_t)(d + strlen_P(suffix)) * 6 * (int16_t)size;
  display.setTextSize(size);
  display.setCursor((SCR_W - w) / 2, y);
  display.print(v);
  display.print(suffix);
}

bool hitRect(int16_t ax, int16_t ay, int16_t aw, int16_t ah,
             int16_t bx, int16_t by, int16_t bw, int16_t bh) {
  return (ax < bx + bw) && (ax + aw > bx) && (ay < by + bh) && (ay + ah > by);
}

#define N_G4  392
#define N_A4  440
#define N_C5  523
#define N_D5  587
#define N_E5  659
#define N_G5  784
#define N_A5  880
#define N_C6  1047
#define N_E6  1319
#define N_G6  1568

void note(unsigned int f, uint16_t d, uint16_t gap) {
  tone(PIN_BUZZ, f, d);
  delay(d + gap);
}

const uint16_t STEP_NOTE[4]  = { N_C5, N_E5, N_G5, N_C6 };
const uint16_t BRICK_NOTE[4] = { N_G6, N_E6, N_C6, N_A5 };

void tuneLogo() {
  note(N_C5, 70, 15);
  note(N_E5, 70, 15);
  note(N_G5, 70, 15);
  note(N_A5, 90, 55);
  note(N_G5, 70, 15);
  note(N_A5, 70, 15);
  note(N_C6, 180, 40);
  noTone(PIN_BUZZ);
}

void tuneMenuIn() {
  note(N_G5, 45, 10);
  note(N_C6, 85, 20);
  noTone(PIN_BUZZ);
}

void tuneReboot() {
  note(N_C6, 60, 10);
  note(N_G5, 60, 10);
  note(N_E5, 60, 10);
  note(N_C5, 130, 20);
  noTone(PIN_BUZZ);
}

void tuneOver() {
  note(N_E5, 110, 20);
  note(N_D5, 110, 20);
  note(N_C5, 130, 20);
  note(N_A4, 200, 30);
  noTone(PIN_BUZZ);
}

void tuneWin() {
  note(N_G5, 70, 15);
  note(N_C6, 70, 15);
  note(N_E6, 170, 30);
  noTone(PIN_BUZZ);
}

void drawMenuName(uint8_t idx, int16_t y) {
  switch (idx) {
    case 0:  textCenter(y, PSTR("SNAKE"), 2);    break;
    case 1:  textCenter(y, PSTR("FLAPPY"), 2);   break;
    case 2:  textCenter(y, PSTR("BREAKOUT"), 2); break;
    case 3:  textCenter(y, PSTR("DODGE"), 2);    break;
    case 4:  textCenter(y, PSTR("RUNNER"), 2);   break;
    default: textCenter(y, PSTR("REFLEKS"), 2);  break;
  }
}
void drawMenuSub(uint8_t idx, int16_t y) {
  switch (idx) {
    case 0:  textCenter(y, PSTR("MAKAN & TUMBUH"), 1);     break;
    case 1:  textCenter(y, PSTR("TERBANG & HINDARI"), 1);  break;
    case 2:  textCenter(y, PSTR("HANCURKAN BATA"), 1);     break;
    case 3:  textCenter(y, PSTR("HINDARI BATU"), 1);       break;
    case 4:  textCenter(y, PSTR("LOMPAT RINTANGAN"), 1);   break;
    default: textCenter(y, PSTR("UJI KECEPATAN"), 1);      break;
  }
}

void screenIdle() {
  uint32_t tb = 0;
  bool blink = true;
  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_ON)) {
      randomSeed((uint32_t)millis() * 2654435761UL + (uint32_t)analogRead(A0));
      tone(PIN_BUZZ, N_C6, 30);
      return;
    }
    if (millis() - tb >= 450) { tb = millis(); blink = !blink; }
    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    textCenter(2,  PSTR("JAROT"), 2);
    textCenter(20, PSTR("FIRMWARE"), 2);
    display.drawFastHLine(14, 40, 100, SSD1306_WHITE);
    if (blink) textCenter(47, PSTR("TEKAN TOMBOL ON"), 1);
    display.display();
    frameEnd(tf, 50);
  }
}

void bootStepText(uint8_t st) {
  switch (st) {
    case 0:  textCenter(52, PSTR("INIT CORE"), 1);  break;
    case 1:  textCenter(52, PSTR("CEK MEMORI"), 1); break;
    case 2:  textCenter(52, PSTR("MUAT GAME"), 1);  break;
    default: textCenter(52, PSTR("BOOT OK"), 1);    break;
  }
}

void screenBoot() {
  btnSync();
  const uint16_t BOOT_MS = 3200;
  uint32_t t0 = millis();
  uint8_t lastStep = 255;
  while (true) {
    uint16_t pct = (uint16_t)(((millis() - t0) * 100UL) / BOOT_MS);
    if (pct >= 100) break;
    uint8_t step = pct / 25;
    if (step != lastStep) { lastStep = step; tone(PIN_BUZZ, STEP_NOTE[step], 25); }
    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    textCenter(2,  PSTR("JAROTFIRMWARE"), 1);
    textCenter(12, PSTR("SEDANG BOOTING"), 1);
    display.drawRect(14, 26, 100, 12, SSD1306_WHITE);
    display.fillRect(16, 28, (uint16_t)(96UL * pct / 100), 8, SSD1306_WHITE);
    uint8_t d = (pct >= 100) ? 3 : (pct >= 10) ? 2 : 1;
    display.setTextSize(1);
    display.setCursor(64 - (d * 6 + 6) / 2, 42);
    display.print(pct);
    display.print('%');
    bootStepText(step);
    display.display();
    delay(40);
  }
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  textCenter(2,  PSTR("JAROTFIRMWARE"), 1);
  textCenter(12, PSTR("SEDANG BOOTING"), 1);
  display.drawRect(14, 26, 100, 12, SSD1306_WHITE);
  display.fillRect(16, 28, 96, 8, SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(64 - (3 * 6 + 6) / 2, 42);
  display.print(F("100%"));
  bootStepText(3);
  display.display();
  delay(350);
  note(N_C6, 80, 40);
}

void screenLogo() {
  display.clearDisplay();
  display.drawBitmap(0, 0, LOGO_BMP, SCR_W, SCR_H, SSD1306_WHITE);
  display.display();
  uint32_t t0 = millis();
  tuneLogo();
  uint32_t spent = millis() - t0;
  if (spent < 5000) delay(5000 - spent);
  tuneMenuIn();
}

uint8_t menuRun() {
  uint8_t idx = 0;
  btnSync();
  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_LEFT))  { idx = (idx + N_GAME - 1) % N_GAME; tone(PIN_BUZZ, N_A4, 18); }
    if (pressed(B_RIGHT)) { idx = (idx + 1) % N_GAME;          tone(PIN_BUZZ, N_C5, 18); }
    if (pressed(B_OK))    { note(N_G5, 40, 5); note(N_C6, 60, 10); return idx; }
    if (pressed(B_ON))    { tuneReboot(); return 255; }

    bool arrow = ((millis() >> 8) & 1) != 0;
    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    textCenter(0, PSTR("JAROTFIRMWARE"), 1);
    display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
    display.setTextSize(2);
    if (arrow) {
      display.setCursor(2, 22);
      display.print('<');
      display.setCursor(116, 22);
      display.print('>');
    }
    drawMenuName(idx, 20);
    drawMenuSub(idx, 40);
    for (uint8_t i = 0; i < N_GAME; i++) {
      int16_t x = 34 + i * 12;
      if (i == idx) display.fillCircle(x, 53, 2, SSD1306_WHITE);
      else          display.drawCircle(x, 53, 1, SSD1306_WHITE);
    }
    textCenter(57, PSTR("OK=MAIN  ON=REBOOT"), 1);
    display.display();
    frameEnd(tf, 50);
  }
}

void screenOver(const char *title, uint32_t score, const char *unit, bool win) {
  if (win) tuneWin(); else tuneOver();
  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_BACK) || pressed(B_OK)) { tone(PIN_BUZZ, N_C5, 20); return; }
    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    textCenter(2, title, 2);
    display.drawFastHLine(16, 21, 96, SSD1306_WHITE);
    textCenter(26, PSTR("SKOR"), 1);
    numCenter(36, 2, score, unit);
    textCenter(57, PSTR("OK / BACK = MENU"), 1);
    display.display();
    frameEnd(tf, 60);
  }
}

uint8_t snakeFood(const uint8_t *snk, uint8_t len) {
  while (true) {
    uint8_t c = random(112);
    bool used = false;
    for (uint8_t i = 0; i < len; i++)
      if (snk[i] == c) { used = true; break; }
    if (!used) return c;
  }
}

void gameSnake() {
  uint8_t snk[100];
  uint8_t len = 3;
  uint8_t dir = 1;
  snk[0] = 3 * 16 + 8; snk[1] = 3 * 16 + 7; snk[2] = 3 * 16 + 6;
  uint8_t food = snakeFood(snk, len);
  uint32_t tStep = millis();

  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_BACK)) return;
    if (pressed(B_LEFT))  dir = (dir + 3) & 3;
    if (pressed(B_RIGHT)) dir = (dir + 1) & 3;

    uint16_t stepMs = 200 - (len - 3) * 4;
    if (stepMs < 80) stepMs = 80;
    if (millis() - tStep >= stepMs) {
      tStep = millis();
      uint8_t hx = snk[0] & 15, hy = snk[0] >> 4;
      if (dir == 0) hy--;
      else if (dir == 1) hx++;
      else if (dir == 2) hy++;
      else hx--;
      if (hx > 15 || hy > 6) { screenOver(PSTR("GAME OVER"), len - 3, PSTR(""), false); return; }
      uint8_t nc = (hy << 4) | hx;
      for (uint8_t i = 0; i < len - 1; i++)
        if (snk[i] == nc) { screenOver(PSTR("GAME OVER"), len - 3, PSTR(""), false); return; }

      bool ate = (nc == food);
      if (ate && len < 100) len++;
      for (uint8_t i = len - 1; i > 0; i--) snk[i] = snk[i - 1];
      snk[0] = nc;
      if (ate) {
        tone(PIN_BUZZ, N_E6, 25);
        food = snakeFood(snk, len);
        if (len >= 100) { screenOver(PSTR("MENANG!"), len - 3, PSTR(""), true); return; }
      }
    }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.print(F("SNAKE  SKOR:"));
    display.print(len - 3);
    uint8_t fx = (food & 15) * 8, fy = 8 + (food >> 4) * 8;
    if ((millis() >> 5) & 1) display.fillRect(fx + 2, fy + 2, 4, 4, SSD1306_WHITE);
    else                     display.fillRect(fx + 1, fy + 1, 6, 6, SSD1306_WHITE);
    for (uint8_t i = 1; i < len; i++)
      display.fillRect((snk[i] & 15) * 8 + 1, 8 + (snk[i] >> 4) * 8 + 1, 6, 6, SSD1306_WHITE);
    display.fillRect((snk[0] & 15) * 8, 8 + (snk[0] >> 4) * 8, 8, 8, SSD1306_WHITE);
    display.display();
    frameEnd(tf, 40);
  }
}

void gameFlappy() {
  int8_t y = 30, vy = 0;
  int16_t px[3];
  uint8_t gt[3];
  bool passed[3];
  uint16_t score = 0;
  for (uint8_t i = 0; i < 3; i++) {
    px[i] = 70 + i * 46;
    gt[i] = 12 + random(0, 26);
    passed[i] = false;
  }
  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_BACK)) return;
    if (pressed(B_OK)) { vy = -4; tone(PIN_BUZZ, N_A5, 15); }
    vy += 1;
    if (vy > 5) vy = 5;
    y += vy;
    if (y < 4) { y = 4; vy = 0; }
    uint8_t sp = 2;
    if (score >= 8)  sp = 3;
    if (score >= 20) sp = 4;

    for (uint8_t i = 0; i < 3; i++) {
      px[i] -= sp;
      if (px[i] < -10) { px[i] += 46 * 3; gt[i] = 12 + random(0, 26); passed[i] = false; }
      if (!passed[i] && px[i] + 8 < 21) { passed[i] = true; score++; tone(PIN_BUZZ, N_E6, 25); }
      if (hitRect(21, y - 3, 7, 7, px[i], 10, 8, (int16_t)gt[i] - 10) ||
          hitRect(21, y - 3, 7, 7, px[i], (int16_t)gt[i] + 22, 8, 62 - gt[i] - 22)) {
        screenOver(PSTR("GAME OVER"), score, PSTR(""), false);
        return;
      }
    }
    if (y + 4 >= 62) { screenOver(PSTR("GAME OVER"), score, PSTR(""), false); return; }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.print(F("FLAPPY  SKOR:"));
    display.print(score);
    display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
    display.drawFastHLine(0, 62, SCR_W, SSD1306_WHITE);
    for (uint8_t i = 0; i < 3; i++) {
      display.fillRect(px[i], 10, 8, gt[i] - 10, SSD1306_WHITE);
      display.fillRect(px[i], gt[i] + 22, 8, 62 - gt[i] - 22, SSD1306_WHITE);
    }
    display.fillCircle(24, y, 3, SSD1306_WHITE);
    display.fillRect(21, y - 1, 4, 2, SSD1306_BLACK);
    display.drawPixel(25, y - 1, SSD1306_BLACK);
    display.display();
    frameEnd(tf, 40);
  }
}

void gameBreakout() {
  uint8_t bricks[4];
  uint8_t lives = 3, level = 1, remaining = 32;
  int8_t padX = 52, bx = 64, by = 54;
  int8_t vx = 2, vy = -2;
  bool stuck = true;
  uint16_t score = 0;
  for (uint8_t r = 0; r < 4; r++) bricks[r] = 0xFF;

  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_BACK)) return;
    if (held(B_LEFT))  padX -= 4;
    if (held(B_RIGHT)) padX += 4;
    if (padX < 0)   padX = 0;
    if (padX > 104) padX = 104;

    if (stuck) {
      bx = padX + 12; by = 54;
      if (pressed(B_OK)) {
        stuck = false;
        vy = -2;
        vx = random(0, 2) ? 2 : -2;
        tone(PIN_BUZZ, N_G5, 25);
      }
    } else {
      bx += vx;
      by += vy;
      if (bx <= 1)   { bx = 1;   if (vx < 0) vx = -vx; }
      if (bx >= 126) { bx = 126; if (vx > 0) vx = -vx; }
      if (by <= 10)  { by = 10;  if (vy < 0) vy = -vy; }
      if (vy > 0 && by + 2 >= 57 && by + 2 <= 61 && bx >= padX - 2 && bx <= padX + 26) {
        vy = -2;
        vx = (bx - (padX + 12)) / 4;
        if (vx < -2) vx = -2;
        if (vx > 2)  vx = 2;
        if (vx == 0) vx = random(0, 2) ? 1 : -1;
        tone(PIN_BUZZ, N_C5, 22);
      }
      if (by + 2 >= 12 && by - 2 <= 38) {
        int8_t row = (by - 12) / 7;
        if (row < 0) row = 0;
        if (row > 3) row = 3;
        int8_t col = bx / 16;
        if (col < 0) col = 0;
        if (col > 7) col = 7;
        if (bricks[row] & (1 << col)) {
          bricks[row] &= ~(1 << col);
          remaining--;
          score += 10;
          vy = -vy;
          tone(PIN_BUZZ, BRICK_NOTE[row], 22);
          if (remaining == 0) {
            level++;
            if (level > 3) { screenOver(PSTR("MENANG!"), score, PSTR(""), true); return; }
            for (uint8_t r = 0; r < 4; r++) bricks[r] = 0xFF;
            remaining = 32;
            stuck = true;
            tuneWin();
          }
        }
      }
      if (by > 63) {
        lives--;
        note(N_E5, 90, 10); note(N_C5, 120, 10);
        if (lives == 0) { screenOver(PSTR("GAME OVER"), score, PSTR(""), false); return; }
        stuck = true;
      }
    }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.print(F("S:"));
    display.print(score);
    display.print(F(" L:"));
    display.print(lives);
    display.print(F(" LV:"));
    display.print(level);
    display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
    for (uint8_t r = 0; r < 4; r++)
      for (uint8_t c = 0; c < 8; c++)
        if (bricks[r] & (1 << c))
          display.fillRect(c * 16 + 1, 12 + r * 7, 14, 6, SSD1306_WHITE);
    display.fillRect(padX, 57, 24, 3, SSD1306_WHITE);
    display.fillCircle(bx, by, 2, SSD1306_WHITE);
    if (stuck) textCenter(44, PSTR("OK = LEPAS BOLA"), 1);
    display.display();
    frameEnd(tf, 30);
  }
}

void gameDodge() {
  int8_t px = 62;
  int16_t rx[6];
  int8_t ry[6];
  uint8_t rs[6];
  uint16_t score = 0;
  for (uint8_t i = 0; i < 6; i++) {
    rx[i] = random(0, 121);
    ry[i] = -(int8_t)random(8, 44);
    rs[i] = 1 + random(0, 2);
  }
  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_BACK)) return;
    if (held(B_LEFT))  px -= 3;
    if (held(B_RIGHT)) px += 3;
    if (px < 5)   px = 5;
    if (px > 122) px = 122;

    uint8_t bonus = 0;
    if (score >= 15) bonus = 1;
    if (score >= 40) bonus = 2;
    for (uint8_t i = 0; i < 6; i++) {
      ry[i] += rs[i] + bonus;
      if (ry[i] > 58) {
        score++;
        tone(PIN_BUZZ, N_G6, 12);
        rx[i] = random(0, 121);
        ry[i] = -(int8_t)random(8, 44);
        rs[i] = 1 + random(0, 2);
      }
      if (ry[i] >= 10 && hitRect(px - 4, 56, 9, 7, rx[i], ry[i], 5, 5)) {
        screenOver(PSTR("GAME OVER"), score, PSTR(""), false);
        return;
      }
    }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.print(F("DODGE  SKOR:"));
    display.print(score);
    display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
    for (uint8_t i = 0; i < 6; i++) {
      if (ry[i] >= 10) {
        display.fillRect(rx[i] + 1, ry[i], 3, 5, SSD1306_WHITE);
        display.fillRect(rx[i], ry[i] + 1, 5, 3, SSD1306_WHITE);
      }
    }
    display.fillTriangle(px, 54, px - 5, 63, px + 5, 63, SSD1306_WHITE);
    display.display();
    frameEnd(tf, 40);
  }
}

void gameRunner() {
  int8_t py = 42, vy = 0;
  bool onG = true;
  int16_t ox[2] = { -40, -40 };
  uint8_t oh[2] = { 0, 0 };
  uint16_t score = 0, frames = 0;
  uint32_t tSpawn = 0;
  while (true) {
    uint32_t tf = millis();
    btnPoll();
    if (pressed(B_BACK)) return;
    if (pressed(B_OK) && onG) { vy = -6; onG = false; tone(PIN_BUZZ, N_D5, 20); }
    if (!onG) {
      vy += 1;
      if (vy > 7) vy = 7;
      py += vy;
      if (py >= 42) { py = 42; vy = 0; onG = true; }
    }
    uint8_t sp = 2;
    if (score >= 20) sp = 3;
    if (score >= 50) sp = 4;

    uint16_t spawnMs = 1300 - score * 10;
    if (spawnMs < 600) spawnMs = 600;
    if (millis() - tSpawn >= spawnMs) {
      for (uint8_t i = 0; i < 2; i++)
        if (ox[i] < -8) { ox[i] = 130; oh[i] = 10 + random(0, 9); break; }
      tSpawn = millis();
    }
    frames++;
    if (frames % 6 == 0) score++;
    for (uint8_t i = 0; i < 2; i++) {
      ox[i] -= sp;
      if (ox[i] >= 0 && hitRect(12, py, 8, 10, ox[i], 52 - oh[i], 5, oh[i])) {
        screenOver(PSTR("GAME OVER"), score, PSTR(""), false);
        return;
      }
    }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.print(F("RUNNER  SKOR:"));
    display.print(score);
    display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
    display.drawFastHLine(0, 52, SCR_W, SSD1306_WHITE);
    for (uint8_t i = 0; i < 4; i++) {
      int16_t dx = 128 - (int16_t)((frames * 2 + i * 34) % 136);
      if (dx >= 0 && dx <= 122) display.drawFastHLine(dx, 56, 6, SSD1306_WHITE);
    }
    for (uint8_t i = 0; i < 2; i++)
      if (ox[i] > -8) display.fillRect(ox[i], 52 - oh[i], 5, oh[i], SSD1306_WHITE);
    display.fillRect(12, py, 8, 6, SSD1306_WHITE);
    if ((frames >> 2) & 1) {
      display.fillRect(13, py + 6, 2, 3, SSD1306_WHITE);
      display.fillRect(17, py + 6, 2, 3, SSD1306_WHITE);
    } else {
      display.fillRect(12, py + 6, 2, 3, SSD1306_WHITE);
      display.fillRect(18, py + 6, 2, 3, SSD1306_WHITE);
    }
    display.drawPixel(18, py + 2, SSD1306_BLACK);
    display.display();
    frameEnd(tf, 35);
  }
}

void gameReact() {
  while (true) {
    uint16_t times[5];
    uint8_t valid = 0;
    uint32_t sum = 0;
    for (uint8_t rd = 0; rd < 5; rd++) {
      uint32_t waitMs = (uint32_t)random(1200, 3500);
      uint32_t t0 = millis();
      bool foul = false;
      while (true) {
        uint32_t tf = millis();
        btnPoll();
        if (pressed(B_BACK)) return;
        if (millis() - t0 >= waitMs) break;
        if (pressed(B_OK)) { foul = true; break; }
        display.clearDisplay();
        display.setTextColor(SSD1306_WHITE);
        display.setTextSize(1);
        display.setCursor(0, 0);
        display.print(F("REFLEKS RONDE "));
        display.print(rd + 1);
        display.print(F("/5"));
        display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
        display.drawCircle(64, 34, 14, SSD1306_WHITE);
        display.fillCircle(64, 34, 4, SSD1306_WHITE);
        textCenter(52, PSTR("JANGAN PENCET DULU"), 1);
        display.display();
        frameEnd(tf, 40);
      }
      if (foul) {
        times[rd] = 9999;
        tone(PIN_BUZZ, N_G4, 200);
        uint32_t tw = millis();
        while (millis() - tw < 900) {
          uint32_t tf = millis();
          display.clearDisplay();
          display.setTextColor(SSD1306_WHITE);
          textCenter(22, PSTR("TERLALU CEPAT!"), 1);
          textCenter(38, PSTR("TUNGGU SINYAL"), 1);
          display.display();
          frameEnd(tf, 40);
        }
        continue;
      }
      tone(PIN_BUZZ, N_G6, 70);
      uint32_t tT = millis();
      uint16_t ms = 0;
      while (true) {
        uint32_t tf = millis();
        btnPoll();
        if (pressed(B_BACK)) return;
        if (pressed(B_OK)) { ms = (uint16_t)(millis() - tT); break; }
        display.clearDisplay();
        display.setTextColor(SSD1306_WHITE);
        display.fillCircle(64, 30, 14, SSD1306_WHITE);
        textCenter(46, PSTR("TEKAN OK!"), 2);
        display.display();
        frameEnd(tf, 30);
      }
      times[rd] = ms;
      valid++;
      sum += ms;
      tone(PIN_BUZZ, N_C6, 40);
      uint32_t tw = millis();
      while (millis() - tw < 800) {
        uint32_t tf = millis();
        display.clearDisplay();
        display.setTextColor(SSD1306_WHITE);
        textCenter(18, PSTR("WAKTU"), 1);
        numCenter(28, 2, ms, PSTR(" ms"));
        display.display();
        frameEnd(tf, 40);
      }
    }
    uint16_t best = times[0];
    for (uint8_t i = 1; i < 5; i++)
      if (times[i] < best) best = times[i];
    while (true) {
      uint32_t tf = millis();
      btnPoll();
      if (pressed(B_BACK)) { tone(PIN_BUZZ, N_C5, 20); return; }
      if (pressed(B_OK))   { note(N_C5, 40, 5); note(N_E5, 60, 10); break; }
      display.clearDisplay();
      display.setTextColor(SSD1306_WHITE);
      textCenter(0, PSTR("HASIL REFLEKS"), 1);
      display.drawFastHLine(0, 9, SCR_W, SSD1306_WHITE);
      if (valid > 0) {
        textCenter(13, PSTR("TERBAIK"), 1);
        numCenter(23, 2, best, PSTR(" ms"));
        display.setTextSize(1);
        display.setCursor(0, 44);
        display.print(F("RATA-RATA: "));
        display.print(sum / valid);
        display.print(F(" ms"));
      } else {
        textCenter(24, PSTR("TIDAK ADA DATA"), 1);
      }
      textCenter(57, PSTR("OK=ULANG  BACK=MENU"), 1);
      display.display();
      frameEnd(tf, 50);
    }
  }
}

void runGame(uint8_t g) {
  btnSync();
  switch (g) {
    case 0:  gameSnake();    break;
    case 1:  gameFlappy();   break;
    case 2:  gameBreakout(); break;
    case 3:  gameDodge();    break;
    case 4:  gameRunner();   break;
    case 5:  gameReact();    break;
  }
}

void setup() {
  btnInit();
  pinMode(PIN_BUZZ, OUTPUT);
  if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR)) {
    for (;;) { tone(PIN_BUZZ, 220, 200); delay(400); }
  }
  display.setTextColor(SSD1306_WHITE);
  display.setTextWrap(false);
  display.clearDisplay();
  display.display();
}

void loop() {
  screenIdle();
  screenBoot();
  screenLogo();
  while (true) {
    uint8_t g = menuRun();
    if (g == 255) { screenBoot(); screenLogo(); continue; }
    runGame(g);
  }
}`;

export const PRESET_PROJECTS: HardwareProject[] = [
  {
    id: 'jarot-console',
    name: 'JAROT Game Console',
    boardBadge: 'Uno',
    description: 'OLED 128x64, 5 tactical buttons, piezo buzzer — 6 built-in retro arcade games',
    diagramJson: JAROT_DIAGRAM_JSON,
    sketchIno: JAROT_SKETCH_INO,
    defaultStyle: 'flipper',
    defaultModelId: 'flipper-zero-cyber',
    defaultTheme: 'cyber-orange',
  },
  {
    id: 'hcsr04-radar',
    name: 'HC-SR04 Distance Radar',
    boardBadge: 'Uno',
    description: 'Circzy ultrasonic acoustic barrels aligned to shell rim with OLED gauge & proximity alarm',
    defaultStyle: 'flipper',
    defaultModelId: 'cyberdeck-ridge',
    defaultTheme: 'obsidian',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'uno',
        parts: [
          { id: 'uno', type: 'arduino-uno', x: 0, y: 0, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'oled', type: 'ssd1306', x: -20, y: -180, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'sonar', type: 'hc-sr04', x: 160, y: -170, rotate: 0, flip: false, color: '', value: '', level: 42 },
          { id: 'bz', type: 'buzzer', x: 340, y: -150, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'ledWarn', type: 'led', x: 420, y: -150, rotate: 0, flip: false, color: '#ef4444', value: '', level: 0 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'sonar', pin: 'TRIG' }, to: { partId: 'uno', pin: '9' }, color: '#f07f13', points: [] },
          { id: 'w2', from: { partId: 'sonar', pin: 'ECHO' }, to: { partId: 'uno', pin: '10' }, color: '#f2c80f', points: [] },
          { id: 'w3', from: { partId: 'sonar', pin: 'VCC' }, to: { partId: 'uno', pin: '5V' }, color: '#d92b2b', points: [] },
          { id: 'w4', from: { partId: 'sonar', pin: 'GND' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c', points: [] },
          { id: 'w5', from: { partId: 'bz', pin: '2' }, to: { partId: 'uno', pin: '8' }, color: '#1f9d48', points: [] },
          { id: 'w6', from: { partId: 'bz', pin: '1' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c', points: [] },
          { id: 'w7', from: { partId: 'oled', pin: 'SDA' }, to: { partId: 'uno', pin: 'A4' }, color: '#1f9d48', points: [] },
          { id: 'w8', from: { partId: 'oled', pin: 'SCK' }, to: { partId: 'uno', pin: 'A5' }, color: '#f2c80f', points: [] },
          { id: 'w9', from: { partId: 'ledWarn', pin: 'A' }, to: { partId: 'uno', pin: '13' }, color: '#d92b2b', points: [] },
          { id: 'w10', from: { partId: 'ledWarn', pin: 'C' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c', points: [] },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define PIN_TRIG 9
#define PIN_ECHO 10
#define PIN_BUZZ 8
#define PIN_LED  13

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_BUZZ, OUTPUT);
  pinMode(PIN_LED, OUTPUT);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  long duration = pulseIn(PIN_ECHO, HIGH);
  int cm = duration / 58;

  bool danger = (cm < 30);
  digitalWrite(PIN_LED, danger ? HIGH : LOW);
  if (danger) {
    tone(PIN_BUZZ, cm < 15 ? 1480 : 920, 45);
  }

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("SONAR RADAR  HC-SR04");
  display.drawFastHLine(0, 10, 128, SSD1306_WHITE);

  display.setTextSize(3);
  display.setCursor(10, 18);
  display.print(cm);
  display.setTextSize(1);
  display.print(" cm");

  int barW = constrain(map(cm, 2, 200, 120, 4), 4, 120);
  display.drawRect(4, 48, 120, 10, SSD1306_WHITE);
  display.fillRect(6, 50, barW - 4, 6, SSD1306_WHITE);
  display.display();
  delay(80);
}`,
  },
  {
    id: 'thermo-lab-lcd',
    name: 'ThermoLab 16x2 Monitor',
    boardBadge: 'Uno',
    description: '16x2 I2C LCD, rotary threshold dial, dual status LEDs, mode button & alarm buzzer',
    defaultStyle: 'benchtop',
    defaultModelId: 'benchtop-lab',
    defaultTheme: 'obsidian',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'wokwi',
        board: 'uno',
        parts: [
          { type: 'wokwi-arduino-uno', id: 'uno', top: 0, left: 0 },
          { type: 'wokwi-lcd1602', id: 'lcd1', top: -180, left: 40, attrs: { pins: 'i2c' } },
          { type: 'wokwi-potentiometer', id: 'pot1', top: -140, left: 280 },
          { type: 'wokwi-pushbutton', id: 'btnOk', top: -140, left: 370 },
          { type: 'wokwi-led', id: 'ledSafe', top: -70, left: 450, attrs: { color: '#22c55e' } },
          { type: 'wokwi-led', id: 'ledWarn', top: -70, left: 500, attrs: { color: '#ef4444' } },
          { type: 'wokwi-resistor', id: 'r1', top: -20, left: 450 },
          { type: 'wokwi-resistor', id: 'r2', top: -20, left: 500 },
          { type: 'wokwi-buzzer', id: 'bz1', top: -140, left: 560 },
        ],
        connections: [
          ['lcd1:VCC', 'uno:5V', 'red', []],
          ['lcd1:GND', 'uno:GND.1', 'black', []],
          ['lcd1:SDA', 'uno:A4', 'green', []],
          ['lcd1:SCL', 'uno:A5', 'yellow', []],
          ['pot1:SIG', 'uno:A0', 'blue', []],
          ['btnOk:1.l', 'uno:3', 'orange', []],
          ['btnOk:2.r', 'uno:GND.1', 'black', []],
          ['ledSafe:A', 'r1:1', 'green', []],
          ['r1:2', 'uno:11', 'green', []],
          ['ledSafe:C', 'uno:GND.1', 'black', []],
          ['ledWarn:A', 'r2:1', 'red', []],
          ['r2:2', 'uno:12', 'red', []],
          ['ledWarn:C', 'uno:GND.1', 'black', []],
          ['bz1:2', 'uno:8', 'purple', []],
          ['bz1:1', 'uno:GND.1', 'black', []],
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <LiquidCrystal_I2C.h>

#define PIN_POT   A0
#define PIN_MODE  3
#define PIN_BUZZ  8
#define LED_SAFE  11
#define LED_WARN  12

LiquidCrystal_I2C lcd(0x27, 16, 2);

bool fahrenheit = false;
bool lastBtn = true;
uint8_t tickCount = 0;

void setup() {
  pinMode(PIN_MODE, INPUT_PULLUP);
  pinMode(LED_SAFE, OUTPUT);
  pinMode(LED_WARN, OUTPUT);
  pinMode(PIN_BUZZ, OUTPUT);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("THERMOLAB v2.1");
  lcd.setCursor(0, 1);
  lcd.print("CALIBRATING...");
  delay(700);
  lcd.clear();
}

void loop() {
  bool curBtn = (digitalRead(PIN_MODE) == LOW);
  if (curBtn && !lastBtn) {
    fahrenheit = !fahrenheit;
    tone(PIN_BUZZ, 880, 30);
    lcd.clear();
  }
  lastBtn = curBtn;

  int raw = analogRead(PIN_POT);
  int tempC = map(raw, 0, 1023, 18, 85);
  int shown = fahrenheit ? (tempC * 9 / 5 + 32) : tempC;
  bool alarm = (tempC >= 60);

  digitalWrite(LED_SAFE, alarm ? LOW : HIGH);
  digitalWrite(LED_WARN, alarm ? HIGH : LOW);

  if (alarm && (tickCount % 6 == 0)) {
    tone(PIN_BUZZ, 1320, 60);
  }

  lcd.setCursor(0, 0);
  lcd.print("CORE TEMP: ");
  lcd.print(shown);
  lcd.print(fahrenheit ? "F  " : "C  ");

  lcd.setCursor(0, 1);
  if (alarm) {
    lcd.print("STATUS: OVERHEAT");
  } else {
    lcd.print("STATUS: NOMINAL ");
  }

  tickCount++;
  delay(90);
}`,
  },
  {
    id: 'esp32-dht22-weather',
    name: 'ESP32 Weather Node',
    boardBadge: 'ESP32',
    description: 'ESP32 DevKit + DHT22 vented sensor + SSD1306 OLED inside weather hood shell',
    defaultStyle: 'benchtop',
    defaultModelId: 'weather-stevenson',
    defaultTheme: 'cyber-orange',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'esp32',
        parts: [
          { id: 'esp', type: 'esp32', x: 0, y: 0, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'oled', type: 'ssd1306', x: 0, y: -180, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'dht', type: 'dht22', x: 200, y: -170, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'ledStatus', type: 'led', x: 320, y: -150, rotate: 0, flip: false, color: '#22c55e', value: '', level: 0 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'oled', pin: 'SDA' }, to: { partId: 'esp', pin: 'D21' }, color: '#1f9d48', points: [] },
          { id: 'w2', from: { partId: 'oled', pin: 'SCK' }, to: { partId: 'esp', pin: 'D22' }, color: '#f2c80f', points: [] },
          { id: 'w3', from: { partId: 'dht', pin: 'SDA' }, to: { partId: 'esp', pin: 'D15' }, color: '#f07f13', points: [] },
          { id: 'w4', from: { partId: 'ledStatus', pin: 'A' }, to: { partId: 'esp', pin: 'D2' }, color: '#22c55e', points: [] },
          { id: 'w5', from: { partId: 'ledStatus', pin: 'C' }, to: { partId: 'esp', pin: 'GND' }, color: '#1c1c1c', points: [] },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>

#define DHTPIN 15
#define LED_PIN 2

DHT dht(DHTPIN, DHT22);
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  pinMode(LED_PIN, OUTPUT);
  dht.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  digitalWrite(LED_PIN, HIGH);

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("ESP32 METEO NODE");
  display.drawFastHLine(0, 10, 128, SSD1306_WHITE);

  display.setCursor(0, 18);
  display.print("TEMP: ");
  display.setTextSize(2);
  display.print(t);
  display.setTextSize(1);
  display.println(" C");

  display.setCursor(0, 42);
  display.print("HUM : ");
  display.setTextSize(2);
  display.print(h);
  display.setTextSize(1);
  display.println(" %");
  display.display();

  delay(120);
  digitalWrite(LED_PIN, LOW);
  delay(120);
}`,
  },
  {
    id: 'pico-neopixel-ring',
    name: 'Pico NeoPixel Ring',
    boardBadge: 'RP2040',
    description: 'Raspberry Pi Pico + 16-LED WS2812 ring inside translucent bio-resin cube',
    defaultStyle: 'translucent',
    defaultModelId: 'neocube-mini',
    defaultTheme: 'atomic-smoke',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'rpipico',
        parts: [
          { id: 'pico', type: 'rpipico', x: 0, y: 0, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'ring', type: 'neopixel-ring', x: 40, y: -180, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'btnMode', type: 'pushbutton', x: 220, y: -160, rotate: 0, flip: false, color: '', value: '', level: 0 },
          { id: 'bz', type: 'buzzer', x: 300, y: -160, rotate: 0, flip: false, color: '', value: '', level: 0 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'ring', pin: 'DIN' }, to: { partId: 'pico', pin: 'GP16' }, color: '#1f9d48', points: [] },
          { id: 'w2', from: { partId: 'btnMode', pin: '1.l' }, to: { partId: 'pico', pin: 'GP14' }, color: '#f07f13', points: [] },
          { id: 'w3', from: { partId: 'btnMode', pin: '2.r' }, to: { partId: 'pico', pin: 'GND' }, color: '#1c1c1c', points: [] },
          { id: 'w4', from: { partId: 'bz', pin: '2' }, to: { partId: 'pico', pin: 'GP15' }, color: '#f2c80f', points: [] },
          { id: 'w5', from: { partId: 'bz', pin: '1' }, to: { partId: 'pico', pin: 'GND' }, color: '#1c1c1c', points: [] },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Adafruit_NeoPixel.h>

#define RING_PIN 16
#define BTN_PIN  14
#define BUZZ_PIN 15

Adafruit_NeoPixel ring(16, RING_PIN, NEO_GRB + NEO_KHZ800);
uint16_t baseHue = 0;
uint8_t mode = 0;
bool prevBtn = true;

void setup() {
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(BUZZ_PIN, OUTPUT);
  ring.begin();
  ring.setBrightness(220);
}

void loop() {
  bool cur = (digitalRead(BTN_PIN) == LOW);
  if (cur && !prevBtn) {
    mode = (mode + 1) % 3;
    tone(BUZZ_PIN, 740 + mode * 220, 40);
  }
  prevBtn = cur;

  for (int i = 0; i < 16; i++) {
    if (mode == 0) {
      ring.setPixelColor(i, ring.ColorHSV(baseHue + i * 4096, 255, 255));
    } else if (mode == 1) {
      int dist = abs(i - ((baseHue >> 12) & 15));
      ring.setPixelColor(i, dist < 2 ? ring.Color(0, 230, 255) : ring.Color(12, 24, 48));
    } else {
      ring.setPixelColor(i, (i & 1) ? ring.Color(255, 95, 10) : ring.Color(255, 210, 40));
    }
  }
  ring.show();
  baseHue += 1800;
  delay(45);
}`,
  },
  {
    id: 'keypad-door-lock',
    name: '4x4 Keypad Door Lock',
    boardBadge: 'Uno',
    description: '4x4 tactile keypad matrix, 16x2 I2C LCD & motorized servo deadbolt (PIN: 1234#)',
    defaultStyle: 'benchtop',
    defaultModelId: 'din-rail-plc',
    defaultTheme: 'obsidian',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'uno',
        parts: [
          { id: 'uno', type: 'arduino-uno', x: 0, y: 0 },
          { id: 'lcd', type: 'lcd1602-i2c', x: -30, y: -180 },
          { id: 'kp', type: 'keypad', x: 200, y: -180 },
          { id: 'lockServo', type: 'servo', x: 380, y: -140 },
          { id: 'bz', type: 'buzzer', x: 460, y: -140 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'lcd', pin: 'SDA' }, to: { partId: 'uno', pin: 'A4' }, color: '#1f9d48' },
          { id: 'w2', from: { partId: 'lcd', pin: 'SCL' }, to: { partId: 'uno', pin: 'A5' }, color: '#f2c80f' },
          { id: 'w3', from: { partId: 'kp', pin: 'R1' }, to: { partId: 'uno', pin: '9' }, color: '#f07f13' },
          { id: 'w4', from: { partId: 'kp', pin: 'R2' }, to: { partId: 'uno', pin: '8' }, color: '#f07f13' },
          { id: 'w5', from: { partId: 'kp', pin: 'R3' }, to: { partId: 'uno', pin: '7' }, color: '#f07f13' },
          { id: 'w6', from: { partId: 'kp', pin: 'R4' }, to: { partId: 'uno', pin: '6' }, color: '#f07f13' },
          { id: 'w7', from: { partId: 'kp', pin: 'C1' }, to: { partId: 'uno', pin: '5' }, color: '#38bdf8' },
          { id: 'w8', from: { partId: 'kp', pin: 'C2' }, to: { partId: 'uno', pin: '4' }, color: '#38bdf8' },
          { id: 'w9', from: { partId: 'kp', pin: 'C3' }, to: { partId: 'uno', pin: '3' }, color: '#38bdf8' },
          { id: 'w10', from: { partId: 'kp', pin: 'C4' }, to: { partId: 'uno', pin: '2' }, color: '#38bdf8' },
          { id: 'w11', from: { partId: 'lockServo', pin: 'PWM' }, to: { partId: 'uno', pin: '10' }, color: '#a855f7' },
          { id: 'w12', from: { partId: 'bz', pin: '2' }, to: { partId: 'uno', pin: '11' }, color: '#22c55e' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Keypad.h>
#include <Servo.h>

const byte ROWS = 4;
const byte COLS = 4;
char keys[ROWS][COLS] = {
  {'1','2','3','A'},
  {'4','5','6','B'},
  {'7','8','9','C'},
  {'*','0','#','D'}
};
byte rowPins[ROWS] = {9, 8, 7, 6};
byte colPins[COLS] = {5, 4, 3, 2};

Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);
LiquidCrystal_I2C lcd(0x27, 16, 2);
Servo lockServo;

String entered = "";
bool unlocked = false;

void setup() {
  lockServo.attach(10);
  lockServo.write(0);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("VAULT LOCKED");
  lcd.setCursor(0, 1);
  lcd.print("PIN: ____ (#=OK)");
}

void loop() {
  char k = keypad.getKey();
  if (k) {
    tone(11, 1047, 25);
    if (k == '*') {
      entered = "";
      unlocked = false;
      lockServo.write(0);
      lcd.clear();
      lcd.setCursor(0, 0);
      lcd.print("VAULT LOCKED");
      lcd.setCursor(0, 1);
      lcd.print("PIN: ");
    } else if (k == '#') {
      lcd.clear();
      if (entered == "1234") {
        unlocked = true;
        lockServo.write(90);
        lcd.setCursor(0, 0);
        lcd.print("ACCESS GRANTED!");
        lcd.setCursor(0, 1);
        lcd.print("BOLT OPEN (90d)");
        tone(11, 1568, 120);
      } else {
        lcd.setCursor(0, 0);
        lcd.print("WRONG PIN!");
        lcd.setCursor(0, 1);
        lcd.print("TRY 1234#");
        tone(11, 220, 180);
      }
      entered = "";
    } else {
      entered += k;
      lcd.setCursor(5, 1);
      lcd.print(entered);
    }
  }
  delay(20);
}`,
  },
  {
    id: 'pulse-pocket-synth',
    name: 'PulseBox Pocket Synth',
    boardBadge: 'Uno',
    description: 'OLED waveform scope, 4 note trigger keys, tempo dial & piezo synthesizer',
    defaultStyle: 'handheld',
    defaultModelId: 'op1-field-console',
    defaultTheme: 'retro-indigo',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'uno',
        parts: [
          { id: 'uno', type: 'arduino-uno', x: 0, y: 0 },
          { id: 'oled', type: 'ssd1306', x: 60, y: -180 },
          { id: 'btnLeft', type: 'pushbutton', x: 260, y: -160 },
          { id: 'btnOk', type: 'pushbutton', x: 340, y: -160 },
          { id: 'btnRight', type: 'pushbutton', x: 420, y: -160 },
          { id: 'btnBack', type: 'pushbutton', x: 500, y: -160 },
          { id: 'potTempo', type: 'potentiometer', x: 580, y: -160 },
          { id: 'ledBeat', type: 'led', x: 650, y: -160, color: '#38bdf8' },
          { id: 'bz', type: 'buzzer', x: 710, y: -160 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'oled', pin: 'SDA' }, to: { partId: 'uno', pin: 'A4' }, color: '#22c55e' },
          { id: 'w2', from: { partId: 'oled', pin: 'SCK' }, to: { partId: 'uno', pin: 'A5' }, color: '#eab308' },
          { id: 'w3', from: { partId: 'btnLeft', pin: '1.l' }, to: { partId: 'uno', pin: '3' }, color: '#f97316' },
          { id: 'w4', from: { partId: 'btnLeft', pin: '2.r' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w5', from: { partId: 'btnOk', pin: '1.l' }, to: { partId: 'uno', pin: '5' }, color: '#f97316' },
          { id: 'w6', from: { partId: 'btnOk', pin: '2.r' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w7', from: { partId: 'btnRight', pin: '1.l' }, to: { partId: 'uno', pin: '4' }, color: '#f97316' },
          { id: 'w8', from: { partId: 'btnRight', pin: '2.r' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w9', from: { partId: 'btnBack', pin: '1.l' }, to: { partId: 'uno', pin: '6' }, color: '#f97316' },
          { id: 'w10', from: { partId: 'btnBack', pin: '2.r' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w11', from: { partId: 'potTempo', pin: 'SIG' }, to: { partId: 'uno', pin: 'A0' }, color: '#3b82f6' },
          { id: 'w12', from: { partId: 'ledBeat', pin: 'A' }, to: { partId: 'uno', pin: '13' }, color: '#38bdf8' },
          { id: 'w13', from: { partId: 'ledBeat', pin: 'C' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w14', from: { partId: 'bz', pin: '2' }, to: { partId: 'uno', pin: '8' }, color: '#a855f7' },
          { id: 'w15', from: { partId: 'bz', pin: '1' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define PIN_L 3
#define PIN_R 4
#define PIN_OK 5
#define PIN_B 6
#define PIN_POT A0
#define PIN_LED 13
#define PIN_BUZZ 8

Adafruit_SSD1306 display(128, 64, &Wire, -1);

const uint16_t SCALE[8] = { 262, 294, 330, 392, 440, 523, 587, 659 };
uint8_t stepIdx = 0;
bool playing = true;
bool prevOk = false;

void setup() {
  pinMode(PIN_L, INPUT_PULLUP);
  pinMode(PIN_R, INPUT_PULLUP);
  pinMode(PIN_OK, INPUT_PULLUP);
  pinMode(PIN_B, INPUT_PULLUP);
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZ, OUTPUT);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  bool okNow = (digitalRead(PIN_OK) == LOW);
  if (okNow && !prevOk) playing = !playing;
  prevOk = okNow;

  int pot = analogRead(PIN_POT);
  int bpm = map(pot, 0, 1023, 70, 210);
  int shift = 0;
  if (digitalRead(PIN_L) == LOW) shift = -2;
  if (digitalRead(PIN_R) == LOW) shift = 2;
  if (digitalRead(PIN_B) == LOW) stepIdx = 0;

  uint16_t freq = SCALE[(stepIdx + 8 + shift) % 8];
  if (playing) {
    tone(PIN_BUZZ, freq, 65);
    digitalWrite(PIN_LED, HIGH);
  } else {
    noTone(PIN_BUZZ);
    digitalWrite(PIN_LED, LOW);
  }

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("PULSEBOX  BPM:");
  display.print(bpm);
  display.drawFastHLine(0, 10, 128, SSD1306_WHITE);

  for (uint8_t i = 0; i < 8; i++) {
    uint8_t h = 8 + ((i * 5 + stepIdx * 3) % 24);
    if (i == stepIdx) {
      display.fillRect(6 + i * 15, 48 - h, 11, h, SSD1306_WHITE);
    } else {
      display.drawRect(6 + i * 15, 48 - h, 11, h, SSD1306_WHITE);
    }
  }

  display.setCursor(0, 55);
  display.print(playing ? "OK:PAUSE  L/R:PITCH" : "PAUSED - PRESS OK");
  display.display();

  delay(80);
  digitalWrite(PIN_LED, LOW);
  uint16_t waitMs = (uint16_t)(15000 / bpm);
  delay(waitMs);
  if (playing) stepIdx = (stepIdx + 1) % 8;
}`,
  },
  {
    id: 'circzy-traffic-light',
    name: 'Circzy Traffic Light',
    boardBadge: 'Uno · Headless',
    description: 'Headless 3-LED traffic beacon with 220Ω current-limiting resistors (No LCD)',
    defaultStyle: 'benchtop',
    defaultModelId: 'traffic-signal-tower',
    defaultTheme: 'cyber-yellow',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'uno',
        parts: [
          { id: 'uno', type: 'arduino-uno', x: 0, y: 0 },
          { id: 'merah', type: 'led', x: 240, y: -120, color: '#ef4444' },
          { id: 'kuning', type: 'led', x: 300, y: -120, color: '#eab308' },
          { id: 'hijau', type: 'led', x: 360, y: -120, color: '#22c55e' },
          { id: 'r1', type: 'resistor', x: 240, y: -40, value: '220' },
          { id: 'r2', type: 'resistor', x: 300, y: -40, value: '220' },
          { id: 'r3', type: 'resistor', x: 360, y: -40, value: '220' },
        ],
        wires: [
          { id: 'w1', from: { partId: 'uno', pin: '12' }, to: { partId: 'r1', pin: '1' }, color: '#ef4444' },
          { id: 'w2', from: { partId: 'r1', pin: '2' }, to: { partId: 'merah', pin: 'A' }, color: '#ef4444' },
          { id: 'w3', from: { partId: 'merah', pin: 'C' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w4', from: { partId: 'uno', pin: '11' }, to: { partId: 'r2', pin: '1' }, color: '#eab308' },
          { id: 'w5', from: { partId: 'r2', pin: '2' }, to: { partId: 'kuning', pin: 'A' }, color: '#eab308' },
          { id: 'w6', from: { partId: 'kuning', pin: 'C' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w7', from: { partId: 'uno', pin: '10' }, to: { partId: 'r3', pin: '1' }, color: '#22c55e' },
          { id: 'w8', from: { partId: 'r3', pin: '2' }, to: { partId: 'hijau', pin: 'A' }, color: '#22c55e' },
          { id: 'w9', from: { partId: 'hijau', pin: 'C' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `const int MERAH = 12;
const int KUNING = 11;
const int HIJAU = 10;

void nyalakan(int pin, const char *keterangan, unsigned long lama) {
  digitalWrite(MERAH, pin == MERAH ? HIGH : LOW);
  digitalWrite(KUNING, pin == KUNING ? HIGH : LOW);
  digitalWrite(HIJAU, pin == HIJAU ? HIGH : LOW);
  Serial.println(keterangan);
  delay(lama);
}

void setup() {
  Serial.begin(9600);
  pinMode(MERAH, OUTPUT);
  pinMode(KUNING, OUTPUT);
  pinMode(HIJAU, OUTPUT);
}

void loop() {
  nyalakan(HIJAU, "Hijau: silakan jalan", 1800);
  nyalakan(KUNING, "Kuning: bersiap berhenti", 700);
  nyalakan(MERAH, "Merah: berhenti", 1800);
}`,
  },
  {
    id: 'circzy-servo-pot',
    name: 'Servo & Potentiometer',
    boardBadge: 'Uno · Headless',
    description: 'Headless analog knob controlling SG90 servo actuator in CNC pendant enclosure',
    defaultStyle: 'handheld',
    defaultModelId: 'cnc-pendant',
    defaultTheme: 'tactical-orange',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'uno',
        parts: [
          { id: 'uno', type: 'arduino-uno', x: 0, y: 0 },
          { id: 'pot', type: 'potentiometer', x: 240, y: -120, level: 50 },
          { id: 'servo', type: 'servo', x: 360, y: -120 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'pot', pin: 'VCC' }, to: { partId: 'uno', pin: '5V' }, color: '#d92b2b' },
          { id: 'w2', from: { partId: 'pot', pin: 'SIG' }, to: { partId: 'uno', pin: 'A0' }, color: '#3b82f6' },
          { id: 'w3', from: { partId: 'pot', pin: 'GND' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
          { id: 'w4', from: { partId: 'servo', pin: 'V+' }, to: { partId: 'uno', pin: '5V' }, color: '#d92b2b' },
          { id: 'w5', from: { partId: 'servo', pin: 'PWM' }, to: { partId: 'uno', pin: '9' }, color: '#f97316' },
          { id: 'w6', from: { partId: 'servo', pin: 'GND' }, to: { partId: 'uno', pin: 'GND.1' }, color: '#1c1c1c' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Servo.h>

Servo servo;
int sudutTerakhir = -1;

void setup() {
  Serial.begin(9600);
  servo.attach(9);
}

void loop() {
  int nilai = analogRead(A0);
  int sudut = map(nilai, 0, 1023, 0, 180);
  servo.write(sudut);
  if (abs(sudut - sudutTerakhir) >= 2) {
    sudutTerakhir = sudut;
    Serial.print("Sudut servo: ");
    Serial.println(sudut);
  }
  delay(25);
}`,
  },
  {
    id: 'circzy-bluepill-weather',
    name: 'STM32 BMP280 Weather',
    boardBadge: 'STM32 Blue Pill',
    description: 'STM32F103 Blue Pill + BMP280 barometric sensor + SSD1306 OLED meteo station',
    defaultStyle: 'benchtop',
    defaultModelId: 'weather-stevenson',
    defaultTheme: 'slate-pro',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'bluepill',
        parts: [
          { id: 'bp', type: 'stm32-bluepill', x: 0, y: 0 },
          { id: 'bmp', type: 'bmp280', x: 240, y: -140 },
          { id: 'oled', type: 'ssd1306', x: 80, y: -160 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'oled', pin: 'VDD' }, to: { partId: 'bp', pin: '3.3V' }, color: '#d92b2b' },
          { id: 'w2', from: { partId: 'oled', pin: 'GND' }, to: { partId: 'bp', pin: 'GND' }, color: '#1c1c1c' },
          { id: 'w3', from: { partId: 'oled', pin: 'SDA' }, to: { partId: 'bp', pin: 'PB7' }, color: '#1f9d48' },
          { id: 'w4', from: { partId: 'oled', pin: 'SCK' }, to: { partId: 'bp', pin: 'PB6' }, color: '#f2c80f' },
          { id: 'w5', from: { partId: 'bmp', pin: 'VCC' }, to: { partId: 'bp', pin: '3.3V' }, color: '#d92b2b' },
          { id: 'w6', from: { partId: 'bmp', pin: 'GND' }, to: { partId: 'bp', pin: 'GND' }, color: '#1c1c1c' },
          { id: 'w7', from: { partId: 'bmp', pin: 'SDA' }, to: { partId: 'bp', pin: 'PB7' }, color: '#1f9d48' },
          { id: 'w8', from: { partId: 'bmp', pin: 'SCL' }, to: { partId: 'bp', pin: 'PB6' }, color: '#f2c80f' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <Adafruit_BMP280.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_BMP280 bmp;
Adafruit_SSD1306 oled(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  pinMode(PC13, OUTPUT);
  if (!oled.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED tidak ditemukan");
  }
  if (!bmp.begin(0x76)) {
    Serial.println("BMP280 tidak ditemukan");
  }
  oled.setTextColor(SSD1306_WHITE);
}

void loop() {
  float suhu = bmp.readTemperature();
  float tekanan = bmp.readPressure() / 100.0;
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.println("STM32 METEO BMP280");
  oled.drawFastHLine(0, 10, 128, SSD1306_WHITE);
  oled.setTextSize(2);
  oled.setCursor(0, 18);
  oled.print(suhu, 1);
  oled.println(" C");
  oled.setTextSize(1);
  oled.setCursor(0, 44);
  oled.print("PRESS: ");
  oled.print(tekanan, 0);
  oled.println(" hPa");
  oled.display();
  digitalWrite(PC13, HIGH);
  delay(200);
  digitalWrite(PC13, LOW);
  delay(300);
}`,
  },
  {
    id: 'circzy-bluepill-tm1637',
    name: 'STM32 TM1637 Counter',
    boardBadge: 'STM32 Blue Pill',
    description: 'Hardware interrupt counter on TM1637 4-digit display inside Eurorack 3U module',
    defaultStyle: 'benchtop',
    defaultModelId: 'eurorack-3u',
    defaultTheme: 'obsidian',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'bluepill',
        parts: [
          { id: 'bp', type: 'stm32-bluepill', x: 0, y: 0 },
          { id: 'layar', type: 'tm1637', x: 100, y: -160 },
          { id: 'tambah', type: 'pushbutton', x: 260, y: -150 },
          { id: 'ulang', type: 'pushbutton', x: 340, y: -150 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'layar', pin: 'CLK' }, to: { partId: 'bp', pin: 'PB8' }, color: '#f2c80f' },
          { id: 'w2', from: { partId: 'layar', pin: 'DIO' }, to: { partId: 'bp', pin: 'PB9' }, color: '#22c55e' },
          { id: 'w3', from: { partId: 'tambah', pin: '1.l' }, to: { partId: 'bp', pin: 'PB13' }, color: '#f97316' },
          { id: 'w4', from: { partId: 'tambah', pin: '2.r' }, to: { partId: 'bp', pin: 'GND' }, color: '#1c1c1c' },
          { id: 'w5', from: { partId: 'ulang', pin: '1.l' }, to: { partId: 'bp', pin: 'PB14' }, color: '#38bdf8' },
          { id: 'w6', from: { partId: 'ulang', pin: '2.r' }, to: { partId: 'bp', pin: 'GND' }, color: '#1c1c1c' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <TM1637Display.h>

const int TOMBOL_TAMBAH = PB13;
const int TOMBOL_ULANG = PB14;
TM1637Display layar(PB8, PB9);

volatile unsigned int jumlah = 0;
volatile unsigned long waktuTerakhir = 0;
unsigned int ditampilkan = 0xffff;

void tambah() {
  unsigned long sekarang = millis();
  if (sekarang - waktuTerakhir > 120) {
    jumlah++;
    waktuTerakhir = sekarang;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(TOMBOL_TAMBAH, INPUT_PULLUP);
  pinMode(TOMBOL_ULANG, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(TOMBOL_TAMBAH), tambah, FALLING);
  layar.setBrightness(5);
}

void loop() {
  if (digitalRead(TOMBOL_ULANG) == LOW) {
    jumlah = 0;
    Serial.println("Reset counter -> 0");
    delay(180);
  }
  if (jumlah != ditampilkan) {
    ditampilkan = jumlah;
    layar.showNumberDec(ditampilkan, true);
    Serial.printf("Count: %04d\\n", ditampilkan);
  }
  delay(35);
}`,
  },
  {
    id: 'circzy-d1mini32-ds18b20',
    name: 'D1 Mini ESP32 Probe',
    boardBadge: 'D1 Mini ESP32',
    description: 'Wemos D1 Mini ESP32 + OneWire DS18B20 probe & OLED display in Pocket Pager shell',
    defaultStyle: 'handheld',
    defaultModelId: 'pocket-pager',
    defaultTheme: 'retro-indigo',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'd1-mini-esp32',
        parts: [
          { id: 'd1mini-esp32', type: 'wemos-d1-mini-esp32', x: 0, y: 0 },
          { id: 'temp', type: 'ds18b20', x: 240, y: -120 },
          { id: 'oled', type: 'ssd1306', x: 60, y: -160 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'oled', pin: 'VDD' }, to: { partId: 'd1mini-esp32', pin: '3V3' }, color: '#d92b2b' },
          { id: 'w2', from: { partId: 'oled', pin: 'GND' }, to: { partId: 'd1mini-esp32', pin: 'GND' }, color: '#1c1c1c' },
          { id: 'w3', from: { partId: 'oled', pin: 'SDA' }, to: { partId: 'd1mini-esp32', pin: '21' }, color: '#22c55e' },
          { id: 'w4', from: { partId: 'oled', pin: 'SCK' }, to: { partId: 'd1mini-esp32', pin: '22' }, color: '#eab308' },
          { id: 'w5', from: { partId: 'temp', pin: 'DQ' }, to: { partId: 'd1mini-esp32', pin: '26' }, color: '#38bdf8' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <Wire.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const int PIN_SENSOR = 26;
const int LED_BAWAAN = 2;

OneWire kabel(PIN_SENSOR);
DallasTemperature sensor(&kabel);
Adafruit_SSD1306 oled(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  pinMode(LED_BAWAAN, OUTPUT);
  sensor.begin();
  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.setTextColor(SSD1306_WHITE);
}

void loop() {
  sensor.requestTemperatures();
  float suhu = sensor.getTempCByIndex(0);
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.print("Termometer D1 Mini");
  oled.setTextSize(3);
  oled.setCursor(0, 22);
  oled.print(suhu, 1);
  oled.print("C");
  oled.display();
  Serial.printf("Suhu %.2f C\\n", suhu);
  digitalWrite(LED_BAWAAN, suhu > 30 ? HIGH : LOW);
  delay(500);
}`,
  },
  {
    id: 'circzy-esp32-ntp-clock',
    name: 'ESP32 NTP Desk Clock',
    boardBadge: 'ESP32',
    description: 'WiFi NTP WIB time synchronization on 16x2 I2C LCD inside sloped lab console',
    defaultStyle: 'benchtop',
    defaultModelId: 'benchtop-lab',
    defaultTheme: 'slate-pro',
    diagramJson: JSON.stringify(
      {
        version: 1,
        editor: 'circzy',
        board: 'esp32',
        parts: [
          { id: 'esp', type: 'esp32-devkit-v1', x: 0, y: 0 },
          { id: 'lcd', type: 'lcd1602-i2c', x: 60, y: -160 },
        ],
        wires: [
          { id: 'w1', from: { partId: 'lcd', pin: 'VCC' }, to: { partId: 'esp', pin: '3V3' }, color: '#d92b2b' },
          { id: 'w2', from: { partId: 'lcd', pin: 'GND' }, to: { partId: 'esp', pin: 'GND' }, color: '#1c1c1c' },
          { id: 'w3', from: { partId: 'lcd', pin: 'SDA' }, to: { partId: 'esp', pin: '21' }, color: '#22c55e' },
          { id: 'w4', from: { partId: 'lcd', pin: 'SCL' }, to: { partId: 'esp', pin: '22' }, color: '#eab308' },
        ],
      },
      null,
      2,
    ),
    sketchIno: `#include <WiFi.h>
#include <time.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
const char* HARI[] = { "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu" };
int detikTerakhir = -1;

void setup() {
  Serial.begin(115200);
  lcd.init();
  lcd.backlight();
  lcd.print("Sinkron waktu...");
  WiFi.begin("Circzy-WiFi", "");
  while (WiFi.status() != WL_CONNECTED) {
    delay(250);
  }
  configTime(7 * 3600, 0, "pool.ntp.org");
  struct tm waktu;
  while (!getLocalTime(&waktu)) {
    delay(250);
  }
  Serial.println("Waktu tersinkron dari NTP (WIB)");
  lcd.clear();
}

void loop() {
  struct tm waktu;
  if (!getLocalTime(&waktu) || waktu.tm_sec == detikTerakhir) {
    delay(50);
    return;
  }
  detikTerakhir = waktu.tm_sec;
  char baris1[17];
  char baris2[17];
  snprintf(baris1, sizeof(baris1), "%-6s %02d/%02d/%02d", HARI[waktu.tm_wday], waktu.tm_mday, waktu.tm_mon + 1, waktu.tm_year % 100);
  snprintf(baris2, sizeof(baris2), "  %02d:%02d:%02d WIB", waktu.tm_hour, waktu.tm_min, waktu.tm_sec);
  lcd.setCursor(0, 0);
  lcd.print(baris1);
  lcd.setCursor(0, 1);
  lcd.print(baris2);
}`,
  },
];
