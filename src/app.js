'use strict';
const api = window.gla;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const svg = (body, attrs = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"') =>
  `<svg viewBox="0 0 24 24" ${attrs}>${body}</svg>`;
const ICON = {
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  power: svg('<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><line x1="20.5" y1="20.5" x2="16" y2="16"/>'),
  home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
  monitor: svg('<rect x="2.5" y="4" width="19" height="13" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>'),
  expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  note: svg('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  grid: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/>', 'fill="currentColor"'),
  dots: svg('<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>', 'fill="currentColor"'),
  play: svg('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>', 'fill="currentColor"'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'),
  min: svg('<line x1="5" y1="12" x2="19" y2="12"/>', 'stroke="currentColor" stroke-width="1.6"'),
  max: svg('<rect x="5" y="5" width="14" height="14" rx="1.5"/>', 'fill="none" stroke="currentColor" stroke-width="1.6"'),
  close: svg('<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>', 'stroke="currentColor" stroke-width="1.6"'),
};

const LIB_TILE = '__library';
const SNAPSHOT_MODE = new URLSearchParams(location.search).has('snapshot');
const S = { games: [], settings: {}, displays: [], running: null, scanning: false, artBusy: false, user: { name: '' } };
let view = 'home';
let prevView = 'home';
let selectedId = null;
let librarySort = 'recent';
let device = 'keyboard';
let boot = 'logo'; // 'logo' -> 'welcome' -> null
const modals = [];

// ---------- helpers ----------

function hue(str) {
  let h = 0;
  for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function initials(name) {
  return String(name || '?').split(/\s+/).filter(w => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
}

function placeholder(g) {
  const h = hue(g.name);
  return `<div class="placeholder" style="background:linear-gradient(140deg,hsl(${h} 45% 32%),hsl(${(h + 40) % 360} 50% 14%))">${esc(initials(g.name))}</div>`;
}

// Screenshot mode always shows a generic profile so real names never end up in published images.
const profileName = () => (SNAPSHOT_MODE ? 'Player' : S.settings.profileName || S.user.name || 'Player');

function fmtDur(sec) {
  if (!sec) return 'None';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  return m ? `${m}m` : '< 1m';
}

function fmtAgo(ts) {
  if (!ts) return 'Never';
  const day = 86400000;
  const start = new Date(); start.setHours(0, 0, 0, 0);
  if (ts >= start.getTime()) return 'Today';
  if (ts >= start.getTime() - day) return 'Yesterday';
  const days = Math.ceil((start.getTime() - ts) / day);
  if (days < 30) return `${days} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function errMsg(e) {
  return String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

const visibleGames = () => S.games.filter(g => S.settings.showHidden || !g.hidden);
const gameById = id => S.games.find(g => g.id === id);

function sortGames(arr, mode) {
  const a = [...arr];
  const byName = (x, y) => x.name.localeCompare(y.name);
  if (mode === 'name') a.sort(byName);
  else if (mode === 'playtime') a.sort((x, y) => (y.playtime || 0) - (x.playtime || 0) || byName(x, y));
  else a.sort((x, y) => (y.lastPlayed || 0) - (x.lastPlayed || 0) || byName(x, y));
  return a;
}

// Re-render without losing the focused element (matched by data-key).
function keepFocus(fn) {
  const key = document.activeElement?.dataset?.key;
  fn();
  if (key) {
    const el = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (el && el !== document.activeElement) el.focus({ preventScroll: true });
  }
}

// ---------- audio: UI sounds + ambient home music (all synthesized) ----------

let actx = null;
const audio = () => (actx ??= new AudioContext());

function tone(freq, dur, gain, slideTo, type = 'sine') {
  if (!S.settings.sounds) return;
  try {
    const ctx = audio();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* audio unavailable */ }
}
const sfx = {
  move: () => tone(1760, 0.045, 0.018),
  ok: () => { tone(880, 0.12, 0.035, 1320); },
  back: () => tone(660, 0.1, 0.03, 440),
  open: () => { tone(523, 0.18, 0.03, 784); setTimeout(() => tone(1046, 0.25, 0.02), 70); },
  // Rising swell while particles gather, a warm chord when the emblem lands, a shimmer on the burst.
  intro: () => {
    if (!S.settings.sounds) return;
    try {
      const ctx = audio();
      const t = ctx.currentTime + 0.05;
      const out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(ctx.destination);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.exponentialRampToValueAtTime(2400, t + 1.8);
      lp.connect(out);
      for (const [f, d] of [[110, -6], [110, 6], [165, 0], [220, 4]]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = d;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.018, t + 1.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        o.connect(g).connect(lp);
        o.start(t);
        o.stop(t + 2.7);
      }
      [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = ctx.createGain();
        const s = t + 1.75 + i * 0.035;
        g.gain.setValueAtTime(0, s);
        g.gain.linearRampToValueAtTime(0.03, s + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 3.2);
        o.connect(g).connect(out);
        o.start(s);
        o.stop(s + 3.3);
      });
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(3200, t + 2.95);
      o.frequency.exponentialRampToValueAtTime(900, t + 3.8);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + 2.95);
      g.gain.linearRampToValueAtTime(0.012, t + 3.0);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.9);
      o.connect(g).connect(out);
      o.start(t + 2.95);
      o.stop(t + 4);
    } catch { /* audio unavailable */ }
  },
  launch: () => { tone(392, 0.6, 0.04, 784); setTimeout(() => tone(587, 0.7, 0.03, 1174), 140); setTimeout(() => tone(1568, 0.9, 0.015), 300); },
};

const music = (() => {
  let master = null;
  let timer = null;
  let on = false;
  let step = 0;
  const CHORDS = [[48, 55, 62, 64, 71], [45, 52, 59, 60, 67], [41, 48, 55, 57, 64], [43, 50, 57, 59, 62]];
  const BELLS = [72, 74, 76, 79, 81, 83, 86];
  const hz = m => 440 * 2 ** ((m - 69) / 12);

  function setup() {
    const ctx = audio();
    master = ctx.createGain();
    master.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    const verb = ctx.createConvolver();
    const len = ctx.sampleRate * 5;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    verb.buffer = buf;
    const dry = ctx.createGain(); dry.gain.value = 0.45;
    const wet = ctx.createGain(); wet.gain.value = 0.9;
    master.connect(lp);
    lp.connect(dry).connect(ctx.destination);
    lp.connect(verb).connect(wet).connect(ctx.destination);
  }

  function pad(m, t, dur) {
    const ctx = audio();
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz(m);
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.014, t + 3);
      g.gain.setValueAtTime(0.014, t + dur - 3);
      g.gain.linearRampToValueAtTime(0, t + dur + 1.5);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 1.6);
    }
  }

  function bell(m, t) {
    const ctx = audio();
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.022, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 4.1);
  }

  function bar() {
    const t = audio().currentTime + 0.1;
    CHORDS[step++ % CHORDS.length].forEach(m => pad(m, t, 9));
    for (let i = 0; i < 3; i++) {
      if (Math.random() < 0.65) bell(BELLS[Math.floor(Math.random() * BELLS.length)], t + 0.8 + Math.random() * 7);
    }
  }

  return {
    start() {
      if (on) return;
      on = true;
      try {
        if (!master) setup();
        const ctx = audio();
        ctx.resume();
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
        bar();
        timer = setInterval(bar, 8000);
      } catch { on = false; }
    },
    stop() {
      if (!on) return;
      on = false;
      clearInterval(timer);
      try { master.gain.setTargetAtTime(0, audio().currentTime, 0.5); } catch { /* ignore */ }
    },
  };
})();

function syncMusic() {
  const want = S.settings.music && !S.running && !document.hidden && !launching;
  want ? music.start() : music.stop();
}

// ---------- ambient animated background ----------
// Two layers: a low-res canvas (upscaled, so it is naturally soft) for the
// gradient, light pools and ribbons, and a full-res canvas for depth particles.

function glowSprite(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const r = size / 2;
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}
const SPRITE_DOT = glowSprite(64, [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(225,238,255,.9)'], [0.35, 'rgba(140,185,255,.28)'], [1, 'rgba(120,170,255,0)']]);
const SPRITE_BOKEH = glowSprite(128, [[0, 'rgba(170,205,255,.2)'], [0.6, 'rgba(170,205,255,.2)'], [0.85, 'rgba(200,225,255,.17)'], [1, 'rgba(170,205,255,0)']]);

const ambient = (() => {
  const lo = $('#ambient-lo');
  const hi = $('#ambient');
  const lctx = lo.getContext('2d');
  const hctx = hi.getContext('2d');
  let W = 0; let H = 0; let LW = 0; let LH = 0;
  let parts = [];
  let raf = null;
  let last = 0;
  let boost = 0;
  let boostTarget = 0;

  function spawn(anywhere) {
    const z = Math.random();
    const near = z > 0.9;
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : H + H * 0.06,
      z, near,
      tw: Math.random() * 6.28,
      size: near ? H * (0.016 + Math.random() * 0.026) : H * (0.0035 + z * z * 0.012 + Math.random() * 0.002),
      speed: (0.004 + z * z * 0.035) * H / 1000,
      drift: (Math.random() - 0.5) * 0.012 * H / 1000,
      a: near ? 0.3 + Math.random() * 0.3 : 0.25 + z * 0.55 + Math.random() * 0.2,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = hi.width = Math.round(innerWidth * dpr);
    H = hi.height = Math.round(innerHeight * dpr);
    LW = lo.width = Math.max(64, Math.round(innerWidth / 5));
    LH = lo.height = Math.max(36, Math.round(innerHeight / 5));
    parts = Array.from({ length: 120 }, () => spawn(true));
  }

  function pool(x, y, r, col) {
    const g = lctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, LW, LH);
  }

  function drawLow(t) {
    lctx.globalCompositeOperation = 'source-over';
    const g = lctx.createLinearGradient(0, 0, LW * 0.7, LH);
    g.addColorStop(0, '#01050f');
    g.addColorStop(0.5, '#031a44');
    g.addColorStop(1, '#010612');
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, LW, LH);
    lctx.globalCompositeOperation = 'lighter';
    pool(LW * (0.66 + 0.05 * Math.sin(t / 9000)), LH * (0.52 + 0.05 * Math.cos(t / 7000)), LH * 0.95, `rgba(30,100,240,${0.26 + boost * 0.1})`);
    pool(LW * (0.2 + 0.04 * Math.cos(t / 11000)), LH * 0.98, LH * 0.75, `rgba(0,150,255,${0.08 + boost * 0.05})`);
    pool(LW * 0.5, LH * 0.05, LH * 0.5, 'rgba(60,90,255,0.08)');
    for (let k = 0; k < 3; k++) {
      lctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const y = LH * (0.6 + k * 0.075)
          + Math.sin(u * Math.PI * (1.25 + k * 0.4) + t / (8000 + k * 1700) + k * 1.9) * LH * 0.1
          + Math.sin(u * 5.5 + t / 4200 + k) * LH * 0.018;
        i ? lctx.lineTo(u * LW, y) : lctx.moveTo(u * LW, y);
      }
      // Wide soft band, then a thin bright core.
      lctx.strokeStyle = `rgba(70,150,255,${(0.07 - k * 0.018) * (1 + boost * 0.4)})`;
      lctx.lineWidth = LH * (0.055 - k * 0.012);
      lctx.stroke();
      lctx.strokeStyle = `rgba(190,225,255,${(0.13 - k * 0.035) * (1 + boost * 0.3)})`;
      lctx.lineWidth = Math.max(0.8, LH * 0.006);
      lctx.stroke();
    }
  }

  function drawHigh(dt, t) {
    hctx.clearRect(0, 0, W, H);
    hctx.globalCompositeOperation = 'lighter';
    const sway = Math.sin(t / 7000) * W * 0.006;
    for (const p of parts) {
      p.y -= p.speed * dt;
      p.x += p.drift * dt;
      p.tw += dt * 0.0013;
      if (p.y < -p.size * 3) Object.assign(p, spawn(false));
      const twinkle = p.near ? 1 : 0.55 + 0.45 * Math.sin(p.tw);
      hctx.globalAlpha = Math.min(1, p.a * twinkle * (1 + boost * 0.2));
      const s = p.size * (p.near ? 2 : 5);
      hctx.drawImage(p.near ? SPRITE_BOKEH : SPRITE_DOT, p.x + sway * (0.3 + p.z) - s / 2, p.y - s / 2, s, s);
    }
    hctx.globalAlpha = 1;
    hctx.globalCompositeOperation = 'source-over';
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 28) return;
    const dt = Math.min(100, last ? t - last : 33);
    last = t;
    boost += (boostTarget - boost) * 0.05;
    drawLow(t);
    drawHigh(dt, t);
  }

  window.addEventListener('resize', resize);
  resize();
  return {
    start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(raf); raf = null; },
    setBoost(v) { boostTarget = v; },
  };
})();

// ---------- intro: particles converge into the emblem, then burst ----------

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function playIntro(onDone) {
  const canvas = $('#intro');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const W = canvas.width = Math.round(innerWidth * dpr);
  const H = canvas.height = Math.round(innerHeight * dpr);

  // Emblem (the app icon: four rounded tiles) rendered once, then sampled for particle targets.
  const S = Math.round(H * 0.15);
  const em = document.createElement('canvas');
  em.width = em.height = S;
  const ectx = em.getContext('2d');
  const q = S * 0.44;
  const gap = S * 0.12;
  ectx.fillStyle = '#fff';
  for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    roundRectPath(ectx, cx * (q + gap), cy * (q + gap), q, q, S * 0.085);
    ectx.fill();
  }
  const data = ectx.getImageData(0, 0, S, S).data;
  const ox = W / 2 - S / 2;
  const oy = H / 2 - S * 0.72;
  const step = Math.max(2, Math.round(S / 30));
  const targets = [];
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      if (data[(y * S + x) * 4 + 3] > 128) targets.push([ox + x + (Math.random() - 0.5) * step, oy + y + (Math.random() - 0.5) * step]);
    }
  }
  const R = Math.hypot(W, H) * 0.6;
  const P = targets.map(([tx, ty]) => {
    const ang = Math.random() * Math.PI * 2;
    const rad = R * (0.7 + Math.random() * 0.6);
    return {
      sx: W / 2 + Math.cos(ang) * rad, sy: H / 2 + Math.sin(ang) * rad, tx, ty,
      delay: Math.random() * 0.45, spin: 1.2 + Math.random() * 1.6,
      size: H * (0.0028 + Math.random() * 0.0035), vx: 0, vy: 0,
    };
  });

  const ease = k => 1 - (1 - k) ** 3;
  const T0 = performance.now();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    ctx.clearRect(0, 0, W, H);
    onDone();
  };

  function frame(now) {
    if (finished) return;
    const t = (now - T0) / 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // Central bloom that grows while particles gather.
    const bloom = t < 1.8 ? Math.min(1, t / 1.8) : t < 3 ? 1 : Math.max(0, 1 - (t - 3) / 0.7);
    const bg = ctx.createRadialGradient(W / 2, H / 2 - S * 0.2, 0, W / 2, H / 2 - S * 0.2, H * 0.6);
    bg.addColorStop(0, `rgba(40,110,255,${0.32 * bloom})`);
    bg.addColorStop(1, 'rgba(40,110,255,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    for (const p of P) {
      let x;
      let y;
      let a;
      if (t < 3) {
        const k = Math.max(0, Math.min(1, (t - 0.2 - p.delay) / 1.45));
        const e = ease(k);
        const ang = (1 - e) * p.spin;
        const dx = p.sx - p.tx;
        const dy = p.sy - p.ty;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        x = p.tx + (dx * c - dy * s) * (1 - e);
        y = p.ty + (dx * s + dy * c) * (1 - e);
        a = k <= 0 ? 0 : 0.25 + 0.75 * e;
      } else {
        if (!p.vx) {
          const ang = Math.atan2(p.ty - H / 2, p.tx - W / 2) + (Math.random() - 0.5) * 0.9;
          const sp = H * (0.35 + Math.random() * 1.3);
          p.vx = Math.cos(ang) * sp;
          p.vy = Math.sin(ang) * sp;
        }
        const k = t - 3;
        x = p.tx + p.vx * k * (1 - k * 0.3);
        y = p.ty + p.vy * k * (1 - k * 0.3);
        a = Math.max(0, 1 - k / 0.85);
      }
      if (a <= 0) continue;
      const sz = p.size * 6;
      ctx.globalAlpha = a;
      ctx.drawImage(SPRITE_DOT, x - sz / 2, y - sz / 2, sz, sz);
    }

    // Solid emblem fades in once the particles have landed.
    const fill = t < 1.75 ? 0 : t < 2.35 ? (t - 1.75) / 0.6 : t < 3 ? 1 : Math.max(0, 1 - (t - 3) / 0.22);
    if (fill > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = fill;
      ctx.shadowColor = 'rgba(130,185,255,.95)';
      ctx.shadowBlur = H * 0.05;
      ctx.drawImage(em, ox, oy);
      ctx.shadowBlur = 0;
    }
    // Light bloom spreading from the emblem on the burst.
    if (t > 2.97 && t < 3.75) {
      const k = (t - 2.97) / 0.78;
      const cy = oy + S / 2;
      const flash = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, H * (0.25 + k * 1.1));
      flash.addColorStop(0, `rgba(220,235,255,${0.6 * (1 - k)})`);
      flash.addColorStop(0.35, `rgba(110,165,255,${0.28 * (1 - k)})`);
      flash.addColorStop(1, 'rgba(110,165,255,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (t < 3.9) requestAnimationFrame(frame);
    else finish();
  }
  requestAnimationFrame(frame);
  return finish; // call to skip
}

// ---------- background art ----------

let bgTimer = null;
let bgFront = 0;
function setBackground(g) {
  const url = g?.heroUrl || g?.coverUrl || null;
  const blur = !g?.heroUrl && !!g?.coverUrl;
  clearTimeout(bgTimer);
  bgTimer = setTimeout(() => {
    const layers = $$('.bg-layer');
    if (layers[bgFront].dataset.url === (url || '')) return;
    const swap = () => {
      const next = layers[1 - bgFront];
      next.style.backgroundImage = url ? `url("${url}")` : 'none';
      next.dataset.url = url || '';
      next.classList.toggle('blur', blur);
      next.classList.toggle('show', !!url);
      layers[bgFront].classList.remove('show');
      bgFront = 1 - bgFront;
    };
    if (!url) return swap();
    const img = new Image();
    img.onload = swap;
    img.onerror = swap;
    img.src = url;
  }, 120);
}

// ---------- home ----------

function homeItems() {
  return [...sortGames(visibleGames(), 'recent').map(g => g.id), LIB_TILE];
}

function setScrolled(on) {
  document.body.classList.toggle('home-scrolled', on);
}

function renderHome() {
  const track = $('#track');
  const ids = homeItems();
  if (!ids.includes(selectedId)) selectedId = ids[0];
  const hadFocus = track.contains(document.activeElement);

  track.innerHTML = ids.map((id, i) => {
    if (id === LIB_TILE) {
      return `<div class="tile-wrap" data-id="${id}" style="--i:${i}"><button class="tile tile-lib" data-nav data-key="tile:${id}" data-id="${id}" data-index="${i}"><span class="lib-icon">${ICON.grid}</span></button><div class="tile-label">Game Library</div></div>`;
    }
    const g = gameById(id);
    const art = g.coverUrl ? `<img src="${g.coverUrl}" alt="">` : placeholder(g);
    const badge = S.running?.id === id ? '<span class="badge">Playing</span>' : '';
    return `<div class="tile-wrap" data-id="${id}" style="--i:${i}"><button class="tile" data-nav data-key="tile:${id}" data-id="${id}" data-index="${i}">${art}${badge}</button><div class="tile-label">${esc(g.name)}</div></div>`;
  }).join('');

  selectTile(selectedId, { focus: hadFocus, quiet: true });
  renderHub();
}

function tileStep() {
  const gap = parseFloat(getComputedStyle($('#track')).columnGap) || 16;
  return $('#tile-probe').getBoundingClientRect().width + gap;
}

function selectTile(id, { focus = false, quiet = false } = {}) {
  const wraps = $$('#track .tile-wrap');
  let idx = wraps.findIndex(w => w.dataset.id === id);
  if (idx < 0) idx = 0;
  const changed = selectedId !== wraps[idx]?.dataset.id;
  selectedId = wraps[idx]?.dataset.id ?? null;
  wraps.forEach((w, i) => {
    w.classList.toggle('sel', i === idx);
    w.classList.toggle('before', i < idx);
  });
  $('#track').style.transform = `translateX(${-idx * tileStep()}px)`;
  if (focus) wraps[idx]?.querySelector('.tile').focus({ preventScroll: true });
  if (changed) renderHub();
  if (!quiet) sfx.move();
}

function renderHub() {
  const hub = $('#hub');
  keepFocus(() => {
    if (!S.games.length) {
      hub.innerHTML = `<div class="empty"><h1>${S.scanning ? 'Scanning your drives…' : 'No games yet'}</h1>
        <p>${S.scanning ? 'Looking for games in your library folders.' : 'Add the folder where your games are installed. Each folder inside it becomes a game.'}</p></div>
        <div id="actions"><button class="btn-play" data-nav data-key="empty:add" data-act="addFolder">Add game folder</button></div>`;
      $('#card-track').innerHTML = '';
      setBackground(null);
      return;
    }
    if (selectedId === LIB_TILE) {
      const total = S.games.reduce((t, g) => t + (g.playtime || 0), 0);
      hub.innerHTML = `<div class="hub-head"><h1 class="hub-title">Game Library</h1></div>
        <div id="actions"><button class="btn-play" data-nav data-key="hub:open" data-act="openLibrary">Open library</button></div>
        <div class="meta"><div><span>Installed</span><b>${visibleGames().length} games</b></div><div><span>Total play time</span><b>${fmtDur(total)}</b></div></div>`;
      $('#card-track').innerHTML = '';
      setBackground(null);
      return;
    }
    const g = gameById(selectedId);
    if (!g) return;
    const isRun = S.running?.id === g.id;
    const head = g.logoUrl
      ? `<img class="hub-logo ${g.logoDark ? 'dark' : ''}" src="${g.logoUrl}" alt="${esc(g.name)}">`
      : `<h1 class="hub-title">${esc(g.name)}</h1>`;
    const label = !g.exe ? 'Set up game' : isRun ? 'Playing' : 'Play';
    const sub = [
      g.playtime ? `${fmtDur(g.playtime)} played` : 'Not played yet',
      g.lastPlayed && `Last played ${fmtAgo(g.lastPlayed).toLowerCase()}`,
      g.genres?.[0],
    ].filter(Boolean);
    hub.innerHTML = `<div class="hub-head">${head}</div>
      <div id="actions">
        <button class="btn-play ${isRun ? 'is-running' : ''}" data-nav data-key="hub:play" data-act="play">${isRun ? '' : ICON.play}<span>${label}</span></button>
        <button class="btn-round" data-nav data-key="hub:more" data-act="options" title="Options">${ICON.dots}</button>
      </div>
      <div class="hub-sub">${sub.map(esc).join('<span class="dot"></span>')}</div>`;
    const logo = $('.hub-logo', hub);
    if (logo) logo.onerror = () => { logo.outerHTML = `<h1 class="hub-title">${esc(g.name)}</h1>`; };
    renderCards(g);
    setBackground(g);
  });
}

function renderCards(g) {
  const bgArt = g.coverUrl ? `<img class="card-bg" src="${g.coverUrl}" alt=""><span class="shade"></span>` : '<span class="glow"></span>';
  const year = (g.releaseDate || '').match(/\d{4}/)?.[0];
  const cards = [
    `<button class="acard" data-nav data-key="card:stats" data-card="stats">${bgArt}
      <span class="k">Your progress</span>
      ${g.playtime ? `<span class="big">${esc(fmtDur(g.playtime))}</span>` : '<span class="big soft">Ready to play</span>'}
      <span class="duo"><span><span>Sessions</span><b>${g.playCount || 0}</b></span><span><span>Last played</span><b>${esc(fmtAgo(g.lastPlayed))}</b></span></span></button>`,
  ];
  if (g.description) {
    cards.push(`<button class="acard" data-nav data-key="card:about" data-card="about"><span class="glow"></span>
      <span class="k">About</span><span class="ttl">${esc(g.name)}</span><p>${esc(g.description)}</p>
      <span class="foot">${esc([g.developer, year].filter(Boolean).join(' · '))}</span></button>`);
  }
  (g.shotUrls || []).forEach((u, i) => {
    cards.push(`<button class="acard shot" data-nav data-key="card:shot${i}" data-card="shot" data-i="${i}"><img src="${u}" alt="" loading="lazy"><span class="k">Screenshot ${i + 1} of ${g.shotUrls.length}</span></button>`);
  });
  cards.push(`<button class="acard" data-nav data-key="card:folder" data-card="folder"><span class="k">Installed at</span>
    <span class="folder-ic">${svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2.5h6.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>')}</span>
    <span class="path">${esc(g.folder)}</span></button>`);
  $('#card-track').innerHTML = cards.join('');
}

function focusTile() {
  if (view !== 'home') return showView('home');
  setScrolled(false);
  const t = $(`#track .tile[data-id="${CSS.escape(selectedId || '')}"]`) || $('#track .tile');
  if (t) t.focus({ preventScroll: true });
  else $('#actions [data-nav]')?.focus();
}

function moveSelection(delta) {
  const ids = homeItems();
  const i = ids.indexOf(selectedId);
  const n = Math.max(0, Math.min(ids.length - 1, i + delta));
  if (n !== i) selectTile(ids[n], { focus: true });
}

function activateSelected() {
  if (selectedId === LIB_TILE) { sfx.ok(); return showView('library'); }
  play(selectedId);
}

function goToGame(id) {
  selectedId = id;
  showView('home');
}

// ---------- launching ----------

let launching = false;
function playLaunchAnimation(g) {
  const el = $('#launch');
  $('.l-art', el).style.backgroundImage = g.heroUrl || g.coverUrl ? `url("${g.heroUrl || g.coverUrl}")` : 'none';
  $('.l-logo', el).innerHTML = g.logoUrl
    ? `<img src="${g.logoUrl}" class="${g.logoDark ? 'dark' : ''}" alt="">`
    : `<h1>${esc(g.name)}</h1>`;
  el.classList.remove('go');
  void el.offsetWidth;
  el.classList.add('go');
  launching = true;
  syncMusic();
  setTimeout(() => { el.classList.remove('go'); launching = false; syncMusic(); }, 4000);
}

async function play(id) {
  const g = gameById(id);
  if (!g) return;
  if (!g.exe) return openEdit(g);
  if (S.running?.id === id) return toast(`${g.name} is already running`);
  sfx.launch();
  playLaunchAnimation(g);
  try {
    await api.launch(id);
  } catch (e) {
    $('#launch').classList.remove('go');
    launching = false;
    syncMusic();
    toast(errMsg(e));
  }
}

// ---------- library ----------

function cardHtml(g, keyPrefix = 'card') {
  return `<button class="card ${g.hidden ? 'is-hidden' : ''}" data-nav data-key="${keyPrefix}:${g.id}" data-id="${g.id}">
    <div class="card-art">${g.coverUrl ? `<img src="${g.coverUrl}" alt="" loading="lazy">` : placeholder(g)}</div>
    <div class="card-name">${esc(g.name)}</div>
    <div class="card-sub">${g.playtime ? fmtDur(g.playtime) + ' played' : 'Not played yet'}</div>
  </button>`;
}

function renderLibrary() {
  const list = sortGames(visibleGames(), librarySort);
  const sorts = [['recent', 'Recently played'], ['name', 'A–Z'], ['playtime', 'Most played']];
  keepFocus(() => {
    $('#library').innerHTML = `
      <div class="lib-head">
        <h1>Game Library</h1><span class="count">${list.length} game${list.length === 1 ? '' : 's'}</span>
        <div class="chips">${sorts.map(([k, l]) => `<button class="chip ${librarySort === k ? 'on' : ''}" data-nav data-key="sort:${k}" data-sort="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="grid">${list.map(g => cardHtml(g)).join('')}</div>`;
  });
}

// ---------- settings ----------

function toggleRow(key, label, sub) {
  const on = !!S.settings[key];
  return `<button class="row" data-nav data-key="set:${key}" data-toggle="${key}"><span>${label}${sub ? `<br><span class="sub">${sub}</span>` : ''}</span><span class="switch ${on ? 'on' : ''}"></span></button>`;
}

function renderSettings() {
  const folders = S.settings.folders || [];
  keepFocus(() => {
    $('#settings').innerHTML = `
      <div class="set-wrap">
        <div class="set-head"><h1>Settings</h1></div>

        <section class="set-section">
          <h2>Library folders</h2>
          ${folders.length ? folders.map((f, i) => `
            <div class="row static"><span class="folder-path" title="${esc(f)}">${esc(f)}</span>
              <button class="mini" data-nav data-key="folder:${i}" data-act="removeFolder" data-path="${esc(f)}">Remove</button></div>`).join('')
            : '<div class="row static"><span class="sub">No folders yet</span></div>'}
          <button class="row" data-nav data-key="set:addFolder" data-act="addFolder"><span>Add game folder…<br><span class="sub">Every folder inside it is treated as one game</span></span></button>
          <button class="row" data-nav data-key="set:addGame" data-act="addGame"><span>Add a single game…<br><span class="sub">Pick an .exe that lives outside your library folders</span></span></button>
          <button class="row" data-nav data-key="set:scan" data-act="scan"><span>Rescan library</span><span class="sub">${S.scanning ? 'Scanning…' : `${S.games.length} games`}</span></button>
        </section>

        <section class="set-section">
          <h2>Profile</h2>
          <button class="row" data-nav data-key="set:name" data-act="rename"><span>Profile name<br><span class="sub">Shown on the welcome screen</span></span><span class="sub">${esc(profileName())}</span></button>
          ${toggleRow('welcome', 'Show welcome screen at startup')}
        </section>

        <section class="set-section">
          <h2>Sound</h2>
          ${toggleRow('music', 'Home screen music', 'Calm ambient music while you browse. Stops when a game starts.')}
          ${toggleRow('sounds', 'Navigation sounds')}
        </section>

        <section class="set-section">
          <h2>Artwork</h2>
          ${toggleRow('autoArt', 'Download artwork automatically', 'Covers, backgrounds, logos, screenshots and descriptions from the Steam store')}
          <button class="row" data-nav data-key="set:refetchAll" data-act="refetchAll"><span>Re-download artwork for all games</span><span class="sub">${S.artBusy ? 'Working…' : ''}</span></button>
        </section>

        <section class="set-section">
          <h2>Display</h2>
          ${S.displays.map(d => `
            <button class="row" data-nav data-key="display:${d.id}" data-display="${d.id}">
              <span>${d.label}${d.primary ? ' (main)' : ''}<br><span class="sub">${d.resolution}</span></span>
              <span class="check ${d.current ? 'on' : ''}">${ICON.check}</span></button>`).join('')}
          ${toggleRow('fullscreen', 'Fullscreen', 'Turn off to use a normal window you can drag between screens')}
        </section>

        <section class="set-section">
          <h2>Interface</h2>
          ${toggleRow('showHidden', 'Show hidden games')}
        </section>

        <section class="set-section">
          <h2>About</h2>
          <button class="row" data-nav data-key="set:repo" data-act="repo"><span>Source code on GitHub<br><span class="sub">Free and open source. Report issues or contribute.</span></span><span class="sub">v${esc(S.version || '')}</span></button>
        </section>

        <section class="set-section">
          <h2>Controls</h2>
          <div class="keys">
            <kbd>Arrows / D-pad / Left stick</kbd><span>Move</span>
            <kbd>Enter / Cross (A)</kbd><span>Play or select</span>
            <kbd>Esc / Circle (B)</kbd><span>Back</span>
            <kbd>O / Triangle (Y)</kbd><span>Game options</span>
            <kbd>S / Options (Start)</kbd><span>Settings</span>
            <kbd>Tab / Home button / Share</kbd><span>Quick menu</span>
            <kbd>Q / E or L1 / R1</kbd><span>Switch between Games and Library</span>
            <kbd>F or /</kbd><span>Search</span>
            <kbd>F11</kbd><span>Toggle fullscreen</span>
            <kbd>Ctrl + Shift + ← / →</kbd><span>Move to another display</span>
          </div>
        </section>
      </div>`;
  });
}

// ---------- views ----------

function showView(v) {
  if (v !== 'settings') prevView = v;
  view = v;
  setScrolled(false);
  document.body.dataset.view = v;
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === (v === 'settings' ? prevView : v)));
  if (v === 'home') {
    renderHome();
    focusTile();
    setBackground(selectedId === LIB_TILE ? null : gameById(selectedId));
  } else if (v === 'library') {
    renderLibrary();
    const el = $(`#library .card[data-id="${CSS.escape(selectedId || '')}"]`) || $('#library .card') || $('#library [data-nav]');
    focusAndReveal(el);
  } else if (v === 'settings') {
    renderSettings();
    $('#settings').scrollTop = 0;
    $('#settings [data-nav]')?.focus({ preventScroll: true });
  }
  renderHints();
}

function focusAndReveal(el) {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}

// ---------- spatial navigation ----------

function navigable(scopes) {
  return scopes.flatMap(s => $$('[data-nav]', s)).filter(el => !el.disabled && el.offsetParent !== null);
}

function spatial(dir, scopes) {
  const items = navigable(scopes);
  const cur = document.activeElement;
  if (!items.length) return false;
  if (!items.includes(cur)) { focusAndReveal(items[0]); return true; }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const q = el.getBoundingClientRect();
    const dx = q.left + q.width / 2 - cx;
    const dy = q.top + q.height / 2 - cy;
    let main;
    let cross;
    if (dir === 'left') { if (q.right > r.left + 2) continue; main = -dx; cross = dy; }
    else if (dir === 'right') { if (q.left < r.right - 2) continue; main = dx; cross = dy; }
    else if (dir === 'up') { if (q.bottom > r.top + 2) continue; main = -dy; cross = dx; }
    else { if (q.top < r.bottom - 2) continue; main = dy; cross = dx; }
    const score = main + Math.abs(cross) * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) { focusAndReveal(best); sfx.move(); return true; }
  return false;
}

// ---------- modals ----------

function openModal(html, onClick, { cls = '', sheetCls = '', onAct = null } = {}) {
  const el = document.createElement('div');
  el.className = `modal ${cls}`;
  el.innerHTML = `<div class="sheet ${sheetCls}">${html}</div>`;
  const entry = { el, returnTo: document.activeElement, onAct };
  el.addEventListener('mousedown', e => { if (e.target === el) closeModal(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) onClick?.(b, entry);
  });
  $('#modal-root').appendChild(el);
  modals.push(entry);
  $('[data-nav]', el)?.focus({ preventScroll: true });
  renderHints();
  return entry;
}

function closeModal({ silent = false } = {}) {
  const m = modals.pop();
  if (!m) return;
  m.el.remove();
  if (!silent) sfx.back();
  if (m.returnTo?.isConnected) m.returnTo.focus({ preventScroll: true });
  else if (view === 'home') focusTile();
  renderHints();
}

function openOptions(g) {
  const items = [
    ['play', S.running?.id === g.id ? 'Playing now' : 'Play'],
    ['edit', 'Edit details'],
    ['cover', 'Change cover image…'],
    ['hero', 'Change background image…'],
    ['logo', 'Change logo image…'],
    ['art', 'Re-download artwork'],
    ['folder', 'Open install folder'],
    [g.hidden ? 'unhide' : 'hide', g.hidden ? 'Show in library' : 'Hide from library'],
  ];
  if (g.logo) items.splice(5, 0, ['nologo', 'Use title text instead of logo']);
  if (g.manual) items.push(['remove', 'Remove from library']);
  openModal(`<h2>${esc(g.name)}</h2><p class="lead">${esc(g.exe || 'No executable set')}</p>
    ${items.map(([k, l]) => `<button class="row" data-nav data-key="opt:${k}" data-opt="${k}">${l}</button>`).join('')}`,
  async b => {
    const k = b.dataset.opt;
    if (!k) return;
    sfx.ok();
    closeModal({ silent: true });
    try {
      if (k === 'play') play(g.id);
      else if (k === 'edit') openEdit(g);
      else if (['cover', 'hero', 'logo'].includes(k)) await api.pickImage(g.id, k);
      else if (k === 'nologo') await api.clearImage(g.id, 'logo');
      else if (k === 'art') { toast(`Looking for artwork for ${g.name}…`); await api.refetchArt(g.id); }
      else if (k === 'folder') await api.openFolder(g.id);
      else if (k === 'hide' || k === 'unhide') { await api.updateGame(g.id, { hidden: k === 'hide' }); toast(k === 'hide' ? `${g.name} hidden. Turn on "Show hidden games" in Settings to see it.` : `${g.name} is visible again`); }
      else if (k === 'remove') await api.removeGame(g.id);
    } catch (e) { toast(errMsg(e)); }
  });
}

function openEdit(g) {
  const m = openModal(`<h2>Edit details</h2><p class="lead">Changes are saved to this computer only.</p>
    <label class="field"><span>Name</span><input data-nav data-key="ed:name" id="ed-name" value="${esc(g.name)}" spellcheck="false"></label>
    <label class="field"><span>Executable</span><div class="inline"><input data-nav data-key="ed:exe" id="ed-exe" value="${esc(g.exe || '')}" spellcheck="false"><button class="mini" data-nav data-key="ed:browse" data-ed="browse">Browse…</button></div></label>
    <label class="field"><span>Launch arguments</span><input data-nav data-key="ed:args" id="ed-args" value="${esc(g.args || '')}" placeholder="Optional, e.g. -windowed" spellcheck="false"></label>
    <div class="sheet-actions"><button class="pill" data-nav data-key="ed:cancel" data-ed="cancel">Cancel</button><button class="pill primary" data-nav data-key="ed:save" data-ed="save">Save</button></div>`,
  async b => {
    const k = b.dataset.ed;
    if (k === 'browse') {
      const p = await api.pickExe(g.exe || g.folder);
      if (p) $('#ed-exe', m.el).value = p;
    } else if (k === 'cancel') {
      closeModal();
    } else if (k === 'save') {
      const patch = { name: $('#ed-name', m.el).value, exe: $('#ed-exe', m.el).value.trim(), args: $('#ed-args', m.el).value };
      sfx.ok();
      closeModal({ silent: true });
      try { await api.updateGame(g.id, patch); toast('Saved'); } catch (e) { toast(errMsg(e)); }
    }
  });
}

function openRename() {
  const m = openModal(`<h2>Profile name</h2><p class="lead">Leave empty to use your Windows user name.</p>
    <label class="field"><span>Name</span><input data-nav data-key="pn:name" id="pn-name" value="${esc(S.settings.profileName || '')}" placeholder="${esc(S.user.name)}" spellcheck="false" maxlength="40"></label>
    <div class="sheet-actions"><button class="pill" data-nav data-key="pn:cancel" data-pn="cancel">Cancel</button><button class="pill primary" data-nav data-key="pn:save" data-pn="save">Save</button></div>`,
  b => {
    if (b.dataset.pn === 'cancel') closeModal();
    else if (b.dataset.pn === 'save') {
      const name = $('#pn-name', m.el).value.trim();
      closeModal({ silent: true });
      sfx.ok();
      api.setSettings({ profileName: name });
    }
  });
}

function openAbout(g) {
  const rows = [
    ['Developer', g.developer],
    ['Released', g.releaseDate],
    ['Genres', (g.genres || []).join(', ')],
    ['Executable', g.exe],
  ].filter(([, v]) => v);
  openModal(`<h2>${esc(g.name)}</h2><p class="lead">About this game</p>
    <p class="about-text">${esc(g.description || 'No description available.')}</p>
    <div class="about-list">${rows.map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('')}</div>
    <div class="sheet-actions"><button class="pill primary" data-nav data-key="ab:close" data-ab="close">Close</button></div>`,
  b => { if (b.dataset.ab) closeModal(); }, { sheetCls: 'wide' });
}

function openViewer(g, start) {
  const shots = g.shotUrls || [];
  let i = start;
  const m = openModal(`<button data-nav data-key="vw:img" class="v-img"><img alt=""></button><div class="v-cap"></div>`,
    () => closeModal(), {
      cls: 'viewer',
      onAct: a => {
        if (a === 'left' || a === 'right') {
          const n = Math.max(0, Math.min(shots.length - 1, i + (a === 'left' ? -1 : 1)));
          if (n !== i) { i = n; show(); sfx.move(); }
          return true;
        }
        if (a === 'ok') { closeModal(); return true; }
        return false;
      },
    });
  function show() {
    $('img', m.el).src = shots[i];
    $('.v-cap', m.el).textContent = `${g.name} · ${i + 1} / ${shots.length}`;
  }
  show();
}

function openSearch() {
  const m = openModal(`<div class="search-bar">${ICON.search}<input id="q" data-nav data-key="s:q" placeholder="Search your games" spellcheck="false" autocomplete="off"></div>
    <div class="s-results" id="s-res"></div>`,
  b => {
    if (b.dataset.id) { sfx.ok(); closeModal({ silent: true }); goToGame(b.dataset.id); }
  }, { cls: 'search' });
  const input = $('#q', m.el);
  const render = () => {
    const q = input.value.trim().toLowerCase();
    const list = sortGames(visibleGames(), 'name').filter(g => !q || g.name.toLowerCase().includes(q));
    $('#s-res', m.el).innerHTML = list.length
      ? list.map(g => cardHtml(g, 'sr')).join('')
      : `<p class="s-empty">No games match "${esc(q)}"</p>`;
  };
  input.addEventListener('input', render);
  render();
  input.focus();
}

function openProfile() {
  const total = S.games.reduce((t, g) => t + (g.playtime || 0), 0);
  const top = sortGames(S.games, 'playtime')[0];
  const name = profileName();
  openModal(`<div class="profile-head"><span class="avatar">${esc(initials(name))}</span><div><h2>${esc(name)}</h2><p class="lead" style="margin:4px 0 0">Game Library profile</p></div></div>
    <div class="stat-grid">
      <div><span>Play time</span><b>${fmtDur(total)}</b></div>
      <div><span>Games</span><b>${S.games.length}</b></div>
      <div><span>Most played</span><b>${top?.playtime ? esc(top.name) : '—'}</b></div>
    </div>
    <button class="row" data-nav data-key="pf:rename" data-pf="rename">Change profile name…</button>
    <button class="row" data-nav data-key="pf:min" data-pf="minimize">Minimize</button>
    <button class="row" data-nav data-key="pf:quit" data-pf="quit">Quit Game Library</button>`,
  b => {
    const k = b.dataset.pf;
    if (!k) return;
    closeModal({ silent: true });
    if (k === 'rename') openRename();
    else api.win(k);
  });
}

function openControlCenter() {
  if (modals.some(m => m.el.classList.contains('cc'))) return closeModal();
  const recent = sortGames(visibleGames(), 'recent').slice(0, 4);
  const now = new Date();
  const icons = [
    ['home', 'Home', ICON.home],
    ['library', 'Game Library', ICON.grid],
    ['search', 'Search', ICON.search],
    ['display', 'Switch display', ICON.monitor],
    ['fullscreen', S.settings.fullscreen ? 'Windowed' : 'Fullscreen', ICON.expand],
    ['music', S.settings.music ? 'Music off' : 'Music on', ICON.note],
    ['settings', 'Settings', ICON.gear],
    ['power', 'Power', ICON.power],
  ];
  sfx.open();
  openModal(`
    <div class="cc-top"><div class="cc-time">${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
      <div class="cc-date">${now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div></div>
    <div class="cc-games">${recent.map(g => `
      <button class="cc-game" data-nav data-key="cc:g:${g.id}" data-cc="game" data-id="${g.id}">
        <span class="cc-art">${g.coverUrl ? `<img src="${g.coverUrl}" alt="">` : placeholder(g)}</span>
        <span class="cc-name">${esc(g.name)}<small>${g.lastPlayed ? 'Played ' + fmtAgo(g.lastPlayed).toLowerCase() : 'Not played yet'}</small></span>
      </button>`).join('')}</div>
    <div class="cc-icons">${icons.map(([k, l, ic]) => `
      <button class="cc-icon" data-nav data-key="cc:${k}" data-cc="${k}"><span class="ring">${ic}</span><span class="lbl">${l}</span></button>`).join('')}</div>`,
  b => {
    const k = b.dataset.cc;
    if (!k) return;
    sfx.ok();
    closeModal({ silent: true });
    if (k === 'game') goToGame(b.dataset.id);
    else if (k === 'home') showView('home');
    else if (k === 'library') showView('library');
    else if (k === 'search') openSearch();
    else if (k === 'display') api.cycleDisplay(1);
    else if (k === 'fullscreen') api.toggleFullscreen();
    else if (k === 'music') api.setSettings({ music: !S.settings.music });
    else if (k === 'settings') showView('settings');
    else if (k === 'power') openProfile();
  }, { cls: 'cc' });
  const cc = $('.modal.cc');
  ($('.cc-game', cc) || $('.cc-icon', cc))?.focus({ preventScroll: true });
}

// ---------- boot / welcome ----------

let skipIntro = null;

function startBoot() {
  const name = profileName();
  const total = S.games.reduce((t, g) => t + (g.playtime || 0), 0);
  $('#w-avatar').textContent = initials(name);
  $('#w-name').textContent = name;
  $('#w-sub').textContent = `${S.games.length} games${total ? ` · ${fmtDur(total)} played` : ''}`;
  $('.boot-foot-mark').innerHTML = ICON.grid;
  renderHints();
  $('#boot').classList.add('intro');
  sfx.intro();
  skipIntro = playIntro(afterIntro);
}

function afterIntro() {
  skipIntro = null;
  if (boot !== 'logo') return;
  if (S.settings.welcome !== false) showWelcome();
  else enterHome();
}

function showWelcome() {
  boot = 'welcome';
  ambient.setBoost(0.5);
  ambient.start();
  syncMusic();
  $('#boot').classList.add('stage-welcome');
  $('.w-user').focus({ preventScroll: true });
  renderHints();
}

function enterHome() {
  if (boot === null) return;
  boot = null;
  ambient.setBoost(0);
  ambient.start();
  syncMusic();
  sfx.open();
  const b = $('#boot');
  b.classList.add('leaving');
  setTimeout(() => b.classList.add('gone'), 1000);
  document.body.classList.add('entering');
  document.body.classList.remove('booting');
  showView('home');
  setTimeout(() => document.body.classList.remove('entering'), 1600);
}

// ---------- click delegation ----------

async function runAction(act, el) {
  try {
    if (act === 'play') play(selectedId);
    else if (act === 'options') { const g = gameById(selectedId); if (g) { sfx.ok(); openOptions(g); } }
    else if (act === 'openLibrary') { sfx.ok(); showView('library'); }
    else if (act === 'addFolder') await api.addFolder();
    else if (act === 'addGame') await api.addGame();
    else if (act === 'removeFolder') await api.removeFolder(el.dataset.path);
    else if (act === 'scan') { toast('Scanning…'); await api.scan(); }
    else if (act === 'refetchAll') { toast('Re-downloading artwork…'); await api.refetchAll(); }
    else if (act === 'rename') openRename();
    else if (act === 'repo') await api.openRepo();
  } catch (e) {
    toast(errMsg(e));
  }
}

function openCard(b) {
  const g = gameById(selectedId);
  if (!g) return;
  if (!document.body.classList.contains('home-scrolled')) {
    setScrolled(true);
    b.focus({ preventScroll: true });
    sfx.move();
    return;
  }
  const k = b.dataset.card;
  sfx.ok();
  if (k === 'about') openAbout(g);
  else if (k === 'shot') openViewer(g, Number(b.dataset.i));
  else if (k === 'folder') api.openFolder(g.id);
  else if (k === 'stats') openProfile();
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.closest('.modal')) return;

  if (b.classList.contains('w-user')) return enterHome();
  if (b.dataset.win) return api.win(b.dataset.win);
  if (b.dataset.tab) { sfx.ok(); return showView(b.dataset.tab); }
  if (b.id === 'settingsBtn') { sfx.ok(); return showView('settings'); }
  if (b.id === 'searchBtn') { sfx.open(); return openSearch(); }
  if (b.id === 'avatarBtn') { sfx.ok(); return openProfile(); }
  if (b.id === 'p-stop') { api.endSession(); return; }
  if (b.dataset.card) return openCard(b);

  if (b.classList.contains('tile')) {
    if (b.dataset.id === selectedId) return activateSelected();
    return selectTile(b.dataset.id, { focus: true });
  }
  if (b.classList.contains('card')) {
    sfx.ok();
    return goToGame(b.dataset.id);
  }
  if (b.dataset.sort) {
    librarySort = b.dataset.sort;
    sfx.ok();
    return renderLibrary();
  }
  if (b.dataset.toggle) {
    sfx.ok();
    return api.setSettings({ [b.dataset.toggle]: !S.settings[b.dataset.toggle] });
  }
  if (b.dataset.display) {
    sfx.ok();
    return api.setSettings({ displayId: Number(b.dataset.display) });
  }
  if (b.dataset.act) runAction(b.dataset.act, b);
});

