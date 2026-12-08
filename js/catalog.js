/* FabPlan — catalogue des éléments (dimensions réelles en mètres) et leur dessin SVG.
   Éléments "objet" : centrés en (x,y), largeur w, profondeur h, rotation rot, dessinés en repère local.
   Éléments "tracé" (path) : liste de sommets monde `pts` (barrières auto, zones, allées, câbles, cotes). */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G;
  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  FP.esc = esc;
  const n3 = v => (Math.round(v * 1000) / 1000).toString();

  const LAYERS = [
    { id: "zones", name: "Périmètres & zones", color: "#3b82f6" },
    { id: "batiment", name: "Bâtiment (murs, poteaux, escaliers)", color: "#1f2937" },
    { id: "ouvertures", name: "Portes & fenêtres", color: "#92400e" },
    { id: "acces", name: "Accès & circulations", color: "#0891b2" },
    { id: "structures", name: "Scènes & structures", color: "#7c3aed" },
    { id: "bars", name: "Bars & restauration", color: "#db2777" },
    { id: "mobilier", name: "Mobilier", color: "#64748b" },
    { id: "barrieres", name: "Barrières", color: "#ea580c" },
    { id: "elec", name: "Électricité & éclairage", color: "#ca8a04" },
    { id: "secu", name: "Sécurité & secours", color: "#16a34a" },
    { id: "sanit", name: "Sanitaires, eau & déchets", color: "#0284c7" },
    { id: "annot", name: "Cotes & annotations", color: "#334155" },
  ];

  /* ---------- dessins d'objets (repère local) ---------- */
  function label(it, txt, size, color) {
    if (!txt) return "";
    const fs = size || Math.max(0.25, Math.min(it.h * 0.32, (it.w / Math.max(3, txt.length)) * 1.5, 2.2));
    // texte toujours lisible : retourné quand l'objet est tourné « tête en bas » (90° < rot ≤ 270°)
    const r = (((+it.rot || 0) % 360) + 360) % 360;
    let tr = r > 90.5 && r <= 270.5 ? "rotate(180)" : "";
    // texte déplacé à la souris : décalage it.lbl (m, repère du plan) ramené dans le repère de l'objet
    if (it.lbl && it.type && (it.lbl.dx || it.lbl.dy)) {
      const k = (FP.catalog && FP.catalog.visK(it)) || 1, a = (-(+it.rot || 0) * Math.PI) / 180;
      tr = `translate(${n3((it.lbl.dx * Math.cos(a) - it.lbl.dy * Math.sin(a)) / k)},${n3((it.lbl.dx * Math.sin(a) + it.lbl.dy * Math.cos(a)) / k)}) ` + tr;
    }
    const up = tr ? ` transform="${tr.trim()}"` : "";
    return `<text${up} x="0" y="${n3(fs * 0.35)}" text-anchor="middle" font-size="${n3(fs)}" font-weight="700" font-family="Arial,Helvetica,sans-serif" fill="${color || "#111"}">${esc(txt)}</text>`;
  }
  function rect(it, o = {}) {
    const w = it.w, h = it.h;
    return `<rect x="${n3(-w / 2)}" y="${n3(-h / 2)}" width="${n3(w)}" height="${n3(h)}" rx="${o.rx || 0}" fill="${o.fill || it.color}" fill-opacity="${o.op != null ? o.op : 0.3}" stroke="${o.stroke || it.color}" stroke-width="${o.sw || Math.max(0.05, Math.min(w, h) * 0.03)}" ${o.dash ? `stroke-dasharray="${o.dash}"` : ""}/>`;
  }
  function cross(it) {
    const w = it.w / 2, h = it.h / 2, sw = Math.max(0.04, Math.min(it.w, it.h) * 0.012);
    return `<path d="M${-w} ${-h}L${w} ${h}M${w} ${-h}L${-w} ${h}" stroke="${it.color}" stroke-width="${n3(sw)}" fill="none"/>`;
  }

  /* ---------- gradins / chaises : implantation paramétrique ---------- */
  const rowName = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const SEAT_DEF = { places: 20, rangs: 10, siegeL: 0.45, esp: 0.05, siegeP: 0.45, pasP: 0.9, alleeC: 1.2, alleeN: 0, alleeW: 1, alleeX: 0, alleeXW: 1.2, quinconce: false, numeros: true };
  function seatLayout(it) {
    const p = Object.assign({}, SEAT_DEF, it.props || {});
    const n = Math.max(1, Math.round(+p.places || 1)), R = Math.max(1, Math.round(+p.rangs || 1));
    const sl = Math.max(0.2, +p.siegeL || 0.45), es = Math.max(0, +p.esp || 0), sp = Math.max(0.2, +p.siegeP || 0.45), pas = Math.max(sp, +p.pasP || 0.9);
    const half = +p.alleeC > 0 && n > 1 ? Math.floor(n / 2) : 0, N = Math.round(+p.alleeN || 0), X = Math.round(+p.alleeX || 0);
    // positions le long d'un rang + tronçons entre allées
    const xs = [], segs = []; let x = 0, seg = 0;
    for (let i = 0; i < n; i++) {
      xs.push(x + sl / 2); seg++;
      if (i === n - 1) break;
      const j = half && i >= half ? i - half : i;
      if (half && i === half - 1) { x += sl + +p.alleeC; segs.push(seg); seg = 0; }
      else if (N > 0 && (j + 1) % N === 0) { x += sl + +p.alleeW; segs.push(seg); seg = 0; }
      else x += sl + es;
    }
    segs.push(seg);
    const W = x + sl, ys = []; let y = 0;
    for (let r = 0; r < R; r++) { ys.push(y + sp / 2); if (r < R - 1) y += pas + (X > 0 && (r + 1) % X === 0 ? +p.alleeXW : 0); }
    const H = y + sp, stag = p.quinconce ? (sl + es) / 2 : 0;
    return { p, n, R, xs, ys, W: W + stag, H, sl, sp, segs, maxSeg: Math.max(...segs), passage: pas - sp, count: n * R, stag };
  }
  /* tables : grille de tables + chaises autour */
  const TABLES = {
    "Ronde Ø1,5 (8 pl.)": { round: 1.5, places: 8 }, "Ronde Ø1,8 (10 pl.)": { round: 1.8, places: 10 },
    "Rectangle 1,8 × 0,75 (6 pl.)": { w: 1.8, h: 0.75, places: 6 }, "Rectangle 1,8 × 0,75 (8 pl., bouts)": { w: 1.8, h: 0.75, places: 8 },
    "Set brasserie 2,2 × 0,5 (8 pl.)": { w: 2.2, h: 0.5, places: 8, bench: true }, "Set brasserie 2,2 × 0,7 large (10 pl.)": { w: 2.2, h: 0.7, places: 10, bench: true },
    "Set brasserie 2,0 × 0,5 (8 pl.)": { w: 2.0, h: 0.5, places: 8, bench: true }, "Set brasserie 1,8 × 0,5 (6 pl.)": { w: 1.8, h: 0.5, places: 6, bench: true }, "Mange-debout Ø0,8 (4 pl.)": { round: 0.8, places: 4, standing: true },
    "Ronde Ø1,2 (6 pl.)": { round: 1.2, places: 6 }, "Ronde Ø2,1 (12 pl.)": { round: 2.1, places: 12 },
    "Carrée 0,8 × 0,8 (4 pl.)": { w: 0.8, h: 0.8, places: 4 }, "Carrée 1,2 × 1,2 (8 pl.)": { w: 1.2, h: 1.2, places: 8 },
    "Rectangle 1,2 × 0,8 (4 pl.)": { w: 1.2, h: 0.8, places: 4 }, "Rectangle 2,4 × 0,8 (10 pl., bouts)": { w: 2.4, h: 0.8, places: 10 },
    "Table pliante 1,8 × 0,45 (3 pl., un côté)": { w: 1.8, h: 0.45, places: 3, oneSide: true }, "Mange-debout Ø0,6 (2 pl.)": { round: 0.6, places: 2, standing: true },
    "Sur mesure": { custom: true },
  };
  /* table choisie ; « Sur mesure » = forme et dimensions saisies, places calculées au périmètre (≈ 0,6 m par convive) */
  function tableOf(p) {
    const t = TABLES[p.table] || TABLES["Ronde Ø1,8 (10 pl.)"];
    if (!t.custom) return t;
    const L = Math.max(0.4, +p.tableL || 1.8), P = Math.max(0.4, +p.tableP || 0.8);
    if (p.tableForme === "Ronde") return { round: L, places: Math.max(2, Math.floor((Math.PI * (L + 0.56)) / 0.65)), custom: true };
    return { w: Math.max(L, P), h: Math.min(L, P), places: Math.max(2, 2 * Math.floor(Math.max(L, P) / 0.6)), custom: true };
  }
  /* changement de table : le nombre de places reprend celui du nouveau modèle */
  function syncTable(p) {
    const key = p.table === "Sur mesure" ? [p.table, p.tableForme, p.tableL, p.tableP].join("|") : p.table;
    if (p.tablePrec !== undefined && p.tablePrec !== key) {
      const t = tableOf(p), was = TABLES[p.tablePrec] || {};
      p.places = t.places;
      // sets brasserie : posés bout à bout dans le rang ; retour aux tables : même espace partout
      if (t.bench && !was.bench) p.espaceL = 0.3;
      else if (!t.bench && was.bench) p.espaceL = +p.espace || 0;
    }
    p.tablePrec = key;
  }
  /* set brasserie : banc de 0,25 m de profondeur à 0,15 m de la table, de chaque côté, sur toute la longueur */
  const BENCH = { gap: 0.15, d: 0.25 };
  /* emprise d'une table + ses assises : chaises (0,55 m tout autour) ou bancs (devant / derrière seulement) */
  function tableCell(p) {
    const t = tableOf(p), tw = t.round || t.w, th = t.round || t.h;
    const chx = t.standing || t.bench ? 0 : 0.55, chy = t.standing ? 0 : t.bench ? BENCH.gap + BENCH.d : 0.55;
    const e = Math.max(0, +p.espace || 0), eL = p.espaceL === "" || p.espaceL == null || !isFinite(+p.espaceL) ? e : Math.max(0, +p.espaceL);
    return { t, tw, th, cw: tw + 2 * chx, chh: th + 2 * chy, e, eL, places: Math.max(0, Math.round(+p.places || t.places)) };
  }
  /* dessin d'une table centrée en (cx, cy) : [table + bancs (remplis), chaises (contour)] */
  function tableSvg(c, cx, cy) {
    const { t, tw, th } = c;
    let tab = t.round ? `<circle cx="${n3(cx)}" cy="${n3(cy)}" r="${n3(tw / 2)}"/>` : `<rect x="${n3(cx - tw / 2)}" y="${n3(cy - th / 2)}" width="${n3(tw)}" height="${n3(th)}"/>`, ch = "";
    if (t.bench) [-1, 1].forEach(sg => { tab += `<rect x="${n3(cx - tw / 2)}" y="${n3(cy + sg * (th / 2 + BENCH.gap) - (sg < 0 ? BENCH.d : 0))}" width="${n3(tw)}" height="${n3(BENCH.d)}" fill-opacity="0.6"/>`; });
    else if (!t.standing) seatsAround(t, tw, th, c.places).forEach(([sx, sy, a]) => { ch += `<rect x="-0.21" y="-0.2" width="0.42" height="0.4" transform="translate(${n3(cx + sx)},${n3(cy + sy)}) rotate(${n3(a)})"/>`; });
    return [tab, ch];
  }
  function tableLayout(it) {
    const p = it.props || {}, c = tableCell(p), t = c.t, tw = c.tw, th = c.th;
    const cw = c.cw, chh = c.chh, e = c.e, eL = c.eL;
    const C = Math.max(1, Math.round(+p.colonnes || 1)), R = Math.max(1, Math.round(+p.rangees || 1));
    const places = c.places;
    return { t, tw, th, cw, chh, C, R, places, W: C * cw + (C - 1) * eL, H: R * chh + (R - 1) * e, e, eL, count: C * R, seats: C * R * places, cell: c };
  }
  function seatsAround(t, tw, th, n) {
    const out = [];
    if (t.oneSide) { for (let i = 0; i < n; i++) out.push([-tw / 2 + (i + 0.5) * (tw / n), th / 2 + 0.28, 180]); return out; }
    if (t.round) { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI - Math.PI / 2; out.push([Math.cos(a) * (tw / 2 + 0.28), Math.sin(a) * (tw / 2 + 0.28), (a * 180) / Math.PI + 90]); } return out; }
    const ends = n % 2 === 0 && n > 6 ? 2 : 0, side = Math.ceil((n - ends) / 2);
    for (let i = 0; i < side; i++) { const x = -tw / 2 + (i + 0.5) * (tw / side); out.push([x, -th / 2 - 0.28, 0]); if (out.length < n - ends) out.push([x, th / 2 + 0.28, 180]); }
    if (ends) { out.push([-tw / 2 - 0.28, 0, 270]); out.push([tw / 2 + 0.28, 0, 90]); }
    return out.slice(0, n);
  }

  const SHAPES = {
    shapeRect(it) {
      const p = it.props || {}, round = p.forme === "Ellipse";
      const f = `fill="${it.color}" fill-opacity="${+p.remplissage >= 0 ? +p.remplissage : 0.15}" stroke="${it.color}" stroke-width="${n3(Math.max(0.03, +p.epaisseur || 0.1))}" ${p.style === "Tirets" ? 'stroke-dasharray="0.6 0.4"' : ""}`;
      return (round ? `<ellipse rx="${n3(it.w / 2)}" ry="${n3(it.h / 2)}" ${f}/>` : `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" ${f}/>`) + (p.nom ? label(it, p.nom, null, it.color) : "");
    },
    /* porte dans un mur : w = largeur de passage, h = épaisseur du mur ; battant dessiné en quart de cercle */
    door(it) {
      const w = it.w, h = it.h, p = it.props || {}, dbl = !!p.double, out = p.sens === "Vers l'extérieur" ? -1 : 1, left = p.battant !== "Droite";
      const col = p.secours ? "#16a34a" : "#92400e", sw = 0.04;
      let s = `<rect x="${n3(-w / 2)}" y="${n3(-h / 2 - 0.01)}" width="${n3(w)}" height="${n3(h + 0.02)}" fill="#fff"/>`;
      s += `<line x1="${n3(-w / 2)}" y1="${n3(-h / 2)}" x2="${n3(-w / 2)}" y2="${n3(h / 2)}" stroke="#1f2937" stroke-width="${sw}"/><line x1="${n3(w / 2)}" y1="${n3(-h / 2)}" x2="${n3(w / 2)}" y2="${n3(h / 2)}" stroke="#1f2937" stroke-width="${sw}"/>`;
      const leaf = (hx, L, dir) => { // charnière en hx, vantail de longueur L, ouvre côté out
        const y0 = (out * h) / 2, ty = y0 + out * L, ex = hx + dir * L;
        return `<line x1="${n3(hx)}" y1="${n3(y0)}" x2="${n3(hx)}" y2="${n3(ty)}" stroke="${col}" stroke-width="0.06"/><path d="M${n3(hx)} ${n3(ty)}A${n3(L)} ${n3(L)} 0 0 ${(dir > 0) === (out > 0) ? 0 : 1} ${n3(ex)} ${n3(y0)}" fill="none" stroke="${col}" stroke-width="0.025" stroke-dasharray="0.08 0.05"/>`;
      };
      if (dbl) s += leaf(-w / 2, w / 2, 1) + leaf(w / 2, w / 2, -1);
      else s += left ? leaf(-w / 2, w, 1) : leaf(w / 2, w, -1);
      if (p.secours) {
        const ty = -out * (h / 2 + 0.25), flip = Math.cos(((it.rot || 0) * Math.PI) / 180) < -0.01; // texte toujours lisible
        s += `<text x="0" y="${n3(ty)}" ${flip ? `transform="rotate(180 0 ${n3(ty - 0.1)})"` : ""} text-anchor="middle" font-size="0.3" font-family="Arial" font-weight="700" fill="#16a34a">SORTIE ${G.fmt(+p.largeur || w)} m</text>`;
      }
      return s;
    },
    window(it) {
      const w = it.w, h = it.h;
      return `<rect x="${n3(-w / 2)}" y="${n3(-h / 2 - 0.01)}" width="${n3(w)}" height="${n3(h + 0.02)}" fill="#fff" stroke="#1f2937" stroke-width="0.03"/><line x1="${n3(-w / 2)}" y1="-0.03" x2="${n3(w / 2)}" y2="-0.03" stroke="#0284c7" stroke-width="0.03"/><line x1="${n3(-w / 2)}" y1="0.03" x2="${n3(w / 2)}" y2="0.03" stroke="#0284c7" stroke-width="0.03"/>`;
    },
    column(it) {
      const r = Math.min(it.w, it.h) / 2;
      return it.props && it.props.forme === "Carré" ? `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" fill="#1f2937"/>` : `<circle r="${n3(r)}" fill="#1f2937"/>`;
    },
    stairs(it) {
      const n = Math.max(2, Math.round(+(it.props || {}).marches || 10)), w = it.w, h = it.h, st = h / n;
      let s = `<rect x="${n3(-w / 2)}" y="${n3(-h / 2)}" width="${n3(w)}" height="${n3(h)}" fill="#f8fafc" stroke="#1f2937" stroke-width="0.04"/>`;
      for (let i = 1; i < n; i++) s += `<line x1="${n3(-w / 2)}" y1="${n3(-h / 2 + i * st)}" x2="${n3(w / 2)}" y2="${n3(-h / 2 + i * st)}" stroke="#1f2937" stroke-width="0.02"/>`;
      const up = (it.props || {}).sens !== "Descend";
      s += `<path d="M0 ${n3(up ? h / 2 - st / 2 : -h / 2 + st / 2)}V${n3(up ? -h / 2 + st : h / 2 - st)}" stroke="#0f172a" stroke-width="0.05" marker-end="none"/><path d="M${n3(-0.18)} ${n3(up ? -h / 2 + st + 0.25 : h / 2 - st - 0.25)}L0 ${n3(up ? -h / 2 + st : h / 2 - st)}L${n3(0.18)} ${n3(up ? -h / 2 + st + 0.25 : h / 2 - st - 0.25)}" fill="none" stroke="#0f172a" stroke-width="0.05"/>`;
      return s + `<text x="${n3(w / 2 + 0.1)}" y="0" font-size="0.3" font-family="Arial" fill="#0f172a">${up ? "monte" : "descend"} ${n}×</text>`;
    },
    /* élément personnalisé : image (vue de dessus) ou forme simple, à la taille réelle */
    custom(it, d) {
      const w = it.w, h = it.h, s = d.src || {};
      if (s.img) return `<image href="${s.img}" x="${n3(-w / 2)}" y="${n3(-h / 2)}" width="${n3(w)}" height="${n3(h)}" preserveAspectRatio="none"/><rect x="${n3(-w / 2)}" y="${n3(-h / 2)}" width="${n3(w)}" height="${n3(h)}" fill="none" stroke="${it.color}" stroke-width="0.03"/>` + label(it, it.props.nom || "");
      if (s.forme === "Ellipse") return `<ellipse rx="${n3(w / 2)}" ry="${n3(h / 2)}" fill="${it.color}" fill-opacity="0.3" stroke="${it.color}" stroke-width="0.06"/>` + label(it, it.props.nom || s.short || s.name);
      return rect(it, { op: 0.3 }) + label(it, it.props.nom || s.short || s.name);
    },
    box(it, d) { return rect(it, { op: d.op }) + (d.cross ? cross(it) : "") + label(it, d.text || it.props.nom || d.short || d.name); },
    tent(it, d) { return rect(it, { op: 0.35 }) + cross(it) + label(it, (it.props.nom || d.short) + "", null, "#111"); },
    stage(it) {
      const band = Math.min(1.2, it.h * 0.15);
      return rect(it, { op: 0.35 }) +
        `<rect x="${n3(-it.w / 2)}" y="${n3(it.h / 2 - band)}" width="${n3(it.w)}" height="${n3(band)}" fill="${it.color}"/>` +
        label(it, it.props.nom || "SCÈNE");
    },
    foh(it) { return rect(it, { op: 0.2, dash: "0.4 0.25" }) + label(it, "FOH"); },
    vehicle(it, d) {
      const cab = Math.min(it.w * 0.25, 2);
      return rect(it, { op: 0.3, rx: 0.2 }) + `<rect x="${n3(it.w / 2 - cab)}" y="${n3(-it.h / 2)}" width="${n3(cab)}" height="${n3(it.h)}" fill="${it.color}" fill-opacity="0.6"/>` + label(Object.assign({}, it, { w: it.w - cab }), it.props.nom || d.short);
    },
    roundTable(it) {
      const r = Math.min(it.w, it.h) / 2;
      let s = `<circle r="${n3(r * 0.72)}" fill="${it.color}" fill-opacity="0.35" stroke="${it.color}" stroke-width="0.04"/>`;
      const n = +it.props.places || 8;
      for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; s += `<rect x="${n3(Math.cos(a) * r * 0.9 - 0.2)}" y="${n3(Math.sin(a) * r * 0.9 - 0.2)}" width="0.4" height="0.4" fill="none" stroke="${it.color}" stroke-width="0.03"/>`; }
      return s;
    },
    table(it) {
      let s = rect(it, { op: 0.35 });
      if (it.props.chaises) {
        const n = Math.max(1, Math.floor(it.w / 0.6));
        for (let i = 0; i < n; i++) {
          const x = -it.w / 2 + (i + 0.5) * (it.w / n) - 0.2;
          s += `<rect x="${n3(x)}" y="${n3(-it.h / 2 - 0.5)}" width="0.4" height="0.4" fill="none" stroke="${it.color}" stroke-width="0.03"/><rect x="${n3(x)}" y="${n3(it.h / 2 + 0.1)}" width="0.4" height="0.4" fill="none" stroke="${it.color}" stroke-width="0.03"/>`;
        }
      }
      return s;
    },
    chair(it) {
      return `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" fill="${it.color}" fill-opacity="0.25" stroke="${it.color}" stroke-width="0.03"/><line x1="${n3(-it.w / 2)}" y1="${n3(-it.h / 2 + 0.05)}" x2="${n3(it.w / 2)}" y2="${n3(-it.h / 2 + 0.05)}" stroke="${it.color}" stroke-width="0.08"/>`;
    },
    chairBlock(it) {
      const L = seatLayout(it), x0 = -L.W / 2, y0 = -L.H / 2;
      let s = rect(it, { op: 0.03, dash: "0.3 0.2" }), seats = "";
      const many = L.count > 3000;
      L.ys.forEach((y, r) => {
        const off = L.stag && r % 2 ? L.stag : 0;
        if (!many) L.xs.forEach(x => { seats += `M${n3(x0 + off + x - L.sl / 2 + 0.03)} ${n3(y0 + y - L.sp / 2)}h${n3(L.sl - 0.06)}v${n3(L.sp)}h${n3(-(L.sl - 0.06))}Z`; });
        if (L.p.numeros && L.R > 1) {
          const fs = Math.min(0.45, L.sp * 0.9);
          s += `<text x="${n3(x0 - 0.15)}" y="${n3(y0 + y + fs * 0.35)}" text-anchor="end" font-size="${n3(fs)}" font-family="Arial" font-weight="700" fill="${it.color}">${rowName(r)}</text><text x="${n3(x0 + L.W + 0.15)}" y="${n3(y0 + y + fs * 0.35)}" font-size="${n3(fs)}" font-family="Arial" font-weight="700" fill="${it.color}">${rowName(r)}</text>`;
        }
      });
      if (many) s += `<rect x="${n3(x0)}" y="${n3(y0)}" width="${n3(L.W)}" height="${n3(L.H)}" fill="${it.color}" fill-opacity="0.25"/>`;
      else s += `<path d="${seats}" fill="${it.color}" fill-opacity="0.35" stroke="${it.color}" stroke-width="0.02"/>`;
      // dossiers (côté opposé à la scène = bas du bloc en repère local)
      return s + `<g class="lbl">${label({ w: L.W, h: L.H }, L.count + " places", Math.min(1.2, L.W / 9), "#111")}</g>`;
    },
    /* set brasserie seul : table au centre, un banc sur chaque long côté (dimensions = emprise) */
    brasserie(it) {
      const w = it.w, h = it.h, bd = Math.min(BENCH.d, h * 0.2), th = Math.max(0.2, h - 2 * (bd + Math.min(BENCH.gap, h * 0.12)));
      const f = `fill="${it.color}" stroke="${it.color}" stroke-width="0.03"`;
      return `<rect x="${n3(-w / 2)}" y="${n3(-th / 2)}" width="${n3(w)}" height="${n3(th)}" ${f} fill-opacity="0.35"/>` +
        `<rect x="${n3(-w / 2)}" y="${n3(-h / 2)}" width="${n3(w)}" height="${n3(bd)}" ${f} fill-opacity="0.6"/><rect x="${n3(-w / 2)}" y="${n3(h / 2 - bd)}" width="${n3(w)}" height="${n3(bd)}" ${f} fill-opacity="0.6"/>`;
    },
    tableGrid(it) {
      const L = tableLayout(it), x0 = -L.W / 2, y0 = -L.H / 2;
      let tab = "", ch = "";
      for (let r = 0; r < L.R; r++) for (let c = 0; c < L.C; c++) {
        const cx = x0 + c * (L.cw + L.eL) + L.cw / 2, cy = y0 + r * (L.chh + L.e) + L.chh / 2;
        const [a, b] = tableSvg(L.cell, cx, cy); tab += a; ch += b;
      }
      return `<g fill="${it.color}" fill-opacity="0.35" stroke="${it.color}" stroke-width="0.03">${tab}</g><g fill="none" stroke="${it.color}" stroke-width="0.03">${ch}</g>` +
        `<g class="lbl">${label({ w: L.W, h: 0.6 }, L.t.bench ? `${L.count} sets brasserie · ${L.seats} places` : `${L.count} tables · ${L.seats} places`, Math.min(0.7, L.W / 14), "#111").replace('y="', `y="${n3(L.H / 2 + 0.8)}" data-y="`)}</g>`;
    },
    symbol(it, d) {
      const s = Math.min(it.w, it.h);
      const bg = d.bg || it.color;
      const shape = d.round ? `<circle r="${n3(s / 2)}" fill="${bg}" stroke="#fff" stroke-width="${n3(s * 0.06)}"/>`
        : `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" rx="${n3(s * 0.12)}" fill="${bg}" stroke="#fff" stroke-width="${n3(s * 0.05)}"/>`;
      return shape + (d.glyph ? d.glyph(it, s) : label(it, d.text, Math.min(s * 0.42, it.w / Math.max(2, d.text.length) * 1.6), d.fg || "#fff"));
    },
    exit(it) {
      const s = Math.min(it.w, it.h);
      return `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" fill="#16a34a" stroke="#fff" stroke-width="${n3(s * 0.05)}"/>` +
        // flèche à travers l'ouverture, vers l'extérieur (−y local ; +y = côté public / intérieur)
        `<path${it.props && it.props.inverse ? ' transform="scale(1,-1)"' : ""} d="M0 ${n3(it.h * 0.36)} L0 ${n3(-it.h * 0.3)} M${n3(-it.h * 0.24)} ${n3(-it.h * 0.08)} L0 ${n3(-it.h * 0.36)} L${n3(it.h * 0.24)} ${n3(-it.h * 0.08)}" stroke="#fff" stroke-width="${n3(s * 0.12)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    },
    entrance(it, d) {
      const c = it.color;
      return `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="0.08" stroke-dasharray="0.4 0.2"/>` +
        // entrée : flèche vers +y (vers l'intérieur) ; sortie public : vers −y (vers l'extérieur)
        `<path d="M0 ${n3(-it.h / 2)} L0 ${n3(it.h / 2 - 0.2)} M${n3(-Math.min(0.8, it.w / 4))} ${n3(it.h / 2 - 0.9)} L0 ${n3(it.h / 2 - 0.1)} L${n3(Math.min(0.8, it.w / 4))} ${n3(it.h / 2 - 0.9)}" stroke="${c}" stroke-width="0.25" fill="none"${(it.type === "sortie") !== !!(it.props && it.props.inverse) ? ' transform="scale(1,-1)"' : ""}/>` +
        label(it, it.props.nom || d.short, Math.min(0.9, it.w / 6), c);
    },
    foot(it) {
      return `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" fill="#6b7280" stroke="#111" stroke-width="0.03"/><circle r="${n3(Math.min(it.w, it.h) * 0.18)}" fill="#111"/>`;
    },
    refpoint(it) {
      const r = Math.min(it.w, it.h) / 2;
      return `<circle r="${n3(r)}" fill="none" stroke="#0f172a" stroke-width="0.06"/><path d="M${-r} 0H${r}M0 ${-r}V${r}" stroke="#0f172a" stroke-width="0.05"/><path d="M0 0 L${r} 0 A${r} ${r} 0 0 1 0 ${r} Z M0 0 L${-r} 0 A${r} ${r} 0 0 1 0 ${-r} Z" fill="#0f172a"/>`;
    },
    text(it) {
      const fs = +it.props.taille || 1;
      const lines = String(it.props.texte || "Texte").split("\n");
      return lines.map((l, i) => `<text x="0" y="${n3(fs * 0.35 + (i - (lines.length - 1) / 2) * fs * 1.2)}" text-anchor="middle" font-size="${n3(fs)}" font-weight="${it.props.gras ? 700 : 400}" font-family="Arial,Helvetica,sans-serif" fill="${it.color}">${esc(l)}</text>`).join("");
    },
    light(it) {
      const r = Math.min(it.w, it.h) / 2;
      return `<circle r="${n3(r)}" fill="${it.color}" fill-opacity="0.85" stroke="#111" stroke-width="0.04"/><circle r="${n3(r * 2.6)}" fill="${it.color}" fill-opacity="0.08" stroke="${it.color}" stroke-width="0.03" stroke-dasharray="0.2 0.15"/>`;
    },
  };

  /* ---------- tracés ---------- */
  function pathD(pts, closed) { return pts.map((p, i) => (i ? "L" : "M") + n3(p[0]) + " " + n3(p[1])).join("") + (closed ? "Z" : ""); }

  /* plots Heras (vue de dessus) : L = longueur perpendiculaire à la clôture, W = largeur, trous des tubes à ±hole */
  const HERAS_PLOTS = {
    "Béton 33 kg (72 × 23 cm)": { L: 0.72, W: 0.23, kg: 33, fill: "#d6d3d1", stroke: "#57534e", hole: 0.055 },
    "Caoutchouc / PVC 25 kg (65 × 22 cm)": { L: 0.65, W: 0.22, kg: 25, fill: "#374151", stroke: "#111827", hole: 0.055 },
    "Plastique lesté 18 kg (60 × 20 cm)": { L: 0.6, W: 0.2, kg: 18, fill: "#fb923c", stroke: "#9a3412", hole: 0.05 },
  };
  const ETAIS = { "Aucun": 0, "1 tous les 3 panneaux": 3, "1 tous les 2 panneaux": 2, "1 par panneau": 1 };
  const plotOf = it => HERAS_PLOTS[it.props.plot] || HERAS_PLOTS[Object.keys(HERAS_PLOTS)[0]];
  /* étais : indices des panneaux étayés (au milieu du panneau), côté protégé (intérieur d'une clôture fermée) */
  const stayEvery = it => ETAIS[it.props.etais] || 0;
  function sideSign(it, a, b, key) {
    const s = it.props[key || "cote"];
    if (s === "Gauche") return -1;
    if (s === "Droite") return 1;
    const c = G.centroid(it.pts);
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]), ny = b[0] - a[0];
    return (c[0] - mx) * nx + (c[1] - my) * ny > 0 ? -1 : 1;
  }

  /* Éléments de longueur FIXE (Heras 3,5 m, Nadar 2,5 m, crash 1 m) : jamais redimensionnés.
     Par segment : n = ceil(L / module). Si L n'est pas un multiple, le dernier élément
     CHEVAUCHE le précédent (recouvrement = n·module − L) — à n'autoriser que manuellement. */
  const modOf = (it, d) => (d.fixed ? d.module : +it.props.module || d.module);
  /* sorties / entrées posées SUR une barrière = ouvertures : les éléments à leur emplacement sont retirés */
  const OPEN_TYPES = ["issue", "sortie", "entree", "acces_secours"];
  const openW = e => +(e.props && e.props.largeur) || e.w;
  function openingsOf(it) {
    const out = [];
    if (!it.id || !it.pts || !FP.store || !FP.store.doc) return out;
    FP.store.doc.items.forEach(e => {
      if (!OPEN_TYPES.includes(e.type) || e.pts) return;
      let best = null;
      G.segs(it.pts, it.closed).forEach(([a, b], i) => {
        if (G.dist(a, b) < 1e-6) return;
        const q = G.projSeg([e.x, e.y], a, b), dd = G.dist(q, [e.x, e.y]);
        // la sortie doit être DANS l'axe de la clôture (sinon la barrière la traverse = sortie bloquée)
        const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, df = Math.abs(((((e.rot || 0) - ang) % 180) + 180) % 180);
        if (dd <= 0.5 && (df < 20 || df > 160) && (!best || dd < best.dd)) best = { i, t: G.dist(a, q), dd };
      });
      if (best) { const w = openW(e); out.push({ i: best.i, t0: best.t - w / 2, t1: best.t + w / 2, e, w }); }
    });
    return out;
  }
  function barrierLayout(it, d) {
    const mod = modOf(it, d);
    const out = [];
    const ops = d.ramp ? [] : openingsOf(it);
    G.segs(it.pts, it.closed).forEach(([a, b], i) => {
      const L = G.dist(a, b);
      if (L < 1e-6) return;
      const n = Math.max(1, Math.ceil(L / mod - 0.005));
      const over = n * mod - L > 0.005 ? n * mod - L : 0;
      const starts = [];
      for (let k = 0; k < n; k++) starts.push(k === n - 1 && over && n > 1 ? L - mod : k * mod);
      const sop = ops.filter(o => o.i === i), removed = new Set();
      starts.forEach((st, k) => { if (sop.some(o => Math.min(st + mod, o.t1) - Math.max(st, o.t0) > 0.05)) removed.add(k); });
      out.push({ i, a, b, L, n, mod, over, starts, removed, ops: sop, ux: (b[0] - a[0]) / L, uy: (b[1] - a[1]) / L });
    });
    return out;
  }
  /* recale un tracé en éléments entiers : chaque segment garde sa direction, sa longueur est
     arrondie au nombre entier d'éléments le plus proche (min. 1). Segment de fermeture laissé tel quel. */
  /* point à distance r1 de A et r2 de B, le plus proche de near (intersection de 2 cercles) ; null si impossible */
  function circlePt(A, r1, B, r2, near) {
    const d = G.dist(A, B);
    if (d < 1e-9 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return null;
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const ux = (B[0] - A[0]) / d, uy = (B[1] - A[1]) / d, M = [A[0] + ux * a, A[1] + uy * a];
    const c = [[M[0] - uy * h, M[1] + ux * h], [M[0] + uy * h, M[1] - ux * h]];
    return G.dist(c[0], near) <= G.dist(c[1], near) ? c[0] : c[1];
  }
  /* sommet entre deux voisins : les DEUX segments en éléments entiers (sinon déplacer un sommet crée un chevauchement ailleurs) */
  function fitVertex(prev, next, p, mod) {
    const k1 = Math.max(1, Math.round(G.dist(prev, p) / mod)), k2 = Math.max(1, Math.round(G.dist(p, next) / mod));
    let best = null;
    [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].forEach(([a, b]) => {
      if (k1 + a < 1 || k2 + b < 1) return;
      const q = circlePt(prev, (k1 + a) * mod, next, (k2 + b) * mod, p);
      if (q && (!best || G.dist(q, p) < G.dist(best, p))) best = q;
    });
    return best || fitPanels([prev, p], mod)[1];
  }
  /* tracé fermé : tous les segments, fermeture comprise, en éléments entiers. Les segments sont recalés à la suite
     depuis un sommet de départ, le dernier sommet est placé pour que ses 2 segments soient entiers ;
     on essaie chaque sommet de départ et on garde le résultat le plus proche du tracé d'origine. */
  function fitClosed(pts, mod) {
    const n = pts.length;
    if (n < 3) return fitPanels(pts, mod);
    let best = null, bd = Infinity;
    for (let s0 = 0; s0 < n; s0++) {
      const P = pts.slice(s0).concat(pts.slice(0, s0));
      const out = fitPanels(P.slice(0, n - 1), mod);
      const last = fitVertex(out[n - 2], out[0], P[n - 1], mod);
      out.push(last);
      const ok = G.segs(out, true).every(([a, b]) => { const L = G.dist(a, b); return L > 1e-6 && Math.abs(L / mod - Math.round(L / mod)) < 1e-6; });
      const dev = out.reduce((t, p, i) => t + G.dist(p, P[i]), 0) + (ok ? 0 : 1e6);
      if (dev < bd) { bd = dev; best = out.slice(n - s0).concat(out.slice(0, n - s0)); }
    }
    return best;
  }
  function fitPanels(pts, mod, mode) {
    const out = [pts[0].slice()];
    for (let i = 1; i < pts.length; i++) {
      const a = out[i - 1], L = G.dist(pts[i - 1], pts[i]);
      if (L < 1e-6) { out.push(a.slice()); continue; }
      const ux = (pts[i][0] - pts[i - 1][0]) / L, uy = (pts[i][1] - pts[i - 1][1]) / L;
      const k = Math.max(1, mode === "ceil" ? Math.ceil(L / mod - 0.005) : Math.round(L / mod));
      out.push([a[0] + ux * k * mod, a[1] + uy * k * mod]);
    }
    return out;
  }

  /* repère de chevauchement : orange si autorisé (manuel), rouge sinon */
  /* ouvertures : groupes d'éléments retirés consécutifs → passage réellement libre.
     Heras : entre les tubes, moins la demi-largeur du plot de chaque côté (le plot dépasse dans le passage au sol). */
  function gapsOf(it, d, g) {
    const { L, mod, starts, removed, ops } = g, out = [];
    const ks = [...removed].sort((x, y) => x - y), foot = d.style === "heras" ? plotOf(it).W : d.style === "nadar" ? 0.1 : 0.05;
    ks.forEach((k, i) => {
      if (i && ks[i - 1] === k - 1) { out[out.length - 1].k2 = k; return; }
      out.push({ k1: k, k2: k });
    });
    return out.map(o => {
      const t0 = Math.max(0, starts[o.k1]), t1 = Math.min(L, starts[o.k2] + mod), free = Math.max(0, t1 - t0 - foot);
      const es = ops.filter(op => Math.min(op.t1, t1) - Math.max(op.t0, t0) > 0.05), req = Math.max(0, ...es.map(op => op.w));
      return { t0, t1, free, req, ok: free + 0.005 >= req, es: es.map(op => op.e) };
    });
  }
  function gapsSvg(it, d, g) {
    const { a, ux, uy } = g, foot = d.style === "heras" ? plotOf(it).W / 2 : 0.05;
    let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    const up = ang > 90 || ang < -90 ? ang + 180 : ang;
    return gapsOf(it, d, g).map(o => {
      const c = o.ok ? "#16a34a" : "#dc2626", p0 = o.t0 + foot, p1 = o.t1 - foot, m = (p0 + p1) / 2;
      const x = a[0] + ux * m, y = a[1] + uy * m;
      return `<g class="gap" transform="translate(${n3(a[0] + ux * p0)},${n3(a[1] + uy * p0)}) rotate(${n3(ang)})"><rect x="0" y="-0.45" width="${n3(Math.max(0, p1 - p0))}" height="0.9" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="0.04" stroke-dasharray="0.2 0.12"/>` +
        `<path d="M0.05 0 H${n3(Math.max(0.1, p1 - p0 - 0.05))} M0.3 -0.18 L0.05 0 L0.3 0.18 M${n3(p1 - p0 - 0.3)} -0.18 L${n3(p1 - p0 - 0.05)} 0 L${n3(p1 - p0 - 0.3)} 0.18" stroke="${c}" stroke-width="0.05" fill="none"/></g>` +
        `<g transform="translate(${n3(x)},${n3(y)}) rotate(${n3(up)})"><text class="lbl" y="-0.6" text-anchor="middle" font-size="0.45" font-weight="700" font-family="Arial,Helvetica,sans-serif" fill="${c}" stroke="#fff" stroke-width="0.1" paint-order="stroke">${o.ok ? "" : "⚠ "}${G.fmt(o.free)} m libres${o.req ? ` (${G.fmt(o.req)} m requis)` : ""}</text></g>`;
    }).join("");
  }
  function overTag(it, a, ux, uy, at, over, ang) {
    const ok = !!it.props.chevauchement, c = ok ? "#d97706" : "#dc2626";
    const x = a[0] + ux * (at + Math.min(over, 3.5) / 2), y = a[1] + uy * (at + Math.min(over, 3.5) / 2);
    if (ang > 90 || ang < -90) ang += 180;
    return `<g transform="translate(${n3(x)},${n3(y)}) rotate(${n3(ang)})"><text class="lbl" y="1.1" text-anchor="middle" font-size="0.55" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${c}" stroke="#fff" stroke-width="0.12" paint-order="stroke">${ok ? "" : "⚠ "}chevauch. ${G.fmt(over)} m</text></g>`;
  }

  /* flèches de sens de circulation le long d'un tracé (sens unique / double sens) */
  function flowArrows(it, lw) {
    const sens = it.props.sens;
    if (!sens || sens === "Aucun") return "";
    const a = Math.max(0.6, Math.min(2.5, lw * 0.45)), step = Math.max(8, lw * 4);
    let s = "";
    G.segs(it.pts, it.closed).forEach(([p, q]) => {
      const L = G.dist(p, q); if (L < a * 2) return;
      const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, n = Math.max(1, Math.floor(L / step));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * (L / n);
        const head = (dir, off) => { const cx = p[0] + ux * t + -uy * off, cy = p[1] + uy * t + ux * off, hx = cx + ux * a * dir, hy = cy + uy * a * dir;
          return `M${n3(cx - ux * a * dir - uy * a * 0.6)} ${n3(cy - uy * a * dir + ux * a * 0.6)}L${n3(hx)} ${n3(hy)}L${n3(cx - ux * a * dir + uy * a * 0.6)} ${n3(cy - uy * a * dir - ux * a * 0.6)}`; };
        s += sens === "Double sens" ? head(1, -lw / 4) + head(-1, lw / 4) : head(1, 0);
      }
    });
    return `<path d="${s}" fill="none" stroke="${it.color}" stroke-width="${n3(Math.max(0.12, lw * 0.06))}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  /* trait / flèche d'annotation */
  function arrowHead(a, b, size) {
    const L = G.dist(a, b) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    return `M${n3(b[0] - ux * size - uy * size * 0.5)} ${n3(b[1] - uy * size + ux * size * 0.5)}L${n3(b[0])} ${n3(b[1])}L${n3(b[0] - ux * size + uy * size * 0.5)} ${n3(b[1] - uy * size - ux * size * 0.5)}Z`;
  }

  function lengthTag(it, txt, color) {
    let best = null, bl = -1;
    G.segs(it.pts, it.closed).forEach(([a, b]) => { const l = G.dist(a, b); if (l > bl) { bl = l; best = [a, b]; } });
    if (!best || bl < 1) return "";
    const [a, b] = best;
    let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    if (ang > 90 || ang < -90) ang += 180;
    const fs = Math.max(0.4, Math.min(1, bl * 0.05));
    return `<g transform="translate(${n3((a[0] + b[0]) / 2)},${n3((a[1] + b[1]) / 2)}) rotate(${n3(ang)})"><text class="lbl" y="${n3(-fs * 0.55)}" text-anchor="middle" font-size="${n3(fs)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${color || it.color}" stroke="#fff" stroke-width="${n3(fs * 0.2)}" paint-order="stroke">${esc(txt)}</text></g>`;
  }

  /* Heras, vue précise : panneau (cadre Ø 4 cm + halo lisible de loin), tubes dans les plots, étais */
  function herasSeg(it, d, g, feet) {
    const { a, n, L, mod, over, starts, ux, uy, removed, ang } = g, col = it.color, P = plotOf(it), every = stayEvery(it);
    let s = "";
    const sg = every ? -sideSign(it, a, [a[0] + ux * L, a[1] + uy * L], "coteEtais") : 0;
    starts.forEach((st, k) => {
      if (removed.has(k)) return;
      const ov = over && k === n - 1 && n > 1, o = ov ? 0.3 : 0, nx = -uy * o, ny = ux * o;
      const x0 = a[0] + ux * st + nx, y0 = a[1] + uy * st + ny, x1 = x0 + ux * mod, y1 = y0 + uy * mod;
      const ln = `x1="${n3(x0)}" y1="${n3(y0)}" x2="${n3(x1)}" y2="${n3(y1)}"`;
      s += `<line ${ln} stroke="${col}" stroke-opacity="0.28" stroke-width="0.16"/><line ${ln} stroke="${col}" stroke-width="0.045"${ov ? ' stroke-dasharray="0.2 0.1"' : ""}/>`;
      // montants intermédiaires (vue de dessus : petits traits tous les ~1,2 m)
      for (let t = 1.17; t < mod - 0.3; t += 1.17) { const x = x0 + ux * t, y = y0 + uy * t; s += `<line x1="${n3(x - uy * 0.04)}" y1="${n3(y + ux * 0.04)}" x2="${n3(x + uy * 0.04)}" y2="${n3(y - ux * 0.04)}" stroke="${col}" stroke-width="0.025"/>`; }
      feet.push({ x: x0, y: y0, ang, ux, uy, side: 1 }, { x: x1, y: y1, ang, ux, uy, side: -1 });
      // étai (jambe de force) au milieu du panneau, avec son propre plot
      if (every && (k % every === Math.floor(every / 2))) {
        const mx = x0 + ux * mod / 2, my = y0 + uy * mod / 2, ex = mx - uy * sg * 1.3, ey = my + ux * sg * 1.3;
        s += `<line class="etai" x1="${n3(mx)}" y1="${n3(my)}" x2="${n3(ex)}" y2="${n3(ey)}" stroke="#57534e" stroke-width="0.05"/>` +
          `<g transform="translate(${n3(ex)},${n3(ey)}) rotate(${n3(ang)})"><rect x="${n3(-P.L / 2)}" y="${n3(-P.W / 2)}" width="${P.L}" height="${P.W}" rx="0.03" fill="${P.fill}" stroke="${P.stroke}" stroke-width="0.02"/></g>`;
      }
    });
    return s;
  }
  /* plots : un par jonction (2 tubes + collier), un en bout (1 tube) ; fusion aux angles */
  function herasFeet(it, feet) {
    const P = plotOf(it), M = [];
    feet.forEach(f => { const m = M.find(o => Math.hypot(o.x - f.x, o.y - f.y) < 0.08); if (m) m.n.push(f); else M.push({ x: f.x, y: f.y, ang: f.ang, n: [f] }); });
    return M.map(m => {
      const two = m.n.length > 1;
      let g = `<g class="plot" transform="translate(${n3(m.x)},${n3(m.y)}) rotate(${n3(m.ang)})">` +
        `<rect x="${n3(-P.W / 2)}" y="${n3(-P.L / 2)}" width="${P.W}" height="${P.L}" rx="0.035" fill="${P.fill}" stroke="${P.stroke}" stroke-width="0.02"/>` +
        // trous des tubes, dans l'axe de la clôture + poignée moulée aux extrémités
        [-P.hole, P.hole].map(x => `<circle cx="${n3(x)}" cy="0" r="0.026" fill="${P.stroke}" fill-opacity="0.6"/>`).join("") +
        [-1, 1].map(k => `<line x1="${n3(-P.W * 0.25)}" y1="${n3(k * (P.L / 2 - 0.06))}" x2="${n3(P.W * 0.25)}" y2="${n3(k * (P.L / 2 - 0.06))}" stroke="${P.stroke}" stroke-width="0.015"/>`).join("");
      // tubes des panneaux (Ø 4 cm) dans les trous de l'axe
      m.n.slice(0, 2).forEach((f, i) => { const x = two ? (i ? P.hole : -P.hole) : -f.side * P.hole; g += `<circle cx="${n3(x)}" cy="0" r="0.022" fill="${it.color}" stroke="#111" stroke-width="0.008"/>`; });
      if (two) g += `<rect class="collier" x="${n3(-P.hole - 0.035)}" y="-0.03" width="${n3(2 * P.hole + 0.07)}" height="0.06" rx="0.02" fill="none" stroke="#1f2937" stroke-width="0.018"/>`;
      return g + "</g>";
    }).join("");
  }

  const PATHS = {
    barrier(it, d) {
      const col = it.color;
      let s = "";
      const lay = barrierLayout(it, d), feet = [];
      lay.forEach(({ a, b, n, L, mod, over, starts, ux, uy, removed, ops }) => {
        // ouvertures (sorties / entrées dans la clôture) : trait vert pointillé à la place des éléments retirés
        if (d.style !== "crash" && removed.size) s += gapsSvg(it, d, { a, L, mod, starts, removed, ops, ux, uy });
        else ops.forEach(o => { const t0 = Math.max(0, o.t0), t1 = Math.min(L, o.t1); if (t1 > t0) s += `<line x1="${n3(a[0] + ux * t0)}" y1="${n3(a[1] + uy * t0)}" x2="${n3(a[0] + ux * t1)}" y2="${n3(a[1] + uy * t1)}" stroke="#16a34a" stroke-width="0.08" stroke-dasharray="0.25 0.15"/>`; });
        const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
        if (d.style === "crash") {
          const sg = sideSign(it, a, b), dep = +it.props.profondeur || 1.2;
          starts.forEach((st, k) => {
            if (removed.has(k)) return;
            const ov = over && k === n - 1 && n > 1;
            s += `<g transform="translate(${n3(a[0] + ux * st)},${n3(a[1] + uy * st)}) rotate(${n3(ang)})"><rect x="0.02" y="${sg > 0 ? 0 : -dep}" width="${n3(mod - 0.04)}" height="${dep}" fill="${col}" fill-opacity="${ov ? 0.35 : 0.2}" stroke="${col}" stroke-width="0.04" ${ov ? 'stroke-dasharray="0.15 0.1"' : ""}/><line x1="0" y1="0" x2="${n3(mod)}" y2="0" stroke="${col}" stroke-width="0.2"/></g>`;
          });
          if (over) s += overTag(it, a, ux, uy, Math.max(0, L - mod), over, ang);
          return;
        }
        if (d.style === "heras") { s += herasSeg(it, d, { a, n, L, mod, over, starts, ux, uy, removed, ang }, feet); return; }
        // un trait par élément ; l'élément qui chevauche est décalé pour rester lisible
        const off = d.style === "heras" ? 0.22 : 0.15;
        starts.forEach((st, k) => {
          if (removed.has(k)) return;
          const ov = over && k === n - 1 && n > 1, nx = -uy * (ov ? off : 0), ny = ux * (ov ? off : 0);
          const x0 = a[0] + ux * st + nx, y0 = a[1] + uy * st + ny, x1 = x0 + ux * mod, y1 = y0 + uy * mod;
          s += `<line x1="${n3(x0)}" y1="${n3(y0)}" x2="${n3(x1)}" y2="${n3(y1)}" stroke="${col}" stroke-width="${d.style === "cloture" ? 0.1 : 0.16}" ${d.style === "cloture" ? 'stroke-dasharray="0.5 0.25"' : ""}/>`;
          [[x0, y0], [x1, y1]].forEach(([x, y], e) => {
            if (!ov && e === 0 && k > 0 && !removed.has(k - 1)) return; // pied partagé
            if (d.style === "heras") s += `<rect transform="translate(${n3(x)},${n3(y)}) rotate(${n3(ang)})" x="-0.1" y="-0.3" width="0.2" height="0.6" fill="${col}"/>`;
            else if (d.style === "nadar") s += `<path d="M${n3(x + uy * 0.35)} ${n3(y - ux * 0.35)}L${n3(x - uy * 0.35)} ${n3(y + ux * 0.35)}" stroke="${col}" stroke-width="0.08"/>`;
            else s += `<circle cx="${n3(x)}" cy="${n3(y)}" r="0.08" fill="${col}"/>`;
          });
        });
        if (over) s += overTag(it, a, ux, uy, Math.max(0, L - mod), over, ang);
      });
      if (d.style === "heras") s += herasFeet(it, feet);
      const q = FP.catalog.quantities(it);
      return s + lengthTag(it, `${G.fmt(q.length, 1)} m · ${q.units} ${d.unit}`);
    },
    zone(it, d) {
      const q = FP.catalog.quantities(it);
      const bb = G.bbox(it.pts);
      const fs = Math.max(0.7, Math.min(2.2, Math.sqrt(q.area || 1) * 0.04));
      // le périmètre est étiqueté en haut à gauche pour ne pas masquer les zones intérieures
      // zone qui en contient d'autres (dancefloor au milieu) : étiquette en haut à gauche, effectif hors zones intérieures
      const nest = it.id && FP.evac && FP.store ? FP.evac.nested(it) : { kids: [] };
      if (nest.own != null) q.capacity = nest.own;
      const corner = d.type === "perimetre" || nest.kids.length;
      const c0 = corner ? [bb.x0 + fs * 0.6, bb.y0 + fs * 1.6] : G.centroid(it.pts), c = it.lbl ? [c0[0] + (+it.lbl.dx || 0), c0[1] + (+it.lbl.dy || 0)] : c0;
      const anchor = corner ? "start" : "middle";
      let s = "";
      if (d.hatch) s += `<defs><pattern id="h-${it.id}" width="1.2" height="1.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.2" stroke="${it.color}" stroke-width="0.1" stroke-opacity="0.55"/></pattern></defs>`;
      s += `<path d="${pathD(it.pts, true)}" fill="${d.hatch ? `url(#h-${it.id})` : it.color}" fill-opacity="${d.hatch ? 1 : d.fill}" stroke="${it.color}" stroke-width="${d.sw}" ${d.dash ? `stroke-dasharray="${d.dash}"` : ""} stroke-linejoin="round"/>`;
      s += `<text class="lbl" x="${n3(c[0])}" y="${n3(c[1])}" text-anchor="${anchor}" font-size="${n3(fs)}" font-weight="700" font-family="Arial,Helvetica,sans-serif" fill="${it.color}" stroke="#fff" stroke-width="${n3(fs * 0.15)}" paint-order="stroke">${esc(it.props.nom || d.name)}</text>`;
      s += `<text class="lbl" x="${n3(c[0])}" y="${n3(c[1] + fs * 1.1)}" text-anchor="${anchor}" font-size="${n3(fs * 0.65)}" font-family="Arial,Helvetica,sans-serif" fill="${it.color}" stroke="#fff" stroke-width="${n3(fs * 0.12)}" paint-order="stroke">${G.fmt(q.area, 0)} m²${q.places != null ? ` · ${q.places} ${d.per.unit}` : ""}${q.capacity ? " · " + q.capacity + " pers." : ""}</text>`;
      return s;
    },
    line(it) {
      const p = it.props, ep = Math.max(0.02, +p.epaisseur || 0.15), P = it.pts, hs = Math.max(0.4, ep * 4);
      const dash = p.style === "Tirets" ? `stroke-dasharray="${n3(ep * 6)} ${n3(ep * 4)}"` : p.style === "Pointillés" ? `stroke-dasharray="${n3(ep)} ${n3(ep * 2.5)}" stroke-linecap="round"` : "";
      let s = `<path d="${pathD(P, it.closed)}" fill="none" stroke="${it.color}" stroke-width="${n3(ep)}" stroke-linejoin="round" stroke-linecap="round" ${dash}/>`;
      if (!it.closed && P.length > 1 && (p.fleche === "Fin" || p.fleche === "Deux bouts")) s += `<path d="${arrowHead(P[P.length - 2], P[P.length - 1], hs)}" fill="${it.color}"/>`;
      if (!it.closed && P.length > 1 && p.fleche === "Deux bouts") s += `<path d="${arrowHead(P[1], P[0], hs)}" fill="${it.color}"/>`;
      if (p.nom) s += lengthTag(it, p.nom, it.color);
      return s;
    },
    wall(it) {
      const ep = Math.max(0.05, +it.props.epaisseur || 0.2), col = it.props.type === "Cloison légère" ? "#64748b" : "#1f2937";
      let s = `<path d="${pathD(it.pts, it.closed)}" fill="none" stroke="${col}" stroke-width="${n3(ep)}" stroke-linejoin="miter" stroke-linecap="square" data-realw="1"/>`;
      // cotes de chaque pan de mur (côté extérieur)
      G.segs(it.pts, it.closed).forEach(([a, b]) => {
        const L = G.dist(a, b); if (L < 1) return;
        let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; if (ang > 90 || ang < -90) ang += 180;
        s += `<g class="lbl" transform="translate(${n3((a[0] + b[0]) / 2)},${n3((a[1] + b[1]) / 2)}) rotate(${n3(ang)})"><text y="${n3(-ep / 2 - 0.12)}" text-anchor="middle" font-size="0.35" font-family="Arial" fill="#475569">${G.fmt(L)} m</text></g>`;
      });
      return s;
    },
    band(it) {
      const lw = +it.props.largeur || 1;
      const q = FP.catalog.quantities(it);
      return `<path d="${pathD(it.pts, it.closed)}" fill="none" stroke="${it.color}" stroke-opacity="0.2" stroke-width="${lw}" stroke-linejoin="round" data-realw="1"/>` +
        `<path d="${pathD(it.pts, it.closed)}" fill="none" stroke="${it.color}" stroke-width="0.1" stroke-dasharray="0.8 0.5"/>` + flowArrows(it, lw) +
        lengthTag(it, `${it.props.nom || ""} — larg. ${G.fmt(lw, 1)} m · ${G.fmt(q.length, 1)} m`);
    },
    cable(it) {
      const q = FP.catalog.quantities(it), p = it.pts;
      return `<path d="${pathD(p, false)}" fill="none" stroke="${it.color}" stroke-width="0.18" stroke-dasharray="0.7 0.3" stroke-linejoin="round"/>` +
        `<circle cx="${n3(p[0][0])}" cy="${n3(p[0][1])}" r="0.25" fill="${it.color}"/><circle cx="${n3(p[p.length - 1][0])}" cy="${n3(p[p.length - 1][1])}" r="0.25" fill="#fff" stroke="${it.color}" stroke-width="0.1"/>` +
        lengthTag(it, `${it.props.intensite || "?"} A · ${it.props.section || "?"} mm² · ${Math.ceil(q.withSlack)} m`);
    },
    dim(it) {
      const [a, b] = it.pts;
      const L = G.dist(a, b);
      let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      const flip = ang > 90 || ang < -90;
      const fs = +it.props.taille || Math.max(0.35, Math.min(1.2, L * 0.06));
      const t = fs * 0.45, c = it.color, sw = n3(fs * 0.06);
      return `<g transform="translate(${n3(a[0])},${n3(a[1])}) rotate(${n3(ang)})"><line x1="0" y1="0" x2="${n3(L)}" y2="0" stroke="${c}" stroke-width="${sw}"/>` +
        `<path d="M0 ${-t}V${t}M${n3(L)} ${-t}V${t}M${-t * 0.6} ${t * 0.6}L${t * 0.6} ${-t * 0.6}M${n3(L - t * 0.6)} ${t * 0.6}L${n3(L + t * 0.6)} ${-t * 0.6}" stroke="${c}" stroke-width="${sw}"/>` +
        `<g transform="translate(${n3(L / 2)},0) rotate(${flip ? 180 : 0})"><text class="lbl" y="${n3(-fs * 0.35)}" text-anchor="middle" font-size="${n3(fs)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${c}" stroke="#fff" stroke-width="${n3(fs * 0.2)}" paint-order="stroke">${esc(G.fmt(L) + " m" + (it.props.texte ? " — " + it.props.texte : ""))}</text></g></g>`;
    },
  };

  /* ---------- définitions ---------- */
  const T = [];
  const def = o => { T.push(o); return o; };
  const nom = { key: "nom", label: "Nom", type: "text" };
  const elecProps = [
    nom,
    { key: "intensite", label: "Intensité (A)", type: "number" },
    { key: "tension", label: "Tension", type: "select", options: ["230 V mono", "400 V tri"] },
    { key: "puissance", label: "Puissance (kVA)", type: "number" },
    { key: "diff", label: "Différentiel 30 mA", type: "checkbox" },
    { key: "terre", label: "Piquet de terre", type: "checkbox" },
    { key: "alimente", label: "Alimente", type: "text" },
  ];
  const elec = (type, name, A, w, h, color) => def({
    type, name, cat: "Électricité", layer: "elec", w, h, color, ref: "EL", shape: "symbol",
    text: A + "A", fg: "#111", icon: "⚡", props: elecProps,
    defaults: { nom: name, intensite: A, tension: A > 16 ? "400 V tri" : "230 V mono", puissance: Math.round((A > 16 ? A * 0.692 : A * 0.23) * 10) / 10, diff: true, terre: true, alimente: "" },
  });

  // Scènes & structures
  def({ type: "stage", name: "Scène", cat: "Scènes & structures", layer: "structures", w: 12, h: 8, color: "#7c3aed", ref: "SC", shape: "stage", icon: "▭",
    props: [nom, { key: "hauteur", label: "Hauteur plateau (m)", type: "number", step: 0.1 }, { key: "charge", label: "Charge admissible (kg/m²)", type: "number" }, { key: "toit", label: "Toiture / structure", type: "checkbox" }],
    defaults: { nom: "SCÈNE", hauteur: 1.2, charge: 500, toit: true } });
  def({ type: "wing", name: "Aile / side-stage", cat: "Scènes & structures", layer: "structures", w: 4, h: 8, color: "#8b5cf6", ref: "AIL", shape: "tent", short: "WING", props: [nom], defaults: { nom: "WING" } });
  def({ type: "foh", name: "Régie FOH", cat: "Scènes & structures", layer: "structures", w: 5, h: 4, color: "#7c3aed", ref: "FOH", shape: "foh", props: [nom, { key: "distance", label: "Distance scène (m)", type: "number" }], defaults: { nom: "FOH", distance: 25 } });
  def({ type: "delay", name: "Tour delay / son", cat: "Scènes & structures", layer: "structures", w: 2, h: 2, color: "#6d28d9", ref: "TD", shape: "box", cross: true, short: "DELAY", props: [nom, { key: "hauteur", label: "Hauteur (m)", type: "number" }], defaults: { nom: "", hauteur: 6 } });
  def({ type: "screen", name: "Écran LED", cat: "Scènes & structures", layer: "structures", w: 6, h: 0.8, color: "#4c1d95", ref: "LED", shape: "box", short: "LED", props: [nom, { key: "lestage", label: "Lestage (kg)", type: "number" }], defaults: { nom: "ÉCRAN", lestage: 1000 } });
  [[3, 3], [4, 4], [5, 5], [6, 6], [10, 10], [10, 20], [15, 25], [20, 30]].forEach(([w, h]) => def({
    type: `tent${w}x${h}`, name: (w >= 10 ? "Chapiteau " : "Tente ") + `${w}×${h} m`, cat: "Tentes & chapiteaux", layer: "structures", w, h, color: "#0284c7", ref: w >= 10 ? "CHAP" : "TEN", shape: "tent", short: `${w}×${h}`,
    props: [nom, { key: "pieds", label: "Nb pieds", type: "number" }, { key: "lestage", label: "Lestage / pied (kg)", type: "number" }, { key: "effectif", label: "Effectif max (pers.)", type: "number" }, { key: "bache", label: "Bâches M2 / classées feu", type: "checkbox" }],
    defaults: { nom: `${w}×${h}`, pieds: w >= 10 ? 2 * (Math.round(h / 5) + 1) : 4, lestage: w >= 10 ? 500 : 50, effectif: Math.floor(w * h * (w >= 10 ? 1 : 0)), bache: true },
  }));
  def({ type: "tentFree", name: "Tente / stand (libre)", cat: "Tentes & chapiteaux", layer: "structures", w: 8, h: 4, color: "#0284c7", ref: "TEN", shape: "tent", short: "STAND", props: [nom, { key: "lestage", label: "Lestage / pied (kg)", type: "number" }], defaults: { nom: "STAND", lestage: 50 } });
  def({ type: "container", name: "Container / module", cat: "Tentes & chapiteaux", layer: "structures", w: 6.06, h: 2.44, color: "#475569", ref: "CT", shape: "box", short: "CONTAINER", props: [nom], defaults: { nom: "CONTAINER 20'" } });
  def({ type: "pied", name: "Pied / lestage (bloc)", cat: "Tentes & chapiteaux", layer: "structures", w: 0.6, h: 0.6, color: "#6b7280", ref: "LST", shape: "foot", props: [{ key: "masse", label: "Masse (kg)", type: "number" }, { key: "type", label: "Type", type: "select", options: ["Bloc béton", "Gueuse acier", "Plaque de lestage", "Pied réglable", "Ancrage sol (piquet)"] }], defaults: { masse: 500, type: "Bloc béton" } });

  // Bars & restauration
  def({ type: "bar", name: "Bar", cat: "Bars & restauration", layer: "bars", w: 8, h: 4, color: "#db2777", ref: "BAR", shape: "tent", short: "BAR", props: [nom, { key: "frigo", label: "Frigo / remorque froide", type: "checkbox" }, { key: "eau", label: "Point d'eau", type: "checkbox" }], defaults: { nom: "BAR", frigo: true, eau: true } });
  def({ type: "foodtruck", name: "Food truck", cat: "Bars & restauration", layer: "bars", w: 6, h: 2.4, color: "#e11d48", ref: "FT", shape: "vehicle", short: "FOOD", props: [nom, { key: "gaz", label: "Bouteilles gaz (nb)", type: "number" }, { key: "extincteur", label: "Extincteur à bord", type: "checkbox" }], defaults: { nom: "FOODTRUCK", gaz: 2, extincteur: true } });
  def({ type: "kitchen", name: "Cuisine / prep", cat: "Bars & restauration", layer: "bars", w: 10, h: 10, color: "#be123c", ref: "CUI", shape: "tent", short: "KITCHEN", props: [nom, { key: "gaz", label: "Gaz", type: "checkbox" }], defaults: { nom: "KITCHEN PREP", gaz: false } });
  def({ type: "frigo", name: "Remorque frigo", cat: "Bars & restauration", layer: "bars", w: 6, h: 2.3, color: "#9f1239", ref: "FRI", shape: "box", short: "FRIGO", props: [nom], defaults: { nom: "REFER" } });
  def({ type: "ticket", name: "Caisse / tickets", cat: "Bars & restauration", layer: "bars", w: 3, h: 3, color: "#f472b6", ref: "TK", shape: "tent", short: "TICKETS", props: [nom], defaults: { nom: "TICKETS" } });

  // Intérieur : murs, ouvertures, structure, salles
  const INT = "Intérieur (bâtiment)";
  def({ type: "mur", name: "Mur (tracé)", cat: INT, layer: "batiment", w: 1, h: 1, color: "#1f2937", ref: "MUR", path: true, kind: "wall", minPts: 2,
    props: [{ key: "epaisseur", label: "Épaisseur (m)", type: "number", step: 0.05 }, { key: "type", label: "Type", type: "select", options: ["Mur porteur", "Cloison légère", "Mur extérieur", "Paroi de tente"] }], defaults: { epaisseur: 0.2, type: "Mur porteur" } });
  def({ type: "porte", name: "Porte", cat: INT, layer: "ouvertures", w: 0.9, h: 0.2, color: "#92400e", ref: "PO", shape: "door", wallSnap: true, auto: "door",
    props: [{ key: "largeur", label: "Largeur de passage (m)", type: "number", step: 0.05 }, { key: "double", label: "Double vantail", type: "checkbox" }, { key: "battant", label: "Charnière", type: "select", options: ["Gauche", "Droite"] }, { key: "sens", label: "Ouverture", type: "select", options: ["Vers l'intérieur", "Vers l'extérieur"] }, { key: "secours", label: "Sortie de secours (comptée)", type: "checkbox" }, { key: "antipanique", label: "Barre anti-panique", type: "checkbox" }],
    defaults: { largeur: 0.9, double: false, battant: "Gauche", sens: "Vers l'intérieur", secours: false, antipanique: false } });
  def({ type: "porteSecours", name: "Porte de secours (double)", cat: INT, layer: "ouvertures", w: 1.8, h: 0.2, color: "#16a34a", ref: "PS", shape: "door", wallSnap: true, auto: "door",
    props: [{ key: "largeur", label: "Largeur de passage (m)", type: "number", step: 0.05 }, { key: "double", label: "Double vantail", type: "checkbox" }, { key: "battant", label: "Charnière", type: "select", options: ["Gauche", "Droite"] }, { key: "sens", label: "Ouverture", type: "select", options: ["Vers l'extérieur", "Vers l'intérieur"] }, { key: "secours", label: "Sortie de secours (comptée)", type: "checkbox" }, { key: "antipanique", label: "Barre anti-panique", type: "checkbox" }],
    defaults: { largeur: 1.8, double: true, battant: "Gauche", sens: "Vers l'extérieur", secours: true, antipanique: true } });
  def({ type: "fenetre", name: "Fenêtre", cat: INT, layer: "ouvertures", w: 1.2, h: 0.2, color: "#0284c7", ref: "FE", shape: "window", wallSnap: true, props: [], defaults: {} });
  def({ type: "poteau", name: "Poteau / colonne", cat: INT, layer: "batiment", w: 0.4, h: 0.4, color: "#1f2937", ref: "POT", shape: "column", props: [{ key: "forme", label: "Forme", type: "select", options: ["Rond", "Carré"] }], defaults: { forme: "Rond" } });
  def({ type: "escalier", name: "Escalier", cat: INT, layer: "batiment", w: 1.2, h: 3, color: "#1f2937", ref: "ESC", shape: "stairs", props: [{ key: "marches", label: "Marches", type: "number" }, { key: "sens", label: "Sens", type: "select", options: ["Monte", "Descend"] }], defaults: { marches: 10, sens: "Monte" } });

  // Mobilier
  def({ type: "tableRect", name: "Table 1,8 m", cat: "Mobilier", layer: "mobilier", w: 1.8, h: 0.75, color: "#64748b", ref: "TAB", shape: "table", props: [{ key: "chaises", label: "Avec chaises", type: "checkbox" }], defaults: { chaises: true } });
  def({ type: "tableRound", name: "Table ronde Ø1,8", cat: "Mobilier", layer: "mobilier", w: 2.6, h: 2.6, color: "#64748b", ref: "TR", shape: "roundTable", props: [{ key: "places", label: "Places", type: "number" }], defaults: { places: 10 } });
  def({ type: "mangedebout", name: "Mange-debout", cat: "Mobilier", layer: "mobilier", w: 0.8, h: 0.8, color: "#64748b", ref: "MD", shape: "roundTable", props: [{ key: "places", label: "Places", type: "number" }], defaults: { places: 4 } });
  def({ type: "brasserie", name: "Set brasserie (table + 2 bancs)", cat: "Mobilier", layer: "mobilier", w: 2.2, h: 1.3, color: "#78716c", ref: "BR", shape: "brasserie", props: [{ key: "places", label: "Places", type: "number" }], defaults: { places: 8 } });
  def({ type: "chair", name: "Chaise", cat: "Mobilier", layer: "mobilier", w: 0.45, h: 0.45, color: "#475569", noRef: true, shape: "chair", props: [], defaults: {} });
  const NUM = (key, label, step) => ({ key, label, type: "number", step: step || 1 });
  const TABLE_CUSTOM = [{ key: "tableForme", label: "Sur mesure : forme", type: "select", options: ["Rectangle", "Ronde"], when: p => p.table === "Sur mesure" },
    { key: "tableL", label: "Sur mesure : longueur / Ø (m)", type: "number", step: 0.05, when: p => p.table === "Sur mesure" }, { key: "tableP", label: "Sur mesure : largeur (m)", type: "number", step: 0.05, when: p => p.table === "Sur mesure" && p.tableForme !== "Ronde" }];
  const ESPACE_L = { key: "espaceL", label: "Espace entre tables dans une rangée (m)", type: "number", step: 0.1 };
  def({ type: "chairBlock", name: "Gradin / bloc de chaises", cat: "Mobilier", layer: "mobilier", w: 10, h: 6.3, color: "#475569", ref: "GR", shape: "chairBlock", seats: true, auto: "seats",
    props: [NUM("places", "Sièges par rang"), NUM("rangs", "Nombre de rangs"), NUM("siegeL", "Largeur d'un siège (m)", 0.01), NUM("esp", "Espace entre sièges (m)", 0.01), NUM("siegeP", "Profondeur d'un siège (m)", 0.01), NUM("pasP", "Pas entre rangs (m)", 0.05),
      NUM("alleeC", "Allée centrale (m, 0 = aucune)", 0.1), NUM("alleeN", "Allée tous les N sièges (0 = non)"), NUM("alleeW", "Largeur de ces allées (m)", 0.1), NUM("alleeX", "Allée transversale tous les N rangs"), NUM("alleeXW", "Largeur allée transversale (m)", 0.1),
      { key: "quinconce", label: "Rangs en quinconce", type: "checkbox" }, { key: "numeros", label: "Lettres de rang", type: "checkbox" }],
    defaults: Object.assign({}, SEAT_DEF) });
  def({ type: "tableGrid", name: "Tables en grille (banquet)", cat: "Mobilier", layer: "mobilier", w: 10, h: 6, color: "#64748b", ref: "TG", shape: "tableGrid", auto: "tables",
    props: [{ key: "table", label: "Table", type: "select", options: Object.keys(TABLES) }, ...TABLE_CUSTOM, NUM("places", "Places par table"), NUM("colonnes", "Colonnes"), NUM("rangees", "Rangées"), NUM("espace", "Espace entre rangées de tables (m)", 0.1), ESPACE_L],
    defaults: { table: "Ronde Ø1,8 (10 pl.)", tablePrec: "Ronde Ø1,8 (10 pl.)", tableForme: "Rectangle", tableL: 1.8, tableP: 0.8, places: 10, colonnes: 4, rangees: 3, espace: 1.2, espaceL: 1.2 } });

  // Électricité & éclairage
  elec("elec16", "Coffret 16A", 16, 0.6, 0.4, "#fde047");
  elec("elec32", "Armoire 32A", 32, 0.8, 0.5, "#facc15");
  elec("elec63", "Armoire 63A", 63, 1, 0.6, "#eab308");
  elec("elec125", "Armoire 125A", 125, 1.2, 0.7, "#ca8a04");
  elec("elec250", "Armoire 250A", 250, 1.6, 0.8, "#a16207");
  elec("elec400", "Armoire 400A", 400, 2, 1, "#854d0e");
  def({ type: "groupe", name: "Groupe électrogène", cat: "Électricité", layer: "elec", w: 4, h: 1.6, color: "#f59e0b", ref: "GE", shape: "symbol", text: "G.E", fg: "#111",
    props: [nom, { key: "kva", label: "Puissance (kVA)", type: "number" }, { key: "carburant", label: "Carburant", type: "select", options: ["Gazole", "HVO", "Essence"] }, { key: "retention", label: "Bac de rétention", type: "checkbox" }, { key: "insono", label: "Insonorisé", type: "checkbox" }],
    defaults: { nom: "G.E", kva: 100, carburant: "Gazole", retention: true, insono: true } });
  def({ type: "reseau", name: "Raccordement réseau", cat: "Électricité", layer: "elec", w: 1, h: 1, color: "#a16207", ref: "RAC", shape: "symbol", text: "⚡", fg: "#fff", props: [nom, { key: "intensite", label: "Intensité (A)", type: "number" }], defaults: { nom: "Compteur", intensite: 125 } });
  def({ type: "mat", name: "Mât / tour d'éclairage", cat: "Éclairage", layer: "elec", w: 1, h: 1, color: "#f0abfc", ref: "LUM", shape: "light", props: [nom, { key: "hauteur", label: "Hauteur (m)", type: "number" }, { key: "puissance", label: "Puissance (W)", type: "number" }], defaults: { nom: "", hauteur: 6, puissance: 1000 } });
  def({ type: "baes", name: "Éclairage de secours (BAES)", cat: "Éclairage", layer: "secu", w: 0.7, h: 0.4, color: "#16a34a", ref: "BAES", shape: "symbol", text: "BAES", bg: "#fff", fg: "#16a34a", props: [{ key: "autonomie", label: "Autonomie (h)", type: "number" }, { key: "type", label: "Type", type: "select", options: ["BAES évacuation", "BAES ambiance", "Projecteur secours", "Bloc portatif"] }], defaults: { autonomie: 1, type: "BAES évacuation" } });

  // Sécurité & secours
  def({ type: "issue", name: "Sortie de secours", cat: "Sécurité & secours", layer: "secu", w: 2, h: 1, color: "#16a34a", ref: "SS", shape: "exit",
    props: [{ key: "largeur", label: "Largeur libre (m)", type: "number", step: 0.1 }, { key: "baes", label: "Balisée (BAES / panneau)", type: "checkbox" }, { key: "gardee", label: "Gardée / ouverte en permanence", type: "checkbox" }], defaults: { largeur: 2, baes: true, gardee: true } });
  def({ type: "extincteur", name: "Extincteur", cat: "Sécurité & secours", layer: "secu", w: 0.6, h: 0.6, color: "#dc2626", ref: "EXT", shape: "symbol", round: true, text: "E",
    props: [{ key: "agent", label: "Agent", type: "select", options: ["Eau + additif 6 L", "Poudre ABC 6 kg", "Poudre ABC 9 kg", "CO₂ 2 kg", "CO₂ 5 kg", "Couverture anti-feu"] }, { key: "controle", label: "Date de contrôle", type: "text" }], defaults: { agent: "Poudre ABC 6 kg", controle: "" } });
  def({ type: "hydrant", name: "Bouche / poteau incendie", cat: "Sécurité & secours", layer: "secu", w: 0.8, h: 0.8, color: "#b91c1c", ref: "PI", shape: "symbol", round: true, text: "PI", props: [{ key: "type", label: "Type", type: "select", options: ["Poteau incendie", "Bouche incendie", "Réserve d'eau"] }, { key: "debit", label: "Débit (m³/h)", type: "number" }], defaults: { type: "Poteau incendie", debit: 60 } });
  def({ type: "secours", name: "Poste de secours", cat: "Sécurité & secours", layer: "secu", w: 6, h: 4, color: "#16a34a", ref: "PS", shape: "symbol",
    glyph: (it, s) => `<path d="M${-s * 0.12} ${-s * 0.35}h${s * 0.24}v${s * 0.23}h${s * 0.23}v${s * 0.24}h${-s * 0.23}v${s * 0.23}h${-s * 0.24}v${-s * 0.23}h${-s * 0.23}v${-s * 0.24}h${s * 0.23}z" fill="#fff"/>`,
    props: [nom, { key: "secouristes", label: "Secouristes", type: "number" }, { key: "ambulance", label: "Ambulance sur site", type: "checkbox" }], defaults: { nom: "POSTE DE SECOURS", secouristes: 4, ambulance: true } });
  def({ type: "dae", name: "Défibrillateur (DAE)", cat: "Sécurité & secours", layer: "secu", w: 0.6, h: 0.6, color: "#15803d", ref: "DAE", shape: "symbol", text: "DAE", props: [], defaults: {} });
  def({ type: "rassemblement", name: "Point de rassemblement", cat: "Sécurité & secours", layer: "secu", w: 2, h: 2, color: "#16a34a", ref: "PR", shape: "symbol", text: "PR", props: [{ key: "capacite", label: "Capacité (pers.)", type: "number" }], defaults: { capacite: 500 } });
  def({ type: "securite", name: "Poste sécurité / stewards", cat: "Sécurité & secours", layer: "secu", w: 1, h: 1, color: "#1d4ed8", ref: "S", shape: "symbol", round: true, text: "S", props: [{ key: "agents", label: "Agents", type: "number" }, { key: "role", label: "Rôle", type: "text" }], defaults: { agents: 2, role: "Contrôle accès" } });
  def({ type: "police", name: "Police / Ambulance (véhicule)", cat: "Sécurité & secours", layer: "secu", w: 5.5, h: 2.2, color: "#1e40af", ref: "VEH", shape: "vehicle", short: "POLICE", props: [nom], defaults: { nom: "POLICE" } });

  // Sanitaires, eau & déchets (comptés dans le contrôle des ratios sanitaires)
  const SAN = "Sanitaires, eau & déchets", num = (key, label) => ({ key, label, type: "number" });
  def({ type: "wc", name: "WC (cabine)", cat: SAN, layer: "sanit", w: 1.2, h: 1.2, color: "#0ea5e9", ref: "WC", shape: "box", short: "WC", props: [num("cabines", "Cabines"), num("pmr", "Dont PMR"), { key: "type", label: "Type", type: "select", options: ["WC chimique", "WC autonome à chasse", "WC raccordé égout", "WC sec"] }], defaults: { cabines: 1, pmr: 0, type: "WC chimique" } });
  def({ type: "wcpmr", name: "WC PMR", cat: SAN, layer: "sanit", w: 2.2, h: 2.2, color: "#0369a1", ref: "WC", shape: "box", short: "WC PMR", props: [num("cabines", "Cabines")], defaults: { cabines: 1 } });
  def({ type: "urinoir", name: "Urinoir", cat: SAN, layer: "sanit", w: 1.6, h: 1.6, color: "#0ea5e9", ref: "UR", shape: "box", short: "URINOIR", props: [num("places", "Places"), { key: "type", label: "Type", type: "select", options: ["Urinoir 4 places", "Urinoir 6 places", "Urinoir mural", "Uritrottoir / sec"] }], defaults: { places: 4, type: "Urinoir 4 places" } });
  def({ type: "blocsan", name: "Bloc sanitaire (container)", cat: SAN, layer: "sanit", w: 6.06, h: 2.44, color: "#0284c7", ref: "SAN", shape: "box", short: "SANITAIRES", props: [nom, num("cabines", "WC (cabines)"), num("pmr", "Dont PMR"), num("urinoirs", "Places urinoir"), num("lavabos", "Lavabos / lave-mains"), num("douches", "Douches")], defaults: { nom: "BLOC SANITAIRE", cabines: 4, pmr: 0, urinoirs: 3, lavabos: 2, douches: 0 } });
  def({ type: "eau", name: "Point d'eau potable", cat: SAN, layer: "sanit", w: 1, h: 1, color: "#0284c7", ref: "EAU", shape: "symbol", round: true, text: "EAU", props: [num("robinets", "Robinets"), { key: "raccord", label: "Alimentation", type: "select", options: ["Réseau (compteur / borne)", "Citerne / cuve", "Fontaine à eau", "Bouteilles / distribution"] }, { key: "gratuit", label: "Eau gratuite pour le public", type: "checkbox" }], defaults: { robinets: 4, raccord: "Réseau (compteur / borne)", gratuit: true } });
  def({ type: "lavemains", name: "Lave-mains", cat: SAN, layer: "sanit", w: 1.2, h: 0.6, color: "#0ea5e9", ref: "LM", shape: "box", short: "LAVE-MAINS", props: [num("postes", "Postes")], defaults: { postes: 2 } });
  def({ type: "douche", name: "Douches", cat: SAN, layer: "sanit", w: 2.4, h: 1.2, color: "#0891b2", ref: "DO", shape: "box", short: "DOUCHES", props: [num("postes", "Postes")], defaults: { postes: 2 } });
  def({ type: "raccordeau", name: "Raccordement eau / égout", cat: SAN, layer: "sanit", w: 0.8, h: 0.8, color: "#1d4ed8", ref: "RE", shape: "symbol", text: "RE", props: [nom, { key: "type", label: "Type", type: "select", options: ["Borne / compteur eau", "Bouche d'égout", "Fosse / cuve eaux usées", "Vidange"] }], defaults: { nom: "", type: "Borne / compteur eau" } });
  def({ type: "poubelle", name: "Poubelle", cat: SAN, layer: "sanit", w: 0.7, h: 0.7, color: "#4b5563", ref: "POU", shape: "symbol", round: true, text: "P", props: [{ key: "type", label: "Type", type: "select", options: ["Poubelle 240 L", "Poubelle 120 L", "Tri PMC / verre / résiduel", "Cendrier"] }], defaults: { type: "Poubelle 240 L" } });
  def({ type: "conteneur", name: "Conteneur déchets", cat: SAN, layer: "sanit", w: 2.4, h: 1.4, color: "#374151", ref: "CD", shape: "box", short: "DÉCHETS", props: [nom, { key: "volume", label: "Volume (m³)", type: "number" }, { key: "flux", label: "Flux", type: "select", options: ["Tout-venant", "PMC", "Verre", "Carton", "Organique", "Huiles usagées"] }], defaults: { nom: "", volume: 1.1, flux: "Tout-venant" } });


  // Accès
  def({ type: "entree", name: "Entrée / contrôle", cat: "Accès", layer: "acces", w: 6, h: 3, color: "#2563eb", ref: "ENT", shape: "entrance", short: "ENTRÉE",
    props: [nom, { key: "couloirs", label: "Couloirs de contrôle", type: "number" }, { key: "largeur", label: "Largeur (m)", type: "number" }, { key: "pmr", label: "Accès PMR", type: "checkbox" }], defaults: { nom: "ENTRÉE", couloirs: 4, largeur: 6, pmr: true } });
  def({ type: "sortie", name: "Sortie public", cat: "Accès", layer: "acces", w: 6, h: 3, color: "#0891b2", ref: "OUT", shape: "entrance", short: "SORTIE", props: [nom, { key: "largeur", label: "Largeur (m)", type: "number" }], defaults: { nom: "OUT", largeur: 6 } });
  def({ type: "acces_secours", name: "Accès pompiers / secours", cat: "Accès", layer: "acces", w: 4, h: 3, color: "#dc2626", ref: "AS", shape: "entrance", short: "ACCÈS POMPIERS", props: [nom, { key: "largeur", label: "Largeur (m)", type: "number" }], defaults: { nom: "ACCÈS POMPIERS", largeur: 4 } });
  def({ type: "parking", name: "Parking / véhicule", cat: "Accès", layer: "acces", w: 5, h: 2.5, color: "#475569", ref: "P", shape: "box", short: "P", props: [nom], defaults: { nom: "P" } });
  def({ type: "refpoint", name: "Point de référence (implantation)", cat: "Accès", layer: "annot", w: 1, h: 1, color: "#0f172a", ref: "R", shape: "refpoint", props: [{ key: "description", label: "Repère physique", type: "text" }], defaults: { description: "Angle bâtiment / borne…" } });
  def({ type: "text", name: "Texte", cat: "Annotations", layer: "annot", w: 6, h: 1.2, color: "#111827", noRef: true, shape: "text", props: [{ key: "texte", label: "Texte", type: "textarea" }, { key: "taille", label: "Taille (m)", type: "number", step: 0.1 }, { key: "gras", label: "Gras", type: "checkbox" }], defaults: { texte: "Texte", taille: 1, gras: true } });

  // Tracés automatiques
  const barrier = o => def(Object.assign({ cat: "Barrières (tracé auto)", layer: "barrieres", w: 1, h: 1, path: true, kind: "barrier", minPts: 2,
    fixed: o.style !== "cloture",
    props: [...(o.style === "cloture" ? [{ key: "module", label: "Longueur d'un élément (m)", type: "number", step: 0.05 }] : []),
      { key: "chevauchement", label: "Chevauchement autorisé", type: "checkbox" },
      ...(o.style === "heras" ? [{ key: "plot", label: "Plots (bases)", type: "select", options: Object.keys(HERAS_PLOTS) }, { key: "etais", label: "Étais (jambes de force)", type: "select", options: Object.keys(ETAIS) },
        { key: "coteEtais", label: "Étais côté", type: "select", options: ["Auto", "Gauche", "Droite"], when: p => (ETAIS[p.etais] || 0) > 0 }] : []),
      ...(o.style === "crash" ? [{ key: "profondeur", label: "Profondeur semelle (m)", type: "number", step: 0.1 }, { key: "cote", label: "Semelle côté", type: "select", options: ["Auto", "Gauche", "Droite"] }] : []),
      { key: "modele", label: "Modèle", type: "select", options: o.models }, { key: "fonction", label: "Fonction", type: "text" }],
  }, o, { defaults: Object.assign({ module: o.module, modele: o.models[0], fonction: o.fonction }, o.style === "crash" ? { profondeur: 1.2, cote: "Auto" } : o.style === "heras" ? { plot: Object.keys(HERAS_PLOTS)[0], etais: "Aucun", coteEtais: "Auto" } : {}) }));
  barrier({ type: "heras", name: "Heras (3,5 m)", color: "#ea580c", ref: "HER", style: "heras", module: 3.5, unit: "panneaux", models: ["Heras grillagée 3,5×2 m", "Heras opaque", "Heras + bâche", "Heras anti-escalade"], fonction: "Clôture" });
  barrier({ type: "nadar", name: "Nadar (2,5 m)", color: "#f97316", ref: "NAD", style: "nadar", module: 2.5, unit: "nadars", models: ["Nadar 2,5 m", "Nadar renforcée 2,5 m"], fonction: "Canalisation" });
  barrier({ type: "crash", name: "Crash barrière (1 m)", color: "#dc2626", ref: "CRA", style: "crash", module: 1, unit: "modules", models: ["Crash alu 1 m", "Crash acier 1 m", "Mojo"], fonction: "Front de scène" });
  barrier({ type: "ganivelle", name: "Ganivelle / clôture", color: "#a16207", ref: "GAN", style: "cloture", module: 2.5, unit: "éléments", models: ["Ganivelle bois", "Barrière chantier", "Chaîne + poteaux", "Rubalise"], fonction: "Délimitation" });

  const zoneProps = [nom, { key: "usage", label: "Usage", type: "select", options: ["Public", "Périmètre événement", "Backstage / accès restreint", "Technique", "Interdite au public", "PMR", "Stockage"] },
    { key: "densite", label: "Densité (pers./m²)", type: "number", step: 0.25 }, { key: "effectif", label: "Effectif imposé (0 = calculé)", type: "number" }];
  const zone = o => def(Object.assign({ cat: "Zones & périmètres", layer: "zones", w: 1, h: 1, path: true, kind: "zone", closed: true, minPts: 3, props: zoneProps }, o));
  zone({ type: "zonePublic", name: "Zone public (effectif)", color: "#2563eb", ref: "ZP", fill: 0.08, sw: 0.15, defaults: { nom: "ZONE PUBLIC", usage: "Public", densite: 2, effectif: 0 } });
  zone({ type: "perimetre", name: "Périmètre de l'événement", color: "#b91c1c", ref: "PER", fill: 0.0, sw: 0.3, dash: "2 0.6 0.4 0.6", defaults: { nom: "PÉRIMÈTRE", usage: "Périmètre événement", densite: 0, effectif: 0 } });
  zone({ type: "zoneBack", name: "Zone backstage / restreinte", color: "#7c3aed", ref: "ZB", sw: 0.15, dash: "0.6 0.3", hatch: true, defaults: { nom: "BACKSTAGE", usage: "Backstage / accès restreint", densite: 0, effectif: 0 } });
  zone({ type: "zoneInterdite", name: "Zone interdite / sécurité", color: "#dc2626", ref: "ZI", sw: 0.15, hatch: true, defaults: { nom: "ZONE INTERDITE", usage: "Interdite au public", densite: 0, effectif: 0 } });
  zone({ type: "parkingZone", name: "Zone parking (places)", color: "#475569", ref: "PK", fill: 0.1, sw: 0.12, dash: "1 0.5", per: { m2: 25, unit: "places" }, props: [nom, { key: "m2", label: "m² par véhicule (allées comprises)", type: "number" }, { key: "usage", label: "Usage", type: "select", options: ["Public", "Staff / artistes", "PMR", "Livraisons", "Vélos"] }], defaults: { nom: "PARKING", m2: 25, usage: "Public", densite: 0, effectif: 0 } });
  zone({ type: "camping", name: "Zone camping (tentes)", color: "#15803d", ref: "CP", fill: 0.1, sw: 0.12, per: { m2: 15, pers: 2.5, unit: "tentes" }, props: [nom, { key: "m2", label: "m² par tente (allées comprises)", type: "number" }, { key: "pers", label: "Personnes par tente", type: "number", step: 0.5 }], defaults: { nom: "CAMPING", m2: 15, pers: 2.5, densite: 0, effectif: 0 } });
  zone({ type: "zoneTech", name: "Zone technique / stock", color: "#64748b", ref: "ZT", fill: 0.12, sw: 0.12, defaults: { nom: "STOCK", usage: "Stockage", densite: 0, effectif: 0 } });
  def({ type: "salle", name: "Salle / pièce (effectif)", cat: INT, layer: "zones", w: 1, h: 1, color: "#0f766e", ref: "SAL", path: true, kind: "zone", closed: true, minPts: 3, fill: 0.06, sw: 0.05, props: zoneProps, defaults: { nom: "SALLE", usage: "Public", densite: 1, effectif: 0 } });

  const band = o => def(Object.assign({ cat: "Circulations (tracé)", layer: "acces", w: 1, h: 1, path: true, kind: "band", minPts: 2,
    props: [nom, { key: "largeur", label: "Largeur libre (m)", type: "number", step: 0.1 }, { key: "usage", label: "Usage", type: "select", options: ["Allée public", "Voie pompiers / engins", "Voie de service", "Circulation véhicules", "Cheminement PMR", "Couloir d'évacuation", "File d'attente"] }, { key: "sens", label: "Sens de circulation", type: "select", options: ["Aucun", "Sens unique", "Double sens"] }] }, o));
  band({ type: "allee", name: "Allée / circulation", color: "#0891b2", ref: "AL", defaults: { nom: "Allée", largeur: 3, usage: "Allée public" } });
  band({ type: "voiePompiers", name: "Voie pompiers (4 m)", color: "#dc2626", ref: "VP", defaults: { nom: "Voie pompiers", largeur: 4, usage: "Voie pompiers / engins" } });
  band({ type: "routeVehicules", name: "Circulation véhicules", color: "#334155", ref: "CV", defaults: { nom: "Véhicules", largeur: 3.5, usage: "Circulation véhicules", sens: "Sens unique" } });
  band({ type: "fluxPublic", name: "Flux public (sens)", color: "#9333ea", ref: "FX", defaults: { nom: "Flux", largeur: 3, usage: "Allée public", sens: "Sens unique" } });
  band({ type: "evac", name: "Chemin d'évacuation", color: "#16a34a", ref: "EV", defaults: { nom: "Évacuation", largeur: 2, usage: "Couloir d'évacuation" } });
  def({ type: "cable", name: "Câble électrique (tracé)", cat: "Électricité", layer: "elec", w: 1, h: 1, color: "#ca8a04", ref: "CAB", path: true, kind: "cable", minPts: 2,
    props: [{ key: "section", label: "Section (mm²)", type: "number" }, { key: "intensite", label: "Intensité (A)", type: "number" }, { key: "pose", label: "Pose", type: "select", options: ["Au sol + passe-câbles", "Aérien (≥ 4,5 m)", "Enterré / fourreau"] }, { key: "marge", label: "Mou (%)", type: "number" }],
    defaults: { section: 16, intensite: 63, pose: "Au sol + passe-câbles", marge: 10 } });
  const lineProps = [nom, { key: "fleche", label: "Flèche", type: "select", options: ["Aucune", "Fin", "Deux bouts"] }, { key: "style", label: "Style", type: "select", options: ["Plein", "Tirets", "Pointillés"] }, { key: "epaisseur", label: "Épaisseur (m)", type: "number", step: 0.05 }];
  def({ type: "fleche", name: "Flèche", cat: "Annotations", layer: "annot", w: 1, h: 1, color: "#dc2626", noRef: true, path: true, kind: "line", minPts: 2, props: lineProps, defaults: { nom: "", fleche: "Fin", style: "Plein", epaisseur: 0.25 } });
  def({ type: "trait", name: "Trait / polyligne", cat: "Annotations", layer: "annot", w: 1, h: 1, color: "#0f172a", noRef: true, path: true, kind: "line", minPts: 2, props: lineProps, defaults: { nom: "", fleche: "Aucune", style: "Plein", epaisseur: 0.1 } });
  def({ type: "mainlevee", name: "Dessin à main levée", cat: "Annotations", layer: "annot", w: 1, h: 1, color: "#7c3aed", noRef: true, path: true, kind: "line", minPts: 2, freehand: true, props: lineProps, defaults: { nom: "", fleche: "Aucune", style: "Plein", epaisseur: 0.15 } });
  const shapeProps = [nom, { key: "forme", label: "Forme", type: "select", options: ["Rectangle", "Ellipse"] }, { key: "remplissage", label: "Remplissage (0 à 1)", type: "number", step: 0.05 }, { key: "style", label: "Contour", type: "select", options: ["Plein", "Tirets"] }, { key: "epaisseur", label: "Épaisseur (m)", type: "number", step: 0.05 }];
  def({ type: "rectangle", name: "Rectangle", cat: "Annotations", layer: "annot", w: 6, h: 4, color: "#0ea5e9", noRef: true, shape: "shapeRect", props: shapeProps, defaults: { nom: "", forme: "Rectangle", remplissage: 0.12, style: "Plein", epaisseur: 0.1 } });
  def({ type: "ellipse", name: "Cercle / ellipse", cat: "Annotations", layer: "annot", w: 5, h: 5, color: "#f59e0b", noRef: true, shape: "shapeRect", props: shapeProps, defaults: { nom: "", forme: "Ellipse", remplissage: 0.12, style: "Plein", epaisseur: 0.1 } });
  def({ type: "dim", name: "Cote", cat: "Annotations", layer: "annot", w: 1, h: 1, color: "#0f172a", noRef: true, path: true, kind: "dim", minPts: 2, maxPts: 2, hidden: true,
    props: [{ key: "texte", label: "Commentaire", type: "text" }, { key: "taille", label: "Taille texte (m, 0 = auto)", type: "number", step: 0.1 }], defaults: { texte: "", taille: 0 } });

  const BY = {};
  T.forEach(d => { BY[d.type] = d; });
  const BY_LAYER = k => (LAYERS.some(l => l.id === k) ? k : "structures");

  FP.catalog = {
    TABLE_CUSTOM, HERAS_PLOTS, ETAIS, plotOf, gapsOf, tableCell, tableSvg, BENCH, fitPanels, fitClosed, fitVertex, modOf: it => modOf(it, BY[it.type] || {}), openingsOf, OPEN_TYPES, seatLayout, tableLayout, TABLES, tableOf, syncTable, seatsAround,
    /* recalcule l'emprise d'un objet paramétrique (gradin, tables) depuis ses réglages */
    autoSize(it) {
      const d = BY[it.type]; if (!d || !d.auto) return;
      if (d.auto === "seats") { it.props = Object.assign({}, SEAT_DEF, it.props); const L = seatLayout(it); it.w = +L.W.toFixed(3); it.h = +L.H.toFixed(3); }
      if (d.auto === "tables") { syncTable(it.props); const L = tableLayout(it); it.w = +L.W.toFixed(3); it.h = +L.H.toFixed(3); }
      if (d.auto === "door") it.w = Math.max(0.3, +it.props.largeur || it.w);
    },
    /* l'inverse : après un redimensionnement à la souris, nombre de sièges / rangs / tables qui tiennent */
    fitToSize(it, w, h) {
      const d = BY[it.type]; if (!d || !d.auto) return;
      if (d.auto === "door") { it.props.largeur = +w.toFixed(3); it.w = +w.toFixed(3); it.h = h; return; }
      if (d.auto === "seats") {
        const p = it.props;
        for (const [k, dim, get] of [["places", w, () => seatLayout(it).W], ["rangs", h, () => seatLayout(it).H]]) {
          p[k] = 1; while (p[k] < 400 && get() <= dim + 1e-6) p[k]++; if (get() > dim + 1e-6 && p[k] > 1) p[k]--;
        }
      } else {
        const L = tableLayout(it), p = it.props;
        p.colonnes = Math.max(1, Math.floor((w + L.eL) / (L.cw + L.eL) + 1e-6)); p.rangees = Math.max(1, Math.floor((h + L.e) / (L.chh + L.e) + 1e-6));
      }
      this.autoSize(it);
    },
    LAYERS, list: T, by: BY, SHAPES, PATHS, pathD,
    /* « Mes éléments » : définitions créées par l'utilisateur (nom, taille, couleur, image vue de dessus) */
    register(o) {
      if (!o || !o.type || !/^my_/.test(o.type)) return null;
      const src = { type: o.type, name: String(o.name || "Élément").slice(0, 60), short: String(o.short || "").slice(0, 12), w: Math.max(0.05, +o.w || 1), h: Math.max(0.05, +o.h || 1), color: o.color || "#64748b", layer: BY_LAYER(o.layer), forme: o.forme === "Ellipse" ? "Ellipse" : "Rectangle", img: typeof o.img === "string" && /^data:image\//.test(o.img) ? o.img : "" };
      const d = { type: src.type, name: src.name, cat: "★ Mes éléments", layer: src.layer, w: src.w, h: src.h, color: src.color, ref: (src.short || src.name).replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase() || "X", shape: "custom", custom: true, src, props: [nom], defaults: { nom: "" } };
      const i = T.findIndex(x => x.type === d.type);
      if (i >= 0) T[i] = d; else T.push(d);
      BY[d.type] = d;
      return d;
    },
    unregister(type) { const i = T.findIndex(x => x.type === type && x.custom); if (i >= 0) T.splice(i, 1); delete BY[type]; },
    get: t => BY[t],

    /* SVG d'un objet dans le repère monde */
    draw(it) {
      const d = BY[it.type];
      if (!d) return "";
      if (d.path) {
        if (!it.pts || it.pts.length < (d.minPts || 2)) return "";
        return PATHS[d.kind](it, d);
      }
      const k = this.visK(it);
      return `<g transform="translate(${n3(it.x)},${n3(it.y)}) rotate(${n3(it.rot || 0)})${k !== 1 ? ` scale(${k})` : ""}">${SHAPES[d.shape](it, d)}</g>`;
    },
    /* agrandissement visuel des symboles (lisibilité du plan, l'emprise réelle reste w × h) */
    visK(it) {
      const d = BY[it.type];
      if (!d || d.path || !["symbol", "exit", "light"].includes(d.shape)) return 1;
      const k = Math.max(1, +(FP.store && FP.store.doc.symbolScale) || 1);
      // seuls les petits symboles sont agrandis (un poste de secours 6×4 reste à sa taille réelle)
      return Math.min(k, Math.max(1, (1.2 * k) / Math.max(it.w, it.h)));
    },

    quantities(it) {
      const d = BY[it.type];
      const q = {};
      if (d && d.auto === "seats") { const L = seatLayout(it); return { seats: L.count, rows: L.R, maxSeg: L.maxSeg, passage: L.passage }; }
      if (d && d.auto === "tables") { const L = tableLayout(it); return { tables: L.count, seats: L.t.standing ? 0 : L.seats, standing: L.t.standing ? L.count * L.places : 0, benches: L.t.bench ? 2 * L.count : 0 }; }
      if (d && d.type === "brasserie") return { seats: +it.props.places || 0, tables: 1, benches: 2 };
      if (d && (d.type === "tableRound" || d.type === "mangedebout")) return { seats: +it.props.places || 0 };
      if (d && d.type === "tableRect") return { seats: it.props.chaises ? 2 * Math.max(1, Math.floor(it.w / 0.6)) : 0 };
      if (d && d.type === "chair") return { seats: 1 };
      if (!d || !d.path) return q;
      q.length = G.length(it.pts, it.closed);
      if (d.kind === "barrier") {
        const lay = barrierLayout(it, d);
        q.units = lay.reduce((a, s) => a + s.n - s.removed.size, 0);
        q.module = modOf(it, d);
        q.overlaps = lay.filter(s => s.over).map(s => ({ seg: s.i, m: s.over }));
        const breaks = lay.filter(s => s.over && s.n > 1).length;
        // ouvertures : chaque groupe d'éléments retirés coupe la clôture en une portion de plus (2 pieds, plus de collier)
        q.openings = lay.reduce((a, s) => a.concat(s.ops.filter(o => [...s.removed].some(k => Math.min(s.starts[k] + s.mod, o.t1) - Math.max(s.starts[k], o.t0) > 0.05)).map(o => o.e)), []);
        q.removed = lay.reduce((a, s) => a + s.removed.size, 0);
        q.gaps = d.style === "crash" ? [] : lay.reduce((a, sg) => a.concat(sg.removed.size ? gapsOf(it, d, sg) : []), []);
        const groups = lay.reduce((a, s) => a + [...s.removed].filter(k => !s.removed.has(k - 1)).length, 0);
        if (d.style === "heras") {
          q.feet = q.units + (it.closed ? 0 : 1) + breaks + groups; q.clamps = Math.max(0, (it.closed ? q.units : q.units - 1) - breaks - groups);
          const ev = stayEvery(it);
          q.stays = ev ? lay.reduce((a, sg) => a + sg.starts.filter((_, k) => !sg.removed.has(k) && k % ev === Math.floor(ev / 2)).length, 0) : 0;
          const P = plotOf(it);
          q.plot = (it.props.plot || Object.keys(HERAS_PLOTS)[0]).split(" ")[0].toLowerCase();
          q.feetKg = (q.feet + q.stays) * P.kg;
        }
      }
      if (d.kind === "zone") {
        q.area = G.area(it.pts);
        q.capacity = +it.props.effectif > 0 ? +it.props.effectif : Math.floor(q.area * (+it.props.densite || 0));
        if (d.per) { q.places = Math.floor(q.area / (+it.props.m2 || d.per.m2)); if (d.per.pers) q.capacity = Math.floor(q.places * (+it.props.pers || d.per.pers)); }
      }
      if (d.kind === "band") q.area = q.length * (+it.props.largeur || 0);
      if (d.kind === "cable") q.withSlack = q.length * (1 + (+it.props.marge || 0) / 100);
      return q;
    },

    /* résumé court d'un objet pour les listes et rapports */
    summary(it) {
      const d = BY[it.type], p = it.props || {}, q = this.quantities(it);
      if (!d) return "";
      switch (d.kind) {
        case "barrier": return `${G.fmt(q.length, 1)} m — ${q.units} ${d.unit} de ${G.fmt(q.module)} m` + (q.feet ? ` + ${q.feet} plots` : "") + (q.openings && q.openings.length ? ` — ${q.openings.length} ouverture(s)` : "") + (q.overlaps.length ? ` — ${q.overlaps.length} chevauchement(s)` : "");
        case "zone": return `${G.fmt(q.area, 0)} m²` + (q.places != null ? ` — ${q.places} ${d.per.unit}` : "") + (q.capacity ? ` — ${q.capacity} pers.` : "");
        case "band": return `${G.fmt(q.length, 1)} m × ${G.fmt(+p.largeur, 1)} m`;
        case "cable": return `${Math.ceil(q.withSlack)} m (${p.section} mm², ${p.intensite} A)`;
        case "dim": return `${G.fmt(q.length)} m`;
        case "line": return `${G.fmt(q.length, 1)} m`;
        case "wall": return `${G.fmt(q.length, 1)} m de mur, ép. ${G.fmt(+p.epaisseur || 0.2)} m`;
      }
      if (d.auto === "seats") return `${q.seats} places (${q.rows} rangs × ${p.places}) — passage ${G.fmt(q.passage)} m`;
      if (d.auto === "tables") return `${q.tables} tables · ${q.seats || q.standing} places`;
      if (d.layer === "elec" && p.intensite) return `${p.intensite} A ${p.tension || ""}`;
      if (it.type === "extincteur") return p.agent;
      if (it.type === "issue") return `${G.fmt(+p.largeur || it.w, 1)} m libres`;
      if (it.type === "wc" || it.type === "wcpmr") return `${+p.cabines || 0} cabine(s)` + (+p.pmr ? ` dont ${p.pmr} PMR` : "");
      if (it.type === "blocsan") return `${+p.cabines || 0} WC, ${+p.urinoirs || 0} urinoirs, ${+p.lavabos || 0} lavabos`;
      if (it.type === "urinoir") return `${+p.places || 0} places`;
      if (it.type === "eau") return `${+p.robinets || 0} robinet(s)`;
      if (it.type === "lavemains" || it.type === "douche") return `${+p.postes || 0} poste(s)`;
      return `${G.fmt(it.w, 1)} × ${G.fmt(it.h, 1)} m`;
    },

    /* petite icône pour la bibliothèque / légende (SVG autonome) */
    icon(d, size) {
      size = size || 34;
      let it;
      if (d.path) {
        const pts = d.kind === "zone" ? [[-1.6, -1], [1.6, -1.2], [1.8, 1.1], [-1.4, 1.2]] : d.kind === "dim" ? [[-1.6, 0], [1.6, 0]] : [[-1.7, 1], [-0.4, -0.9], [1.7, -0.6]];
        it = { id: "ic" + d.type, type: d.type, pts, closed: d.kind === "zone", color: d.color, props: Object.assign({}, d.defaults, { nom: "", module: d.kind === "barrier" ? 0.9 : undefined, largeur: d.kind === "band" ? 0.8 : undefined, profondeur: 0.4 }) };
        let s;
        if (d.kind === "zone") s = `<path d="${pathD(pts, true)}" fill="${d.color}" fill-opacity="0.25" stroke="${d.color}" stroke-width="0.12" ${d.dash ? 'stroke-dasharray="0.4 0.15"' : ""}/>`;
        else if (d.kind === "band") s = `<path d="${pathD(pts)}" fill="none" stroke="${d.color}" stroke-opacity="0.35" stroke-width="0.8"/><path d="${pathD(pts)}" fill="none" stroke="${d.color}" stroke-width="0.08" stroke-dasharray="0.3 0.15"/>`;
        else if (d.kind === "cable") s = `<path d="${pathD(pts)}" fill="none" stroke="${d.color}" stroke-width="0.18" stroke-dasharray="0.4 0.15"/>`;
        else s = PATHS[d.kind](it, d).replace(/<g transform[^>]*><text[\s\S]*?<\/text><\/g>$/, "");
        return `<svg viewBox="-2 -1.5 4 3" width="${size}" height="${size * 0.75}" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
      }
      const k = Math.max(d.w, d.h);
      const w = (d.w / k) * 3.4, h = (d.h / k) * 3.4;
      it = { type: d.type, x: 0, y: 0, rot: 0, w: Math.max(w, 0.9), h: Math.max(h, 0.9), color: d.color, props: Object.assign({}, d.defaults, { nom: "" }) };
      if (d.shape === "symbol" || d.shape === "exit") { it.w = Math.max(w, 1.6); it.h = Math.max(h, 1.6); if (d.w / d.h > 1.6) it.h = it.w / 1.8; }
      return `<svg viewBox="-2 -1.5 4 3" width="${size}" height="${size * 0.75}" xmlns="http://www.w3.org/2000/svg">${SHAPES[d.shape](it, d)}</svg>`;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
