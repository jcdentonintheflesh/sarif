// Updating must never leave someone looking at an empty dashboard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrateLegacyFiles, prepareDataDir } from '../server/dataDir.js';

function layout() {
  const root = mkdtempSync(join(tmpdir(), 'sarif-test-'));
  const serverDir = join(root, 'server');
  mkdirSync(serverDir);
  return { root, serverDir, dataDir: join(root, 'data') };
}

test('a source install from before the move keeps its trips and keys', () => {
  const { serverDir, dataDir } = layout();
  writeFileSync(join(serverDir, 'data.json'), '{"usTrips":[1]}');
  writeFileSync(join(serverDir, 'keys.json'), '{"SEATS_API_KEY":"k"}');

  assert.equal(prepareDataDir(serverDir, {}), dataDir);
  assert.equal(readFileSync(join(dataDir, 'data.json'), 'utf-8'), '{"usTrips":[1]}');
  assert.equal(readFileSync(join(dataDir, 'keys.json'), 'utf-8'), '{"SEATS_API_KEY":"k"}');
  // originals stay put as a fallback
  assert.ok(existsSync(join(serverDir, 'data.json')));
});

test('existing data in the new location is never overwritten', () => {
  const { serverDir, dataDir } = layout();
  mkdirSync(dataDir);
  writeFileSync(join(dataDir, 'data.json'), '{"current":true}');
  writeFileSync(join(serverDir, 'data.json'), '{"stale":true}');

  assert.deepEqual(migrateLegacyFiles(dataDir, serverDir), []);
  assert.equal(readFileSync(join(dataDir, 'data.json'), 'utf-8'), '{"current":true}');
});

test('a fresh install starts with an empty data directory', () => {
  const { serverDir, dataDir } = layout();
  prepareDataDir(serverDir, {});
  assert.ok(existsSync(dataDir));
  assert.ok(!existsSync(join(dataDir, 'data.json')));
});

test('DATA_DIR overrides the location and still picks up old data', () => {
  const { root, serverDir } = layout();
  const custom = join(root, 'elsewhere');
  writeFileSync(join(serverDir, 'data.json'), '{"usTrips":[]}');
  assert.equal(prepareDataDir(serverDir, { DATA_DIR: custom }), custom);
  assert.ok(existsSync(join(custom, 'data.json')));
});

test('pointing DATA_DIR at the old location is a no-op', () => {
  const { serverDir } = layout();
  writeFileSync(join(serverDir, 'data.json'), '{}');
  assert.deepEqual(migrateLegacyFiles(serverDir, serverDir), []);
});
