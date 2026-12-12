#!/usr/bin/env node
/** Runs the Android Gradle wrapper on any OS: `node scripts/gradle.mjs assembleRelease` */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const androidDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../android');
const windows = process.platform === 'win32';
// Absolute path: cmd.exe may be configured not to search the current directory
// (NoDefaultCurrentDirectoryInExePath), and .bat files must run through a shell on Node 20+
const wrapper = windows ? `"${path.join(androidDir, 'gradlew.bat')}"` : './gradlew';

const result = spawnSync(wrapper, process.argv.slice(2), {
  cwd: androidDir,
  stdio: 'inherit',
  shell: windows,
});
process.exit(result.status ?? 1);
