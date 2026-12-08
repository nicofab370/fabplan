/* FabPlan — vue 3D (perspective, orbite) et vues orthogonales (dessus, face, côté, iso) pour le truss en hauteur.
   Rendu fil de fer sur <canvas> sans dépendance. En face / côté / dessus, glisser un truss le déplace
   (hauteur « bas du truss » comprise), avec accroche sur la grille de 5 cm et sur les niveaux des autres truss. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc;
  const $ = id => document.getElementById(id);
  const C = () => FP.catalog, T = () => FP.truss;
  const D2R = Math.PI / 180;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  /* plan (x, y vers le bas, z) -> repère direct X est, Y nord, Z haut */
  const W = p => [p[0], -p[1], p[2] || 0];

  const MODES = { "3d": "3D", iso: "Iso", top: "Dessus", face: "Face", side: "Côté" };
  /* hauteur indicative des autres éléments (contexte) */
  const LAYER_H = { structures: 1, batiment: 3, bars: 1.1, mobilier: 0.75, elec: 1.5, secu: 1, sanit: 2.3, ouvertures: 2.1, barrieres: 1.1 };
  function ctxHeight(it, d) {
    if ((d.auto === "cableramp" || d.ramp) && FP.cables) return FP.cables.modelOf(it).H;
    if (it.props && +it.props.hauteur > 0) return +it.props.hauteur;
    if (/tente|chapiteau|barnum|pagode/i.test(d.name)) return 3;
    if (d.kind === "wall") return 3;
    return LAYER_H[d.layer] || 0;
  }

  const V3 = (FP.view3d = {
    isOpen: false, mode: "3d", yaw: -60 * D2R, pitch: 28 * D2R, dist: 30, tgt: [0, 0, 2], zoom: 30, ctx: true,
    open(mode) {
      if (!this.el) this.build();
      this.isOpen = true; this.el.classList.remove("hidden");
      if (mode) this.setMode(mode, true);
      this.fit(); this.draw();
    },
    close() { this.isOpen = false; if (this.el) this.el.classList.add("hidden"); this.drag = null; },
    toggle() { this.isOpen ? this.close() : this.open(); },

    build() {
      const el = (this.el = document.createElement("div"));
      el.id = "v3d"; el.className = "hidden";
      el.innerHTML = `<div class="v3-bar">${Object.entries(MODES).map(([k, n]) => `<button data-m="${k}">${n}</button>`).join("")}
        <span class="sep"></span><button data-a="fit" title="Tout voir">⤢</button>
        <label class="chk"><input type="checkbox" data-a="ctx" checked> Contexte</label>
        <label class="chk"><input type="checkbox" data-a="only"> Truss seul</label>
        <span class="sep"></span><button data-a="export" title="Export structure : vues colorées + nomenclature">🏗 Export structure</button>
        <button data-a="close" class="x" title="Fermer la vue 3D (Échap)">✕</button></div>
        <canvas></canvas><div class="v3-sel"></div><div class="v3-leg"></div>
        <div class="v3-help"></div>`;
      $("stage").appendChild(el);
      this.cv = el.querySelector("canvas");
      el.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { this.setMode(b.dataset.m); });
      el.querySelector('[data-a="fit"]').onclick = () => { this.fit(); this.draw(); };
      el.querySelector('[data-a="ctx"]').onchange = e => { this.ctx = e.target.checked; this.draw(); };
      el.querySelector('[data-a="only"]').onchange = e => { this.only = e.target.checked; this.fit(); this.draw(); };
      el.querySelector('[data-a="export"]').onclick = () => FP.structure.open();
      el.querySelector('[data-a="close"]').onclick = () => this.close();
      const cv = this.cv;
      cv.addEventListener("pointerdown", e => this.down(e));
      cv.addEventListener("pointermove", e => this.move(e));
      cv.addEventListener("pointerup", e => this.up(e));
      cv.addEventListener("pointercancel", e => this.up(e));
      cv.addEventListener("contextmenu", e => e.preventDefault());
      cv.addEventListener("wheel", e => { e.preventDefault(); this.wheel(e); }, { passive: false });
      new ResizeObserver(() => this.isOpen && this.draw()).observe(el);
      S.on(() => { if (this.isOpen && !this.drag) this.draw(); });
      document.addEventListener("keydown", e => {
        if (!this.isOpen || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) return;
        if (e.key === "Escape") { this.close(); e.stopPropagation(); }
        const sel = this.selTruss();
        if (sel && (e.key === "PageUp" || e.key === "PageDown")) { e.preventDefault(); this.setZ(sel, (+sel.props.z || 0) + (e.key === "PageUp" ? 1 : -1) * (e.shiftKey ? 1 : 0.25)); }
      }, true);
      this.setMode(this.mode, true);
    },
    setMode(m, silent) {
      this.mode = m;
      if (m === "iso") { this.yaw = -45 * D2R; this.pitch = 35.264 * D2R; }
      this.el.querySelectorAll("[data-m]").forEach(b => b.classList.toggle("on", b.dataset.m === m));
      this.el.querySelector(".v3-help").textContent = m === "3d" || m === "iso"
        ? "Glisser = tourner · clic droit / Maj+glisser = déplacer · molette = zoom · clic = sélectionner"
        : "Glisser un truss = le déplacer (hauteur comprise, Alt = sans aimant) · glisser le fond = déplacer la vue · molette = zoom · PgUp/PgDn = monter / descendre";
      if (!silent) { this.fit(); this.draw(); }
    },
    selTruss() { const s = S.selected(); return s.length === 1 && T().isTruss(s[0]) ? s[0] : null; },
    setZ(it, z) { it.props.z = Math.max(0, +(+z).toFixed(3)); S.commit(); },

    /* ---------- caméra ---------- */
    basis() {
      if (this.mode === "top") return { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] };
      if (this.mode === "face") return { r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] };
      if (this.mode === "side") return { r: [0, 1, 0], u: [0, 0, 1], f: [-1, 0, 0] };
      const cp = Math.cos(this.pitch), f = norm([-cp * Math.cos(this.yaw), -cp * Math.sin(this.yaw), -Math.sin(this.pitch)]);
      const r = norm(cross(f, [0, 0, 1])); return { r, u: cross(r, f), f };
    },
    size() { return { w: this.cv.clientWidth || 800, h: this.cv.clientHeight || 500 }; },
    persp() { return this.mode === "3d"; },
    /* point plan -> écran [sx, sy, profondeur] (null si derrière la caméra) */
    proj(p) {
      const B = this.B, P = W(p), { w, h } = this.sz;
      const t = W(this.tgt);
      if (this.persp()) {
        const eye = [t[0] - B.f[0] * this.dist, t[1] - B.f[1] * this.dist, t[2] - B.f[2] * this.dist];
        const d = sub(P, eye), zc = dot(d, B.f);
        if (zc < 0.2) return null;
        const fo = h / (2 * Math.tan(25 * D2R));
        return [w / 2 + (fo * dot(d, B.r)) / zc, h / 2 - (fo * dot(d, B.u)) / zc, zc];
      }
      const d = sub(P, t);
      return [w / 2 + this.zoom * dot(d, B.r), h / 2 - this.zoom * dot(d, B.u), dot(d, B.f)];
    },
    scene() {
      const items = S.doc.items.filter(i => S.visible(i));
      const truss = items.filter(i => T().isTruss(i));
      return { truss, others: this.only ? [] : items.filter(i => !T().isTruss(i)) };
    },
    bounds() {
      const { truss, others } = this.scene(), pts = [];
      truss.forEach(it => T().worldParts(it).forEach(p => T().lines(p).c.forEach(s => pts.push(s[0], s[1]))));
      if (this.ctx) others.forEach(it => G.outline(it).pts.forEach(p => pts.push([p[0], p[1], 0])));
      if (!pts.length) pts.push([-10, -10, 0], [10, 10, 4]);
      const bb = { x0: Infinity, y0: Infinity, z0: 0, x1: -Infinity, y1: -Infinity, z1: 1 };
      pts.forEach(p => { bb.x0 = Math.min(bb.x0, p[0]); bb.x1 = Math.max(bb.x1, p[0]); bb.y0 = Math.min(bb.y0, p[1]); bb.y1 = Math.max(bb.y1, p[1]); bb.z1 = Math.max(bb.z1, p[2]); });
      return bb;
    },
    fit() {
      if (!this.cv) return;
      const bb = this.bounds(), { w, h } = this.size();
      this.tgt = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, bb.z1 / 2];
      const dx = bb.x1 - bb.x0, dy = bb.y1 - bb.y0, dz = bb.z1 - bb.z0;
      const ext = this.mode === "top" ? [dx, dy] : this.mode === "face" ? [dx, dz] : this.mode === "side" ? [dy, dz] : [Math.hypot(dx, dy), Math.hypot(Math.hypot(dx, dy) * 0.6, dz)];
      this.zoom = Math.max(2, Math.min(400, 0.85 * Math.min(w / Math.max(ext[0], 1), h / Math.max(ext[1], 1))));
      this.dist = Math.max(8, Math.hypot(dx, dy, dz) * 1.25);
    },

    /* ---------- rendu ---------- */
    draw() {
      if (!this.isOpen) return;
      const cv = this.cv, dpr = root.devicePixelRatio || 1, { w, h } = this.size();
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const g = cv.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
      this.B = this.basis(); this.sz = { w, h };
      this.hits = [];
      const P = p => this.proj(p);
      const seg = (a, b, col, lw, id) => {
        const A = P(a), B = P(b); if (!A || !B) return;
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
        if (id) this.hits.push([A, B, id]);
      };
      // grille au sol
      const bb = this.bounds(), span = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0, 10), step = span > 120 ? 10 : span > 40 ? 5 : 1;
      const gx0 = Math.floor((bb.x0 - 5) / step) * step, gx1 = Math.ceil((bb.x1 + 5) / step) * step, gy0 = Math.floor((bb.y0 - 5) / step) * step, gy1 = Math.ceil((bb.y1 + 5) / step) * step;
      if (this.mode !== "face" && this.mode !== "side") {
        for (let x = gx0; x <= gx1; x += step) seg([x, gy0, 0], [x, gy1, 0], x % (step * 5) ? "#e2e8f0" : "#cbd5e1", 1);
        for (let y = gy0; y <= gy1; y += step) seg([gx0, y, 0], [gx1, y, 0], y % (step * 5) ? "#e2e8f0" : "#cbd5e1", 1);
      } else {
        // sol + graduations de hauteur
        const o = this.tgt;
        const base = this.mode === "face" ? (x, z) => [x, o[1], z] : (y, z) => [o[0], y, z];
        const lo = this.mode === "face" ? gx0 : gy0, hi = this.mode === "face" ? gx1 : gy1;
        for (let z = 0; z <= Math.ceil(bb.z1 + 2); z += 1) seg(base(lo, z), base(hi, z), z ? "#eef2f7" : "#64748b", z ? 1 : 2);
        for (let v = lo; v <= hi; v += step) seg(base(v, 0), base(v, Math.ceil(bb.z1 + 2)), "#f1f5f9", 1);
        g.fillStyle = "#64748b"; g.font = "11px Arial";
        for (let z = 1; z <= Math.ceil(bb.z1 + 2); z++) { const q = P(base(lo, z)); if (q) g.fillText(`${z} m`, Math.max(4, q[0] + 4), q[1] - 3); }
      }
      const { truss, others } = this.scene(), sel = new Set(S.sel);
      // contexte : autres éléments extrudés à une hauteur indicative
      if (this.ctx) others.forEach(it => {
        const d = C().get(it.type); if (!d) return;
        const hh = ctxHeight(it, d), col = sel.has(it.id) ? "#0ea5e9" : "rgba(100,116,139,0.55)";
        const pts = it.pts ? it.pts : G.outline(it).pts, closed = it.pts ? (it.closed || d.kind === "zone") : true;
        if (d.kind === "dim" || d.kind === "line" || d.layer === "annot") return;
        const ring = closed ? pts.concat([pts[0]]) : pts;
        for (let i = 0; i < ring.length - 1; i++) {
          seg([ring[i][0], ring[i][1], 0], [ring[i + 1][0], ring[i + 1][1], 0], col, 1, it.id);
          if (hh) seg([ring[i][0], ring[i][1], hh], [ring[i + 1][0], ring[i + 1][1], hh], col, 1, it.id);
        }
        if (hh) pts.forEach(p => seg([p[0], p[1], 0], [p[0], p[1], hh], col, 1));
      });
      // truss : pièces triées de la plus lointaine à la plus proche
      const parts = [];
      truss.forEach(it => T().worldParts(it).forEach(p => parts.push(p)));
      const depthOf = p => { const c = p.k === "piece" || p.k === "leg" ? p.o.map((v, k) => v + p.u[k] * p.len / 2) : p.c; const q = P(c); return q ? q[2] : -1e9; };
      parts.map(p => [depthOf(p), p]).sort((a, b) => b[0] - a[0]).forEach(([, p]) => {
        const L = T().lines(p), isSel = sel.has(p.id), col = isSel ? "#0284c7" : p.col;
        // remplissage léger de l'emprise projetée
        const pp = []; L.c.forEach(s => s.forEach(q => { const r = P(q); if (r) pp.push(r); }));
        const hl = T().hull(pp.map(q => [q[0], q[1]]));
        if (hl.length > 2) { g.fillStyle = p.k === "cube" ? "rgba(17,24,39,0.75)" : p.k === "base" ? "rgba(120,53,15,0.25)" : hexA(p.col, isSel ? 0.35 : 0.18); g.beginPath(); hl.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill(); }
        L.d.forEach(s => seg(s[0], s[1], col, 1, p.id));
        L.c.forEach(s => seg(s[0], s[1], p.k === "cube" ? "#000" : col, isSel ? 2.6 : 1.8, p.id));
      });
      // cote de hauteur de l'élément sélectionné (vues face / côté)
      const st = this.selTruss();
      if (st && (this.mode === "face" || this.mode === "side")) {
        const z = +st.props.z || 0, c = G.center(st), A = P([c[0], c[1], 0]), B = P([c[0], c[1], z]);
        if (A && B && z > 0) { g.strokeStyle = "#dc2626"; g.setLineDash([4, 3]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(A[0] - 30, A[1]); g.lineTo(A[0] - 30, B[1]); g.stroke(); g.setLineDash([]); g.fillStyle = "#dc2626"; g.font = "bold 12px Arial"; g.fillText(`${G.fmt(z)} m`, A[0] - 26, (A[1] + B[1]) / 2); }
      }
      this.legend(parts); this.selPanel();
    },
    legend(parts) {
      const lens = [...new Set(parts.filter(p => p.k === "piece").map(p => p.len))].sort((a, b) => a - b);
      const ks = new Set(parts.map(p => p.k));
      this.el.querySelector(".v3-leg").innerHTML = !parts.length ? `<span class="muted">Aucun truss : ajoutez « Truss & levage » depuis la bibliothèque.</span>` :
        lens.map(l => `<span><i style="background:${T().colorOf(l)}"></i>${G.fmt(l)} m</span>`).join("") +
        (ks.has("cube") ? `<span><i style="background:${T().CUBE_COL}"></i>cube</span>` : "") + (ks.has("base") ? `<span><i style="background:${T().BASE_COL}"></i>embase</span>` : "");
    },
    selPanel() {
      const box = this.el.querySelector(".v3-sel"), it = this.selTruss();
      if (!it) { box.innerHTML = ""; box.className = "v3-sel"; return; }
      const d = C().get(it.type);
      box.className = "v3-sel on";
      box.innerHTML = `<b>${esc(it.props.nom || d.name)}</b> <span class="muted">${esc(it.ref || "")}</span><div class="muted">${esc(C().summary(it))}</div>
        <label>Bas du truss <button data-z="-0.25">−</button><input type="number" step="0.05" value="${+(+it.props.z || 0).toFixed(3)}"> m<button data-z="0.25">+</button></label>`;
      box.querySelectorAll("[data-z]").forEach(b => b.onclick = () => this.setZ(it, (+it.props.z || 0) + +b.dataset.z));
      box.querySelector("input").onchange = e => { const v = parseFloat(e.target.value); if (isFinite(v)) this.setZ(it, v); };
    },

    /* ---------- interaction ---------- */
    pick(sx, sy) {
      let best = null, bd = 9;
      (this.hits || []).forEach(([A, B, id]) => {
        const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((sx - A[0]) * dx + (sy - A[1]) * dy) / L2));
        const dd = Math.hypot(sx - A[0] - t * dx, sy - A[1] - t * dy);
        // les truss passent devant le contexte à distance égale
        const it = S.item(id), k = it && T().isTruss(it) ? dd - 2 : dd;
        if (k < bd) { bd = k; best = id; }
      });
      return best;
    },
    pos(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; },
    down(e) {
      const [sx, sy] = this.pos(e);
      try { this.cv.setPointerCapture(e.pointerId); } catch (_) { /* pointeur synthétique */ }
      const id = e.button === 0 ? this.pick(sx, sy) : null, it = id && S.item(id);
      const editable = it && T().isTruss(it) && ["top", "face", "side"].includes(this.mode) && !S.locked(it) && !e.shiftKey;
      if (id) { S.sel = [id]; S.emit("sel"); }
      if (editable) {
        this.drag = { k: "move", it, sx, sy, z: +it.props.z || 0, x: it.x, y: it.y, pts: it.pts && it.pts.map(p => p.slice()), moved: false };
      } else {
        if (!id && e.button === 0 && !e.shiftKey && S.sel.length) { S.sel = []; S.emit("sel"); }
        const orbit = e.button === 0 && !e.shiftKey && (this.mode === "3d" || this.mode === "iso");
        this.drag = { k: orbit ? "orbit" : "pan", sx, sy, yaw: this.yaw, pitch: this.pitch, tgt: this.tgt.slice() };
      }
      this.draw();
    },
    move(e) {
      const dr = this.drag; if (!dr) return;
      const [sx, sy] = this.pos(e), dx = sx - dr.sx, dy = sy - dr.sy;
      if (dr.k === "orbit") {
        this.yaw = dr.yaw - dx * 0.008; this.pitch = Math.max(-0.1, Math.min(1.55, dr.pitch + dy * 0.008));
      } else if (dr.k === "pan") {
        const k = this.persp() ? this.dist / (this.sz.h / (2 * Math.tan(25 * D2R))) : 1 / this.zoom, B = this.B;
        const m = [-dx * k * B.r[0] + dy * k * B.u[0], -dx * k * B.r[1] + dy * k * B.u[1], -dx * k * B.r[2] + dy * k * B.u[2]];
        // r, u sont exprimés en X est / Y nord : retour au repère plan (y vers le bas)
        this.tgt = [dr.tgt[0] + m[0], dr.tgt[1] - m[1], dr.tgt[2] + m[2]];
      } else if (dr.k === "move") {
        if (Math.hypot(dx, dy) < 3 && !dr.moved) return;
        dr.moved = true;
        const free = e.altKey, q = v => (free ? v : Math.round(v / 0.05) * 0.05);
        const it = dr.it, k = 1 / this.zoom;
        let mx = 0, my = 0, z = dr.z;
        if (this.mode === "top") { mx = q(dx * k); my = q(dy * k); }
        if (this.mode === "face") { mx = q(dx * k); z = dr.z - dy * k; }
        if (this.mode === "side") { my = q(-dx * k); z = dr.z - dy * k; }
        if (this.mode !== "top") z = free ? z : this.snapZ(it, z);
        it.props.z = Math.max(0, +z.toFixed(3));
        if (it.pts) it.pts = dr.pts.map(p => [+(p[0] + mx).toFixed(3), +(p[1] + my).toFixed(3)]);
        else { it.x = +(dr.x + mx).toFixed(3); it.y = +(dr.y + my).toFixed(3); }
        FP.view.render();
      }
      this.draw();
    },
    /* accroche verticale : grille 5 cm, dessus / dessous des autres truss, dessous de cube (niveau poutre) */
    snapZ(it, z) {
      const cand = [0];
      S.doc.items.filter(o => o !== it && T().isTruss(o) && S.visible(o)).forEach(o => {
        const info = T().build(o, true).info, b = info.b, z0 = +o.props.z || 0, top = info.top || z0;
        cand.push(z0, top);
        if (info.clear != null) cand.push(z0 + info.clear + 0.012);
        if (C().get(o.type).truss === "tower" && o.props.cube) cand.push(top - b);
      });
      const tol = 6 / this.zoom;
      let best = Math.round(z / 0.05) * 0.05, bd = tol;
      cand.forEach(c => { if (Math.abs(c - z) < bd) { bd = Math.abs(c - z); best = c; } });
      return best;
    },
    up() {
      const dr = this.drag; this.drag = null;
      if (dr && dr.k === "move" && dr.moved) S.commit();
      else if (dr && dr.k === "move") { S.emit("sel"); this.draw(); }
    },
    wheel(e) {
      const f = Math.exp(-e.deltaY * 0.0015);
      if (this.persp()) this.dist = Math.max(1, Math.min(5000, this.dist / f));
      else this.zoom = Math.max(1, Math.min(800, this.zoom * f));
      this.draw();
    },
  });
  function hexA(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return `rgba(100,116,139,${a})`;
    const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
})(typeof window !== "undefined" ? window : globalThis);
