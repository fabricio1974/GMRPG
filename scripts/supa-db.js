/* ===== GMRPG · banco ao vivo (Supabase) =====
   Fora do Claude (GitHub Pages), oferece window.claude.use("db") com a mesma interface
   doc()/collection() que o painel usa, lendo e gravando a tabela public.gmrpg_docs.
   O Mestre grava pelos tools/mestre.py (RPC com chave); o jogador só grava nas coleções
   liberadas pela RLS (rolls, inbox, notes, choices, requests, actions, clues, links, sync).
   Atualiza ao vivo pelo Realtime do Supabase, com uma releitura completa a cada 30 s de reserva. */
(() => {
  if (window.claude && typeof window.claude.use === "function") return;
  const URL = "https://bfommmrznwqhxnkpfjla.supabase.co";
  const KEY = "sb_publishable_U3KwXKnyb92OQyEjYwSBHA_qs9nfImW";
  const H = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
  const T = "/rest/v1/gmrpg_docs";

  const store = new Map();          // path -> {data, updatedAt, version}
  const docSubs = new Map();        // path -> Set(cb)
  const colSubs = new Set();        // {name, q, cb}
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const colOf = p => p.split("/")[0];
  const idOf = p => p.split("/").slice(1).join("/");

  const docSnap = path => {
    const r = store.get(path);
    return { exists: !!r, id: idOf(path), data: () => (r ? clone(r.data) : undefined),
             updatedAt: r && r.updatedAt, version: r && r.version };
  };
  const colSnap = (name, q) => {
    let list = [];
    store.forEach((r, p) => { if (colOf(p) === name) list.push({ id: idOf(p), r }); });
    for (const w of q.where) list = list.filter(x => {
      const v = (x.r.data || {})[w[0]];
      switch (w[1]) { case "==": return v === w[2]; case "!=": return v !== w[2]; case "<": return v < w[2];
        case "<=": return v <= w[2]; case ">": return v > w[2]; case ">=": return v >= w[2];
        case "in": return (w[2] || []).includes(v); case "array-contains": return Array.isArray(v) && v.includes(w[2]); default: return true; }
    });
    if (q.order) {
      const [f, dir] = q.order, s = dir === "desc" ? -1 : 1;
      list.sort((a, b) => {
        const va = f === "updatedAt" ? a.r.updatedAt : (a.r.data || {})[f];
        const vb = f === "updatedAt" ? b.r.updatedAt : (b.r.data || {})[f];
        if (va === vb) return a.id < b.id ? -1 : 1;
        if (va === undefined || va === null) return 1;
        if (vb === undefined || vb === null) return -1;
        return (va < vb ? -1 : 1) * s;
      });
    } else list.sort((a, b) => (a.id < b.id ? -1 : 1));
    if (q.limit) list = list.slice(0, q.limit);
    const docs = list.map(x => ({ id: x.id, exists: true, data: () => clone(x.r.data), updatedAt: x.r.updatedAt, version: x.r.version }));
    return { docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn) };
  };

  const changed = new Set();
  let flushT = null;
  const touch = path => { changed.add(path); if (!flushT) flushT = setTimeout(flush, 30); };
  function flush() {
    flushT = null;
    const paths = [...changed]; changed.clear();
    const cols = new Set(paths.map(colOf));
    paths.forEach(p => (docSubs.get(p) || []).forEach(cb => { try { cb(docSnap(p)); } catch (e) { console.error(e); } }));
    colSubs.forEach(s => { if (cols.has(s.name)) try { s.cb(colSnap(s.name, s.q)); } catch (e) { console.error(e); } });
  }
  const put = (row) => {
    const prev = store.get(row.path);
    const same = prev && JSON.stringify(prev.data) === JSON.stringify(row.data) && prev.updatedAt === row.updated_at;
    store.set(row.path, { data: row.data, updatedAt: row.updated_at, version: row.version });
    if (!same) touch(row.path);
  };

  let ready;
  async function loadAll() {
    const r = await fetch(URL + T + "?select=path,data,version,updated_at&limit=5000", { headers: H });
    if (!r.ok) throw new Error("GMRPG: banco indisponível (" + r.status + ")");
    const rows = await r.json();
    const seen = new Set(rows.map(x => x.path));
    store.forEach((_, p) => { if (!seen.has(p)) { store.delete(p); touch(p); } });
    rows.forEach(put);
  }
  ready = loadAll().catch(e => console.warn(e));
  setInterval(() => { if (!document.hidden) loadAll().catch(() => {}); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadAll().catch(() => {}); });

  // Realtime (melhor esforço): se a biblioteca não carregar, a releitura de 30 s segura.
  (function rt() {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";
    s.onload = () => {
      try {
        const sb = window.supabase.createClient(URL, KEY);
        sb.channel("gmrpg").on("postgres_changes", { event: "*", schema: "public", table: "gmrpg_docs" }, ev => {
          if (ev.eventType === "DELETE") { const p = ev.old && ev.old.path; if (p && store.delete(p)) touch(p); }
          else if (ev.new) put(ev.new);
        }).subscribe();
      } catch (e) { console.warn("GMRPG realtime:", e); }
    };
    document.head.appendChild(s);
  })();

  async function writeRow(path, data) {
    const now = new Date().toISOString();
    const prev = store.get(path);
    store.set(path, { data, updatedAt: now, version: (prev && prev.version || 0) + 1 }); touch(path);
    const r = await fetch(URL + T + "?on_conflict=path", { method: "POST",
      headers: { ...H, Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify([{ path, data }]) });
    if (!r.ok) { if (prev) store.set(path, prev); else store.delete(path); touch(path);
      throw new Error("Sem permissão para gravar " + path + " (" + r.status + ")"); }
    const [row] = await r.json(); if (row) put(row);
  }

  const db = {
    doc(path) {
      return {
        id: idOf(path), path,
        async get() { await ready; return docSnap(path); },
        async set(val, opts) {
          await ready;
          const base = opts && opts.merge && store.get(path) ? store.get(path).data : {};
          return writeRow(path, opts && opts.merge ? Object.assign({}, base, val) : val);
        },
        async update(val) { await ready; if (!store.get(path)) throw new Error("Documento não existe: " + path);
          return writeRow(path, Object.assign({}, store.get(path).data, val)); },
        async delete() {
          await ready; const prev = store.get(path); store.delete(path); touch(path);
          const r = await fetch(URL + T + "?path=eq." + encodeURIComponent(path), { method: "DELETE", headers: H });
          if (!r.ok) { if (prev) { store.set(path, prev); touch(path); } throw new Error("Sem permissão para apagar " + path); }
        },
        onSnapshot(cb, err) {
          if (!docSubs.has(path)) docSubs.set(path, new Set());
          docSubs.get(path).add(cb);
          ready.then(() => { try { cb(docSnap(path)); } catch (e) { err && err(e); } });
          return () => docSubs.get(path) && docSubs.get(path).delete(cb);
        }
      };
    },
    collection(name) {
      const q = { order: null, limit: 0, where: [] };
      const api = {
        orderBy(f, dir) { q.order = [f, dir || "asc"]; return api; },
        limit(n) { q.limit = n; return api; },
        where(f, op, v) { q.where.push([f, op, v]); return api; },
        doc(id) { return db.doc(name + "/" + id); },
        async add(val) { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          await db.doc(name + "/" + id).set(val); return { id }; },
        async get() { await ready; return colSnap(name, q); },
        onSnapshot(cb, err) {
          const s = { name, q, cb }; colSubs.add(s);
          ready.then(() => { try { cb(colSnap(name, q)); } catch (e) { err && err(e); } });
          return () => colSubs.delete(s);
        }
      };
      return api;
    }
  };
  window.__GMRPG_LIVE__ = true;
  window.claude = Object.assign(window.claude || {}, { async use(what) { return what === "db" ? db : null; } });
})();
