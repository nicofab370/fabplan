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
    return `<text x="0" y="${n3(fs * 0.35)}" text-anchor="middle" font-size="${n3(fs)}" font-weight="700" font-family="Arial,Helvetica,sans-serif" fill="${color || "#111"}">${esc(txt)}</text>`;
  }
  function rect(it, o = {}) {
    const w = it.w, h = it.h;
    return `<rect x="${n3(-w / 2)}" y="${n3(-h / 2)}" width="${n3(w)}" height="${n3(h)}" rx="${o.rx || 0}" fill="${o.fill || it.color}" fill-opacity="${o.op != null ? o.op : 0.3}" stroke="${o.stroke || it.color}" stroke-width="${o.sw || Math.max(0.05, Math.min(w, h) * 0.03)}" ${o.dash ? `stroke-dasharray="${o.dash}"` : ""}/>`;
  }
  function cross(it) {
    const w = it.w / 2, h = it.h / 2, sw = Math.max(0.04, Math.min(it.w, it.h) * 0.012);
    return `<path d="M${-w} ${-h}L${w} ${h}M${w} ${-h}L${-w} ${h}" stroke="${it.color}" stroke-width="${n3(sw)}" fill="none"/>`;
  }

  const SHAPES = {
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
      return rect(it, { op: 0.3, rx: 0.2 }) + `<rect x="${n3(it.w / 2 - cab)}" y="${n3(-it.h / 2)}" width="${n3(cab)}" height="${n3(it.h)}" fill="${it.color}" fill-opacity="0.6"/>` + label({ w: it.w - cab, h: it.h }, it.props.nom || d.short);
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
      const pw = +it.props.pasL || 0.5, pd = +it.props.pasP || 0.9;
      const nx = Math.max(1, Math.floor(it.w / pw)), ny = Math.max(1, Math.floor(it.h / pd));
      let s = rect(it, { op: 0.05, dash: "0.3 0.2" });
      if (nx * ny <= 2500) {
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          s += `<rect x="${n3(-it.w / 2 + i * pw + 0.05)}" y="${n3(-it.h / 2 + j * pd + 0.05)}" width="${n3(pw - 0.1)}" height="0.42" fill="${it.color}" fill-opacity="0.35"/>`;
        }
      }
      return s + label(it, nx * ny + " places", Math.min(1.2, it.w / 8), "#111");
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
        `<path d="M${n3(-it.w * 0.3)} 0 L${n3(it.w * 0.25)} 0 M${n3(it.w * 0.08)} ${n3(-it.h * 0.25)} L${n3(it.w * 0.3)} 0 L${n3(it.w * 0.08)} ${n3(it.h * 0.25)}" stroke="#fff" stroke-width="${n3(s * 0.12)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    },
    entrance(it, d) {
      const c = it.color;
      return `<rect x="${n3(-it.w / 2)}" y="${n3(-it.h / 2)}" width="${n3(it.w)}" height="${n3(it.h)}" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="0.08" stroke-dasharray="0.4 0.2"/>` +
        `<path d="M0 ${n3(-it.h / 2)} L0 ${n3(it.h / 2 - 0.2)} M${n3(-Math.min(0.8, it.w / 4))} ${n3(it.h / 2 - 0.9)} L0 ${n3(it.h / 2 - 0.1)} L${n3(Math.min(0.8, it.w / 4))} ${n3(it.h / 2 - 0.9)}" stroke="${c}" stroke-width="0.25" fill="none"/>` +
        label({ w: it.w, h: it.h }, it.props.nom || d.short, Math.min(0.9, it.w / 6), c);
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

  function sideSign(it, a, b) {
    const s = it.props.cote;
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
  function barrierLayout(it, d) {
    const mod = modOf(it, d);
    const out = [];
    G.segs(it.pts, it.closed).forEach(([a, b], i) => {
      const L = G.dist(a, b);
      if (L < 1e-6) return;
      const n = Math.max(1, Math.ceil(L / mod - 0.005));
      const over = n * mod - L > 0.005 ? n * mod - L : 0;
      const starts = [];
      for (let k = 0; k < n; k++) starts.push(k === n - 1 && over && n > 1 ? L - mod : k * mod);
      out.push({ i, a, b, L, n, mod, over, starts, ux: (b[0] - a[0]) / L, uy: (b[1] - a[1]) / L });
    });
    return out;
  }
  /* recale un tracé en éléments entiers : chaque segment garde sa direction, sa longueur est
     arrondie au nombre entier d'éléments le plus proche (min. 1). Segment de fermeture laissé tel quel. */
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
  function overTag(it, a, ux, uy, at, over, ang) {
    const ok = !!it.props.chevauchement, c = ok ? "#d97706" : "#dc2626";
    const x = a[0] + ux * (at + Math.min(over, 3.5) / 2), y = a[1] + uy * (at + Math.min(over, 3.5) / 2);
    if (ang > 90 || ang < -90) ang += 180;
    return `<g transform="translate(${n3(x)},${n3(y)}) rotate(${n3(ang)})"><text class="lbl" y="1.1" text-anchor="middle" font-size="0.55" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${c}" stroke="#fff" stroke-width="0.12" paint-order="stroke">${ok ? "" : "⚠ "}chevauch. ${G.fmt(over)} m</text></g>`;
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

  const PATHS = {
    barrier(it, d) {
      const col = it.color;
      let s = "";
      const lay = barrierLayout(it, d);
      lay.forEach(({ a, b, n, L, mod, over, starts, ux, uy }) => {
        const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
        if (d.style === "crash") {
          const sg = sideSign(it, a, b), dep = +it.props.profondeur || 1.2;
          starts.forEach((st, k) => {
            const ov = over && k === n - 1 && n > 1;
            s += `<g transform="translate(${n3(a[0] + ux * st)},${n3(a[1] + uy * st)}) rotate(${n3(ang)})"><rect x="0.02" y="${sg > 0 ? 0 : -dep}" width="${n3(mod - 0.04)}" height="${dep}" fill="${col}" fill-opacity="${ov ? 0.35 : 0.2}" stroke="${col}" stroke-width="0.04" ${ov ? 'stroke-dasharray="0.15 0.1"' : ""}/><line x1="0" y1="0" x2="${n3(mod)}" y2="0" stroke="${col}" stroke-width="0.2"/></g>`;
          });
          if (over) s += overTag(it, a, ux, uy, Math.max(0, L - mod), over, ang);
          return;
        }
        // un trait par élément ; l'élément qui chevauche est décalé pour rester lisible
        const off = d.style === "heras" ? 0.22 : 0.15;
        starts.forEach((st, k) => {
          const ov = over && k === n - 1 && n > 1, nx = -uy * (ov ? off : 0), ny = ux * (ov ? off : 0);
          const x0 = a[0] + ux * st + nx, y0 = a[1] + uy * st + ny, x1 = x0 + ux * mod, y1 = y0 + uy * mod;
          s += `<line x1="${n3(x0)}" y1="${n3(y0)}" x2="${n3(x1)}" y2="${n3(y1)}" stroke="${col}" stroke-width="${d.style === "cloture" ? 0.1 : 0.16}" ${d.style === "cloture" ? 'stroke-dasharray="0.5 0.25"' : ""}/>`;
          [[x0, y0], [x1, y1]].forEach(([x, y], e) => {
            if (!ov && e === 0 && k > 0) return; // pied partagé
            if (d.style === "heras") s += `<rect transform="translate(${n3(x)},${n3(y)}) rotate(${n3(ang)})" x="-0.1" y="-0.3" width="0.2" height="0.6" fill="${col}"/>`;
            else if (d.style === "nadar") s += `<path d="M${n3(x + uy * 0.35)} ${n3(y - ux * 0.35)}L${n3(x - uy * 0.35)} ${n3(y + ux * 0.35)}" stroke="${col}" stroke-width="0.08"/>`;
            else s += `<circle cx="${n3(x)}" cy="${n3(y)}" r="0.08" fill="${col}"/>`;
          });
        });
        if (over) s += overTag(it, a, ux, uy, Math.max(0, L - mod), over, ang);
      });
      const q = FP.catalog.quantities(it);
      return s + lengthTag(it, `${G.fmt(q.length, 1)} m · ${q.units} ${d.unit}`);
    },
    zone(it, d) {
      const q = FP.catalog.quantities(it);
      const bb = G.bbox(it.pts);
      const fs = Math.max(0.7, Math.min(2.2, Math.sqrt(q.area || 1) * 0.04));
      // le périmètre est étiqueté en haut à gauche pour ne pas masquer les zones intérieures
      const c = d.type === "perimetre" ? [bb.x0 + fs * 0.6, bb.y0 + fs * 1.6] : G.centroid(it.pts);
      const anchor = d.type === "perimetre" ? "start" : "middle";
      let s = "";
      if (d.hatch) s += `<defs><pattern id="h-${it.id}" width="1.2" height="1.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.2" stroke="${it.color}" stroke-width="0.1" stroke-opacity="0.55"/></pattern></defs>`;
      s += `<path d="${pathD(it.pts, true)}" fill="${d.hatch ? `url(#h-${it.id})` : it.color}" fill-opacity="${d.hatch ? 1 : d.fill}" stroke="${it.color}" stroke-width="${d.sw}" ${d.dash ? `stroke-dasharray="${d.dash}"` : ""} stroke-linejoin="round"/>`;
      s += `<text class="lbl" x="${n3(c[0])}" y="${n3(c[1])}" text-anchor="${anchor}" font-size="${n3(fs)}" font-weight="700" font-family="Arial,Helvetica,sans-serif" fill="${it.color}" stroke="#fff" stroke-width="${n3(fs * 0.15)}" paint-order="stroke">${esc(it.props.nom || d.name)}</text>`;
      s += `<text class="lbl" x="${n3(c[0])}" y="${n3(c[1] + fs * 1.1)}" text-anchor="${anchor}" font-size="${n3(fs * 0.65)}" font-family="Arial,Helvetica,sans-serif" fill="${it.color}" stroke="#fff" stroke-width="${n3(fs * 0.12)}" paint-order="stroke">${G.fmt(q.area, 0)} m²${q.capacity ? " · " + q.capacity + " pers." : ""}</text>`;
      return s;
    },
    band(it) {
      const lw = +it.props.largeur || 1;
      const q = FP.catalog.quantities(it);
      return `<path d="${pathD(it.pts, it.closed)}" fill="none" stroke="${it.color}" stroke-opacity="0.2" stroke-width="${lw}" stroke-linejoin="round"/>` +
        `<path d="${pathD(it.pts, it.closed)}" fill="none" stroke="${it.color}" stroke-width="0.1" stroke-dasharray="0.8 0.5"/>` +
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

  // Mobilier
  def({ type: "tableRect", name: "Table 1,8 m", cat: "Mobilier", layer: "mobilier", w: 1.8, h: 0.75, color: "#64748b", ref: "TAB", shape: "table", props: [{ key: "chaises", label: "Avec chaises", type: "checkbox" }], defaults: { chaises: true } });
  def({ type: "tableRound", name: "Table ronde Ø1,8", cat: "Mobilier", layer: "mobilier", w: 2.6, h: 2.6, color: "#64748b", ref: "TR", shape: "roundTable", props: [{ key: "places", label: "Places", type: "number" }], defaults: { places: 10 } });
  def({ type: "mangedebout", name: "Mange-debout", cat: "Mobilier", layer: "mobilier", w: 0.8, h: 0.8, color: "#64748b", ref: "MD", shape: "roundTable", props: [{ key: "places", label: "Places", type: "number" }], defaults: { places: 4 } });
  def({ type: "brasserie", name: "Set brasserie", cat: "Mobilier", layer: "mobilier", w: 2.2, h: 1.8, color: "#78716c", ref: "BR", shape: "box", short: "", text: " ", props: [{ key: "places", label: "Places", type: "number" }], defaults: { places: 8 } });
  def({ type: "chair", name: "Chaise", cat: "Mobilier", layer: "mobilier", w: 0.45, h: 0.45, color: "#475569", noRef: true, shape: "chair", props: [], defaults: {} });
  def({ type: "chairBlock", name: "Bloc de chaises (auto)", cat: "Mobilier", layer: "mobilier", w: 10, h: 6.3, color: "#475569", ref: "GR", shape: "chairBlock",
    props: [{ key: "pasL", label: "Largeur par siège (m)", type: "number", step: 0.05 }, { key: "pasP", label: "Pas entre rangs (m)", type: "number", step: 0.05 }], defaults: { pasL: 0.5, pasP: 0.9 } });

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
      ...(o.style === "crash" ? [{ key: "profondeur", label: "Profondeur semelle (m)", type: "number", step: 0.1 }, { key: "cote", label: "Semelle côté", type: "select", options: ["Auto", "Gauche", "Droite"] }] : []),
      { key: "modele", label: "Modèle", type: "select", options: o.models }, { key: "fonction", label: "Fonction", type: "text" }],
  }, o, { defaults: Object.assign({ module: o.module, modele: o.models[0], fonction: o.fonction }, o.style === "crash" ? { profondeur: 1.2, cote: "Auto" } : {}) }));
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
  zone({ type: "zoneTech", name: "Zone technique / stock", color: "#64748b", ref: "ZT", fill: 0.12, sw: 0.12, defaults: { nom: "STOCK", usage: "Stockage", densite: 0, effectif: 0 } });

  const band = o => def(Object.assign({ cat: "Circulations (tracé)", layer: "acces", w: 1, h: 1, path: true, kind: "band", minPts: 2,
    props: [nom, { key: "largeur", label: "Largeur libre (m)", type: "number", step: 0.1 }, { key: "usage", label: "Usage", type: "select", options: ["Allée public", "Voie pompiers / engins", "Voie de service", "Cheminement PMR", "Couloir d'évacuation", "File d'attente"] }] }, o));
  band({ type: "allee", name: "Allée / circulation", color: "#0891b2", ref: "AL", defaults: { nom: "Allée", largeur: 3, usage: "Allée public" } });
  band({ type: "voiePompiers", name: "Voie pompiers (4 m)", color: "#dc2626", ref: "VP", defaults: { nom: "Voie pompiers", largeur: 4, usage: "Voie pompiers / engins" } });
  band({ type: "evac", name: "Chemin d'évacuation", color: "#16a34a", ref: "EV", defaults: { nom: "Évacuation", largeur: 2, usage: "Couloir d'évacuation" } });
  def({ type: "cable", name: "Câble électrique (tracé)", cat: "Électricité", layer: "elec", w: 1, h: 1, color: "#ca8a04", ref: "CAB", path: true, kind: "cable", minPts: 2,
    props: [{ key: "section", label: "Section (mm²)", type: "number" }, { key: "intensite", label: "Intensité (A)", type: "number" }, { key: "pose", label: "Pose", type: "select", options: ["Au sol + passe-câbles", "Aérien (≥ 4,5 m)", "Enterré / fourreau"] }, { key: "marge", label: "Mou (%)", type: "number" }],
    defaults: { section: 16, intensite: 63, pose: "Au sol + passe-câbles", marge: 10 } });
  def({ type: "dim", name: "Cote", cat: "Annotations", layer: "annot", w: 1, h: 1, color: "#0f172a", noRef: true, path: true, kind: "dim", minPts: 2, maxPts: 2, hidden: true,
    props: [{ key: "texte", label: "Commentaire", type: "text" }, { key: "taille", label: "Taille texte (m, 0 = auto)", type: "number", step: 0.1 }], defaults: { texte: "", taille: 0 } });

  const BY = {};
  T.forEach(d => { BY[d.type] = d; });

  FP.catalog = {
    fitPanels, modOf: it => modOf(it, BY[it.type] || {}),
    LAYERS, list: T, by: BY, SHAPES, PATHS, pathD,
    get: t => BY[t],

    /* SVG d'un objet dans le repère monde */
    draw(it) {
      const d = BY[it.type];
      if (!d) return "";
      if (d.path) {
        if (!it.pts || it.pts.length < (d.kind === "zone" ? 3 : 2)) return "";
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
      if (!d || !d.path) return q;
      q.length = G.length(it.pts, it.closed);
      if (d.kind === "barrier") {
        const lay = barrierLayout(it, d);
        q.units = lay.reduce((a, s) => a + s.n, 0);
        q.module = modOf(it, d);
        q.overlaps = lay.filter(s => s.over).map(s => ({ seg: s.i, m: s.over }));
        const breaks = lay.filter(s => s.over && s.n > 1).length;
        if (d.style === "heras") { q.feet = q.units + (it.closed ? 0 : 1) + breaks; q.clamps = Math.max(0, (it.closed ? q.units : q.units - 1) - breaks); }
      }
      if (d.kind === "zone") {
        q.area = G.area(it.pts);
        q.capacity = +it.props.effectif > 0 ? +it.props.effectif : Math.floor(q.area * (+it.props.densite || 0));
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
        case "barrier": return `${G.fmt(q.length, 1)} m — ${q.units} ${d.unit} de ${G.fmt(q.module)} m` + (q.feet ? ` + ${q.feet} plots` : "") + (q.overlaps.length ? ` — ${q.overlaps.length} chevauchement(s)` : "");
        case "zone": return `${G.fmt(q.area, 0)} m²` + (q.capacity ? ` — ${q.capacity} pers.` : "");
        case "band": return `${G.fmt(q.length, 1)} m × ${G.fmt(+p.largeur, 1)} m`;
        case "cable": return `${Math.ceil(q.withSlack)} m (${p.section} mm², ${p.intensite} A)`;
        case "dim": return `${G.fmt(q.length)} m`;
      }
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
