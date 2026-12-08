/* FabPlan — import de plans DAO (DXF ASCII, toutes versions) en fond de plan vectoriel.
   Lignes, polylignes (arcs / bulges), cercles, arcs, ellipses, splines, textes, blocs (INSERT imbriqués),
   cotations, solides. Calques choisis à l'import. Placement exact sur la carte si le DXF est en
   Lambert 72 / 2008, Lambert 93 ou UTM (FP.proj), sinon plan local à caler (déplacer / tourner / calibrer).
   Le DWG est converti en DXF dans le navigateur (js/dwg.js, LibreDWG) ; sinon, aide à la conversion. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const D = Math.PI / 180;
  const UNITS = { 1: ["pouces", 0.0254], 2: ["pieds", 0.3048], 4: ["mm", 0.001], 5: ["cm", 0.01], 6: ["m", 1], 14: ["dm", 0.1] };
  /* couleurs AutoCAD (index ACI) principales ; 7 = noir sur fond clair */
  const ACI = { 1: "#dc2626", 2: "#ca8a04", 3: "#16a34a", 4: "#0891b2", 5: "#2563eb", 6: "#c026d3", 7: "#111827", 8: "#6b7280", 9: "#9ca3af", 30: "#ea580c", 40: "#d97706", 140: "#0284c7", 250: "#374151", 251: "#4b5563", 252: "#6b7280", 253: "#9ca3af", 254: "#d1d5db" };
  const aci = c => ACI[c] || (c >= 10 && c < 250 ? `hsl(${Math.round(((c - 10) / 240) * 360)},65%,40%)` : "#374151");

  /* ---------- lecture des paires (code, valeur) ---------- */
  function decode(buf) {
    const u8 = new Uint8Array(buf);
    if (/^AutoCAD Binary DXF/.test(String.fromCharCode(...u8.subarray(0, 18)))) throw new Error("DXF binaire non pris en charge : enregistrez le DXF au format ASCII (texte).");
    if (/^AC10\d\d/.test(String.fromCharCode(...u8.subarray(0, 6)))) { const e = new Error("dwg"); e.dwg = true; throw e; }
    try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); } catch (e) { return new TextDecoder("windows-1252").decode(u8); }
  }
  function pairs(text) {
    const L = text.split(/\r?\n/), out = [];
    for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i], 10); if (isNaN(c)) { i--; continue; } out.push([c, L[i + 1]]); }
    return out;
  }
  /* regroupe en entités { type, g: [[code, val]...] } par section */
  function parse(text) {
    const P = pairs(text), res = { header: {}, layers: {}, blocks: {}, entities: [] };
    let i = 0;
    const entity = () => { const e = { type: P[i][1], g: [] }; i++; while (i < P.length && P[i][0] !== 0) { e.g.push(P[i]); i++; } return e; };
    while (i < P.length) {
      if (!(P[i][0] === 0 && P[i][1] === "SECTION")) { i++; continue; }
      const name = P[i + 1] && P[i + 1][1]; i += 2;
      if (name === "HEADER") {
        let v = null;
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === "ENDSEC")) { if (P[i][0] === 9) { v = P[i][1]; res.header[v] = {}; } else if (v) res.header[v][P[i][0]] = P[i][1]; i++; }
      } else if (name === "TABLES") {
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === "ENDSEC")) {
          if (P[i][0] === 0 && P[i][1] === "LAYER") {
            const e = entity(), get = c => (e.g.find(x => x[0] === c) || [])[1];
            const n = get(2); if (n != null) res.layers[n] = { color: Math.abs(+get(62) || 7), off: +get(62) < 0, frozen: (+get(70) & 1) === 1 };
          } else i++;
        }
      } else if (name === "BLOCKS") {
        let cur = null;
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === "ENDSEC")) {
          if (P[i][0] !== 0) { i++; continue; }
          const e = entity();
          if (e.type === "BLOCK") { const get = c => (e.g.find(x => x[0] === c) || [])[1]; cur = { name: get(2), bx: +get(10) || 0, by: +get(20) || 0, ents: [] }; res.blocks[cur.name] = cur; }
          else if (e.type === "ENDBLK") cur = null;
          else if (cur) cur.ents.push(e);
        }
      } else if (name === "ENTITIES") {
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === "ENDSEC")) { if (P[i][0] === 0) res.entities.push(entity()); else i++; }
      } else while (i < P.length && !(P[i][0] === 0 && P[i][1] === "ENDSEC")) i++;
      i++;
    }
    return res;
  }

  /* ---------- géométrie ---------- */
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  const I = [1, 0, 0, 1, 0, 0];
  function arcPts(cx, cy, r, a0, a1, ccw) { // angles en radians
    let sw = a1 - a0; if (ccw) { while (sw <= 0) sw += 2 * Math.PI; } else { while (sw >= 0) sw -= 2 * Math.PI; }
    const n = Math.max(4, Math.ceil(Math.abs(sw) / (6 * D))), out = [];
    for (let k = 0; k <= n; k++) { const a = a0 + (sw * k) / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return out;
  }
  function bulgePts(p, q, b) { // segment avec « bulge » (arc de polyligne)
    if (!b) return [q];
    const th = 4 * Math.atan(b), dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy);
    if (c < 1e-12) return [q];
    const r = c / (2 * Math.sin(th / 2)), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, h = r * Math.cos(th / 2);
    const cx = mx - (h * dy) / c, cy = my + (h * dx) / c;
    return arcPts(cx, cy, Math.abs(r), Math.atan2(p[1] - cy, p[0] - cx), Math.atan2(q[1] - cy, q[0] - cx), b > 0).slice(1);
  }
  function bspline(deg, knots, ctrl, n) {
    if (ctrl.length <= deg || knots.length !== ctrl.length + deg + 1) return ctrl;
    const out = [], lo = knots[deg], hi = knots[knots.length - deg - 1];
    for (let s = 0; s <= n; s++) {
      const t = Math.min(hi - 1e-9, lo + ((hi - lo) * s) / n);
      let k = deg; while (k < ctrl.length - 1 && knots[k + 1] <= t) k++;
      const d = []; for (let j = 0; j <= deg; j++) d.push(ctrl[k - deg + j].slice());
      for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
        const i = k - deg + j, den = knots[i + deg - r + 1] - knots[i], a = den ? (t - knots[i]) / den : 0;
        d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]];
      }
      out.push(d[deg]);
    }
    return out;
  }
  /* courbe lisse passant par les points de passage d'une spline (Catmull-Rom) */
  function catmull(P) {
    if (P.length < 3) return P;
    const out = [P[0]];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
      for (let s = 1; s <= 8; s++) {
        const t = s / 8, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    return out;
  }
  const mtextClean = s => s.replace(/\\P/g, "\n").replace(/\\[ACcFfHhQTtWw][^;]*;/g, "").replace(/\\[LlOoKk]/g, "").replace(/\\S([^;^]*)[\^#]([^;]*);/g, "$1/$2").replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/[{}]/g, "").replace(/\\\\/g, "\\");
  const textClean = s => s.replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±").replace(/%%[uUoO]/g, "").replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));

  /* ---------- aplatissement : toutes les entités -> primitives en coordonnées du dessin ---------- */
  function flatten(dxf) {
    const prims = []; // { layer, color, kind: 'line'|'fill'|'text', pts?, closed?, x,y,h,rot,text,anchor }
    const count = {};
    function walk(ents, M, inhLayer, inhColor, depth) {
      for (let idx = 0; idx < ents.length; idx++) {
        const e = ents[idx], G = {};
        const multi = {}; e.g.forEach(([c, v]) => { if (G[c] === undefined) G[c] = v; (multi[c] = multi[c] || []).push(v); });
        if (+G[67] === 1) continue; // espace papier (cartouche de mise en page)
        let layer = G[8] != null ? G[8] : "0"; if (layer === "0" && inhLayer) layer = inhLayer;
        let col = G[62] != null ? +G[62] : 256; if (col === 0) col = inhColor || 7;
        const color = col === 256 ? (dxf.layers[layer] || {}).color || 7 : Math.abs(col);
        const add = p => { p.layer = layer; p.color = color; prims.push(p); count[layer] = (count[layer] || 0) + 1; };
        const pt = (x, y) => ap(M, +x || 0, +y || 0);
        const t = e.type;
        if (t === "LINE") add({ kind: "line", pts: [pt(G[10], G[20]), pt(G[11], G[21])] });
        else if (t === "LWPOLYLINE") {
          const xs = [], ys = [], bs = []; let last = null;
          e.g.forEach(([c, v]) => { if (c === 10) { xs.push(+v); bs.push(0); last = xs.length - 1; } else if (c === 20) ys.push(+v); else if (c === 42 && last != null) bs[last] = +v; });
          const closed = (+G[70] & 1) === 1, raw = xs.map((x, i) => [x, ys[i]]);
          if (raw.length < 2) continue;
          const out = [raw[0]];
          for (let i = 0; i < raw.length - (closed ? 0 : 1); i++) out.push(...bulgePts(raw[i], raw[(i + 1) % raw.length], bs[i]));
          add({ kind: "line", pts: out.map(p => pt(p[0], p[1])), closed: false });
        } else if (t === "POLYLINE") {
          if (+G[70] & (16 | 64)) { while (idx + 1 < ents.length && ents[idx + 1].type !== "SEQEND") idx++; idx++; continue; } // maillages 3D
          const raw = [], bs = [];
          while (idx + 1 < ents.length && ents[idx + 1].type === "VERTEX") { idx++; const v = {}; ents[idx].g.forEach(([c, val]) => { if (v[c] === undefined) v[c] = val; }); raw.push([+v[10] || 0, +v[20] || 0]); bs.push(+v[42] || 0); }
          if (idx + 1 < ents.length && ents[idx + 1].type === "SEQEND") idx++;
          if (raw.length < 2) continue;
          const closed = (+G[70] & 1) === 1, out = [raw[0]];
          for (let i = 0; i < raw.length - (closed ? 0 : 1); i++) out.push(...bulgePts(raw[i], raw[(i + 1) % raw.length], bs[i]));
          add({ kind: "line", pts: out.map(p => pt(p[0], p[1])) });
        } else if (t === "CIRCLE") add({ kind: "line", pts: arcPts(+G[10], +G[20], +G[40], 0, 2 * Math.PI - 1e-9, true).map(p => pt(p[0], p[1])) });
        else if (t === "ARC") add({ kind: "line", pts: arcPts(+G[10], +G[20], +G[40], (+G[50] || 0) * D, (+G[51] || 0) * D, true).map(p => pt(p[0], p[1])) });
        else if (t === "ELLIPSE") {
          const cx = +G[10], cy = +G[20], mx = +G[11], my = +G[21], ratio = +G[40] || 1, a0 = +G[41] || 0, a1 = G[42] != null ? +G[42] : 2 * Math.PI;
          const A = Math.hypot(mx, my), rot = Math.atan2(my, mx), out = [];
          let sw = a1 - a0; while (sw <= 0) sw += 2 * Math.PI;
          const n = Math.max(8, Math.ceil(sw / (6 * D)));
          for (let k = 0; k <= n; k++) { const a = a0 + (sw * k) / n, x = A * Math.cos(a), y = A * ratio * Math.sin(a); out.push(pt(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot))); }
          add({ kind: "line", pts: out });
        } else if (t === "SPLINE") {
          const ctrl = (multi[10] || []).map((x, i) => [+x, +(multi[20] || [])[i] || 0]), fit = (multi[11] || []).map((x, i) => [+x, +(multi[21] || [])[i] || 0]);
          const knots = (multi[40] || []).map(Number), deg = +G[71] || 3;
          const raw = fit.length > 1 ? catmull(fit) : bspline(deg, knots, ctrl, Math.max(16, ctrl.length * 8));
          if (raw.length > 1) add({ kind: "line", pts: raw.map(p => pt(p[0], p[1])) });
        } else if (t === "SOLID" || t === "TRACE" || t === "3DFACE") {
          const q = [[G[10], G[20]], [G[11], G[21]], [G[13], G[23]], [G[12], G[22]]].filter(p => p[0] != null).map(p => pt(p[0], p[1]));
          if (t === "3DFACE") add({ kind: "line", pts: q.concat([q[0]]) }); else add({ kind: "fill", pts: q });
        } else if (t === "TEXT" || t === "ATTRIB" || t === "MTEXT") {
          const raw = t === "MTEXT" ? mtextClean((multi[3] || []).join("") + (G[1] || "")) : textClean(G[1] || "");
          if (!raw.trim()) continue;
          const h0 = +G[40] || 1, al = t !== "MTEXT" && (+G[72] || +G[73]) && G[11] != null;
          const [x, y] = pt(al ? G[11] : G[10], al ? G[21] : G[20]);
          let ang = (+G[50] || 0) * D; if (t === "MTEXT" && G[11] != null && G[50] == null) ang = Math.atan2(+G[21] || 0, +G[11] || 0);
          const dir = ap([M[0], M[1], M[2], M[3], 0, 0], Math.cos(ang), Math.sin(ang)), sc = Math.hypot(M[2], M[3]);
          const h72 = t === "MTEXT" ? [0, 0, 1, 2][((+G[71] || 1) - 1) % 3 + 1] : +G[72] || 0;
          add({ kind: "text", x, y, h: h0 * sc, rot: Math.atan2(dir[1], dir[0]), text: raw, anchor: h72 === 1 || h72 === 4 ? "middle" : h72 === 2 ? "end" : "start", top: t === "MTEXT" && (+G[71] || 1) <= 3 });
        } else if ((t === "INSERT" || t === "DIMENSION") && depth < 12) {
          const b = dxf.blocks[G[2]]; if (!b) continue;
          if (t === "DIMENSION") { walk(b.ents, M, layer, color, depth + 1); continue; }
          const sx = G[41] != null ? +G[41] : 1, sy = G[42] != null ? +G[42] : 1, r = (+G[50] || 0) * D;
          const cols = Math.max(1, +G[70] || 1), rows = Math.max(1, +G[71] || 1), cs = +G[44] || 0, rs = +G[45] || 0;
          for (let ci = 0; ci < cols; ci++) for (let ri = 0; ri < rows; ri++) {
            const ox = ci * cs, oy = ri * rs;
            const L = [Math.cos(r) * sx, Math.sin(r) * sx, -Math.sin(r) * sy, Math.cos(r) * sy, +G[10] + Math.cos(r) * ox - Math.sin(r) * oy, +G[20] + Math.sin(r) * ox + Math.cos(r) * oy];
            walk(b.ents, mul(M, mul(L, [1, 0, 0, 1, -b.bx, -b.by])), layer, color, depth + 1);
          }
          // attributs (ATTRIB) qui suivent l'INSERT
          while (idx + 1 < ents.length && ents[idx + 1].type === "ATTRIB") { idx++; walk([ents[idx]], M, layer, color, depth + 1); }
          if (idx + 1 < ents.length && ents[idx + 1].type === "SEQEND") idx++;
        }
      }
    }
    walk(dxf.entities, I, null, null, 0);
    return { prims, count };
  }

  /* emprise robuste : ignore les quelques objets égarés très loin (fréquent dans les DWG) */
  function extents(prims) {
    const xs = [], ys = [];
    prims.forEach(p => (p.pts || [[p.x, p.y]]).forEach(q => { if (isFinite(q[0]) && isFinite(q[1])) { xs.push(q[0]); ys.push(q[1]); } }));
    if (!xs.length) return null;
    const sxs = xs.slice().sort((a, b) => a - b), sys = ys.slice().sort((a, b) => a - b), n = xs.length;
    const q = (a, f) => a[Math.min(n - 1, Math.max(0, Math.floor(f * (n - 1))))];
    const full = { x0: sxs[0], x1: sxs[n - 1], y0: sys[0], y1: sys[n - 1] };
    const core = { x0: q(sxs, 0.01), x1: q(sxs, 0.99), y0: q(sys, 0.01), y1: q(sys, 0.99) };
    const cw = Math.max(core.x1 - core.x0, core.y1 - core.y0, 1e-6);
    if (Math.max(full.x1 - full.x0, full.y1 - full.y0) <= cw * 5) return { box: full, outliers: 0 };
    const m = cw * 1.5, loose = { x0: core.x0 - m, x1: core.x1 + m, y0: core.y0 - m, y1: core.y1 + m };
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    xs.forEach((x, i) => { const y = ys[i]; if (x >= loose.x0 && x <= loose.x1 && y >= loose.y0 && y <= loose.y1) { box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y); } });
    return { box, outliers: true };
  }

  const n2 = v => (Math.round(v * 1000) / 1000).toString();
  /* SVG (unités = mètres, y vers le bas, centré sur 0,0) + géométrie d'accroche */
  function toSvg(prims, opt) {
    const k = opt.k, c = opt.center, layers = opt.layers, mono = opt.mono, box = opt.box;
    const tr = (p) => [(p[0] - c[0]) * k, -(p[1] - c[1]) * k];
    // objet gardé seulement s'il reste dans l'emprise (+10 %) : écarte les traits égarés qui partent à l'infini
    const mx = (box.x1 - box.x0) * 0.1 + 1e-9, my = (box.y1 - box.y0) * 0.1 + 1e-9;
    const inBox = p => (p.pts || [[p.x, p.y]]).every(q => q[0] >= box.x0 - mx && q[0] <= box.x1 + mx && q[1] >= box.y0 - my && q[1] <= box.y1 + my);
    const by = {}; let skipped = 0;
    const geom = []; let gv = 0;
    prims.forEach(p => {
      if (!layers[p.layer]) return;
      if (!inBox(p)) { skipped++; return; }
      const col = mono ? "#1f2937" : aci(p.color);
      const g = (by[col] = by[col] || { d: "", fill: "", text: "" });
      if (p.kind === "line") {
        const q = p.pts.map(tr);
        g.d += "M" + q.map(v => n2(v[0]) + " " + n2(v[1])).join("L");
        if (gv < 60000) { geom.push({ pts: q, closed: false }); gv += q.length; }
      } else if (p.kind === "fill") g.fill += "M" + p.pts.map(tr).map(v => n2(v[0]) + " " + n2(v[1])).join("L") + "Z";
      else if (p.kind === "text") {
        const [x, y] = tr([p.x, p.y]), h = p.h * k, deg = -p.rot / D;
        const lines = p.text.split("\n");
        g.text += `<text x="${n2(x)}" y="${n2(y)}" font-size="${n2(h)}" text-anchor="${p.anchor}"${deg ? ` transform="rotate(${n2(deg)} ${n2(x)} ${n2(y)})"` : ""}>` + lines.map((l, i) => `<tspan x="${n2(x)}" dy="${i ? n2(h * 1.4) : p.top ? n2(h) : 0}">${FP.esc(l)}</tspan>`).join("") + "</text>";
      }
    });
    const W = (box.x1 - box.x0) * k, H = (box.y1 - box.y0) * k;
    const bc = [((box.x0 + box.x1) / 2 - c[0]) * k, -((box.y0 + box.y1) / 2 - c[1]) * k];
    const sw = Math.max(0.025, Math.min(0.08, Math.max(W, H) / 3000)); // à l'impression : trait fin de 2,5 à 8 cm (0,05 à 0,16 mm au 1:500)
    let body = "";
    Object.entries(by).forEach(([col, g]) => {
      if (g.fill) body += `<path d="${g.fill}" fill="${col}" fill-opacity="0.85"/>`;
      if (g.d) body += `<path class="cadl" d="${g.d}" fill="none" stroke="${col}" stroke-width="${n2(sw)}" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (g.text) body += `<g fill="${col}" font-family="Arial, Helvetica, sans-serif">${g.text}</g>`;
    });
    const vb = [bc[0] - W / 2, bc[1] - H / 2, W, H];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(n2).join(" ")}" width="${Math.round(Math.min(8000, Math.max(800, W * 20)))}" height="${Math.round(Math.min(8000, Math.max(800, W * 20)) * H / W)}">${body}</svg>`;
    return { svg, W, H, bc, geom: geom.map(g => ({ pts: g.pts.map(p => [p[0] - bc[0], p[1] - bc[1]]), closed: false })), skipped };
  }
  const b64 = s => { const u = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(bin); };

  /* ---------- import interactif ---------- */
  const DXF = (FP.dxf = {
    parse, flatten, extents, toSvg, decode, UNITS,
    async importFile(file) {
      const ui = FP.ui, S = FP.store, G = FP.G, esc = FP.esc;
      let text;
      const buf = await file.arrayBuffer();
      try { text = decode(buf); }
      catch (e) {
        if (!e.dwg) throw e;
        if (!FP.dwg) { this.dwgHelp(file.name); return; }
        ui.msg(`Conversion du DWG (AutoCAD ${FP.dwg.version(buf)})… la première fois, le lecteur (≈ 8 Mo) est téléchargé.`);
        try { text = await FP.dwg.toDxf(buf); }
        catch (err) { this.dwgHelp(file.name, err.message); return; }
      }
      ui.msg("Lecture du plan DAO…");
      const dxf = parse(text), { prims, count } = flatten(dxf);
      if (!prims.length) throw new Error("aucun objet dessiné trouvé dans l'espace objet du DXF");
      const ext = extents(prims);
      const iu = +((dxf.header.$INSUNITS || {})[70] || 0);
      const span = Math.max(ext.box.x1 - ext.box.x0, ext.box.y1 - ext.box.y0);
      // unités : $INSUNITS, sinon devinées d'après la taille (un site de plus de 5 km en « m » est sûrement en mm)
      let unit = UNITS[iu] ? iu : span > 5000 && span < 5e6 && !FP.proj.detect(ext.box) ? 4 : 6;
      const crsOf = u => FP.proj.detect({ x0: ext.box.x0 * UNITS[u][1], x1: ext.box.x1 * UNITS[u][1], y0: ext.box.y0 * UNITS[u][1], y1: ext.box.y1 * UNITS[u][1] });
      const names = Object.keys(count).sort((a, b) => count[b] - count[a]);
      const defOn = n => { const l = dxf.layers[n] || {}; return !l.off && !l.frozen && !/^(defpoints)$/i.test(n); };
      ui.modal(`<h2>📐 Plan DAO : ${esc(file.name)}</h2>
        <div class="form">
          <label>Unités du dessin</label><select id="dx-unit">${Object.entries(UNITS).map(([k, u]) => `<option value="${k}" ${+k === unit ? "selected" : ""}>${u[0]}</option>`).join("")}</select>
          <label>Coordonnées</label><select id="dx-crs"><option value="">Plan local (à caler sur la carte)</option>${Object.entries(FP.proj.CRS).map(([k, c]) => `<option value="${k}">${esc(c.name)}</option>`).join("")}</select>
          <label>Couleurs</label><select id="dx-mono"><option value="1">Gris foncé (plan de fond lisible)</option><option value="0">Couleurs du DAO</option></select>
          <label>Importer comme</label><select id="dx-as"><option value="bg">Fond de plan (bâtiment, site, levé…)</option><option value="lib">Élément réutilisable ★ Mes éléments (scène, structure, modèle Capture…)</option></select>
        </div>
        <p id="dx-info" class="muted"></p>
        <h3>Calques (${names.length})</h3>
        <div class="row"><button id="dx-all">Tout</button><button id="dx-none">Rien</button><span class="muted">Décochez cotations, mobilier, hachures… pour un fond plus clair.</span></div>
        <div style="max-height:260px;overflow:auto;columns:2;font-size:12px">${names.map(n => `<label class="chk" style="display:block"><input type="checkbox" data-dl="${esc(n)}" ${defOn(n) ? "checked" : ""}> ${esc(n)} <span class="muted">(${count[n]})</span></label>`).join("")}</div>
        <div class="row" style="margin-top:12px"><button id="dx-go" class="primary">Importer le plan</button></div>`, "wide");
      const $ = id => document.getElementById(id);
      const info = () => {
        const u = +$("dx-unit").value, k = UNITS[u][1], w = (ext.box.x1 - ext.box.x0) * k, h = (ext.box.y1 - ext.box.y0) * k, crs = $("dx-crs").value;
        $("dx-info").innerHTML = `Emprise : <b>${G.fmt(w, 1)} × ${G.fmt(h, 1)} m</b>${ext.outliers ? " (objets isolés très éloignés ignorés)" : ""}. ` +
          (crs ? `Coordonnées <b>${esc(FP.proj.CRS[crs].name)}</b> : le plan sera posé <b>exactement à sa place sur la carte</b>${S.doc.geo ? "" : " (et la carte sera centrée dessus)"}.` : "Plan sans coordonnées géographiques : il sera posé au centre de l'écran, à l'échelle, à déplacer / tourner sur la carte.");
      };
      $("dx-unit").onchange = () => { $("dx-crs").value = crsOf(+$("dx-unit").value) || ""; info(); };
      $("dx-crs").value = crsOf(unit) || ""; $("dx-crs").onchange = info; info();
      $("dx-all").onclick = () => document.querySelectorAll("[data-dl]").forEach(c => { c.checked = true; });
      $("dx-none").onclick = () => document.querySelectorAll("[data-dl]").forEach(c => { c.checked = false; });
      $("dx-go").onclick = () => {
        const layers = {}; document.querySelectorAll("[data-dl]").forEach(c => { layers[c.dataset.dl] = c.checked; });
        const u = +$("dx-unit").value, k = UNITS[u][1], crs = $("dx-crs").value;
        try {
          if ($("dx-as").value === "lib") this.asElement(file.name, prims, ext, { k, layers, mono: $("dx-mono").value === "1" });
          else this.place(file.name, prims, ext, { k, crs, layers, mono: $("dx-mono").value === "1" });
          ui.closeModal();
        }
        catch (e) { ui.msg("Import DAO impossible : " + e.message); }
      };
    },
    /* crée le fond : image SVG vectorielle (déplaçable / orientable / calibrable) + géométrie d'accroche */
    place(name, prims, ext, o) {
      const S = FP.store, B = FP.bg, ui = FP.ui, G = FP.G;
      const center = [(ext.box.x0 + ext.box.x1) / 2, (ext.box.y0 + ext.box.y1) / 2];
      const r = toSvg(prims, { k: o.k, center, layers: o.layers, mono: o.mono, box: ext.box });
      let x, y, rot = 0, s = 1;
      if (o.crs) {
        const C = FP.proj.CRS[o.crs], m = v => v * o.k;
        const at = (dx, dy) => C.inv(m(center[0]) + dx, m(center[1]) + dy);
        const c0 = at(0, 0);
        if (!S.doc.geo) S.doc.geo = { lat: c0[0], lon: c0[1] };
        const P0 = B.toPlan(...c0), PE = B.toPlan(...at(100, 0));
        // centre de l'emprise -> plan ; axe x du DAO -> direction sur la carte (convergence des méridiens + rotation de la carte)
        const ce = [r.bc[0], r.bc[1]], ex = [(PE[0] - P0[0]) / 100, (PE[1] - P0[1]) / 100];
        s = Math.hypot(ex[0], ex[1]); rot = Math.atan2(ex[1], ex[0]) / D;
        const off = B.rot([ce[0] * s, ce[1] * s], rot);
        x = P0[0] + off[0]; y = P0[1] + off[1];
      } else {
        [x, y] = FP.view.toWorld(FP.view.size().w / 2, FP.view.size().h / 2);
      }
      const bg = { id: S.uid(), kind: "image", name, src: "data:image/svg+xml;base64," + b64(r.svg), x, y, w: r.W * s, h: r.H * s, rot, opacity: 1, pxW: r.W, pxH: r.H, cad: { W: r.W, crs: o.crs || null }, geom: r.geom };
      S.doc.backgrounds.push(bg);
      S.commit();
      FP.view.fit({ x0: x - bg.w / 2, y0: y - bg.h / 2, x1: x + bg.w / 2, y1: y + bg.h / 2 });
      ui.msg(`Plan DAO « ${name} » importé (${G.fmt(bg.w, 1)} × ${G.fmt(bg.h, 1)} m${o.crs ? ", géoréférencé" : ""}${r.skipped ? `, ${r.skipped} objets hors emprise ignorés` : ""}). Les outils s'accrochent à ses traits.`);
      if (!o.crs) FP.tools.startBgEdit(bg.id);
      return bg;
    },
    /* modèle DAO (scène, structure, objet exporté de Capture…) → élément de bibliothèque « ★ Mes éléments »,
       vu de dessus à l'échelle, posé au centre de l'écran et réutilisable dans tous les plans */
    asElement(name, prims, ext, o) {
      const ui = FP.ui, C = FP.catalog, S = FP.store, G = FP.G;
      const center = [(ext.box.x0 + ext.box.x1) / 2, (ext.box.y0 + ext.box.y1) / 2];
      const r = toSvg(prims, { k: o.k, center, layers: o.layers, mono: o.mono, box: ext.box });
      if (!(r.W > 0.01 && r.H > 0.01)) throw new Error("modèle vide ou sans emprise");
      const nm = name.replace(/\.(dwg|dxf)$/i, "");
      const src = { type: "my_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: nm.slice(0, 60), short: "", w: +r.W.toFixed(3), h: +r.H.toFixed(3), forme: "Rectangle", color: "#334155", layer: "structures", img: "data:image/svg+xml;base64," + b64(r.svg) };
      const d = C.register(src);
      const l = ui.myLib(); l.push(d.src); ui.saveMyLib(l);
      ui.renderLibrary();
      FP.tools.placeAt(d.type);
      ui.msg(`« ${nm} » ajouté dans ★ Mes éléments (${G.fmt(src.w, 2)} × ${G.fmt(src.h, 2)} m) et posé sur le plan`);
      return d;
    },
    dwgHelp(name, why) {
      FP.ui.modal(`<h2>📐 ${FP.esc(name)} : fichier DWG</h2>
        ${why ? `<p class="warnbox">Lecture directe impossible : ${FP.esc(why)}.</p>` : ""}
        <p>Convertissez-le en <b>DXF</b> (même contenu, format ouvert), puis importez-le ici.</p>
        <ul>
          <li><b>Le plus simple :</b> demandez à l'architecte / au géomètre « le plan en DXF » (tous les logiciels DAO l'exportent : AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, SketchUp…).</li>
          <li><b>Gratuit :</b> <a href="https://www.opendesign.com/guestfiles/oda_file_converter" target="_blank" rel="noopener">ODA File Converter</a> (Windows, Mac, Linux) : dossier d'entrée → format de sortie « ASCII DXF » (version 2013 par ex.).</li>
          <li>Autres : <a href="https://www.draftsight.com/" target="_blank" rel="noopener">DraftSight</a>, <a href="https://librecad.org/" target="_blank" rel="noopener">LibreCAD</a>, <a href="https://qcad.org/" target="_blank" rel="noopener">QCAD</a> → « Enregistrer sous » DXF.</li>
        </ul>
        <p class="muted">Astuce : si le plan est en <b>Lambert 72</b> (plans de géomètre, GRB, PICC, UrbIS), FabPlan le pose automatiquement au bon endroit sur la carte.</p>`);
    },
  });
  if (typeof module !== "undefined") module.exports = DXF;
})(typeof window !== "undefined" ? window : globalThis);
