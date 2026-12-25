import type { TargetType } from './target/types';
import {
  getPlatformDefinition,
  normalizePlatform,
  Platform,
  PLATFORM_DEFINITIONS,
} from 'transone/platform';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  APP_TARGET_TYPES,
  isAppTargetType,
  isMpTargetType,
  MP_TARGET_TYPES,
} from './target/types';
import type {
  BuildConfig,
  AppConfig,
  AppConfigMap,
  LibraryConfig,
  MiniProgramConfig,
  ProxyOptions,
  ResolveConfigOptions,
  ResolvedConfig,
  ResolvedAppConfig,
  ResolvedLibraryConfig,
  ResolvedMiniProgramConfig,
  ServerConfig,
  UserConfig,
  UserAppConfig,
  UserMiniProgramConfig,
  TargetInput,
  ComponentScanConfig,
} from './types';

interface MergedConfig {
  target?: TargetInput;
  components?: ComponentScanConfig;
  entry: string;
  pages?: Record<string, string>;
  server: {
    host: string;
    port: number;
    proxy: Record<string, string | ProxyOptions>;
  };
  build: {
    outDir: string;
    basePath: string;
    directoryPages: boolean;
  };
  library?: LibraryConfig;
  mp?: UserMiniProgramConfig;
  app?: UserAppConfig;
}

type ConfigFileLoadResult =
  { exists: false } | { exists: true; config: unknown };

const DEFAULT_CONFIG: MergedConfig = {
  entry: 'src/main.ts',
  server: {
    host: '127.0.0.1',
    port: 52211,
    proxy: {},
  },
  build: {
    outDir: 'dist/build/h5',
    basePath: '',
    directoryPages: false,
  },
};

export function defineConfig(config: UserConfig): UserConfig {
  return config;
}

export async function resolveConfig(
  options: ResolveConfigOptions = {}
): Promise<ResolvedConfig> {
  const root = resolve(options.root ?? process.cwd());
  const configFile = resolve(root, 'transone.config.ts');
  const hasInlineConfig = options.config !== undefined;
  const loadedConfig: ConfigFileLoadResult = hasInlineConfig
    ? { exists: false }
    : await loadConfigFile(configFile);
  let fileConfig: UserConfig = {};
  if (loadedConfig.exists) {
    const config = loadedConfig.config;
    validateUserConfig(config);
    fileConfig = config;
  }
  if (hasInlineConfig) {
    validateUserConfig(options.config);
  }
  const inlineOverrides = toInlineOverrides(options);
  validateUserConfig(inlineOverrides);
  const config = mergeConfig(fileConfig, options.config ?? {}, inlineOverrides);

  const entry = resolve(root, config.entry);
  if (!existsSync(entry) && !config.library) {
    throw new Error(`Entry file does not exist: ${entry}`);
  }
  const pages = await resolvePages(root, entry, config.pages);
  const platform = resolvePlatform(options.target ?? config.target);
  const target = getPlatformDefinition(platform).target;
  const explicitOutDir =
    options.outDir ?? options.config?.build?.outDir ?? fileConfig.build?.outDir;
  const webOutDir =
    explicitOutDir ??
    (platform === Platform.WebMobile || platform === Platform.WebPc
      ? `dist/build/${platform}`
      : config.build.outDir);
  // 公共小程序配置与当前平台配置合并，平台字段优先。
  const mpConfig = pickMpConfig(config.mp, target);
  const mpPages = mpConfig?.pages
    ? await resolvePages(root, entry, mpConfig.pages, {
        includeEntry: false,
        allowRoot: true,
      })
    : pages;
  // 任一 --target mp-* 都启用小程序构建；config.mp 缺失则走平台默认值。
  const mpEnabled = config.mp !== undefined || isMpTargetType(target);
  const appConfig = pickAppConfig(config.app, target);

  return {
    root,
    ...(loadedConfig.exists ? { configFile } : {}),
    entry,
    pages,
    target,
    platform,
    ...(config.components ? { components: config.components } : {}),
    server: {
      host: config.server.host,
      port: config.server.port,
      proxy: config.server.proxy,
    },
    build: {
      outDir: resolve(root, webOutDir),
      basePath: normalizeBasePath(config.build.basePath),
      directoryPages: config.build.directoryPages,
    },
    ...(config.library
      ? { library: resolveLibrary(root, config.library) }
      : {}),
    ...(mpEnabled
      ? {
          mp: resolveMiniProgram(
            root,
            options.mpOutDir ?? options.outDir,
            mpConfig ?? {},
            mpPages,
            target
          ),
        }
      : {}),
    ...(isAppTargetType(target)
      ? {
          app: await resolveApp(
            root,
            options.outDir,
            appConfig ?? {},
            target,
            pages
          ),
        }
      : {}),
  };
}

