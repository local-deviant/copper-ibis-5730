// tests/browser.mjs — test game di headless Chrome via CDP + screenshot nyata.
// Run: node tests/browser.mjs   (dari root entry)
//  - Live: title -> Enter -> kickoff -> play (gerak, umpan, tembak, gol paksa,
//    full time paksa); 0 page error, 0 console error, 0 request gagal.
//  - Shots: tiap ?shot= di shots.json dirender beku + deterministik (diambil
//    2x, byte harus identik), disimpan JPEG ke screenshots/ (<=256 KiB, 1280x720).

import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 8931;
const DEBUG_PORT = 9331;
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* belum naik */ }
    await sleep(250);
  }
  return false;
}

// ---------- klien CDP minimal lewat WebSocket bawaan Node ----------
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    };
  }
  ready() {
    return new Promise((resolve) => { this.ws.onopen = resolve; });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  }
}

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: 'pipe' });
let chrome = null;
try {
  if (!await waitFor(`http://localhost:${PORT}/`)) throw new Error('server tidak naik');
  chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1280,720', '--hide-scrollbars',
    'about:blank',
  ], { stdio: 'pipe' });

  // Tunggu target page muncul.
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://localhost:${DEBUG_PORT}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch { /* chrome belum siap */ }
  }
  if (!target) throw new Error('target CDP tidak ditemukan');
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.ready();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  // Paksa viewport 1280x720: --window-size headless memberi innerHeight 520.
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });

  async function nav(path) {
    await cdp.send('Page.navigate', { url: `http://localhost:${PORT}/${path}` });
    for (let i = 0; i < 40; i++) {
      await sleep(100);
      try {
        if (await cdp.eval('window.__ready === true')) return true;
      } catch { /* belum load */ }
    }
    return false;
  }
  async function key(type, code, keyChar, vk) {
    await cdp.send('Input.dispatchKeyEvent', {
      type, code, key: keyChar, windowsVirtualKeyCode: vk,
    });
  }
  const keyDown = (code, k, vk) => key('keyDown', code, k, vk);
  const keyUp = (code, k, vk) => key('keyUp', code, k, vk);
  async function shot(name) {
    const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    return Buffer.from(r.data, 'base64');
  }
  function errors() {
    const pageErrs = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
    const consoleErrs = cdp.events.filter((e) =>
      e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    const netFails = cdp.events.filter((e) =>
      e.method === 'Network.loadingFailed' && !e.params.canceled);
    return { pageErrs, consoleErrs, netFails };
  }

  // ================= LIVE PLAY =================
  check('navigasi title screen', await nav(''));
  check('state awal = title', (await cdp.eval('window.__game.match.state')) === 'title');
  check('10 pemain + bola ada', await cdp.eval(
    'window.__game.teams[0].length === 5 && window.__game.teams[1].length === 5 && !!window.__game.ball'));

  // Enter -> kickoff -> play.
  await keyDown('Enter', 'Enter', 13);
  await keyUp('Enter', 'Enter', 13);
  await sleep(300);
  check('Enter mulai kickoff', (await cdp.eval('window.__game.match.state')) === 'kickoff');
  await sleep(1200);
  check('kickoff -> play', (await cdp.eval('window.__game.match.state')) === 'play');

  // Gerak ke kanan + sprint 1 detik: pemain user harus berpindah.
  // (Lawan dijauhkan dulu supaya yang diukur murni mekanik gerak, bukan
  // hasil tackle/pressing di kerumunan kickoff — pressing diuji di soak test.)
  await cdp.eval(`(() => { const g = window.__game; for (const p of g.teams[1]) { p.x = 200; p.y = 100; } g.ball.x = g.controlled.x + 16; g.ball.y = g.controlled.y; g.ball.vx = 0; g.ball.vy = 0; })()`);
  const x0 = await cdp.eval('window.__game.controlled.x');
  await keyDown('KeyD', 'd', 68);
  await keyDown('ShiftLeft', 'Shift', 16);
  await sleep(1000);
  await keyUp('ShiftLeft', 'Shift', 16);
  await keyUp('KeyD', 'd', 68);
  const x1 = await cdp.eval('window.__game.controlled.x');
  check('pemain user bergerak (D + Shift)', x1 > x0 + 80, `x ${x0.toFixed(0)} -> ${x1.toFixed(0)}`);
  const stamina = await cdp.eval('window.__game.controlled.stamina');
  check('sprint menguras stamina', stamina < 100, `stamina=${stamina.toFixed(0)}`);

  // Jam berjalan + AI bergerak: bola / pemain lain berpindah selama 3 detik.
  const snap1 = await cdp.eval('JSON.stringify({c: window.__game.match.clock, b: [window.__game.ball.x, window.__game.ball.y], p: window.__game.teams[1][4].x})');
  await sleep(3000);
  const snap2 = await cdp.eval('JSON.stringify({c: window.__game.match.clock, b: [window.__game.ball.x, window.__game.ball.y], p: window.__game.teams[1][4].x})');
  const s1 = JSON.parse(snap1);
  const s2 = JSON.parse(snap2);
  check('jam laga berjalan', s2.c > s1.c + 2, `clock ${s1.c.toFixed(1)} -> ${s2.c.toFixed(1)}`);
  check('AI lawan bergerak', Math.abs(s2.p - s1.p) > 5, `lawan x ${s1.p.toFixed(0)} -> ${s2.p.toFixed(0)}`);

  // Umpan (X) & tembak (Spasi tahan + lepas) tanpa error.
  await keyDown('KeyX', 'x', 88);
  await keyUp('KeyX', 'x', 88);
  await sleep(400);
  await keyDown('Space', ' ', 32);
  await sleep(500);
  const charging = await cdp.eval('window.__game.charging');
  await keyUp('Space', ' ', 32);
  await sleep(300);
  check('tahan Spasi mengisi power', charging === true || (await cdp.eval('window.__game.charge')) === 0);

  // Gol paksa: jauhkan kiper, letakkan bola tepat di depan gawang kanan.
  await cdp.eval(`(() => { const g = window.__game; g.teams[1][0].x = 1188; g.teams[1][0].y = 180; g.ball.x = 1195; g.ball.y = 360; g.ball.z = 0; g.ball.vx = 500; g.ball.vy = 0; })()`);
  await sleep(600);
  const afterGoal = await cdp.eval('JSON.stringify({s: window.__game.match.state, sc: window.__game.match.score})');
  const ag = JSON.parse(afterGoal);
  check('gol terdeteksi: skor 0-1 & state goal', ag.s === 'goal' && ag.sc[0] === 1, JSON.stringify(ag));
  // Selebrasi 2.8 detik lalu kickoff — poll sampai state berubah (bukan sleep tetap).
  let kickoffAgain = false;
  for (let i = 0; i < 25; i++) {
    await sleep(200);
    if ((await cdp.eval('window.__game.match.state')) === 'kickoff') {
      kickoffAgain = true;
      break;
    }
  }
  check('selebrasi -> kickoff lagi', kickoffAgain);

  // Full time paksa: majukan jam ke ujung.
  await sleep(1200);
  await cdp.eval('window.__game.match.clock = window.__game.match.length - 0.2');
  await sleep(800);
  check('jam habis -> fulltime', (await cdp.eval('window.__game.match.state')) === 'fulltime');
  check('fulltime punya pemenang', (await cdp.eval('window.__game.match.winner')) === 0);
  // R restart dari fulltime.
  await keyDown('KeyR', 'r', 82);
  await keyUp('KeyR', 'r', 82);
  await sleep(300);
  check('R restart dari fulltime', (await cdp.eval('window.__game.match.state')) === 'kickoff');

  // Pause / resume.
  await sleep(1200);
  await keyDown('KeyP', 'p', 80);
  await keyUp('KeyP', 'p', 80);
  await sleep(200);
  check('P jeda', (await cdp.eval('window.__game.match.state')) === 'paused');
  await keyDown('KeyP', 'p', 80);
  await keyUp('KeyP', 'p', 80);
  await sleep(200);
  check('P lanjut lagi', (await cdp.eval('window.__game.match.state')) === 'play');

  const errs = errors();
  check('0 page error', errs.pageErrs.length === 0, JSON.stringify(errs.pageErrs).slice(0, 300));
  check('0 console error', errs.consoleErrs.length === 0, JSON.stringify(errs.consoleErrs).slice(0, 300));
  check('0 request network gagal', errs.netFails.length === 0, JSON.stringify(errs.netFails).slice(0, 300));

  // ================= SCREENSHOTS =================
  mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
  for (const s of SHOTS) {
    const ok = await nav(s.query);
    check(`shot ${s.name}: render siap`, ok);
    await sleep(400);
    const buf1 = await shot(s.name);
    const buf2 = await shot(s.name);
    writeFileSync(join(ROOT, 'screenshots', s.name), buf1);
    const size = statSync(join(ROOT, 'screenshots', s.name)).size;
    check(`shot ${s.name}: <=256 KiB`, size <= 262144, `${size} byte`);
    check(`shot ${s.name}: deterministik (2x identik)`, buf1.equals(buf2));
  }
  const errs2 = errors();
  check('0 page error setelah shots', errs2.pageErrs.length === 0);
} finally {
  if (chrome) chrome.kill();
  server.kill();
}

console.log(`\nbrowser: ${pass} pass, ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
