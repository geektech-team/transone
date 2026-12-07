import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
const packages = ['transone', 'transone-cli', 'transone-ui', 'transone-chart'];

interface PackageManifest {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

function readManifest(directory: string): Promise<PackageManifest> {
  return Bun.file(join(directory, 'package.json')).json();
}

function expectVersionRange(
  label: string,
  range: string | undefined,
  expected: string
): void {
  if (range !== expected) {
    throw new Error(
      `${label}: expected ${expected}, found ${JSON.stringify(range)}`
    );
  }
}

function run(cwd: string, ...args: string[]): void {
  const result = Bun.spawnSync([process.execPath, ...args], {
    cwd,
    stdio: ['inherit', 'inherit', 'inherit'],
  });
  if (result.exitCode !== 0) {
    throw new Error(`bun ${args.join(' ')} failed in ${cwd}`);
  }
}

const sandbox = await mkdtemp(join(tmpdir(), 'transone-packages-'));
try {
  const dependencies: Record<string, string> = {};
  const versions: Record<string, string> = {};
  for (const name of packages) {
    const workspace = join(root, 'packages', name);
    const { version } = await readManifest(workspace);
    if (!version) throw new Error(`Missing workspace version for ${name}`);
    run(workspace, 'pm', 'pack', '--destination', sandbox, '--quiet');
    versions[name] = version;
    // A unique absolute path prevents Bun from reusing a previous tarball at the same version.
    dependencies[name] = `file:${resolve(sandbox, `${name}-${version}.tgz`)}`;
  }
  await writeFile(
    join(sandbox, 'package.json'),
    JSON.stringify({
      name: 'transone-release-consumer',
      private: true,
      dependencies,
      overrides: { transone: dependencies.transone },
    })
  );
  run(sandbox, 'install', '--ignore-scripts', '--no-progress');

  const installed = join(sandbox, 'node_modules');
  for (const name of packages) {
    const manifest = await readManifest(join(installed, name));
    if (manifest.name !== name || manifest.version !== versions[name]) {
      throw new Error(
        `Expected packed ${name}@${versions[name]}, found ${manifest.name}@${manifest.version}`
      );
    }
    if (name === 'transone-cli') {
      expectVersionRange(
        'Packed transone-cli dependency on transone',
        manifest.dependencies?.transone,
        versions.transone
      );
    }
    if (name === 'transone-ui' || name === 'transone-chart') {
      const range = manifest.peerDependencies?.transone;
      // Bun's semver parser accepts some non-version strings as wildcards.
      if (
        typeof range !== 'string' ||
        !/^\s*(?:[<>=~^]+\s*)?(?:v?\d|[xX*](?=$|[.\s]))/.test(range) ||
        !Bun.semver.satisfies(versions.transone, range)
      ) {
        throw new Error(
          `Packed ${name} peer range ${JSON.stringify(range)} does not support transone@${versions.transone}`
        );
      }
    }
  }

  const example = join(sandbox, 'example');
  await mkdir(example);
  run(example, join(installed, '.bin', 'transone'), 'create');
  const scaffold = await readManifest(example);
  expectVersionRange(
    'Scaffold dependency on transone',
    scaffold.dependencies?.transone,
    `^${versions.transone}`
  );
  expectVersionRange(
    'Scaffold dev dependency on transone-cli',
    scaffold.devDependencies?.['transone-cli'],
    `^${versions['transone-cli']}`
  );

  await writeFile(
    join(example, 'src', 'package-smoke.ts'),
    `import { Component } from 'transone';
import { defineConfig } from 'transone-cli';
import { TuButton } from 'transone-ui';
import { LineChart } from 'transone-chart';

if (![Component, defineConfig, TuButton, LineChart].every((item) => typeof item === 'function')) {
  throw new Error('Missing package export');
}
`
  );
  run(example, 'run', 'typecheck');
  run(example, 'src/package-smoke.ts');
  run(example, 'run', 'build:web', '--out-dir', 'dist/verify-web');
  run(example, 'run', 'build:weixin', '--out-dir', 'dist/verify-weixin');

  const html = await Bun.file(
    join(example, 'dist/verify-web/index.html')
  ).text();
  const script = /<script[^>]+src="\.\/([^"]+\.js)"/.exec(html)?.[1];
  const browserCode = script
    ? await Bun.file(join(example, 'dist/verify-web', script)).text()
    : '';
  const miniProgram = join(example, 'dist/verify-weixin');
  const { pages } = await Bun.file(join(miniProgram, 'app.json')).json();
  if (
    !browserCode.includes('Web Card') ||
    !pages[0] ||
    !(await Bun.file(join(miniProgram, `${pages[0]}.wxml`)).exists())
  ) {
    throw new Error(
      'The packaged scaffold did not emit the expected Web and Weixin pages'
    );
  }
  console.log('Packaged Web and Weixin scaffold verified.');
} finally {
  await rm(sandbox, { recursive: true, force: true });
}
