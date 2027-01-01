#!/usr/bin/env node
/*
 * Card-count check for the phone layout.
 *
 * The phone screens draw the hands as card images. This script loads the web build, walks the five
 * phone screens (welcome, step 1, step 2, the West/East estimate panel, the play screen) at two
 * iPhone sizes, and fails if any hand shows fewer cards than it holds, or if a card is drawn
 * outside the visible frame. It then plays a whole 13-trick game and checks every render.
 *
 * Run it from this folder:
 *
 *   node tools/check-cards.js                 # checks ../index.html
 *   node tools/check-cards.js path/to/index.html
 *
 * It needs node 18+, and one of:
 *   - the `puppeteer` package (npm i puppeteer), or
 *   - `puppeteer-core` plus Chrome (set CHROME_PATH=/path/to/chrome)
 *
 * Exit code 0 = every hand showed all its cards everywhere. Anything else = a failure, printed.
 */
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');

const BUILD = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
if (!fs.existsSync(BUILD)) { console.error('no such file: ' + BUILD); process.exit(2); }

function loadPuppeteer() {
  try { return { lib: require('puppeteer') }; } catch (e) {}
  try { return { lib: require('puppeteer-core'), core: true }; } catch (e) {
    console.error('needs the puppeteer or puppeteer-core package: npm i puppeteer');
    process.exit(2);
  }
}
const { lib, core } = loadPuppeteer();

// the build with a small test hook appended, so the script can drive the game
let html = fs.readFileSync(BUILD, 'utf8');
const hook = '\nwindow.__bt = { E, render, startGame, setPanel: (p) => { panel = p; }, setTab: (t) => { pTab = t; }, loadPv, setWe: (d) => { weDone = d; }, setUser: (u) => { user = u; }, setFaceUp: (v) => { faceUp = v; } };\n';
const cut = html.lastIndexOf('})();');
if (cut < 0) { console.error('unexpected build: no closing IIFE'); process.exit(2); }
const TEST_HTML = html.slice(0, cut) + hook + html.slice(cut);
const TMP = path.join(require('os').tmpdir(), 'bt-check-cards.html');
fs.writeFileSync(TMP, TEST_HTML);

const SIZES = [{ width: 390, height: 844 }, { width: 393, height: 852 }];
const SCREENS = {
  'welcome': () => { window.__bt.setUser('Avi'); window.__bt.render(); },
  'step1 (South)': () => { const bt = window.__bt; bt.startGame(); bt.E.southOk = false; bt.E.estimatesLocked = false; bt.render(); },
  'step2 (North)': () => { const bt = window.__bt, E = bt.E; bt.startGame(); E.southOk = true; E.estimatesLocked = false; bt.render(); },
  'estimate (West/East)': () => {
    const bt = window.__bt, E = bt.E; bt.startGame();
    E.southOk = true; E.estimatesLocked = true; E.timerRunning = false; E.finished = false; E.playerToPlay = 'S';
    bt.setPanel('WE'); bt.setTab('W'); bt.loadPv('W'); bt.render();
  },
  'play': () => {
    const bt = window.__bt, E = bt.E; bt.startGame();
    E.southOk = true; E.estimatesLocked = true; E.timerRunning = false; E.finished = false; E.playerToPlay = 'S';
    bt.setPanel(null); bt.setWe(true); bt.render();
  },
};

