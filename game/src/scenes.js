// Second Tide — the seven harbour pictures.
//
// Every picture is hand-drawn canvas vector art in a fixed 560x400 "plate"
// coordinate space. A scene is drawn twice: once plain (the original) and
// once with a set of difference ids switched on (the second look). Each
// difference is a small, named, deliberate change inside the drawing code —
// a recoloured stripe, a missing hoop, a clock five minutes fast — never a
// random blob, so every find can be named in the ledger and the audit.
//
// drawScene(ctx, index, active) paints plate `index`; `active` is a Set of
// difference ids that differ from the original (empty for the original,
// all nine for the second look). The atlas reuses the same painter at
// thumbnail scale, so the map shows the real pictures.

export const PLATE_W = 560;
export const PLATE_H = 400;

// ---- tiny painter's kit ----------------------------------------------------
function R(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
function C(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function E(c, x, y, rx, ry, fill, rot = 0) {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill();
}
function L(c, x1, y1, x2, y2, stroke, w = 2) {
  c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function P(c, pts, fill) {
  c.fillStyle = fill; c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); c.fill();
}
function RR(c, x, y, w, h, r, fill) {
  c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
function T(c, text, x, y, font, fill, align = 'center') {
  c.fillStyle = fill; c.font = font; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(text, x, y);
}
function grad(c, x, y, w, h, stops) {
  const g = c.createLinearGradient(x, y, x, y + h);
  for (const [at, col] of stops) g.addColorStop(at, col);
  c.fillStyle = g; c.fillRect(x, y, w, h);
}
function ring(c, x, y, r, stroke, w = 3) {
  c.strokeStyle = stroke; c.lineWidth = w;
  c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
}
// Deterministic pseudo-random from a seed, for stars / planks / foam flecks.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function stars(c, seed, n, ymax, col = 'rgba(255,244,214,.85)') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * PLATE_W, y = r() * ymax, s = .8 + r() * 1.7;
    C(c, x, y, s, col);
    if (r() > .82) { L(c, x - 5, y, x + 5, y, col, 1); L(c, x, y - 5, x, y + 5, col, 1); }
  }
}
function gull(c, x, y, s, col = '#f4efe2') {
  c.strokeStyle = col; c.lineWidth = 2.4 * s; c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - 13 * s, y); c.quadraticCurveTo(x - 5 * s, y - 7 * s, x, y);
  c.quadraticCurveTo(x + 5 * s, y - 7 * s, x + 13 * s, y);
  c.stroke();
  C(c, x, y + 1, 2.2 * s, col);
}
function cloud(c, x, y, s, col) {
  E(c, x, y, 34 * s, 13 * s, col); E(c, x - 24 * s, y + 4 * s, 22 * s, 10 * s, col);
  E(c, x + 26 * s, y + 4 * s, 24 * s, 11 * s, col); E(c, x + 2 * s, y - 8 * s, 22 * s, 12 * s, col);
}
function waves(c, y0, y1, seed, col, n = 46) {
  const r = rng(seed);
  c.strokeStyle = col; c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * PLATE_W, y = y0 + r() * (y1 - y0), w = 12 + r() * 30;
    c.lineWidth = 1.4 + r() * 1.6;
    c.beginPath(); c.moveTo(x, y);
    c.quadraticCurveTo(x + w / 2, y - 3 - r() * 3, x + w, y); c.stroke();
  }
}
function boat(c, x, y, s, hull, sail, flagCol) {
  P(c, [[x - 44 * s, y], [x + 44 * s, y], [x + 32 * s, y + 17 * s], [x - 30 * s, y + 17 * s]], hull);
  R(c, x - 44 * s, y - 4 * s, 88 * s, 5 * s, '#5b3a24');
  L(c, x, y, x, y - 74 * s, '#4a3220', 3.4 * s);
  P(c, [[x + 3 * s, y - 70 * s], [x + 3 * s, y - 8 * s], [x + 36 * s, y - 8 * s]], sail);
  P(c, [[x - 3 * s, y - 64 * s], [x - 3 * s, y - 8 * s], [x - 28 * s, y - 8 * s]], sail);
  P(c, [[x, y - 74 * s], [x + 17 * s, y - 68 * s], [x, y - 62 * s]], flagCol);
}
function person(c, x, y, s, coat, skin = '#e8b48c', hat = null) {
  P(c, [[x - 11 * s, y], [x + 11 * s, y], [x + 7 * s, y - 34 * s], [x - 7 * s, y - 34 * s]], coat);
  C(c, x, y - 43 * s, 8.5 * s, skin);
  if (hat) { E(c, x, y - 49 * s, 13 * s, 3.4 * s, hat); RR(c, x - 7 * s, y - 59 * s, 14 * s, 11 * s, 3 * s, hat); }
  L(c, x - 8 * s, y - 30 * s, x - 15 * s, y - 12 * s, coat, 5 * s);
  L(c, x + 8 * s, y - 30 * s, x + 15 * s, y - 12 * s, coat, 5 * s);
}
function cat(c, x, y, s, fur, patch) {
  E(c, x, y, 17 * s, 10 * s, fur);                       // body
  C(c, x + 15 * s, y - 8 * s, 8.5 * s, fur);             // head
  P(c, [[x + 9 * s, y - 14 * s], [x + 11 * s, y - 22 * s], [x + 15 * s, y - 15 * s]], fur);
  P(c, [[x + 17 * s, y - 15 * s], [x + 21 * s, y - 22 * s], [x + 23 * s, y - 13 * s]], fur);
  if (patch) E(c, x - 4 * s, y - 3 * s, 7 * s, 5 * s, patch);
  c.strokeStyle = fur; c.lineWidth = 4.4 * s; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 16 * s, y - 2 * s);
  c.quadraticCurveTo(x - 27 * s, y - 14 * s, x - 21 * s, y - 24 * s); c.stroke();
  C(c, x + 18 * s, y - 9 * s, 1.4 * s, '#20303a');       // eye
  L(c, x + 22 * s, y - 5 * s, x + 29 * s, y - 6 * s, 'rgba(32,48,58,.6)', 1);
  L(c, x + 22 * s, y - 3 * s, x + 29 * s, y - 1 * s, 'rgba(32,48,58,.6)', 1);
}
function barrel(c, x, y, s, hoops = 3) {
  P(c, [[x - 15 * s, y - 40 * s], [x + 15 * s, y - 40 * s], [x + 18 * s, y], [x - 18 * s, y]], '#8a5a33');
  E(c, x, y - 40 * s, 15 * s, 4.4 * s, '#a9713f');
  for (let i = 0; i < hoops; i++) {
    const yy = y - 34 * s + i * 15 * s;
    L(c, x - 16.5 * s, yy, x + 16.5 * s, yy, '#3d3d44', 3 * s);
  }
  L(c, x - 6 * s, y - 40 * s, x - 7 * s, y, 'rgba(70,42,20,.55)', 1.6 * s);
  L(c, x + 6 * s, y - 40 * s, x + 7 * s, y, 'rgba(70,42,20,.55)', 1.6 * s);
}
function crate(c, x, y, w, h, fill = '#b07c44') {
  R(c, x, y, w, h, fill);
  c.strokeStyle = 'rgba(84,50,22,.8)'; c.lineWidth = 2; c.strokeRect(x, y, w, h);
  L(c, x, y + h / 3, x + w, y + h / 3, 'rgba(84,50,22,.6)', 1.6);
  L(c, x, y + 2 * h / 3, x + w, y + 2 * h / 3, 'rgba(84,50,22,.6)', 1.6);
}
function fish(c, x, y, s, col, flip = 1) {
  E(c, x, y, 15 * s, 6 * s, col);
  P(c, [[x - 13 * s * flip, y], [x - 23 * s * flip, y - 7 * s], [x - 23 * s * flip, y + 7 * s]], col);
  C(c, x + 9 * s * flip, y - 1.6 * s, 1.7 * s, '#16242e');
  c.strokeStyle = 'rgba(22,36,46,.45)'; c.lineWidth = 1.4;
  c.beginPath(); c.arc(x + 4 * s * flip, y, 5.4 * s, -1.1, 1.1); c.stroke();
}
function lampPost(c, x, y, s, lit) {
  L(c, x, y, x, y - 74 * s, '#26343e', 4.4 * s);
  L(c, x, y - 74 * s, x + 17 * s, y - 74 * s, '#26343e', 3.6 * s);
  if (lit) { const g = c.createRadialGradient(x + 19 * s, y - 64 * s, 2, x + 19 * s, y - 64 * s, 34 * s);
    g.addColorStop(0, 'rgba(255,205,110,.75)'); g.addColorStop(1, 'rgba(255,205,110,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x + 19 * s, y - 64 * s, 34 * s, 0, 7); c.fill(); }
  RR(c, x + 12 * s, y - 74 * s, 14 * s, 19 * s, 3 * s, lit ? '#ffd98a' : '#5d6d76');
  P(c, [[x + 10 * s, y - 74 * s], [x + 28 * s, y - 74 * s], [x + 19 * s, y - 83 * s]], '#26343e');
}
function clockFace(c, x, y, r, hourAngle, minAngle, rim = '#6b4423') {
  C(c, x, y, r, rim); C(c, x, y, r - 4, '#f6ecd4');
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    L(c, x + Math.sin(a) * (r - 9), y - Math.cos(a) * (r - 9),
         x + Math.sin(a) * (r - 6), y - Math.cos(a) * (r - 6), '#4a3a26', i % 3 ? 1.4 : 2.6);
  }
  L(c, x, y, x + Math.sin(hourAngle) * r * .5, y - Math.cos(hourAngle) * r * .5, '#33271a', 3.4);
  L(c, x, y, x + Math.sin(minAngle) * r * .74, y - Math.cos(minAngle) * r * .74, '#33271a', 2.2);
  C(c, x, y, 2.6, '#8a2f2b');
}
function bunting(c, x1, y1, x2, y2, sag, cols, n = 9) {
  c.strokeStyle = 'rgba(40,34,28,.75)'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(x1, y1);
  c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2); c.stroke();
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, mt = 1 - t;
    const x = mt * mt * x1 + 2 * mt * t * (x1 + x2) / 2 + t * t * x2;
    const y = mt * mt * y1 + 2 * mt * t * (Math.max(y1, y2) + sag) + t * t * y2;
    P(c, [[x - 8, y], [x + 8, y], [x, y + 17]], cols[i % cols.length]);
  }
}

