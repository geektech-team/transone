import {
  copyFile,
  cp,
  lstat,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from 'node:fs/promises';
import { constants, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type {
  ResolvedConfig,
  BuildResult,
  ResolvedMiniProgramConfig,
} from '../types';
import { createBundleInputTracker } from '../bundle-inputs';
import { assertSafeSubdirectory } from '../safe-path';
import type { MpDialect } from './dialect';
import { loadTypescript } from './ts-loader';
import { CompileContext, CompiledUnit } from './types';
import { createComponentIndex } from '../components';
import { findRootClass } from './analyze';
import { compileUnit, finalizeComponentProperties } from './compile';
import { generatePageJs, generateComponentJs } from './jsgen';
import {
  buildInputPaths,
  buildOutputPath,
  withBuildOutput,
} from '../output-transaction';

const GENERATED_COMMENT = (dialectId: string): string =>
  `由 transone build --target ${dialectId} 生成，请勿手动编辑`;

/**
 * 把 TSone 应用编译为小程序原生工程（微信 / 阿里 / 字节，差异见 MpDialect）：
 * app.json / app.js / <appStyleFile> / 工程配置 + pages/<route>/<name>.* + components/<tag>/<tag>.*
 */
export async function buildMiniProgram(
  config: ResolvedConfig,
  dialect: MpDialect
): Promise<BuildResult> {
  const mp = config.mp;
  if (!mp) {
    throw new Error('Mini program build requires config.mp');
  }

  const ts = await loadTypescript();
  const context: CompileContext = {
    ts,
    index: createComponentIndex({
      root: config.root,
      entrypoints: Object.values(mp.pages),
      platform: config.platform,
      ...config.components,
    }),
    root: config.root,
    files: new Map(),
    components: new Map(),
    compiling: new Set(),
    callSites: new Map(),
    lengthUnit: mp.lengthUnit,
    dialect,
    warnings: [],
  };

  const pages: Array<{ route: string; unit: CompiledUnit }> = [];
  for (const [route, entry] of Object.entries(mp.pages)) {
    const rootClass = findRootClass(context, entry);
    const location = pageLocation(route);
    const unit = compileUnit(context, rootClass, {
      kind: 'page',
      name: location.name,
    });
    pages.push({ route, unit });
  }
  finalizeComponentProperties(context);
  for (const warning of context.warnings) {
    console.warn(`[transone mp] ${warning}`);
  }

  const entries = [
    ...Object.values(mp.pages),
    ...Object.values(mp.bundles ?? {}).map((bundle) => bundle.entry),
  ];
  const protectedPaths = buildInputPaths(config, entries, [
    mp.publicDir,
    ...Object.values(mp.assets ?? {}),
    ...context.index!.sources.map((source) => source.fileName),
    ...context.files.keys(),
  ]);
  return withBuildOutput(
    { root: config.root, outDir: mp.outDir, protectedPaths },
    (outDir) =>
      writeMiniProgram(config, dialect, outDir, pages, context, protectedPaths)
  );
}

async function writeMiniProgram(
  config: ResolvedConfig,
  dialect: MpDialect,
  outDir: string,
  pages: Array<{ route: string; unit: CompiledUnit }>,
  context: CompileContext,
  protectedPaths: string[]
): Promise<BuildResult> {
  const mp = config.mp!;
  const assetsBuilt: string[] = [];
  const write = async (path: string, content: string): Promise<void> => {
    const target = buildOutputPath(outDir, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
    assetsBuilt.push(target);
  };

  // —— 应用级文件 ——
  // Preserve developer-tool settings in staging, never patch the live output.
  const projectFiles = await readProjectFiles(mp, dialect);
  if (!projectFiles.has(dialect.projectConfigFile)) {
    const settings = dialect.buildProjectConfig(mp, basename(config.root));
    projectFiles.set(
      dialect.projectConfigFile,
      JSON.stringify(settings, null, 2) + '\n'
    );
  }
  for (const [file, content] of projectFiles) await write(file, content);

  await write(
    'app.json',
    `${JSON.stringify(
      {
        pages: pages.map(({ route }) => appPagePath(route)),
        window: {
          ...dialect.windowDefaults(mp.navigationBarTitleText),
          ...mp.window,
        },
        ...(mp.tabBar !== undefined ? { tabBar: mp.tabBar } : {}),
        ...dialect.appJsonExtras(),
        ...mp.appExtra,
      },
      null,
      2
    )}\n`
  );

  await write(
    'transone-request.js',
    await bundleCommonJs(
      fileURLToPath(import.meta.resolve('transone/request')),
      protectedPaths
    )
  );
  await write(
    'app.js',
    `App({__transoneRequest: require('./transone-request.js'), ...${JSON.stringify(
      {
        ...(mp.host !== undefined
          ? { __transoneConfig: { host: mp.host } }
          : {}),
        ...(mp.globalData !== undefined ? { globalData: mp.globalData } : {}),
      }
    )}});\n`
  );
  if (dialect.sitemap) {
    await write(
      'sitemap.json',
      `${JSON.stringify(
        {
          desc: GENERATED_COMMENT(dialect.id),
          rules: [{ action: 'allow', page: '*' }],
        },
        null,
        2
      )}\n`
    );
  }

  const globalStyles = new Set<string>();
  if (mp.globalStyle !== undefined) {
    const style = mp.globalStyle;
    if (
      !/^[\p{L}\p{N}._/-]+$/u.test(style) ||
      !style.endsWith('.' + dialect.styleExt)
    ) {
      throw new Error('Invalid mp.globalStyle: ' + style);
    }
    const source = resourcePath(mp.publicDir, style);
    await assertSafeSubdirectory(
      mp.publicDir,
      source,
      'mp.globalStyle must be inside publicDir'
    );
    if (!(await lstat(source)).isFile()) {
      throw new Error('mp.globalStyle must be a regular file: ' + style);
    }
    globalStyles.add('@import "./' + style + '";');
  }
  for (const { unit } of pages) {
    if (unit.globalStyle) {
      globalStyles.add(unit.globalStyle);
    }
  }
  await write(dialect.appStyleFile, `${[...globalStyles].join('\n')}\n`);

  // —— 页面 ——
  for (const { route, unit } of pages) {
    const base = pageFileBase(route);
    await write(`pages/${base}.${dialect.templateExt}`, unit.template);
    await write(`pages/${base}.${dialect.styleExt}`, `${unit.style}\n`);
    await write(`pages/${base}.js`, generatePageJs(unit, dialect));
    await write(
      `pages/${base}.json`,
      `${JSON.stringify(
        {
          usingComponents: unit.usingComponents,
          ...mp.pageExtra?.[route],
        },
        null,
        2
      )}\n`
    );
  }

  // —— 自定义组件 ——
  for (const [tag, unit] of context.components) {
    await write(
      `components/${tag}/${tag}.${dialect.templateExt}`,
      unit.template
    );
    await write(
      `components/${tag}/${tag}.${dialect.styleExt}`,
      `${unit.style}\n`
    );
    await write(
      `components/${tag}/${tag}.js`,
      generateComponentJs(unit, dialect)
    );
    await write(
      `components/${tag}/${tag}.json`,
      `${JSON.stringify(
        dialect.componentJson(unit.usingComponents),
        null,
        2
      )}\n`
    );
  }

  // Extra files may not shadow application files, each other or public assets.
  const destination = (path: string): string => {
    const target = resourcePath(outDir, path);
    if (existsSync(target) || existsSync(join(mp.publicDir, path))) {
      throw new Error('Conflicting mini program output: ' + path);
    }
    return target;
  };
  for (const [path, bundle] of Object.entries(mp.bundles ?? {})) {
    if (!path.endsWith('.js'))
      throw new Error('Expected a .js bundle: ' + path);
    destination(path);
    await write(
      path,
      await bundleCommonJs(bundle.entry, protectedPaths, bundle.define)
    );
  }
  for (const [path, source] of Object.entries(mp.assets ?? {})) {
    const target = destination(path);
    if (!(await lstat(source)).isFile()) {
      throw new Error('mp.assets source must be a regular file: ' + source);
    }
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target, constants.COPYFILE_EXCL);
    assetsBuilt.push(target);
  }
  if (mp.globalStyle && existsSync(buildOutputPath(outDir, mp.globalStyle))) {
    throw new Error('Conflicting mp.globalStyle: ' + mp.globalStyle);
  }

  // —— 静态资源目录（public/ 默认；不存在则跳过）——
  // 上面生成文件已写完，public 仅补产物中不存在的内容：避免覆盖生成文件。
  if (existsSync(mp.publicDir)) {
    for (const file of await listFiles(mp.publicDir)) {
      const target = buildOutputPath(outDir, file);
      if (!existsSync(target)) {
        await cp(join(mp.publicDir, file), target, {
          recursive: true,
          force: true,
          errorOnExist: false,
        });
      }
    }
  }

  return {
    root: config.root,
    outDir: resolve(outDir),
    assetsBuilt,
  };
}

function resourcePath(root: string, path: string): string {
  if (
    /[\\:\x00-\x1f]/.test(path) ||
    path.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    throw new Error('Invalid mini program resource path: ' + path);
  }
  return buildOutputPath(root, path);
}

async function bundleCommonJs(
  entry: string,
  protectedPaths: string[],
  define?: Record<string, string>
): Promise<string> {
  const inputs = createBundleInputTracker();
  const result = await Bun.build({
    entrypoints: [entry],
    target: 'browser',
    format: 'cjs',
    minify: false,
    define,
    metafile: true,
    plugins: [inputs.plugin],
    throw: false,
  });
  if (!result.success) {
    throw new Error(
      'Mini program bundle failed: ' +
        entry +
        '\n' +
        result.logs.map((log) => log.message).join('\n')
    );
  }
  if (result.outputs.length !== 1 || !result.outputs[0].path.endsWith('.js')) {
    throw new Error(
      'Expected a single JavaScript output for mini program bundle: ' + entry
    );
  }
  protectedPaths.push(...inputs.paths(result));
  return result.outputs[0].text();
}

async function readProjectFiles(
  mp: ResolvedMiniProgramConfig,
  dialect: MpDialect
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const file of mp.preserveFiles ?? []) {
    if (
      file !== dialect.projectConfigFile &&
      !(dialect.id === 'mp-weixin' && file === 'project.private.config.json')
    ) {
      throw new Error(
        'mp.preserveFiles only accepts developer tool project settings: ' + file
      );
    }
    const path = buildOutputPath(mp.outDir, file);
    try {
      if (!(await lstat(path)).isFile()) {
        throw new Error('mp.preserveFiles requires regular files: ' + file);
      }
      files.set(file, await readFile(path, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return files;
}

function pageLocation(route: string): { directory: string; name: string } {
  const segments = route.replace(/^\/+/, '').split('/').filter(Boolean);
  if (segments.length === 0) {
    return { directory: '', name: 'index' };
  }
  const name = segments[segments.length - 1];
  const directory = segments.slice(0, -1).join('/');
  return { directory, name };
}

/** 页面文件基名：route '/' -> 'index/index'；'/about' -> 'about/about'。 */
function pageFileBase(route: string): string {
  const location = pageLocation(route);
  const directory =
    location.directory === ''
      ? location.name
      : `${location.directory}/${location.name}`;
  return `${directory}/${location.name}`;
}

function appPagePath(route: string): string {
  return `pages/${pageFileBase(route)}`;
}

/** 递归列出目录下所有文件（相对根目录的路径）。 */
async function listFiles(root: string, dir: string = root): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await listFiles(root, abs)));
    } else {
      out.push(relative(root, abs));
    }
  }
  return out;
}
