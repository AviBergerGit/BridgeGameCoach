import { Engine, DIRS, DIR_NAME } from './engine.js';
import { card, cardImage, SUIT_SYMBOL } from './cards.js';
import { store } from './store.js';
import { IMG } from './assets.js';
import { RELEASE_NOTES } from './releasenotes.js';

const $ = (s, r = document) => r.querySelector(s);
export {};
try { document.title = 'Bridge Game Coach'; } catch {}
const E = new Engine(); // all twelve game types on, as in the original; his saved settings override them
const BACK = IMG['back-maroon'];
// Card face drawn the way Avi's Android bridge app draws them: a white card with a thin suit-coloured border, the
// rank at the top with its suit symbol under it, and - on the card lying on the table - the same pair again in the
// bottom corner. --k is the card's width, so the lettering keeps its proportion at every size.
const RED_SUIT = { H: 1, D: 1 };
const faceHtml = (c, cls = '', attrs = '', bottom = false) => {
  const cl = 'cf ' + (RED_SUIT[c.suit] ? 'red' : 'blk') + (cls ? ' ' + cls : '');
  const sym = SUIT_SYMBOL[c.suit];
  return `<div class="${cl}" ${attrs}><span class="rk">${c.rank}</span><span class="st">${sym}</span>`
    + (bottom ? `<span class="rk2">${c.rank}</span><span class="st2">${sym}</span>` : '') + '</div>';
};
let user = '';
let data = { history: [], saved: null };
let started = false, faceUp = { S: false, N: false, W: false, E: false }, enabled = { S: false, N: false, W: false, E: false };
let contractText = 'Contract', matchPct = 0, timer = null, loaded = false;
// The match percentage is shown by filling its own strip, not by a second bar underneath.
const matchBg = () => `background:linear-gradient(to right,#2a9d2a 0 ${matchPct}%,#eee ${matchPct}% 100%)`;
const sound = new Audio(IMG['shuffle']);

// tapMode 'open': a tap on a card in the hand opens that suit's spread (phone); 'play': the tap plays the card.
// A revealed opponent's hand, readable: one suit per line, cards spaced so every rank and its suit show.
// Same order as the hand list (spades, hearts, diamonds, clubs; high card first).
const revHandHtml = (d, glyphFirst = true) => {
  const h = E.hands[d]; if (!h) return '';
  return ['S', 'H', 'D', 'C'].map((s) => {
    const cs = h.cards.filter((c) => c.suit === s);
    if (!cs.length) return '';
    // The suit is named at the outer edge of the block: left for West, right for East, so the four lines
    // line up in a column and a suit can be counted at a glance.
    const col = (s === 'H' || s === 'D') ? '#ff8a8a' : '#fff';
    const g = `<span class="rs" style="color:${col}">${SUIT_SYMBOL[s]}</span>`;
    return `<div class="rline">${glyphFirst ? g : ''}${cs.map((c) => faceHtml(c, 'rv')).join('')}${glyphFirst ? '' : g}</div>`;
  }).join('');
};
const handHtml = (d, tapMode = 'play') => {
  const h = E.hands[d]; if (!h) return '';
  const play = (d === 'N' || d === 'S') && started && E.estimatesLocked && !E.timerRunning && !E.finished;
  return h.cards.map((c, i) => {
    if (!faceUp[d]) return `<img src="${BACK}" alt="">`;
    const on = play;
    const attrs = !on ? '' : tapMode === 'open' ? `data-open="${d}" data-s="${c.suit}"` : `data-play="${d}" data-i="${i}"`;
    return faceHtml(c, on ? 'play' : '', attrs);
  }).join('');
};
const fields = (d, btn) => `<div class="info ${enabled[d] ? '' : 'dim'}"><span class="fl">Count <input id="c${d}" style="width:48px" inputmode="numeric" enterkeyhint="next" autocomplete="off" value="${E.est[d].count}" ${enabled[d] ? '' : 'disabled'}></span>
 <span class="fl">Pattern(S,H,D,C) <input id="p${d}" style="width:96px" type="text" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${E.est[d].pattern}" ${enabled[d] ? '' : 'disabled'}></span> ${btn}</div>`;
const trickPos = { N: [80, 0], W: [20, 45], E: [140, 45], S: [80, 90] };

