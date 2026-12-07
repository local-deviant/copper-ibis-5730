// match.mjs — state machine pertandingan: title, kickoff, play, goal, fulltime.
// Murni logika (tanpa DOM/canvas) supaya bisa diuji langsung dari Node.

import { PITCH, makeBall } from './physics.mjs';
import { makeTeams } from './teams.mjs';

export const MATCH_LENGTHS = [60, 120, 180]; // detik, dipilih di title screen

export function makeMatch() {
  return {
    state: 'title', // title | kickoff | play | goal | fulltime | paused
    prevState: 'play',
    score: [0, 0],
    clock: 0, // detik berjalan saat state === 'play'
    length: 120,
    difficulty: 1, // 0 Amateur, 1 Pro, 2 Legend
    stateT: 0, // waktu di state sekarang
    goalTeam: -1,
    goalScorer: null,
    winner: -1, // 0 / 1 / -1 seri
    kickoffTeam: 0,
    muted: false,
    events: [], // log ringkas: { t, text }
  };
}

export function logEvent(m, text) {
  m.events.push({ t: m.clock, text });
  if (m.events.length > 40) m.events.shift();
}

export function startMatch(m, teams, ball) {
  m.score = [0, 0];
  m.clock = 0;
  m.goalTeam = -1;
  m.goalScorer = null;
  m.winner = -1;
  m.kickoffTeam = 0;
  m.events = [];
  resetKickoff(m, teams, ball, 0);
  m.state = 'kickoff';
  m.stateT = 0;
  logEvent(m, 'Kick off!');
}

/** Atur ulang posisi semua pemain + bola untuk kickoff tim `team`. */
export function resetKickoff(m, teams, ball, team) {
  m.kickoffTeam = team;
  const fresh = makeTeams(team);
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 5; i++) {
      const dst = teams[t][i];
      const src = fresh[t][i];
      dst.x = src.x;
      dst.y = src.y;
      dst.vx = 0;
      dst.vy = 0;
      dst.stamina = 100;
      dst.hasBall = false;
      dst.faceX = src.faceX;
      dst.faceY = 0;
    }
  }
  ball.x = PITCH.cx;
  ball.y = PITCH.cy;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

/**
 * Majukan state machine. dt detik. teams/ball diubah di tempat.
 * onGoal(team) dipanggil sekali saat gol terjadi (di luar, oleh boot).
 * Mengembalikan 'goal' saat gol baru saja terjadi, selain itu null.
 */
export function stepMatch(m, teams, ball, dt) {
  m.stateT += dt;
  if (m.state === 'play') {
    m.clock += dt;
    if (m.clock >= m.length) {
      m.clock = m.length;
      m.state = 'fulltime';
      m.stateT = 0;
      m.winner = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1;
      logEvent(m, 'Full time!');
      return 'fulltime';
    }
  }
  if (m.state === 'kickoff' && m.stateT >= 0.9) {
    m.state = 'play';
    m.stateT = 0;
  }
  if (m.state === 'goal' && m.stateT >= 2.8) {
    // Kickoff untuk tim yang kebobolan.
    resetKickoff(m, teams, ball, 1 - m.goalTeam);
    m.state = 'kickoff';
    m.stateT = 0;
    m.goalTeam = -1;
  }
  return null;
}

/** Catat gol tim `team` (0 = kiri, 1 = kanan). */
export function registerGoal(m, team, scorerName) {
  m.score[team] += 1;
  m.goalTeam = team;
  m.goalScorer = scorerName;
  m.state = 'goal';
  m.stateT = 0;
  logEvent(m, `GOOL! ${scorerName}`);
}

/** Format jam: 0:00, 1:07, ... */
export function fmtClock(seconds) {
  const s = Math.floor(seconds);
  const mm = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export { makeBall };
