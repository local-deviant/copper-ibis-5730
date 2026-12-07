// teams.mjs — definisi dua klub orisinal, formasi 5v5, dan factory pemain.
// Tim 0 (kandang, kiri, menyerang ke kanan): MERAPI UNITED — merah.
// Tim 1 (tandang, kanan, menyerang ke kiri): SAMUDRA CITY — biru.

import { PITCH, makePlayer } from './physics.mjs';

export const TEAMS = [
  {
    name: 'MERAPI UNITED',
    short: 'MER',
    shirt: '#d92626',
    shirtDark: '#8f1414',
    shorts: '#ffffff',
    socks: '#d92626',
    skin: ['#f2c89b', '#c98d5f', '#8a5a34', '#f2c89b', '#c98d5f'],
    attackDir: 1,
  },
  {
    name: 'SAMUDRA CITY',
    short: 'SAM',
    shirt: '#2456d8',
    shirtDark: '#122f7d',
    shorts: '#ffffff',
    socks: '#2456d8',
    skin: ['#f2c89b', '#8a5a34', '#c98d5f', '#f2c89b', '#c98d5f'],
    attackDir: -1,
  },
];

// Formasi 5v5: [kiper, bek, gelandang, sayap, striker] — posisi relatif (0..1)
// terhadap setengah lapangan timnya (x diukur dari gawang sendiri ke tengah).
const FORMATION = [
  { role: 'GK', fx: 0.045, fy: 0.5, number: 1 },
  { role: 'DF', fx: 0.22, fy: 0.30, number: 4 },
  { role: 'MF', fx: 0.38, fy: 0.62, number: 8 },
  { role: 'FW', fx: 0.42, fy: 0.22, number: 7 },
  { role: 'ST', fx: 0.46, fy: 0.5, number: 9 },
];

export function formationSpot(team, i, kickoffFor) {
  const f = FORMATION[i];
  const p = PITCH;
  const halfW = (p.right - p.left) / 2;
  const x =
    team === 0
      ? p.left + f.fx * halfW
      : p.right - f.fx * halfW;
  const y = p.top + f.fy * (p.bottom - p.top);
  return { x, y, role: f.role, number: f.number };
}

/** Susun kedua tim. kickoffTeam (0/1) menaruh 2 pemainnya di lingkaran tengah. */
export function makeTeams(kickoffTeam) {
  const teams = [[], []];
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 5; i++) {
      const spot = formationSpot(t, i, kickoffTeam);
      let { x, y } = spot;
      if (t === kickoffTeam && i === 4) {
        // Striker tim kickoff di titik tengah, rekan di sebelahnya.
        x = PITCH.cx - TEAMS[t].attackDir * 26;
        y = PITCH.cy;
      }
      if (t === kickoffTeam && i === 3) {
        x = PITCH.cx + TEAMS[t].attackDir * 26;
        y = PITCH.cy - 30;
      }
      const pl = makePlayer(x, y, t, spot.role, spot.number);
      pl.homeX = spot.x;
      pl.homeY = spot.y;
      pl.faceX = TEAMS[t].attackDir;
      pl.faceY = 0;
      teams[t].push(pl);
    }
  }
  return teams;
}

/** Posisi "kandang" seorang pemain (untuk kembali ke formasi saat bertahan). */
export function homeOf(pl) {
  return { x: pl.homeX, y: pl.homeY };
}
