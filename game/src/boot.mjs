// boot.mjs — bootstrap & game loop: input user, AI, fisika, state laga, render.
// Satu-satunya file yang menyentuh DOM/canvas; logika murni tinggal di modul lain.

import { PITCH, makeBall, stepBall, bounceWalls, bouncePosts, stepPlayer, separatePlayers, touchBall, shootBall, passBall, norm, clamp } from './physics.mjs';
import { makeTeams, TEAMS } from './teams.mjs';
import { makeMatch, startMatch, stepMatch, registerGoal, fmtClock, MATCH_LENGTHS } from './match.mjs';
import { makeControls, moveDir, endFrame } from './controls.mjs';
import { aiStep, doAiAction, ballOwnerTeam, nearestToBall, bestPassTarget } from './brain.mjs';
import { drawPitch, drawGoals } from './pitch.mjs';
import { makeCrowd, stepCrowd, drawCrowd, drawConfetti, burstConfetti, drawBanner } from './crowd.mjs';
import { makeAudio } from './audio.mjs';
import { drawPlayer, drawBall, drawScoreboard, drawPowerBar, drawTitle, drawFullTime, roundRect } from './render.mjs';
import { applyShot } from './shots.mjs';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1');

const world = {
  teams: makeTeams(0),
  ball: makeBall(),
  match: makeMatch(),
  crowd: makeCrowd(),
  audio: makeAudio(),
  controls: makeControls(canvas),
  controlled: null,
  charging: false,
  charge: 0,
  lastTouchTeam: -1,
  switchT: 0,
  time: 0,
  frozen: Boolean(shotName),
  frozenTime: 2.376, // dipilih supaya blink "TEKAN R..." di fulltime terbaca (sin ≈ 1)
};
world.controlled = world.teams[0][4];
world.match.length = 120;
world.match.difficulty = 1;

if (shotName) {
  applyShot(world, shotName);
  world.match.muted = true;
  world.audio.muted = true;
}

window.__game = world; // untuk tests/browser.mjs

/** Pemain lapangan (bukan kiper) terdekat bola dari tim user. */
function userControlledTarget() {
  const mates = world.teams[0].filter((pl) => pl.role !== 'GK');
  let best = mates[0];
  let bestD = Infinity;
  for (const pl of mates) {
    const d = (pl.x - world.ball.x) ** 2 + (pl.y - world.ball.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = pl;
    }
  }
  return best;
}

function tryShoot() {
  if (world.match.state !== 'play') return false;
  const pl = world.controlled;
  const ball = world.ball;
  const d = Math.hypot(ball.x - pl.x, ball.y - pl.y);
  if (d > 48 || pl.kickCooldown > 0) return false;
  const c = world.controls;
  const now = performance.now();
  let tx;
  let ty;
  if (now - c.mouseMovedAt < 1500) {
    tx = c.mouseX;
    ty = c.mouseY;
  } else {
    tx = pl.team === 0 ? PITCH.right : PITCH.left;
    ty = PITCH.cy + pl.faceY * 40;
  }
  const dir = norm(tx - ball.x, ty - ball.y);
  const power = 0.25 + 0.75 * world.charge;
  shootBall(ball, dir.x, dir.y, power);
  pl.kickCooldown = 0.45;
  pl.hasBall = false;
  world.audio.kick(power);
  return true;
}

function tryPass(targetX, targetY) {
  if (world.match.state !== 'play') return false;
  const pl = world.controlled;
  const ball = world.ball;
  const d = Math.hypot(ball.x - pl.x, ball.y - pl.y);
  if (d > 52 || pl.kickCooldown > 0) return false;
  let mate = null;
  let tx = targetX;
  let ty = targetY;
  if (tx === undefined) {
    mate = bestPassTarget(world.teams, 0, pl, pl.faceX, pl.faceY);
    if (!mate) return false;
    tx = mate.x;
    ty = mate.y;
  }
  const dir = norm(tx - ball.x, ty - ball.y);
  const dist = Math.hypot(tx - ball.x, ty - ball.y);
  passBall(ball, dir.x, dir.y, clamp(dist / 520, 0.25, 1));
  pl.kickCooldown = 0.35;
  pl.hasBall = false;
  world.audio.kick(0.45);
  return true;
}

