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
T('budżet: wpłata ze źródła nie podwaja prognozy', () => { const b = Plan.budget(plan()); assert.equal(b.saved, 400); assert.equal(b.forecast, 700); assert.equal(b.paid, 100); assert.equal(b.free, 300); });
T('zlecenia', () => { const j = Plan.jobStats(plan()); assert.equal(j.usd, 15); assert.equal(j.perDay, 5); });
T('trasy i link Google', () => { const r = Fares.routes(plan())[0]; assert.deepEqual([r.from, r.to, r.min, r.max], [['HKG'], ['SIN'], '2030-03-03', '2030-03-07']); assert(Fares.googleUrl('BNE', 'VLI', '2027-08-16').endsWith('CBwQAhoeEgoyMDI3LTA4LTE2agcIARIDQk5FcgcIARIDVkxJQAFIAXABggELCP___________wGYAQI')); });
T('wybór lotu: przesiadka musi się opłacać', () => { const o = (price, stops, layover, minutes) => ({ price, stops, layover, minutes: minutes || 600 }); assert.equal(Fares.pick([o(1000, 0, 0), o(800, 1, 120)]).best.price, 1000); assert.equal(Fares.pick([o(1000, 0, 0), o(600, 1, 120)]).best.price, 600); assert.equal(Fares.pick([o(600, 1, 700)]).best, null); assert.equal(Fares.pick([o(500, 1, 60, 1900)]).best, null); });
T('pusty skan nie kasuje cen', () => { const p = plan(), of = [{ price: 900, date: '2030-03-05', from: 'HKG', to: 'SIN', stops: 0, minutes: 240, layover: 0, airline: 'X', numbers: '' }]; Fares.applyScan(p, Fares.routes(p), null, { offers: of, problems: [], run: '1', at: '2029-12-01T00:00:00Z' }, 't'); Fares.applyScan(p, Fares.routes(p), [{ route: 'l1' }], { offers: [], problems: [], run: '2' }, 't'); const r = Fares.routes(p)[0]; assert.equal(r.state, 'price'); assert.equal(r.last.price, 900); assert.equal(r.scan.state, 'empty'); });
T('planer trzyma się granic', () => { const p = plan(), rows = p.stages.map(s => Plan.plannerRow(p, s)); const r = Plan.solve(p, { start: '', priority: 'length', rows, mongolia: false }); assert(r.ok); assert.equal(r.changes.length, 0); });
T('kopia: nieznane pola przeżywają', () => { const p = plan(); p.nowePole = { a: 1 }; assert.deepEqual(Store.normalize(JSON.parse(JSON.stringify(p))).nowePole, { a: 1 }); });
const S1 = [{ route: 'l1', origin: 'HKG', destination: 'UBN', date: '2027-07-22' }];
T('koszt skanu', () => { const e = Apify.estimate(S1, 6); assert.equal(e.usual, 0.01); assert.equal(e.max, 0.06); assert.deepEqual(Apify.estimate([], 6), { usual: 0.01, max: 0.01 }); });
T('źródła: zapytania', () => {
  const P = Apify.PROVIDERS, two = [{ ...S1[0], origin: 'BKK,DMK' }]; assert.deepEqual(P.skyscanner.inputs(two, 6)[0].body.startUrls.map(x => x.url.slice(45, 60)), ['bkk/ubn/270722/', 'dmk/ubn/270722/']);
  assert.equal(P.google.inputs(two, 6)[0].body.departure_id, 'BKK,DMK'); assert.equal(P.kayak.inputs(two, 6)[0].body.routes.length, 2);
});
T('źródła: odczyt odpowiedzi', () => {
  const P = Apify.PROVIDERS, sky = P.skyscanner.parse([{ type: 'flight', origin: 'HKG', destination: 'UBN', departureDate: '2027-07-22', price: 1700.4, currency: 'PLN', stops: 1, durationMinutes: 500, departAt: '2027-07-22T08:00:00', arriveAt: '2027-07-22T16:00:00', airlines: ['Air China'], flightNumbers: ['CA1', 'CA2'], legs: [{ layovers: [{ airport: 'PEK', minutes: 95, changeOfAirport: false }] }] }, { type: 'error', kind: 'no-results', search: 'HKG-UBN 2027-07-23', error: 'x' }, { type: 'notice', notice: 'y' }]);
  assert.deepEqual([sky.offers[0].from, sky.offers[0].to, sky.offers[0].layover, sky.offers[0].via, sky.offers[0].stops], ['HKG', 'UBN', 95, 'PEK', 1]); assert.deepEqual(sky.problems, [{ kind: 'empty', origin: ['HKG'], destination: ['UBN'], date: '2027-07-23', text: 'x' }]);
  const seg = (a, b, t1, t2) => ({ departure_airport: { id: a, time: t1 }, arrival_airport: { id: b, time: t2 }, airline: 'MIAT', flight_number: 'OM 1' });
  const g = P.google.parse([{ search_parameters: { departure_id: 'HKG', arrival_id: 'UBN', outbound_date: '2027-07-22' }, best_flights: [{ price: 1713, total_duration: 285, flights: [seg('HKG', 'UBN', '2027-07-22 14:00', '2027-07-22 18:45')] }], other_flights: [{ price: 900, total_duration: 900, flights: [seg('HKG', 'PVG', '2027-07-22 08:00', '2027-07-22 10:00'), seg('SHA', 'UBN', '2027-07-22 15:00', '2027-07-22 18:00')] }], price_insights: { typical_price_range: [1500, 2000] } }]);
  assert.equal(g.offers[0].stops, 0); assert.equal(g.offers[0].typicalLow, 1500); assert.equal(g.offers[1].layover, 300); assert(g.offers[1].changeAirport); assert.equal(Fares.pick(g.offers).best.price, 1713);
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
console.log(n + ' testów zaliczonych');
