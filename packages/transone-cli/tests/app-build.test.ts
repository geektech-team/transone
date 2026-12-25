import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'bun:test';
import { resolveConfig } from '../src/config';
import { build } from '../src/build';

const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'transone-cli-app-'));
  roots.push(root);
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'main.ts'), 'export const app = {};\n');
  return root;
}

afterEach(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
  roots.length = 0;
});

describe('app configuration', () => {
  it('resolves native app defaults for iOS', async () => {
    const root = makeRoot();
    const config = await resolveConfig({ root, target: 'app-ios' });

    expect(config.app).toEqual({
      appName: 'TransOne',
      bundleId: 'com.transone.app',
      outDir: join(root, 'dist', 'build', 'app-ios'),
      minPlatformVersion: '16.0',
      publicDir: join(root, 'public'),
      pages: { '/': join(root, 'src', 'main.ts') },
    });
  });

  it('selects the active platform app override', async () => {
    const root = makeRoot();
    const config = await resolveConfig({
      root,
      target: 'app-android',
      config: {
        app: {
          'app-android': { appName: 'Android Counter' },
        },
      },
    });

    expect(config.app?.appName).toBe('Android Counter');
    expect(config.app?.outDir).toBe(join(root, 'dist', 'build', 'app-android'));
  });

  it('rejects mixed flat and platform app configuration', async () => {
    const root = makeRoot();
    await expect(
      resolveConfig({
        root,
        target: 'app-ios',
        config: { app: { appName: 'Counter', 'app-ios': {} } },
      })
    ).rejects.toThrow(/Config app cannot mix flat fields with platform keys/);
  });
});

describe('native app build', () => {
  it.each([
    ['app-ios', 'TransOneApp/ContentView.swift', '@State private var count: Int = 0'],
    ['app-android', 'app/src/main/AndroidManifest.xml', 'Counter'],
    ['app-harmony', 'entry/src/main/ets/pages/Index.ets', '@Entry'],
  ] as const)('generates a native %s project', async (target, file, marker) => {
    const root = makeRoot();
    writeFileSync(join(root, 'src', 'main.ts'), `
      export class App {
        initState() { return { count: 0 }; }
        increment() { this.state.count += 1; }
        render() { return { tag: 'main', children: [
          { tag: 'text', children: ['count: {{count}}'] },
          { tag: 'button', listeners: { click: () => this.increment() }, children: ['+1'] }
        ] }; }
      }
    `);
    const result = await build({ root, target, config: { app: { appName: 'Counter' } } });
    expect(readFileSync(join(result.outDir, file), 'utf8')).toContain(marker);
  });

  it('uses each platform native text interpolation syntax', async () => {
    const root = makeRoot();
    writeFileSync(join(root, 'src', 'main.ts'), `
      export class App { initState() { return { count: 0 }; }
        render() { return { tag: 'main', children: [
          { tag: 'text', children: ['count: {{count}}'] }
        ] }; }
      }
    `);
    const ios = await build({ root, target: 'app-ios' });
    const android = await build({ root, target: 'app-android' });
    const harmony = await build({ root, target: 'app-harmony' });
    expect(readFileSync(join(ios.outDir, 'TransOneApp/ContentView.swift'), 'utf8')).toContain('Text("count: \\(count)")');
    expect(readFileSync(join(android.outDir, 'app/src/main/java/com/transone/app/MainActivity.kt'), 'utf8')).toContain('Text("count: $count")');
    expect(readFileSync(join(harmony.outDir, 'entry/src/main/ets/pages/Index.ets'), 'utf8')).toContain('Text("count: " + this.count)');
  });

  it('emits an Xcode project with an application target and Swift source build phase', async () => {
    const root = makeRoot();
    writeFileSync(join(root, 'src', 'main.ts'), `
      export class App { render() { return { tag: 'main', children: [] }; } }
    `);
    const result = await build({ root, target: 'app-ios' });
    const project = readFileSync(
      join(result.outDir, 'TransOneApp.xcodeproj/project.pbxproj'),
      'utf8'
    );
    expect(project).toContain('isa = PBXProject;');
    expect(project).toContain('isa = PBXNativeTarget;');
    expect(project).toContain('isa = PBXSourcesBuildPhase;');
    expect(project).toContain('ContentView.swift in Sources');
    expect(project).toContain('PRODUCT_BUNDLE_IDENTIFIER = com.transone.app;');
  });

  it('connects the generated Android app module to its launcher activity', async () => {
    const root = makeRoot();
    writeFileSync(
      join(root, 'src', 'main.ts'),
      `
      export class App { render() { return { tag: 'main', children: [] }; } }
    `
    );
    const bundleId = 'com.example.counter';
    const { outDir } = await build({
      root,
      target: 'app-android',
      config: { app: { bundleId, appName: 'Counter & Co' } },
    });
    const read = (path: string) => readFileSync(join(outDir, path), 'utf8');
    expect(read('settings.gradle.kts')).toContain('include(":app")');
    const module = read('app/build.gradle.kts');
    expect(module).toContain('id("com.android.application")');
    expect(module).not.toContain('apply false');
    expect(module).toContain('compose = true');
    expect(module).toContain(`applicationId = "${bundleId}"`);
    const manifest = read('app/src/main/AndroidManifest.xml');
    expect(manifest).toContain('android:label="Counter &amp; Co"');
    expect(manifest).toContain('android:name=".MainActivity"');
    expect(manifest).toContain('android.intent.category.LAUNCHER');
    expect(
      read('app/src/main/java/com/example/counter/MainActivity.kt')
    ).toContain(`package ${bundleId}`);
  });

  it('connects the generated HarmonyOS Stage entry ability to its ArkUI page', async () => {
    const root = makeRoot();
    writeFileSync(
      join(root, 'src', 'main.ts'),
      `
      export class App { render() { return { tag: 'main', children: [] }; } }
    `
    );
    const { outDir } = await build({
      root,
      target: 'app-harmony',
      config: { app: { appName: 'Counter "Pro"' } },
    });
    const read = (path: string) => readFileSync(join(outDir, path), 'utf8');
    expect(read('hvigorfile.ts')).toContain('appTasks');
    const profile = JSON.parse(read('build-profile.json5'));
    const [{ name, srcPath }] = profile.modules;
    expect(read(`${srcPath}/hvigorfile.ts`)).toContain('hapTasks');
    const entry = `${srcPath}/src/main`;
    const { module } = JSON.parse(read(`${entry}/module.json5`));
    expect(module.name).toBe(name);
    const ability = module.abilities.find(
      (candidate: { name: string }) => candidate.name === module.mainElement
    );
    expect(ability.exported).toBe(true);
    const pages = module.pages.replace('$profile:', '');
    const {
      src: [page],
    } = JSON.parse(read(`${entry}/resources/base/profile/${pages}.json`));
    expect(read(`${entry}/${ability.srcEntry}`)).toContain(
      `loadContent('${page}'`
    );
    expect(read(`${entry}/ets/${page}.ets`)).toContain('@Entry');
    expect(
      JSON.parse(read('AppScope/resources/base/element/string.json')).string[0]
        .value
    ).toBe('Counter "Pro"');
  });

  it('rejects unsupported source before replacing existing output', async () => {
    const root = makeRoot();
    writeFileSync(join(root, 'src', 'main.ts'), `
      export class App {
        render() { return { tag: 'main', children: [
          { tag: 'text', children: ['ok'] }
        ] }; }
      }
    `);
    const first = await build({ root, target: 'app-ios' });
    const output = join(first.outDir, 'TransOneApp', 'ContentView.swift');
    const before = readFileSync(output, 'utf8');
    writeFileSync(join(root, 'src', 'main.ts'), `
      export class App { render() { return { tag: 'input' }; } }
    `);

    await expect(build({ root, target: 'app-ios' })).rejects.toThrow(
      /不支持的原生节点: input/
    );
    expect(readFileSync(output, 'utf8')).toBe(before);
  });
});

