// Mapa trasy w SVG. Rysuje się w pikselach kontenera, więc kropki i napisy mają stały rozmiar przy każdym powiększeniu.
window.Atlas = window.Atlas || {};
(function (A) {
  const SPAN = 348, CX = 38, CY = 7.6, KY = 1.12, Z = 8; // zakres długości geogr., środek, spłaszczenie, skala danych konturów
  const LABELS = [['AMERYKA|PÓŁNOCNA', -101, 41], ['EUROPA', 5, 43.5], ['AFRYKA', 17.5, 6.5], ['AZJA', 77, 54], ['AUSTRALIA', 139, -19.5], ['AMERYKA|POŁUDNIOWA', -58, -5.5]];
  const PIN = 'M12 0C5.9 0 1 4.9 1 11c0 7.6 9.4 17 10.3 17.9a1 1 0 0 0 1.4 0C13.6 28 23 18.6 23 11 23 4.9 18.1 0 12 0Z';
  const PLANE = 'M9 0 L2 -2 L-2 -8 L-4 -8 L-2 -1.6 L-6 -1.2 L-8 -3.5 L-9.5 -3.5 L-8.3 0 L-9.5 3.5 L-8 3.5 L-6 1.2 L-2 1.6 L-4 8 L-2 8 L2 2 Z';
  class RouteMap {
    constructor(el, onPick) {
      this.el = el; this.onPick = onPick; this.zoom = 1; this.px = 0; this.py = 0; this.sel = 0; this.big = false;
      el.innerHTML = '<svg class="map-svg" role="group" aria-label="Interaktywna mapa trasy"><g class="map-land"></g><g class="map-over"></g></svg>';
      this.svg = el.firstChild; this.land = this.svg.children[0]; this.over = this.svg.children[1];
      this.land.innerHTML = [-1, 0, 1].map(k => `<g transform="translate(${k * 360 * Z} 0)"><path class="land" d="${A.LAND}"/><path class="borders" d="${A.BORDERS}"/></g>`).join('');
      this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(el);
      const pts = new Map(); let pinch = 0;
      this.svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); this.moved = 0; });
      this.svg.addEventListener('pointermove', e => {
        const p = pts.get(e.pointerId); if (!p) return;
        if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.setZoom(this.zoom * d / pinch); pinch = d; this.moved = 99; return; }
        if (e.pointerType === 'touch' && this.zoom === 1 && !this.big) return;
        const dx = e.clientX - p[0], dy = e.clientY - p[1]; this.moved += Math.abs(dx) + Math.abs(dy);
        if (this.moved > 4) { this.px += dx; this.py += dy; pts.set(e.pointerId, [e.clientX, e.clientY]); if (!this.svg.hasPointerCapture(e.pointerId)) this.svg.setPointerCapture(e.pointerId); this.draw(); }
      });
      const up = e => { pts.delete(e.pointerId); pinch = 0; };
      this.svg.addEventListener('pointerup', up); this.svg.addEventListener('pointercancel', up);
      this.svg.addEventListener('wheel', e => { if (!this.big && !e.ctrlKey) return; e.preventDefault(); this.setZoom(this.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
      this.svg.addEventListener('click', e => { const t = e.target.closest('[data-si]'); if (t && !(this.moved > 4)) this.onPick(+t.dataset.si); });
      this.svg.addEventListener('keydown', e => { const t = e.target.closest('[data-si]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.onPick(+t.dataset.si); } });
    }
    destroy() { this.ro.disconnect(); }
    set(plan, sel) { this.points = A.Plan.points(plan); this.sel = sel; this.draw(); }
    setZoom(z) { z = Math.min(8, Math.max(1, z)); const k = z / this.zoom; this.px *= k; this.py *= k; this.zoom = z; if (z === 1) this.px = this.py = 0; this.draw(); }
    draw() {
      const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h || !this.points) return;
      const s = w / SPAN * this.zoom, world = 360 * s, maxY = Math.max(0, 165 * s / 2 - h / 2 + 40);
      this.py = Math.max(-maxY, Math.min(maxY, this.py)); if (this.zoom === 1) { this.px = Math.max(-w / 2, Math.min(w / 2, this.px)); } else this.px = ((this.px + world / 2) % world + world) % world - world / 2;
      const ox = w / 2 - CX * s + this.px, oy = h / 2 + CY * KY * s + this.py, X = lon => ox + lon * s, Y = lat => oy - lat * KY * s;
      this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      this.land.setAttribute('transform', `translate(${ox} ${oy}) scale(${s / Z})`);
      const P = this.points, f = n => n.toFixed(1); let lines = '', dots = '', planes = '', texts = '', top = '';
      const wide = w > 640;
      if (wide) for (const [t, lo, la] of LABELS) t.split('|').forEach((x, i, a) => { texts += `<text class="cont" x="${f(X(lo))}" y="${f(Y(la) + (i - (a.length - 1) / 2) * 19 + 4)}">${x}</text>`; });
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i]; let dx = b.x - a.x; if (dx > 180) dx -= 360; else if (dx < -180) dx += 360;
        const dy = (b.y - a.y) * KY, len = Math.hypot(dx, dy); if (len < 0.5) continue;
        const long = len > 45, north = dx > 0 && dy > 15 && dx > dy * 1.3; // długie odcinki wyginają się w prawo, poza tymi na północny wschód
        const side = long && !north ? 1 : -1, k = (len > 30 ? 0.13 : 0.2) * side;
        for (const o of (a.x + dx > 218 || a.x + dx < -142 || Math.abs(b.x - a.x) > 180) ? [0, a.x > 0 ? -360 : 360] : [0]) {
          const x1 = X(a.x + o), y1 = Y(a.y), x2 = X(a.x + dx + o), y2 = Y(b.y), mx = (x1 + x2) / 2 - (y2 - y1) * k * 2, my = (y1 + y2) / 2 + (x2 - x1) * k * 2;
          lines += `<path class="leg" d="M${f(x1)} ${f(y1)}Q${f(mx)} ${f(my)} ${f(x2)} ${f(y2)}"/>`;
          if (Math.hypot(x2 - x1, y2 - y1) > (wide ? 105 : 95)) {
            const t = o || Math.abs(b.x - a.x) > 180 ? 0.6 : 0.5, q = 1 - t, qx = q * q * x1 + 2 * q * t * mx + t * t * x2, qy = q * q * y1 + 2 * q * t * my + t * t * y2;
            const ang = Math.atan2(2 * q * (my - y1) + 2 * t * (y2 - my), 2 * q * (mx - x1) + 2 * t * (x2 - mx)) * 180 / Math.PI;
            planes += `<path class="plane" transform="translate(${f(qx)} ${f(qy)}) rotate(${f(ang)}) scale(.95)" d="${PLANE}"/>`;
          }
        }
      }
      const seen = new Set();
      P.forEach((p, i) => {
        const wrap = [0]; if (X(p.x) < 0) wrap.push(360); else if (X(p.x) > w) wrap.push(-360);
        for (const o of wrap) {
          const x = X(p.x + o), y = Y(p.y); if (x < -20 || x > w + 20) continue;
          if (p.home) { if (i) return; dots += `<circle class="dot" cx="${f(x)}" cy="${f(y)}" r="6"/>`; texts += `<text class="lab end" x="${f(x - 10)}" y="${f(y - 7)}">${A.esc(p.name)}</text>`; continue; }
          if (p.via) { const key = p.x + ',' + p.y; if (!seen.has(key)) dots += `<circle class="dot" cx="${f(x)}" cy="${f(y)}" r="6"/>`; continue; }
          const on = p.si === this.sel, nm = A.esc(p.name); seen.add(p.x + ',' + p.y);
          if (on) top += `<g class="pin" data-si="${p.si}" tabindex="0" role="button" aria-label="${nm}"><circle class="halo" cx="${f(x)}" cy="${f(y)}" r="13"/><path transform="translate(${f(x - 12)} ${f(y - 31)})" d="${PIN}"/><circle class="hole" cx="${f(x)}" cy="${f(y - 20)}" r="4.5"/><text class="lab" x="${f(x)}" y="${f(y + 20)}">${nm}</text></g>`;
          else dots += `<g data-si="${p.si}" tabindex="0" role="button" aria-label="${nm}"><title>${nm}</title><circle class="hit" cx="${f(x)}" cy="${f(y)}" r="14"/><circle class="dot" cx="${f(x)}" cy="${f(y)}" r="6"/></g>`;
        }
      });
      this.over.innerHTML = lines + texts + planes + dots + top;
    }
  }
  A.RouteMap = RouteMap;
})(window.Atlas);
