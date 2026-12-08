/* FabPlan — passages de câble (passe-câbles / protège-câbles).
   Se DESSINENT comme les barrières : clic par clic, en modules de longueur fixe (Alt = longueur libre),
   comptés automatiquement, avec embouts (rampes d'extrémité) aux deux bouts d'un tracé ouvert.
   Détection des croisements câble × circulation (allée, voie pompiers, véhicules…) et pose automatique.
   Dimensions et poids indicatifs (modèles courants) : vérifier la charge admissible chez le fournisseur. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const C = FP.catalog, G = FP.G, esc = FP.esc;
  const n3 = v => (Math.round(v * 1000) / 1000).toString();

  /* L = longueur d'un module (le long du câble), W = largeur (franchie par les roues / piétons) */
  const MODELS = {
    "Piéton 2 canaux": { type: "pcPieton", L: 1, W: 0.3, H: 0.035, ch: 2, kg: 6, end: 0, endKg: 0, use: "Piétons, fauteuils", veh: false },
    "Moyen 3 canaux (véhicules légers)": { type: "pcMoyen", L: 0.9, W: 0.5, H: 0.055, ch: 3, kg: 16, end: 0.25, endKg: 4, use: "Piétons, véhicules légers", veh: true },
    "Lourd 5 canaux (camions)": { type: "pcLourd", L: 0.9, W: 0.6, H: 0.07, ch: 5, kg: 22, end: 0.25, endKg: 6, use: "Camions, engins de secours", veh: true },
    "PMR 3 canaux (rampes douces)": { type: "pcPMR", L: 0.9, W: 0.9, H: 0.05, ch: 3, kg: 20, end: 0.25, endKg: 5, use: "Cheminement PMR, poussettes", veh: false },
  };
  const DEF_MODEL = "Lourd 5 canaux (camions)";
  const VEH_USES = ["Voie pompiers / engins", "Circulation véhicules", "Voie de service"];
  const BY_TYPE = {}; Object.entries(MODELS).forEach(([k, m]) => { m.name = k; BY_TYPE[m.type] = m; });
  const def = it => C.by[it.type] || {};
  const modelOf = it => (def(it).ramp ? BY_TYPE[it.type] : MODELS[(it.props || {}).modele] || MODELS[DEF_MODEL]);
  const isPointRamp = it => !!(it && def(it).auto === "cableramp");
  const isPathRamp = it => !!(it && def(it).ramp);
  const isRamp = it => isPointRamp(it) || isPathRamp(it);
  const hasEnds = (it, m) => !!(it.props && it.props.embouts && m.end);

  /* ---------- un module vu de dessus (repère local : x le long du câble, depuis x0, centré en y) ---------- */
  function moduleSvg(x0, len, m, ghost) {
    const W = m.W, sw = Math.max(0.01, W * 0.03), lw = W * 0.5;
    let s = `<rect x="${n3(x0 + 0.005)}" y="${n3(-W / 2)}" width="${n3(Math.max(0.02, len - 0.01))}" height="${n3(W)}" fill="#1f2937" fill-opacity="${ghost ? 0.45 : 1}" stroke="#000" stroke-width="${n3(sw)}" ${ghost ? `stroke-dasharray="${n3(W * 0.15)} ${n3(W * 0.1)}"` : ""}/>`;
    if (len < 0.12) return s;
    s += `<rect x="${n3(x0 + 0.04)}" y="${n3(-lw / 2)}" width="${n3(len - 0.08)}" height="${n3(lw)}" fill="#facc15" fill-opacity="${ghost ? 0.5 : 1}"/>`;
    const nc = Math.max(1, Math.round((len - 0.08) / (lw * 0.9)));
    for (let k = 0; k < nc; k++) {
      const cx = x0 + 0.04 + ((k + 0.5) * (len - 0.08)) / nc, a = Math.min(lw * 0.35, (len - 0.08) / nc / 2.2);
      s += `<path d="M${n3(cx - a)} ${n3(lw * 0.3)}L${n3(cx)} ${n3(-lw * 0.3)}L${n3(cx + a)} ${n3(lw * 0.3)}" fill="none" stroke="#111827" stroke-width="${n3(sw * 1.6)}"/>`;
    }
    for (let c = 0; c < m.ch; c++) {
      const y = -W / 2 + (W * (c + 0.5)) / m.ch;
      if (Math.abs(y) < W * 0.25) continue;
      s += `<line x1="${n3(x0)}" y1="${n3(y)}" x2="${n3(x0 + len)}" y2="${n3(y)}" stroke="#f59e0b" stroke-width="${n3(sw * 0.8)}"/>`;
    }
    return s;
  }
  /* embout : de x (bout du dernier module) vers l'extérieur dans le sens dir (±1) */
  function endSvg(x, dir, m) {
    const W = m.W, sw = Math.max(0.01, W * 0.03), xa = x + dir * m.end;
    return `<path d="M${n3(x)} ${n3(-W / 2)}L${n3(xa)} ${n3(-W * 0.3)}L${n3(xa)} ${n3(W * 0.3)}L${n3(x)} ${n3(W / 2)}Z" fill="#facc15" stroke="#111827" stroke-width="${n3(sw)}"/>`;
  }
  const txt = (t, fs, col) => `<text class="lbl" x="0" y="0" text-anchor="middle" font-size="${n3(fs)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${col}" stroke="#fff" stroke-width="${n3(fs * 0.2)}" paint-order="stroke">${esc(t)}</text>`;

  /* ---------- tracé (comme une barrière : éléments entiers, chevauchement si longueur libre) ---------- */
  function layout(it, m) {
    const out = [];
    G.segs(it.pts, it.closed).forEach(([a, b], i) => {
      const L = G.dist(a, b); if (L < 1e-6) return;
      const n = Math.max(1, Math.ceil(L / m.L - 0.005)), over = n * m.L - L > 0.005 ? n * m.L - L : 0;
      const starts = []; for (let k = 0; k < n; k++) starts.push(k === n - 1 && over && n > 1 ? L - m.L : k * m.L);
      out.push({ i, a, b, L, n, over, starts, ux: (b[0] - a[0]) / L, uy: (b[1] - a[1]) / L });
    });
    return out;
  }
  function drawPath(it) {
    const m = modelOf(it), lay = layout(it, m);
    let s = "";
    lay.forEach(({ a, b, L, n, over, starts, ux, uy }, si) => {
      const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
      let g = "";
      starts.forEach((st, k) => { g += moduleSvg(st, m.L, m, over && k === n - 1 && n > 1); });
      if (hasEnds(it, m) && !it.closed) {
        if (si === 0) g += endSvg(0, -1, m);
        if (si === lay.length - 1) g += endSvg(Math.max(L, m.L), 1, m);
      }
      s += `<g transform="translate(${n3(a[0])},${n3(a[1])}) rotate(${n3(ang)})">${g}</g>`;
      if (over) {
        const ok = !!it.props.chevauchement, x = a[0] + ux * (L - m.L / 2), y = a[1] + uy * (L - m.L / 2);
        s += `<g transform="translate(${n3(x)},${n3(y)})">${txt(`${ok ? "" : "⚠ "}chevauchement ${G.fmt(n * m.L - L)} m`, 0.3, ok ? "#d97706" : "#dc2626").replace('y="0"', `y="${n3(m.W / 2 + 0.4)}"`)}</g>`;
      }
    });
    // étiquette sur le plus long segment
    let best = null, bl = -1;
    lay.forEach(sg => { if (sg.L > bl) { bl = sg.L; best = sg; } });
    if (best && it.id && !/^ic/.test(it.id)) {
      const q = quantities(it); let ang = (Math.atan2(best.uy, best.ux) * 180) / Math.PI; if (ang > 90 || ang < -90) ang += 180;
      const fs = Math.max(0.22, Math.min(0.45, m.W * 0.6));
      s += `<g transform="translate(${n3((best.a[0] + best.b[0]) / 2)},${n3((best.a[1] + best.b[1]) / 2)}) rotate(${n3(ang)}) translate(0,${n3(-m.W / 2 - fs * 0.35)})">${txt(`${it.ref ? it.ref + " · " : ""}${q.units} × ${G.fmt(m.L)} m${q.ends ? " + 2 embouts" : ""}`, fs, "#92400e")}</g>`;
    }
    return s;
  }

  /* ---------- objet isolé (ancien format, conservé pour les plans existants) ---------- */
  function shapePoint(it) {
    const m = modelOf(it), n = Math.max(1, Math.round(+it.props.modules || 1)), ends = hasEnds(it, m) ? m.end : 0, x0 = -it.w / 2;
    let s = "";
    for (let i = 0; i < n; i++) s += moduleSvg(x0 + ends + i * m.L, m.L, m);
    if (ends) { s += endSvg(x0 + ends, -1, m) + endSvg(-x0 - ends, 1, m); }
    if (it.id && FP.view && FP.view.opts.labels !== false) s += `<g transform="translate(0,${n3(-m.W / 2 - 0.12)})">${txt((it.ref ? it.ref + " · " : "") + n + "×" + G.fmt(m.L) + " m", Math.max(0.2, Math.min(0.45, m.W * 0.55)), "#92400e")}</g>`;
    return s;
  }
  const runLen = (it, m) => Math.max(1, Math.round(+it.props.modules || 1)) * m.L + (hasEnds(it, m) ? 2 * m.end : 0);
  function autoSize(it) { const m = modelOf(it); it.w = +runLen(it, m).toFixed(3); it.h = m.W; }
  function fitToSize(it, w) { const m = modelOf(it); it.props.modules = Math.max(1, Math.round((w - (hasEnds(it, m) ? 2 * m.end : 0)) / m.L)); autoSize(it); }

  /* ---------- quantités ---------- */
  let oQ;
  function quantities(it) {
    const m = modelOf(it);
    if (isPathRamp(it)) {
      const q = oQ.call(C, it), e = hasEnds(it, m) && !it.closed ? 2 : 0;
      return Object.assign(q, { modules: q.units, ends: e, weight: +(q.units * m.kg + e * m.endKg).toFixed(1), model: m, span: q.length + (e ? 2 * m.end : 0) });
    }
    const n = Math.max(1, Math.round(+it.props.modules || 1)), e = hasEnds(it, m) ? 2 : 0;
    return { modules: n, units: n, ends: e, length: +(n * m.L).toFixed(3), weight: +(n * m.kg + e * m.endKg).toFixed(1), model: m, span: it.w };
  }
  function summary(it) {
    const q = quantities(it), m = q.model;
    return `${q.modules} module(s) de ${G.fmt(m.L)} m${q.ends ? " + 2 embouts" : ""} · ${G.fmt(q.span, 2)} m · ≈ ${Math.round(q.weight)} kg` + (q.overlaps && q.overlaps.length ? ` — ${q.overlaps.length} chevauchement(s)` : "");
  }

  /* ---------- croisements câble × circulation ---------- */
  function inter(a, b, c, d) {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
  }
  const floor = it => !it.props || !it.props.pose || /sol/i.test(it.props.pose);
  const aligned = (a1, a2) => { const d = Math.abs((((a1 - a2) % 180) + 180) % 180); return d < 25 || d > 155; };
  /* longueur posée qui couvre le croisement x (0 si le passe-câble ne le couvre pas) */
  function coverSpan(r, x) {
    const m = modelOf(r);
    if (isPathRamp(r)) {
      let best = 0;
      G.segs(r.pts, r.closed).forEach(([a, b], i, all) => {
        const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        if (!aligned(ang, x.ang) || G.ptSeg(x.p, a, b) > m.W / 2 + 0.3) return;
        // longueur droite couverte : ce segment + embouts aux bouts du tracé
        let L = G.dist(a, b);
        if (hasEnds(r, m) && !r.closed) { if (i === 0) L += m.end; if (i === all.length - 1) L += m.end; }
        best = Math.max(best, L);
      });
      return best;
    }
    const loc = G.toLocal(x.p, r);
    return aligned(r.rot || 0, x.ang) && Math.abs(loc[1]) <= r.h / 2 + 0.3 && Math.abs(loc[0]) <= r.w / 2 + 0.3 ? r.w : 0;
  }
  const covers = (r, x) => coverSpan(r, x) > 0;
  /* croisements { cable, band, p, ang (° du câble), len (à couvrir), veh, pmr, ramp, span, model } */
  function crossings(items) {
    items = items || FP.store.doc.items;
    const vis = it => !FP.store.visible || FP.store.visible(it);
    const cables = items.filter(i => def(i).kind === "cable" && floor(i) && vis(i));
    const bands = items.filter(i => def(i).kind === "band" && vis(i));
    const ramps = items.filter(i => isRamp(i) && vis(i));
    const out = [];
    cables.forEach(cb => G.segs(cb.pts, false).forEach(([a, b]) => bands.forEach(bd => G.segs(bd.pts, bd.closed).forEach(([c, d]) => {
      const p = inter(a, b, c, d); if (!p) return;
      const ca = Math.atan2(b[1] - a[1], b[0] - a[0]), ba = Math.atan2(d[1] - c[1], d[0] - c[0]);
      const sin = Math.max(0.25, Math.abs(Math.sin(ca - ba))), usage = bd.props.usage || "";
      const x = { cable: cb, band: bd, p, ang: (ca * 180) / Math.PI, len: (+bd.props.largeur || 1) / sin, veh: VEH_USES.includes(usage), pmr: /PMR/.test(usage) };
      let span = 0; x.ramp = null;
      ramps.forEach(r => { const s = coverSpan(r, x); if (s > span) { span = s; x.ramp = r; } });
      x.span = span; x.model = x.ramp ? modelOf(x.ramp) : null;
      out.push(x);
    }))));
    return out;
  }
  function modelFor(x) { return x.veh ? DEF_MODEL : x.pmr ? "PMR 3 canaux (rampes douces)" : "Piéton 2 canaux"; }
  /* pose un tracé de passe-câble sur chaque croisement non couvert ; renvoie les tracés créés */
  function placeMissing(filter) {
    const S = FP.store, made = [];
    crossings().filter(x => !x.ramp && (!filter || filter(x))).forEach(x => {
      if (made.some(r => covers(r, x))) return; // câbles parallèles : déjà couvert
      const m = MODELS[modelFor(x)], ends = m.end ? 2 * m.end : 0;
      const n = Math.max(1, Math.ceil((x.len + 0.4 - ends) / m.L)), half = (n * m.L) / 2, a = (x.ang * Math.PI) / 180;
      const pts = [[x.p[0] - Math.cos(a) * half, x.p[1] - Math.sin(a) * half], [x.p[0] + Math.cos(a) * half, x.p[1] + Math.sin(a) * half]];
      const it = S.add(m.type, 0, 0, { pts: pts.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]), closed: false, props: Object.assign({}, C.by[m.type].defaults) });
      made.push(it);
    });
    if (made.length) { S.sel = made.map(i => i.id); S.commit(); }
    return made;
  }

  /* ---------- catalogue ---------- */
  const cat = "Passages de câble (tracé)";
  Object.values(MODELS).forEach(m => {
    const d = { type: m.type, name: `Passe-câble ${/^[A-Z][a-zé]/.test(m.name) ? m.name.charAt(0).toLowerCase() + m.name.slice(1) : m.name}`, cat, layer: "elec", w: 1, h: 1, color: "#facc15", ref: "PC",
      path: true, kind: "barrier", ramp: true, fixed: true, module: m.L, unit: "modules", minPts: 2, H: m.H,
      props: [{ key: "nom", label: "Nom", type: "text" }, { key: "embouts", label: "Embouts (rampes d'extrémité)", type: "checkbox" }, { key: "chevauchement", label: "Chevauchement autorisé", type: "checkbox" }],
      defaults: { nom: "", embouts: !!m.end, chevauchement: false } };
    C.list.push(d); C.by[d.type] = d;
  });
  // objet isolé : plans existants uniquement (le tracé le remplace dans la bibliothèque)
  C.list.push({ type: "passeCable", name: "Passage de câble (objet)", cat: "Électricité", layer: "elec", w: 5.9, h: 0.6, color: "#facc15", ref: "PC", hidden: true,
    shape: "cableramp", auto: "cableramp",
    props: [{ key: "nom", label: "Nom", type: "text" }, { key: "modele", label: "Modèle", type: "select", options: Object.keys(MODELS) }, { key: "modules", label: "Nombre de modules", type: "number", step: 1 }, { key: "embouts", label: "Embouts (rampes d'extrémité)", type: "checkbox" }],
    defaults: { nom: "", modele: DEF_MODEL, modules: 6, embouts: true } });
  C.by.passeCable = C.list[C.list.length - 1];
  C.SHAPES.cableramp = shapePoint;
  const oBarrier = C.PATHS.barrier;
  C.PATHS.barrier = function (it, d) { return d.ramp ? drawPath(it, d) : oBarrier.call(this, it, d); };
  const oAuto = C.autoSize, oFit = C.fitToSize, oSum = C.summary;
  oQ = C.quantities;
  C.autoSize = function (it) { return isPointRamp(it) ? autoSize(it) : oAuto.call(this, it); };
  C.fitToSize = function (it, w, h) { return isPointRamp(it) ? fitToSize(it, w, h) : oFit.call(this, it, w, h); };
  C.quantities = function (it) { return isRamp(it) ? quantities(it) : oQ.call(this, it); };
  C.summary = function (it) { return isRamp(it) ? summary(it) : oSum.call(this, it); };

  FP.cables = { MODELS, DEF_MODEL, crossings, covers, coverSpan, placeMissing, modelFor, isRamp, isPathRamp, quantities, modelOf };
  if (typeof module !== "undefined") module.exports = FP.cables;
})(typeof window !== "undefined" ? window : globalThis);