$('#track').addEventListener('wheel', e => {
  e.preventDefault();
  moveSelection(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1);
}, { passive: false });

$('#home').addEventListener('wheel', e => {
  if (e.target.closest('#track') || view !== 'home' || modals.length) return;
  if (e.deltaY > 0 && !document.body.classList.contains('home-scrolled') && $('#card-track .acard')) {
    setScrolled(true);
    $('#card-track .acard').focus({ preventScroll: true });
  } else if (e.deltaY < 0 && document.body.classList.contains('home-scrolled')) {
    setScrolled(false);
    $('#actions [data-nav]')?.focus();
  }
}, { passive: true });

// ---------- input dispatch ----------

function act(a) {
  if (boot) {
    if (boot === 'logo' && (a === 'ok' || a === 'back')) {
      skipIntro?.();
    } else if (boot === 'welcome' && a === 'ok') {
      enterHome();
    }
    return;
  }
  if (S.running && !modals.length) {
    if (a === 'ok') $('#p-stop').click();
    else $('#p-stop').focus();
    return;
  }
  const ae = document.activeElement;

  if (a === 'home') return openControlCenter();

  if (modals.length) {
    const top = modals[modals.length - 1];
    if (top.onAct?.(a)) return;
    if (a === 'back') return closeModal();
    if (a === 'ok') return ae?.tagName === 'INPUT' ? spatial('down', [top.el]) : ae?.click();
    if (['up', 'down', 'left', 'right'].includes(a)) return spatial(a, [top.el]);
    return;
  }

  if (a === 'menu') {
    sfx.ok();
    return showView(view === 'settings' ? prevView : 'settings');
  }
  if (a === 'lb' || a === 'rb') {
    sfx.move();
    return showView(view === 'home' ? 'library' : 'home');
  }

  if (view === 'home') return homeAct(a, ae);

  if (a === 'back') { sfx.back(); return showView(view === 'settings' ? prevView : 'home'); }
  if (a === 'ok') return ae?.click();
  if (a === 'options' && view === 'library' && ae?.classList.contains('card')) {
    sfx.ok();
    return openOptions(gameById(ae.dataset.id));
  }
  if (['up', 'down', 'left', 'right'].includes(a)) {
    const scope = view === 'library' ? $('#library') : $('#settings');
    if (!spatial(a, [scope, $('#topbar')]) && a === 'up') $('#topbar .tab.active')?.focus();
  }
}

