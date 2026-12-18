'use strict';
const { app, BrowserWindow, ipcMain, dialog, screen, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const { pathToFileURL } = require('url');
const { spawn, execFile } = require('child_process');
const Store = require('./lib/store');
const { scanFolders, scanGameFolder, cleanName, gameId } = require('./lib/scanner');
const { fetchArtwork } = require('./lib/artwork');

const SNAPSHOT = process.env.GLA_SNAPSHOT; // dev aid: render to a PNG and quit
const REPO_URL = 'https://github.com/venstqs/-Open-Source-Game-Library-for-HDD-Games';

let win = null;
let store = null;
let running = null;   // { id, start, seen, misses, timer }
let scanning = false;
let artBusy = false;

const artDir = () => path.join(app.getPath('userData'), 'art');
const settings = () => store.data.settings;
const games = () => store.data.games;
const findGame = id => games().find(g => g.id === id);

// ---------- state to renderer ----------

function fileUrl(p, v) {
  return p && fs.existsSync(p) ? `${pathToFileURL(p).href}?v=${v || 0}` : null;
}

function publicState() {
  const current = currentDisplay();
  return {
    games: games().map(g => ({
      ...g,
      coverUrl: fileUrl(g.cover, g.artVersion),
      heroUrl: fileUrl(g.hero, g.artVersion),
      logoUrl: fileUrl(g.logo, g.artVersion),
      shotUrls: (g.shots || []).map(p => fileUrl(p, g.artVersion)).filter(Boolean),
    })),
    settings: settings(),
    user: { name: os.userInfo().username },
    version: app.getVersion(),
    displays: screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: `Display ${i + 1}`,
      resolution: `${Math.round(d.size.width * d.scaleFactor)} × ${Math.round(d.size.height * d.scaleFactor)}`,
      primary: d.id === screen.getPrimaryDisplay().id,
      current: d.id === current.id,
    })),
    running: running ? { id: running.id, since: running.start } : null,
    scanning,
    artBusy,
  };
}

function push() {
  if (win && !win.isDestroyed()) win.webContents.send('state', publicState());
}

function toast(msg) {
  if (win && !win.isDestroyed()) win.webContents.send('toast', msg);
}

// ---------- window & displays ----------

function currentDisplay() {
  return screen.getAllDisplays().find(d => d.id === settings().displayId) || screen.getPrimaryDisplay();
}

function applyDisplay() {
  if (!win || SNAPSHOT) return;
  const d = currentDisplay();
  if (win.isFullScreen()) win.setFullScreen(false);
  if (win.isMaximized()) win.unmaximize();
  if (settings().fullscreen) {
    win.setBounds(d.bounds);
    setTimeout(() => { if (!win.isDestroyed()) win.setFullScreen(true); }, 80);
  } else {
    const wa = d.workArea;
    const w = Math.min(1600, wa.width - 80);
    const h = Math.min(900, wa.height - 80);
    win.setBounds({ x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + Math.round((wa.height - h) / 2), width: w, height: h });
  }
  push();
}

