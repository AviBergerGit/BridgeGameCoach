// Port of Performance.CaluculateMatchPresentage (West hand only).
export const parsePatternText = (txt) => { // HandView.GetUserHandPattern
  let p = String(txt).replaceAll('.', ',').replaceAll(' ', ',');
  if (p.endsWith(',')) p = p.slice(0, -1);
  const parts = p.split(',');
  const nums = parts.map((x) => (/^[+-]?\d+$/.test(x.trim()) ? parseInt(x, 10) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
};
// userHcp/userPattern are the user's West estimate; hand = West's remaining cards; tableCard = West's card this trick.
export function matchPercent({ userHcp, userPattern, hand, tableCard }) {
  if (userHcp == null || !userPattern) return null;
  let match = 100 - Math.abs(userHcp - (hand.getHandBridgeCount() + tableCard.hcp)) * 5;
  if (match < 0) return 0;
  const pat = hand.getHandBridgePattern(); // S,H,D,C
  pat[['S', 'H', 'D', 'C'].indexOf(tableCard.suit)]++;
  for (let i = 0; i < 4; i++) {
    match -= Math.abs((userPattern[i] ?? 0) - pat[i]) * 5;
    if (match < 0) return 0;
  }
  return match;
}