// ---- Plate 1 · Dawn Fish Market -------------------------------------------
// Diffs: awning stripe · price board · third gull · quay lantern · cat patch
//        red mullet · barrel hoop · boat flag · market clock
function sceneMarket(c, has) {
  grad(c, 0, 0, 560, 250, [[0, '#2c4a6e'], [.55, '#c96f4a'], [1, '#f2b26b']]);
  C(c, 452, 168, 34, '#ffe3a3'); C(c, 452, 168, 46, 'rgba(255,214,140,.28)');
  cloud(c, 96, 52, 1, 'rgba(250,205,170,.75)'); cloud(c, 330, 38, .8, 'rgba(250,205,170,.6)');
  cloud(c, 500, 74, .7, 'rgba(244,190,155,.65)');
  gull(c, 120, 92, 1); gull(c, 196, 66, .8); gull(c, 300, 104, .9);
  if (!has('gull')) gull(c, 404, 58, .75);              // third gull gone
  // harbour water + moored boats behind the stalls
  grad(c, 0, 196, 560, 78, [[0, '#e08a52'], [.25, '#7a5a63'], [1, '#33566b']]);
  waves(c, 206, 262, 11, 'rgba(255,220,170,.5)', 34);
  boat(c, 74, 222, .82, '#7a3b2e', '#f0e2c4', '#2e7d74');
  boat(c, 492, 228, .95, '#31556e', '#f6ecd4', has('flag') ? '#c33d31' : '#e8b13c');
  boat(c, 392, 210, .55, '#5d4a68', '#e9dcc0', '#c96f4a');
  // quay
  grad(c, 0, 268, 560, 132, [[0, '#8a6a4e'], [1, '#5f4630']]);
  const r = rng(7);
  c.strokeStyle = 'rgba(52,36,22,.5)'; c.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) { const y = 278 + r() * 112; L(c, r() * 480, y, 60 + r() * 480, y, 'rgba(52,36,22,.45)', 1.6); }
  // main stall: posts, counter, striped awning
  R(c, 118, 150, 9, 168, '#5b3a24'); R(c, 330, 150, 9, 168, '#5b3a24');
  R(c, 104, 268, 250, 16, '#7a4e2c'); R(c, 112, 284, 234, 44, '#66401f');
  for (let i = 0; i < 6; i++) L(c, 128 + i * 38, 286, 128 + i * 38, 326, 'rgba(40,24,12,.6)', 2);
  const stripes = ['#2e7d74', '#f2e3c2', '#2e7d74', '#f2e3c2', '#2e7d74', '#f2e3c2', '#2e7d74'];
  for (let i = 0; i < 7; i++) {
    let col = stripes[i];
    if (i === 4 && has('awning')) col = '#c65b3f';      // one stripe repainted
    P(c, [[100 + i * 37, 158], [137 + i * 37, 158], [144 + i * 37, 112], [107 + i * 37, 112]], col);
  }
  for (let i = 0; i < 7; i++) E(c, 118 + i * 37, 159, 18, 7, i === 4 && has('awning') ? '#c65b3f' : stripes[i]);
  R(c, 150, 182, 156, 30, 'rgba(38,52,62,.88)');
  T(c, 'MORNING CATCH', 228, 198, 'bold 20px Georgia, serif', '#f6ecd4');
  // fish on ice, scales, buckets
  R(c, 118, 246, 214, 22, '#cfe3e8');
  const fr = rng(21);
  for (let i = 0; i < 14; i++) fish(c, 138 + fr() * 180, 252 + fr() * 10, .62, i % 3 ? '#8fb4c4' : '#6d93a8', i % 2 ? 1 : -1);
  if (has('mullet')) fish(c, 252, 256, .78, '#c33d31');  // a red mullet among the cod
  else fish(c, 252, 256, .78, '#8fb4c4');
  L(c, 306, 268, 306, 224, '#3d3d44', 3); L(c, 284, 230, 328, 230, '#3d3d44', 2.4);
  E(c, 284, 240, 13, 5, '#a8a29a'); E(c, 328, 240, 13, 5, '#a8a29a');
  fish(c, 284, 236, .5, '#8fb4c4');
  // price board
  R(c, 356, 238, 62, 78, '#2c3e4a'); c.strokeStyle = '#c9a45c'; c.lineWidth = 3; c.strokeRect(356, 238, 62, 78);
  T(c, 'COD', 387, 256, 'bold 17px Georgia, serif', '#f2e3c2');
  T(c, has('price') ? '9' : '6', 387, 284, 'bold 30px Georgia, serif', '#ffd98a');
  T(c, 'per stone', 387, 305, 'italic 11px Georgia, serif', '#b9c9cf');
  // second stall, crates, barrels, people
  R(c, 428, 196, 8, 122, '#5b3a24'); R(c, 532, 196, 8, 122, '#5b3a24');
  P(c, [[418, 200], [552, 200], [540, 168], [430, 168]], '#a84a3a');
  for (let i = 0; i < 4; i++) E(c, 434 + i * 34, 201, 17, 6, i % 2 ? '#f2e3c2' : '#a84a3a');
  crate(c, 436, 282, 46, 34); crate(c, 444, 250, 40, 32, '#9c6c3a');
  fish(c, 464, 246, .7, '#8fb4c4'); fish(c, 452, 258, .6, '#6d93a8', -1);
  crate(c, 30, 306, 52, 38); crate(c, 40, 272, 44, 34, '#9c6c3a');
  fish(c, 62, 266, .72, '#8fb4c4');
  barrel(c, 392, 356, 1, has('hoop') ? 2 : 3);          // a hoop slipped off
  barrel(c, 436, 362, .88, 3);
  person(c, 196, 352, 1.06, '#31556e', '#e8b48c', '#e8b13c');
  person(c, 268, 356, 1.0, '#7a3b2e', '#c98a5e', null);
  C(c, 268, 306, 9, '#3a2a1e');                          // hair bun
  person(c, 498, 350, .94, '#2e7d74', '#e8b48c', '#f2e3c2');
  cat(c, 128, 366, 1, '#e08a3c', has('cat') ? null : '#8a4a22'); // patch vanished
  lampPost(c, 16, 330, 1, !has('lantern'));              // lantern gone dark
  clockFace(c, 516, 118, 26, 5.6, has('clock') ? 2.6 : 1.05);    // five minutes fast
  L(c, 516, 92, 516, 66, '#26343e', 4);
  bunting(c, 127, 146, 436, 182, 12, ['#c65b3f', '#e8b13c', '#2e7d74', '#f2e3c2'], 8);
  R(c, 0, 388, 560, 12, 'rgba(30,20,12,.35)');
}

