// All of Lantern Tide's art is drawn in code on the canvas: the night
// harbor behind the table, Captain Maren's portrait, and every card face
// and back. No image files, no fonts beyond the system serif, so the
// game folder is pure text and loads with zero network requests.

import { SUITS, SPECIALS, suitOf } from './engine.js';

export const W = 1280;
export const H = 720;

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function seededStars() {
  // Fixed star field (own tiny LCG) so the sky never twinkles into a
  // different layout between screenshot runs.
  const stars = [];
  let s = 1234567;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 150; i++) {
    stars.push({ x: rnd() * W, y: rnd() * 300, r: 0.6 + rnd() * 1.5, p: rnd() * 6.28 });
  }
  return stars;
}
const STARS = seededStars();

export function drawHarbor(ctx, t) {
  // Sky: deep indigo up top melting into teal at the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, 430);
  sky.addColorStop(0, '#050f24');
  sky.addColorStop(0.55, '#0a2a44');
  sky.addColorStop(1, '#11455c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Stars with a slow individual twinkle.
  for (const star of STARS) {
    const a = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.0016 + star.p));
    ctx.fillStyle = `rgba(220,236,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, 6.29);
    ctx.fill();
  }

  // Moon, top right, with a soft halo.
  const halo = ctx.createRadialGradient(1128, 92, 8, 1128, 92, 120);
  halo.addColorStop(0, 'rgba(255,244,200,0.5)');
  halo.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(990, -40, 280, 280);
  ctx.fillStyle = '#fdf3cf';
  ctx.beginPath();
  ctx.arc(1128, 92, 34, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,196,150,0.55)';
  for (const [cx, cy, cr] of [[1114, 80, 7], [1140, 104, 5], [1126, 112, 4]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, 6.29);
    ctx.fill();
  }

  // Far headlands, two silhouettes for depth.
  ctx.fillStyle = '#0a2438';
  ctx.beginPath();
  ctx.moveTo(0, 330);
  ctx.quadraticCurveTo(180, 258, 380, 318);
  ctx.quadraticCurveTo(560, 362, 760, 322);
  ctx.lineTo(760, 440);
  ctx.lineTo(0, 440);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#071c2e';
  ctx.beginPath();
  ctx.moveTo(560, 356);
  ctx.quadraticCurveTo(860, 286, 1080, 340);
  ctx.quadraticCurveTo(1200, 368, 1280, 344);
  ctx.lineTo(1280, 450);
  ctx.lineTo(560, 450);
  ctx.closePath();
  ctx.fill();

  drawLighthouse(ctx, 1052, 348, t);
  drawBoats(ctx, t);

  // Water: dark teal with drifting lantern-light dashes.
  const water = ctx.createLinearGradient(0, 420, 0, H);
  water.addColorStop(0, '#0b3648');
  water.addColorStop(1, '#051c2c');
  ctx.fillStyle = water;
  ctx.fillRect(0, 420, W, H - 420);
  for (let i = 0; i < 46; i++) {
    const y = 436 + ((i * 53) % 260);
    const x = ((i * 197 + Math.sin(t * 0.0006 + i) * 26 + W) % W);
    const len = 14 + (i % 5) * 9;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,198,92,0.34)' : 'rgba(120,210,220,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
}

function drawLighthouse(ctx, x, baseY, t) {
  // Striped tower on the right headland; its beam sweeps slowly and is
  // the harbor's namesake light.
  ctx.save();
  ctx.translate(x, baseY);
  const beamAngle = -0.5 + Math.sin(t * 0.00022) * 0.55;
  ctx.save();
  ctx.rotate(beamAngle);
  const beam = ctx.createLinearGradient(0, -118, -430, -118);
  beam.addColorStop(0, 'rgba(255,236,170,0.34)');
  beam.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, -124);
  ctx.lineTo(-440, -168);
  ctx.lineTo(-440, -66);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#c8452c' : '#f3e9d2';
    const wTop = 17 - i * 1.6;
    const wBot = 19 - i * 1.6;
    const y = -i * 26;
    ctx.beginPath();
    ctx.moveTo(-wBot, y);
    ctx.lineTo(wBot, y);
    ctx.lineTo(wTop, y - 26);
    ctx.lineTo(-wTop, y - 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#22303e';
  ctx.fillRect(-13, -122, 26, 18);
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath();
  ctx.arc(0, -113, 7, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#22303e';
  ctx.beginPath();
  ctx.moveTo(-16, -122);
  ctx.lineTo(16, -122);
  ctx.lineTo(0, -140);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBoats(ctx, t) {
  // Two moored sailboats bobbing at the edges, lanterns lit.
  for (const [x, y, s, phase] of [[128, 448, 1, 0], [1168, 470, 0.8, 2.1]]) {
    const bob = Math.sin(t * 0.0011 + phase) * 3;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(s, s);
    ctx.fillStyle = '#0a1f30';
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.lineTo(52, 0);
    ctx.lineTo(36, 20);
    ctx.lineTo(-36, 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0a1f30';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -86);
    ctx.stroke();
    ctx.fillStyle = 'rgba(226,236,240,0.85)';
    ctx.beginPath();
    ctx.moveTo(3, -84);
    ctx.lineTo(3, -8);
    ctx.lineTo(40, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(190,208,220,0.7)';
    ctx.beginPath();
    ctx.moveTo(-3, -76);
    ctx.lineTo(-3, -8);
    ctx.lineTo(-32, -8);
    ctx.closePath();
    ctx.fill();
    const glow = ctx.createRadialGradient(46, -14, 2, 46, -14, 30);
    glow.addColorStop(0, 'rgba(255,198,92,0.85)');
    glow.addColorStop(1, 'rgba(255,198,92,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(14, -46, 64, 64);
    ctx.fillStyle = '#ffc65c';
    ctx.beginPath();
    ctx.arc(46, -14, 4, 0, 6.29);
    ctx.fill();
    ctx.restore();
  }
}

export function drawTable(ctx, t) {
  // The dock table: a broad planked oval the duel is played on, rimmed
  // with rope and lit from four corner lanterns.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  const wood = ctx.createLinearGradient(0, 196, 0, 560);
  wood.addColorStop(0, '#5d3d22');
  wood.addColorStop(0.5, '#4c3018');
  wood.addColorStop(1, '#3c2512');
  ctx.fillStyle = wood;
  roundRect(ctx, 196, 196, 888, 364, 46);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, 196, 196, 888, 364, 46);
  ctx.clip();
  // Plank seams and grain.
  for (let y = 232; y < 560; y += 36) {
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(196, y);
    ctx.lineTo(1084, y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,150,0.07)';
    ctx.beginPath();
    ctx.moveTo(196, y + 3);
    ctx.lineTo(1084, y + 3);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = 230 + ((i * 173) % 820);
    const y = 216 + ((i * 97) % 320);
    ctx.strokeStyle = 'rgba(30,16,6,0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 34, y + 4, x + 72, y - 2);
    ctx.stroke();
  }
  // A painted compass rose at the table's heart, under the trick.
  ctx.translate(640, 378);
  ctx.strokeStyle = 'rgba(255,220,160,0.20)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, 6.29);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, 6.29);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + t * 0.000012;
    const len = i % 2 ? 66 : 112;
    ctx.fillStyle = i % 2 ? 'rgba(255,220,160,0.13)' : 'rgba(255,198,92,0.20)';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a + 0.16) * 22, Math.sin(a + 0.16) * 22);
    ctx.lineTo(Math.cos(a - 0.16) * 22, Math.sin(a - 0.16) * 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Rope rim.
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 7;
  roundRect(ctx, 196, 196, 888, 364, 46);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(60,40,14,0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]);
  roundRect(ctx, 196, 196, 888, 364, 46);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const [x, y] of [[212, 212], [1068, 212], [212, 544], [1068, 544]]) {
    drawPostLantern(ctx, x, y, t);
  }
}

function drawPostLantern(ctx, x, y, t) {
  const flicker = 0.85 + 0.15 * Math.sin(t * 0.011 + x);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 74);
  glow.addColorStop(0, `rgba(255,190,80,${(0.5 * flicker).toFixed(3)})`);
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 78, y - 78, 156, 156);
  ctx.fillStyle = '#2a1c0e';
  roundRect(ctx, x - 11, y - 15, 22, 30, 5);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  roundRect(ctx, x - 7, y - 10, 14, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(x, y, 4.4, 0, 6.29);
  ctx.fill();
}

export function drawMaren(ctx, x, y, t, mood) {
  // Captain Maren: oilskin coat, sou'wester hat, grey braid, and a
  // expression that follows the duel (mood: -1 losing, 0 even, 1 winning).
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 0.0013) * 2);
  // Coat and shoulders.
  ctx.fillStyle = '#274b5c';
  ctx.beginPath();
  ctx.moveTo(-52, 78);
  ctx.quadraticCurveTo(-50, 22, -26, 8);
  ctx.lineTo(26, 8);
  ctx.quadraticCurveTo(50, 22, 52, 78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1c3947';
  ctx.beginPath();
  ctx.moveTo(-8, 10);
  ctx.lineTo(8, 10);
  ctx.lineTo(0, 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c8452c';
  ctx.beginPath();
  ctx.moveTo(-13, 8);
  ctx.lineTo(13, 8);
  ctx.lineTo(0, 30);
  ctx.closePath();
  ctx.fill();
  // Braid over one shoulder.
  ctx.strokeStyle = '#b9c4cc';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(30, -18);
  ctx.quadraticCurveTo(44, 16, 36, 52);
  ctx.stroke();
  ctx.strokeStyle = '#8d9aa4';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(30 + i * 2, 2 + i * 13);
    ctx.lineTo(42 - i, 8 + i * 13);
    ctx.stroke();
  }
  // Face.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.ellipse(0, -22, 27, 31, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = 'rgba(200,110,80,0.35)';
  ctx.beginPath();
  ctx.ellipse(-17, -12, 7, 4.5, 0, 0, 6.29);
  ctx.ellipse(17, -12, 7, 4.5, 0, 0, 6.29);
  ctx.fill();
  // Eyes and brows; brows tilt with the mood.
  ctx.fillStyle = '#26313a';
  ctx.beginPath();
  ctx.arc(-10, -26, 2.8, 0, 6.29);
  ctx.arc(10, -26, 2.8, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#6e7a82';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const tilt = mood * 3;
  ctx.beginPath();
  ctx.moveTo(-17, -36 + tilt);
  ctx.lineTo(-4, -34 - tilt);
  ctx.moveTo(17, -36 + tilt);
  ctx.lineTo(4, -34 - tilt);
  ctx.stroke();
  // Nose and mouth: a grin when ahead, a flat line when behind.
  ctx.strokeStyle = 'rgba(150,90,60,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1, -24);
  ctx.quadraticCurveTo(4, -17, 0, -15);
  ctx.stroke();
  ctx.strokeStyle = '#8a4a38';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (mood > 0) ctx.arc(0, -10, 10, 0.25, Math.PI - 0.25);
  else if (mood < 0) ctx.arc(0, 2, 9, Math.PI + 0.4, -0.4);
  else { ctx.moveTo(-8, -6); ctx.lineTo(8, -6); }
  ctx.stroke();
  // Sou'wester hat.
  ctx.fillStyle = '#e0a83c';
  ctx.beginPath();
  ctx.ellipse(0, -46, 46, 11, 0, 0, 6.29);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-27, -46);
  ctx.quadraticCurveTo(-24, -76, 0, -78);
  ctx.quadraticCurveTo(24, -76, 27, -46);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b57f22';
  ctx.fillRect(-27, -54, 54, 7);
  ctx.restore();
}

// ---- Suit glyphs ---------------------------------------------------------

export function drawGlyph(ctx, glyph, x, y, size, color, deep) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 40;
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (glyph === 'lantern') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    glow.addColorStop(0, 'rgba(255,205,100,0.75)');
    glow.addColorStop(1, 'rgba(255,205,100,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-27, -27, 54, 54);
    ctx.strokeStyle = deep;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, -19, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = deep;
    ctx.fillRect(-9, -17, 18, 5);
    ctx.fillRect(-9, 13, 18, 5);
    ctx.fillStyle = color;
    roundRect(ctx, -12, -12, 24, 25, 7);
    ctx.fill();
    ctx.strokeStyle = deep;
    ctx.lineWidth = 2.4;
    roundRect(ctx, -12, -12, 24, 25, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(-6, 13);
    ctx.moveTo(6, -12);
    ctx.lineTo(6, 13);
    ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.ellipse(0, 1, 4.4, 7, 0, 0, 6.29);
    ctx.fill();
  } else if (glyph === 'wave') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    for (const dy of [-11, 1, 13]) {
      ctx.beginPath();
      ctx.moveTo(-19, dy);
      ctx.quadraticCurveTo(-10, dy - 9, 0, dy);
      ctx.quadraticCurveTo(10, dy + 9, 19, dy);
      ctx.stroke();
    }
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.arc(13, -17, 3.4, 0, 6.29);
    ctx.fill();
  } else if (glyph === 'gull') {
    ctx.strokeStyle = deep;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.quadraticCurveTo(-9, -16, 0, -5);
    ctx.quadraticCurveTo(9, -16, 20, -4);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = deep;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 6, 12, 7.5, -0.15, 0, 6.29);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, 0, 5.6, 0, 6.29);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0a83c';
    ctx.beginPath();
    ctx.moveTo(17, -1);
    ctx.lineTo(25, 1.5);
    ctx.lineTo(17, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#26313a';
    ctx.beginPath();
    ctx.arc(13, -1, 1.5, 0, 6.29);
    ctx.fill();
  } else if (glyph === 'knot') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-8, 0, 11, 0, 6.29);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8, 0, 11, 0, 6.29);
    ctx.stroke();
    ctx.strokeStyle = deep;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-8, 0, 11, 0, 6.29);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8, 0, 11, 0, 6.29);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-17, 12);
    ctx.quadraticCurveTo(-22, 20, -16, 24);
    ctx.moveTo(17, 12);
    ctx.quadraticCurveTo(22, 20, 16, 24);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpecialArt(ctx, kind, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 80;
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'storm') {
    // Spiral squall cloud with a lightning bolt.
    ctx.fillStyle = '#4a3a7d';
    for (const [cx, cy, r] of [[-20, 2, 17], [0, -8, 21], [20, 2, 17], [0, 6, 19]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.29);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(215,200,255,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -2, 13, 0.4, 4.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -2, 7, 2.4, 6.4);
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(6, 12);
    ctx.lineTo(-8, 34);
    ctx.lineTo(1, 34);
    ctx.lineTo(-5, 50);
    ctx.lineTo(14, 26);
    ctx.lineTo(5, 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,255,0.85)';
    ctx.lineWidth = 3;
    for (const dx of [-26, -14, 18, 29]) {
      ctx.beginPath();
      ctx.moveTo(dx, 20);
      ctx.lineTo(dx - 5, 34);
      ctx.stroke();
    }
  } else if (kind === 'anchor') {
    ctx.strokeStyle = '#8a6a1c';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, -30, 9, 0, 6.29);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(0, 34);
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-22, -10);
    ctx.lineTo(22, -10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, 32, 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.fillStyle = '#8a6a1c';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 31, 12);
      ctx.lineTo(dir * 42, -4);
      ctx.lineTo(dir * 20, -2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,230,160,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.lineTo(-3, 30);
    ctx.stroke();
  } else if (kind === 'beacon') {
    // Mini lighthouse with twin beams.
    for (const dir of [-1, 1]) {
      const beam = ctx.createLinearGradient(0, -26, dir * 52, -26);
      beam.addColorStop(0, 'rgba(255,240,170,0.85)');
      beam.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(dir * 54, -44);
      ctx.lineTo(dir * 54, -10);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? '#f3e9d2' : '#2e8b57';
      const y = 34 - i * 18;
      ctx.beginPath();
      ctx.moveTo(-13 + i * 2, y);
      ctx.lineTo(13 - i * 2, y);
      ctx.lineTo(11 - i * 2, y - 18);
      ctx.lineTo(-11 + i * 2, y - 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#22303e';
    ctx.fillRect(-9, -34, 18, 14);
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath();
    ctx.arc(0, -27, 5.4, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#22303e';
    ctx.beginPath();
    ctx.moveTo(-12, -34);
    ctx.lineTo(12, -34);
    ctx.lineTo(0, -47);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Pip layouts for ranks 1-6, in a 3-column grid of unit cells.
const PIPS = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

export function drawCard(ctx, card, x, y, w, h, opts = {}) {
  // One card, centered at (x, y). opts: angle, lift (shadow), dim,
  // glow (legal/selected highlight), trump (gold corner ribbon).
  const { angle = 0, dim = false, glow = null, trump = false, faceDown = false } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = opts.lift ? 22 : 10;
  ctx.shadowOffsetY = opts.lift ? 12 : 5;

  if (faceDown) {
    const back = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    back.addColorStop(0, '#14425e');
    back.addColorStop(1, '#0a2a40');
    ctx.fillStyle = back;
    roundRect(ctx, -w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#ffc65c';
    ctx.lineWidth = 2;
    roundRect(ctx, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 7);
    ctx.stroke();
    // Rope-diamond pattern with a lantern at the heart.
    ctx.strokeStyle = 'rgba(140,200,220,0.35)';
    ctx.lineWidth = 1.4;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 16 - 30, -h / 2 + 8);
      ctx.lineTo(i * 16 + 30, h / 2 - 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i * 16 + 30, -h / 2 + 8);
      ctx.lineTo(i * 16 - 30, h / 2 - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#0d3249';
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.27, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = '#ffc65c';
    ctx.stroke();
    drawGlyph(ctx, 'lantern', 0, 0, w * 0.42, '#ffb84d', '#8a4d12');
    ctx.restore();
    return;
  }

  const isSpecial = card.kind !== 'suit';
  const suit = isSpecial ? null : suitOf(card.suit);
  const accent = isSpecial ? SPECIALS[card.kind].color : suit.color;
  const deep = isSpecial ? SPECIALS[card.kind].deep : suit.deep;

  // Card stock: warm cream for suit cards, tinted dusk for specials.
  const stock = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  if (isSpecial) {
    stock.addColorStop(0, '#2c2a4a');
    stock.addColorStop(1, '#1b1a33');
  } else {
    stock.addColorStop(0, '#fff8e8');
    stock.addColorStop(1, '#f3e3c2');
  }
  ctx.fillStyle = stock;
  roundRect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = deep;
  ctx.lineWidth = 2.2;
  roundRect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.4;
  roundRect(ctx, -w / 2 + 4.5, -h / 2 + 4.5, w - 9, h - 9, 7);
  ctx.stroke();

  if (trump) {
    // Gold ribbon corner marks trump-suit cards at a glance.
    ctx.fillStyle = '#ffc65c';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 30, -h / 2 + 2);
    ctx.lineTo(w / 2 - 2, -h / 2 + 2);
    ctx.lineTo(w / 2 - 2, -h / 2 + 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6e4a08';
    ctx.font = `bold ${Math.round(w * 0.13)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('★', w / 2 - 11, -h / 2 + 15);
  }

  const corner = isSpecial ? String(card.worth) : String(card.rank);
  ctx.fillStyle = isSpecial ? accent : deep;
  ctx.font = `bold ${Math.round(w * 0.3)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(corner, -w / 2 + w * 0.17, -h / 2 + h * 0.13);
  ctx.save();
  ctx.translate(w / 2 - w * 0.17, h / 2 - h * 0.13);
  ctx.rotate(Math.PI);
  ctx.fillText(corner, 0, 0);
  ctx.restore();

  if (isSpecial) {
    drawSpecialArt(ctx, card.kind, 0, -h * 0.06, w * 0.92);
    ctx.fillStyle = accent;
    ctx.font = `bold ${Math.round(w * 0.17)}px Georgia, serif`;
    ctx.fillText(SPECIALS[card.kind].name.toUpperCase(), -w * 0.07, h * 0.33);
    ctx.fillStyle = 'rgba(240,240,255,0.85)';
    ctx.font = `${Math.round(w * 0.115)}px Georgia, serif`;
    const blurb = card.kind === 'storm' ? 'wild trump' : card.kind === 'anchor' ? 'beats Storm' : 'rank 7 · reveals';
    ctx.fillText(blurb, -w * 0.07, h * 0.435);
  } else {
    // Rank pips of the suit glyph, classic card layout.
    const cells = PIPS[card.rank];
    const gx = w * 0.24;
    const gy = h * 0.19;
    for (const [cx, cy] of cells) {
      drawGlyph(ctx, suit.glyph, (cx - 1) * gx, (cy - 1) * gy - h * 0.04, w * 0.3, accent, deep);
    }
    ctx.fillStyle = deep;
    ctx.font = `bold ${Math.round(w * 0.145)}px Georgia, serif`;
    ctx.fillText(suit.name.toUpperCase(), -w * 0.08, h * 0.4);
  }

  if (dim) {
    ctx.fillStyle = 'rgba(10,20,34,0.52)';
    roundRect(ctx, -w / 2, -h / 2, w, h, 10);
    ctx.fill();
  }
  if (glow) {
    ctx.strokeStyle = glow;
    ctx.lineWidth = 3.4;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 16;
    roundRect(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 12);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

export function drawPill(ctx, x, y, w, h, fill, stroke) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.stroke();
  }
}

export function text(ctx, str, x, y, { size = 18, color = '#eaf4fb', bold = false, align = 'center', font = 'Georgia, serif', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

export { SUITS };
