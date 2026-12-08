/* FabPlan — export « Structure » : vues dessus / face / côté / iso du truss avec code couleur par longueur,
   nomenclature (pièces par section, largeur et longueur, cubes, embases), poids indicatif ; impression PDF, SVG, CSV. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc;
  const T = () => FP.truss, C = () => FP.catalog;
  const n3 = v => (Math.round(v * 1000) / 1000).toString();
  const D2R = Math.PI / 180;

  /* projections orthogonales (plan : x est, y vers le bas/sud, z haut) -> [sx, sy] écran (y vers le bas) + profondeur */
  const iso = (() => {
    const yaw = -45 * D2R, pit = 35.264 * D2R, cp = Math.cos(pit);
    const f = [-cp * Math.cos(yaw), -cp * Math.sin(yaw), -Math.sin(pit)];
    const rl = Math.hypot(f[1], f[0]), r = [f[1] / rl, -f[0] / rl, 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const W = p => [p[0], -p[1], p[2]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return { p: q => { const P = W(q); return [d(P, r), -d(P, u)]; }, z: q => -d(W(q), f) };
  })();
  const VIEWS = {
    top: { name: "Vue de dessus", p: q => [q[0], q[1]], z: q => q[2] },
    face: { name: "Vue de face (depuis le sud)", p: q => [q[0], -q[2]], z: q => q[1] },
    side: { name: "Vue de côté (depuis l'est)", p: q => [-q[1], -q[2]], z: q => q[0] },
    iso: { name: "Vue isométrique", p: iso.p, z: iso.z },
  };
  const center = pt => (pt.k === "piece" || pt.k === "leg" ? pt.o.map((v, k) => v + (pt.u[k] * pt.len) / 2) : pt.c);

  const ST = (FP.structure = {
    items(onlySel) {
      const all = S.doc.items.filter(i => T().isTruss(i) && S.visible(i));
      const sel = all.filter(i => S.sel.includes(i.id));
      return onlySel && sel.length ? sel : all;
    },
    /* une vue en SVG autonome (unités = mètres) */
    viewSvg(items, key, wpx) {
      const V = VIEWS[key], parts = [];
      items.forEach(it => T().worldParts(it).forEach(p => parts.push(p)));
      const pp = [];
      parts.forEach(p => T().lines(p).c.forEach(s => s.forEach(q => pp.push(V.p(q)))));
      if (!pp.length) return "";
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pp.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      if (key === "face" || key === "side") y1 = Math.max(y1, 0);
      const ext = Math.max(x1 - x0, y1 - y0, 1), m = ext * 0.08 + 0.5, sw = Math.max(0.02, ext / 450);
      const vb = [x0 - m - (key === "face" || key === "side" ? ext * 0.08 : 0), y0 - m, x1 - x0 + 2 * m + (key === "face" || key === "side" ? ext * 0.08 : 0), y1 - y0 + 2 * m];
      let s = "";
      const fs = ext / 38;
      if (key === "face" || key === "side") {
        // sol + niveaux (bas de chaque truss en hauteur, dessus des tours)
        s += `<line x1="${n3(vb[0])}" y1="0" x2="${n3(vb[0] + vb[2])}" y2="0" stroke="#334155" stroke-width="${n3(sw * 2)}"/>`;
        const lv = new Set();
        items.forEach(it => { const z = +it.props.z || 0, inf = T().build(it, true).info; if (z > 0) lv.add(+z.toFixed(2)); if (inf.top) lv.add(+inf.top.toFixed(2)); if (inf.clear != null) lv.add(+(z + inf.clear).toFixed(2)); });
        [...lv].sort((a, b) => a - b).forEach(z => {
          s += `<line x1="${n3(vb[0])}" y1="${n3(-z)}" x2="${n3(vb[0] + vb[2])}" y2="${n3(-z)}" stroke="#94a3b8" stroke-width="${n3(sw * 0.6)}" stroke-dasharray="${n3(fs * 0.5)} ${n3(fs * 0.3)}"/>`;
          s += `<text x="${n3(vb[0] + fs * 0.2)}" y="${n3(-z - fs * 0.25)}" font-size="${n3(fs * 0.8)}" font-family="Arial" fill="#475569">+${G.fmt(z)} m</text>`;
        });
      } else if (key === "top") {
        // contexte léger : scènes, structures, zones (aide au repérage)
        S.doc.items.filter(i => !T().isTruss(i) && S.visible(i)).forEach(i => {
          const d = C().get(i.type); if (!d || d.layer === "annot") return;
          const ol = i.pts || G.outline(i).pts;
          if (ol.every(q => q[0] < x0 - m || q[0] > x1 + m || q[1] < y0 - m || q[1] > y1 + m)) return;
          s += `<path d="M${ol.map(q => n3(q[0]) + " " + n3(q[1])).join("L")}${!i.pts || i.closed || d.kind === "zone" ? "Z" : ""}" fill="none" stroke="#cbd5e1" stroke-width="${n3(sw)}"/>`;
        });
      }
      s += T().svg(parts, V.p, pt => V.z(center(pt)), { sw, fill: 0.45 });
      if (key === "top") items.forEach(it => {
        if (!it.ref) return;
        const c = G.center(it);
        s += `<text x="${n3(c[0])}" y="${n3(c[1] - fs * 0.6)}" text-anchor="middle" font-size="${n3(fs * 0.85)}" font-weight="700" font-family="Arial" fill="#0f172a" stroke="#fff" stroke-width="${n3(fs * 0.15)}" paint-order="stroke">${esc(it.ref)}</text>`;
      });
      const hpx = Math.round((wpx * vb[3]) / vb[2]);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(n3).join(" ")}" width="${wpx}" height="${Math.min(hpx, wpx * 1.2)}" preserveAspectRatio="xMidYMid meet" style="background:#fff">${s}</svg>`;
    },
    tableHtml(B) {
      const row = r => r.k === "piece"
        ? `<tr><td><i class="sw" style="background:${r.col}"></i></td><td>${r.ref ? `<b>${esc(r.ref)}</b> ` : ""}Élément droit</td><td>${esc((r.serie ? r.serie + " " : "") + r.sec)}</td><td>${T().wLabel(r.b)}</td><td><b>${G.fmt(r.len)} m</b></td><td class="n"><b>${r.n}</b></td><td class="n">${G.fmt(r.kg / r.n, 1)}</td><td class="n">${G.fmt(r.kg, 1)}</td></tr>`
        : r.k === "cube" ? `<tr><td><i class="sw" style="background:${r.col}"></i></td><td${r.ok === false ? ' style="color:#c2410c;font-weight:700"' : ""}>${esc(r.label || "Cube / angle")}${r.serie ? " " + esc(r.serie) : ""}${r.ok === false ? " ⚠" : ""}</td><td>—</td><td>${T().wLabel(r.b)}</td><td>—</td><td class="n"><b>${r.n}</b></td><td class="n">${G.fmt(r.kg / r.n, 1)}</td><td class="n">${G.fmt(r.kg, 1)}</td></tr>`
          : `<tr><td><i class="sw" style="background:${r.col}"></i></td><td>Embase / plaque de pied</td><td>—</td><td>${Math.round(r.s * 100)} cm</td><td>—</td><td class="n"><b>${r.n}</b></td><td class="n">${G.fmt(r.kg / r.n, 1)}</td><td class="n">${G.fmt(r.kg, 1)}</td></tr>`;
      return `<table class="st-tab"><thead><tr><th></th><th>Pièce</th><th>Section</th><th>Largeur</th><th>Longueur</th><th>Qté</th><th>kg/u</th><th>kg</th></tr></thead><tbody>${B.rows.map(row).join("")}</tbody>
        <tfoot><tr><td></td><td colspan="4">Total : ${G.fmt(B.length, 1)} m de truss${B.towers ? ` · ${B.towers} pied(s)/tour(s)` : ""}</td><td></td><td></td><td class="n"><b>≈ ${Math.round(B.weight)} kg</b></td></tr></tfoot></table>`;
    },
    legendHtml(B) {
      const lens = B.rows.filter(r => r.k === "piece").map(r => r.len).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
      return `<div class="st-leg">${T().STD.map(l => `<span class="${lens.includes(l) ? "" : "off"}"><i class="sw" style="background:${T().colorOf(l)}"></i>${G.fmt(l)} m</span>`).join("")}<span><i class="sw" style="background:${T().CUBE_COL}"></i>cube</span><span><i class="sw" style="background:${T().BASE_COL}"></i>embase</span></div>`;
    },
    sheet(items, wpx) {
      const B = T().bom(items), m = S.doc.meta || {};
      const views = Object.keys(VIEWS).map(k => `<figure><figcaption>${VIEWS[k].name}</figcaption>${this.viewSvg(items, k, wpx)}</figure>`).join("");
      const list = items.map(it => `<tr><td><b>${esc(it.ref || "")}</b></td><td>${esc(it.props.nom || C().get(it.type).name)}</td><td>${esc(C().summary(it))}</td></tr>`).join("");
      return `<div class="st-sheet"><h2>🏗 Structure — ${esc(m.event || "Plan")}</h2><p class="muted">${esc([m.venue, m.date].filter(Boolean).join(" · "))}${m.venue || m.date ? " · " : ""}code couleur = longueur des éléments</p>
        ${this.legendHtml(B)}<div class="st-views">${views}</div>
        <h3>Nomenclature</h3>${this.tableHtml(B)}
        <h3>Éléments du plan</h3><table class="st-tab"><tbody>${list}</tbody></table>
        <p class="st-warn">⚠ Poids indicatifs (catalogues courants). Les charges admissibles, l'élingage, le contreventement et le lestage doivent être validés avec les tables du fabricant et, si nécessaire, une note de calcul d'un ingénieur structure.</p></div>`;
    },
    css: `.st-sheet{font-family:Arial,Helvetica,sans-serif;color:#0f172a}.st-sheet h2{margin:0 0 4px}.st-sheet h3{margin:14px 0 6px}
      .st-views{display:grid;grid-template-columns:1fr 1fr;gap:10px}.st-views figure{margin:0;border:1px solid #e2e8f0;border-radius:6px;padding:6px;break-inside:avoid}
      .st-views figcaption{font-size:12px;font-weight:700;color:#475569;margin-bottom:4px}.st-views svg{width:100%;height:auto;max-height:420px;display:block}
      .st-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;margin:6px 0 10px}.st-leg span{display:inline-flex;align-items:center;gap:4px}.st-leg .off{opacity:.35}
      .sw{display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid rgba(0,0,0,.25);vertical-align:middle}
      .st-tab{border-collapse:collapse;width:100%;font-size:12px}.st-tab td,.st-tab th{border-bottom:1px solid #e2e8f0;padding:3px 6px;text-align:left}.st-tab .n{text-align:right}
      .st-tab tfoot td{border-top:2px solid #0f172a}.st-warn{font-size:11px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;padding:6px 8px;border-radius:6px}
      .muted{color:#64748b;font-size:12px}`,

    open(onlySel) {
      const canSel = S.selected().some(i => T().isTruss(i)) && S.selected().length < this.items(false).length;
      onlySel = !!onlySel && canSel;
      const items = this.items(onlySel);
      if (!items.length) { FP.ui.modal(`<h2>🏗 Export structure</h2><p>Aucun truss sur le plan. Ajoutez des éléments de la catégorie <b>« Truss & levage »</b> (éléments droits, tours, portiques, grill, lignes de truss).</p>`); return; }
      FP.ui.modal(`<style>${this.css}</style>
        <div class="row" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
          <button id="st-print" class="primary">🖨 Imprimer / PDF</button><button id="st-svg">⬇ SVG</button><button id="st-csv">⬇ Nomenclature CSV</button><button id="st-3d">🧊 Vue 3D</button>
          ${canSel ? `<label class="chk" style="align-self:center"><input type="checkbox" id="st-only" ${onlySel ? "checked" : ""}> Sélection uniquement</label>` : ""}</div>
        ${this.sheet(items, 520)}`, "wide");
      const name = (S.doc.meta.event || "plan").replace(/[^\w-]+/g, "_");
      document.getElementById("st-print").onclick = () => this.print(items);
      document.getElementById("st-svg").onclick = () => FP.app.download(name + "_structure.svg", this.fullSvg(items), "image/svg+xml");
      document.getElementById("st-csv").onclick = () => FP.app.download(name + "_structure.csv", this.csv(items), "text/csv");
      const so = document.getElementById("st-only"); if (so) so.onchange = () => this.open(so.checked);
      document.getElementById("st-3d").onclick = () => { FP.ui.closeModal(); FP.view3d.open(); };
    },
    csv(items) {
      const B = T().bom(items);
      const rows = [["Référence", "Série", "Pièce", "Section", "Largeur (cm)", "Longueur (m)", "Couleur", "Quantité", "Poids unitaire (kg)", "Poids total (kg)"]].concat(B.rows.map(r => [
        r.ref || "", r.serie || "", r.k === "piece" ? "Élément droit" : r.k === "cube" ? (r.label || "Cube") : "Embase", r.sec || "", Math.round((r.b || r.s) * 100), r.len ? String(r.len).replace(".", ",") : "", r.col, r.n, G.fmt(r.kg / r.n, 1), G.fmt(r.kg, 1)]));
      rows.push(["Total", "", "", "", "", G.fmt(B.length, 2), "", "", "", G.fmt(B.weight, 1)]);
      return "﻿" + rows.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    },
    /* planche SVG unique : 4 vues + légende */
    fullSvg(items) {
      const W = 600, svgs = Object.keys(VIEWS).map(k => this.viewSvg(items, k, W)), B = T().bom(items);
      const hs = svgs.map(s => +(/height="(\d+)"/.exec(s) || [0, 300])[1]);
      const rowH = [Math.max(hs[0], hs[1]), Math.max(hs[2], hs[3])];
      let y = 50, out = `<text x="10" y="28" font-family="Arial" font-size="20" font-weight="700">Structure — ${esc(S.doc.meta.event || "Plan")}</text>`;
      Object.keys(VIEWS).forEach((k, i) => {
        const x = 10 + (i % 2) * (W + 20), yy = y + (i >= 2 ? rowH[0] + 30 : 0);
        out += `<text x="${x}" y="${yy}" font-family="Arial" font-size="13" font-weight="700" fill="#475569">${esc(VIEWS[k].name)}</text>`;
        out += svgs[i].replace("<svg ", `<svg x="${x}" y="${yy + 6}" `);
      });
      let ly = y + rowH[0] + rowH[1] + 70, lx = 10;
      T().STD.forEach(l => { out += `<rect x="${lx}" y="${ly - 11}" width="14" height="14" fill="${T().colorOf(l)}"/><text x="${lx + 18}" y="${ly}" font-family="Arial" font-size="12">${G.fmt(l)} m</text>`; lx += 70; });
      ly += 26;
      B.rows.forEach(r => { out += `<rect x="10" y="${ly - 11}" width="14" height="14" fill="${r.col}"/><text x="30" y="${ly}" font-family="Arial" font-size="12">${r.n} × ${r.k === "piece" ? `${r.ref ? esc(r.ref) + " · " : ""}${esc(r.sec)} ${T().wLabel(r.b)} — ${G.fmt(r.len)} m` : r.k === "cube" ? `${esc(r.label || "cube")} ${esc(r.serie || "")} ${T().wLabel(r.b)}` : `embase ${Math.round(r.s * 100)} cm`} (${G.fmt(r.kg, 1)} kg)</text>`; ly += 18; });
      out += `<text x="10" y="${ly + 6}" font-family="Arial" font-size="13" font-weight="700">Total ≈ ${Math.round(B.weight)} kg · ${G.fmt(B.length, 1)} m de truss (poids indicatifs)</text>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * W + 40}" height="${ly + 30}" viewBox="0 0 ${2 * W + 40} ${ly + 30}" style="background:#fff"><rect width="100%" height="100%" fill="#fff"/>${out}</svg>`;
    },
    print(items) {
      const w = root.open("", "_blank");
      if (!w) { FP.ui.msg("Fenêtre bloquée : autorisez les pop-ups pour imprimer."); return; }
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Structure — ${esc(S.doc.meta.event || "Plan")}</title><style>${this.css}@page{size:A4 landscape;margin:10mm}body{margin:0}</style></head><body>${this.sheet(items, 520)}<script>setTimeout(()=>print(),300)<\/script></body></html>`);
      w.document.close();
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