// ---- Plate 2 · The Lighthouse Keeper's Room -------------------------------
// Diffs: moon phase · book spine · mug steam · chart pin · rug diamond
//        lamp flame · telescope tilt · picture sail · hook key
function sceneKeeper(c, has) {
  grad(c, 0, 0, 560, 400, [[0, '#4a3b2e'], [1, '#33261b']]);
  const r = rng(31);                                     // wallpaper sprigs
  for (let i = 0; i < 90; i++) C(c, r() * 560, r() * 300, 1.6, 'rgba(214,178,106,.16)');
  R(c, 0, 316, 560, 84, '#5a3d24');
  for (let i = 0; i < 9; i++) L(c, i * 66, 316, i * 66 - 30, 400, 'rgba(34,20,10,.7)', 2.4);
  // round window onto the night sea
  C(c, 118, 128, 84, '#6b4423'); C(c, 118, 128, 74, '#12283e');
  c.save(); c.beginPath(); c.arc(118, 128, 74, 0, 7); c.clip();
  grad(c, 44, 54, 148, 148, [[0, '#0d2136'], [.62, '#1d4258'], [1, '#2c5a6e']]);
  stars(c, 5, 26, 150);
  if (has('moon')) { C(c, 156, 92, 15, '#f2e3c2'); C(c, 166, 86, 13, '#12283e'); } // crescent
  else C(c, 156, 92, 15, '#f2e3c2');                                              // full
  R(c, 44, 158, 148, 44, '#1d4258'); waves(c, 164, 196, 9, 'rgba(190,220,235,.55)', 16);
  boat(c, 96, 168, .5, '#0e1c28', '#d9c9a3', '#c33d31');
  L(c, 44, 128, 192, 128, '#6b4423', 5); L(c, 118, 54, 118, 202, '#6b4423', 5);
  c.restore(); ring(c, 118, 128, 84, '#54341a', 6);
  // chart of the coast with a pin
  R(c, 238, 56, 150, 104, '#e8d9b0'); c.strokeStyle = '#8a6a3c'; c.lineWidth = 3; c.strokeRect(238, 56, 150, 104);
  P(c, [[238, 130], [286, 96], [322, 118], [356, 84], [388, 104], [388, 160], [238, 160]], '#b9cfae');
  c.strokeStyle = '#7a9a8a'; c.lineWidth = 2; c.setLineDash([5, 4]);
  c.beginPath(); c.moveTo(252, 146); c.quadraticCurveTo(310, 104, 372, 128); c.stroke(); c.setLineDash([]);
  T(c, 'THE SOUND', 313, 72, 'bold 13px Georgia, serif', '#5a4630');
  C(c, has('pin') ? 344 : 306, has('pin') ? 96 : 118, 6, '#c33d31');   // pin moved
  C(c, has('pin') ? 344 : 306, has('pin') ? 96 : 118, 2.4, '#f6ecd4');
  // shelf of books + bottles
  R(c, 416, 108, 128, 8, '#6b4423');
  const spines = ['#7a3b2e', '#31556e', '#2e7d74', '#a87c2a', '#5d4a68', '#8a4a22'];
  for (let i = 0; i < 6; i++) {
    const col = i === 2 && has('book') ? '#c33d31' : spines[i];   // spine repainted
    R(c, 422 + i * 17, 66 - (i % 3) * 4, 14, 42 + (i % 3) * 4, col);
    R(c, 422 + i * 17, 76 - (i % 3) * 4, 14, 3, '#e8d9b0');
  }
  RR(c, 528, 74, 13, 34, 4, '#2e6e5e'); R(c, 531, 64, 7, 12, '#2e6e5e');
  // desk, oil lamp, mug, logbook, telescope
  R(c, 196, 262, 300, 14, '#7a4e2c'); R(c, 208, 276, 14, 62, '#5b3a24'); R(c, 470, 276, 14, 62, '#5b3a24');
  R(c, 196, 276, 300, 10, '#66401f');
  const lx = 252;
  if (!has('flame')) { const g = c.createRadialGradient(lx, 216, 2, lx, 216, 66);
    g.addColorStop(0, 'rgba(255,205,110,.55)'); g.addColorStop(1, 'rgba(255,205,110,0)');
    c.fillStyle = g; c.beginPath(); c.arc(lx, 216, 66, 0, 7); c.fill(); }
  P(c, [[lx - 16, 262], [lx + 16, 262], [lx + 9, 240], [lx - 9, 240]], '#8a6a2a');
  RR(c, lx - 8, 202, 16, 40, 7, 'rgba(246,236,212,.35)');
  if (!has('flame')) E(c, lx, 224, 5, 11, '#ffb84d');    // flame snuffed
  else L(c, lx, 240, lx, 228, '#3a2a1e', 2.4);
  RR(c, 300, 238, 26, 24, 4, '#c65b3f');                 // mug
  c.strokeStyle = '#c65b3f'; c.lineWidth = 4;
  c.beginPath(); c.arc(330, 250, 8, -1.2, 1.2); c.stroke();
  if (!has('steam')) {                                   // steam gone cold
    c.strokeStyle = 'rgba(246,236,212,.75)'; c.lineWidth = 2.4;
    for (const dx of [-6, 4]) { c.beginPath(); c.moveTo(313 + dx, 232);
      c.quadraticCurveTo(308 + dx, 220, 314 + dx, 208); c.stroke(); }
  }
  P(c, [[352, 262], [408, 262], [402, 244], [358, 244]], '#e8d9b0');  // logbook
  L(c, 380, 262, 380, 245, '#b09a6a', 2);
  for (let i = 0; i < 3; i++) { L(c, 360, 250 + i * 5, 376, 250 + i * 5, '#8a7a5a', 1.4);
    L(c, 384, 250 + i * 5, 400, 250 + i * 5, '#8a7a5a', 1.4); }
  // telescope on tripod, tilted at the window
  const tilt = has('scope') ? .5 : .18;                  // nudged off its star
  c.save(); c.translate(452, 206); c.rotate(-tilt);
  RR(c, -52, -9, 96, 18, 8, '#a87c2a'); RR(c, 30, -12, 20, 24, 6, '#8a6a2a');
  C(c, 50, 0, 8, '#9fc6d8'); RR(c, -64, -6, 14, 12, 4, '#6b4423'); c.restore();
  L(c, 452, 212, 428, 262, '#4a3220', 4); L(c, 452, 212, 476, 262, '#4a3220', 4);
  L(c, 452, 212, 452, 262, '#4a3220', 4);
  // framed picture, coat hooks with the great key
  R(c, 428, 150, 96, 70, '#e8d9b0'); c.strokeStyle = '#6b4423'; c.lineWidth = 5; c.strokeRect(428, 150, 96, 70);
  R(c, 434, 156, 84, 40, '#9fc6d8'); R(c, 434, 196, 84, 18, '#2c5a6e');
  boat(c, 476, 198, .42, '#5b3a24', has('sail') ? '#c65b3f' : '#f6ecd4', '#31556e');
  R(c, 52, 240, 104, 10, '#6b4423');
  for (let i = 0; i < 3; i++) { C(c, 70 + i * 34, 252, 4, '#c9a45c'); }
  P(c, [[58, 250], [84, 250], [78, 306], [64, 306]], '#31556e');       // oilskin coat
  RR(c, 92, 250, 24, 34, 5, '#e8b13c');                                 // sou'wester hat
  if (!has('key')) {                                                     // key taken
    ring(c, 138, 264, 7, '#c9a45c', 3); L(c, 138, 271, 138, 292, '#c9a45c', 4);
    L(c, 138, 286, 147, 286, '#c9a45c', 3.4); L(c, 138, 293, 145, 293, '#c9a45c', 3.4);
  }
  // rug with a diamond pattern, cat asleep on it
  P(c, [[150, 338], [430, 338], [462, 392], [118, 392]], '#7a3b3e');
  P(c, [[162, 346], [418, 346], [442, 386], [138, 386]], '#8f4a44');
  for (let i = 0; i < 5; i++) {
    if (i === 2 && has('rug')) continue;                  // centre diamond unpicked
    const x = 200 + i * 46;
    P(c, [[x, 352], [x + 14, 366], [x, 380], [x - 14, 366]], '#e8d9b0');
  }
  cat(c, 96, 366, 1.05, '#4a4a52', '#d9d9de');
  clockFace(c, 516, 52, 24, 11.4, 3.4);
  T(c, 'KEEPER’S ROOM', 90, 26, 'bold 15px Georgia, serif', 'rgba(246,236,212,.8)', 'left');
}

