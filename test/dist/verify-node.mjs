import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const require = createRequire(import.meta.url);

// 1. Verify Node ESM + CJS self-reference resolution & distinct artifacts
const esmUrl = import.meta.resolve('react-use-localstorage');
assert.ok(
  esmUrl.endsWith('/dist/index.js'),
  `Expected ESM to resolve to /dist/index.js, got ${esmUrl}`
);
const esmMod = await import('react-use-localstorage');
assert.equal(typeof esmMod.default, 'function');

const cjsPath = require.resolve('react-use-localstorage').replace(/\\/g, '/');
assert.ok(
  cjsPath.endsWith('/dist/index.cjs'),
  `Expected CJS to resolve to /dist/index.cjs, got ${cjsPath}`
);
const cjsMod = require('react-use-localstorage');
assert.equal(cjsMod.__esModule, true);
assert.equal(cjsMod[Symbol.toStringTag], undefined);
assert.deepEqual(Object.keys(cjsMod), ['default']);
assert.equal(typeof cjsMod.default, 'function');
assert.notEqual(esmMod.default, cjsMod.default);

// 2. Verify allowed ./package.json export & blocked internal subpaths
const pkgJsonPath = require
  .resolve('react-use-localstorage/package.json')
  .replace(/\\/g, '/');
assert.ok(
  pkgJsonPath.endsWith('/package.json'),
  `Expected /package.json, got ${pkgJsonPath}`
);

for (const blocked of [
  'react-use-localstorage/src/index.ts',
  'react-use-localstorage/dist/index.js',
]) {
  assert.throws(
    () => require.resolve(blocked),
    { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' },
    `require.resolve("${blocked}") should fail with ERR_PACKAGE_PATH_NOT_EXPORTED`
  );
  await assert.rejects(
    import(blocked),
    { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' },
    `import("${blocked}") should fail with ERR_PACKAGE_PATH_NOT_EXPORTED`
  );
}

// 3. Verify POSIX paths in built sourcemaps
for (const mapRel of ['dist/index.js.map', 'dist/index.cjs.map']) {
  const mapJson = JSON.parse(
    fs.readFileSync(path.join(repoRoot, mapRel), 'utf8')
  );
  assert.ok(Array.isArray(mapJson.sources) && mapJson.sources.length > 0);
  for (const src of mapJson.sources) {
    assert.ok(
      !src.includes('\\'),
      `${mapRel} contains backslash source path: ${src}`
    );
  }
}

// 4. Pack real tarball, verify exact contents, extract, and load in Node
function listFilesPosix(dir, baseDir = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesPosix(full, baseDir));
    } else {
      out.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rul-pack-'));
try {
  execFileSync(
    'bun',
    ['pm', 'pack', '--destination', tmpDir, '--quiet', '--ignore-scripts'],
    { cwd: repoRoot, encoding: 'utf8' }
  );

  const tarballs = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tgz'));
  assert.equal(tarballs.length, 1, `Expected 1 tarball, got ${tarballs}`);

  const extractDir = path.join(tmpDir, 'extracted');
  fs.mkdirSync(extractDir);
  execFileSync('tar', [
    '-xzf',
    path.join(tmpDir, tarballs[0]),
    '-C',
    extractDir,
  ]);

  const packageDir = path.join(extractDir, 'package');
  assert.deepEqual(listFilesPosix(packageDir), [
    'LICENSE',
    'README.md',
    'dist/index.cjs',
    'dist/index.cjs.map',
    'dist/index.d.cts',
    'dist/index.d.ts',
    'dist/index.js',
    'dist/index.js.map',
    'package.json',
  ]);

  fs.symlinkSync(
    path.join(repoRoot, 'node_modules'),
    path.join(extractDir, 'node_modules'),
    'junction'
  );

  const packedEsm = await import(
    pathToFileURL(path.join(packageDir, 'dist/index.js')).href
  );
  const packedCjs = require(path.join(packageDir, 'dist/index.cjs'));

  assert.equal(typeof packedEsm.default, 'function');
  assert.equal(packedCjs.__esModule, true);
  assert.equal(typeof packedCjs.default, 'function');
  assert.notEqual(packedEsm.default, packedCjs.default);

  console.log('Node & tarball verification passed.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
