// Daty, liczby i drobne pomoce. Bez dostępu do strony ani do danych.
window.Atlas = window.Atlas || {};
(function (A) {
  const DAY = 86400000;
  const MON = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const MON_S = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const MON_N = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
  const ms = iso => Date.parse(iso + 'T00:00:00Z');
  const isIso = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(ms(s)) && new Date(ms(s)).toISOString().slice(0, 10) === s;
  const addDays = (iso, n) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
  const diff = (a, b) => Math.round((ms(b) - ms(a)) / DAY); // b - a w dniach
  const parts = iso => iso.split('-').map(Number);
  const today = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10); };
  const long = iso => { const [y, m, d] = parts(iso); return `${d} ${MON[m - 1]} ${y}`; };
  const short = iso => { const [, m, d] = parts(iso); return `${d} ${MON_S[m - 1]}`; };
  const DOW = ['nd.', 'pn.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'], dow = iso => DOW[new Date(ms(iso)).getUTCDay()] + ' ' + short(iso); // "czw. 22 lip"
  // "6–12 lip" albo "30 lip – 6 sie"
  function range(a, b, names) {
    const n = names || MON_S, [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b);
    if (a === b) return `${d1} ${n[m1 - 1]}`;
    if (m1 === m2 && y1 === y2) return `${d1}–${d2} ${n[m1 - 1]}`;
    return `${d1} ${n[m1 - 1]} – ${d2} ${n[m2 - 1]}`;
  }
  const rangeLong = (a, b) => range(a, b, MON);
  const spanLong = (a, b) => { const [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b); return `${d1} ${MON[m1 - 1]}${y1 !== y2 ? ' ' + y1 : ''} – ${d2} ${MON[m2 - 1]} ${y2}`; };
  function group(n, dec) {
    const neg = n < 0, [i, f] = Math.abs(n).toFixed(dec).split('.');
    return (neg ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (f ? ',' + f : '');
  }
  const num = n => group(n, Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2);
  const zl = n => num(Math.round((+n || 0) * 100) / 100) + '\u00a0zł';
  const usd = n => group(+n || 0, 2) + '\u00a0USD';
  const pct = n => String(Math.round(n * 10) / 10).replace('.', ',') + '%';
  function plural(n, one, few, many) { const a = Math.abs(n), t = a % 10, h = a % 100; return a === 1 ? one : t >= 2 && t <= 4 && (h < 12 || h > 14) ? few : many; }
  const days = n => `${n} ${n === 1 ? 'dzień' : 'dni'}`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = o => JSON.parse(JSON.stringify(o));
  const icon = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${A.ICONS[n] || ''}</svg>`;
  Object.assign(A, { D: { addDays, diff, isIso, today, long, short, dow, range, rangeLong, spanLong, MON, MON_S, MON_N, parts, ms }, F: { num, zl, usd, pct, group, plural, days }, esc, uid, clone, icon });
})(window.Atlas);
