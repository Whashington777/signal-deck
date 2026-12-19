const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');

const shotsDir = process.env.DECK_SHOTS;
const [w, h] = (process.env.DECK_SIZE || '1440x900').split('x').map(Number);

function create() {
  const win = new BrowserWindow({
    width: w,
    height: h,
    minWidth: 640,
    minHeight: 480,
    useContentSize: true,
    backgroundColor: '#000000',
    title: 'SIGNAL DECK · CORE 1.0',
    autoHideMenuBar: true,
    fullscreen: process.argv.includes('--fullscreen'),
    show: !shotsDir,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      offscreen: !!shotsDir,
    },
  });
  win.setMenuBarVisibility(false);
  if (shotsDir) win.webContents.setFrameRate(60);

  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const k = input.key.toLowerCase();
    if (input.key === 'F11' || (k === 'f' && !input.control && !input.alt && !input.meta)) {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    } else if (input.key === 'Escape' && win.isFullScreen()) {
      win.setFullScreen(false);
    } else if (k === 'q' && input.control) {
      app.quit();
    } else if (input.key === 'F12') {
      win.webContents.toggleDevTools();
    }
  });

  if (shotsDir || process.env.DECK_DEBUG) {
    win.webContents.on('console-message', (e) => {
      if (e.level === 'warning' || e.level === 'error') console.log(`[renderer:${e.level}] ${e.message} ${e.sourceId}:${e.lineNumber}`);
    });
    win.webContents.on('render-process-gone', (_e, d) => console.log('[renderer gone]', d.reason));
  }

  win.loadFile(path.join(__dirname, 'index.html'));
  if (shotsDir) win.webContents.once('did-finish-load', () => shoot(win));
}

async function shoot(win) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  fs.mkdirSync(shotsDir, { recursive: true });
  await wait(2500);
  const n = await win.webContents.executeJavaScript('window.deck.count');
  const only = process.env.DECK_ONLY ? process.env.DECK_ONLY.split(',').map(Number) : null;
  const ats = (process.env.DECK_AT || '3200').split(',').map(Number);
  const m = process.env.DECK_MOUSE ? process.env.DECK_MOUSE.split(',').map(Number) : null;
  const click = !!process.env.DECK_CLICK;
  for (let i = 0; i < n; i++) {
    if (only && !only.includes(i)) continue;
    await win.webContents.executeJavaScript(`window.deck.go(${i}); window.deck.pause(true);`);
    let prev = 0;
    for (const at of ats) {
      const lead = m && click ? 380 : 0;
      await wait(Math.max(0, at - prev - lead));
      if (m) await win.webContents.executeJavaScript(`window.deck.mouse(${m[0]}, ${m[1]}, ${click})`);
      await wait(lead);
      prev = at;
      const img = await win.webContents.capturePage();
      const tag = ats.length > 1 ? `_${at}` : '';
      fs.writeFileSync(path.join(shotsDir, `scene_${String(i).padStart(2, '0')}${tag}.png`), img.toPNG());
    }
    const fps = await win.webContents.executeJavaScript('window.deck.fps');
    console.log(`scene ${i} captured · ${fps.toFixed(0)} fps`);
  }
  app.quit();
}

app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
