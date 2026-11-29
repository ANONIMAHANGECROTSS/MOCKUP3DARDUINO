import {
  PIN_HIGH,
  PIN_INPUT,
  PIN_INPUT_PULLUP,
  PIN_LOW,
  PIN_OUTPUT,
  SSD1306_BLACK,
  SSD1306_INVERSE,
  SSD1306_SWITCHCAPVCC,
  SSD1306_WHITE,
  VirtualArduinoRuntime,
} from './virtualHardware';

type TokenKind = 'ident' | 'number' | 'string' | 'char' | 'punct' | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

const C_TYPES = new Set([
  'void',
  'bool',
  'boolean',
  'char',
  'byte',
  'word',
  'short',
  'int',
  'long',
  'float',
  'double',
  'uint8_t',
  'int8_t',
  'uint16_t',
  'int16_t',
  'uint32_t',
  'int32_t',
  'uint64_t',
  'int64_t',
  'size_t',
  'String',
  'DateTime',
  'unsigned',
  'signed',
]);

const QUALIFIERS = new Set(['const', 'static', 'volatile', 'PROGMEM', 'inline', 'extern']);

const OBJECT_CLASSES = new Set([
  'Adafruit_SSD1306',
  'Adafruit_SH1106G',
  'Adafruit_SH110X',
  'Adafruit_PCD8544',
  'Adafruit_ILI9341',
  'LiquidCrystal',
  'LiquidCrystal_I2C',
  'Servo',
  'ESP32Servo',
  'Adafruit_NeoPixel',
  'TM1637Display',
  'LedControl',
  'Keypad',
  'DHT',
  'OneWire',
  'DallasTemperature',
  'Adafruit_BMP280',
  'Adafruit_BME280',
  'RTC_DS1307',
  'WebServer',
  'ESP8266WebServer',
  'BluetoothSerial',
  'SoftwareSerial',
  'PubSubClient',
  'WiFiClient',
  'HTTPClient',
  'HX711',
  'MAX6675',
  'MPU6050',
  'IRrecv',
  'MFRC522',
]);

const INT_WRAP_TYPES = new Set([
  'uint8_t',
  'byte',
  'int8_t',
  'uint16_t',
  'word',
  'int16_t',
  'short',
  'uint32_t',
  'int32_t',
  'int',
  'long',
]);

function normalizeCType(parts: string[]): string {
  const filtered = parts.filter((p) => !QUALIFIERS.has(p));
  const joined = filtered.join(' ');
  if (joined === 'unsigned char') return 'uint8_t';
  if (joined === 'signed char') return 'int8_t';
  if (joined === 'unsigned short') return 'uint16_t';
  if (joined === 'unsigned int' || joined === 'unsigned') return 'uint16_t';
  if (joined === 'unsigned long') return 'uint32_t';
  if (joined === 'long int' || joined === 'long long') return 'int32_t';
  if (joined === 'unsigned long long') return 'uint32_t';
  return filtered[filtered.length - 1] ?? 'int';
}

function typedArrayForCType(ctype: string): string | null {
  switch (ctype) {
    case 'char':
    case 'uint8_t':
    case 'byte':
      return 'Uint8Array';
    case 'int8_t':
      return 'Int8Array';
    case 'uint16_t':
    case 'word':
      return 'Uint16Array';
    case 'int16_t':
    case 'short':
      return 'Int16Array';
    case 'uint32_t':
      return 'Uint32Array';
    case 'int32_t':
    case 'int':
    case 'long':
      return 'Int32Array';
    case 'float':
    case 'double':
      return 'Float32Array';
    default:
      return null;
  }
}

export function preprocessArduinoSource(source: string): {
  code: string;
  defines: Record<string, string>;
} {
  // 1. Strip comments while preserving line breaks
  let stripped = '';
  let i = 0;
  let inStr = false;
  let inChar = false;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (inStr) {
      stripped += ch;
      if (ch === '\\' && i + 1 < source.length) {
        stripped += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inStr = false;
      i++;
      continue;
    }
    if (inChar) {
      stripped += ch;
      if (ch === '\\' && i + 1 < source.length) {
        stripped += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === "'") inChar = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      stripped += ch;
      i++;
      continue;
    }
    if (ch === "'") {
      inChar = true;
      stripped += ch;
      i++;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') stripped += '\n';
        i++;
      }
      i += 2;
      continue;
    }
    stripped += ch;
    i++;
  }

  // 2. Join line continuations
  const joined = stripped.replace(/\\\r?\n/g, ' ');

  // 3. Process preprocessor directives line by line
  const defines: Record<string, string> = {};
  const lines = joined.split('\n');
  const outLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('#')) {
      const defMatch = /^#define\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/.exec(trimmed);
      if (defMatch) {
        const name = defMatch[1];
        const val = (defMatch[2] ?? '1').trim();
        if (val.length > 0 && !name.includes('(')) {
          defines[name] = val;
        }
      }
      outLines.push('');
      continue;
    }
    outLines.push(rawLine);
  }

  let code = outLines.join('\n');

  // Expand simple #define object-like macros outside of string literals
  const macroKeys = Object.keys(defines).sort((a, b) => b.length - a.length);
  if (macroKeys.length > 0) {
    // Perform up to 2 passes for nested defines
    for (let pass = 0; pass < 2; pass++) {
      code = replaceMacrosOutsideStrings(code, defines);
    }
  }

  return { code, defines };
}

