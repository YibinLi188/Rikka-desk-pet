import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const captures = join(root, 'captures');
const electronBin = process.platform === 'win32'
  ? join(root, 'node_modules', '.bin', 'electron.cmd')
  : join(root, 'node_modules', '.bin', 'electron');

mkdirSync(captures, { recursive: true });

const capturePath = join(captures, 'pixel-desktop-pet.png');
const result = spawnSync(electronBin, ['.'], {
  cwd: root,
  env: {
    ...process.env,
    PET_CAPTURE: '1',
    PET_CAPTURE_PATH: capturePath
  },
  encoding: 'utf8',
  shell: process.platform === 'win32',
  timeout: 20000
});

if (result.status !== 0) {
  throw new Error(`Electron render check failed:
status=${result.status}
signal=${result.signal}
error=${result.error ? result.error.message : 'none'}
stdout=${result.stdout || ''}
stderr=${result.stderr || ''}`);
}

const line = result.stdout.trim().split(/\r?\n/).find(text => text.startsWith('{'));
if (!line) throw new Error(`No stats returned:\n${result.stdout}`);
const stats = JSON.parse(line);
if (stats.visiblePixels < 100000 || stats.naturalHeight < 800) {
  throw new Error(`Sprite looks incomplete: ${JSON.stringify(stats)}`);
}
if (!existsSync(capturePath) || readFileSync(capturePath).length < 1000) {
  throw new Error('Preview capture was not written.');
}

console.log(`${capturePath}`);
console.log(`${stats.visiblePixels} visible pixels, ${stats.semiTransparentPixels} edge pixels`);
