// Synchronizacja planu z PRYWATNYM repozytorium użytkownika na GitHubie (plik plan.json).
// Klucz GitHub i stan synchronizacji zostają w przeglądarce. Nigdy nie wpisuj klucza do kodu ani do planu.
// Zasada: najpierw czytaj wersję z GitHuba, potem łącz zmiany z obu stron, dopiero potem zapisuj. Nic nie nadpisuj w ciemno.
window.Atlas = window.Atlas || {};
(function (A) {
  const KEY = 'atlas-sync', BASE = 'atlas-sync-base', FILE = 'plan.json', API = 'https://api.github.com';
  const ls = () => A.Store.ls;
  const cfg = () => { try { return JSON.parse(ls().get(KEY)) || null; } catch (e) { return null; } };
  const setCfg = o => ls().set(KEY, JSON.stringify({ ...cfg(), ...o }));
  const base = () => { try { return JSON.parse(ls().get(BASE)); } catch (e) { return null; } };
  const setBase = p => ls().set(BASE, JSON.stringify(p));

  // --- porównanie i łączenie ---
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']' : isObj(v) ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v);
  const same = (a, b) => canon(a) === canon(b);
  const idList = v => Array.isArray(v) && v.every(x => isObj(x) && typeof x.id === 'string');
  // b = wspólna wersja, l = to urządzenie, r = GitHub. Sporne pole: wygrywa to urządzenie (starsza wersja zostaje w historii GitHuba).
  function merge(b, l, r) {
    if (same(l, r) || same(b, r)) return l; if (same(b, l)) return r;
    if (isObj(l) && isObj(r)) {
      const o = {}, B = isObj(b) ? b : {};
      new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k => {
        const v = !(k in l) ? (k in B && same(B[k], r[k]) ? undefined : r[k]) : !(k in r) ? (k in B && same(B[k], l[k]) ? undefined : l[k]) : merge(B[k], l[k], r[k]);
        if (v !== undefined) o[k] = v;
      });
      return o;
    }
    if (idList(l) && idList(r)) {
      const B = idList(b) ? b : [], M = x => new Map(x.map(i => [i.id, i])), mb = M(B), ml = M(l), mr = M(r), ids = x => x.map(i => i.id);
      const localOrder = same(ids(l).filter(i => mb.has(i)), ids(B).filter(i => ml.has(i))), lead = localOrder ? r : l, other = localOrder ? l : r, order = ids(lead);
      ids(other).forEach((id, i, all) => { if (order.includes(id)) return; const prev = all.slice(0, i).reverse().find(x => order.includes(x)); order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, id); });
      return order.map(id => {
        const inL = ml.get(id), inR = mr.get(id), was = mb.get(id);
        if (inL && inR) return merge(was, inL, inR); const x = inL || inR; return was && same(was, x) ? null : x; // usunięte po jednej stronie i nietknięte po drugiej
      }).filter(Boolean);
    }
    return l;
  }
  function mergePlans(b, l, r) { const p = A.Store.normalize(merge(b, l, r)); A.Plan.relink(p); A.Plan.reschedule(p); return p; }

  // --- GitHub ---
  const enc = s => { const u = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < u.length; i += 8192) o += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(o); };
  const dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  class SyncError extends Error { constructor(m, kind) { super(m); this.kind = kind; } }
  async function gh(c, path, opt) {
    let r; const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
    try { r = await fetch(`${API}/repos/${c.repo}${path}`, { cache: 'no-store', ...opt, signal: ac.signal, headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }); }
    catch (e) { throw new SyncError('Brak połączenia z GitHubem.', 'offline'); } finally { clearTimeout(t); }
    if (r.ok) return r.json(); if (r.status === 404 && opt && opt.missing) return null; if (r.status === 409 || r.status === 422) throw new SyncError('Plan zmienił się w międzyczasie.', 'race');
    if (r.status === 401) throw new SyncError('Klucz GitHub wygasł albo jest błędny.', 'auth'); if (r.status === 404) throw new SyncError('Klucz nie ma dostępu do tego repozytorium albo nazwa jest inna.', 'auth');
    if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw new SyncError('GitHub prosi o przerwę.', 'offline');
    if (r.status === 403) throw new SyncError('Klucz nie ma prawa zapisu. Ustaw „Contents: Read and write”.', 'auth'); throw new SyncError('GitHub odpowiada błędem ' + r.status + '.', 'offline');
  }
  async function read(c) {
    const f = await gh(c, '/contents/' + FILE, { missing: true }); if (!f) return null;
    const text = f.content ? dec(f.content) : f.size ? dec((await gh(c, '/git/blobs/' + f.sha)).content) : '';
    let plan; try { plan = A.Store.normalize(JSON.parse(text)); } catch (e) { throw new SyncError('Plik plan.json na GitHubie jest uszkodzony. Twój plan na tym urządzeniu jest bezpieczny.', 'broken'); }
    return { sha: f.sha, plan };
  }
  async function write(c, plan, sha) { const r = await gh(c, '/contents/' + FILE, { method: 'PUT', body: JSON.stringify({ message: 'Plan: zmiana w Atlasie', content: enc(JSON.stringify(plan, null, 2) + '\n'), ...(sha ? { sha } : {}) }) }); return r.content.sha; }

  // Sprawdza klucz i repozytorium. Zwraca {remote} i niczego jeszcze nie zapisuje.
  async function check(c) {
    const r = await gh(c, ''); if (!r.private) throw new SyncError('To repozytorium jest publiczne. Plan trzymamy w prywatnym: w ustawieniach repozytorium zmień widoczność albo załóż nowe.', 'public');
    return { remote: await read(c) };
  }
  function link(c, from, remote) { // from: 'github' | 'local'
    ls().set(KEY, JSON.stringify({ repo: c.repo, token: c.token, at: '' }));
    if (from === 'github') { S.apply(remote.plan); setBase(remote.plan); setCfg({ sha: remote.sha }); } else ls().del(BASE), setCfg({ sha: remote ? remote.sha : '', force: true });
    return S.now();
  }
  function unlink() { ls().del(KEY); ls().del(BASE); S.error = null; }

  let running = null, again = false, timer = null;
  const S = {
    cfg, check, link, unlink, merge, mergePlans, same, error: null, busy: false,
    apply: () => { }, merged: () => { }, status: () => { }, canApply: () => true, // podpina app.js
    dirty: () => !!cfg() && !!A.Store.plan && !same(A.Store.plan, base()),
    changed() { if (!cfg()) return; clearTimeout(timer); timer = setTimeout(() => S.now(), 2500); },
    now() { if (!cfg()) return Promise.resolve(); if (running) { again = true; return running; } clearTimeout(timer); running = run().finally(() => { running = null; if (again) { again = false; S.changed(); } }); return running; }
  };
  async function run() {
    S.busy = true; S.status();
    try {
      for (let i = 0; ; i++) {
        try { await once(); break; } catch (e) { if (e.kind !== 'race' || i > 3) throw e; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
      }
      S.error = null; if (cfg()) setCfg({ at: new Date().toISOString() });
    } catch (e) { S.error = e.kind ? e : new SyncError('Synchronizacja się nie udała: ' + e.message, 'offline'); }
    S.busy = false; S.status();
  }
  async function once() {
    const c = cfg(); if (!c) return;
    const linked = () => { const cur = cfg(); return cur && cur.repo === c.repo && cur.token === c.token; };
    const rem = await read(c), b = base(); if (!linked()) return;
    // Po utracie lub uszkodzeniu pamięci lokalnej nie wolno wysłać pustego planu.
    if (!A.Store.plan) {
      if (!rem) throw new SyncError('Brak planu na urządzeniu i na GitHubie. Wczytaj kopię.', 'broken');
      S.apply(rem.plan); setBase(rem.plan); setCfg({ sha: rem.sha, force: false });
      return;
    }
    if (rem && !c.force && !b) {
      if (!same(A.Store.plan, rem.plan)) throw new SyncError('Brak wspólnej kopii. Połącz ponownie i wybierz właściwy plan.', 'broken');
      setBase(rem.plan); setCfg({ sha: rem.sha }); return;
    }
    if (rem && !c.force && rem.sha !== c.sha) {
      const mine = A.Store.plan, clean = same(mine, b), next = clean ? rem.plan : mergePlans(b, mine, rem.plan);
      if (!same(next, mine)) { if (!S.canApply()) return void setTimeout(() => S.changed(), 1500); S.apply(next); if (!clean) S.merged(); }
      setBase(rem.plan); setCfg({ sha: rem.sha });
    }
    const snap = A.Store.normalize(A.Store.plan); if (rem && !c.force && same(snap, base())) return;
    const sha = await write(c, snap, rem ? rem.sha : ''); if (!linked()) return; setBase(snap); setCfg({ sha, force: false });
  }
  A.Sync = S;
})(window.Atlas);
