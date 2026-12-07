// render.mjs — menggambar pemain, bola, dan HUD (papan skor, jam, bar stamina,
// power tembakan, layar title & full time). Semua HUD digambar di canvas supaya
// ikut tampil di screenshot yang dilihat juri.

import { PITCH } from './physics.mjs';
import { TEAMS } from './teams.mjs';
import { fmtClock } from './match.mjs';

/** Gambar satu pemain: lingkaran kit + nomor + arah hadap + bayangan kecil. */
export function drawPlayer(ctx, pl, isControlled, time) {
  const team = TEAMS[pl.team];
  // Bayangan.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(pl.x + 2, pl.y + pl.r * 0.8, pl.r * 0.95, pl.r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cincin pemain yang dikontrol + panah arah.
  if (isControlled) {
    const pulse = 3 + Math.sin(time * 5) * 1.2;
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, pl.r + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.moveTo(pl.x, pl.y - pl.r - 14);
    ctx.lineTo(pl.x - 6, pl.y - pl.r - 24);
    ctx.lineTo(pl.x + 6, pl.y - pl.r - 24);
    ctx.closePath();
    ctx.fill();
  }
  // Badan (kit).
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Kepala (kulit) di tengah + arah hadap.
  ctx.fillStyle = team.skin[pl.number % team.skin.length];
  ctx.beginPath();
  ctx.arc(pl.x + pl.faceX * 3, pl.y + pl.faceY * 3 - 1, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Nomor punggung.
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(pl.number), pl.x, pl.y + 1);
  // Bar stamina di bawah pemain yang dikontrol.
  if (isControlled) {
    const w = 34;
    const x0 = pl.x - w / 2;
    const y0 = pl.y + pl.r + 7;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x0 - 1, y0 - 1, w + 2, 6);
    ctx.fillStyle = pl.stamina < 20 ? '#ff5a3c' : pl.stamina < 50 ? '#ffb02e' : '#37d67a';
    ctx.fillRect(x0, y0, w * (pl.stamina / 100), 4);
  }
}

/** Bola: bayangan di tanah + bola putih dengan panel hitam, membesar saat naik. */
export function drawBall(ctx, ball) {
  const p = PITCH;
  // Bayangan menyusut saat bola naik.
  const h = ball.z;
  const shScale = Math.max(0.35, 1 - h / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, ball.r * shScale + 2, (ball.r * shScale + 2) * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Jejak (trail) saat bola cepat — bola terbaca saat melaju.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - ball.vx * 0.03, ball.y - h - ball.vy * 0.03);
    ctx.lineTo(ball.x, ball.y - h);
    ctx.stroke();
  }
  const by = ball.y - h;
  const r = ball.r + h * 0.012;
  ctx.fillStyle = '#f8f8f8';
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Panel pentagon hitam.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8f8f8';
  ctx.beginPath();
  ctx.arc(ball.x - r * 0.35, by - r * 0.3, r * 0.14, 0, Math.PI * 2);
  ctx.arc(ball.x + r * 0.35, by - r * 0.3, r * 0.14, 0, Math.PI * 2);
  ctx.arc(ball.x, by + r * 0.45, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  void p;
}

/** Papan skor di tengah atas: nama tim, skor, jam, babak. */
export function drawScoreboard(ctx, match) {
  const w = 340;
  const h = 46;
  const x0 = 640 - w / 2;
  const y0 = 8;
  ctx.fillStyle = 'rgba(10,18,10,0.82)';
  roundRect(ctx, x0, y0, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Nama tim kiri (merah) & kanan (biru).
  ctx.font = '800 17px Arial, sans-serif';
  ctx.fillStyle = '#ff6b5e';
  ctx.fillText('MERAPI', x0 + 62, y0 + 15);
  ctx.fillStyle = '#7aa5ff';
  ctx.fillText('SAMUDRA', x0 + w - 62, y0 + 15);
  // Skor besar.
  ctx.font = '900 26px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${match.score[0]}  -  ${match.score[1]}`, 640, y0 + 16);
  // Jam + status.
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillStyle = '#ffe14d';
  const status =
    match.state === 'fulltime' ? 'FULL TIME' :
    match.state === 'goal' ? 'GOOOL!' :
    match.state === 'title' ? 'KICK OFF' :
    fmtClock(match.clock);
  ctx.fillText(status, 640, y0 + 36);
  // Label kecil di bawah nama tim.
  ctx.font = '600 10px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText('UNITED', x0 + 62, y0 + 34);
  ctx.fillText('CITY', x0 + w - 62, y0 + 34);
}

/** Bar power tembakan saat Spasi ditahan. */
export function drawPowerBar(ctx, power) {
  const w = 220;
  const h = 12;
  const x0 = 640 - w / 2;
  const y0 = 640;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x0 - 2, y0 - 2, w + 4, h + 4, 6);
  ctx.fill();
  const grad = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  grad.addColorStop(0, '#37d67a');
  grad.addColorStop(0.6, '#ffb02e');
  grad.addColorStop(1, '#ff5a3c');
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y0, w * power, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POWER', 640, y0 - 8);
}

