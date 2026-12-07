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

function fixture(runtime: boolean): { root: string; entry: string } {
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
      { tag: 'button', props: { style: { padding: 12, borderRadius: 8, backgroundColor: '#2563eb', color: '#fff', width: 100, textAlign: 'start' } }, children: ['+1'], listeners: { click: () => this.increment() } },
      { tag: 'button', props: { style: { textAlign: 'start' } }, children: ['Compact'], listeners: { click: () => this.increment() } }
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

  it(`locates an invalid style value and preserves the previous ${path} build`, async () => {
    const { root, entry } = fixture(runtime);
    const options = { root, target: 'app-ios', config: { entry } } as const;
    const result = await build(options);
    const output = join(result.outDir, 'TransOneApp/ContentView.swift');
    const before = readFileSync(output, 'utf8');
    const source = readFileSync(entry, 'utf8');
    const invalid = source.replace("'#f8fafc'", "'#incorrect'");
    writeFileSync(entry, invalid);
    const lines = invalid.slice(0, invalid.indexOf("'#incorrect'")).split('\n');
    await expect(build(options)).rejects.toThrow(
      `${entry}:${lines.length}:${lines[lines.length - 1].length + 1}`
    );
    expect(readFileSync(output, 'utf8')).toBe(before);
  });
}
