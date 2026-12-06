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
    const ENT_TYPES = ["LINE","LWPOLYLINE","POLYLINE","VERTEX","SEQEND","CIRCLE","ARC","ELLIPSE","TEXT","MTEXT","POINT","3DFACE","SOLID","INSERT","BLOCK","ENDBLK"];

    function sectionRange(name) {
      for (let i = 0; i < pairs.length - 1; i++) {
        if (pairs[i][0] === 0 && pairs[i][1].trim() === "SECTION" && pairs[i + 1][0] === 2 && pairs[i + 1][1].trim() === name) {
          let j = i + 2;
          while (j < pairs.length && !(pairs[j][0] === 0 && pairs[j][1].trim() === "ENDSEC")) j++;
          return [i + 2, j];
        }
      }
      return null;
    }
    function readEntities(range) {
      const ents = [];
      let cur = null;
      for (let i = range[0]; i < range[1]; i++) {
        const [code, val] = pairs[i];
        if (code === 0) {
          const t = val.trim();
          if (ENT_TYPES.includes(t)) { if (cur) ents.push(cur); cur = { type: t, g: {}, xs: [], ys: [], closed: false }; }
          else if (cur) { /* sous-entité ignorée */ }
          continue;
        }
        if (cur) {
          if (cur.type === "LWPOLYLINE" && code === 10) cur.xs.push(num(val));
          else if (cur.type === "LWPOLYLINE" && code === 20) cur.ys.push(num(val));
          else if (cur.type === "LWPOLYLINE" && code === 70) cur.closed = (num(val) & 1) === 1;
          else cur.g[code] = val;
        }
      }
      if (cur) ents.push(cur);
      return ents;
    }

    // blocs nommés (section BLOCKS) pour résoudre les INSERT
    const blocks = {};
    const br = sectionRange("BLOCKS");
    if (br) {
      const ents = readEntities(br);
      let name = null, buf = [];
      for (const e of ents) {
        if (e.type === "BLOCK") { name = (e.g[2] || "").trim(); buf = []; }
        else if (e.type === "ENDBLK") { if (name) blocks[name] = buf; name = null; buf = []; }
        else if (name) buf.push(e);
      }
    }

    const parts = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const ext = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };

    // transformation : unité dessin -> plan (mètres) + insertion/échelle/rotation du INSERT
    function T(x, y, tf) {
      const r = ((tf.rot || 0) * Math.PI) / 180;
      const s = unitFactor * (tf.s || 1);
      const X = (x * Math.cos(r) - y * Math.sin(r)) * s + tf.ox;
      const Y = (x * Math.sin(r) + y * Math.cos(r)) * s + tf.oy;
      return [X, Y];
    }
    function emitPts(rawPts, closed, tf) {
      const pts = rawPts.map(p => T(p[0], p[1], tf));
      if (pts.length < 2) return;
      let d = `M${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length; i++) d += ` L${pts[i][0]} ${pts[i][1]}`;
      if (closed) d += " Z";
      parts.push(`<path d="${d}"/>`);
      pts.forEach(p => ext(p[0], p[1]));
    }
    function cleanMtext(t) {
      return String(t || "").replace(/[{}]/g, "").replace(/\\P/gi, " ").replace(/\\[A-Za-z][^;\n]*;?/g, " ").replace(/\s+/g, " ").trim();
    }
    function emit(ent, tf) {
      const g = ent.g;
      switch (ent.type) {
        case "LINE": {
          const [x1, y1] = T(num(g[10]), num(g[20]), tf), [x2, y2] = T(num(g[11]), num(g[21]), tf);
          parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`); ext(x1, y1); ext(x2, y2);
          break;
        }
        case "CIRCLE": {
          const [cx, cy] = T(num(g[10]), num(g[20]), tf);
          const r = num(g[40]) * unitFactor * (tf.s || 1);
          parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}"/>`); ext(cx - r, cy - r); ext(cx + r, cy + r);
          break;
        }
        case "ARC": {
          const [cx, cy] = T(num(g[10]), num(g[20]), tf);
          const r = num(g[40]) * unitFactor * (tf.s || 1);
          const rot = ((tf.rot || 0) * Math.PI) / 180;
          const a0 = ((num(g[50]) * Math.PI) / 180) + rot, a1 = ((num(g[51]) * Math.PI) / 180) + rot;
          const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
          const large = (num(g[51]) - num(g[50]) + 360) % 360 > 180 ? 1 : 0;
          parts.push(`<path d="M${p0[0]} ${p0[1]} A${r} ${r} 0 ${large} 1 ${p1[0]} ${p1[1]}"/>`);
          for (let a = Math.min(a0, a1); a <= Math.max(a0, a1); a += 0.2) ext(cx + r * Math.cos(a), cy + r * Math.sin(a));
          break;
        }
        case "ELLIPSE": {
          const [cx, cy] = T(num(g[10]), num(g[20]), tf);
          const [mx, my] = T(num(g[11]), num(g[21]), tf);
          const a = Math.hypot(mx - cx, my - cy) || 1;
          const b = a * (num(g[40]) || 0.5);
          const rot = Math.atan2(my - cy, mx - cx);
          const p0 = num(g[41]) || 0, p1 = num(g[42]) || Math.PI * 2;
          const pts = [];
          for (let p = p0; p <= p1; p += (p1 - p0) / 24) pts.push([cx + a * Math.cos(p) * Math.cos(rot) - b * Math.sin(p) * Math.sin(rot), cy + a * Math.cos(p) * Math.sin(rot) + b * Math.sin(p) * Math.cos(rot)]);
          emitPts(pts.map(p => p), false, { ox: 0, oy: 0, s: 1, rot: 0 });
          break;
        }
        case "TEXT": case "MTEXT": {
          const [x, y] = T(num(g[10]), num(g[20]), tf);
          const h = Math.max(0.05, num(g[40]) * unitFactor * (tf.s || 1));
          const label = ent.type === "MTEXT" ? cleanMtext(g[1]) : String(g[1] || "").trim();
          if (label) {
            parts.push(`<text x="${x}" y="${y}" font-size="${h}" fill="#1f2937" stroke="none" font-family="Arial">${esc(label)}</text>`);
            ext(x, y); ext(x + label.length * h * 0.6, y - h);
          }
          break;
        }
        case "POINT": {
          const [x, y] = T(num(g[10]), num(g[20]), tf);
          const r = 0.4 * unitFactor * (tf.s || 1);
          parts.push(`<path d="M${x - r} ${y} L${x + r} ${y} M${x} ${y - r} L${x} ${y + r}"/>`); ext(x - r, y - r); ext(x + r, y + r);
          break;
        }
        case "3DFACE": case "SOLID": {
          const pts = [[num(g[10]), num(g[20])], [num(g[11]), num(g[21])], [num(g[12]), num(g[22])], [num(g[13]) || num(g[12]), num(g[23]) || num(g[22])]];
          emitPts(pts, true, tf);
          break;
        }
        case "INSERT": {
          const bname = (g[2] || "").trim();
          const def = blocks[bname];
          if (!def) break;
          const itf = { ox: num(g[10]) * unitFactor, oy: num(g[20]) * unitFactor, s: num(g[41]) || num(g[42]) || 1, rot: num(g[50]) || 0 };
          for (const sub of def) {
            if (sub.type === "LWPOLYLINE") emitPts(sub.xs.map((x, i) => [x, sub.ys[i] || 0]), sub.closed, itf);
            else if (sub.type === "VERTEX" || sub.type === "SEQEND" || sub.type === "POLYLINE") { /* géré via POLYLINE */ }
            else emit(sub, itf);
          }
          break;
        }
      }
    }

    const er = sectionRange("ENTITIES");
    if (!er) throw new Error("section ENTITIES introuvable (DXF invalide ?)");
    const ents = readEntities(er);
    const tf0 = { ox: 0, oy: 0, s: 1, rot: 0 };
    let poly = null;
    for (const e of ents) {
      if (e.type === "POLYLINE") { poly = { pts: [], closed: (num(e.g[70]) & 1) === 1 }; continue; }
      if (e.type === "VERTEX") { if (poly) poly.pts.push([num(e.g[10]), num(e.g[20])]); continue; }
      if (e.type === "SEQEND") { if (poly && poly.pts.length > 1) emitPts(poly.pts, poly.closed, tf0); poly = null; continue; }
      if (e.type === "LWPOLYLINE") { emitPts(e.xs.map((x, i) => [x, e.ys[i] || 0]), e.closed, tf0); continue; }
      emit(e, tf0);
    }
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
    it.props.svg = `<g transform="translate(${-parsed.minX},${-parsed.minY})">${parsed.svg}</g>`;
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
