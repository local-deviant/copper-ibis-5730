// physics.mjs — vektor, gerak bola & pemain, tabrakan, gesekan, gawang.
// Murni logika (tanpa DOM/canvas) supaya bisa diuji langsung dari Node.
// Semua jarak dalam piksel canvas 1280x720, waktu dalam detik.

export const PITCH = {
  left: 70,
  right: 1210,
  top: 70,
  bottom: 650,
  cx: 640,
  cy: 360,
  goalHalf: 56, // setengah lebar mulut gawang
  goalDepth: 26, // kedalaman gawang (di luar garis)
  postRadius: 5,
  crossbarZ: 46, // bola di atas ini melayang lewat mistar (tidak gol)
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist2(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function len(x, y) {
  return Math.hypot(x, y);
}

export function norm(x, y) {
  const l = Math.hypot(x, y);
  if (l < 1e-9) return { x: 0, y: 0 };
  return { x: x / l, y: y / l };
}

/** Bola: { x, y, z, vx, vy, vz, r } — z = ketinggian, vz = kecepatan vertikal. */
export function makeBall() {
  return { x: PITCH.cx, y: PITCH.cy, z: 0, vx: 0, vy: 0, vz: 0, r: 8 };
}

/** Gesekan rumput + gravitasi bola; dt detik. */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 520 * dt; // gravitasi
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -90 ? -ball.vz * 0.42 : 0; // pantulan kecil
    }
  }
  // Gesekan: bola di udara hampir tanpa gesekan, di tanah melambat.
  const k = ball.z > 1 ? 0.25 : 1.35;
  const f = Math.exp(-k * dt);
  ball.vx *= f;
  ball.vy *= f;
  if (Math.abs(ball.vx) < 1.5) ball.vx = 0;
  if (Math.abs(ball.vy) < 1.5) ball.vy = 0;
}

/**
 * Pantul bola pada dinding lapangan. Mengembalikan 'goal-left' / 'goal-right'
 * bila bola masuk gawang (melewati garis di dalam mulut & di bawah mistar),
 * 'post' bila kena tiang, selain itu null.
 */
export function bounceWalls(ball) {
  const p = PITCH;
  const inMouth = Math.abs(ball.y - p.cy) < p.goalHalf - ball.r;
  const underBar = ball.z < p.crossbarZ;
  const fence = p.goalDepth + 34; // pagar di belakang gawang
  // Garis gawang kiri: gol hanya saat bola melintas ke luar (vx<0), di mulut, di bawah mistar.
  if (ball.x - ball.r < p.left) {
    if (inMouth && underBar && ball.vx < 0) return 'goal-left';
    if (!inMouth) {
      ball.x = p.left + ball.r;
      ball.vx = Math.abs(ball.vx) * 0.82;
    }
  }
  if (ball.x + ball.r > p.right) {
    if (inMouth && underBar && ball.vx > 0) return 'goal-right';
    if (!inMouth) {
      ball.x = p.right - ball.r;
      ball.vx = -Math.abs(ball.vx) * 0.82;
    }
  }
  if (ball.y - ball.r < p.top) {
    ball.y = p.top + ball.r;
    ball.vy = Math.abs(ball.vy) * 0.82;
  }
  if (ball.y + ball.r > p.bottom) {
    ball.y = p.bottom - ball.r;
    ball.vy = -Math.abs(ball.vy) * 0.82;
  }
  // Bola di belakang garis gawang (tembakan melayang di atas mistar / masuk jaring):
  // pantulkan di pagar belakang supaya kembali ke lapangan.
  if (ball.x < p.left - fence) {
    ball.x = p.left - fence;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > p.right + fence) {
    ball.x = p.right + fence;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  return null;
}

/** Pantul bola pada tiang gawang (dua lingkaran kecil di ujung mulut). */
export function bouncePosts(ball) {
  const p = PITCH;
  let hit = false;
  for (const gx of [p.left, p.right]) {
    for (const gy of [p.cy - p.goalHalf, p.cy + p.goalHalf]) {
      const dx = ball.x - gx;
      const dy = ball.y - gy;
      const d = Math.hypot(dx, dy);
      const min = ball.r + p.postRadius;
      if (d > 0.001 && d < min && ball.z < p.crossbarZ) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = gx + nx * min;
        ball.y = gy + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.7 * dot * nx;
          ball.vy -= 1.7 * dot * ny;
        }
        hit = true;
      }
    }
  }
  return hit;
}