function update(dt) {
  const { match, controls: c, ball } = world;
  const m = match;

  // --- Input global: title / jeda / restart / mute.
  if (c.pressed.has('mute')) {
    world.audio.muted = !world.audio.muted;
    m.muted = world.audio.muted;
  }
  if (m.state === 'title') {
    if (c.pressed.has('diff0')) m.difficulty = 0;
    if (c.pressed.has('diff1')) m.difficulty = 1;
    if (c.pressed.has('diff2')) m.difficulty = 2;
    if (c.pressed.has('len0')) m.length = MATCH_LENGTHS[0];
    if (c.pressed.has('len1')) m.length = MATCH_LENGTHS[1];
    if (c.pressed.has('len2')) m.length = MATCH_LENGTHS[2];
    if (c.pressed.has('enter')) {
      world.audio.unlock();
      world.audio.click();
      startMatch(m, world.teams, ball);
      world.audio.whistle(1);
      world.controlled = world.teams[0][4];
    }
    return;
  }
  if (c.pressed.has('pause') && (m.state === 'play' || m.state === 'kickoff' || m.state === 'paused')) {
    if (m.state === 'paused') {
      m.state = m.prevState;
    } else {
      m.prevState = m.state;
      m.state = 'paused';
    }
    world.audio.click();
  }
  if (m.state === 'paused') return;
  if (c.pressed.has('restart') || (m.state === 'fulltime' && c.pressed.has('enter'))) {
    startMatch(m, world.teams, ball);
    world.audio.whistle(1);
    world.controlled = world.teams[0][4];
    return;
  }
  if (m.state === 'fulltime') return;

  // --- Pemain yang dikontrol user.
  const pl = world.controlled;
  const dir = moveDir(c);
  const sprint = c.keys.has('sprint');

  // Charge tembakan: Spasi ditekan dekat bola -> isi power; dilepas -> tembak.
  if (c.pressed.has('shoot')) {
    const d = Math.hypot(ball.x - pl.x, ball.y - pl.y);
    if (d < 48 && pl.kickCooldown <= 0 && (m.state === 'play')) {
      world.charging = true;
      world.charge = 0;
    }
  }
  if (world.charging) {
    if (c.keys.has('shoot')) {
      world.charge = Math.min(1, world.charge + dt / 0.9);
    } else {
      tryShoot();
      world.charging = false;
      world.charge = 0;
    }
  }
  if (c.pressed.has('pass')) tryPass();
  if (c.clickQueued && m.state === 'play') tryPass(c.clickX, c.clickY);
  if (c.pressed.has('switch')) {
    const mates = world.teams[0].filter((p) => p.role !== 'GK' && p !== pl);
    mates.sort((a, b) => (a.x - ball.x) ** 2 + (a.y - ball.y) ** 2 - ((b.x - ball.x) ** 2 + (b.y - ball.y) ** 2));
    world.controlled = mates[0] ?? pl;
    world.audio.click();
  }

  // Auto-switch: bila bola lepas / direbut, kontrol pindah ke rekan terdekat.
  world.switchT -= dt;
  if (world.switchT <= 0) {
    world.switchT = 0.4;
    const owner = ballOwnerTeam(world.teams, ball);
    if (owner !== 0) {
      const target = userControlledTarget();
      if (target !== world.controlled) world.controlled = target;
    }
  }

  // --- Gerak semua pemain.
  const active = m.state === 'play';
  for (let t = 0; t < 2; t++) {
    for (const p of world.teams[t]) {
      if (!active) {
        p.vx *= 0.8;
        p.vy *= 0.8;
        continue;
      }
      if (t === 0 && p === world.controlled) {
        stepPlayer(p, dir.x, dir.y, sprint, dt);
      } else {
        const res = aiStep(p, { teams: world.teams, ball, match: m, controlled: world.controlled, dt });
        const dx = res.tx - p.x;
        const dy = res.ty - p.y;
        const l = Math.hypot(dx, dy);
        const diff = [0.8, 1.0, 1.1][m.difficulty] ?? 1;
        const spd = l > 6 ? 1 : 0;
        stepPlayer(p, l > 6 ? dx / l : 0, l > 6 ? dy / l : 0, res.sprint, dt);
        // AI lawan sedikit lebih lambat dari user di Amateur (sudah di diff speed via stepPlayer? tidak) —
        // kecepatan AI diatur lewat target saja; cukup.
        void spd;
        void diff;
        if (res.action && p.kickCooldown <= 0) {
          const dBall = Math.hypot(ball.x - p.x, ball.y - p.y);
          if (dBall < 46) {
            const kind = doAiAction(p, ball, res.action);
            if (kind === 'shoot') world.audio.kick(0.8);
            if (kind === 'pass') world.audio.kick(0.4);
          }
        }
      }
    }
  }

  // Pisahkan pemain yang bertumpuk.
  const all = [...world.teams[0], ...world.teams[1]];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) separatePlayers(all[i], all[j]);
  }

  // Sentuhan bola: siapa pun yang dekat & bola pelan menguasai bola.
  if (active) {
    for (const p of all) {
      if (touchBall(p, ball, dt)) {
        world.lastTouchTeam = p.team;
      }
    }
    // Tackle: hanya lawan TERDEKAT bola yang boleh menyodok (bukan semua
    // yang berkerumun) — pressing nyata tanpa bola terus direbut di tengah.
    const carrier = all.find((p) => p.hasBall);
    if (carrier) {
      let nearestOpp = null;
      let nearestD = Infinity;
      for (const opp of all) {
        if (opp.team === carrier.team) continue;
        const d = Math.hypot(opp.x - ball.x, opp.y - ball.y);
        if (d < nearestD) {
          nearestD = d;
          nearestOpp = opp;
        }
      }
      for (const opp of all) {
        opp.tackleCd = Math.max(0, (opp.tackleCd ?? 0) - dt);
        if (opp !== nearestOpp) continue;
        const d = nearestD;
        if (d < 30 && opp.tackleCd <= 0) {
          opp.tackleCd = 1.6;
          if (Math.random() < 0.35) {
            const dir = norm(ball.x - opp.x, ball.y - opp.y);
            ball.vx = dir.x * 300 + (Math.random() - 0.5) * 140;
            ball.vy = dir.y * 300 + (Math.random() - 0.5) * 140;
            ball.vz = 0;
            carrier.hasBall = false;
            world.audio.kick(0.5);
          }
        }
      }
    }
  }

  // Fisika bola + gawang.
  if (active || m.state === 'goal') {
    stepBall(ball, dt);
    bouncePosts(ball);
    const goal = bounceWalls(ball);
    if (goal && m.state === 'play') {
      const scoringTeam = goal === 'goal-left' ? 1 : 0;
      const scorer =
        world.teams[scoringTeam].reduce((best, p) =>
          Math.hypot(p.x - ball.x, p.y - ball.y) <
          Math.hypot(best.x - ball.x, best.y - ball.y) ? p : best);
      ball.vx = 0;
      ball.vy = 0;
      registerGoal(m, scoringTeam, `${TEAMS[scoringTeam].short} #${scorer.number}`);
      world.audio.cheer();
      burstConfetti(world.crowd, TEAMS[scoringTeam].shirt);
    }
  }

  // State machine laga (jam, kickoff, goal -> kickoff, fulltime).
  const ev = stepMatch(m, world.teams, ball, active ? dt : dt);
  if (ev === 'fulltime') {
    world.audio.whistle(3);
    world.charging = false;
  }
  if (m.state === 'kickoff') {
    world.charging = false;
  }

  stepCrowd(world.crowd, dt, m.state === 'goal');
  world.audio.tick(dt);
}

