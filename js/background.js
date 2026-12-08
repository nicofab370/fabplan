/* FabPlan — fonds de plan : cartes en ligne géoréférencées (tuiles), images, PDF (à l'échelle).
   Le point (0,0) du plan correspond à doc.geo {lat, lon} ; 1 unité = 1 mètre au sol. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc;
  const R = 6378137, HALF = Math.PI * R;

  const wms = (base, layer, transp) => (z, x, y) => {
    const size = (2 * HALF) / 2 ** z, x0 = -HALF + x * size, y1 = HALF - y * size;
    return `${base}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${layer}&STYLES=&SRS=EPSG:3857&BBOX=${x0},${y1 - size},${x0 + size},${y1}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=${transp ? "true" : "false"}`;
  };
  /* Fonds en ligne. g = groupe dans la liste ; overlay = surcouche transparente (par-dessus le fond) ;
     key = service à clé API (clé saisie par l'utilisateur, gardée dans CE navigateur, jamais dans le projet ni le lien de partage).
     Tous les serveurs ci-dessous ont été testés (tuile réelle + en-tête CORS pour l'export PDF). */
  const xyz = t => (z, x, y) => t.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  const wmts = (base, layer, set, fmt, style) => (z, x, y) => `${base}?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=${layer}&STYLE=${style || ""}&FORMAT=${fmt || "image/png"}&TILEMATRIXSET=${set}&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;
  const esri = s => xyz(`https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/{z}/{y}/{x}`);
  const K = name => keyOf(name) ? encodeURIComponent(keyOf(name)) : null;
  const keyOf = name => { try { return (JSON.parse(localStorage.getItem("fabplan.keys") || "{}"))[name] || ""; } catch (e) { return ""; } };
  const PROVIDERS = {
    // ---- monde, sans clé
    osm: { g: "Monde", name: "OpenStreetMap (plan)", zmax: 19, attr: "© OpenStreetMap", url: xyz("https://tile.openstreetmap.org/{z}/{x}/{y}.png") },
    positron: { g: "Monde", name: "Plan clair (CARTO Positron) — idéal impression", zmax: 20, attr: "© OpenStreetMap © CARTO", url: xyz("https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png") },
    voyager: { g: "Monde", name: "Plan couleur (CARTO Voyager)", zmax: 20, attr: "© OpenStreetMap © CARTO", url: xyz("https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png"), px: 512 },
    dark: { g: "Monde", name: "Plan sombre (CARTO Dark Matter)", zmax: 20, attr: "© OpenStreetMap © CARTO", url: xyz("https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png") },
    esri: { g: "Monde", name: "Satellite (Esri World Imagery)", zmax: 19, attr: "© Esri, Maxar, Earthstar", url: esri("World_Imagery") },
    esristreet: { g: "Monde", name: "Plan des rues (Esri World Street Map)", zmax: 19, attr: "© Esri", url: esri("World_Street_Map") },
    esritopo: { g: "Monde", name: "Topographique (Esri World Topo)", zmax: 19, attr: "© Esri", url: esri("World_Topo_Map") },
    opentopo: { g: "Monde", name: "OpenTopoMap (relief, courbes de niveau)", zmax: 17, attr: "© OpenStreetMap © OpenTopoMap", url: xyz("https://tile.opentopomap.org/{z}/{x}/{y}.png") },
    cyclosm: { g: "Monde", name: "CyclOSM (chemins, pistes, sentiers)", zmax: 20, attr: "© OpenStreetMap © CyclOSM", url: xyz("https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png") },
    s2: { g: "Monde", name: "Sentinel-2 sans nuages 2023 (10 m, grands sites / campings)", zmax: 15, attr: "Sentinel-2 cloudless © EOX (données Copernicus 2023)", url: xyz("https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg") },
    // ---- Belgique
    vlortho: { g: "🇧🇪 Belgique", name: "Flandre/Bruxelles — orthophoto récente (15 cm)", zmax: 21, attr: "© Digitaal Vlaanderen", url: wmts("https://geo.api.vlaanderen.be/OMWRGBMRVL/wmts", "omwrgbmrvl", "GoogleMapsVL") },
    vlgrb: { g: "🇧🇪 Belgique", name: "Flandre — plan GRB (cadastral)", zmax: 21, attr: "© Digitaal Vlaanderen", url: wmts("https://geo.api.vlaanderen.be/GRB/wmts", "grb_bsk", "GoogleMapsVL") },
    walortho: { g: "🇧🇪 Belgique", name: "Wallonie — orthophoto récente (SPW)", zmax: 21, attr: "© SPW", url: wms("https://geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_LAST/MapServer/WMSServer", "0") },
    urbis: { g: "🇧🇪 Belgique", name: "Bruxelles — plan UrbIS (couleur)", zmax: 21, attr: "© UrbIS – paradigm.brussels", url: wms("https://geoservices-urbis.irisnet.be/geoserver/BaseMaps/wms", "UrbISFrenchLabeledColor") },
    urbisgray: { g: "🇧🇪 Belgique", name: "Bruxelles — plan UrbIS (gris, impression)", zmax: 21, attr: "© UrbIS – paradigm.brussels", url: wms("https://geoservices-urbis.irisnet.be/geoserver/BaseMaps/wms", "UrbISFrenchLabeledGray") },
    ngi: { g: "🇧🇪 Belgique", name: "Belgique — carte topo NGI", zmax: 17, attr: "© NGI-IGN", url: xyz("https://cartoweb.wmts.ngi.be/1.0.0/topo/default/3857/{z}/{y}/{x}.png") },
    // ---- pays voisins (orthophotos officielles très précises)
    ignortho: { g: "🇫🇷 France", name: "France — orthophoto IGN (20 cm)", zmax: 19, attr: "© IGN", url: wmts("https://data.geopf.fr/wmts", "ORTHOIMAGERY.ORTHOPHOTOS", "PM", "image/jpeg", "normal") },
    ignplan: { g: "🇫🇷 France", name: "France — Plan IGN v2", zmax: 19, attr: "© IGN", url: wmts("https://data.geopf.fr/wmts", "GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "PM", "image/png", "normal") },
    nlortho: { g: "🇳🇱 Pays-Bas", name: "Pays-Bas — luchtfoto PDOK (8 cm)", zmax: 21, attr: "© PDOK / Beeldmateriaal.nl", url: xyz("https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg") },
    nlbrt: { g: "🇳🇱 Pays-Bas", name: "Pays-Bas — BRT achtergrondkaart", zmax: 19, attr: "© PDOK / Kadaster", url: xyz("https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png") },
    debasemap: { g: "🇩🇪 Allemagne", name: "Allemagne — basemap.de", zmax: 18, attr: "© GeoBasis-DE / BKG", url: xyz("https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/de_basemapde_web_raster_farbe/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png") },
    denrw: { g: "🇩🇪 Allemagne", name: "Rhénanie-du-Nord-Westphalie — orthophoto (10 cm)", zmax: 21, attr: "© Geobasis NRW", url: wms("https://www.wms.nrw.de/geobasis/wms_nw_dop", "nw_dop_rgb") },
    chortho: { g: "🇨🇭 Suisse", name: "Suisse — SWISSIMAGE (10 cm)", zmax: 20, attr: "© swisstopo", url: xyz("https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg") },
    chmap: { g: "🇨🇭 Suisse", name: "Suisse — carte nationale", zmax: 19, attr: "© swisstopo", url: xyz("https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg") },
    luortho: { g: "🇱🇺 Luxembourg", name: "Luxembourg — orthophoto récente", zmax: 21, attr: "© ACT Luxembourg", url: xyz("https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg") },
    lumap: { g: "🇱🇺 Luxembourg", name: "Luxembourg — fond de plan", zmax: 20, attr: "© ACT Luxembourg", url: xyz("https://wmts1.geoportail.lu/opendata/wmts/basemap/GLOBAL_WEBMERCATOR/{z}/{x}/{y}.png") },
    esortho: { g: "🇪🇸 Espagne", name: "Espagne — orthophoto PNOA", zmax: 20, attr: "© IGN España (PNOA)", url: wmts("https://www.ign.es/wmts/pnoa-ma", "OI.OrthoimageCoverage", "GoogleMapsCompatible", "image/jpeg", "default") },
    esbase: { g: "🇪🇸 Espagne", name: "Espagne — IGN Base", zmax: 19, attr: "© IGN España", url: wmts("https://www.ign.es/wmts/ign-base", "IGNBaseTodo", "GoogleMapsCompatible", "image/jpeg", "default") },
    // ---- surcouches transparentes (par-dessus un satellite / une orthophoto)
    ovroads: { g: "Surcouche", overlay: true, name: "Rues et routes (Esri Transportation)", zmax: 19, attr: "© Esri", url: esri("Reference/World_Transportation") },
    ovlabels: { g: "Surcouche", overlay: true, name: "Noms de lieux et limites (Esri)", zmax: 19, attr: "© Esri", url: esri("Reference/World_Boundaries_and_Places") },
    ovfrcad: { g: "Surcouche", overlay: true, name: "🇫🇷 Cadastre (parcelles IGN)", zmax: 20, attr: "© IGN / DGFiP", url: wmts("https://data.geopf.fr/wmts", "CADASTRALPARCELS.PARCELLAIRE_EXPRESS", "PM", "image/png", "PCI%20vecteur") },
    ovngi: { g: "Surcouche", overlay: true, name: "🇧🇪 Rues et noms NGI (surcouche)", zmax: 17, attr: "© NGI-IGN", url: xyz("https://cartoweb.wmts.ngi.be/1.0.0/overlay/default/3857/{z}/{y}/{x}.png") },
    ovpicc: { g: "Surcouche", overlay: true, name: "🇧🇪 Wallonie — PICC (bordures, bâtiments, mobilier)", zmax: 21, attr: "© SPW – PICC", url: wms("https://geoservices.wallonie.be/arcgis/services/TOPOGRAPHIE/PICC_VDIFF/MapServer/WMSServer", "1,2,3,5,6,7,8,10,12,14", true) },
    // ---- services à clé API (gratuits jusqu'à un quota ; clé saisie dans « 🔑 Clés API »)
    gsat: { g: "🔑 Avec clé API", key: "google", name: "Google — satellite (Map Tiles API)", zmax: 21, attr: "© Google", google: "satellite" },
    groad: { g: "🔑 Avec clé API", key: "google", name: "Google — plan (Map Tiles API)", zmax: 21, attr: "© Google", google: "roadmap" },
    mbsat: { g: "🔑 Avec clé API", key: "mapbox", name: "Mapbox — satellite", zmax: 22, attr: "© Mapbox © Maxar", url: (z, x, y) => K("mapbox") && `https://api.mapbox.com/v4/mapbox.satellite/${z}/${x}/${y}@2x.jpg90?access_token=${K("mapbox")}`, px: 512 },
    mbstreet: { g: "🔑 Avec clé API", key: "mapbox", name: "Mapbox — Streets", zmax: 22, attr: "© Mapbox © OpenStreetMap", url: (z, x, y) => K("mapbox") && `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/${z}/${x}/${y}@2x?access_token=${K("mapbox")}`, px: 512 },
    mtsat: { g: "🔑 Avec clé API", key: "maptiler", name: "MapTiler — satellite", zmax: 20, attr: "© MapTiler © OpenStreetMap", url: (z, x, y) => K("maptiler") && `https://api.maptiler.com/maps/satellite/256/${z}/${x}/${y}@2x.jpg?key=${K("maptiler")}`, px: 512 },
    mtstreet: { g: "🔑 Avec clé API", key: "maptiler", name: "MapTiler — Streets", zmax: 20, attr: "© MapTiler © OpenStreetMap", url: (z, x, y) => K("maptiler") && `https://api.maptiler.com/maps/streets-v2/256/${z}/${x}/${y}@2x.png?key=${K("maptiler")}`, px: 512 },
    azsat: { g: "🔑 Avec clé API", key: "azure", name: "Microsoft Azure Maps — imagerie (Bing)", zmax: 19, attr: "© Microsoft", url: (z, x, y) => K("azure") && `https://atlas.microsoft.com/map/tile?api-version=2.0&tilesetId=microsoft.imagery&zoom=${z}&x=${x}&y=${y}&subscription-key=${K("azure")}` },
    stadia: { g: "🔑 Avec clé API", key: "stadia", name: "Stadia — Alidade Smooth (plan épuré)", zmax: 20, attr: "© Stadia Maps © OpenMapTiles © OpenStreetMap", url: (z, x, y) => K("stadia") && `https://tiles.stadiamaps.com/tiles/alidade_smooth/${z}/${x}/${y}@2x.png?api_key=${K("stadia")}`, px: 512 },
    tfatlas: { g: "🔑 Avec clé API", key: "thunderforest", name: "Thunderforest — Atlas", zmax: 22, attr: "© Thunderforest © OpenStreetMap", url: (z, x, y) => K("thunderforest") && `https://tile.thunderforest.com/atlas/${z}/${x}/${y}@2x.png?apikey=${K("thunderforest")}`, px: 512 },
    osuk: { g: "🔑 Avec clé API", key: "osuk", name: "🇬🇧 Ordnance Survey — Light (Royaume-Uni)", zmax: 20, attr: "© Crown copyright Ordnance Survey", url: (z, x, y) => K("osuk") && `https://api.os.uk/maps/raster/v1/zxy/Light_3857/${z}/${x}/${y}.png?key=${K("osuk")}` },
  };
  /* où obtenir une clé (offre gratuite / quota) */
  const KEYS = {
    google: { name: "Google Maps Platform (Map Tiles API)", url: "https://console.cloud.google.com/google/maps-apis/", note: "Activer « Map Tiles API » ; compte de facturation requis (quota mensuel gratuit). Satellite très net, mêmes images que Google Maps." },
    mapbox: { name: "Mapbox", url: "https://account.mapbox.com/access-tokens/", note: "Jeton public « pk.… » ; 200 000 tuiles / mois gratuites." },
    maptiler: { name: "MapTiler", url: "https://cloud.maptiler.com/account/keys/", note: "Offre gratuite (usage non commercial / quota)." },
    azure: { name: "Microsoft Azure Maps", url: "https://portal.azure.com/", note: "Compte Azure, ressource « Azure Maps » ; imagerie Bing." },
    stadia: { name: "Stadia Maps", url: "https://client.stadiamaps.com/", note: "Gratuit pour un usage non commercial." },
    thunderforest: { name: "Thunderforest", url: "https://manage.thunderforest.com/", note: "150 000 tuiles / mois gratuites." },
    osuk: { name: "Ordnance Survey Data Hub", url: "https://osdatahub.os.uk/", note: "Royaume-Uni uniquement." },
  };

  const merc = (lat, lon) => [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
  const unmerc = (mx, my) => [(Math.atan(Math.exp(my / R)) * 360) / Math.PI - 90, (mx / R) * 180 / Math.PI];

  const B = (FP.bg = {
    PROVIDERS, KEYS, urls: {}, gs: {},
    isBase(b) { return (b.kind === "tiles" || b.kind === "vector") && !b.overlay; },
    keyOf, needsKey(provider) { const P = PROVIDERS[provider]; return P && P.key && !keyOf(P.key) ? P.key : null; },
    setKey(name, v) {
      let all = {}; try { all = JSON.parse(localStorage.getItem("fabplan.keys") || "{}"); } catch (e) { /* vide */ }
      if (v) all[name] = v.trim(); else delete all[name];
      try { localStorage.setItem("fabplan.keys", JSON.stringify(all)); } catch (e) { /* stockage indisponible */ }
      if (name === "google") this.gs = {};
      FP.view.render();
    },
    /* Google Map Tiles API : une session (jeton valable ~2 semaines) puis les tuiles 2D */
    googleUrl(type, z, x, y) {
      const key = keyOf("google"); if (!key) return null;
      const s = this.gs[type];
      if (s && s.session && s.exp > Date.now()) return `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(s.session)}&key=${encodeURIComponent(key)}`;
      if (!s || (!s.pending && !s.err) || (s.session && s.exp <= Date.now())) {
        this.gs[type] = { pending: true };
        fetch("https://tile.googleapis.com/v1/createSession?key=" + encodeURIComponent(key), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mapType: type, language: "fr-BE", region: "BE", scale: "scaleFactor2x", highDpi: true }) })
          .then(r => r.json())
          .then(j => { if (!j.session) throw new Error((j.error && j.error.message) || "session refusée"); this.gs[type] = { session: j.session, exp: (+j.expiry || Date.now() / 1000 + 3600) * 1000 - 60000 }; })
          .catch(e => { this.gs[type] = { err: e.message }; FP.ui && FP.ui.msg("Google Map Tiles : " + e.message + " (vérifiez la clé et l'activation de « Map Tiles API »)"); })
          .finally(() => FP.view.render());
      }
      return null;
    },
    /* surcouche transparente au-dessus du fond (une seule fois par type ; re-cliquer la retire) */
    toggleOverlay(provider) {
      const i = S.doc.backgrounds.findIndex(b => b.overlay && b.provider === provider);
      if (i >= 0) { S.doc.backgrounds.splice(i, 1); S.commit(); return false; }
      const base = S.doc.backgrounds.find(b => this.isBase(b));
      const at = base ? S.doc.backgrounds.indexOf(base) + 1 : 0;
      S.doc.backgrounds.splice(at, 0, { id: S.uid(), kind: "tiles", provider, overlay: true, opacity: 1, ox: base ? base.ox || 0 : 0, oy: base ? base.oy || 0 : 0, name: "Surcouche — " + PROVIDERS[provider].name });
      S.commit(); return true;
    },
    /* mètres VRAIS par unité Web Mercator autour de l'origine, sur l'ellipsoïde WGS84 :
       est-ouest N·cosφ/R, nord-sud M·cosφ/R (≈ 0,2 % d'écart entre les deux en Belgique, ignoré par un simple cos φ) */
    kxy() {
      const f = ((S.doc.geo ? S.doc.geo.lat : 0) * Math.PI) / 180, es = 0.0066943799901413165, w = 1 - es * Math.sin(f) ** 2;
      return [Math.cos(f) / Math.sqrt(w), (Math.cos(f) * (1 - es)) / Math.pow(w, 1.5)];
    },
    k() { return this.kxy()[0]; },
    /* ROTATION DE LA CARTE : doc.mapRot (degrés, sens horaire à l'écran) autour du point (0,0) du plan.
       Repère « local » = carte nord en haut ; plan = rotation(local) (+ décalage de recalage du fond). */
    mapRot() { return +S.doc.mapRot || 0; },
    rot(p, deg) { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; },
    isGeo(bg) { return bg.kind === "tiles" || bg.kind === "vector" || bg.kind === "svg"; },
    geoT(bg) { const r = this.mapRot(); return `translate(${bg.ox || 0},${bg.oy || 0})${r ? ` rotate(${r})` : ""}`; },
    /* point de la géométrie d'accroche d'un fond -> plan (OSM figé : repère de la carte ; DAO : repère de l'image) */
    snapPt(bg, c) {
      if (bg.kind !== "image") return this.geoPt(bg, c);
      const s = bg.w / ((bg.cad && bg.cad.W) || bg.w), q = this.rot([c[0] * s, c[1] * s], bg.rot || 0);
      return [q[0] + bg.x, q[1] + bg.y];
    },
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
      const [mx0, my0] = merc(g.lat, g.lon), [kx, ky] = this.kxy();
      return unmerc(mx0 + lx / kx, my0 - ly / ky);
    },
    toLocal(lat, lon) {
      const g = S.doc.geo; if (!g) return null;
      const [mx0, my0] = merc(g.lat, g.lon), [mx, my] = merc(lat, lon), [kx, ky] = this.kxy();
      return [(mx - mx0) * kx, -(my - my0) * ky];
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
      const [k, ky] = this.kxy(), [mx0, my0] = merc(g.lat, g.lon);
      const ox = 0, oy = 0; b = this.localBox(bg, b); // tuiles dans le repère local, placées par geoT()
      let z = Math.round(Math.log2((2 * HALF * k * pxPerM) / 256));
      z = Math.max(1, Math.min(P.zmax, z));
      const toMerc = (x, y) => [mx0 + (x - ox) / k, my0 - (y - oy) / ky];
      let list;
      for (; z >= 1; z--) {
        const size = (2 * HALF) / 2 ** z;
        const [ax, ay] = toMerc(b.x0, b.y0), [bx, by] = toMerc(b.x1, b.y1);
        const tx0 = Math.floor((ax + HALF) / size), tx1 = Math.floor((bx + HALF) / size);
        const ty0 = Math.floor((HALF - ay) / size), ty1 = Math.floor((HALF - by) / size);
        if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 160) continue;
        list = [];
        for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
          const x = (-HALF + tx * size - mx0) * k + ox, y = -(HALF - ty * size - my0) * ky + oy;
          const url = P.google ? this.googleUrl(P.google, z, tx, ty) : P.url(z, tx, ty);
          if (url) list.push({ key: `${bg.id}/${z}/${tx}/${ty}`, url, x, y, w: size * k, h: size * ky });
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
        } else if (bg.kind === "image" && bg.cad) {
          // plan DAO : SVG en ligne, traits « cheveu » nets à tous les zooms (largeur constante à l'écran)
          const W = bg.cad.W || bg.w, H = bg.pxH || bg.h;
          want.push({ key: "cad/" + bg.id + "/" + bg.src.length, tag: "g", html: this.cadInner(bg), attrs: { opacity: bg.opacity, transform: `translate(${bg.x},${bg.y}) rotate(${bg.rot || 0}) scale(${bg.w / W},${bg.h / H})` } });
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
    cadInner(bg) {
      this.cadCache = this.cadCache || {};
      const key = bg.id + "/" + bg.src.length;
      if (this.cadCache[key]) return this.cadCache[key];
      const bin = atob(bg.src.split(",")[1]), u8 = Uint8Array.from(bin, c => c.charCodeAt(0));
      let svg = new TextDecoder().decode(u8);
      const W = bg.cad.W || bg.w, H = bg.pxH || bg.h;
      svg = svg.replace(/^<svg[^>]*?viewBox="([^"]*)"[^>]*>/, (m, vb) => `<svg viewBox="${vb}" x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" preserveAspectRatio="none" overflow="visible">`)
        .replace(/class="cadl"([^>]*?)stroke-width="[^"]*"/g, 'class="cadl"$1stroke-width="1.1" vector-effect="non-scaling-stroke"');
      return (this.cadCache[key] = svg);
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
      S.doc.backgrounds = S.doc.backgrounds.filter(b => !this.isBase(b));
      if (/^vec:/.test(provider)) {
        const style = provider.slice(4);
        S.doc.backgrounds.unshift({ id: S.uid(), kind: "vector", style, opacity: opacity == null ? 1 : opacity, ox: 0, oy: 0, name: "Fond vectoriel OSM — " + FP.vector.STYLES[style].name });
      } else S.doc.backgrounds.unshift({ id: S.uid(), kind: "tiles", provider, opacity: opacity == null ? 0.85 : opacity, ox: 0, oy: 0, name: PROVIDERS[provider].name });
      S.commit();
      FP.view.fit({ x0: p[0] - 120, y0: p[1] - 80, x1: p[0] + 120, y1: p[1] + 80 });
    },
    async importFile(file, at) {
      const ui = FP.ui;
      if (/\.(dxf|dwg)$/i.test(file.name)) {
        try { await FP.dxf.importFile(file); } catch (e) { ui.msg("Import DAO impossible : " + (e.message || e)); }
        return;
      }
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
    /* transformation la plus proche (moindres carrés) qui amène les points src sur dst :
       translation + rotation + échelle uniforme (s'il faut juste déplacer : trans = true) */
    fitSim(src, dst, trans) {
      const n = Math.min(src.length, dst.length), m = P => [P.slice(0, n).reduce((t, p) => t + p[0], 0) / n, P.slice(0, n).reduce((t, p) => t + p[1], 0) / n];
      const cs = m(src), cd = m(dst);
      let a = 0, b = 0, q = 0;
      for (let i = 0; i < n; i++) {
        const x = src[i][0] - cs[0], y = src[i][1] - cs[1], u = dst[i][0] - cd[0], v = dst[i][1] - cd[1];
        a += x * u + y * v; b += x * v - y * u; q += x * x + y * y;
      }
      const s = trans || !(q > 1e-12) ? 1 : Math.hypot(a, b) / q, th = trans || !(q > 1e-12) ? 0 : Math.atan2(b, a), c = Math.cos(th), sn = Math.sin(th);
      const map = p => { const x = p[0] - cs[0], y = p[1] - cs[1]; return [cd[0] + s * (x * c - y * sn), cd[1] + s * (x * sn + y * c)]; };
      const res = Math.max(0, ...src.slice(0, n).map((p, i) => G.dist(map(p), dst[i])));
      return { s, deg: (th * 180) / Math.PI, map, res, dx: cd[0] - cs[0], dy: cd[1] - cs[1] };
    },
    /* cale le fond id : ses 3 points src (cliqués sur lui) viennent sur les 3 mêmes points dst (cliqués sur l'autre fond).
       Image / plan importé : déplacement + rotation + échelle. Carte géoréférencée : déplacement seul. */
    fit3(id, src, dst) {
      const bg = this.get(id);
      if (!bg || src.length < 2 || dst.length < src.length) return null;
      const img = bg.kind === "image", T = this.fitSim(src, dst, !img);
      if (img) {
        const c = T.map([bg.x, bg.y]);
        bg.x = c[0]; bg.y = c[1]; bg.w *= T.s; bg.h *= T.s;
        bg.rot = +((((((bg.rot || 0) + T.deg) % 360) + 540) % 360) - 180).toFixed(4);
      } else { bg.ox = (bg.ox || 0) + T.dx; bg.oy = (bg.oy || 0) + T.dy; }
      S.commit();
      return { img, s: T.s, deg: T.deg, res: T.res };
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
    const provOpts = `<optgroup label="Vectoriel (net à toutes les échelles, PDF vectoriel)">${Object.entries(FP.vector.STYLES).map(([k, st]) => `<option value="vec:${k}">⬡ Vectoriel OSM — ${esc(st.name)}</option>`).join("")}</optgroup>` +
      [...new Set(Object.values(PROVIDERS).filter(p => !p.overlay).map(p => p.g))].map(g => `<optgroup label="${esc(g)}">` + Object.entries(PROVIDERS).filter(([, p]) => p.g === g && !p.overlay).map(([k, p]) => `<option value="${k}">${esc(p.name)}${p.key && !keyOf(p.key) ? " (clé manquante)" : ""}</option>`).join("") + "</optgroup>").join("");
    const ovOpts = Object.entries(PROVIDERS).filter(([, p]) => p.overlay).map(([k, p]) => `<label class="chk"><input type="checkbox" data-ov="${k}" ${S.doc.backgrounds.some(b => b.overlay && b.provider === k) ? "checked" : ""}> ${esc(p.name)}</label>`).join("<br>");
    const keyRows = Object.entries(KEYS).map(([k, v]) => `<div class="row"><label style="width:150px">${esc(v.name)}</label><input data-key="${k}" type="password" autocomplete="off" spellcheck="false" placeholder="coller la clé" value="${esc(keyOf(k))}" style="flex:1"><a href="${v.url}" target="_blank" rel="noopener" title="${esc(v.note)}">obtenir ↗</a></div>`).join("");
    const list = S.doc.backgrounds.map(bg => `
      <div class="bgrow" data-id="${bg.id}">
        <div class="bgname">${{ tiles: "🗺", vector: "⬡", svg: "🏢" }[bg.kind] || "🖼"} ${esc(bg.name || bg.provider)}</div>
        <label>Opacité <input type="range" min="0.1" max="1" step="0.05" value="${bg.opacity}" data-a="opacity"></label>
        <label class="chk"><input type="checkbox" data-a="hidden" ${bg.hidden ? "" : "checked"}> visible</label>
        ${bg.geom ? `<label class="chk"><input type="checkbox" data-a="snap" ${bg.nosnap ? "" : "checked"}> accroche</label>` : ""}
        ${bg.kind === "image" ? `<label>Largeur (m) <input type="number" step="0.1" value="${G.round(bg.w, 2)}" data-a="w"></label><label>Rotation (°) <input type="number" step="0.5" value="${bg.rot || 0}" data-a="rot"></label><button data-a="calib">📐 Calibrer (2 points)</button>` : ""}
        <button data-a="fit3" title="Cliquer 3 points sur ce fond, puis les 3 mêmes points sur l'autre fond">🎯 Caler sur un autre fond (3 points)</button>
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
          <details class="ov"><summary>➕ Surcouches (rues, noms, cadastre par-dessus le satellite)</summary><div style="padding:6px 0">${ovOpts}</div></details>
          <details class="ov"><summary>🔑 Clés API (Google, Mapbox, MapTiler, Azure/Bing…)</summary>
            <p class="muted">Ces services demandent une clé personnelle (gratuite jusqu'à un quota). Elle est gardée <b>uniquement dans ce navigateur</b> : jamais dans le fichier projet, le PDF ni le lien de partage. Restreignez la clé à votre domaine dans la console du fournisseur.</p>
            ${keyRows}</details>
          <div class="row"><label>Lat / Lon</label><input id="bg-lat" value="${g ? g.lat.toFixed(6) : ""}" placeholder="50.8466"><input id="bg-lon" value="${g ? g.lon.toFixed(6) : ""}" placeholder="4.3528"><button id="bg-add">Afficher</button></div>
          <div class="row"><button id="bg-osm" title="Télécharge bâtiments, voiries, trottoirs, clôtures, arbres, bornes incendie de la zone visible et les fige dans le projet (hors-ligne, vectoriel, accroche sur les coins de bâtiments)">🏢 Importer OSM détaillé (zone visible)</button><select id="bg-osm-st">${Object.entries(FP.vector.STYLES).map(([k, st]) => `<option value="${k}" ${k === "nb" ? "selected" : ""}>${esc(st.name)}</option>`).join("")}</select></div>
          <div id="bg-osm-msg" class="muted"></div>
          <p class="muted">La carte est à l'échelle réelle (1 m du plan = 1 m sur le terrain). Le point d'origine (0,0) du plan est placé sur l'adresse. Les orthophotos belges récentes (Flandre / Bruxelles 15 cm, Wallonie) permettent de dessiner au sol près.</p>
        </section>
        <section>
          <h3>Plan fourni (DAO, PDF, image)</h3>
          <p class="muted"><b>DXF</b> (plan d'architecte, levé de géomètre, GRB / PICC / UrbIS…) : importé en <b>vectoriel</b>, calques au choix, et <b>posé automatiquement au bon endroit</b> s'il est en Lambert 72 / 2008, Lambert 93 ou UTM ; les outils s'accrochent à ses traits. <b>DWG</b> (AutoCAD, exports Capture…) : lu directement, comme un DXF. Un modèle (scène, structure…) peut aussi devenir un élément de ★ Mes éléments.</p>
          <p class="muted">PDF / image : un PDF à échelle connue (ex. 1:200) est calé automatiquement. Sinon : <b>Calibrer</b> en cliquant 2 points + la distance réelle.</p>
          <button id="bg-file" class="primary">📄 Importer un DXF / PDF / image…</button>
          <p class="muted">Astuce : vous pouvez aussi glisser-déposer le fichier directement sur le plan.</p>
        </section>
      </div>
      <h3>Fonds actuels</h3>
      <div id="bg-list">${list}</div>`, "wide");
    const $ = id => document.getElementById(id);
    { const cur = S.doc.backgrounds.find(b => B.isBase(b)); $("bg-prov").value = cur ? (cur.kind === "vector" ? "vec:" + cur.style : cur.provider) : "vec:plan"; }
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
      if (askKey($("bg-prov").value)) return;
      B.addMap($("bg-prov").value, lat, lon);
      ui.closeModal();
    };
    $("bg-go").onclick = search;
    $("bg-q").onkeydown = e => { if (e.key === "Enter") search(); };
    $("bg-add").onclick = add;
    const askKey = v => {
      const nk = B.needsKey(v); if (!nk) return false;
      const d = document.querySelectorAll("details.ov")[1]; d.open = true;
      const inp = document.querySelector(`[data-key="${nk}"]`); inp.focus();
      ui.msg(`Cette carte demande une clé ${KEYS[nk].name} : collez-la ci-dessous puis choisissez à nouveau la carte.`);
      return true;
    };
    $("bg-prov").onchange = () => {
      if (askKey($("bg-prov").value)) return;
      const i = S.doc.backgrounds.findIndex(b => B.isBase(b));
      if (i < 0) return;
      const t = S.doc.backgrounds[i], v = $("bg-prov").value, base = { id: t.id, ox: t.ox || 0, oy: t.oy || 0, hidden: t.hidden };
      S.doc.backgrounds[i] = /^vec:/.test(v)
        ? { ...base, kind: "vector", style: v.slice(4), opacity: 1, name: "Fond vectoriel OSM — " + FP.vector.STYLES[v.slice(4)].name }
        : { ...base, kind: "tiles", provider: v, opacity: t.kind === "tiles" ? t.opacity : 0.85, name: PROVIDERS[v].name };
      S.commit(); B.openDialog();
    };
    document.querySelectorAll("[data-ov]").forEach(c => c.onchange = () => { if (!S.doc.geo) { c.checked = false; ui.msg("Placez d'abord une carte (adresse)."); return; } B.toggleOverlay(c.dataset.ov); });
    document.querySelectorAll("[data-key]").forEach(i => { i.onkeydown = e => e.stopPropagation(); i.onchange = () => { B.setKey(i.dataset.key, i.value); ui.msg("Clé " + KEYS[i.dataset.key].name + (i.value ? " enregistrée dans ce navigateur" : " effacée")); }; });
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
          else if (a === "fit3") { ui.closeModal(); FP.tools.startFit3(bg.id); }
          else if (a === "orient") { ui.closeModal(); FP.tools.rotBar(true); }
          else if (a === "del") { S.doc.backgrounds = S.doc.backgrounds.filter(b => b !== bg); S.commit(); B.openDialog(); }
        });
        if (ev === "input") el.addEventListener("change", () => S.commit());
      });
    });
  };
})(typeof window !== "undefined" ? window : globalThis);