/** Pemain: { x, y, vx, vy, r, speed, stamina, ... } */
export function makePlayer(x, y, team, role, number) {
  return {
    x, y, vx: 0, vy: 0, r: 13,
    team, role, number,
    speed: role === 'GK' ? 205 : 232,
    stamina: 100,
    sprinting: false,
    faceX: team === 0 ? 1 : -1, // arah hadap (0 = menyerang kanan, 1 = kiri)
    faceY: 0,
    kickCooldown: 0,
    hasBall: false,
  };
}

/** Gerak pemain menuju input arah (dx,dy ternormalisasi) dengan sprint & stamina. */
export function stepPlayer(pl, dx, dy, sprint, dt) {
  const wantSprint = sprint && pl.stamina > 4 && (dx !== 0 || dy !== 0);
  if (wantSprint) {
    pl.stamina = Math.max(0, pl.stamina - 26 * dt);
  } else {
    pl.stamina = Math.min(100, pl.stamina + 13 * dt);
  }
  const tired = pl.stamina < 18;
  let sp = pl.speed * (wantSprint ? 1.38 : 1) * (tired ? 0.82 : 1);
  pl.sprinting = wantSprint;
  const l = Math.hypot(dx, dy);
  if (l > 0.01) {
    const nx = dx / l;
    const ny = dy / l;
    pl.vx += (nx * sp - pl.vx) * Math.min(1, 12 * dt);
    pl.vy += (ny * sp - pl.vy) * Math.min(1, 12 * dt);
    pl.faceX = nx;
    pl.faceY = ny;
  } else {
    pl.vx *= Math.exp(-9 * dt);
    pl.vy *= Math.exp(-9 * dt);
  }
  pl.x = clamp(pl.x + pl.vx * dt, PITCH.left + pl.r, PITCH.right - pl.r);
  pl.y = clamp(pl.y + pl.vy * dt, PITCH.top + pl.r, PITCH.bottom - pl.r);
  if (pl.kickCooldown > 0) pl.kickCooldown -= dt;
}

/** Dorong dua pemain supaya tidak saling tumpuk. */
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = a.r + b.r - 2;
  if (d > 0.001 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
  }
}

/**
 * Sentuhan pemain ke bola: bila bola pelan & dekat, bola "menempel" di kaki
 * (dribble). Mengembalikan true bila pemain kini menguasai bola.
 */
export function touchBall(pl, ball, dt) {
  const d = Math.hypot(ball.x - pl.x, ball.y - pl.y);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ball.z < 26 && d < pl.r + ball.r + 6 && ballSpeed < 420) {
    // Bola pelan: tempel di depan pemain searah hadap.
    const fx = pl.faceX;
    const fy = pl.faceY;
    const tx = pl.x + fx * (pl.r + ball.r - 2);
    const ty = pl.y + fy * (pl.r + ball.r - 2);
    ball.x += (tx - ball.x) * Math.min(1, 14 * dt);
    ball.y += (ty - ball.y) * Math.min(1, 14 * dt);
    ball.vx = pl.vx * 0.92;
    ball.vy = pl.vy * 0.92;
    pl.hasBall = true;
    return true;
  }
  // Bola cepat: pantulkan sedikit (kontrol) atau biarkan lewat.
  if (ball.z < 26 && d < pl.r + ball.r) {
    const nx = (ball.x - pl.x) / (d || 1);
    const ny = (ball.y - pl.y) / (d || 1);
    ball.x = pl.x + nx * (pl.r + ball.r);
    ball.y = pl.y + ny * (pl.r + ball.r);
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= 1.35 * dot * nx;
      ball.vy -= 1.35 * dot * ny;
    }
    pl.hasBall = false;
    return false;
  }
  pl.hasBall = false;
  return false;
}

/** Tendangan: arah (nx,ny) ternormalisasi, power 0..1. Bola naik bila power besar. */
export function shootBall(ball, nx, ny, power) {
  const p = 0.35 + 0.65 * clamp(power, 0, 1);
  const speed = 330 + 620 * p;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = 60 + 260 * p * p; // tembakan keras naik melengkung
  ball.z = Math.max(ball.z, 2);
}

/** Umpan: cepat, mendatar, ke arah (nx,ny). */
export function passBall(ball, nx, ny, power) {
  const speed = 300 + 260 * clamp(power, 0, 1);
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = 0;
}