function isAppConfigMap(value: unknown): value is AppConfigMap {
  return (
    isRecord(value) && APP_TARGET_TYPES.some((platform) => platform in value)
  );
}

function pickAppConfig(
  app: UserAppConfig | undefined,
  target: TargetType
): AppConfig | undefined {
  if (app === undefined) {
    return undefined;
  }
  if (isAppConfigMap(app)) {
    return {
      ...(app.host !== undefined ? { host: app.host } : {}),
      ...(isAppTargetType(target) ? app[target] : {}),
    };
  }
  return app;
}

async function resolveApp(
  root: string,
  outDirOverride: string | undefined,
  app: AppConfig,
  target: TargetType,
  fallbackPages: Record<string, string>
): Promise<ResolvedAppConfig> {
  return {
    ...(app.host !== undefined ? { host: app.host } : {}),
    ...(app.nativeViews
      ? {
          nativeViews: {
            ...app.nativeViews,
            sourceDir: resolve(root, app.nativeViews.sourceDir),
            ...(app.nativeViews.icon
              ? { icon: resolve(root, app.nativeViews.icon) }
              : {}),
          },
        }
      : {}),
    appName: app.appName ?? 'TransOne',
    bundleId: app.bundleId ?? 'com.transone.app',
    outDir: resolve(
      root,
      outDirOverride ?? app.outDir ?? `dist/build/${target}`
    ),
    minPlatformVersion: app.minPlatformVersion ?? '16.0',
    publicDir: resolve(root, app.publicDir ?? 'public'),
    pages: app.pages
      ? await resolvePages(
          root,
          resolve(root, app.pages['/'] ?? 'src/main.ts'),
          app.pages,
          {
            includeEntry: false,
            allowRoot: true,
          }
        )
      : fallbackPages,
  };
}

const MP_DEFAULT_OUT_DIRS: Record<string, string> = {
  'mp-weixin': 'dist/build/mp-weixin',
  'mp-alipay': 'dist/build/mp-alipay',
  'mp-bytedance': 'dist/build/mp-bytedance',
  'mp-xiaohongshu': 'dist/build/mp-xiaohongshu',
};

/** 公共配置先应用，再递归合并当前平台配置；数组和其他值整体替换。 */
function pickMpConfig(
  mp: UserMiniProgramConfig | undefined,
  target: TargetType
): MiniProgramConfig | undefined {
  if (mp === undefined) {
    return undefined;
  }
  const common = Object.fromEntries(
    Object.entries(mp).filter(
      ([key]) =>
        !MP_TARGET_TYPES.includes(key as (typeof MP_TARGET_TYPES)[number])
    )
  );
  const platform = isMpTargetType(target) ? mp[target] : undefined;
  return mergeMpRecords(common, { ...platform });
}

