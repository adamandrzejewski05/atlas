// Uruchom: node tests/logika.cjs   (bez instalowania czegokolwiek, dane zmyślone, zero zapytań do sieci)
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = global; global.btoa = global.btoa || (s => Buffer.from(s, 'latin1').toString('base64'));
for (const f of ['icons', 'util', 'store', 'plan', 'fares', 'apify', 'sync']) (0, eval)(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'));
const { Store, Plan, Fares, D, F, Apify, Sync } = window.Atlas; let n = 0; const T = (t, f) => { f(); n++; console.log('ok  ' + t); };
const stage = (id, name, x, y, k) => ({ id, name, code: id, img: id, x, y, desc: '', days: Array.from({ length: k }, (_, i) => ({ id: id + i, place: name, note: '' })) });
const plan = () => Store.normalize({ version: 2, start: '2030-03-01', first: { id: 'a', place: 'Warszawa' }, last: { id: 'z', place: 'Warszawa' }, stages: [stage('hk', 'Hongkong', 114, 22, 3), stage('sg', 'Singapur', 104, 1, 3)], bookings: [{ id: 'l1', day: 'sg0', date: '2030-03-05', cat: 'Lot', title: 'Hongkong – Singapur', status: 'W planie', price: 700 }, { id: 'l2', day: 'z', date: '2030-03-08', cat: 'Nocleg', title: 'Hotel', status: 'Opłacone', price: 100 }], jar: { goal: 1000, entries: [{ id: 'e', amount: 400, source: 'gift' }] }, money: { gift: 500, sales: 0, work: 100, extra: 0, months: 2, reserve: 0 }, translations: { rate: 10, fx: 4, items: [{ id: 'j', words: 1500, rate: 10, begin: '2030-01-01', end: '2030-01-03', state: 'done' }] } });
T('daty i zapis liczb', () => { assert.equal(D.addDays('2030-02-28', 1), '2030-03-01'); assert.equal(D.range('2030-07-30', '2030-08-06'), '30 lip – 6 sie'); assert.equal(F.zl(12500.5), '12\u00a0500,50\u00a0zł'); });
T('zmiana długości przesuwa tylko niepotwierdzone', () => { const p = plan(); Plan.resize(p, p.stages[0], 5); Plan.reschedule(p); assert.equal(p.bookings[0].date, '2030-03-07'); assert.equal(p.bookings[1].date, '2030-03-08'); assert.equal(Plan.total(p), 10); });
T('skracanie zostawia dni z rezerwacją', () => { const p = plan(); Plan.resize(p, p.stages[1], 1); assert.equal(p.stages[1].days[0].id, 'sg0'); });
T('budżet: wpłata ze źródła nie podwaja prognozy', () => { const b = Plan.budget(plan()); assert.equal(b.saved, 400); assert.equal(b.forecast, 700); assert.equal(b.paid, 100); assert.equal(b.due, 60); assert.equal(b.total, 460); assert.equal(b.missing, 540); assert.equal(b.left.work, 140); assert.equal(b.free, 360); assert.equal(b.freeNow, 300); });
T('budżet: wypłata przeniesiona do skarbonki nie zmienia sumy', () => { const p = plan(), a = Plan.budget(p); p.translations.items[0].state = 'paid'; p.jar.entries.push({ id: 'w', amount: 60, source: 'work', job: 'j', label: '', date: '' }); const b = Plan.budget(p); assert.equal(b.due, 0); assert.equal(b.total, a.total); assert.equal(b.forecast, a.forecast); p.translations.fx = ''; p.translations.items[0].state = 'done'; assert.equal(Plan.budget(p).due, 0); });
T('zlecenia od pierwszego dnia do dziś', () => {
  const p = plan(), j = p.translations.items[0];
  j.begin = j.end = D.today();
  assert.equal(Plan.jobStats(p).perDay, 15);
  j.begin = D.addDays(D.today(), -2);
  assert.equal(Plan.jobStats(p).perDay, 5);
});
T('średnia dzienna obejmuje przyszłe dni symulacji tylko dla zakończonych zleceń', () => {
  const p = plan(), items = p.translations.items, today = D.today();
  items[0].begin = D.addDays(today, -25);
  items[0].end = D.addDays(today, -3);
  const next = { ...items[0], id: 'next', begin: D.addDays(today, 1), end: D.addDays(today, 7), state: 'active' };
  items.push(next);
  assert.equal(Plan.jobStats(p).perDay, 15 / 26);
  next.state = 'done';
  assert.equal(Plan.jobStats(p).perDay, 30 / 33);
  next.state = 'paid';
  items.push({ ...next, id: 'overlap', end: D.addDays(today, 4) });
  assert.equal(Plan.jobStats(p).perDay, 45 / 33);
  items.splice(0, 1);
  assert.equal(Plan.jobStats(p).perDay, 30 / 7);
});
T('średnia dzienna uwzględnia przerwy, weekendy i nakładające się zlecenia', () => {
  const p = plan(), items = p.translations.items, j = items[0];
  j.begin = j.end = D.addDays(D.today(), -9);
  items.push({ ...j, state: 'paid' }, { ...j, state: 'active' });
  assert.equal(Plan.jobStats(p).usd, 30);
  assert.equal(Plan.jobStats(p).perDay, 3);
  items.length = 0;
  assert.equal(Plan.jobStats(p).perDay, null);
});
T('trasy i link Google', () => { const r = Fares.routes(plan())[0]; assert.deepEqual([r.from, r.to, r.min, r.max], [['HKG'], ['SIN'], '2030-03-03', '2030-03-07']); assert(Fares.googleUrl('BNE', 'VLI', '2027-08-16').endsWith('CBwQAhoeEgoyMDI3LTA4LTE2agcIARIDQk5FcgcIARIDVkxJQAFIAXABggELCP___________wGYAQI')); });
T('wybór lotu: przesiadka musi się opłacać', () => { const o = (price, stops, layover, minutes) => ({ price, stops, layover, minutes: minutes || 600 }); assert.equal(Fares.pick([o(1000, 0, 0), o(800, 1, 120)]).best.price, 1000); assert.equal(Fares.pick([o(1000, 0, 0), o(600, 1, 120)]).best.price, 600); assert.equal(Fares.pick([o(600, 1, 700)]).best, null); assert.equal(Fares.pick([o(500, 1, 60, 1900)]).best, null); });
T('pusty skan nie kasuje cen', () => { const p = plan(), of = [{ price: 900, date: '2030-03-05', from: 'HKG', to: 'SIN', stops: 0, minutes: 240, layover: 0, airline: 'X', numbers: '' }]; Fares.applyScan(p, Fares.routes(p), null, { offers: of, problems: [], run: '1', at: '2029-12-01T00:00:00Z' }, 't'); Fares.applyScan(p, Fares.routes(p), [{ route: 'l1' }], { offers: [], problems: [], run: '2' }, 't'); const r = Fares.routes(p)[0]; assert.equal(r.state, 'price'); assert.equal(r.last.base, 900); assert.equal(p.fares[0].quotes[0].price, 900); assert.equal(r.scan.state, 'empty'); });
T('oferty: godziny, linki do jednego lotu, stare dni zostają', () => {
  const p = plan(), o = (price, date, no, x) => ({ price, date, from: 'HKG', to: 'SIN', stops: 0, minutes: 240, layover: 0, airline: 'X', numbers: no, depart: date + 'T12:05:00', arrive: date + 'T16:45:00', segs: `HKG ${date} SIN ${no}`, ...x }), scan = (l, at) => Fares.applyScan(p, Fares.routes(p), [{ route: 'l1' }], { offers: l, problems: [], run: at, at: at + 'T08:00:00Z' }, 't');
  scan([o(900, '2030-03-05', 'CX1'), o(1000, '2030-03-05', 'CX2'), o(700, '2030-03-06', 'CX3'), o(100, '2030-03-05', 'CX4', { selfTransfer: true })], '2029-12-01'); let g = Fares.offers(Fares.routes(p)[0]);
  assert.deepEqual(g.map(d => [d.date, d.list.map(x => x.extra)]), [['2030-03-05', [200, 300]], ['2030-03-06', [0]]]);
  scan([o(850, '2030-03-05', 'CX1')], '2029-12-05'); g = Fares.offers(Fares.routes(p)[0]); assert.deepEqual(g[0].list.map(x => x.price), [850]); assert.equal(g[1].list[0].seen, '2029-12-01'); assert.equal(Store.normalize(JSON.parse(JSON.stringify(p))).fares[0].offers.length, 2);
  assert(Fares.flightUrl({ segs: 'HKG 2027-07-22 ICN KE2012|ICN 2027-07-22 UBN KE2043' }).endsWith('CBwQAhpiEgoyMDI3LTA3LTIyIiAKA0hLRxIKMjAyNy0wNy0yMhoDSUNOKgJLRTIEMjAxMiIgCgNJQ04SCjIwMjctMDctMjIaA1VCTioCS0UyBDIwNDNqBwgBEgNIS0dyBwgBEgNVQk5AAUgBcAGCAQsI____________AZgBAg'));
  assert.equal(Fares.links({ url: 'javascript:alert(1)', from: 'HKG', to: 'SIN', flight: '2030-03-05' }, Fares.routes(p)[0])[0].name, 'Loty Google');
});
T('ważność i termin zakupu', () => {
  const p = plan(), q = price => { p.fares = [{ id: 'l1', title: '', from: '', to: '', limit: 0, quotes: [{ id: 'q', price, date: D.today(), flight: p.bookings[0].date, stops: 0 }] }]; return Fares.routes(p)[0]; }, at = n => { p.start = D.addDays(D.today(), n - 4); Plan.reschedule(p); return Fares.advice(Fares.routes(p)[0]); };
  assert.deepEqual([1000, 999, 499].map(x => Fares.tier(q(x))), ['A', 'B', 'C']); p.fares[0].prio = 'A'; assert.equal(Fares.tier(Fares.routes(p)[0]), 'A');
  const d0 = p.bookings[0].date; p.fares[0].quotes = []; assert.deepEqual([200, 133, 100, 50, 49].map(n => at(n).state), ['watch', 'window', 'window', 'window', 'late']); assert(d0);
  p.fares[0].quotes = [{ id: 'q', price: 700, date: D.today(), flight: p.bookings[0].date, stops: 0 }]; p.fares[0].limit = 750; assert.equal(Fares.advice(Fares.routes(p)[0]).state, 'buy');
  p.fares[0].limit = 0; p.fares[0].quotes.push({ id: 'q2', price: 2000, date: D.today(), flight: D.addDays(p.bookings[0].date, 2), stops: 0 }); assert.notEqual(Fares.advice(Fares.routes(p)[0]).state, 'buy');
  p.bookings[0].status = 'Opłacone'; assert.equal(Fares.tier(Fares.routes(p)[0]), 'K');
});
T('walizka doliczana do każdej ceny', () => {
  const f = (x, own) => Fares.bagFee({ from: 'SYD', to: 'CNS', minutes: 180, ...x }, own).fee, d = '2030-03-05';
  assert.equal(f({ segs: `SYD ${d} CNS JQ956` }), 110); assert.equal(f({ note: 'Jetstar' }), 110); assert.equal(f({ segs: `SYD ${d} CNS JQ956`, back: d }), 220); assert.equal(f({ segs: `SYD ${d} CNS JQ956` }, { JQ: 77 }), 77); assert.equal(f({ segs: `PRG ${d} IST TK1|IST ${d} JRO TK2`, from: 'PRG', to: 'JRO' }), 0); assert.equal(f({ segs: `GIG ${d} LIS TP76`, from: 'GIG', to: 'VIE', minutes: 960, layover: 165 }), 300);
  const o = (price, no) => ({ id: no, price, flight: d, from: 'HKG', to: 'SIN', stops: 0, minutes: 240, layover: 0, airline: 'x', segs: `HKG ${d} SIN ${no}`, seen: D.today() }), p = plan(); p.fares = [{ id: 'l1', title: '', from: '', to: '', limit: 0, quotes: [], offers: [o(900, 'TR1'), o(950, 'CX1')] }];
  const r = Fares.routes(p)[0]; assert.deepEqual([r.last.price, r.last.base, r.last.bag.fee], [950, 950, 0]); // tańszy bilet bez walizki przegrywa
  assert.deepEqual(Fares.offers(r)[0].list.map(x => x.price).sort(), [1010, 950]); p.fares[0].offers = []; p.fares[0].quotes = [{ id: 'm', price: 800, date: D.today(), flight: d, note: 'Scoot' }]; assert.equal(Fares.routes(p)[0].last.price, 800);
});
T('powiadomienie idzie za datą z planu', () => {
  const p = plan(), k = Fares.routes(p)[0].key; p.fares = [{ id: 'l1', title: '', from: '', to: '', limit: 0, mark: '2029-12-01', markFor: k, quotes: [] }]; const r = () => Fares.routes(p)[0]; assert(!Fares.alertOff(r()));
  p.start = D.addDays(p.start, 1); Plan.reschedule(p); assert(Fares.alertOff(r())); const t = Buffer.from(new URL(Fares.alertUrl(r())).searchParams.get('tfs'), 'base64url').toString('latin1'); assert(t.includes(r().date) && r().date !== k);
  p.bookings[0].status = 'Opłacone'; assert(!Fares.alertOff(r())); p.bookings[0].status = 'W planie'; p.fares[0].mark = ''; assert(!Fares.alertOff(r()));
});
T('lepszy dzień obok: do 2 dni, bez dokładania przesiadek', () => {
  const p = plan(), d0 = p.bookings[0].date, o = (n, price, stops, x) => ({ id: 'o' + n + price, price, flight: D.addDays(d0, n), from: 'HKG', to: 'SIN', stops, minutes: 300, layover: stops ? 120 : 0, seen: D.today(), ...x }), set = l => { p.fares = [{ id: 'l1', title: '', from: '', to: '', limit: 0, quotes: [{ id: 'q', price: 1000, date: D.today(), flight: d0, stops: 0, layover: 0, minutes: 300 }], offers: l }]; return Fares.routes(p)[0]; };
  assert.equal(Fares.better(set([o(1, 800, 0)])).diff, -200); assert.equal(Fares.better(set([o(1, 900, 0)])), null); assert.equal(Fares.better(set([o(1, 400, 1)])), null); assert.equal(Fares.better(set([o(1, 500, 0, { changeAirport: true })])), null); assert.equal(Fares.better(set([o(1, 500, 0, { seen: D.addDays(D.today(), -20) })])), null);
  const r = set([]); r.min = D.addDays(d0, -4); r.max = D.addDays(d0, 4); assert.equal(Fares.searches([r], 'two').length, 5); assert.equal(Fares.searches([r], 'near').length, 3); r.last.stops = 1; r.last.layover = 120; r.cfg.offers = [o(2, 1100, 0)]; const b = Fares.better(r); assert(b.fewer && b.diff === 100);
});
T('lot w obie strony: jeden wiersz, własne ceny, powrót po usunięciu', () => {
  const p = plan(); p.bookings.push({ id: 'l3', day: 'sg2', date: '2030-03-07', cat: 'Lot', title: 'Singapur – Hongkong', status: 'W planie', price: '' }); assert.equal(Fares.routes(p).length, 2); assert.deepEqual(Fares.returns(p, Fares.routes(p)[0]).map(x => x.id), ['l3']);
  p.fares = [{ id: 'l1', title: '', from: '', to: '', limit: 0, rt: 'l3', quotes: [{ id: 'a', price: 500, date: '2029-12-01', flight: '2030-03-05' }] }]; let r = Fares.routes(p); const g = r[0].back; assert.equal(r.length, 1); assert.equal(r[0].state, 'stale'); assert.equal(Fares.searches(r, 'plan')[0].back, g);
  const u = Apify.PROVIDERS.skyscanner.inputs(Fares.searches(r, 'plan'), 6)[0].body.startUrls[0].url; assert(u.includes(`/${r[0].date.slice(2).replace(/-/g, '')}/${g.slice(2).replace(/-/g, '')}/?`) && u.endsWith('&rtn=1'));
  const o = Apify.PROVIDERS.skyscanner.parse([{ type: 'flight', origin: 'HKG', destination: 'SIN', departureDate: r[0].date, returnDate: g, price: 1400, currency: 'PLN', legs: [{ stops: 0, durationMinutes: 240 }, { stops: 0 }], departAt: r[0].date + 'T08:00:00', arriveAt: r[0].date + 'T12:00:00', returnDepartAt: g + 'T14:00:00', returnArriveAt: g + 'T18:00:00' }]);
  Fares.applyScan(p, r, [{ route: 'l1' }], { ...o, run: 'x', at: '2029-12-02T00:00:00Z' }, 't'); r = Fares.routes(p); assert.equal(r[0].state, 'price'); assert.equal(r[0].last.base, 1400); assert.equal(Fares.offers(r[0])[0].list[0].back, g); assert.equal(Fares.tier(r[0]), 'A');
  p.bookings = p.bookings.filter(b => b.id !== 'l3'); assert.equal(Fares.routes(p)[0].state, 'stale'); assert(!Fares.routes(p)[0].back);
});
T('dłuższy etap: lot wylotowy jedzie na koniec', () => {
  const p = plan(), st = p.stages[0], last = st.days[st.days.length - 1].id; p.bookings.push({ id: 'out', title: 'X', cat: 'Lot', status: 'Do sprawdzenia', date: '', day: last, price: '', note: '' });
  Plan.resize(p, st, 5); Plan.reschedule(p); assert.equal(st.days[4].id, last); assert.equal(p.bookings.find(b => b.id === 'out').date, Plan.stageDates(p, 0).to);
});
T('cena z lotu kilka dni obok zostaje, z dalszego terminu już nie', () => {
  const p = plan(), d = p.bookings[0].date, st = n => { p.fares = [{ id: 'l1', title: '', from: '', to: '', limit: 0, offers: [{ id: 'o', price: 1, flight: D.addDays(d, n), seen: d }], quotes: [{ id: 'q', price: 700, date: D.today(), flight: D.addDays(d, n), stops: 0 }] }]; const r = Fares.routes(p)[0]; return [r.state, Fares.offers(r).length]; };
  assert.deepEqual([st(0), st(6), st(-7), st(8)], [['price', 1], ['price', 1], ['price', 1], ['stale', 0]]);
});
T('dodawanie lotu: nazwy i kody', () => { assert.deepEqual(Fares.place('koh samui').codes, ['USM']); assert.equal(Fares.place('usm').name, 'USM'); assert.equal(Fares.place('Nibylandia'), null); });
T('planer trzyma się granic', () => { const p = plan(), rows = p.stages.map(s => Plan.plannerRow(p, s)); const r = Plan.solve(p, { start: '', priority: 'length', rows, mongolia: false }); assert(r.ok); assert.equal(r.changes.length, 0); });
T('kopia: nieznane pola przeżywają', () => { const p = plan(); p.nowePole = { a: 1 }; assert.deepEqual(Store.normalize(JSON.parse(JSON.stringify(p))).nowePole, { a: 1 }); });
const S1 = [{ route: 'l1', origin: 'HKG', destination: 'UBN', date: '2027-07-22' }];
T('koszt skanu', () => { const e = Apify.estimate(S1, 6); assert.equal(e.usual, 0.01); assert.equal(e.max, 0.06); assert.deepEqual(Apify.estimate([], 6), { usual: 0.01, max: 0.01 }); });
T('źródła: zapytania', () => {
  const P = Apify.PROVIDERS, two = [{ ...S1[0], origin: 'BKK,DMK' }]; assert.deepEqual(P.skyscanner.inputs(two, 6)[0].body.startUrls.map(x => x.url.slice(45, 60)), ['bkk/ubn/270722/', 'dmk/ubn/270722/']);
  assert.equal(P.google.inputs(two, 6)[0].body.departure_id, 'BKK,DMK'); assert.equal(P.kayak.inputs(two, 6)[0].body.routes.length, 2);
});
T('źródła: odczyt odpowiedzi', () => {
  const P = Apify.PROVIDERS, sky = P.skyscanner.parse([{ type: 'flight', origin: 'HKG', destination: 'UBN', departureDate: '2027-07-22', price: 1700.4, currency: 'PLN', stops: 1, durationMinutes: 500, departAt: '2027-07-22T08:00:00', arriveAt: '2027-07-22T16:00:00', airlines: ['Air China'], flightNumbers: ['CA1', 'CA2'], itineraryId: '1-2--3-4', legs: [{ segments: [{ origin: 'HKG', destination: 'PEK', departAt: '2027-07-22T08:00:00', flightNumber: 'CA1' }, { origin: 'PEK', destination: 'UBN', departAt: '2027-07-22T13:00:00', flightNumber: 'CA2' }], layovers: [{ airport: 'PEK', minutes: 95, changeOfAirport: false }] }] }, { type: 'error', kind: 'no-results', search: 'HKG-UBN 2027-07-23', error: 'x' }, { type: 'notice', notice: 'y' }]);
  assert.deepEqual([sky.offers[0].from, sky.offers[0].to, sky.offers[0].layover, sky.offers[0].via, sky.offers[0].stops], ['HKG', 'UBN', 95, 'PEK', 1]); assert.equal(sky.offers[0].segs, 'HKG 2027-07-22 PEK CA1|PEK 2027-07-22 UBN CA2'); assert(sky.offers[0].url.startsWith('https://www.skyscanner.pl/transport/loty/hkg/ubn/270722/config/1-2--3-4?')); assert.deepEqual(sky.problems, [{ kind: 'empty', origin: ['HKG'], destination: ['UBN'], date: '2027-07-23', text: 'x' }]);
  const seg = (a, b, t1, t2) => ({ departure_airport: { id: a, time: t1 }, arrival_airport: { id: b, time: t2 }, airline: 'MIAT', flight_number: 'OM 1' });
  const g = P.google.parse([{ search_parameters: { departure_id: 'HKG', arrival_id: 'UBN', outbound_date: '2027-07-22' }, best_flights: [{ price: 1713, total_duration: 285, flights: [seg('HKG', 'UBN', '2027-07-22 14:00', '2027-07-22 18:45')] }], other_flights: [{ price: 900, total_duration: 900, flights: [seg('HKG', 'PVG', '2027-07-22 08:00', '2027-07-22 10:00'), seg('SHA', 'UBN', '2027-07-22 15:00', '2027-07-22 18:00')] }], price_insights: { typical_price_range: [1500, 2000] } }]);
  assert.equal(g.offers[0].stops, 0); assert.equal(g.offers[0].segs, 'HKG 2027-07-22 UBN OM1'); assert.equal(g.offers[0].typicalLow, 1500); assert.equal(g.offers[1].layover, 300); assert(g.offers[1].changeAirport); assert.equal(Fares.pick(g.offers).best.price, 1713);
  const k = P.kayak.parse([{ price: 1800, currency: 'PLN', origin: 'HKG', destination: 'UBN', departAt: '2027-07-22T14:00', arriveAt: '2027-07-22T18:45', stops: 0, layovers: [], airlines: ['MIAT'], flightNumbers: ['OM298'], checkedBag: { status: 'FEE' } }, { type: 'error', origin: 'HKG', destination: 'UBN', error: 'Bot check' }]);
  assert.equal(k.offers[0].date, '2027-07-22'); assert.equal(k.offers[0].bags, 0); assert.equal(k.problems[0].kind, 'error');
});
T('synchronizacja: zmiany z dwóch urządzeń się łączą', () => {
  const b = plan(), l = JSON.parse(JSON.stringify(b)), r = JSON.parse(JSON.stringify(b));
  l.jar.entries.push({ id: 'l', label: '', date: '', amount: 50, source: 'other', job: '' }); r.jar.entries.push({ id: 'r', label: '', date: '', amount: 70, source: 'other', job: '' });
  r.stages[0].days[1].note = 'z telefonu'; l.stages[1].days[2].note = 'z komputera'; r.bookings = r.bookings.filter(x => x.id !== 'l2'); l.stages.reverse(); r.stages.push(Store.normalize({ start: '2030-01-01', stages: [stage('au', 'Australia', 151, -33, 2)] }).stages[0]);
  const m = Sync.mergePlans(b, l, r);
  assert.equal(m.money.saved, 520); assert.equal(m.stages.find(x => x.id === 'hk').days[1].note, 'z telefonu'); assert.equal(m.stages.find(x => x.id === 'sg').days[2].note, 'z komputera');
  assert.deepEqual(m.bookings.map(x => x.id), ['l1']); assert(m.stages.some(x => x.id === 'au')); assert(m.stages.findIndex(x => x.id === 'sg') < m.stages.findIndex(x => x.id === 'hk'));
});
T('synchronizacja: sporne pole i usunięcie kontra edycja', () => { const M = Sync.merge; assert.deepEqual(M({ a: 1 }, { a: 2 }, { a: 3 }), { a: 2 }); assert.deepEqual(M([{ id: 'x', v: 1 }], [], [{ id: 'x', v: 2 }]), [{ id: 'x', v: 2 }]); assert.deepEqual(M([{ id: 'x', v: 1 }], [], [{ id: 'x', v: 1 }]), []); });
T('duży skan w paczkach', () => { const l = Array.from({ length: 24 }, (_, i) => ({ route: 'r' + i, origin: 'BKK,DMK', destination: 'SIN', date: '2030-01-01' })), j = Apify.PROVIDERS.skyscanner.inputs(l, 6); assert(j.length > 1 && j.length <= 6); assert.equal(j.reduce((a, x) => a + x.body.startUrls.length, 0), 48); });
T('po przesunięciu etapu zmienia się data zapytania, a sąsiednia cena jest orientacyjna', () => {
  const p = plan(), old = Fares.routes(p)[0], asked = Fares.searches([old], 'plan');
  const f = Fares.cfgOf(p, old);
  f.limit = 900;
  f.quotes.push({ id: 'q', flight: old.date, date: D.today(), from: 'HKG', to: 'SIN', price: 600, level: 'low' });
  Plan.resize(p, p.stages[0], 4);
  const r = Fares.routes(p)[0], date = D.addDays(old.date, 1);
  assert.equal(r.date, date); assert.equal(Store.normalize(p).bookings[0].date, date);
  assert.equal(Fares.searches([r], 'plan')[0].date, date);
  assert(r.approx && !r.good); assert.notEqual(Fares.advice(r).state, 'buy'); assert(!Fares.advice(r).google);
  Fares.applyScan(p, [r], asked, { offers: [], problems: [] }, 'test');
  assert(!f.scan); // stary skan zakończony po zmianie planu
  f.offers = [{ ...f.quotes[0], id: 'o', flight: date, seen: D.today(), price: 800, stops: 0 }];
  const moved = Fares.routes(p)[0];
  assert.equal(moved.last.price, 800); assert(!moved.approx);
  p.bookings[0].day = ''; assert.equal(Fares.routes(p)[0].date, old.date);
  p.bookings[0].day = 'sg0'; p.bookings[0].status = 'Opłacone'; assert.equal(Fares.routes(p)[0].date, old.date);
});
T('po zmianie lotnisk ceny zostają tylko w historii', () => {
  const p = plan(), r = Fares.routes(p)[0], f = Fares.cfgOf(p, r);
  const q = { id: 'q', date: D.today(), flight: r.date, from: 'HKG', to: 'SIN', price: 100, stops: 0 };
  Object.assign(f, { from: 'WAW', to: 'MAD', only: true, quotes: [q], offers: [{ ...q, seen: q.date }] });
  const a = Fares.routes(p)[0];
  assert.equal(a.state, 'stale'); assert(!a.last); assert.equal(a.quotes.length, 1);
  assert.deepEqual(Fares.offers(a), []); assert.deepEqual(a.pair, ['WAW', 'MAD']);
});
T('powrót przesunięty niezależnie od wylotu wymaga osobnego odczytu', () => {
  const p = plan(), out = Fares.routes(p)[0], f = Fares.cfgOf(p, out);
  f.rt = 'return';
  p.bookings.push({ id: f.rt, title: 'Singapur – Hongkong', cat: 'Lot', date: D.addDays(out.date, 2), day: 'sg2' });
  const q = { id: 'q', flight: out.date, back: p.bookings[2].date, date: D.today(), price: 600, stops: 0 };
  f.quotes = [q]; f.offers = [{ ...q, seen: q.date }];
  assert.equal(Fares.routes(p)[0].state, 'price');
  Plan.resize(p, p.stages[1], 4); Plan.reschedule(p);
  const r = Fares.routes(p)[0];
  assert.equal(r.state, 'stale'); assert(!Fares.offers(r).length);
  assert.equal(Fares.searches([r], 'plan')[0].back, D.addDays(q.back, 1));
});
T('Tanna zachowuje wpisy ręczne i nie trafia do wyszukiwarek', () => {
  const p = plan(); p.bookings[0].title = 'Port Vila – Tanna';
  const f = Fares.cfgOf(p, Fares.routes(p)[0]); f.quotes.push({ id: 'q', price: 200, flight: p.bookings[0].date, date: D.today() });
  const rs = Fares.routes(p); assert.equal(rs[0].last.price, 200);
  for (const dates of ['plan', 'near', 'all']) assert.deepEqual(Fares.searches(rs, dates), []);
});
T('zmiana kolejności w Azji przelicza trzy trasy i obydwa lotniska Tanzanii', () => {
  const p = plan(); p.stages = ['tz', 'cn', 'hk', 'mn', 'th'].map(id => stage(id, id, 1, 1, 3));
  p.bookings = [['b3', 'tz2', 'Tanzania – Chiny'], ['b5', 'mn0', 'Hongkong – Ułan Bator'], ['b7', 'th0', 'Ułan Bator – Tajlandia']]
    .map(([id, day, title]) => ({ id, day, title, cat: 'Lot', status: 'W planie' }));
  Plan.reschedule(p);
  const swap = (p, mongolia) => Plan.solve(p, { mongolia, rows: p.stages.map(s => Plan.plannerRow(p, s)), priority: 'length' });
  const x = swap(p, true); assert.equal(x.swapped, 3);
  assert.deepEqual(Fares.routes(x.plan).map(r => r.pair), [['JRO','UBN'], ['UBN','SZX'], ['HKG','BKK']]);
  assert.deepEqual(Fares.routes(x.plan)[0].from, ['JRO', 'DAR']);
  assert.deepEqual(Fares.routes(swap(x.plan, false).plan).map(r => r.pair), Fares.routes(p).map(r => r.pair));
});

// Wszystkie odpowiedzi poniżej są lokalne. Testy nie wywołują usług zewnętrznych.
async function integration() {
  const fetchBefore = global.fetch;
  try {
    let writes = 0;
    const remote = plan(), cfg = { repo: 'test/offline', token: 'test' };
    global.fetch = async (_, opt) => {
      if (opt.method === 'PUT') writes++;
      return { ok: true, json: async () => ({ sha: 'a', content: Buffer.from(JSON.stringify(remote)).toString('base64') }) };
    };
    Sync.apply = p => { Store.plan = p; };
    await Sync.link(cfg, 'github', { plan: remote, sha: 'a' });
    Store.plan = null; await Sync.now();
    assert(!Sync.error); assert.deepEqual(Store.plan, remote); assert.equal(writes, 0);
    Sync.unlink(); n++; console.log('ok  utrata lokalnego planu przy tej samej wersji na GitHubie');

    Apify.saveSettings({ token: 'test' });
    for (const known of [true, false]) {
      for (const count of [1, 32, 99]) {
        let reserved = 0;
        global.fetch = async (url, opts) => {
          const cap = Number(new URL(url).searchParams.get('maxTotalChargeUsd'));
          reserved += cap;
          const data = { status: 'FAILED', id: 'run', defaultDatasetId: 'data', ...(known ? { usageTotalUsd: cap } : {}) };
          return { ok: true, json: async () => opts.method === 'POST' ? { data } : [] };
        };
        const searches = Array.from({ length: count }, (_, i) => ({ ...S1[0], route: String(i) }));
        const result = await Apify.scan(searches, 6);
        assert(reserved > 0 && reserved <= Apify.estimate(searches, 6).max + 1e-8);
        if (known) assert(Math.abs(result.cost - reserved) < 1e-8); else assert(result.uncertain);
      }
    }
    n++; console.log('ok  nieudane i nierozliczone skany nie przekraczają limitu');
  } finally { global.fetch = fetchBefore; }
}
// Wybrana godzina wylotu: tańszy lot o złej porze nie wypiera wybranego, także po nowym skanie.
{
  const { Fares, Plan } = window.Atlas, p = Store.demo(); p.start = '2027-07-01';
  const day = Plan.days(p)[3]; p.bookings = [{ id: 'g', day: day.id, date: day.date, cat: 'Lot', title: 'Sydney – Cairns', status: 'Do sprawdzenia', price: '', note: '' }];
  const o = (h, price, no) => ({ price, date: day.date, from: 'SYD', to: 'CNS', stops: 0, minutes: 190, layover: 0, via: '', airline: 'Jetstar', numbers: no, depart: `${day.date}T${h}:00`, arrive: `${day.date}T${h}:00`, segs: '', url: '', source: 'test' });
  const scan = (run, l) => Fares.applyScan(p, Fares.routes(p), null, { at: '2026-12-27T10:00:00Z', run, offers: l, problems: [] }, 'test'), now = () => Fares.routes(p)[0].last.depart.slice(11, 16);
  scan('1', [o('19:15', 300, 'JQ1'), o('06:10', 340, 'JQ2')]); assert.equal(now(), '19:15');
  p.fares[0].at = '06:00'; assert.equal(now(), '06:10');
  scan('2', [o('19:15', 200, 'JQ1'), o('18:00', 210, 'JQ3'), o('17:00', 220, 'JQ4'), o('16:00', 230, 'JQ5'), o('15:00', 240, 'JQ6'), o('06:20', 400, 'JQ2')]); assert.equal(now(), '06:20');
  p.fares[0].at = '03:00'; assert.equal(now(), '19:15'); // brak lotu o tej porze: najlepszy z pozostałych
  const long = { ...o('20:30', 100, 'TC1'), stops: 2, minutes: 1220, layover: 440 };
  assert.equal(Fares.pick([long], false, {}).best, null); assert.equal(Fares.pick([long], false, { at: '20:30' }).best, long); // świadomie wybrana dłuższa przesiadka
  n++; console.log('ok  wybrana godzina wylotu');
}
integration().then(() => console.log(n + ' testów zaliczonych')).catch(e => { console.error(e); process.exitCode = 1; });
