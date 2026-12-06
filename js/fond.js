/* FabPlan — Fond de carte : importe un plan précis depuis Internet, géoréférencé
   à l'échelle réelle, et l'assemble en une image sur le calque "Fond de carte".
   Sources : OpenStreetMap, IGN Géoportail (FR), NGI geo.be (BE, topo fédérale),
   Digitaal Vlaanderen (orthophoto 15 cm + plan GRB), SPW Wallonie (orthophoto 25 cm),
   URL tuilée perso, image URL ou fichier local. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const esc = window.FABPLAN_ESC;
  const $ = id => document.getElementById(id);

  const TILE = 256;
  const EARTH = 156543.03392804097;   // m/px à l'équateur, zoom 0 (EPSG:3857)
  const WORLD = 20037508.342789244;   // demi-étendue du monde en mètres (EPSG:3857)

  function lonLatToTile(lon, lat, z) {
    const n = Math.pow(2, z);
    const x = ((lon + 180) / 360) * n;
    const latRad = (lat * Math.PI) / 180;
    const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return [x, y];
  }
  function mppAt(lat, z) {
    return (EARTH * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, z);
  }

  /* Registre des sources tuilées (testable hors navigateur via FP.fond.tileUrl) */
  const SOURCES = {
    osm: {
      name: "OpenStreetMap — plan vectoriel (monde)",
      kind: "xyz", attr: "© OpenStreetMap contributors", zmax: 19,
      url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    },
    ign: {
      name: "Orthophoto IGN — Géoportail (France)",
      kind: "xyz", attr: "© IGN — Géoportail", zmax: 18,
      url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&STYLE=normal&FORMAT=image/jpeg`,
    },
    "be-ngi": {
      name: "NGI / geo.be — carte topo fédérale belge (toute la Belgique)",
      kind: "xyz", attr: "© NGI-IGN Belgium — cartoweb topo", zmax: 18,
      url: (z, x, y) => `https://www.ngi.be/cartoweb/1.0.0/topo/default/3857/${z}/${y}/${x}.png`,
    },
    "be-vl-ortho": {
      name: "Flandre — orthophoto la plus récente (Digitaal Vlaanderen, 15 cm)",
      kind: "xyz", attr: "© Digitaal Vlaanderen — orthofoto la plus récente", zmax: 20,
      url: (z, x, y) => `https://geo.api.vlaanderen.be/OMWRGBMRVL/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=omwrgbmrvl&STYLE=&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsVL&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`,
    },
    "be-vl-grb": {
      name: "Flandre — plan de base GRB (topographie / cadastral vectoriel)",
      kind: "xyz", attr: "© Digitaal Vlaanderen — GRB", zmax: 20,
      url: (z, x, y) => `https://geo.api.vlaanderen.be/GRB/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=grb_bsk&STYLE=&FORMAT=image/png&TILEMATRIXSET=GoogleMapsVL&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`,
    },
    "be-wa-ortho": {
      name: "Wallonie — orthophotos les plus récentes (SPW, 25 cm, WMS EPSG:3857)",
      kind: "wms", attr: "© SPW Wallonie — orthophotos", zmax: 18,
      wms: "https://geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_LAST/MapServer/WMSServer",
      layers: "0", format: "image/jpeg",
    },
    /* ---- Monde : sources ouvertes fiables, testables à l'endroit choisi ---- */
    "ign-plan": {
      name: "France — Plan IGN v2 (vectoriel)",
      kind: "xyz", attr: "© IGN — Plan IGN v2", zmax: 18,
      url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&STYLE=normal&FORMAT=image/png`,
    },
    "esri-sat": {
      name: "🌍 ESRI World Imagery — satellite (monde, ~1 m)",
      kind: "xyz", attr: "© Esri, Maxar, Earthstar Geographics", zmax: 19,
      url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    },
    "esri-street": {
      name: "🌍 ESRI World Street Map — plan vectoriel (monde)",
      kind: "xyz", attr: "© Esri, HERE, Garmin, OpenStreetMap", zmax: 18,
      url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`,
    },
    "carto-voyager": {
      name: "🌍 CARTO Voyager — plan (monde)",
      kind: "xyz", attr: "© OpenStreetMap contributors © CARTO", zmax: 19,
      url: (z, x, y) => `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png`,
    },
    "carto-light": {
      name: "🌍 CARTO Positron — plan clair (monde)",
      kind: "xyz", attr: "© OpenStreetMap contributors © CARTO", zmax: 19,
      url: (z, x, y) => `https://basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png`,
    },
    "opentopomap": {
      name: "🌍 OpenTopoMap — carte topographique relief (monde)",
      kind: "xyz", attr: "© OpenStreetMap contributors, © OpenTopoMap (CC-BY-SA)", zmax: 17,
      url: (z, x, y) => `https://tile.opentopomap.org/${z}/${x}/${y}.png`,
    },
    custom: {
      name: "Modèle d'URL tuilée perso",
      kind: "xyz", attr: "Tuiles personnalisées", zmax: 22, template: true,
      url: (z, x, y, tpl) => (tpl || "").replaceAll("{z}", z).replaceAll("{x}", x).replaceAll("{y}", y),
    },
    "osm-vector": {
      name: "🌍 OSM VECTORIEL — bâtiments & routes (Overpass) : net à tous les zooms, comme un plan SDIS",
      kind: "overpass", attr: "© OpenStreetMap contributors (données vectorielles Overpass)",
    },
    "hot": {
      name: "🌍 OpenStreetMap Humanitarian (HOT) — plan humanitaire",
      kind: "xyz", attr: "© OpenStreetMap contributors, © Humanitarian OpenStreetMap Team", zmax: 19,
      url: (z, x, y) => `https://tile-a.openstreetmap.fr/hot/${z}/${x}/${y}.png`,
    },
  };

  function tileUrl(sourceId, z, x, y, tpl) {
    const s = SOURCES[sourceId];
    if (!s) throw new Error("source inconnue: " + sourceId);
    if (s.kind === "wms") {
      const tileW = (2 * WORLD) / Math.pow(2, z);
      const minx = -WORLD + x * tileW, maxx = minx + tileW;
      const maxy = WORLD - y * tileW, miny = maxy - tileW;
      return `${s.wms}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${s.layers}&STYLES=&SRS=EPSG:3857&BBOX=${minx.toFixed(2)},${miny.toFixed(2)},${maxx.toFixed(2)},${maxy.toFixed(2)}&WIDTH=${TILE}&HEIGHT=${TILE}&FORMAT=${s.format}`;
    }
    return s.url(z, x, y, tpl);
  }

  function loadImg(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => res(im);
      im.onerror = () => rej(new Error("tuile inaccessible: " + src.slice(0, 90)));
      im.src = src;
    });
  }

  async function stitchTiles(urlFn, lon, lat, z, sizePx) {
    const [fx, fy] = lonLatToTile(lon, lat, z);
    const cTileX = Math.floor(fx), cTileY = Math.floor(fy);
    const n = Math.max(1, Math.round(sizePx / TILE));
    const x0 = cTileX - Math.floor(n / 2), y0 = cTileY - Math.floor(n / 2);
    const canvas = document.createElement("canvas");
    canvas.width = n * TILE; canvas.height = n * TILE;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e8e8e8"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    let ok = 0;
    for (let dx = 0; dx < n; dx++) {
      for (let dy = 0; dy < n; dy++) {
        try {
          const im = await loadImg(urlFn(z, x0 + dx, y0 + dy));
          ctx.drawImage(im, dx * TILE, dy * TILE, TILE, TILE);
          ok++;
        } catch (e) { /* tuile hors couverture : fond gris conservé */ }
      }
    }
    return { dataUrl: canvas.toDataURL("image/png"), px: n * TILE, ok };
  }

  function loadImgTimeout(src, ms) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      const t = setTimeout(() => { im.src = ""; rej(new Error("timeout")); }, ms);
      im.onload = () => { clearTimeout(t); res(im); };
      im.onerror = () => { clearTimeout(t); rej(new Error("inaccessible")); };
      im.src = src;
    });
  }

  /* Sonde une source à un endroit/zoom donné (vraie tuile) */
  async function probeSource(id, lon, lat, z) {
    const [fx, fy] = lonLatToTile(lon, lat, z);
    try { await loadImgTimeout(tileUrl(id, z, Math.floor(fx), Math.floor(fy)), 7000); return true; }
    catch (e) { return false; }
  }
  async function checkAll(lon, lat, z) {
    const ids = Object.keys(SOURCES).filter(id => !SOURCES[id].template && SOURCES[id].kind !== "overpass");
    return Promise.all(ids.map(async id => ({ id, ok: await probeSource(id, lon, lat, z) })));
  }

  /* ---------- OSM vectoriel via Overpass : bâtiments/routes en VRAI vectoriel ---------- */
  function osmToSvg(data, lat0, lon0) {
    const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const proj = (lon, lat) => [(lon - lon0) * kx, -(lat - lat0) * 110540];
    const nodes = {};
    (data.elements || []).forEach(e => { if (e.type === "node") nodes[e.id] = proj(e.lon, e.lat); });
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const ext = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
    const parts = [];
    (data.elements || []).filter(e => e.type === "way" && e.nodes).forEach(w => {
      const pts = w.nodes.map(id => nodes[id]).filter(Boolean);
      if (pts.length < 2) return;
      const t = w.tags || {};
      let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
      pts.slice(1).forEach(p => { d += ` L${p[0].toFixed(2)} ${p[1].toFixed(2)}`; });
      const closed = !!t.building || (pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]);
      if (closed) d += " Z";
      let style;
      if (t.building) style = 'fill="#d7dade" stroke="#9aa0a6" stroke-width="0.12"';
      else if (t.highway) style = `fill="none" stroke="#ffffff" stroke-width="${(t.highway === "footway" || t.highway === "path" || t.highway === "steps") ? 0.35 : 0.7}" stroke-linecap="round"`;
      else if (t.waterway || t.natural === "water") style = 'fill="none" stroke="#9ecfff" stroke-width="0.6"';
      else if (t.landuse || t.leisure) style = 'fill="#e6f4ea" stroke="none"';
      else style = 'fill="none" stroke="#b8bec4" stroke-width="0.25"';
      parts.push(`<path d="${d}" ${style}/>`);
      pts.forEach(p => ext(p[0], p[1]));
    });
    if (!isFinite(minX)) throw new Error("aucune donnée vectorielle OSM ici");
    return { svg: parts.join(""), bw: maxX - minX, bh: maxY - minY, minX, minY, count: parts.length };
  }

  async function fetchOsmVector(lat, lon, sizeM) {
    const dLat = sizeM / 110540, dLon = sizeM / (111320 * Math.cos((lat * Math.PI) / 180));
    const bbox = `${(lat - dLat).toFixed(6)},${(lon - dLon).toFixed(6)},${(lat + dLat).toFixed(6)},${(lon + dLon).toFixed(6)}`;
    const q = `[out:json][timeout:25];(way["building"](${bbox});way["highway"](${bbox});way["waterway"](${bbox});way["landuse"](${bbox});way["leisure"](${bbox});relation["building"](${bbox}););out body;>;out skel qt;`;
    const urls = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
    let data = null, lastErr = null;
    for (const u of urls) {
      try {
        const r = await fetch(u, { method: "POST", body: "data=" + encodeURIComponent(q) });
        if (!r.ok) throw new Error("HTTP " + r.status);
        data = await r.json();
        break;
      } catch (e) { lastErr = e; }
    }
    if (!data) throw new Error("Overpass indisponible (" + (lastErr && lastErr.message || "?") + ")");
    return osmToSvg(data, lat, lon);
  }

  async function geocode(q) {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q), { headers: { "Accept": "application/json" } });
    if (!r.ok) throw new Error("géocodage indisponible (" + r.status + ")");
    const d = await r.json();
    if (!d.length) throw new Error("adresse introuvable");
    return { lat: parseFloat(d[0].lat), lon: parseFloat(d[0].lon), label: d[0].display_name };
  }

  FP.fond = {
    sources: SOURCES,
    tileUrl,
    mppAt,
    lonLatToTile,
    probeSource,
    checkAll,
    osmToSvg,
    fetchOsmVector,
    fallbackOrder(chosen) { return Object.keys(SOURCES).filter(id => id !== chosen && !SOURCES[id].template && SOURCES[id].kind !== "overpass"); },
    /* URL de tuile pour un objet fond (gère le template perso) */
    tileUrlFor(it, z, x, y) {
      const p = it.props || {};
      try { return tileUrl(p.srcId, z, x, y, p.template); } catch (e) { return ""; }
    },

    open() {
      $("fond-modal").classList.remove("hidden");
      if (!$("fond-lat").value) { $("fond-lat").value = "50.8503"; $("fond-lon").value = "4.3517"; }
      this.testHere();
    },
    close() { $("fond-modal").classList.add("hidden"); },

    /* galerie visuelle : vignette réelle + statut ✓/✗ de chaque carte à l'endroit choisi */
    async testHere() {
      const msg = $("fond-msg");
      let lat = parseFloat($("fond-lat").value), lon = parseFloat($("fond-lon").value);
      if (isNaN(lat) || isNaN(lon)) { lat = 50.8503; lon = 4.3517; $("fond-lat").value = lat; $("fond-lon").value = lon; }
      const z = parseInt($("fond-zoom").value, 10);
      msg.textContent = "Test de " + Object.keys(SOURCES).length + " cartes à cet endroit…";
      const res = await checkAll(lon, lat, z);
      this.renderGallery(res, lon, lat, z);
      const okCount = res.filter(r => r.ok).length;
      const cur = $("fond-source").value;
      const curRes = res.find(r => r.id === cur);
      if (curRes && !curRes.ok) {
        const firstOk = res.find(r => r.ok);
        if (firstOk) $("fond-source").value = firstOk.id;
      }
      msg.textContent = "✓ " + okCount + "/" + res.length + " cartes répondent ici" + (curRes && !curRes.ok ? " — source basculée automatiquement sur une carte qui marche" : "");
    },

    renderGallery(res, lon, lat, z) {
      const [fx, fy] = lonLatToTile(lon, lat, z);
      const cx = Math.floor(fx), cy = Math.floor(fy);
      const box = $("fond-tests");
      const cur = $("fond-source").value;
      box.innerHTML = res.map(r => {
        const u = tileUrl(r.id, z, cx, cy);
        const s = SOURCES[r.id];
        return `<div class="map-card ${cur === r.id ? "sel" : ""}" data-src="${r.id}" title="${esc(s.name)}">
          <img src="${u}" alt="" loading="lazy">
          <div class="map-name"><span class="${r.ok ? "ok" : "ko"}">${r.ok ? "✓" : "✗"}</span> ${esc(s.name)}</div>
        </div>`;
      }).join("");
      box.querySelectorAll(".map-card").forEach(c => c.onclick = () => {
        $("fond-source").value = c.dataset.src;
        box.querySelectorAll(".map-card").forEach(x => x.classList.toggle("sel", x === c));
        $("fond-msg").textContent = "Sélection : " + SOURCES[c.dataset.src].name;
      });
    },

    async searchAddress() {
      const q = $("fond-adresse").value.trim();
      const msg = $("fond-msg");
      if (!q) return;
      msg.textContent = "Recherche de l'adresse…";
      try {
        const g = await geocode(q);
        $("fond-lat").value = g.lat.toFixed(6);
        $("fond-lon").value = g.lon.toFixed(6);
        msg.textContent = "✓ " + g.label.slice(0, 80);
      } catch (e) { msg.textContent = "✗ " + e.message; }
    },

    async apply() {
      const msg = $("fond-msg");
      const source = $("fond-source").value;
      const opacity = parseFloat($("fond-opacity").value) || 0.6;
      try {
        let src = "", pxW = 0, mpp = parseFloat($("fond-mpp").value) || 1, attribution = "";
        const vp = FP.render.viewport();
        const [cx, cy] = FP.render.screenToWorld(vp.w / 2, vp.h / 2);
        const st = FP.store;

        const isTileSource = SOURCES[source] && source !== "custom" ? SOURCES[source] : (source === "custom" ? SOURCES.custom : null);
        if (isTileSource && isTileSource.kind === "overpass") {
          // FOND VECTORIEL OSM (Overpass) : bâtiments/routes en SVG pur, net à tous les zooms
          const lat = parseFloat($("fond-lat").value), lon = parseFloat($("fond-lon").value);
          if (isNaN(lat) || isNaN(lon)) throw new Error("renseignez une adresse (bouton Chercher) ou lat/lon");
          const z = parseInt($("fond-zoom").value, 10);
          const sizePx = parseInt($("fond-taille").value, 10) || 1024;
          msg.textContent = "Téléchargement des données VECTORIELLES OSM (bâtiments, routes) autour du site…";
          const sizeM = sizePx * mppAt(lat, z);
          const p = await fetchOsmVector(lat, lon, sizeM);
          const def = FABPLAN_LIB_BY_TYPE["vector"];
          const it = st.addItem(def, Math.round(cx * 2) / 2, Math.round(cy * 2) / 2);
          it.props.svg = `<g transform="translate(${-p.minX},${-p.minY})">${p.svg}</g>`;
          it.props.bw = Math.max(p.bw, 0.001); it.props.bh = Math.max(p.bh, 0.001);
          it.props.attribution = SOURCES["osm-vector"].attr + " — VECTORIEL";
          it.w = Math.max(p.bw, 1); it.h = Math.max(p.bh, 1);
          it.pxW = it.w; it.pxH = it.h;
          st.pushHistory(); st.emit("items");
          this.close();
          FP.render.fit();
          FP.main.msg(`Fond VECTORIEL ajouté : ${p.count} objets OSM (bâtiments/routes) sur ${Math.round(it.w)}×${Math.round(it.h)} m — net à tous les zooms, export SVG/PDF 100 % vectoriel`);
          return;
        }
        if (isTileSource) {
          // FOND TUILLÉ MULTI-RÉSOLUTION (live) : tuiles natives au zoom courant -> netteté parfaite à tous les zooms
          const lat = parseFloat($("fond-lat").value), lon = parseFloat($("fond-lon").value);
          if (isNaN(lat) || isNaN(lon)) throw new Error("renseignez une adresse (bouton Chercher) ou lat/lon");
          const z = parseInt($("fond-zoom").value, 10);
          const tpl = source === "custom" ? $("fond-template").value.trim() : "";
          if (source === "custom" && !tpl) throw new Error("modèle d'URL tuilée requis ({z}/{x}/{y})");
          msg.textContent = "Vérification des cartes à cet endroit…";
          let usedSource = source;
          if (source !== "custom") {
            if (!(await probeSource(source, lon, lat, z))) {
              for (const alt of this.fallbackOrder(source)) {
                if (await probeSource(alt, lon, lat, z)) { usedSource = alt; break; }
              }
            }
            if (usedSource !== source) msg.textContent = "Carte indisponible ici → repli auto sur « " + SOURCES[usedSource].name + " »";
          }
          const def = FABPLAN_LIB_BY_TYPE["tiles"];
          const it = st.addItem(def, Math.round(cx * 2) / 2, Math.round(cy * 2) / 2);
          it.props.srcId = usedSource;
          it.props.template = tpl;
          it.props.lat = lat; it.props.lon = lon; it.props.zoom = z;
          it.props.opacity = opacity;
          it.props.attribution = (SOURCES[usedSource] ? SOURCES[usedSource].attr : "") + (usedSource !== source ? " (repli auto)" : "");
          st.pushHistory(); st.emit("items");
          this.close();
          FP.render.fit();
          FP.main.msg("Fond multi-résolution ajouté : " + (source === "custom" ? "URL perso" : SOURCES[usedSource].name) + " — tuiles natives à chaque zoom, lignes toujours nettes");
          return;
        } else if (source === "url") {
          src = $("fond-url").value.trim();
          if (!src) throw new Error("URL d'image requise");
          const im = await loadImg(src);
          pxW = im.naturalWidth;
          attribution = "Image personnalisée";
        } else if (source === "file") {
          const f = $("fond-file").files[0];
          if (!f) throw new Error("fichier requis");
          const ext = (f.name || "").toLowerCase().split(".").pop();
          if (["dxf", "kml", "geojson", "csv", "txt"].includes(ext) || (ext === "json")) {
            this.close();
            await FP.import.handleFile(f, Math.round(cx * 2) / 2, Math.round(cy * 2) / 2);
            FP.render.fit();
            return;
          }
          src = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
          const im = await loadImg(src);
          pxW = im.naturalWidth;
          attribution = f.name + " — réglez l'échelle avec l'outil 📐";
        }

        const def = FABPLAN_LIB_BY_TYPE["image"];
        const it = st.addItem(def, Math.round(cx * 2) / 2, Math.round(cy * 2) / 2);
        it.props.src = src;
        it.props.mpp = mpp;
        it.props.opacity = opacity;
        it.props.attribution = attribution;
        it.props.srcId = usedSource || source;
        if (!isNaN(parseFloat($("fond-lat").value))) { it.props.lat = parseFloat($("fond-lat").value); it.props.lon = parseFloat($("fond-lon").value); it.props.zoom = parseInt($("fond-zoom").value, 10); }
        it.pxW = pxW || 1024; it.pxH = pxW || 1024;
        it.w = it.pxW * mpp; it.h = it.pxH * mpp;
        st.pushHistory();
        st.emit("items");
        this.close();
        FP.render.fit();
        FP.main.msg("Fond de carte ajouté (" + Math.round(it.w) + " × " + Math.round(it.h) + " m, 1 px = " + mpp.toFixed(3) + " m) — " + attribution);
      } catch (e) {
        msg.textContent = "✗ " + e.message;
      }
    },

    init() {
      const groups = [
        ["🇧🇪 Belgique", ["be-ngi", "be-vl-ortho", "be-vl-grb", "be-wa-ortho"]],
        ["🇫🇷 France", ["ign", "ign-plan"]],
        ["🌍 Monde", ["osm-vector", "osm", "esri-sat", "esri-street", "carto-voyager", "carto-light", "opentopomap", "hot"]],
      ];
      let html = "";
      groups.forEach(([g, ids]) => {
        html += `<optgroup label="${g}">` + ids.filter(id => SOURCES[id]).map(id => `<option value="${id}">${esc(SOURCES[id].name)}</option>`).join("") + `</optgroup>`;
      });
      html += `<optgroup label="Fichiers &amp; perso"><option value="custom">Modèle d'URL tuilée perso ({z}/{x}/{y})</option><option value="url">Image depuis une URL</option><option value="file">Fichier local — image, DXF / KML / GeoJSON (VECTORIEL : reste vectoriel dans le plan), CSV…</option></optgroup>`;
      $("fond-source").innerHTML = html;
      $("fond-source").value = "osm";
      $("btn-fond").onclick = () => this.open();
      $("fond-close").onclick = () => this.close();
      $("fond-chercher").onclick = () => this.searchAddress();
      $("fond-go").onclick = () => this.apply();
      $("fond-test").onclick = () => this.testHere();
    },
  };
})();
