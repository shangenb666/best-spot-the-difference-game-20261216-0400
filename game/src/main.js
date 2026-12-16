// Second Tide — The Harbourmaster's Ledger.
// A spot-the-difference inspection game: seven hand-drawn harbour plates,
// nine named differences apiece (63 in all). The harbourmaster's office
// keeps a ledger of every find, an atlas of the seven anchorages, and an
// audit at the end of each inspection.
//
// Systems: lantern-oil hints (a compass bearing + a shrinking ring, never
// the answer outright), ink-blot mistakes, a streak multiplier, par times,
// S/A/B/C audit grades with stars, a brass magnifier lens (hold Shift or Z),
// mirrored cursor rings on both plates, WebAudio harbour sounds (M to mute),
// keyboard play (arrows + Enter), and progress saved between visits.
//
// Screenshot poses: ?shot=play|play2|atlas|audit poses a deterministic
// mid-inspection state (fixed finds, clock and score) for the cover shots.

import { SCENES, ALL_DIFFS, PLATE_W, PLATE_H, drawScene } from './scenes.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// Plate geometry on the 1280x720 stage.
const LEFT = { x: 28, y: 92 }, RIGHT = { x: 692, y: 92 };
const INK = '#f2e3c2', INK_DIM = '#b9c9cf', BRASS = '#d6b26a', TEAL = '#2e7d74';
const CORAL = '#e07a5f', PAPER = '#f6ecd4', DEEP = '#0e2a3a';

// ---- saved progress ---------------------------------------------------------
const SAVE_KEY = 'second-tide-ledger-v1';
let save = { stars: {}, best: {}, sound: true };
try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { /* fresh ledger */ }
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } }

// ---- game state -------------------------------------------------------------
const G = {
  screen: 'atlas',           // atlas | play | audit
  scene: 0,
  found: new Map(),          // diffId -> { at: seconds, hinted: bool }
  mistakes: [],              // { x, y, at } ink blots, plate coords
  hintsUsed: 0,
  oil: 3,                    // lantern oil: one flask per hint
  streak: 0, bestStreak: 0,
  score: 0,
  elapsed: 0, startedAt: 0, frozen: false,
  hint: null,                // { diffId, until } ring currently shown
  message: '', messageUntil: 0,
  cursor: { x: 280, y: 200, panel: 0, visible: false },
  lens: false,
  particles: [],
  audit: null,
  hoverNode: -1,
};
const scene = () => SCENES[G.scene];
const remaining = () => scene().diffs.length - G.found.size;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function say(text) {
  G.message = text;
  G.messageUntil = performance.now() + 4200;
  statusEl.textContent = text;
}

// ---- sound: small WebAudio harbour kit, no files ---------------------------
let audio = null;
function ensureAudio() {
  if (!audio && save.sound) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
  }
  if (audio && audio.state === 'suspended') audio.resume();
}
function tone(freq, at, dur, type = 'sine', gain = .12) {
  if (!audio || !save.sound) return;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator(), g = audio.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t); osc.stop(t + dur + .02);
}
const sfx = {
  find(streak) { // ship's bell, climbing with the streak
    const base = 660 * Math.pow(2, Math.min(streak, 8) / 12);
    tone(base, 0, .5, 'triangle', .16); tone(base * 2, 0, .3, 'sine', .05);
    tone(base * 1.5, .09, .45, 'triangle', .12);
  },
  blot() { tone(140, 0, .22, 'sawtooth', .07); tone(92, .02, .3, 'sine', .12); },
  hint() { tone(880, 0, .35, 'sine', .08); tone(1174, .12, .4, 'sine', .07); },
  page() { tone(420, 0, .08, 'triangle', .05); tone(560, .05, .1, 'triangle', .05); },
  grade() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .13, .6, 'triangle', .13)); },
};

// ---- inspection flow --------------------------------------------------------
function startScene(index) {
  G.scene = index;
  G.screen = 'play';
  G.found = new Map(); G.mistakes = []; G.hintsUsed = 0; G.oil = 3;
  G.streak = 0; G.bestStreak = 0; G.score = 0; G.elapsed = 0;
  G.startedAt = performance.now(); G.frozen = false;
  G.hint = null; G.particles = []; G.audit = null;
  G.cursor = { x: 280, y: 200, panel: 0, visible: false };
  say(`${scene().title} — ${scene().diffs.length} differences. Par ${fmtTime(scene().par)}.`);
  sfx.page();
}

function burst(x, y, col) {
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, v = 40 + (i % 5) * 22;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: .8, col: i % 3 ? col : BRASS });
  }
}