// ---- Plate 3 · Ferry Deck at Noon -----------------------------------------
// Diffs: life-ring stripe · smoke puff · ensign · deckchair · passenger hat
//        island light · rope coil · porthole glint · gull
function sceneFerry(c, has) {
  grad(c, 0, 0, 560, 216, [[0, '#7ec3e8'], [.7, '#bfe3f2'], [1, '#dff2f7']]);
  C(c, 84, 58, 27, '#fff3c4'); C(c, 84, 58, 40, 'rgba(255,243,196,.4)');
  cloud(c, 210, 52, 1.05, 'rgba(255,255,255,.92)'); cloud(c, 430, 40, .85, 'rgba(255,255,255,.85)');
  cloud(c, 512, 96, .65, 'rgba(255,255,255,.8)');
  gull(c, 150, 112, 1, '#ffffff'); gull(c, 330, 88, .85, '#ffffff');
  if (!has('gull')) gull(c, 462, 132, .8, '#ffffff');
  // island with its little lighthouse
  P(c, [[356, 216], [420, 168], [492, 188], [540, 216]], '#5e8a6a');
  P(c, [[396, 216], [442, 182], [500, 216]], '#4a7557');
  R(c, 448, 128, 17, 52, '#f2ede0'); R(c, 448, 142, 17, 10, '#c33d31'); R(c, 448, 162, 17, 10, '#c33d31');
  P(c, [[445, 128], [468, 128], [456, 112]], '#37424c');
  C(c, 456, 122, 4.6, has('light') ? '#ffd98a' : '#8a97a0');   // lamp lit at noon
  if (has('light')) { const g = c.createRadialGradient(456, 122, 2, 456, 122, 30);
    g.addColorStop(0, 'rgba(255,217,138,.8)'); g.addColorStop(1, 'rgba(255,217,138,0)');
    c.fillStyle = g; c.beginPath(); c.arc(456, 122, 30, 0, 7); c.fill(); }
  grad(c, 0, 216, 560, 70, [[0, '#3f8fae'], [1, '#2a6a8a']]);
  waves(c, 224, 278, 17, 'rgba(230,248,255,.65)', 40);
  boat(c, 120, 240, .62, '#7a3b2e', '#ffffff', '#e8b13c');
  // ferry superstructure: funnel, mast, ensign, smoke
  R(c, 0, 286, 560, 114, '#c8b490');                     // deck
  for (let i = 0; i < 10; i++) L(c, i * 60, 286, i * 60 - 26, 400, 'rgba(120,92,58,.55)', 2.2);
  R(c, 0, 278, 560, 10, '#8a6a44');
  R(c, 36, 150, 196, 132, '#f2ede0');                   // cabin block
  R(c, 36, 150, 196, 14, '#31556e');
  for (let i = 0; i < 4; i++) {                          // portholes
    C(c, 66 + i * 44, 196, 13, '#8a6a2a'); C(c, 66 + i * 44, 196, 10, '#9fc6d8');
    if (i === 1 && !has('glint')) L(c, 104, 202, 114, 190, 'rgba(255,255,255,.95)', 3.4);
    if (i === 1 && has('glint')) L(c, 104, 190, 114, 202, 'rgba(255,255,255,.95)', 3.4);
  }
  T(c, 'SS SECOND TIDE', 134, 240, 'bold 16px Georgia, serif', '#31556e');
  R(c, 76, 254, 34, 28, '#6b4423'); C(c, 104, 268, 3, '#c9a45c');
  RR(c, 252, 96, 44, 96, 8, '#37424c'); R(c, 252, 96, 44, 20, '#c33d31');  // funnel
  const puffs = has('smoke') ? 4 : 3;                    // an extra puff
  for (let i = 0; i < puffs; i++) cloud(c, 286 + i * 34, 78 - i * 13, .62 - i * .07, 'rgba(246,244,240,.9)');
  L(c, 330, 286, 330, 84, '#5b3a24', 5);                 // mast + ensign
  L(c, 330, 84, 262, 286, 'rgba(60,50,40,.6)', 1.6); L(c, 330, 84, 420, 286, 'rgba(60,50,40,.6)', 1.6);
  if (has('ensign')) { R(c, 330, 86, 46, 26, '#31556e'); C(c, 353, 99, 8, '#f2e3c2'); }
  else { R(c, 330, 86, 46, 26, '#c33d31'); R(c, 330, 95, 46, 8, '#f2e3c2'); }
  bunting(c, 36, 152, 330, 120, 20, ['#c65b3f', '#e8b13c', '#2e7d74', '#31556e'], 9);
  // life ring on the rail
  C(c, 252, 238, 27, '#f6f2e8'); C(c, 252, 238, 15, '#f2ede0');
  ring(c, 252, 238, 21, '#c33d31', 11);
  if (has('ring')) { c.strokeStyle = '#f6f2e8'; c.lineWidth = 11;   // one stripe painted out
    c.beginPath(); c.arc(252, 238, 21, -.5, .45); c.stroke(); }
  else { c.strokeStyle = '#f6f2e8'; c.lineWidth = 11;
    for (const a of [.8, 2.4, 3.9, 5.5]) { c.beginPath(); c.arc(252, 238, 21, a, a + .9); c.stroke(); } }
  // railing across the foreground
  R(c, 0, 322, 560, 7, '#37424c');
  for (let i = 0; i < 15; i++) R(c, 8 + i * 38, 322, 5, 52, '#46545f');
  R(c, 0, 368, 560, 6, '#37424c');
  // deckchairs + passengers
  for (const [x, col] of [[356, '#2e7d74'], [420, has('chair') ? '#c65b3f' : '#e8b13c']]) {
    P(c, [[x, 356], [x + 16, 306], [x + 34, 312], [x + 22, 356]], col);
    for (let i = 0; i < 3; i++) L(c, x + 4 + i * 6, 350 - i * 2, x + 20 + i * 6, 310 + i * 2, 'rgba(255,255,255,.75)', 3);
    L(c, x - 4, 358, x + 40, 358, '#5b3a24', 4);
  }
  person(c, 382, 352, 1.02, '#31556e', '#e8b48c', has('hat') ? '#c33d31' : '#f2e3c2');
  person(c, 492, 356, 1.08, '#7a3b2e', '#c98a5e', '#37424c');
  person(c, 140, 358, .96, '#2e7d74', '#e8b48c', null);
  C(c, 140, 312, 8.4, '#2e2118');
  // coiled rope + bucket
  for (let i = 0; i < (has('rope') ? 2 : 3); i++) ring(c, 300, 372 - i * 7, 21 - i * 3, '#b08a54', 5);
  P(c, [[516, 344], [544, 344], [540, 372], [520, 372]], '#8a97a0');
  R(c, 514, 340, 32, 6, '#6d7a82');
  cat(c, 64, 378, .92, '#e8e2d4', '#8a7a68');
}

