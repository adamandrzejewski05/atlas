// Logika planu: daty, przesuwanie rezerwacji, planer dni, dystans, budżet. Czyste funkcje, testowane w tests/.
window.Atlas = window.Atlas || {};
(function (A) {
  const D = A.D;
  const HOME = { x: 21.01, y: 52.23 }, SANTIAGO = { x: -70.67, y: -33.45 };
  const CONFIRMED = ['Zarezerwowane', 'Opłacone'];
  const confirmed = b => CONFIRMED.includes(b.status);
  const MATCH = 'mecz'; // stały identyfikator rezerwacji meczu
  const MATCH_CITY = 'Buenos Aires';

  // Wszystkie dni po kolei z datami: {id, place, note, date, stage, index}
  function days(p) {
    const out = [{ ...p.first, stage: null }];
    p.stages.forEach((s, i) => s.days.forEach(d => out.push({ ...d, stage: s, si: i })));
    out.push({ ...p.last, stage: null });
    return out.map((d, i) => ({ ...d, index: i, date: D.addDays(p.start, i) }));
  }
  const total = p => p.stages.reduce((a, s) => a + s.days.length, 2);
  const end = p => D.addDays(p.start, total(p) - 1);
  function stageDates(p, i) { let o = 1; for (let k = 0; k < i; k++) o += p.stages[k].days.length; return { from: D.addDays(p.start, o), to: D.addDays(p.start, o + p.stages[i].days.length - 1), n: p.stages[i].days.length }; }
  const rawDay = (p, id) => p.first.id === id ? p.first : p.last.id === id ? p.last : p.stages.flatMap(s => s.days).find(d => d.id === id);

  // Rezerwacje przypięte do dnia jadą razem z planem. Potwierdzone i te z datą „na stałe” (day = '') zostają.
  function reschedule(p) {
    const byId = new Map(days(p).map(d => [d.id, d.date]));
    p.bookings.forEach(b => { if (b.day && !confirmed(b) && byId.has(b.day)) b.date = byId.get(b.day); });
  }
  // Zmienia długość etapu. Najpierw znikają dni puste i bez rezerwacji, licząc od końca.
  function resize(p, stage, n) {
    n = Math.max(1, Math.round(n));
    // Nowe dni wchodzą przed dzień wylotu, żeby lot do następnego kraju przesunął się razem z końcem etapu.
    while (stage.days.length < n) { const l = stage.days, z = l[l.length - 1]; l.splice(l.length > 1 && leaves(p, z.id) ? l.length - 1 : l.length, 0, { id: A.uid(), place: stage.name, note: '' }); }
    while (stage.days.length > n) stage.days.splice(dropIndex(p, stage.days), 1)[0];
  }
  const leaves = (p, id) => p.bookings.some(b => b.day === id && (b.cat === 'Lot' || b.cat === 'Transport') && b.status !== 'Anulowane' && !confirmed(b));
  function dropIndex(p, list) {
    const linked = new Set(p.bookings.filter(b => b.status !== 'Anulowane').map(b => b.day));
    let best = 0, score = -1;
    list.forEach((d, i) => { const sc = (linked.has(d.id) ? 0 : 1000) + (d.note ? 0 : 100) + i; if (sc > score) { score = sc; best = i; } });
    return best;
  }
  // Po usunięciu dni: rezerwacja bez dnia trafia na dzień z tą samą datą albo zostaje z datą na stałe.
  function relink(p, stagesBefore) {
    const all = new Set(days(p).map(d => d.id));
    p.bookings.forEach(b => {
      if (!b.day || all.has(b.day)) return;
      const sid = stagesBefore && stagesBefore.get(b.day), st = p.stages.find(s => s.id === sid);
      b.day = st && !confirmed(b) ? st.days[st.days.length - 1].id : '';
    });
  }
  const dayStageMap = p => new Map(p.stages.flatMap(s => s.days.map(d => [d.id, s.id])));

  // --- Planer dni ---
  const LIMITS = { tz: [7, 10], cn: [4, 10], hk: [2, 4], mn: [8, 10], th: [5, 9], sg: [2, 3], au: [6, 10], vu: [4, 7], nz: [9, 16], rapa: [4, 6], atacama: [2, 4], bo: [3, 5], cl: [2, 4], ar: [3, 7], br: [6, 13] };
  function plannerRow(p, s) {
    const cur = s.days.length, saved = p.planner[s.id] || {}, lim = LIMITS[s.id] || [Math.max(1, cur - 2), cur + 4];
    return { id: s.id, name: s.name, cur, want: cur, min: Math.min(saved.min || lim[0], cur), max: Math.max(saved.max || lim[1], cur), mode: saved.mode || 'soft', rate: saved.rate === undefined || saved.rate === '' ? '' : +saved.rate };
  }
  const match = p => p.bookings.find(b => b.id === MATCH && b.status !== 'Anulowane');
  const inCity = d => d.place.trim() === MATCH_CITY;

  const asiaSwappable = p => p.stages.some(s => s.id === 'mn') && p.stages.some(s => s.id === 'cn') && Math.abs(p.stages.findIndex(s => s.id === 'mn') - p.stages.findIndex(s => s.id === 'cn')) <= 2;
  const mongoliaFirst = p => { const m = p.stages.findIndex(s => s.id === 'mn'), c = p.stages.findIndex(s => s.id === 'cn'); return m >= 0 && c >= 0 && m < c; };
  // Zmienia kolejność Chiny/Hongkong/Mongolia i poprawia trzy loty, których to dotyczy.
  function setMongoliaFirst(p, on) {
    if (on === mongoliaFirst(p) || !asiaSwappable(p)) return 0;
    const mi = p.stages.findIndex(s => s.id === 'mn'), mn = p.stages.splice(mi, 1)[0];
    const ci = p.stages.findIndex(s => s.id === 'cn');
    if (on) p.stages.splice(ci, 0, mn);
    else { const hi = p.stages.findIndex(s => s.id === 'hk'); p.stages.splice((hi === ci + 1 ? hi : ci) + 1, 0, mn); }
    const st = id => p.stages.find(s => s.id === id);
    const first = p.bookings.find(b => b.id === 'b3');
    const origin = first && /^(Tanzania|Dar es Salaam|Zanzibar) – /.test(first.title) ? first.title.split(' – ')[0] : 'Kilimandżaro';
    const names = on ? { b3: origin + ' – Ułan Bator', b5: 'Ułan Bator – Chiny', b7: 'Hongkong – Tajlandia' }
      : { b3: origin + ' – Chiny', b5: 'Hongkong – Ułan Bator', b7: 'Ułan Bator – Tajlandia' };
    const known = { b3: /^(Kilimandżaro|Tanzania|Dar es Salaam|Zanzibar) – (Chiny|Ułan Bator)$/, b5: /^(Hongkong – Ułan Bator|Ułan Bator – Chiny)$/, b7: /^(Hongkong|Ułan Bator) – Tajlandia$/ };
    const changedIds = new Set();
    p.bookings.forEach(b => {
      if (!Object.hasOwn(known, b.id) || confirmed(b) || b.status === 'Anulowane' || !known[b.id].test(b.title)) return;
      const d = rawDay(p, b.day);
      if (b.id === 'b5' && b.day) {
        const target = st(on ? 'cn' : 'mn').days[0];
        if (d && known.b5.test(d.place)) d.place = on ? names.b3 : st('cn').name;
        b.day = target.id;
        if (target.place === names.b3 || known.b3.test(target.place) || known.b5.test(target.place)) target.place = names.b5;
      } else if (d && known[b.id].test(d.place)) d.place = names[b.id];
      b.title = names[b.id]; b.price = ''; b.note = 'Zmieniona kolejność w Azji. Sprawdź trasę i godziny.';
      changedIds.add(b.id);
    });
    p.fares = p.fares.filter(f => !changedIds.has(f.id));
    const changed = changedIds.size;
    return changed;
  }

  // Szuka najbliższego układu: długości w granicach, całość w oknie podróży, mecz w dniu z miastem meczu.
  // opts: {start: '' | iso, priority: 'length'|'start'|'cost', rows: [...], mongolia: bool}
  function solve(p, opts) {
    const base = A.clone(p), swapped = setMongoliaFirst(base, !!opts.mongolia);
    const rows = new Map(opts.rows.map(r => [r.id, r])), m = match(base), win = base.window;
    const maxTotal = D.diff(win.from, win.to) + 1;
    const weight = r => r.mode === 'firm' ? 6 : 1;
    const opt = base.stages.map((s, i) => {
      const r = rows.get(s.id) || plannerRow(base, s), list = [], fixed = r.mode === 'fixed';
      const lo = fixed ? s.days.length : r.min, hi = fixed ? s.days.length : r.max;
      const hasCity = m && s.days.some(inCity);
      for (let L = lo; L <= hi; L++) {
        let cost = weight(r) * Math.abs(L - r.want) * (1 + i * 1e-4);
        if (opts.priority === 'cost') cost = cost * 0.02 + (r.rate === '' ? 0 : r.rate * L) / 100;
        let cityOff = null;
        if (hasCity) { const t = { ...s, days: A.clone(s.days) }; resize(base, t, L); cityOff = t.days.map((d, k) => inCity(d) ? k : -1).filter(k => k >= 0); }
        list.push({ L, cost, cityOff });
      }
      return { list, hasCity };
    });
    const needCity = opt.some(o => o.hasCity), starts = opts.start ? [opts.start] : Array.from({ length: maxTotal }, (_, i) => D.addDays(win.from, i));
    let best = null;
    for (const st of starts) {
      if (st < win.from) continue;
      const limit = D.diff(st, win.to), shift = Math.abs(D.diff(p.start, st)), mOff = m ? D.diff(st, m.date) : -1;
      // f[t][ok] = najtańsze dojście do dnia t (offset pierwszego dnia kolejnego etapu)
      let f = new Map([[1 + ':' + (needCity ? 0 : 1), { c: 0, path: [] }]]);
      for (const o of opt) {
        const g = new Map();
        for (const [k, v] of f) {
          const [t, ok] = k.split(':').map(Number);
          for (const q of o.list) {
            const nt = t + q.L; if (nt > limit) continue;
            let nok = ok;
            if (q.cityOff && mOff >= t && mOff < nt) { if (q.cityOff.includes(mOff - t)) nok = 1; else continue; }
            const c = v.c + q.cost, key = nt + ':' + nok, e = g.get(key);
            if (!e || c < e.c - 1e-12) g.set(key, { c, path: v.path.concat(q.L) });
          }
        }
        f = g;
      }
      for (const [k, v] of f) {
        if (!k.endsWith(':1')) continue;
        const c = v.c + shift * (opts.priority === 'start' ? 5 : 1e-3);
        if (!best || c < best.c - 1e-12) best = { c, start: st, lens: v.path };
      }
    }
    if (!best) return { ok: false, reason: m && needCity ? `Przy tych granicach nie da się być w ${MATCH_CITY} w dniu meczu (${D.short(m.date)}). Poluzuj minimum lub maksimum albo wybierz inny wylot.` : 'Przy tych granicach plan nie mieści się w oknie podróży.' };
    const before = new Map(p.stages.map(s => [s.id, s.days.length])), map = dayStageMap(base);
    base.start = best.start;
    base.stages.forEach((s, i) => resize(base, s, best.lens[i]));
    relink(base, map); reschedule(base);
    const changes = base.stages.filter(s => before.get(s.id) !== s.days.length).map(s => ({ id: s.id, name: s.name, from: before.get(s.id), to: s.days.length }));
    let delta = 0, missing = false;
    changes.forEach(c => { const r = rows.get(c.id); if (!r || r.rate === '') missing = true; else delta += r.rate * (c.to - c.from); });
    const dd = new Map(days(base).map(d => [d.id, d.date]));
    const conflicts = base.bookings.filter(b => confirmed(b) && b.day && dd.get(b.day) !== b.date).map(b => ({ title: b.title, date: b.date }));
    return { ok: true, plan: base, changes, swapped, costDelta: delta, missingRates: missing, conflicts };
  }

  // --- Trasa na mapie ---
  function points(p) {
    const out = [{ name: p.first.place, ...HOME, home: true }];
    p.stages.forEach((s, i) => {
      if (s.x === undefined) return;
      const pt = { name: s.name, x: s.x, y: s.y, si: i };
      if (s.id === 'rapa') out.push({ ...SANTIAGO, via: true }, pt, { ...SANTIAGO, via: true }); else out.push(pt);
    });
    if (out.length > 1) out.push({ name: p.last.place, ...HOME, home: true });
    return out;
  }
  function km(a, b) { const r = Math.PI / 180, h = Math.sin((b.y - a.y) * r / 2) ** 2 + Math.cos(a.y * r) * Math.cos(b.y * r) * Math.sin((b.x - a.x) * r / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); }
  const distance = p => { const q = points(p); let t = 0; for (let i = 1; i < q.length; i++) t += km(q[i - 1], q[i]); return Math.round(t); };
  const countries = p => new Set(p.stages.map(s => s.code || s.id)).size;

  // --- Budżet ---
  const SOURCES = { other: 'Inne środki', work: '', extra: 'Dodatkowa praca', gift: 'Urodziny', sales: 'Vinted' };
  function budget(p) {
    const r2 = x => Math.round(x * 100) / 100, m = p.money, saved = r2(p.jar.entries.reduce((a, e) => a + e.amount, 0));
    const got = src => p.jar.entries.filter(e => e.source === src).reduce((a, e) => a + e.amount, 0);
    const j = jobStats(p), due = p.translations.fx > 0 ? r2(j.dueRaw * p.translations.fx) : 0, total = r2(saved + due); // do wypłaty: zarobione, jeszcze nie na koncie
    const left = { gift: Math.max(0, m.gift - got('gift')), sales: Math.max(0, m.sales - got('sales')), work: r2(Math.max(0, m.work * m.months - got('work') - due)), extra: Math.max(0, m.extra * m.months - got('extra')) };
    const forecast = r2(total + left.gift + left.sales + left.work + left.extra);
    const live = p.bookings.filter(b => b.status !== 'Anulowane'), price = b => b.price === '' ? 0 : +b.price;
    const paid = r2(live.filter(b => b.status === 'Opłacone').reduce((a, b) => a + price(b), 0));
    const unpaid = r2(live.filter(b => b.status !== 'Opłacone').reduce((a, b) => a + price(b), 0));
    const mt = p.bookings.find(b => b.id === MATCH), reserve = mt && (mt.price !== '' || mt.status === 'Anulowane') ? 0 : m.reserve;
    const cats = {}; A.Store.CATS.forEach(c => cats[c] = r2(live.filter(b => b.cat === c).reduce((a, b) => a + price(b), 0)));
    const goal = p.jar.goal, missing = Math.max(0, r2(goal - total)), toGo = D.diff(D.today(), p.start);
    return { saved, due, total, goal, missing, percent: goal > 0 ? Math.min(100, total / goal * 100) : 0, savedPercent: goal > 0 ? Math.min(100, saved / goal * 100) : 0, weekly: toGo > 0 && missing > 0 ? Math.ceil(missing / (toGo / 7)) : 0, left, forecast, over: r2(forecast - goal), paid, unpaid, free: r2(total - paid), freeNow: r2(saved - paid), reserve, after: r2(forecast - paid - unpaid - reserve), cats, sum: r2(paid + unpaid), noPrice: live.filter(b => b.price === '').length };
  }
  const jobUsd = j => Math.round(j.words * j.rate / 10) / 100;
  function jobStats(p) {
    const it = p.translations.items, fin = it.filter(j => j.state !== 'active'), sum = (l, f) => Math.round(l.reduce((a, j) => a + f(j), 0) * 100) / 100;
    const raw = l => l.reduce((a, j) => a + j.words * j.rate / 1000, 0); // bez zaokrąglania pozycji, do przeliczeń na złote
    const timed = fin.filter(j => D.isIso(j.begin) && D.isIso(j.end)), dn = timed.reduce((a, j) => a + D.diff(j.begin, j.end) + 1, 0);
    const today = D.today();
    const last = fin.reduce((day, j) => D.isIso(j.end) && j.end > day ? j.end : day, today);
    const first = it.map(j => j.begin).filter(d => D.isIso(d) && d <= last).sort()[0];
    const calendarDays = first ? D.diff(first, last) + 1 : 0;
    const usd = sum(fin, jobUsd);
    const paid = fin.filter(j => j.state === 'paid'), due = fin.filter(j => j.state === 'done');
    return { count: fin.length, words: sum(fin, j => j.words), usd, perWeek: dn ? sum(timed, j => j.words) / dn * 7 : 0, perDay: calendarDays ? usd / calendarDays : null, paid: sum(paid, jobUsd), due: sum(due, jobUsd), dueClient: due.filter(j => j.client !== 'other'), dueClientUsd: sum(due.filter(j => j.client !== 'other'), jobUsd), rawUsd: raw(fin), dueRaw: raw(due.filter(j => j.client !== 'other')), jar: Math.round(p.jar.entries.filter(e => e.job).reduce((a, e) => a + e.amount, 0) * 100) / 100 };
  }
  function ics(p) {
    const e = s => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'), c = i => i.replace(/-/g, '');
    const fold = l => { const out = []; let cur = ''; for (const ch of l) { if (new Blob([cur + ch]).size > 73) { out.push(cur); cur = ' '; } cur += ch; } out.push(cur); return out.join('\r\n'); };
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atlas//PL', 'CALSCALE:GREGORIAN', ...days(p).flatMap(d => ['BEGIN:VEVENT', `UID:${d.id}@atlas`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${c(d.date)}`, `DTEND;VALUE=DATE:${c(D.addDays(d.date, 1))}`, fold('SUMMARY:' + e((d.stage && d.stage.name !== d.place ? d.stage.name + ' · ' : '') + d.place)), ...(d.note ? [fold('DESCRIPTION:' + e(d.note))] : []), 'TRANSP:TRANSPARENT', 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
  }
  A.Plan = { days, total, end, stageDates, rawDay, reschedule, resize, relink, dayStageMap, plannerRow, match, solve, asiaSwappable, mongoliaFirst, points, distance, countries, budget, jobUsd, jobStats, ics, confirmed, SOURCES, MATCH, MATCH_CITY };
})(window.Atlas);
