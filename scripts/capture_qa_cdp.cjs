const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const artifactDir = 'C:\\Users\\mehul\\.gemini\\antigravity\\brain\\17153072-ebc6-47bf-958b-0965c81d4833\\screenshots';
const localDir = path.resolve(__dirname, '..', 'qa-screenshots');
const tempProfileDir = path.resolve(__dirname, '..', 'temp_chrome_cdp');

[artifactDir, localDir, tempProfileDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const targets = [
  { name: '1366x768_laptop', width: 1366, height: 768, dpr: 1, mobile: false, query: 'demo=1&hud=always' },
  { name: '1440x900_desktop', width: 1440, height: 900, dpr: 1, mobile: false, query: 'demo=1&hud=always' },
  { name: '1920x1080_fhd_desktop', width: 1920, height: 1080, dpr: 1, mobile: false, query: 'demo=1&hud=always' },
  { name: '2560x1440_qhd_desktop', width: 2560, height: 1440, dpr: 1, mobile: false, query: 'demo=1&hud=always' },
  { name: '768x1024_tablet', width: 768, height: 1024, dpr: 2, mobile: true, query: 'demo=1&hud=always' },
  { name: '390x844_mobile_portrait', width: 390, height: 844, dpr: 2, mobile: true, query: 'demo=1&hud=always' },
  { name: '844x390_mobile_landscape', width: 844, height: 390, dpr: 2, mobile: true, query: 'demo=1&hud=always' },
  // Contextual sidebars / sheets
  { name: '390x844_mobile_sheet_digicam', width: 390, height: 844, dpr: 2, mobile: true, query: 'demo=1&hud=always&sidebar=digicam' },
  { name: '768x1024_tablet_sidebar_digicam', width: 768, height: 1024, dpr: 2, mobile: true, query: 'demo=1&hud=always&sidebar=digicam' },
  { name: '1366x768_laptop_sidebar_photomode', width: 1366, height: 768, dpr: 1, mobile: false, query: 'demo=1&hud=always&sidebar=photo-mode' },
  { name: '1440x900_desktop_sidebar_adjust', width: 1440, height: 900, dpr: 1, mobile: false, query: 'demo=1&hud=always&sidebar=adjust' },
  { name: '1440x900_desktop_sidebar_filters', width: 1440, height: 900, dpr: 1, mobile: false, query: 'demo=1&hud=always&sidebar=filters' },
  { name: '390x844_mobile_sheet_filters', width: 390, height: 844, dpr: 2, mobile: true, query: 'demo=1&hud=always&sidebar=filters' },
  { name: '1440x900_desktop_sidebar_gallery', width: 1440, height: 900, dpr: 1, mobile: false, query: 'demo=1&hud=always&sidebar=gallery' },
  { name: '390x844_mobile_sheet_gallery', width: 390, height: 844, dpr: 2, mobile: true, query: 'demo=1&hud=always&sidebar=gallery' },
];

async function main() {
  console.log('Launching headless Chrome for exact CDP capture...');
  const port = 9224;
  const chrome = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempProfileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--autoplay-policy=no-user-gesture-required',
    'about:blank'
  ]);

  await new Promise(r => setTimeout(r, 1500));

  const tabs = await new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/json`, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve(JSON.parse(d)));
    }).on('error', reject);
  });

  const pageTab = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(pageTab.webSocketDebuggerUrl);

  let msgId = 1;
  const pending = new Map();

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(msg.error);
      else resolve(msg.result);
    }
  };

  await new Promise(r => ws.onopen = r);

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send('Page.enable');

  for (const t of targets) {
    console.log(`Setting viewport: ${t.name} (${t.width}x${t.height}, dpr=${t.dpr}, mobile=${t.mobile})...`);
    await send('Emulation.setDeviceMetricsOverride', {
      width: t.width,
      height: t.height,
      deviceScaleFactor: t.dpr,
      mobile: t.mobile,
      screenOrientation: t.width > t.height ? { angle: 90, type: 'landscapePrimary' } : { angle: 0, type: 'portraitPrimary' }
    });

    const url = `http://localhost:5174?${t.query}`;
    await send('Page.navigate', { url });

    // Allow time for WebGL shaders, camera sensor canvas, and layout to settle
    await new Promise(r => setTimeout(r, 1800));

    const filename = `${t.name}.png`;
    const localPath = path.join(localDir, filename);
    const artifactPath = path.join(artifactDir, filename);

    const screenshot = await send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(screenshot.data, 'base64');
    fs.writeFileSync(localPath, buffer);
    fs.writeFileSync(artifactPath, buffer);

    console.log(`  ✓ Captured ${filename} (${buffer.length} bytes)`);
  }

  ws.close();
  chrome.kill();
  console.log('All QA screenshots captured successfully via CDP.');
}

main().catch(err => {
  console.error('Capture failed:', err);
  process.exit(1);
});