// ---- Plate 4 · The Tidepool Laboratory ------------------------------------
// Diffs: starfish colour · fish stripe · jar label · bubble count · chart line
//        shell · bench lamp · octopus spots · thermometer
function sceneTidepool(c, has) {
  grad(c, 0, 0, 560, 400, [[0, '#dcebe4'], [1, '#b8d2c6']]);
  for (let i = 0; i < 8; i++) R(c, i * 72, 0, 34, 400, 'rgba(255,255,255,.14)');
  R(c, 0, 330, 560, 70, '#7a8a7c');
  for (let i = 0; i < 8; i++) L(c, i * 76, 330, i * 76 - 20, 400, 'rgba(52,66,54,.6)', 2.2);
  T(c, 'TIDEPOOL LABORATORY', 280, 30, 'bold 19px Georgia, serif', '#2c4a3e');
  L(c, 150, 46, 410, 46, '#2c4a3e', 2);
  // great tank, left: kelp, fish, starfish, shells, octopus
  RR(c, 26, 66, 252, 216, 10, '#9fd4de');
  grad(c, 26, 66, 252, 216, [[0, 'rgba(190,232,240,.9)'], [1, 'rgba(70,150,170,.9)']]);
  c.save(); c.beginPath(); c.roundRect(26, 66, 252, 216, 10); c.clip();
  const kr = rng(43);
  for (let i = 0; i < 9; i++) {                          // kelp fronds
    const x = 44 + kr() * 216;
    c.strokeStyle = i % 2 ? '#2e7d5a' : '#3f9a6a'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, 282);
    c.quadraticCurveTo(x - 14, 220, x + 8, 150 + kr() * 60); c.stroke();
  }
  R(c, 26, 252, 252, 30, '#e3d3a3');                     // sand
  for (let i = 0; i < 22; i++) C(c, 34 + kr() * 236, 258 + kr() * 20, 2, 'rgba(160,130,80,.7)');
  fish(c, 96, 128, 1, '#e8913c'); fish(c, 168, 104, .8, '#e8b13c', -1);
  fish(c, 210, 152, .9, '#c65b8a'); fish(c, 76, 184, .7, '#7ab8c9');
  // the striped fish: stripes come or go
  fish(c, 150, 196, 1.05, '#f2e3c2');
  if (!has('stripe')) for (const dx of [-6, 2, 10]) L(c, 150 + dx, 188, 150 + dx, 204, '#31556e', 4);
  else L(c, 152, 188, 152, 204, '#31556e', 4);
  // octopus in the corner
  E(c, 238, 238, 24, 19, '#a85a8a');
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = '#a85a8a'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(220 + i * 9, 252);
    c.quadraticCurveTo(214 + i * 11, 268, 226 + i * 10, 274); c.stroke();
  }
  C(c, 230, 234, 3, '#2c1e2a'); C(c, 246, 234, 3, '#2c1e2a');
  const spots = has('spots') ? 2 : 5;                    // spots faded
  const sr = rng(8);
  for (let i = 0; i < spots; i++) C(c, 226 + sr() * 24, 222 + sr() * 10, 3, '#e8b8d4');
  // starfish on the glass
  const star = (x, y, r, col) => { P(c, Array.from({ length: 10 }, (_, i) => {
    const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r;
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]; }), col); };
  star(64, 238, 19, has('star') ? '#7a5aa8' : '#e07a3c'); // turned violet
  star(196, 262, 13, '#c65b3f');
  if (!has('shell')) {                                   // shell collected
    E(c, 116, 266, 13, 9, '#f2d8c9');
    for (let i = -2; i <= 2; i++) L(c, 116, 274, 116 + i * 6, 258, 'rgba(180,120,90,.8)', 1.8);
  }
  const bubbles = has('bubbles') ? 9 : 5;                // aerator turned up
  const br = rng(19);
  for (let i = 0; i < bubbles; i++) ring(c, 52 + br() * 30, 96 + br() * 130, 2.4 + br() * 3, 'rgba(255,255,255,.85)', 1.4);
  c.restore();
  c.strokeStyle = '#2c4a3e'; c.lineWidth = 5;
  c.beginPath(); c.roundRect(26, 66, 252, 216, 10); c.stroke();
  R(c, 18, 282, 268, 12, '#4a3a28');
  // bench, right: microscope, jars, chart, lamp, thermometer
  R(c, 306, 282, 238, 14, '#7a4e2c'); R(c, 318, 296, 14, 52, '#5b3a24'); R(c, 512, 296, 14, 52, '#5b3a24');
  // microscope
  L(c, 356, 282, 344, 226, '#37424c', 7);
  c.save(); c.translate(348, 222); c.rotate(.5);
  RR(c, -8, -34, 16, 58, 6, '#8a6a2a'); C(c, 0, -36, 8, '#37424c'); c.restore();
  R(c, 326, 252, 52, 7, '#37424c'); RR(c, 322, 274, 60, 9, 4, '#37424c');
  C(c, 352, 248, 5, '#c65b8a');
  // specimen jars with labels
  const jarCols = ['#a8d8b8', '#f2d8a8', '#a8c8e0'];
  for (let i = 0; i < 3; i++) {
    const x = 402 + i * 40;
    RR(c, x, 226, 32, 56, 6, 'rgba(230,244,240,.75)');
    RR(c, x + 3, 240, 26, 39, 5, jarCols[i]);
    R(c, x + 2, 218, 28, 10, '#8a6a2a');
    fish(c, x + 16, 258, .42, '#5a7a6a', i % 2 ? -1 : 1);
    const label = i === 1 && has('label') ? 'EEL' : ['CRAB', 'COD', 'RAY'][i];
    R(c, x + 4, 264, 24, 14, '#f6ecd4');
    T(c, label, x + 16, 272, 'bold 9px Georgia, serif', '#4a3a26');
  }
  // wall chart: the tide curve, redrawn
  R(c, 330, 66, 118, 92, '#f6ecd4'); c.strokeStyle = '#8a6a3c'; c.lineWidth = 3; c.strokeRect(330, 66, 118, 92);
  T(c, 'TIDES', 389, 80, 'bold 13px Georgia, serif', '#4a3a26');
  for (let i = 0; i < 4; i++) L(c, 340, 96 + i * 14, 438, 96 + i * 14, 'rgba(120,100,70,.35)', 1);
  c.strokeStyle = '#2a6a8a'; c.lineWidth = 3; c.beginPath(); c.moveTo(340, 128);
  if (has('chart')) { c.quadraticCurveTo(370, 92, 398, 128); c.quadraticCurveTo(420, 152, 438, 122); }
  else { c.quadraticCurveTo(366, 150, 392, 118); c.quadraticCurveTo(416, 94, 438, 122); }
  c.stroke();
  C(c, 438, 122, 4, '#c33d31');
  // thermometer by the chart
  RR(c, 466, 70, 14, 84, 7, '#f6ecd4'); c.strokeStyle = '#8a6a3c'; c.lineWidth = 2;
  c.beginPath(); c.roundRect(466, 70, 14, 84, 7); c.stroke();
  const level = has('thermo') ? 34 : 58;                 // mercury climbed
  R(c, 470, 154 - level, 6, level, '#c33d31'); C(c, 473, 158, 9, '#c33d31');
  for (let i = 0; i < 5; i++) L(c, 466, 82 + i * 16, 472, 82 + i * 16, '#8a6a3c', 1.6);
  // bench lamp
  L(c, 516, 282, 500, 224, '#37424c', 5); L(c, 500, 224, 478, 204, '#37424c', 5);
  P(c, [[458, 196], [492, 188], [500, 214], [468, 222]], has('lamp') ? '#8a97a0' : '#2e7d5a');
  if (!has('lamp')) { const g = c.createRadialGradient(480, 216, 2, 480, 216, 44);
    g.addColorStop(0, 'rgba(255,230,160,.65)'); g.addColorStop(1, 'rgba(255,230,160,0)');
    c.fillStyle = g; c.beginPath(); c.arc(480, 216, 44, 0, 7); c.fill(); }
  // buckets + boots under the bench, cat supervising
  P(c, [[330, 316], [362, 316], [357, 346], [335, 346]], '#c65b3f');
  fish(c, 346, 312, .55, '#8fb4c4');
  RR(c, 452, 322, 16, 30, 4, '#2e7d5a'); RR(c, 476, 322, 16, 30, 4, '#2e7d5a');
  R(c, 448, 348, 24, 7, '#2e7d5a'); R(c, 472, 348, 24, 7, '#2e7d5a');
  cat(c, 120, 366, 1, '#8a8a92', '#4a4a52');
  crate(c, 196, 340, 54, 38, '#9c6c3a');
  star(223, 332, 14, '#e07a3c');
}

// ---- Plate 5 · Night Train to the Port ------------------------------------
// Diffs: moon · lighthouse beam · suitcase sticker · seat button · ticket
//        reading lamp · hat band · book title · window steam
function sceneTrain(c, has) {
  grad(c, 0, 0, 560, 400, [[0, '#3d2f3a'], [1, '#2a1f28']]);
  const r = rng(53);
  for (let i = 0; i < 70; i++) C(c, r() * 560, r() * 280, 1.5, 'rgba(214,178,106,.14)');
  R(c, 0, 330, 560, 70, '#241a20');
  for (let i = 0; i < 7; i++) R(c, 20 + i * 78, 348, 52, 34, '#31242e');
  // three arched windows onto the moonlit coast
  for (let w = 0; w < 3; w++) {
    const x = 34 + w * 176;
    RR(c, x, 44, 148, 168, 62, '#6b4423');
    c.save(); c.beginPath(); c.roundRect(x + 8, 52, 132, 152, 56); c.clip();
    grad(c, x, 52, 132, 152, [[0, '#0d2136'], [.6, '#1d4258'], [1, '#2c5a6e']]);
    stars(c, 60 + w, 18, 150);
    if (w === 1) {
      if (has('moon')) { C(c, x + 96, 92, 17, '#f2e3c2'); C(c, x + 108, 84, 15, '#12283e'); }
      else C(c, x + 96, 92, 17, '#f2e3c2');
      C(c, x + 96, 92, 30, 'rgba(242,227,194,.18)');
    }
    P(c, [[x, 204], [x + 44, 158], [x + 96, 182], [x + 148, 150], [x + 148, 204]], '#16303e');
    R(c, x, 186, 148, 18, '#1d4a5e'); waves(c, 190, 202, 70 + w, 'rgba(190,220,235,.5)', 8);
    if (w === 0) {                                       // lighthouse on the point
      R(c, x + 96, 118, 15, 44, '#e8e2d4'); R(c, x + 96, 130, 15, 8, '#c33d31');
      R(c, x + 96, 146, 15, 8, '#c33d31');
      P(c, [[x + 93, 118], [x + 114, 118], [x + 103, 106]], '#37424c');
      C(c, x + 103, 113, 4, '#ffd98a');
      if (!has('beam')) P(c, [[x + 107, 113], [x + 148, 96], [x + 148, 130]], 'rgba(255,217,138,.34)');
    }
    if (w === 2) boat(c, x + 70, 184, .55, '#0e1c28', '#d9c9a3', '#c33d31');
    if (w === 1 && !has('steam')) {                      // breath fog on the glass
      E(c, x + 40, 168, 30, 17, 'rgba(230,240,245,.30)');
      E(c, x + 66, 180, 24, 13, 'rgba(230,240,245,.24)');
      T(c, '♡', x + 44, 168, '20px Georgia, serif', 'rgba(230,240,245,.65)');
    }
    c.restore();
    c.strokeStyle = '#54341a'; c.lineWidth = 5;
    c.beginPath(); c.roundRect(x, 44, 148, 168, 62); c.stroke();
    L(c, x + 74, 52, x + 74, 204, '#54341a', 4);
  }
  // luggage rack with suitcases
  R(c, 24, 226, 512, 8, '#6b4423');
  for (let i = 0; i < 12; i++) L(c, 34 + i * 44, 226, 34 + i * 44, 214, '#8a6a3c', 3);
  RR(c, 52, 182, 92, 44, 8, '#7a4a2e'); R(c, 52, 200, 92, 6, '#5b3418');
  L(c, 86, 182, 86, 226, '#c9a45c', 4); L(c, 112, 182, 112, 226, '#c9a45c', 4);
  C(c, 72, 216, 9, has('sticker') ? '#2e7d74' : '#e8b13c');   // travel sticker swapped
  T(c, has('sticker') ? '⚓' : '★', 72, 217, '11px Georgia, serif', '#2c2118');
  RR(c, 400, 188, 78, 38, 8, '#31556e'); R(c, 400, 204, 78, 5, '#223e52');
  RR(c, 488, 196, 44, 30, 6, '#7a3b2e');
  // bench seats with buttoned backs
  for (const sx of [36, 300]) {
    RR(c, sx, 268, 224, 66, 12, '#6e2f3a');
    RR(c, sx, 268, 224, 20, 10, '#7f3a46');
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
      if (sx === 300 && i === 4 && j === 0 && has('button')) continue;  // button popped
      C(c, sx + 24 + i * 36, 296 + j * 22, 3.4, '#4a1f28');
    }
    R(c, sx - 4, 330, 232, 16, '#54341a');
  }
  // passenger asleep with a book; hat on the seat; ticket tucked in the frame
  person(c, 128, 344, 1.12, '#31556e', '#e8b48c', null);
  C(c, 128, 292, 10, '#3a2a1e');
  RR(c, 104, 316, 48, 32, 4, '#7a3b2e');                 // the book
  T(c, has('book') ? 'TIDES' : 'STARS', 128, 333, 'bold 11px Georgia, serif', '#f2e3c2');
  E(c, 216, 330, 26, 7, '#37424c');                      // hat left on the seat
  RR(c, 202, 308, 28, 24, 5, '#37424c');
  R(c, 202, 324, 28, 7, has('hatband') ? '#c33d31' : '#c9a45c');
  // reading lamp between the seats
  L(c, 280, 346, 280, 272, '#8a6a2a', 5);
  P(c, [[258, 272], [302, 272], [290, 246], [270, 246]], has('lamp') ? '#5d6d76' : '#2e7d5a');
  if (!has('lamp')) { const g = c.createRadialGradient(280, 278, 2, 280, 278, 62);
    g.addColorStop(0, 'rgba(255,217,138,.55)'); g.addColorStop(1, 'rgba(255,217,138,0)');
    c.fillStyle = g; c.beginPath(); c.arc(280, 278, 62, 0, 7); c.fill(); }
  // conductor's ticket, clipped above the right seat
  c.save(); c.translate(470, 248); c.rotate(-.08);
  R(c, -34, -13, 68, 26, '#f2e3c2'); c.strokeStyle = '#8a6a3c'; c.lineWidth = 2;
  c.strokeRect(-34, -13, 68, 26);
  T(c, has('ticket') ? 'RETURN' : 'SINGLE', 0, -3, 'bold 11px Georgia, serif', '#4a3a26');
  T(c, 'PORT · 23:40', 0, 8, '9px Georgia, serif', '#8a6a3c');
  c.restore();
  RR(c, 352, 352, 84, 30, 8, '#8a5a33');                 // the station cat's basket
  for (let i = 0; i < 5; i++) L(c, 360 + i * 17, 352, 360 + i * 17, 382, 'rgba(70,42,20,.6)', 2);
  cat(c, 392, 356, .95, '#3a3a44', '#d9d9de');           // station cat, travelling
  T(c, 'NIGHT TRAIN TO THE PORT', 280, 24, 'bold 15px Georgia, serif', 'rgba(246,236,212,.85)');
}