function markAt(px, py, panel) {
  if (G.screen !== 'play' || G.frozen) return;
  ensureAudio();
  const hit = scene().diffs.find((d) => !G.found.has(d.id) &&
    Math.hypot(d.x - px, d.y - py) <= Math.max(d.r, 26));
  if (hit) {
    const hinted = G.hint && G.hint.diffId === hit.id;
    G.found.set(hit.id, { at: G.elapsed, hinted: !!hinted });
    if (hinted) G.hint = null;
    G.streak++; G.bestStreak = Math.max(G.bestStreak, G.streak);
    const speed = Math.max(0, 60 - Math.floor(G.elapsed / 10));
    const points = Math.round((100 + speed) * (1 + .25 * (G.streak - 1)) * (hinted ? .6 : 1));
    G.score += points;
    burst((panel ? RIGHT.x : LEFT.x) + hit.x, LEFT.y + hit.y, TEAL);
    burst((panel ? LEFT.x : RIGHT.x) + hit.x, LEFT.y + hit.y, TEAL);
    sfx.find(G.streak);
    say(remaining() ? `Found: ${hit.name} (+${points}). ${remaining()} still at large.`
                    : `Found: ${hit.name}. The plate is clean.`);
    if (!remaining()) finishScene();
  } else {
    // A click on an already-found difference is not a blot.
    if (scene().diffs.some((d) => G.found.has(d.id) && Math.hypot(d.x - px, d.y - py) <= d.r)) return;
    G.mistakes.push({ x: px, y: py, at: G.elapsed });
    G.streak = 0;
    G.score = Math.max(0, G.score - 150);
    G.elapsed += 5; // the clerk re-inks the ledger: five seconds lost
    sfx.blot();
    say('Ink blot — nothing differs there. −150, and five seconds to re-ink.');
  }
}

function useHint() {
  if (G.screen !== 'play' || G.frozen) return;
  ensureAudio();
  if (G.oil <= 0) { say('The lantern is dry — no oil left for hints.'); return; }
  const left = scene().diffs.filter((d) => !G.found.has(d.id));
  if (!left.length) return;
  // The lantern swings toward the difference nearest the cursor: a bearing
  // and a wide ring that shrinks, never a pin in the answer.
  const d = left.reduce((a, b) =>
    Math.hypot(a.x - G.cursor.x, a.y - G.cursor.y) < Math.hypot(b.x - G.cursor.x, b.y - G.cursor.y) ? a : b);
  G.oil--; G.hintsUsed++;
  G.score = Math.max(0, G.score - 200);
  G.hint = { diffId: d.id, until: performance.now() + 6000, born: performance.now() };
  const ns = d.y < PLATE_H / 3 ? 'north' : d.y > 2 * PLATE_H / 3 ? 'south' : 'mid';
  const ew = d.x < PLATE_W / 3 ? 'west' : d.x > 2 * PLATE_W / 3 ? 'east' : 'centre';
  sfx.hint();
  say(`Lantern oil spent (−200). Something differs in the ${ns}-${ew} of the plate…`);
}

function gradeFor() {
  const par = scene().par;
  let pts = 100;
  pts -= G.mistakes.length * 9;
  pts -= G.hintsUsed * 7;
  if (G.elapsed > par) pts -= Math.min(30, Math.floor((G.elapsed - par) / 10));
  else pts += Math.min(6, Math.floor((par - G.elapsed) / 20));
  const grade = pts >= 92 ? 'S' : pts >= 78 ? 'A' : pts >= 58 ? 'B' : 'C';
  const stars = grade === 'S' ? 3 : grade === 'A' ? 2 : 1;
  return { pts: Math.max(0, pts), grade, stars };
}

function finishScene() {
  const { pts, grade, stars } = gradeFor();
  const timeBonus = Math.max(0, Math.round((scene().par - G.elapsed) * 2));
  G.score += timeBonus;
  G.audit = { pts, grade, stars, timeBonus };
  const id = scene().id;
  save.stars[id] = Math.max(save.stars[id] || 0, stars);
  save.best[id] = Math.max(save.best[id] || 0, G.score);
  persist();
  G.screen = 'audit';
  sfx.grade();
  say(`Inspection complete — grade ${grade}, ${stars} star${stars > 1 ? 's' : ''}.`);
}

