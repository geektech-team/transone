import { expect, test } from 'bun:test';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const scaffoldFile = 'packages/transone-cli/src/create.ts';
const frameworkManifest = 'packages/transone/package.json';
const cliManifest = 'packages/transone-cli/package.json';
const fixtureFiles = {
  [frameworkManifest]: '{ "name": "transone", "version": "0.14.4" }\n',
  [cliManifest]: '{ "name": "transone-cli", "version": "0.15.2" }\n',
  'packages/transone-ui/package.json':
    '{ "name": "transone-ui", "version": "0.9.0" }\n',
  'packages/transone-chart/package.json':
    '{ "name": "transone-chart", "version": "0.4.2" }\n',
  'packages/transone/lib/index.ts': "export const version = '0.14.4';\n",
  'packages/transone/lib/core/app.ts':
    "export const app = { version: '0.14.4', };\n",
  [scaffoldFile]:
    "export const TRANSONE_FRAMEWORK_VERSION = '0.14.4';\n" +
    "export const TRANSONE_CLI_VERSION = '0.15.2';\n",
};

function inReleaseFixture(run: (root: string) => void): void {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'transone-release-')));
  try {
    mkdirSync(join(root, 'scripts'));
    copyFileSync(
      join(import.meta.dir, 'release.ts'),
      join(root, 'scripts/release.ts')
    );
    for (const [file, contents] of Object.entries(fixtureFiles)) {
      const destination = join(root, file);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, contents);
    }
    mkdirSync(join(root, 'bin'));
    writeFileSync(
      join(root, 'bin/bun'),
      [
        '#!/bin/sh',
        'printf "%s %s\\n" "${PWD#"$RELEASE_TEST_ROOT"}" "$*" >> "$RELEASE_TEST_ROOT/commands"',
        'case "$*" in',
        '  "pm whoami") [ ! -f "$RELEASE_TEST_ROOT/no-npm-login" ] || exit 1; printf "release-test\\n" ;;',
        '  install|publish|"run build"|"run --cwd packages/"*" build") ;;',
        '  *) exit 1 ;;',
        'esac',
        '',
      ].join('\n'),
      { mode: 0o755 }
    );
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function release(root: string, ...args: string[]) {
  return Bun.spawnSync(
    [process.execPath, join(root, 'scripts/release.ts'), ...args],
    {
      cwd: root,
      // Only the stand-in executable is on PATH. The test cannot install or publish remotely.
      env: { PATH: join(root, 'bin'), RELEASE_TEST_ROOT: root },
    }
  );
}

const read = (root: string, file: string) =>
  readFileSync(join(root, file), 'utf8');

test('bumps each default target independently and keeps dry-run read-only', () => {
  inReleaseFixture((root) => {
    const dryRun = release(root, '--dry-run');
    expect(dryRun.exitCode, dryRun.stderr.toString()).toBe(0);
    expect(dryRun.stdout.toString()).toContain('0.14.4 -> 0.14.5');
    expect(dryRun.stdout.toString()).toContain('0.15.2 -> 0.15.3');
    expect(existsSync(join(root, 'commands'))).toBe(false);
    for (const [file, contents] of Object.entries(fixtureFiles)) {
      expect(read(root, file)).toBe(contents);
    }

    const execute = release(root, '--no-publish');
    expect(execute.exitCode, execute.stderr.toString()).toBe(0);
    expect(JSON.parse(read(root, frameworkManifest)).version).toBe('0.14.5');
    expect(JSON.parse(read(root, cliManifest)).version).toBe('0.15.3');
    expect(read(root, 'packages/transone/lib/index.ts')).toContain('0.14.5');
    expect(read(root, 'packages/transone/lib/core/app.ts')).toContain('0.14.5');
    expect(read(root, scaffoldFile)).toBe(
      "export const TRANSONE_FRAMEWORK_VERSION = '0.14.5';\n" +
        "export const TRANSONE_CLI_VERSION = '0.15.3';\n"
    );
    expect(read(root, 'commands')).not.toMatch(/publish|whoami/);
  });
});

test('publishes each selected package once in the dependency order shown by dry-run', () => {
  inReleaseFixture((root) => {
    const args = [
      '--package',
      'transone-cli,transone',
      '--pkg',
      'transone-chart,transone-cli,transone-ui',
    ];
    const dryRun = release(root, '--dry-run', ...args);
    expect(dryRun.exitCode, dryRun.stderr.toString()).toBe(0);
    const planned = [
      ...dryRun.stdout
        .toString()
        .matchAll(/bun publish（cwd: packages\/([^）]+)）/g),
    ].map((match) => match[1]);
    expect(planned).toEqual([
      'transone',
      'transone-cli',
      'transone-ui',
      'transone-chart',
    ]);

    const execute = release(root, ...args);
    expect(execute.exitCode, execute.stderr.toString()).toBe(0);
    const commands = read(root, 'commands');
    const built = [
      ...commands.matchAll(/run --cwd packages\/([^ ]+) build/g),
    ].map((match) => match[1]);
    const published = [
      ...commands.matchAll(/^\/packages\/([^ ]+) publish$/gm),
    ].map((match) => match[1]);
    expect(built).toEqual(planned);
    expect(published).toEqual(planned);
  });
});

test('preflights version references before writing release files or starting commands', () => {
  inReleaseFixture((root) => {
    writeFileSync(
      join(root, scaffoldFile),
      "export const TRANSONE_FRAMEWORK_VERSION = '0.14.4';\n"
    );

    const execute = release(root, '--no-publish');
    expect(execute.exitCode).toBe(1);
    expect(execute.stderr.toString()).toContain('TRANSONE_CLI_VERSION');
    expect(existsSync(join(root, 'commands'))).toBe(false);
    for (const [file, contents] of Object.entries(fixtureFiles)) {
      if (file !== scaffoldFile) expect(read(root, file)).toBe(contents);
    }
    expect(read(root, scaffoldFile)).toBe(
      "export const TRANSONE_FRAMEWORK_VERSION = '0.14.4';\n"
    );
  });
});

test('checks npm authentication before writing any release files', () => {
  inReleaseFixture((root) => {
    writeFileSync(join(root, 'no-npm-login'), '');

    const execute = release(root);
    expect(execute.exitCode).toBe(1);
    expect(execute.stderr.toString()).toContain('未登录 npm');
    for (const [file, contents] of Object.entries(fixtureFiles)) {
      expect(read(root, file)).toBe(contents);
    }
    expect(read(root, 'commands').trim()).toBe('pm whoami');
  });
});