// ---- Plate 6 · The Clockmaker's Quay Workshop -----------------------------
// Diffs: wall clock · gear colour · pendulum bob · missing tool · screw jar
//        shop sign · window flag · calendar date · bench lamp
function sceneClockmaker(c, has) {
  grad(c, 0, 0, 560, 400, [[0, '#54432e'], [1, '#3a2c1c']]);
  R(c, 0, 322, 560, 78, '#4a3620');
  for (let i = 0; i < 9; i++) L(c, i * 66, 322, i * 66 - 26, 400, 'rgba(28,18,8,.7)', 2.4);
  // window onto the quay, top right
  R(c, 414, 36, 118, 118, '#6b4423');
  c.save(); c.beginPath(); c.rect(422, 44, 102, 102); c.clip();
  grad(c, 422, 44, 102, 102, [[0, '#a8d4e8'], [.65, '#dff0f2'], [1, '#3f8fae']]);
  cloud(c, 462, 66, .55, 'rgba(255,255,255,.9)');
  boat(c, 474, 128, .62, '#7a3b2e', '#f6ecd4', has('flag') ? '#31556e' : '#c33d31');
  waves(c, 132, 144, 91, 'rgba(255,255,255,.7)', 8);
  c.restore();
  L(c, 473, 44, 473, 146, '#54341a', 4); L(c, 422, 95, 524, 95, '#54341a', 4);
  c.strokeStyle = '#54341a'; c.lineWidth = 5; c.strokeRect(414, 36, 118, 118);
  // a wall of clocks, all agreeing except one
  clockFace(c, 70, 84, 40, 2.2, 4.4);
  clockFace(c, 168, 66, 30, 2.2, 4.4);
  clockFace(c, 246, 92, 36, 2.2, has('clock') ? 5.5 : 4.4);   // one runs fast
  clockFace(c, 330, 62, 26, 2.2, 4.4);
  clockFace(c, 118, 168, 27, 2.2, 4.4);
  RR(c, 196, 140, 54, 96, 8, '#5b3a24');                 // grandfather clock
  clockFace(c, 223, 168, 21, 2.2, 4.4);
  R(c, 208, 196, 30, 34, 'rgba(220,235,240,.25)');
  const swing = .16;
  L(c, 223, 198, 223 + Math.sin(swing) * 26, 198 + Math.cos(swing) * 26, '#c9a45c', 3);
  C(c, 223 + Math.sin(swing) * 28, 198 + Math.cos(swing) * 28,
    has('bob') ? 6 : 9.5, '#c9a45c');                    // bob swapped for a small one
  // gears on the wall, turning the shop's sign
  const gear = (x, y, r, teeth, col, rot) => {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = rot + i * Math.PI / teeth, rr = i % 2 ? r * .82 : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.closePath(); c.fill(); C(c, x, y, r * .34, '#3a2c1c'); C(c, x, y, r * .16, '#c9a45c');
  };
  gear(316, 150, 34, 12, '#a87c2a', .2);
  gear(366, 186, 24, 10, has('gear') ? '#7a8a92' : '#a87c2a', .55);  // steel for brass
  gear(282, 196, 19, 9, '#8a6a2a', .9);
  // shop sign + calendar
  R(c, 36, 216, 150, 34, '#2c3e4a'); c.strokeStyle = '#c9a45c'; c.lineWidth = 3;
  c.strokeRect(36, 216, 150, 34);
  T(c, has('sign') ? 'CLOCKS MENDED' : 'CLOCKS & TIDES', 111, 234,
    'bold 15px Georgia, serif', '#f2e3c2');
  R(c, 452, 176, 66, 80, '#f6ecd4'); c.strokeStyle = '#8a6a3c'; c.lineWidth = 3;
  c.strokeRect(452, 176, 66, 80);
  R(c, 452, 176, 66, 20, '#c33d31');
  T(c, 'DEC', 485, 187, 'bold 13px Georgia, serif', '#f6ecd4');
  T(c, has('date') ? '17' : '16', 485, 224, 'bold 34px Georgia, serif', '#4a3a26');
  T(c, 'high water 06:12', 485, 246, 'italic 9px Georgia, serif', '#8a6a3c');
  // workbench: tools on a board, screw jars, lamp, a clock in pieces
  R(c, 150, 282, 330, 14, '#7a4e2c'); R(c, 164, 296, 14, 52, '#5b3a24');
  R(c, 452, 296, 14, 52, '#5b3a24');
  R(c, 150, 296, 330, 10, '#66401f');
  const tools = ['#c9a45c', '#8a97a0', '#c65b3f', '#8a97a0', '#c9a45c'];
  for (let i = 0; i < 5; i++) {
    if (i === 2 && has('tool')) continue;                 // screwdriver borrowed
    const x = 196 + i * 30;
    L(c, x, 282, x + 6, 250, tools[i], 5);
    C(c, x + 7, 246, 5, tools[i]);
  }
  for (let i = 0; i < 3; i++) {                          // jars of screws
    const x = 362 + i * 34;
    RR(c, x, 248, 28, 34, 5, 'rgba(230,240,238,.7)');
    const fill = i === 1 && has('jar') ? 8 : 20;         // middle jar emptied
    R(c, x + 3, 282 - fill, 22, fill - 3, '#8a97a0');
    R(c, x + 2, 240, 24, 9, '#6b4423');
  }
  gear(300, 268, 17, 10, '#a87c2a', .4);                 // a movement, opened
  ring(c, 300, 268, 21, '#6b4423', 4);
  L(c, 468, 282, 452, 226, '#37424c', 5); L(c, 452, 226, 430, 208, '#37424c', 5);
  P(c, [[410, 200], [444, 192], [452, 218], [420, 226]], has('lamp') ? '#5d6d76' : '#c65b3f');
  if (!has('lamp')) { const g = c.createRadialGradient(432, 220, 2, 432, 220, 48);
    g.addColorStop(0, 'rgba(255,217,138,.55)'); g.addColorStop(1, 'rgba(255,217,138,0)');
    c.fillStyle = g; c.beginPath(); c.arc(432, 220, 48, 0, 7); c.fill(); }
  person(c, 96, 352, 1.1, '#54432e', '#e8b48c', null);
  C(c, 96, 300, 10, '#d9d9de');                          // white hair
  ring(c, 96, 306, 7, '#c9a45c', 1.8);                   // spectacles
  cat(c, 508, 368, .95, '#e08a3c', '#8a4a22');
  crate(c, 24, 348, 52, 38, '#9c6c3a');
  clockFace(c, 50, 340, 17, 2.2, 4.4);
}