// ---- drawing helpers ---------------------------------------------------------
function rr(x, y, w, h, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
function txt(s, x, y, font, fill, align = 'center') {
  ctx.fillStyle = fill; ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function ringAt(x, y, r, stroke, w = 3) {
  ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
}
function line(x1, y1, x2, y2, stroke, w = 2) {
  ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function backdrop() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#14344a'); g.addColorStop(.6, '#0e2a3a'); g.addColorStop(1, '#0a1f2d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // chart-room graticule + compass rose, faint
  ctx.strokeStyle = 'rgba(185,201,207,.07)'; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 80) line(x, 0, x, H, 'rgba(185,201,207,.07)', 1);
  for (let y = 0; y <= H; y += 80) line(0, y, W, y, 'rgba(185,201,207,.07)', 1);
  ctx.save(); ctx.translate(640, 292); ctx.globalAlpha = .16;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = BRASS;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(7, 0); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
  }
  ringAt(0, 0, 58, BRASS, 2); ctx.restore();
  ctx.globalAlpha = 1;
}

// Offscreen plates so the magnifier lens can sample real pixels.
const plateCanvas = [document.createElement('canvas'), document.createElement('canvas')];
plateCanvas.forEach((cv) => { cv.width = PLATE_W; cv.height = PLATE_H; });
function renderPlates() {
  const all = new Set(scene().diffs.map((d) => d.id));
  drawScene(plateCanvas[0].getContext('2d'), G.scene, new Set());
  drawScene(plateCanvas[1].getContext('2d'), G.scene, all);
}

function drawPlate(panel, now) {
  const ox = panel ? RIGHT.x : LEFT.x, oy = LEFT.y;
  // brass frame + plate label
  rr(ox - 7, oy - 7, PLATE_W + 14, PLATE_H + 14, 10, '#8a6a2a');
  rr(ox - 3, oy - 3, PLATE_W + 6, PLATE_H + 6, 8, '#5b4423');
  ctx.drawImage(plateCanvas[panel], ox, oy);
  rr(ox + 12, oy + 10, panel ? 150 : 118, 26, 13, 'rgba(10,31,45,.82)');
  txt(panel ? 'THE SECOND LOOK' : 'THE ORIGINAL', ox + (panel ? 87 : 71), oy + 24,
    'bold 13px Georgia, serif', panel ? '#ffd98a' : INK);
  // found markers: brass ring + tick, mirrored on both plates
  for (const d of scene().diffs) {
    if (!G.found.has(d.id)) continue;
    const x = ox + d.x, y = oy + d.y, pulse = 1 + .05 * Math.sin(now / 300 + d.x);
    ringAt(x, y, Math.max(d.r, 24) * pulse, 'rgba(255,217,138,.95)', 4);
    ringAt(x, y, Math.max(d.r, 24) * pulse + 5, 'rgba(46,125,116,.85)', 2.4);
    circle(x + Math.max(d.r, 24) * .72, y - Math.max(d.r, 24) * .72, 11, TEAL);
    line(x + Math.max(d.r, 24) * .72 - 5, y - Math.max(d.r, 24) * .72,
         x + Math.max(d.r, 24) * .72 - 1, y - Math.max(d.r, 24) * .72 + 5, '#fff', 3);
    line(x + Math.max(d.r, 24) * .72 - 1, y - Math.max(d.r, 24) * .72 + 5,
         x + Math.max(d.r, 24) * .72 + 6, y - Math.max(d.r, 24) * .72 - 5, '#fff', 3);
  }
  // ink blots where the clerk guessed wrong (this plate only fades them)
  for (const m of G.mistakes) {
    const x = ox + m.x, y = oy + m.y;
    ctx.globalAlpha = .8;
    circle(x, y, 9, '#7a2f3a'); circle(x + 8, y + 5, 5, '#7a2f3a'); circle(x - 9, y + 4, 4, '#7a2f3a');
    line(x - 6, y - 6, x + 6, y + 6, '#f2e3c2', 2.6); line(x + 6, y - 6, x - 6, y + 6, '#f2e3c2', 2.6);
    ctx.globalAlpha = 1;
  }
  // hint ring: wide, shrinking, never centred exactly at first
  if (G.hint && now < G.hint.until) {
    const d = scene().diffs.find((v) => v.id === G.hint.diffId);
    const t = 1 - (now - G.hint.born) / 6000;
    const r = 46 + 90 * t;
    ctx.setLineDash([10, 8]);
    ringAt(ox + d.x, oy + d.y, r, 'rgba(255,217,138,.9)', 3.4);
    ctx.setLineDash([]);
    txt('?', ox + d.x, oy + d.y - r - 14, 'bold 22px Georgia, serif', '#ffd98a');
  }
  // mirrored cursor ring
  if (G.cursor.visible && G.screen === 'play') {
    const x = ox + G.cursor.x, y = oy + G.cursor.y;
    const mine = (panel === G.cursor.panel);
    ringAt(x, y, mine ? 17 : 13, mine ? 'rgba(255,255,255,.95)' : 'rgba(214,178,106,.75)', mine ? 2.6 : 2);
    if (mine) {
      line(x - 24, y, x - 10, y, '#fff', 2.4); line(x + 10, y, x + 24, y, '#fff', 2.4);
      line(x, y - 24, x, y - 10, '#fff', 2.4); line(x, y + 10, x, y + 24, '#fff', 2.4);
      circle(x, y, 2.4, CORAL);
    }
  }
}

