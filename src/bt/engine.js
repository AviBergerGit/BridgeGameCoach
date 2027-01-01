// Game engine: port of GameView.cs / Game.cs (major-game scope). UI-free so it can be tested.
// Scope of this build: Major suit game (4H/4S), optional "Minimal game". Other settings (minor, slam, competitive
// bidding, edit cards) are not ported yet, so defender declarations are always empty.
import { fullDeck, shuffle, greater, SUITS } from './cards.js';
import { Hand } from './hand.js';
import { playComputer } from './defence.js';
import { matchPercent, parsePatternText } from './estimation.js';

export const DIRS = ['N', 'E', 'S', 'W']; // enum order North 0, East 1, South 2, West 3
export const DIR_NAME = { N: 'North', E: 'East', S: 'South', W: 'West' };
const SUIT_WORD = { S: 'Spade', H: 'Heart', D: 'Diamond', C: 'Club' };
const SYM = { S: '\u2660', H: '\u2665', D: '\u2666', C: '\u2663' };
const NUM_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const SEATS = ['first', 'second', 'third', 'fourth'];
const nextDir = (d) => DIRS[(DIRS.indexOf(d) + 1) % 4];

// MainWindow.xaml.cs starts with all twelve settings on (lines 80-91 of the original), and SettingWindow
// lets the player turn any of them off. Saved settings are merged over these.
export const DEFAULTS = {
  majorGame: true, minorGame: true, compettitve: true, slameGame: true, grandSlameGame: true,
  compettitveWeakTwo: true, compettitveWeakThree: true, compettitveWeakFour: true, compettitveDouble: true,
  minimalGame: true, minimalSlam: true, minimalGrandSlam: true,
};

export class Engine {
  constructor(settings = {}, rnd = Math.random) {
    this.settings = { ...DEFAULTS, ...settings }; this.rnd = rnd;
    this.reset();
  }
  reset() {
    this.hands = { N: null, E: null, S: null, W: null };
    this.initHands = null; // copies for save and "last deal"
    this.est = { N: { count: '', pattern: '' }, E: { count: '', pattern: '' }, S: { count: '', pattern: '' }, W: { count: '', pattern: '' } };
    this.table = { N: null, E: null, S: null, W: null }; // QUIRK kept: not cleared between tricks
    this.shown = { N: null, E: null, S: null, W: null }; // what is visible on the table now
    this.lastTrick = null;
    this.trickHistory = [];
    this.nsScore = 0; this.ewScore = 0; this.turn = 0; // turn index into SEATS
    this.playerToPlay = 'E'; this.nextPlayer = 'N'; this.roundSuit = null; this.trump = null; this.contract = '4';
    // What the four hands still hold: the full deck minus every card that has left a hand. Both counters
    // drop in playCard, card by card, so they are right at the start of a trick and in the middle of one.
    // The defenders' competitive declaration for this deal (GameView.DefenderWest/EastDeclarationLevel/Suit).
    // level is '', '1', '2', '3', '4' or 'X'; suit is one of S,H,D,C (for 'X' it is the contract suit, as in the C#).
    this.decl = { W: { level: '', suit: null }, E: { level: '', suit: null } };
    this.maxHcp = 40;
    this.maxSuit = { S: 13, H: 13, D: 13, C: 13 };
    this.matchs = new Array(13).fill(0); this.match = 0;
    this.timerRunning = false; this.finished = false;
  }
  get tricksPlayed() { return this.nsScore + this.ewScore; }