function mergeMpRecords(
  common: Record<string, unknown>,
  overrides: Record<string, unknown>
): Record<string, unknown> {
  const merged = { ...common };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) continue;
    const previous = Object.prototype.hasOwnProperty.call(common, key)
      ? common[key]
      : undefined;
    const next =
      isRecord(previous) && isRecord(value)
        ? mergeMpRecords(previous, value)
        : value;
    Object.defineProperty(merged, key, {
      value: next,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return merged;
}

function resolveMiniProgram(
  root: string,
  outDirOverride: string | undefined,
  mp: MiniProgramConfig,
  pages: Record<string, string>,
  target: TargetType
): ResolvedMiniProgramConfig {
  return {
    ...(mp.host !== undefined ? { host: mp.host } : {}),
    ...(mp.bundles && {
      bundles: Object.fromEntries(
        Object.entries(mp.bundles).map(([name, bundle]) => [
          name,
          { ...bundle, entry: resolve(root, bundle.entry) },
        ])
      ),
    }),
    ...(mp.assets && {
      assets: Object.fromEntries(
        Object.entries(mp.assets).map(([name, source]) => [
          name,
          resolve(root, source),
        ])
      ),
    }),
    ...(mp.globalStyle !== undefined && { globalStyle: mp.globalStyle }),
    ...(mp.preserveFiles && { preserveFiles: mp.preserveFiles }),
    appId: mp.appId ?? 'touristappid',
    outDir: resolve(
      root,
      outDirOverride ??
        mp.outDir ??
        MP_DEFAULT_OUT_DIRS[target] ??
        'dist/build/mp-weixin'
    ),
    navigationBarTitleText: mp.navigationBarTitleText ?? 'TransOne',
    pages,
    ...(mp.window !== undefined ? { window: mp.window } : {}),
    ...(mp.tabBar !== undefined ? { tabBar: mp.tabBar } : {}),
    ...(mp.appExtra !== undefined ? { appExtra: mp.appExtra } : {}),
    ...(mp.pageExtra !== undefined ? { pageExtra: mp.pageExtra } : {}),
    lengthUnit: mp.lengthUnit ?? 'px',
    publicDir: resolve(root, mp.publicDir ?? 'public'),
    ...(mp.globalData !== undefined ? { globalData: mp.globalData } : {}),
  };
}

function resolveLibrary(
  root: string,
  library: LibraryConfig
): ResolvedLibraryConfig {
  return {
    entry: resolve(root, library.entry ?? 'src/index.ts'),
    outDir: resolve(root, library.outDir ?? 'dist'),
    external: library.external ?? [],
    tsconfigs: (library.tsconfigs ?? ['tsconfig.build.json']).map((path) =>
      resolve(root, path)
    ),
    dts: library.dts ?? true,
    splitting: library.splitting ?? true,
    sourcemap: library.sourcemap ?? true,
    minify: library.minify,
  };
}

function normalizeBasePath(base: string | undefined): string {
  const trimmed = (base ?? '').trim();
  if (!trimmed || trimmed === '/') {
    return '';
  }

  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading.slice(0, -1) : withLeading;
}

function resolvePlatform(target: unknown): Platform {
  const platform = normalizePlatform(target ?? Platform.Web);
  if (platform !== undefined) return platform;
  throw new Error(
    `Unknown build target "${String(target)}". ` +
      `Available targets: ${PLATFORM_DEFINITIONS.map((definition) => definition.platform).join(', ')}.`
  );
}

async function resolvePages(
  root: string,
  entry: string,
  pages: Record<string, string> | undefined,
  options: { includeEntry?: boolean; allowRoot?: boolean } = {}
): Promise<Record<string, string>> {
  const resolved: Record<string, string> =
    options.includeEntry === false ? {} : { '/': entry };
  for (const [route, pageEntry] of Object.entries(pages ?? {})) {
    const normalized = normalizePageRoute(route, options.allowRoot);
    const absolute = resolve(root, pageEntry);
    if (!existsSync(absolute)) {
      throw new Error(
        `Page entry file does not exist for "${normalized}": ${absolute}`
      );
    }
    resolved[normalized] = absolute;
  }
  return resolved;
}

function normalizePageRoute(route: string, allowRoot = false): string {
  if (route === '/') {
    if (allowRoot) {
      return '/';
    }
    throw new Error(
      'Config pages must not redefine the root page "/"; use config.entry instead'
    );
  }
  const normalized = route.replace(/\/+$/, '');
  if (normalized === '') {
    throw new Error(`Page route must not be empty: ${route}`);
  }
  return normalized;
}

let configLoadSequence = 0;

async function loadConfigFile(
  configFile: string
): Promise<ConfigFileLoadResult> {
  if (!existsSync(configFile)) {
    return { exists: false };
  }

  configLoadSequence += 1;
  const module = await import(
    `${configFile}?transone_config=${configLoadSequence}`
  );
  return { exists: true, config: module.default };
}

function toInlineOverrides(options: ResolveConfigOptions): UserConfig {
  const server: ServerConfig = {};
  const build: BuildConfig = {};

  if (options.host !== undefined) {
    server.host = options.host;
  }
  if (options.port !== undefined) {
    server.port = options.port;
  }
  if (options.outDir !== undefined) {
    build.outDir = options.outDir;
  }
  if (options.base !== undefined) {
    build.basePath = options.base;
  }

  return {
    ...(Object.keys(server).length > 0 ? { server } : {}),
    ...(Object.keys(build).length > 0 ? { build } : {}),
  };
}

function mergeConfig(...configs: UserConfig[]): MergedConfig {
  return configs.reduce<MergedConfig>((merged, config) => {
    const server = config.server;
    const build = config.build;

    return {
      target: config.target ?? merged.target,
      components: config.components
        ? { ...merged.components, ...config.components }
        : merged.components,
      entry: config.entry ?? merged.entry,
      pages: config.pages ?? merged.pages,
      server: {
        host: server?.host ?? merged.server.host,
        port: server?.port ?? merged.server.port,
        proxy: {
          ...merged.server.proxy,
          ...server?.proxy,
        },
      },
      build: {
        outDir: build?.outDir ?? merged.build.outDir,
        basePath: build?.basePath ?? merged.build.basePath,
        directoryPages: build?.directoryPages ?? merged.build.directoryPages,
      },
      library: config.library ?? merged.library,
      mp: config.mp ?? merged.mp,
      app: config.app ?? merged.app,
    };
  }, DEFAULT_CONFIG);
}

function validateUserConfig(config: unknown): asserts config is UserConfig {
  assertRecord(config, 'Config');

  if (
    config.target !== undefined &&
    normalizePlatform(config.target) === undefined
  ) {
    throw new Error(`Config target is invalid: ${String(config.target)}`);
  }
  if (config.components !== undefined) {
    assertRecord(config.components, 'Config components');
    for (const key of ['include', 'exclude'] as const) {
      if (config.components[key] !== undefined)
        assertStringArray(config.components[key], `Config components.${key}`);
    }
  }

  if (config.entry !== undefined && typeof config.entry !== 'string') {
    throw new Error('Config entry must be a string');
  }
  if (config.pages !== undefined) {
    validatePagesConfig(config.pages);
  }
  if (config.server !== undefined) {
    validateServerConfig(config.server);
  }
  if (config.build !== undefined) {
    validateBuildConfig(config.build);
  }
  if (config.library !== undefined) {
    validateLibraryConfig(config.library);
  }
  if (config.mp !== undefined) {
    validateMpConfig(config.mp);
  }
  if (config.app !== undefined) {
    validateAppConfig(config.app);
  }
}

function validateAppConfig(app: unknown): asserts app is UserAppConfig {
  assertRecord(app, 'Config app');
  validateApiHost(app.host, 'Config app.host');
  if (isAppConfigMap(app)) {
    const flatKeys = [
      'nativeViews',
      'appName',
      'bundleId',
      'outDir',
      'minPlatformVersion',
      'publicDir',
      'pages',
    ];
    if (flatKeys.some((key) => key in app)) {
      throw new Error('Config app cannot mix flat fields with platform keys');
    }
    for (const platform of APP_TARGET_TYPES) {
      if (app[platform] !== undefined) {
        validateSingleAppConfig(app[platform], `Config app.${platform}`);
      }
    }
    return;
  }
  validateSingleAppConfig(app, 'Config app');
}

function validateSingleAppConfig(
  app: unknown,
  label: string
): asserts app is AppConfig {
  assertRecord(app, label);
  validateApiHost(app.host, `${label}.host`);
  for (const key of [
    'appName',
    'bundleId',
    'outDir',
    'minPlatformVersion',
    'publicDir',
  ] as const) {
    if (app[key] !== undefined && typeof app[key] !== 'string') {
      throw new Error(`${label}.${key} must be a string`);
    }
  }
  if (app.nativeViews !== undefined) {
    const views = app.nativeViews;
    assertRecord(views, label + '.nativeViews');
    if (app.pages !== undefined)
      throw new Error(label + ' cannot combine nativeViews and pages');
    if (
      typeof views.root !== 'string' ||
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(views.root) ||
      typeof views.sourceDir !== 'string' ||
      !views.sourceDir ||
      (views.icon !== undefined &&
        (typeof views.icon !== 'string' || !views.icon))
    ) {
      throw new Error(
        label +
          '.nativeViews requires a root identifier and sourceDir, with an optional PNG icon'
      );
    }
    if (views.tabs !== undefined) {
      if (!Array.isArray(views.tabs) || !views.tabs.length)
        throw new Error(label + '.nativeViews.tabs must be a non-empty array');
      const ids = new Set<string>();
      for (const tab of views.tabs) {
        assertRecord(tab, label + '.nativeViews.tabs[]');
        if (
          typeof tab.id !== 'string' ||
          !tab.id ||
          ids.has(tab.id) ||
          typeof tab.title !== 'string' ||
          !tab.title ||
          (tab.icon !== undefined && typeof tab.icon !== 'string')
        ) {
          throw new Error(
            label + '.nativeViews.tabs need unique ids and non-empty titles'
          );
        }
        ids.add(tab.id);
      }
    }
  }
  if (app.pages !== undefined) {
    validatePagesConfig(app.pages, `${label}.pages`);
  }
}

/** 公共字段和各平台字段分别校验，避免平台键使公共字段绕过校验。 */
function validateMpConfig(mp: unknown): asserts mp is UserMiniProgramConfig {
  assertRecord(mp, 'Config mp');
  validateMiniProgramConfig(mp, 'Config mp');
  for (const platform of MP_TARGET_TYPES) {
    if (mp[platform] !== undefined) {
      validateMiniProgramConfig(mp[platform], `Config mp.${platform}`);
    }
  }
}

function validateMiniProgramConfig(
  mp: unknown,
  label: string
): asserts mp is MiniProgramConfig {
  assertRecord(mp, label);
  validateApiHost(mp.host, `${label}.host`);

  for (const key of [
    'appId',
    'outDir',
    'navigationBarTitleText',
    'globalStyle',
    'publicDir',
  ] as const) {
    if (mp[key] !== undefined && typeof mp[key] !== 'string') {
      throw new Error(`${label}.${key} must be a string`);
    }
  }
  if (mp.preserveFiles !== undefined)
    assertStringArray(mp.preserveFiles, label + '.preserveFiles');
  if (mp.assets !== undefined) validateStringMap(mp.assets, label + '.assets');
  if (mp.bundles !== undefined) {
    assertRecord(mp.bundles, label + '.bundles');
    for (const [name, value] of Object.entries(mp.bundles)) {
      const key = label + '.bundles.' + name;
      assertRecord(value, key);
      if (typeof value.entry !== 'string' || !value.entry)
        throw new Error(key + '.entry must be a non-empty string');
      if (value.define !== undefined)
        validateStringMap(value.define, key + '.define');
    }
  }
  if (mp.pages !== undefined) {
    validatePagesConfig(mp.pages, `${label}.pages`);
  }
  for (const key of ['window', 'tabBar', 'appExtra', 'globalData'] as const) {
    if (mp[key] !== undefined) {
      assertRecord(mp[key], `${label}.${key}`);
    }
  }
  if (mp.pageExtra !== undefined) {
    assertRecord(mp.pageExtra, `${label}.pageExtra`);
    for (const [route, extra] of Object.entries(mp.pageExtra)) {
      assertRecord(extra, `${label}.pageExtra.${route}`);
    }
  }
  if (
    mp.lengthUnit !== undefined &&
    mp.lengthUnit !== 'px' &&
    mp.lengthUnit !== 'rpx'
  ) {
    throw new Error(`${label}.lengthUnit must be 'px' or 'rpx'`);
  }
}

function validateLibraryConfig(
  library: unknown
): asserts library is LibraryConfig {
  assertRecord(library, 'Config library');
  if (library.entry !== undefined && typeof library.entry !== 'string') {
    throw new Error('Config library.entry must be a string');
  }
  if (library.outDir !== undefined && typeof library.outDir !== 'string') {
    throw new Error('Config library.outDir must be a string');
  }
  if (library.external !== undefined) {
    assertStringArray(library.external, 'Config library.external');
  }
  if (library.tsconfigs !== undefined) {
    assertStringArray(library.tsconfigs, 'Config library.tsconfigs');
  }
  for (const key of ['dts', 'splitting', 'sourcemap', 'minify'] as const) {
    if (library[key] !== undefined && typeof library[key] !== 'boolean') {
      throw new Error(`Config library.${key} must be a boolean`);
    }
  }
}

function validateStringMap(value: unknown, name: string): void {
  assertRecord(value, name);
  if (Object.values(value).some((v) => typeof v !== 'string')) {
    throw new Error(name + ' must map keys to strings');
  }
}

function assertStringArray(value: unknown, name: string): void {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`${name} must be an array of strings`);
  }
}