function drawLens() {
  if (!G.lens || !G.cursor.visible || G.screen !== 'play') return;
  const panel = G.cursor.panel, ox = panel ? RIGHT.x : LEFT.x, oy = LEFT.y;
  const cx = ox + G.cursor.x, cy = oy + G.cursor.y, R = 92, zoom = 2.1;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  ctx.drawImage(plateCanvas[panel],
    G.cursor.x - R / zoom, G.cursor.y - R / zoom, 2 * R / zoom, 2 * R / zoom,
    cx - R, cy - R, 2 * R, 2 * R);
  ctx.restore();
  ringAt(cx, cy, R, BRASS, 6); ringAt(cx, cy, R + 5, '#5b4423', 3);
  line(cx + R * .7, cy + R * .7, cx + R * .7 + 44, cy + R * .7 + 44, '#5b4423', 13);
  line(cx + R * .7, cy + R * .7, cx + R * .7 + 44, cy + R * .7 + 44, BRASS, 7);
  txt('×2.1', cx, cy + R - 16, 'bold 14px Georgia, serif', 'rgba(10,31,45,.75)');
}

const buttons = []; // { x, y, w, h, label, action, key } rebuilt each frame
function button(x, y, w, h, label, action, opts = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  rr(x, y, w, h, 9, opts.fill || (hover ? '#1d4a5e' : '#16394e'));
  ctx.strokeStyle = opts.edge || 'rgba(214,178,106,.65)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.stroke();
  txt(label, x + w / 2, y + h / 2 + 1, opts.font || 'bold 15px Georgia, serif', opts.col || INK);
  buttons.push({ x, y, w, h, action });
}