function homeAct(a, ae) {
  const zone = ae?.closest('#track') ? 'row'
    : ae?.closest('#actions') ? 'actions'
      : ae?.closest('#card-track') ? 'cards'
        : ae?.closest('#topbar') ? 'top' : 'none';
  if (zone === 'none') {
    focusTile();
    if (!$('#track .tile')) $('#actions [data-nav]')?.focus();
    return;
  }
  switch (a) {
    case 'left':
    case 'right':
      if (zone === 'row') moveSelection(a === 'left' ? -1 : 1);
      else spatial(a, [zone === 'actions' ? $('#actions') : zone === 'cards' ? $('#card-track') : $('#topbar')]);
      break;
    case 'down':
      if (zone === 'row') { $('#actions [data-nav]')?.focus(); sfx.move(); }
      else if (zone === 'actions') {
        const first = $('#card-track .acard');
        if (first) { setScrolled(true); first.focus({ preventScroll: true }); $('#card-track').scrollLeft = 0; sfx.move(); }
      } else if (zone === 'top') { focusTile(); sfx.move(); }
      break;
    case 'up':
      if (zone === 'cards') { setScrolled(false); $('#actions [data-nav]')?.focus(); sfx.move(); }
      else if (zone === 'actions') { focusTile(); sfx.move(); }
      else if (zone === 'row') { $('#topbar .tab.active')?.focus(); sfx.move(); }
      break;
    case 'ok':
      ae?.click();
      break;
    case 'options': {
      const g = gameById(selectedId);
      if (g) { sfx.ok(); openOptions(g); }
      break;
    }
    case 'back':
      if (zone === 'cards') { setScrolled(false); $('#actions [data-nav]')?.focus(); sfx.back(); }
      else if (zone !== 'row') { focusTile(); sfx.back(); }
      break;
  }
}