function validatePagesConfig(
  pages: unknown,
  label = 'Config pages'
): asserts pages is Record<string, string> {
  assertRecord(pages, label);

  for (const [route, entry] of Object.entries(pages)) {
    if (!route.startsWith('/')) {
      throw new Error(`Page route must start with "/": ${route}`);
    }
    if (typeof entry !== 'string') {
      throw new Error(`Page entry for "${route}" must be a string`);
    }
  }
}

function validateServerConfig(server: unknown): asserts server is ServerConfig {
  assertRecord(server, 'Config server');

  if (server.host !== undefined && typeof server.host !== 'string') {
    throw new Error('Config server.host must be a string');
  }
  const port = server.port;
  if (
    port !== undefined &&
    (typeof port !== 'number' ||
      !Number.isInteger(port) ||
      port < 0 ||
      port > 65535)
  ) {
    throw new Error(
      'Config server.port must be an integer between 0 and 65535'
    );
  }
  if (server.proxy === undefined) {
    return;
  }
  assertRecord(server.proxy, 'Config server.proxy');

  for (const [prefix, value] of Object.entries(server.proxy)) {
    if (!prefix.startsWith('/')) {
      throw new Error(`Proxy prefix must start with "/": ${prefix}`);
    }

    const target = getProxyTarget(value);
    validateProxyTarget(target);
  }
}

