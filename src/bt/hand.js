// Port of Hand / PlayingCards (CardLib/Cards.cs). The card list is kept in SortHand order:
// suit descending (Spade, Heart, Diamond, Club), then rank descending (ace high).
// Quirks of the original are kept on purpose and marked QUIRK.
import { SUITS, suitIndex } from './cards.js';
export class Hand {
  constructor(cards = []) { this.cards = []; cards.forEach((c) => this.cards.push(c)); }
  get length() { return this.cards.length; }
  sort() {
    this.cards.sort((a, b) => suitIndex(b.suit) - suitIndex(a.suit) || b.v - a.v);
  }
  remove(c) { this.cards = this.cards.filter((x) => x !== c); }
  turnover() { this.cards.forEach((c) => (c.faceup = !c.faceup)); }
  faceUp() { this.cards.forEach((c) => (c.faceup = true)); }
  faceDown() { this.cards.forEach((c) => (c.faceup = false)); }
  bySuit(s) { return this.cards.filter((c) => c.suit === s); }
  getCountBySuit(s) { return this.bySuit(s).length; }
  getHandBridgeCount() { return this.cards.reduce((n, c) => n + c.hcp, 0); }
  getHandBridgePattern() { return ['S', 'H', 'D', 'C'].map((s) => this.getCountBySuit(s)); } // S,H,D,C
  // last card of the suit in list order = lowest
  getLowestCard(s) { const l = this.bySuit(s); return l.length ? l[l.length - 1] : null; }
  // i-th highest of the suit (0 = highest). Original returns null when asked for more than the suit holds.
  getHighestCard(s, count = 0) {
    const l = this.bySuit(s);
    if (l.length < count) return null;
    return l.length ? l[Math.min(count, l.length - 1)] : null;
  }
  // QUIRK: "next" is the next card in the whole hand list (may be another suit); only A-K, K-Q, Q-J style
  // pairs match (card HCP above 1 and next HCP one lower). Returns null if the scan reaches the last card of the hand.
  getHighSeqCard(s) {
    if (this.getCountBySuit(s) < 2) return null;
    for (let idx = 0; idx < this.cards.length; idx++) {
      const hc = this.cards[idx];
      if (hc.suit !== s) continue;
      if (idx + 1 === this.cards.length) return null;
      const next = this.cards[idx + 1];
      if (next && hc.hcp > 1 && hc.hcp === next.hcp + 1) return hc;
    }
    return null;
  }
  // Only when the top card of the suit is J, Q or K (not Ace, not 10 or lower): returns 3 places further down the list.
  getForthBestCard(s) {
    if (this.getCountBySuit(s) < 4) return null;
    for (let idx = 0; idx < this.cards.length; idx++) {
      const hc = this.cards[idx];
      if (hc.suit !== s) continue;
      if (hc.rank === 'A') return null;
      if (hc.v > 8) return this.cards[idx + 3]; // rank above ten
    }
    return null;
  }
  // Singleton only counts when it has no honour value.
  getSingletonCard(s) {
    if (this.getCountBySuit(s) !== 1) return null;
    const c = this.bySuit(s)[0];
    return c.hcp === 0 ? c : null;
  }
}
export { SUITS };