function drawPlay(now) {
  backdrop();
  renderPlates();
  // header
  txt('SECOND TIDE', 28, 34, 'bold 27px Georgia, serif', INK, 'left');
  txt(`${G.scene + 1} / ${SCENES.length} · ${scene().place}`, 28, 62, 'italic 15px Georgia, serif', INK_DIM, 'left');
  txt(scene().title, 640, 34, 'bold 25px Georgia, serif', PAPER);
  // the counter the whole game turns on
  const rem = remaining();
  rr(496, 50, 288, 34, 17, rem ? 'rgba(122,47,58,.85)' : 'rgba(46,125,116,.9)');
  txt(rem ? `${rem} OF ${scene().diffs.length} STILL AT LARGE` : 'PLATE CLEAN ✓',
    640, 68, 'bold 17px Georgia, serif', '#fff');
  // score / streak / clock / oil, right side
  txt(`SCORE ${G.score}`, 1252, 30, 'bold 20px Georgia, serif', '#ffd98a', 'right');
  const over = G.elapsed > scene().par;
  txt(`${fmtTime(G.elapsed)} / par ${fmtTime(scene().par)}${over ? ' · overtime' : ''}`,
    1252, 56, '15px Georgia, serif', over ? CORAL : INK_DIM, 'right');
  txt(G.streak >= 2 ? `STREAK ×${(1 + .25 * (G.streak - 1)).toFixed(2)}  (${G.streak} in a row)` : 'STREAK —',
    1252, 78, 'bold 14px Georgia, serif', G.streak >= 2 ? CORAL : 'rgba(185,201,207,.55)', 'right');
  // lantern oil flasks
  for (let i = 0; i < 3; i++) {
    const x = 300 + i * 34;
    rr(x, 18, 22, 30, 6, i < G.oil ? '#e8b13c' : 'rgba(185,201,207,.22)');
    rr(x + 6, 12, 10, 8, 3, '#8a6a2a');
    if (i < G.oil) circle(x + 11, 34, 5, '#fff3c4');
  }
  txt('lantern oil', 300, 62, 'italic 12px Georgia, serif', INK_DIM, 'left');
  drawPlate(0, now); drawPlate(1, now); drawLens();
  // centre divider medallion
  circle(640, 292, 34, '#16394e'); ringAt(640, 292, 34, BRASS, 3);
  txt(`${G.found.size}`, 640, 282, 'bold 26px Georgia, serif', PAPER);
  txt('found', 640, 306, 'italic 13px Georgia, serif', INK_DIM);
  for (let i = 0; i < scene().diffs.length; i++) {
    const y = 356 + i * 16;
    circle(640, y, 5.5, i < G.found.size ? TEAL : 'rgba(185,201,207,.3)');
    if (i < G.found.size) txt('✓', 640, y + 1, 'bold 9px Georgia, serif', '#fff');
  }
  // ledger strip: every find named, in the order it was caught
  rr(28, 512, 1224, 128, 12, 'rgba(246,236,212,.96)');
  txt('THE LEDGER', 48, 536, 'bold 16px Georgia, serif', '#4a3a26', 'left');
  txt(scene().blurb, 190, 536, 'italic 15px Georgia, serif', '#6a5638', 'left');
  const entries = [...G.found.entries()];
  if (!entries.length) txt('Nothing entered yet — click anything that differs, in either picture.',
    48, 576, 'italic 16px Georgia, serif', '#8a7a5a', 'left');
  entries.forEach(([id, info], i) => {
    const d = scene().diffs.find((v) => v.id === id);
    const col = i % 3, row = Math.floor(i / 3);
    const x = 48 + col * 404, y = 566 + row * 26;
    circle(x + 8, y, 8, TEAL); txt('✓', x + 8, y + 1, 'bold 11px Georgia, serif', '#fff');
    txt(`${d.name}  ·  ${fmtTime(info.at)}${info.hinted ? '  ·  by lantern' : ''}`,
      x + 24, y, '15px Georgia, serif', '#3a2e1e', 'left');
  });
  if (G.mistakes.length) txt(`ink blots: ${G.mistakes.length}`,
    1232, 536, 'italic 14px Georgia, serif', '#7a2f3a', 'right');
  // controls; the clerk's latest message takes the right-hand slot
  button(28, 652, 168, 44, `🔦 Hint (H) · ${G.oil} oil`, useHint,
    { fill: G.oil ? undefined : 'rgba(60,70,80,.6)' });
  button(208, 652, 168, 44, '🗺 Atlas (A)', () => { G.screen = 'atlas'; sfx.page(); });
  button(388, 652, 190, 44, save.sound ? '🔊 Sound on (M)' : '🔇 Sound off (M)', toggleSound);
  button(590, 652, 190, 44, '↺ Restart plate (R)', () => startScene(G.scene));
  if (now < G.messageUntil) {
    txt(G.message, 1252, 674, 'italic 15px Georgia, serif', '#ffd98a', 'right');
  } else {
    txt('click either picture · arrows + Enter · hold Shift for the brass lens',
      1252, 674, 'italic 14px Georgia, serif', INK_DIM, 'right');
  }
  drawParticles();
}

function drawParticles() {
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    circle(p.x, p.y, 3.4, p.col);
  }
  ctx.globalAlpha = 1;
}

function toggleSound() {
  save.sound = !save.sound; persist();
  if (save.sound) { ensureAudio(); sfx.page(); }
  say(save.sound ? 'Harbour sounds on.' : 'Harbour sounds off.');
}

// ---- atlas: the seven anchorages ---------------------------------------------
const NODE_POS = [ // thumbnail top-lefts, a loose coastline sweep
  [36, 172], [330, 140], [624, 172], [918, 140],
  [180, 432], [488, 452], [796, 432],
];
const THUMB_W = 252, THUMB_H = 180;
const thumbCanvas = document.createElement('canvas');
thumbCanvas.width = PLATE_W; thumbCanvas.height = PLATE_H;

function starsRow(x, y, n, size = 15) {
  for (let i = 0; i < 3; i++) {
    txt(i < n ? '★' : '☆', x + i * (size + 4), y, `${size}px Georgia, serif`,
      i < n ? '#e8b13c' : 'rgba(185,201,207,.4)', 'left');
  }
}