// Keyboard
window.addEventListener('keydown', e => {
  setDevice('keyboard');
  const inInput = e.target.matches?.('input, textarea');
  if (e.key === 'F11') { e.preventDefault(); api.toggleFullscreen(); return; }
  if (e.ctrlKey && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    api.cycleDisplay(e.key === 'ArrowRight' ? 1 : -1);
    return;
  }
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', Escape: 'back', Tab: 'home', Home: 'home' };
  let a = map[e.key];
  if (inInput) {
    if (a === 'left' || a === 'right' || e.key === 'Home') return;
  } else if (!e.ctrlKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === ' ') a = 'ok';
    else if (k === 'backspace') a = 'back';
    else if (k === 'o') a = 'options';
    else if (k === 's') a = 'menu';
    else if (k === 'q' || k === 'pageup') a = 'lb';
    else if (k === 'e' || k === 'pagedown') a = 'rb';
    else if (k === '/' || k === 'f') { e.preventDefault(); if (!boot && !modals.length) openSearch(); return; }
  }
  if (a) { e.preventDefault(); act(a); }
});
window.addEventListener('keyup', e => {
  if (e.key === ' ' && !e.target.matches?.('input, textarea')) e.preventDefault();
});
window.addEventListener('mousemove', () => setDevice('mouse'), { passive: true });

