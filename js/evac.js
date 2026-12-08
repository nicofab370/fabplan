/* FabPlan — évacuation entre zones public : zones imbriquées (dancefloor au milieu d'une zone public)
   et zones voisines. Une zone sans sorties suffisantes s'évacue par ses PASSAGES LIBRES (bord non barré
   par une barrière / un mur) vers la zone qui l'entoure ou une zone voisine qui a des sorties ;
   son effectif est alors ajouté à la charge de cette zone. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G;
  const C = () => FP.catalog;
  const PUBLIC = ["zonePublic", "salle"];
  const isExit = i => i.type === "issue" || i.type === "sortie" || ((i.type === "porte" || i.type === "porteSecours") && i.props && i.props.secours);
  const width = it => +(it.props && it.props.largeur) || (it.pts ? 0 : Math.max(it.w, it.h));
  const STEP = 0.2, NEAR = 0.25, BLOCK = 0.3, EXIT_NEAR = 3, FAR = 60;

  /* z entièrement dans p (sommets dedans ou sur le bord) */
  const within = (z, p) => z.pts.every(q => G.inside(q, p.pts) || G.ptShape(q, { pts: p.pts, closed: true }) < 0.05);

  function analyse(items, ro) {
    const all = items || FP.store.doc.items;
    ro = ro || FP.rules.opts(FP.store.doc);
    const zs = all.filter(i => PUBLIC.includes(i.type) && i.pts && i.pts.length > 2);
    const exits = all.filter(isExit);
    const blockers = all.filter(i => { const d = C().get(i.type) || {}; return (d.kind === "barrier" && !d.ramp) || d.kind === "wall"; }).map(i => ({ pts: i.pts, closed: !!i.closed }));
    // ouvertures dans les barrières (sorties / entrées posées sur la clôture) : le bord n'y est pas fermé
    const gaps = all.filter(i => { const d = C().get(i.type) || {}; return d.kind === "barrier" && !d.ramp; }).flatMap(b => C().openingsOf(b));
    const Z = new Map(zs.map(z => [z.id, { z, area: G.area(z.pts), q: C().quantities(z), children: [], parent: null, open: [], in: [], via: null, far: [] }]));
    const info = id => Z.get(id);
    // imbrication : parent = plus petite zone qui contient entièrement la zone
    zs.forEach(z => {
      const a = info(z.id).area;
      const ps = zs.filter(p => p !== z && info(p.id).area > a + 1e-6 && within(z, p)).sort((p, q) => info(p.id).area - info(q.id).area);
      if (ps[0]) { info(z.id).parent = ps[0]; info(ps[0].id).children.push(z); }
    });
    zs.forEach(z => {
      const o = info(z.id), dens = +z.props.densite || 0, imposed = +z.props.effectif || 0;
      const childArea = o.children.reduce((s, c) => s + info(c.id).area, 0);
      // effectif propre : la surface des zones intérieures n'est pas comptée deux fois
      o.own = imposed > 0 ? imposed : o.children.length ? Math.max(0, Math.floor((o.area - childArea) * dens + 1e-9)) : (o.q.capacity || 0);
      o.direct = exits.filter(e => G.ptShape(G.center(e), { pts: z.pts, closed: true }) <= EXIT_NEAR);
      // passages : bord libre (sans barrière ni mur) donnant sur la zone parente ou une zone voisine
      G.segs(z.pts, true).forEach(([a, b]) => {
        const L = G.dist(a, b), n = Math.max(1, Math.round(L / STEP)), st = L / n;
        let run = null;
        const flush = () => { if (run && run.w >= 0.3) o.open.push(run); run = null; };
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, s = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          let to = null;
          if (!blockers.some(bl => G.ptShape(s, bl) < BLOCK) || gaps.some(g => G.dist(s, [g.e.x, g.e.y]) <= g.w / 2 + 0.1)) {
            if (o.parent) to = o.parent;
            else to = zs.find(n2 => n2 !== z && !o.children.includes(n2) && G.ptShape(s, { pts: n2.pts, closed: true }) < NEAR) || null;
          }
          if (run && run.to === to && to) { run.w += st; run.b = s; continue; }
          flush();
          if (to) run = { to, w: st, a: s, b: s };
        }
        flush();
      });
    });
    // sorties « éloignées » : placées sur la clôture / le périmètre, pas collées à la zone. Une sortie qui n'est
    // à moins de 3 m d'aucune zone est rattachée à la zone public la plus proche (≤ FAR m) si le chemin
    // à vol d'oiseau ne traverse ni barrière ni mur (hors celui où la sortie est percée).
    const cut = (a, b, c, d) => {
      const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(den) < 1e-12) return null;
      const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
      return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
    };
    const nearestOn = (p, pts) => { let best = null, bd = Infinity; G.segs(pts, true).forEach(([a, b]) => { const q = G.projSeg(p, a, b), d = G.dist(p, q); if (d < bd) { bd = d; best = q; } }); return [best, bd]; };
    const assigned = new Set(zs.flatMap(z => info(z.id).direct));
    exits.filter(e => !assigned.has(e)).forEach(e => {
      const c = G.center(e), skip = Math.max(1.5, width(e) / 2 + 0.5);
      let best = null, bd = FAR;
      zs.forEach(z => {
        const [q, d] = nearestOn(c, z.pts);
        if (!q || d >= bd) return;
        const blocked = blockers.some(bl => G.segs(bl.pts, bl.closed).some(([a, b]) => { const x = cut(c, q, a, b); return x && G.dist(x, c) > skip; }));
        if (!blocked) { bd = d; best = { z, d, q }; }
      });
      if (best) { const o = info(best.z.id); o.direct.push(e); o.far.push({ e, d: best.d, q: best.q }); }
    });

    // charges : zones les plus profondes d'abord, puis celles qui ont le moins de sorties
    const depth = z => { let d = 0, p = info(z.id).parent; while (p) { d++; p = info(p.id).parent; } return d; };
    const order = zs.slice().sort((a, b) => depth(b) - depth(a) || info(a.id).direct.length - info(b.id).direct.length);
    zs.forEach(z => { info(z.id).load = info(z.id).own; });
    order.forEach(z => {
      const o = info(z.id), dw = o.direct.map(width);
      const dcap = dw.length ? FP.rules.exitCapacity(dw, ro).cap : 0;
      if (o.load <= dcap || !o.open.length) return;
      // évacuation par les passages : vers la zone parente, sinon la voisine au plus large passage (qui a des sorties)
      const byTo = new Map();
      o.open.forEach(r => byTo.set(r.to, (byTo.get(r.to) || 0) + r.w));
      let to = o.parent && byTo.has(o.parent) ? o.parent : null;
      if (!to) to = [...byTo.entries()].filter(([n]) => info(n.id).via !== z && (info(n.id).direct.length || info(n.id).parent)).sort((x, y) => y[1] - x[1]).map(x => x[0])[0] || null;
      if (!to) return;
      o.via = to;
      info(to.id).load += o.load;
      info(to.id).in.push(z);
    });
    // évaluation finale
    zs.forEach(z => {
      const o = info(z.id);
      o.passages = o.via ? o.open.filter(r => r.to === o.via) : [];
      o.widths = o.direct.map(width).concat(o.passages.map(r => r.w));
      o.ec = o.widths.length ? FP.rules.exitCapacity(o.widths, ro) : { cap: 0, byWidth: 0, byCount: 0, counted: 0, ignored: 0, rule: FP.rules.rule(ro) };
      o.passW = o.passages.reduce((s, r) => s + r.w, 0);
      o.openW = o.open.reduce((s, r) => s + r.w, 0);
      // sorties réellement atteignables (distance) : les siennes + celles des zones traversées
      const reach = o.direct.slice(); let v = o.via, guard = 0;
      while (v && guard++ < 10) { info(v.id).direct.forEach(e => reach.includes(e) || reach.push(e)); v = info(v.id).via || info(v.id).parent; }
      o.reach = reach;
    });
    return { zones: zs, info, own: z => (info(z.id) || {}).own };
  }

  /* zones public entièrement dans z (léger : pour l'étiquette du plan) et effectif propre */
  function nested(z, items) {
    if (!PUBLIC.includes(z.type) || !z.pts) return { kids: [], own: null };
    const kids = (items || FP.store.doc.items).filter(i => i !== z && PUBLIC.includes(i.type) && i.pts && i.pts.length > 2 && G.area(i.pts) < G.area(z.pts) && within(i, z));
    if (!kids.length || +z.props.effectif > 0) return { kids, own: null };
    // seules les zones directement intérieures (pas les petites-filles) sont retirées
    const direct = kids.filter(k => !kids.some(o => o !== k && G.area(o.pts) > G.area(k.pts) && within(k, o)));
    return { kids, own: Math.max(0, Math.floor((G.area(z.pts) - direct.reduce((s, k) => s + G.area(k.pts), 0)) * (+z.props.densite || 0) + 1e-9)) };
  }

  FP.evac = { analyse, nested, PUBLIC, isExit, width };
  if (typeof module !== "undefined") module.exports = FP.evac;
})(typeof window !== "undefined" ? window : globalThis);
