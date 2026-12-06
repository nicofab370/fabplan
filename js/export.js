/* FabPlan — Export SVG / PNG / JSON + mise en page imprimable (cartouche, légende,
   flèche nord, échelle graphique) à une échelle normalisée, pour le dossier SDIS/pompiers. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const store = () => FP.store;
  const esc = window.FABPLAN_ESC;

  const PAPER = { A0L: [1189, 841], A1L: [841, 594], A2L: [594, 420], A3L: [420, 297] };

  function planBounds(st) {
    if (!st.items.length) return { x0: 0, y0: 0, x1: 100, y1: 60 };
    const x0 = Math.min(...st.items.map(i => i.x - i.w / 2)) - 6;
    const y0 = Math.min(...st.items.map(i => i.y - i.h / 2)) - 6;
    const x1 = Math.max(...st.items.map(i => i.x + i.w / 2)) + 6;
    const y1 = Math.max(...st.items.map(i => i.y + i.h / 2)) + 6;
    return { x0, y0, x1, y1 };
  }

  function itemsMarkup(st, withLabels) {
    let out = "";
    st.items.forEach(it => {
      if (!FP.render.layerVisible(it.layer)) return;
      const def = FABPLAN_LIB_BY_TYPE[it.type];
      if (!def) return;
      let labelG = "";
      if (withLabels && !def.noRef) {
        const L = FP.labelSvg(it);
        labelG = `<g transform="translate(${-L.w / 2},${-it.h / 2 - L.h - 0.6})">${L.svg}</g>`;
      }
      out += `<g transform="translate(${it.x},${it.y}) rotate(${it.rot})">${def.draw(it.w, it.h, it)}${labelG}</g>`;
    });
    return out;
  }

  /* Fond tuilé : rendu en tuiles natives à la résolution d'export (netteté max). */
  function tilesMarkup(st, b, pxPerM) {
    const fond = window.FABPLAN && FABPLAN.fond;
    if (!fond) return "";
    const EARTH = 156543.03392804097, WORLD = 20037508.342789244;
    let out = "";
    st.items.filter(it => it.type === "tiles" && FP.render.layerVisible(it.layer)).forEach(it => {
      const p = it.props || {};
      const src = fond.sources[p.srcId];
      if (!src) return;
      const lat0 = +p.lat || 0, lon0 = +p.lon || 0;
      const zmax = src.zmax || 19;
      let z = zmax;
      const mpp0 = (EARTH * Math.cos((lat0 * Math.PI) / 180));
      while (z > 0 && ((b.x1 - b.x0) / (mpp0 / Math.pow(2, z))) * pxPerM > 4096) z--;
      const n = Math.pow(2, z), mpp = mpp0 / n;
      const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
      const toPlan = (lon, lat) => [it.x + (lon - lon0) * kx, it.y - (lat - lat0) * 110540];
      const lonA = lon0 + (b.x0 - it.x) / kx, lonB = lon0 + (b.x1 - it.x) / kx;
      const latB = lat0 - (b.y0 - it.y) / 110540, latA = lat0 - (b.y1 - it.y) / 110540;
      const tX = lon => Math.floor(((lon + 180) / 360) * n);
      const tY = lat => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
      const tileW = (2 * WORLD) / n;
      const op = p.opacity != null ? p.opacity : 0.6;
      for (let tx = tX(lonA); tx <= tX(lonB); tx++) {
        for (let ty = tY(latB); ty <= tY(latA); ty++) {
          const lonC = (-WORLD + (tx + 0.5) * tileW) / WORLD * 180;
          const latC = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + 0.5) * tileW) / (2 * WORLD)))) * 180) / Math.PI;
          const [cx, cy] = toPlan(lonC, latC);
          const w = 256 * mpp, h = 256 * mpp;
          const url = fond.tileUrlFor(it, z, tx, ty);
          if (url) out += `<image href="${url}" x="${(cx - w / 2).toFixed(3)}" y="${(cy - h / 2).toFixed(3)}" width="${w.toFixed(3)}" height="${h.toFixed(3)}" opacity="${op}" preserveAspectRatio="none"/>`;
        }
      }
    });
    return out;
  }

  function gridMarkup(st, b, scalePxPerM) {
    const s = st.settings;
    if (!s.grid) return "";
    let out = "";
    const minor = s.minor, major = s.major;
    for (let x = Math.floor(b.x0 / minor) * minor; x <= b.x1; x += minor) {
      const maj = Math.abs(x % major) < 1e-6;
      out += `<line x1="${x}" y1="${b.y0}" x2="${x}" y2="${b.y1}" stroke="${maj ? "#c9ced6" : "#e4e7ec"}" stroke-width="${maj ? 0.25 : 0.1}"/>`;
    }
    for (let y = Math.floor(b.y0 / minor) * minor; y <= b.y1; y += minor) {
      const maj = Math.abs(y % major) < 1e-6;
      out += `<line x1="${b.x0}" y1="${y}" x2="${b.x1}" y2="${y}" stroke="${maj ? "#c9ced6" : "#e4e7ec"}" stroke-width="${maj ? 0.25 : 0.1}"/>`;
    }
    return out;
  }

  FP.export = {
    /* ---------- JSON ---------- */
    saveJson() {
      const st = store();
      const blob = new Blob([st.serialize()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (st.meta.name || "plan").replace(/[^\w-]+/g, "_") + ".fabplan.json";
      a.click();
      URL.revokeObjectURL(a.href);
      FP.main.msg("Projet enregistré (.json)");
    },

    openJson(file) {
      const r = new FileReader();
      r.onload = () => { try { store().load(r.result); FP.render.fit(); FP.main.msg("Projet chargé"); } catch (e) { alert("Fichier invalide : " + e.message); } };
      r.readAsText(file);
    },

    /* ---------- SVG ---------- */
    svgString(withLabels, withGrid) {
      const st = store();
      const b = planBounds(st);
      const W = (b.x1 - b.x0), H = (b.y1 - b.y0);
      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}m" height="${H}m" viewBox="${b.x0} ${b.y0} ${W} ${H}">
  <title>${esc(st.meta.name)}</title>
  <rect x="${b.x0}" y="${b.y0}" width="${W}" height="${H}" fill="#ffffff"/>
  ${withGrid ? gridMarkup(st, b) : ""}
  ${tilesMarkup(st, b, 12)}
  ${itemsMarkup(st, withLabels !== false)}
</svg>`;
    },

    exportSvg() {
      const blob = new Blob([this.svgString(true, true)], { type: "image/svg+xml" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (store().meta.name || "plan").replace(/[^\w-]+/g, "_") + ".svg";
      a.click();
      URL.revokeObjectURL(a.href);
      FP.main.msg("SVG exporté");
    },

    /* ---------- PNG ---------- */
    exportPng() {
      const st = store();
      const b = planBounds(st);
      const pxPerM = 12;
      const w = Math.ceil((b.x1 - b.x0) * pxPerM), h = Math.ceil((b.y1 - b.y0) * pxPerM);
      const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${b.x0} ${b.y0} ${b.x1 - b.x0} ${b.y1 - b.y0}">
  <rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="#ffffff"/>
  ${gridMarkup(st, b)}
  ${itemsMarkup(st, true)}
</svg>`;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);
        const a = document.createElement("a");
        a.href = c.toDataURL("image/png");
        a.download = (st.meta.name || "plan").replace(/[^\w-]+/g, "_") + ".png";
        a.click();
        FP.main.msg("PNG exporté (" + w + "×" + h + " px)");
      };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    },

    /* ---------- Mise en page / impression ---------- */
    sheetSvg(opts) {
      const st = store();
      const [PW, PH] = PAPER[opts.format];
      const k = 1 / opts.scale;            // mm par mètre (1:200 -> 0.005 mm/m... non: 1m réel = 1000/scale mm)
      const mmPerM = 1000 / opts.scale;    // ex 1:200 => 5 mm par mètre
      const b = planBounds(st);
      const planW = (b.x1 - b.x0) * mmPerM, planH = (b.y1 - b.y0) * mmPerM;
      const margin = 15;
      const cartW = 320, cartH = 90;
      let legend = "";
      let northBar = "";
      const usedTypes = [...new Set(st.items.map(i => i.type))];
      const usedDefs = usedTypes.map(t => FABPLAN_LIB_BY_TYPE[t]).filter(d => d && !d.hidden);
      if (opts.cartouche) {
        const rows = Math.ceil(usedDefs.length / 3);
        const legH = Math.max(40, rows * 16 + 14);
        let cells = "";
        usedDefs.forEach((d, i) => {
          const col = i % 3, row = Math.floor(i / 3);
          const cx = 10 + col * 103, cy = 8 + row * 16;
          const pic = d.pic.replace("<svg ", '<svg x="' + cx + '" y="' + (cy - 5) + '" width="16" height="12" ');
          cells += pic + `<text x="${cx + 19}" y="${cy + 5}" font-size="6.5" fill="#111" font-family="Arial">${esc(d.name)}</text>`;
        });
        legend = `<g transform="translate(${margin},${PH - margin - legH - cartH - 12})">
          <rect width="${PW - margin * 2}" height="${legH}" fill="#fff" stroke="#111" stroke-width="1.2"/>
          <text x="6" y="11" font-size="8" font-weight="700" fill="#111" font-family="Arial">LÉGENDE</text>
          <svg x="0" y="0" width="${PW - margin * 2}" height="${legH}" viewBox="0 0 ${PW - margin * 2} ${legH}" xmlns="http://www.w3.org/2000/svg">${cells}</svg>
        </g>`;
      }
      if (opts.north) {
        const nx = PW - margin - 60, ny = margin + 10;
        northBar = `<g transform="translate(${nx},${ny})">
          <path d="M0 0 L7 26 L0 20 L-7 26 Z" fill="#111"/>
          <text x="0" y="38" text-anchor="middle" font-size="11" font-weight="700" font-family="Arial">N</text>
          <g transform="translate(20,30)">${this.scaleBar(mmPerM)}</g>
        </g>`;
      }
      const availW = PW - margin * 2 - (opts.cartouche ? cartW + 10 : 0);
      const availH = PH - margin * 2 - (opts.cartouche ? cartH + 10 : 0);
      const fitK = Math.min(availW / planW, availH / planH, 1);
      const ox = margin + (availW - planW * fitK) / 2 - b.x0 * mmPerM * fitK;
      const oy = margin + (availH - planH * fitK) / 2 - b.y0 * mmPerM * fitK;

      let cartouche = "";
      if (opts.cartouche) {
        const cx = PW - margin - cartW, cy = PH - margin - cartH;
        const date = new Date().toLocaleDateString("fr-FR");
        cartouche = `<g transform="translate(${cx},${cy})" font-family="Arial">
          <rect width="${cartW}" height="${cartH}" fill="#fff" stroke="#111" stroke-width="1.6"/>
          <line x1="0" y1="${cartH * 0.34}" x2="${cartW}" y2="${cartH * 0.34}" stroke="#111" stroke-width="1"/>
          <line x1="0" y1="${cartH * 0.62}" x2="${cartW}" y2="${cartH * 0.62}" stroke="#111" stroke-width="1"/>
          <line x1="${cartW * 0.66}" y1="${cartH * 0.62}" x2="${cartW * 0.66}" y2="${cartH}" stroke="#111" stroke-width="1"/>
          <text x="6" y="13" font-size="8" fill="#555">ÉVÉNEMENT</text>
          <text x="6" y="24" font-size="10" font-weight="700" fill="#111">${esc(opts.event || st.meta.event || "—")}</text>
          <text x="6" y="${cartH * 0.34 + 13}" font-size="8" fill="#555">TITRE DU PLAN</text>
          <text x="6" y="${cartH * 0.34 + 24}" font-size="10" font-weight="700" fill="#111">${esc(opts.title || "Plan de masse — site festival")}</text>
          <text x="6" y="${cartH * 0.62 + 12}" font-size="7.5" fill="#555">ÉCHELLE</text>
          <text x="6" y="${cartH * 0.62 + 22}" font-size="10" font-weight="700" fill="#111">1:${opts.scale}</text>
          <text x="${cartW * 0.34}" y="${cartH * 0.62 + 12}" font-size="7.5" fill="#555">DATE</text>
          <text x="${cartW * 0.34}" y="${cartH * 0.62 + 22}" font-size="9" fill="#111">${date}</text>
          <text x="6" y="${cartH * 0.62 + 40}" font-size="7.5" fill="#555">DESSINÉ PAR</text>
          <text x="6" y="${cartH * 0.62 + 50}" font-size="9" fill="#111">${esc(opts.author || st.meta.author || "—")}</text>
          <text x="${cartW * 0.66 + 6}" y="${cartH * 0.62 + 12}" font-size="7.5" fill="#555">VISA SDIS</text>
          <text x="${cartW * 0.66 + 6}" y="${cartH * 0.62 + 26}" font-size="8" fill="#111">${esc(opts.visa || "à compléter")}</text>
          <text x="${cartW * 0.66 + 6}" y="${cartH - 6}" font-size="7" fill="#555">INDICE A</text>
        </g>`;
      }

      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${PW}mm" height="${PH}mm" viewBox="0 0 ${PW} ${PH}">
  <rect width="${PW}" height="${PH}" fill="#fff"/>
  <rect x="${margin - 4}" y="${margin - 4}" width="${PW - margin * 2 + 8}" height="${PH - margin * 2 + 8}" fill="none" stroke="#111" stroke-width="1.4"/>
  <g transform="translate(${ox},${oy}) scale(${mmPerM * fitK})">
    ${gridMarkup(st, b)}
    ${tilesMarkup(st, b, mmPerM * fitK * 4)}
    ${itemsMarkup(st, true)}
  </g>
  ${legend}${northBar}${cartouche}
</svg>`;
    },

    scaleBar(mmPerM) {
      // barre de 20 m en 4 segments de 5 m
      const seg = 5 * mmPerM, h = 3;
      let s = `<rect x="0" y="0" width="${seg * 4}" height="${h}" fill="none" stroke="#111" stroke-width="0.8"/>`;
      for (let i = 0; i < 4; i++) {
        if (i % 2 === 0) s += `<rect x="${i * seg}" y="0" width="${seg}" height="${h}" fill="#111"/>`;
        s += `<text x="${i * seg}" y="${h + 7}" font-size="6" text-anchor="middle" font-family="Arial">${i * 5}</text>`;
      }
      s += `<text x="${4 * seg}" y="${h + 7}" font-size="6" text-anchor="middle" font-family="Arial">20 m</text>`;
      return s;
    },

    print() {
      const opts = {
        scale: parseInt(document.getElementById("print-scale").value, 10),
        format: document.getElementById("print-format").value,
        event: document.getElementById("print-event").value,
        title: document.getElementById("print-title").value,
        author: document.getElementById("print-author").value,
        visa: document.getElementById("print-visa").value,
        cartouche: document.getElementById("print-cartouche").checked,
        north: document.getElementById("print-north").checked,
      };
      const st = store();
      st.meta.event = opts.event; st.meta.author = opts.author;
      const [PW, PH] = PAPER[opts.format];
      const sheet = document.getElementById("print-sheet");
      sheet.innerHTML = this.sheetSvg(opts);
      sheet.style.cssText = `width:${PW}mm;height:${PH}mm;`;
      let stTag = document.getElementById("print-page-style");
      if (!stTag) { stTag = document.createElement("style"); stTag.id = "print-page-style"; document.head.appendChild(stTag); }
      stTag.textContent = `@page { size: ${PW}mm ${PH}mm; margin: 0; }`;
      sheet.classList.remove("hidden");
      setTimeout(() => window.print(), 150);
      FP.main.msg("Aperçu généré — choisissez « Enregistrer en PDF » dans la boîte d'impression");
    },
  };
})();
