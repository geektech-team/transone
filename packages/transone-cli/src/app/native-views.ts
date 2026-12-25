import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ResolvedAppConfig, NativeViewsConfig } from '../types';
import { nativeString } from './runtime-codegen';
import type { NativeDialect, NativeSourceSet } from './types';

export async function collectNativeViews(
  app: ResolvedAppConfig,
  dialect: NativeDialect
): Promise<NativeSourceSet> {
  const views = app.nativeViews!;
  if (dialect.id === 'app-harmony')
    throw new Error('nativeViews supports iOS and Android');
  if (
    !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(app.bundleId) ||
    !/^\d+(?:\.\d+){0,2}$/.test(app.minPlatformVersion) ||
    /[\r\n\\]/.test(app.appName)
  ) {
    throw new Error('Invalid nativeViews bundleId, version or app name');
  }
  const ios = dialect.id === 'app-ios';
  const ext = ios ? '.swift' : '.kt';
  const names: string[] = [];
  const seen = new Set([
    'mainactivity.kt',
    'contentview.swift',
    'transoneapp.swift',
  ]);
  for (const file of await readdir(views.sourceDir, { withFileTypes: true })) {
    if (!file.name.endsWith(ext)) continue;
    if (
      !file.isFile() ||
      !/^[a-zA-Z_][a-zA-Z0-9_]*\.(swift|kt)$/.test(file.name) ||
      seen.has(file.name.toLowerCase())
    ) {
      throw new Error('Invalid or reserved native source name: ' + file.name);
    }
    seen.add(file.name.toLowerCase());
    names.push(file.name);
  }
  if (!names.length)
    throw new Error('No ' + ext + ' files in ' + views.sourceDir);
  const files: Record<string, string | Uint8Array> = {};
  const dir = ios
    ? 'TransOneApp/'
    : 'app/src/main/java/' + app.bundleId.replace(/\./g, '/') + '/';
  for (const name of names.sort()) {
    files[dir + name] = await readFile(join(views.sourceDir, name), 'utf8');
  }
  if (views.icon) {
    const bytes = await readFile(views.icon);
    if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
      throw new Error('App icon must be PNG');
    if (ios) {
      const catalog = 'TransOneApp/Assets.xcassets/AppIcon.appiconset/';
      files[catalog + 'Icon.png'] = bytes;
      files[catalog + 'Contents.json'] = JSON.stringify({
        images: [
          {
            filename: 'Icon.png',
            idiom: 'universal',
            platform: 'ios',
            size: '1024x1024',
          },
        ],
        info: { author: 'xcode', version: 1 },
      });
    } else files['app/src/main/res/mipmap-nodpi/ic_launcher.png'] = bytes;
  }
  if (!ios && app.host?.startsWith('http:')) {
    const domain = new URL(app.host).hostname;
    files['app/src/main/res/xml/transone_network.xml'] =
      `<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="true"><domain>${domain}</domain></domain-config></network-security-config>\n`;
  }
  return {
    names,
    files,
    views,
    assets: !!app.host || existsSync(app.publicDir),
  };
}

export function swiftViews(views: NativeViewsConfig) {
  const q = (s: string) => nativeString(s, 'swift');
  const tabs = views.tabs
    ?.map(
      (tab) =>
        `      content(${q(tab.id)}).tabItem { Label(${q(tab.title)}, systemImage: ${q(tab.icon || 'circle')}) }.tag(${q(tab.id)})`
    )
    .join('\n');
  return (
    `import SwiftUI
struct ContentView: View {
  var body: some View { ${views.root}() }
}
` +
    (tabs
      ? `
struct TransOneTabs<Content: View>: View {
  @Binding var selection: String
  @ViewBuilder let content: (String) -> Content
  var body: some View {
    TabView(selection: $selection) {
${tabs}
    }
  }
}
`
      : '')
  );
}

export function composeTabs(views: NativeViewsConfig) {
  if (!views.tabs) return '';
  const q = (s: string) => nativeString(s, 'kotlin');
  const items = views.tabs
    .map((tab) => {
      const icon = tab.icon || 'Home';
      if (!/^[A-Z][A-Za-z0-9]*$/.test(icon))
        throw new Error('Expected Compose icon name');
      return `      NavigationBarItem(selected = page == ${q(tab.id)}, onClick = { page = ${q(tab.id)} },
        icon = { Icon(Icons.Filled.${icon}, contentDescription = null) }, label = { Text(${q(tab.title)}) })`;
    })
    .join('\n');
  return `
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.foundation.layout.Box

@Composable
fun TransOneTabs(content: @Composable (String) -> Unit) {
  var page by rememberSaveable { mutableStateOf(${q(views.tabs[0].id)}) }
  Scaffold(bottomBar = {
    NavigationBar {
${items}
    }
  }) { inset -> Box(Modifier.padding(inset)) { content(page) } }
}
`;
}

export function xcodeFiles(
  sources: string[],
  withIcon: boolean,
  assets: boolean
) {
  const entries = [
    ...sources.map((name) => ({
      name,
      type: 'sourcecode.swift',
      source: true,
    })),
    ...(withIcon
      ? [
          {
            name: 'Assets.xcassets',
            type: 'folder.assetcatalog',
            source: false,
          },
        ]
      : []),
    ...(assets ? [{ name: 'Assets', type: 'folder', source: false }] : []),
  ].map((item, i) => ({
    ...item,
    ref: 'B1' + String(i).padStart(22, '0'),
    id: 'B2' + String(i).padStart(22, '0'),
  }));
  return {
    build: entries
      .map((e) => `    ${e.id} = {isa = PBXBuildFile; fileRef = ${e.ref}; };`)
      .join('\n'),
    references: entries
      .map(
        (e) =>
          `    ${e.ref} = {isa = PBXFileReference; lastKnownFileType = ${e.type}; path = ${e.name}; sourceTree = "<group>"; };`
      )
      .join('\n'),
    group: entries.map((e) => e.ref + ', ').join(''),
    sources: entries
      .filter((e) => e.source)
      .map((e) => e.id + ', ')
      .join(''),
    resources: entries
      .filter((e) => !e.source)
      .map((e) => e.id + ', ')
      .join(''),
  };
}
