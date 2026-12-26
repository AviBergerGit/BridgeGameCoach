// Save by user name (no password), like Bridge Mentor: Supabase RPC bt_get / bt_put (see supabase.sql).
// Local copy kept when localStorage exists (a sandboxed iframe may not have it). Cloud failure falls back to local.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const KEY = 'bt:';
const H = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
const rpc = async (fn, body) => { const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); if (!r.ok) throw new Error(fn + ' ' + r.status); return r.json(); };
const lget = (u) => { try { return JSON.parse(localStorage.getItem(KEY + u)); } catch { return null; } };
const lset = (u, d) => { try { localStorage.setItem(KEY + u, JSON.stringify(d)); } catch {} };
export const store = {
  mode: 'cloud', ok: null,
  async load(user) {
    try { const d = await rpc('bt_get', { p_username: user }); this.ok = true; if (d) { lset(user, d); return d; } }
    catch { this.ok = false; }
    return lget(user) || { history: [] };
  },
  async save(user, data) {
    lset(user, data);
    try { this.ok = (await rpc('bt_put', { p_username: user, p_data: data })) === true; } catch { this.ok = false; }
    return this.ok;
  },
};
