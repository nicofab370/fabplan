/* FabPlan — Fond de carte : importe un plan précis depuis Internet (OpenStreetMap,
   orthophoto IGN Géoportail) ou une image perso, géoréférencé à l'échelle réelle.
   Les tuiles sont assemblées en une image placée sur le calque "Fond de carte". */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const esc = window.FABPLAN_ESC;
  const $ = id => document.getElementById(id);

  const TILE = 256;
  const EARTH = 156543.03392804097; // m/px à l'équateur, zoom 0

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
        } catch (e) { /* tuile manquante : on laisse le fond gris */ }
      }
    }
    if (!ok) throw new Error("aucune tuile récupérée (vérifiez la connexion Internet)");
    return { dataUrl: canvas.toDataURL("image/png"), px: n * TILE };
  }

  async function geocode(q) {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q), { headers: { "Accept": "application/json" } });
    if (!r.ok) throw new Error("géocodage indisponible (" + r.status + ")");
    const d = await r.json();
    if (!d.length) throw new Error("adresse introuvable");
    return { lat: parseFloat(d[0].lat), lon: parseFloat(d[0].lon), label: d[0].display_name };
  }

  FP.fond = {
    open() { $("fond-modal").classList.remove("hidden"); },
    close() { $("fond-modal").classList.add("hidden"); },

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

        if (source === "osm" || source === "ign") {
          const lat = parseFloat($("fond-lat").value), lon = parseFloat($("fond-lon").value);
          if (isNaN(lat) || isNaN(lon)) throw new Error("renseignez une adresse (bouton Chercher) ou lat/lon");
          const z = parseInt($("fond-zoom").value, 10);
          const sizePx = parseInt($("fond-taille").value, 10) || 1024;
          msg.textContent = "Téléchargement des tuiles " + (source === "osm" ? "OpenStreetMap" : "IGN") + " (zoom " + z + ")…";
          const urlFn = source === "osm"
            ? (zz, xx, yy) => `https://tile.openstreetmap.org/${zz}/${xx}/${yy}.png`
            : (zz, xx, yy) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&TILEMATRIXSET=PM&TILEMATRIX=${zz}&TILEROW=${yy}&TILECOL=${xx}&STYLE=normal&FORMAT=image/jpeg`;
          const r = await stitchTiles(urlFn, lon, lat, z, sizePx);
          src = r.dataUrl; pxW = r.px;
          mpp = mppAt(lat, z);
          attribution = source === "osm" ? "© OpenStreetMap contributors" : "© IGN — Géoportail";
        } else if (source === "url") {
          src = $("fond-url").value.trim();
          if (!src) throw new Error("URL d'image requise");
          const im = await loadImg(src);
          pxW = im.naturalWidth;
          attribution = "Image personnalisée";
        } else if (source === "file") {
          const f = $("fond-file").files[0];
          if (!f) throw new Error("fichier requis");
          src = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
          const im = await loadImg(src);
          pxW = im.naturalWidth;
          attribution = f.name;
        }

        const def = FABPLAN_LIB_BY_TYPE["image"];
        const it = st.addItem(def, Math.round(cx * 2) / 2, Math.round(cy * 2) / 2);
        it.props.src = src;
        it.props.mpp = mpp;
        it.props.opacity = opacity;
        it.props.attribution = attribution;
        it.pxW = pxW || 1024; it.pxH = pxW || 1024;
        it.w = it.pxW * mpp; it.h = it.pxH * mpp;
        st.pushHistory();
        st.emit("items");
        this.close();
        FP.render.fit();
        FP.main.msg("Fond de carte ajouté (" + Math.round(it.w) + " × " + Math.round(it.h) + " m, 1 px = " + mpp.toFixed(3) + " m)");
      } catch (e) {
        msg.textContent = "✗ " + e.message;
      }
    },

    init() {
      $("btn-fond").onclick = () => this.open();
      $("fond-close").onclick = () => this.close();
      $("fond-chercher").onclick = () => this.searchAddress();
      $("fond-go").onclick = () => this.apply();
    },
  };
})();