function createWindow() {
  const d = currentDisplay();
  win = new BrowserWindow({
    ...(SNAPSHOT ? { width: 1920, height: 1080 } : d.bounds),
    frame: false,
    show: false,
    backgroundColor: '#05070d',
    title: 'Game Library',
    icon: path.join(__dirname, 'src', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      autoplayPolicy: 'no-user-gesture-required',
      ...(SNAPSHOT ? { offscreen: true, backgroundThrottling: false } : {}),
    },
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'), SNAPSHOT ? { query: { snapshot: '1' } } : undefined);

  if (SNAPSHOT) {
    win.webContents.once('did-finish-load', async () => {
      // Offscreen pages never have real focus; emulate it so :focus styles render in captures.
      try {
        win.webContents.debugger.attach('1.3');
        await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
      } catch { /* captures just won't show focus rings */ }
      await sleep(Number(process.env.GLA_SNAPSHOT_WAIT || 4000));
      if (process.env.GLA_SNAPSHOT_JS) {
        await win.webContents.executeJavaScript(process.env.GLA_SNAPSHOT_JS);
        await sleep(1500);
      }
      const img = await win.webContents.capturePage();
      fs.writeFileSync(SNAPSHOT, img.toPNG());
      app.quit();
    });
    return;
  }

  win.once('ready-to-show', () => {
    win.show();
    applyDisplay();
  });
  // Track a manually dragged window so it reopens on that monitor.
  win.on('moved', () => {
    if (settings().fullscreen || win.isFullScreen()) return;
    const d = screen.getDisplayMatching(win.getBounds());
    if (d.id !== settings().displayId) { settings().displayId = d.id; store.save(); push(); }
  });
  win.on('enter-full-screen', push);
  win.on('leave-full-screen', push);
}

// ---------- library ----------

// Dark logos vanish on the dark UI; flag them so the renderer can draw them in white.
function isDarkLogo(file) {
  try {
    const img = nativeImage.createFromPath(file);
    if (img.isEmpty()) return false;
    const { width } = img.getSize();
    const small = width > 200 ? img.resize({ width: 200 }) : img;
    const px = small.toBitmap(); // BGRA
    let sum = 0;
    let weight = 0;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255;
      if (a < 0.2) continue;
      sum += (0.0722 * px[i] + 0.7152 * px[i + 1] + 0.2126 * px[i + 2]) / 255 * a;
      weight += a;
    }
    return weight > 0 && sum / weight < 0.32;
  } catch {
    return false;
  }
}

function newGame(f, extra = {}) {
  return {
    id: f.id, name: f.name, folder: f.folder, root: f.root || null, exe: f.exe, args: '',
    processNames: f.processNames || [], added: Date.now(),
    playtime: 0, lastPlayed: 0, playCount: 0, hidden: false, ...extra,
  };
}

async function scan(announce) {
  if (scanning) return;
  scanning = true;
  push();
  try {
    const { found, readableRoots } = await scanFolders(settings().folders);
    const existing = new Map(games().map(g => [g.id, g]));
    const next = [];
    for (const f of found) {
      const g = existing.get(f.id);
      if (g) {
        existing.delete(f.id);
        if (!g.exe || !fs.existsSync(g.exe)) g.exe = f.exe;
        g.root = f.root;
        g.processNames = [...new Set([...f.processNames, path.basename(g.exe).toLowerCase()])];
        next.push(g);
      } else {
        next.push(newGame(f));
      }
    }
    // Keep manual games, and games whose drive/folder is temporarily unreachable.
    const folders = settings().folders.map(f => f.toLowerCase());
    for (const g of existing.values()) {
      const root = (g.root || '').toLowerCase();
      if (g.manual || (folders.includes(root) && !readableRoots.includes(root))) next.push(g);
    }
    store.data.games = next;
    store.save();
    if (announce) toast(`Library updated: ${next.length} game${next.length === 1 ? '' : 's'}`);
  } finally {
    scanning = false;
    push();
  }
  if (settings().autoArt) queueArt(false);
}

async function fetchArtFor(g, force) {
  if (force) { g.steamAppId = null; }
  try {
    const r = await fetchArtwork(g, artDir());
    g.artTried = true;
    if (!r) return false;
    g.steamAppId = r.appId;
    if (r.cover) g.cover = r.cover;
    if (r.hero) g.hero = r.hero;
    if (r.shots.length) g.shots = r.shots;
    g.artSchema = 2;
    if (r.logo) g.logo = r.logo; else if (force) g.logo = null;
    g.logoDark = g.logo ? isDarkLogo(g.logo) : false;
    if (r.description) g.description = r.description;
    if (r.genres.length) g.genres = r.genres;
    if (r.developer) g.developer = r.developer;
    if (r.releaseDate) g.releaseDate = r.releaseDate;
    if (!g.nameLocked && r.name) g.name = r.name;
    g.artVersion = (g.artVersion || 0) + 1;
    store.save();
    return true;
  } catch (e) {
    console.warn(`Artwork failed for ${g.name}: ${e.message}`);
    return false; // network problem: leave artTried unset so it retries next launch
  }
}

async function queueArt(force, onlyIds) {
  if (artBusy) return;
  artBusy = true;
  push();
  try {
    const todo = games().filter(g => (onlyIds ? onlyIds.includes(g.id) : force || !g.artTried));
    let ok = 0;
    for (let i = 0; i < todo.length; i++) {
      if (todo.length > 1) toast(`Downloading artwork ${i + 1}/${todo.length}: ${todo[i].name}`);
      if (await fetchArtFor(todo[i], force)) ok++;
      push();
    }
    if (todo.length === 1) toast(ok ? `Artwork updated for ${todo[0].name}` : `No artwork found for "${todo[0].name}". Try renaming it.`);
    else if (todo.length) toast(`Artwork ready for ${ok} of ${todo.length} games`);
  } finally {
    artBusy = false;
    push();
  }
}

// ---------- launching & play tracking ----------

function splitArgs(s) {
  const out = [];
  String(s || '').replace(/"([^"]*)"|(\S+)/g, (_, q, w) => { out.push(q ?? w); });
  return out;
}

const psQuote = s => `'${String(s).replace(/'/g, "''")}'`;

function startElevated(exe, args, cwd) {
  const argList = args.length ? ` -ArgumentList ${args.map(psQuote).join(',')}` : '';
  const cmd = `Start-Process -FilePath ${psQuote(exe)} -WorkingDirectory ${psQuote(cwd)}${argList} -Verb RunAs`;
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true }, err =>
      err ? reject(new Error('The game needs administrator rights and the prompt was declined.')) : resolve());
  });
}

