// Where user data lives, and the one-time move from the old location.
//
// Up to v1.2 a source install kept data.json and keys.json next to the server code
// (app/server/). They now live in app/data/, the same directory Docker mounts, so every
// way of running Sarif reads one file. Anyone updating a source install would otherwise
// open the app to an empty dashboard, so the old files are copied across on first start.

import { existsSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const FILES = ['data.json', 'keys.json'];

// Copies each legacy file that has no counterpart in dataDir yet. Never overwrites, and
// leaves the originals in place as a fallback. Returns the names it copied.
export function migrateLegacyFiles(dataDir, legacyDir) {
  if (resolve(dataDir) === resolve(legacyDir)) return [];
  const copied = [];
  for (const name of FILES) {
    const from = join(legacyDir, name);
    const to   = join(dataDir, name);
    if (existsSync(from) && !existsSync(to)) {
      copyFileSync(from, to);
      copied.push(name);
    }
  }
  return copied;
}

// serverDir is the directory holding the server code (app/server).
export function prepareDataDir(serverDir, env = process.env) {
  const dataDir = env.DATA_DIR || join(serverDir, '..', 'data');
  mkdirSync(dataDir, { recursive: true });
  const copied = migrateLegacyFiles(dataDir, serverDir);
  if (copied.length) {
    console.log(`  Moved ${copied.join(' and ')} from server/ to ${dataDir} (originals kept)`);
  }
  return dataDir;
}
