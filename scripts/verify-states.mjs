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

for (const state of ['idle', 'eat', 'daydream', 'sleep', 'astral', 'dizzy', 'confused', 'shy', 'surprise', 'angry', 'sad']) {
  const out = join(captures, `${state}-state.png`);
  const result = spawnSync(electronBin, ['.'], {
    cwd: root,
    env: { ...process.env, PET_CAPTURE: '1', PET_CAPTURE_STATE: state, PET_CAPTURE_PATH: out },
    encoding: 'utf8',
    shell: process.platform === 'win32',
    timeout: 20000
  });
  if (result.status !== 0) throw new Error(`${state} failed\n${result.stderr || result.stdout}`);
  if (!existsSync(out) || readFileSync(out).length < 1000) throw new Error(`${state} capture missing`);
  console.log(`${state}: ${out}`);
}