// ---- Plate 7 · Regatta Day, Storm Signal Flying ---------------------------
// Diffs: sail number · buoy colour · signal flag · hull stripe · lighthouse
//        band · banner word · foam crest · captain's hat · gull
function sceneRegatta(c, has) {
  grad(c, 0, 0, 560, 230, [[0, '#5a7a96'], [.6, '#9ab8c8'], [1, '#c8dde4']]);
  cloud(c, 110, 54, 1.25, 'rgba(90,110,130,.85)'); cloud(c, 330, 40, 1, 'rgba(110,132,150,.8)');
  cloud(c, 492, 70, .9, 'rgba(90,110,130,.8)');
  gull(c, 200, 104, .95, '#f4efe2'); gull(c, 420, 118, .8, '#f4efe2');
  if (!has('gull')) gull(c, 300, 76, .7, '#f4efe2');
  // headland + lighthouse
  P(c, [[0, 230], [0, 168], [86, 138], [168, 186], [196, 230]], '#4a6a5a');
  P(c, [[0, 230], [0, 196], [70, 172], [140, 208], [160, 230]], '#3d5c4c');
  R(c, 74, 66, 24, 84, '#f2ede0');
  R(c, 74, 86, 24, 13, has('band') ? '#31556e' : '#c33d31');   // band repainted
  R(c, 74, 116, 24, 13, '#c33d31');
  R(c, 70, 54, 32, 14, '#37424c'); C(c, 86, 61, 6, '#ffd98a');
  P(c, [[68, 54], [104, 54], [86, 38]], '#26343e');
  // storm-signal mast on the pier
  R(c, 0, 316, 560, 84, '#6a5138');                      // pier
  for (let i = 0; i < 10; i++) L(c, i * 60, 316, i * 60 - 24, 400, 'rgba(52,36,20,.6)', 2.2);
  R(c, 0, 308, 560, 10, '#543f2a');
  L(c, 506, 316, 506, 150, '#4a3220', 6);
  L(c, 506, 150, 446, 316, 'rgba(60,50,40,.55)', 1.6);
  if (has('signal')) {                                   // signal flag changed
    R(c, 506, 154, 44, 28, '#f2e3c2'); C(c, 528, 168, 9, '#c33d31');
  } else {
    R(c, 506, 154, 44, 28, '#c33d31'); P(c, [[506, 154], [550, 154], [506, 182]], '#f2e3c2');
  }
  R(c, 506, 188, 34, 20, '#31556e'); R(c, 506, 195, 34, 6, '#f2e3c2');
  // sea with whitecaps
  grad(c, 0, 230, 560, 86, [[0, '#3f7a96'], [1, '#2a5a74']]);
  waves(c, 238, 306, 101, 'rgba(240,250,255,.75)', 52);
  if (!has('foam')) {                                    // a crest that broke early
    c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(238, 292);
    c.quadraticCurveTo(262, 276, 288, 290); c.quadraticCurveTo(306, 282, 322, 292); c.stroke();
  }
  // racing yachts
  const yacht = (x, y, s, hull, sailCol, num, stripe) => {
    P(c, [[x - 52 * s, y], [x + 54 * s, y], [x + 38 * s, y + 18 * s], [x - 36 * s, y + 18 * s]], hull);
    if (stripe) R(c, x - 46 * s, y + 5 * s, 92 * s, 5 * s, stripe);
    L(c, x, y, x, y - 104 * s, '#4a3220', 3.6 * s);
    P(c, [[x + 4 * s, y - 100 * s], [x + 4 * s, y - 8 * s], [x + 46 * s, y - 8 * s]], sailCol);
    P(c, [[x - 4 * s, y - 92 * s], [x - 4 * s, y - 8 * s], [x - 36 * s, y - 8 * s]], sailCol);
    if (num) T(c, num, x + 17 * s, y - 46 * s, `bold ${Math.round(26 * s)}px Georgia, serif`, '#31556e');
    P(c, [[x, y - 104 * s], [x + 18 * s, y - 98 * s], [x, y - 92 * s]], '#c33d31');
  };
  yacht(150, 262, .78, '#31556e', '#f6ecd4', null, '#e8b13c');
  yacht(316, 276, 1, '#7a3b2e', '#ffffff', has('sailnum') ? '9' : '7',
    has('hull') ? null : '#f2e3c2');                     // number / stripe changed
  yacht(452, 252, .66, '#2e7d74', '#f2e3c2', null, '#c65b3f');
  // captain at the helm of the near boat
  person(c, 282, 276, .8, '#e8b13c', '#c98a5e', has('caphat') ? '#c33d31' : '#31556e');
  // course buoys
  for (const [x, y, col] of [[96, 302, '#e07a3c'], [404, 304, has('buoy') ? '#2e7d74' : '#e07a3c'],
                             [516, 292, '#e07a3c']]) {
    P(c, [[x - 13, y], [x + 13, y], [x + 7, y - 20], [x - 7, y - 20]], col);
    R(c, x - 9, y - 12, 18, 5, '#f6ecd4');
    E(c, x, y + 3, 17, 4, 'rgba(255,255,255,.55)');
  }
  // pier crowd + banner
  bunting(c, 20, 300, 300, 288, 18, ['#c65b3f', '#e8b13c', '#2e7d74', '#31556e'], 11);
  R(c, 150, 322, 210, 30, '#f2e3c2'); c.strokeStyle = '#8a6a3c'; c.lineWidth = 3;
  c.strokeRect(150, 322, 210, 30);
  T(c, has('banner') ? 'REGATTA · STORM' : 'REGATTA · FINAL', 255, 338,
    'bold 17px Georgia, serif', '#7a3b2e');
  person(c, 66, 392, 1.02, '#31556e', '#e8b48c', '#f2e3c2');
  person(c, 112, 396, .96, '#c65b3f', '#c98a5e', null);
  C(c, 112, 352, 8.6, '#2e2118');
  person(c, 408, 394, 1.04, '#2e7d74', '#e8b48c', '#37424c');
  person(c, 456, 398, .94, '#5d4a68', '#e8b48c', '#e8b13c');
  cat(c, 516, 380, .9, '#e8e2d4', '#8a7a68');
  barrel(c, 30, 398, .8, 3);
}

