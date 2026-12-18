'use strict';
const fsp = require('fs/promises');
const path = require('path');
const { tokens } = require('./scanner');

// Artwork and details come from Steam's public store endpoints (no account or key needed).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) GameLibrary/1.0';
const ASSETS = id => `https://shared.steamstatic.com/store_item_assets/steam/apps/${id}/`;

const FILLER = new Set(['the', 'edition', 'definitive', 'remastered', 'deluxe', 'goty', 'game', 'of', 'year', 'complete', 'enhanced', 'legacy', 'marvels', 'tm', 'r']);
// Re-releases are a last resort when the original listing also exists.
const RERELEASE = /enhanced|definitive|remaster/i;
const EDITION_SUFFIX = /\s*(?:[–—:-]\s*)?(?:the\s+)?(?:definitive|enhanced|legacy|complete|ultimate|deluxe|gold|goty|game of the year)(?:\s+edition)?\s*$/i;
const JUNK = /soundtrack|\bdlc\b|\bpack\b|upgrade|\bkit\b|costume|\bdemo\b|season pass|bundle|artbook|expansion|bonus|pre-?order|\bost\b|wallpaper|playtest/i;

const ALIASES = [
  [/\bGTA\b/i, 'Grand Theft Auto'],
  [/\bRDR\b/i, 'Red Dead Redemption'],
  [/\bspider\s?man\b/i, 'Spider-Man'],
  [/\bGOW\b/i, 'God of War'],
  [/\bAC\b/, "Assassin's Creed"],
  [/\bRE(\d)\b/i, 'Resident Evil $1'],
];

async function getJSON(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function download(url, dest) {
  if (!url) return false;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
    if (!r.ok || !(r.headers.get('content-type') || '').startsWith('image/')) return false;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 2000) return false;
    await fsp.writeFile(dest, buf);
    return true;
  } catch {
    return false;
  }
}

function core(s) {
  return tokens(s).filter(t => !FILLER.has(t));
}

function matchScore(query, name) {
  if (JUNK.test(name) && !JUNK.test(query)) return 0;
  const a = new Set(core(query));
  const b = new Set(core(name));
  if (!a.size || !b.size) return 0;
  let inter = 0;
  a.forEach(t => { if (b.has(t)) inter++; });
  const jaccard = inter / (a.size + b.size - inter);
  const exact = [...a].join(' ') === [...b].join(' ') ? 0.5 : 0;
  const rerelease = RERELEASE.test(name) && !RERELEASE.test(query) ? 0.05 : 0;
  return jaccard + exact - rerelease;
}

function searchVariants(name) {
  const base = name.replace(/[-–:]/g, ' ').replace(/\s+/g, ' ').trim();
  let expanded = base;
  for (const [re, rep] of ALIASES) expanded = expanded.replace(re, rep);
  const words = expanded.split(' ');
  const variants = [expanded, base];
  if (words.length > 2) variants.push(words.slice(0, -1).join(' '));
  return [...new Set(variants)];
}

async function findApp(name) {
  let best = null;
  for (const term of searchVariants(name)) {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`;
    const res = await getJSON(url);
    for (const item of res.items || []) {
      const s = Math.max(matchScore(term, item.name), matchScore(name, item.name));
      if (!best || s > best.score) best = { id: item.id, name: item.name, score: s };
    }
    if (best && best.score >= 1) break;
  }
  return best && best.score >= 0.5 ? best : null;
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
}

function tidyName(s) {
  return String(s).replace(/[®™©]/g, '').replace(EDITION_SUFFIX, '').replace(/\s+/g, ' ').trim();
}

async function firstDownload(urls, dest) {
  for (const u of urls) if (await download(u, dest)) return dest;
  return null;
}

// Returns null when no confident match exists. Throws on network failure.
async function fetchArtwork(game, artRoot) {
  const app = game.steamAppId ? { id: game.steamAppId, name: null } : await findApp(game.name);
  if (!app) return null;

  let details = null;
  try {
    const d = await getJSON(`https://store.steampowered.com/api/appdetails?appids=${app.id}&l=english`);
    details = d?.[app.id]?.success ? d[app.id].data : null;
  } catch { /* details are optional */ }

  const dir = path.join(artRoot, game.id);
  await fsp.mkdir(dir, { recursive: true });
  const base = ASSETS(app.id);

  const shotUrls = (details?.screenshots || []).slice(0, 4).map(s => s.path_full);
  const shotsP = Promise.all(shotUrls.map((u, i) => firstDownload([u], path.join(dir, `shot-${i + 1}.jpg`))));

  const [cover, hero, logo] = await Promise.all([
    firstDownload([base + 'library_600x900_2x.jpg', base + 'library_600x900.jpg', details?.header_image], path.join(dir, 'cover.jpg')),
    firstDownload([base + 'library_hero.jpg', details?.background_raw, details?.screenshots?.[0]?.path_full], path.join(dir, 'hero.jpg')),
    firstDownload([base + 'logo.png'], path.join(dir, 'logo.png')),
  ]);

  return {
    appId: app.id,
    name: tidyName(details?.name || app.name || ''),
    cover, hero, logo,
    shots: (await shotsP).filter(Boolean),
    description: decodeEntities(details?.short_description),
    genres: (details?.genres || []).map(g => g.description),
    developer: (details?.developers || [])[0] || '',
    releaseDate: details?.release_date?.date || '',
  };
}

module.exports = { fetchArtwork, findApp, matchScore };