// Gamepad (standard mapping: DualShock via DS4Windows, Xbox, etc.)
const pad = { held: {}, next: {} };
function gamepadLoop(t) {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (pads.length && document.hasFocus() && !SNAPSHOT_MODE) {
    const btn = i => pads.some(p => p.buttons[i]?.pressed);
    const ax = (i, sign) => pads.some(p => (p.axes[i] || 0) * sign > 0.55);
    const state = {
      up: btn(12) || ax(1, -1), down: btn(13) || ax(1, 1),
      left: btn(14) || ax(0, -1), right: btn(15) || ax(0, 1),
      ok: btn(0), back: btn(1), options: btn(3), menu: btn(9),
      lb: btn(4), rb: btn(5), home: btn(16) || btn(8),
    };
    for (const [k, down] of Object.entries(state)) {
      const repeats = ['up', 'down', 'left', 'right'].includes(k);
      if (down && !pad.held[k]) {
        pad.held[k] = true;
        pad.next[k] = t + 380;
        setDevice('gamepad');
        act(k);
      } else if (down && repeats && t >= pad.next[k]) {
        pad.next[k] = t + 120;
        act(k);
      } else if (!down) {
        pad.held[k] = false;
      }
    }
  }
  requestAnimationFrame(gamepadLoop);
}
window.addEventListener('gamepadconnected', () => { setDevice('gamepad'); toast('Controller connected'); });
requestAnimationFrame(gamepadLoop);

