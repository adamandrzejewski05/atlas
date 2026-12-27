// Trasy lotnicze: lotniska, zakres dat, link do Lotów Google, wybór ofert i uczciwe statusy. Czysta logika.
window.Atlas = window.Atlas || {};
(function (A) {
  const D = A.D;
  const EU = ['PRG', 'KRK', 'KTW', 'VIE', 'WAW', 'POZ', 'WRO', 'BER'];
  // Nazwa z tytułu rezerwacji → lotniska. Nowe miasto wystarczy dopisać tutaj.
  const AIRPORTS = {
    'Warszawa': EU, 'Europa': EU, 'Kilimandżaro': ['JRO'], 'Chiny': ['SZX', 'CAN'], 'Kanton': ['CAN'], 'Shenzhen': ['SZX'], 'Hongkong': ['HKG'], 'Ułan Bator': ['UBN'],
    'Tajlandia': ['BKK', 'DMK', 'HKT', 'KBV'], 'Bangkok': ['BKK', 'DMK'], 'Singapur': ['SIN'], 'Sydney': ['SYD'], 'Cairns': ['CNS'], 'Brisbane': ['BNE'],
    'Port Vila': ['VLI'], 'Port Vila i Tanna': ['VLI'], 'Tanna': ['TAH'], 'Auckland': ['AKL'], 'Queenstown': ['ZQN'], 'Christchurch': ['CHC'],
    'Santiago': ['SCL'], 'Rapa Nui': ['IPC'], 'Calama': ['CJC'], 'Buenos Aires': ['EZE', 'AEP'], 'Puerto Iguazú': ['IGR'], 'Foz do Iguaçu': ['IGU'],
    'Rio de Janeiro': ['GIG'], 'Rio': ['GIG'], 'Manaus': ['MAO'], 'Tokio': ['HND', 'NRT'], 'Pekin': ['PEK', 'PKX'], 'Szanghaj': ['PVG', 'SHA']
  };
  const isEU = l => l.length === EU.length && l.every((c, i) => c === EU[i]);
  const IATA = /^[A-Z]{3}$/;

  function parseTitle(t) {
    const w = t.split(/\s+[–-]\s+/).map(x => x.trim()).filter(x => AIRPORTS[x]);
    return w.length > 1 ? { a: w[0], b: w[w.length - 1], from: AIRPORTS[w[0]], to: AIRPORTS[w[w.length - 1]] } : null;
  }
  // Lista tras z rezerwacji typu „Lot” + propozycja lotów Port Vila ↔ Tanna.
  function routes(p) {
    const list = [], days = new Map(A.Plan.days(p).map(d => [d.id, d])), match = A.Plan.match(p);
    const live = p.bookings.filter(b => b.cat === 'Lot' && b.status !== 'Anulowane').sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const push = (id, title, date, from, to, extra) => {
      const cfg = p.fares.find(f => f.id === id) || {}, r = { id, title, date, from, to, cfg, ...extra };
      if (IATA.test(cfg.from) && IATA.test(cfg.to)) {
        const inside = from.includes(cfg.from) && to.includes(cfg.to);
        if (!inside || cfg.only) { r.from = [cfg.from]; r.to = [cfg.to]; }
        r.pair = [cfg.from, cfg.to];
      } else r.pair = [from.includes('WAW') ? 'WAW' : from[0], to.includes('WAW') ? 'WAW' : to[0]];
      if (!r.from.length || !r.to.length) return;
      const std = isEU(from) && !isEU(to) ? 3 : isEU(to) ? 5 : from[0] === 'AKL' && to[0] === 'SCL' ? 3 : 2;
      const w = r.proposal && cfg.days === undefined ? 0 : Number.isFinite(+cfg.days) && cfg.days !== '' && cfg.days !== undefined ? +cfg.days : std;
      r.flex = w; r.min = D.addDays(date, -w); r.max = D.addDays(date, w);
      if (match && !r.proposal) { // mecz: przylot najpóźniej dzień wcześniej, wylot najwcześniej dzień po
        if (to.includes('EZE') && r.min < match.date && date < match.date && r.max >= match.date) r.max = D.addDays(match.date, -1);
        if (from.includes('EZE') && date > match.date && r.min <= match.date) r.min = D.addDays(match.date, 1);
      }
      list.push(r);
    };
    live.forEach(b => {
      const t = parseTitle(b.title), cfg = p.fares.find(f => f.id === b.id);
      const custom = cfg && IATA.test(cfg.from) && IATA.test(cfg.to);
      if (!t && !custom) { list.push({ id: b.id, title: b.title, date: b.date, from: [], to: [], cfg: cfg || {}, min: b.date, max: b.date, flex: 0, pair: ['', ''], unknown: true, booking: b }); return; }
      if (t && isEU(t.from) && isEU(t.to)) return; // dojazd z Europy do Warszawy liczymy już w grupie lotnisk
      push(b.id, t && t.a === 'Warszawa' ? b.title.replace(/^Warszawa/, 'Europa') : b.title, b.date, t ? t.from : [cfg.from], t ? t.to : [cfg.to], { booking: b });
      const vu = p.stages.find(s => s.id === 'vu');
      if (t && t.b === 'Port Vila i Tanna' && vu && vu.days.length >= 4 && !p.bookings.some(x => x.cat === 'Lot' && /^Port Vila – Tanna$/.test(x.title))) {
        const d0 = days.get(vu.days[0].id).date;
        push('tanna-tam', 'Port Vila – Tanna', D.addDays(d0, 1), ['VLI'], ['TAH'], { proposal: true });
        push('tanna-powrot', 'Tanna – Port Vila', D.addDays(d0, 3), ['TAH'], ['VLI'], { proposal: true });
      }
    });
    return list.map(r => ({ ...r, ...status(r) }));
  }
  const side = l => l.length === 1 ? l[0] : l.length === 2 ? '2 lotniska' : `${l.length} ${A.F.plural(l.length, 'lotnisko', 'lotniska', 'lotnisk')}`;
  const label = r => r.unknown ? 'Podaj lotniska' : `${side(r.from)} → ${side(r.to)}`;

  // Link do Lotów Google: parametr tfs to protobuf w base64url.
  function googleUrl(from, to, date) {
    const b = s => [...s].map(c => c.charCodeAt(0)), port = (tag, c) => [tag, 7, 8, 1, 18, 3, ...b(c)];
    const leg = [18, 10, ...b(date), ...port(0x6a, from), ...port(0x72, to)];
    const bytes = [8, 28, 16, 2, 26, leg.length, ...leg, 64, 1, 72, 1, 112, 1, 130, 1, 11, 8, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1, 152, 1, 2];
    const tfs = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'https://www.google.com/travel/flights/search?hl=pl&gl=PL&curr=PLN&tfs=' + tfs;
  }

  // --- Wybór oferty ---
  const MAX_MIN = 30 * 60;
  const STEPS = [[180, 300], [360, 500], [600, 1000], [900, 1500], [1080, 2000]]; // przesiadka do X min → wymagana oszczędność w zł
  // Ile taniej musi być oferta, żeby warto było znosić przesiadkę. null = odrzucona.
  function penalty(o) {
    if (o.minutes >= MAX_MIN || o.selfTransfer || o.changeAirport || o.stops > 2) return null;
    if (o.stops === 0) return 0;
    const st = STEPS.find(x => (o.layover || 0) <= x[0]); if (!st) return null;
    return o.stops === 2 ? Math.max(1500, st[1]) : st[1];
  }
  function pick(offers, direct) {
    const priced = offers.filter(o => o.price > 0);
    const ok = priced.map(o => ({ o, w: penalty(o) })).filter(x => x.w !== null && (!direct || x.o.stops === 0));
    const comfy = ok.some(x => (x.o.layover || 0) <= 360);
    const pool = ok.filter(x => (x.o.layover || 0) <= 360 || (comfy && ok.length));
    pool.sort((a, b) => (a.o.price + a.w) - (b.o.price + b.w) || a.o.minutes - b.o.minutes);
    const cheapest = priced.slice().sort((a, b) => a.price - b.price)[0] || null;
    return { best: pool.length ? pool[0].o : null, cheapest };
  }
  function whyRejected(o, direct) {
    if (direct && o.stops > 0) return 'ma przesiadkę, a śledzisz tylko bezpośrednie';
    if (o.selfTransfer) return 'wymaga samodzielnej przesiadki'; if (o.changeAirport) return 'wymaga zmiany lotniska';
    if (o.minutes >= MAX_MIN) return 'trwa ponad 30 godzin'; if (o.stops > 2) return 'ma ponad dwie przesiadki';
    return 'ma przesiadkę dłuższą niż 6 godzin';
  }
  const median = l => { const s = l.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function isGood(cfg, q) {
    if (!q) return false; if (cfg.limit > 0) return q.price <= cfg.limit;
    const hist = (cfg.quotes || []).filter(x => x !== q && (x.stops ?? 0) === (q.stops ?? 0)).slice(0, 60);
    if (new Set(hist.map(x => x.date)).size >= 7) return q.price <= median(hist.map(x => x.price)) * 0.75;
    return q.typicalLow > 0 && q.price < q.typicalLow;
  }
  // Status trasy mówi, DLACZEGO nie ma ceny.
  function status(r) {
    const c = r.cfg, scan = c.scan || null, quotes = (c.quotes || []).slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    const last = quotes[0] || null, old = last && (last.flight && (last.flight < r.min || last.flight > r.max));
    let state = 'none', text = 'Nie sprawdzano';
    if (r.unknown) { state = 'unknown'; text = 'Podaj lotniska'; }
    else if (last && !old) { state = 'price'; text = A.F.zl(last.price); }
    else if (scan && scan.state === 'filtered') { state = 'filtered'; text = 'Tylko niewygodne loty'; }
    else if (scan && scan.state === 'empty') { state = 'empty'; text = 'Nic nie znaleziono'; }
    else if (scan && scan.state === 'error') { state = 'error'; text = 'Źródła nie odpowiedziały'; }
    else if (last && old) { state = 'stale'; text = 'Cena z innej daty'; }
    return { state, text, last, quotes, scan, good: state === 'price' && isGood(c, last) };
  }
  const cfgOf = (p, r) => { let f = p.fares.find(x => x.id === r.id); if (!f) { f = { id: r.id, title: r.title, from: '', to: '', limit: 0, direct: false, mark: '', quotes: [] }; p.fares.push(f); } return f; };

  // --- Skan ---
  const chunk = (l, n) => l.length <= n ? [l] : [l.slice(0, n), ...chunk(l.slice(n), n)];
  // dates: 'plan' | 'near' (±1) | 'all'
  function searches(list, dates) {
    const out = [];
    list.filter(r => !r.unknown).forEach(r => {
      let ds = [r.date];
      if (dates !== 'plan') { ds = []; for (let d = r.min; d <= r.max; d = D.addDays(d, 1)) if (dates === 'all' || Math.abs(D.diff(r.date, d)) <= 1) ds.push(d); }
      ds.filter(d => d >= D.today()).forEach(date => chunk(r.from, 4).forEach(f => chunk(r.to, 4).forEach(t => out.push({ route: r.id, origin: f.join(','), destination: t.join(','), date }))));
    });
    return out;
  }
  // Wpisuje wynik skanu. Pusty wynik albo błąd NIGDY nie kasuje wcześniejszych cen.
  function applyScan(p, list, asked, res, source) {
    const at = new Date().toISOString(), day = (res.at || at).slice(0, 10), sum = { priced: 0, filtered: 0, empty: 0, error: 0 };
    const ids = asked ? new Set(asked.map(a => a.route)) : null;
    list.filter(r => !r.unknown && (!ids || ids.has(r.id))).forEach(r => {
      const hit = x => x.date >= r.min && x.date <= r.max;
      const mine = res.offers.filter(o => hit(o) && r.from.includes(o.from) && r.to.includes(o.to));
      const notes = res.problems.filter(x => (!x.date || hit(x)) && x.origin.some(c => r.from.includes(c)) && x.destination.some(c => r.to.includes(c)));
      if (!ids && !mine.length && !notes.length) return;
      const f = cfgOf(p, r), { best, cheapest } = pick(mine, f.direct), had = f.quotes.length > 0;
      if (best) {
        const same = f.quotes.find(q => q.auto && q.date === day && q.run === res.run);
        if (!same) f.quotes.unshift({ id: A.uid(), price: best.price, date: day, note: best.airline + (best.numbers ? ' · ' + best.numbers : ''), auto: true, run: res.run || '', flight: best.date, from: best.from, to: best.to, stops: best.stops, minutes: best.minutes, layover: best.layover, via: best.via, depart: best.depart, arrive: best.arrive, bags: best.bags, typicalLow: best.typicalLow, source: best.source || '', url: best.url });
        f.quotes = f.quotes.slice(0, 120); f.scan = { state: 'price', at, source }; sum.priced++;
      } else if (cheapest) {
        f.scan = { state: 'filtered', at, source, cheapest: { price: cheapest.price, date: cheapest.date, from: cheapest.from, to: cheapest.to, stops: cheapest.stops, layover: cheapest.layover, minutes: cheapest.minutes, airline: cheapest.airline, why: whyRejected(cheapest, f.direct) } }; sum.filtered++;
      } else {
        const err = notes.length && notes.every(x => x.kind === 'error') ? notes[0] : null;
        f.scan = { state: err ? 'error' : 'empty', at, source, note: [...new Set(notes.map(x => x.text.slice(0, 160)))].slice(0, 3).join(' | '), kept: had }; sum[err ? 'error' : 'empty']++;
      }
    });
    return sum;
  }
  A.Fares = { AIRPORTS, EU, routes, label, googleUrl, pick, penalty, isGood, status, cfgOf, searches, applyScan, median };
})(window.Atlas);
