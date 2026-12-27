import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');

it('the interactive website has the same looks, shader and pictures as the apps', () => {
  const run = () => execFileSync(process.execPath, ['apps/showcase/scripts/sync.mjs', '--check'], { cwd: root, encoding: 'utf8' });
  expect(run).not.toThrow();
});
