// pitch.mjs — menggambar lapangan: rumput belang, garis, kotak penalti,
// lingkaran tengah, dan gawang (jaring + tiang). Tanpa aset luar.

import { PITCH } from './physics.mjs';

export function drawPitch(ctx) {
  const p = PITCH;
  // Rumput: belang vertikal.
  const stripes = 10;
  const w = (p.right - p.left) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(p.left + i * w, p.top, w + 1, p.bottom - p.top);
  }
  // Bingkai luar lapangan.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(p.left, p.top, p.right - p.left, p.bottom - p.top);
  // Garis tengah + lingkaran tengah + titik tengah.
  ctx.beginPath();
  ctx.moveTo(p.cx, p.top);
  ctx.lineTo(p.cx, p.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.cx, p.cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(p.cx, p.cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Kotak penalti + kotak gawang + titik penalti, kiri & kanan.
  for (const side of [0, 1]) {
    const dir = side === 0 ? 1 : -1;
    const gx = side === 0 ? p.left : p.right;
    ctx.strokeRect(
      side === 0 ? p.left : p.right - 150,
      p.cy - 130,
      150,
      260,
    );
    ctx.strokeRect(
      side === 0 ? p.left : p.right - 62,
      p.cy - 78,
      62,
      156,
    );
    ctx.beginPath();
    ctx.arc(gx + dir * 104, p.cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Busur penalti.
    ctx.beginPath();
    ctx.arc(gx + dir * 104, p.cy, 58, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Titik sudut (corner arcs).
    for (const cy of [p.top, p.bottom]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawGoals(ctx) {
  const p = PITCH;
  for (const side of [0, 1]) {
    const gx = side === 0 ? p.left : p.right;
    const dir = side === 0 ? -1 : 1;
    // Jaring: kotak di luar garis.
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(
      side === 0 ? gx - p.goalDepth : gx,
      p.cy - p.goalHalf,
      p.goalDepth,
      p.goalHalf * 2,
    );
    // Garis jaring (kotak-kotak).
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = p.cy - p.goalHalf + (i * p.goalHalf * 2) / 4;
      ctx.beginPath();
      ctx.moveTo(side === 0 ? gx - p.goalDepth : gx, y);
      ctx.lineTo(side === 0 ? gx : gx + p.goalDepth, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 2; i++) {
      const x = (side === 0 ? gx - p.goalDepth : gx) + dir * (i * p.goalDepth) / 2;
      ctx.beginPath();
      ctx.moveTo(x, p.cy - p.goalHalf);
      ctx.lineTo(x, p.cy + p.goalHalf);
      ctx.stroke();
    }
    // Tiang + mistar.
    ctx.fillStyle = '#ffffff';
    for (const gy of [p.cy - p.goalHalf, p.cy + p.goalHalf]) {
      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(gx - 2, p.cy - p.goalHalf, 4, p.goalHalf * 2);
  }
}
