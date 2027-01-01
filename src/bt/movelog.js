// Move log: a local record of a hand, kept on the device and never sent to the cloud.
// It is off until the player switches it on in Settings, and it is stored per user name, so a
// fresh name always starts with it off. The hosted page runs in a sandboxed frame where the
// browser refuses local storage, so there the log lives in memory for the session only.
const PREFIX = 'bt:movelog:';
const CAP_LINES = 2000;            // newest 2,000 lines ...
const CAP_BYTES = 200 * 1024;      // ... or about 200 KB, whichever comes first
const mem = new Map();             // fallback when the browser refuses local storage
let probe = null;

function ls() {
  if (probe !== null) return probe;
  try { const k = 'bt:probe'; window.localStorage.setItem(k, '1'); window.localStorage.removeItem(k); probe = window.localStorage; }
  catch { probe = false; }
  return probe;
}
const kOn = (u) => PREFIX + 'on:' + (u || '');
const kBuf = (u) => PREFIX + 'buf:' + (u || '');

function readBuf(u) {
  const s = ls();
  let raw = null;
  if (s) { try { raw = s.getItem(kBuf(u)); } catch { raw = null; } }
  else raw = mem.get(kBuf(u)) || null;
  if (!raw) return { lines: [], deal: 0 };
  try { const o = JSON.parse(raw); return { lines: Array.isArray(o.lines) ? o.lines : [], deal: Number(o.deal) || 0 }; }
  catch { return { lines: [], deal: 0 }; }
}
function writeBuf(u, buf) {
  const raw = JSON.stringify(buf);
  const s = ls();
  if (!s) { mem.set(kBuf(u), raw); return; }
  try { s.setItem(kBuf(u), raw); }
  catch { // over quota: drop the oldest half and try once more
    buf.lines = buf.lines.slice(0, Math.max(1, Math.floor(buf.lines.length / 2)));
    buf.deal = Math.min(buf.deal, buf.lines.length - 1);
    try { s.setItem(kBuf(u), JSON.stringify(buf)); } catch {}
  }
}
// Keep the file header and the current deal even when older lines fall off the front.
function trim(buf) {
  const size = () => buf.lines.reduce((n, l) => n + l.length + 1, 0);
  while (buf.lines.length > CAP_LINES || size() > CAP_BYTES) {
    const keepFrom = Math.max(1, Math.min(buf.deal, buf.lines.length - 1));
    if (keepFrom <= 1) { // nothing older than the current deal: only then drop inside the deal
      if (buf.lines.length <= 2) break;
      buf.lines.splice(1, 1); buf.deal = Math.max(1, buf.deal - 1);
    } else { buf.lines.splice(1, 1); buf.deal = Math.max(1, buf.deal - 1); }
  }
}
export const movelog = {
  available() { return !!ls(); },
  enabled(u) {
    const s = ls();
    if (!s) return mem.get(kOn(u)) === '1';
    try { return s.getItem(kOn(u)) === '1'; } catch { return false; }
  },
  setEnabled(u, on) {
    const s = ls();
    if (!s) { mem.set(kOn(u), on ? '1' : '0'); return; }
    try { s.setItem(kOn(u), on ? '1' : '0'); } catch {}
  },
  // A new hand: the header goes in once, then a line naming the deal.
  begin(u, header, deal) {
    if (!this.enabled(u)) return;
    const buf = readBuf(u);
    if (!buf.lines.length) buf.lines.push(header);
    buf.lines.push(deal);
    buf.deal = buf.lines.length - 1;
    trim(buf); writeBuf(u, buf);
  },
  add(u, line) {
    if (!this.enabled(u)) return;
    const buf = readBuf(u);
    if (!buf.lines.length) return;
    buf.lines.push(line);
    trim(buf); writeBuf(u, buf);
  },
  clear(u) {
    const s = ls();
    if (s) { try { s.removeItem(kBuf(u)); } catch {} } else mem.delete(kBuf(u));
  },
  stats(u) { const b = readBuf(u); return { lines: b.lines.length, bytes: b.lines.reduce((n, l) => n + l.length + 1, 0) }; },
  text(u) { return readBuf(u).lines.join('\n'); },
};
