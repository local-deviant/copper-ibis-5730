// shots.mjs — state deterministik untuk screenshot (?shot=kickoff|play|goal|fulltime).
// Semua posisi & skor ditulis tetap (tanpa Math.random) supaya screenshot yang
// sama diambil dua kali hasilnya identik. Dipakai tests/browser.mjs.

import { PITCH } from './physics.mjs';
import { TEAMS } from './teams.mjs';
import { mulberry32, burstConfetti } from './crowd.mjs';

function setPlayer(pl, x, y, faceX, faceY, stamina) {
  pl.x = x;
  pl.y = y;
  pl.vx = 0;
  pl.vy = 0;
  pl.faceX = faceX;
  pl.faceY = faceY ?? 0;
  if (stamina !== undefined) pl.stamina = stamina;
  pl.hasBall = false;
}

export function applyShot(world, name) {
  const { teams, ball, match, crowd } = world;
  // Reset skor & jam dulu; tiap shot mengatur sendiri.
  match.score = [0, 0];
  match.clock = 0;
  match.goalTeam = -1;
  match.events = [];
  crowd.confetti = [];
  crowd.excitement = 0.12;

  if (name === 'kickoff') {
    match.state = 'kickoff';
    match.stateT = 0.4;
    match.length = 120;
    match.difficulty = 1;
    // Formasi kickoff: tim 0 (MERAPI) pegang bola di tengah.
    const spots = [
      // tim 0
      [[112, 360], [300, 250], [410, 470], [614, 330], [640, 360]],
      // tim 1
      [[1168, 360], [980, 470], [870, 250], [866, 390], [830, 360]],
    ];
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < 5; i++) {
        setPlayer(teams[t][i], spots[t][i][0], spots[t][i][1], TEAMS[t].attackDir, 0);
      }
    }
    ball.x = PITCH.cx;
    ball.y = PITCH.cy;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    world.controlled = teams[0][4];
    return true;
  }

  if (name === 'play') {
    match.state = 'play';
    match.stateT = 0;
    match.clock = 72; // 1:12
    match.score = [1, 0];
    match.length = 120;
    match.difficulty = 1;
    // Laga hidup: MERAPI menyerang ke kanan, bola di kaki striker, bek lawan pressing.
    setPlayer(teams[0][0], 122, 352, 1, 0); // GK
    setPlayer(teams[0][1], 420, 210, 1, 0.2);
    setPlayer(teams[0][2], 560, 520, 1, -0.2);
    setPlayer(teams[0][3], 760, 250, 1, 0.1);
    setPlayer(teams[0][4], 880, 380, 1, 0, 62); // striker, stamina 62, sprint
    teams[0][4].sprinting = true;
    setPlayer(teams[1][0], 1150, 330, -1, 0); // GK lawan
    setPlayer(teams[1][1], 920, 330, -1, 0); // bek pressing
    setPlayer(teams[1][2], 700, 470, -1, -0.2);
    setPlayer(teams[1][3], 640, 180, -1, 0.2);
    setPlayer(teams[1][4], 980, 500, -1, 0);
    ball.x = 898;
    ball.y = 386;
    ball.z = 0;
    ball.vx = 130;
    ball.vy = 26;
    ball.vz = 0;
    world.controlled = teams[0][4];
    return true;
  }

  if (name === 'goal') {
    match.state = 'goal';
    match.stateT = 1.1; // banner sudah pop, confetti jatuh
    match.clock = 98; // 1:38
    match.score = [2, 1];
    match.goalTeam = 0;
    match.goalScorer = 'MERAPI #9';
    match.length = 120;
    match.difficulty = 1;
    match.events = [
      { t: 34, text: 'GOOL! MERAPI #9' },
      { t: 61, text: 'GOOL! SAMUDRA #7' },
      { t: 98, text: 'GOOL! MERAPI #9' },
    ];
    // Bola di dalam gawang kanan, pemain MERAPI selebrasi di dekatnya.
    setPlayer(teams[0][0], 200, 360, 1, 0);
    setPlayer(teams[0][1], 900, 300, 1, 0);
    setPlayer(teams[0][2], 980, 480, 1, -0.3);
    setPlayer(teams[0][3], 1060, 250, 1, 0.3);
    setPlayer(teams[0][4], 1120, 360, 1, 0);
    setPlayer(teams[1][0], 1180, 430, -1, 0);
    setPlayer(teams[1][1], 1000, 380, -1, 0);
    setPlayer(teams[1][2], 850, 200, -1, 0);
    setPlayer(teams[1][3], 760, 540, -1, 0);
    setPlayer(teams[1][4], 900, 560, -1, 0);
    ball.x = PITCH.right + 14;
    ball.y = PITCH.cy + 8;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    world.controlled = teams[0][4];
    // Confetti deterministik (seed tetap) + crowd melompat.
    crowd.excitement = 1;
    const rnd = mulberry32(777);
    for (let i = 0; i < 120; i++) {
      crowd.confetti.push({
        x: 320 + rnd() * 640,
        y: 40 + rnd() * 320,
        vx: (rnd() - 0.5) * 60,
        vy: 90 + rnd() * 160,
        size: 4 + rnd() * 6,
        color: ['#d92626', '#f5d76e', '#ffffff', '#2ecc71'][i % 4],
        rot: rnd() * Math.PI,
        vr: (rnd() - 0.5) * 8,
        life: 2.6,
      });
    }
    void burstConfetti;
    return true;
  }

  if (name === 'fulltime') {
    match.state = 'fulltime';
    match.stateT = 0;
    match.clock = 120;
    match.score = [3, 2];
    match.winner = 0;
    match.length = 120;
    match.difficulty = 1;
    match.events = [
      { t: 22, text: 'GOOL! MERAPI #9' },
      { t: 48, text: 'GOOL! SAMUDRA #7' },
      { t: 71, text: 'GOOL! MERAPI #8' },
      { t: 95, text: 'GOOL! SAMUDRA #9' },
      { t: 112, text: 'GOOL! MERAPI #9' },
    ];
    const spots = [
      [[112, 360], [300, 250], [410, 470], [614, 330], [640, 360]],
      [[1168, 360], [980, 470], [870, 250], [866, 390], [830, 360]],
    ];
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < 5; i++) {
        setPlayer(teams[t][i], spots[t][i][0], spots[t][i][1], TEAMS[t].attackDir, 0);
      }
    }
    ball.x = PITCH.cx;
    ball.y = PITCH.cy;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    world.controlled = teams[0][4];
    return true;
  }

  return false;
}