  // ---- deal (GameView.FillHands / Check4Major) ----
  check4Major(deck) {
    const { S, N } = this.hands;
    const sc = S.getHandBridgeCount(), nc = N.getHandBridgeCount();
    const sS = S.getCountBySuit('S'), sH = S.getCountBySuit('H'), nS = N.getCountBySuit('S'), nH = N.getCountBySuit('H');
    let search = true;
    if (((sS >= 5 && sS < 7) || (sH >= 5 && sH < 7)) && sc >= 12 && sc < 18) {
      if (((sS >= 5 && nS >= 3) || (sH >= 5 && nH >= 3)) && nc > 6 && nc + sc >= 25 && nc + sc <= 30) {
        if (this.settings.minimalGame) {
          if (nc + sc > 26) return true;
          if (sS + nS > 8) return true;
          if (sH + nH > 8) return true;
        }
        search = false;
        if (deck && this.hands.W.length === 0 && this.hands.E.length === 0) {
          this.fillHand(this.hands.W, deck); this.fillHand(this.hands.E, deck);
        }
        this.contract = '4';
        this.trump = sS >= 5 && nS >= 3 ? 'S' : 'H';
      }
    }
    return search;
  }
  // GameView.Check5Minor (conditions kept exactly as in the C#, including 5+ cards in BOTH minors)
  check5Minor(deck) {
    const { S, N } = this.hands;
    const sc = S.getHandBridgeCount(), nc = N.getHandBridgeCount();
    const sS = S.getCountBySuit('S'), sH = S.getCountBySuit('H'), nS = N.getCountBySuit('S'), nH = N.getCountBySuit('H');
    const sD = S.getCountBySuit('D'), sC = S.getCountBySuit('C'), nD = N.getCountBySuit('D'), nC = N.getCountBySuit('C');
    let search = true;
    if ((sD >= 5 && sD < 7) && sS <= 4 && sH <= 4 && nS <= 3 && nH <= 3 && (sC >= 5 && sC < 7) && sc >= 12 && sc < 18) {
      if (((sD >= 5 && nD >= 3) || (sC >= 5 && nC >= 3)) && nc > 6 && nc + sc >= 26 && nc + sc <= 31) {
        if (this.settings.minimalGame) {
          if (nc + sc > 26) return true;
          if (sD + nD > 8) return true;
          if (sC + nC > 8) return true;
        }
        search = false;
        if (deck && this.hands.W.length === 0 && this.hands.E.length === 0) {
          this.fillHand(this.hands.W, deck); this.fillHand(this.hands.E, deck);
        }
        this.contract = '5';
        this.trump = sD >= 5 && nD >= 3 ? 'D' : 'C';
      }
    }
    return search;
  }
  // Cards.Cards.getBridgeValueBySuit / getCountOfHighCardsBySuit
  suitHcp(hand, s) { return hand.cards.reduce((n, c) => n + (c.suit === s ? c.hcp : 0), 0); }
  suitHighCount(hand, s) { return hand.cards.reduce((n, c) => n + (c.suit === s && c.hcp > 0 ? 1 : 0), 0); }
  // GameView.CheckForSlam: 6 of the suit, 32-36 points together.
  checkSlam(deck) {
    const { S, N } = this.hands;
    const sc = S.getHandBridgeCount(), nc = N.getHandBridgeCount();
    const sS = S.getCountBySuit('S'), sH = S.getCountBySuit('H'), sD = S.getCountBySuit('D'), sC = S.getCountBySuit('C');
    const nS = N.getCountBySuit('S'), nH = N.getCountBySuit('H'), nD = N.getCountBySuit('D'), nC = N.getCountBySuit('C');
    let search = true;
    const five = (s) => s >= 5 && s < 7;
    if ((five(sS) || five(sD) || five(sC) || five(sH)) && sc >= 12) {
      if (((sS >= 5 && nS >= 3) || (sD >= 5 && nD >= 3) || (sC >= 5 && nC >= 3) || (sH > 5 && nH > 3)) &&
          nc > 6 && nc + sc >= 32 && nc + sc <= 36) {
        if (this.settings.minimalSlam) {
          if (nc + sc > 33) return true;
          if (sS + nS > 8) return true;
          if (sH + nH > 8) return true;
          if (sD + nD > 8) return true;
          // The C# adds South's clubs to itself here (soutClubSuit + soutClubSuit); kept as it is there.
          if (sC + sC > 8) return true;
        }
        search = false;
        if (deck) { this.fillHand(this.hands.W, deck); this.fillHand(this.hands.E, deck); }
        this.contract = '6';
        if (sS >= 5 && nS >= 3) this.trump = 'S';
        else if (sH >= 5 && nH >= 3) this.trump = 'H';
        else if (sD >= 5 && nD >= 3) this.trump = 'D';
        else this.trump = 'C';
      }
    }
    return search;
  }
  // GameView.CheckForGrandSlam: 7 of the suit, 37-40 points together.
  checkGrandSlam(deck) {
    const { S, N } = this.hands;
    const sc = S.getHandBridgeCount(), nc = N.getHandBridgeCount();
    const sS = S.getCountBySuit('S'), sH = S.getCountBySuit('H'), sD = S.getCountBySuit('D'), sC = S.getCountBySuit('C');
    const nS = N.getCountBySuit('S'), nH = N.getCountBySuit('H'), nD = N.getCountBySuit('D'), nC = N.getCountBySuit('C');
    let search = true;
    const five = (s) => s >= 5 && s < 7;
    if ((five(sS) || five(sD) || five(sC) || five(sH)) && sc >= 12) {
      if (((sS >= 5 && nS >= 3) || (sD >= 5 && nD >= 3) || (sC >= 5 && nC >= 3) || (sH > 5 && nH > 3)) &&
          nc > 6 && nc + sc >= 37 && nc + sc <= 40) {
        if (this.settings.minimalGrandSlam) {
          if (nc + sc > 38) return true;
          if (sS + nS > 8) return true;
          if (sH + nH > 8) return true;
          if (sD + nD > 8) return true;
          if (sC + sC > 8) return true;
        }
        search = false;
        if (deck) { this.fillHand(this.hands.W, deck); this.fillHand(this.hands.E, deck); }
        this.contract = '7';
        if (sS >= 5 && nS >= 3) this.trump = 'S';
        else if (sH >= 5 && nH >= 3) this.trump = 'H';
        else if (sD >= 5 && nD >= 3) this.trump = 'D';
        else this.trump = 'C';
      }
    }
    return search;
  }
  // The competitive checks all look for the normal game first and then ask whether a defender would bid.
  gameSearch(deck) {
    let search = this.check5Minor(deck);
    if (search) search = this.check4Major(deck);
    return search;
  }
  // GameView.CheckCompettive: a defender with 5+ in another suit and more than 12 points opens 1.
  checkCompettive(deck) {
    let search = this.gameSearch(deck);
    if (!search) {
      search = true;
      for (const s of ['C', 'D', 'H', 'S']) {
        if (this.hands.W.getCountBySuit(s) >= 5 && this.trump !== s && this.hands.W.getHandBridgeCount() > 12) { this.decl.W = { level: '1', suit: s }; return false; }
        if (this.hands.E.getCountBySuit(s) >= 5 && this.trump !== s && this.hands.E.getHandBridgeCount() > 12) { this.decl.E = { level: '1', suit: s }; return false; }
      }
    }
    return search;
  }
  // GameView.CheckCompettiveWeakTwo: East with exactly 6 cards, 6-9 points, suit value 3+ and more than one honour.
  checkCompettiveWeakTwo(deck) {
    let search = this.gameSearch(deck);
    if (!search) {
      search = true;
      const E = this.hands.E;
      for (const s of ['D', 'H', 'S']) {
        if (E.getCountBySuit(s) === 6 && this.trump !== s && E.getHandBridgeCount() >= 6 && E.getHandBridgeCount() <= 9 &&
            this.suitHcp(E, s) >= 3 && this.suitHighCount(E, s) > 1) { this.decl.E = { level: '2', suit: s }; return false; }
      }
    }
    return search;
  }
  // GameView.CheckCompettiveWeakThree: exactly 7 cards, 6-9 points, West or East.
  checkCompettiveWeakThree(deck) {
    let search = this.gameSearch(deck);
    if (!search) {
      search = true;
      for (const s of ['C', 'D', 'H', 'S']) {
        for (const d of ['W', 'E']) {
          const H = this.hands[d];
          if (H.getCountBySuit(s) === 7 && this.trump !== s && H.getHandBridgeCount() >= 6 && H.getHandBridgeCount() <= 9 &&
              this.suitHcp(H, s) >= 3 && this.suitHighCount(H, s) > 1) { this.decl[d] = { level: '3', suit: s }; return false; }
        }
      }
    }
    return search;
  }
  // GameView.CheckCompettiveWeakFour: exactly 8 cards, 6-9 points, West or East, never in spades (Club..Heart in the C#).
  checkCompettiveWeakFour(deck) {
    let search = this.gameSearch(deck);
    if (!search) {
      search = true;
      for (const s of ['C', 'D', 'H']) {
        for (const d of ['W', 'E']) {
          const H = this.hands[d];
          if (H.getCountBySuit(s) === 8 && this.trump !== s && H.getHandBridgeCount() >= 6 && H.getHandBridgeCount() <= 9 &&
              this.suitHcp(H, s) >= 3 && this.suitHighCount(H, s) > 1) { this.decl[d] = { level: '4', suit: s }; return false; }
        }
      }
    }
    return search;
  }
  // GameView.CheckCompettiveDouble: West with 12+ points and 3+ cards in each of the other three suits doubles.
  checkCompettiveDouble(deck) {
    let search = this.gameSearch(deck);
    if (!search) {
      search = true;
      const W = this.hands.W;
      if (W.getHandBridgeCount() < 12) return search;
      const others = { S: ['H', 'D', 'C'], H: ['S', 'D', 'C'], D: ['S', 'H', 'C'], C: ['S', 'H', 'D'] }[this.trump];
      if (others.every((s) => W.getCountBySuit(s) >= 3)) { this.decl.W = { level: 'X', suit: this.trump }; return false; }
    }
    return search;
  }
  // GameView.CheckForGame: the order below is the order in the C# and decides which deal the app looks for first.
  checkForGame(deck) {
    this.decl = { W: { level: '', suit: null }, E: { level: '', suit: null } };
    let search = true;
    if (search && this.settings.grandSlameGame) search = this.checkGrandSlam(deck);
    if (search && this.settings.slameGame) search = this.checkSlam(deck);
    if (search && this.settings.compettitveWeakFour) search = this.checkCompettiveWeakFour(deck);
    if (search && this.settings.compettitveWeakThree) search = this.checkCompettiveWeakThree(deck);
    if (search && this.settings.compettitveWeakTwo) search = this.checkCompettiveWeakTwo(deck);
    if (search && this.settings.compettitve) search = this.checkCompettive(deck);
    if (search && this.settings.compettitveDouble) search = this.checkCompettiveDouble(deck);
    if (search && this.settings.minorGame) search = this.check5Minor(deck);
    if (search && this.settings.majorGame) search = this.check4Major(deck);
    return search;
  }
  fillHand(hand, deck) { for (let i = 0; i < 13; i++) hand.cards.push(deck.shift()); hand.sort(); }
  newDeal() {
    this.reset();
    // No game type on at all: nothing can be dealt, so say it at once instead of searching.
    if (!['majorGame', 'minorGame', 'compettitve', 'slameGame', 'grandSlameGame', 'compettitveWeakTwo', 'compettitveWeakThree', 'compettitveWeakFour', 'compettitveDouble'].some((k) => this.settings[k])) throw new Error('no game selected');
    let search = true, guard = 0; const t0 = Date.now();
    while (search && guard++ < 1500000 && Date.now() - t0 < 8000) {
      const deck = shuffle(fullDeck(), this.rnd);
      this.hands = { S: new Hand(), N: new Hand(), W: new Hand(), E: new Hand() };
      this.fillHand(this.hands.S, deck); this.fillHand(this.hands.N, deck);
      search = this.checkForGame(deck);
    }
    this.dealTries = guard;
    if (search) throw new Error('no deal found');
    this.snapshot();
    this.playerToPlay = 'E';
    return this.hands;
  }
  snapshot() { this.initHands = Object.fromEntries(DIRS.map((d) => [d, this.hands[d].cards.map((c) => ({ rank: c.rank, suit: c.suit }))])); }
  // Load saved hands (GameView.LoadHands): minimal game switched off before the contract check.
  loadDeal(saved, card) {
    this.reset();
    this.hands = Object.fromEntries(DIRS.map((d) => { const h = new Hand(saved[d].map((c) => card(c.rank, c.suit))); h.sort(); return [d, h]; }));
    const s = { ...this.settings, minimalGame: false, minimalSlam: false, minimalGrandSlam: false };
    const keep = this.settings; this.settings = s;
    const none = this.checkForGame(null); this.settings = keep;
    if (none) return { ok: false, error: 'Could not find a contract  for this deal \r\n New Game  !!!' };
    this.snapshot();
    return { ok: true };
  }

