// Trasy lotnicze: lotniska, zakres dat, link do Lotów Google, wybór ofert i uczciwe statusy. Czysta logika.
window.Atlas = window.Atlas || {};
(function (A) {
  const D = A.D;
  const EU = ['PRG', 'KRK', 'KTW', 'VIE', 'WAW', 'POZ', 'WRO', 'BER'];
  // Nazwa z tytułu rezerwacji → lotniska. Nowe miasto wystarczy dopisać tutaj.
  const AIRPORTS = {
    'Warszawa': EU, 'Europa': EU, 'Kilimandżaro': ['JRO'], 'Tanzania': ['JRO', 'DAR'], 'Dar es Salaam': ['DAR'], 'Zanzibar': ['ZNZ'], 'Chiny': ['SZX', 'CAN'], 'Kanton': ['CAN'], 'Shenzhen': ['SZX'], 'Hongkong': ['HKG'], 'Ułan Bator': ['UBN'],
    'Tajlandia': ['BKK', 'DMK', 'HKT', 'KBV'], 'Bangkok': ['BKK', 'DMK'], 'Singapur': ['SIN'], 'Sydney': ['SYD'], 'Cairns': ['CNS'], 'Brisbane': ['BNE'],
    'Port Vila': ['VLI'], 'Port Vila i Tanna': ['VLI'], 'Tanna': ['TAH'], 'Auckland': ['AKL'], 'Queenstown': ['ZQN'], 'Christchurch': ['CHC'],
    'Koh Samui': ['USM'], 'Phuket': ['HKT'], 'Krabi': ['KBV'], 'Chiang Mai': ['CNX'], 'Surat Thani': ['URT'], 'Bali': ['DPS'], 'Kuala Lumpur': ['KUL'], 'Tajpej': ['TPE'], 'Melbourne': ['MEL'], 'Wellington': ['WLG'],
    'Santiago': ['SCL'], 'Rapa Nui': ['IPC'], 'Calama': ['CJC'], 'Buenos Aires': ['EZE', 'AEP'], 'Puerto Iguazú': ['IGR'], 'Foz do Iguaçu': ['IGU'],
    'Rio de Janeiro': ['GIG'], 'Rio': ['GIG'], 'Manaus': ['MAO'], 'Tokio': ['HND', 'NRT'], 'Pekin': ['PEK', 'PKX'], 'Szanghaj': ['PVG', 'SHA']
  };
  // Kraj lotniska: loty krajowe kupuje się później niż międzynarodowe.
  const COUNTRY = {}; Object.entries({ TZ: 'JRO DAR ZNZ', PL: 'WAW KRK KTW POZ WRO', CN: 'SZX CAN PEK PKX PVG SHA', TH: 'BKK DMK HKT KBV USM CNX URT', AU: 'SYD CNS BNE MEL', VU: 'VLI TAH', NZ: 'AKL ZQN CHC WLG', CL: 'SCL IPC CJC', AR: 'EZE AEP IGR', BR: 'IGU GIG MAO', JP: 'HND NRT' }).forEach(([c, l]) => l.split(' ').forEach(x => { COUNTRY[x] = c; }));
  const FEW = ['IPC', 'USM', 'TAH']; // lata tam jedna lub dwie linie, więc promocji prawie nie ma
  const isEU = l => l.length === EU.length && l.every((c, i) => c === EU[i]);
  const IATA = /^[A-Z]{3}$/;

  const NEAR = 7; // daty w planie jeszcze się ruszają, więc cena z lotu do 7 dni obok zostaje jako orientacyjna
  function parseTitle(t) {
    const w = t.split(/\s+[–-]\s+/).map(x => x.trim()).filter(x => AIRPORTS[x]);
    return w.length > 1 ? { a: w[0], b: w[w.length - 1], from: AIRPORTS[w[0]], to: AIRPORTS[w[w.length - 1]] } : null;
  }
  // Lista tras z rezerwacji typu „Lot” + propozycja lotów Port Vila ↔ Tanna.
  function routes(p) {
    const list = [], days = new Map(A.Plan.days(p).map(d => [d.id, d])), match = A.Plan.match(p);
    const live = p.bookings.filter(b => b.cat === 'Lot' && b.status !== 'Anulowane')
      .map(b => b.day && days.has(b.day) && !A.Plan.confirmed(b) ? { ...b, date: days.get(b.day).date } : b).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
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
      const near = Math.max(w, NEAR); r.lo = D.addDays(date, -near); r.hi = D.addDays(date, near); // ceny z tylu dni wokół planu nadal coś mówią
      if (match && !r.proposal) { // mecz: przylot najpóźniej dzień wcześniej, wylot najwcześniej dzień po
        if (to.includes('EZE') && r.min < match.date && date < match.date && r.max >= match.date) r.max = D.addDays(match.date, -1);
        if (from.includes('EZE') && date > match.date && r.min <= match.date) r.min = D.addDays(match.date, 1);
        if (to.includes('EZE') && date < match.date && r.hi >= match.date) r.hi = D.addDays(match.date, -1);
        if (from.includes('EZE') && date > match.date && r.lo <= match.date) r.lo = D.addDays(match.date, 1);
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
    // Dwa loty kupowane razem: `rt` w ustawieniach lotu wskazuje rezerwację powrotu, a na liście zostaje jeden wiersz.
    const gone = new Set();
    list.forEach(r => {
      const b = r.cfg.rt && list.find(x => x.id === r.cfg.rt && x.date >= r.date); if (!b || r.unknown || b.unknown || b.id === r.id || gone.has(r.id) || gone.has(b.id) ||
        !b.from.some(c => r.to.includes(c)) || !b.to.some(c => r.from.includes(c))) return;
      r.back = b.date; r.gap = D.diff(r.date, b.date); r.title = `${r.title} · w obie strony`; gone.add(b.id);
    });
    return list.filter(r => !gone.has(r.id)).map(r => {
      r.key = r.date + (r.back ? '/' + r.back : '');
      r.manual = r.from.includes('TAH') || r.to.includes('TAH');
      r.scope = [r.key, r.from.join(','), r.to.join(','), +!!r.cfg.direct].join('|');
      return { ...r, ...status(r) };
    });
  }
  // Loty, które mogą być powrotem dla tej trasy (odwrotny kierunek, późniejsza data).
  function returns(p, r) {
    const f = p.fares.map(x => x.id === r.id ? { ...x, rt: '' } : x);
    return routes({ ...p, fares: f }).filter(x => x.id !== r.id && !x.unknown && !x.back && x.date >= r.date && D.diff(r.date, x.date) <= 60 && x.from.some(c => r.to.includes(c)) && x.to.some(c => r.from.includes(c)));
  }
  const fits = (r, o) => r.back ? !!o.back && D.diff(o.flight || o.date, o.back) === r.gap : !o.back;
  const side = l => l.length === 1 ? l[0] : l.length === 2 ? '2 lotniska' : `${l.length} ${A.F.plural(l.length, 'lotnisko', 'lotniska', 'lotnisk')}`;
  const label = r => r.unknown ? 'Podaj lotniska' : `${side(r.from)} → ${side(r.to)}`;

  // Link do Lotów Google: parametr tfs to protobuf w base64url.
  function googleUrl(from, to, date, back) {
    const b = s => [...s].map(c => c.charCodeAt(0)), port = (tag, c) => [tag, 7, 8, 1, 18, 3, ...b(c)];
    const one = (d, f, t) => { const l = [18, 10, ...b(d), ...port(0x6a, f), ...port(0x72, t)]; return [26, l.length, ...l]; };
    const bytes = [8, 28, 16, 2, ...one(date, from, to), ...(back ? one(back, to, from) : []), 64, 1, 72, 1, 112, 1, 130, 1, 11, 8, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1, 152, 1, back ? 1 : 2];
    const tfs = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'https://www.google.com/travel/flights/search?hl=pl&gl=PL&curr=PLN&tfs=' + tfs;
  }
  // Link do jednego konkretnego lotu w Lotach Google (działa też dla przesiadek). Sprawdzone ręcznie 27.12.2026.
  function flightUrl(o) {
    if (o.back) return '';
    let l = (o.segs || '').split('|').filter(Boolean).map(s => s.split(' '));
    if (!l.length && o.stops === 0 && o.flight) { const m = /\b([A-Z0-9]{2}\d{1,4})\b/.exec(o.numbers || (o.note || '').split(' · ').pop()); if (m && IATA.test(o.from) && IATA.test(o.to)) l = [[o.from, o.flight, o.to, m[1]]]; }
    if (!l.length) return '';
    const b = s => [...s].map(c => c.charCodeAt(0)), len = n => n < 128 ? [n] : [n & 127 | 128, n >> 7], f = (t, a) => [t, ...len(a.length), ...a], port = (t, c) => f(t, [8, 1, 18, 3, ...b(c)]);
    const leg = [...f(18, b(l[0][1])), ...l.flatMap(s => f(34, [...f(10, b(s[0])), ...f(18, b(s[1])), ...f(26, b(s[2])), ...f(42, b(s[3].slice(0, 2))), ...f(50, b(s[3].slice(2)))])), ...port(0x6a, l[0][0]), ...port(0x72, l[l.length - 1][2])];
    const bytes = [8, 28, 16, 2, ...f(26, leg), 64, 1, 72, 1, 112, 1, 130, 1, 11, 8, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1, 152, 1, 2];
    return 'https://www.google.com/travel/flights/booking?hl=pl&gl=PL&curr=PLN&tfs=' + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const okUrl = u => /^https:\/\/(www\.)?(skyscanner\.(net|pl)|kayak\.(com|pl)|google\.com)\//.test(u || '') ? u : '';
  // Najpierw strona, z której pochodzi cena, potem Google, na końcu lista lotów z tego dnia.
  function links(o, r) {
    const g = flightUrl(o), src = okUrl(o.url), out = [];
    if (src) out.push({ name: /kayak/.test(src) ? 'KAYAK' : 'Skyscanner', url: src });
    if (g) out.push({ name: 'Google', url: g });
    if (!out.length && r && !r.unknown) out.push({ name: 'Loty Google', url: googleUrl(o.from || r.pair[0], o.to || r.pair[1], o.flight || r.date, r.back ? o.back || r.back : '') });
    return out;
  }

  // --- Bagaż nadany (1 sztuka) ---
  // Źródła podają najtańszą taryfę, zwykle bez walizki. Dopłaty w zł: [loty krajowe, międzynarodowe, dalekie od 7 h w powietrzu]. 0 = walizka w cenie.
  // To szacunki z cenników i Lotów Google z 27.12.2026. Dokładną kwotę właściciel wpisuje w „Lotniska i limit” (fares[].bags).
  const BAG = { TK: [0, 0, 0], ET: [0, 0, 0], CZ: [0, 0, 0], OM: [0, 0, 0], PG: [0, 0, 0], CA: [0, 0, 0], CX: [0, 0, 0], SQ: [0, 0, 0], QF: [0, 0, 0], KQ: [0, 0, 0], KE: [0, 0, 0], TC: [0, 0, 0], QR: [0, 0, 0],
    JQ: [110, 190, 300], TR: [110, 110, 190], '9C': [100, 200, 300], VA: [100, 85, 200], FJ: [100, 250, 400], LA: [125, 200, 420], H2: [125, 210, 300], JA: [100, 170, 300], AR: [110, 165, 400], G3: [90, 130, 300], AD: [100, 150, 300], TP: [130, 130, 300] };
  const NAMES = [[/turkish/i, 'TK'], [/ethiopian/i, 'ET'], [/china southern/i, 'CZ'], [/miat/i, 'OM'], [/bangkok airways/i, 'PG'], [/air china/i, 'CA'], [/cathay/i, 'CX'], [/singapore airlines/i, 'SQ'], [/qantas/i, 'QF'], [/kenya/i, 'KQ'], [/qatar/i, 'QR'], [/korean air/i, 'KE'], [/air tanzania/i, 'TC'], [/jetstar/i, 'JQ'], [/scoot/i, 'TR'], [/spring/i, '9C'], [/virgin aus/i, 'VA'], [/fiji/i, 'FJ'], [/latam/i, 'LA'], [/sky airline/i, 'H2'], [/jetsmart/i, 'JA'], [/aerol[ií]neas/i, 'AR'], [/\bgol\b/i, 'G3'], [/azul/i, 'AD'], [/\btap\b/i, 'TP']];
  function carriers(o) {
    const l = (o.segs || '').split('|').filter(Boolean).map(s => s.split(' ')[3].slice(0, 2)); if (l.length) return [...new Set(l)];
    const n = [o.airline, o.numbers, o.note].filter(Boolean).join(' · '), m = NAMES.filter(x => x[0].test(n)).map(x => x[1]); return m.length ? m : [...new Set([...n.matchAll(/\b([A-Z][A-Z0-9]|\d[A-Z])\d{1,4}\b/g)].map(x => x[1]))];
  }
  // Ile dopłacić za jedną walizkę. Kilka linii: liczy się droższa. Powrót: dwa razy.
  function bagFee(o, own) {
    const l = carriers(o), ca = COUNTRY[o.from], z = ca && ca === COUNTRY[o.to] ? 0 : (o.minutes || 0) - (o.layover || 0) >= 420 ? 2 : 1, k = l.find(c => own && own[c] !== undefined);
    if (k) return { fee: +own[k] || 0, code: k, sure: true };
    const one = Math.max(...(l.length ? l : ['']).map(c => (BAG[c] || [110, 200, 350])[z])); return { fee: one * (o.back ? 2 : 1), code: l[0] || '', sure: one === 0 };
  }
  // Cena z walizką. Oryginał zostaje w `base`. Ceny wpisane ręcznie traktuję jako już z bagażem.
  function full(o, c) { if (o.base !== undefined || o.auto === false || (!o.auto && !o.airline)) return o; const b = bagFee(o, c && c.bags); return { ...o, base: o.price, price: o.price + b.fee, bag: b }; }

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
  // Wybrana godzina wylotu (`fares[].at`, np. „09:30”). Rozkłady lekko się przesuwają, więc pasuje lot do godziny obok.
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const atTime = (o, c) => !(c && c.at) || (/T\d\d:\d\d/.test(o.depart || '') && Math.abs(mins(o.depart.slice(11, 16)) - mins(c.at)) <= 60);
  function pick(offers, direct, c) {
    const cost = o => full(o, c).price, priced = offers.filter(o => o.price > 0);
    let ok = priced.map(o => ({ o, w: penalty(o) })).filter(x => x.w !== null && (!direct || x.o.stops === 0));
    const chosen = !!(c && c.at) && ok.some(x => atTime(x.o, c)); // wybrany lot może mieć dłuższą przesiadkę, właściciel o niej wie
    if (chosen) ok = ok.filter(x => atTime(x.o, c)); // gdy lotu o tej godzinie nie ma, liczy się najlepszy z pozostałych
    const comfy = ok.some(x => (x.o.layover || 0) <= 360);
    const pool = chosen ? ok : ok.filter(x => (x.o.layover || 0) <= 360 || (comfy && ok.length));
    pool.sort((a, b) => (cost(a.o) + a.w) - (cost(b.o) + b.w) || a.o.minutes - b.o.minutes);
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
    return q.typicalLow > 0 && (q.base ?? q.price) < q.typicalLow; // Google podaje typowe ceny bez bagażu
  }
  // Historia pozostaje kompletna, ale tylko zgodne bilety mogą służyć do porównań.
  function matches(r, q) {
    if (r.unknown || (q.from && !r.from.includes(q.from)) || (q.to && !r.to.includes(q.to))) return false;
    if (r.cfg.direct && q.stops > 0) return false;
    if (!q.flight) return !q.auto && !r.back; // dawne wpisy ręczne bez daty lotu
    return q.flight >= r.lo && q.flight <= r.hi && fits(r, q);
  }
  const exactDate = (r, q) => q.flight === r.date && (q.back || '') === (r.back || '');
  // Status trasy mówi, DLACZEGO nie ma ceny.
  function status(r) {
    const c = r.cfg, scan = c.scan && (!c.scan.scope || c.scan.scope === r.scope) ? c.scan : null, quotes = (c.quotes || []).map(q => full(q, c)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    const modeChanged = quotes.length && !!quotes[0].back !== !!r.back;
    const relevant = modeChanged ? [] : quotes.filter(q => matches(r, q));
    let current = relevant.filter(q => exactDate(r, q));
    // Po przesunięciu etapu oferta z nowego dnia może być tylko w wynikach skanu.
    const options = (c.offers || []).filter(o => exactDate(r, o) && matches(r, o)).map(o => full(o, c));
    const saved = pick(options, c.direct, c).best;
    if (c.at && (current.some(q => atTime(q, c)) || (saved && atTime(saved, c)))) current = current.filter(q => atTime(q, c));
    if (saved && (!current.length || saved.seen > current[0].date || (c.at && saved.seen === current[0].date && saved.price < current[0].price))) {
      current.unshift({ ...saved, date: saved.seen, auto: true, note: [saved.airline, saved.numbers].filter(Boolean).join(' · ') });
    }
    const last = current[0] || relevant[0] || null, approx = !!last && !current.length;
    let state = 'none', text = 'Nie sprawdzano';
    if (r.unknown) { state = 'unknown'; text = 'Podaj lotniska'; }
    else if (last) { state = 'price'; text = A.F.zl(last.price); }
    else if (scan && scan.state === 'filtered') { state = 'filtered'; text = 'Tylko niewygodne loty'; }
    else if (scan && scan.state === 'empty') { state = 'empty'; text = 'Nic nie znaleziono'; }
    else if (scan && scan.state === 'error') { state = 'error'; text = 'Źródła nie odpowiedziały'; }
    else if (quotes.length) { state = 'stale'; text = 'Sprawdź ponownie'; }
    return { state, text, last, quotes, current, approx, scan, good: !!last && !approx && isGood({ ...c, quotes: relevant }, last) };
  }
  // --- Ważność i termin zakupu ---
  const TIERS = [['A', 'Najważniejsze', 'Drogie bilety. Tu pilnuj ceny.'], ['B', 'Średnie', 'Sprawdzaj co jakiś czas.'], ['C', 'Tanie', 'Kup, gdy ustalisz datę.'], ['', 'Jeszcze bez ceny', 'Sprawdź cenę, a Atlas sam ustawi ważność.'], ['K', 'Kupione', '']];
  // A od 1000 zł, B od 500 zł, C poniżej. `prio` to wybór właściciela, `est` to orientacyjna kwota do czasu pierwszego odczytu.
  function tier(r) {
    if (r.booking && A.Plan.confirmed(r.booking)) return 'K'; if (['A', 'B', 'C'].includes(r.cfg.prio)) return r.cfg.prio;
    const x = r.last ? r.last.base ?? r.last.price : +r.cfg.est || 0; return !x ? '' : x >= 1000 ? 'A' : x >= 500 ? 'B' : 'C';
  }
  // Kiedy kupić. Okna z danych Google Flights (5 lat, loty z USA, październik 2026): międzynarodowe 133–50 dni przed wylotem, krajowe 57–22.
  // Średnia nie jest prognozą dla jednej trasy, więc tekst w aplikacji mówi „zwykle”.
  function advice(r) {
    if (r.unknown) return null; const left = D.diff(D.today(), r.date); if (left < 0) return null; if (tier(r) === 'K') return { state: 'done', cls: 'g', label: 'Kupione' };
    const few = [...r.from, ...r.to].some(c => FEW.includes(c)), ca = COUNTRY[r.from[0]], dom = ca && ca === COUNTRY[r.to[0]];
    const [hi, lo] = few ? [180, 98] : dom ? [57, 22] : [133, 50], from = D.addDays(r.date, -hi), to = D.addDays(r.date, -lo);
    const last = r.state === 'price' && !r.approx ? r.last : null, seen = new Set(), same = last ? r.current.filter(q => (q.stops ?? 0) === (last.stops ?? 0) && !seen.has(q.date) && seen.add(q.date)).slice(0, 60) : []; // jeden odczyt na dzień, żeby różne daty lotu nie udawały spadku ceny
    const mid = same.length ? median(same.map(q => q.price)) : 0, target = r.cfg.limit > 0 ? r.cfg.limit : mid ? Math.floor(mid * 0.85 / 10) * 10 : 0;
    const g = r.current.find(q => q.level && D.diff(q.date, D.today()) <= 14), low = g && g.level === 'low' ? g : null; // ocena Google z ostatnich 2 tygodni
    const base = { few, dom, from, to, target, own: r.cfg.limit > 0, google: g || null };
    if (last && target && last.price <= target) return { ...base, state: 'buy', cls: 'g', label: 'Kup teraz' };
    if (low && left > lo) return { ...base, state: 'low', cls: 'g', label: 'Teraz tanio' };
    if (left > hi) return { ...base, state: 'watch', cls: '', label: 'Kupuj od ' + D.short(from) };
    if (left >= lo) return { ...base, state: 'window', cls: 'v', label: 'Kup do ' + D.short(to) };
    return { ...base, state: 'late', cls: 'o', label: 'Nie czekaj' };
  }
  // Jak zmieniała się cena w odczytach z ostatnich 60 dni (ta sama liczba przesiadek).
  function trend(r) {
    if (r.state !== 'price' || r.approx) return null; const l = r.current.filter(q => (q.stops ?? 0) === (r.last.stops ?? 0) && D.diff(q.date, D.today()) <= 60), a = l[l.length - 1], n = a ? D.diff(a.date, r.last.date) : 0;
    return n >= 7 ? { days: n, pct: Math.round((r.last.price / a.price - 1) * 100) } : null;
  }
  // Najważniejsze trasy: drogie albo z powiadomieniem. To domyślny zakres skanu.
  const isTop = r => !r.unknown && !r.manual && tier(r) !== 'K' && (tier(r) === 'A' || !!r.cfg.mark);
  // Lepszy lot do 2 dni obok: nie więcej przesiadek niż teraz i zysk od 150 zł, także po doliczeniu uciążliwości przesiadki.
  function better(r) {
    if (r.state !== 'price' || r.approx || tier(r) === 'K') return null; const base = r.last, w = o => { const x = penalty(o); return x === null ? Infinity : o.price + x; }, now = penalty({ ...base, stops: base.stops ?? 0 });
    const l = (Array.isArray(r.cfg.offers) ? r.cfg.offers : []).filter(o => matches(r, o) && !exactDate(r, o) && Math.abs(D.diff(r.date, o.flight)) <= 2 && D.diff(o.seen, D.today()) <= 14 && o.stops <= (base.stops ?? 0)).map(o => full(o, r.cfg));
    const best = l.sort((a, b) => w(a) - w(b))[0]; if (!best || now === null || w(best) > base.price + now - 150) return null;
    return { ...best, diff: Math.round(best.price - base.price), fewer: best.stops < (base.stops ?? 0) };
  }
  // Powiadomienie Google pilnuje jednej daty i nie wie o zmianach w planie. Stąd lista tych, które trzeba przestawić.
  const alertOff = r => !!(r.cfg.mark && r.cfg.markFor && r.cfg.markFor !== r.key && !r.unknown && !r.manual && tier(r) !== 'K');
  const alertUrl = r => googleUrl(r.last && r.last.from || r.pair[0], r.last && r.last.to || r.pair[1], r.date, r.back); // te same lotniska, co w ostatniej cenie
  // Oferty z ostatniego skanu, pogrupowane po dniach.
  function offers(r) {
    const l = (Array.isArray(r.cfg.offers) ? r.cfg.offers : []).filter(o => matches(r, o) && o.price > 0).map(o => full(o, r.cfg)), min = Math.min(...l.map(o => o.price)), days = new Map();
    l.slice().sort((a, b) => a.flight < b.flight ? -1 : a.flight > b.flight ? 1 : a.price - b.price).forEach(o => { if (!days.has(o.flight)) days.set(o.flight, []); days.get(o.flight).push({ ...o, extra: Math.round(o.price - min), age: D.diff(o.seen, D.today()) }); });
    return [...days].map(([date, list]) => ({ date, list }));
  }
  const cfgOf = (p, r) => { let f = p.fares.find(x => x.id === r.id); if (!f) { f = { id: r.id, title: r.title, from: '', to: '', limit: 0, direct: false, mark: '', quotes: [] }; p.fares.push(f); } return f; };

  // --- Skan ---
  const chunk = (l, n) => l.length <= n ? [l] : [l.slice(0, n), ...chunk(l.slice(n), n)];
  // dates: 'plan' | 'near' (±1) | 'two' (±2) | 'all'
  function searches(list, dates) {
    const out = [];
    list.filter(r => !r.unknown && !r.manual).forEach(r => {
      let ds = [r.date];
      if (dates !== 'plan') { ds = []; for (let d = r.min; d <= r.max; d = D.addDays(d, 1)) if (dates === 'all' || Math.abs(D.diff(r.date, d)) <= (dates === 'two' ? 2 : 1)) ds.push(d); }
      ds.filter(d => d >= D.today()).forEach(date => chunk(r.from, 4).forEach(f => chunk(r.to, 4).forEach(t => out.push({ route: r.id, scope: r.scope, origin: f.join(','), destination: t.join(','), date, ...(r.back ? { back: D.addDays(date, r.gap) } : {}) }))));
    });
    return out;
  }
  // Do 5 ofert na dzień: 3 najlepsze według Atlasa i 2 najtańsze z pozostałych.
  function keepOffers(f, r, mine, day) {
    const fine = mine.filter(o => o.price > 0 && !o.selfTransfer && !o.changeAirport && o.stops <= 2 && o.minutes < MAX_MIN && (!f.direct || o.stops === 0)), fresh = [], seen = new Set();
    [...new Set(fine.map(o => o.date))].forEach(d => {
      const l = fine.filter(o => o.date === d), w = o => full(o, f).price + (penalty(o) ?? 3000) - (f.at && atTime(o, f) ? 1e5 : 0), top = l.slice().sort((a, b) => w(a) - w(b)).slice(0, 3);
      l.filter(o => !top.includes(o)).sort((a, b) => a.price - b.price).slice(0, 2).concat(top).forEach(o => {
        const id = [d, ...(o.back ? [o.back] : []), o.from, o.to, o.numbers || o.depart || o.price].join(' '); if (seen.has(id)) return; seen.add(id);
        fresh.push({ id, price: o.price, flight: d, from: o.from, to: o.to, stops: o.stops, minutes: o.minutes, layover: o.layover, via: o.via, depart: o.depart, arrive: o.arrive, ...(o.back ? { back: o.back, backDepart: o.backDepart, backArrive: o.backArrive } : {}), airline: o.airline, numbers: o.numbers, segs: o.segs || '', url: o.url || '', source: o.source || '', seen: day });
      });
    });
    const days = new Set(fresh.map(o => o.flight));
    if (fresh.length || f.offers) f.offers = (f.offers || []).filter(o => !days.has(o.flight) && o.flight >= r.lo && o.flight <= r.hi).concat(fresh);
  }
  // Wpisuje wynik skanu. Pusty wynik albo błąd NIGDY nie kasuje wcześniejszych cen.
  function applyScan(p, list, asked, res, source) {
    const at = new Date().toISOString(), day = (res.at || at).slice(0, 10), sum = { priced: 0, filtered: 0, empty: 0, error: 0 };
    const ids = asked ? new Set(asked.map(a => a.route)) : null;
    list.filter(r => !r.unknown && !r.manual && (!ids || ids.has(r.id))).forEach(r => {
      // W trakcie skanu użytkownik mógł już zmienić plan.
      if (asked && !asked.some(a => a.route === r.id && (!a.scope || a.scope === r.scope))) return;
      const hit = x => x.date >= r.min && x.date <= r.max;
      const mine = res.offers.filter(o => hit(o) && fits(r, o) && r.from.includes(o.from) && r.to.includes(o.to));
      const notes = res.problems.filter(x => (!x.date || hit(x)) && x.origin.some(c => r.from.includes(c)) && x.destination.some(c => r.to.includes(c)));
      if (!ids && !mine.length && !notes.length) return;
      const f = cfgOf(p, r), selection = pick(mine, f.direct, f), had = f.quotes.length > 0;
      const best = pick(mine.filter(o => o.date === r.date), f.direct, f).best || selection.best;
      const cheapest = selection.cheapest;
      keepOffers(f, r, mine, day);
      if (best) {
        const same = f.quotes.find(q => q.auto && q.date === day && q.run === res.run);
        if (!same) f.quotes.unshift({ id: A.uid(), price: best.price, date: day, note: best.airline + (best.numbers ? ' · ' + best.numbers : ''), auto: true, run: res.run || '', flight: best.date, from: best.from, to: best.to, stops: best.stops, minutes: best.minutes, layover: best.layover, via: best.via, depart: best.depart, arrive: best.arrive, ...(best.back ? { back: best.back, backDepart: best.backDepart, backArrive: best.backArrive } : {}), bags: best.bags, typicalLow: best.typicalLow, ...(best.level ? { level: best.level } : {}), segs: best.segs || '', source: best.source || '', url: best.url });
        f.quotes = f.quotes.slice(0, 120); f.scan = { scope: r.scope, state: 'price', at, source }; sum.priced++;
      } else if (cheapest) {
        f.scan = { scope: r.scope, state: 'filtered', at, source, cheapest: { price: cheapest.price, date: cheapest.date, from: cheapest.from, to: cheapest.to, stops: cheapest.stops, layover: cheapest.layover, minutes: cheapest.minutes, airline: cheapest.airline, why: whyRejected(cheapest, f.direct) } }; sum.filtered++;
      } else {
        const err = notes.length && notes.every(x => x.kind === 'error') ? notes[0] : null;
        f.scan = { scope: r.scope, state: err ? 'error' : 'empty', at, source, note: [...new Set(notes.map(x => x.text.slice(0, 160)))].slice(0, 3).join(' | '), kept: had }; sum[err ? 'error' : 'empty']++;
      }
    });
    return sum;
  }
  // „Bangkok” albo „BKK” → { name, codes }
  const plain = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  function place(s) { const k = Object.keys(AIRPORTS).find(x => plain(x) === plain(s)); if (k) return { name: k, codes: AIRPORTS[k], known: true }; const c = s.trim().toUpperCase(); return IATA.test(c) ? { name: c, codes: [c], known: false } : null; }
  A.Fares = { AIRPORTS, EU, TIERS, tier, advice, trend, alertOff, alertUrl, isTop, better, bagFee, full, offers, returns, links, flightUrl, place, routes, label, googleUrl, pick, penalty, isGood, status, cfgOf, searches, applyScan, median };
})(window.Atlas);
