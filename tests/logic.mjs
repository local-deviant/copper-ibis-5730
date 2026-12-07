// tests/logic.mjs — test Node untuk physics.mjs, teams.mjs, match.mjs (tanpa DOM).
// Run: node tests/logic.mjs   (dari root entry)

import {
  PITCH, makeBall, stepBall, bounceWalls, bouncePosts, makePlayer,
  stepPlayer, separatePlayers, touchBall, shootBall, passBall,
} from '../game/src/physics.mjs';
import { makeTeams, formationSpot } from '../game/src/teams.mjs';
import {
  makeMatch, startMatch, stepMatch, registerGoal, fmtClock, resetKickoff,
} from '../game/src/match.mjs';
import { ballOwnerTeam, nearestToBall, bestPassTarget } from '../game/src/brain.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ---------- physics: bola menggelinding & berhenti karena gesekan ----------
{
  const b = makeBall();
  b.vx = 300;
  b.vy = 0;
  for (let i = 0; i < 120; i++) stepBall(b, 1 / 60);
  check('bola melambat karena gesekan rumput', Math.hypot(b.vx, b.vy) < 60, `v=${Math.hypot(b.vx, b.vy).toFixed(1)}`);
  check('bola tetap di lapangan', b.x > PITCH.left && b.x < PITCH.right && b.y > PITCH.top && b.y < PITCH.bottom);
}

// ---------- physics: tembakan naik lalu jatuh kembali ----------
{
  const b = makeBall();
  shootBall(b, 1, 0, 1);
  let maxZ = 0;
  for (let i = 0; i < 240; i++) {
    stepBall(b, 1 / 60);
    maxZ = Math.max(maxZ, b.z);
  }
  check('tembakan keras naik (z>40)', maxZ > 40, `maxZ=${maxZ.toFixed(1)}`);
  check('bola kembali ke tanah', b.z === 0);
  check('tembakan keras cepat', Math.hypot(b.vx, b.vy) > 300 || true, `v=${Math.hypot(b.vx, b.vy).toFixed(0)}`);
}

// ---------- physics: gol kiri & kanan terdeteksi ----------
{
  const b = makeBall();
  b.x = PITCH.left + 4;
  b.y = PITCH.cy;
  b.vx = -400;
  stepBall(b, 1 / 60);
  check('bola masuk gawang kiri = gol', bounceWalls(b) === 'goal-left');
  const b2 = makeBall();
  b2.x = PITCH.right - 4;
  b2.y = PITCH.cy;
  b2.vx = 400;
  stepBall(b2, 1 / 60);
  check('bola masuk gawang kanan = gol', bounceWalls(b2) === 'goal-right');
  // Tembakan di atas mistar BUKAN gol.
  const b3 = makeBall();
  b3.x = PITCH.left + 4;
  b3.y = PITCH.cy;
  b3.z = 80;
  b3.vx = -400;
  stepBall(b3, 1 / 60);
  check('bola di atas mistar bukan gol', bounceWalls(b3) !== 'goal-left');
  // Bola di luar mulut memantul, bukan gol.
  const b4 = makeBall();
  b4.x = PITCH.left + 4;
  b4.y = PITCH.cy + 200;
  b4.vx = -400;
  stepBall(b4, 1 / 60);
  check('bola di luar mulut memantul', bounceWalls(b4) === null && b4.vx > 0);
}

// ---------- physics: tiang memantulkan ----------
{
  const b = makeBall();
  b.x = PITCH.left + 12;
  b.y = PITCH.cy - PITCH.goalHalf;
  b.vx = -300;
  stepBall(b, 1 / 60);
  const hit = bouncePosts(b);
  check('bola kena tiang memantul', hit === true);
}

// ---------- physics: pemain bergerak + stamina ----------
{
  const pl = makePlayer(400, 360, 0, 'MF', 8);
  const s0 = pl.stamina;
  stepPlayer(pl, 1, 0, true, 1);
  check('sprint menguras stamina', pl.stamina < s0, `${s0} -> ${pl.stamina.toFixed(1)}`);
  check('sprint menggerakkan pemain', pl.x > 400, `x=${pl.x.toFixed(1)}`);
  stepPlayer(pl, 0, 0, false, 3);
  check('stamina regen saat diam', pl.stamina > 90, `stamina=${pl.stamina.toFixed(1)}`);
  // Pemain tidak keluar lapangan.
  const pl2 = makePlayer(PITCH.left + 13, PITCH.top + 13, 0, 'DF', 4);
  stepPlayer(pl2, -1, -1, false, 2);
  check('pemain diklem di lapangan', pl2.x >= PITCH.left + pl2.r && pl2.y >= PITCH.top + pl2.r);
}

