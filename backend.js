/* Duomenų sluoksnis: prisijungimas, įrašai su versijomis, komanda, istorija. */
window.EMT = (() => {
  const { url, key } = window.EMT_CONFIG || {};
  if (!url || !key) return null;
  const sb = window.supabase.createClient(url, key);
  let rows = new Map(), subs = [], chan = null, timer = 0, busy = null, again = false;
  const K = r => r.coll + '/' + r.id, split = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
  const fail = (code, message) => Object.assign(new Error(message || code), { code });
  /* naršyklė ne visada perduoda klaidos kodą, tada jis nustatomas pagal atsakymo būseną ir tekstą */
  const authErr = (e, bad) => fail(e.code || (e.status === 429 ? 'over_request_rate_limit' : e.status === 400 && bad ? bad : /different from the old/i.test(e.message) ? 'same_password' : /weak|at least/i.test(e.message) ? 'weak_password' : e.status >= 400 && e.status < 500 ? 'rejected' : 'unreachable'), e.message);
  const ok = ({ data, error }) => {
    if (!error) return data;
    throw fail(error.code === '23505' ? 'exists' : error.code === '42501' ? 'denied' : /last_admin/.test(error.message) ? 'last_admin' : 'unavailable', error.message);
  };
  const emit = c => { for (const s of subs) if (!c || s.c === c) s.fn(snap(s.c)); };
  const snap = c => { const docs = [...rows.values()].filter(r => r.coll === c).map(r => ({ id: r.id, data: () => structuredClone(r.data) })); return { docs, size: docs.length, metadata: { fromCache: false } }; };

  async function fetchAll() {
    const m = new Map();
    for (let from = 0; ; from += 1000) {
      const d = ok(await sb.from('records').select('*').order('coll').order('id').range(from, from + 999));
      for (const r of d) m.set(K(r), r);
      if (d.length < 1000) break;
    }
    /* perpiešiama tik tada, kai kas nors tikrai pasikeitė */
    const same = m.size === rows.size && [...m].every(([k, r]) => rows.get(k)?.version === r.version && rows.get(k)?.updated_at === r.updated_at);
    rows = m; if (!same) emit();
  }
  /* vienu metu vienas skaitymas; pakeitimas skaitymo metu paleidžia dar vieną */
  function load() {
    if (busy) { again = true; return busy; }
    return busy = (async () => { try { do { again = false; await fetchAll(); } while (again); } finally { busy = null; } })();
  }
  const quiet = () => load().catch(e => console.warn(e));
  const put = r => { rows.set(K(r), r); if (busy) again = true; emit(r.coll); return r; };

  const doc = path => {
    const [coll, id] = split(path);
    return {
      id,
      async create(data) { put(ok(await sb.from('records').insert({ coll, id, data }).select())[0]); },
      async set(data, o = {}) {
        if (!rows.has(path) && !o.ver) return this.create(data);
        let q = sb.from('records').update({ data }).eq('coll', coll).eq('id', id);
        if (o.ver) q = q.eq('version', o.ver);
        const d = ok(await q.select());
        if (!d.length) { await load(); throw fail('conflict'); }
        put(d[0]);
      },
      async update(part, o = {}) {
        for (let n = 0; n < 3; n++) {
          const r = rows.get(path); if (!r) throw fail('conflict');
          try { return await this.set({ ...r.data, ...part }, { ver: o.ver || r.version }); }
          catch (e) { if (e.code !== 'conflict' || o.ver) throw e; }
        }
        throw fail('conflict');
      },
      async delete() {
        const d = ok(await sb.from('records').delete().eq('coll', coll).eq('id', id).select('id'));
        if (!d.length && rows.has(path)) { await load(); if (rows.has(path)) throw fail('denied'); }
        rows.delete(path); if (busy) again = true; emit(coll);
      },
    };
  };
  const db = {
    doc, meta: p => rows.get(p), load,
    collection: c => ({
      doc: id => doc(c + '/' + (id || crypto.randomUUID())),
      onSnapshot(fn) { subs.push({ c, fn }); fn(snap(c)); },
    }),
    async restore(list) { for (let i = 0; i < list.length; i += 200) ok(await sb.from('records').upsert(list.slice(i, i + 200), { onConflict: 'coll,id' })); await load(); },
    dump: () => [...rows.values()].map(({ coll, id, data }) => ({ coll, id, data })),
  };
  function live() {
    chan = sb.channel('emt').on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, () => { clearTimeout(timer); timer = setTimeout(quiet, 250); })
      .subscribe(s => { if (s === 'SUBSCRIBED') quiet(); });
    /* atsarginis kelias, jei tiesioginis ryšys nutrūktų */
    setInterval(() => { if (!document.hidden) quiet(); }, 30000);
    addEventListener('focus', quiet); addEventListener('online', quiet);
  }
  /* prisegti failai: privati saugykla, atidaroma laikina nuoroda, galiojančia 60 sekundžių */
  const BUCKET = 'pasiulymai', store = () => sb.storage.from(BUCKET);
  /* saugyklos vieta sudaroma be lietuviškų raidžių ir tarpų, tikrasis vardas lieka prekės įraše */
  const safe = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
  const fileErr = e => fail(/not.?found/i.test(e.message) ? 'missing' : /row-level security|unauthorized/i.test(e.message) ? 'denied' : 'unavailable', e.message);
  return {
    db, live,
    upload: async (file, contentType, name) => {
      const path = crypto.randomUUID() + '/' + safe(name), { error } = await store().upload(path, new Blob([file], { type: contentType }), { contentType, upsert: false });
      if (error) throw fileErr(error);
      return path;
    },
    fileUrl: async (path, download) => { const { data, error } = await store().createSignedUrl(path, 60, download ? { download } : undefined); if (error) throw fileErr(error); return data.signedUrl; },
    session: async () => (await sb.auth.getSession()).data.session,
    /* vartotojo vardai yra be lietuviškų raidžių, todėl „meškauskas“ ir „meskauskas“ laikomi tuo pačiu */
    signIn: async (username, password) => { const { error } = await sb.auth.signInWithPassword({ email: username.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '@emt.invalid', password }); if (error) throw authErr(error, 'invalid_credentials'); },
    /* paskyras kuria serverio funkcija: setup, create, reset, delete */
    team: async (action, body) => {
      const { data, error } = await sb.functions.invoke('team', { body: { action, ...body } });
      if (error) throw fail('unavailable', error.message);
      if (data.error) throw fail(data.error);
      return data;
    },
    signOut: async () => { await sb.auth.signOut({ scope: 'local' }); location.hash = ''; location.reload(); },
    password: async password => { const { error } = await sb.auth.updateUser({ password }); if (error) throw authErr(error); ok(await sb.rpc('password_changed')); },
    me: async () => { const s = (await sb.auth.getSession()).data.session; return s && ok(await sb.from('members').select('*').eq('user_id', s.user.id))[0]; },
    members: async () => ok(await sb.from('members').select('*').order('created_at')),
    setRole: async (id, role) => { if (!ok(await sb.from('members').update({ role }).eq('user_id', id).select()).length) throw fail('denied'); },
    history: async before => { let q = sb.from('history').select('*').order('id', { ascending: false }).limit(100); if (before) q = q.lt('id', before); return ok(await q); },
  };
})();