function replaceMacrosOutsideStrings(code: string, defines: Record<string, string>): string {
  let out = '';
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i++;
      while (i < code.length) {
        out += code[i];
        if (code[i] === '\\' && i + 1 < code.length) {
          out += code[i + 1];
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1;
      while (end < code.length && /[A-Za-z0-9_]/.test(code[end])) end++;
      const ident = code.slice(i, end);
      if (Object.prototype.hasOwnProperty.call(defines, ident)) {
        out += `(${defines[ident]})`;
      } else {
        out += ident;
      }
      i = end;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;

  const multiPuncts = [
    '<<=',
    '>>=',
    '++',
    '--',
    '<<',
    '>>',
    '<=',
    '>=',
    '==',
    '!=',
    '&&',
    '||',
    '+=',
    '-=',
    '*=',
    '/=',
    '%=',
    '&=',
    '|=',
    '^=',
    '->',
    '::',
  ];

  while (i < code.length) {
    const ch = code[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let val = '"';
      i++;
      while (i < code.length) {
        const c = code[i];
        if (c === '\\' && i + 1 < code.length) {
          val += c + code[i + 1];
          i += 2;
          continue;
        }
        if (c === '\n') {
          line++;
          val += '\\n';
          i++;
          continue;
        }
        if (c === '\r') {
          i++;
          continue;
        }
        val += c;
        i++;
        if (c === '"') break;
      }
      tokens.push({ kind: 'string', value: val, line });
      continue;
    }
    if (ch === "'") {
      let val = "'";
      i++;
      while (i < code.length) {
        const c = code[i];
        if (c === '\\' && i + 1 < code.length) {
          val += c + code[i + 1];
          i += 2;
          continue;
        }
        val += c;
        i++;
        if (c === "'") break;
      }
      tokens.push({ kind: 'char', value: val, line });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] ?? ''))) {
      let end = i;
      if (ch === '0' && (code[i + 1] === 'x' || code[i + 1] === 'X')) {
        end += 2;
        while (end < code.length && /[0-9a-fA-F]/.test(code[end])) end++;
      } else if (ch === '0' && (code[i + 1] === 'b' || code[i + 1] === 'B')) {
        end += 2;
        while (end < code.length && /[01]/.test(code[end])) end++;
      } else {
        while (end < code.length && /[0-9.]/.test(code[end])) end++;
        if ((code[end] === 'e' || code[end] === 'E') && /[0-9+-]/.test(code[end + 1] ?? '')) {
          end += 2;
          while (end < code.length && /[0-9]/.test(code[end])) end++;
        }
      }
      const numRaw = code.slice(i, end);
      // Consume integer/float suffixes like UL, L, U, F
      while (end < code.length && /[uUlLfF]/.test(code[end])) end++;
      tokens.push({ kind: 'number', value: numRaw, line });
      i = end;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1;
      while (end < code.length && /[A-Za-z0-9_]/.test(code[end])) end++;
      tokens.push({ kind: 'ident', value: code.slice(i, end), line });
      i = end;
      continue;
    }

    let matchedPunct = '';
    for (const p of multiPuncts) {
      if (code.startsWith(p, i)) {
        matchedPunct = p;
        break;
      }
    }
    if (matchedPunct) {
      tokens.push({ kind: 'punct', value: matchedPunct, line });
      i += matchedPunct.length;
      continue;
    }

    tokens.push({ kind: 'punct', value: ch, line });
    i++;
  }

  tokens.push({ kind: 'eof', value: '', line });
  return tokens;
}

function decodeCharLiteral(raw: string): { code: number; str: string } {
  const inner = raw.slice(1, -1);
  let ch = inner[0] ?? ' ';
  if (inner.startsWith('\\')) {
    const esc = inner[1];
    switch (esc) {
      case 'n':
        ch = '\n';
        break;
      case 'r':
        ch = '\r';
        break;
      case 't':
        ch = '\t';
        break;
      case '0':
        ch = '\0';
        break;
      case '\\':
        ch = '\\';
        break;
      case "'":
        ch = "'";
        break;
      case '"':
        ch = '"';
        break;
      default:
        ch = esc ?? '\0';
    }
  }
  return { code: ch.charCodeAt(0), str: ch };
}