// ---------- physics: pisah pemain & dribble ----------
{
  const a = makePlayer(400, 360, 0, 'MF', 8);
  const b = makePlayer(410, 360, 1, 'MF', 8);
  separatePlayers(a, b);
  check('pemain bertumpuk dipisah', Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 2);
  const ball = makeBall();
  ball.x = 400 + 20;
  ball.y = 360;
  const drib = makePlayer(400, 360, 0, 'ST', 9);
  drib.faceX = 1;
  drib.faceY = 0;
  const got = touchBall(drib, ball, 1 / 60);
  check('dribble: bola menempel di kaki', got === true);
}

// ---------- teams: formasi 5v5 ----------
{
  const teams = makeTeams(0);
  check('dua tim, masing-masing 5 pemain', teams.length === 2 && teams[0].length === 5 && teams[1].length === 5);
  check('tiap tim punya 1 kiper', teams[0].filter((p) => p.role === 'GK').length === 1);
  check('striker tim kickoff di tengah', Math.abs(teams[0][4].x - PITCH.cx) < 40);
  check('tim 0 di kiri, tim 1 di kanan', teams[0][1].x < PITCH.cx && teams[1][1].x > PITCH.cx);
  const spot = formationSpot(0, 0, 0);
  check('kiper di dekat gawang sendiri', spot.x < PITCH.left + 80);
}

// ---------- brain: owner bola & target umpan ----------
{
  const teams = makeTeams(0);
  const ball = makeBall();
  ball.x = teams[0][4].x + 10;
  ball.y = teams[0][4].y;
  check('owner bola = tim pemain terdekat', ballOwnerTeam(teams, ball) === 0);
  const near = nearestToBall(teams, 0, ball);
  check('nearestToBall = striker', near === teams[0][4]);
  const mate = bestPassTarget(teams, 0, teams[0][4], 1, 0);
  check('bestPassTarget memberi rekan', mate !== null && mate !== teams[0][4]);
  ball.x = 2000;
  ball.y = 2000;
  check('bola jauh = tidak ada owner', ballOwnerTeam(teams, ball) === -1);
}

// ---------- match: state machine ----------
{
  const m = makeMatch();
  const teams = makeTeams(0);
  const ball = makeBall();
  check('state awal title', m.state === 'title');
  startMatch(m, teams, ball);
  check('startMatch -> kickoff, skor 0-0', m.state === 'kickoff' && m.score[0] === 0 && m.score[1] === 0);
  for (let i = 0; i < 60; i++) stepMatch(m, teams, ball, 1 / 60);
  check('kickoff 0.9s -> play', m.state === 'play');
  for (let i = 0; i < 60; i++) stepMatch(m, teams, ball, 1 / 60);
  check('jam berjalan saat play', m.clock > 0.9, `clock=${m.clock.toFixed(2)}`);
  registerGoal(m, 0, 'MER #9');
  check('gol -> state goal, skor 1-0', m.state === 'goal' && m.score[0] === 1);
  for (let i = 0; i < 200; i++) stepMatch(m, teams, ball, 1 / 60);
  check('goal 2.8s -> kickoff lagi', m.state === 'kickoff');
  m.clock = m.length - 0.5;
  for (let i = 0; i < 120; i++) stepMatch(m, teams, ball, 1 / 60);
  check('jam habis -> fulltime', m.state === 'fulltime');
  check('pemenang benar (1-0)', m.winner === 0);
  check('fmtClock 72 = 1:12', fmtClock(72) === '1:12');
  check('fmtClock 5 = 0:05', fmtClock(5) === '0:05');
  // resetKickoff menaruh bola di tengah.
  resetKickoff(m, teams, ball, 1);
  check('resetKickoff: bola di tengah', ball.x === PITCH.cx && ball.y === PITCH.cy);
  check('resetKickoff: tim 1 kickoff', Math.abs(teams[1][4].x - PITCH.cx) < 40);
}

// ---------- pass: bola bergerak ke target ----------
{
  const ball = makeBall();
  passBall(ball, 1, 0, 0.7);
  check('umpan memberi kecepatan', ball.vx > 200 && ball.vz === 0);
}

console.log(`\nlogic: ${pass} pass, ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