  // ---- estimate fields ----
  getUserCount(d) {
    const t = this.est[d].count;
    if (t === '') return { err: `Please Evaluate ${DIR_NAME[d]} High Card Points.` };
    if (!/^\s*[+-]?\d+\s*$/.test(t)) return { err: 'Hands Count Must Be an Integer Number.' };
    return { n: parseInt(t, 10) };
  }
  getUserPattern(d) {
    const t = this.est[d].pattern;
    if (t === '') return { err: `Please Estimate ${DIR_NAME[d]} Pattern - Shoud be S,H,D,C.` };
    const p = parsePatternText(t);
    if (!p) return { err: 'Incorrect Pattern - Shoud be S,H,D,C' };
    return { p };
  }
  validateCountPattern(d) { // HandView.ValidateCountPatter (used by the Next buttons)
    const pat = this.getUserPattern(d); if (pat.err) return { ok: false, error: pat.err };
    const real = this.hands[d].getHandBridgePattern();
    for (let i = 0; i < 4; i++) {
      if (pat.p[i] !== real[i]) return { ok: false, error: `Incorrect Pattern ${this.est[d].pattern} - Shoud be S,H,D,C.` };
    }
    const c = this.getUserCount(d); if (c.err) return { ok: false, error: c.err };
    if (c.n !== this.hands[d].getHandBridgeCount()) return { ok: false, error: `Incorrect Hight Card Points ${c.n}.` };
    return { ok: true };
  }
  updateHandTxt(d, card) { // the seat's own estimate drops the card it played
    const c = this.getUserCount(d); const p = this.getUserPattern(d);
    if (c.err || p.err) return;
    this.est[d].count = String(c.n - card.hcp);
    p.p[['S', 'H', 'D', 'C'].indexOf(card.suit)]--;
    this.est[d].pattern = `${p.p[0]},${p.p[1]},${p.p[2]},${p.p[3]}`;
  }