function startProcess(exe, args, cwd) {
  return new Promise((resolve, reject) => {
    let child;
    const fail = e => {
      if (e.code === 'EACCES' || e.errno === 740) startElevated(exe, args, cwd).then(resolve, reject);
      else reject(new Error(`Could not start the game: ${e.message}`));
    };
    try {
      child = spawn(exe, args, { cwd, detached: true, stdio: 'ignore' });
    } catch (e) {
      return fail(e);
    }
    child.once('spawn', () => { child.unref(); resolve(); });
    child.once('error', fail);
  });
}

function listProcesses() {
  return new Promise(resolve => {
    execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve(null);
      const names = new Set();
      for (const line of out.split(/\r?\n/)) {
        const m = line.match(/^"([^"]+)"/);
        if (m) names.add(m[1].toLowerCase());
      }
      resolve(names);
    });
  });
}

async function launch(id) {
  const g = findGame(id);
  if (!g) throw new Error('Game not found.');
  if (SNAPSHOT) throw new Error('Launching is disabled in screenshot test mode.');
  if (running) throw new Error(`${findGame(running.id)?.name || 'Another game'} is already running.`);
  if (!g.exe || !fs.existsSync(g.exe)) throw new Error('The game executable is missing. Set it under Options > Edit details.');

  await startProcess(g.exe, splitArgs(g.args), path.dirname(g.exe));
  running = { id: g.id, start: Date.now(), seen: false, misses: 0, timer: null };
  running.timer = setInterval(checkRunning, 4000);
  push();
  setTimeout(() => { if (running && win && !win.isDestroyed()) win.minimize(); }, 1200);
}

async function checkRunning() {
  if (!running) return;
  const g = findGame(running.id);
  const procs = await listProcesses();
  if (!procs || !running) return;
  const alive = (g?.processNames || []).some(n => procs.has(n));
  if (alive) {
    running.seen = true;
    running.misses = 0;
    return;
  }
  if (!running.seen) {
    // Launchers can take a while to hand off. If we never see the game, stop quietly.
    if (Date.now() - running.start > 120000) endSession({ restore: false });
    return;
  }
  if (++running.misses >= 2) endSession({ restore: true });
}

function endSession({ restore }) {
  if (!running) return;
  clearInterval(running.timer);
  const g = findGame(running.id);
  if (g) {
    const secs = Math.max(0, Math.round((Date.now() - running.start) / 1000) - running.misses * 4);
    g.playtime = (g.playtime || 0) + secs;
    g.lastPlayed = Date.now();
    g.playCount = (g.playCount || 0) + 1;
    store.save();
  }
  running = null;
  push();
  if (restore && win && !win.isDestroyed()) {
    win.restore();
    win.show();
    win.focus();
    if (settings().fullscreen && !win.isFullScreen()) applyDisplay();
  }
}

// ---------- IPC ----------

const sleep = ms => new Promise(r => setTimeout(r, ms));