function drawAtlas(now) {
  backdrop();
  txt('SECOND TIDE', 640, 56, 'bold 52px Georgia, serif', PAPER);
  txt('The Harbourmaster’s Ledger — seven plates, nine differences apiece, '
    + `${ALL_DIFFS} in all`, 640, 96, 'italic 18px Georgia, serif', INK_DIM);
  const totalStars = SCENES.reduce((n, s) => n + (save.stars[s.id] || 0), 0);
  const totalBest = SCENES.reduce((n, s) => n + (save.best[s.id] || 0), 0);
  txt(`ledger: ${totalStars} / ${SCENES.length * 3} stars · best scores ${totalBest}`,
    640, 124, 'bold 16px Georgia, serif', '#ffd98a');
  // dotted sailing route between anchorages
  ctx.strokeStyle = 'rgba(214,178,106,.5)'; ctx.lineWidth = 2.4; ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round'; ctx.beginPath();
  NODE_POS.forEach(([x, y], i) => {
    const cx = x + THUMB_W / 2, cy = y + THUMB_H / 2;
    i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy);
  });
  ctx.stroke(); ctx.setLineDash([]);
  SCENES.forEach((s, i) => {
    const [x, y] = NODE_POS[i];
    const hover = G.hoverNode === i;
    const lift = hover ? -5 : 0;
    // real thumbnail: the plate itself, second-look version
    drawScene(thumbCanvas.getContext('2d'), i, new Set(s.diffs.map((d) => d.id)));
    rr(x - 5, y - 5 + lift, THUMB_W + 10, THUMB_H + 52, 12, hover ? '#8a6a2a' : '#5b4423');
    rr(x - 2, y - 2 + lift, THUMB_W + 4, THUMB_H + 46, 10, '#f6ecd4');
    ctx.drawImage(thumbCanvas, x, y + lift, THUMB_W, THUMB_H);
    circle(x + 22, y + 22 + lift, 16, 'rgba(10,31,45,.85)');
    txt(`${i + 1}`, x + 22, y + 23 + lift, 'bold 17px Georgia, serif', '#ffd98a');
    txt(s.title, x + 6, y + THUMB_H + 16 + lift, 'bold 14.5px Georgia, serif', '#3a2e1e', 'left');
    txt(`${s.place} · par ${fmtTime(s.par)}`, x + 6, y + THUMB_H + 35 + lift,
      'italic 12.5px Georgia, serif', '#6a5638', 'left');
    starsRow(x + THUMB_W - 62, y + THUMB_H + 26 + lift, save.stars[s.id] || 0, 16);
    buttons.push({ x: x - 5, y: y - 5, w: THUMB_W + 10, h: THUMB_H + 52,
      action: () => { ensureAudio(); startScene(i); }, node: i });
  });
  txt('Pick a plate to inspect it. Click a difference in either picture; '
    + 'the lantern (H) spends oil on a bearing, never the answer.',
    640, 704, 'italic 14.5px Georgia, serif', INK_DIM);
  button(1096, 24, 156, 40, save.sound ? '🔊 Sound (M)' : '🔇 Sound (M)', toggleSound);
}