  // ---- validations (GameView.Validate*) ----
  // The points and the suits West and East have already put on the table this trick. Their number
  // includes the card they played, the way he counts it and the way the match is scored, so the check
  // counts it on their side too.
  tableWE() {
    let hcp = 0; const sh = { S: 0, H: 0, D: 0, C: 0 };
    for (const d of ['W', 'E']) { const c = this.shown[d]; if (c) { hcp += c.hcp; sh[c.suit]++; } }
    return { hcp, sh };
  }
  validateHighCardPoints() {
    let sum = 0;
    for (const d of DIRS) { const c = this.getUserCount(d); if (c.err) return c.err; sum += c.n; }
    const need = this.maxHcp + this.tableWE().hcp;
    if (sum === need) return null;
    // Plain: only how much is over or short. The two lines on screen carry the numbers.
    const d = sum - need, n = Math.abs(d);
    return `Points: ${n} ${n === 1 ? 'point' : 'points'} ${d > 0 ? 'too many' : 'short'}.`;
  }
  checkForAKinSuit(hand) {
    for (const s of SUITS) if (s !== this.trump) { const c = hand.getHighSeqCard(s); if (c && c.rank === 'A') return true; }
    return false;
  }
  // GameView.ValidateEstimateHighCardPoints: in the first trick the estimate must fit the bidding.
  declHcpError() {
    const dw = this.decl.W, de = this.decl.E;
    const wc = this.getUserCount('W').n, ec = this.getUserCount('E').n;
    if (dw.level === '1' || dw.level === 'X') { if (wc < 12) return 'West: the bidding says 12 points or more. Check the bidding.'; }
    if (dw.level === '3' || dw.level === '4') {
      if (wc > 9) return 'West: the bidding says 6 to 9 points. Check the bidding.';
      if (wc < 6) return 'West: the bidding says 6 to 9 points. Check the bidding.';
    }
    if (de.level === '1') { if (ec < 12) return 'East: the bidding says 12 points or more. Check the bidding.'; }
    if (de.level === '2' || de.level === '3' || de.level === '4') {
      if (ec > 9) return 'East: the bidding says 6 to 9 points. Check the bidding.';
      if (ec < 6) return 'East: the bidding says 6 to 9 points. Check the bidding.';
    }
    return null;
  }
  // GameView.ValidatehighPatern, the part that reads the bidding.
  declPatternError(P) {
    const idx = { S: 0, H: 1, D: 2, C: 3 };
    const word = (s, n) => SUIT_WORD[s].toLowerCase() + (n === 1 ? '' : 's');
    for (const d of ['W', 'E']) {
      const dec = this.decl[d], p = P[d], nm = DIR_NAME[d];
      if (!dec.level) continue;
      if (dec.level === 'X') {
        const others = { S: ['H', 'D', 'C'], H: ['S', 'D', 'C'], D: ['S', 'H', 'C'], C: ['S', 'H', 'D'] }[this.trump];
        for (const s of others) if (p[idx[s]] < 3) return `${nm}: the double says 3 or more ${word(s, 3)}. Check the bidding.`;
        continue;
      }
      const s = dec.suit, have = p[idx[s]];
      const need = dec.level === '1' ? 5 : Number(dec.level) + 4; // 1 -> 5+, 2 -> 6, 3 -> 7, 4 -> 8
      const exact = dec.level !== '1';
      if (exact ? have !== need : have < need) {
        return `${nm}: the bidding says ${exact ? 'exactly ' : need + ' or more '}${exact ? need : ''}${exact ? ' ' : ''}${word(s, need)}. Check the bidding.`;
      }
    }
    return null;
  }
  validateEstimateHighCardPoints(direction) {
    if (this.tricksPlayed === 0) {
      const dErr = this.declHcpError(); if (dErr) return dErr;
      if (direction === 'N') {
        let lead = this.table.W.hcp;
        if (lead > 1) lead = lead + lead - 1;
        if (this.getUserCount('W').n < lead) return `West High Point Count Below ${lead}. Check lead.`;
      }
      if (this.checkForAKinSuit(this.hands.E) && this.getUserCount('E').n < 3) return 'East: the estimate is below 3 points. A and K are missing and the lead is not the A.';
    }
    return null;
  }
  validateHighPattern() {
    const P = {};
    for (const d of DIRS) { const r = this.getUserPattern(d); if (r.err) return r.err; P[d] = r.p; }
    if (DIRS.some((d) => P[d].length < 4)) return 'Incorrect Pattern - Should be S,H,D,C';
    if (this.tricksPlayed === 0) { const dErr = this.declPatternError(P); if (dErr) return dErr; }
    const idx = { S: 0, H: 1, D: 2, C: 3 };
    const tw = this.tableWE();
    for (const s of ['S', 'H', 'D', 'C']) {
      const i = idx[s];
      // East and West hold no trump in their hands (a trump they have already played does not count here)
      if (this.trump === s && P.E[i] + P.W[i] - tw.sh[s] !== 0) {
        const total = DIRS.reduce((n, d) => n + P[d][i], 0);
        const need = this.maxSuit[s] + tw.sh[s];
        if (total !== need) {
          const d = total - need, n = Math.abs(d);
          const nm = SUIT_WORD[s].toLowerCase() + (n > 1 ? 's' : '');
          return `Suits: ${cap(NUM_WORD[n] || String(n))} ${nm} ${d > 0 ? 'too many' : 'short'}.`;
        }
      }
    }
    return null;
  }
  validatePlayingConditions(direction) {
    if (direction !== this.playerToPlay) return `Play Move from ${DIR_NAME[this.playerToPlay]} Please.`;
    return this.validateHighCardPoints() || this.validateEstimateHighCardPoints(direction) || this.validateHighPattern();
  }