function registerIpc() {
  ipcMain.handle('state', () => publicState());
  ipcMain.handle('launch', (_e, id) => launch(id));
  ipcMain.handle('endSession', () => endSession({ restore: false }));
  ipcMain.handle('scan', () => scan(true));

  ipcMain.handle('updateGame', (_e, id, patch) => {
    const g = findGame(id);
    if (!g) return;
    if (typeof patch.name === 'string' && patch.name.trim() && patch.name.trim() !== g.name) {
      g.name = patch.name.trim();
      g.nameLocked = true;
    }
    if (typeof patch.args === 'string') g.args = patch.args;
    if (typeof patch.hidden === 'boolean') g.hidden = patch.hidden;
    if (typeof patch.exe === 'string' && patch.exe && patch.exe !== g.exe) {
      g.exe = patch.exe;
      g.processNames = [...new Set([...(g.processNames || []), path.basename(patch.exe).toLowerCase()])];
    }
    store.save();
    push();
  });

  ipcMain.handle('pickExe', async (_e, defaultPath) => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose the game executable',
      defaultPath: defaultPath || undefined,
      filters: [{ name: 'Programs', extensions: ['exe', 'bat', 'cmd', 'lnk', 'url'] }],
      properties: ['openFile'],
    });
    return r.canceled ? null : r.filePaths[0];
  });

  ipcMain.handle('pickImage', async (_e, id, kind) => {
    const g = findGame(id);
    if (!g || !['cover', 'hero', 'logo'].includes(kind)) return;
    const r = await dialog.showOpenDialog(win, {
      title: `Choose ${kind === 'hero' ? 'a background' : `a ${kind}`} image`,
      filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }],
      properties: ['openFile'],
    });
    if (r.canceled) return;
    const src = r.filePaths[0];
    const dir = path.join(artDir(), g.id);
    await fsp.mkdir(dir, { recursive: true });
    const dest = path.join(dir, `custom-${kind}${path.extname(src).toLowerCase()}`);
    await fsp.copyFile(src, dest);
    g[kind] = dest;
    if (kind === 'logo') g.logoDark = isDarkLogo(dest);
    g.artVersion = (g.artVersion || 0) + 1;
    store.save();
    push();
  });

  ipcMain.handle('clearImage', (_e, id, kind) => {
    const g = findGame(id);
    if (g && kind === 'logo') { g.logo = null; store.save(); push(); }
  });

  ipcMain.handle('refetchArt', (_e, id) => queueArt(true, [id]));
  ipcMain.handle('refetchAll', () => queueArt(true));

  ipcMain.handle('openRepo', () => shell.openExternal(REPO_URL));

  ipcMain.handle('openFolder', (_e, id) => {
    const g = findGame(id);
    if (g) shell.openPath(g.folder);
  });

  ipcMain.handle('addFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a folder that contains your games', properties: ['openDirectory'] });
    if (r.canceled) return;
    const p = r.filePaths[0];
    if (!settings().folders.some(f => f.toLowerCase() === p.toLowerCase())) settings().folders.push(p);
    store.save();
    await scan(true);
  });

  ipcMain.handle('removeFolder', async (_e, p) => {
    settings().folders = settings().folders.filter(f => f !== p);
    store.save();
    await scan(true);
  });

  ipcMain.handle('addGame', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose the game executable',
      filters: [{ name: 'Programs', extensions: ['exe', 'bat', 'cmd', 'lnk', 'url'] }],
      properties: ['openFile'],
    });
    if (r.canceled) return;
    const exe = r.filePaths[0];
    const folder = path.dirname(exe);
    const id = gameId(exe);
    if (findGame(id)) return toast('That game is already in your library.');
    const scanned = await scanGameFolder(folder);
    games().push(newGame({
      id, folder, exe,
      name: cleanName(path.basename(folder)),
      processNames: [...new Set([...(scanned?.processNames || []), path.basename(exe).toLowerCase()])],
    }, { manual: true }));
    store.save();
    push();
    toast('Game added');
    if (settings().autoArt) queueArt(false, [id]);
  });

  ipcMain.handle('removeGame', (_e, id) => {
    store.data.games = games().filter(g => !(g.id === id && g.manual));
    store.save();
    push();
  });

  ipcMain.handle('setSettings', (_e, patch) => {
    const before = { ...settings() };
    for (const k of ['fullscreen', 'sounds', 'autoArt', 'showHidden', 'displayId', 'welcome', 'music', 'profileName']) {
      if (k in patch) settings()[k] = patch[k];
    }
    store.save();
    if (before.fullscreen !== settings().fullscreen || before.displayId !== settings().displayId) applyDisplay();
    else push();
    if (!before.autoArt && settings().autoArt) queueArt(false);
  });

  ipcMain.handle('toggleFullscreen', () => {
    settings().fullscreen = !settings().fullscreen;
    store.save();
    applyDisplay();
  });

  ipcMain.handle('cycleDisplay', (_e, dir) => {
    const all = screen.getAllDisplays();
    if (all.length < 2) return toast('Only one display is connected.');
    const i = all.findIndex(d => d.id === currentDisplay().id);
    const next = all[(i + (dir < 0 ? -1 : 1) + all.length) % all.length];
    settings().displayId = next.id;
    store.save();
    applyDisplay();
    toast(`Moved to Display ${all.indexOf(next) + 1}`);
  });

  ipcMain.handle('window', (_e, cmd) => {
    if (cmd === 'minimize') win.minimize();
    else if (cmd === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (cmd === 'quit') app.quit();
  });
}

// ---------- boot ----------

if (!SNAPSHOT && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(() => {
    store = new Store(app.getPath('userData'));
    if (SNAPSHOT) store.flush = () => {}; // test runs never write the real library
    store.load({
      folders: [],
      displayId: null,
      fullscreen: true,
      sounds: true,
      autoArt: true,
      showHidden: false,
      welcome: true,
      music: true,
      profileName: '',
    });
    for (const g of games()) {
      if (g.logo && g.logoDark === undefined) g.logoDark = isDarkLogo(g.logo);
      // Older entries predate screenshots: fetch them once (reuses the known Steam match).
      if (g.steamAppId && (g.artSchema || 1) < 2) g.artTried = false;
    }
    registerIpc();
    createWindow();
    scan(false);
    screen.on('display-removed', () => applyDisplay());
    screen.on('display-added', push);
  });

  app.on('before-quit', () => { if (store) store.flush(); });
  app.on('window-all-closed', () => app.quit());
}