// ---- audit: the end-of-inspection report --------------------------------------
function drawAudit(now) {
  backdrop();
  const a = G.audit || gradeFor();
  txt('INSPECTION AUDIT', 640, 52, 'bold 34px Georgia, serif', PAPER);
  txt(`${scene().title} · ${scene().place}`, 640, 86, 'italic 17px Georgia, serif', INK_DIM);
  // grade seal
  const sealCol = a.grade === 'S' ? '#e8b13c' : a.grade === 'A' ? TEAL : a.grade === 'B' ? '#7a9a8a' : '#8a97a0';
  circle(300, 240, 104, 'rgba(246,236,212,.97)');
  ringAt(300, 240, 104, sealCol, 7); ringAt(300, 240, 88, sealCol, 2);
  txt(a.grade, 300, 228, 'bold 104px Georgia, serif', sealCol);
  txt('GRADE', 300, 296, 'bold 16px Georgia, serif', '#6a5638');
  starsRow(258, 366, a.stars, 26);
  txt(a.grade === 'S' ? '“Not a hair out of place. The ledger is proud.”'
    : a.grade === 'A' ? '“A sharp second look, harbourmaster.”'
    : a.grade === 'B' ? '“Clean plate, clerk — mind the ink.”'
    : '“The tide took its time, but the plate is clean.”',
    300, 408, 'italic 16.5px Georgia, serif', INK);
  // figures
  const rows = [
    ['Time', `${fmtTime(G.elapsed)}  (par ${fmtTime(scene().par)})`],
    ['Time bonus', `+${a.timeBonus}`],
    ['Ink blots', `${G.mistakes.length}`],
    ['Lantern hints', `${G.hintsUsed} of 3 flasks`],
    ['Best streak', `${G.bestStreak} in a row`],
    ['Audit points', `${a.pts} / 100`],
    ['Score', `${G.score}`],
  ];
  rr(470, 128, 330, 300, 14, 'rgba(246,236,212,.96)');
  txt('THE FIGURES', 635, 156, 'bold 16px Georgia, serif', '#4a3a26');
  rows.forEach(([k, v], i) => {
    const y = 192 + i * 34;
    txt(k, 496, y, '15.5px Georgia, serif', '#6a5638', 'left');
    txt(v, 774, y, 'bold 16px Georgia, serif', '#3a2e1e', 'right');
    if (i < rows.length - 1) line(496, y + 17, 774, y + 17, 'rgba(138,106,60,.3)', 1);
  });
  // every difference, named and explained
  rr(830, 128, 422, 452, 14, 'rgba(22,57,78,.92)');
  ctx.strokeStyle = 'rgba(214,178,106,.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(830, 128, 422, 452, 14); ctx.stroke();
  txt('WHAT HAD CHANGED', 1041, 154, 'bold 16px Georgia, serif', '#ffd98a');
  scene().diffs.forEach((d, i) => {
    const info = G.found.get(d.id);
    const y = 188 + i * 43;
    circle(862, y, 10, TEAL); txt('✓', 862, y + 1, 'bold 12px Georgia, serif', '#fff');
    txt(d.name, 882, y - 8, 'bold 14.5px Georgia, serif', PAPER, 'left');
    txt(info ? `caught at ${fmtTime(info.at)}${info.hinted ? ' · by lantern' : ''}` : '',
      1236, y - 8, 'italic 12.5px Georgia, serif', INK_DIM, 'right');
    txt(d.note, 882, y + 10, 'italic 12px Georgia, serif', 'rgba(185,201,207,.85)', 'left');
  });
  const next = (G.scene + 1) % SCENES.length;
  button(150, 470, 300, 52, `Next plate: ${SCENES[next].title} →`,
    () => startScene(next), { font: 'bold 16px Georgia, serif' });
  button(150, 536, 300, 48, '🗺 Back to the atlas (A)', () => { G.screen = 'atlas'; sfx.page(); });
  button(470, 470, 330, 52, '↺ Inspect this plate again (R)', () => startScene(G.scene));
  const totalStars = SCENES.reduce((n, s) => n + (save.stars[s.id] || 0), 0);
  txt(totalStars >= SCENES.length * 3
    ? 'The whole ledger is three-star clean. The harbour is yours, harbourmaster.'
    : `Ledger so far: ${totalStars} / ${SCENES.length * 3} stars across ${SCENES.length} plates.`,
    635, 556, 'italic 15.5px Georgia, serif', INK_DIM);
  drawParticles();
}

// ---- input ---------------------------------------------------------------------
const mouse = { x: -99, y: -99 };
function toStage(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: (ev.clientX - rect.left) / rect.width * W,
           y: (ev.clientY - rect.top) / rect.height * H };
}
canvas.addEventListener('pointermove', (ev) => {
  const p = toStage(ev); mouse.x = p.x; mouse.y = p.y;
  G.hoverNode = -1;
  for (const b of buttons) {
    if (b.node !== undefined && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      G.hoverNode = b.node;
    }
  }
  if (G.screen === 'play') {
    for (const [panel, o] of [[0, LEFT], [1, RIGHT]]) {
      if (p.x >= o.x && p.x <= o.x + PLATE_W && p.y >= o.y && p.y <= o.y + PLATE_H) {
        G.cursor = { x: p.x - o.x, y: p.y - o.y, panel, visible: true };
      }
    }
  }
});
canvas.addEventListener('pointerdown', (ev) => {
  canvas.focus(); ensureAudio();
  const p = toStage(ev); mouse.x = p.x; mouse.y = p.y;
  for (const b of [...buttons].reverse()) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  if (G.screen === 'play') {
    for (const [panel, o] of [[0, LEFT], [1, RIGHT]]) {
      if (p.x >= o.x && p.x <= o.x + PLATE_W && p.y >= o.y && p.y <= o.y + PLATE_H) {
        G.cursor = { x: p.x - o.x, y: p.y - o.y, panel, visible: true };
        markAt(p.x - o.x, p.y - o.y, panel);
        return;
      }
    }
  }
});
window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'shift' || k === 'z') G.lens = true;
  if (k === 'm') { ensureAudio(); toggleSound(); }
  if (G.screen === 'play') {
    const step = ev.shiftKey ? 6 : 18;
    if (k.startsWith('arrow')) {
      ev.preventDefault(); G.cursor.visible = true;
      if (k === 'arrowleft') G.cursor.x -= step;
      if (k === 'arrowright') G.cursor.x += step;
      if (k === 'arrowup') G.cursor.y -= step;
      if (k === 'arrowdown') G.cursor.y += step;
      G.cursor.x = Math.max(0, Math.min(PLATE_W, G.cursor.x));
      G.cursor.y = Math.max(0, Math.min(PLATE_H, G.cursor.y));
    }
    if (k === 'enter' || k === ' ') { ev.preventDefault(); markAt(G.cursor.x, G.cursor.y, G.cursor.panel); }
    if (k === 'tab') { ev.preventDefault(); G.cursor.panel = 1 - G.cursor.panel; G.cursor.visible = true; }
    if (k === 'h') useHint();
    if (k === 'a' || k === 'escape') { G.screen = 'atlas'; sfx.page(); }
    if (k === 'r') startScene(G.scene);
  } else if (G.screen === 'atlas') {
    const n = parseInt(k, 10);
    if (n >= 1 && n <= SCENES.length) { ensureAudio(); startScene(n - 1); }
  } else if (G.screen === 'audit') {
    if (k === 'a' || k === 'escape') { G.screen = 'atlas'; sfx.page(); }
    if (k === 'r') startScene(G.scene);
    if (k === 'enter' || k === ' ') startScene((G.scene + 1) % SCENES.length);
  }
});
window.addEventListener('keyup', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'shift' || k === 'z') G.lens = false;
});

