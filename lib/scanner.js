'use strict';
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

// Folders inside a game that never hold the game's own executable.
const SKIP_DIR = /^(_?redist|_?redistributables?|_?commonredist|directx|dotnet|vcredist|support|language changer|modloader|_?installers?|benchmark|crashreport\w*|easyanticheat|battleye|__macosx)$/i;

// Executables that are tools, installers or helpers rather than the game.
const SKIP_EXE = /(unins|setup|install|redist|dxsetup|directx|dxweb|crash|crs-|oalinst|quicksfv|^gdf|report|helper|updater|update|prereq|dotnet|cefprocess|easyanticheat|eac_|battleye|be_service|language|config|settings|benchmark|uploader|handler|7z|unrar|activation|physx|vc_?\d|dxcpl|touchup|notification|subprocess|server|rockstar-games-launcher|social ?club|steam_api|steamclient|coordsmanager|message)/i;

const MAX_DEPTH = 3;

function gameId(folder) {
  return crypto.createHash('sha1').update(folder.toLowerCase()).digest('hex').slice(0, 12);
}

function tokens(s) {
  return String(s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]s\b/g, 's')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

// "Some.Game.2.v1.4.0.Incl.DLC" -> "Some Game 2"
function cleanName(folderName) {
  let n = folderName.replace(/-[A-Z0-9]{3,}$/, '');           // trailing "-TAG" in capitals
  n = n.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  n = n.replace(/\s+(v\s?\d|build\s?\d|incl\b|update\b|dlc\b|multi\d|gog\b).*$/i, '');
  n = n.replace(/[\s\-–]+$/, '').trim();
  return n || folderName;
}

async function walk(dir, depth, out) {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (depth < MAX_DEPTH && !SKIP_DIR.test(e.name)) await walk(full, depth + 1, out);
    } else if (e.isFile() && /\.exe$/i.test(e.name)) {
      try {
        const st = await fsp.stat(full);
        out.push({ path: full, name: e.name, size: st.size, depth });
      } catch { /* unreadable file */ }
    }
  }
}

function pickExe(folderName, exes) {
  const candidates = exes.filter(x => !SKIP_EXE.test(x.name));
  const pool = candidates.length ? candidates : exes;
  if (!pool.length) return null;

  const folderTokens = new Set(tokens(folderName));
  const score = x => {
    const base = x.name.replace(/\.exe$/i, '');
    let s = Math.log2(1 + x.size / 1e6) * 10;             // the game binary is usually the biggest
    if (tokens(base).some(t => t.length > 2 && folderTokens.has(t))) s += 25;
    if (/launcher/i.test(base)) s -= 30;
    s -= x.depth * 2;
    return s;
  };
  let best = [...pool].sort((a, b) => score(b) - score(a))[0];

  // Rockstar-style "PlayXXX.exe" next to the main binary is the intended entry point.
  const dir = path.dirname(best.path);
  const play = exes.find(x => path.dirname(x.path) === dir && /^play\w+\.exe$/i.test(x.name));
  if (play) best = play;
  return best.path;
}

async function scanGameFolder(folder) {
  const exes = [];
  await walk(folder, 0, exes);
  const exe = pickExe(path.basename(folder), exes);
  if (!exe) return null;
  const processNames = new Set(exes.filter(x => !SKIP_EXE.test(x.name)).map(x => x.name.toLowerCase()));
  processNames.add(path.basename(exe).toLowerCase());
  return {
    id: gameId(folder),
    folder,
    name: cleanName(path.basename(folder)),
    exe,
    processNames: [...processNames],
  };
}

// Every direct subfolder of a library root is treated as one game.
async function scanFolders(roots) {
  const found = [];
  const readableRoots = [];
  for (const root of roots) {
    let entries;
    try {
      entries = await fsp.readdir(root, { withFileTypes: true });
    } catch {
      continue;
    }
    readableRoots.push(root.toLowerCase());
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const game = await scanGameFolder(path.join(root, e.name));
      if (game) found.push({ ...game, root });
    }
  }
  return { found, readableRoots };
}

module.exports = { scanFolders, scanGameFolder, cleanName, gameId, tokens, SKIP_EXE };
