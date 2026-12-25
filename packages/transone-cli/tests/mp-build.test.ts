import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'bun:test';
import { build } from '../src/build';
import type { MiniProgramConfig } from '../src/types';

const roots: string[] = [];
const frameworkEntryPath = join(
  import.meta.dir,
  '..',
  '..',
  'transone',
  'lib',
  'index.ts'
);

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'transone-cli-mp-'));
  roots.push(root);

  mkdirSync(join(root, 'src'));
  writeFileSync(
    join(root, 'src', 'main.ts'),
    `
      import { createApp, Component, h, each } from '${frameworkEntryPath}';
      import { Badge } from './components/Badge';

      export class App extends Component {
        initState() {
          return { list: [{ id: 1, name: 'a' }, { id: 2, name: 'b' }], title: 'TransOne MP' };
        }
        initStyles() {
          this.styleManager.addStyle('base', { selector: 'body', properties: { margin: '0' } });
          this.styleManager.addStyle('card', { selector: '.card', properties: { color: '#333' } });
        }
        render() {
          return h('div', { class: 'card', onClick: () => this.onTap() }, [
            h('span', {}, this.state.title),
            each(this.state.list, (item) => h('span', {}, item.name)),
            createComponent({ component: Badge, props: { label: 'badge' } }),
          ]);
        }
        onTap() {
          this.setState({ title: 'tapped' });
        }
      }

      export const app = createApp({ root: App });
    `
  );

  mkdirSync(join(root, 'src', 'components'));
  writeFileSync(
    join(root, 'src', 'components', 'Badge.ts'),
    `
      import { Component, h, slot } from '${frameworkEntryPath}';

      export class Badge extends Component {
        render() {
          return h('div', {}, [this.props.label, slot('default')]);
        }
      }
    `
  );

  writeFileSync(
    join(root, 'transone.config.ts'),
    `
      export default {
        entry: 'src/main.ts',
        mp: {
          appId: 'wx1234567890',
          navigationBarTitleText: 'MP App',
          pages: { '/': 'src/main.ts', '/about': 'src/main.ts' },
        },
      };
    `
  );

  return root;
}

