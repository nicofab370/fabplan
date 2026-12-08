/* FabPlan — remplissage d'un polygone par des chaises (rangs) ou des tables.
   On dessine la zone comme un polygone ; les rangs sont tracés dans une direction réglable (angle) et
   remplissent au maximum la forme : chaque rang prend toute la largeur libre, à la marge près.
   « Optimiser » essaie toutes les orientations et garde celle qui donne le plus de places. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const C = FP.catalog, G = FP.G, esc = FP.esc;
  const n3 = v => (Math.round(v * 1000) / 1000).toString();
  const rowName = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

  const isFill = it => !!(it && C.by[it.type] && C.by[it.type].kind === "fill");
  const rot = (p, c, a) => { const s = Math.sin(a), k = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [x * k - y * s, x * s + y * k]; };

  /* intervalles intérieurs au polygone sur la droite horizontale y (pair-impair) */
  function cutAt(P, y) {
    const xs = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((u, v) => u - v);
    const out = [];
    for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
    return out;
  }
  const inter = (A, B) => { const o = []; A.forEach(([a0, a1]) => B.forEach(([b0, b1]) => { const x0 = Math.max(a0, b0), x1 = Math.min(a1, b1); if (x1 > x0) o.push([x0, x1]); })); return o; };
  /* intervalles libres pour une bande horizontale [y0, y1] : exact, les bords sont linéaires entre les sommets */
  function bandFree(P, y0, y1) {
    const ys = [y0 + 1e-7, y1 - 1e-7].concat(P.map(p => p[1]).filter(y => y > y0 && y < y1));
    let free = null;
    for (const y of ys) { const c = cutAt(P, y); free = free ? inter(free, c) : c; if (!free.length) break; }
    return free || [];
  }

  /* allées dessinées (tracés « Allée / circulation », couloir d'évacuation…) qui traversent la zone :
     chaque tronçon devient un rectangle de la largeur libre, retiré du remplissage */
  function corridors(it) {
    const S = FP.store, items = S && S.doc ? S.doc.items : [];
    const bb = G.bbox(it.pts), out = [];
    items.forEach(b => {
      const d = C.by[b.type];
      if (!d || d.kind !== "band" || !b.pts || b.pts.length < 2 || (S.visible && !S.visible(b))) return;
      const hw = Math.max(0.1, +b.props.largeur || 1) / 2;
      G.segs(b.pts, b.closed).forEach(([a, c]) => {
        const L = G.dist(a, c); if (L < 1e-6) return;
        const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, nx = -uy * hw, ny = ux * hw;
        const q = [[a[0] + nx, a[1] + ny], [c[0] + nx, c[1] + ny], [c[0] - nx, c[1] - ny], [a[0] - nx, a[1] - ny]];
        const qb = G.bbox(q);
        if (qb.x1 < bb.x0 || qb.x0 > bb.x1 || qb.y1 < bb.y0 || qb.y0 > bb.y1) return;
        out.push({ id: b.id, q });
      });
    });
    return out;
  }
  /* étendue en x d'un quadrilatère convexe coupé par la bande horizontale [y0, y1] */
  function quadSpan(Q, y0, y1) {
    const clip = (P, keep, yb) => {
      const o = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], ka = keep(a[1]), kb = keep(b[1]);
        if (ka) o.push(a);
        if (ka !== kb) { const t = (yb - a[1]) / (b[1] - a[1]); o.push([a[0] + t * (b[0] - a[0]), yb]); }
      }
      return o;
    };
    let P = clip(Q, y => y >= y0, y0); if (P.length) P = clip(P, y => y <= y1, y1);
    if (!P.length) return null;
    const xs = P.map(p => p[0]);
    return [Math.min(...xs), Math.max(...xs)];
  }
  const minus = (I, [c0, c1]) => I.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]] : [[a, c0], [c1, b]].filter(([u, v]) => v - u > 1e-6)));

  /* gabarit : ce qu'on aligne le long d'un rang */
  function spec(it) {
    const p = it.props || {}, d = C.by[it.type];
    if (d.fill === "tables") {
      const c = C.tableCell(p);
      return { tables: true, cell: c, t: c.t, tw: c.tw, th: c.th, places: c.places, w: c.cw, h: c.chh, gapX: c.eL, pitch: c.chh + c.e, every: 0, aisle: 0, X: 0, XW: 0 };
    }
    const sl = Math.max(0.2, +p.siegeL || 0.45), sp = Math.max(0.2, +p.siegeP || 0.45);
    return { tables: false, w: sl, h: sp, gapX: Math.max(0, +p.esp || 0), pitch: Math.max(sp, +p.pasP || 0.9), every: Math.max(0, Math.round(+p.alleeN || 0)), aisle: Math.max(0, +p.alleeW || 0),
      X: Math.max(0, Math.round(+p.alleeX || 0)), XW: Math.max(0, +p.alleeXW || 0) };
  }

  /* places le long d'un intervalle libre de longueur L (allée tous les N sièges), centrées */
  function packRow(x0, x1, s) {
    const L = x1 - x0, xs = [];
    let x = 0, k = 0;
    while (x + s.w <= L + 1e-9) {
      xs.push(x + s.w / 2); k++;
      x += s.w + (s.every && k % s.every === 0 ? s.aisle : s.gapX);
    }
    if (!xs.length) return xs;
    const used = xs[xs.length - 1] + s.w / 2, off = x0 + (L - used) / 2;
    return xs.map(v => v + off);
  }

  /* implantation pour un angle et un décalage de départ donnés (repère local tourné, origine au centroïde) */
  function layoutAt(it, angDeg, phase, cor0) {
    const s = spec(it), m = Math.max(0, +(it.props || {}).marge || 0), c = G.centroid(it.pts), a = (-angDeg * Math.PI) / 180;
    const P = it.pts.map(p => rot(p, c, a)), bb = G.bbox(P);
    const cor = (cor0 || corridors(it)).map(k => k.q.map(p => rot(p, c, a)));
    const rows = [];
    let y = bb.y0 + m + s.h / 2 + phase * s.pitch, r = 0, count = 0;
    while (y + s.h / 2 + m <= bb.y1 + 1e-9) {
      // marge le long du bord de la zone, puis allées tracées (leur largeur libre suffit, sans marge)
      let free = bandFree(P, y - s.h / 2 - m, y + s.h / 2 + m).map(([x0, x1]) => [x0 + m, x1 - m]).filter(([x0, x1]) => x1 > x0);
      cor.forEach(Q => { const sp = quadSpan(Q, y - s.h / 2, y + s.h / 2); if (sp) free = minus(free, sp); });
      const xs = [];
      free.forEach(([x0, x1]) => xs.push(...packRow(x0, x1, s)));
      if (xs.length) { rows.push({ y, xs }); count += xs.length; r++; }
      y += s.pitch + (s.X && r > 0 && r % s.X === 0 && xs.length ? s.XW : 0);
    }
    return { s, c, ang: angDeg, phase, rows, count, seats: s.tables ? (s.t.standing ? 0 : count * s.places) : count };
  }
  const PHASES = [0, 0.2, 0.4, 0.6, 0.8];
  /* meilleur décalage des rangs pour l'angle choisi (le polygone est rempli au maximum) */
  function layout(it) {
    // la géométrie ne dépend que de l'angle modulo 180° ; au-delà, seules les chaises regardent de l'autre côté
    const ang0 = ((+(it.props || {}).angle || 0) % 360 + 360) % 360, ang = ang0 % 180;
    if (!it.pts || it.pts.length < 3) return { s: spec(it), c: [0, 0], ang, rows: [], count: 0, seats: 0 };
    const cor = corridors(it);
    const key = JSON.stringify([it.pts, it.props, it.type, cor]);
    if (it._fillKey === key && it._fill) return it._fill;
    let best = null;
    PHASES.forEach(ph => { const L = layoutAt(it, ang, ph, cor); if (!best || L.count > best.count) best = L; });
    best.flip = ang0 >= 180;
    best.aisles = [...new Set(cor.map(k => k.id))];
    Object.defineProperty(it, "_fill", { value: best, writable: true, configurable: true, enumerable: false });
    Object.defineProperty(it, "_fillKey", { value: key, writable: true, configurable: true, enumerable: false });
    return best;
  }
  /* angle qui donne le plus de places : 0 à 179° par pas de 1°, plus la direction de chaque côté du polygone */
  function optimise(it) {
    const cor = corridors(it);
    const cand = new Set();
    for (let a = 0; a < 180; a++) cand.add(a);
    G.segs(it.pts, true).forEach(([p, q]) => { const a = (((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI) % 180 + 180) % 180; cand.add(+a.toFixed(2)); });
    let best = null;
    cand.forEach(a => PHASES.forEach(ph => { const L = layoutAt(it, a, ph, cor); if (!best || L.count > best.count + 1e-9 || (L.count === best.count && Math.abs(a) < Math.abs(best.ang))) best = L; }));
    return best;
  }
  /* angle du plus long côté (rangs parallèles à ce côté, ex. face à une scène) */
  function longestSide(it) {
    let bl = -1, ang = 0;
    G.segs(it.pts, true).forEach(([p, q]) => { const l = G.dist(p, q); if (l > bl) { bl = l; ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI; } });
    return +((((ang % 180) + 180) % 180).toFixed(2));
  }

  /* points des places en coordonnées monde (pour 3D, export…) */
  function places(it) {
    const L = layout(it), a = (L.ang * Math.PI) / 180;
    const out = [];
    L.rows.forEach((r, i) => r.xs.forEach(x => { const p = rot([x, r.y], [0, 0], a); out.push({ x: L.c[0] + p[0], y: L.c[1] + p[1], rot: L.ang + (L.flip ? 180 : 0), row: L.flip ? L.rows.length - 1 - i : i }); }));
    return out;
  }

  /* ---------- dessin ---------- */
  function draw(it) {
    const L = layout(it), s = L.s, col = it.color, p = it.props || {};
    let out = `<path d="${C.pathD(it.pts, true)}" fill="${col}" fill-opacity="0.04" stroke="${col}" stroke-width="0.08" stroke-dasharray="0.4 0.25" stroke-linejoin="round"/>`;
    let g = "", ch = "", lbl = "";
    if (s.tables) {
      L.rows.forEach(r => r.xs.forEach(x => {
        const [a, b] = C.tableSvg(s.cell, x, r.y); g += a; ch += b;
      }));
      g = `<g fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="0.03">${g}</g><g fill="none" stroke="${col}" stroke-width="0.03">${ch}</g>`;
    } else {
      const many = L.count > 4000;
      L.rows.forEach((r, i) => {
        if (!many) r.xs.forEach(x => { g += `M${n3(x - s.w / 2 + 0.03)} ${n3(r.y - s.h / 2)}h${n3(s.w - 0.06)}v${n3(s.h)}h${n3(-(s.w - 0.06))}Z`; ch += `M${n3(x - s.w / 2 + 0.03)} ${n3(r.y + (L.flip ? -1 : 1) * (s.h / 2 - 0.04))}h${n3(s.w - 0.06)}`; });
        if (p.numeros !== false && L.rows.length > 1) {
          const nm = rowName(L.flip ? L.rows.length - 1 - i : i), fs = Math.min(0.45, s.h * 0.9), x0 = r.xs[0] - s.w / 2 - 0.15, x1 = r.xs[r.xs.length - 1] + s.w / 2 + 0.15;
          lbl += `<text x="${n3(x0)}" y="${n3(r.y + fs * 0.35)}" text-anchor="end" font-size="${n3(fs)}">${nm}</text><text x="${n3(x1)}" y="${n3(r.y + fs * 0.35)}" font-size="${n3(fs)}">${nm}</text>`;
        }
      });
      g = many ? "" : `<path d="${g}" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="0.02"/><path d="${ch}" fill="none" stroke="${col}" stroke-width="0.08"/>`;
      if (lbl) g += `<g class="lbl" font-family="Arial" font-weight="700" fill="${col}">${lbl}</g>`;
    }
    out += `<g transform="translate(${n3(L.c[0])},${n3(L.c[1])}) rotate(${n3(L.ang)})">${g}</g>`;
    if (it.id && (!FP.view || FP.view.opts.labels !== false)) {
      const area = G.area(it.pts), fs = Math.max(0.5, Math.min(1.4, Math.sqrt(area) * 0.06)), t = (p.nom ? p.nom + " · " : "") + (s.tables ? `${L.count} ${s.t.bench ? "sets brasserie" : "tables"} · ${L.seats} places` : `${L.count} places`);
      out += `<text class="lbl" x="${n3(L.c[0])}" y="${n3(L.c[1])}" text-anchor="middle" font-size="${n3(fs)}" font-weight="700" font-family="Arial,Helvetica,sans-serif" fill="#111" stroke="#fff" stroke-width="${n3(fs * 0.18)}" paint-order="stroke">${esc(t)}</text>`;
    }
    return out;
  }

  /* ---------- catalogue ---------- */
  const NUM = (key, label, step) => ({ key, label, type: "number", step: step || 1 });
  const common = [{ key: "nom", label: "Nom", type: "text" }, NUM("angle", "Orientation des rangs (°)", 1), NUM("marge", "Marge le long du bord (m)", 0.1)];
  const base = { cat: "Mobilier", layer: "mobilier", w: 1, h: 1, path: true, kind: "fill", closed: true, minPts: 3 };
  C.list.push(Object.assign({}, base, { type: "chairFill", name: "Chaises dans une zone (polygone)", color: "#475569", ref: "ZC", fill: "chairs",
    props: common.concat([NUM("siegeL", "Largeur d'un siège (m)", 0.01), NUM("esp", "Espace entre sièges (m)", 0.01), NUM("siegeP", "Profondeur d'un siège (m)", 0.01), NUM("pasP", "Pas entre rangs (m)", 0.05),
      NUM("alleeN", "Allée tous les N sièges (0 = non)"), NUM("alleeW", "Largeur de ces allées (m)", 0.1), NUM("alleeX", "Allée transversale tous les N rangs"), NUM("alleeXW", "Largeur allée transversale (m)", 0.1),
      { key: "numeros", label: "Lettres de rang", type: "checkbox" }]),
    defaults: { nom: "", angle: 0, marge: 0.5, siegeL: 0.45, esp: 0.05, siegeP: 0.45, pasP: 0.9, alleeN: 0, alleeW: 1.2, alleeX: 0, alleeXW: 1.2, numeros: true } }));
  C.by.chairFill = C.list[C.list.length - 1];
  C.list.push(Object.assign({}, base, { type: "tableFill", name: "Tables dans une zone (polygone)", color: "#64748b", ref: "ZT", fill: "tables",
    props: [common[0], { key: "table", label: "Type de table", type: "select", options: Object.keys(C.TABLES) }, ...C.TABLE_CUSTOM, NUM("places", "Places par table"), NUM("espace", "Espace entre rangées de tables (m)", 0.1), NUM("espaceL", "Espace entre tables dans une rangée (m)", 0.1), common[1], common[2]],
    defaults: { nom: "", angle: 0, marge: 0.5, table: "Ronde Ø1,8 (10 pl.)", tablePrec: "Ronde Ø1,8 (10 pl.)", tableForme: "Rectangle", tableL: 1.8, tableP: 0.8, places: 10, espace: 1.2, espaceL: 1.2 } }));
  C.by.tableFill = C.list[C.list.length - 1];
  // sets brasserie (table + 2 bancs) posés bout à bout en longues rangées, comme sous un chapiteau
  C.list.push(Object.assign({}, C.by.tableFill, { type: "brasserieFill", name: "Sets brasserie dans une zone (polygone)", color: "#78716c", ref: "ZB",
    defaults: Object.assign({}, C.by.tableFill.defaults, { table: "Set brasserie 2,2 × 0,5 (8 pl.)", tablePrec: "Set brasserie 2,2 × 0,5 (8 pl.)", places: 8, espace: 1.2, espaceL: 0.3 }) }));
  C.by.brasserieFill = C.list[C.list.length - 1];

  // allée tracée à la main dans les chaises / tables (même objet qu'une allée, largeur d'allée de salle)
  C.list.push(Object.assign({}, C.by.allee, { type: "alleeSieges", name: "Allée dans les chaises (tracé)", cat: "Mobilier", color: "#0891b2", ref: "AS",
    defaults: { nom: "", largeur: 1.2, usage: "Allée public", sens: "Aucun" } }));
  C.by.alleeSieges = C.list[C.list.length - 1];
  C.PATHS.fill = draw;
  const oQ = C.quantities, oSum = C.summary, oAuto = C.autoSize, oIcon = C.icon;
  C.quantities = function (it) {
    if (!isFill(it)) return oQ.call(this, it);
    const L = layout(it), q = { area: G.area(it.pts), length: G.length(it.pts, true), rows: L.rows.length, seats: L.seats };
    if (L.s.tables) { q.tables = L.count; if (L.s.t.standing) q.standing = L.count * L.s.places; if (L.s.t.bench) q.benches = 2 * L.count; }
    return q;
  };
  C.summary = function (it) {
    if (!isFill(it)) return oSum.call(this, it);
    const q = C.quantities(it);
    return (q.tables != null ? `${q.tables} ${q.benches ? "sets brasserie (" + q.tables + " tables + " + q.benches + " bancs)" : "tables"} · ${q.seats || q.standing || 0} places` : `${q.seats} places en ${q.rows} rangs`) + ` — ${G.fmt(q.area, 0)} m², rangs à ${G.fmt(+it.props.angle || 0, 0)}°`;
  };
  C.autoSize = function (it) { if (!isFill(it)) return oAuto.call(this, it); if (C.by[it.type].fill === "tables") C.syncTable(it.props); };
  C.icon = function (d, size) {
    if (!d || d.kind !== "fill") return oIcon.call(this, d, size);
    size = size || 34;
    const P = [[-1.7, -1.1], [1.5, -1.3], [1.8, 1.2], [-0.6, 1.3], [-1.6, 0.4]];
    let s = `<path d="${C.pathD(P, true)}" fill="${d.color}" fill-opacity="0.1" stroke="${d.color}" stroke-width="0.1" stroke-dasharray="0.3 0.15"/>`;
    if (d.type === "brasserieFill") for (let y = -0.85; y < 1.1; y += 0.6) for (let x = -1.35; x < 1.3; x += 1.35) s += `<rect x="${n3(x)}" y="${n3(y)}" width="1.25" height="0.16" fill="${d.color}"/><rect x="${n3(x)}" y="${n3(y - 0.13)}" width="1.25" height="0.07" fill="${d.color}" fill-opacity="0.6"/><rect x="${n3(x)}" y="${n3(y + 0.22)}" width="1.25" height="0.07" fill="${d.color}" fill-opacity="0.6"/>`;
    else for (let y = -0.8; y < 1; y += 0.55) for (let x = -1.3; x < 1.5; x += d.fill === "tables" ? 0.9 : 0.42) s += d.fill === "tables" ? `<circle cx="${n3(x + 0.3)}" cy="${n3(y + 0.1)}" r="0.2" fill="${d.color}"/>` : `<rect x="${n3(x)}" y="${n3(y)}" width="0.32" height="0.3" fill="${d.color}" fill-opacity="0.7"/>`;
    return `<svg viewBox="-2 -1.5 4 3" width="${size}" height="${size * 0.75}" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
  };

  /* changer le contenu d'une zone (chaises ↔ tables) en gardant le tracé, le nom, l'orientation et la marge */
  function setContent(it, type) {
    if (!C.by[type] || C.by[type].kind !== "fill" || it.type === type) return;
    const keep = { nom: it.props.nom, angle: it.props.angle, marge: it.props.marge };
    it.type = type;
    it.props = Object.assign(JSON.parse(JSON.stringify(C.by[type].defaults)), keep);
    if (C.by[type].fill === "tables") C.syncTable(it.props);
  }
  FP.fill = { isFill, setContent, corridors, layout, layoutAt, optimise, longestSide, places, bandFree };
  if (typeof module !== "undefined") module.exports = FP.fill;
})(typeof window !== "undefined" ? window : globalThis);
