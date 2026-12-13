#!/usr/bin/env node
/** Runs the Android Gradle wrapper on any OS: `node scripts/gradle.mjs :app:assembleDebug --no-daemon` */
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const androidDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/android-native');
const windows = process.platform === 'win32';
const wrapperPath = path.join(androidDir, windows ? 'gradlew.bat' : 'gradlew');

if (!fs.existsSync(wrapperPath)) {
  console.error(`Android Gradle wrapper not found at: ${wrapperPath}`);
  process.exit(1);
}

// Absolute path: cmd.exe may be configured not to search the current directory
// (NoDefaultCurrentDirectoryInExePath), and .bat files must run through a shell on Node 20+
const wrapper = windows ? `"${wrapperPath}"` : './gradlew';

const result = spawnSync(wrapper, process.argv.slice(2), {
  cwd: androidDir,
  stdio: 'inherit',
  shell: windows,
});

if (result.error) {
  console.error(`Failed to invoke Gradle wrapper: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
