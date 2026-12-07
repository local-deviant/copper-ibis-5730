// crowd.mjs — tribun penonton, confetti gol, dan banner selebrasi.
// Penonton = titik-titik berwarna yang duduk di tribun atas & bawah; saat gol
// mereka melompat (jump) dan confetti jatuh di atas lapangan.

import { PITCH } from './physics.mjs';

// Seeded RNG supaya tribun deterministik (screenshot yang sama tiap run).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#f5d76e', '#e74c3c', '#3498db', '#ecf0f1', '#9b59b6', '#e67e22', '#1abc9c', '#fd79a8'];

export function makeCrowd() {
  const rnd = mulberry32(20261207);
  const dots = [];
  // Tribun atas (y 8..58) & bawah (y 664..712), dua baris tiap tribun.
  for (const band of [{ y0: 10, y1: 56 }, { y0: 664, y1: 710 }]) {
    for (let x = 24; x < 1256; x += 13) {
      for (let y = band.y0; y <= band.y1; y += 15) {
        dots.push({
          x: x + (rnd() - 0.5) * 6,
          y: y + (rnd() - 0.5) * 5,
          color: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          phase: rnd() * Math.PI * 2,
          jump: 0, // 0..1 — seberapa melompat (naik saat gol)
        });
      }
    }
  }
  return { dots, confetti: [], excitement: 0 };
}

export function burstConfetti(crowd, teamColor) {
  const rnd = Math.random;
  for (let i = 0; i < 160; i++) {
    crowd.confetti.push({
      x: 320 + rnd() * 640,
      y: -10 - rnd() * 120,
      vx: (rnd() - 0.5) * 60,
      vy: 90 + rnd() * 160,
      size: 4 + rnd() * 6,
      color: [teamColor, '#f5d76e', '#ffffff', '#2ecc71'][i % 4],
      rot: rnd() * Math.PI,
      vr: (rnd() - 0.5) * 8,
      life: 2.6,
    });
  }
  crowd.excitement = 1;
}

export function stepCrowd(crowd, dt, celebrating) {
  const target = celebrating ? 1 : 0.12;
  crowd.excitement += (target - crowd.excitement) * Math.min(1, 3 * dt);
  for (const d of crowd.dots) {
    d.jump = crowd.excitement;
  }
  for (const c of crowd.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    c.life -= dt;
  }
  crowd.confetti = crowd.confetti.filter((c) => c.life > 0 && c.y < 730);
}

export function drawCrowd(ctx, crowd, time) {
  // Tribun: latar tribun gelap.
  ctx.fillStyle = '#1d2b1d';
  ctx.fillRect(8, 4, 1264, 58);
  ctx.fillRect(8, 658, 1264, 58);
  for (const d of crowd.dots) {
    const bounce = Math.sin(time * 6 + d.phase) * 3.2 * d.jump;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawConfetti(ctx, crowd) {
  for (const c of crowd.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Banner besar di tengah layar (GOOOL! / FULL TIME / dll). */
export function drawBanner(ctx, lines, sub, progress) {
  // progress 0..1: pop-in dengan scale.
  const s = 1 + 0.25 * Math.max(0, 1 - progress * 4);
  ctx.save();
  ctx.translate(640, 330);
  ctx.scale(s, s);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 84px Arial, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(lines, 0, 0);
  const grad = ctx.createLinearGradient(0, -50, 0, 50);
  grad.addColorStop(0, '#ffe14d');
  grad.addColorStop(1, '#ff7a1a');
  ctx.fillStyle = grad;
  ctx.fillText(lines, 0, 0);
  if (sub) {
    ctx.font = '700 30px Arial, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(sub, 0, 62);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub, 0, 62);
  }
  ctx.restore();
}