describe('mp build', () => {
  afterEach(() => {
    for (const root of roots) {
      rmSync(root, { recursive: true, force: true });
    }
    roots.length = 0;
  });

  it('在支付宝多行输入框中显式绑定计数和受控属性', async () => {
    const root = makeRoot();
    writeFileSync(
      join(root, 'src', 'main.ts'),
      `
        import { createApp, Component, h } from '${frameworkEntryPath}';

        class App extends Component {
          initState() { return {}; }
          initStyles() {}
          render() {
            return h('textarea', { showCount: false, controlled: true });
          }
        }

        export const app = createApp({ root: App });
      `
    );
    const alipay = await build({ root, target: 'mp-alipay' });
    const axml = readFileSync(
      join(alipay.outDir, 'pages/index/index.axml'),
      'utf8'
    );
    expect(axml).toContain('show-count="{{false}}"');
    expect(axml).toContain('controlled="{{true}}"');

    const weixin = await build({ root, target: 'mp-weixin' });
    const wxml = readFileSync(
      join(weixin.outDir, 'pages/index/index.wxml'),
      'utf8'
    );
    expect(wxml).not.toContain('show-count');
    expect(wxml).not.toContain('controlled');
  });

  it.each([
    ['mp-weixin', 'wxml', 'wx', 'bindchange', true],
    ['mp-alipay', 'axml', 'a', 'onChange', false],
    ['mp-bytedance', 'ttml', 'tt', 'bindchange', true],
    ['mp-xiaohongshu', 'xhsml', 'xhs', 'bindchange', false],
  ] as const)(
    '为 %s 多列滚轮生成原生属性、渲染指令和 change 绑定',
    async (target, extension, prefix, binding, immediate) => {
      const root = makeRoot();
      writeFileSync(
        join(root, 'src', 'main.ts'),
        `
        import { createApp, Component, h, each } from '${frameworkEntryPath}';

        class App extends Component {
          initState() {
            return {
              open: true,
              indices: [0],
              columns: [{ part: 'year', options: [{ value: 2026, label: '2026年' }] }],
            };
          }
          render() {
            return h('picker-view', {
              value: \`\${this.state.indices}\`,
              indicatorStyle: 'height: 40px;',
              immediateChange: true,
            }, each(this.state.columns, (column) => h('picker-view-column', {},
              each(column.options, (option) => h('view', {}, [option.label]), (option) => option.value)
            ), (column) => column.part), { change: (event) => this.onChange(event) }, undefined, { if: this.state.open });
          }
          onChange(event) {
            this.setState({ indices: event.detail.value });
          }
        }

        export const app = createApp({ root: App });
      `
      );

      const { outDir } = await build({ root, target });
      const template = readFileSync(
        join(outDir, 'pages/index', `index.${extension}`),
        'utf8'
      );
      expect(template).toContain('value="{{indices}}"');
      expect(template).toContain('indicator-style="height: 40px;"');
      expect(template.includes('immediate-change=')).toBe(immediate);
      if (immediate) expect(template).toContain('immediate-change="{{true}}"');
      expect(template).toContain(`${binding}="onChange"`);
      expect(template).toContain(`${prefix}:if="{{open}}"`);
      expect(template).toContain(`${prefix}:for="{{columns}}"`);
      expect(template).toContain('<picker-view-column>');
      expect(template).toContain(`${prefix}:for="{{column.options}}"`);
    },
    30_000
  );

  it('transone build --mp-weixin 生成原生小程序工程', async () => {
    const root = makeRoot();
    const result = await build({ root, target: 'mp-weixin' });
    const out = join(root, 'dist', 'build', 'mp-weixin');
    expect(result.outDir).toBe(out);
    expect(result.assetsBuilt.length).toBeGreaterThan(0);

    // app.json：页面清单 + 全局导航栏
    const appJson = JSON.parse(readFileSync(join(out, 'app.json'), 'utf8'));
    expect(appJson.pages).toEqual(['pages/index/index', 'pages/about/about']);
    expect(appJson.window.navigationBarTitleText).toBe('MP App');
    expect(appJson.lazyCodeLoading).toBe('requiredComponents');

    // project.config.json：appid
    const projectConfig = JSON.parse(
      readFileSync(join(out, 'project.config.json'), 'utf8')
    );
    expect(projectConfig.appid).toBe('wx1234567890');

    // 页面四件套
    for (const file of ['index.wxml', 'index.wxss', 'index.js', 'index.json']) {
      expect(existsSync(join(out, 'pages', 'index', file))).toBe(true);
    }
    const wxml = readFileSync(
      join(out, 'pages', 'index', 'index.wxml'),
      'utf8'
    );
    expect(wxml).toContain('wx:for="{{list}}"');
    expect(wxml).toContain('<badge label="badge">');
    expect(wxml).toContain('{{title}}');
    expect(wxml).toContain('bindtap="onTap"');

    const pageJs = readFileSync(
      join(out, 'pages', 'index', 'index.js'),
      'utf8'
    );
    expect(pageJs).toContain('Page({');
    expect(pageJs).toContain("this.setData({ title: 'tapped' })");
    expect(pageJs).toContain('"title": "TransOne MP"');

    const pageJson = JSON.parse(
      readFileSync(join(out, 'pages', 'index', 'index.json'), 'utf8')
    );
    expect(pageJson.usingComponents.badge).toBe('/components/badge/badge');

    // 组件四件套
    for (const file of ['badge.wxml', 'badge.wxss', 'badge.js', 'badge.json']) {
      expect(existsSync(join(out, 'components', 'badge', file))).toBe(true);
    }
    const badgeJs = readFileSync(
      join(out, 'components', 'badge', 'badge.js'),
      'utf8'
    );
    expect(badgeJs).toContain('Component({');
    expect(badgeJs).toContain('properties: {');
    expect(badgeJs).toContain('"label": { type: String, value: \'\' }');
    const badgeJson = JSON.parse(
      readFileSync(join(out, 'components', 'badge', 'badge.json'), 'utf8')
    );
    expect(badgeJson.component).toBe(true);
    const badgeWxml = readFileSync(
      join(out, 'components', 'badge', 'badge.wxml'),
      'utf8'
    );
    expect(badgeWxml).toContain('<slot/>');
    expect(badgeWxml).not.toContain('<slot name="default"/>');

    // 全局样式合并进 app.wxss（body -> page）
    const appWxss = readFileSync(join(out, 'app.wxss'), 'utf8');
    expect(appWxss).toContain('page {');
  });

  it('mp 配置缺失时 --mp-weixin 走默认值（touristappid）', async () => {
    const root = mkdtempSync(join(tmpdir(), 'transone-cli-mp-default-'));
    roots.push(root);
    mkdirSync(join(root, 'src'));
    writeFileSync(
      join(root, 'src', 'main.ts'),
      `
        import { createApp, Component } from '${frameworkEntryPath}';
        export class App extends Component {
          render() {
            return 'hi';
          }
        }
        export const app = createApp({ root: App });
      `
    );

    const result = await build({ root, target: 'mp-weixin' });
    const out = join(root, 'dist', 'build', 'mp-weixin');
    const projectConfig = JSON.parse(
      readFileSync(join(out, 'project.config.json'), 'utf8')
    );
    expect(projectConfig.appid).toBe('touristappid');
    expect(result.assetsBuilt).toContain(
      join(out, 'pages', 'index', 'index.js')
    );
  });

  it('mp 扩展配置：window/tabBar/pageExtra/public/globalData 写入产物', async () => {
    const root = mkdtempSync(join(tmpdir(), 'transone-cli-mp-ext-'));
    roots.push(root);

    mkdirSync(join(root, 'src'));
    writeFileSync(
      join(root, 'src', 'main.ts'),
      `
        import { createApp, Component, h } from '${frameworkEntryPath}';
        import { Badge } from './components/Badge';

        export class App extends Component {
          render() {
            return h('div', {}, createComponent({ component: Badge, props: { label: 'x' } }));
          }
        }
        export const app = createApp({ root: App });
      `
    );
    mkdirSync(join(root, 'src', 'components'));
    writeFileSync(
      join(root, 'src', 'components', 'Badge.ts'),
      `
        import { Component, h } from '${frameworkEntryPath}';
        export class Badge extends Component {
          render() {
            return h('div', {}, this.props.label);
          }
        }
      `
    );
    // public 静态资源目录
    mkdirSync(join(root, 'public', 'assets'), { recursive: true });
    writeFileSync(join(root, 'public', 'assets', 'logo.png'), 'png');
    writeFileSync(
      join(root, 'transone.config.ts'),
      `
        export default {
          entry: 'src/main.ts',
          mp: {
            appId: 'wx1234567890',
            pages: { '/': 'src/main.ts' },
            window: { navigationBarBackgroundColor: '#1c2333' },
            tabBar: { color: '#333', selectedColor: '#1c2333', list: [{ pagePath: 'pages/index/index', text: '首页' }] },
            appExtra: { lazyCodeLoading: 'requiredComponents' },
            pageExtra: { '/': { enablePullDownRefresh: true, navigationBarTitleText: '首页' } },
            globalData: { version: '1.0.0' },
          },
        };
      `
    );

    const result = await build({ root, target: 'mp-weixin' });
    const out = join(root, 'dist', 'build', 'mp-weixin');

    const appJson = JSON.parse(readFileSync(join(out, 'app.json'), 'utf8'));
    expect(appJson.window.navigationBarBackgroundColor).toBe('#1c2333');
    expect(appJson.tabBar.list).toEqual([
      { pagePath: 'pages/index/index', text: '首页' },
    ]);
    expect(appJson.lazyCodeLoading).toBe('requiredComponents');

    const appJs = readFileSync(join(out, 'app.js'), 'utf8');
    expect(appJs).toContain('globalData');
    expect(appJs).toContain('"version":"1.0.0"');

    const pageJson = JSON.parse(
      readFileSync(join(out, 'pages', 'index', 'index.json'), 'utf8')
    );
    expect(pageJson.enablePullDownRefresh).toBe(true);
    expect(pageJson.navigationBarTitleText).toBe('首页');

    const badgeJson = JSON.parse(
      readFileSync(join(out, 'components', 'badge', 'badge.json'), 'utf8')
    );
    expect(badgeJson.component).toBe(true);
    expect(badgeJson.multipleSlots).toBe(true);

    expect(existsSync(join(out, 'assets', 'logo.png'))).toBe(true);
    expect(result.assetsBuilt).not.toContain(join(out, 'assets', 'logo.png'));
  });

  it('打包共享模块、合并主题与资源，并在后续构建保留微信开发者工具设置', async () => {
    const root = makeRoot();
    mkdirSync(join(root, 'static/themes'), { recursive: true });
    writeFileSync(join(root, 'static/themes/main.wxss'), '.tag { color: red }');
    writeFileSync(join(root, 'src/logo.png'), new Uint8Array([0, 127, 255]));
    writeFileSync(join(root, 'src/shared.ts'), 'export const path = "/api";');
    writeFileSync(
      join(root, 'src/runtime.ts'),
      "import { path } from './shared'; export const address = ORIGIN + path;"
    );
    const mp = {
      publicDir: 'static',
      globalStyle: 'themes/main.wxss',
      assets: { 'images/logo.png': 'src/logo.png' },
      bundles: {
        'shared/runtime.js': {
          entry: 'src/runtime.ts',
          define: { ORIGIN: JSON.stringify('https://example.com') },
        },
      },
      preserveFiles: ['project.config.json', 'project.private.config.json'],
    };
    const run = () => build({ root, target: 'mp-weixin', config: { mp } });
    const { outDir, assetsBuilt } = await run();
    const read = (name: string) => readFileSync(join(outDir, name), 'utf8');
    expect(read('app.wxss')).toMatch(
      /^@import "\.\/themes\/main\.wxss";\npage\s*\{/
    );
    expect(read('themes/main.wxss')).toBe('.tag { color: red }');
    expect(readFileSync(join(outDir, 'images/logo.png'))).toEqual(
      readFileSync(join(root, 'src/logo.png'))
    );
    const bundle = join(outDir, 'shared/runtime.js');
    expect(assetsBuilt).toContain(bundle);
    expect(assetsBuilt).toContain(join(outDir, 'images/logo.png'));
    expect(require(bundle).address).toBe('https://example.com/api');
    expect(JSON.parse(read('project.config.json')).appid).toBe('touristappid');
    expect(existsSync(join(outDir, 'project.private.config.json'))).toBe(false);
    for (const name of mp.preserveFiles) {
      writeFileSync(join(outDir, name), JSON.stringify({ name }) + '\n');
    }
    writeFileSync(join(outDir, 'stale.js'), 'obsolete');
    await run();
    for (const name of mp.preserveFiles) {
      expect(read(name)).toBe(JSON.stringify({ name }) + '\n');
    }
    expect(existsSync(join(outDir, 'stale.js'))).toBe(false);
  });

  it('拒绝越界路径、覆盖生成文件和无效构建输入，原有产物保持完整', async () => {
    const root = makeRoot();
    const outDir = join(root, 'output');
    mkdirSync(outDir);
    const previous = join(outDir, 'app.js');
    writeFileSync(previous, 'old app');
    writeFileSync(join(root, 'bad.ts'), 'import "./missing";');
    const cases: MiniProgramConfig[] = [
      { assets: { '../escape.png': 'src/main.ts' } },
      { assets: { 'app.json': 'src/main.ts' } },
      { assets: { 'images/no.png': 'missing.png' } },
      { bundles: { 'app.js': { entry: 'src/main.ts' } } },
      { bundles: { 'bad.js': { entry: 'bad.ts' } } },
      { globalStyle: '../outside.wxss' },
      { globalStyle: 'missing.wxss' },
      { preserveFiles: ['app.js'] },
    ];
    for (const mp of cases) {
      await expect(
        build({ root, target: 'mp-weixin', outDir, config: { mp } })
      ).rejects.toThrow();
      expect(readFileSync(previous, 'utf8')).toBe('old app');
    }
    expect(existsSync(join(root, 'escape.png'))).toBe(false);
  }, 30000);

  it('拒绝保留符号链接形式的开发者工具设置', async () => {
    const root = makeRoot();
    const outDir = join(root, 'output');
    mkdirSync(outDir);
    const name = 'project.private.config.json';
    symlinkSync(join(root, 'src/main.ts'), join(outDir, name));
    await expect(
      build({
        root,
        target: 'mp-weixin',
        outDir,
        config: { mp: { preserveFiles: [name] } },
      })
    ).rejects.toThrow(/regular file/);
  });

  it('保护共享模块间接引用的输入文件，避免构建覆盖来源', async () => {
    const root = makeRoot();
    const outDir = join(root, 'output');
    mkdirSync(outDir);
    const source = join(outDir, 'constant.ts');
    writeFileSync(source, 'export const n = 123');
    writeFileSync(
      join(root, 'runtime.ts'),
      'export { n } from "./output/constant";'
    );
    const mp = { bundles: { 'shared.js': { entry: 'runtime.ts' } } };
    await expect(
      build({ root, target: 'mp-weixin', outDir, config: { mp } })
    ).rejects.toThrow(/Build output/);
    expect(readFileSync(source, 'utf8')).toBe('export const n = 123');
  });

  it('mp-alipay 产物使用 AXML/ACSS/a: 指令/on 事件/mini.project.json', async () => {
    const root = makeRoot();
    const result = await build({ root, target: 'mp-alipay' });
    const out = join(root, 'dist', 'build', 'mp-alipay');
    expect(result.outDir).toBe(out);

    // app.json：defaultTitle（阿里 window 字段名）
    const appJson = JSON.parse(readFileSync(join(out, 'app.json'), 'utf8'));
    expect(appJson.pages).toEqual(['pages/index/index', 'pages/about/about']);
    expect(appJson.window.defaultTitle).toBe('MP App');
    expect(appJson.window.navigationBarTitleText).toBeUndefined();

    // 工程配置：mini.project.json（component2 模式），无 sitemap.json
    const projectConfig = JSON.parse(
      readFileSync(join(out, 'mini.project.json'), 'utf8')
    );
    expect(projectConfig.component2).toBe(true);
    expect(existsSync(join(out, 'sitemap.json'))).toBe(false);

    // 页面：axml + acss，a: 指令与 on 事件绑定
    const axml = readFileSync(
      join(out, 'pages', 'index', 'index.axml'),
      'utf8'
    );
    expect(axml).toContain('a:for="{{list}}"');
    expect(axml).toContain('onTap="onTap"');
    expect(axml).not.toContain('wx:');
    expect(existsSync(join(out, 'pages', 'index', 'index.acss'))).toBe(true);
    expect(existsSync(join(out, 'app.acss'))).toBe(true);

    // 组件：axml 产物；组件 json 无 multipleSlots
    const badgeJson = JSON.parse(
      readFileSync(join(out, 'components', 'badge', 'badge.json'), 'utf8')
    );
    expect(badgeJson.component).toBe(true);
    expect(badgeJson.multipleSlots).toBeUndefined();
  });

  it('mp-bytedance 产物使用 TTML/TTSS/tt: 指令/工程配置', async () => {
    const root = makeRoot();
    const result = await build({ root, target: 'mp-bytedance' });
    const out = join(root, 'dist', 'build', 'mp-bytedance');
    expect(result.outDir).toBe(out);

    const ttml = readFileSync(
      join(out, 'pages', 'index', 'index.ttml'),
      'utf8'
    );
    expect(ttml).toContain('tt:for="{{list}}"');
    expect(ttml).toContain('bindtap="onTap"');
    expect(ttml).not.toContain('wx:');
    expect(existsSync(join(out, 'pages', 'index', 'index.ttss'))).toBe(true);
    expect(existsSync(join(out, 'app.ttss'))).toBe(true);
    expect(existsSync(join(out, 'sitemap.json'))).toBe(false);

    const projectConfig = JSON.parse(
      readFileSync(join(out, 'project.config.json'), 'utf8')
    );
    expect(projectConfig.appid).toBe('wx1234567890');
    expect(projectConfig.miniprogramRoot).toBe('./');

    const badgeJson = JSON.parse(
      readFileSync(join(out, 'components', 'badge', 'badge.json'), 'utf8')
    );
    expect(badgeJson.component).toBe(true);
    expect(badgeJson.multipleSlots).toBeUndefined();
  });
  it('mp-alipay 产物使用 AXML/ACSS/a: 指令/on 事件/mini.project.json', async () => {
    const root = makeRoot();
    const result = await build({ root, target: 'mp-alipay' });
    const out = join(root, 'dist', 'build', 'mp-alipay');
    expect(result.outDir).toBe(out);

    // app.json：defaultTitle（阿里 window 字段名）
    const appJson = JSON.parse(readFileSync(join(out, 'app.json'), 'utf8'));
    expect(appJson.pages).toEqual(['pages/index/index', 'pages/about/about']);
    expect(appJson.window.defaultTitle).toBe('MP App');
    expect(appJson.window.navigationBarTitleText).toBeUndefined();

    // 工程配置：mini.project.json（component2 模式），无 sitemap.json
    const projectConfig = JSON.parse(
      readFileSync(join(out, 'mini.project.json'), 'utf8')
    );
    expect(projectConfig.component2).toBe(true);
    expect(existsSync(join(out, 'sitemap.json'))).toBe(false);

    // 页面：axml + acss，a: 指令与 on 事件绑定
    const axml = readFileSync(
      join(out, 'pages', 'index', 'index.axml'),
      'utf8'
    );
    expect(axml).toContain('a:for="{{list}}"');
    expect(axml).toContain('onTap="onTap"');
    expect(axml).not.toContain('wx:');
    expect(existsSync(join(out, 'pages', 'index', 'index.acss'))).toBe(true);
    expect(existsSync(join(out, 'app.acss'))).toBe(true);

    // 组件：axml 产物；组件 json 无 multipleSlots
    const badgeJson = JSON.parse(
      readFileSync(join(out, 'components', 'badge', 'badge.json'), 'utf8')
    );
    expect(badgeJson.component).toBe(true);
    expect(badgeJson.multipleSlots).toBeUndefined();
  });

  it('mp-bytedance 产物使用 TTML/TTSS/tt: 指令/工程配置', async () => {
    const root = makeRoot();
    const result = await build({ root, target: 'mp-bytedance' });
    const out = join(root, 'dist', 'build', 'mp-bytedance');
    expect(result.outDir).toBe(out);

    const ttml = readFileSync(
      join(out, 'pages', 'index', 'index.ttml'),
      'utf8'
    );
    expect(ttml).toContain('tt:for="{{list}}"');
    expect(ttml).toContain('bindtap="onTap"');
    expect(ttml).not.toContain('wx:');
    expect(existsSync(join(out, 'pages', 'index', 'index.ttss'))).toBe(true);
    expect(existsSync(join(out, 'app.ttss'))).toBe(true);
    expect(existsSync(join(out, 'sitemap.json'))).toBe(false);

    const projectConfig = JSON.parse(
      readFileSync(join(out, 'project.config.json'), 'utf8')
    );
    expect(projectConfig.appid).toBe('wx1234567890');
    expect(projectConfig.miniprogramRoot).toBe('./');

    const badgeJson = JSON.parse(
      readFileSync(join(out, 'components', 'badge', 'badge.json'), 'utf8')
    );
    expect(badgeJson.component).toBe(true);
    expect(badgeJson.multipleSlots).toBeUndefined();
  });
});

// Execute generated modules to verify host propagation through the real request runtime.
it('generated mini-program requests use platform host and explicit baseURL overrides', async () => {
  const root = makeRoot();
  try {
    const source = join(root, 'src/main.ts');
    writeFileSync(
      source,
      `
      import { Component, h, createApp } from '${frameworkEntryPath}';
      import { createRequest as makeRequest } from 'transone/request';
      const http = makeRequest();
      export class App extends Component {
        render() { return h('div', {}, [
          h('button', { onClick: () => this.load() }, 'load'),
          h('button', { onClick: () => this.explicit() }, 'explicit'),
        ]); }
        async load() { return http.get('/users'); }
        async explicit() { return http.get('/users', { baseURL: 'https://explicit.test' }); }
      }
      export const app = createApp({ root: App });
    `
    );
    const result = await build({
      root,
      target: 'mp-weixin',
      config: {
        mp: {
          host: 'https://common.test',
          'mp-weixin': { host: 'https://wx.test' },
        },
      },
    });
    let app: unknown;
    let page: { load(): Promise<unknown>; explicit(): Promise<unknown> };
    const runtime = await import(join(result.outDir, 'transone-request.js'));
    new Function(
      'App',
      'require',
      readFileSync(join(result.outDir, 'app.js'), 'utf8')
    )(
      (value: unknown) => {
        app = value;
      },
      () => runtime
    );
    const globals = globalThis as unknown as Record<string, unknown>;
    const previousApp = globals.getApp;
    const previousWx = globals.wx;
    const urls: string[] = [];
    globals.getApp = () => app;
    globals.wx = {
      request(options: { url: string; success(value: unknown): void }) {
        urls.push(options.url);
        options.success({ data: {}, statusCode: 200, header: {} });
        return {};
      },
    };
    try {
      new Function(
        'getApp',
        'Page',
        readFileSync(join(result.outDir, 'pages/index/index.js'), 'utf8')
      )(
        () => app,
        (value: typeof page) => {
          page = value;
        }
      );
      await page!.load();
      await page!.explicit();
      expect(urls).toEqual([
        'https://wx.test/users',
        'https://explicit.test/users',
      ]);
    } finally {
      if (previousApp === undefined) delete globals.getApp;
      else globals.getApp = previousApp;
      if (previousWx === undefined) delete globals.wx;
      else globals.wx = previousWx;
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('allows explicit lazyCodeLoading override for Weixin', async () => {
  const root = makeRoot();
  try {
    const result = await build({
      root,
      target: 'mp-weixin',
      config: {
        mp: { appExtra: { lazyCodeLoading: '' } },
      },
    });
    expect(
      JSON.parse(readFileSync(join(result.outDir, 'app.json'), 'utf8'))
        .lazyCodeLoading
    ).toBe('');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
