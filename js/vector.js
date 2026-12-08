/* FabPlan — fonds VECTORIELS :
   1) tuiles vectorielles OpenFreeMap (schéma OpenMapTiles, monde entier, sans clé) rendues en SVG
      en mètres réels : bâtiments, voiries à leur largeur, eau, parcs, voies ferrées, noms de rues.
      Net à tous les zooms et vectoriel à l'export PDF/SVG.
   2) import OSM détaillé (Overpass) FIGÉ dans le plan : bâtiments, voiries, clôtures, arbres…
      utilisable hors-ligne, et les outils s'accrochent aux coins des bâtiments. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const S = FP.store, esc = FP.esc;
  const R = 6378137, HALF = Math.PI * R;
  const TILEJSON = "https://tiles.openfreemap.org/planet";
  const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.private.coffee/api/interpreter"];

  /* ---------- décodeur Protocol Buffers / Mapbox Vector Tile (MVT v2) ---------- */
  function Pbf(buf) { this.buf = buf; this.pos = 0; this.len = buf.length; }
  Pbf.prototype = {
    varint() {
      let v = 0, s = 1, b;
      do { b = this.buf[this.pos++]; v += (b & 0x7f) * s; s *= 128; } while (b >= 0x80);
      return v;
    },
    svarint() { const n = this.varint(); return n % 2 === 1 ? (n + 1) / -2 : n / 2; },
    bytes() { const n = this.varint(), st = this.pos; this.pos += n; return this.buf.subarray(st, st + n); },
    string() { return new TextDecoder().decode(this.bytes()); },
    skip(t) { if (t === 0) this.varint(); else if (t === 2) this.pos += this.varint(); else if (t === 5) this.pos += 4; else if (t === 1) this.pos += 8; },
    each(fn) { while (this.pos < this.len) { const k = this.varint(); fn(k >> 3, k & 7); } },
  };
  function readValue(b) {
    const p = new Pbf(b); let v = null;
    p.each((f, t) => {
      if (f === 1) v = p.string();
      else if (f === 2) { v = new DataView(p.buf.buffer, p.buf.byteOffset + p.pos, 4).getFloat32(0, true); p.pos += 4; }
      else if (f === 3) { v = new DataView(p.buf.buffer, p.buf.byteOffset + p.pos, 8).getFloat64(0, true); p.pos += 8; }
      else if (f === 4 || f === 5) v = p.varint();
      else if (f === 6) v = p.svarint();
      else if (f === 7) v = !!p.varint();
      else p.skip(t);
    });
    return v;
  }
  function decodeTile(buf) {
    const layers = {};
    const p = new Pbf(buf);
    p.each((f, t) => {
      if (f !== 3) { p.skip(t); return; }
      const lp = new Pbf(p.bytes());
      const L = { name: "", extent: 4096, keys: [], values: [], raw: [] };
      lp.each((g, tt) => {
        if (g === 1) L.name = lp.string();
        else if (g === 2) L.raw.push(lp.bytes());
        else if (g === 3) L.keys.push(lp.string());
        else if (g === 4) L.values.push(readValue(lp.bytes()));
        else if (g === 5) L.extent = lp.varint();
        else lp.skip(tt);
      });
      L.features = L.raw.map(fb => {
        const fp = new Pbf(fb);
        const F = { type: 0, props: {}, geom: [] };
        fp.each((g, tt) => {
          if (g === 2) { const ln = fp.varint(), e = fp.pos + ln; while (fp.pos < e) { const k = fp.varint(), v = fp.varint(); F.props[L.keys[k]] = L.values[v]; } }
          else if (g === 3) F.type = fp.varint();
          else if (g === 4) {
            const ln = fp.varint(), e = fp.pos + ln;
            let x = 0, y = 0, cmd = 0, n = 0, ring = null;
            while (fp.pos < e) {
              if (!n) { const ci = fp.varint(); cmd = ci & 7; n = ci >> 3; }
              n--;
              if (cmd === 1 || cmd === 2) {
                x += fp.svarint(); y += fp.svarint();
                if (cmd === 1) { ring = []; F.geom.push(ring); }
                ring.push([x, y]);
              } else if (cmd === 7) { if (ring) ring.closed = true; }
              else { fp.pos = e; break; }
            }
          } else fp.skip(tt);
        });
        return F;
      });
      delete L.raw;
      layers[L.name] = L;
    });
    return layers;
  }

  /* ---------- style « plan » ---------- */
  const ROAD_W = { motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 8, minor: 7, service: 4.5, track: 3, raceway: 6, busway: 6, pedestrian: 5 };
  const STYLES = {
    plan: { id: "p", name: "Plan couleur", bg: "#f4f1ea", water: "#aad3df", green: "#d8ebc8", landuse: "#ece7dc", building: "#d9d0c9", bstroke: "#b9aea6", road: "#ffffff", casing: "#c8c1b8", path: "#a78b6d", rail: "#777", text: "#4b4b4b" },
    nb: { id: "n", name: "Plan N&B (pompiers / impression)", bg: "#ffffff", water: "#e2e8f0", green: "#f1f5f1", landuse: "#fafafa", building: "#d4d4d4", bstroke: "#9a9a9a", road: "#ffffff", casing: "#b5b5b5", path: "#8a8a8a", rail: "#555", text: "#333" },
  };

  function tileGeo(tx, ty, z, ext) {
    // pixel de tuile -> mètres du plan (sans le décalage ox/oy, appliqué par transform)
    const g = S.doc.geo, [k, ky] = FP.bg.kxy();
    const mx0 = (R * g.lon * Math.PI) / 180, my0 = R * Math.log(Math.tan(Math.PI / 4 + (g.lat * Math.PI) / 360));
    const size = (2 * HALF) / 2 ** z;
    return (px, py) => [(-HALF + (tx + px / ext) * size - mx0) * k, -(HALF - (ty + py / ext) * size - my0) * ky];
  }
  const fmt = v => Math.round(v * 100) / 100;
  function ringD(ring, T, close) {
    let d = "";
    ring.forEach((p, i) => { const [x, y] = T(p[0], p[1]); d += (i ? "L" : "M") + fmt(x) + " " + fmt(y); });
    return d + (close ? "Z" : "");
  }

  function renderTile(layers, tx, ty, z, st) {
    const ext = (layers.building || layers.transportation || layers.water || {}).extent || 4096;
    const T = tileGeo(tx, ty, z, ext);
    const polys = name => ((layers[name] && layers[name].features) || []).filter(f => f.type === 3);
    const lines = name => ((layers[name] && layers[name].features) || []).filter(f => f.type === 2);
    const D = (feats, close) => feats.map(f => f.geom.map(r => ringD(r, T, close)).join("")).join("");
    const [cx0, cy0] = T(0, 0), [cx1, cy1] = T(ext, ext);
    const cid = `vc${z}_${tx}_${ty}_${st.id}`;
    let out = `<clipPath id="${cid}"><rect x="${fmt(cx0)}" y="${fmt(cy0)}" width="${fmt(cx1 - cx0)}" height="${fmt(cy1 - cy0)}"/></clipPath><g clip-path="url(#${cid})"><rect x="${fmt(cx0)}" y="${fmt(cy0)}" width="${fmt(cx1 - cx0)}" height="${fmt(cy1 - cy0)}" fill="${st.bg}"/>`;
    const fill = (d, c, extra) => d ? `<path d="${d}" fill="${c}" fill-rule="evenodd" ${extra || ""}/>` : "";
    out += fill(D(polys("landuse"), true), st.landuse);
    out += fill(D(polys("landcover").filter(f => f.props.class !== "ice" && f.props.class !== "sand"), true), st.green, 'fill-opacity="0.9"');
    out += fill(D(polys("park"), true), st.green);
    out += fill(D(polys("water"), true), st.water);
    const ww = lines("waterway");
    if (ww.length) out += `<path d="${D(ww)}" fill="none" stroke="${st.water}" stroke-width="3" stroke-linecap="round"/>`;
    // routes : contour puis remplissage, largeur réelle approximative en mètres
    const tr = lines("transportation").filter(f => f.props.brunnel !== "tunnel");
    const byW = {};
    tr.forEach(f => {
      const c = f.props.class;
      if (c === "path") { (byW.path = byW.path || []).push(f); return; }
      if (c === "rail" || c === "transit") { (byW.rail = byW.rail || []).push(f); return; }
      const w = ROAD_W[c] || 5;
      (byW[w] = byW[w] || []).push(f);
    });
    const widths = Object.keys(byW).filter(k => !isNaN(k)).map(Number).sort((a, b) => a - b);
    widths.forEach(w => { out += `<path d="${D(byW[w])}" fill="none" stroke="${st.casing}" stroke-width="${w + 0.8}" stroke-linecap="round" stroke-linejoin="round"/>`; });
    widths.forEach(w => { out += `<path d="${D(byW[w])}" fill="none" stroke="${st.road}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; });
    // zones piétonnes (polygones de voirie)
    out += fill(D(polys("transportation"), true), st.road, `stroke="${st.casing}" stroke-width="0.3"`);
    if (byW.path) out += `<path d="${D(byW.path)}" fill="none" stroke="${st.path}" stroke-width="0.6" stroke-dasharray="1.6 1"/>`;
    if (byW.rail) out += `<path d="${D(byW.rail)}" fill="none" stroke="${st.rail}" stroke-width="1" stroke-dasharray="3 2"/>`;
    // bâtiments
    const bd = D(polys("building"), true);
    if (bd) out += `<path d="${bd}" fill="${st.building}" stroke="${st.bstroke}" stroke-width="0.25" fill-rule="evenodd"/>`;
    // noms de rues (le long du plus long tronçon de chaque nom)
    if (z >= 14) {
      const best = {};
      lines("transportation_name").forEach(f => {
        const n = f.props["name:latin"] || f.props.name; if (!n) return;
        f.geom.forEach(r => {
          const pts = r.map(p => T(p[0], p[1]));
          let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
          if (L > n.length * 2.2 && (!best[n] || best[n].L < L)) best[n] = { L, pts };
        });
      });
      Object.entries(best).forEach(([n, b], i) => {
        let pts = b.pts;
        if (pts[pts.length - 1][0] < pts[0][0]) pts = pts.slice().reverse();
        const id = `rn${z}_${tx}_${ty}_${i}_${st.id}`;
        out += `<path id="${id}" d="${pts.map((p, j) => (j ? "L" : "M") + fmt(p[0]) + " " + fmt(p[1])).join("")}" fill="none" stroke="none"/><text font-size="3.2" font-family="Arial,Helvetica,sans-serif" fill="${st.text}" dy="1.1" style="pointer-events:none"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(n)}</textPath></text>`;
      });
      // numéros de maison
      ((layers.housenumber && layers.housenumber.features) || []).forEach(f => {
        const p = f.geom[0] && f.geom[0][0]; if (!p) return;
        const [x, y] = T(p[0], p[1]);
        out += `<text x="${fmt(x)}" y="${fmt(y)}" font-size="1.6" text-anchor="middle" fill="${st.text}" font-family="Arial">${esc(f.props.housenumber)}</text>`;
      });
    }
    return out + "</g>";
  }

  /* ---------- gestion des tuiles vectorielles ---------- */
  const V = (FP.vector = {
    STYLES, cache: new Map(), pending: new Map(), tileUrl: null,
    async template() {
      if (this.tileUrl) return this.tileUrl;
      const r = await fetch(TILEJSON);
      const j = await r.json();
      this.tileUrl = j.tiles[0];
      return this.tileUrl;
    },
    async fetchTile(z, x, y) {
      const tpl = await this.template();
      const r = await fetch(tpl.replace("{z}", z).replace("{x}", x).replace("{y}", y));
      if (!r.ok) throw new Error("tuile " + r.status);
      let buf = new Uint8Array(await r.arrayBuffer());
      if (buf[0] === 0x1f && buf[1] === 0x8b && root.DecompressionStream) {
        buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
      }
      return decodeTile(buf);
    },
    /* tuiles visibles (z <= 14, sur-zoom au-delà : c'est du vecteur) */
    list(bg, b, pxPerM) {
      const g = S.doc.geo; if (!g) return [];
      const [k, ky] = FP.bg.kxy();
      const mx0 = (R * g.lon * Math.PI) / 180, my0 = R * Math.log(Math.tan(Math.PI / 4 + (g.lat * Math.PI) / 360));
      const ox = 0, oy = 0; // b est déjà dans le repère local de la carte (FP.bg.localBox)
      let z = Math.min(14, Math.max(2, Math.round(Math.log2((2 * HALF * k * pxPerM) / 512))));
      for (; z >= 2; z--) {
        const size = (2 * HALF) / 2 ** z;
        const tx0 = Math.floor((mx0 + (b.x0 - ox) / k + HALF) / size), tx1 = Math.floor((mx0 + (b.x1 - ox) / k + HALF) / size);
        const ty0 = Math.floor((HALF - (my0 - (b.y0 - oy) / ky)) / size), ty1 = Math.floor((HALF - (my0 - (b.y1 - oy) / ky)) / size);
        if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 36) continue;
        const out = [];
        for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) out.push({ z, x, y });
        return out;
      }
      return [];
    },
    key(bg, t) { const g = S.doc.geo; return `v/${bg.style}/${g.lat.toFixed(6)},${g.lon.toFixed(6)}/${t.z}/${t.x}/${t.y}`; },
    /* markup d'une tuile si prête, sinon lance le chargement (re-rendu à l'arrivée) */
    tileMarkup(bg, t, onReady) {
      const key = this.key(bg, t);
      if (this.cache.has(key)) return this.cache.get(key);
      const dk = `${t.z}/${t.x}/${t.y}`;
      if (!this.pending.has(dk)) {
        const pr = this.fetchTile(t.z, t.x, t.y).then(layers => { this.pending.set(dk, Promise.resolve(layers)); return layers; })
          .catch(e => { this.pending.delete(dk); FP.ui && FP.ui.msg("Fond vectoriel : " + e.message); return null; });
        this.pending.set(dk, pr);
        if (this.pending.size > 300) this.pending.delete(this.pending.keys().next().value);
      }
      this.pending.get(dk).then(layers => {
        if (!layers) return;
        if (!this.cache.has(key)) {
          this.cache.set(key, renderTile(layers, t.x, t.y, t.z, STYLES[bg.style] || STYLES.plan));
          if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value);
        }
        onReady && onReady(); // chaque demandeur est prévenu (vue + export simultanés)
      });
      return null;
    },
    async exportMarkup(bg, b, pxPerM) {
      const lb = FP.bg.localBox(bg, b), ts = this.list(bg, lb, pxPerM);
      const parts = await Promise.all(ts.map(t => new Promise(res => {
        const m = this.tileMarkup(bg, t, () => res(this.cache.get(this.key(bg, t))));
        if (m != null) res(m);
        setTimeout(() => res(this.cache.get(this.key(bg, t)) || ""), 20000);
      })));
      const st = STYLES[bg.style] || STYLES.plan;
      return `<g opacity="${bg.opacity}" transform="${FP.bg.geoT(bg)}"><rect x="${lb.x0}" y="${lb.y0}" width="${lb.x1 - lb.x0}" height="${lb.y1 - lb.y0}" fill="${st.bg}"/>${parts.join("")}</g>`;
    },

    /* ---------- import OSM détaillé figé (Overpass) ---------- */
    async overpass(q) {
      let last;
      // plusieurs serveurs publics, 2 passes : ils renvoient parfois 504 / 429 de façon passagère
      for (const url of OVERPASS.concat(OVERPASS)) {
        try {
          const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 60000);
          const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ctl.signal });
          clearTimeout(tm);
          if (!r.ok) throw new Error("HTTP " + r.status);
          const txt = await r.text();
          if (txt.trim()[0] !== "{") throw new Error("réponse invalide");
          return JSON.parse(txt);
        } catch (e) { last = e; }
      }
      throw new Error("serveurs Overpass indisponibles (" + (last && last.message) + ")");
    },
    async importOsm(b, style) {
      if (!S.doc.geo) throw new Error("Placez d'abord une carte en ligne (adresse) pour géoréférencer le plan.");
      const lls = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(c => FP.bg.toLatLon(c[0], c[1])); // carte éventuellement tournée
      const ll0 = [Math.min(...lls.map(l => l[0])), Math.min(...lls.map(l => l[1]))], ll1 = [Math.max(...lls.map(l => l[0])), Math.max(...lls.map(l => l[1]))]; // sud-ouest, nord-est
      const area = (b.x1 - b.x0) * (b.y1 - b.y0);
      if (area > 4e6) throw new Error("Zone trop grande (max ~2 × 2 km) : zoomez sur le site.");
      const bb = `${ll0[0]},${ll0[1]},${ll1[0]},${ll1[1]}`;
      const qWays = `[out:json][timeout:50];(way["building"](${bb});way["building:part"](${bb});way["highway"](${bb});way["area:highway"](${bb});way["barrier"](${bb});way["natural"="water"](${bb});way["waterway"](${bb});way["leisure"](${bb});way["landuse"](${bb});way["amenity"="parking"](${bb});way["railway"](${bb}););out geom;`;
      const qNodes = `[out:json][timeout:30];(node["natural"="tree"](${bb});node["highway"="street_lamp"](${bb});node["emergency"="fire_hydrant"](${bb});node["amenity"="bench"](${bb});node["barrier"="bollard"](${bb}););out;`;
      const data = await this.overpass(qWays);
      try { data.elements = (data.elements || []).concat((await this.overpass(qNodes)).elements || []); } catch (e) { /* arbres, bornes… facultatifs */ }
      const st = STYLES[style] || STYLES.nb;
      const P = (lat, lon) => FP.bg.toLocal(lat, lon); // repère local (nord en haut) ; affiché tourné par geoT()
      const groups = { land: "", water: "", hwArea: "", hw: {}, path: "", rail: "", building: "", barrier: "", nodes: "" };
      const geom = [];
      let nb = 0;
      (data.elements || []).forEach(el => {
        const t = el.tags || {};
        if (el.type === "node") {
          const [x, y] = P(el.lat, el.lon);
          if (t.natural === "tree") groups.nodes += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="2.2" fill="#86b77a" fill-opacity="0.55" stroke="#4d7c43" stroke-width="0.12"/><circle cx="${fmt(x)}" cy="${fmt(y)}" r="0.2" fill="#4d7c43"/>`;
          else if (t.emergency === "fire_hydrant") groups.nodes += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="0.6" fill="#dc2626"/><text x="${fmt(x)}" y="${fmt(y + 1.8)}" font-size="1.1" text-anchor="middle" fill="#dc2626" font-family="Arial" font-weight="700">BI</text>`;
          else if (t.highway === "street_lamp") groups.nodes += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="0.35" fill="#facc15" stroke="#555" stroke-width="0.08"/>`;
          else if (t.amenity === "bench") groups.nodes += `<rect x="${fmt(x - 0.8)}" y="${fmt(y - 0.25)}" width="1.6" height="0.5" fill="#a8a29e"/>`;
          else if (t.barrier === "bollard") groups.nodes += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="0.18" fill="#444"/>`;
          nb++; return;
        }
        if (!el.geometry) return;
        const pts = el.geometry.map(g => P(g.lat, g.lon));
        const closed = pts.length > 2 && el.geometry[0].lat === el.geometry[el.geometry.length - 1].lat && el.geometry[0].lon === el.geometry[el.geometry.length - 1].lon;
        const d = pts.map((p, i) => (i ? "L" : "M") + fmt(p[0]) + " " + fmt(p[1])).join("") + (closed ? "Z" : "");
        nb++;
        if (t.building || t["building:part"]) { groups.building += d; geom.push({ pts: closed ? pts.slice(0, -1) : pts, closed }); }
        else if (t["area:highway"] || (closed && t.highway && t.area === "yes")) groups.hwArea += d;
        else if (t.highway) {
          const h = t.highway;
          if (["footway", "path", "cycleway", "steps", "track", "bridleway"].includes(h)) groups.path += d;
          else { const w = +t.width || ({ motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 8, residential: 7, unclassified: 6, living_street: 6, service: 4.5, pedestrian: 6 }[h] || 5); (groups.hw[w] = groups.hw[w] || "") ; groups.hw[w] += d; }
        } else if (t.barrier) { groups.barrier += d; geom.push({ pts, closed: false }); }
        else if (t.natural === "water" || t.waterway) groups.water += d;
        else if (t.railway) groups.rail += d;
        else if (t.leisure || t.landuse || t.amenity === "parking") groups.land += `<path d="${d}" fill="${t.amenity === "parking" ? "#eeeeee" : st.green}" stroke="#c9d6c0" stroke-width="0.15"/>`;
      });
      let m = `<rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="${st.bg}"/>` + groups.land;
      if (groups.water) m += `<path d="${groups.water}" fill="${st.water}" stroke="${st.water}" stroke-width="2"/>`;
      const ws = Object.keys(groups.hw).map(Number).sort((a, b2) => a - b2);
      ws.forEach(w => { m += `<path d="${groups.hw[w]}" fill="none" stroke="${st.casing}" stroke-width="${w + 0.8}" stroke-linecap="round" stroke-linejoin="round"/>`; });
      ws.forEach(w => { m += `<path d="${groups.hw[w]}" fill="none" stroke="${st.road}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; });
      if (groups.hwArea) m += `<path d="${groups.hwArea}" fill="${st.road}" stroke="${st.casing}" stroke-width="0.3"/>`;
      if (groups.path) m += `<path d="${groups.path}" fill="none" stroke="${st.path}" stroke-width="0.5" stroke-dasharray="1.4 0.9"/>`;
      if (groups.rail) m += `<path d="${groups.rail}" fill="none" stroke="${st.rail}" stroke-width="1" stroke-dasharray="3 2"/>`;
      if (groups.building) m += `<path d="${groups.building}" fill="${st.building}" stroke="${st.bstroke}" stroke-width="0.3"/>`;
      if (groups.barrier) m += `<path d="${groups.barrier}" fill="none" stroke="#6b7280" stroke-width="0.25"/>`;
      m += groups.nodes;
      const bg = { id: S.uid(), kind: "svg", name: `OSM détaillé (${nb} objets, ${new Date().toLocaleDateString("fr-BE")})`, markup: m, geom, opacity: 1, attr: "© OpenStreetMap" };
      S.doc.backgrounds.push(bg);
      S.commit();
      return bg;
    },
  });
  V.decodeTile = decodeTile; // exposé pour les tests
})(typeof window !== "undefined" ? window : globalThis);
