// JEDYNE miejsce, które łączy się z Apify. Wymiana dostawcy cen = nowy wpis w PROVIDERS.
// Token wpisuje użytkownik w ustawieniach; zostaje w jego przeglądarce. Nie wpisuj go do kodu.
// ZASADA: płatny skan rusza tylko po kliknięciu użytkownika w oknie z kosztem. Nigdy automatycznie.
window.Atlas = window.Atlas || {};
(function (A) {
  const API = 'https://api.apify.com/v2', KEY = 'atlas-apify';
  const list = v => Array.isArray(v) ? v : String(v || '').split(/[,/]\s*/).filter(Boolean);
  const codes = v => list(v).map(x => x.trim()).filter(x => /^[A-Z]{3}$/.test(x));
  const mins = (a, b) => { const t = (Date.parse(b) - Date.parse(a)) / 60000; return Number.isFinite(t) ? t : 0; };
  const legLayovers = legs => legs.slice(1).map((l, i) => ({ min: Math.max(0, mins(legs[i].arrival || legs[i].arriveAt, l.departure || l.departAt)), change: legs[i].to !== l.from }));

  const PROVIDERS = {
    lergassy: {
      name: 'Lergassy', actor: 'lergassy~google-flights-scraper', unit: 0.001, tested: false,
      about: 'Czyta pełną listę lotów z Google, z zapasowym odczytem strony.',
      input: (s, n) => ({ routes: s.map(x => ({ origin: x.origin, destination: x.destination, departureDate: x.date })), maxResults: n, sortBy: 'best', currency: 'PLN', market: 'PL', language: 'en', adults: 1, cabinClass: 'economy', maxStops: '2', dataSource: 'auto', includePriceInsights: true, includeSearchSummary: false, includeRunSummary: true, kayakWhenGoogleEmpty: false, fillMissingPricesFromKayak: false, resolveBookingOptions: false }),
      parse(rows) {
        const out = { offers: [], problems: [] };
        rows.forEach(r => {
          if (r.type === 'error' || (r.type === 'notice' && ['no-results', 'source-refusing', 'time-limit', 'invalid-route', 'invalid-airport-code', 'invalid-date', 'beyond-booking-window'].includes(r.kind))) {
            out.problems.push({ kind: r.type === 'error' || r.kind !== 'no-results' ? 'error' : 'empty', origin: codes(r.origin), destination: codes(r.destination), date: r.departureDate || '', text: r.error || r.notice || '' }); return;
          }
          if (r.type !== 'flight' || !r.price || (r.currency && r.currency !== 'PLN')) return;
          const legs = r.legs || [], lay = legLayovers(legs), listed = (r.layovers || []).map(l => l.minutes ?? l.durationMinutes ?? 0), first = legs[0] || {}, last = legs[legs.length - 1] || {};
          out.offers.push({ price: r.price, date: r.departureDate, from: r.departAirport || first.from || r.origin, to: r.arriveAirport || last.to || r.destination, stops: r.stops ?? Math.max(0, legs.length - 1), minutes: r.totalDurationMinutes || 0, layover: Math.max(0, ...listed, ...(listed.length ? [] : lay.map(l => l.min))), via: (r.layovers || []).map(l => l.airport).filter(Boolean).join(', '), changeAirport: lay.some(l => l.change), selfTransfer: !!r.selfTransfer, airline: r.airline || '', numbers: list(r.flightNumbers).join(', '), depart: r.departAt || '', arrive: r.arriveAt || '', bags: r.checkedBagsIncluded ?? null, typicalLow: r.typicalPriceLow || 0, url: r.googleFlightsUrl || '' });
        });
        return out;
      }
    },
    laptime: {
      name: 'Laptime (poprzedni)', actor: 'laptime~google-flights-scraper', unit: 0.0005, tested: true,
      about: 'Używał go stary Atlas. Gubi część tras, które Google pokazuje z opóźnieniem.',
      input: (s, n) => ({ routes: s.map(x => ({ origin: x.origin, destination: x.destination, departureDate: x.date })), maxResults: n, sortBy: 'best', currency: 'PLN', country: 'PL', language: 'en', adults: 1, cabinClass: 'economy', maxStops: '2', telemetry: false }),
      parse(rows) {
        const out = { offers: [], problems: [] };
        rows.forEach(r => {
          if (r.recordType === 'search-summary') { if (!r.flightsFound) out.problems.push({ kind: r.error && !/^No flights/.test(r.error) ? 'error' : 'empty', origin: codes(r.origin), destination: codes(r.destination), date: r.departureDate || '', text: r.error || '' }); return; }
          if (r.recordType !== 'flight' || !r.price || r.currency !== 'PLN') return;
          const lay = r.layovers || [];
          out.offers.push({ price: r.price, date: r.departureDate, from: r.origin, to: r.destination, stops: r.stops || 0, minutes: r.durationMinutes || 0, layover: Math.max(0, ...lay.map(l => l.durationMinutes || 0)), via: list(r.layoverAirports).join(', '), changeAirport: lay.some(l => l.changeOfAirport), selfTransfer: !!r.selfTransfer, airline: r.airlines || '', numbers: r.flightNumbers || '', depart: r.departureTime || '', arrive: r.arrivalTime || '', bags: null, typicalLow: r.typicalPriceLow || 0, url: r.googleFlightsUrl || '' });
        });
        return out;
      }
    }
  };
  const settings = () => { let s = {}; try { s = JSON.parse(A.Store.ls.get(KEY)) || {}; } catch (e) { } return { token: '', provider: 'lergassy', results: 6, ...s }; };
  const saveSettings = s => A.Store.ls.set(KEY, JSON.stringify(s));
  const clearToken = () => saveSettings({ ...settings(), token: '' });
  const provider = id => PROVIDERS[id || settings().provider] || PROVIDERS.lergassy;

  async function call(path, opt) {
    const t = settings().token; if (!t) throw new Error('Najpierw połącz Apify w ustawieniach.');
    let r; try { r = await fetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + t, ...(opt && opt.body ? { 'Content-Type': 'application/json' } : {}) } }); }
    catch (e) { throw new Error('Brak połączenia z Apify. Sprawdź internet lub blokadę reklam.'); }
    if (r.ok) return r.json();
    let msg = ''; try { msg = (await r.json()).error.message; } catch (e) { }
    if (r.status === 401) throw new Error('Apify nie przyjęło tokenu. Wklej go jeszcze raz w ustawieniach.');
    if (r.status === 402 || /limit|usage/i.test(msg)) throw new Error('Limit konta Apify jest wyczerpany. ' + msg);
    if (r.status === 429) throw new Error('Apify prosi o przerwę. Spróbuj za minutę.');
    throw new Error('Apify: ' + (msg || 'błąd ' + r.status));
  }
  // Bezpłatne: stan konta.
  async function usage() { const d = (await call('/users/me/limits')).data; return { used: d.current.monthlyUsageUsd, max: d.limits.maxMonthlyUsageUsd }; }
  const estimate = (count, results, id) => count * results * provider(id).unit;
  const cap = usd => Math.max(0.01, Math.ceil(usd * 110) / 100);
  async function items(id) { const out = []; for (let o = 0; ; o += 500) { const page = await call(`/datasets/${id}/items?clean=true&format=json&limit=500&offset=${o}`); out.push(...page); if (page.length < 500) return out; } }
  const sleep = t => new Promise(r => setTimeout(r, t));

  // PŁATNE. Wywołuje to tylko okno „Sprawdź ceny” po potwierdzeniu kosztu.
  async function scan(searches, results, onTick) {
    const id = settings().provider, pr = provider(id), max = cap(estimate(searches.length, results, id));
    const d = (await call(`/acts/${pr.actor}/runs?maxTotalChargeUsd=${max}&timeout=600`, { method: 'POST', body: JSON.stringify(pr.input(searches, results)) })).data;
    let run = d; const t0 = Date.now();
    while (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run.status)) {
      if (Date.now() - t0 > 11 * 60000) throw new Error('Skan trwa za długo. Wynik możesz później wczytać bez kosztów.');
      if (onTick) onTick(Math.round((Date.now() - t0) / 1000)); await sleep(3000);
      run = (await call('/actor-runs/' + run.id)).data;
    }
    const parsed = pr.parse(await items(run.defaultDatasetId));
    if (run.status !== 'SUCCEEDED' && !parsed.offers.length) throw new Error('Skan nie dokończył pracy (' + run.status + '). Wcześniejsze ceny zostały bez zmian.');
    return { ...parsed, run: run.id, cost: run.usageTotalUsd || 0, at: run.finishedAt || '' };
  }
  // Bezpłatne: wczytuje wynik ostatniego skanu, który już się odbył (także ze starego Atlasu).
  async function lastScan() {
    let runs = [];
    for (const id in PROVIDERS) { try { const d = await call(`/acts/${PROVIDERS[id].actor}/runs?desc=true&limit=6&status=SUCCEEDED`); runs.push(...d.data.items.map(r => ({ ...r, pid: id }))); } catch (e) { if (/tokenu|połączenia/.test(e.message)) throw e; } }
    runs.sort((a, b) => a.startedAt < b.startedAt ? 1 : -1); if (!runs.length) return null;
    const t = Date.parse(runs[0].startedAt); runs = runs.filter(r => t - Date.parse(r.startedAt) < 60000 && r.pid === runs[0].pid);
    const out = { offers: [], problems: [], run: runs[0].id, at: runs[0].finishedAt || runs[0].startedAt, cost: 0, provider: runs[0].pid };
    for (const r of runs) { const x = PROVIDERS[r.pid].parse(await items(r.defaultDatasetId)); out.offers.push(...x.offers); out.problems.push(...x.problems); }
    return out;
  }
  A.Apify = { PROVIDERS, settings, saveSettings, clearToken, provider, usage, estimate, cap, scan, lastScan };
})(window.Atlas);
