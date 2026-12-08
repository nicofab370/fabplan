/* FabPlan — passages de câble (passe-câbles / protège-câbles) : modules chaînés le long du câble, embouts,
   détection des croisements câble × circulation (allée, voie pompiers, véhicules…) et pose automatique.
   Dimensions et poids indicatifs (modèles courants) : vérifier la charge admissible chez le fournisseur. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const C = FP.catalog, G = FP.G, esc = FP.esc;
  const n3 = v => (Math.round(v * 1000) / 1000).toString();

  /* L = longueur d'un module (le long du câble), W = largeur (franchie par les roues / piétons) */
  const MODELS = {
    "Piéton 2 canaux": { L: 1, W: 0.3, H: 0.035, ch: 2, kg: 6, end: 0, endKg: 0, use: "Piétons, fauteuils", veh: false },
    "Moyen 3 canaux (véhicules légers)": { L: 0.9, W: 0.5, H: 0.055, ch: 3, kg: 16, end: 0.25, endKg: 4, use: "Piétons, véhicules légers", veh: true },
    "Lourd 5 canaux (camions)": { L: 0.9, W: 0.6, H: 0.07, ch: 5, kg: 22, end: 0.25, endKg: 6, use: "Camions, engins de secours", veh: true },
    "PMR 3 canaux (rampes douces)": { L: 0.9, W: 0.9, H: 0.05, ch: 3, kg: 20, end: 0.25, endKg: 5, use: "Cheminement PMR, poussettes", veh: false },
  };
  const DEF_MODEL = "Lourd 5 canaux (camions)";
  const VEH_USES = ["Voie pompiers / engins", "Circulation véhicules", "Voie de service"];
  const modelOf = p => MODELS[p.modele] || MODELS[DEF_MODEL];
  const isRamp = it => !!(it && C.by[it.type] && C.by[it.type].auto === "cableramp");
  const runLen = (p, m) => Math.max(1, Math.round(+p.modules || 1)) * m.L + (p.embouts && m.end ? 2 * m.end : 0);

  function autoSize(it) { const m = modelOf(it.props); it.w = +runLen(it.props, m).toFixed(3); it.h = m.W; }
  function fitToSize(it, w) {
    const m = modelOf(it.props), ends = it.props.embouts && m.end ? 2 * m.end : 0;
    it.props.modules = Math.max(1, Math.round((w - ends) / m.L));
    autoSize(it);
  }
  function quantities(it) {
    const m = modelOf(it.props), n = Math.max(1, Math.round(+it.props.modules || 1)), e = it.props.embouts && m.end ? 2 : 0;
    return { modules: n, ends: e, length: +(n * m.L).toFixed(3), weight: +(n * m.kg + e * m.endKg).toFixed(1), model: m };
  }
  function summary(it) {
    const q = quantities(it);
    return `${q.modules} module(s) ${esc(it.props.modele || DEF_MODEL)}${q.ends ? " + 2 embouts" : ""} · ${G.fmt(it.w, 2)} m · ≈ ${Math.round(q.weight)} kg`;
  }

  /* dessin vu de dessus (repère local : x = sens du câble) */
  function shape(it) {
    const m = modelOf(it.props), q = quantities(it), W = m.W, x0 = -it.w / 2, ends = q.ends ? m.end : 0;
    let s = "";
    const sw = Math.max(0.01, W * 0.03);
    for (let i = 0; i < q.modules; i++) {
      const x = x0 + ends + i * m.L;
      s += `<rect x="${n3(x + 0.005)}" y="${n3(-W / 2)}" width="${n3(m.L - 0.01)}" height="${n3(W)}" fill="#1f2937" stroke="#000" stroke-width="${n3(sw)}"/>`;
      // couvercle jaune + chevrons noirs (sens de franchissement)
      const lw = W * 0.5;
      s += `<rect x="${n3(x + 0.04)}" y="${n3(-lw / 2)}" width="${n3(m.L - 0.08)}" height="${n3(lw)}" fill="#facc15"/>`;
      const nc = Math.max(1, Math.round((m.L - 0.08) / (lw * 0.9)));
      for (let k = 0; k < nc; k++) {
        const cx = x + 0.04 + ((k + 0.5) * (m.L - 0.08)) / nc, a = Math.min(lw * 0.35, (m.L - 0.08) / nc / 2.2);
        s += `<path d="M${n3(cx - a)} ${n3(lw * 0.3)}L${n3(cx)} ${n3(-lw * 0.3)}L${n3(cx + a)} ${n3(lw * 0.3)}" fill="none" stroke="#111827" stroke-width="${n3(sw * 1.6)}"/>`;
      }
    }
    // canaux (traits le long du câble, sous le couvercle : visibles aux bords)
    for (let c = 0; c < m.ch; c++) {
      const y = -W / 2 + (W * (c + 0.5)) / m.ch;
      if (Math.abs(y) < W * 0.25) continue;
      s += `<line x1="${n3(x0 + ends)}" y1="${n3(y)}" x2="${n3(-x0 - ends)}" y2="${n3(y)}" stroke="#f59e0b" stroke-width="${n3(sw * 0.8)}" stroke-dasharray="${n3(W * 0.1)} ${n3(W * 0.06)}"/>`;
    }
    if (ends) [-1, 1].forEach(sx => {
      const xa = sx * (it.w / 2), xb = sx * (it.w / 2 - ends);
      s += `<path d="M${n3(xb)} ${n3(-W / 2)}L${n3(xa)} ${n3(-W * 0.3)}L${n3(xa)} ${n3(W * 0.3)}L${n3(xb)} ${n3(W / 2)}Z" fill="#facc15" stroke="#111827" stroke-width="${n3(sw)}"/>`;
    });
    if (it.id && FP.view && FP.view.opts.labels !== false) {
      const fs = Math.max(0.2, Math.min(0.45, W * 0.55));
      s += `<text class="lbl" x="0" y="${n3(-W / 2 - fs * 0.3)}" text-anchor="middle" font-size="${n3(fs)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="#92400e" stroke="#fff" stroke-width="${n3(fs * 0.2)}" paint-order="stroke">${esc((it.ref ? it.ref + " · " : "") + q.modules + "×" + G.fmt(m.L) + " m")}</text>`;
    }
    return s;
  }

  /* ---------- croisements câble × circulation ---------- */
  function inter(a, b, c, d) {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
  }
  const floor = it => !it.props || !it.props.pose || /sol/i.test(it.props.pose);
  /* liste des croisements { cable, band, p, ang (° du câble), len (longueur à couvrir), veh, pmr, ramp (passe-câble qui couvre) } */
  function crossings(items) {
    items = items || FP.store.doc.items;
    const vis = it => !FP.store.visible || FP.store.visible(it);
    const cables = items.filter(i => (C.by[i.type] || {}).kind === "cable" && floor(i) && vis(i));
    const bands = items.filter(i => (C.by[i.type] || {}).kind === "band" && vis(i));
    const ramps = items.filter(i => isRamp(i) && vis(i));
    const out = [];
    cables.forEach(cb => G.segs(cb.pts, false).forEach(([a, b]) => bands.forEach(bd => G.segs(bd.pts, bd.closed).forEach(([c, d]) => {
      const p = inter(a, b, c, d); if (!p) return;
      const ca = Math.atan2(b[1] - a[1], b[0] - a[0]), ba = Math.atan2(d[1] - c[1], d[0] - c[0]);
      const sin = Math.max(0.25, Math.abs(Math.sin(ca - ba))), lw = +bd.props.largeur || 1;
      const usage = bd.props.usage || "";
      const x = { cable: cb, band: bd, p, ang: (ca * 180) / Math.PI, len: lw / sin, veh: VEH_USES.includes(usage), pmr: /PMR/.test(usage) };
      x.ramp = ramps.find(r => covers(r, x)) || null;
      out.push(x);
    }))));
    return out;
  }
  /* un passe-câble couvre le croisement s'il est dessus, dans l'axe du câble et assez long */
  function covers(r, x) {
    const loc = G.toLocal ? G.toLocal(x.p, r) : null;
    if (!loc) return G.ptShape(x.p, G.outline(r)) < 0.3;
    const d = Math.abs((((r.rot || 0) - x.ang) % 180 + 180) % 180);
    const aligned = d < 25 || d > 155;
    return aligned && Math.abs(loc[1]) <= r.h / 2 + 0.3 && Math.abs(loc[0]) <= r.w / 2 + 0.3;
  }
  function modelFor(x) { return x.veh ? DEF_MODEL : x.pmr ? "PMR 3 canaux (rampes douces)" : "Piéton 2 canaux"; }
  /* pose un passe-câble sur chaque croisement non couvert ; renvoie les éléments créés */
  function placeMissing(filter) {
    const S = FP.store, made = [];
    crossings().filter(x => !x.ramp && (!filter || filter(x))).forEach(x => {
      // un passe-câble posé juste avant peut déjà couvrir ce croisement (câbles parallèles)
      if (made.some(r => covers(r, x))) return;
      const modele = modelFor(x), m = MODELS[modele], ends = m.end ? 2 * m.end : 0;
      const modules = Math.max(1, Math.ceil((x.len + 0.4 - ends) / m.L));
      const it = S.add("passeCable", x.p[0], x.p[1], { rot: +x.ang.toFixed(2), props: Object.assign({}, C.by.passeCable.defaults, { modele, modules, embouts: !!m.end }) });
      autoSize(it);
      made.push(it);
    });
    if (made.length) { S.sel = made.map(i => i.id); S.commit(); }
    return made;
  }

  /* ---------- catalogue ---------- */
  C.list.push({ type: "passeCable", name: "Passage de câble (passe-câble)", cat: "Électricité", layer: "elec", w: 5.9, h: 0.6, color: "#facc15", ref: "PC",
    shape: "cableramp", auto: "cableramp",
    props: [{ key: "nom", label: "Nom", type: "text" }, { key: "modele", label: "Modèle", type: "select", options: Object.keys(MODELS) }, { key: "modules", label: "Nombre de modules", type: "number", step: 1 }, { key: "embouts", label: "Embouts (rampes d'extrémité)", type: "checkbox" }],
    defaults: { nom: "", modele: DEF_MODEL, modules: 6, embouts: true } });
  C.by.passeCable = C.list[C.list.length - 1];
  C.SHAPES.cableramp = shape;
  const oAuto = C.autoSize, oFit = C.fitToSize, oQ = C.quantities, oSum = C.summary;
  C.autoSize = function (it) { return isRamp(it) ? autoSize(it) : oAuto.call(this, it); };
  C.fitToSize = function (it, w, h) { return isRamp(it) ? fitToSize(it, w, h) : oFit.call(this, it, w, h); };
  C.quantities = function (it) { return isRamp(it) ? quantities(it) : oQ.call(this, it); };
  C.summary = function (it) { return isRamp(it) ? summary(it) : oSum.call(this, it); };

  FP.cables = { MODELS, DEF_MODEL, crossings, covers, placeMissing, modelFor, isRamp, quantities };
  if (typeof module !== "undefined") module.exports = FP.cables;
})(typeof window !== "undefined" ? window : globalThis);
