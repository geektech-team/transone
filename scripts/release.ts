#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dir, '..');
const PACKAGES = [
  'transone',
  'transone-cli',
  'transone-ui',
  'transone-chart',
] as const;
type PackageName = (typeof PACKAGES)[number];

const BUMP_TYPES = ['major', 'minor', 'patch'] as const;
type BumpType = (typeof BUMP_TYPES)[number];
const DEFAULT_TARGETS: PackageName[] = ['transone', 'transone-cli'];

interface CliArgs {
  bump: BumpType;
  publish: boolean;
  dryRun: boolean;
  targets: PackageName[];
}

function printHelp(): void {
  console.log(
    [
      '用法：bun run release [--pkg <包名>…] [--bump <major|minor|patch>] [--no-publish] [--dry-run]',
      '',
      '  --pkg <包名>…              只针对指定包升版 + 构建 + 发布',
      '                             可重复传参或用逗号分隔多个包',
      '                             可选：transone | transone-cli | transone-ui | transone-chart',
      '                             默认（不传）：transone + transone-cli 各自升版',
      '  --bump <major|minor|patch>  升级版本号（默认 patch）',
      '  --no-publish                升版本 + 构建，但不发布',
      '  --dry-run                   演练模式：不写入任何文件、不构建、不发布',
      '',
      '示例：',
      '  bun run release                          # transone + transone-cli 各自 patch 升版 + 发布',
      '  bun run release --bump minor             # minor 升版 + 发布',
      '  bun run release --pkg transone           # 只发布框架 transone',
      '  bun run release --pkg transone-ui        # 只发布组件库 transone-ui',
      '  bun run release --pkg transone-chart     # 只发布图表库 transone-chart',
      '  bun run release --pkg transone,transone-cli --bump minor',
      '  bun run release --pkg transone --dry-run # 演练',
    ].join('\n')
  );
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    bump: 'patch',
    publish: true,
    dryRun: false,
    targets: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '--bump': {
        const value = argv[++i];
        const bump = BUMP_TYPES.find((type) => type === value);
        if (!bump) fail(`--bump 需要 major | minor | patch，收到：${value}`);
        args.bump = bump;
        break;
      }
      case '--pkg':
      case '--package': {
        const value = argv[++i];
        if (!value) fail(`--pkg 需要包名（${PACKAGES.join(' | ')}）`);
        for (const name of value.split(',')) {
          const target = PACKAGES.find((pkg) => pkg === name);
          if (!target) fail(`未知包：${name}（可选：${PACKAGES.join(' | ')}）`);
          args.targets.push(target);
        }
        break;
      }
      case '--no-publish':
        args.publish = false;
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
      default:
        fail(`未知参数：${arg}`);
    }
  }
  return args;
}

function fail(message: string): never {
  console.error(`错误：${message}`);
  console.error('');
  printHelp();
  process.exit(1);
}

function bumpVersion(version: string, type: BumpType): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) fail(`无法解析语义化版本号：${version}`);
  const [major, minor, patch] = match.slice(1).map(BigInt);
  switch (type) {
    case 'major':
      return `${major + 1n}.0.0`;
    case 'minor':
      return `${major}.${minor + 1n}.0`;
    case 'patch':
      return `${major}.${minor}.${patch + 1n}`;
  }
}

function runBun(args: string[], cwd: string): void {
  const result = spawnSync('bun', args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

interface VersionRef {
  file: string;
  pattern: RegExp;
  replacement: (version: string) => string;
  label: string;
}

function manifestRef(dir: string): VersionRef {
  return {
    file: `${dir}/package.json`,
    pattern: /"version"\s*:\s*"([^"]+)"/g,
    replacement: (version) => `"version": "${version}"`,
    label: 'package.json 版本号',
  };
}

function sourceVersionRefs(name: PackageName): VersionRef[] {
  switch (name) {
    case 'transone':
      return [
        {
          file: 'packages/transone/lib/index.ts',
          pattern: /export const version = '([^']+)'/g,
          replacement: (version) => `export const version = '${version}'`,
          label: 'lib/index.ts 的 version 常量',
        },
        {
          file: 'packages/transone/lib/core/app.ts',
          pattern: /version: '([^']+)',/g,
          replacement: (version) => `version: '${version}',`,
          label: 'lib/core/app.ts 的默认版本',
        },
        {
          file: 'packages/transone-cli/src/create.ts',
          pattern: /export const TRANSONE_FRAMEWORK_VERSION = '([^']+)'/g,
          replacement: (version) =>
            `export const TRANSONE_FRAMEWORK_VERSION = '${version}'`,
          label: 'create.ts 的 TRANSONE_FRAMEWORK_VERSION',
        },
      ];
    case 'transone-cli':
      return [
        {
          file: 'packages/transone-cli/src/create.ts',
          pattern: /export const TRANSONE_CLI_VERSION = '([^']+)'/g,
          replacement: (version) =>
            `export const TRANSONE_CLI_VERSION = '${version}'`,
          label: 'create.ts 的 TRANSONE_CLI_VERSION',
        },
      ];
    case 'transone-ui':
    case 'transone-chart':
      return [];
  }
}