// One short line, only what applies right now: the line changes as soon as the state does,
// and it never carries a sentence over from the previous step.
function hintText() {
  if (!started) return 'Press <b>Start</b> (top right) to deal a hand.';
  if (!E.southOk) return '<b>Step 1:</b> South (bottom) - Count, Pattern, Next.';
  if (!E.estimatesLocked) return '<b>Step 2:</b> North (dummy, top) - Count, Pattern, Next.';
  if (E.finished) return '';
  if (E.timerRunning) return 'Trick complete.';
  const t = E.playerToPlay;
  if (t !== 'N' && t !== 'S') return '';
  if (needEst()) return needLines();
  return 'Your turn: play from ' + (t === 'N' ? 'NORTH' : 'SOUTH') + '.';
}
// The original rules: before each card the player plays, West and East must be estimated again
// (points and suit counts, counting the cards already on the table). Say so on screen.
// Do the four estimates add up? Same test the engine applies, so a card is never refused for it unseen.
function estOk() {
  let sp = 0; const ss = [0, 0, 0, 0];
  for (const d of DIRS) {
    const c = parseInt(E.est[d].count, 10); if (isNaN(c)) return false;
    const q = NUMS(E.est[d].pattern).map(Number); if (q.length !== 4) return false;
    sp += c; q.forEach((n, i) => { ss[i] += n; });
  }
  // The number each suit must add up to is the engine's own counter (MaxSpadeSuitInHand in the
  // original): 13 minus the cards of that suit that have left the four hands, counted card by card, so
  // it is right at the start of a trick and in the middle of one. Same for the points against maxHcp.
  const rem = ['S', 'H', 'D', 'C'].map((s) => E.maxSuit[s]);
  // The card West or East has already played this trick is part of their number.
  const tw = E.tableWE(); const twSh = ['S', 'H', 'D', 'C'].map((x) => tw.sh[x]);
  return sp === E.maxHcp + tw.hcp && ss.every((n, i) => n === rem[i] + twSh[i]);
}
// What the four estimates on screen add up to (same parse as estOk/whyEst).
// What the four numbers have to add up to right now, shown next to the "Fill in West and East" line so a
// wrong total is visible while the player types instead of only when he taps a card.
// Two plain lines, one for the points and one for the four suits, saying only what the four hands need
// to add up to. When his numbers do not match, the line says by how much in words; when they do, the
// same line reads Correct with a tick, in the same shape.
function needLines() {
  const r = estReport();
  // A hand he can see, entered wrong, is named on its own: the totals below would only confuse.
  if (r.fault) return `<div class="np">${PROMPT}</div><div class="nl bad"><b>${r.fault}</b></div>`;
  // West and East are his to enter again every trick. Until he does, show what they have to hold and say
  // so, rather than leaving last trick's numbers on screen looking correct.
  if (r.missing) return `<div class="np">${PROMPT}</div>`
    + `<div class="nl">Points: East and West hold <b>${r.ewPts}</b>.</div>`
    + `<div class="nl">Suits: East and West hold <b>${r.ewSh.map((n, i) => SYM[i] + n).join(' ')}</b>.</div>`
    + (r.played ? `<div class="nnote">${E.tricksPlayed ? 'New trick: enter West and East again.' : 'Enter West and East for this trick.'}</div>` : '');
  const pTxt = r.dp === 0 ? 'Correct \u2713'
    : `<b>${Math.abs(r.dp)} ${Math.abs(r.dp) === 1 ? 'point' : 'points'} ${r.dp > 0 ? 'too many' : 'short'}</b>.`;
  const sTxt = r.offs.length ? `<b>${capFirst(r.offs.join(', '))}</b>.` : 'Correct \u2713';
  const okP = r.dp === 0, okS = r.offs.length === 0;
  // What West and East must hold between them is the number he is typing, so that is the number the line
  // names. The four hands' own total is on the note underneath, with the cards that have left them.
  return `<div class="np">${PROMPT}</div>`
    + `<div class="nl${okP ? ' ok' : ''}">Points: East and West hold <b>${r.ewPts}</b>. ${pTxt}</div>`
    + `<div class="nl${okS ? ' ok' : ''}">Suits: East and West hold <b>${r.ewSh.map((n, i) => SYM[i] + n).join(' ')}</b>. ${sTxt}</div>`
    + r.note;
}
// North (dummy) and South are the two hands face-up on the table. If either entry no longer matches the
// cards in front of him, name that hand: it is the one mistake he can see and fix, and nothing hidden is
// revealed by saying so.
const capFirst = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
function visibleHandFault() {
  for (const d of ['N', 'S']) {
    const hand = E.hands[d]; if (!hand) continue;
    const v = estVal(d), real = hand.getHandBridgePattern();
    if (v.sh.some((n, i) => n !== real[i])) return DIR_NAME[d] + ': the cards per suit do not match the hand in front of you.';
    if (v.pts !== hand.getHandBridgeCount()) return DIR_NAME[d] + ': the points do not match the hand in front of you.';
  }
  return '';
}
// One reading of the four entries: what West and East must hold, what is off, and what has left the hands.
function estReport() {
  const t = estSum(), rem = ['S', 'H', 'D', 'C'].map((s) => E.maxSuit[s]);
  const nv = estVal('N'), sv = estVal('S');
  // The card West or East has already put on the table this trick counts in their number, so the
  // requirement he is given and the difference he is shown both include it.
  const tw = E.tableWE(); const twSh = ['S', 'H', 'D', 'C'].map((x) => tw.sh[x]);
  const ewPts = E.maxHcp - nv.pts - sv.pts + tw.hcp;
  const ewSh = rem.map((n, i) => n - nv.sh[i] - sv.sh[i] + twSh[i]);
  const dp = t.pts - (E.maxHcp + tw.hcp);
  const offs = [];
  for (let i = 0; i < 4; i++) {
    const d = t.sh[i] - (rem[i] + twSh[i]); if (!d) continue;
    const n = Math.abs(d), w = String(NUM_WORD[n] || n);
    offs.push(w + ' ' + SUIT_WORD[['S', 'H', 'D', 'C'][i]] + (n > 1 ? 's' : '') + (d > 0 ? ' too many' : ' short'));
  }
  const playedPts = 40 - E.maxHcp;
  const note = '';
  const missing = ['W', 'E'].some((d) => {
    const c = parseInt(E.est[d].count, 10);
    return isNaN(c) || NUMS(E.est[d].pattern).map(Number).length !== 4;
  });
  return { ewPts, ewSh, dp, offs, note, missing, played: playedPts > 0, fault: visibleHandFault() };
}
// The numbers a seat is showing right now: the phone panel being edited counts as typed, so the two
// lines move as the player taps + and -, not only after Done.
function estVal(d) {
  const p = (isM() && panel && pv && pv[d]) ? pv[d] : null;
  if (p) return { pts: p.pts, sh: p.sh.slice() };
  const c = parseInt(E.est[d].count, 10);
  const q = NUMS(E.est[d].pattern).map(Number);
  return { pts: isNaN(c) ? 0 : c, sh: q.length === 4 ? q : [0, 0, 0, 0] };
}
function estSum() {
  let pts = 0; const sh = [0, 0, 0, 0];
  for (const d of DIRS) {
    const v = estVal(d); pts += v.pts; v.sh.forEach((n, i) => { sh[i] += n; });
  }
  return { pts, sh };
}
// Avi's own wording from the WPF original, kept as it is.
const PROMPT = 'Fill in East West points and shape';
const SUIT_WORD = { S: 'spade', H: 'heart', D: 'diamond', C: 'club' };
const NUM_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
const SYM = ['\u2660', '\u2665', '\u2666', '\u2663'];
// Suit symbols for the messages, in the app's own colours: hearts and diamonds red, spades and clubs black.
const SUIT_HTML = ['<span style="color:#111">♠</span>', '<span style="color:#c62828">♥</span>', '<span style="color:#c62828">♦</span>', '<span style="color:#111">♣</span>'];
// Why a Next/Done is refused: the leading name is always the hand at fault, and when the
// sentence itself names the hand there is no prefix.
function whyBlocked(d) {
  const nm = DIR_NAME[d];
  const pat = E.getUserPattern(d);
  if (pat.err) return nm + ': the cards per suit are not filled in - four numbers, spades to clubs.';
  const real = E.hands[d].getHandBridgePattern();
  for (let i = 0; i < 4; i++) if (pat.p[i] !== real[i]) return nm + ': the cards per suit do not match the hand - the ' + SUIT_HTML[i] + ' count is wrong.';
  const c = E.getUserCount(d);
  if (c.err) return nm + ': the points are not filled in.';
  if (c.n !== E.hands[d].getHandBridgeCount()) return nm + ': the points do not match the hand.';
  return nm + ': the estimate is not right yet.';
}
function whyEst() {
  for (const x of DIRS) {
    if (isNaN(parseInt(E.est[x].count, 10))) return DIR_NAME[x] + ': the points are missing.';
    if (NUMS(E.est[x].pattern).map(Number).length !== 4) return DIR_NAME[x] + ': the cards per suit are missing.';
  }
  // Same sentences as the two lines on screen, so the refusal and the block never disagree.
  const r = estReport();
  if (r.fault) return r.fault;
  if (r.dp !== 0) return `Points: East and West hold ${r.ewPts}. ${Math.abs(r.dp)} ${Math.abs(r.dp) === 1 ? 'point' : 'points'} ${r.dp > 0 ? 'too many.' : 'short.'}`;
  if (r.offs.length) return `Suits: East and West hold ${r.ewSh.map((n, i) => SYM[i] + n).join(' ')}. ${capFirst(r.offs.join(', '))}.`;
  return 'The four hands do not add up yet.';
}
const needEst = () => !!(started && E.estimatesLocked && !E.timerRunning && !E.finished && !weDone && (E.playerToPlay === 'N' || E.playerToPlay === 'S'));
const turnSeat = () => (started && E.estimatesLocked && !E.timerRunning && !E.finished && (E.playerToPlay === 'N' || E.playerToPlay === 'S')) ? E.playerToPlay : null;

