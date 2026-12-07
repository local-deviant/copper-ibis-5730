// brain.mjs — AI: rekan buka ruang, lawan pressing, kiper jaga gawang.
// Setiap pemain AI punya target (pl.aiX, pl.aiY) yang diperbarui berkala,
// lalu berjalan ke target itu dengan stepPlayer. Kesulitan mengatur kecepatan
// dan ketepatan AI lawan (0 Amateur, 1 Pro, 2 Legend).

import { PITCH, clamp, dist2, norm, shootBall, passBall } from './physics.mjs';
import { TEAMS } from './teams.mjs';

const DIFF = [
  { speed: 0.8, react: 0.5, err: 26, shootRange: 320, press: 0.7 },
  { speed: 1.0, react: 0.22, err: 14, shootRange: 380, press: 1.0 },
  { speed: 1.1, react: 0.1, err: 7, shootRange: 420, press: 1.25 },
];

export function diffOf(difficulty) {
  return DIFF[difficulty] ?? DIFF[1];
}

/** Tim mana yang menguasai bola: tim pemain terdekat bola (bila dekat & pelan). */
export function ballOwnerTeam(teams, ball) {
  let best = null;
  let bestD = Infinity;
  for (let t = 0; t < 2; t++) {
    for (const pl of teams[t]) {
      const d = dist2(pl.x, pl.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
  }
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (best !== null && bestD < 28 * 28 && ballSpeed < 430) return best;
  return -1;
}

/** Pemain terdekat bola dari tim t. */
export function nearestToBall(teams, t, ball) {
  let best = null;
  let bestD = Infinity;
  for (const pl of teams[t]) {
    const d = dist2(pl.x, pl.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = pl;
    }
  }
  return best;
}

/**
 * Satu langkah AI untuk pemain `pl` (bukan pemain yang dikontrol user).
 * world: { teams, ball, match, controlled, lastTouch, dt }.
 * Mengembalikan aksi: null | { type: 'shoot'|'pass', ... } untuk pembawa bola AI.
 */
export function aiStep(pl, world) {
  const { teams, ball, match, dt } = world;
  const d = diffOf(match.difficulty);
  const t = pl.team;
  const attackDir = TEAMS[t].attackDir;
  const myGoalX = t === 0 ? PITCH.left : PITCH.right;
  const oppGoalX = t === 0 ? PITCH.right : PITCH.left;

  pl.thinkT = (pl.thinkT ?? 0) - dt;
  const owner = ballOwnerTeam(teams, ball);
  const weHaveIt = owner === t;
  const theyHaveIt = owner === 1 - t;
  const loose = owner === -1;

  // --- KIPER: jaga garis gawang, ikuti bola, maju bila bola dekat & pelan.
  if (pl.role === 'GK') {
    const ballComing =
      Math.hypot(ball.vx, ball.vy) > 320 &&
      ((t === 0 && ball.vx < 0) || (t === 1 && ball.vx > 0)) &&
      Math.abs(ball.y - PITCH.cy) < 150;
    let tx = myGoalX + attackDir * 22;
    let ty = PITCH.cy + (ball.y - PITCH.cy) * 0.42;
    const ballNear = Math.hypot(ball.x - myGoalX, ball.y - PITCH.cy) < 190;
    if (ballNear && Math.hypot(ball.vx, ball.vy) < 260) {
      tx = ball.x;
      ty = ball.y;
    }
    if (ballComing) {
      // Diving: potong jalur tembakan — dengan sedikit salah baca arah
      // (kiper bukan tembok: tembakan ke sudut jauh kadang lolos).
      tx = myGoalX + attackDir * 30;
      const err = (Math.random() * 2 - 1) * 28;
      ty = clamp(ball.y + ball.vy * 0.12 + err, PITCH.cy - 70, PITCH.cy + 70);
    }
    return { tx, ty, sprint: ballComing, action: null };
  }

  // --- Pembawa bola AI: giring, umpan bila ditekan, tembak bila dekat gawang.
  const carrier = nearestToBall(teams, t, ball);
  const iAmCarrier = carrier === pl && owner === t;
  if (iAmCarrier) {
    const distBall = Math.hypot(ball.x - pl.x, ball.y - pl.y);
    if (distBall > 30) {
      // Belum menyentuh bola: kejar dulu bolanya, jangan giring angin.
      return { tx: ball.x, ty: ball.y, sprint: true, action: null };
    }
    const distGoal = Math.hypot(oppGoalX - ball.x, PITCH.cy - ball.y);
    const presser = nearestToBall(teams, 1 - t, ball);
    const pressDist = presser ? Math.hypot(presser.x - ball.x, presser.y - ball.y) : 999;
    if (pl.thinkT <= 0) {
      pl.thinkT = d.react;
      if (distGoal < d.shootRange && Math.abs(ball.y - PITCH.cy) < 190) {
        // Bidik sudut jauh dari kiper lawan (bukan tengah yang dijaga kiper).
        const oppGk = teams[1 - t][0];
        const farSide = oppGk.y > PITCH.cy ? -1 : 1;
        const aimY = PITCH.cy + farSide * (36 + Math.random() * 10);
        return { tx: pl.x, ty: pl.y, sprint: false, action: { type: 'shoot', x: oppGoalX, y: aimY, power: 0.65 + Math.random() * 0.35 } };
      }
      if (pressDist < 80 && Math.random() < 0.85) {
        const mate = bestPassTarget(teams, t, pl);
        if (mate) {
          return { tx: pl.x, ty: pl.y, sprint: false, action: { type: 'pass', mate, power: 0.7 } };
        }
      }
    }
    // Giring ke ruang kosong: arah gawang dicampur menjauhi penekan terdekat,
    // supaya pembawa bola tidak berlari lurus ke arah penjaga.
    const gx = oppGoalX;
    const gy = PITCH.cy + (pl.y - PITCH.cy) * 0.25;
    let dx = gx - pl.x;
    let dy = gy - pl.y;
    if (presser) {
      const pd = Math.hypot(presser.x - pl.x, presser.y - pl.y);
      if (pd < 130) {
        const away = norm(pl.x - presser.x, pl.y - presser.y);
        const gl = Math.hypot(dx, dy) || 1;
        dx = dx / gl + away.x * 0.9;
        dy = dy / gl + away.y * 0.9;
      }
    }
    const dir = norm(dx, dy);
    return { tx: pl.x + dir.x * 90, ty: pl.y + dir.y * 90, sprint: distGoal > 320, action: null };
  }

  // --- Bukan pembawa bola.
  if (pl.thinkT <= 0) {
    pl.thinkT = d.react + 0.1;
    if (weHaveIt) {
      // Buka ruang: maju menyerong ke depan, jaga jarak dari pembawa bola.
      const ahead = attackDir * (60 + Math.random() * 120);
      let tx = clamp(carrier.x + ahead, PITCH.left + 40, PITCH.right - 40);
      let ty = clamp(pl.homeY + (ball.y - pl.homeY) * 0.35, PITCH.top + 30, PITCH.bottom - 30);
      if (pl.role === 'DF') {
        tx = clamp(pl.homeX + attackDir * 50, PITCH.left + 30, PITCH.right - 30);
        ty = pl.homeY;
      }
      pl.aiX = tx;
      pl.aiY = ty;
    } else if (theyHaveIt || loose) {
      // Pressing: yang terdekat mengejar bola; yang lain kembali ke posisi
      // antara bola dan gawang sendiri (goalside) / marking.
      const chaser = nearestToBall(teams, t, ball);
      if (chaser === pl) {
        const dBall = Math.hypot(ball.x - pl.x, ball.y - pl.y);
        if (dBall < 24) {
          // Jockey: tahan di sisi gawang sendiri 20px dari bola — cukup dekat
          // untuk menyentuh bola (jangkauan sentuh 27px), jangan menumpuk.
          const gx = myGoalX - ball.x;
          const gy = PITCH.cy - ball.y;
          const gl = Math.hypot(gx, gy) || 1;
          pl.aiX = ball.x + (gx / gl) * 20;
          pl.aiY = ball.y + (gy / gl) * 20;
        } else {
          pl.aiX = ball.x + ball.vx * 0.08;
          pl.aiY = ball.y + ball.vy * 0.08;
        }
      } else {
        const k = 0.45; // posisi antara bola dan gawang sendiri
        pl.aiX = clamp(ball.x + (myGoalX - ball.x) * k * 0.6, PITCH.left + 30, PITCH.right - 30);
        pl.aiY = clamp(pl.homeY * 0.5 + ball.y * 0.5, PITCH.top + 30, PITCH.bottom - 30);
      }
    } else {
      pl.aiX = pl.homeX;
      pl.aiY = pl.homeY;
    }
  }
  const sprint = theyHaveIt && nearestToBall(teams, t, ball) === pl;
  return { tx: pl.aiX ?? pl.homeX, ty: pl.aiY ?? pl.homeY, sprint, action: null };
}

/** Rekan terbaik untuk diumpan: paling searah hadap + paling maju + paling kosong. */
export function bestPassTarget(teams, t, from, dirX, dirY) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teams[t]) {
    if (mate === from) continue;
    const dx = mate.x - from.x;
    const dy = mate.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30 || dist > 520) continue;
    let score = -dist * 0.4;
    if (dirX !== undefined) {
      const dot = (dx * dirX + dy * dirY) / (dist || 1);
      score += dot * 220;
    }
    score += dx * TEAMS[t].attackDir * 0.25; // maju dihargai
    // Ruang kosong: jauh dari lawan terdekat.
    let oppD = Infinity;
    for (const opp of teams[1 - t]) {
      oppD = Math.min(oppD, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }
    score += Math.min(oppD, 160) * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Jalankan aksi AI pembawa bola (shoot/pass) terhadap bola. */
export function doAiAction(pl, ball, action) {
  if (action.type === 'shoot') {
    const dir = norm(action.x - ball.x, action.y - ball.y);
    shootBall(ball, dir.x, dir.y, action.power);
    pl.kickCooldown = 0.45;
    return 'shoot';
  }
  if (action.type === 'pass' && action.mate) {
    const err = 10;
    // Umpan memimpin lari rekan (target = posisi + sedikit ke depan).
    const tx = action.mate.x + action.mate.vx * 0.18 + (Math.random() * 2 - 1) * err;
    const ty = action.mate.y + action.mate.vy * 0.18 + (Math.random() * 2 - 1) * err;
    const dir = norm(tx - ball.x, ty - ball.y);
    passBall(ball, dir.x, dir.y, action.power ?? 0.7);
    pl.kickCooldown = 0.35;
    return 'pass';
  }
  return null;
}
