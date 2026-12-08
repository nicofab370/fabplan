/* FabPlan — fonds de plan : cartes en ligne géoréférencées (tuiles), images, PDF (à l'échelle).
   Le point (0,0) du plan correspond à doc.geo {lat, lon} ; 1 unité = 1 mètre au sol. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc;
  const R = 6378137, HALF = Math.PI * R;

  const wms = (base, layer) => (z, x, y) => {
    const size = (2 * HALF) / 2 ** z, x0 = -HALF + x * size, y1 = HALF - y * size;
    return `${base}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${layer}&STYLES=&SRS=EPSG:3857&BBOX=${x0},${y1 - size},${x0 + size},${y1}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=false`;
  };
  const PROVIDERS = {
    osm: { name: "OpenStreetMap (plan)", zmax: 19, attr: "© OpenStreetMap", url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png` },
    positron: { name: "Plan clair (CARTO Positron) — idéal impression", zmax: 20, attr: "© OpenStreetMap © CARTO", url: (z, x, y) => `https://basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png` },
    esri: { name: "Satellite (Esri World Imagery)", zmax: 19, attr: "© Esri, Maxar, Earthstar", url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}` },
    vlortho: { name: "🇧🇪 Flandre/Bruxelles — orthophoto récente", zmax: 21, attr: "© Digitaal Vlaanderen", url: (z, x, y) => `https://geo.api.vlaanderen.be/OMWRGBMRVL/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=omwrgbmrvl&STYLE=&FORMAT=image/png&TILEMATRIXSET=GoogleMapsVL&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}` },
    vlgrb: { name: "🇧🇪 Flandre — plan GRB (cadastral)", zmax: 21, attr: "© Digitaal Vlaanderen", url: (z, x, y) => `https://geo.api.vlaanderen.be/GRB/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=grb_bsk&STYLE=&FORMAT=image/png&TILEMATRIXSET=GoogleMapsVL&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}` },
    walortho: { name: "🇧🇪 Wallonie — orthophoto récente (SPW)", zmax: 21, attr: "© SPW", url: wms("https://geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_LAST/MapServer/WMSServer", "0") },
    ngi: { name: "🇧🇪 Belgique — carte topo NGI", zmax: 17, attr: "© NGI-IGN", url: (z, x, y) => `https://cartoweb.wmts.ngi.be/1.0.0/topo/default/3857/${z}/${y}/${x}.png` },
    ignortho: { name: "🇫🇷 France — orthophoto IGN", zmax: 19, attr: "© IGN", url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&STYLE=normal&FORMAT=image/jpeg` },
    ignplan: { name: "🇫🇷 France — Plan IGN v2", zmax: 19, attr: "© IGN", url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&STYLE=normal&FORMAT=image/png` },
  };

  const merc = (lat, lon) => [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
  const unmerc = (mx, my) => [(Math.atan(Math.exp(my / R)) * 360) / Math.PI - 90, (mx / R) * 180 / Math.PI];

  const B = (FP.bg = {
    PROVIDERS, urls: {},
    k() { return Math.cos(((S.doc.geo ? S.doc.geo.lat : 0) * Math.PI) / 180); },
    /* ROTATION DE LA CARTE : doc.mapRot (degrés, sens horaire à l'écran) autour du point (0,0) du plan.
       Repère « local » = carte nord en haut ; plan = rotation(local) (+ décalage de recalage du fond). */
    mapRot() { return +S.doc.mapRot || 0; },
    rot(p, deg) { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; },
    isGeo(bg) { return bg.kind === "tiles" || bg.kind === "vector" || bg.kind === "svg"; },
    geoT(bg) { const r = this.mapRot(); return `translate(${bg.ox || 0},${bg.oy || 0})${r ? ` rotate(${r})` : ""}`; },
    geoPt(bg, c) { const q = this.rot(c, this.mapRot()); return [q[0] + (bg.ox || 0), q[1] + (bg.oy || 0)]; },
    /* rectangle du plan -> rectangle englobant dans le repère local de la carte */
    localBox(bg, b) {
      const r = this.mapRot(), o = [bg.ox || 0, bg.oy || 0];
      return G.bbox([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(c => this.rot([c[0] - o[0], c[1] - o[1]], -r)));
    },
    /* plan (m) <-> lat/lon */
    toLatLon(x, y) {
      const g = S.doc.geo; if (!g) return null;
      const [lx, ly] = this.rot([x, y], -this.mapRot());
      const [mx0, my0] = merc(g.lat, g.lon), k = this.k();
      return unmerc(mx0 + lx / k, my0 - ly / k);
    },
    toLocal(lat, lon) {
      const g = S.doc.geo; if (!g) return null;
      const [mx0, my0] = merc(g.lat, g.lon), [mx, my] = merc(lat, lon), k = this.k();
      return [(mx - mx0) * k, -(my - my0) * k];
    },
    toPlan(lat, lon) { const l = this.toLocal(lat, lon); return l && this.rot(l, this.mapRot()); },

    /* fait tourner la carte (et tous les fonds) de « delta » degrés autour du point (0,0) ;
       withItems : les objets déjà posés tournent avec (ils restent à leur place sur le terrain) */
    rotateMap(delta, withItems, soft) {
      delta = +delta || 0; if (!delta) return;
      const norm = a => { a = ((a % 360) + 540) % 360 - 180; return Math.abs(a) < 1e-9 ? 0 : +a.toFixed(4); };
      S.doc.mapRot = norm(this.mapRot() + delta);
      S.doc.backgrounds.forEach(bg => {
        if (this.isGeo(bg)) { const o = this.rot([bg.ox || 0, bg.oy || 0], delta); bg.ox = o[0]; bg.oy = o[1]; }
        else if (bg.kind === "image") { const c = this.rot([bg.x, bg.y], delta); bg.x = c[0]; bg.y = c[1]; bg.rot = norm((bg.rot || 0) + delta); }
      });
      S.doc.north = norm((+S.doc.north || 0) + delta);
      if (withItems) S.doc.items.forEach(it => {
        if (it.pts) it.pts = it.pts.map(p => this.rot(p, delta));
        else { const c = this.rot([it.x, it.y], delta); it.x = c[0]; it.y = c[1]; it.rot = norm((it.rot || 0) + delta); }
      });
      // la vue tourne avec : le point au centre de l'écran y reste
      const V = FP.view, sz = V.size(), c = this.rot(V.toWorld(sz.w / 2, sz.h / 2), delta);
      V.x = sz.w / 2 - c[0] * V.s; V.y = sz.h / 2 - c[1] * V.s;
      if (soft) S.emit("soft"); else S.commit();
    },

    /* liste des tuiles visibles pour un rectangle monde et une résolution (px/m) */
    tiles(bg, b, pxPerM) {
      const g = S.doc.geo, P = PROVIDERS[bg.provider];
      if (!g || !P) return [];
      const k = this.k(), [mx0, my0] = merc(g.lat, g.lon);
      const ox = 0, oy = 0; b = this.localBox(bg, b); // tuiles dans le repère local, placées par geoT()
      let z = Math.round(Math.log2((2 * HALF * k * pxPerM) / 256));
      z = Math.max(1, Math.min(P.zmax, z));
      const toMerc = (x, y) => [mx0 + (x - ox) / k, my0 - (y - oy) / k];
      let list;
      for (; z >= 1; z--) {
        const size = (2 * HALF) / 2 ** z;
        const [ax, ay] = toMerc(b.x0, b.y0), [bx, by] = toMerc(b.x1, b.y1);
        const tx0 = Math.floor((ax + HALF) / size), tx1 = Math.floor((bx + HALF) / size);
        const ty0 = Math.floor((HALF - ay) / size), ty1 = Math.floor((HALF - by) / size);
        if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 160) continue;
        list = [];
        for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
          const x = (-HALF + tx * size - mx0) * k + ox, y = -(HALF - ty * size - my0) * k + oy;
          list.push({ key: `${bg.id}/${z}/${tx}/${ty}`, url: P.url(z, tx, ty), x, y, w: size * k, h: size * k });
        }
        break;
      }
      return list || [];
    },

    /* met à jour le groupe <g id="g-bg"> sans recharger les images déjà présentes */
    update(gEl, view) {
      const { w, h } = view.size();
      const [x0, y0] = view.toWorld(0, 0), [x1, y1] = view.toWorld(w, h);
      const want = [];
      S.doc.backgrounds.forEach(bg => {
        if (bg.hidden) return;
        if (bg.kind === "tiles") {
          this.tiles(bg, { x0, y0, x1, y1 }, view.s).forEach(t => want.push({ key: t.key, attrs: { href: t.url, x: t.x, y: t.y, width: t.w + 0.02, height: t.h + 0.02, opacity: bg.opacity, preserveAspectRatio: "none", transform: this.geoT(bg) } }));
        } else if (bg.kind === "vector" && FP.vector) {
          FP.vector.list(bg, this.localBox(bg, { x0, y0, x1, y1 }), view.s).forEach(t => {
            const html = FP.vector.tileMarkup(bg, t, () => view.render());
            if (html != null) want.push({ key: FP.vector.key(bg, t) + "/" + bg.id, tag: "g", html, attrs: { opacity: bg.opacity, transform: this.geoT(bg) } });
          });
        } else if (bg.kind === "svg") {
          want.push({ key: "svg/" + bg.id, tag: "g", html: bg.markup, attrs: { opacity: bg.opacity, transform: this.geoT(bg) } });
        } else if (bg.kind === "image") {
          if (!this.urls[bg.id]) this.urls[bg.id] = this.blobUrl(bg.src);
          want.push({ key: "img/" + bg.id + "/" + bg.src.length, attrs: { href: this.urls[bg.id], x: bg.x - bg.w / 2, y: bg.y - bg.h / 2, width: bg.w, height: bg.h, opacity: bg.opacity, preserveAspectRatio: "none", transform: `rotate(${bg.rot || 0} ${bg.x} ${bg.y})` } });
        }
      });
      const have = new Map([...gEl.children].map(n => [n.dataset.key, n]));
      const keep = new Set(want.map(x => x.key));
      have.forEach((n, key) => { if (!keep.has(key)) n.remove(); });
      want.forEach(x => {
        let n = have.get(x.key);
        if (!n) {
          n = document.createElementNS("http://www.w3.org/2000/svg", x.tag || "image");
          n.dataset.key = x.key;
          if (x.html != null) n.innerHTML = x.html;
          else n.addEventListener("error", () => { n.style.display = "none"; });
        }
        Object.entries(x.attrs).forEach(([a, v]) => n.setAttribute(a, v));
        gEl.appendChild(n); // remet dans l'ordre
      });
    },
    blobUrl(dataUrl) {
      try {
        const [head, b64] = dataUrl.split(",");
        const mime = head.match(/data:([^;]+)/)[1];
        const bin = atob(b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return URL.createObjectURL(new Blob([arr], { type: mime }));
      } catch (e) { return dataUrl; }
    },
    attribution() {
      return [...new Set(S.doc.backgrounds.filter(b => !b.hidden).map(b => b.kind === "tiles" ? (PROVIDERS[b.provider] || {}).attr : b.kind === "vector" ? "© OpenMapTiles © OpenStreetMap" : b.attr).filter(Boolean))].join(" · ");
    },

    /* markup autonome (export) : images en data-URL, tuiles chargées et intégrées */
    async exportMarkup(b, pxPerM) {
      let out = "";
      for (const bg of S.doc.backgrounds) {
        if (bg.hidden) continue;
        if (bg.kind === "image") out += `<image href="${bg.src}" x="${bg.x - bg.w / 2}" y="${bg.y - bg.h / 2}" width="${bg.w}" height="${bg.h}" opacity="${bg.opacity}" preserveAspectRatio="none" transform="rotate(${bg.rot || 0} ${bg.x} ${bg.y})"/>`;
        if (bg.kind === "tiles") {
          const ts = this.tiles(bg, b, pxPerM);
          const data = await Promise.all(ts.map(t => this.fetchData(t.url)));
          out += `<g transform="${this.geoT(bg)}">`;
          ts.forEach((t, i) => { if (data[i]) out += `<image href="${data[i]}" x="${t.x}" y="${t.y}" width="${t.w + 0.02}" height="${t.h + 0.02}" opacity="${bg.opacity}" preserveAspectRatio="none"/>`; });
          out += "</g>";
        }
        if (bg.kind === "vector" && FP.vector) out += await FP.vector.exportMarkup(bg, b, pxPerM);
        if (bg.kind === "svg") out += `<g opacity="${bg.opacity}" transform="${this.geoT(bg)}">${bg.markup}</g>`;
      }
      return out;
    },
    async fetchData(url) {
      try {
        const r = await fetch(url, { mode: "cors" });
        if (!r.ok) return null;
        const bl = await r.blob();
        return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(bl); });
      } catch (e) { return null; }
    },

    /* ---------- actions ---------- */
    async geocode(q) {
      const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=5&q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("Géocodage indisponible");
      return (await r.json()).map(x => ({ name: x.display_name, lat: +x.lat, lon: +x.lon }));
    },
    addMap(provider, lat, lon, opacity) {
      if (!S.doc.geo) S.doc.geo = { lat, lon };
      const p = this.toPlan(lat, lon);
      S.doc.backgrounds = S.doc.backgrounds.filter(b => b.kind !== "tiles" && b.kind !== "vector");
      if (/^vec:/.test(provider)) {
        const style = provider.slice(4);
        S.doc.backgrounds.unshift({ id: S.uid(), kind: "vector", style, opacity: opacity == null ? 1 : opacity, ox: 0, oy: 0, name: "Fond vectoriel OSM — " + FP.vector.STYLES[style].name });
      } else S.doc.backgrounds.unshift({ id: S.uid(), kind: "tiles", provider, opacity: opacity == null ? 0.85 : opacity, ox: 0, oy: 0, name: PROVIDERS[provider].name });
      S.commit();
      FP.view.fit({ x0: p[0] - 120, y0: p[1] - 80, x1: p[0] + 120, y1: p[1] + 80 });
    },
    async importFile(file, at) {
      const ui = FP.ui;
      try {
        let src, pxW, pxH, w;
        if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
          ui.msg("Lecture du PDF…");
          const r = await this.renderPdf(file);
          src = r.src; pxW = r.pxW; pxH = r.pxH;
          const N = parseFloat(String(prompt(`PDF : page de ${Math.round(r.mmW)} × ${Math.round(r.mmH)} mm.\nSi le plan a une échelle connue (ex. 200 pour 1:200), indiquez-la pour le caler automatiquement en mètres réels.\nSinon laissez vide et utilisez « Calibrer » (2 points + distance).`, "")).replace(",", "."));
          w = N > 0 ? (r.mmW * N) / 1000 : 100;
        } else {
          src = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
          const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
          pxW = im.naturalWidth || 1000; pxH = im.naturalHeight || 700; w = 100;
        }
        const c = at || FP.view.toWorld(FP.view.size().w / 2, FP.view.size().h / 2);
        const bg = { id: S.uid(), kind: "image", name: file.name, src, x: c[0], y: c[1], w, h: (w * pxH) / pxW, rot: 0, opacity: 0.9, pxW, pxH };
        S.doc.backgrounds.push(bg);
        S.commit();
        FP.view.fit({ x0: bg.x - bg.w / 2, y0: bg.y - bg.h / 2, x1: bg.x + bg.w / 2, y1: bg.y + bg.h / 2 });
        ui.msg(`Fond « ${file.name} » ajouté (${G.fmt(bg.w, 1)} × ${G.fmt(bg.h, 1)} m). Calibrez-le si besoin.`);
        FP.tools.startBgEdit(bg.id);
      } catch (e) {
        ui.msg("Import impossible : " + (e.message || e));
      }
    },
    async renderPdf(file) {
      if (!root.pdfjsLib) {
        // pdf.js est fourni dans vendor/ (fonctionne hors-ligne) ; repli sur le CDN
        const load = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
        let base = "vendor/pdfjs/";
        try { await load(base + "pdf.min.js"); } catch (e) {
          base = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
          await load(base + "pdf.min.js").catch(() => { throw new Error("lecteur PDF introuvable"); });
        }
        root.pdfjsLib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.js";
      }
      const pdf = await root.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      const page = await pdf.getPage(1);
      const v1 = page.getViewport({ scale: 1 });
      const scale = Math.min(6, 5000 / Math.max(v1.width, v1.height));
      const vp = page.getViewport({ scale });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      return { src: cv.toDataURL("image/jpeg", 0.88), pxW: cv.width, pxH: cv.height, mmW: (v1.width * 25.4) / 72, mmH: (v1.height * 25.4) / 72 };
    },
    rescale(id, f, anchor) {
      const bg = S.doc.backgrounds.find(b => b.id === id);
      if (!bg) return;
      if (bg.kind === "image") {
        bg.x = anchor[0] + (bg.x - anchor[0]) * f; bg.y = anchor[1] + (bg.y - anchor[1]) * f;
        bg.w *= f; bg.h *= f;
        S.commit();
        FP.ui.msg(`Fond calibré : ${G.fmt(bg.w, 1)} × ${G.fmt(bg.h, 1)} m`);
      }
    },
    get(id) { return S.doc.backgrounds.find(b => b.id === id); },
  });

  /* ---------- fenêtre « Fond de plan » ---------- */
  B.openDialog = function () {
    const ui = FP.ui;
    const g = S.doc.geo;
    const provOpts = `<optgroup label="Vectoriel (net à toutes les échelles, PDF vectoriel)">${Object.entries(FP.vector.STYLES).map(([k, st]) => `<option value="vec:${k}">⬡ Vectoriel OSM — ${esc(st.name)}</option>`).join("")}</optgroup><optgroup label="Images (tuiles)">` + Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join("") + "</optgroup>";
    const list = S.doc.backgrounds.map(bg => `
      <div class="bgrow" data-id="${bg.id}">
        <div class="bgname">${{ tiles: "🗺", vector: "⬡", svg: "🏢" }[bg.kind] || "🖼"} ${esc(bg.name || bg.provider)}</div>
        <label>Opacité <input type="range" min="0.1" max="1" step="0.05" value="${bg.opacity}" data-a="opacity"></label>
        <label class="chk"><input type="checkbox" data-a="hidden" ${bg.hidden ? "" : "checked"}> visible</label>
        ${bg.kind === "svg" ? `<label class="chk"><input type="checkbox" data-a="snap" ${bg.nosnap ? "" : "checked"}> accroche</label>` : ""}
        ${bg.kind === "image" ? `<label>Largeur (m) <input type="number" step="0.1" value="${G.round(bg.w, 2)}" data-a="w"></label><label>Rotation (°) <input type="number" step="0.5" value="${bg.rot || 0}" data-a="rot"></label><button data-a="calib">📐 Calibrer (2 points)</button>` : ""}
        <button data-a="move">✥ Ajuster sur le plan${bg.kind === "image" ? " (déplacer, redimensionner, tourner)" : " (déplacer)"}</button>
        ${this.isGeo(bg) ? `<button data-a="orient" title="Tourner toute la carte pour aligner rues et bâtiments sur la grille">🧭 Orienter (${G.fmt(this.mapRot(), 1)}°)</button>` : ""}
        <button data-a="del" class="danger">Supprimer</button>
      </div>`).join("") || '<p class="muted">Aucun fond pour l\'instant.</p>';
    ui.modal(`
      <h2>🗺 Fond de plan</h2>
      <div class="cols">
        <section>
          <h3>Carte en ligne (géoréférencée)</h3>
          <div class="row"><input id="bg-q" type="search" placeholder="Adresse, lieu… ex : Place Poelaert, Bruxelles" style="flex:1"><button id="bg-go" class="primary">Chercher</button></div>
          <div id="bg-res" class="results"></div>
          <div class="row"><label>Carte</label><select id="bg-prov">${provOpts}</select></div>
          <div class="row"><label>Lat / Lon</label><input id="bg-lat" value="${g ? g.lat.toFixed(6) : ""}" placeholder="50.8466"><input id="bg-lon" value="${g ? g.lon.toFixed(6) : ""}" placeholder="4.3528"><button id="bg-add">Afficher</button></div>
          <div class="row"><button id="bg-osm" title="Télécharge bâtiments, voiries, trottoirs, clôtures, arbres, bornes incendie de la zone visible et les fige dans le projet (hors-ligne, vectoriel, accroche sur les coins de bâtiments)">🏢 Importer OSM détaillé (zone visible)</button><select id="bg-osm-st">${Object.entries(FP.vector.STYLES).map(([k, st]) => `<option value="${k}" ${k === "nb" ? "selected" : ""}>${esc(st.name)}</option>`).join("")}</select></div>
          <div id="bg-osm-msg" class="muted"></div>
          <p class="muted">La carte est à l'échelle réelle (1 m du plan = 1 m sur le terrain). Le point d'origine (0,0) du plan est placé sur l'adresse. Les orthophotos belges récentes (Flandre / Bruxelles 15 cm, Wallonie) permettent de dessiner au sol près.</p>
        </section>
        <section>
          <h3>Plan fourni (PDF, image)</h3>
          <p class="muted">PDF d'architecte / DWG exporté en PDF, plan scanné, capture d'écran… Pour un PDF à échelle connue (ex. 1:200), il est calé automatiquement. Sinon : <b>Calibrer</b> en cliquant 2 points + la distance réelle.</p>
          <button id="bg-file" class="primary">📄 Importer un PDF / une image…</button>
          <p class="muted">Astuce : vous pouvez aussi glisser-déposer le fichier directement sur le plan.</p>
        </section>
      </div>
      <h3>Fonds actuels</h3>
      <div id="bg-list">${list}</div>`, "wide");
    const $ = id => document.getElementById(id);
    { const cur = S.doc.backgrounds.find(b => b.kind === "tiles" || b.kind === "vector"); $("bg-prov").value = cur ? (cur.kind === "vector" ? "vec:" + cur.style : cur.provider) : "vec:plan"; }
    const search = async () => {
      const q = $("bg-q").value.trim(); if (!q) return;
      $("bg-res").innerHTML = '<p class="muted">Recherche…</p>';
      try {
        const res = await B.geocode(q);
        $("bg-res").innerHTML = res.map((r, i) => `<button class="res" data-i="${i}">${esc(r.name)}</button>`).join("") || '<p class="muted">Aucun résultat.</p>';
        $("bg-res").querySelectorAll(".res").forEach(b => b.onclick = () => { const r = res[+b.dataset.i]; $("bg-lat").value = r.lat.toFixed(6); $("bg-lon").value = r.lon.toFixed(6); add(); });
      } catch (e) { $("bg-res").innerHTML = `<p class="muted">Erreur : ${esc(e.message)}</p>`; }
    };
    const add = () => {
      const lat = parseFloat($("bg-lat").value), lon = parseFloat($("bg-lon").value);
      if (!isFinite(lat) || !isFinite(lon)) { ui.msg("Coordonnées invalides"); return; }
      if (S.doc.geo && S.doc.items.length && (Math.abs(S.doc.geo.lat - lat) > 1e-7 || Math.abs(S.doc.geo.lon - lon) > 1e-7) &&
          confirm("Le plan est déjà géoréférencé. Recaler l'origine du plan sur cette nouvelle adresse ?\n(OK = déplacer l'origine ; Annuler = garder l'origine actuelle)")) S.doc.geo = { lat, lon };
      if (!S.doc.geo) S.doc.geo = { lat, lon };
      B.addMap($("bg-prov").value, lat, lon);
      ui.closeModal();
    };
    $("bg-go").onclick = search;
    $("bg-q").onkeydown = e => { if (e.key === "Enter") search(); };
    $("bg-add").onclick = add;
    $("bg-prov").onchange = () => {
      const i = S.doc.backgrounds.findIndex(b => b.kind === "tiles" || b.kind === "vector");
      if (i < 0) return;
      const t = S.doc.backgrounds[i], v = $("bg-prov").value, base = { id: t.id, ox: t.ox || 0, oy: t.oy || 0, hidden: t.hidden };
      S.doc.backgrounds[i] = /^vec:/.test(v)
        ? { ...base, kind: "vector", style: v.slice(4), opacity: 1, name: "Fond vectoriel OSM — " + FP.vector.STYLES[v.slice(4)].name }
        : { ...base, kind: "tiles", provider: v, opacity: t.kind === "tiles" ? t.opacity : 0.85, name: PROVIDERS[v].name };
      S.commit(); B.openDialog();
    };
    $("bg-osm").onclick = async () => {
      const v = FP.view, { w, h } = v.size(), [x0, y0] = v.toWorld(0, 0), [x1, y1] = v.toWorld(w, h);
      $("bg-osm-msg").textContent = "Téléchargement des données OpenStreetMap…";
      $("bg-osm").disabled = true;
      try { const bg = await FP.vector.importOsm({ x0, y0, x1, y1 }, $("bg-osm-st").value); ui.msg(bg.name + " ajouté"); B.openDialog(); }
      catch (e) { $("bg-osm-msg").textContent = "Erreur : " + e.message; $("bg-osm").disabled = false; }
    };
    $("bg-file").onclick = () => { ui.closeModal(); document.getElementById("file-bg").click(); };
    $("bg-list").querySelectorAll(".bgrow").forEach(row => {
      const bg = B.get(row.dataset.id);
      row.querySelectorAll("[data-a]").forEach(el => {
        const a = el.dataset.a;
        const ev = el.tagName === "BUTTON" ? "click" : "input";
        el.addEventListener(ev, () => {
          if (a === "opacity") { bg.opacity = +el.value; FP.view.render(); }
          else if (a === "hidden") { bg.hidden = !el.checked; FP.view.render(); }
          else if (a === "snap") { bg.nosnap = !el.checked; }
          else if (a === "w") { const f = (+el.value) / bg.w; if (f > 0) { bg.w *= f; bg.h *= f; FP.view.render(); } }
          else if (a === "rot") { bg.rot = +el.value || 0; FP.view.render(); }
          else if (a === "calib") { ui.closeModal(); FP.tools.startCalib(bg.id); }
          else if (a === "move") { ui.closeModal(); FP.tools.startBgEdit(bg.id); }
          else if (a === "orient") { ui.closeModal(); FP.tools.rotBar(true); }
          else if (a === "del") { S.doc.backgrounds = S.doc.backgrounds.filter(b => b !== bg); S.commit(); B.openDialog(); }
        });
        if (ev === "input") el.addEventListener("change", () => S.commit());
      });
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