// ---- deterministic screenshot poses ---------------------------------------------
// ?shot=play  dawn market, 4 found / 5 at large, streak running, lens out
// ?shot=play2 night train, 3 found / 6 at large, lantern hint ring showing
// ?shot=atlas the seven anchorages with some stars already in the ledger
// ?shot=audit a grade-S audit of the regatta plate
function pose(shot) {
  G.frozen = true;
  if (shot === 'play' || shot === 'play2') {
    const idx = shot === 'play' ? 0 : 4;
    startScene(idx); G.frozen = true;
    const ids = shot === 'play' ? ['awning', 'gull', 'lantern', 'mullet'] : ['moon', 'sticker', 'ticket'];
    const times = shot === 'play' ? [18, 41, 63, 88] : [22, 57, 94];
    ids.forEach((id, i) => G.found.set(id, { at: times[i], hinted: false }));
    G.elapsed = shot === 'play' ? 97 : 121;
    G.streak = ids.length; G.bestStreak = ids.length;
    G.score = shot === 'play' ? 612 : 438;
    G.cursor = shot === 'play'
      ? { x: 387, y: 284, panel: 1, visible: true }   // hovering the price board
      : { x: 280, y: 260, panel: 0, visible: true };
    G.lens = shot === 'play';
    if (shot === 'play2') {
      G.oil = 2; G.hintsUsed = 1;
      G.hint = { diffId: 'lamp', born: performance.now() - 1800, until: performance.now() + 60000 };
      say('Lantern oil spent (−200). Something differs in the south-centre of the plate…');
    } else {
      say('Found: A red mullet (+188). 5 still at large.');
    }
    G.messageUntil = performance.now() + 60000;
  } else if (shot === 'atlas') {
    save.stars = { market: 3, keeper: 2, ferry: 3, tidepool: 1, train: 2 };
    save.best = { market: 1410, keeper: 1120, ferry: 1385, tidepool: 860, train: 1095 };
    G.screen = 'atlas'; G.hoverNode = 5;
  } else if (shot === 'audit') {
    startScene(6); G.frozen = true;
    scene().diffs.forEach((d, i) => G.found.set(d.id, { at: 16 + i * 14, hinted: i === 5 }));
    G.elapsed = 138; G.hintsUsed = 1; G.oil = 2;
    G.bestStreak = 6; G.streak = 6; G.score = 1246;
    save.stars = { market: 3, keeper: 2, ferry: 3, tidepool: 2, train: 3, clockmaker: 2 };
    finishScene(); G.frozen = true;
  }
}

// ---- main loop -------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (G.screen === 'play' && !G.frozen) G.elapsed += dt;
  if (G.hint && now > G.hint.until && !SHOT) G.hint = null;
  for (const p of G.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt * 1.15;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  buttons.length = 0;
  if (G.screen === 'play') drawPlay(now);
  else if (G.screen === 'atlas') drawAtlas(now);
  else drawAudit(now);
  requestAnimationFrame(frame);
}
if (SHOT) pose(SHOT);
canvas.focus();
requestAnimationFrame(frame);
