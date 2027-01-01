// Save by user name (no password), like Bridge Mentor: Supabase RPC bt_get / bt_put (see supabase.sql).
// Local copy kept when localStorage exists (a sandboxed iframe may not have it). Cloud failure falls back to local.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const KEY = 'bt:';
const H = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
const rpc = async (fn, body) => { const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); if (!r.ok) throw new Error(fn + ' ' + r.status); return r.json(); };
const lget = (u) => { try { return JSON.parse(localStorage.getItem(KEY + u)); } catch { return null; } };
const lset = (u, d) => { try { localStorage.setItem(KEY + u, JSON.stringify(d)); } catch {} };
// How many games the page already had when it loaded the record. Every page with the same name writes the
// same row, so a page left open while the history changed would send its whole old list back and undo the
// change; only the games it added since it loaded are its own to write.
const base = {};
export const store = {
  mode: 'cloud', ok: null,
  async load(user) {
    try { const d = await rpc('bt_get', { p_username: user }); this.ok = true; if (d) { lset(user, d); base[user] = (d.history || []).length; return d; } }
    catch { this.ok = false; }
    const l = lget(user);
    base[user] = (l && l.history ? l.history.length : 0);
    return l || { history: [] };
  },
  async save(user, data) {
    lset(user, data);
    try {
      const hist = data.history || [];
      const n = base[user];
      if (n != null && n <= hist.length) {
        const cur = await rpc('bt_get', { p_username: user });
        const cloud = (cur && cur.history) || [];
        const added = hist.slice(n).filter((l) => !cloud.includes(l));
        data.history = cloud.concat(added);
      }
      this.ok = (await rpc('bt_put', { p_username: user, p_data: data })) === true;
      base[user] = (data.history || []).length;
    } catch { this.ok = false; }
    return this.ok;
  },
};