(async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(TEST_HTML);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/';

  const launchOpts = { headless: 'new', args: ['--no-sandbox'] };
  if (core) launchOpts.executablePath = process.env.CHROME_PATH || '/usr/bin/google-chrome';
  const browser = await lib.launch(launchOpts);
  const page = await browser.newPage();
  const fails = [];

  // every hand on screen: how many cards are drawn, how many the hand holds, and whether a card
  // is drawn outside the frame
  const check = () => page.evaluate(() => {
    const E = window.__bt.E;
    const m = document.querySelector('.m').getBoundingClientRect();
    const out = [];
    document.querySelectorAll('.hand').forEach((h) => {
      const cs = [...h.querySelectorAll('.cf, img')];
      const box = h.closest('.ctr2') || h.parentElement;
      const lbl = ((box.querySelector('.lbl') || {}).textContent || '').trim();
      const seat = /^North/.test(lbl) ? 'N' : /^South/.test(lbl) ? 'S' : /^West/.test(lbl) ? 'W' : /^East/.test(lbl) ? 'E' : '?';
      let outside = 0;
      cs.forEach((c) => { const r = c.getBoundingClientRect(); if (r.right > m.right + .5 || r.left < m.left - .5 || r.bottom > m.bottom + .5 || r.top < m.top - .5) outside++; });
      out.push({ seat, drawn: cs.length, held: E.hands[seat] ? E.hands[seat].cards.length : null, outside });
    });
    return out;
  });

  for (const vp of SIZES) {
    await page.setViewport(vp);
    for (const [name, fn] of Object.entries(SCREENS)) {
      await page.goto(url, { waitUntil: 'load' });
      await new Promise((r) => setTimeout(r, 300));
      await page.evaluate(() => { const mo = document.getElementById('modal'); if (mo) mo.hidden = true; });
      await page.evaluate(fn);
      await new Promise((r) => setTimeout(r, 150));
      for (const h of await check()) {
        if (h.seat === '?') continue;
        if (h.drawn !== h.held) fails.push(`${vp.width}x${vp.height} ${name}: ${h.seat} draws ${h.drawn} of ${h.held}`);
        if (h.outside) fails.push(`${vp.width}x${vp.height} ${name}: ${h.seat} has ${h.outside} card(s) outside the frame`);
        if (h.drawn !== 13) fails.push(`${vp.width}x${vp.height} ${name}: ${h.seat} draws ${h.drawn} cards, not 13`);
      }
    }
  }

  // a whole game: every card of every trick, checked on every render
  await page.setViewport(SIZES[0]);
  await page.goto(url, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => { const mo = document.getElementById('modal'); if (mo) mo.hidden = true; });
  const game = await page.evaluate(async () => {
    const bt = window.__bt, E = bt.E;
    bt.startGame();
    E.southOk = true; E.estimatesLocked = true; E.timerRunning = false; E.finished = false;
    bt.setFaceUp({ S: true, N: true, W: false, E: false });
    bt.setPanel(null); bt.setWe(true);
    const fill = () => {
      for (const d of ['N', 'S', 'W', 'E']) {
        const h = E.hands[d]; const pat = h.getHandBridgePattern(); let pts = h.getHandBridgeCount();
        const pc = (d === 'W' || d === 'E') ? E.shown[d] : null;
        if (pc) { pts += pc.hcp; pat[['S', 'H', 'D', 'C'].indexOf(pc.suit)]++; }
        E.est[d] = { count: String(pts), pattern: pat.join(',') };
      }
    };
    const bad = [];
    let steps = 0;
    for (let guard = 0; guard < 80 && !E.finished; guard++) {
      if (E.timerRunning) { E.clearTable(); bt.render(); continue; }
      fill();
      const seat = E.playerToPlay;
      const cards = E.hands[seat].cards;
      const led = E.shown.W ? E.shown.W.suit : null;
      let i = led ? cards.findIndex((c) => c.suit === led) : 0;
      if (i < 0) i = 0;
      let r = E.playRound(seat, i);
      if (!r.ok) { for (let k = 0; k < cards.length && !r.ok; k++) r = E.playRound(seat, k); }
      if (!r.ok) { bad.push({ why: 'play refused', seat, err: r.error }); break; }
      bt.render();
      const m = document.querySelector('.m').getBoundingClientRect();
      document.querySelectorAll('.hand').forEach((h) => {
        const cs = [...h.querySelectorAll('.cf, img')];
        const box = h.closest('.ctr2') || h.parentElement;
        const lbl = ((box.querySelector('.lbl') || {}).textContent || '').trim();
        const s = /^North/.test(lbl) ? 'N' : /^South/.test(lbl) ? 'S' : /^West/.test(lbl) ? 'W' : /^East/.test(lbl) ? 'E' : '?';
        if (s === '?') return;
        if (cs.length !== E.hands[s].cards.length) bad.push({ why: 'drawn != held', s, drawn: cs.length, held: E.hands[s].cards.length, trick: E.tricksPlayed });
        cs.forEach((c) => { const rr = c.getBoundingClientRect(); if (rr.right > m.right + .5 || rr.left < m.left - .5 || rr.bottom > m.bottom + .5 || rr.top < m.top - .5) bad.push({ why: 'outside frame', s, trick: E.tricksPlayed }); });
      });
      steps++;
    }
    return { steps, tricks: E.tricksPlayed, finished: E.finished, bad: bad.slice(0, 10) };
  });
  if (!game.finished) fails.push('the game did not reach the end: ' + JSON.stringify(game));
  for (const b of game.bad) fails.push('during play: ' + JSON.stringify(b));

  await browser.close();
  server.close();
  try { fs.unlinkSync(TMP); } catch (e) {}

  if (fails.length) {
    console.error('FAIL - ' + fails.length + ' problem(s)');
    for (const f of fails.slice(0, 30)) console.error('  ' + f);
    process.exit(1);
  }
  console.log('PASS - all 13 cards drawn for every hand, on all five phone screens at 390x844 and 393x852, and through a full 13-trick game (' + game.steps + ' renders).');
})();