class Transpiler {
  private tokens: Token[];
  private pos = 0;
  private scopes: Array<Map<string, string>> = [new Map()];
  private userFunctions = new Set<string>();
  private runtimeMethodNames = new Set([
    'pinMode',
    'digitalWrite',
    'digitalRead',
    'analogRead',
    'analogWrite',
    'pulseIn',
    'millis',
    'micros',
    'delay',
    'delayMicroseconds',
    'tone',
    'noTone',
    'randomSeed',
    'random',
    'map',
    'constrain',
    'strlen_P',
    'pgm_read_byte',
    'snprintf',
    'configTime',
    'getLocalTime',
    'attachInterrupt',
    'detachInterrupt',
    'digitalPinToInterrupt',
  ]);
  private asyncRuntimeMethods = new Set(['delay', 'delayMicroseconds']);

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    const t = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return t;
  }

  private match(kind: TokenKind, value?: string): boolean {
    const t = this.peek();
    if (t.kind !== kind) return false;
    if (value !== undefined && t.value !== value) return false;
    this.next();
    return true;
  }

  private expect(kind: TokenKind, value?: string): Token {
    const t = this.peek();
    if (t.kind !== kind || (value !== undefined && t.value !== value)) {
      throw new Error(
        `Sketch syntax error on line ${t.line}: expected ${value ?? kind}, got "${t.value || t.kind}"`,
      );
    }
    return this.next();
  }

  private pushScope(): void {
    this.scopes.push(new Map());
  }

  private popScope(): void {
    this.scopes.pop();
  }

  private setVarType(name: string, ctype: string): void {
    this.scopes[this.scopes.length - 1].set(name, ctype);
  }

  private getVarType(name: string): string | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const t = this.scopes[i].get(name);
      if (t !== undefined) return t;
    }
    return undefined;
  }

  private isTypeStart(offset = 0): boolean {
    const t = this.peek(offset);
    if (t.kind !== 'ident') return false;
    return (
      C_TYPES.has(t.value) ||
      QUALIFIERS.has(t.value) ||
      OBJECT_CLASSES.has(t.value)
    );
  }

  private prescanFunctions(): void {
    const saved = this.pos;
    let depth = 0;
    while (this.peek().kind !== 'eof') {
      const t = this.peek();
      if (t.kind === 'punct' && t.value === '{') {
        depth++;
        this.next();
        continue;
      }
      if (t.kind === 'punct' && t.value === '}') {
        depth = Math.max(0, depth - 1);
        this.next();
        continue;
      }
      if (depth === 0 && this.isTypeStart()) {
        const tryPos = this.pos;
        this.consumeTypeSpec();
        if (this.peek().kind === 'ident' && this.peek(1).value === '(') {
          const fnName = this.peek().value;
          // Distinguish object constructor (`Adafruit_SSD1306 display(...)`) from function (`void setup()`)
          // Scan past matching `)`
          let j = this.pos + 2;
          let paren = 1;
          while (j < this.tokens.length && paren > 0) {
            if (this.tokens[j].value === '(') paren++;
            else if (this.tokens[j].value === ')') paren--;
            j++;
          }
          if (this.tokens[j]?.value === '{') {
            this.userFunctions.add(fnName);
          }
        }
        this.pos = tryPos + 1;
        continue;
      }
      this.next();
    }
    this.pos = saved;
  }

  private consumeTypeSpec(): {
    ctype: string;
    isObject: boolean;
    className?: string;
    isPointer: boolean;
  } {
    const parts: string[] = [];
    let isObject = false;
    let className: string | undefined;
    let isPointer = false;

    while (true) {
      const t = this.peek();
      if (t.kind === 'ident') {
        const v = t.value;
        if (OBJECT_CLASSES.has(v)) {
          isObject = true;
          className = v;
          this.next();
          break;
        }
        if (C_TYPES.has(v) || QUALIFIERS.has(v)) {
          parts.push(v);
          this.next();
          continue;
        }
        break;
      }
      if (t.kind === 'punct' && (t.value === '*' || t.value === '&')) {
        if (t.value === '*') isPointer = true;
        this.next();
        continue;
      }
      break;
    }
    return { ctype: normalizeCType(parts), isObject, className, isPointer };
  }

  public compile(): { jsCode: string; hasSetup: boolean; hasLoop: boolean } {
    this.prescanFunctions();
    const output: string[] = [];

    while (this.peek().kind !== 'eof') {
      const t = this.peek();
      if (t.kind === 'punct' && t.value === ';') {
        this.next();
        continue;
      }

      if (t.kind === 'ident' && t.value === 'enum') {
        output.push(this.parseEnum());
        continue;
      }

      if (t.kind === 'ident' && t.value === 'struct') {
        output.push(this.parseStructSkip());
        continue;
      }

      if (this.isTypeStart()) {
        const spec = this.consumeTypeSpec();
        if (spec.isObject && spec.className) {
          output.push(this.parseObjectDeclaration(spec.className));
          continue;
        }
        // Check if this is a function definition or declaration vs variable
        if (this.peek().kind === 'ident' && this.peek(1).value === '(') {
          const fnDecl = this.parseFunctionOrPrototype(spec.ctype);
          if (fnDecl) output.push(fnDecl);
          continue;
        }
        output.push(this.parseVariableDeclaration(spec.ctype, true, spec.isPointer));
        continue;
      }

      throw new Error(
        `Sketch syntax error on line ${t.line}: unexpected token "${t.value}" at top level`,
      );
    }

    const hasSetup = this.userFunctions.has('setup');
    const hasLoop = this.userFunctions.has('loop');

    return {
      jsCode: output.filter(Boolean).join('\n'),
      hasSetup,
      hasLoop,
    };
  }

  private parseEnum(): string {
    this.expect('ident', 'enum');
    if (this.peek().kind === 'ident') {
      this.next(); // optional enum name
    }
    this.expect('punct', '{');
    let nextVal = 0;
    const lines: string[] = [];
    while (this.peek().kind !== 'eof' && this.peek().value !== '}') {
      const name = this.expect('ident').value;
      if (this.match('punct', '=')) {
        const valExpr = this.parseExpression();
        lines.push(`const ${name} = ${valExpr};`);
        const num = Number(valExpr);
        nextVal = Number.isFinite(num) ? num + 1 : nextVal + 1;
      } else {
        lines.push(`const ${name} = ${nextVal};`);
        nextVal++;
      }
      this.setVarType(name, 'int');
      if (!this.match('punct', ',')) break;
    }
    this.expect('punct', '}');
    this.match('punct', ';');
    return lines.join(' ');
  }

  private parseStructSkip(): string {
    this.expect('ident', 'struct');
    if (this.peek().kind === 'ident') this.next();
    if (this.match('punct', '{')) {
      let depth = 1;
      while (this.peek().kind !== 'eof' && depth > 0) {
        const v = this.next().value;
        if (v === '{') depth++;
        else if (v === '}') depth--;
      }
    }
    this.match('punct', ';');
    return '';
  }

  private parseObjectDeclaration(className: string): string {
    const varName = this.expect('ident').value;
    const args: string[] = [];
    if (this.match('punct', '(')) {
      while (this.peek().kind !== 'eof' && this.peek().value !== ')') {
        args.push(this.parseExpression());
        if (!this.match('punct', ',')) break;
      }
      this.expect('punct', ')');
    } else if (this.match('punct', '=')) {
      if (this.peek().kind === 'ident' && OBJECT_CLASSES.has(this.peek().value)) {
        this.next();
        if (this.match('punct', '(')) {
          while (this.peek().kind !== 'eof' && this.peek().value !== ')') {
            args.push(this.parseExpression());
            if (!this.match('punct', ',')) break;
          }
          this.expect('punct', ')');
        }
      } else {
        args.push(this.parseExpression());
      }
    }
    this.expect('punct', ';');
    this.setVarType(varName, `obj:${className}`);

    if (
      className === 'Adafruit_SSD1306' ||
      className === 'Adafruit_SH1106G' ||
      className === 'Adafruit_SH110X' ||
      className === 'Adafruit_PCD8544'
    ) {
      return `const ${varName} = __rt.oled;`;
    }
    if (className === 'Adafruit_ILI9341') {
      return `const ${varName} = __rt.tft;`;
    }
    if (className === 'LiquidCrystal' || className === 'LiquidCrystal_I2C') {
      return `const ${varName} = __rt.lcd;`;
    }
    if (className === 'Servo' || className === 'ESP32Servo') {
      return `const ${varName} = __rt.createServo();`;
    }
    if (className === 'Adafruit_NeoPixel') {
      const countArg = args[0] ?? '16';
      return `const ${varName} = __rt.createNeoPixel(${countArg});`;
    }
    if (className === 'TM1637Display') {
      return `const ${varName} = __rt.createTM1637();`;
    }
    if (className === 'LedControl') {
      return `const ${varName} = __rt.createMAX7219();`;
    }
    if (className === 'Keypad') {
      return `const ${varName} = __rt.keypad;`;
    }
    if (className === 'DHT') {
      return `const ${varName} = __rt.createDHT();`;
    }
    if (className === 'OneWire') {
      return `const ${varName} = {};`;
    }
    if (className === 'DallasTemperature') {
      return `const ${varName} = __rt.createDallasTemp();`;
    }
    if (className === 'Adafruit_BMP280' || className === 'Adafruit_BME280') {
      return `const ${varName} = __rt.createBMP280();`;
    }
    if (className === 'RTC_DS1307') {
      return `const ${varName} = __rt.createRTC();`;
    }
    if (className === 'WebServer' || className === 'ESP8266WebServer') {
      return `const ${varName} = __rt.createWebServer();`;
    }
    if (className === 'PubSubClient') {
      return `const ${varName} = __rt.createPubSubClient();`;
    }
    if (className === 'BluetoothSerial' || className === 'SoftwareSerial') {
      return `const ${varName} = __rt.createSoftwareSerial();`;
    }
    if (className === 'HX711') {
      return `const ${varName} = __rt.createHX711();`;
    }
    if (className === 'MAX6675') {
      return `const ${varName} = __rt.createMAX6675();`;
    }
    if (className === 'MPU6050') {
      return `const ${varName} = __rt.createMPU6050();`;
    }
    return `const ${varName} = { begin: () => true, available: () => false };`;
  }

  private parseFunctionOrPrototype(_returnType: string): string {
    const name = this.expect('ident').value;
    this.expect('punct', '(');
    this.pushScope();
    const params: string[] = [];
    while (this.peek().kind !== 'eof' && this.peek().value !== ')') {
      if (this.peek().kind === 'ident' && this.peek().value === 'void' && this.peek(1).value === ')') {
        this.next();
        break;
      }
      const pSpec = this.consumeTypeSpec();
      if (this.peek().kind === 'ident') {
        const pName = this.next().value;
        // Skip optional array brackets on param e.g. int arr[]
        if (this.match('punct', '[')) {
          if (this.peek().value !== ']') this.parseExpression();
          this.expect('punct', ']');
          this.setVarType(pName, `arr:${pSpec.ctype}`);
        } else {
          this.setVarType(pName, pSpec.ctype);
        }
        params.push(pName);
      }
      if (!this.match('punct', ',')) break;
    }
    this.expect('punct', ')');

    if (this.match('punct', ';')) {
      this.popScope();
      return '';
    }

    const body = this.parseBlock(false);
    this.popScope();
    return `async function ${name}(${params.join(', ')}) ${body}`;
  }

  private parseVariableDeclaration(
    ctype: string,
    _isTopLevel: boolean,
    isPointer = false,
  ): string {
    const stmts: string[] = [];
    const declKw = 'let';

    while (true) {
      let localPointer = isPointer;
      while (this.match('punct', '*') || this.match('punct', '&')) {
        localPointer = true;
      }
      while (this.peek().kind === 'ident' && QUALIFIERS.has(this.peek().value)) {
        this.next();
      }
      const name = this.expect('ident').value;
      if (this.match('punct', '[')) {
        const dims: string[] = [];
        let firstSizeExpr = '';
        if (this.peek().value !== ']') {
          firstSizeExpr = this.parseExpression();
        }
        dims.push(firstSizeExpr);
        this.expect('punct', ']');
        while (this.match('punct', '[')) {
          let nextDim = '';
          if (this.peek().value !== ']') {
            nextDim = this.parseExpression();
          }
          dims.push(nextDim);
          this.expect('punct', ']');
        }
        while (this.peek().kind === 'ident' && QUALIFIERS.has(this.peek().value)) {
          this.next();
        }
        this.setVarType(name, `arr:${ctype}`);
        const typedArr = !localPointer && dims.length === 1 ? typedArrayForCType(ctype) : null;
        if (this.match('punct', '=')) {
          if (this.peek().value === '{') {
            const initArr = this.parseBraceInitializer();
            stmts.push(
              typedArr
                ? `${declKw} ${name} = new ${typedArr}(${initArr});`
                : `${declKw} ${name} = ${initArr};`,
            );
          } else {
            const init = this.parseExpression();
            stmts.push(`${declKw} ${name} = ${init};`);
          }
        } else {
          const len = dims[0] || '0';
          stmts.push(
            typedArr
              ? `${declKw} ${name} = new ${typedArr}(${len});`
              : `${declKw} ${name} = new Array(${len}).fill(0);`,
          );
        }
      } else {
        this.setVarType(name, ctype);
        if (this.match('punct', '=')) {
          const init = this.parseExpression();
          if (INT_WRAP_TYPES.has(ctype) && !localPointer) {
            stmts.push(`${declKw} ${name} = __rt.cast('${ctype}', ${init});`);
          } else {
            stmts.push(`${declKw} ${name} = ${init};`);
          }
        } else {
          const defVal = ctype === 'bool' || ctype === 'boolean' ? 'false' : ctype === 'String' ? '""' : '0';
          stmts.push(`${declKw} ${name} = ${defVal};`);
        }
      }
      if (!this.match('punct', ',')) break;
    }

    this.expect('punct', ';');
    return stmts.join(' ');
  }

  private parseBlock(createScope = true): string {
    this.expect('punct', '{');
    if (createScope) this.pushScope();
    const stmts: string[] = [];
    while (this.peek().kind !== 'eof' && this.peek().value !== '}') {
      stmts.push(this.parseStatement());
    }
    this.expect('punct', '}');
    if (createScope) this.popScope();
    return `{\n${stmts.filter(Boolean).join('\n')}\n}`;
  }

  private parseStatement(insideLoop = false): string {
    const t = this.peek();
    if (t.kind === 'punct' && t.value === ';') {
      this.next();
      return '';
    }
    if (t.kind === 'punct' && t.value === '{') {
      return this.parseBlock(true);
    }
    if (t.kind === 'ident') {
      if (t.value === 'if') return this.parseIf();
      if (t.value === 'while') return this.parseWhile();
      if (t.value === 'do') return this.parseDoWhile();
      if (t.value === 'for') return this.parseFor();
      if (t.value === 'switch') return this.parseSwitch();
      if (t.value === 'return') return this.parseReturn();
      if (t.value === 'struct') {
        this.next();
        if (this.peek().kind === 'ident') this.next();
        if (this.peek().kind === 'ident') {
          const varName = this.next().value;
          this.expect('punct', ';');
          return `let ${varName} = { tm_sec: 0, tm_min: 0, tm_hour: 0, tm_mday: 1, tm_mon: 0, tm_year: 126, tm_wday: 0 };`;
        }
        if (this.match('punct', '{')) {
          let depth = 1;
          while (this.peek().kind !== 'eof' && depth > 0) {
            const v = this.next().value;
            if (v === '{') depth++;
            else if (v === '}') depth--;
          }
          this.match('punct', ';');
        }
        return '';
      }
      if (t.value === 'break') {
        this.next();
        this.expect('punct', ';');
        return 'break;';
      }
      if (t.value === 'continue') {
        this.next();
        this.expect('punct', ';');
        return 'continue;';
      }
    }
    if (this.isTypeStart()) {
      const spec = this.consumeTypeSpec();
      if (spec.isObject && spec.className) {
        return this.parseObjectDeclaration(spec.className);
      }
      return this.parseVariableDeclaration(spec.ctype, false, spec.isPointer);
    }

    const expr = this.parseExpression();
    this.expect('punct', ';');
    // Arduino String methods .trim(), .toUpperCase(), .toLowerCase() mutate in-place
    const strMutMatch = /^([A-Za-z_][A-Za-z0-9_]*)\.(trim|toUpperCase|toLowerCase)\(\)$/.exec(expr);
    if (strMutMatch) {
      return `${strMutMatch[1]} = String(${strMutMatch[1]}).${strMutMatch[2]}();`;
    }
    return insideLoop ? `${expr};` : `${expr};`;
  }

  private parseIf(): string {
    this.expect('ident', 'if');
    this.expect('punct', '(');
    const cond = this.parseExpression();
    this.expect('punct', ')');
    const thenBranch = this.parseStatement();
    let elseBranch = '';
    if (this.match('ident', 'else')) {
      elseBranch = ` else ${this.parseStatement()}`;
    }
    return `if (${cond}) ${thenBranch}${elseBranch}`;
  }

  private parseWhile(): string {
    this.expect('ident', 'while');
    this.expect('punct', '(');
    const cond = this.parseExpression();
    this.expect('punct', ')');
    const body = this.parseStatementAsLoopBody();
    return `while (${cond}) ${body}`;
  }

  private parseDoWhile(): string {
    this.expect('ident', 'do');
    const body = this.parseStatementAsLoopBody();
    this.expect('ident', 'while');
    this.expect('punct', '(');
    const cond = this.parseExpression();
    this.expect('punct', ')');
    this.expect('punct', ';');
    return `do ${body} while (${cond});`;
  }

  private parseFor(): string {
    this.expect('ident', 'for');
    this.expect('punct', '(');
    this.pushScope();
    let init = '';
    if (!this.match('punct', ';')) {
      if (this.isTypeStart()) {
        const spec = this.consumeTypeSpec();
        init = this.parseVariableDeclaration(spec.ctype, false).replace(/;$/, '');
      } else {
        init = this.parseExpression();
        this.expect('punct', ';');
      }
    }
    let cond = 'true';
    if (this.peek().value !== ';') {
      cond = this.parseExpression();
    }
    this.expect('punct', ';');
    let update = '';
    if (this.peek().value !== ')') {
      update = this.parseExpressionCommaList();
    }
    this.expect('punct', ')');
    const body = this.parseStatementAsLoopBody();
    this.popScope();
    return `for (${init}; ${cond}; ${update}) ${body}`;
  }

  private parseStatementAsLoopBody(): string {
    if (this.peek().value === '{') {
      this.expect('punct', '{');
      this.pushScope();
      const stmts: string[] = ['await __rt.tick();'];
      while (this.peek().kind !== 'eof' && this.peek().value !== '}') {
        stmts.push(this.parseStatement(true));
      }
      this.expect('punct', '}');
      this.popScope();
      return `{\n${stmts.filter(Boolean).join('\n')}\n}`;
    }
    const single = this.parseStatement(true);
    return `{\nawait __rt.tick();\n${single}\n}`;
  }

  private parseSwitch(): string {
    this.expect('ident', 'switch');
    this.expect('punct', '(');
    const expr = this.parseExpression();
    this.expect('punct', ')');
    this.expect('punct', '{');
    const clauses: string[] = [];
    while (this.peek().kind !== 'eof' && this.peek().value !== '}') {
      if (this.match('ident', 'case')) {
        const val = this.parseExpression();
        this.expect('punct', ':');
        clauses.push(`case ${val}:`);
      } else if (this.match('ident', 'default')) {
        this.expect('punct', ':');
        clauses.push('default:');
      } else {
        clauses.push(this.parseStatement());
      }
    }
    this.expect('punct', '}');
    return `switch (${expr}) {\n${clauses.join('\n')}\n}`;
  }

  private parseReturn(): string {
    this.expect('ident', 'return');
    if (this.match('punct', ';')) {
      return 'return;';
    }
    const expr = this.parseExpression();
    this.expect('punct', ';');
    return `return ${expr};`;
  }

  private parseExpressionCommaList(): string {
    const parts = [this.parseExpression()];
    while (this.match('punct', ',')) {
      parts.push(this.parseExpression());
    }
    return parts.join(', ');
  }

  private parseExpression(): string {
    return this.parseAssignment();
  }

  private parseAssignment(): string {
    const left = this.parseTernary();
    const op = this.peek();
    const assignOps = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];
    if (op.kind === 'punct' && assignOps.includes(op.value)) {
      this.next();
      const right = this.parseAssignment();
      const baseIdent = /^[A-Za-z_][A-Za-z0-9_]*$/.test(left) ? left : null;
      const ctype = baseIdent ? this.getVarType(baseIdent) : undefined;

      if (op.value === '/=') {
        const isFloat = ctype === 'float' || ctype === 'double';
        const rhsExpr = isFloat ? `(${left}) / (${right})` : `Math.trunc((${left}) / (${right}))`;
        return ctype && INT_WRAP_TYPES.has(ctype)
          ? `(${left} = __rt.cast('${ctype}', ${rhsExpr}))`
          : `(${left} = ${rhsExpr})`;
      }

      if (ctype === 'String' && op.value === '+=') {
        const rhsIdent = /^[A-Za-z_][A-Za-z0-9_]*$/.test(right) ? right : null;
        const rType = rhsIdent ? this.getVarType(rhsIdent) : undefined;
        if (rType === 'char') {
          return `(${left} += String.fromCharCode(${right}))`;
        }
      }

      if (ctype && INT_WRAP_TYPES.has(ctype)) {
        if (op.value === '=') {
          return `(${left} = __rt.cast('${ctype}', ${right}))`;
        }
        const binOp = op.value.slice(0, -1);
        return `(${left} = __rt.cast('${ctype}', (${left}) ${binOp} (${right})))`;
      }
      return `(${left} ${op.value} ${right})`;
    }
    return left;
  }

  private parseTernary(): string {
    const cond = this.parseLogicalOr();
    if (this.match('punct', '?')) {
      const tBranch = this.parseExpression();
      this.expect('punct', ':');
      const fBranch = this.parseTernary();
      return `((${cond}) ? (${tBranch}) : (${fBranch}))`;
    }
    return cond;
  }

  private parseLogicalOr(): string {
    let left = this.parseLogicalAnd();
    while (this.match('punct', '||')) {
      const right = this.parseLogicalAnd();
      left = `(${left} || ${right})`;
    }
    return left;
  }

  private parseLogicalAnd(): string {
    let left = this.parseBitwiseOr();
    while (this.match('punct', '&&')) {
      const right = this.parseBitwiseOr();
      left = `(${left} && ${right})`;
    }
    return left;
  }

  private parseBitwiseOr(): string {
    let left = this.parseBitwiseXor();
    while (this.match('punct', '|')) {
      const right = this.parseBitwiseXor();
      left = `(${left} | ${right})`;
    }
    return left;
  }

  private parseBitwiseXor(): string {
    let left = this.parseBitwiseAnd();
    while (this.match('punct', '^')) {
      const right = this.parseBitwiseAnd();
      left = `(${left} ^ ${right})`;
    }
    return left;
  }

  private parseBitwiseAnd(): string {
    let left = this.parseEquality();
    while (this.match('punct', '&')) {
      const right = this.parseEquality();
      left = `(${left} & ${right})`;
    }
    return left;
  }

  private parseEquality(): string {
    let left = this.parseRelational();
    while (this.peek().kind === 'punct' && (this.peek().value === '==' || this.peek().value === '!=')) {
      const op = this.next().value;
      const right = this.parseRelational();
      left = `(${left} ${op} ${right})`;
    }
    return left;
  }

  private parseRelational(): string {
    let left = this.parseShift();
    while (
      this.peek().kind === 'punct' &&
      ['<', '>', '<=', '>='].includes(this.peek().value)
    ) {
      const op = this.next().value;
      const right = this.parseShift();
      left = `(${left} ${op} ${right})`;
    }
    return left;
  }

  private parseShift(): string {
    let left = this.parseAdditive();
    while (this.peek().kind === 'punct' && (this.peek().value === '<<' || this.peek().value === '>>')) {
      const op = this.next().value;
      const right = this.parseAdditive();
      left = `(${left} ${op} ${right})`;
    }
    return left;
  }

  private parseAdditive(): string {
    let left = this.parseMultiplicative();
    while (this.peek().kind === 'punct' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      const right = this.parseMultiplicative();
      left = `(${left} ${op} ${right})`;
    }
    return left;
  }

  private parseMultiplicative(): string {
    let left = this.parseUnary();
    while (
      this.peek().kind === 'punct' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.next().value;
      const right = this.parseUnary();
      if (op === '/') {
        const hasFloat = /\./.test(left) || /\./.test(right);
        left = hasFloat
          ? `(${left} / ${right})`
          : `Math.trunc((${left}) / (${right}))`;
      } else {
        left = `(${left} ${op} ${right})`;
      }
    }
    return left;
  }

  private parseUnary(): string {
    const t = this.peek();

    // C-style cast: (uint8_t)expr, (int16_t)expr, (const char *)expr
    if (t.kind === 'punct' && t.value === '(' && this.isTypeStart(1)) {
      const saved = this.pos;
      this.next(); // (
      const spec = this.consumeTypeSpec();
      if (this.match('punct', ')')) {
        const operand = this.parseUnary();
        if (INT_WRAP_TYPES.has(spec.ctype) || spec.ctype === 'bool' || spec.ctype === 'boolean') {
          return `__rt.cast('${spec.ctype}', ${operand})`;
        }
        return `(${operand})`;
      }
      this.pos = saved;
    }

    if (t.kind === 'punct' && (t.value === '!' || t.value === '~' || t.value === '-' || t.value === '+')) {
      this.next();
      const operand = this.parseUnary();
      return `(${t.value}${operand})`;
    }

    if (t.kind === 'punct' && (t.value === '++' || t.value === '--')) {
      this.next();
      const operand = this.parseUnary();
      const ctype = /^[A-Za-z_][A-Za-z0-9_]*$/.test(operand) ? this.getVarType(operand) : undefined;
      if (ctype && INT_WRAP_TYPES.has(ctype)) {
        const delta = t.value === '++' ? '+ 1' : '- 1';
        return `(${operand} = __rt.cast('${ctype}', ${operand} ${delta}))`;
      }
      return `(${t.value}${operand})`;
    }

    if (t.kind === 'ident' && t.value === 'sizeof') {
      this.next();
      this.expect('punct', '(');
      if (this.isTypeStart()) {
        this.consumeTypeSpec();
        this.expect('punct', ')');
        return '4';
      }
      const target = this.parseExpression();
      this.expect('punct', ')');
      return `__rt.sizeof(${target})`;
    }

    // Address-of &x (e.g. &Wire) or dereference *p
    if (t.kind === 'punct' && (t.value === '&' || t.value === '*')) {
      this.next();
      return this.parseUnary();
    }

    return this.parsePostfix();
  }

  private parsePostfix(): string {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match('punct', '[')) {
        const idx = this.parseExpression();
        this.expect('punct', ']');
        expr = `${expr}[${idx}]`;
        continue;
      }
      if (this.match('punct', '.') || this.match('punct', '->')) {
        const prop = this.expect('ident').value;
        if (this.match('punct', '(')) {
          const isPrintLike = prop === 'print' || prop === 'println' || prop === 'write';
          const args = this.parseCallArgs(isPrintLike);
          this.expect('punct', ')');
          if (prop === 'length' && args.length === 0) {
            expr = `String(${expr}).length`;
          } else if (prop === 'toInt' && args.length === 0) {
            expr = `__rt.toInt(${expr})`;
          } else if (prop === 'toFloat' && args.length === 0) {
            expr = `__rt.toFloat(${expr})`;
          } else if (prop === 'c_str' && args.length === 0) {
            expr = `String(${expr})`;
          } else if (prop === 'equalsIgnoreCase' && args.length === 1) {
            expr = `(String(${expr}).toLowerCase() === String(${args[0]}).toLowerCase())`;
          } else {
            expr = `${expr}.${prop}(${args.join(', ')})`;
          }
        } else {
          expr = `${expr}.${prop}`;
        }
        continue;
      }
      if (this.match('punct', '(')) {
        const args = this.parseCallArgs(false);
        this.expect('punct', ')');
        if (expr === 'F' || expr === 'PSTR') {
          expr = args[0] ?? '""';
        } else if (this.userFunctions.has(expr)) {
          expr = `(await ${expr}(${args.join(', ')}))`;
        } else if (this.asyncRuntimeMethods.has(expr)) {
          expr = `(await __rt.${expr}(${args.join(', ')}))`;
        } else if (this.runtimeMethodNames.has(expr)) {
          expr = `__rt.${expr}(${args.join(', ')})`;
        } else if (expr === 'abs' || expr === 'min' || expr === 'max') {
          expr = `Math.${expr}(${args.join(', ')})`;
        } else if (expr === 'sin' || expr === 'cos' || expr === 'tan' || expr === 'sqrt' || expr === 'pow') {
          expr = `Math.${expr}(${args.join(', ')})`;
        } else {
          expr = `${expr}(${args.join(', ')})`;
        }
        continue;
      }
      if (this.peek().kind === 'punct' && (this.peek().value === '++' || this.peek().value === '--')) {
        const op = this.next().value;
        const ctype = /^[A-Za-z_][A-Za-z0-9_]*$/.test(expr) ? this.getVarType(expr) : undefined;
        if (ctype && INT_WRAP_TYPES.has(ctype)) {
          const delta = op === '++' ? '+ 1' : '- 1';
          expr = `((() => { const _prev = ${expr}; ${expr} = __rt.cast('${ctype}', ${expr} ${delta}); return _prev; })())`;
        } else {
          expr = `(${expr}${op})`;
        }
        continue;
      }
      break;
    }
    return expr;
  }

  private parseCallArgs(preserveCharAsString: boolean): string[] {
    const args: string[] = [];
    while (this.peek().kind !== 'eof' && this.peek().value !== ')') {
      if (preserveCharAsString && this.peek().kind === 'char' && (this.peek(1).value === ',' || this.peek(1).value === ')')) {
        const raw = this.next().value;
        const decoded = decodeCharLiteral(raw);
        args.push(JSON.stringify(decoded.str));
      } else {
        args.push(this.parseExpression());
      }
      if (!this.match('punct', ',')) break;
    }
    return args;
  }

  private parsePrimary(): string {
    const t = this.peek();
    if (t.kind === 'number') {
      this.next();
      return t.value;
    }
    if (t.kind === 'string') {
      this.next();
      return t.value;
    }
    if (t.kind === 'char') {
      this.next();
      return String(decodeCharLiteral(t.value).code);
    }
    if (t.kind === 'ident') {
      this.next();
      return t.value;
    }
    if (this.match('punct', '(')) {
      const inner = this.parseExpression();
      this.expect('punct', ')');
      return `(${inner})`;
    }
    // C++ lambda expression: []() { ... } or [=]() { ... }
    if (this.match('punct', '[')) {
      while (this.peek().kind !== 'eof' && this.peek().value !== ']') this.next();
      this.expect('punct', ']');
      const params: string[] = [];
      if (this.match('punct', '(')) {
        while (this.peek().kind !== 'eof' && this.peek().value !== ')') {
          if (this.isTypeStart()) this.consumeTypeSpec();
          if (this.peek().kind === 'ident') params.push(this.next().value);
          if (!this.match('punct', ',')) break;
        }
        this.expect('punct', ')');
      }
      const body = this.parseBlock(true);
      return `(async (${params.join(', ')}) => ${body})`;
    }
    throw new Error(`Sketch syntax error on line ${t.line}: unexpected "${t.value || t.kind}"`);
  }

  private parseBraceInitializer(): string {
    this.expect('punct', '{');
    const items: string[] = [];
    while (this.peek().kind !== 'eof' && this.peek().value !== '}') {
      if (this.peek().value === '{') {
        items.push(this.parseBraceInitializer());
      } else {
        items.push(this.parseExpression());
      }
      if (!this.match('punct', ',')) break;
    }
    this.expect('punct', '}');
    return `[${items.join(', ')}]`;
  }
}

