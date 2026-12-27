#!/usr/bin/env node
/**
 * One-time setup of the permanent Android signing key: `node scripts/setup-android-signing.mjs`
 *
 * 1. Creates awwcam-release.jks in a private folder outside the repository.
 * 2. Stores the key and its password as the 4 secrets that .github/workflows/release.yml reads.
 *
 * You choose the password. It is never printed, written to disk, or passed on a command line.
 * Running it again reuses the existing key, so it is safe to repeat after a failure.
 */
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const ALIAS = 'awwcam';
const MIN_PASSWORD_LENGTH = 12;
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const keyDir = process.env.AWWCAM_SIGNING_DIR || path.join(os.homedir(), 'Documents', 'Awwcam-signing-key');
const keyFile = path.join(keyDir, 'awwcam-release.jks');

function fail(message) {
  console.error(`\nStopped: ${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: rootDir, encoding: 'utf8', ...options });
  return {
    ok: !result.error && result.status === 0,
    stdout: result.stdout ?? '',
    output: `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}`.trim(),
  };
}

function findKeytool() {
  const name = process.platform === 'win32' ? 'keytool.exe' : 'keytool';
  const homes = [process.env.JAVA_HOME];
  if (process.platform === 'win32') {
    const programs = process.env.ProgramFiles ?? 'C:\\Program Files';
    const java = path.join(programs, 'Java');
    if (fs.existsSync(java)) {
      homes.push(...fs.readdirSync(java).filter((dir) => dir.startsWith('jdk')).sort().reverse().map((dir) => path.join(java, dir)));
    }
    homes.push(path.join(programs, 'Android', 'Android Studio', 'jbr'));
  }
  const found = homes.filter(Boolean).map((home) => path.join(home, 'bin', name)).find((file) => fs.existsSync(file));
  return found ?? name;
}

/** Asks for each password. Readline writes to a silent stream, so nothing typed is shown. */
async function askPasswords(prompts) {
  const input = readline.createInterface({
    input: process.stdin,
    output: new Writable({ write: (_chunk, _encoding, done) => done() }),
    terminal: process.stdin.isTTY === true,
    historySize: 0,
  });
  input.on('SIGINT', () => fail('cancelled.'));
  const lines = input[Symbol.asyncIterator]();
  const answers = [];
  for (const prompt of prompts) {
    process.stdout.write(prompt);
    const { value, done } = await lines.next();
    process.stdout.write('\n');
    if (done) fail('no password was entered.');
    answers.push(value);
  }
  input.close();
  return answers;
}

const keytool = findKeytool();
if (!run(keytool, ['-help']).ok) fail('Java (keytool) was not found. Install JDK 21 or set JAVA_HOME.');

const repoResult = run('gh', ['repo', 'view', '--json', 'nameWithOwner,viewerPermission']);
if (!repoResult.ok) fail(`GitHub CLI could not open this repository. Run "gh auth login" first.\n${repoResult.output}`);
const { nameWithOwner: repo, viewerPermission } = JSON.parse(repoResult.stdout);
if (viewerPermission !== 'ADMIN') fail(`your GitHub account needs admin access to ${repo}.`);

const listSecrets = () => {
  const result = run('gh', ['secret', 'list', '--repo', repo, '--json', 'name']);
  if (!result.ok) fail(`could not read the secret names of ${repo}.\n${result.output}`);
  return JSON.parse(result.stdout || '[]').map((secret) => secret.name);
};

const keyExists = fs.existsSync(keyFile);
if (!keyExists && listSecrets().includes('ANDROID_KEYSTORE_BASE64')) {
  fail(
    `${repo} already has a signing key, but it is not at ${keyFile}.\n` +
      'A new key would stop installed apps from updating. Restore your backup of the key to that place, then run this again.'
  );
}

console.log(`Repository: ${repo}`);
console.log(`Key file:   ${keyFile}${keyExists ? ' (already exists, will be reused)' : ''}\n`);

let password;
if (keyExists) {
  [password] = await askPasswords(['Password of the existing key: ']);
} else {
  console.log(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters and save it in your password manager.`);
  console.log('Nothing is shown while you type.');
  const [first, second] = await askPasswords(['New password: ', 'Same password again: ']);
  if (first.length < MIN_PASSWORD_LENGTH) fail(`the password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (!/^[\x21-\x7e]+$/.test(first)) fail('use only English letters, digits and symbols, without spaces.');
  if (first !== second) fail('the two passwords are different. Nothing was created.');
  password = first;
}

const keytoolOptions = { env: { ...process.env, AWWCAM_NEW_KEY_PASSWORD: password } };
const passwordArgs = ['-storepass:env', 'AWWCAM_NEW_KEY_PASSWORD'];

if (!keyExists) {
  fs.mkdirSync(keyDir, { recursive: true });
  const created = run(
    keytool,
    // PKCS12 uses one password for both the store and the key.
    ['-genkeypair', '-keystore', keyFile, '-storetype', 'PKCS12', '-alias', ALIAS, '-keyalg', 'RSA', '-keysize', '4096',
      '-validity', '10000', '-dname', 'CN=Awwcam', ...passwordArgs],
    keytoolOptions
  );
  if (!created.ok) fail(`the key could not be created.\n${created.output}`);
}

const listed = run(keytool, ['-J-Duser.language=en', '-list', '-v', '-keystore', keyFile, '-alias', ALIAS, ...passwordArgs], keytoolOptions);
if (!listed.ok) fail('the key could not be opened. Is the password right? No secrets were changed.');
const fingerprint = /SHA256:\s*([0-9A-F:]+)/.exec(listed.stdout)?.[1];

const secrets = {
  ANDROID_KEYSTORE_BASE64: fs.readFileSync(keyFile).toString('base64'),
  ANDROID_KEYSTORE_PASSWORD: password,
  ANDROID_KEY_ALIAS: ALIAS,
  ANDROID_KEY_PASSWORD: password,
};
for (const [name, value] of Object.entries(secrets)) {
  const saved = run('gh', ['secret', 'set', name, '--repo', repo], { input: value });
  if (!saved.ok) fail(`${name} could not be saved. Run this again to retry.\n${saved.output}`);
  console.log(`Saved ${name}`);
}
const missing = Object.keys(secrets).filter((name) => !listSecrets().includes(name));
if (missing.length > 0) fail(`GitHub does not list ${missing.join(', ')}. Run this again to retry.`);

console.log(`\nDone. Releases of ${repo} will now be signed with this key.`);
console.log(`Key fingerprint (safe to share): ${fingerprint ?? 'unknown'}`);
console.log(`\nBack up ${keyFile} and its password somewhere private.`);
console.log('If either is lost, installed apps can no longer be updated. Never put the key file in a repository.');