// ---------- hints, clock, toast ----------

function setDevice(d) {
  if (device === d) return;
  device = d;
  renderHints();
}

function renderHints() {
  document.body.classList.toggle('has-modal', modals.length > 0);
  const isPad = device === 'gamepad';
  const G = { ok: isPad ? '✕' : 'Enter', back: isPad ? '○' : 'Esc', options: isPad ? '△' : 'O', menu: isPad ? '≡' : 'S', home: isPad ? '⌂' : 'Tab' };
  if (boot === 'welcome') {
    $('#w-hint').innerHTML = `Press <span class="glyph ${isPad ? '' : 'key'}">${G.ok}</span> to continue`;
  }
  let hints;
  if (boot) hints = [];
  else if (modals.length) hints = [['ok', 'Select'], ['back', 'Back']];
  else if (view === 'home') hints = [['ok', selectedId === LIB_TILE ? 'Open' : 'Play'], ['options', 'Options'], ['home', 'Quick menu']];
  else if (view === 'library') hints = [['ok', 'Select'], ['options', 'Options'], ['back', 'Back']];
  else hints = [['ok', 'Select'], ['back', 'Close']];
  $('#hints').innerHTML = hints.map(([k, l]) => `<span class="hint"><span class="glyph ${isPad ? '' : 'key'}">${G[k]}</span>${l}</span>`).join('');
}