const isM = () => ((document.getElementById('app') || {}).parentElement ? document.getElementById('app').parentElement.clientWidth : window.innerWidth) < 700;
let panel = null, pTab = 'W', pv = {}, mbodyScroll = 0, pickSuit = null, weDone = false;
document.addEventListener('scroll', (e) => { const t = e.target; if (t && t.classList && t.classList.contains('mbody')) mbodyScroll = t.scrollTop; }, true);
const NUMS = (str) => String(str || '').match(/\d+/g) || [];
function loadPv(d) {
  const c = parseInt(E.est[d].count, 10), p = NUMS(E.est[d].pattern).map(Number);
  // West and East are cleared for every new trick, so their panel starts empty and he builds the numbers himself.
  if ((d === 'W' || d === 'E') && isNaN(c)) { pv[d] = { pts: 0, sh: [0, 0, 0, 0] }; return; }
  pv[d] = { pts: isNaN(c) ? 10 : c, sh: p.length === 4 ? p : [3, 3, 3, 4] };
}
function savePv(d) { if (!isM() || !pv[d]) return; E.est[d].count = String(pv[d].pts); E.est[d].pattern = pv[d].sh.join(','); }
function mhint() { return hintText(); }
const chip = (d) => `<div class="chip">Pts <b>${esc(E.est[d].count || '-')}</b> · <b>${esc(E.est[d].pattern || '-')}</b></div>`;
function panelHtml(d, title, okLabel, tabs) {
  const v = pv[d]; const tot = v.sh.reduce((x, y) => x + y, 0);
  const cols = [['♠', '#fff'], ['♥', '#ff8a8a'], ['♦', '#ff8a8a'], ['♣', '#fff']];
  if (tabs) {
    const sx = cols.map(([sy, c], i) => `<div class="sx"><div class="l" style="color:${c}">${sy} <b>${v.sh[i]}</b></div><div class="pm"><button data-a="ps" data-i="${i}" data-v="-1">−</button><button data-a="ps" data-i="${i}" data-v="1">+</button></div></div>`).join('');
    // Show what the four hands have to add up to right now (it drops as tricks are played) and what the
    // numbers on screen add up to, so a wrong total is visible before Done is pressed.
    // The same two lines as the desktop bar: points on one, suits on the other.
    const tgt = `<div class="tgt">${needLines()}</div>`;
    return `<div class="sheet cp"><div class="tabs"><button class="${d === 'W' ? 'on' : ''}" data-a="ptab" data-d="W">West</button><button class="${d === 'E' ? 'on' : ''}" data-a="ptab" data-d="E">East</button><button class="dn" data-a="pok">${okLabel}</button></div>
<div class="pmsg"></div>${tgt}
<div class="row"><div>Points <small>(A4 K3 Q2 J1)</small></div><div class="st"><button data-a="pp" data-v="-1">−</button><span>${v.pts}</span><button data-a="pp" data-v="1">+</button></div></div>
<div class="suits">${sx}</div></div>`;
  }
  const sx = cols.map(([sy, c], i) => `<div class="sx"><div class="l" style="color:${c}">${sy}</div><button data-a="ps" data-i="${i}" data-v="1">▲</button><span>${v.sh[i]}</span><button data-a="ps" data-i="${i}" data-v="-1">▼</button></div>`).join('');
  return `<div class="sheet"><h3>${title}</h3>
<div class="row"><div>Points (A4 K3 Q2 J1)</div><div class="st"><button data-a="pp" data-v="-1">−</button><span>${v.pts}</span><button data-a="pp" data-v="1">+</button></div></div>
<div class="suits">${sx}</div><div class="pmsg"></div><div class="ok"><div>${tot}/13 cards ${tot === 13 ? '✓' : ''}</div><button data-a="pok">${okLabel}</button></div></div>`;
}
// Phone: tapping a card in the hand opens that suit spread out, so the exact card is easy to hit.
// There is no row of suit symbols; the spread is the only extra view, and it can be closed again.
function suitPicker(d, W) {
  const h = E.hands[d]; if (!h) return '';
  if (!pickSuit) return '';
  const cards = h.cards.map((c, i) => ({ c, i })).filter((o) => o.c.suit === pickSuit);
  if (!cards.length) return '';
  const gap = 8, n = cards.length;
  const pw = Math.max(30, Math.min(64, Math.floor((W - 24 - gap * (n - 1)) / Math.max(1, n))));
  return `<div class="spread">${cards.map((o) => faceHtml(o.c, 'play', `data-play="${d}" data-i="${o.i}" style="width:${pw}px;height:${Math.round(pw * 1.478)}px;--k:${pw}px"`, true)).join('')}<button class="pk x" data-a="pickclose" title="Close">\u2715</button></div>`;
}
function mobileHtml() {
  const W = Math.max(300, Math.min(document.getElementById('app').parentElement.clientWidth || 999, window.innerWidth) - 16);
  const cw = Math.min(80, Math.round(W * 0.165)), step = Math.round((W - 12 - cw) / 12);
  const sw = Math.min(50, Math.round(W * 0.12)), vs = Math.round(sw * 0.24);
  const tw = Math.min(50, Math.round(W * 0.12)), th = Math.round(tw * 1.478);
  // Trick cards are placed against the middle column's own width, not the whole screen, so they sit centred on the table.
  // The four trick cards sit centred in the table whatever height it takes: the group is 2.1 cards tall,
  // so it starts half that above the middle and the sides sit level with its upper half.
  const trickPos = (d) => d === 'N' ? `left:50%;top:calc(50% - ${Math.round(th * 1.05)}px);transform:translateX(-50%)`
    : d === 'S' ? `left:50%;top:calc(50% + ${Math.round(th * 0.05)}px);transform:translateX(-50%)`
    : d === 'W' ? `left:calc(50% - ${tw + 4}px);top:calc(50% - ${Math.round(th * 0.5)}px)`
    : `left:calc(50% + 4px);top:calc(50% - ${Math.round(th * 0.5)}px)`;
  const midH = Math.max(Math.round(sw * 1.478 + 12 * vs) + 22, Math.round(th * 2.1) + 6);
  // Last Trick: as in the original (LastTrickWindow, opened from the score button), the four cards of
  // the trick just completed, available from the moment the first trick is done.
  const ltBtn = E.lastTrick ? `<button class="btn sc" data-a="score" title="Last Trick">Last Trick<small>NS ${E.nsScore} · EW ${E.ewScore}</small></button>` : '';
  const topbar = `<div class="mrow"><div class="menu" id="help"><button class="btn" data-a="menu">Help ▾</button><div class="items"><div data-a="version">Version</div><div data-a="helpwin">Help</div><div data-a="notes">Release Note</div><div data-a="reg">Registration</div><div data-a="user">User: ${esc(user || '(none)')} ✎</div></div></div>
 <button class="btn" data-a="save" ${started ? '' : 'disabled'}>Save</button><button class="btn" data-a="load" ${started || !data.saved ? 'disabled' : ''}>Load</button>${ltBtn}<span class="sp"></span>${started ? `<button class="btn" data-a="contract">${contractText}</button><button class="btn go" data-a="start">Next</button>` : ''}<button class="btn" data-a="settings">⚙</button></div>`;
  const bottom = `<div class="mrow foot"><button class="btn" data-a="perf">Performance History</button><button class="btn" data-a="mail" style="background:none;color:#fff;text-decoration:underline">Send Mail</button><span class="sp"></span><div class="mm" style="${matchBg()}">Match ${matchPct}%</div></div>`;
  if (!started) {
    const pts = (data.history || []).slice(-6).map((l) => +l.split(',')[1]).filter((x) => !isNaN(x));
    const bars = pts.map((v) => `<span class="bar" style="height:${Math.max(4, Math.round(v * 0.4))}px"></span>`).join('');
    return `<div class="m">${topbar}<div class="mbody"><div class="welcome"><h2>Bridge Game Coach</h2><p>Practise counting in defence. Playing as <b>${esc(user || '...')}</b> ☁</p>
<div class="step"><b>1</b><span>Press Deal. You get the South hand, dummy is North.</span></div>
<div class="step"><b>2</b><span>Count the points and the suit lengths of South, then North.</span></div>
<div class="step"><b>3</b><span>Play. Before each card, estimate East and West.</span></div>
<button class="bigbtn" data-a="start">Deal a hand</button>${pts.length ? `<div class="hist">Last games: ${bars} <b>${pts[pts.length - 1]}%</b></div>` : ''}</div><div id="msg" class="mmsg"></div></div>${bottom}</div>`;
  }
  const step1 = !E.southOk, step2 = E.southOk && !E.estimatesLocked;
  if (step1 && pv.S == null) loadPv('S'); if (step2 && !pv.N) loadPv('N');
  const handsFor = `style="--cw:${cw}px;--step:${step}px;--sw:${sw}px;--vs:${vs}px"`;
  const pickN = turnSeat() === 'N' ? suitPicker('N', W) : '';
  const north = `<div class="ctr2"><div class="lbl${turnSeat() === 'N' ? ' turn' : ''}">North (dummy)</div>${pickN && pickSuit ? pickN : `<div class="hand">${handHtml('N', 'open')}</div>${pickN}`}${E.estimatesLocked ? chip('N') : ''}</div>`;
  const pickS = turnSeat() === 'S' ? suitPicker('S', W) : '';
  const south = `<div class="ctr2"><div class="lbl${turnSeat() === 'S' ? ' turn' : ''}">South (you)${E.estimatesLocked ? ' – tap a card' : ''}</div>${pickS && pickSuit ? pickS : `<div class="hand">${handHtml('S', 'open')}</div>${pickS}`}${E.estimatesLocked ? chip('S') : ''}</div>`;
  if (step1 || step2) {
    const d = step1 ? 'S' : 'N';
    return `<div class="m" ${handsFor}>${topbar}${north}<div class="mbody"><div id="msg" class="mmsg"></div>${panelHtml(d, step1 ? 'Step 1: your hand, South' : 'Step 2: dummy, North', 'Next ▸')}</div>${south}${bottom}</div>`;
  }
  let pnl = '';
  if (panel === 'WE') { if (!pv[pTab]) loadPv(pTab); pnl = panelHtml(pTab, 'Your estimate for ' + (pTab === 'W' ? 'West' : 'East'), 'Done', true); }
  const mshow = `<div class="mshow"><button class="sb" data-a="showW">${faceUp.W ? 'Hide' : 'Show'} West</button><button class="sb" data-a="showE">${faceUp.E ? 'Hide' : 'Show'} East</button></div>`;
  const trickRow = `<div class="mid" style="min-height:${midH}px;grid-template-columns:${sw}px 1fr ${sw}px"><div><div class="lbl">West</div><div class="hand v">${handHtml('W')}</div></div>
 <div class="mtrick" style="position:relative">${mshow}${DIRS.map((x) => E.shown[x] ? faceHtml(E.shown[x], '', `style="${trickPos(x)};width:${tw}px;height:${th}px;--k:${tw}px"`, true) : '').join('')}</div>
 <div><div class="lbl" style="text-align:right">East</div><div class="hand v" style="align-items:flex-end">${handHtml('E')}</div></div></div>`;
  // A revealed hand takes the place of the trick row: on a phone the two side columns are too narrow for
  // readable cards, so the hand is drawn full width, one suit per line, with the same buttons to hide it.
  const revRow = `<div class="mrev">${mshow}${faceUp.W ? `<div><div class="rlbl">West</div><div class="rev">${revHandHtml('W')}</div></div>` : ''}${faceUp.E ? `<div><div class="rlbl">East</div><div class="rev">${revHandHtml('E')}</div></div>` : ''}</div>`;
  const mid = `<div class="we"><button class="chipb${needEst() ? ' need' : ''}" data-a="pwe" data-d="W">West: <b>${esc(E.est.W.count || '-')}</b> pts · <b>${esc(E.est.W.pattern || '-')}</b> ✎</button><button class="chipb${needEst() ? ' need' : ''}" data-a="pwe" data-d="E">East: <b>${esc(E.est.E.count || '-')}</b> pts · <b>${esc(E.est.E.pattern || '-')}</b> ✎</button></div>${(faceUp.W || faceUp.E) ? revRow : trickRow}`;
  return `<div class="m" ${handsFor}>${topbar}${north}<div class="mbody${pnl ? '' : ' hasmid'}">${pnl ? '' : `<div id="hint" class="mhint">${mhint()}</div>`}<div id="msg" class="mmsg"></div>${pnl || mid}</div>${south}${bottom}</div>`;
}
let pendingFocus = null;
function render() {
  const focus = document.activeElement && document.activeElement.id;
  const sel = focus && document.activeElement.selectionStart;
  // Every render rebuilds the DOM, so keep the middle region's scroll where the player left it
  // (otherwise a tap looks like the whole page jumped/refreshed).
  const oldBody = document.querySelector('.mbody');
  const bodyScroll = Math.max(oldBody ? oldBody.scrollTop : 0, mbodyScroll);
  $('#app').innerHTML = isM() ? mobileHtml() : `
<div class="pos" style="left:8px;top:8px"><div class="menu" id="help"><button class="btn" data-a="menu">Help ▾</button><div class="items">
 <div data-a="version">Version</div><div data-a="helpwin">Help</div><div data-a="notes">Release Note</div><div data-a="reg">Registration</div><div data-a="user">User name…</div></div></div>
 <button class="btn" data-a="save" ${started ? '' : 'disabled'}>Save</button><button class="btn" data-a="load" ${started || !data.saved ? 'disabled' : ''}>Load</button></div>
<div class="pos" style="right:8px;top:8px">${E.tricksPlayed > 0 ? `<button class="btn sc" data-a="score" title="Last Trick">NS-${E.nsScore}<br>EW-${E.ewScore}<small>Last Trick</small></button>` : ''}<button class="btn" data-a="contract">${contractText}</button><button class="btn go" data-a="start">${started ? 'Next Game' : 'Start'}</button><button class="btn" data-a="settings">⚙</button></div>
<div class="pos ctr" style="top:52px"><div class="lbl${turnSeat()==='N'?' turn':''}">North (dummy)</div><div class="hand">${handHtml('N')}</div>${fields('N', `<button class="sb" data-a="nextN" ${enabled.N && !E.estimatesLocked ? '' : 'disabled'}>Next</button>`)}</div>
<div class="pos" style="left:30px;top:130px"><div class="lbl">West</div>${faceUp.W ? `<div class="rev">${revHandHtml('W')}</div>` : `<div class="hand v">${handHtml('W')}</div>`}</div>
<div class="pos" style="left:20px;top:432px;width:215px">${fields('W', `<button class="sb" data-a="showW" ${started ? '' : 'disabled'}>${faceUp.W ? 'Hide' : 'Show'}</button>`)}</div>
<div class="pos" style="right:30px;top:130px"><div class="lbl" style="text-align:right">East</div>${faceUp.E ? `<div class="rev east">${revHandHtml('E', false)}</div>` : `<div class="hand v">${handHtml('E')}</div>`}</div>
<div class="pos" style="right:20px;top:432px;width:215px">${fields('E', `<button class="sb" data-a="showE" ${started ? '' : 'disabled'}>${faceUp.E ? 'Hide' : 'Show'}</button>`)}</div>
<div class="pos trick">${DIRS.map((d) => E.shown[d] ? faceHtml(E.shown[d], '', `style="left:${trickPos[d][0]}px;top:${trickPos[d][1]}px"`, true) : '').join('')}</div>
<div class="pos ctr" style="top:440px"><div class="lbl${turnSeat()==='S'?' turn':''}">South (you) – tap a card to play</div><div class="hand">${handHtml('S')}</div>${fields('S', `<button class="sb" data-a="nextS" ${enabled.S && !E.southOk ? '' : 'disabled'}>Next</button>`)}</div>
<div class="pos" style="left:12px;top:600px"><button class="btn" data-a="perf">Performance History</button><button class="btn" data-a="mail" style="background:none;color:#fff;text-decoration:underline">Send Mail</button></div>
<div class="pos" style="left:8px;top:60px;font-size:12px;opacity:.85">User: ${user || '(none)'} ${store.ok === false ? '(cloud offline, saved here only)' : '☁ cloud save'}</div>
<div class="pos" style="right:12px;top:560px;width:190px;font-size:13px;text-align:center">Estimation Match<div class="mstrip" style="${matchBg()}">${matchPct}%</div></div>
<div class="pos" id="hint">${hintText()}</div><div class="pos" id="msg"></div>`;
  const hintEl = document.getElementById('hint'); if (hintEl && !hintEl.textContent.trim()) hintEl.style.display = 'none';
  if (pendingFocus) { const el = document.getElementById(pendingFocus); pendingFocus = null; if (el) el.focus({ preventScroll: true }); } else if (focus) { const el = document.getElementById(focus); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(sel, sel); } catch {} } }
  const newBody = document.querySelector('.mbody');
  if (newBody && bodyScroll) { newBody.scrollTop = bodyScroll; requestAnimationFrame(() => { const b = document.querySelector('.mbody'); if (b) b.scrollTop = bodyScroll; }); }
  paintMsg();
}
// An error must not look like "nothing happened": it stays on screen until the next tap.
// A message must survive a re-render (the whole screen is rebuilt on every tap).
let msgText = '', msgHtml = '';
// A message that stays on screen carries its own close button, so the player can clear it after
// reading without touching anything else. Closing changes no game state; the same action brings it back.
function paintMsg() {
  const ps = document.querySelectorAll('.pmsg'); const els = ps.length ? ps : document.querySelectorAll('#msg');
  const any = !!(msgText || msgHtml);
  for (const m of els) {
    if (!any) { m.innerHTML = ''; m.style.display = 'none'; continue; }
    m.innerHTML = (msgHtml || esc(msgText)) + '<button class="mclose" data-a="msgclose" title="Close">\u2715</button>';
    m.style.display = 'block';
  }
  const top = $('#msg'); if (top && ps.length) top.style.display = 'none';
}
function msg(t, sticky) { msgText = t || ''; msgHtml = ''; paintMsg(); clearTimeout(msg.t); if (!sticky) msg.t = setTimeout(() => { msgText = ''; msgHtml = ''; paintMsg(); }, 4500); }
function msgH(h, sticky) { msgHtml = h || ''; msgText = ''; paintMsg(); clearTimeout(msg.t); if (!sticky) msg.t = setTimeout(() => { msgText = ''; msgHtml = ''; paintMsg(); }, 4500); }
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="box">${html}<p><button class="btn" data-a="close">Close</button></p></div>`; m.hidden = false; }
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function syncEst() { for (const d of DIRS) { const c = $('#c' + d), p = $('#p' + d); if (c) E.est[d].count = c.value; if (p) E.est[d].pattern = p.value; } }

function startGame() {
  clearTimeout(timer); try { E.newDeal(); } catch { return msg('No deal found for these settings. Open the settings (gear) and change them.'); } started = true; E.estimatesLocked = false; E.southOk = false;
  faceUp = { S: true, N: false, W: false, E: false }; enabled = { S: true, N: false, W: false, E: false };
  contractText = 'Contract'; matchPct = 0; loaded = false; pendingFocus = null; pv = {}; panel = null; pickSuit = null; weDone = false; render();
}
function loadGame() {
  const r = E.loadDeal(data.saved, card); if (!r.ok) return msg(r.error); pv = {}; panel = null; pickSuit = null; weDone = false;
  started = true; E.estimatesLocked = false; E.southOk = false;
  faceUp = { S: true, N: false, W: false, E: false }; enabled = { S: true, N: false, W: false, E: false }; render();
}
function afterPlay(r) {
  weDone = false;
  sound.currentTime = 0; sound.play().catch(() => {});
  if (r.trick) { matchPct = E.match; timer = setTimeout(endTrick, 3000); }
  render();
}
function endTrick() {
  const c = E.clearTable();
  if (c.finished) { render(); return finish(); }
  if (c.computerLead) afterPlay(c.computerLead); else render();
}
function finish() {
  const r = E.result();
  const line = `${new Date().toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: false }).replace(',', '')},${r.score}`;
  data.history = [...(data.history || []), line].slice(-51);
  if (user) store.save(user, data);
  modal(`<h3>Game Over</h3><img class="big" src="${IMG[r.made ? 'trophy' : 'reward']}" alt=""><p>Estimation Score: ${r.score}%\n${r.label}\nPoints: ${r.total}\nNS tricks: ${E.nsScore}  EW tricks: ${E.ewScore}</p>`);
}
// ContractWindow: the same four columns (South, West, North, East) and up to three bids each. With a
// competitive setting on, the defenders' 1/2/3/4/X is shown in the auction the way the original shows it.
function auction() {
  const cs = E.trump, L = Number(E.contract), major = cs === 'H' || cs === 'S';
  const rank = { C: 0, D: 1, H: 2, S: 3 };
  const pass = () => ({ t: 'pass' });
  const cells = { S: [pass(), pass(), pass()], W: [pass(), pass(), pass()], N: [pass(), pass(), pass()], E: [pass(), pass(), pass()] };
  const de = E.decl.E, dw = E.decl.W;
  if (de.level) {
    const dl = Number(de.level);
    cells.E[0] = { t: 'bid', level: de.level, suit: de.suit };
    cells.S[0] = { t: '' };
    cells.S[1] = { t: 'bid', level: de.level, suit: cs };
    if (dl < 4) {
      if (rank[de.suit] >= rank[cs]) {
        cells.S[1] = { t: 'bid', level: String(major ? dl + 1 : dl + 2), suit: cs };
        cells.S[2] = { t: '' }; cells.W[2] = { t: '' };
      } else {
        cells.N[1] = { t: 'bid', level: E.contract, suit: cs };
      }
    }
    if (dl === 2 || (dl === 3 && rank[de.suit] < rank[cs] && de.suit !== 'S')) cells.N[1] = { t: 'bid', level: E.contract, suit: cs };
    if (dl === 4 && !major) { cells.S[1] = { t: 'bid', level: '5', suit: cs }; cells.S[2] = { t: '' }; cells.W[2] = { t: '' }; }
  } else {
    cells.S[0] = { t: 'bid', level: '1', suit: cs };
    cells.N[0] = { t: 'bid', level: E.contract, suit: cs };
    cells.S[2] = { t: '' }; cells.W[2] = { t: '' };
  }
  if (dw.level) {
    cells.W[0] = { t: 'bid', level: dw.level, suit: dw.level === 'X' ? null : dw.suit };
    cells.E[1] = { t: '' }; cells.N[1] = { t: '' };
  }
  const td = (c) => c.t === 'bid' ? `${c.level}${c.suit ? SUIT_SYMBOL[c.suit] : ''}` : (c.t === 'pass' ? 'Pass' : '');
  const order = ['S', 'W', 'N', 'E'];
  const head = `<tr>${order.map((d) => `<th>${DIR_NAME[d]}</th>`).join('')}</tr>`;
  const rows = [0, 1, 2].map((i) => `<tr>${order.map((d) => `<td>${td(cells[d][i])}</td>`).join('')}</tr>`).join('');
  modal(`<h3>Contract</h3><table class="au">${head}${rows}</table>`);
}
// SettingWindow.xaml, column by column and in the same order. The C# spells some of them "Compettive"/"Gramd";
// the wording here is the same option in plain English.
const OPTS_L = [
  ['majorGame', 'Major game (4♥ / 4♠)'],
  ['compettitve', 'Competitive bidding (defenders open 1 of a suit)'],
  ['slameGame', 'Slam game (6 of the suit)'],
  ['grandSlameGame', 'Grand slam game (7 of the suit)'],
  ['compettitveWeakThree', 'Bidding preemptive at level 3'],
  ['compettitveWeakFour', 'Bidding preemptive at level 4'],
  ['compettitveDouble', 'Bidding take out double'],
  ['compettitveWeakTwo', 'Bidding weak two'],
];
const OPTS_R = [
  ['minimalGame', 'Minimal game (only as many points and trumps as needed)'],
  ['minimalSlam', 'Minimal slam'],
  ['minimalGrandSlam', 'Minimal grand slam'],
  ['minorGame', 'Minor game (5♦ / 5♣)'],
];
const OPTS = [...OPTS_L, ...OPTS_R];
const GAME_KEYS = ['majorGame', 'minorGame', 'compettitve', 'slameGame', 'grandSlameGame', 'compettitveWeakTwo', 'compettitveWeakThree', 'compettitveWeakFour', 'compettitveDouble'];
function settingsHtml(err) {
  const col = (list) => `<div class="optcol">${list.map(([k, t]) => `<label class="opt"><input type="checkbox" data-a="opt" data-k="${k}" ${E.settings[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>`;
  return `<h3>Settings</h3><div class="opts">${col(OPTS_L)}${col(OPTS_R)}</div>${err ? `<p class="opterr">${err}</p>` : ''}<p style="font-weight:normal;font-size:13px">Applies from the next deal.</p>`;
}
function toggleOpt(k, on) {
  const n = { ...E.settings, [k]: on };
  E.settings = n; data.settings = { ...n };
  if (user) store.save(user, data);
  // SettingWindow.ValidateSetting: at least one game must be on, and grand slam on its own can take a while to deal.
  let err = '';
  if (!GAME_KEYS.some((g) => n[g])) err = 'Invalid selections: at least one game must be on.';
  else if (n.grandSlameGame && !GAME_KEYS.some((g) => g !== 'grandSlameGame' && n[g])) err = 'Grand slam alone: finding a deal can take a few minutes.';
  modal(settingsHtml(err));
}

function askUser() {
  return new Promise((res) => {
    const mo = $('#modal'); mo.innerHTML = `<div class="box namebox"><h3>Welcome</h3><p class="nsub">Enter your name. Your games and history are saved in the cloud under it.</p><input id="un" placeholder="Your name" autocomplete="off" value="${user}"><button class="btn" id="unok">OK</button></div>`; mo.hidden = false;
    const done = () => { const v = $('#un').value.trim(); if (!v) return; mo.hidden = true; res(v); };
    $('#unok').onclick = done; $('#un').onkeydown = (e) => { if (e.key === 'Enter') done(); }; $('#un').focus({ preventScroll: true });
  });
}
async function ensureUser(force) {
  if (!user || force) user = await askUser();
  data = { history: [], saved: null, ...(await store.load(user)) };
  if (data.settings) E.settings = { ...E.settings, ...data.settings };
}

const panelSeat = () => (!E.southOk ? 'S' : !E.estimatesLocked ? 'N' : pTab);
function doNextS() { savePv('S'); const v = E.validateCountPattern('S'); if (!v.ok) return msgH(whyBlocked('S'), true); E.southOk = true; faceUp.N = true; enabled.S = false; enabled.N = true; pendingFocus = 'cN'; loadPv('N'); render(); }
function doNextN() {
  savePv('N'); const v = E.validateCountPattern('N'); if (!v.ok) return msgH(whyBlocked('N'), true);
  E.estimatesLocked = true; enabled.N = false; enabled.W = enabled.E = true; contractText = `${E.contract}${SUIT_SYMBOL[E.trump]}`;
  pv = {}; panel = 'WE'; pTab = 'W'; const r = E.playRound('W'); return afterPlay(r);
}
document.addEventListener('input', () => { syncEst(); const h = $('#hint'); if (h) h.innerHTML = hintText(); });
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-a],[data-play],[data-open]'); 
  if (!ev.target.closest('.menu')) $('#help')?.classList.remove('open');
  if (!t) return;
  msgText = ''; msgHtml = ''; const mo = $('#msg'); if (mo) { mo.style.display = 'none'; clearTimeout(msg.t); }
  syncEst();
  if (t.dataset.open) { pickSuit = t.dataset.s; return render(); }
  if (t.dataset.play) {
    if (isM() && needEst()) { panel = 'WE'; pTab = 'W'; loadPv(pTab); msg('Set West and East first: tap the two buttons, then Done. Then play the card.', true); return render(); }
    const r = E.playRound(t.dataset.play, +t.dataset.i);
    if (!r.ok) return msg(r.error, true);
    pickSuit = null;
    for (const d of ['N', 'S']) enabled[d] = false; return afterPlay(r);
  }
  const a = t.dataset.a;
  if (a === 'opt') return toggleOpt(t.dataset.k, t.checked);
  if (a === 'menu') return $('#help').classList.toggle('open');
  $('#help')?.classList.remove('open');
  if (a === 'close') return ($('#modal').hidden = true);
  if (a === 'start') return startGame();
  if (a === 'nextS') return doNextS();
  if (a === 'nextN') return doNextN();
  if (a === 'pp') { const d = panelSeat(); pv[d].pts = Math.max(0, Math.min(40, pv[d].pts + +t.dataset.v)); return render(); }
  if (a === 'ps') { const d = panelSeat(); const i = +t.dataset.i; pv[d].sh[i] = Math.max(0, Math.min(13, pv[d].sh[i] + +t.dataset.v)); return render(); }
  if (a === 'ptab') { savePv(pTab); pTab = t.dataset.d; loadPv(pTab); return render(); }
  if (a === 'pwe') { pTab = t.dataset.d; loadPv(pTab); panel = 'WE'; return render(); }
  if (a === 'pick') { pickSuit = pickSuit === t.dataset.s ? null : t.dataset.s; return render(); }
  if (a === 'pickclose') { pickSuit = null; return render(); }
  if (a === 'msgclose') { msgText = ''; msgHtml = ''; clearTimeout(msg.t); paintMsg(); return; }
  if (a === 'pok') { const d = panelSeat(); savePv(d); if (d === 'S') { const r = doNextS(); if (r !== undefined) return r; } else if (d === 'N') return doNextN(); else { if (isM() && !estOk()) return msgH(whyEst(), true); weDone = true; panel = null; return render(); } return; }
  // On a phone one revealed hand at a time: two readable hands side by side do not fit.
  // On a phone there is only room for one revealed opponent hand, so opening one closes the other.
  // On a desktop-width screen both can stay open.
  if (a === 'showW') { faceUp.W = !faceUp.W; if (isM() && faceUp.W) faceUp.E = false; return render(); }
  if (a === 'showE') { faceUp.E = !faceUp.E; if (isM() && faceUp.E) faceUp.W = false; return render(); }
  if (a === 'contract') return started && E.estimatesLocked ? auction() : msg('Contract is shown after the North hand is evaluated.');
  if (a === 'score') { const l = E.lastTrick; const P = { N: [85, 0], W: [10, 58], E: [160, 58], S: [85, 116] }; return modal(l ? `<h3>Last Trick</h3><div class="lt">${DIRS.map((d) => faceHtml(l[d], '', `style="left:${P[d][0]}px;top:${P[d][1]}px;--k:62px"`, true)).join('')}</div>` : '<h3>Last Trick</h3>No trick played yet.'); }
  if (a === 'save') { data.saved = E.initHands; if (user) await store.save(user, data); return msg(user ? 'Game saved.' : 'Set a user name first (Help > User name).'); }
  if (a === 'load') return loadGame();
  if (a === 'user') { await ensureUser(true); return render(); }
  if (a === 'version') return modal('<h3>Version</h3>4.0.1');
  // A new version starts with an empty release note: the notes of earlier versions are not carried over.
  if (a === 'notes') return modal('<h3>Release Note</h3>');
  if (a === 'helpwin') return modal(`<h3>Bridge Game Coach Help</h3><ol class="hlp">
<li>Tap <b>Start</b> (top right) to deal a hand.</li>
<li>Tap <b>Contract</b> to see the bidding. You play South, North is the dummy.</li>
<li>Enter South's points and pattern, then tap <b>Next</b>.</li>
<li>Do the same for North, then tap <b>Next</b>.</li>
<li>Estimate West and East the same way. On the phone, tap each name to open its panel.</li>
<li>A card already on the table counts for the side that played it.</li>
<li>West leads. Before each of your cards, the four estimates must add up to the points and cards not yet played.</li>
<li>Tap a card in South's hand, or in North's when it is the dummy's turn.</li>
<li><b>Match</b> shows how close your estimate was. <b>Last Trick</b> shows the trick just played.</li>
</ol>`);
  if (a === 'reg') return modal(`<h3>Registration</h3>Thank you for choosing Bridge Game Coach! We are excited to have you on board and look forward to providing you with a seamless and rewarding experience.\n\nTo complete your registration , please send a mail to: <a href="mailto:BridgeTrainerGame@gmail.com" target="_blank" rel="noopener">BridgeTrainerGame@gmail.com</a>\n\nIf you have any questions or encounter any issues during the registration process,please don't hesitate to reach out. We are here to assist you and ensure a smooth onboarding experience.\n\nOnce again, welcome to Bridge Game Coach! We are excited to have you as part of our community and look forward to serving you.\n\nTutorial Video Mastering Bridge Game Coach Made Easy!\n<a href="https://www.youtube.com/watch?v=TbiOugnota8" target="_blank" rel="noopener">https://www.youtube.com/watch?v=TbiOugnota8</a>\n\nBest regards,\nAvi Berger`);
  if (a === 'mail') return modal('<h3>Send Mail</h3>Report a bug: <a href="mailto:BridgeTrainerGame@gmail.com?subject=Bridge Game Coach bug report" target="_blank">BridgeTrainerGame@gmail.com</a>');
  if (a === 'settings') return modal(settingsHtml());
  if (a === 'perf') {
    // Performance history: the same green line as before, now with a 0-100 scale, the score written over every
    // point, and the game number under it, so the estimation score % can actually be read off the window.
    const pts = (data.history || []).map((l) => +String(l).split(',')[1]).filter((v) => !isNaN(v));
    if (!pts.length) return modal('<h3>Performance History</h3>No games yet.');
    const narrow = isM(), n = pts.length;
    const W = narrow ? 296 : 560, H = narrow ? 215 : 265;
    const mL = narrow ? 30 : 40, mR = narrow ? 10 : 16, mT = narrow ? 22 : 26, mB = narrow ? 26 : 32;
    const fs = narrow ? 10 : 12;
    const px = (i) => n === 1 ? (mL + W - mR) / 2 : mL + (i * (W - mL - mR)) / (n - 1);
    const py = (v) => mT + (100 - Math.max(0, Math.min(100, v))) * (H - mT - mB) / 100;
    const grid = [0, 25, 50, 75, 100].map((v) => `<line x1="${mL}" y1="${py(v)}" x2="${W - mR}" y2="${py(v)}" stroke="${v === 0 ? '#9ccf9c' : '#d7ecd7'}" stroke-width="1"/><text x="${mL - 5}" y="${py(v) + fs / 3}" text-anchor="end" font-family="Arial" font-size="${fs}" font-weight="bold" fill="#14561c">${v}</text>`).join('');
    const step = Math.max(1, Math.ceil(n / (narrow ? 6 : 11)));
    const line = `<polyline fill="none" stroke="#2a9d2a" stroke-width="2" points="${pts.map((v, i) => `${px(i)},${py(v)}`).join(' ')}"/>`;
    const dots = pts.map((v, i) => `<circle cx="${px(i)}" cy="${py(v)}" r="${narrow ? 3 : 3.5}" fill="#1e7a2a"/>`).join('');
    const vals = pts.map((v, i) => (i % step === 0 || i === n - 1) ? `<text x="${px(i)}" y="${py(v) - 7}" text-anchor="middle" font-family="Arial" font-size="${fs}" font-weight="bold" fill="#0b3d0f">${Math.round(v)}%</text>` : '').join('');
    const games = pts.map((v, i) => (i % step === 0 || i === n - 1) ? `<text x="${px(i)}" y="${H - mB + fs + 6}" text-anchor="middle" font-family="Arial" font-size="${fs - 1}" font-weight="bold" fill="#14561c">${i + 1}</text>` : '').join('');
    return modal(`<h3>Performance History</h3><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="background:#eee;max-width:100%">${grid}${line}${dots}${vals}${games}</svg><br>Last ${n} games, estimation score %`);
  }
});
render(); ensureUser().then(render);
window.__bt = { E, startGame };


