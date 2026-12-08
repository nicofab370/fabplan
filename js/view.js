/* FabPlan — rendu SVG : vue (zoom/pan), grille, fonds, objets, cartes, poignées. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc;
  const $ = id => document.getElementById(id);

  const V = (FP.view = {
    x: 0, y: 0, s: 8,             // écran = monde * s + (x, y) ; s = px par mètre
    opts: { grid: true, snap: true, labels: true, cards: true, stroke: 1, strokeZoom: true },
    /* épaisseur des traits à l'écran : réglage utilisateur × facteur de zoom.
       Les épaisseurs sont en mètres : sans correction, un trait grossit avec le zoom. En mode « suivant le zoom »,
       au-delà de 1:190 (20 px/m) les traits s'affinent (∝ zoom^-0,6). Les exports PDF / PNG ne sont pas concernés,
       ni les largeurs physiques (bande d'un chemin, d'une allée, d'une voie, épaisseur d'un mur). */
    strokeK() {
      const z = this.opts.strokeZoom && this.s > 20 ? Math.pow(20 / this.s, 0.6) : 1;
      return Math.max(0.05, (+this.opts.stroke || 1) * z);
    },
    thin(svg, k) {
      if (Math.abs(k - 1) < 1e-3) return svg;
      // les largeurs physiques (chemins, allées, voies, murs : data-realw) gardent leur largeur réelle en mètres
      const sw = t => t.replace(/stroke-width="([0-9.eE+-]+)"/g, (m, v) => `stroke-width="${+(+v * k).toPrecision(4)}"`);
      return svg.replace(/<[^>]*stroke-width="[^>]*>/g, t => (t.includes("data-realw") ? t : sw(t)));
    },
    overlay: "",                  // markup temporaire de l'outil courant (écran)

    init() {
      this.svg = $("svg");
      this.gWorld = $("world"); this.gBg = $("g-bg"); this.gGrid = $("g-grid");
      this.gItems = $("g-items"); this.gCards = $("g-cards"); this.gUi = $("g-ui");
      new ResizeObserver(() => this.render()).observe(this.svg);
      S.on(() => this.render());
    },
    size() { const r = this.svg.getBoundingClientRect(); return { w: r.width || 800, h: r.height || 600 }; },
    toWorld(sx, sy) { return [(sx - this.x) / this.s, (sy - this.y) / this.s]; },
    toScreen(wx, wy) { return [wx * this.s + this.x, wy * this.s + this.y]; },
    /* échelle écran approx. 1:N (96 dpi) */
    ratio() { return Math.round(3779.53 / this.s); },
    setRatio(N) { const { w, h } = this.size(); this.zoomAt(w / 2, h / 2, 3779.53 / N / this.s); },
    zoomAt(sx, sy, f) {
      const [wx, wy] = this.toWorld(sx, sy);
      this.s = Math.max(0.05, Math.min(800, this.s * f));
      this.x = sx - wx * this.s; this.y = sy - wy * this.s;
      this.render();
    },
    fit(bounds) {
      let b = bounds;
      if (!b) {
        const pts = [];
        S.doc.items.filter(i => S.visible(i)).forEach(it => G.outline(it).pts.forEach(p => pts.push(p)));
        S.doc.backgrounds.filter(b => b.kind === "image").forEach(bg => { pts.push([bg.x - bg.w / 2, bg.y - bg.h / 2], [bg.x + bg.w / 2, bg.y + bg.h / 2]); });
        b = pts.length ? G.bbox(pts) : { x0: -50, y0: -35, x1: 50, y1: 35 };
      }
      const { w, h } = this.size();
      const bw = Math.max(5, b.x1 - b.x0), bh = Math.max(5, b.y1 - b.y0);
      this.s = Math.min((w - 60) / bw, (h - 60) / bh);
      this.x = w / 2 - ((b.x0 + b.x1) / 2) * this.s;
      this.y = h / 2 - ((b.y0 + b.y1) / 2) * this.s;
      this.render();
    },

    /* ---------- rendu ---------- */
    render() {
      if (!this.svg) return;
      cancelAnimationFrame(this._raf);
      this._raf = requestAnimationFrame(() => this.draw());
    },
    draw() {
      this.gWorld.setAttribute("transform", `translate(${this.x},${this.y}) scale(${this.s})`);
      this.svg.classList.toggle("nolabels", !this.opts.labels);
      if (FP.bg) FP.bg.update(this.gBg, this);
      this.drawGrid();
      this.gItems.innerHTML = this.itemsMarkup(true);
      this.gCards.innerHTML = this.opts.cards ? FP.cards.markup(this.ordered()) : "";
      this.drawUi();
      this.drawStatus();
    },
    ordered() {
      const order = FP.catalog.LAYERS.map(l => l.id);
      return S.doc.items.filter(i => S.visible(i)).map((it, k) => ({ it, k }))
        .sort((a, b) => (order.indexOf(a.it.layer) - order.indexOf(b.it.layer)) || a.k - b.k).map(o => o.it);
    },
    itemsMarkup(interactive, filter) {
      let out = "";
      const hw = Math.max(0.6, 10 / this.s), k = interactive ? this.strokeK() : 1;
      this.ordered().filter(filter || (() => true)).forEach(it => {
        const d = FP.catalog.get(it.type);
        if (!d) return;
        let hit = "";
        if (interactive) {
          if (it.pts) {
            hit = d.kind === "zone" || d.kind === "fill"
              ? `<path d="${FP.catalog.pathD(it.pts, true)}" fill="transparent" stroke="transparent" stroke-width="${hw}"/>`
              : `<path d="${FP.catalog.pathD(it.pts, it.closed)}" fill="none" stroke="transparent" stroke-width="${Math.max(hw, d.kind === "band" ? +it.props.largeur || 0 : 0)}"/>`;
          } else {
            const kk = FP.catalog.visK(it);
            const w = Math.max(it.w * kk, hw), h = Math.max(it.h * kk, hw);
            hit = `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="transparent" transform="translate(${it.x},${it.y}) rotate(${it.rot || 0})"/>`;
          }
        }
        let ref = "";
        if (it.ref && !it.pts && d.shape !== "text") {
          const fs = Math.max(0.22, Math.min(0.7, Math.max(it.w, it.h) * 0.12));
          let [rx, ry] = G.rotate([it.x + it.w / 2, it.y + it.h / 2 + fs * 1.05], [it.x, it.y], it.rot || 0);
          if (it.lbl) { rx += +it.lbl.dx || 0; ry += +it.lbl.dy || 0; } // la référence suit le texte déplacé
          ref = `<text class="lbl ref" x="${rx.toFixed(2)}" y="${ry.toFixed(2)}" text-anchor="end" font-size="${fs.toFixed(2)}" font-family="Arial,Helvetica,sans-serif" fill="#334155">${esc(it.ref)}</text>`;
        }
        const body = interactive ? this.thin(FP.catalog.draw(it), k) : FP.catalog.draw(it);
        out += `<g class="it${S.locked(it) ? " locked" : ""}" data-id="${it.id}">${body}${ref}${hit}</g>`;
      });
      // références officielles des coins de truss (jonctions fusionnées entre éléments), écran et exports
      if (FP.truss && !filter) { const tr = this.ordered().filter(FP.truss.isTruss); if (tr.length) out += `<g class="coinrefs">${FP.truss.jointSvg(tr, interactive ? 11 / this.s : 0)}</g>`; } // ≥ 11 px à l'écran
      return out;
    },

    drawGrid() {
      if (!this.opts.grid) { this.gGrid.innerHTML = ""; return; }
      const { w, h } = this.size();
      const [x0, y0] = this.toWorld(0, 0), [x1, y1] = this.toWorld(w, h);
      const steps = [0.5, 1, 5, 10, 50, 100, 500];
      const minor = steps.find(s => s * this.s >= 12) || 1000;
      const major = minor * (minor === 0.5 ? 2 : minor === 1 || minor === 10 || minor === 100 ? 10 : 5);
      let d1 = "", d2 = "";
      for (let x = Math.floor(x0 / minor) * minor; x <= x1; x += minor) { const m = Math.abs(x / major - Math.round(x / major)) < 1e-6; (m ? (d2 += `M${x} ${y0}V${y1}`) : (d1 += `M${x} ${y0}V${y1}`)); }
      for (let y = Math.floor(y0 / minor) * minor; y <= y1; y += minor) { const m = Math.abs(y / major - Math.round(y / major)) < 1e-6; (m ? (d2 += `M${x0} ${y}H${x1}`) : (d1 += `M${x0} ${y}H${x1}`)); }
      const px = 1 / this.s;
      this.gGrid.innerHTML = `<path d="${d1}" stroke="#94a3b8" stroke-opacity="0.25" stroke-width="${px}"/><path d="${d2}" stroke="#64748b" stroke-opacity="0.45" stroke-width="${px}"/>` +
        `<path d="M-1 0H1M0 -1V1" stroke="#0ea5e9" stroke-width="${2 * px}"/>`;
    },

    /* sélection, poignées, prévisualisation outil (repère écran) */
    drawUi() {
      let out = "";
      const T = FP.tools, ebg = T && T.tool === "bgmove" && FP.bg.get(T.bgId);
      if (ebg && ebg.kind === "image") {
        const sp = T.bgCorners(ebg).map(p => this.toScreen(p[0], p[1]));
        out += `<path d="M${sp.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L")}Z" fill="none" stroke="#f97316" stroke-width="2" stroke-dasharray="8 4" pointer-events="none"/>`;
        sp.forEach((p, i) => { out += `<rect class="hdl" data-h="bgscale" data-i="${i}" x="${p[0] - 7}" y="${p[1] - 7}" width="14" height="14" fill="#fff" stroke="#f97316" stroke-width="2.5" style="cursor:nwse-resize"/>`; });
        const top = [(sp[0][0] + sp[1][0]) / 2, (sp[0][1] + sp[1][1]) / 2], c = this.toScreen(ebg.x, ebg.y);
        const L = Math.hypot(top[0] - c[0], top[1] - c[1]) || 1, rp = [top[0] + ((top[0] - c[0]) / L) * 30, top[1] + ((top[1] - c[1]) / L) * 30];
        out += `<line x1="${top[0]}" y1="${top[1]}" x2="${rp[0]}" y2="${rp[1]}" stroke="#f97316" stroke-width="2"/><circle class="hdl" data-h="bgrot" cx="${rp[0]}" cy="${rp[1]}" r="9" fill="#fff" stroke="#f97316" stroke-width="2.5" style="cursor:grab"/>`;
        out += `<path d="M${c[0] - 8} ${c[1]}H${c[0] + 8}M${c[0]} ${c[1] - 8}V${c[1] + 8}" stroke="#f97316" stroke-width="2" pointer-events="none"/>`;
      }
      const sel = S.selected();
      sel.forEach(it => {
        const o = G.visOutline(it);
        const sp = o.pts.map(p => this.toScreen(p[0], p[1]));
        const d = sp.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("") + (o.closed ? "Z" : "");
        out += `<path d="${d}" fill="none" stroke="#0ea5e9" stroke-width="2" stroke-dasharray="6 3" pointer-events="none"/>`;
        if (sel.length !== 1 || S.locked(it)) return;
        // zone public sélectionnée : passages libres (vert) vers la zone par laquelle elle s'évacue
        if (FP.evac && FP.evac.PUBLIC.includes(it.type)) {
          const o = FP.evac.analyse().info(it.id);
          if (o) o.open.forEach(r => {
            const a = this.toScreen(r.a[0], r.a[1]), b = this.toScreen(r.b[0], r.b[1]), used = o.via === r.to;
            out += `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}" stroke="${used ? "#16a34a" : "#86efac"}" stroke-width="7" stroke-linecap="round" stroke-opacity="0.75" pointer-events="none"/>`;
          });
          // sorties éloignées rattachées : chemin en pointillé vert
          if (o) o.far.forEach(f => {
            const a = this.toScreen(f.q[0], f.q[1]), b = this.toScreen(f.e.x, f.e.y);
            out += `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}" stroke="#16a34a" stroke-width="2.5" stroke-dasharray="8 5" pointer-events="none"/><circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="9" fill="none" stroke="#16a34a" stroke-width="2.5" pointer-events="none"/>`;
          });
        }
        if (it.pts) {
          const hv = FP.tools && FP.tools.hotV && FP.tools.hotV.id === it.id ? FP.tools.hotV.i : -1;
          sp.forEach((p, i) => { out += `<rect class="hdl" data-h="vertex" data-i="${i}" x="${p[0] - 5}" y="${p[1] - 5}" width="10" height="10" fill="${i === hv ? "#0ea5e9" : "#fff"}" stroke="#0ea5e9" stroke-width="2"><title>Glisser pour déplacer · clic droit, Alt+clic ou Suppr pour supprimer le point</title></rect>`; });
          G.segs(sp, o.closed).forEach(([a, b], i) => {
            if (G.dist(a, b) < 30) return;
            out += `<circle class="hdl" data-h="mid" data-i="${i}" cx="${(a[0] + b[0]) / 2}" cy="${(a[1] + b[1]) / 2}" r="4.5" fill="#0ea5e9" fill-opacity="0.5" stroke="#fff"/>`;
          });
        } else {
          sp.forEach((p, i) => { out += `<rect class="hdl" data-h="corner" data-i="${i}" x="${p[0] - 5}" y="${p[1] - 5}" width="10" height="10" fill="#fff" stroke="#0ea5e9" stroke-width="2"/>`; });
          const top = [(sp[0][0] + sp[1][0]) / 2, (sp[0][1] + sp[1][1]) / 2];
          const c = this.toScreen(it.x, it.y);
          const L = Math.hypot(top[0] - c[0], top[1] - c[1]) || 1;
          const rp = [top[0] + ((top[0] - c[0]) / L) * 24, top[1] + ((top[1] - c[1]) / L) * 24];
          out += `<line x1="${top[0]}" y1="${top[1]}" x2="${rp[0]}" y2="${rp[1]}" stroke="#0ea5e9" stroke-width="1.5"/><circle class="hdl" data-h="rotate" cx="${rp[0]}" cy="${rp[1]}" r="7" fill="#fff" stroke="#0ea5e9" stroke-width="2"/>`;
          // cotes de l'objet
          const lab = (a, b, t) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 50 ? `<text x="${m[0]}" y="${m[1] - 8}" class="dimtxt" text-anchor="middle">${t}</text>` : ""; };
          out += lab(sp[2], sp[3], G.fmt(it.w) + " m") + lab(sp[1], sp[2], G.fmt(it.h) + " m");
        }
      });
      this.gUi.innerHTML = out + this.overlay;
    },
    drawStatus() {
      $("st-scale").textContent = `Échelle écran ≈ 1:${this.ratio()}`;
      const sel = $("scale-select");
      if (sel && document.activeElement !== sel) sel.value = "";
      if (sel) sel.options[0].textContent = "1:" + this.ratio();
      $("st-count").textContent = S.doc.items.length + " élément" + (S.doc.items.length > 1 ? "s" : "");
      // barre d'échelle
      const target = 120 / this.s;
      const nice = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(n => n >= target) || 1000;
      const px = nice * this.s;
      $("scalebar").innerHTML = `<div class="bar" style="width:${px}px"><span></span><span></span></div><div class="lab">${G.fmt(nice)} m</div>`;
    },
  });

  /* ---------- cartes indicatives ---------- */
  FP.cards = {
    ensure(it) {
      if (!it.card) {
        const bb = G.itemBBox(it), c = G.center(it);
        it.card = { on: true, title: it.ref || (FP.catalog.get(it.type) || {}).name || "", text: "", color: "#0f172a", dx: (bb.x1 - c[0]) + 4, dy: -((c[1] - bb.y0) + 4), size: 0 };
      }
      return it.card;
    },
    markup(items, fsDefault) {
      let out = "";
      items.forEach(it => {
        const c = it.card;
        if (!c || !c.on || (!c.title && !c.text)) return;
        const fs = +c.size || fsDefault || S.doc.cardSize || 0.8;
        const lines = String(c.text || "").split("\n").filter(l => l.trim() !== "");
        const pad = fs * 0.5;
        const w = Math.max(String(c.title || "").length * 1.08, ...lines.map(l => l.length), 6) * fs * 0.55 + pad * 2;
        const head = c.title ? fs * 1.55 : 0;
        const h = head + (lines.length ? lines.length * fs * 1.3 + pad * 1.2 : 0);
        const o = G.center(it);
        const cx = o[0] + (+c.dx || 0), cy = o[1] + (+c.dy || 0);
        const bx = cx - w / 2, by = cy - h / 2;
        const ax = Math.max(bx, Math.min(bx + w, o[0])), ay = Math.max(by, Math.min(by + h, o[1]));
        const col = c.color || "#0f172a";
        let g = `<line x1="${o[0]}" y1="${o[1]}" x2="${ax}" y2="${ay}" stroke="${col}" stroke-width="${fs * 0.08}"/><circle cx="${o[0]}" cy="${o[1]}" r="${fs * 0.2}" fill="${col}"/>` +
          `<rect x="${bx}" y="${by}" width="${w}" height="${h}" rx="${fs * 0.25}" fill="#fff" stroke="${col}" stroke-width="${fs * 0.08}"/>`;
        if (c.title) g += `<path d="M${bx} ${by + head}V${by + fs * 0.25}q0 ${-fs * 0.25} ${fs * 0.25} ${-fs * 0.25}H${bx + w - fs * 0.25}q${fs * 0.25} 0 ${fs * 0.25} ${fs * 0.25}V${by + head}Z" fill="${col}"/><text x="${bx + pad}" y="${by + head * 0.7}" font-size="${fs}" font-weight="700" fill="#fff" font-family="Arial,Helvetica,sans-serif">${esc(c.title)}</text>`;
        lines.forEach((l, i) => { g += `<text x="${bx + pad}" y="${by + head + pad * 0.5 + fs * 1.05 + i * fs * 1.3}" font-size="${fs * 0.9}" fill="#0f172a" font-family="Arial,Helvetica,sans-serif">${esc(l)}</text>`; });
        out += `<g class="card" data-card="${it.id}">${g}</g>`;
      });
      return out;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