// ---- the atlas of plates ---------------------------------------------------
// x/y/r are the click target in plate coordinates; `name` is what the ledger
// calls the find, `note` is the harbourmaster's one-line explanation shown
// in the audit. Par is in seconds for a clean, hintless inspection.
export const SCENES = [
  { id: 'market', title: 'Dawn Fish Market', place: 'Old Quay', par: 150, paint: sceneMarket,
    blurb: 'The catch is in, the gulls are arguing, and somebody has been at the price board.',
    diffs: [
      { id: 'awning', x: 296, y: 136, r: 30, name: 'Repainted awning stripe', note: 'One stripe of the Morning Catch awning was coral, not teal.' },
      { id: 'price', x: 387, y: 284, r: 28, name: 'Cod at nine, not six', note: 'The price board was chalked up three a stone.' },
      { id: 'gull', x: 404, y: 58, r: 24, name: 'The third gull', note: 'A gull left the dawn patrol early.' },
      { id: 'lantern', x: 35, y: 266, r: 26, name: 'Quay lantern dark', note: 'The harbour lantern was snuffed before its time.' },
      { id: 'cat', x: 124, y: 363, r: 28, name: 'Cat without its patch', note: 'The quay cat lost the dark patch on its flank.' },
      { id: 'mullet', x: 252, y: 256, r: 26, name: 'A red mullet', note: 'One fish on the ice was red among the silver cod.' },
      { id: 'hoop', x: 392, y: 330, r: 28, name: 'Missing barrel hoop', note: 'A hoop slipped off the near barrel.' },
      { id: 'flag', x: 500, y: 158, r: 26, name: 'Ensign turned red', note: 'The moored boat flew red where it flew gold.' },
      { id: 'clock', x: 516, y: 118, r: 30, name: 'Market clock fast', note: 'The market clock ran five minutes ahead of the tide.' },
    ] },
  { id: 'keeper', title: "The Lighthouse Keeper's Room", place: 'North Light', par: 165, paint: sceneKeeper,
    blurb: 'Tea gone cold, chart pinned wrong, and the great key not on its hook.',
    diffs: [
      { id: 'moon', x: 156, y: 92, r: 28, name: 'Moon bitten to a crescent', note: 'The full moon over the Sound had a bite taken out of it.' },
      { id: 'book', x: 463, y: 86, r: 24, name: 'Book spine repainted', note: 'The third book on the shelf turned red.' },
      { id: 'steam', x: 313, y: 220, r: 26, name: 'Tea gone cold', note: 'No steam rose from the keeper’s mug.' },
      { id: 'pin', x: 325, y: 107, r: 30, name: 'Chart pin moved', note: 'The red pin marked the wrong side of the Sound.' },
      { id: 'rug', x: 292, y: 366, r: 28, name: 'Rug diamond unpicked', note: 'The centre diamond of the rug was missing.' },
      { id: 'flame', x: 252, y: 222, r: 28, name: 'Lamp flame snuffed', note: 'The oil lamp stood dark on the desk.' },
      { id: 'scope', x: 452, y: 200, r: 34, name: 'Telescope nudged', note: 'The telescope had been knocked off its star.' },
      { id: 'sail', x: 476, y: 178, r: 28, name: 'Picture sail turned coral', note: 'In the framed picture, the sail changed colour.' },
      { id: 'key', x: 138, y: 276, r: 26, name: 'The great key taken', note: 'The lighthouse key was gone from its hook.' },
    ] },
  { id: 'ferry', title: 'Ferry Deck at Noon', place: 'SS Second Tide', par: 150, paint: sceneFerry,
    blurb: 'Full sun, flat sea, and the island lamp lit at midday for no good reason.',
    diffs: [
      { id: 'ring', x: 268, y: 226, r: 28, name: 'Life-ring stripe painted out', note: 'One red stripe of the life ring had been painted white.' },
      { id: 'smoke', x: 388, y: 42, r: 32, name: 'An extra puff of smoke', note: 'The funnel puffed four times, not three.' },
      { id: 'ensign', x: 353, y: 99, r: 28, name: 'Ensign swapped', note: 'The mast flew a blue disc where the red ensign belonged.' },
      { id: 'chair', x: 436, y: 332, r: 30, name: 'Deckchair recoloured', note: 'The second deckchair was coral, not gold.' },
      { id: 'hat', x: 382, y: 300, r: 26, name: 'Passenger’s hat', note: 'Her straw hat had become a red one.' },
      { id: 'light', x: 456, y: 122, r: 26, name: 'Island lamp lit at noon', note: 'The island lighthouse burned in full daylight.' },
      { id: 'rope', x: 300, y: 366, r: 28, name: 'Rope coil short a turn', note: 'The coiled rope had two turns, not three.' },
      { id: 'glint', x: 110, y: 196, r: 24, name: 'Porthole glint flipped', note: 'The sun glinted the wrong way in the second porthole.' },
      { id: 'gull', x: 462, y: 132, r: 24, name: 'Gull over the island', note: 'A gull was missing from the noon sky.' },
    ] },
  { id: 'tidepool', title: 'The Tidepool Laboratory', place: 'Marine Station', par: 180, paint: sceneTidepool,
    blurb: 'Somebody relabelled the cod, turned the aerator up, and collected a shell.',
    diffs: [
      { id: 'star', x: 64, y: 238, r: 28, name: 'Starfish turned violet', note: 'The starfish on the glass changed from orange to violet.' },
      { id: 'stripe', x: 150, y: 196, r: 28, name: 'Fish lost its stripes', note: 'The striped fish kept only one stripe.' },
      { id: 'label', x: 458, y: 271, r: 26, name: 'Jar relabelled EEL', note: 'The cod jar had been relabelled as an eel.' },
      { id: 'bubbles', x: 66, y: 150, r: 32, name: 'Aerator turned up', note: 'Far more bubbles rose in the great tank.' },
      { id: 'chart', x: 389, y: 118, r: 34, name: 'Tide curve redrawn', note: 'The wall chart’s tide curve bent the other way.' },
      { id: 'shell', x: 116, y: 266, r: 26, name: 'Shell collected', note: 'The fan shell was gone from the sand.' },
      { id: 'lamp', x: 480, y: 206, r: 30, name: 'Bench lamp grey', note: 'The green bench lamp had gone grey and dark.' },
      { id: 'spots', x: 238, y: 230, r: 30, name: 'Octopus spots faded', note: 'The octopus kept only two of its pale spots.' },
      { id: 'thermo', x: 473, y: 116, r: 28, name: 'Thermometer climbed', note: 'The mercury stood far higher than the room warranted.' },
    ] },
  { id: 'train', title: 'Night Train to the Port', place: 'The 23:40', par: 165, paint: sceneTrain,
    blurb: 'A single ticket that reads return, a hat band changed in the dark, and a travelling cat.',
    diffs: [
      { id: 'moon', x: 306, y: 92, r: 30, name: 'Moon over the coast', note: 'The moon in the middle window was a crescent, not full.' },
      { id: 'beam', x: 150, y: 112, r: 32, name: 'Lighthouse beam missing', note: 'The point lighthouse shone without its beam.' },
      { id: 'sticker', x: 72, y: 216, r: 24, name: 'Suitcase sticker swapped', note: 'The gold star sticker had become a teal anchor.' },
      { id: 'button', x: 468, y: 296, r: 24, name: 'Seat button popped', note: 'One button was missing from the right seat back.' },
      { id: 'ticket', x: 470, y: 248, r: 32, name: 'Ticket reads RETURN', note: 'The clipped ticket said RETURN where it said SINGLE.' },
      { id: 'lamp', x: 280, y: 260, r: 30, name: 'Reading lamp out', note: 'The green reading lamp stood dark between the seats.' },
      { id: 'hatband', x: 216, y: 326, r: 26, name: 'Hat band turned red', note: 'The hat on the seat wore a red band, not gold.' },
      { id: 'book', x: 128, y: 332, r: 28, name: 'Book retitled', note: 'His book was called TIDES where it was called STARS.' },
      { id: 'steam', x: 256, y: 172, r: 32, name: 'Breath fog wiped', note: 'The fogged heart was wiped from the middle window.' },
    ] },
  { id: 'clockmaker', title: "The Clockmaker's Quay Workshop", place: 'Quay Workshops', par: 180, paint: sceneClockmaker,
    blurb: 'Every clock agrees but one, the calendar is a day ahead, and a screwdriver is missing.',
    diffs: [
      { id: 'clock', x: 246, y: 92, r: 36, name: 'One clock runs fast', note: 'The middle wall clock disagreed with all the others.' },
      { id: 'gear', x: 366, y: 186, r: 28, name: 'Steel gear for brass', note: 'One wall gear was steel where the rest were brass.' },
      { id: 'bob', x: 227, y: 226, r: 24, name: 'Pendulum bob shrunk', note: 'The grandfather clock swung a smaller bob.' },
      { id: 'tool', x: 262, y: 262, r: 26, name: 'Screwdriver borrowed', note: 'The middle tool was missing from the bench.' },
      { id: 'jar', x: 410, y: 264, r: 26, name: 'Screw jar emptied', note: 'The middle jar of screws stood nearly empty.' },
      { id: 'sign', x: 111, y: 234, r: 34, name: 'Shop sign reworded', note: 'The sign read CLOCKS MENDED, not CLOCKS & TIDES.' },
      { id: 'flag', x: 482, y: 82, r: 26, name: 'Window boat’s flag', note: 'The boat outside flew blue where it flew red.' },
      { id: 'date', x: 485, y: 216, r: 32, name: 'Calendar a day ahead', note: 'The calendar showed the 17th, not the 16th.' },
      { id: 'lamp', x: 432, y: 208, r: 30, name: 'Bench lamp dark', note: 'The coral bench lamp had gone grey.' },
    ] },
  { id: 'regatta', title: 'Regatta Day, Storm Signal Flying', place: 'The Harbour Mouth', par: 165, paint: sceneRegatta,
    blurb: 'Seven becomes nine, the banner announces a storm, and the signal flag is wrong.',
    diffs: [
      { id: 'sailnum', x: 333, y: 230, r: 30, name: 'Sail number nine', note: 'The near yacht raced as 9 where it was entered as 7.' },
      { id: 'buoy', x: 404, y: 296, r: 26, name: 'Buoy turned green', note: 'The middle course buoy was green, not orange.' },
      { id: 'signal', x: 528, y: 168, r: 28, name: 'Storm signal changed', note: 'The signal mast flew a red disc, not the storm flag.' },
      { id: 'hull', x: 316, y: 282, r: 32, name: 'Hull stripe gone', note: 'The near yacht lost the pale stripe on its hull.' },
      { id: 'band', x: 86, y: 92, r: 26, name: 'Lighthouse band repainted', note: 'The upper lighthouse band was blue, not red.' },
      { id: 'banner', x: 255, y: 337, r: 36, name: 'Banner announces STORM', note: 'The pier banner read STORM where it read FINAL.' },
      { id: 'foam', x: 280, y: 288, r: 32, name: 'Whitecap missing', note: 'A breaking crest was gone from the course.' },
      { id: 'caphat', x: 282, y: 238, r: 24, name: 'Captain’s cap turned red', note: 'The captain wore a red cap, not a blue one.' },
      { id: 'gull', x: 300, y: 76, r: 24, name: 'Gull in the storm sky', note: 'A gull was missing over the course.' },
    ] },
];

export function drawScene(ctx, index, active) {
  SCENES[index].paint(ctx, (id) => active.has(id));
}
export const ALL_DIFFS = SCENES.reduce((n, s) => n + s.diffs.length, 0);
