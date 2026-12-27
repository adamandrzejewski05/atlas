// JEDYNE miejsce, które łączy się z Apify. Nowe źródło cen = nowy wpis w PROVIDERS i kolejność w CHAIN.
// Token wpisuje użytkownik w ustawieniach; zostaje w jego przeglądarce. Nie wpisuj go do kodu.
// ZASADA: płatny skan rusza tylko po kliknięciu użytkownika w oknie z kosztem. Nigdy automatycznie.
// Żadne źródło nie jest pewne (Google i inni blokują roboty), więc trasy bez wyniku idą do kolejnego źródła.
window.Atlas = window.Atlas || {};
(function (A) {
  const API = 'https://api.apify.com/v2', KEY = 'atlas-apify';
  const list = v => Array.isArray(v) ? v : String(v || '').split(/[,/]\s*/).filter(Boolean);
  const codes = v => list(v).map(x => String(x).trim().toUpperCase()).filter(x => /^[A-Z]{3}$/.test(x));
  const iso = t => String(t || '').replace(' ', 'T'), day = t => iso(t).slice(0, 10);
  const mins = (a, b) => { const t = (Date.parse(iso(b)) - Date.parse(iso(a))) / 60000; return Number.isFinite(t) ? t : 0; };
  const maxOf = l => Math.max(0, ...l.map(x => +x || 0));
  const pairs = s => s.flatMap(x => x.origin.split(',').flatMap(o => x.destination.split(',').map(d => ({ origin: o, destination: d, date: x.date, back: x.back || '', route: x.route }))));
  // Dzieli skan na najwyżej kilka równoległych paczek, żeby długi skan zmieścił się w limicie czasu.
  const batches = s => { const size = Math.max(10, Math.ceil(pairs(s).length / 5)), out = []; let n = 0; s.forEach(x => { const k = pairs([x]).length; if (!out.length || n + k > size) { out.push([]); n = 0; } out[out.length - 1].push(x); n += k; }); return out; };
  const err = (r, kind, text, fb) => ({ kind, origin: codes(r.origin).length ? codes(r.origin) : fb.o, destination: codes(r.destination).length ? codes(r.destination) : fb.d, date: r.departureDate || fb.date || '', text: String(text || '') });
  const fromSearch = s => { const m = /([A-Z]{3,4})\s*[-–→]\s*([A-Z]{3,4})\D+(\d{4}-\d{2}-\d{2})/.exec(s || ''); return m ? { o: [m[1]], d: [m[2]], date: m[3] } : { o: [], d: [], date: '' }; };

  // Odcinki lotu zapisane krótko: "HKG 2027-07-22 ICN KE2012|ICN 2027-07-22 UBN KE2043". Z nich powstaje link do tego jednego lotu.
  const segs = l => { const x = l.map(s => [s.from, day(s.time), s.to, String(s.no || '').replace(/\s/g, '').toUpperCase()]); return x.length && x.every(s => /^[A-Z]{3}$/.test(s[0]) && A.D.isIso(s[1]) && /^[A-Z]{3}$/.test(s[2]) && /^[A-Z0-9]{2}\d{1,4}$/.test(s[3])) ? x.map(s => s.join(' ')).join('|') : ''; };
  const ymd = d => d.slice(2).replace(/-/g, '');
  const skyUrl = r => r.itineraryId && /^[A-Z]{3}$/.test(r.origin) && /^[A-Z]{3}$/.test(r.destination) && r.departureDate ? `https://www.skyscanner.pl/transport/loty/${r.origin.toLowerCase()}/${r.destination.toLowerCase()}/${ymd(r.departureDate)}/${r.returnDate ? ymd(r.returnDate) + '/' : ''}config/${encodeURIComponent(r.itineraryId)}?adultsv2=1&cabinclass=economy${r.returnDate ? '&rtn=1' : ''}` : r.searchUrl || '';
  // input(searches, ile) → lista uruchomień; cost(searches, ile) → najwyższy koszt w USD; parse(wiersze) → {offers, problems}
  const PROVIDERS = {
    skyscanner: {
      name: 'Skyscanner', parallel: 8, actor: 'XlvBBXQ2CqBO2VqEb' /* lergassy/skyscanner-flights-scraper */,
      cost: (s, n) => pairs(s).length * (0.004 + 0.0008 * n),
      inputs: (s, n) => batches(s).map(b => ({ searches: b, body: { startUrls: pairs(b).map(p => ({ url: `https://www.skyscanner.net/transport/flights/${p.origin.toLowerCase()}/${p.destination.toLowerCase()}/${ymd(p.date)}/${p.back ? ymd(p.back) + '/' : ''}?adultsv2=1&cabinclass=economy${p.back ? '&rtn=1' : ''}` })), mode: 'flights', adults: 1, cabinClass: 'economy', maxResultsPerSearch: n, sortBy: 'best', maxStops: '2', excludeSelfTransfer: true, maxAgentsPerFlight: 0, market: 'PL', currency: 'PLN', locale: 'en-GB', includeRunSummary: true } })),
      parse(rows) {
        const out = { offers: [], problems: [] };
        rows.forEach(r => {
          const fb = fromSearch(r.search);
          if (r.type === 'error') return out.problems.push(err(r, r.kind === 'no-results' ? 'empty' : 'error', r.error, fb));
          if (r.type !== 'flight' || !r.price || (r.currency && r.currency !== 'PLN')) return;
          const legs = r.legs || [], leg = legs[0] || {}, rt = r.returnDate || '', lay = rt ? legs.flatMap(l => l.layovers || []) : leg.layovers || [];
          out.offers.push({ price: r.price, date: r.departureDate || fb.date || day(r.departAt), ...(rt ? { back: rt, backDepart: iso(r.returnDepartAt), backArrive: iso(r.returnArriveAt) } : {}), from: codes(r.origin)[0] || fb.o[0], to: codes(r.destination)[0] || fb.d[0], stops: rt ? Math.max(0, ...legs.map(l => +l.stops || 0)) : r.stops ?? r.totalStops ?? lay.length, minutes: rt ? leg.durationMinutes || 0 : r.durationMinutes || 0, layover: maxOf(lay.map(l => l.minutes)), via: [...new Set(lay.map(l => l.airport && l.airport.code || l.airport).filter(Boolean))].join(', '), changeAirport: lay.some(l => l.changeOfAirport), selfTransfer: !!(r.isSelfTransfer || r.isProtectedSelfTransfer || (r.separateTickets && !rt)), airline: list(r.airlines).join(', '), numbers: list(r.flightNumbers).join(', '), depart: iso(r.departAt), arrive: iso(r.arriveAt), bags: null, typicalLow: 0, segs: segs((leg.segments || []).map(s => ({ from: s.origin, to: s.destination, time: s.departAt, no: s.flightNumber }))), url: skyUrl(r) });
        });
        return out;
      }
    },
    google: {
      name: 'Google Flights', actor: '1dYHRKkEBHBPd0JM7' /* johnvc/Google-Flights-Data-Scraper-Flight-and-Price-Search */,
      cost: s => s.length * 0.0215,
      inputs: s => s.map(x => ({ searches: [x], body: { departure_id: x.origin, arrival_id: x.destination, outbound_date: x.date, adults: 1, currency: 'PLN', hl: 'en', gl: 'pl', max_stops: 2, max_pages: 1, fetch_booking_options: false } })),
      parse(rows) {
        const out = { offers: [], problems: [] };
        rows.forEach(r => {
          const q = r.search_parameters || {}, range = (r.price_insights || {}).typical_price_range || [], all = [...(r.best_flights || []), ...(r.other_flights || [])];
          if (!r.search_parameters && !all.length) return;
          if (!all.length) return out.problems.push({ kind: 'empty', origin: codes(q.departure_id), destination: codes(q.arrival_id), date: q.outbound_date || '', text: r.error || '' });
          all.forEach(f => {
            const seg = f.flights || [], a = seg[0], z = seg[seg.length - 1]; if (!f.price || !a) return; const lay = f.layovers || [];
            out.offers.push({ price: f.price, date: q.outbound_date || day(a.departure_airport.time), from: a.departure_airport.id, to: z.arrival_airport.id, stops: seg.length - 1, minutes: f.total_duration || 0, layover: lay.length ? maxOf(lay.map(l => l.duration)) : maxOf(seg.slice(1).map((s, i) => mins(seg[i].arrival_airport.time, s.departure_airport.time))), via: seg.slice(1).map(s => s.departure_airport.id).join(', '), changeAirport: seg.slice(1).some((s, i) => s.departure_airport.id !== seg[i].arrival_airport.id), selfTransfer: false, airline: [...new Set(seg.map(s => s.airline))].join(', '), numbers: seg.map(s => s.flight_number).filter(Boolean).join(', '), depart: iso(a.departure_airport.time), arrive: iso(z.arrival_airport.time), bags: null, typicalLow: range[0] || 0, level: ['low', 'typical', 'high'].includes((r.price_insights || {}).price_level) ? r.price_insights.price_level : '', segs: segs(seg.map(s => ({ from: s.departure_airport.id, to: s.arrival_airport.id, time: s.departure_airport.time, no: s.flight_number }))), url: '' });
          });
        });
        return out;
      }
    },
    kayak: {
      name: 'KAYAK', actor: 'p8tZlhUqCGtzZXHzj' /* lergassy/kayak-flights-scraper */,
      cost: (s, n) => 0.01 + pairs(s).length * 0.0015 * n,
      inputs: (s, n) => [{ searches: s, body: { routes: pairs(s).map(p => ({ origin: p.origin, destination: p.destination, departureDate: p.date })), site: 'kayak', adults: 1, cabinClass: 'economy', sortBy: 'best', maxResults: n, maxStops: '2', currency: 'PLN', allProviders: false } }],
      parse(rows) {
        const out = { offers: [], problems: [] };
        rows.forEach(r => {
          if (r.type === 'error' || (r.error && !r.price)) return out.problems.push(err(r, /no (flights|results)|no-results/i.test(r.kind + ' ' + r.error) ? 'empty' : 'error', r.error, fromSearch(r.search)));
          if (!r.price || !r.departAt || (r.currency && r.currency !== 'PLN')) return;
          const lay = r.layovers || [], bag = ((r.checkedBag || {}).status || '').toUpperCase();
          out.offers.push({ price: r.price, date: r.departureDate || day(r.departAt), from: codes(r.departAirport || r.origin)[0], to: codes(r.arriveAirport || r.destination)[0], stops: r.stops ?? lay.length, minutes: r.durationMinutes || 0, layover: maxOf(lay.map(l => l.minutes)), via: lay.map(l => l.airport).filter(Boolean).join(', '), changeAirport: lay.some(l => l.changeOfAirport), selfTransfer: (r.splitTickets || []).length > 1, airline: list(r.airlines).join(', ') || r.airline || '', numbers: list(r.flightNumbers).join(', '), depart: iso(r.departAt), arrive: iso(r.arriveAt), bags: /INCL/.test(bag) ? 1 : /FEE|NOT/.test(bag) ? 0 : null, typicalLow: 0, url: r.kayakUrl || '' });
        });
        return out;
      }
    },
    // Tylko do odczytu dawnych skanów ze starego Atlasu. Gubił trasy, które Google pokazuje z opóźnieniem.
    laptime: {
      name: 'Dawny skan', actor: 'b2lpPG7JSNDqNlbcq' /* laptime/google-flights-scraper */, old: true,
      parse(rows) {
        const out = { offers: [], problems: [] };
        rows.forEach(r => {
          if (r.recordType === 'search-summary') { if (!r.flightsFound) out.problems.push({ kind: 'error', origin: codes(r.origin), destination: codes(r.destination), date: r.departureDate || '', text: '' }); return; }
          if (r.recordType !== 'flight' || !r.price || r.currency !== 'PLN') return;
          const lay = r.layovers || [];
          out.offers.push({ price: r.price, date: r.departureDate, from: r.origin, to: r.destination, stops: r.stops || 0, minutes: r.durationMinutes || 0, layover: maxOf(lay.map(l => l.durationMinutes)), via: list(r.layoverAirports).join(', '), changeAirport: lay.some(l => l.changeOfAirport), selfTransfer: !!r.selfTransfer, airline: r.airlines || '', numbers: r.flightNumbers || '', depart: r.departureTime || '', arrive: r.arrivalTime || '', bags: null, typicalLow: r.typicalPriceLow || 0, url: '' });
        });
        return out;
      }
    }
  };
  const CHAIN = ['skyscanner', 'google', 'kayak'];
  const settings = () => { let s = {}; try { s = JSON.parse(A.Store.ls.get(KEY)) || {}; } catch (e) { } return { token: '', results: 6, ...s }; };
  const saveSettings = s => A.Store.ls.set(KEY, JSON.stringify(s));
  const clearToken = () => saveSettings({ ...settings(), token: '' });

  class ApifyError extends Error { constructor(m, fatal) { super(m); this.fatal = fatal; } }
  async function call(path, opt) {
    const t = settings().token; if (!t) throw new ApifyError('Najpierw połącz Apify w ustawieniach.', true);
    let r; try { r = await fetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + t, ...(opt && opt.body ? { 'Content-Type': 'application/json' } : {}) } }); }
    catch (e) { throw new ApifyError('Brak połączenia z Apify. Sprawdź internet lub blokadę reklam.', true); }
    if (r.ok) return r.json();
    let msg = ''; try { msg = (await r.json()).error.message; } catch (e) { }
    if (r.status === 401) throw new ApifyError('Apify nie przyjęło tokenu. Wklej go jeszcze raz w ustawieniach.', true);
    if (r.status === 402 || /monthly usage|usage hard limit/i.test(msg)) throw new ApifyError('Limit konta Apify jest wyczerpany. ' + msg, true);
    if (r.status === 429) throw new ApifyError('Apify prosi o przerwę. Spróbuj za minutę.', true);
    throw new ApifyError('Apify: ' + (msg || 'błąd ' + r.status), false);
  }
  // Bezpłatne: stan konta.
  async function usage() { const d = (await call('/users/me/limits')).data; return { used: d.current.monthlyUsageUsd, max: d.limits.maxMonthlyUsageUsd }; }
  const cent = x => Math.max(0.01, Math.ceil(x * 100 - 1e-6) / 100);
  // usual = samo pierwsze źródło; max = twarda granica całego skanu razem ze źródłami zapasowymi
  const estimate = (searches, n) => { const u = searches.length ? PROVIDERS[CHAIN[0]].cost(searches, n) : 0; return { usual: cent(u), max: cent(u * 1.25 + (searches.length ? 0.045 : 0)) }; };
  async function items(id) { const out = []; for (let o = 0; ; o += 500) { const page = await call(`/datasets/${id}/items?clean=true&format=json&limit=500&offset=${o}`); out.push(...page); if (page.length < 500) return out; } }
  const sleep = t => new Promise(r => setTimeout(r, t));

  async function runOne(pr, body, max, tick) {
    let run = (await call(`/acts/${pr.actor}/runs?maxTotalChargeUsd=${max.toFixed(4)}&timeout=900`, { method: 'POST', body: JSON.stringify(body) })).data; const t0 = Date.now();
    while (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run.status)) {
      if (Date.now() - t0 > 16 * 60000) throw new ApifyError('Skan trwa za długo. Wynik możesz później wczytać bez kosztów.', false);
      tick(); await sleep(3000); run = (await call('/actor-runs/' + run.id)).data;
    }
    const res = pr.parse(await items(run.defaultDatasetId));
    if (run.status !== 'SUCCEEDED' && !res.offers.length) {
      const error = new ApifyError('Źródło przerwało pracę (' + run.status + ').', false);
      error.cost = run.usageTotalUsd; throw error;
    }
    return { ...res, id: run.id, cost: run.usageTotalUsd };
  }
  // PŁATNE. Wywołuje to tylko okno „Sprawdź ceny” po potwierdzeniu kosztu.
  // Trasy bez żadnego lotu idą do kolejnego źródła, dopóki starcza zatwierdzonego budżetu.
  async function scan(searches, n, onTick) {
    const t0 = Date.now(), limit = estimate(searches, n).max, out = { offers: [], problems: [], run: '', cost: 0, sources: [], at: new Date().toISOString() };
    // Apify przyjmuje limit do czterech miejsc. Rezerwujemy go przed wysłaniem
    // zapytania i oddajemy tylko potwierdzoną, niewykorzystaną część.
    const units = x => Math.ceil(x * 10000 - 1e-8);
    let left = searches.slice(), remaining = units(limit);
    function settle(cap, cost) {
      if (!Number.isFinite(cost) || cost < 0) { out.uncertain = true; return; }
      remaining += cap - units(cost); out.cost += cost;
    }
    for (const id of CHAIN) {
      if (!left.length) break; const pr = PROVIDERS[id], tick = () => onTick && onTick(Math.round((Date.now() - t0) / 1000), pr.name);
      let part = left.filter(s => !s.back || id === 'skyscanner'); /* loty w obie strony tylko ze Skyscannera */ while (part.length && units(pr.cost(part, n)) > remaining) part.pop(); if (!part.length) continue;
      const jobs = pr.inputs(part, n), got = [], step = pr.parallel || 3; tick();
      // mały zapas dla Skyscannera, żeby skan nie urwał się na ostatnim locie; suma dalej mieści się w limicie
      const spare = !pr.parallel ? 0 : Math.max(0, Math.min(40, Math.floor((remaining - units(pr.cost(part, n))) / jobs.length)));
      for (let i = 0; i < jobs.length; i += step) await Promise.all(jobs.slice(i, i + step).map(async j => {
        const cap = units(pr.cost(j.searches, n)) + spare;
        if (cap > remaining) return;
        remaining -= cap;
        try {
          const r = await runOne(pr, j.body, cap / 10000, tick);
          settle(cap, r.cost);
          r.offers.forEach(o => { o.source = pr.name; }); got.push(r);
          if (!out.run) out.run = r.id;
        } catch (e) {
          if (e.fatal) throw e;
          settle(cap, e.cost);
          j.searches.forEach(s => got.push({ offers: [], problems: [{ kind: 'error', origin: s.origin.split(','), destination: s.destination.split(','), date: s.date, text: e.message }] }));
        }
      }));
      const offers = got.flatMap(r => r.offers); out.offers.push(...offers);
      got.forEach(r => r.problems.forEach(p => out.problems.push({ ...p, text: pr.name + (p.text ? ': ' + p.text : '') })));
      const hit = s => offers.some(o => o.date === s.date && (o.back || '') === (s.back || '') && s.origin.split(',').includes(o.from) && s.destination.split(',').includes(o.to));
      const found = new Set(searches.filter(hit).map(s => s.route)); out.sources.push({ name: pr.name, asked: part.length, found: part.filter(hit).length });
      left = left.filter(s => !found.has(s.route));
    }
    out.cost = Math.round(out.cost * 1e6) / 1e6;
    return out;
  }
  // Bezpłatne: wczytuje ostatni skan, w którym były ceny (także ze starego Atlasu).
  async function lastScan() {
    let runs = [];
    for (const id in PROVIDERS) { try { const d = await call(`/acts/${PROVIDERS[id].actor}/runs?desc=true&limit=8&status=SUCCEEDED`); runs.push(...d.data.items.map(r => ({ ...r, pid: id }))); } catch (e) { if (e.fatal) throw e; } }
    runs.sort((a, b) => a.startedAt < b.startedAt ? 1 : -1);
    while (runs.length) {
      const t = Date.parse(runs[0].startedAt), grp = runs.filter(r => t - Date.parse(r.startedAt) < 60000 && r.pid === runs[0].pid); runs = runs.filter(r => !grp.includes(r));
      const pr = PROVIDERS[grp[0].pid], out = { offers: [], problems: [], run: grp[0].id, at: grp[0].finishedAt || grp[0].startedAt, cost: 0, name: pr.name };
      for (const r of grp) { const x = pr.parse(await items(r.defaultDatasetId)); out.offers.push(...x.offers.map(o => ({ ...o, source: pr.name }))); }
      if (out.offers.length) return out; // tylko ceny: dawny brak wyniku niczego nie dowodzi
    }
    return null;
  }
  A.Apify = { PROVIDERS, CHAIN, settings, saveSettings, clearToken, usage, estimate, scan, lastScan };
})(window.Atlas);
