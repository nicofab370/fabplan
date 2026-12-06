/* FabPlan — Rendu SVG du plan : grille métrique, règles, objets à l'échelle, étiquettes, sélection. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const store = () => FP.store;
  const esc = window.FABPLAN_ESC;

  let svg, gView, gGrid, gItems, gOverlay, gRulers, gTiles;

  /* maths tuiles (EPSG:3857) en local pour ne pas dépendre de l'ordre des scripts */
  const T_EARTH = 156543.03392804097, T_WORLD = 20037508.342789244;
  function tMpp(lat, z) { return (T_EARTH * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, z); }
  function tLonToX(lon, n) { return ((lon + 180) / 360) * n; }
  function tLatToY(lat, n) {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  }
  function tXToLon(tx, n) { return (tx / n) * 360 - 180; }
  function tYToLat(ty, n) { return (Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n))) * 180) / Math.PI; }

  FP.render = {
    init() {
      svg = document.getElementById("canvas");
      svg.innerHTML =
        '<g id="g-rulers"></g>' +
        '<g id="g-view"><g id="g-grid"></g><g id="g-tiles"></g><g id="g-items"></g></g>' +
        '<g id="g-overlay"></g>';
      gRulers = svg.querySelector("#g-rulers");
      gView = svg.querySelector("#g-view");
      gGrid = svg.querySelector("#g-grid");
      gTiles = svg.querySelector("#g-tiles");
      gItems = svg.querySelector("#g-items");
      gOverlay = svg.querySelector("#g-overlay");
      store().on("items", () => this.render());
      store().on("selection", () => this.renderOverlay());
      store().on("layers", () => this.render());
      store().on("settings", () => this.render());
      window.addEventListener("resize", () => this.render());
    },

    worldToScreen(wx, wy) {
      const v = store().view;
      return [wx * v.scale + v.x, wy * v.scale + v.y];
    },
    screenToWorld(sx, sy) {
      const v = store().view;
      return [(sx - v.x) / v.scale, (sy - v.y) / v.scale];
    },

    viewport() {
      const r = svg.getBoundingClientRect();
      return { w: r.width, h: r.height };
    },

    render() {
      if (!svg) return;
      const st = store();
      const v = st.view;
      const is3D = FP.view3d && FP.view3d.active;
      // en 3D : gView en coordonnées écran, grille/tuiles projetées à plat via la matrice iso
      gView.setAttribute("transform", is3D ? "" : `translate(${v.x},${v.y}) scale(${v.scale})`);
      gGrid.setAttribute("transform", is3D ? FP.view3d.matrix(v) : "");
      gTiles.setAttribute("transform", is3D ? FP.view3d.matrix(v) : "");
      this.renderGrid();
      this.renderItems();
      this.scheduleTiles();
      this.renderRulers();
      this.renderOverlay();
      const count = st.items.length;
      const N = Math.max(1, Math.round(3779.5 / v.scale)); // échelle écran à 96 dpi : N = 3779.5 / pxParM
      document.getElementById("st-count").textContent = count + (count > 1 ? " objets" : " objet");
      document.getElementById("st-scale").textContent = `Échelle écran 1:${N} — 1 m = ${v.scale.toFixed(1)} px`;
      document.getElementById("zoom-level").textContent = "1:" + N;
    },

    renderGrid() {
      const st = store();
      if (!st.settings.grid) { gGrid.innerHTML = ""; return; }
      const { w, h } = this.viewport();
      const [x0, y0] = this.screenToWorld(0, 0);
      const [x1, y1] = this.screenToWorld(w, h);
      const minor = st.settings.minor, major = st.settings.major;
      let out = "";
      const sx0 = Math.floor(x0 / minor) * minor, sx1 = Math.ceil(x1 / minor) * minor;
      const sy0 = Math.floor(y0 / minor) * minor, sy1 = Math.ceil(y1 / minor) * minor;
      for (let x = sx0; x <= sx1; x += minor) {
        const isMaj = Math.abs(x % major) < 1e-6;
        out += `<line x1="${x}" y1="${sy0}" x2="${x}" y2="${sy1}" stroke="${isMaj ? "#3a4150" : "#232833"}" stroke-width="${isMaj ? 0.12 : 0.05}"/>`;
      }
      for (let y = sy0; y <= sy1; y += minor) {
        const isMaj = Math.abs(y % major) < 1e-6;
        out += `<line x1="${sx0}" y1="${y}" x2="${sx1}" y2="${y}" stroke="${isMaj ? "#3a4150" : "#232833"}" stroke-width="${isMaj ? 0.12 : 0.05}"/>`;
      }
      // origine
      out += `<circle cx="0" cy="0" r="0.5" fill="none" stroke="#4f9cf9" stroke-width="0.12"/>`;
      gGrid.innerHTML = out;
    },

    renderRulers() {
      const st = store();
      const v = st.view;
      const { w, h } = this.viewport();
      const rh = 22; // hauteur règle haut / largeur règle gauche (px)
      let out = `<rect x="0" y="0" width="${w}" height="${rh}" fill="#1b1e24"/><rect x="0" y="0" width="${rh}" height="${h}" fill="#1b1e24"/>`;
      const [x0] = this.screenToWorld(0, 0);
      const [, y0] = this.screenToWorld(0, 0);
      const step = v.scale >= 40 ? 1 : v.scale >= 12 ? 5 : v.scale >= 5 ? 10 : 25;
      for (let m = Math.floor(x0 / step) * step; ; m += step) {
        const sx = m * v.scale + v.x;
        if (sx > w) break;
        out += `<line x1="${sx}" y1="${rh - 8}" x2="${sx}" y2="${rh}" stroke="#8b93a1" stroke-width="1"/>`;
        if (v.scale * step > 34) out += `<text x="${sx + 2}" y="${rh - 10}" font-size="9" fill="#8b93a1" font-family="monospace">${m}</text>`;
      }
      for (let m = Math.floor(y0 / step) * step; ; m += step) {
        const sy = m * v.scale + v.y;
        if (sy > h) break;
        out += `<line x1="${rh - 8}" y1="${sy}" x2="${rh}" y2="${sy}" stroke="#8b93a1" stroke-width="1"/>`;
        if (v.scale * step > 34) out += `<text x="2" y="${sy - 2}" font-size="9" fill="#8b93a1" font-family="monospace">${m}</text>`;
      }
      gRulers.innerHTML = out;
    },

    layerVisible(id) {
      const l = store().layers.find(l => l.id === id);
      return !l || l.visible;
    },

    renderItems() {
      const st = store();
      if (FP.view3d && FP.view3d.active) { gItems.innerHTML = FP.view3d.scene(); return; }
      const order = st.layers.map(l => l.id);
      const sorted = st.items.slice().sort((a, b) => {
        const oa = order.indexOf(a.layer), ob = order.indexOf(b.layer);
        return (oa < 0 ? 99 : oa) - (ob < 0 ? 99 : ob);
      });
      let out = "";
      sorted.forEach(it => {
        if (!this.layerVisible(it.layer)) return;
        if (it.type === "tiles") return; // rendu "live" séparé (renderTiles)
        const def = FABPLAN_LIB_BY_TYPE[it.type];
        if (!def) return;
        // étiquettes : taille réglable (S/M/L) + réduction auto quand on dézoome (lisibles sans masquer le plan)
        const labScale = (st.settings.labelScale || 1) * Math.min(1.25, Math.max(0.4, st.view.scale / 6));
        const label = st.settings.labels && !def.noRef ? FP.labelSvg(it, { fs: 0.85 * labScale }) : null;
        let labelG = "";
        if (label) {
          const lx = -label.w / 2, ly = -it.h / 2 - label.h - 0.6;
          labelG = `<g transform="translate(${lx},${ly})" class="obj-label">${label.svg}</g>`;
        }
        // hitbox invisible mais cliquable (évite les objets "fil de fer" impossibles à saisir)
        const hw = Math.max(it.w / 2, 0.7), hh = Math.max(it.h / 2, 0.7);
        const hit = `<rect class="hit" x="${-hw}" y="${-hh}" width="${hw * 2}" height="${hh * 2}" fill="rgba(0,0,0,0)" pointer-events="all"/>`;
        out += `<g class="obj" data-id="${it.id}" transform="translate(${it.x},${it.y}) rotate(${it.rot})">${hit}${def.draw(it.w, it.h, it)}${labelG}</g>`;
      });
      gItems.innerHTML = out;
    },

    /* Fond tuilé multi-résolution : tuiles natives au zoom écran courant (netteté max). */
    scheduleTiles() {
      if (this._t) return;
      this._t = requestAnimationFrame(() => { this._t = null; this.renderTiles(); });
    },

    renderTiles() {
      if (!gTiles) return;
      const st = store();
      const v = st.view;
      const vp = this.viewport();
      const [bx0, by0] = this.screenToWorld(0, 0);
      const [bx1, by1] = this.screenToWorld(vp.w, vp.h);
      // fond neutre sous les tuiles (les tuiles hors couverture/erreur ne laissent pas de "?" bleus)
      let out = `<rect x="${Math.min(bx0, bx1)}" y="${Math.min(by0, by1)}" width="${Math.abs(bx1 - bx0)}" height="${Math.abs(by1 - by0)}" fill="#eceff1"/>`;
      st.items.filter(it => it.type === "tiles" && this.layerVisible(it.layer)).forEach(it => {
        const p = it.props || {};
        const fond = window.FABPLAN && FABPLAN.fond;
        if (!fond) return;
        const src = fond.sources[p.srcId];
        const zmax = (src && src.zmax) || 22;
        const lat0 = +p.lat || 0, lon0 = +p.lon || 0;
        const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
        const toPlan = (lon, lat) => [it.x + (lon - lon0) * kx, it.y - (lat - lat0) * 110540];
        // zoom de tuile optimal : 1 px tuile ≈ 1-2 px écran
        let z = Math.round(Math.log2(T_EARTH * Math.cos((lat0 * Math.PI) / 180) * v.scale));
        z = Math.max(0, Math.min(zmax, z));
        const [wx0, wy0] = this.screenToWorld(0, 0);
        const [wx1, wy1] = this.screenToWorld(vp.w, vp.h);
        const lonA = lon0 + (Math.min(wx0, wx1) - it.x) / kx, lonB = lon0 + (Math.max(wx0, wx1) - it.x) / kx;
        const latB = lat0 - (Math.min(wy0, wy1) - it.y) / 110540, latA = lat0 - (Math.max(wy0, wy1) - it.y) / 110540;
        // réduire le zoom si trop de tuiles
        let n = Math.pow(2, z);
        const count = () => (tLonToX(lonB, n) - tLonToX(lonA, n) + 1) * (tLatToY(latA, n) - tLatToY(latB, n) + 1);
        while (z > 0 && count() > 80) { z--; n = Math.pow(2, z); }
        const mpp = tMpp(lat0, z);
        const w = 256 * mpp, h = 256 * mpp;
        const tx0 = Math.floor(tLonToX(lonA, n)), tx1 = Math.floor(tLonToX(lonB, n));
        const ty0 = Math.floor(tLatToY(latB, n)), ty1 = Math.floor(tLatToY(latA, n));
        const op = p.opacity != null ? p.opacity : 0.6;
        for (let tx = tx0; tx <= tx1; tx++) {
          for (let ty = ty0; ty <= ty1; ty++) {
            const lonC = tXToLon(tx + 0.5, n), latC = tYToLat(ty + 0.5, n);
            const [cx, cy] = toPlan(lonC, latC);
            const url = fond.tileUrlFor(it, z, tx, ty);
            if (url) out += `<image href="${url}" x="${(cx - w / 2).toFixed(3)}" y="${(cy - h / 2).toFixed(3)}" width="${w.toFixed(3)}" height="${h.toFixed(3)}" opacity="${op}" preserveAspectRatio="none" style="pointer-events:none"/>`;
          }
        }
        if (p.attribution) {
          const [ax, ay] = this.screenToWorld(8, vp.h - 8);
          out += `<text x="${ax}" y="${ay}" font-size="${Math.max(0.7, 14 / v.scale)}" fill="#333" font-family="Arial" style="pointer-events:none">${window.FABPLAN_ESC ? FABPLAN_ESC(p.attribution) : p.attribution}</text>`;
        }
      });
      gTiles.innerHTML = out;
      // supprime les tuiles cassées (404, placeholder d'erreur) dès qu'elles échouent
      gTiles.querySelectorAll("image").forEach(im => {
        im.addEventListener("error", () => im.remove(), { once: true });
      });
    },

    /* Contour de sélection + poignées (espace écran, taille constante). */
    renderOverlay() {
      const st = store();
      if (FP.view3d && FP.view3d.active) { gOverlay.innerHTML = ""; return; }
      let out = "";
      st.selected.forEach(id => {
        const it = st.items.find(i => i.id === id);
        if (!it) return;
        const def = FABPLAN_LIB_BY_TYPE[it.type];
        const hw = it.w / 2, hh = it.h / 2;
        const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
        const pts = corners.map(([cx, cy]) => {
          const a = (it.rot * Math.PI) / 180;
          const rx = cx * Math.cos(a) - cy * Math.sin(a);
          const ry = cx * Math.sin(a) + cy * Math.cos(a);
          return this.worldToScreen(it.x + rx, it.y + ry);
        });
        const path = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ") + " Z";
        out += `<path d="${path}" fill="rgba(79,156,249,0.08)" stroke="#4f9cf9" stroke-width="1.4" stroke-dasharray="5 3"/>`;
        // poignées de redimensionnement
        pts.forEach((p, i) => {
          if (!def.linear || i % 2 === 0) {
            out += `<rect x="${p[0] - 4}" y="${p[1] - 4}" width="8" height="8" fill="#fff" stroke="#4f9cf9" stroke-width="1.4" data-handle="resize" data-corner="${i}" data-id="${it.id}" style="cursor:nwse-resize"/>`;
          }
        });
        // poignée de rotation au-dessus
        const topMid = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
        const rotHandle = [topMid[0], topMid[1] - 22];
        out += `<line x1="${topMid[0]}" y1="${topMid[1]}" x2="${rotHandle[0]}" y2="${rotHandle[1]}" stroke="#4f9cf9" stroke-width="1.2"/>`;
        out += `<circle cx="${rotHandle[0]}" cy="${rotHandle[1]}" r="6" fill="#fff" stroke="#4f9cf9" stroke-width="1.4" data-handle="rotate" data-id="${it.id}" style="cursor:grab"/>`;
        // cote dimensions
        const wpx = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
        const hpx = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
        if (wpx > 40) {
          out += `<text x="${(pts[0][0] + pts[1][0]) / 2}" y="${(pts[0][1] + pts[1][1]) / 2 - 6}" text-anchor="middle" font-size="11" fill="#4f9cf9" font-family="monospace" style="paint-order:stroke" stroke="#14161a" stroke-width="3">${it.w.toFixed(1)} m</text>`;
        }
        if (hpx > 40 && !def.linear) {
          out += `<text x="${(pts[0][0] + pts[3][0]) / 2 - 6}" y="${(pts[0][1] + pts[3][1]) / 2}" text-anchor="middle" font-size="11" fill="#4f9cf9" font-family="monospace" style="paint-order:stroke" stroke="#14161a" stroke-width="3">${it.h.toFixed(1)} m</text>`;
        }
      });
      gOverlay.innerHTML = out;
    },

    /* Outil de cotation : ligne + cote entre deux points (monde). */
    drawMeasure(p1, p2) {
      if (!p1 || !p2) { gOverlay.innerHTML = ""; this.renderOverlay(); return; }
      const [a, b] = this.worldToScreen(p1[0], p1[1]);
      const [c, d] = this.worldToScreen(p2[0], p2[1]);
      const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const mx = (a + c) / 2, my = (b + d) / 2;
      const ang = Math.atan2(d - b, c - a) * 180 / Math.PI;
      gOverlay.innerHTML =
        `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="6 3"/>
         <circle cx="${a}" cy="${b}" r="4" fill="#f59e0b"/><circle cx="${c}" cy="${d}" r="4" fill="#f59e0b"/>
         <g transform="translate(${mx},${my}) rotate(${ang})"><rect x="${-34}" y="-18" width="68" height="18" rx="3" fill="rgba(0,0,0,.8)" stroke="#f59e0b"/><text x="0" y="-5" text-anchor="middle" font-size="11" fill="#ffd166" font-family="monospace">${dist.toFixed(2)} m</text></g>`;
    },

    fit() {
      const st = store();
      const { w, h } = this.viewport();
      let minX = 0, minY = 0, maxX = 100, maxY = 60;
      if (st.items.length) {
        minX = Math.min(...st.items.map(i => i.x - i.w / 2)) - 5;
        minY = Math.min(...st.items.map(i => i.y - i.h / 2)) - 5;
        maxX = Math.max(...st.items.map(i => i.x + i.w / 2)) + 5;
        maxY = Math.max(...st.items.map(i => i.y + i.h / 2)) + 5;
      }
      const v = st.view;
      v.scale = Math.min(w / (maxX - minX), h / (maxY - minY));
      v.x = w / 2 - ((minX + maxX) / 2) * v.scale;
      v.y = h / 2 - ((minY + maxY) / 2) * v.scale;
      this.render();
    },
  };
})();