function render() {
  const { match: m, ball } = world;
  const time = world.frozen ? world.frozenTime : world.time;
  ctx.clearRect(0, 0, 1280, 720);
  drawCrowd(ctx, world.crowd, time);
  drawPitch(ctx);
  drawGoals(ctx);
  for (let t = 0; t < 2; t++) {
    for (const p of world.teams[t]) {
      drawPlayer(ctx, p, t === 0 && p === world.controlled && m.state !== 'title', time);
    }
  }
  drawBall(ctx, ball);
  drawConfetti(ctx, world.crowd);
  drawScoreboard(ctx, m);
  if (world.charging) drawPowerBar(ctx, world.charge);
  if (m.state === 'kickoff') {
    ctx.textAlign = 'center';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText('KICK OFF!', 640, 200);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KICK OFF!', 640, 200);
  }
  if (m.state === 'goal') {
    const team = TEAMS[m.goalTeam];
    drawBanner(ctx, 'GOOOL!', `${team.name}  ${m.score[0]} - ${m.score[1]}`, Math.min(1, m.stateT / 0.5));
  }
  if (m.state === 'paused') {
    ctx.fillStyle = 'rgba(6,14,8,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('JEDA — tekan P untuk lanjut', 640, 360);
  }
  if (m.state === 'title') drawTitle(ctx, m, time);
  if (m.state === 'fulltime') drawFullTime(ctx, m, time);
  // Hint kontrol di bawah saat bermain (dengan latar gelap supaya terbaca di atas tribun).
  if (m.state === 'play' || m.state === 'kickoff') {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, 640 - 330, 690, 660, 22, 8);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '600 13px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('WASD gerak · Spasi tembak · X umpan · Shift sprint · Tab ganti pemain · P jeda', 640, 705);
  }
  void fmtClock;
}

let last = performance.now();
let frames = 0;
let acc = 0;
const STEP = 1 / 60;
function loop(now) {
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  if (!world.frozen) {
    // Fixed timestep: jam laga mengikuti waktu dinding walau frame lambat.
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 8) {
      world.time += STEP;
      update(STEP);
      acc -= STEP;
      n++;
    }
    if (n === 8) acc = 0; // buang sisa bila mesin sangat lambat (anti spiral)
  }
  render();
  endFrame(world.controls);
  frames++;
  if (frames === 1) window.__ready = true;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