  // ---- play ----
  get st() { return { hands: this.hands, table: this.table, trump: this.trump, roundSuit: this.roundSuit, tricksPlayed: this.tricksPlayed }; }
  playCard(d, card) {
    this.hands[d].remove(card); card.faceup = true;
    this.table[d] = card; this.shown[d] = card;
    // The card has left the hand, so the requirement drops with it and that seat's own estimate drops by
    // the same card. Done here rather than at the end of the trick: the panel can be opened in the middle
    // of a trick, and there the four hands already hold one card less.
    this.maxHcp -= card.hcp; this.maxSuit[card.suit]--;
    // North and South are the hands face-up on the table, so their entries follow the cards by themselves.
    // West and East are his estimate and by his rule he re-estimates them every trick: his last numbers are
    // carried into the next trick (clearTable), never adjusted behind his back.
    if (d === 'N' || d === 'S') this.updateHandTxt(d, card);
  }
  playComputerSeat(d, follow, seat) {
    const st = { ...this.st, roundSuit: this.roundSuit };
    const c = playComputer(st, d, follow, seat);
    if (!follow && c) this.roundSuit = c.suit;
    this.playCard(d, c);
    return c;
  }
  setPlayerToPlay(d) { this.playerToPlay = d === 'N' || d === 'S' ? d : 'E'; }
  // direction: 'N' | 'S' (user clicks card index in that hand) or 'W' | 'E' (computer, cardIndex ignored)
  playRound(direction, cardIndex = 0) {
    if (this.timerRunning) return { ok: false, error: 'Please Wait for End of Round.' };
    const log = [];
    if (direction === 'W' || direction === 'E') {
      const follow = this.turn !== 0;
      const c = this.playComputerSeat(direction, follow, SEATS[this.turn]);
      log.push([direction, c]);
      this.setPlayerToPlay(nextDir(direction));
      this.turn++;
    } else {
      const err = this.validatePlayingConditions(direction);
      if (err) return { ok: false, error: err };
      const card = this.hands[direction].cards[cardIndex];
      if (this.turn === 0) this.roundSuit = card.suit;
      // PlayHuman
      if (!(card.suit === this.roundSuit || this.hands[direction].getCountBySuit(this.roundSuit) === 0)) {
        return { ok: false, error: `Invalid Selection - Please Choose from ${SUIT_WORD[this.roundSuit]} Suit` };
      }
      this.playCard(direction, card); log.push([direction, card]);
      // disable N/S estimate fields once play starts
      this.fieldsLocked = true;
      const wasFourth = this.turn === 3; this.turn++;
      if (!wasFourth) {
        const cd = nextDir(direction);
        const c = this.playComputerSeat(cd, true, SEATS[this.turn]);
        log.push([cd, c]); this.turn++;
      }
      this.setPlayerToPlay(DIRS[(DIRS.indexOf(direction) + 2) % 4]);
    }
    let trick = null;
    if (this.turn === 4) trick = this.finishTrick();
    return { ok: true, log, trick };
  }
  // CalulateWinningCard + estimation match + counters
  finishTrick() {
    let win = null, windir = 'N', first = true;
    for (const d of DIRS) {
      const c = this.shown[d];
      if (c.suit !== this.roundSuit && c.suit !== this.trump) continue;
      if (first) { win = c; windir = d; first = false; } else if (greater(c, win, this.trump)) { win = c; windir = d; }
    }
    if (windir === 'N' || windir === 'S') this.nsScore++; else this.ewScore++;
    this.nextPlayer = windir;
    const round = this.nsScore + this.ewScore;
    const m = matchPercent({ userHcp: this.getUserCount('W').n, userPattern: this.getUserPattern('W').p, hand: this.hands.W, tableCard: this.shown.W });
    if (m !== null) { this.match = m; if (m > 0) this.matchs[round - 1] = m; }
    this.turn = 0; this.timerRunning = true;
    // The whole trick, kept for the "tricks played" window at the end of the hand.
    this.trickHistory.push({ n: round, cards: { N: this.shown.N, E: this.shown.E, S: this.shown.S, W: this.shown.W }, winner: windir, lead: this.roundSuit });
    return { winner: windir, ns: this.nsScore, ew: this.ewScore };
  }
  // dispatcherTimer_Tick (3 s after the trick): clear table, end of game or next lead
  clearTable() {
    this.lastTrick = { ...this.shown };
    this.shown = { N: null, E: null, S: null, W: null };
    this.timerRunning = false;
    // A new trick starts here. West and East are his to estimate again, but his last numbers stay in the
    // boxes so he adjusts them instead of typing them from scratch. Nothing is recalculated for him.
    if (this.tricksPlayed === 13) { this.finished = true; return { finished: true }; }
    if (this.nextPlayer === 'N' || this.nextPlayer === 'S') { this.setPlayerToPlay(this.nextPlayer); return { finished: false }; }
    const r = this.playRound(this.nextPlayer, 0);
    return { finished: false, computerLead: r };
  }
  // ---- result (PerformanceWindow.CalulateScore / CalulateContruct) ----
  result() {
    const score = Math.trunc(this.matchs.reduce((a, b) => a + b, 0) / 13);
    const major = this.trump === 'H' || this.trump === 'S';
    let points = major ? 420 : 400, tricks = major ? 10 : 11;
    if (this.contract === '6') { tricks = 12; points = major ? 980 : 920; }
    if (this.contract === '7') { tricks = 13; points = major ? 1510 : 1440; }
    const over = this.nsScore - tricks;
    let total, label;
    const cs = this.contract + this.trump;
    if (over >= 0) { total = points + over * (major ? 30 : 20); label = over === 0 ? `Contract: ${cs}` : `Contract: ${cs}  +${over}`; }
    else { total = over * 50; label = `Contract: ${cs}  ${over}`; }
    return { score, label, total, made: over >= 0 };
  }
}
