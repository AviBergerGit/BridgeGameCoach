// Port of the defender play in Game.cs. `st` = { hands:{N,E,S,W}, table:{N,E,S,W}, trump, roundSuit, tricksPlayed }.
// QUIRK notes mark places where the C# behaves in a way the author may not have intended; behaviour is kept.
import { SUITS, suitIndex } from './cards.js';

export function canPartnerRuff(st, dir, suit) {
  const H = st.hands;
  // direction East checks the West hand, direction West checks the East hand (as in the C#)
  if (dir === 'E') return H.W.getCountBySuit(suit) === 0 && H.S.getCountBySuit(suit) > 0 && H.N.getCountBySuit(suit) > 0 && H.W.getCountBySuit(st.trump) > 0;
  if (dir === 'W') return H.E.getCountBySuit(suit) === 0 && H.S.getCountBySuit(suit) > 0 && H.N.getCountBySuit(suit) > 0 && H.E.getCountBySuit(st.trump) > 0;
  return false;
}

// QUIRK: the C# method ends with "return false", so it is always false. Kept.
export const checkIfPartnerCanTakeTheTrick = () => false;

// QUIRK: st.table keeps the card of the previous trick for seats that have not played yet this trick
// (the C# only hides the card image, TableCard stays set). Kept: callers do not clear st.table.
export function checkIfYouCanTakeTheTrick(st, dir, c) {
  const T = st.table, tr = st.trump, rs = st.roundSuit;
  const off = (d) => T[d] && T[d].suit === tr && T[d].suit !== rs;
  if (off('N') || off('S')) return false;
  if (dir === 'W' && off('E')) return false;
  if (dir === 'E' && off('W')) return false;
  const lowerSameSuit = (d) => T[d] && c.suit === T[d].suit && c.v < T[d].v; // "playingCard < table && same suit"
  if (dir === 'W' && lowerSameSuit('E')) return false;
  if (dir === 'E' && lowerSameSuit('W')) return false;
  if (lowerSameSuit('N') || lowerSameSuit('S')) return false;
  return true;
}

export const checkForRuff = (st, dir, suit) => (canPartnerRuff(st, dir, suit) ? st.hands[dir].getLowestCard(suit) : null);

export function checkForSureWin(st, dir, suit) {
  const H = st.hands;
  if (H[dir].getCountBySuit(suit) === 0 || (dir !== 'W' && dir !== 'E')) return null;
  const others = ['N', 'E', 'S', 'W'].filter((d) => d !== dir);
  if (!others.every((d) => H[d].getCountBySuit(suit) > 0)) return null;
  const mine = H[dir].getHighestCard(suit);
  return others.every((d) => mine.v > H[d].getHighestCard(suit).v) ? mine : null;
}

export function checkForPartnerSureWin(st, dir, suit) {
  const H = st.hands;
  if (H[dir].getCountBySuit(suit) === 0 || (dir !== 'W' && dir !== 'E')) return null;
  const p = dir === 'W' ? 'E' : 'W';
  const others = ['N', 'E', 'S', 'W'].filter((d) => d !== p);
  if (!['N', 'E', 'S', 'W'].every((d) => H[d].getCountBySuit(suit) > 0)) return null;
  const pc = H[p].getHighestCard(suit);
  return others.every((d) => pc.v > H[d].getHighestCard(suit).v) ? H[dir].getLowestCard(suit) : null;
}

// QUIRK: in the opening-lead branch the C# loop "for (Suit j = i + 1; i <= Spade; i++)" advances i, not j, so only the
// suit right above i is compared (once). Port compares just that suit.
export function findLeadingCard(st, dir) {
  const H = st.hands[dir];
  for (let i = 0; i < 4; i++) {
    const s = SUITS[i];
    if (H.getCountBySuit(s) > 0 && st.trump !== s) {
      if (st.tricksPlayed === 0) {
        let c = H.getSingletonCard(s); if (c) return c;
        c = H.getHighSeqCard(s);
        if (c) {
          const j = SUITS[i + 1];
          if (j && H.getCountBySuit(j) > 0 && st.trump !== j) {
            const t = H.getHighSeqCard(j);
            if (t && c.hcp < t.hcp) c = t;
          }
          return c;
        }
        c = H.getForthBestCard(s); if (c) return c;
      } else {
        let c = checkForRuff(st, dir, s); if (c) return c;
        c = checkForSureWin(st, dir, s); if (c) return c;
        c = checkForPartnerSureWin(st, dir, s); if (c) return c;
      }
    }
  }
  for (const s of SUITS) if (H.getCountBySuit(s) > 0 && st.trump !== s) return H.getLowestCard(s);
  return null; // hand is trumps only: the C# would return null here too and fail
}

export function findBestDiscard(st, dir) {
  const H = st.hands[dir];
  let pick = null;
  for (const s of SUITS) {
    if (H.getCountBySuit(s) > 0 && st.trump !== s) {
      const c = H.getLowestCard(s);
      if (!pick) pick = c; else if (pick.v > c.v || pick.rank === 'A') pick = c;
    }
  }
  return pick;
}

// seat: 'first' | 'second' | 'third' | 'fourth'
export function playComputer(st, dir, followSuit, seat) {
  const H = st.hands[dir];
  if (!followSuit) {
    const c = findLeadingCard(st, dir);
    if (c) st.roundSuit = c.suit;
    return c;
  }
  const rs = st.roundSuit;
  let c;
  if (H.getCountBySuit(rs) > 0) {
    if (seat === 'fourth') {
      let found = false;
      for (let i = H.getCountBySuit(rs) - 1; i >= 0; i--) {
        c = H.getHighestCard(rs, i);
        if (checkIfYouCanTakeTheTrick(st, dir, c)) { found = true; break; }
      }
      if (!found) c = H.getLowestCard(rs);
    } else if (seat === 'third' && canPartnerRuff(st, dir, rs)) c = H.getHighestCard(rs);
    else if (seat === 'second') {
      if (checkIfPartnerCanTakeTheTrick()) c = H.getLowestCard(rs);
      else {
        c = H.getHighestCard(rs);
        if (!checkIfYouCanTakeTheTrick(st, dir, c)) c = H.getLowestCard(rs);
      }
    } else c = H.getLowestCard(rs);
  } else if (H.getCountBySuit(st.trump) > 0) c = H.getLowestCard(st.trump);
  else c = findBestDiscard(st, dir);
  return c;
}
export { suitIndex };