function validateBuildConfig(build: unknown): asserts build is BuildConfig {
  assertRecord(build, 'Config build');
  if (build.outDir !== undefined && typeof build.outDir !== 'string') {
    throw new Error('Config build.outDir must be a string');
  }
  if (build.basePath !== undefined && typeof build.basePath !== 'string') {
    throw new Error('Config build.basePath must be a string');
  }
  if (
    build.directoryPages !== undefined &&
    typeof build.directoryPages !== 'boolean'
  ) {
    throw new Error('Config build.directoryPages must be a boolean');
  }
}

function getProxyTarget(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }

  assertRecord(value, 'Proxy options');
  if (typeof value.target !== 'string') {
    throw new Error('Proxy target must be a string');
  }
  if (
    value.changeOrigin !== undefined &&
    typeof value.changeOrigin !== 'boolean'
  ) {
    throw new Error('Proxy changeOrigin must be a boolean');
  }
  if (value.rewrite !== undefined && typeof value.rewrite !== 'function') {
    throw new Error('Proxy rewrite must be a function');
  }

  return value.target;
}

function validateProxyTarget(target: string): void {
  try {
    const url = new URL(target);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return;
    }
  } catch {
    // Keep the public error stable for malformed URLs and unsupported protocols.
  }

  throw new Error(`Proxy target must use http or https: ${target}`);
}

function assertRecord(
  value: unknown,
  name: string
): asserts value is Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${name} must be an object`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

function validateApiHost(host: unknown, label: string): void {
  if (host === undefined) return;
  if (typeof host !== 'string') throw new Error(`${label} must be a string`);
  try {
    const url = new URL(host);
    if (url.protocol === 'http:' || url.protocol === 'https:') return;
  } catch {}
  throw new Error(`${label} must use http or https`);
}