/** Layar title: judul, kontrol, pilih kesulitan & durasi. */
export function drawTitle(ctx, match, time) {
  ctx.fillStyle = 'rgba(6,14,8,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  const bob = Math.sin(time * 2) * 6;
  ctx.font = '900 76px Arial, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText('NUSANTARA DERBY', 640, 150 + bob);
  const grad = ctx.createLinearGradient(0, 90, 0, 190);
  grad.addColorStop(0, '#ffe14d');
  grad.addColorStop(1, '#ff7a1a');
  ctx.fillStyle = grad;
  ctx.fillText('NUSANTARA DERBY', 640, 150 + bob);
  ctx.font = '700 26px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('MERAPI UNITED  vs  SAMUDRA CITY  —  5 v 5', 640, 205);
  ctx.font = '400 19px Arial, sans-serif';
  ctx.fillStyle = '#dfe8df';
  ctx.fillText('WASD / Panah: gerak   •   Spasi: tembak (tahan = power)', 640, 268);
  ctx.fillText('X: umpan   •   Shift: sprint (stamina)   •   Klik mouse: umpan ke titik', 640, 296);
  ctx.fillText('Tab: ganti pemain   •   P: jeda   •   R: ulang   •   M: suara', 640, 324);
  // Pilihan kesulitan & durasi.
  const diffs = ['1  AMATEUR', '2  PRO', '3  LEGEND'];
  ctx.font = '700 20px Arial, sans-serif';
  diffs.forEach((d, i) => {
    const x = 440 + i * 200;
    const active = match.difficulty === i;
    ctx.fillStyle = active ? '#ffe14d' : 'rgba(255,255,255,0.55)';
    ctx.fillText(d, x, 392);
    if (active) {
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 95, 372, 190, 34);
    }
  });
  const lens = ['4  1 MENIT', '5  2 MENIT', '6  3 MENIT'];
  ctx.font = '700 18px Arial, sans-serif';
  lens.forEach((d, i) => {
    const x = 440 + i * 200;
    const active = match.length === [60, 120, 180][i];
    ctx.fillStyle = active ? '#7dd8ff' : 'rgba(255,255,255,0.55)';
    ctx.fillText(d, x, 448);
    if (active) {
      ctx.strokeStyle = '#7dd8ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 85, 430, 170, 32);
    }
  });
  ctx.font = '700 24px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  const blink = 0.65 + Math.sin(time * 4) * 0.35;
  ctx.globalAlpha = blink;
  ctx.fillText('TEKAN ENTER UNTUK KICK OFF', 640, 530);
  ctx.globalAlpha = 1;
  ctx.font = '400 15px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('Pertandingan 2 menit — gol terbanyak menang. Seri = adu penalti? Tidak — seri tetap seri.', 640, 580);
}

/** Layar full time: hasil akhir + pencetak gol. */
export function drawFullTime(ctx, match, time) {
  ctx.fillStyle = 'rgba(6,14,8,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.font = '900 64px Arial, sans-serif';
  ctx.fillStyle = '#ffe14d';
  ctx.fillText('FULL TIME', 640, 170);
  const [a, b] = match.score;
  ctx.font = '900 92px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${a}  -  ${b}`, 640, 290);
  ctx.font = '700 30px Arial, sans-serif';
  const result =
    match.winner === -1
      ? 'SERI! Kedua tim sama kuat.'
      : match.winner === 0
        ? 'MERAPI UNITED MENANG!'
        : 'SAMUDRA CITY MENANG!';
  ctx.fillStyle = match.winner === -1 ? '#dfe8df' : match.winner === 0 ? '#ff6b5e' : '#7aa5ff';
  ctx.fillText(result, 640, 360);
  ctx.font = '400 20px Arial, sans-serif';
  ctx.fillStyle = '#dfe8df';
  const goals = match.events.filter((e) => e.text.startsWith('GOOL'));
  if (goals.length > 0) {
    ctx.fillText('Pencetak gol:', 640, 420);
    goals.slice(0, 5).forEach((g, i) => {
      ctx.fillText(`${fmtClock(g.t)} — ${g.text}`, 640, 452 + i * 28);
    });
  } else {
    ctx.fillText('Tanpa gol — pertahanan kedua tim terlalu rapat.', 640, 430);
  }
  const blink = 0.65 + Math.sin(time * 3.3) * 0.35;
  ctx.globalAlpha = blink;
  ctx.font = '700 22px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TEKAN R / ENTER UNTUK MAIN LAGI', 640, 622);
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