function tickClock() {
  const clock = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('#clock').textContent = clock;
  $('#boot-clock').textContent = clock;
  if (S.running) {
    const s = Math.floor((Date.now() - S.running.since) / 1000);
    const h = Math.floor(s / 3600);
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    $('#p-time').textContent = h ? `${h}:${m}:${sec}` : `${m}:${sec}`;
  }
}

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3800);
}

// ---------- state ----------

function applyState(s) {
  const wasRunning = S.running;
  Object.assign(S, s);
  document.body.classList.toggle('windowed', !S.settings.fullscreen);
  document.body.classList.toggle('is-running', !!S.running);
  $('#avatarBtn').textContent = initials(profileName());
  if (S.running) {
    $('#p-name').textContent = gameById(S.running.id)?.name || 'Game';
    tickClock();
  }
  syncMusic();
  renderHome();
  if (view === 'library') renderLibrary();
  if (view === 'settings') renderSettings();
  if (wasRunning && !S.running && !modals.length && !boot) {
    // Back from a game: the game moves to the front of the row.
    selectedId = wasRunning.id;
    showView('home');
  }
}

document.addEventListener('visibilitychange', () => {
  syncMusic();
  document.hidden ? ambient.stop() : ambient.start();
});

function init() {
  $('#settingsBtn').innerHTML = ICON.gear;
  $('#searchBtn').innerHTML = ICON.search;
  const [mn, mx, cl] = $$('.win-controls button');
  mn.innerHTML = ICON.min; mx.innerHTML = ICON.max; cl.innerHTML = ICON.close;

  api.onState(applyState);
  api.onToast(toast);
  api.getState().then(s => {
    applyState(s);
    showView('home');
    startBoot();
  });
  tickClock();
  setInterval(tickClock, 1000);
  window.addEventListener('resize', () => selectTile(selectedId, { quiet: true }));
}

window.__act = act; // used by the screenshot test harness
init();
