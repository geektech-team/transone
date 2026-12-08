import { afterEach, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from '../src/build';

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function fixture(
  runtime: boolean,
  fillWidth = false
): { root: string; entry: string } {
  const root = mkdtempSync(join(tmpdir(), 'transone-native-style-'));
  roots.push(root);
  if (runtime) {
    writeFileSync(
      join(root, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          moduleResolution: 'Bundler',
          module: 'ESNext',
          paths: {
            transone: [resolve(import.meta.dir, '../../transone/lib/index.ts')],
          },
        },
      })
    );
  }
  const card = fillWidth
    ? `,
      { tag: 'div', props: { style: { width: 220, padding: 10 } }, children: [
        { tag: 'div', props: { style: { width: '100%', margin: 6, padding: 4, backgroundColor: '#fff' } }, children: [
          { tag: 'text', props: { style: { width: '100%', textAlign: 'end' } }, children: ['Card title'] },
          { tag: 'button', props: { style: { width: '100%', height: '44px', margin: 2, padding: 8, textAlign: 'start' } }, children: ['Continue'], listeners: { click: () => this.increment() } },
          { tag: 'text', props: { style: { width: 260 } }, children: ['Fixed child'] }
        ] }
      ] }`
    : '';
  const entry = join(root, 'main.ts');
  writeFileSync(
    entry,
    `${runtime ? "import { BaseComponent, Emit, createApp } from 'transone';" : ''}
export class Counter ${runtime ? 'extends BaseComponent' : ''} {
  initState() { return { count: 0 }; }
  initStyles() {}
  ${runtime ? "@Emit('change')" : ''}
  increment() { this.state.count += 1; }
  render() {
    return { tag: 'main', props: { style: { padding: 24, backgroundColor: '#f8fafc', color: 'purple' } }, children: [
      { tag: 'text', props: { style: { fontSize: '12px', fontWeight: 700, margin: 3, width: 90, textAlign: 'end' } }, children: ['Count: {{count}}'] },
      { tag: 'button', props: { style: { padding: 12, borderRadius: 8, backgroundColor: '#2563eb', color: '#fff', width: '100px', textAlign: 'start' } }, children: ['+1'], listeners: { click: () => this.increment() } },
      { tag: 'button', props: { style: { textAlign: 'start' } }, children: ['Compact'], listeners: { click: () => this.increment() } }${card}
    ] };
  }
}
${runtime ? 'createApp({ root: Counter }).mount();' : ''}
`
  );
  return { root, entry };
}

