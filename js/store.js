// Dane użytkownika. Żyją w przeglądarce (localStorage), w pliku kopii JSON i, jeśli włączy synchronizację, w jego PRYWATNYM repozytorium.
// Nigdy nie wpisuj tu prawdziwego planu, finansów ani tokenu: repozytorium jest publiczne.
window.Atlas = window.Atlas || {};
(function (A) {
  const KEY = 'atlas-plan', VKEY = 'atlas-variants', MAX_VARIANTS = 12;
  const mem = {}; // zapas, gdy przeglądarka blokuje localStorage
  const ls = {
    get(k) { try { const v = localStorage.getItem(k); return v === null ? (mem[k] ?? null) : v; } catch (e) { return mem[k] ?? null; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { } }
  };
  const CATS = ['Lot', 'Transport', 'Nocleg', 'Atrakcje', 'Jedzenie', 'Inne'];
  const STATUSES = ['Do sprawdzenia', 'W planie', 'Zarezerwowane', 'Opłacone', 'Anulowane'];
  const JOB_STATES = { active: 'W trakcie', done: 'Ukończone', paid: 'Opłacone' };
  const n = (v, d) => { const x = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return Number.isFinite(x) ? x : (d === undefined ? 0 : d); };
  const s = v => v == null ? '' : String(v);

  // Sprawdza i uzupełnia plan. Nieznane pola zostają nietknięte, żeby kopie były zgodne między wersjami.
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || !A.D.isIso(raw.start) || !Array.isArray(raw.stages)) throw new Error('To nie wygląda na kopię planu Atlas.');
    const p = A.clone(raw);
    p.version = 2;
    const day = (d, id, place) => ({ ...(d || {}), id: s(d && d.id) || id || A.uid(), place: s(d && d.place) || place || '', note: s(d && d.note) });
    p.first = day(p.first, 'first', 'Wylot'); p.last = day(p.last, 'last', 'Powrót');
    p.stages = p.stages.map(st => {
      const o = { ...st, id: s(st.id) || A.uid(), name: s(st.name) || 'Etap', desc: s(st.desc), code: s(st.code), img: s(st.img) };
      const has = v => v !== '' && v != null && Number.isFinite(+v);
      if (has(st.x) && has(st.y)) { o.x = +st.x; o.y = +st.y; } else { delete o.x; delete o.y; }
      o.days = (Array.isArray(st.days) && st.days.length ? st.days : [{}]).map(d => day(d, '', o.name));
      return o;
    });
    p.bookings = (p.bookings || []).map(b => ({ ...b, id: s(b.id) || A.uid(), day: s(b.day), date: A.D.isIso(b.date) ? b.date : p.start, cat: CATS.includes(b.cat) ? b.cat : 'Inne', title: s(b.title), status: STATUSES.includes(b.status) ? b.status : 'Do sprawdzenia', price: b.price === '' || b.price == null ? '' : n(b.price), note: s(b.note) }));
    const m = p.money || {};
    p.money = { ...m, gift: n(m.gift), sales: n(m.sales), work: n(m.work), extra: n(m.extra), months: n(m.months), reserve: n(m.reserve), saved: n(m.saved) };
    const jar = p.jar || {};
    let entries = Array.isArray(jar.entries) ? jar.entries : (p.money.saved ? [{ id: 'opening', label: 'Stan początkowy', date: '', amount: p.money.saved, source: 'other', job: '' }] : []);
    p.jar = { ...jar, goal: n(jar.goal), entries: entries.map(e => ({ ...e, id: s(e.id) || A.uid(), label: s(e.label), date: s(e.date), amount: n(e.amount), source: s(e.source) || 'other', job: s(e.job) })) };
    const t = p.translations || {};
    p.translations = { ...t, rate: n(t.rate), fx: t.fx === '' || t.fx == null ? '' : n(t.fx), items: (t.items || []).map(j => ({ ...j, id: s(j.id) || A.uid(), title: s(j.title), words: n(j.words), rate: n(j.rate), begin: s(j.begin), end: s(j.end), state: JOB_STATES[j.state] ? j.state : 'done', note: s(j.note) })) };
    p.fares = (p.fares || []).map(f => ({ ...f, id: s(f.id), title: s(f.title), from: s(f.from), to: s(f.to), limit: n(f.limit), direct: !!f.direct, mark: f.mark || '', quotes: Array.isArray(f.quotes) ? f.quotes : [], ...(f.offers ? { offers: Array.isArray(f.offers) ? f.offers.filter(o => o && o.id && A.D.isIso(o.flight) && A.D.isIso(o.seen)) : [] } : {}) }));
    p.names = { ...(p.names || {}) };
    if (!p.window || !A.D.isIso(p.window.from) || !A.D.isIso(p.window.to)) { const from = A.D.addDays(p.start, -3); p.window = { from, to: A.D.addDays(from, 93) }; }
    p.planner = p.planner || {};
    A.Plan.reschedule(p);
    syncSaved(p);
    return p;
  }
  function syncSaved(p) { p.money.saved = Math.round(p.jar.entries.reduce((a, e) => a + e.amount, 0) * 100) / 100; }

  const S = {
    CATS, STATUSES, JOB_STATES, ls, normalize, plan: null, persistent: true,
    load() { const r = ls.get(KEY); if (!r) return null; try { this.plan = normalize(JSON.parse(r)); } catch (e) { this.plan = null; ls.set(KEY + '-uszkodzony', r); } return this.plan; },
    onSave: null,
    save(quiet) { syncSaved(this.plan); this.persistent = ls.set(KEY, JSON.stringify(this.plan)); if (!quiet && this.onSave) this.onSave(); return this.persistent; },
    // Wczytanie kopii. Nazwa zleceniodawcy zostaje, jeśli starsza kopia jej nie ma.
    replace(raw) { const old = this.plan, p = normalize(raw); if (old && !raw.names && old.names) p.names = A.clone(old.names); this.plan = p; return this.save(); },
    exportJson() { return JSON.stringify(this.plan, null, 2); },
    client() { return (this.plan && this.plan.names.client) || 'Zleceniodawca'; },
    // Warianty: 12 ostatnich wersji na tym urządzeniu.
    variants() { try { return JSON.parse(ls.get(VKEY)) || []; } catch (e) { return []; } },
    addVariant(name) { const v = this.variants(); v.unshift({ id: A.uid(), name, at: new Date().toISOString(), plan: A.clone(this.plan) }); ls.set(VKEY, JSON.stringify(v.slice(0, MAX_VARIANTS))); },
    delVariant(id) { ls.set(VKEY, JSON.stringify(this.variants().filter(v => v.id !== id))); },
    // Przywraca trasę i dni. Finanse, zlecenia, ceny lotów i potwierdzone rezerwacje zostają aktualne.
    restoreVariant(id) {
      const v = this.variants().find(x => x.id === id); if (!v) return false;
      const cur = this.plan, old = normalize(v.plan), fixed = cur.bookings.filter(A.Plan.confirmed), ids = new Set(fixed.map(b => b.id));
      const dayIds = new Set(A.Plan.days(old).map(d => d.id));
      fixed.forEach(b => { if (b.day && !dayIds.has(b.day)) b.day = ''; });
      Object.assign(cur, { start: old.start, first: old.first, last: old.last, stages: old.stages, planner: old.planner, window: old.window, bookings: old.bookings.filter(b => !ids.has(b.id)).concat(fixed) });
      A.Plan.reschedule(cur); return this.save();
    },
    demo() {
      const start = A.D.addDays(A.D.today(), 120), mk = (name, code, x, y, desc, k) => ({ id: code, name, code, img: code, x, y, desc, days: Array.from({ length: k }, () => ({ id: A.uid(), place: name, note: '' })) });
      return { version: 2, start, first: { id: 'first', place: 'Warszawa', note: 'Wylot' }, last: { id: 'last', place: 'Warszawa', note: 'Powrót do domu' }, stages: [mk('Tajlandia', 'th', 100.5, 10, 'Przykładowy etap', 6), mk('Singapur', 'sg', 103.82, 1.35, 'Przykładowy etap', 3), mk('Australia', 'au', 151.2, -33.87, 'Przykładowy etap', 7)], bookings: [], money: { gift: 0, sales: 0, work: 0, extra: 0, months: 6, reserve: 0, saved: 0 }, jar: { goal: 10000, entries: [] }, translations: { rate: 0, fx: '', items: [] }, fares: [] };
    }
  };
  A.Store = S;
})(window.Atlas);