export interface CompiledSketch {
  defines: Record<string, string>;
  jsCode: string;
  run: (runtime: VirtualArduinoRuntime) => Promise<void>;
}

export function compileArduinoSketch(sketchSource: string): CompiledSketch {
  const { code, defines } = preprocessArduinoSource(sketchSource);
  const tokens = tokenize(code);
  const transpiler = new Transpiler(tokens);
  const { jsCode, hasSetup, hasLoop } = transpiler.compile();

  const wrapperBody = `
    const INPUT = ${PIN_INPUT};
    const OUTPUT = ${PIN_OUTPUT};
    const INPUT_PULLUP = ${PIN_INPUT_PULLUP};
    const LOW = ${PIN_LOW};
    const HIGH = ${PIN_HIGH};
    const CHANGE = 1;
    const FALLING = 2;
    const RISING = 3;
    const LED_BUILTIN = 13;
    const SSD1306_BLACK = ${SSD1306_BLACK};
    const SSD1306_WHITE = ${SSD1306_WHITE};
    const SSD1306_INVERSE = ${SSD1306_INVERSE};
    const SSD1306_SWITCHCAPVCC = ${SSD1306_SWITCHCAPVCC};
    const SH110X_BLACK = ${SSD1306_BLACK};
    const SH110X_WHITE = ${SSD1306_WHITE};
    const ILI9341_BLACK = 0x0000;
    const ILI9341_WHITE = 0xFFFF;
    const ILI9341_RED = 0xF800;
    const ILI9341_GREEN = 0x07E0;
    const ILI9341_BLUE = 0x001F;
    const ILI9341_CYAN = 0x07FF;
    const ILI9341_MAGENTA = 0xF81F;
    const ILI9341_YELLOW = 0xFFE0;
    const ILI9341_ORANGE = 0xFD20;
    const DHT11 = 11, DHT22 = 22;
    const NEO_GRB = 6, NEO_RGB = 2, NEO_KHZ800 = 256;
    const A0 = 14, A1 = 15, A2 = 16, A3 = 17, A4 = 18, A5 = 19, A6 = 20, A7 = 21;
    const D0 = 'D0', D1 = 'D1', D2 = 'D2', D3 = 'D3', D4 = 'D4', D5 = 'D5', D6 = 'D6', D7 = 'D7', D8 = 'D8';
    const GP0 = 0, GP1 = 1, GP2 = 2, GP3 = 3, GP4 = 4, GP5 = 5, GP6 = 6, GP7 = 7, GP8 = 8, GP9 = 9;
    const GP10 = 10, GP11 = 11, GP12 = 12, GP13 = 13, GP14 = 14, GP15 = 15, GP16 = 16, GP17 = 17, GP18 = 18, GP19 = 19;
    const GP20 = 20, GP21 = 21, GP22 = 22, GP25 = 25, GP26 = 26, GP27 = 27, GP28 = 28;
    const PA0 = 'PA0', PA1 = 'PA1', PA2 = 'PA2', PA3 = 'PA3', PA4 = 'PA4', PA5 = 'PA5', PA6 = 'PA6', PA7 = 'PA7';
    const PB0 = 'PB0', PB1 = 'PB1', PB3 = 'PB3', PB4 = 'PB4', PB5 = 'PB5', PB6 = 'PB6', PB7 = 'PB7', PB8 = 'PB8', PB9 = 'PB9', PB12 = 'PB12', PB13 = 'PB13', PB14 = 'PB14', PB15 = 'PB15', PC13 = 'PC13';
    const makeKeymap = (k) => k;
    const Wire = { begin: () => {} };
    const SPI = { begin: () => {} };
    const EEPROM = __rt.createEEPROM();
    const WL_CONNECTED = 3;
    const WiFi = {
      begin: () => {},
      softAP: () => true,
      status: () => 3,
      localIP: () => '192.168.1.23',
      softAPIP: () => '192.168.4.1',
    };
    const Serial = {
      begin: () => {},
      print: (v, d) => __rt.serialPrint(v, d),
      println: (v = '', d) => __rt.serialPrintln(v, d),
      printf: (fmt, ...args) => __rt.serialPrintf(fmt, ...args),
      available: () => 0,
      read: () => -1,
    };

    ${jsCode}

    ${hasSetup ? 'await setup();' : ''}
    ${hasLoop ? 'while (true) { await __rt.tick(); await loop(); }' : ''}
  `;

  let asyncRunner: (rt: VirtualArduinoRuntime) => Promise<void>;
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      argName: string,
      body: string,
    ) => (rt: VirtualArduinoRuntime) => Promise<void>;
    asyncRunner = new AsyncFunction('__rt', wrapperBody);
  } catch (err) {
    throw new Error(
      `Transpiler internal error: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  return {
    defines,
    jsCode,
    run: async (runtime: VirtualArduinoRuntime) => {
      await asyncRunner(runtime);
    },
  };
}
