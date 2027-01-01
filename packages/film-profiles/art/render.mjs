#!/usr/bin/env node
/**
 * Photographs the camera models in Chrome and saves them as ../pictures/cameras/<id>.webp.
 *
 *   npm --prefix apps/showcase ci      # three.js lives there
 *   node packages/film-profiles/art/render.mjs [id ...]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const out = path.join(here, '../pictures/cameras');
const wanted = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const FONTS = Object.fromEntries(['unbounded', 'figtree'].map((name) => [`/fonts/${name}.woff2`, path.join(root, `apps/showcase/app/fonts/${name}.woff2`)]));

const server = http.createServer((request, response) => {
  const url = request.url.split('?')[0];
  const file = FONTS[url] ?? (url.startsWith('/three/') ? path.join(root, 'apps/showcase/node_modules', url) : path.join(here, url === '/' ? 'index.html' : url));
  fs.readFile(file, (error, data) => {
    response.writeHead(error ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    response.end(data);
  });
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

const chrome = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((file) => file && fs.existsSync(file));
if (!chrome) throw new Error('Chrome was not found. Set CHROME to its path.');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'awwcam-art-'));
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await wait(100);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((target) => target.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  const open = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') process.stderr.write(`${message.params.exceptionDetails.exception?.description}\n`);
    open.get(message.id)?.(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    open.set(++last, resolve);
    socket.send(JSON.stringify({ id: last, method, params }));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  for (let i = 0; i < 200 && !(await run('window.ready === true')); i++) await wait(100);
  fs.mkdirSync(out, { recursive: true });
  for (const id of await run('window.ids')) {
    if (wanted.length && !wanted.includes(id)) continue;
    const picture = Buffer.from(await run(`window.shoot(${JSON.stringify(id)})`), 'base64');
    fs.writeFileSync(path.join(out, `${id}.webp`), picture);
    process.stdout.write(`${id} ${Math.round(picture.length / 1024)} KB\n`);
  }
} finally {
  browser.kill();
  server.close();
}
