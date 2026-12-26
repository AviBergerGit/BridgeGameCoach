// Card model, ported from CardLib (Card.cs, PlayingCard.cs, Rank.cs, Suit.cs).
// Suit order (enum): Club 0 < Diamond 1 < Heart 2 < Spade 3. Aces are high (isAceHigh = true).
export const SUITS = ['C', 'D', 'H', 'S'];
export const SUIT_NAME = { C: 'club', D: 'diamond', H: 'heart', S: 'spade' };
export const SUIT_SYMBOL = { C: '♣', D: '♦', H: '♥', S: '♠' };
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const RANK_FILE = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', J: 'jack', Q: 'queen', K: 'king', A: 'ace' };
export const suitIndex = (s) => SUITS.indexOf(s);
export function card(rank, suit) {
  const v = RANKS.indexOf(rank); // 0..12, ace high
  const hcp = rank === 'A' ? 4 : v >= 9 ? v - 8 : 0; // J=1 Q=2 K=3
  return { rank, suit, v, hcp, faceup: false };
}
import { IMG } from './assets.js';
export const cardImage = (c) => IMG[`${RANK_FILE[c.rank]}_${SUIT_NAME[c.suit]}`];
export const cardName = (c) => c.rank + SUIT_SYMBOL[c.suit];
// PlayingCard operator > (same suit: rank; different suit: trump wins, else suit order)
export function greater(a, b, trump) {
  if (a.suit === b.suit) return a.v > b.v;
  const at = a.suit === trump, bt = b.suit === trump;
  if (at && !bt) return true;
  if (!at && bt) return false;
  return suitIndex(a.suit) > suitIndex(b.suit);
}
export const fullDeck = () => SUITS.flatMap((s) => RANKS.map((r) => card(r, s)));
export function shuffle(arr, rnd = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
