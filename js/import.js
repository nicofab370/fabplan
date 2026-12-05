/* FabPlan — Import de fonds/plans dans (presque) tous les formats, avec mise à l'échelle :
   - images (png/jpg/jpeg/gif/webp/bmp/svg), DXF (AutoCAD), KML, GeoJSON, CSV de points levés.
   Les parseurs sont purs (testables hors navigateur). */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const esc = window.FABPLAN_ESC;

  /* ---------- projection locale lon/lat -> mètres ---------- */
  function projector(lon0, lat0) {
    const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
    return (lon, lat) => [(lon - lon0) * kx, -(lat - lat0) * 110540];
  }

  /* ---------- DXF (section ENTITIES : LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC, TEXT, POINT) ---------- */
  function dxfPairs(text) {
    const lines = String(text).split(/\r?\n/);
    const pairs = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = parseInt(lines[i].trim(), 10);
      if (!isNaN(code)) pairs.push([code, lines[i + 1]]);
    }
    return pairs;
  }
  const num = v => parseFloat(String(v).trim()) || 0;

  function parseDxf(text, unitFactor) {
    unitFactor = unitFactor || 1; // 1 = mètres ; cm => 0.01 ; mm => 0.001
    const pairs = dxfPairs(text);
    let s = -1;
    for (let i = 0; i < pairs.length - 1; i++) {
      if (pairs[i][0] === 0 && pairs[i][1].trim() === "SECTION" && pairs[i + 1][0] === 2 && pairs[i + 1][1].trim() === "ENTITIES") { s = i + 2; break; }
    }
    if (s < 0) throw new Error("section ENTITIES introuvable (DXF invalide ?)");
    let e = s;
    const parts = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const ext = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    let poly = null;
    const flushPoly = () => {
      if (poly && poly.length > 1) {
        let d = `M${poly[0][0]} ${poly[0][1]}`;
        for (let i = 1; i < poly.length; i++) d += ` L${poly[i][0]} ${poly[i][1]}`;
        if (poly.closed) d += " Z";
        parts.push(`<path d="${d}"/>`);
        poly.forEach(p => ext(p[0], p[1]));
      }
      poly = null;
    };
    while (e < pairs.length) {
      const [code, val] = pairs[e];
      if (code === 0) {
        const type = val.trim();
        if (type === "ENDSEC") break;
        if (type === "POLYLINE") { flushPoly(); poly = []; poly.closed = false; }
        else if (type === "VERTEX" && poly) {
          let x = 0, y = 0;
          for (let j = e + 1; j < pairs.length && pairs[j][0] !== 0; j++) {
            if (pairs[j][0] === 10) x = num(pairs[j][1]);
            if (pairs[j][0] === 20) y = num(pairs[j][1]);
          }
          poly.push([x * unitFactor, y * unitFactor]);
          e = j; continue;
        } else if (type === "SEQEND") { if (poly) poly.closed = true; flushPoly(); }
        else if (type === "LINE" || type === "LWPOLYLINE" || type === "CIRCLE" || type === "ARC" || type === "TEXT" || type === "POINT") {
          flushPoly();
          const g = {};
          let j = e + 1;
          const xs = [], ys = [];
          for (; j < pairs.length && pairs[j][0] !== 0; j++) {
            const c = pairs[j][0], v = pairs[j][1];
            if (type === "LWPOLYLINE" && c === 10) xs.push(num(v));
            else if (type === "LWPOLYLINE" && c === 20) ys.push(num(v));
            else if (type === "LWPOLYLINE" && c === 70) g.closed = (num(v) & 1) === 1;
            else g[c] = v;
          }
          if (type === "LINE") {
            const x1 = num(g[10]) * unitFactor, y1 = num(g[20]) * unitFactor, x2 = num(g[11]) * unitFactor, y2 = num(g[21]) * unitFactor;
            parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`); ext(x1, y1); ext(x2, y2);
          } else if (type === "LWPOLYLINE") {
            const pts = xs.map((x, i) => [x * unitFactor, (ys[i] || 0) * unitFactor]);
            if (pts.length > 1) {
              let d = `M${pts[0][0]} ${pts[0][1]}`;
              for (let i = 1; i < pts.length; i++) d += ` L${pts[i][0]} ${pts[i][1]}`;
              if (g.closed) d += " Z";
              parts.push(`<path d="${d}"/>`); pts.forEach(p => ext(p[0], p[1]));
            }
          } else if (type === "CIRCLE") {
            const cx = num(g[10]) * unitFactor, cy = num(g[20]) * unitFactor, r = num(g[40]) * unitFactor;
            parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}"/>`); ext(cx - r, cy - r); ext(cx + r, cy + r);
          } else if (type === "ARC") {
            const cx = num(g[10]) * unitFactor, cy = num(g[20]) * unitFactor, r = num(g[40]) * unitFactor;
            const a0 = (num(g[50]) * Math.PI) / 180, a1 = (num(g[51]) * Math.PI) / 180;
            const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
            const large = (num(g[51]) - num(g[50]) + 360) % 360 > 180 ? 1 : 0;
            parts.push(`<path d="M${p0[0]} ${p0[1]} A${r} ${r} 0 ${large} 1 ${p1[0]} ${p1[1]}"/>`);
            for (let a = Math.min(a0, a1); a <= Math.max(a0, a1); a += 0.2) ext(cx + r * Math.cos(a), cy + r * Math.sin(a));
            ext(p0[0], p0[1]); ext(p1[0], p1[1]);
          } else if (type === "TEXT") {
            const x = num(g[10]) * unitFactor, y = num(g[20]) * unitFactor, h = Math.max(0.05, num(g[40]) * unitFactor);
            parts.push(`<text x="${x}" y="${y}" font-size="${h}" fill="#1f2937" stroke="none" font-family="Arial">${esc((g[1] || "").trim())}</text>`);
            ext(x, y); ext(x + String(g[1] || "").length * h * 0.6, y - h);
          } else if (type === "POINT") {
            const x = num(g[10]) * unitFactor, y = num(g[20]) * unitFactor;
            parts.push(`<path d="M${x - 0.4} ${y} L${x + 0.4} ${y} M${x} ${y - 0.4} L${x} ${y + 0.4}"/>`); ext(x - 0.4, y - 0.4); ext(x + 0.4, y + 0.4);
          }
          e = j; continue;
        }
        e++;
        continue;
      }
      e++;
    }
    flushPoly();
    if (!isFinite(minX)) throw new Error("aucune entité reconnue dans le DXF");
    return { svg: parts.join(""), bw: maxX - minX, bh: maxY - minY, minX, minY, count: parts.length };
  }

  /* ---------- KML ---------- */
  function parseKml(text) {
    const coords = [...String(text).matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g)].map(m => m[1].trim());
    if (!coords.length) throw new Error("aucune coordonnée KML");
    const all = [];
    coords.forEach(c => c.split(/\s+/).forEach(t => {
      const p = t.split(",").map(Number);
      if (p.length >= 2 && isFinite(p[0]) && isFinite(p[1])) all.push([p[0], p[1]]);
    }));
    const proj = projector(all[0][0], all[0][1]);
    const pts = all.map(([lo, la]) => proj(lo, la));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const ext = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    const parts = [];
    coords.forEach(c => {
      const p = c.trim().split(/\s+/).map(t => { const q = t.split(",").map(Number); return proj(q[0], q[1]); });
      p.forEach(q => ext(q[0], q[1]));
      if (p.length === 1) parts.push(`<circle cx="${p[0][0]}" cy="${p[0][1]}" r="1.5"/>`);
      else { let d = `M${p[0][0]} ${p[0][1]}`; for (let i = 1; i < p.length; i++) d += ` L${p[i][0]} ${p[i][1]}`; parts.push(`<path d="${d}"/>`); }
    });
    const nameM = String(text).match(/<name>([^<]+)<\/name>/);
    return { svg: parts.join(""), bw: maxX - minX, bh: maxY - minY, minX, minY, attr: nameM ? nameM[1].trim() : "KML" };
  }

  /* ---------- GeoJSON ---------- */
  function parseGeoJson(obj) {
    const feats = obj.type === "FeatureCollection" ? obj.features : [obj];
    let first = null;
    const collect = c => { if (!first && c && isFinite(c[0]) && isFinite(c[1])) first = c; };
    const walk = g => {
      if (!g) return;
      if (g.type === "Point" || g.type === "MultiPoint") (g.type === "Point" ? [g.coordinates] : g.coordinates).forEach(collect);
      else if (g.coordinates) JSON.stringify(g.coordinates).replace(/\[(-?\d+\.?\d*),(-?\d+\.?\d*)[,umbo\]]/g, (m, a, b) => { collect([+a, +b]); return m; });
    };
    feats.forEach(f => walk(f.geometry));
    if (!first) throw new Error("aucun point GeoJSON");
    const proj = projector(first[0], first[1]);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const ext = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    const parts = [];
    const ring = (coords, close) => {
      const p = coords.map(c => proj(c[0], c[1]));
      p.forEach(q => ext(q[0], q[1]));
      let d = `M${p[0][0]} ${p[0][1]}`;
      for (let i = 1; i < p.length; i++) d += ` L${p[i][0]} ${p[i][1]}`;
      if (close) d += " Z";
      parts.push(`<path d="${d}"/>`);
    };
    const geom = g => {
      if (!g) return;
      switch (g.type) {
        case "Point": { const q = proj(g.coordinates[0], g.coordinates[1]); ext(q[0], q[1]); parts.push(`<circle cx="${q[0]}" cy="${q[1]}" r="1.5"/>`); break; }
        case "MultiPoint": g.coordinates.forEach(c => { const q = proj(c[0], c[1]); ext(q[0], q[1]); parts.push(`<circle cx="${q[0]}" cy="${q[1]}" r="1.5"/>`); }); break;
        case "LineString": ring(g.coordinates, false); break;
        case "MultiLineString": g.coordinates.forEach(c => ring(c, false)); break;
        case "Polygon": g.coordinates.forEach(c => ring(c, true)); break;
        case "MultiPolygon": g.coordinates.forEach(poly => poly.forEach(c => ring(c, true))); break;
      }
    };
    feats.forEach(f => geom(f.geometry));
    return { svg: parts.join(""), bw: maxX - minX, bh: maxY - minY, minX, minY, attr: "GeoJSON" };
  }

  /* ---------- CSV de points levés (lat/lon ou x/y en mètres) ---------- */
  function parseCsv(text) {
    const lines = String(text).trim().split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error("CSV vide");
    const delim = lines[0].includes(";") ? ";" : lines[0].includes("\t") ? "\t" : ",";
    const cols = lines[0].toLowerCase().split(delim).map(s => s.trim());
    const iLat = cols.findIndex(c => /^(lat|latitude)$/.test(c));
    const iLon = cols.findIndex(c => /^(lon|lng|long|longitude)$/.test(c));
    const iX = cols.findIndex(c => /^x$/.test(c));
    const iY = cols.findIndex(c => /^y$/.test(c));
    const iName = cols.findIndex(c => /^(nom|name|label|point|id)$/.test(c));
    const iAlt = cols.findIndex(c => /^(alt|altitude|z)$/.test(c));
    const geo = iLat >= 0 && iLon >= 0;
    const rows = lines.slice(1).map(l => {
      const c = l.split(delim);
      return {
        lon: geo ? parseFloat(c[iLon]) : parseFloat(c[iX]),
        lat: geo ? parseFloat(c[iLat]) : parseFloat(c[iY]),
        name: iName >= 0 ? (c[iName] || "").trim() : "",
        alt: iAlt >= 0 ? parseFloat(c[iAlt]) : NaN,
      };
    }).filter(r => isFinite(r.lon) && isFinite(r.lat));
    if (!rows.length) throw new Error("aucune ligne de coordonnées reconnue");
    let pts;
    if (geo) {
      const proj = projector(rows[0].lon, rows[0].lat);
      pts = rows.map(r => ({ x: proj(r.lon, r.lat)[0], y: proj(r.lon, r.lat)[1], name: r.name, alt: r.alt }));
    } else pts = rows.map(r => ({ x: r.lon, y: r.lat, name: r.name, alt: r.alt }));
    return { points: pts, geo };
  }

  /* ---------- création d'objets ---------- */
  function addVectorObject(parsed, cx, cy, attribution) {
    const st = FP.store;
    const def = FABPLAN_LIB_BY_TYPE["vector"];
    const it = st.addItem(def, cx, cy);
    it.props.svg = parsed.svg;
    it.props.attribution = attribution || parsed.attr || "";
    it.props.bw = Math.max(parsed.bw, 0.001); it.props.bh = Math.max(parsed.bh, 0.001);
    it.w = Math.max(parsed.bw, 1); it.h = Math.max(parsed.bh, 1);
    it.pxW = it.w; it.pxH = it.h; // 1 unité dessin = 1 m
    st.pushHistory(); st.emit("items");
    return it;
  }

  FP.import = {
    parseDxf, parseKml, parseGeoJson, parseCsv, projector,

    /* Retourne true si le fichier a été traité (image gérée ailleurs) */
    async handleFile(file, cx, cy) {
      const name = (file.name || "").toLowerCase();
      const ext = name.split(".").pop();
      const text = () => file.text();
      const st = FP.store;
      if (ext === "dxf") {
        const unitSel = document.getElementById("fond-units");
        const factor = unitSel ? parseFloat(unitSel.value) : 1;
        const p = parseDxf(await text(), factor);
        addVectorObject(p, cx, cy, file.name + " (DXF, 1 unité = " + (unitSel ? unitSel.selectedOptions[0].text : "1 m") + ")");
        return true;
      }
      if (ext === "kml") { addVectorObject(parseKml(await text()), cx, cy, file.name); return true; }
      if (ext === "geojson" || (ext === "json" && name.includes("geo"))) { addVectorObject(parseGeoJson(JSON.parse(await text())), cx, cy, file.name); return true; }
      if (ext === "csv" || ext === "txt") {
        const r = parseCsv(await text());
        const def = FABPLAN_LIB_BY_TYPE["point"];
        let n = 0;
        r.points.slice(0, 500).forEach(p => {
          const it = st.addItem(def, Math.round((cx + p.x) * 2) / 2, Math.round((cy + p.y) * 2) / 2);
          if (p.name) it.props.nom = p.name;
          if (isFinite(p.alt)) it.props.alt = p.alt;
          n++;
        });
        st.selected.clear(); st.pushHistory(); st.emit("items"); st.emit("selection");
        FP.main.msg(n + " points levés importés (" + (r.geo ? "lat/lon projetés en mètres" : "x/y en mètres") + ")");
        return true;
      }
      return false; // image ou autre binaire -> géré par le flux image
    },

    init() {
      const wrap = document.getElementById("canvas-wrap");
      wrap.addEventListener("dragover", e => e.preventDefault());
      wrap.addEventListener("drop", async e => {
        e.preventDefault();
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f) return;
        const vp = FP.render.viewport();
        const [cx, cy] = FP.render.screenToWorld(e.clientX - wrap.getBoundingClientRect().left, e.clientY - wrap.getBoundingClientRect().top);
        const handled = await FP.import.handleFile(f, cx, cy);
        if (!handled) {
          // image déposée : flux image du modal fond
          const reader = new FileReader();
          reader.onload = () => {
            const def = FABPLAN_LIB_BY_TYPE["image"];
            const it = FP.store.addItem(def, cx, cy);
            it.props.src = reader.result; it.props.attribution = f.name;
            const im = new Image();
            im.onload = () => { it.pxW = im.naturalWidth; it.pxH = im.naturalHeight; const mpp = parseFloat(document.getElementById("fond-mpp").value) || 1; it.props.mpp = mpp; it.w = it.pxW * mpp; it.h = it.pxH * mpp; FP.store.pushHistory(); FP.store.emit("items"); FP.main.msg("Image " + f.name + " ajoutée — réglez l'échelle avec l'outil 📐 (2 clics + distance réelle)"); };
            im.src = reader.result;
          };
          reader.readAsDataURL(f);
        }
      });
    },
  };
})();