interface PlannedPackage {
  name: PackageName;
  dir: string;
  oldVersion: string;
  newVersion: string;
}

interface VersionChange {
  file: string;
  label: string;
  oldVersion: string;
  newVersion: string;
}

function planRelease(args: CliArgs) {
  const targets = args.targets.length === 0 ? DEFAULT_TARGETS : args.targets;
  // Filtering the canonical list sorts the selected packages and removes duplicates.
  const packages: PlannedPackage[] = PACKAGES.filter((name) =>
    targets.includes(name)
  ).map((name) => {
    const dir = `packages/${name}`;
    const manifest = JSON.parse(
      readFileSync(join(REPO_ROOT, dir, 'package.json'), 'utf8')
    ) as {
      version: string;
    };
    return {
      name,
      dir,
      oldVersion: manifest.version,
      newVersion: bumpVersion(manifest.version, args.bump),
    };
  });

  const files = new Map<string, string>();
  const changes: VersionChange[] = [];
  for (const pkg of packages) {
    for (const ref of [manifestRef(pkg.dir), ...sourceVersionRefs(pkg.name)]) {
      const content =
        files.get(ref.file) ?? readFileSync(join(REPO_ROOT, ref.file), 'utf8');
      const matches = [...content.matchAll(ref.pattern)];
      if (matches.length !== 1) {
        fail(
          `同步失败：${ref.file} 中「${ref.label}」应匹配一次，实际匹配 ${matches.length} 次`
        );
      }
      const oldVersion = matches[0][1];
      if (oldVersion === pkg.newVersion) continue;
      changes.push({
        file: ref.file,
        label: ref.label,
        oldVersion,
        newVersion: pkg.newVersion,
      });
      files.set(
        ref.file,
        content.replace(ref.pattern, () => ref.replacement(pkg.newVersion))
      );
    }
  }
  return { packages, files, changes };
}

function requireNpmLogin(): void {
  console.log('  校验 npm 登录状态…');
  const whoami = spawnSync('bun', ['pm', 'whoami'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  if (whoami.status !== 0 || !whoami.stdout.trim()) {
    fail('未登录 npm，无法发布。请先执行 bun login 后重试。');
  }
  console.log(`  已登录：${whoami.stdout.trim()}`);
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const { packages, files, changes } = planRelease(args);
  console.log(
    `目标：${packages.map((pkg) => pkg.name).join(' + ')}（独立升版）`
  );
  if (args.dryRun) {
    console.log('[演练模式 --dry-run，不会写入、构建或发布]');
  } else if (args.publish) {
    requireNpmLogin();
  }

  console.log('\n== 1/3 升级版本号 ==');
  for (const pkg of packages) {
    console.log(
      `  ${pkg.name}：${pkg.oldVersion} -> ${pkg.newVersion}（${args.bump}）`
    );
  }
  for (const change of changes) {
    console.log(
      `  ${change.file}（${change.label}）：${change.oldVersion} -> ${change.newVersion}`
    );
  }
  if (args.dryRun) {
    console.log('  [dry-run] 运行 bun install 同步 lockfile');
  } else {
    for (const [file, content] of files)
      writeFileSync(join(REPO_ROOT, file), content);
    console.log('  运行 bun install 同步 lockfile…');
    runBun(['install'], REPO_ROOT);
  }

  console.log('\n== 2/3 构建 ==');
  for (const pkg of packages) {
    if (args.dryRun) {
      console.log(`  [dry-run] bun run --cwd ${pkg.dir} build`);
    } else {
      console.log(`  构建 ${pkg.name}…`);
      runBun(['run', '--cwd', pkg.dir, 'build'], REPO_ROOT);
    }
  }

  if (!args.publish) {
    console.log('\n已跳过发布（--no-publish）。全部完成。');
    return;
  }
  console.log('\n== 3/3 发布 ==');
  for (const pkg of packages) {
    if (args.dryRun) {
      console.log(`  [dry-run] bun publish（cwd: ${pkg.dir}）`);
    } else {
      console.log(`  发布 ${pkg.name}…`);
      runBun(['publish'], join(REPO_ROOT, pkg.dir));
    }
  }
  console.log('\n全部完成。');
}

main();