it.each([
  ['app-ios', 'TransOneApp/Assets'],
  ['app-android', 'app/src/main/assets'],
  ['app-harmony', 'entry/src/main/resources/rawfile'],
] as const)('writes host into %s generated resources', async (target, resources) => {
  const root = makeRoot();
  writeFileSync(join(root, 'src/main.ts'), `export class App {
    render() { return { tag: 'main', children: [] }; }
  }`);
  const result = await build({ root, target, config: { app: { host: 'https://api.test' } } });
  expect(JSON.parse(readFileSync(join(result.outDir, resources, 'transone.config.json'), 'utf8')))
    .toEqual({ host: 'https://api.test' });
});

describe('native views as a platform entry', () => {
  const nativeViews = { sourceDir: 'src', root: 'FamilyView', tabs: [{id:'home', title:'Home'}] };
  it('adds only platform sources and configures native tabs, resources and networking', async () => {
    const root = makeRoot();
    writeFileSync(join(root, 'src/Family.swift'), 'import SwiftUI\nstruct FamilyView: View { var body: some View { Text("Home") } }');
    writeFileSync(join(root, 'src/Family.kt'), 'package com.transone.app\n@androidx.compose.runtime.Composable fun FamilyView() {}');
    const config = { app: { host:'http://10.0.2.2:3100', nativeViews } };
    const ios = await build({root, target:'app-ios', config});
    const swift = readFileSync(join(ios.outDir, 'TransOneApp/ContentView.swift'), 'utf8');
    expect(swift).toContain('FamilyView()');
    expect(swift).toContain('content("home")');
    const pbx = readFileSync(join(ios.outDir, 'TransOneApp.xcodeproj/project.pbxproj'), 'utf8');
    expect(pbx).toContain('path = Family.swift');
    expect(pbx).toContain('path = Assets;');
    expect(pbx).not.toContain('Family.kt');
    const android = await build({root, target:'app-android', config});
    const main = join(android.outDir,'app/src/main');
    const activity = readFileSync(join(main, 'java/com/transone/app/MainActivity.kt'),'utf8');
    expect(activity).toContain('FamilyView()');
    expect(activity).toContain('NavigationBarItem(');
    expect(readFileSync(join(main,'res/xml/transone_network.xml'),'utf8')).toContain('<domain>10.0.2.2</domain>');
    const manifest = readFileSync(join(main, 'AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('android.permission.INTERNET');
    expect(manifest).toContain('NoActionBar');
    expect(manifest).toContain('adjustResize');
    for (const resource of [join(ios.outDir,'TransOneApp/Assets'),join(main,'assets')]) {
      expect(JSON.parse(readFileSync(join(resource,'transone.config.json'),'utf8'))).toEqual({host:config.app.host});
    }
  });

  it('rejects malformed sources, conflicting roots and duplicate tabs before publication', async () => {
    const root = makeRoot();
    const generate = (views: typeof nativeViews) => build({root, target:'app-ios', config:{app:{nativeViews:views}}});
    await expect(generate(nativeViews)).rejects.toThrow(/No .swift files/);
    await expect(generate({...nativeViews, root:'Test()'})).rejects.toThrow(/root identifier/);
    await expect(generate({...nativeViews, tabs:[...nativeViews.tabs,...nativeViews.tabs]})).rejects.toThrow(/unique ids/);
    writeFileSync(join(root,'src/ContentView.swift'),'');
    await expect(generate(nativeViews)).rejects.toThrow(/reserved/);
  });
});