// Fit the 1000x660 table to the screen (phones). Portrait: turn the table sideways so it reads as landscape.
let turned = null; // null = automatic, true/false = user choice
function fit() {
  const app = document.getElementById('app'); if (!app) return;
  const wrap = app.parentElement;
  if (isM()) { Object.assign(app.style, { position: 'static', width: '100%', height: 'auto', transform: 'none', left: '0', top: '0', zoom: '1' }); wrap.style.height = '100%'; wrap.style.paddingTop = '0px'; wrap.style.paddingBottom = '0px'; const b = document.getElementById('fitbar'); if (b) b.style.display = 'none'; if (!app.querySelector('.m')) render(); return; }
  if (app.querySelector('.m')) { Object.assign(app.style, { width: '', height: '' }); render(); } const w = wrap.clientWidth || window.innerWidth;
  const small = Math.min(screen.width, screen.height);
  const portrait = w <= small * 1.1 && w < 700;
  const rot = turned === null ? portrait : turned && w < 1000;
  let bar = document.getElementById('fitbar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'fitbar'; bar.innerHTML = '<button class="btn" id="turnbtn" type="button">Turn view</button>'; wrap.appendChild(bar); bar.querySelector('button').onclick = () => { turned = !rot; fit(); }; }
  bar.style.display = w < 1000 ? 'block' : 'none';
  const big = Math.max(screen.width, screen.height);
  const pad = w < 1000 ? 44 : 20; wrap.style.paddingTop = pad + 'px';
  if (rot) {
    const s = Math.min(w / 660, (big - 300) / 1000);
    wrap.style.height = Math.round(1000 * s) + 44 + pad + 90 + 'px';
    const left = Math.max(0, (w - 660 * s) / 2);
    Object.assign(app.style, { zoom: '1', position: 'absolute', left: '0', top: pad + 'px', margin: '0', transformOrigin: '0 0', transform: `translate(${left + 660 * s}px,0) rotate(90deg) scale(${s})` });
  } else {
    const s = w >= 1000 ? Math.max(0.5, Math.min(0.8, w / 1000, (Math.min(screen.availHeight || 900, window.outerHeight || 900) - 230) / 660)) : Math.min(w / 1000, Math.max(0.3, (small - 120) / 660));
    wrap.style.height = Math.round(660 * s) + (w < 1000 ? 44 : 0) + pad + 90 + 'px';
    const left = Math.max(0, (w - 1000 * s) / 2);
    Object.assign(app.style, { zoom: '1', position: 'absolute', left: left + 'px', top: pad + 'px', margin: '0', transformOrigin: '0 0', transform: `scale(${s})` });
  }
}
window.addEventListener('resize', fit); window.addEventListener('orientationchange', () => setTimeout(fit, 200));
fit(); setTimeout(fit, 300);

// iOS: lock zoom/width, Enter key flow, keep the active input above the keyboard.
(function () {
  let mv = document.querySelector('meta[name=viewport]');
  if (!mv) { mv = document.createElement('meta'); mv.name = 'viewport'; document.head.appendChild(mv); }
  mv.content = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
  document.addEventListener('keydown', (e) => {
    const t = e.target; if (e.key !== 'Enter' || !t || !t.id || !/^[cp][NSWE]$/.test(t.id)) return;
    e.preventDefault(); const d = t.id[1];
    if (t.id[0] === 'c') { const p = document.getElementById('p' + d); if (p) p.focus(); return; }
    const nb = document.querySelector(`[data-a=next${d}]`);
    if (nb && !nb.disabled) nb.click(); else t.blur();
  });
  const wrap = () => document.getElementById('app') && document.getElementById('app').parentElement;
  document.addEventListener('focusin', (e) => {
    if (!e.target.matches || !e.target.matches('input') || !isM()) return;
    const mo = document.getElementById('modal'); if (mo && mo.hidden) return;
    const w = wrap(); if (w) w.style.paddingBottom = '360px';
    setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch {} }, 350);
  });
  document.addEventListener('focusout', () => setTimeout(() => { const w = wrap(); if (w && isM() && !(document.activeElement && document.activeElement.matches && document.activeElement.matches('input'))) w.style.paddingBottom = '0px'; }, 250));
})();

// Count auto-advances to Pattern (iOS number keypad has no Return); Pattern accepts plain digits (5332 -> 5,3,3,2).
(function () {
  let t = null;
  document.addEventListener('input', (e) => {
    const el = e.target; if (!el || !el.id || !/^[cp][NSWE]$/.test(el.id) || !isM()) return;
    const d = el.id[1];
    if (el.id[0] === 'c') {
      clearTimeout(t); const v = el.value.trim(); const go = () => { if (document.activeElement === el && el.value.trim() === v) { const p = document.getElementById('p' + d); if (p && !p.disabled) p.focus(); } };
      if (/^\d{2}$/.test(v)) go(); else if (/^\d$/.test(v)) t = setTimeout(go, 1000);
    } else {
      const v = el.value; if (!/[^0-9]/.test(v) && v.length >= 1 && v.length <= 4) { el.value = v.split('').join(','); }
      if (/^\d,\d,\d,\d$/.test(el.value) && (d === 'N' || d === 'S')) { syncEst(); el.blur(); }
    }
    syncEst();
  });
})();
