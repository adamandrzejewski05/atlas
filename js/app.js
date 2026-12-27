// Okna, formularze i akcje. Każdy przycisk ma data-a="akcja:argument" → funkcja w ACT.
(function (A) {
  const { D, F, esc, icon, V, Store, Plan, Fares, Apify, Sync } = A, P = () => Store.plan;
  const ui = { tab: 'przeglad', view: 'etapy', sub: 'lista', sel: 0, bigMap: false, q: '', cat: '', st: '', jq: '', jm: '', js: '', scan: null, rules: false };
  const app = document.getElementById('app'), dlg = document.getElementById('dlg');
  let map = null, onSubmit = null;

  // --- rysowanie ---
  function render(top) {
    if (!P()) { document.title = 'Atlas'; app.innerHTML = V.welcome(); return; }
    ui.sel = Math.max(0, Math.min(ui.sel, P().stages.length - 1));
    document.title = 'Atlas · Dookoła świata ' + P().start.slice(0, 4);
    const keep = map && { z: map.zoom, x: map.px, y: map.py }; if (map) { map.destroy(); map = null; }
    const y = scrollY; app.innerHTML = V.shell(ui);
    const box = app.querySelector('.map-box');
    if (box) { map = new A.RouteMap(box, i => { ui.sel = i; render(); }); if (keep) { map.zoom = keep.z; map.px = keep.x; map.py = keep.y; } map.big = ui.bigMap; map.set(P(), ui.sel); }
    document.body.style.overflow = ui.bigMap ? 'hidden' : '';
    if (top) scrollTo(0, 0); else scrollTo(0, y);
  }
  let tt; function toast(t, undo) {
    document.querySelectorAll('.toast').forEach(x => x.remove()); const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.innerHTML = `<span>${esc(t)}</span>`;
    if (undo) { const b = document.createElement('button'); b.textContent = 'Cofnij'; b.onclick = () => { undo(); el.remove(); }; el.append(b); }
    document.body.append(el); clearTimeout(tt); tt = setTimeout(() => el.remove(), undo ? 7000 : 3200);
  }
  // Jedyna droga zapisu zmian: fn zmienia plan, potem zapis, odświeżenie i „Cofnij”.
  function commit(fn, msg, stay) {
    const before = A.clone(P()); fn(P()); Store.save(); if (!stay) close(); render();
    toast(Store.persistent ? msg || 'Zapisano zmiany' : 'Zmiana działa, ale przeglądarka jej nie zapamięta', () => { Store.plan = before; Store.save(); render(); });
  }

  // --- okna ---
  function open(title, body, o) {
    o = o || {}; dlg.className = o.wide ? 'w' : ''; onSubmit = o.submit || null;
    dlg.innerHTML = `<div class="dh"><h2>${title}</h2><button type="button" data-a="close" aria-label="Zamknij">${icon('x')}</button></div><form class="db" novalidate>${body}${o.submit ? `<p class="err" id="err" role="alert" style="margin-top:14px" hidden></p><div class="fa">${o.del ? `<button type="button" class="btn del" data-a="${o.del}">${icon('trash-2')}Usuń</button>` : ''}<button type="button" class="btn" data-a="close">Anuluj</button><button class="btn pri">${o.ok || 'Zapisz'}</button></div>` : ''}</form>`;
    if (!dlg.open) dlg.showModal(); dlg.querySelector('.db').scrollTop = 0;
    if (o.ready) o.ready(dlg.querySelector('form'));
  }
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('mousedown', e => { if (e.target === dlg) close(); });
  const fail = t => { const e = dlg.querySelector('#err'); if (e) { e.textContent = t; e.hidden = false; e.scrollIntoView({ block: 'nearest' }); } };
  dlg.addEventListener('submit', e => { e.preventDefault(); if (!onSubmit) return; const f = e.target, v = {}; for (const el of f.elements) if (el.name) { if (el.type === 'radio') { if (el.checked) v[el.name] = el.value; } else v[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); } for (const el of f.elements) if (el.type === 'date' && el.validity.badInput) return fail('Popraw datę.'); const err = onSubmit(v, f); if (typeof err === 'string') fail(err); });
  const fld = (label, name, value, o) => { o = o || {}; const t = o.type || 'text', at = `name="${name}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.attr || ''}`; return `<label class="${o.half ? 'h' : ''}">${label}${o.options ? `<select ${at}>${o.options.map(x => { const [k, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}" ${String(k) === String(value) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>` : t === 'area' ? `<textarea ${at}>${esc(value)}</textarea>` : t === 'num' ? `<input ${at} inputmode="decimal" autocomplete="off" value="${esc(value === '' || value == null ? '' : String(value).replace('.', ','))}">` : `<input type="${t}" ${at} autocomplete="off" value="${esc(value == null ? '' : value)}">`}</label>`; };
  const N = v => { const s = String(v).replace(/[\s\u00a0]/g, '').replace(',', '.'); return s === '' ? NaN : /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN; };
  const hint = t => `<p class="hint">${t}</p>`, fg = x => `<div class="fg">${x.join('')}</div>`;
  const confirmDel = (title, text, fn) => open(title, `<p>${text}</p>`, { ok: 'Usuń', submit: () => { fn(); } });

  // --- etapy i dni ---
  function stageDlg(i) {
    const p = P(), s = p.stages[i]; if (!s) return; ui.sel = i; render(); const d = Plan.stageDates(p, i), ids = new Set(s.days.map(x => x.id)), ds = Plan.days(p).filter(x => ids.has(x.id));
    const bk = p.bookings.filter(b => ids.has(b.day) || (b.date >= d.from && b.date <= d.to && !b.day)).sort((a, b) => a.date < b.date ? -1 : 1);
    open(esc(s.name), `<div class="stack"><div class="ban" ${V.bg(s)}></div><div class="ch" style="margin:0"><b style="font-size:16.5px">${D.range(d.from, d.to)} · ${F.days(d.n)}</b>${V.btn('editstage:' + i, 'pencil', 'Edytuj', 'soft').replace('<button', '<button type="button"')}</div>${s.desc ? `<p class="hint">${esc(s.desc)}</p>` : ''}${V.btn('planner', 'calendar-days', 'Zmień liczbę dni', 'soft full').replace('<button', '<button type="button"')}</div><h3 style="margin:20px 0 10px">Plan dzień po dniu</h3>${ds.map(V.dayRow).join('')}<div class="ch" style="margin:18px 0 6px"><h3>Rezerwacje</h3><button type="button" class="link" data-a="addbooking:${esc(s.days[0].id)}">${icon('plus')}Dodaj</button></div>${bk.map(V.bookingRow).join('') || hint('Brak rezerwacji na ten etap.')}`);
    dlg.querySelectorAll('form button:not([type])').forEach(b => b.type = 'button');
  }
  function stageForm(i) {
    const p = P(), s = i === undefined ? null : p.stages[i], others = p.stages.filter(x => x !== s), after = s ? (i ? p.stages[i - 1].id : '') : (others.length ? others[others.length - 1].id : '');
    const imgNames = { tz: 'Tanzania', cn: 'Chiny', hk: 'Hongkong', mn: 'Mongolia', th: 'Tajlandia', sg: 'Singapur', au: 'Australia', vu: 'Vanuatu', nz: 'Nowa Zelandia', rapa: 'Chile · Rapa Nui', atacama: 'Chile · Atakama', bo: 'Boliwia', cl: 'Chile', ar: 'Argentyna', br: 'Brazylia' };
    open(s ? 'Edytuj etap' : 'Dodaj etap', fg([fld('Nazwa etapu', 'name', s ? s.name : ''), fld('Miejsca i atrakcje', 'desc', s ? s.desc : ''), fld('Liczba dni', 'n', s ? s.days.length : 1, { type: 'num', half: 1 }), fld('Pozycja na trasie', 'after', after, { half: 1, options: [['', 'Na początku'], ...others.map(x => [x.id, 'Po · ' + x.name])] }), fld('Zdjęcie i kraj', 'img', s && imgNames[s.img] ? s.img : '', { options: [['', 'Inne miejsce'], ...Object.entries(imgNames)] }), hint('Współrzędne są opcjonalne. Podaj obie, żeby zaznaczyć etap na mapie.'), fld('Szerokość geogr.', 'y', s && s.y !== undefined ? s.y : '', { type: 'num', half: 1 }), fld('Długość geogr.', 'x', s && s.x !== undefined ? s.x : '', { type: 'num', half: 1 }), hint('Zmiana długości lub kolejności przesunie daty kolejnych etapów. Potwierdzone rezerwacje zachowają daty.')]), {
      del: s ? 'delstage:' + i : '', submit: v => {
        const n = N(v.n), x = N(v.x), y = N(v.y); if (!v.name) return 'Wpisz nazwę etapu.'; if (!Number.isInteger(n) || n < 1 || n > 120) return 'Podaj liczbę dni od 1 do 120.';
        if ((v.x === '') !== (v.y === '')) return 'Podaj obie współrzędne albo żadnej.'; if (v.x !== '' && !(Math.abs(y) <= 85 && Math.abs(x) <= 180)) return 'Współrzędne są poza mapą. Szerokość do 85, długość do 180.';
        commit(p => {
          let o = s ? p.stages.find(z => z.id === s.id) : { id: A.uid(), days: [{ id: A.uid(), place: v.name, note: '' }] }; const m = Plan.dayStageMap(p), old = o.name;
          if (s) p.stages.splice(p.stages.indexOf(o), 1);
          if (old && old !== v.name) o.days.forEach(d => { if (d.place === old && !d.note) d.place = v.name; });
          Object.assign(o, { name: v.name, desc: v.desc }); if (v.img !== (o.img || '') || !s) { o.img = v.img; o.code = v.img === 'rapa' || v.img === 'atacama' ? 'cl' : v.img; }
          if (v.x === '') { delete o.x; delete o.y; } else { o.x = x; o.y = y; }
          Plan.resize(p, o, n); const at = v.after ? p.stages.findIndex(z => z.id === v.after) + 1 : 0; p.stages.splice(at, 0, o); ui.sel = at; Plan.relink(p, m); Plan.reschedule(p);
        });
      }
    });
  }
  function dayDlg(id) {
    const p = P(), d = Plan.days(p).find(x => x.id === id); if (!d) return;
    open(D.long(d.date), fg([fld('Miejsce lub trasa', 'place', d.place), fld('Notatki', 'note', d.note, { type: 'area' }), `<button type="button" class="btn soft full" data-a="addbooking:${esc(id)}">${icon('plus')}Dodaj rezerwację na ten dzień</button>`]), { submit: v => { if (!v.place) return 'Wpisz miejsce.'; commit(p => { const r = Plan.rawDay(p, id); r.place = v.place; r.note = v.note; }); } });
  }
  function startDlg() { open('Początek podróży', fg([fld('Pierwszy dzień podróży', 'd', P().start, { type: 'date' }), hint('Zmiana przesunie cały plan. Potwierdzone rezerwacje i mecz zachowają daty.')]), { submit: v => { if (!D.isIso(v.d)) return 'Podaj datę.'; commit(p => { p.start = v.d; Plan.reschedule(p); }); } }); }

  // --- rezerwacje ---
  function bookingForm(id, preset) {
    const p = P(), b = id ? p.bookings.find(x => x.id === id) : null, z = b || { title: '', cat: 'Lot', status: 'Do sprawdzenia', date: p.start, price: '', note: '', day: '1', ...preset }, isMatch = b && b.id === Plan.MATCH;
    open(b ? 'Edytuj rezerwację' : preset && preset.cost ? 'Dodaj koszt' : 'Dodaj rezerwację', fg([fld('Nazwa lub trasa', 'title', z.title), fld('Kategoria', 'cat', z.cat, { half: 1, options: Store.CATS }), fld('Status', 'status', z.status, { half: 1, options: Store.STATUSES }), fld('Data', 'date', z.date, { type: 'date', half: 1 }), fld('Koszt (zł)', 'price', z.price, { type: 'num', half: 1, ph: 'Brak ceny' }), fld('Termin', 'mode', z.day ? 'move' : 'fix', { options: isMatch ? [['fix', 'Zachowaj datę']] : [['move', 'Przesuwaj z planem podróży'], ['fix', 'Zachowaj datę']] }), hint('Potwierdzone i opłacone rezerwacje zachowają datę. Każdy koszt wpisuj tylko raz, wliczy się również do budżetu.'), fld('Notatki', 'note', z.note, { type: 'area' })]), {
      del: b ? 'delbooking:' + b.id : '', submit: v => {
        const pr = v.price === '' ? '' : N(v.price); if (!v.title) return 'Wpisz nazwę lub trasę.'; if (!D.isIso(v.date)) return 'Podaj datę.'; if (v.price !== '' && !(pr >= 0)) return 'Koszt wpisz jako liczbę, np. 1250 albo 1250,50.';
        const on = Plan.days(p).find(d => d.date === v.date); if (v.mode === 'move' && !on) return 'Tej daty nie ma w planie podróży. Wybierz „Zachowaj datę” albo inny dzień.';
        commit(p => { const o = b ? p.bookings.find(x => x.id === b.id) : { id: A.uid() }; const same = b && b.date === v.date && b.day; Object.assign(o, { title: v.title, cat: v.cat, status: v.status, date: v.date, price: pr, note: v.note, day: v.mode === 'fix' ? '' : same ? b.day : on.id }); if (!b) p.bookings.push(o); });
      }
    });
  }

  // --- skarbonka i budżet ---
  function entryForm(o) { // o: {id} edycja, {job} wypłata za zlecenie, {out} wypłata ze skarbonki
    const p = P(), e = o.id ? p.jar.entries.find(x => x.id === o.id) : null, out = e ? e.amount < 0 : !!o.out, j = o.job && p.translations.items.find(x => x.id === o.job), now = Plan.budget(p).saved, base = now - (e ? e.amount : 0);
    const srcs = [['other', 'Inne środki'], ['work', Store.client()], ['extra', Plan.SOURCES.extra], ['gift', Plan.SOURCES.gift], ['sales', Plan.SOURCES.sales]];
    open(e ? 'Edytuj wpis' : j ? 'Odłóż z wypłaty' : out ? 'Wypłata ze skarbonki' : 'Dodaj wpłatę', fg([j ? `<div class="note" style="display:block;color:var(--ink)">${esc(V.jobTitle(j))}<br><b>${F.usd(Plan.jobUsd(j))}</b> · wpisz tylko kwotę faktycznie odłożoną po wymianie na złote. Zlecenie zostanie oznaczone jako opłacone.</div>` : '', fld('Kwota (zł)', 'a', e ? Math.abs(e.amount) : '', { type: 'num', half: 1 }), fld('Data', 'd', e ? e.date : D.today(), { type: 'date', half: 1 }), out ? '' : fld('Źródło wpłaty', 's', e ? e.source : j && j.client !== 'other' ? 'work' : 'other', { options: srcs }), fld(out ? 'Powód wypłaty' : 'Opis', 'l', e ? e.label : j ? j.title : '', { ph: out ? 'Np. wydatek prywatny' : 'Np. sprzedaż kurtki' }), `<p class="hint" role="status" id="after">Stan po zapisie · ${F.zl(now)}</p>`, hint(out ? 'Wypłata zmniejsza stan skarbonki. Opłacony koszt podróży wystarczy wpisać w rezerwacjach.' : 'Wybierz źródło z prognozy, jeśli wpłata jest w niej uwzględniona. „Inne środki” powiększą prognozę.')]), {
      del: e ? 'delentry:' + e.id : '', ready: f => f.a.addEventListener('input', () => { const a = N(f.a.value); f.querySelector('#after').textContent = 'Stan po zapisie · ' + F.zl(base + (a > 0 ? (out ? -a : a) : 0)); }),
      submit: v => {
        const a = Math.round(N(v.a) * 100) / 100; if (!(a > 0)) return 'Wpisz kwotę większą od zera.'; if (v.d && !D.isIso(v.d)) return 'Popraw datę.'; if (out && a > base + 0.001) return `W skarbonce jest ${F.zl(base)}. Wypłata nie może być większa.`;
        commit(p => { const n = e ? p.jar.entries.find(x => x.id === e.id) : { id: A.uid(), job: j ? j.id : '' }; Object.assign(n, { amount: out ? -a : a, label: v.l || (e && e.label) || (out ? 'Wypłata' : 'Wpłata'), date: v.d, source: out ? 'other' : v.s }); if (!e) p.jar.entries.push(n); if (j) p.translations.items.find(x => x.id === j.id).state = 'paid'; });
      }
    });
  }
  // --- zlecenia ---
  function jobDlg(id) {
    const j = P().translations.items.find(x => x.id === id); if (!j) return; const fx = P().translations.fx, L = (a, b, c) => V.row(a, b, c), inJar = P().jar.entries.filter(e => e.job === j.id).reduce((a, e) => a + e.amount, 0);
    open('Szczegóły zlecenia', `<h3 style="margin-bottom:6px">${esc(V.jobTitle(j))}</h3>${L('Zleceniodawca', esc(j.client === 'other' ? 'Inny' : Store.client()))}${L('Status', Store.JOB_STATES[j.state])}${L('Liczba słów', F.num(j.words))}${L('Stawka za 1000 słów', F.usd(j.rate))}${j.begin ? L('Rozpoczęcie', D.long(j.begin)) : ''}${j.end ? L('Ukończenie', D.long(j.end)) : ''}${L('Zarobki', F.usd(Plan.jobUsd(j)), 'vio')}${fx ? L('Szacunek w PLN', F.zl(Plan.jobUsd(j) * fx)) : ''}${inJar ? L('Odłożono do skarbonki', F.zl(inJar), 'ok') : ''}${j.note ? `<p class="hint" style="margin-top:8px;white-space:pre-wrap">${esc(j.note)}</p>` : ''}<div class="sep" style="margin:16px 0 18px"></div><div class="stack">${j.state !== 'active' && !inJar ? `<button type="button" class="btn pri full" data-a="jobjar:${esc(id)}">${icon('piggy-bank')}Odłóż do skarbonki</button>` : ''}${j.state !== 'paid' ? `<button type="button" class="btn soft full" data-a="jobstate:${esc(id)}">${icon('circle-check')}${j.state === 'active' ? 'Oznacz jako ukończone' : 'Oznacz jako opłacone'}</button>` : ''}<button type="button" class="btn full" data-a="editjob:${esc(id)}">${icon('pencil')}Edytuj zlecenie</button></div>${j.state === 'done' && !inJar && fx ? hint('Teraz ta kwota liczy się w skarbonce jako „do wypłaty”. Samo „Oznacz jako opłacone” ją stamtąd zdejmie, a „Odłóż do skarbonki” zamieni na wpłatę.') : ''}`);
  }
  function jobForm(id) {
    const t = P().translations, j = id ? t.items.find(x => x.id === id) : null, z = j || { title: '', words: '', rate: t.rate, begin: '', end: '', state: 'done', note: '' };
    open(j ? 'Edytuj zlecenie' : 'Dodaj zlecenie', fg([fld('Tytuł lub numer zlecenia', 'title', z.title, { ph: 'Opcjonalnie' }), fld('Liczba słów', 'words', z.words, { type: 'num', half: 1 }), fld('USD za 1000 słów', 'rate', z.rate, { type: 'num', half: 1 }), fld('Data rozpoczęcia', 'begin', z.begin, { type: 'date', half: 1 }), fld('Data ukończenia', 'end', z.end, { type: 'date', half: 1 }), fld('Zleceniodawca', 'client', z.client === 'other' ? 'other' : '', { half: 1, options: [['', Store.client()], ['other', 'Inny']] }), fld('Status zlecenia', 'state', z.state, { half: 1, options: Object.entries(Store.JOB_STATES) }), `<div class="note" style="justify-content:space-between;color:var(--ink)">Zarobki<b class="vio" id="sum"></b></div>`, fld('Notatki', 'note', z.note, { type: 'area' })]), {
      del: j ? 'deljob:' + j.id : '', ready: f => { const u = () => { const w = N(f.words.value), r = N(f.rate.value); f.querySelector('#sum').textContent = F.usd(w > 0 && r > 0 ? w * r / 1000 : 0); }; f.words.addEventListener('input', u); f.rate.addEventListener('input', u); u(); },
      submit: v => { const w = N(v.words), r = N(v.rate); if (!(w > 0)) return 'Podaj liczbę słów.'; if (!(r >= 0)) return 'Podaj stawkę.'; if (v.begin && v.end && v.end < v.begin) return 'Data ukończenia jest wcześniejsza niż rozpoczęcia.'; commit(p => { const o = j ? p.translations.items.find(x => x.id === j.id) : { id: A.uid() }; Object.assign(o, { title: v.title, words: Math.round(w), rate: r, begin: v.begin, end: v.end, state: v.state, note: v.note }); if (v.client === 'other') o.client = 'other'; else delete o.client; if (!j) p.translations.items.push(o); }); }
    });
  }

  // --- planer ---
  let plan = null;
  function plannerDlg(keep) {
    const p = P(), m = Plan.match(p), city = m && p.stages.some(s => s.days.some(d => d.place === Plan.MATCH_CITY)); if (!p.stages.length) return toast('Najpierw dodaj etap.');
    if (!keep) plan = { start: '', priority: 'length', mongolia: Plan.mongoliaFirst(p), rows: p.stages.map(s => Plan.plannerRow(p, s)), res: null };
    const c = (r, i, k, l, cls) => `<td data-l="${l}"><input name="${k}${i}" inputmode="decimal" class="${cls || ''}" aria-label="${esc(r.name)}: ${l}" value="${r[k]}" ${k === 'rate' ? 'placeholder="–"' : ''}></td>`;
    open('Zaplanuj dni', `<p class="hint" style="margin:4px 0 14px">${D.spanLong(p.window.from, p.window.to)}${city ? ` · ${Plan.MATCH_CITY} w dniu meczu (${D.short(m.date)})` : ''}. Potwierdzone rezerwacje zachowują daty.</p>${fg([fld('Wylot · puste = dobierz', 'start', plan.start, { type: 'date', half: 1 }), fld('Priorytet', 'priority', plan.priority, { half: 1, options: [['length', 'Długość pobytów'], ['start', 'Obecny wylot'], ['cost', 'Koszty dzienne']] }), Plan.asiaSwappable(p) ? `<label class="ck"><input type="checkbox" name="mongolia" ${plan.mongolia ? 'checked' : ''}>Mongolia przed Chinami · przelicz 3 trasy</label>` : ''])}
<table class="pt"><thead><tr><th>Etap</th><th>Min.</th><th>Chcę</th><th>Maks.</th><th>Tryb</th><th>zł/dzień</th></tr></thead><tbody>${plan.rows.map((r, i) => `<tr><td>${esc(r.name)}</td>${c(r, i, 'min', 'Min.')}${c(r, i, 'want', 'Chcę', 'want')}${c(r, i, 'max', 'Maks.')}<td data-l="Tryb"><select name="mode${i}" aria-label="${esc(r.name)}: tryb">${[['soft', 'Luźno'], ['firm', 'Ważne'], ['fixed', 'Stałe']].map(([k, l]) => `<option value="${k}" ${r.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>${c(r, i, 'rate', 'zł/dzień')}</tr>`).join('')}</tbody></table>
${hint('„Stałe” utrzymuje obecną liczbę dni. Stawki dzienne służą do porównania wariantów. Dni z rezerwacjami zostają w planie.')}<div id="res">${resultBox()}</div><p class="err" id="err" role="alert" style="margin-top:12px" hidden></p><div class="fa"><button type="button" class="btn" data-a="variants">Warianty</button><button class="btn pri">${icon('calendar-days')}Przelicz plan</button>${plan.res && plan.res.ok ? '<button type="button" class="btn pri" data-a="applyplan">Zastosuj</button>' : ''}</div>`, { wide: 1 });
    dlg.querySelector('form').addEventListener('input', () => { if (plan.res) { plan.res = null; dlg.querySelector('#res').innerHTML = ''; const b = dlg.querySelector('[data-a=applyplan]'); if (b) b.remove(); } });
    onSubmit = v => {
      const rows = plan.rows.map((r, i) => ({ ...r, min: N(v['min' + i]), want: N(v['want' + i]), max: N(v['max' + i]), mode: v['mode' + i], rate: v['rate' + i] === '' ? '' : N(v['rate' + i]) }));
      for (const r of rows) { if (![r.min, r.want, r.max].every(x => Number.isInteger(x) && x >= 1 && x <= 90)) return `${r.name}: wpisz liczby dni od 1 do 90.`; if (r.min > r.max) return `${r.name}: minimum jest większe niż maksimum.`; if (r.want < r.min || r.want > r.max) return `${r.name}: „Chcę” musi być między minimum a maksimum.`; if (r.rate !== '' && !(r.rate >= 0)) return `${r.name}: stawka musi być liczbą.`; }
      if (v.start && (!D.isIso(v.start) || v.start < p.window.from || v.start > p.window.to)) return `Wylot musi być między ${D.short(p.window.from)} a ${D.short(p.window.to)}.`;
      Object.assign(plan, { start: v.start, priority: v.priority, mongolia: 'mongolia' in v ? v.mongolia : Plan.mongoliaFirst(p), rows }); plan.res = Plan.solve(p, plan); plannerDlg(true); dlg.querySelector('#res').scrollIntoView({ block: 'nearest' });
      const db = dlg.querySelector('.db'); db.scrollTop = db.scrollHeight;
    };
  }
  function resultBox() {
    const r = plan.res; if (!r) return ''; if (!r.ok) return `<div class="box err" style="margin-top:14px">${esc(r.reason)}</div>`; const q = r.plan;
    return `<div class="box" style="margin-top:14px"><h3 style="margin-bottom:8px">${D.range(q.start, Plan.end(q))} · ${F.days(Plan.total(q))}</h3>${r.changes.map(c => V.row(esc(c.name), `${c.from} → ${F.days(c.to)}`)).join('')}${r.swapped ? `<p class="hint">Zmiana kolejności w Azji wyzeruje ${r.swapped} planowane ceny lotów. Sprawdź nowe trasy i godziny.</p>` : ''}${V.row('Zmiana kosztów pobytu', r.missingRates ? 'Brakuje stawek' : F.zl(r.costDelta))}${r.conflicts.map(c => `<p class="err">Potwierdzona rezerwacja „${esc(c.title)}” zostaje na ${D.short(c.date)}. Sprawdź, czy pasuje do nowych dat.</p>`).join('')}<details style="margin:6px 0"><summary>Cała trasa i daty</summary>${q.stages.map((s, i) => { const d = Plan.stageDates(q, i); return V.row(esc(s.name), `${D.range(d.from, d.to)} · ${F.days(d.n)}`); }).join('')}</details><p class="hint">Daty są propozycją. Dostępność lotów wymaga sprawdzenia.</p></div>`;
  }
  function variantsDlg() {
    const l = Store.variants();
    open('Warianty podróży', `<div class="stack">${hint('12 ostatnich wersji na tym urządzeniu. Przywracanie zachowuje aktualne finanse i stałe rezerwacje.')}<button type="button" class="btn soft full" data-a="newvariant">${icon('plus')}Zapisz obecny plan</button></div><div class="list" style="margin-top:10px">${l.map(v => { let s = ''; try { const q = Store.normalize(v.plan); s = `${D.range(q.start, Plan.end(q))} · ${F.days(Plan.total(q))}`; } catch (e) { } return `<div class="li"><span class="t"><strong>${esc(v.name)}</strong><small>${s} · zapis ${D.short(v.at.slice(0, 10))}</small></span><button type="button" class="link" data-a="restore:${v.id}">Przywróć</button><button type="button" data-a="delvariant:${v.id}" aria-label="Usuń wariant ${esc(v.name)}" class="bad" style="padding:8px">${icon('trash-2')}</button></div>`; }).join('')}</div>`);
  }

  // --- ceny lotów ---
  const route = id => Fares.routes(P()).find(r => r.id === id);
  function routeDlg(id) {
    const r = route(id); if (!r) return; const c = r.cfg, s = r.scan, l = r.last;
    const why = { none: 'Tej trasy jeszcze nie sprawdzano.', unknown: 'Nie znam lotnisk dla tej nazwy. Wpisz kody w „Lotniska i limit”.', stale: 'Zapisane ceny nie pasują do obecnej trasy, terminu lub ustawień. Zostały w historii.', empty: 'Żadne źródło nie pokazało lotu. To nie znaczy, że lotów nie ma: zajrzyj do Lotów Google poniżej i wpisz cenę ręcznie.', error: 'Źródła cen odmówiły odpowiedzi. To nie znaczy, że lotów nie ma. Spróbuj później albo sprawdź w Lotach Google.', filtered: '' };
    const plannedLink = r.unknown || r.manual ? '' : `<a class="btn ${r.approx ? 'pri' : 'out'}" target="_blank" rel="noopener" href="${esc(Fares.googleUrl(r.pair[0], r.pair[1], r.date, r.back))}">Loty Google · ${r.back ? D.range(r.date, r.back) : D.short(r.date)}${icon('external-link')}</a>`;
    const go = (o, cls) => Fares.links(o, r).map((x, i) => `<a class="btn ${i ? '' : cls || 'soft'}" target="_blank" rel="noopener" href="${esc(x.url)}">${esc(x.name)}${icon('external-link')}</a>`).join('');
    const box = r.state === 'price' ? `<b class="big" style="font-size:26px">${F.zl(l.price)}</b>${r.good ? ' <span class="st g">Okazja</span>' : ''}<p style="margin-top:6px;font-weight:600">${l.flight && l.auto ? [D.dow(l.flight), V.hours(l), V.stops(l.stops)].filter(Boolean).join(' · ') : 'Cena wpisana ręcznie'}</p>${l.flight ? `<p class="hint">${esc(l.from)} → ${esc(l.to)}${l.via ? ' przez ' + esc(l.via) : ''}${l.minutes ? ' · ' + V.hm(l.minutes) : ''}${l.note ? ' · ' + esc(l.note) : ''}</p>${l.back ? `<p class="hint">Powrót: ${[D.dow(l.back), V.hours({ depart: l.backDepart, arrive: l.backArrive })].filter(Boolean).join(' · ')}</p>` : ''}` : l.note ? `<p class="hint">${esc(l.note)}</p>` : ''}${l.bag ? `<p class="hint">${l.bag.fee ? `Bilet ${F.zl(l.base)} + walizka ${l.bag.sure ? '' : 'ok. '}${F.zl(l.bag.fee)}. Bagaż nadany kupujesz osobno.` : 'Walizka nadana jest zwykle w cenie. Potwierdź to przy zakupie.'}</p>` : ''}${l.flight && !l.auto ? hint('Termin biletu · ' + (l.back ? D.range(l.flight, l.back) : D.short(l.flight))) : ''}<p class="hint">Cena z ${D.long(l.date)}${l.source ? ' · ' + esc(l.source) : ''}</p>${s && s.state !== 'price' ? `<p class="hint" style="margin-top:6px">Ostatni skan (${D.short(s.at.slice(0, 10))}) nic nowego nie znalazł, więc zostaje ta cena.</p>` : ''}${l.flight && l.auto && !r.approx ? `<div class="acts2" style="margin-top:14px">${go(l, 'pri')}</div><p class="hint" style="margin-top:9px">${exact(l) ? 'Otwiera dokładnie ten lot z ceną na żywo.' : `Otwiera loty z tego dnia z cenami na żywo.${V.hours(l) ? ' Szukaj wylotu o ' + l.depart.slice(11, 16) + '.' : ''} Po skanie Atlas otworzy już konkretny lot.`}</p>` : ''}`
      : r.state === 'filtered' ? `<p><b>Są loty, ale niewygodne.</b> Najtańszy: ${F.zl(s.cheapest.price)}, ${D.short(s.cheapest.date)}, ${esc(s.cheapest.from)} → ${esc(s.cheapest.to)}, ${V.stops(s.cheapest.stops)}${s.cheapest.minutes ? ', ' + V.hm(s.cheapest.minutes) : ''}. Pominięty, bo ${esc(s.cheapest.why)}.</p>` : `<p>${why[r.state]}</p>${s && s.note && r.state !== 'none' ? `<p class="hint" style="margin-top:6px">Odpowiedź wyszukiwarki: ${esc(s.note)}</p>` : ''}`;
    const B = (a, ic, t) => `<button type="button" class="btn out" data-a="${a}">${icon(ic)}${t}</button>`;
    open(esc(r.title), `<div class="stack"><div class="box"><h3 style="margin-bottom:10px">${r.unknown ? 'Podaj lotniska' : `${esc(r.from.length > 3 ? A.Fares.label(r).split(' → ')[0] : r.from.join(', '))} ${r.back ? '⇄' : '→'} ${esc(r.to.length > 3 ? A.Fares.label(r).split(' → ')[1] : r.to.join(', '))} · ${r.back ? D.range(r.date, r.back) : D.dow(r.date)}`}</h3>${r.booking && !r.booking.day ? hint('Stała data. Żeby przesuwać lot z planem, edytuj termin w rezerwacji.') : ''}${r.approx ? hint(l.flight ? 'Cena orientacyjna z innego terminu. Sprawdź datę z planu.' : 'Cena orientacyjna bez zapisanej daty lotu.') : ''}${box}${r.approx && !r.manual ? `<div class="acts2" style="margin-top:14px">${plannedLink}</div>` : ''}</div>${adviceBox(r)}${r.manual ? '' : offersBox(r)}
${r.to[0] === 'VLI' && r.from[0] !== 'TAH' ? hint('Tylko do Port Vila. Lot na Tannę sprawdzasz osobno.') : ''}${r.manual ? hint('Loty na Tannę zwykle nie są widoczne w Google. Cenę sprawdź u lokalnego przewoźnika i wpisz ręcznie. Atlas pomija tę trasę w płatnych skanach.') : ''}
<div class="acts2">${r.unknown || r.manual ? '' : `${B('scan:' + esc(id), 'plane', 'Sprawdź tę trasę')}${r.approx ? '' : plannedLink}`}${B('routeset:' + esc(id), 'settings-2', 'Lotniska i limit')}</div>${hint((c.direct ? 'Tylko bezpośrednie' : 'Preferowane bezpośrednie') + ' · 1 osoba · ' + (r.back ? 'w obie strony, cena za cały bilet' : 'w jedną stronę') + (c.at ? ' · wylot ok. ' + c.at : '') + (c.limit ? ' · Twój limit ' + F.zl(c.limit) : ''))}
${r.unknown || r.manual ? '' : `<div class="box"><h3 style="margin-bottom:6px">Powiadomienia e-mail</h3><p class="hint">${c.mark ? 'Włączone. Google napisze na Gmaila, gdy cena wyraźnie się zmieni. Dotyczą lotu ' + (c.markFor || r.key).split('/').map(D.short).join(' – ') + '.' : 'Otwórz Loty Google i włącz „Monitoruj ceny” przy dacie. Potem oznacz to tutaj.'}</p>${markNote(r)}<div class="acts2" style="margin-top:12px"><button type="button" class="btn" data-a="mark:${esc(id)}" aria-pressed="${!!c.mark}">${icon(c.mark ? 'circle-check' : 'bell')}${c.mark ? 'Włączone' : 'Oznacz jako włączone'}</button><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/travel/flights/saves?hl=pl&amp;gl=PL&amp;curr=PLN">Moje powiadomienia${icon('external-link')}</a></div></div>`}
<div class="ch" style="margin:4px 0 0"><h3>Historia cen</h3><button type="button" class="link" data-a="addquote:${esc(id)}">${icon('plus')}Dodaj cenę</button></div></div><div class="list">${r.quotes.slice(0, 12).map(q => `<button type="button" class="li" data-a="quote:${esc(id)}|${esc(q.id)}"><span class="t"><strong>${F.zl(q.price)}</strong><small>${D.long(q.date)}${q.flight ? ' · lot ' + (q.back ? D.range(q.flight, q.back) : D.short(q.flight)) : ''}${q.note ? ' · ' + esc(q.note) : ''}</small></span>${icon('chevron-right')}</button>`).join('') || hint('Brak odczytów.')}</div>${r.booking ? `<div class="sep"></div><button type="button" class="btn full" data-a="booking:${esc(r.booking.id)}">${icon('tickets')}Edytuj rezerwację</button>` : ''}`);
  }
  const exact = o => /\/config\/|\/booking\?/.test(Fares.links(o)[0] ? Fares.links(o)[0].url : '');
  // Powiadomienie Google pilnuje jednej daty. Po zmianie planu trzeba je przestawić ręcznie na koncie Google.
  function markNote(r) {
    if (!Fares.alertOff(r)) return '';
    return `<p class="err" style="margin-top:6px">W planie masz teraz ${r.back ? D.range(r.date, r.back) : D.short(r.date)}. Przestaw powiadomienie.</p><div class="acts2" style="margin-top:12px"><a class="btn pri" target="_blank" rel="noopener" href="${esc(Fares.alertUrl(r))}">Włącz na ${r.back ? D.range(r.date, r.back) : D.short(r.date)}${icon('external-link')}</a><button type="button" class="btn out" data-a="remark:${esc(r.id)}|1">${icon('check')}Przestawione</button></div>`;
  }
  function adviceBox(r) {
    const a = Fares.advice(r); if (!a || a.state === 'done') return ''; const t = Fares.trend(r);
    const gl = a.google, gt = gl ? `Google ${D.short(gl.date)}: ceny na tej trasie są ${{ low: 'niskie', typical: 'typowe', high: 'wysokie' }[gl.level]}${gl.below ? `, o ${F.zl(gl.below)} niższe niż zwykle` : ''}.` : '';
    const main = { low: 'Jeśli data jest już pewna, możesz kupić teraz. Jeśli nie, nie ma pośpiechu do ' + D.short(a.from) + '.', buy: `Cena jest poniżej progu ${F.zl(a.target)}. Jeśli data jest pewna, nie ma na co czekać.`, watch: `Zwykle najtaniej jest między ${D.short(a.from)} a ${D.short(a.to)}. Wcześniej kup tylko wtedy, gdy trafi się naprawdę dobra cena.`, window: `To dobry czas na zakup. Kup najpóźniej do ${D.long(a.to)}, bo potem ceny zwykle rosną.`, late: 'Najtańszy okres zwykle już minął. Im bliżej wylotu, tym drożej, więc nie czekaj na okazję.' }[a.state];
    return `<div class="box"><div class="ch" style="margin:0 0 6px"><h3>Kiedy kupić?</h3><span class="st ${a.cls}">${a.label}</span></div><p>${gt ? `<b>${gt}</b> ` : ''}${main}</p>${a.from > P().start && a.state === 'watch' ? hint('Ten termin wypada już w podróży. Gdy data będzie pewna, kup przed wyjazdem.') : ''}${a.few ? hint('Lata tu mało linii, więc promocji prawie nie ma. Kup, gdy ustalisz datę.') : ''}${a.target && a.state !== 'buy' && (a.own || a.state !== 'low') ? V.row(a.own ? 'Kup od razu, gdy z walizką spadnie do (Twój limit)' : 'Kup od razu, gdy z walizką spadnie do', F.zl(a.target), 'ok') : ''}${t ? V.row(`Zmiana przez ${F.days(t.days)}`, (t.pct > 0 ? '+' : t.pct < 0 ? '−' : '') + Math.abs(t.pct) + '%', t.pct > 0 ? 'bad' : t.pct < 0 ? 'ok' : '') : ''}${hint('Terminy to średnie z Google Flights, nie prognoza dla tej trasy.' + (a.target && !a.own && a.state !== 'low' ? ' Próg jest o 15% niższy od typowej ceny z Twoich odczytów.' : ''))}</div>`;
  }
  // Wszystkie godziny i dni z ostatniego skanu. Wiersz ze skanu otwiera dokładnie ten lot, wpisany z Google otwiera listę z tego dnia.
  function offersBox(r) {
    if (r.unknown) return ''; const g = Fares.offers(r), near = Fares.searches([r], 'near').length;
    const head = `<div class="ch" style="margin:4px 0 0"><h3>Dni i godziny</h3>${near > 1 ? `<button type="button" class="link" data-a="scan:${esc(r.id)}|near">${icon('calendar-days')}Sprawdź sąsiednie dni</button>` : ''}</div>`;
    if (!g.length) return `<div>${head}${hint('Po następnym skanie pokażę tu wszystkie godziny i dopłatę za lepszy dzień.')}</div>`;
    return `<div>${head}${hint('Kliknij lot, żeby zobaczyć cenę na żywo. Ceny z walizką. Dopłata liczona jest od najtańszego lotu na liście.')}${g.map(d => `<h4 class="dayh">${D.dow(d.date)}${d.date === r.date ? ' <span class="st v">data z planu</span>' : ''}<span>od ${F.zl(Math.round(d.list[0].price))}</span></h4>${d.list.map(o => `<a class="li offer" target="_blank" rel="noopener" href="${esc(Fares.links(o, r)[0].url)}"><span class="t"><strong>${V.hours(o) || 'Godzina nieznana'}</strong><small>${esc([o.airline, V.stops(o.stops) + (o.via ? ' przez ' + o.via : ''), o.minutes ? V.hm(o.minutes) : '', o.back ? 'powrót ' + D.short(o.back) + ' ' + V.hours({ depart: o.backDepart, arrive: o.backArrive }) : '', r.from.length > 1 || r.to.length > 1 ? o.from + ' → ' + o.to : ''].filter(Boolean).join(' · '))}</small></span><span class="pr">${F.zl(Math.round(o.price))}<small class="${o.extra ? '' : 'ok'}">${o.extra ? '+' + F.zl(o.extra) : 'najtaniej'}</small></span><span class="st ${o.age <= 1 ? 'g' : o.age <= 7 ? '' : 'o'}" title="Kiedy ostatnio widziano tę cenę">${V.ago(o.age)}</span>${icon('external-link')}</a>`).join('')}`).join('')}</div>`;
  }
  // Nowy lot, także gdy trasa w danym kraju nie jest jeszcze rozpisana.
  function flightForm() {
    const p = P(), list = `<datalist id="cities">${Object.keys(Fares.AIRPORTS).map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
    open('Dodaj lot', fg([fld('Skąd', 'a', '', { half: 1, ph: 'np. Bangkok', attr: 'list="cities"' }), fld('Dokąd', 'b', '', { half: 1, ph: 'np. Koh Samui', attr: 'list="cities"' }), fld('Data', 'd', p.start, { type: 'date', half: 1 }), fld('Dni przed i po', 'w', 2, { type: 'num', half: 1 }), hint('Data może być przybliżona. Wpisz miasto albo trzyliterowy kod lotniska, np. USM. Lot pojawi się też w rezerwacjach.') + list]), {
      ok: 'Dodaj lot', submit: v => {
        const a = Fares.place(v.a), b = Fares.place(v.b), w = N(v.w); if (!a || !b) return `Nie znam miejsca „${!a ? v.a : v.b}”. Wpisz trzyliterowy kod lotniska, np. BKK.`; if (a.name === b.name) return 'Wylot i przylot to to samo miejsce.'; if (!D.isIso(v.d)) return 'Podaj datę.'; if (!Number.isInteger(w) || w < 0 || w > 7) return 'Dni przed i po: od 0 do 7.';
        const id = A.uid(), on = Plan.days(p).find(d => d.date === v.d), title = `${a.name} – ${b.name}`;
        commit(p => { p.bookings.push({ id, title, cat: 'Lot', status: 'Do sprawdzenia', date: v.d, price: '', note: '', day: on ? on.id : '' }); const own = !a.known || !b.known; p.fares.push({ id, title, from: own ? a.codes[0] : '', to: own ? b.codes[0] : '', limit: 0, direct: false, mark: '', quotes: [], days: w }); }, 'Dodano lot');
      }
    });
  }
  function routeSet(id) {
    const r = route(id), c = r.cfg, rets = Fares.returns(P(), r);
    open('Ustawienia lotu', fg([`<p>${esc(r.title)} · ${D.long(r.date)}</p>`, fld('Wylot (IATA)', 'from', r.pair[0], { half: 1, ph: 'np. WAW', attr: 'maxlength="3" autocapitalize="characters"' }), fld('Przylot (IATA)', 'to', r.pair[1], { half: 1, ph: 'np. JRO', attr: 'maxlength="3" autocapitalize="characters"' }), fld('Dni przed i po terminie', 'days', r.flex, { type: 'num' }), fld('Lotniska', 'only', c.only ? '1' : '', { options: [['', 'Grupa z planu (jeśli dostępna)'], ['1', 'Tylko podana para']] }), fld('Przesiadki', 'direct', c.direct ? '1' : '', { options: [['', 'Preferuj bezpośrednie'], ['1', 'Tylko bezpośrednie']] }), ...(rets.length ? [fld('Bilet', 'rt', c.rt || '', { options: [['', 'W jedną stronę'], ...rets.map(x => [x.id, 'W obie strony, powrót ' + D.short(x.date)])] })] : []), ...(r.last && r.last.bag && r.last.bag.code ? [fld('Walizka nadana, dopłata w PLN', 'bag', (c.bags || {})[r.last.bag.code] ?? '', { type: 'num', ph: `Szacunek: ${Math.round(Fares.bagFee(r.last).fee)}` })] : []), fld('Godzina wylotu, mniej więcej', 'at', c.at || '', { ph: 'Dowolna, np. 09:30', attr: 'maxlength="5" inputmode="numeric"' }), fld('Limit ceny z walizką w PLN', 'limit', c.limit || '', { type: 'num', ph: 'Opcjonalnie' }), fld('Ważność', 'prio', c.prio || '', { options: [['', 'Automatycznie, według ceny'], ['A', 'Najważniejszy'], ['B', 'Średni'], ['C', 'Tani']] }), hint('Wpisz trzyliterowe kody lotnisk. Limit wyznacza próg bardzo dobrej ceny. Własna para zastępuje domyślne lotniska.')]), {
      submit: v => { const a = v.from.toUpperCase(), b = v.to.toUpperCase(), d = N(v.days), lim = v.limit === '' ? 0 : N(v.limit); if (!/^[A-Z]{3}$/.test(a) || !/^[A-Z]{3}$/.test(b) || a === b) return 'Wpisz dwa różne kody po trzy litery.'; if (!Number.isInteger(d) || d < 0 || d > 7) return 'Dni przed i po: od 0 do 7.'; if (!(lim >= 0)) return 'Limit musi być liczbą.'; const at = (v.at || '').trim().replace('.', ':').replace(/^(\d):/, '0$1:'); if (at && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) return 'Godzinę wpisz tak: 09:30.'; const bg = v.bag === undefined || v.bag === '' ? '' : N(v.bag); if (bg !== '' && !(bg >= 0)) return 'Dopłata za walizkę musi być liczbą.'; commit(p => { Object.assign(Fares.cfgOf(p, r), { from: a, to: b, days: d, direct: v.direct === '1', limit: lim }); const f = Fares.cfgOf(p, r); if (a !== r.pair[0] || b !== r.pair[1]) { f.mark = ''; delete f.markFor; delete f.scan; } if (v.bag !== undefined) { const k = r.last.bag.code, o = { ...(f.bags || {}) }; if (bg === '') delete o[k]; else o[k] = bg; if (Object.keys(o).length) f.bags = o; else delete f.bags; } if (at) f.at = at; else delete f.at; if (v.only) f.only = true; else delete f.only; if (v.prio) f.prio = v.prio; else delete f.prio; if (v.rt) f.rt = v.rt; else delete f.rt; }); routeDlg(id); }
    });
  }
  function quoteForm(id, qid) {
    const r = route(id), q = qid ? r.cfg.quotes.find(x => x.id === qid) : null;
    open(q ? 'Edytuj cenę' : 'Dodaj cenę', fg([`<p>${r.pair[0]} – ${r.pair[1]} · lot ${D.long(q && q.flight || r.date)}</p>`, fld(q && q.auto ? 'Cena biletu bez walizki (zł)' : 'Cena z walizką (zł)', 'p', q ? q.price : '', { type: 'num', half: 1 }), fld('Data sprawdzenia', 'd', q ? q.date : D.today(), { type: 'date', half: 1 }), fld('Linia, bagaż lub źródło', 'n', q ? q.note : '', { ph: 'Opcjonalnie' })]), { del: q ? `delquote:${id}|${qid}` : '', submit: v => { const x = N(v.p); if (!(x > 0)) return 'Wpisz cenę większą od zera.'; if (!D.isIso(v.d)) return 'Podaj datę.'; commit(p => { const f = Fares.cfgOf(p, r); if (q) Object.assign(f.quotes.find(z => z.id === qid), { price: x, date: v.d, note: v.n }); else f.quotes.unshift({ id: A.uid(), price: x, date: v.d, note: v.n, flight: r.date, from: r.pair[0], to: r.pair[1], ...(r.back ? { back: r.back } : {}) }); }); routeDlg(id); } });
  }
  function scanDlg(arg) {
    const [id, dates] = (arg || '').split('|');
    const ap = Apify.settings(); if (!ap.token) return fareSettings('Najpierw połącz Apify. Token zostaje tylko w tej przeglądarce.'); if (ui.scan) return toast('Skan już trwa.');
    const all = Fares.routes(P()).filter(r => !r.unknown && !r.manual), miss = all.filter(r => r.state !== 'price' || r.approx), top = all.filter(Fares.isTop), first = !id && top.length ? 'top' : 'one', one = id || (miss[0] || all[0] || {}).id; if (!one) return toast('Brak tras do sprawdzenia.');
    if (id && !all.some(r => r.id === id)) return toast('Tę cenę wpisz ręcznie.');
    const R = (v, t, s, on) => `<label class="opt"><input type="radio" name="scope" value="${v}" ${on ? 'checked' : ''}><span>${t}<small>${s}</small></span></label>`;
    open('Sprawdź ceny', `<div class="stack">${top.length ? R('top', 'Najważniejsze loty', `Drogie i z powiadomieniem · ${top.length} ${F.plural(top.length, 'trasa', 'trasy', 'tras')} · wystarczy raz w tygodniu`, first === 'top') : ''}${R('one', 'Jedna trasa', 'Najtańszy test', first === 'one')}<div id="pick">${fld('Trasa', 'route', one, { options: all.map(r => [r.id, r.title + ' · ' + (r.back ? D.range(r.date, r.back) : D.short(r.date))]) })}</div>${R('miss', 'Bez ceny na datę z planu', miss.length + ' tras')}${R('all', 'Wszystkie trasy', all.length + ' tras')}${fld('Daty', 'dates', dates || (first === 'top' ? 'two' : 'plan'), { options: [['plan', 'Tylko data z planu'], ['near', 'Data z planu ±1 dzień'], ['two', 'Data z planu ±2 dni'], ['all', 'Cały zakres dat trasy']] })}<div class="box"><div id="cost"></div></div>${hint('Loty na Tannę pomijam. Najpierw pytam Skyscanner. Trasy bez wyniku sprawdzam jeszcze w Google Flights i KAYAK, w granicach maksymalnego kosztu. Dotychczasowe ceny zostaną, nawet gdy skan nic nie znajdzie. Jedna trasa trwa zwykle około minuty.')}</div>`, {
      ok: 'Uruchom skan', ready: f => { const u = () => { const s = asked(f), c = Apify.estimate(s, ap.results); f.querySelector('#pick').hidden = f.scope.value !== 'one'; f.querySelector('#cost').innerHTML = V.row('Wyszukiwania', s.length) + V.row('Zwykły koszt', 'ok. ' + F.group(c.usual, 2) + ' USD') + V.row('Maksymalny koszt', F.group(c.max, 2) + ' USD', 'vio'); }; f.addEventListener('change', u); u(); },
      submit: (v, f) => { const s = asked(f); if (!s.length) return 'Nie ma dat do sprawdzenia. Loty z przeszłości pomijam.'; if (s.length > 150) return 'To za dużo wyszukiwań naraz (maks. 150). Zawęź daty.'; close(); runScan(s, ap.results); }
    });
    function asked(f) { const sc = f.scope.value, l = sc === 'one' ? all.filter(r => r.id === f.route.value) : sc === 'miss' ? miss : sc === 'top' ? top : all; return Fares.searches(l, f.dates.value); }
  }
  async function runScan(s, results) {
    ui.scan = { sec: 0 }; ui.tab = 'rezerwacje'; ui.sub = 'loty'; render();
    try { const res = await Apify.scan(s, results, (sec, src) => { ui.scan.sec = sec; ui.scan.src = src; const b = app.querySelector('.btn.soft[disabled] span'); if (b) b.textContent = `${src} · ${sec} s`; }); ui.scan = null; report(res, s, res.sources.map(x => x.name).join(', ')); }
    catch (e) { ui.scan = null; render(); note('Skan się nie udał', e.message + ' Wcześniejsze ceny zostały bez zmian.'); }
  }
  function report(res, asked, name) {
    const sum = Fares.applyScan(P(), Fares.routes(P()), asked, res, name); Store.save(); render();
    const day = Fares.routes(P()).filter(r => (!asked || asked.some(a => a.route === r.id))).map(r => [r, Fares.better(r)]).filter(x => x[1]);
    note('Wynik skanu', `${day.length ? `<div class="box" style="margin-bottom:14px"><h3 style="margin-bottom:6px">Lepszy dzień obok</h3>${day.map(([r, b]) => V.row(esc(r.title), V.betterText(b), 'ok')).join('')}</div>` : ''}${V.row('Z ceną', sum.priced, 'ok')}${sum.filtered ? V.row('Tylko niewygodne loty', sum.filtered) : ''}${sum.empty ? V.row('Nic nie znaleziono', sum.empty) : ''}${sum.error ? V.row('Błąd', sum.error, 'bad') : ''}${(res.sources || []).map(x => V.row(x.name, `${x.found} z ${x.asked} wyszukiwań`)).join('')}${res.cost ? V.row(res.uncertain ? 'Potwierdzony koszt' : 'Koszt', F.group(res.cost, 4) + ' USD') : ''}${res.uncertain ? hint('Nie znam pełnego kosztu. Sprawdź zużycie w Apify.') : ''}`, 1);
  }
  const note = (t, b, html) => open(t, html ? b : `<p>${esc(b)}</p>`);
  function fareSettings(msg) {
    const s = Apify.settings();
    open('Ręczne sprawdzanie cen', `<div class="stack">${msg ? `<div class="note">${esc(msg)}</div>` : ''}<p>Atlas wysyła do Apify tylko lotniska i daty. Notatki i finanse nie opuszczają przeglądarki.</p>${hint('Źródła: Skyscanner, a gdy nic nie znajdzie, Google Flights i KAYAK.')}${fld('Wyników na wyszukiwanie', 'results', s.results, { options: [['3', '3 · najtaniej'], ['6', '6 · zalecane'], ['10', '10 · dokładniej']] })}${s.token ? `<div class="row"><span>Apify</span><b class="ok">Połączono</b></div><div id="usage"></div><div class="stack"><button type="button" class="btn soft full" data-a="lastscan">${icon('history')}Wczytaj ostatni skan · bez kosztów</button><button type="button" class="btn full" data-a="usage">Sprawdź stan konta · bez kosztów</button><button type="button" class="btn full" data-a="unlink">Odłącz i usuń token</button></div>` : fld('Token Apify', 'token', '', { type: 'password', ph: 'apify_api_…' }) + `<p class="hint">Token znajdziesz w <a href="https://console.apify.com/settings/integrations" target="_blank" rel="noopener">ustawieniach Apify</a>. Zostaje tylko w tej przeglądarce i nie trafia do kopii planu. Nie wklejaj go do czatu.</p>`}</div>`, {
      submit: v => { const t = v.token || s.token; if (v.token && !/^apify_api_\w{20,}$/.test(v.token)) return 'To nie wygląda na token Apify. Zaczyna się od apify_api_.'; Apify.saveSettings({ ...s, results: +v.results, token: t }); close(); render(); toast(v.token ? 'Apify połączone' : 'Zapisano zmiany'); }
    });
  }

  // --- synchronizacja z GitHubem ---
  Store.onSave = () => Sync.changed();
  Sync.canApply = () => !dlg.open;
  Sync.apply = p => { document.querySelectorAll('.toast').forEach(x => x.remove()); Store.plan = p; Store.save(true); render(); };
  Sync.merged = () => toast('Połączono zmiany z dwóch urządzeń');
  Sync.status = () => { const e = document.getElementById('syncbar'); if (e) e.innerHTML = V.syncBar(); const d = dlg.querySelector('#syncst'); if (d) d.innerHTML = V.syncStatus(); };
  const defRepo = () => { const h = location.hostname, u = h.endsWith('.github.io') ? h.slice(0, -10) : ''; return (Sync.cfg() || {}).repo || (u ? u + '/atlas-dane' : ''); };
  function syncDlg(msg) {
    const c = Sync.cfg();
    if (c) return open('Synchronizacja', `<div class="stack"><div id="syncst">${V.syncStatus()}</div>${V.row('Repozytorium', `<a href="https://github.com/${esc(c.repo)}" target="_blank" rel="noopener">${esc(c.repo)}</a>`)}${hint('Zmiany wysyłają się same po kilku sekundach. Na innym urządzeniu pojawią się po otwarciu Atlasa. Starsze wersje planu są w historii pliku plan.json na GitHubie.')}<button type="button" class="btn soft full" data-a="syncnow">${icon('refresh-cw')}Synchronizuj teraz</button><button type="button" class="btn full" data-a="rekey">${icon('key-round')}Zmień klucz</button><button type="button" class="btn full" data-a="unsync">Odłącz to urządzenie</button></div>`);
    const u = defRepo().split('/')[0], url = 'https://github.com/settings/personal-access-tokens/new?name=Atlas&description=Synchronizacja+planu&expires_in=365&contents=write' + (u ? '&target_name=' + encodeURIComponent(u) : '');
    open('Połącz z GitHubem', `<div class="stack">${msg ? `<div class="note">${esc(msg)}</div>` : ''}<p>Plan będzie ten sam na każdym urządzeniu, a Claude i ChatGPT zobaczą go w Twoim prywatnym repozytorium.</p>${fld('Repozytorium z danymi', 'repo', defRepo(), { ph: 'nazwa/atlas-dane', attr: 'autocapitalize="none" spellcheck="false"' })}${fld('Klucz GitHub', 'token', '', { type: 'password', ph: 'github_pat_…' })}<p class="hint"><a href="${esc(url)}" target="_blank" rel="noopener">Utwórz klucz</a>: w „Repository access” wybierz „Only select repositories” i wskaż repozytorium z danymi. Klucz zostaje tylko w tej przeglądarce. Nie wklejaj go do czatu.</p></div>`, {
      ok: 'Połącz', submit: v => {
        const m = v.repo.replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''); if (!/^[\w.-]+\/[\w.-]+$/.test(m)) return 'Wpisz repozytorium jako nazwa/repozytorium.'; if (!/^(github_pat_|gh[pousr]_)\w{20,}$/.test(v.token)) return 'To nie wygląda na klucz GitHub. Zaczyna się od github_pat_.';
        const b = dlg.querySelector('.fa .pri'), cfg = { repo: m, token: v.token }; b.disabled = true; b.textContent = 'Łączę…';
        Sync.check(cfg).then(({ remote }) => {
          const go = async from => { close(); await Sync.link(cfg, from, remote); render(); if (!Sync.error) toast('Synchronizacja działa'); };
          if (!remote) { if (!P()) { b.disabled = false; b.textContent = 'Połącz'; return fail('Połączenie działa, ale nie ma tam jeszcze planu. Najpierw wczytaj plan na jednym urządzeniu i połącz je.'); } return go('local'); }
          if (!P() || Sync.same(P(), remote.plan)) return go('github');
          const q = remote.plan; open('Który plan zostawić?', `<div class="stack"><p>Na GitHubie i na tym urządzeniu są różne plany.</p><div class="box">${V.row('GitHub', `${D.range(q.start, Plan.end(q))} · ${F.days(Plan.total(q))} · ${F.zl(q.money.saved)}`)}${V.row('To urządzenie', `${D.range(P().start, Plan.end(P()))} · ${F.days(Plan.total(P()))} · ${F.zl(P().money.saved)}`)}</div><button type="button" class="btn pri full" id="kg">Weź plan z GitHuba</button><button type="button" class="btn full" id="kl">Zostaw plan z tego urządzenia</button></div>`);
          dlg.querySelector('#kg').onclick = () => { Store.addVariant('Przed synchronizacją'); go('github'); }; dlg.querySelector('#kl').onclick = () => go('local');
        }).catch(e => { b.disabled = false; b.textContent = 'Połącz'; fail(e.message); });
      }
    });
  }
  addEventListener('online', () => Sync.now()); addEventListener('focus', () => Sync.now());
  document.addEventListener('visibilitychange', () => { if (!document.hidden || Sync.dirty()) Sync.now(); });
  setInterval(() => { if (!document.hidden) Sync.now(); }, 60000);

  // --- pliki ---
  function save(name, text, type) { if (A.saveFile) return A.saveFile(name, text, type, toast); const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
  function pickFile() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.hidden = true; document.body.append(i);
    i.onchange = async () => {
      const f = i.files[0]; i.remove(); if (!f) return; let raw, q; try { raw = JSON.parse(await f.text()); q = Store.normalize(raw); } catch (e) { return note('Nie udało się wczytać', 'Ten plik nie jest kopią planu Atlas. Obecny plan został bez zmian.'); }
      const go = () => { if (P()) Store.addVariant('Przed wczytaniem kopii'); Store.replace(raw); ui.sel = 0; close(); render(true); toast('Wczytano plan'); };
      if (!P()) return go();
      open('Wczytać kopię?', `<p>${D.spanLong(q.start, Plan.end(q))}, ${F.days(Plan.total(q))}, ${q.stages.length} ${F.plural(q.stages.length, 'etap', 'etapy', 'etapów')}.</p><p class="hint" style="margin-top:8px">Zastąpi obecny plan, skarbonkę i zlecenia. Obecną trasę zachowam w „Warianty”, ale finanse zapisz wcześniej przez „Pobierz kopię planu”.</p>`, { ok: 'Wczytaj', submit: go });
    }; i.click();
  }
  function settingsDlg() {
    const b = (a, ic, t, c) => `<button type="button" class="btn full ${c || ''}" data-a="${a}">${icon(ic)}${t}</button>`;
    open('Ustawienia podróży', `<div class="stack">${hint((Sync.cfg() ? 'Zmiany zapisują się same na tym urządzeniu i w Twoim prywatnym repozytorium.' : 'Zmiany zapisują się automatycznie w tej przeglądarce.') + ' Kopia JSON zawiera również skarbonkę i zlecenia. Pobierz ją, żeby przenieść plan na inne urządzenie lub zachować wcześniejszą wersję.')}${b('sync', 'refresh-cw', Sync.cfg() ? 'Synchronizacja · włączona' : 'Połącz z GitHubem')}${b('startdate', 'calendar-days', 'Zmień datę wylotu')}${b('window', 'calendar-clock', 'Okno podróży')}${b('export', 'download', 'Pobierz kopię planu (JSON)', 'pri')}${b('import', 'upload', 'Wczytaj kopię planu')}${b('variants', 'history', 'Warianty podróży')}${b('ics', 'calendar', 'Eksportuj dni do kalendarza (.ics)')}</div>`);
  }
  const csv = () => { const q = s => { s = String(s); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; return '\ufeff' + [['Tytuł', 'Zleceniodawca', 'Słowa', 'USD za 1000 słów', 'Zarobki USD', 'Rozpoczęcie', 'Ukończenie', 'Status', 'Notatki'], ...P().translations.items.map(j => [j.title, j.client === 'other' ? 'Inny' : Store.client(), j.words, String(j.rate).replace('.', ','), F.group(Plan.jobUsd(j), 2).replace(/\u00a0/g, ''), j.begin, j.end, Store.JOB_STATES[j.state], j.note])].map(r => r.map(q).join(';')).join('\r\n'); };

  // --- akcje ---
  const two = a => a.split('|');
  const ACT = {
    close, tab: t => { close(); ui.tab = t; ui.bigMap = false; render(true); }, view: v => { ui.view = v; render(); }, sub: v => { ui.sub = v; render(); },
    prev: () => { const n = P().stages.length; ui.sel = (ui.sel + n - 1) % n; render(); }, next: () => { ui.sel = (ui.sel + 1) % P().stages.length; render(); },
    zoom: d => map && map.setZoom(map.zoom * (d === 'in' ? 1.5 : 1 / 1.5)), bigmap: () => { ui.bigMap = !ui.bigMap; if (map) { map.zoom = 1; map.px = map.py = 0; } render(); },
    stage: i => stageDlg(+i), editstage: i => stageForm(+i), addstage: () => stageForm(), day: dayDlg, startdate: startDlg,
    delstage: i => { const s = P().stages[+i], n = P().bookings.filter(b => s.days.some(d => d.id === b.day)).length; confirmDel('Usunąć etap?', `${esc(s.name)} zniknie z planu razem z notatkami z ${F.days(s.days.length)}. ${n ? `Rezerwacje (${n}) zostaną na liście z obecną datą.` : ''}`, () => commit(p => { p.stages.splice(+i, 1); const ids = new Set(s.days.map(d => d.id)); p.bookings.forEach(b => { if (ids.has(b.day)) b.day = ''; }); Plan.reschedule(p); }, 'Usunięto etap')); },
    booking: id => bookingForm(id), addbooking: d => bookingForm('', d ? { date: Plan.days(P()).find(x => x.id === d).date } : {}), addcost: () => bookingForm('', { cat: 'Inne', status: 'W planie', cost: 1 }),
    delbooking: id => commit(p => { p.bookings = p.bookings.filter(b => b.id !== id); p.fares = p.fares.filter(f => f.id !== id); }, 'Usunięto rezerwację'),
    goal: () => open('Cel podróży', fg([fld('Ile chcesz zebrać (zł)', 'g', P().jar.goal, { type: 'num' })]), { submit: v => { const g = N(v.g); if (!(g > 0)) return 'Wpisz kwotę większą od zera.'; commit(p => { p.jar.goal = g; }); } }),
    deposit: () => entryForm({}), withdraw: () => entryForm({ out: 1 }), entry: id => entryForm({ id }), delentry: id => commit(p => { p.jar.entries = p.jar.entries.filter(e => e.id !== id); }, 'Usunięto wpis'),
    setjar: () => { const now = Plan.budget(P()).saved; open('Stan skarbonki', fg([fld('Ile masz już odłożone (zł)', 'a', now, { type: 'num' }), hint(`Bez kwoty „do wypłaty”. Uwzględnij środki wydane na rezerwacje. Do historii trafi tylko różnica względem obecnego stanu (${F.zl(now)}).`)]), { submit: v => { const a = N(v.a), d = Math.round((a - now) * 100) / 100; if (!(a >= 0)) return 'Wpisz kwotę, np. 8500.'; if (!d) return close(); commit(p => { p.jar.entries.push({ id: A.uid(), label: 'Korekta stanu', date: D.today(), amount: d, source: 'other', job: '' }); }); } }); },
    forecast: () => { const m = P().money, h = (l, k) => fld(l, k, m[k], { type: 'num', half: 1 }); open('Prognoza wpływów', fg([h('Urodziny', 'gift'), h('Vinted', 'sales'), h(esc(Store.client()) + ' / mies.', 'work'), h('Dodatkowo / mies.', 'extra'), h('Liczba miesięcy', 'months'), h('Rezerwa na mecz', 'reserve'), hint('Podaj planowane kwoty w złotych za cały okres. Wpłaty przypisane do tych źródeł odejmę automatycznie od prognozowanych wpływów.')]), { submit: v => { const o = {}; for (const k of ['gift', 'sales', 'work', 'extra', 'months', 'reserve']) { o[k] = v[k] === '' ? 0 : N(v[k]); if (!(o[k] >= 0)) return 'Wpisz same liczby, bez minusów.'; } commit(p => { Object.assign(p.money, o); }); } }); },
    due: () => { const j = Plan.jobStats(P()); open(esc(Store.client()) + ' · do wypłaty', `<div class="ch" style="margin:0 0 6px"><b class="big vio" style="font-size:25px">${F.usd(j.dueClientUsd)}</b><span class="badge">${j.dueClient.length}</span></div>${hint('Suma ukończonych zleceń, których wypłaty jeszcze nie potwierdziłeś. ' + (Plan.budget(P()).due ? `Wliczam ją do skarbonki jako „do wypłaty”: ${F.zl(Plan.budget(P()).due)} po kursie ${String(P().translations.fx).replace('.', ',')}. Gdy pieniądze przyjdą, otwórz zlecenie i wybierz „Odłóż do skarbonki”.` : 'Ustaw kurs USD/PLN w Tłumaczeniach, a doliczę ją do skarbonki.'))}<div style="height:12px"></div>${j.dueClient.map(x => `<button type="button" class="li" data-a="job:${esc(x.id)}"><span class="t"><strong>${esc(V.jobTitle(x))}</strong><small>${V.jobDates(x)}</small></span><span class="pr">${F.usd(Plan.jobUsd(x))}</span>${icon('chevron-right')}</button>`).join('')}<div class="sep"></div><button type="button" class="btn soft full" data-a="tab:tlumaczenia">${icon('languages')}Wszystkie tłumaczenia</button>`); },
    job: jobDlg, addjob: () => jobForm(), editjob: jobForm, jobjar: id => entryForm({ job: id }), deljob: id => commit(p => { p.translations.items = p.translations.items.filter(j => j.id !== id); }, 'Usunięto zlecenie'),
    jobstate: id => commit(p => { const j = p.translations.items.find(x => x.id === id); if (j.state === 'active' && !j.end) j.end = D.today(); j.state = j.state === 'active' ? 'done' : 'paid'; }),
    rate: () => { const t = P().translations; open('Stawka i kurs', fg([fld('USD za 1000 słów', 'r', t.rate, { type: 'num' }), fld('Twój kurs USD/PLN', 'x', t.fx, { type: 'num', ph: 'Opcjonalnie' }), fld('Nazwa zleceniodawcy', 'c', P().names.client || '', { ph: 'Zleceniodawca' }), hint('Stawka dotyczy nowych zleceń. Po tym kursie liczę kwotę „do wypłaty” w skarbonce.')]), { submit: v => { const r = N(v.r), x = v.x === '' ? '' : N(v.x); if (!(r >= 0)) return 'Podaj stawkę.'; if (x !== '' && !(x > 0)) return 'Kurs musi być większy od zera.'; commit(p => { p.translations.rate = r; p.translations.fx = x; p.names.client = v.c; }); } }); },
    csv: () => { save('Atlas-zlecenia.csv', csv(), 'text/csv'); }, planner: () => plannerDlg(), variants: variantsDlg,
    applyplan: () => { const r = plan.res; Store.addVariant('Przed zmianą · ' + D.short(D.today())); const rows = plan.rows; commit(p => { Object.assign(p, A.clone(r.plan)); rows.forEach(x => { p.planner[x.id] = { min: x.min, max: x.max, mode: x.mode, rate: x.rate }; }); }, 'Zastosowano nowy plan'); },
    newvariant: () => open('Zapisz wariant', fg([fld('Nazwa', 'n', 'Wariant ' + D.short(D.today()))]), { submit: v => { if (!v.n) return 'Wpisz nazwę.'; Store.addVariant(v.n); variantsDlg(); toast('Zapisano wariant'); } }),
    restore: id => { const v = Store.variants().find(x => x.id === id); open('Przywrócić wariant?', `<p>„${esc(v.name)}” zastąpi obecną trasę i dni. Finanse i potwierdzone rezerwacje zostaną. Obecną wersję zachowam w wariantach.</p>`, { ok: 'Przywróć', submit: () => { Store.addVariant('Przed przywróceniem · ' + D.short(D.today())); if (!Store.variants().some(x => x.id === id)) { const l = Store.variants(); l.push(v); Store.ls.set('atlas-variants', JSON.stringify(l)); } Store.restoreVariant(id); close(); render(); toast('Przywrócono wariant'); } }); },
    delvariant: id => { Store.delVariant(id); variantsDlg(); },
    fares: () => { ui.sub = 'loty'; ACT.tab('rezerwacje'); }, route: routeDlg, routeset: routeSet, addflight: () => flightForm(), addquote: id => quoteForm(id), quote: a => quoteForm(...two(a)), delquote: a => { const [id, q] = two(a); commit(p => { const f = Fares.cfgOf(p, route(id)); f.quotes = f.quotes.filter(x => x.id !== q); }, 'Usunięto cenę'); routeDlg(id); },
    remark: a => { const [id, dlgOpen] = two(a); commit(p => { const f = Fares.cfgOf(p, route(id)); f.mark = D.today(); f.markFor = route(id).key; }, 'Zapisano nową datę powiadomienia'); if (dlgOpen) routeDlg(id); },
    mark: id => { commit(p => { const f = Fares.cfgOf(p, route(id)); f.mark = f.mark ? '' : D.today(); if (f.mark) f.markFor = route(id).key; else delete f.markFor; }, '', true); routeDlg(id); }, scan: id => scanDlg(id), faresettings: () => fareSettings(),
    unlink: () => { Apify.clearToken(); close(); render(); toast('Token usunięty z tej przeglądarki'); },
    usage: async () => { const e = dlg.querySelector('#usage'); try { const u = await Apify.usage(); e.innerHTML = V.row('Zużyto w tym miesiącu', `${F.group(u.used, 2)} z ${F.group(u.max, 2)} USD`); } catch (x) { fail(x.message); } },
    lastscan: async () => { toast('Wczytuję ostatni skan…'); try { const r = await Apify.lastScan(); if (!r) return fail('Na koncie nie ma jeszcze skanu z cenami.'); report(r, null, r.name); } catch (x) { fail(x.message); } },
    settings: settingsDlg, export: () => { save(`Atlas-RTW-${D.today()}.json`, Store.exportJson(), 'application/json'); if (!A.saveFile) toast('Kopia planu pobrana'); }, import: pickFile, ics: () => { save('Atlas-kalendarz.ics', Plan.ics(P()), 'text/calendar'); if (!A.saveFile) toast('Kalendarz pobrany'); },
    window: () => open('Okno podróży', fg([fld('Najwcześniejszy wylot', 'a', P().window.from, { type: 'date', half: 1 }), fld('Najpóźniejszy powrót', 'b', P().window.to, { type: 'date', half: 1 }), hint('W tych granicach planer dobiera długość pobytów.')]), { submit: v => { if (!D.isIso(v.a) || !D.isIso(v.b) || v.b <= v.a) return 'Powrót musi być po wylocie.'; if (D.diff(v.a, v.b) > 400) return 'Okno może mieć najwyżej 400 dni.'; commit(p => { p.window = { from: v.a, to: v.b }; }); } }),
    sync: () => syncDlg(), rekey: () => { const r = Sync.cfg().repo; Sync.unlink(); syncDlg(); dlg.querySelector('[name=repo]').value = r; }, unsync: () => { Sync.unlink(); close(); render(); toast('Odłączono. Plan zostaje na tym urządzeniu'); }, syncnow: async () => { close(); await Sync.now(); toast(Sync.error ? Sync.error.message : 'Plan jest aktualny'); },
    demo: () => { Store.replace(Store.demo()); render(true); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const i = b.dataset.a.indexOf(':'), k = i < 0 ? b.dataset.a : b.dataset.a.slice(0, i); if (ACT[k]) { if (b.closest('form') && b.type === 'submit') e.preventDefault(); ACT[k](i < 0 ? undefined : b.dataset.a.slice(i + 1)); } });
  const live = e => { const k = e.target.dataset && e.target.dataset.f; if (!k) return; ui[k] = e.target.value; const l = document.getElementById('blist'), j = document.getElementById('jlist'); if (l) l.innerHTML = V.bookingList(ui); if (j) j.innerHTML = V.jobList(ui); };
  document.addEventListener('input', live); document.addEventListener('change', live);
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('main details')) ui.rules = e.target.open; }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.bigMap && !dlg.open) ACT.bigmap(); });
  // Drugie okno tej samej przeglądarki: nie nadpisuj nowszych zmian.
  addEventListener('storage', e => { if (e.key === 'atlas-plan' && e.newValue) { Store.load(); close(); render(); toast('Wczytano zmiany z innej karty'); } });
  Store.load(); render(); Sync.now();
  A.App = { ui, render, ACT };
})(window.Atlas);
