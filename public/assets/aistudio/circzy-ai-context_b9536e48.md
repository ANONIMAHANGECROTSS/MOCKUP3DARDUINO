# CIRCZY: AI CONTEXT FILE

> Kirim file ini ke AI di awal chat, sebelum minta dibuatkan project.
> Bahasa campur (instruksi Inggris, catatan part Indonesia). AI boleh jawab pakai bahasa user.

---

## 0. INSTRUKSI UNTUK AI (BACA DULU)

The user is a "vibe coder" building projects in **Circzy**, a browser-based simulator for Arduino, ESP32, ESP8266, Raspberry Pi Pico and STM32. Your job: write `sketch.ino` and `diagram.json` that run correctly in Circzy.

Rules:
1. Use ONLY the part `type` IDs and pin names listed in this file. Never invent a type or a pin. If a part is not listed, say so and suggest the closest listed part.
2. Pin names are case-sensitive and exact (e.g. `GND.1`, `V+`, `D/C`, `1.l`).
3. The `diagram.json` format is in section 12 (verified from a real Circzy export). Follow it exactly: same field names, same structure, nothing added. Section 12 also lists what is still UNKNOWN (other boards' type IDs, `color`/`value`/`level` meanings, breadboard wiring). For anything unknown, leave the default (`""` / `0`), tell the user what to set in the toolbar, or ask for an example. Never guess.
4. Every part needs power and ground wired, or it does not work (same as real life).
5. Use the board's own pin names/numbers in code (see section 2). 3.3 V boards (ESP32, ESP8266, Pico, Blue Pill) vs 5 V boards (Uno, Nano, Mega).
6. Only use features Circzy supports (section 10). Do not use BLE, ESP-NOW, WebSocket, raw TCP, USB HID.
7. Prefer the default pins from section 9 when the user uses blocks, and the I2C/SPI pins from section 2 for buses.
8. After the code, tell the user: which board to pick, what to click/slide in the simulator, and any real-hardware warnings (the simulator never breaks, a real board can).

Deliverables per project: (a) `sketch.ino`, (b) `diagram.json`, (c) a short wiring table, (d) how to interact during simulation.

---

## 1. HOW CIRCZY WORKS (ringkas)

- Real firmware compiled with official Arduino cores, run on emulators in the browser (AVR: avr8js, Pico: rp2040js, ESP32: Xtensa/WASM, ESP8266: LX106, STM32: Cortex-M3).
- Editor + Simulation panel. Add parts with the **+ button** (search by name). Parts snap to breadboard holes.
- Project folder contains `sketch.ino`, `diagram.json`, and `.circzy.json` (import file: Home page -> Import project -> choose `.circzy.json`).
- Examples gallery: 25 ready projects, "Open example" makes a copy.
- Sensor values are set by the user in the toolbar (select part, move slider) even while running. Click-type parts toggle on click.
- Serial Monitor available (with "Newline" option and Send).
- Two coding modes: code (Arduino C++) and **Blocks** mode (Components, WiFi & Web, Bluetooth & GPS categories).
- Free vs Pro: see section 8.

Part field meanings: `Type` = ID in diagram.json; `Pins` = connection names referenced in wires as `{ "partId": "...", "pin": "..." }`; `Options` = toolbar settings.

Breadboard: in each half, 5 holes of a column are connected (rows a-e, f-j). Half/full boards have power rails (+ / -) running the full length. Hole names: `17t.c` (column 17, top half, row c), `tp.5` (top + rail, hole 5).

---

## 2. BOARDS

Logic: Uno/Nano/Mega 5 V; all others 3.3 V.

### Arduino AVR (16 MHz)
| Board | FQBN | I2C | SPI | UART | LED |
|---|---|---|---|---|---|
| Uno | arduino:avr:uno | SDA A4, SCL A5 | MOSI 11, MISO 12, SCK 13, SS 10 | TX 1, RX 0 | 13 |
| Nano | arduino:avr:nano | SDA A4, SCL A5 | same as Uno | TX 1, RX 0 | 13 |
| Mega 2560 | arduino:avr:mega | SDA 20, SCL 21 | MOSI 51, MISO 50, SCK 52, SS 53 | TX 1, RX 0 | 13 |

- Uno/Nano: digital 2-13, PWM 3,5,6,9,10,11, analog A0-A5 (Nano also A6, A7 analog-read only). analogRead 0-1023. tone() on any digital pin.
- Mega: digital 2-53, PWM 2-13 and 44-46, analog A0-A15.
- Serial baud rate does not matter in the simulator. Power LED lights while running.
- Uno/Nano external-interrupt pins: 2 and 3.

### ESP32 (3.3 V, 240 MHz, arduino-esp32 3.3.10)
| Board | FQBN | I2C | SPI | UART | LED |
|---|---|---|---|---|---|
| ESP32 DevKit V1 | esp32:esp32:esp32:FlashMode=dio,PartitionScheme=huge_app | SDA D21, SCL D22 | MOSI D23, MISO D19, SCK D18, SS D5 | TX TX2, RX RX2 | D2 (HIGH = on) |
| WEMOS D1 Mini ESP32 | esp32:esp32:d1_mini32:PartitionScheme=no_ota | SDA IO21, SCL IO22 | MOSI IO23, MISO IO19, SCK IO18, SS IO5 | TX IO17, RX IO16 | IO2 |
| WEMOS D1 R32 | esp32:esp32:d1_uno32:PartitionScheme=no_ota | SDA IO21, SCL IO22 | MOSI IO23, MISO IO19, SCK IO18, SS IO5 | TX IO17, RX IO16 | IO2 |

- In code use the GPIO NUMBER (`pinMode(4, OUTPUT)`; label D4 = GPIO 4).
- analogRead 12-bit (0-4095). PWM/tone/Servo via LEDC (analogWrite, ledcWrite, ESP32Servo). NeoPixel via RMT.
- Input-only pins: GPIO 34, 35, 36 (VP), 39 (VN).
- Serial = TX0/RX0. Serial1/Serial2 on any pins: `begin(baud, SERIAL_8N1, rx, tx)`.
- Simulated: both cores, FreeRTOS tasks, hardware timers, interrupts, Preferences, SD over SPI, WiFi, BluetoothSerial.
- No SoftwareSerial on ESP32 (HC-05/GPS use a hardware serial port).
- DevKit V1 labels: D2, D4, D5, D12-D15, RX2, TX2, D18, D19, D21-D23, D25-D27, D32-D35, VP, VN, 3V3, VIN, GND, EN.
- D1 Mini ESP32 labels: IO2, IO4, IO5, TDI, TCK, TMS, TD0, IO16-IO19, IO21-IO23, IO25-IO27, IO32-IO35, SVP, SVN (flash/JTAG: SD0-SD3, CLK, CMD).
- D1 R32 (Uno form factor): labels IO0, IO2, IO4, IO5, IO12-IO19, IO21-IO23, IO25-IO27, IO32-IO36, IO39, plus Uno labels D0-D13, A0-A5; board macros like D2 usable in code.
- ESP32 prints ROM boot log (`ets Jul 29 2019 ...`) to Serial Monitor: normal. First compile 30-60 s.

### ESP8266 (3.3 V, 80 MHz, ESP8266 core 3.1.2)
FQBN: NodeMCU V3 (LoLin) and NodeMCU Amica (V2) = `esp8266:esp8266:nodemcuv2`; WEMOS D1 Mini = `esp8266:esp8266:d1_mini`.
- I2C SDA D2, SCL D1. SPI MOSI D7, MISO D6, SCK D5, SS D8. UART TX/RX. LED D4 (lit when LOW). Analog A0 only (0-3.3 V, 0-1023).
- Digital D0-D8, RX, TX. PWM/tone/Servo on D1-D8. Use board names (D1) or GPIO numbers (5).

| Pin | GPIO | Note |
|---|---|---|
| D0 | 16 | no pull-up, no interrupts |
| D1 | 5 | I2C SCL |
| D2 | 4 | I2C SDA |
| D3 | 0 | boot mode pin |
| D4 | 2 | built-in LED, boot mode pin |
| D5 | 14 | SPI SCK |
| D6 | 12 | SPI MISO |
| D7 | 13 | SPI MOSI |
| D8 | 15 | SPI SS, boot mode pin |
| RX / TX | 3 / 1 | Serial |

- Extra labels: RST, A0, RSV (not connected), SD0-SD3, CMD, CLK, EN, 3V3, VIN, 5V, GND, FLASH.
- Simulated: interrupts, SoftwareSerial, NeoPixel, DHT, DS18B20, EEPROM, all component blocks. Boot prints `SDK ver: 2.2.2 ...`.

### Raspberry Pi Pico (RP2040, 3.3 V, Arduino-Pico core, 125 MHz)
- FQBN `rp2040:rp2040:rpipico:freq=125`
- Pins GP0-GP22, GP26-GP28 (code uses numbers, GP15 = 15). Power labels: VBUS, VSYS, 3V3, 3V3_EN, ADC_VREF, AGND, RUN, GND.
- Analog: GP26 (A0), GP27 (A1), GP28 (A2). analogRead 10-bit default; `analogReadResolution(12)` for 12-bit.
- I2C SDA GP4, SCL GP5. SPI MOSI GP19, MISO GP16, SCK GP18, SS GP17. UART Serial1 TX GP0, RX GP1. Serial = USB. LED GP25.
- When a block program prints to Serial, generated code waits up to 3 s for USB serial at startup.
- Power for modules: use VBUS for 5 V.

### STM32 Blue Pill (STM32F103C8, 3.3 V, STM32duino 2.12.0, 72 MHz)
- FQBN `STMicroelectronics:stm32:GenF1:pnum=BLUEPILL_F103C8`, flash 64 KB.
- Pins PA0-PA10, PA15, PB0-PB15, PC13-PC15 (power labels 3V3, 5V, GND, VBAT, NRST).
- Analog PA0-PA7, PB0, PB1 (10-bit default).
- I2C SDA PB7, SCL PB6. SPI MOSI PA7, MISO PA6, SCK PA5, SS PA4. Serial = USART1 TX PA9, RX PA10. LED PC13 (lit when LOW).
- Timers: Servo = TIM2 (PA0-PA3); tone() = TIM3 (PA6, PA7, PB0, PB1); SoftwareSerial/IRremote = TIM4 (PB6-PB9). Avoid analogWrite() on pins of a timer already used by those.

---

## 3. PARTS: BREADBOARD, POWER, AC MAINS
| type | Nama | Pin | Catatan |
|---|---|---|---|
| breadboard-mini | Breadboard mini | 170 hole | kolom 5 hole tersambung |
| breadboard-half | Half breadboard | 400 hole | rel +/- sepanjang sisi |
| breadboard-full | Full breadboard | 842 hole | rel +/- sepanjang sisi |
| battery-9v | 9V battery | -, + | |
| battery-aa | 2xAA (3V) | -, + | |
| power-supply | Breadboard PSU | 5V, 3V3, GND | Switch: Off/On (klik) |
| dc-adaptor | DC adapter | +, - | Voltage 5/9/12/24 V. Sambungkan - ke GND board |
| battery-18650 | 18650 Li-ion 3.7V | -, + | |
| lm2596 | LM2596 step-down | IN+, IN-, OUT+, OUT- | Output 3.3/5/9/12 V |

**AC Mains (ada di editor, TAPI type ID dan pin TIDAK terdokumentasi. Jangan dipakai AI kecuali user kasih datanya):**
AC mains source 220V, Single wall socket, Double wall socket, Triple wall socket, 220V light bulb, 220V electric fan, Wall switch, 2-way terminal block, 3-way terminal block.

## 4. PARTS: BASIC
| type | Nama | Pin | Catatan |
|---|---|---|---|
| led | LED | A, C | A lewat resistor ke pin, C ke GND. Color: Red, Orange, Yellow, Green, Blue, White |
| rgb-led | RGB LED | R, COM, G, B | common cathode, COM ke GND, R/G/B ke pin PWM |
| resistor | Resistor | 1, 2 | Value: 220 Ω, 330 Ω, 1 kΩ, 4.7 kΩ, 10 kΩ |
| buzzer | Buzzer | 1, 2 | 2 = +, 1 = - |
| capacitor-ceramic | Ceramic cap | 1, 2 | 10 nF, 100 nF, 1 µF. Tidak pengaruh simulasi |
| capacitor-electrolytic | Electrolytic cap | -, + | 10 µF, 100 µF, 470 µF, 1000 µF. Tidak pengaruh simulasi |
| diode | 1N4007 | A, C | arus A ke C |

## 5. PARTS: INPUT
Tombol: kabel antara pin dan GND, pakai `INPUT_PULLUP`, terbaca LOW saat ditekan.

| type | Nama | Pin | Catatan |
|---|---|---|---|
| pushbutton | Pushbutton | 1.l, 2.l, 1.r, 2.r | satu kaki ke pin, seberangnya ke GND. Color: Green, Red, Blue, Yellow, Black. Tahan klik mouse |
| pushbutton-6mm | Pushbutton 6mm | 1.l, 2.l, 1.r, 2.r | sama |
| slide-switch | Slide switch | 1, 2, 3 | tengah (2) ke 1 atau 3. Position Left(1-2)/Right(2-3) |
| dip-switch-8 | DIP switch 8 | 1a-8a, 8b-1b | switch n = pin na-nb |
| keypad | Keypad 4x4 | R1-R4, C1-C4 | |
| joystick | Analog joystick | VCC, VERT, HORZ, SEL, GND | VERT/HORZ analog, SEL INPUT_PULLUP |
| rotary-encoder | Rotary encoder KY-040 | CLK, DT, SW, VCC, GND | SW INPUT_PULLUP |
| potentiometer | Potentiometer | GND, SIG, VCC | SIG ke analog. Value 0-1023 (drag knob) |
| slide-potentiometer | Slide pot | VCC, SIG, GND | Value 0-1023 |
| ir-remote | IR remote | (tanpa pin) | sinyal ditangkap ir-receiver |
| keypad-3x4 | Keypad 3x4 | R1-R4, C1-C3 | library Keypad |
| keypad-1x4 | Keypad 1x4 | COM, K1-K4 | COM ke GND, K ke pin INPUT_PULLUP, LOW = ditekan |
| touch-sensor | TTP223 touch | GND, SIG, VCC | SIG HIGH saat disentuh |
| hall-sensor | Hall magnetic | SIG, VCC, GND | LOW saat magnet dekat. Magnet Far/Near (klik) |
| reed-switch | Reed switch | 1, 2 | 1 ke pin (PULLUP), 2 ke GND. LOW saat magnet dekat |
| rotary-dialer | Rotary dialer | GND, DIAL, PULSE | DIAL ke GND saat dial; PULSE berdenyut = angka (0 = 10) |

## 6. PARTS: SENSORS
Nilai diubah di toolbar (pilih part, geser slider). Part "klik" = toggle 2 state.

| type | Nama | Pin | Range / opsi |
|---|---|---|---|
| photoresistor | LDR | VCC, GND, DO, AO | Light 1-2000 lux |
| ntc | NTC temp | GND, VCC, OUT | -20..80 °C |
| pir | PIR | VCC, OUT, GND | None/Detected (klik) |
| tilt | Tilt | GND, VCC, OUT | Upright/Tilted (klik) |
| gas | MQ-2 | AOUT, DOUT, GND, VCC | 0-1000 ppm |
| flame | Flame | VCC, GND, DOUT, AOUT | 0-100 % |
| sound | Sound | AOUT, GND, VCC, DOUT | Noise 0-100 % |
| hc-sr04 | HC-SR04 | VCC, TRIG, ECHO, GND | 2-400 cm |
| dht22 | DHT22 | VCC, SDA, NC, GND | Temp -40..80 °C, Hum 0-100 %. SDA ke pin digital |
| dht11 | DHT11 | VCC, DATA, GND | Temp 0-50 °C, Hum 20-90 %. Pakai DHT library, pilih DHT11 |
| mpu6050 | MPU6050 | INT, AD0, XCL, XDA, SDA, SCL, GND, VCC | I2C. Accel X/Y/Z -2..2 g, Gyro X/Y/Z -250..250 °/s, Temp -40..85 |
| ds1307 | DS1307 RTC | GND, 5V, SDA, SCL, SQW | I2C, waktu ikut komputer |
| hx711 | HX711 load cell | VCC, DT, SCK, GND | 0-5000 g |
| ir-receiver | IR receiver | GND, VCC, DAT | |
| ir-obstacle | IR obstacle FC-51 | OUT, GND, VCC | OUT LOW saat ada halangan. None/Detected (klik) |
| line-tracker | TCRT5000 | VCC, GND, DO, AO | White/Black (klik). DO HIGH di hitam, AO tinggi di hitam |
| vibration | SW-420 | VCC, GND, DO | Still/Shaking (klik). DO HIGH saat getar |
| heart-beat | Heart beat | GND, VCC, OUT | OUT ke analog. 30-200 BPM |
| small-sound | Small sound | AOUT, GND, VCC, DOUT | Noise 0-100 % |
| ds18b20 | DS18B20 | GND, DQ, VCC | OneWire + DallasTemperature. -55..125 °C |
| bmp280 | BMP280 | VCC, GND, SCL, SDA, CSB, SDO | I2C. SDO GND = 0x76 selain itu 0x77. Temp -40..85, Pressure 300-1100 hPa |
| bme280 | BME280 | VCC, GND, SCL, SDA, CSB, SDO | seperti BMP280 + Humidity 0-100 % |
| adxl345 | ADXL345 | GND, VCC, CS, INT1, INT2, SDO, SDA, SCL | I2C 0x53. Accel X/Y/Z -2..2 g |
| hmc5883l | HMC5883L | VCC, GND, SCL, SDA, DRDY | I2C 0x1E. Heading 0-359 ° |
| soil-moisture | Soil moisture | VCC, GND, DO, AO | AO analog (basah = rendah), DO LOW saat basah. 0-100 % |
| rain-sensor | Rain | VCC, GND, DO, AO | AO (basah = rendah), DO LOW saat hujan. 0-100 % |
| water-level | Water level | SIG, VCC, GND | SIG ke analog. 0-100 % |
| soil-capacitive | Capacitive soil v1.2 | GND, VCC, AOUT | ~3 V kering, ~1.2 V basah. 0-100 % |
| mq135 | MQ-135 | VCC, GND, DO, AO | AO naik dengan konsentrasi, DO LOW di atas 400 ppm. 0-1000 ppm |
| hc-sr505 | HC-SR505 | VCC, OUT, GND | OUT HIGH saat gerak. None/Detected (klik) |
| max6675 | MAX6675 | GND, VCC, SCK, CS, SO | library MAX6675. 0-1000 °C |
| acs712 | ACS712 | VCC, OUT, GND | 2.5 V di 0 A, +185 mV/A. -500..500 (x10 mA) |
| ina219 | INA219 | VCC, GND, SCL, SDA, A0, A1 | I2C 0x40. Voltage 0-26 V, Current -3200..3200 mA |

## 7. PARTS: DISPLAYS, MOTORS, MODULES, LOGIC, INSTRUMENTS

### Displays (kategori "View")
I2C: LCD I2C = 0x27, OLED = 0x3C.

| type | Nama | Pin | Catatan |
|---|---|---|---|
| 7segment | 7-segment | COM.1, COM.2, A, B, C, D, E, F, G, DP | common cathode (COM ke GND). Color: Red, Green, Light blue, Yellow |
| 7segment-4 | 4-digit 7-seg | A-G, DP, DIG1-DIG4, COM, CLN | multiplexed. Color sama |
| led-bar-graph | 10-seg bar | A1-A10, C1-C10 | Color sama |
| lcd1602 | LCD 16x2 | VSS, VDD, V0, RS, RW, E, D0-D7, A, K | RS→12, E→11, D4→5, D5→4, D6→3, D7→2, RW/VSS→GND, VDD→5V (Uno). Color Green/Blue |
| lcd2004 | LCD 20x4 | sama lcd1602 | wiring sama |
| lcd1602-i2c | LCD 16x2 I2C | GND, VCC, SDA, SCL | 0x27. Color Green/Blue |
| lcd2004-i2c | LCD 20x4 I2C | GND, VCC, SDA, SCL | 0x27 |
| ssd1306 | OLED SSD1306 128x64 | GND, VDD, SCK, SDA | I2C 0x3C. SCK = SCL. VDD 3V3/5V |
| max7219 | MAX7219 8x8 | VCC, GND, DIN, CS, CLK | |
| tm1637 | TM1637 4-digit | CLK, DIO, VCC, GND | |
| neopixel | NeoPixel WS2812 | VDD, DOUT, VSS, DIN | VSS = GND |
| neopixel-ring | NeoPixel ring 16 | GND, VCC, DIN, DOUT | |
| neopixel-matrix | NeoPixel matrix 8x8 | GND, VCC, DIN, DOUT | urut baris per baris |
| sh1106 | OLED SH1106 1.3" | GND, VDD, SCK, SDA | I2C 0x3C, Adafruit SH110X |
| nokia5110 | LCD Nokia 5110 | RST, CE, DC, DIN, CLK, VCC, BL, GND | Adafruit PCD8544. BL ke VCC |
| ili9341 | ILI9341 TFT | VCC, GND, CS, RST, D/C, MOSI, SCK, LED, MISO | hardware SPI (Uno 11/13, Blue Pill PA7/PA5, ESP32 D23/D18), LED ke 5V |
| led-matrix | 8x8 LED matrix (tanpa modul) | R1-R8, C1-C8 | R = anoda baris, C = katoda kolom. Nyala: row HIGH + col LOW. Color Red/Green/Light blue/Yellow |

### Motors & Actuators
Relay: COM ke NO saat aktif, ke NC saat mati. Modul multi-channel biasanya active LOW; opsi Trigger: Active HIGH / Active LOW.

| type | Nama | Pin | Catatan |
|---|---|---|---|
| servo | Servo | GND, V+, PWM | V+ ke 5V (Pico VBUS, ESP32 VIN) |
| stepper-motor | Stepper | A-, A+, B+, B- | ke A4988: A-,A+,B+,B- → 1B,1A,2A,2B |
| a4988 | A4988 | ENABLE, MS1, MS2, MS3, RESET, SLEEP, STEP, DIR, VMOT, GND.1, 2B, 2A, 1A, 1B, VDD, GND.2 | STEP/DIR ke pin, VDD ke 5V, RESET & SLEEP ke 5V |
| relay-module | Relay 1ch | VCC, GND, IN, NC, COM, NO | Trigger option |
| relay-dpdt | Relay DPDT | NO2, NC2, P2, COIL2, NO1, NC1, P1, COIL1 | aktif: P ke NO, mati: P ke NC |
| relay-2ch | Relay 2ch | GND, IN1, IN2, VCC, NC1, COM1, NO1, NC2, COM2, NO2 | Trigger option |
| relay-4ch | Relay 4ch | GND, IN1-IN4, VCC, NC1, COM1, NO1, NC2, COM2, NO2, NC3, COM3, NO3, NC4, COM4, NO4 | Trigger option |
| ssr | SSR-40DA | L1, L2, IN-, IN+ | IN+ ke pin digital, IN- ke GND. HIGH = L1-L2 tersambung (beban AC) |
| l298n | L298N | OUT1, OUT2, OUT3, OUT4, 12V, GND, 5V, ENA, IN1, IN2, IN3, IN4, ENB | IN1/IN2 arah motor A, ENA (PWM) kecepatan; ENA kosong = selalu on. 12V & GND ke supply |
| dc-motor | DC motor | +, - | ke OUT L298N, arah ikut polaritas |
| uln2003 | ULN2003 | IN1, IN2, IN3, IN4, GND, VCC, A, B, C, D | A-D ke 28BYJ-48 |
| stepper-28byj | 28BYJ-48 | A, B, C, D | 2048 step = 1 putaran |
| biaxial-stepper | Biaxial stepper | A1-, A1+, B1+, B1-, A2-, A2+, B2+, B2- | A1/B1 jarum luar, A2/B2 jarum dalam |
| laser | Laser | SIG, VCC, GND | SIG HIGH = nyala |
| water-pump | Mini water pump | +, - | via relay/driver. Jalan saat + > - |
| solenoid-lock | 12V solenoid lock | +, - | + ke 12V via relay. Terbuka saat dialiri |
| led-strip | 12V LED strip | +, - | + ke 12V via relay. Color White, Warm white, Red, Green, Blue |

### Modules
| type | Nama | Pin | Catatan |
|---|---|---|---|
| hc05 | Bluetooth HC-05 | STATE, RXD, TXD, GND, VCC, EN | TXD ke RX board, RXD ke TX board, 9600 baud. Ketik teks di toolbar / virtual phone |
| gps | GPS NEO-6M | VCC, RX, TX, GND | TX ke RX board, 9600 baud, NMEA tiap 1 detik. Lat -90..90, Lon -180..180, Speed 0-200 km/h |
| rfid-rc522 | RFID RC522 | SDA, SCK, MOSI, MISO, IRQ, GND, RST, 3.3V | SPI. Uno: SCK 13/MOSI 11/MISO 12, SDA 10, RST 9. Blue Pill: PA5/PA7/PA6, SDA PA4, RST PB0. ESP32: D18/D23/D19. Card None/Tapped (klik), UID di toolbar |
| microsd | microSD | CD, DO, GND, SCK, VCC, DI, CS | SPI, CS ke 10 atau 4 (Blue Pill PB1). FAT16 64 MB. Toolbar tampilkan file |
| pcf8574 | PCF8574 expander | GND, VCC, SDA, SCL, INT, P0-P7, A0, A1, A2 | Type PCF8574 (0x20) / PCF8574A (0x38). A0-A2 ke VCC menaikkan alamat |
| mcp23017 | MCP23017 expander | GPB0-GPB7, VDD, VSS, NC1, SCL, SDA, NC2, GPA7-GPA0, INTA, INTB, RESET, A2, A1, A0 | I2C 0x20 + A2..A0. VDD & RESET ke 5V |
| coin-single | Coin acceptor 1 | 12V, COIN, GND | 12V dari adapter, GND ke adapter & board. COIN ke pin digital INPUT_PULLUP; tiap koin 1 pulsa LOW. Uno/Nano: pin 2/3 |
| coin-multi | CH-926 multi coin | 12V, COIN, GND | sama, sampai 6 jenis koin, jumlah pulsa bisa diatur |

### Logic & ICs
Gate butuh tegangan dari pin Arduino atau 5V/GND. IC: VCC ke 5V, GND ke GND.

| type | Nama | Pin |
|---|---|---|
| gate-not | NOT | A, Y |
| gate-and | AND | A, B, Y |
| gate-or | OR | A, B, Y |
| gate-xor | XOR | A, B, Y |
| gate-nand | NAND | A, B, Y |
| gate-nor | NOR | A, B, Y |
| flipflop-d | D flip-flop (Q ikut D di rising CLK) | D, CLK, Q, NQ |
| flipflop-dsr | D flip-flop Set/Reset (aktif HIGH) | S, R, D, CLK, Q, NQ |
| hc595 | 74HC595 | Q1-Q7, GND, VCC, Q0, DS, OE, STCP, SHCP, MR, Q7S (DS data, SHCP clock, STCP latch, OE ke GND, MR ke 5V) |
| hc165 | 74HC165 | PL, CP, D4-D7, Q7N, GND, VCC, CE, D3, D2, D1, D0, DS, Q7 (PL load aktif LOW, CP clock, Q7 output, CE ke GND) |
| mux-4051 | Mux 74HC4051 | Y4, Y6, Z, Y7, Y5, E, VEE, GND, VCC, Y2, Y1, Y0, Y3, S0, S1, S2 (S0-S2 pilih Y0-Y7 ke Z, E ke GND) |
| ic-7400 | 74HC00 4x NAND | 1A, 1B, 1Y, 2A, 2B, 2Y, GND, VCC, 4B, 4A, 4Y, 3B, 3A, 3Y |
| ic-7408 | 74HC08 4x AND | pin sama ic-7400 |
| ic-7432 | 74HC32 4x OR | pin sama ic-7400 |
| ic-7486 | 74HC86 4x XOR | pin sama ic-7400 |

### Instruments & Other
| type | Nama | Pin | Catatan |
|---|---|---|---|
| pzem004t | PZEM-004T v3 | 5V, RX, TX, GND, L, N | TX ke RX board, RX ke TX board, 9600 baud Modbus. L/N ke sumber AC (tanpa AC = 0). Voltage 80-260 V, Current 0-100 A, PF 0-1, Freq 45-65 Hz |
| logic-analyzer | Logic analyzer 8ch | D0-D7, GND | Range 1 ms, 10 ms, 100 ms, 1 s |
| clock-generator | Clock generator | CLK | 1-1000 Hz square wave |
| text | Text note | (tanpa pin) | teks diedit di toolbar |

---

## 8. WIFI, BLUETOOTH & VIRTUAL PHONE (ESP32 / ESP8266 / HC-05)

ESP32/ESP8266 connect to the **Circzy virtual network**, not a real radio. Same code works on real boards.

**Virtual phone**: green phone button next to ▶ (ESP32/ESP8266 or any circuit with HC-05). Opens automatically when a WiFi/Bluetooth program starts. Apps:
| App | Fungsi |
|---|---|
| Browser | buka halaman web dari ESP, mis. `http://192.168.1.23/` |
| WiFi | pilih jaringan: router Circzy-WiFi atau hotspot ESP |
| Bluetooth | terminal + control pad untuk BluetoothSerial / HC-05 |
| MQTT | publish/subscribe di broker virtual |
| Activity | log semua event jaringan |
| Public URL | share halaman web ESP lewat internet (Pro) |

**Free vs Pro**
- Virtual phone = fitur **Pro**. Di Free, program WiFi tetap jalan pada jaringan `Circzy-WiFi` (hasil lihat di Serial Monitor).
- Free: SSID harus `"Circzy-WiFi"`, password kosong `""`. Pro: SSID/password bebas (`WiFi.begin("MyHome","secret123")`).
- ESP dapat IP `192.168.1.23`; virtual phone otomatis join network yang sama.

**Connect WiFi (ESP32; ESP8266 pakai ESP8266WiFi.h)**
```cpp
#include <WiFi.h>
void setup() {
  Serial.begin(115200);
  WiFi.begin("Circzy-WiFi", "");
  while (WiFi.status() != WL_CONNECTED) { delay(250); Serial.print("."); }
  Serial.println(WiFi.localIP());
}
void loop() {}
```

**Web server (ESP32: WebServer.h; ESP8266: ESP8266WebServer.h)**
```cpp
#include <WiFi.h>
#include <WebServer.h>
WebServer server(80);
void setup() {
  pinMode(2, OUTPUT);
  WiFi.begin("Circzy-WiFi", "");
  while (WiFi.status() != WL_CONNECTED) delay(250);
  server.on("/", []() {
    server.send(200, "text/html", "<h1>LED</h1><a href=\"/on\">ON</a> <a href=\"/off\">OFF</a>");
  });
  server.on("/on",  []() { digitalWrite(2, HIGH); server.sendHeader("Location", "/"); server.send(303); });
  server.on("/off", []() { digitalWrite(2, LOW);  server.sendHeader("Location", "/"); server.send(303); });
  server.begin();
}
void loop() { server.handleClient(); }
```
Buka Browser app di phone, ketuk IP ESP. Link, form (GET/POST), fetch(), XMLHttpRequest, CSS/JS dari ESP didukung; library CDN (https) load langsung dari internet.

**Hotspot / captive portal / mDNS**
- `WiFi.softAP("MyAP","password")` bikin hotspot. Di WiFi app pilih hotspot, isi password, buka `http://192.168.4.1/`.
- Dengan DNSServer (captive portal) semua alamat di phone mengarah ke ESP.
- `MDNS.begin("lamp")` → `http://lamp.local/`.

**Internet (HTTPClient, WiFiClient, WiFiClientSecure)**: bisa ke internet asli (weather API, ThingSpeak, Telegram), diteruskan lewat server Circzy, jadi `setInsecure()`/sertifikat tidak perlu.
| Limit | Free | Pro |
|---|---|---|
| Request internet per hari | 300 | 5000 |
| Ukuran response | 1 MB | 1 MB |
Alamat lokal (192.168.x.x, 127.0.0.1) tidak bisa dijangkau dari internet. `configTime()` dan NTPClient ambil waktu dari jam komputer.
```cpp
HTTPClient http;
http.begin("https://api.example.com/data");
int code = http.GET();
String body = http.getString();
http.end();
```

**MQTT**: broker virtual menerima koneksi ke host apa pun di port **1883** (mis. `broker.hivemq.com`). Library PubSubClient. Di MQTT app, subscribe `#` untuk lihat pesan ESP, dan kirim pesan ke ESP.
```cpp
#include <WiFi.h>
#include <PubSubClient.h>
WiFiClient net;
PubSubClient mqtt(net);
void callback(char *topic, byte *payload, unsigned int length) {
  Serial.write(payload, length); Serial.println();
}
void setup() {
  Serial.begin(115200);
  WiFi.begin("Circzy-WiFi", "");
  while (WiFi.status() != WL_CONNECTED) delay(250);
  mqtt.setServer("broker.hivemq.com", 1883);
  mqtt.setCallback(callback);
}
void loop() {
  if (!mqtt.connected() && mqtt.connect("esp32-circzy")) {
    mqtt.subscribe("home/lamp");
    mqtt.publish("home/status", "online");
  }
  mqtt.loop();
}
```

**Bluetooth (ESP32 BluetoothSerial)**
```cpp
#include <BluetoothSerial.h>
BluetoothSerial SerialBT;
void setup() { Serial.begin(115200); SerialBT.begin("ESP32-Circzy"); }
void loop() { if (SerialBT.available()) { char c = SerialBT.read(); Serial.println(c); } }
```
Di phone: Bluetooth app → Connect → kirim teks di tab Terminal, atau arrow pad di tab Control (mengirim F, B, L, R, S). HC-05 di board mana pun (mis. Uno) juga muncul di app ini saat simulasi jalan.

**Blocks mode**: kategori Components → WiFi & Web (connect WiFi, if a web request arrives, page path =, reply web page). Blok "ESP32 built-in Bluetooth" di Bluetooth & GPS membuat blok Bluetooth lain pakai Bluetooth ESP32.

**Public URL (Pro)**: app Public URL → Turn on → alamat `https://device.circzy.com/@code`. ESP harus connect WiFi dan jalankan web server port 80.

**Tidak didukung**: BLE, ESP-NOW, WebSocket, raw TCP selain HTTP & MQTT, upload file multipart/form-data.

---

## 9. DEFAULT PIN UNTUK BLOK (komponen multi-pin)

| Komponen | Uno / Nano / Mega | ESP32 DevKit V1 | WEMOS D1 Mini ESP32 | WEMOS D1 R32 |
|---|---|---|---|---|
| LCD 16x2 (RS, E, D4-D7) | 12, 11, 5, 4, 3, 2 | D13, D12, D14, D27, D26, D25 | TCK, TDI, TMS, IO27, IO26, IO25 | IO19, IO23, IO16, IO17, IO25, IO26 |
| 7-segment (a-g, dp) | 2-9 | D13, D12, D14, D27, D26, D25, D33, D32 | TCK, TDI, TMS, IO27, IO26, IO25, IO33, IO32 | IO26, IO25, IO17, IO16, IO27, IO14, IO12, IO13 |
| Keypad 4x4 rows R1-R4 | 9, 8, 7, 6 | D13, D12, D14, D27 | TCK, TDI, TMS, IO27 | IO13, IO12, IO14, IO27 |
| Keypad 4x4 cols C1-C4 | 5, 4, 3, 2 | D26, D25, D33, D32 | IO26, IO25, IO33, IO32 | IO16, IO17, IO25, IO26 |
| MAX7219 (DIN, CLK, CS) | 12, 11, 10 | D23, D18, D5 | IO23, IO18, IO5 | IO19, IO23, IO5 |
| RFID (SS, RST) | 10, 9 | D5, D27 | IO5, IO27 | IO5, IO13 |
| microSD CS | 4 | D4 | IO4 | IO17 |
| HC-05 (RX, TX) | 2, 3 | RX2, TX2 | IO16, IO17 | IO16, IO17 |
| GPS (RX, TX) | 4, 5 | D4, D5 | IO4, IO5 | IO4, IO5 |

| Komponen | NodeMCU V3 / Amica / D1 Mini (ESP8266) | Raspberry Pi Pico | STM32 Blue Pill |
|---|---|---|---|
| LCD 16x2 (RS, E, D4-D7) | D0, D1, D2, D5, D6, D7 | GP12, GP11, GP5, GP4, GP3, GP2 | PB12, PB13, PB14, PB15, PA8, PA15 |
| 7-segment (a-g, dp) | D0-D7 | GP2-GP9 | PA0, PA1, PA2, PA3, PA4, PB0, PB1, PB10 |
| Keypad 4x4 rows | D1, D2, D3, D4 | GP13, GP12, GP11, GP10 | PB12, PB13, PB14, PB15 |
| Keypad 4x4 cols | D5, D6, D7, D0 | GP9, GP8, GP7, GP6 | PA8, PA15, PB3, PB4 |
| MAX7219 (DIN, CLK, CS) | D7, D5, D8 | GP19, GP18, GP17 | PA7, PA5, PA4 |
| RFID (SS, RST) | D4, D3 | GP17, GP20 | PA4, PB0 |
| microSD CS | D8 | GP17 | PB1 |
| HC-05 (RX, TX) | D5, D6 (SoftwareSerial) | GP2, GP3 | PB7, PB6 |
| GPS (RX, TX) | D7, D3 (SoftwareSerial) | GP4, GP5 | PB5, PB4 |

Keypad block Pico/Blue Pill/ESP32 juga dinyatakan di docs Input Parts: Pico R1-R4 → GP13-GP10, C1-C4 → GP9-GP6; Blue Pill R → PB12-PB15, C → PA8, PA15, PB3, PB4; ESP32 R → D13, D12, D14, D27, C → D26, D25, D33, D32.

I2C untuk semua sensor/display I2C: Uno/Nano A4/A5, Mega 20/21, Pico GP4/GP5, Blue Pill PB7/PB6, ESP32 D21/D22, ESP8266 D2/D1.

Library yang disebut docs: Keypad, ESP32Servo, Adafruit PCD8544, Adafruit SH110X, OneWire + DallasTemperature, MAX6675, DHT, NeoPixel, SoftwareSerial, IRremote, PubSubClient, ArduinoJson, HTTPClient, WebServer / ESP8266WebServer, DNSServer, ESPmDNS, NTPClient, BluetoothSerial, Preferences, EEPROM.

---

## 10. BATASAN SIMULASI (Simulation Limits)

- **Kecepatan**: program yang banyak `delay()` jalan real time (waktu idle dilewati). Program yang loop terus tanpa jeda dieksekusi instruksi per instruksi dan bisa lebih lambat dari real time (terutama ESP32/Pico di komputer lambat). Timer di panel simulasi menunjukkan waktu simulasi, jadi hitungan waktu tetap benar.
- **Jaringan**: WiFi ke virtual network; HTTP/HTTPS diteruskan server Circzy; broker MQTT jalan di browser; NTP dari jam komputer. Tidak ada: raw TCP selain HTTP/MQTT, WebSocket, BLE, ESP-NOW, sertifikat TLS.
- **Elektronika analog**: yang disimulasikan hanya logika digital dan nilai analog dari sensor/potensio. Arus, drop tegangan di resistor, pengisian kapasitor, penguat transistor TIDAK dihitung. Resistor = sambungan biasa. LED menyala kapan pun anoda lebih tinggi dari katoda.
- **Kerusakan hardware**: tidak ada. Short, polaritas terbalik, 5 V ke board 3.3 V tidak berefek di simulator. Hati-hati di rangkaian asli (selalu pakai resistor LED, jangan 5 V ke board 3.3 V).
- **Peripheral**: GPIO, interrupt, ADC, PWM, timer, UART, I2C, SPI disimulasikan di semua board. ESP32 dual core, FreeRTOS, hardware timer, Preferences disimulasikan. USB device (keyboard/mouse) tidak. Sleep mode: program jalan tapi konsumsi daya tidak dimodelkan.
- **Part**: tiap part mensimulasikan perilaku yang umum dipakai library. Mode langka chip yang tidak dipakai library umum mungkin tidak ada.

---

## 11. CONTOH PROJECT (referensi pola pin & rangkaian)

Gallery punya 25 project; "Open example" membuat salinan. 01-18 juga ada di `circzy-contoh.zip` (tiap folder: `sketch.ino`, `diagram.json`, `.circzy.json`).

| # | Project | Board | Isi singkat |
|---|---|---|---|
| 01 | Traffic Light | Uno | LED merah/kuning/hijau di pin 12, 11, 10 via resistor 220 Ω |
| 02 | DHT22 Thermometer + LCD | Uno | DHT22 di pin 2, LCD I2C 16x2 di A4/A5 |
| 03 | HC-SR04 Distance Alarm | Uno | TRIG 9, ECHO 10, buzzer pin 8 makin cepat makin dekat |
| 04 | Servo with Potentiometer | Uno | servo pin 9 ikut potensio A0 |
| 05 | Keypad Door Lock | Uno | keypad 4x4 (rows 9-6, cols 5-2), LCD I2C, servo pin 10, password 1234 + # |
| 06 | RTC Clock + OLED | Uno | DS1307 tampil di OLED SSD1306 |
| 07 | NeoPixel Rainbow Ring | Pico | ring 16 LED di GP16, tombol GP14 ganti mode |
| 08 | Potentiometer LED Dimmer | Pico | LED GP15 (PWM), potensio GP26 |
| 09 | BMP280 Weather Station + OLED | Blue Pill | I2C PB7 SDA/PB6 SCL, LED PC13 kedip tiap baca |
| 10 | TM1637 Button Counter | Blue Pill | PB13 hitung (interrupt), PB14 reset, TM1637 CLK PB8 DIO PB9 |
| 11 | ESP32 Weather Station | ESP32 | DHT22 GPIO 15, OLED D21/D22, LED GPIO 2 |
| 12 | ESP32 Light and Servo | ESP32 | potensio GPIO 34 → LED GPIO 4 + servo GPIO 13 (ESP32Servo) |
| 13 | ESP32 NeoPixel and Buzzer | ESP32 | ring GPIO 5, tombol GPIO 27, buzzer GPIO 25 |
| 14 | NodeMCU Weather Station | NodeMCU | DHT22 D5, LCD I2C (SDA D2, SCL D1), LED D4 kedip |
| 15 | NodeMCU Amica Dimmer + Servo | NodeMCU Amica | potensio A0 → LED D6 (PWM) + servo D5 |
| 16 | D1 Mini NeoPixel Ring | D1 Mini | ring D6, tombol D3, buzzer D7 |
| 17 | DS18B20 Thermometer + OLED | D1 Mini ESP32 | DS18B20 IO26, OLED IO21/IO22, LED IO2 nyala di atas 30 °C |
| 18 | D1 R32 Keypad Door Lock | D1 R32 | keypad (rows IO13/12/14/27, cols IO16/17/25/26), LCD I2C, servo IO5, password 1234# |
| 19 | ESP32 Web Light | ESP32 | web server tombol ON/OFF, dibuka dari browser virtual phone |
| 20 | MQTT Sensor and Light | ESP32 | potensio → topic `circzy/sensor`; perintah ON/OFF dari `circzy/lampu` |
| 21 | Bluetooth RC Car | ESP32 | BluetoothSerial perintah F, L, R, S, H (servo kemudi, lampu, klakson) |
| 22 | Bedroom Light Hotspot | NodeMCU | hotspot `Lampu-Kamar`, captive portal, slider kecerahan |
| 23 | Weather from the Internet | ESP32 | HTTPClient + ArduinoJson ambil cuaca Jakarta, tampil di LCD |
| 24 | LED Control via HC-05 | Uno | terima ON, OFF, STATUS dari phone lewat HC-05 |
| 25 | NTP Internet Clock | ESP32 | UTC+7 dari `configTime`, tampil di LCD 16x2 |

---

## 12. FORMAT diagram.json (DARI EXPORT ASLI CIRCZY)

Diverifikasi dari file asli (Arduino Uno + HC-SR04 + buzzer). AI WAJIB mengikuti persis, jangan menambah atau mengganti nama field.

### Struktur
```
{ "version": 1, "editor": "circzy", "board": "uno", "parts": [ ... ], "wires": [ ... ] }
```

| Field | Isi |
|---|---|
| `version` | `1` |
| `editor` | `"circzy"` |
| `board` | `"uno"` (nilai untuk board lain belum diketahui) |
| `parts[]` | satu objek per part, termasuk board itu sendiri |
| `wires[]` | satu objek per kabel |

**Objek part**: `id` (unik, bebas, mis. `"sonar"`), `type` (ID dari tabel part), `x`, `y` (angka, posisi di canvas; board di 0,0; contoh part ditaruh di y negatif = di atas board), `rotate` (`0`), `flip` (`false`), `color` (`""`), `value` (`""`), `level` (angka; pada hc-sr04 `50` = jarak 50 cm, part lain `0`).

**Objek wire**: `id` (`"w1"`, `"w2"`, ...), `from` = `{ "partId": "...", "pin": "..." }`, `to` = `{ "partId": "...", "pin": "..." }`, `color` (hex, mis. `"#d92b2b"`), `points` (`[]` = kabel lurus). Konvensi di contoh: `from` = pin part, `to` = pin board.

### Aturan
1. Board Uno: `id` `"uno"`, `type` `"arduino-uno"`.
2. Pin board Uno di wire ditulis sebagai string: pin digital `"9"`, `"10"`, `"8"`; `"5V"`; GND `"GND.1"`. Pin analog menurut docs `"A0"`-`"A5"` (belum terlihat di contoh).
3. Pin part pakai nama persis dari tabel part (`TRIG`, `ECHO`, `VCC`, `GND`, `"1"`, `"2"`, dst, case-sensitive).
4. `partId` harus sama dengan `id` di `parts`. Setiap `id` unik.
5. Banyak kabel boleh ke pin yang sama (contoh: dua kabel ke `GND.1`).
6. Konvensi warna kabel di contoh: merah `#d92b2b` = daya, hitam `#1c1c1c` = GND, lainnya (oranye `#f07f13`, kuning `#f2c80f`, hijau `#1f9d48`) = sinyal.
7. Satuan dan ukuran x/y tidak terdokumentasi. Beri jarak lega antar part (saran, belum diuji); user bisa geser di editor.
8. Output JSON valid saja (tanpa komentar, tanpa trailing comma).

### BELUM diketahui (jangan nebak; kosongkan default, minta user atur di toolbar, atau minta contoh)
- `type` ID board dan nilai `"board"` untuk selain Uno (Nano, Mega, ESP32, ESP8266, Pico, Blue Pill).
- Isi `color` untuk part berwarna (LED, pushbutton, 7-segment, LCD) dan format nilainya.
- Format `value` (mis. nilai resistor, kapasitor).
- Arti `level` untuk part selain hc-sr04 (potensio, joystick, sensor lain).
- Cara breadboard muncul di JSON (nama pin/hole, mis. `17t.c`) dan cara menaruh part di atasnya.
- `rotate` selain 0, `flip` true, isi `points` untuk kabel berbelok.
- Pengaturan tegangan `dc-adaptor` (opsi Voltage).

### Contoh asli (verified)
```json
{
  "version": 1,
  "editor": "circzy",
  "board": "uno",
  "parts": [
    { "id": "uno",   "type": "arduino-uno", "x": 0,   "y": 0,    "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 },
    { "id": "sonar", "type": "hc-sr04",     "x": 70,  "y": -150, "rotate": 0, "flip": false, "color": "", "value": "", "level": 50 },
    { "id": "bz",    "type": "buzzer",      "x": 250, "y": -130, "rotate": 0, "flip": false, "color": "", "value": "", "level": 0 }
  ],
  "wires": [
    { "id": "w1", "from": { "partId": "sonar", "pin": "TRIG" }, "to": { "partId": "uno", "pin": "9" },     "color": "#f07f13", "points": [] },
    { "id": "w2", "from": { "partId": "sonar", "pin": "ECHO" }, "to": { "partId": "uno", "pin": "10" },    "color": "#f2c80f", "points": [] },
    { "id": "w3", "from": { "partId": "sonar", "pin": "VCC" },  "to": { "partId": "uno", "pin": "5V" },    "color": "#d92b2b", "points": [] },
    { "id": "w4", "from": { "partId": "sonar", "pin": "GND" },  "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] },
    { "id": "w5", "from": { "partId": "bz",    "pin": "2" },    "to": { "partId": "uno", "pin": "8" },     "color": "#1f9d48", "points": [] },
    { "id": "w6", "from": { "partId": "bz",    "pin": "1" },    "to": { "partId": "uno", "pin": "GND.1" }, "color": "#1c1c1c", "points": [] }
  ]
}
```

Catatan: file ini hanya berisi `sketch.ino` dan `diagram.json` yang harus konsisten. Pin di wire harus sama dengan pin yang dipakai di kode (mis. buzzer di wire `"8"` = `tone(8, ...)` di sketch).