for (const runtime of [false, true]) {
  const path = runtime ? 'component runtime' : 'plain class';
  it.each([
    [
      'app-ios',
      [
        '.padding(24)',
        '.background(Color(',
        '.font(.system(size: 12, weight: .bold))',
        '.foregroundColor(Color(',
        '.multilineTextAlignment(.trailing).frame(width: 90, alignment: .trailing)',
        '.multilineTextAlignment(.leading).padding(12).frame(width: 100, alignment: .leading)',
        '.multilineTextAlignment(.leading).contentShape(Rectangle())',
        '.clipShape(RoundedRectangle(cornerRadius: 8))',
      ],
    ],
    [
      'app-android',
      [
        'Column(modifier = Modifier.background(Color(0xfff8fafc)).padding(24.dp))',
        'fontSize = 12.sp',
        'fontWeight = FontWeight(700)',
        'color = Color(0xff800080)',
        'textAlign = TextAlign.End',
        'shape = RoundedCornerShape(8.dp)',
        'colors = ButtonDefaults.buttonColors(containerColor = Color(0xff2563eb)',
        'contentPadding = PaddingValues(12.dp)',
        'modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Start',
      ],
    ],
    [
      'app-harmony',
      [
        '.backgroundColor("#f8fafc").padding(24)',
        '.fontSize(12)',
        '.fontWeight(700)',
        '.fontColor("#800080")',
        '.textAlign(TextAlign.End)',
        '.width(90)',
        'type: ButtonType.Normal',
        '.borderRadius(8)',
        '.textAlign(TextAlign.Start).width("100%")',
      ],
    ],
  ] as const)(
    `emits static styles for %s via the ${path}`,
    async (target, expected) => {
      const { root, entry } = fixture(runtime);
      const result = await build({ root, target, config: { entry } });
      const file = result.assetsBuilt.find((path) =>
        /(?:ContentView\.swift|MainActivity\.kt|Index\.ets)$/.test(path)
      )!;
      const output = readFileSync(file, 'utf8');
      expect(output.includes('class TnRuntime')).toBe(runtime);
      for (const marker of expected) expect(output).toContain(marker);
      if (target === 'app-android') {
        expect(output.match(/Modifier\.fillMaxWidth\(\)/g)).toHaveLength(1);
      } else if (target === 'app-harmony') {
        expect(output.match(/\.width\("100%"\)/g)).toHaveLength(1);
      }
    }
  );

  it.each([
    [
      'app-ios',
      [
        '.padding(10).frame(width: 220)',
        '.padding(4).frame(minWidth: 0, maxWidth: .infinity).background(Color(red: 1, green: 1, blue: 1, opacity: 1)).padding(6)',
        '.multilineTextAlignment(.trailing).frame(minWidth: 0, maxWidth: .infinity, alignment: .trailing)',
        '.multilineTextAlignment(.leading).padding(8).frame(height: 44).frame(minWidth: 0, maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())',
        '}.buttonStyle(PlainButtonStyle()).padding(2)',
        '.frame(width: 260)',
      ],
    ],
    [
      'app-android',
      [
        'Column(modifier = Modifier.width(220.dp).padding(10.dp))',
        'Column(modifier = Modifier.padding(6.dp).fillMaxWidth().background(Color(0xffffffff)).padding(4.dp))',
        'Modifier.fillMaxWidth(), color = Color(0xff800080), textAlign = TextAlign.End',
        'modifier = Modifier.padding(2.dp).fillMaxWidth().height(44.dp)',
        'contentPadding = PaddingValues(8.dp)',
      ],
    ],
    [
      'app-harmony',
      [
        '.padding(10).width(220)',
        '.backgroundColor("#ffffff").padding(4).width("calc(100% - 12vp)").margin(6)',
        '.textAlign(TextAlign.End).width("100%")',
        '.padding(8).width("calc(100% - 4vp)").height(44).margin(2).onClick(',
      ],
    ],
  ] as const)(
    `fills the parent width on %s via the ${path}`,
    async (target, expected) => {
      const { root, entry } = fixture(runtime, true);
      const result = await build({ root, target, config: { entry } });
      const file = result.assetsBuilt.find((path) =>
        /(?:ContentView\.swift|MainActivity\.kt|Index\.ets)$/.test(path)
      )!;
      const output = readFileSync(file, 'utf8');
      for (const marker of expected) expect(output).toContain(marker);
    }
  );

  it.each([
    ['backgroundColor', "'#incorrect'", "backgroundColor: '#f8fafc'"],
    ['width', "'50%'", 'width: 90'],
    ['height', "'100%'", 'width: 90'],
  ])(
    `locates invalid %s value %s and preserves the previous ${path} build`,
    async (property, value, from) => {
      const { root, entry } = fixture(runtime);
      const options = { root, target: 'app-ios', config: { entry } } as const;
      const result = await build(options);
      const output = join(result.outDir, 'TransOneApp/ContentView.swift');
      const before = readFileSync(output, 'utf8');
      const source = readFileSync(entry, 'utf8');
      const prefix = `${property}: `;
      const invalid = source.replace(from, prefix + value);
      writeFileSync(entry, invalid);
      const valueOffset = source.indexOf(from) + prefix.length;
      const lines = invalid.slice(0, valueOffset).split('\n');
      await expect(build(options)).rejects.toThrow(
        `${entry}:${lines.length}:${lines[lines.length - 1].length + 1} 样式 ${property}`
      );
      expect(readFileSync(output, 'utf8')).toBe(before);
    }
  );
}
