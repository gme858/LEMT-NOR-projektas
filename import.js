/* Excel importas: perskaito lapus „Planas“ ir „Detalizacija“ ir palygina su aplikacijos įrašais.
   Nieko neįrašo – grąžina sąrašą, kurį patvirtina žmogus. */
window.EMTImport = (() => {
  /* mažas .xlsx skaitytuvas: tik reikšmės ir nuorodos, komentarai ir formatai praleidžiami */
  function open(buf) {
    let size = 0;
    const zip = fflate.unzipSync(new Uint8Array(buf), { filter: f => {
      const ok = /^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml|worksheets\/_rels\/[^/]+\.rels)$/i.test(f.name);
      if (ok && (size += f.originalSize) > 150e6) throw new Error('per didelis');
      return ok;
    } });
    const names = Object.keys(zip), get = p => { const n = names.find(x => x.toLowerCase() === p.toLowerCase()); return n ? new DOMParser().parseFromString(fflate.strFromU8(zip[n]), 'application/xml') : null; };
    const els = (d, t) => (d ? [...d.getElementsByTagNameNS('*', t)] : []);
    const rel = e => e.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || e.getAttribute('r:id');
    const rels = p => Object.fromEntries(els(get(p), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const str = e => els(e, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
    const wb = get('xl/workbook.xml'); if (!wb) throw new Error('ne xlsx');
    const ss = els(get('xl/sharedStrings.xml'), 'si').map(str), wr = rels('xl/_rels/workbook.xml.rels');
    const colN = a => [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), none = { value: null };
    return { worksheets: els(wb, 'sheet').map(sh => {
      const t = wr[rel(sh)] || '', path = t.startsWith('/') ? t.slice(1) : 'xl/' + t, doc = get(path), cells = new Map(); let last = 0;
      for (const c of els(doc, 'c')) {
        const ref = c.getAttribute('r'); if (!ref) continue;
        const ty = c.getAttribute('t'), v = els(c, 'v')[0]?.textContent; let x = null;
        if (ty === 's') x = ss[+v] ?? null; else if (ty === 'inlineStr') x = str(c); else if (ty === 'str') x = v ?? null; else if (ty === 'e') x = null; else if (ty === 'b') x = v === '1'; else if (v != null && v !== '') x = +v;
        if (x === '' || x == null) continue;
        const m = ref.match(/^([A-Z]+)(\d+)$/); last = Math.max(last, +m[2]); cells.set(m[2] + ':' + colN(m[1]), { value: x });
      }
      const hr = rels(path.replace(/([^/]+)$/, '_rels/$1.rels'));
      for (const h of els(doc, 'hyperlink')) { const m = (h.getAttribute('ref') || '').match(/^([A-Z]+)(\d+)/), u = hr[rel(h)]; if (!m || !u) continue; const k = m[2] + ':' + colN(m[1]); cells.set(k, { ...(cells.get(k) || none), hyperlink: u }); }
      const row = r => ({ getCell: i => cells.get(r + ':' + i) || none, eachCell: f => { for (let i = 1; i <= 200; i++) { const c = cells.get(r + ':' + i); if (c && c.value != null) f(c, i); } } });
      return { name: sh.getAttribute('name') || '', rowCount: last, getRow: row, getCell: a => { const m = a.match(/^([A-Z]+)(\d+)$/); return row(m[2]).getCell(colN(m[1])); }, eachRow: f => { for (let r = 1; r <= last; r++) f(row(r), r); } };
    }) };
  }
  const cell = v => {
    if (v == null) return null;
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'object') {
      if ('error' in v) return null;
      if (v.richText) return v.richText.map(r => r.text).join('');
      if ('hyperlink' in v) return cell(v.text);
      if ('formula' in v || 'sharedFormula' in v) return cell(v.result);
      return null;
    }
    return v;
  };
  const link = c => (c && c.hyperlink) || (c && c.value && typeof c.value === 'object' && c.value.hyperlink) || (typeof cell(c && c.value) === 'string' && /^https?:\/\//i.test(cell(c.value)) ? cell(c.value) : '');
  const txt = v => { v = cell(v); return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); };
  const num = v => { v = cell(v); if (typeof v === 'number') return v; if (v == null) return null; const s = String(v).replace(/[\s\u00a0€%]/g, '').replace(',', '.'); return s !== '' && Number.isFinite(+s) ? +s : null; };
  const head = v => txt(v).toLowerCase().replace(/€/g, '').replace(/\s+/g, ' ').trim();
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const yes = v => { const t = norm(cell(v)); return /^(taip|yes|true|1|x|\+)$/.test(t) ? true : /^(ne|no|false|0)$/.test(t) ? false : null; };
  /* „Excel“ datą saugo kaip dienų skaičių */
  const day = v => { v = cell(v); if (typeof v === 'number' && v > 40000 && v < 60000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10); const t = String(v ?? '').trim(); return /^20\d\d-\d\d-\d\d$/.test(t) ? t : ''; };
  const same = (a, b) => a === b || (a != null && b != null && Math.abs(a - b) < 0.005);
  const r6 = n => Math.round(n * 1e6) / 1e6;

  /* kaina be PVM ir su PVM; trūkstama apskaičiuojama tik kai žinomas tarifas */
  function price(net, gross, vat) {
    if (net == null && gross == null || net < 0 || gross < 0) return null;
    if (vat != null) { vat = vat > 0 && vat < 1 ? Math.round(vat * 100) : vat; if (vat !== 21 && vat !== 0) vat = null; }
    if (vat == null && net > 0 && gross > 0) vat = Math.abs(gross / net - 1.21) < 0.004 ? 21 : Math.abs(gross / net - 1) < 0.0005 ? 0 : null;
    if (vat == null) return gross == null ? { bad: 'nurodyta tik kaina be PVM, bet nėra tarifo' } : { price: gross, net: null, vat: null, by: 'gross' };
    return gross == null ? { price: r6(net * (1 + vat / 100)), net, vat, by: 'net' } : { price: gross, net: r6(gross / (1 + vat / 100)), vat, by: 'gross' };
  }

  function table(ws, rules) {
    for (let r = 1; r <= Math.min(12, ws.rowCount); r++) {
      const m = {}, offers = {};
      ws.getRow(r).eachCell((c, i) => {
        const h = head(c.value);
        for (const k in rules) if (m[k] == null && rules[k].test(h)) { m[k] = i; return; }
        let x;
        const put = (n, k) => { (offers[n] ||= {})[k] = i; };
        if ((x = h.match(/^tiekėjas (\d+)$/))) put(x[1], 'vendor');
        else if ((x = h.match(/^t(\d+) (vnt\. )?kaina be pvm$/))) put(x[1], 'net');
        else if ((x = h.match(/^t(\d+) (vnt\. )?kaina( su pvm)?$/))) put(x[1], 'gross');
        else if ((x = h.match(/^t(\d+) pvm/))) put(x[1], 'vat');
        else if ((x = h.match(/^t(\d+) nuoroda$/))) put(x[1], 'url');
        else if ((x = h.match(/^t(\d+) kainos užklausa$/))) put(x[1], 'ask');
        else if ((x = h.match(/^t(\d+) susisiekimo data$/))) put(x[1], 'on');
        else if ((x = h.match(/^t(\d+) užklausos pastabos$/))) put(x[1], 'memo');
      });
      if (m.id && m.name) return { row: r, m, offers: Object.keys(offers).sort((a, b) => a - b).map(k => offers[k]) };
    }
    return null;
  }
  const ASK = { no: 'Nereikia', need: 'Reikia susisiekti', asked: 'Laukiama atsakymo', got: 'Atsakymas gautas' }, RANK = Object.keys(ASK);
  /* tiekėjo užklausa: null, kai faile apie ją nieko nėra. Data reiškia, kad jau susisiekta, pastaba be būsenos – kad susisiekti reikia */
  const ask = (t, on, memo) => { let s = RANK.find(k => norm(ASK[k]) === norm(t)) || (yes(t) === true ? 'need' : yes(t) === false ? 'no' : ''); if (!s && (on || memo)) s = 'need'; if (on && s === 'need') s = 'asked'; return !s ? null : s === 'no' ? { s, on: '', memo: '' } : { s, on, memo }; };
  const askF = a => (a && a.s !== 'no' ? { ask: a.s, askedOn: a.on, askNote: a.memo } : {});
  const PR = { net: /^vnt\. kaina be pvm$/, gross: /^vnt\. kaina( su pvm| \(plano\))?$/, vat: /^pvm/ };

  function read(wb) {
    const out = { plan: [], items: [], alloc: {}, skip: [] };
    const find = n => wb.worksheets.find(w => norm(w.name) === n);
    const wp = find('planas'), wd = find('detalizacija');
    if (!wp && !wd) return null;
    const get = (ws, row, i) => (i ? ws.getRow(row).getCell(i) : null), V = c => c && c.value;
    if (wp) {
      const t = table(wp, { id: /^id$/, year: /^metai$/, group: /^grupė$/, name: /^pavadinimas$/, qty: /^kiekis$/, ...PR, note: /^pastabos$/ });
      if (t) for (let r = t.row + 1; r <= wp.rowCount; r++) {
        const g = k => V(get(wp, r, t.m[k])), id = txt(g('id')), name = txt(g('name'));
        if (!id && !name) continue;
        if (!/^20\d\d-\d{2,3}$/.test(id) || !name) { out.skip.push(`Planas, ${r} eilutė: ${!name ? 'nėra pavadinimo' : 'ID turi būti kaip 2028-25'}`); continue; }
        const p = price(num(g('net')), num(g('gross')), num(g('vat')));
        if (p && p.bad) { out.skip.push(`Planas, ${r} eilutė (${name}): ${p.bad}`); continue; }
        out.plan.push({ id, year: +id.slice(0, 4), group: txt(g('group')), name, qty: num(g('qty')), p, note: txt(g('note')) });
      }
    }
    if (wd) {
      const t = table(wd, { id: /^(plano id|eilutės id)$/, name: /^prekė/, qty: /^kiekis$/, kits: /^komplekt/, ...PR, status: /^statusas$/, note: /^pastabos$/, rid: /^įrašo id$/ });
      if (t) out.old = head(V(get(wd, t.row, t.m.id))) === 'eilutės id';
      if (t) for (let r = t.row + 1; r <= wd.rowCount; r++) {
        const g = k => V(get(wd, r, t.m[k])), id = txt(g('id')), name = txt(g('name'));
        if (!id && !name) continue;
        const where = `Detalizacija, ${r} eilutė${name ? ` (${name})` : ''}`;
        if (!id) { out.skip.push(`${where}: nenurodyta plano eilutė`); continue; }
        const p = price(num(g('net')), num(g('gross')), num(g('vat')));
        if (p && p.bad) out.skip.push(`${where}: ${p.bad}, kaina praleista`);
        const offers = [];
        t.offers.forEach((o, n) => {
          const c = k => get(wd, r, o[k]), vendor = txt(V(c('vendor'))), url = link(c('url')) || link(c('vendor')), q = price(num(V(c('net'))), num(V(c('gross'))), num(V(c('vat'))));
          if (q && q.bad) out.skip.push(`${where}, tiekėjas ${n + 1}: ${q.bad}, kaina praleista`);
          const ok = q && !q.bad && q.price > 0 ? q : null;
          const a = ask(txt(V(c('ask'))), day(V(c('on'))), txt(V(c('memo'))));
          if (vendor || url || ok || (a && a.s !== 'no')) offers.push({ vendor, url: /^https?:\/\//i.test(url) ? url : '', ...(ok || { price: null }), a });
        });
        out.items.push({ row: r, planId: id, name, qty: num(g('qty')), kits: num(g('kits')), p: p && !p.bad ? p : null, status: txt(g('status')), note: txt(g('note')), rid: txt(g('rid')), offers });
      }
    }
    for (const ws of wb.worksheets) {
      if (/^20\d\d$/.test(ws.name) && /^skirta/.test(head(ws.getCell('A3').value))) out.alloc[ws.name] = num(ws.getCell('B3').value);
      if (norm(ws.name) === 'suvestinė') {
        let hr = 0;
        ws.eachRow((row, r) => {
          if (head(row.getCell(1).value) === 'grupė') hr = r;
          if (hr && head(row.getCell(1).value) === 'skirta suma') row.eachCell((c, i) => { const y = txt(ws.getRow(hr).getCell(i).value), v = num(c.value); if (/^20\d\d$/.test(y) && v != null) out.alloc[y] = v; });
        });
      }
    }
    return out;
  }

  /* fill – užpildo tai, kas tuščia; over – keičia jau esančią reikšmę */
  function pricePart(cur, p) {
    if (!p) return null;
    const d = { price: p.price, net: p.net, vat: p.vat, by: p.by };
    if (cur.price == null) return ['fill', d];
    if (!same(cur.price, p.price)) return ['over', d];
    if (p.vat != null && cur.vat !== p.vat) return [cur.vat == null ? 'fill' : 'over', d];
    return null;
  }
  function diff(f, app, STAT, GROUPS) {
    const L = [], ids = new Set([...app.plan.map(p => p.id), ...f.plan.map(p => p.id)]);
    const add = (kind, path, title, data, ch, why) => L.push({ kind, sec: why ? 'dup' : kind, path, title, data, ch, why });
    /* ar nauja prekė nedubliuoja jau esančios: ta pati nuoroda toje pačioje eilutėje arba viršijama plano suma */
    const cost = i => { const m = (i.offers || []).filter(o => o.price > 0).map(o => o.price), u = i.price ?? (m.length ? Math.min(...m) : 0); return u * (i.qty || 0) * (i.kits || 1); };
    const sum = {}; for (const i of app.items) sum[i.planId] = (sum[i.planId] || 0) + cost(i);
    const doubt = (d, pl) => {
      const e = app.items.find(i => i.planId === d.planId && (i.offers || []).some(o => o.url && d.offers.some(q => q.url === o.url)));
      if (e) return `ta pati tiekėjo nuoroda jau yra prie „${e.name}“`;
      const was = sum[d.planId] || 0, now = was + cost(d), max = (pl.qty || 0) * (pl.price ?? pl.p?.price ?? 0);
      if (was > 0 && now > max + 0.005) return 'su ja būtų viršyta plano eilutės suma';
      sum[d.planId] = now; return '';
    };
    for (const x of f.plan) {
      const c = app.plan.find(p => p.id === x.id), P = x.p ? { price: x.p.price, net: x.p.net, vat: x.p.vat, by: x.p.by } : null;
      if (!c) { add('new', 'plan/' + x.id, `${x.id} ${x.name}`, { year: x.year, group: x.group || GROUPS[0], name: x.name, qty: x.qty ?? 0, ...(P || { price: 0 }), note: x.note, done: false }, [['qty', null, x.qty], ['price', null, P?.price]]); continue; }
      const o = { fill: [{}, []], over: [{}, []] }, put = (k, n, a, b, d) => { Object.assign(o[k][0], d || { [n]: b }); o[k][1].push([n, a, b]); };
      if (norm(x.name) !== norm(c.name)) put('over', 'name', c.name, x.name);
      if (x.group && x.group !== c.group) put('over', 'group', c.group, x.group);
      if (x.qty != null && !same(x.qty, c.qty)) put('over', 'qty', c.qty, x.qty);
      const pp = pricePart(c, x.p); if (pp) same(c.price, x.p.price) ? put(pp[0], 'vat', c.vat ?? null, x.p.vat, pp[1]) : put(pp[0], 'price', c.price, x.p.price, pp[1]);
      if (x.note && norm(x.note) !== norm(c.note)) put(c.note ? 'over' : 'fill', 'note', c.note, x.note);
      for (const k of ['fill', 'over']) if (o[k][1].length) add(k, 'plan/' + x.id, `${x.id} ${c.name}`, o[k][0], o[k][1]);
    }
    const used = new Set();
    for (const x of f.items) {
      const pl = app.plan.find(p => p.id === x.planId) || f.plan.find(p => p.id === x.planId);
      if (!ids.has(x.planId)) { f.skip.push(`Detalizacija, ${x.row} eilutė (${x.name || x.planId}): plano eilutės ${x.planId} nėra`); continue; }
      const name = x.name || pl.name, free = i => !used.has(i.id);
      const c = app.items.find(i => x.rid && i.id === x.rid && free(i)) || app.items.find(i => i.planId === x.planId && norm(i.name) === norm(name) && free(i));
      const st = STAT.includes(x.status) ? x.status : '';
      const O = o => ({ vendor: o.vendor, url: o.url, price: o.price, ...(o.price == null ? {} : { net: o.net, vat: o.vat, by: o.by }), ...askF(o.a) });
      if (!c) {
        const data = { planId: x.planId, name, qty: x.qty, kits: x.kits || 1, ...(x.p ? { price: x.p.price, net: x.p.net, vat: x.p.vat, by: x.p.by } : { price: null }), status: st || STAT[0], note: x.note, offers: x.offers.map(O) };
        add('new', 'items/', `${x.planId} · ${name}`, data, [['qty', null, x.qty], ['price', null, x.p?.price], ['offers', null, x.offers.length || null]], doubt(data, pl));
        continue;
      }
      used.add(c.id);
      const o = { fill: [{}, []], over: [{}, []] }, put = (k, n, a, b, d) => { Object.assign(o[k][0], d || { [n]: b }); o[k][1].push([n, a, b]); };
      if (norm(name) !== norm(c.name)) put('over', 'name', c.name, name);
      if (x.planId !== c.planId) put('over', 'planId', c.planId, x.planId);
      if (x.qty != null && !same(x.qty, c.qty)) put(c.qty == null ? 'fill' : 'over', 'qty', c.qty, x.qty);
      if (x.kits != null && !same(x.kits, c.kits || 1)) put('over', 'kits', c.kits || 1, x.kits);
      const pp = pricePart(c, x.p); if (pp) same(c.price, x.p.price) ? put(pp[0], 'vat', c.vat ?? null, x.p.vat, pp[1]) : put(pp[0], 'price', c.price, x.p.price, pp[1]);
      if (st && st !== c.status) put('over', 'status', c.status, st);
      if (x.note && norm(x.note) !== norm(c.note)) put(c.note || f.old ? 'over' : 'fill', 'note', c.note, x.note);
      /* tiekėjai atpažįstami pagal nuorodą arba pavadinimą */
      const F = (c.offers || []).map(q => ({ ...q })), A = F.map(q => ({ ...q })), hit = new Set(), tf = [], ta = [];
      for (const q of x.offers) {
        let n = A.findIndex((e, i) => !hit.has(i) && ((q.url && e.url === q.url) || (q.vendor && norm(e.vendor) === norm(q.vendor)) || (!q.url && !q.vendor && !e.url && !e.vendor)));
        if (n < 0) { hit.add(A.length); F.push(O(q)); A.push(O(q)); tf.push([q.vendor || 'Tiekėjas', null, q.price]); continue; }
        hit.add(n);
        const r = pricePart(A[n], q.price == null ? null : q);
        if (r) { Object.assign(A[n], r[1]); if (r[0] === 'fill') Object.assign(F[n], r[1]); (r[0] === 'fill' ? tf : ta).push([q.vendor || A[n].vendor || 'Tiekėjas', (c.offers[n] || {}).price ?? null, q.price]); }
        if (q.url && !A[n].url) { A[n].url = F[n].url = q.url; tf.push([(q.vendor || A[n].vendor) + ' nuoroda', null, 'pridėta']); }
        if (q.a) { const e = A[n], w = (q.vendor || e.vendor || 'Tiekėjas') + ' ', was = e.ask || 'no', up = RANK.indexOf(q.a.s) > RANK.indexOf(was);
          const set = (fill, k, v) => { e[k] = v; if (fill) F[n][k] = v; };
          if (q.a.s !== was) { (up ? tf : ta).push([w + 'užklausa', ASK[was], ASK[q.a.s]]);
            if (q.a.s === 'no') { delete e.ask; delete e.askedOn; delete e.askNote; } else { set(up, 'ask', q.a.s); for (const k of ['askedOn', 'askNote']) if (e[k] == null) set(up, k, ''); } }
          for (const [k, v, l] of [['askedOn', q.a.on, 'susisiekta'], ['askNote', q.a.memo, 'užklausos pastabos']]) if (v && norm(v) !== norm(e[k])) { const f1 = !e[k] && !!F[n].ask; (f1 ? tf : ta).push([w + l, e[k] || null, v]); set(f1, k, v); } }
      }
      if (tf.length) { o.fill[0].offers = F; o.fill[1].push(...tf.map(z => ['offer', ...z])); }
      if (ta.length) { o.over[0].offers = A; o.over[1].push(...ta.map(z => ['offer', ...z])); }
      for (const k of ['fill', 'over']) if (o[k][1].length) add(k, 'items/' + c.id, `${c.planId} · ${c.name}`, o[k][0], o[k][1]);
    }
    for (const y in f.alloc) { const a = f.alloc[y], c = app.yrs[y]?.alloc ?? null; if (a != null && !same(a, c)) add('over', 'years/' + y, `${y} m. skirta suma`, { alloc: a }, [['alloc', c, a]]); }
    return L;
  }
  return { open, read, diff, price };
})();
