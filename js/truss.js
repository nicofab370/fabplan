/* FabPlan — truss (structures alu) : uniquement les éléments du catalogue Global Truss (séries F32 échelle,
   F33 triangle, F34 carré 29 cm, F44P carré 40 cm, longueurs droites de la série), cubes, tours (pieds), portiques, grills sur 4 tours et lignes tracées.
   Chaque élément est décomposé en pièces réelles (géométrie 3D : membrures + diagonales) qui servent
   au dessin vu de dessus, à la vue 3D / ortho et à l'export « Structure » avec code couleur par longueur.
   Poids indicatifs seulement : les charges admissibles relèvent des tables du fabricant / d'un ingénieur. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const C = FP.catalog, G = FP.G, esc = FP.esc;
  const n3 = v => (Math.round(v * 1000) / 1000).toString();

  const SECS = ["Carré", "Triangle", "Échelle"];
  /* catalogue Global Truss : seules ces séries et ces longueurs d'éléments droits sont utilisées
     (références F34200 = série F34, 200 cm ; F44200P = série F44P). Poids au mètre indicatifs. */
  const SERIES = {
    F32: { sec: "Échelle", b: 0.29, kgm: 2.6, lens: [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] },
    F33: { sec: "Triangle", b: 0.29, kgm: 3.4, lens: [0.22, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4] },
    F34: { sec: "Carré", b: 0.29, kgm: 4.3, lens: [0.21, 0.29, 0.5, 0.65, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4] },
    F44P: { sec: "Carré", b: 0.4, kgm: 6.2, lens: [0.5, 1, 1.5, 2, 2.5, 3, 4] },
  };
  const SER_LABEL = k => `${k} — ${SERIES[k].sec.toLowerCase()} ${Math.round(SERIES[k].b * 100)} cm`;
  const SER_OPTS = Object.keys(SERIES).map(SER_LABEL);
  const STD = [...new Set(Object.values(SERIES).flatMap(s => s.lens))].sort((a, b) => a - b);
  const COLORS = { 0.21: "#d4d4d4", 0.22: "#d4d4d4", 0.25: "#a3a3a3", 0.29: "#78716c", 0.5: "#f472b6", 0.65: "#c084fc", 0.75: "#a78bfa", 1: "#ef4444", 1.5: "#f97316", 2: "#3b82f6", 2.5: "#14b8a6", 3: "#22c55e", 3.5: "#84cc16", 4: "#eab308", 4.5: "#d97706", 5: "#92400e" };
  const CUBE_COL = "#111827", BASE_COL = "#78350f", OTHER_COL = "#64748b", TUBE = 0.048;
  const KGM = { "Échelle": [2.2, 2.8, 2.9, 3.6, 4.5], "Triangle": [3.3, 4.2, 4.3, 5.5, 7], "Carré": [4.3, 5.6, 5.8, 7.5, 10] };
  const WB = [0.22, 0.29, 0.3, 0.4, 0.52];
  const PLATES = { "Plaque de pied 60 cm": 0.6, "Embase lourde 80 cm": 0.8, "Aucune": 0 };
  const DEF_LENS = "4 3 2.5 2 1.5 1 0.5";

  /* série du catalogue ; anciens projets (section + largeur libres) : série la plus proche */
  function serieOf(p) {
    const k = String(p.serie || "").split(" ")[0];
    if (SERIES[k]) return k;
    const sec = SECS.includes(p.section) ? p.section : "Carré", v = parseFloat(String(p.largeur).replace(",", ".")), b = v > 3 ? v / 100 : v > 0 ? v : 0.29;
    if (sec === "Triangle") return "F33";
    if (sec === "Échelle") return "F32";
    return b >= 0.35 ? "F44P" : "F34";
  }
  const serOf = p => SERIES[serieOf(p)];
  const secOf = p => serOf(p).sec;
  const widthOf = p => serOf(p).b;
  const refOf = (k, len) => k.replace(/P$/, "") + String(Math.round(len * 100)).padStart(3, "0") + (/P$/.test(k) ? "P" : "");
  const lenOf = v => parseFloat(String(v).replace(",", ".")) || 0;
  const colorOf = len => { const s = STD.find(l => Math.abs(l - len) < 0.005); return s != null ? COLORS[s] : OTHER_COL; };
  const kgm = (sec, b, k) => { if (SERIES[k]) return SERIES[k].kgm; let i = 0; WB.forEach((w, j) => { if (Math.abs(w - b) < Math.abs(WB[i] - b)) i = j; }); return (KGM[sec] || KGM["Carré"])[i]; };
  const cubeKg = b => +(3.5 * Math.pow(b / 0.29, 1.5)).toFixed(1);
  const plateKg = s => (s >= 0.75 ? 60 : s > 0 ? 23 : 0);
  /* longueurs utilisées = celles cochées, uniquement parmi le catalogue de la série */
  const defLens = k => SERIES[k].lens.filter(l => l >= 0.5);
  const avail = p => {
    const k = serieOf(p), cat = SERIES[k].lens;
    const l = String(p.longueurs || DEF_LENS).replace(/,/g, ".").split(/[\s;/]+/).map(Number).filter(v => cat.some(c => Math.abs(c - v) < 0.004));
    return (l.length ? [...new Set(l)] : defLens(k)).sort((a, b) => b - a);
  };
  /* longueur réalisable la plus proche avec les éléments disponibles (hauteur de tour, poutre…) */
  function achievable(L, av) {
    const N = Math.max(0, Math.round(L * 100)), U = av.map(cm), M = N + Math.max(...U), ok = new Uint8Array(M + 1); ok[0] = 1;
    for (let x = 1; x <= M; x++) for (const u of U) if (u <= x && ok[x - u]) { ok[x] = 1; break; }
    for (let d = 0; d <= M; d++) { if (N - d >= 0 && ok[N - d] && N - d > 0) return (N - d) / 100; if (ok[N + d]) return (N + d) / 100; }
    return Math.min(...av);
  }
  const cm = v => Math.round(v * 100);
  const wLabel = b => `${cm(b)} cm`;
  const lLabel = l => `${G.fmt(l)} m`;

  /* ---------- décomposition d'une longueur en éléments disponibles (moins de pièces possible, au cm) ---------- */
  const decCache = new Map();
  /* tolérance 1 mm : les points enregistrés sont arrondis, 2,4996 m = 2,5 m */
  function decompose(L, av) {
    av = av || DEF_LENS.split(" ").map(Number);
    const N = Math.max(0, Math.floor(L * 100 + 0.1)), key = N + "|" + av.join(",");
    if (decCache.has(key)) return decCache.get(key);
    const U = av.map(cm).filter(u => u > 0), best = new Int32Array(N + 1).fill(1e9), from = new Int32Array(N + 1).fill(-1);
    best[0] = 0;
    for (let x = 1; x <= N; x++) for (const u of U) if (u <= x && best[x - u] + 1 < best[x]) { best[x] = best[x - u] + 1; from[x] = u; }
    let x = N; while (x > 0 && best[x] >= 1e9) x--;
    const list = []; let y = x; while (y > 0) { list.push(from[y] / 100); y -= from[y]; }
    list.sort((a, b) => b - a);
    const r = { list, sum: x / 100, short: Math.max(0, +(L - x / 100).toFixed(3)) };
    if (decCache.size > 2000) decCache.clear();
    decCache.set(key, r);
    return r;
  }

  /* ---------- géométrie d'une section (membrures dans le plan v,n) ---------- */
  function offs(sec, b, vert) {
    const h = (b - TUBE) / 2;
    if (sec === "Triangle") { const s = b - TUBE, t = (s * Math.sqrt(3)) / 2; return [[-s / 2, -t / 3], [s / 2, -t / 3], [0, (2 * t) / 3]]; }
    if (sec === "Échelle") return vert ? [[-h, 0], [h, 0]] : [[0, -h], [0, h]];
    return [[-h, -h], [h, -h], [h, h], [-h, h]];
  }
  const FACES = { "Carré": [[0, 1], [1, 2], [2, 3], [3, 0]], "Triangle": [[0, 1], [1, 2], [2, 0]], "Échelle": [[0, 1]] };
  const lift = (sec, b) => -Math.min(...offs(sec, b, false).map(o => o[1])) + TUBE / 2;

  /* pièce droite : o = début de l'axe (x, y plan ; z), dir = direction plan (horizontale) */
  function piece(xy, z, dir, len, sec, b, vert) {
    const u = vert ? [0, 0, 1] : [dir[0], dir[1], 0];
    const v = [dir[0], dir[1], 0], n = vert ? [-dir[1], dir[0], 0] : [0, 0, 1];
    const vv = vert ? v : [-dir[1], dir[0], 0];
    return { k: "piece", len, sec, b, vert: !!vert, serie: build.serie, ref: build.serie ? refOf(build.serie, len) : "", o: [xy[0], xy[1], vert ? z : z + lift(sec, b)], u, v: vv, n, off: offs(sec, b, vert), col: colorOf(len) };
  }
  /* cube / coin : dirs = directions (3D, unitaires) des éléments qui s'y raccordent → type de coin */
  /* contour (vue de dessus) d'une pièce de coin à onglets : branches de demi-largeur h et de longueur L[i] depuis le nœud v
     (L[i] = h → le cœur seul). Les côtés de deux branches voisines se rejoignent en onglet (biseau si l'onglet est trop long côté extérieur). */
  function cornerPoly(v, ds, L, h) {
    const o = ds.map((d, i) => ({ d, L: L[i], a: Math.atan2(d[1], d[0]) })).sort((p, q) => p.a - q.a), n = o.length, out = [];
    const cr = (p, q) => p[0] * q[1] - p[1] * q[0];
    o.forEach((A, i) => {
      const B = o[(i + 1) % n], d = A.d, e = B.d, na = [-d[1], d[0]], nb = [-e[1], e[0]];
      out.push([v[0] + d[0] * A.L - na[0] * h, v[1] + d[1] * A.L - na[1] * h], [v[0] + d[0] * A.L + na[0] * h, v[1] + d[1] * A.L + na[1] * h]);
      if (n < 2) return;
      let gap = B.a - A.a; if (gap <= 1e-9) gap += 2 * Math.PI;
      const P1 = [v[0] + na[0] * h, v[1] + na[1] * h], P2 = [v[0] - nb[0] * h, v[1] - nb[1] * h], den = cr(d, e);
      if (Math.abs(den) < 1e-6) return; // branches opposées : côtés alignés
      const t = cr([P2[0] - P1[0], P2[1] - P1[1]], e) / den, M = [P1[0] + d[0] * t, P1[1] + d[1] * t];
      if (gap > Math.PI && G.dist(M, v) > 2.2 * h) out.push(P1, P2); // extérieur d'un angle aigu : biseau
      else out.push(M);
    });
    return out;
  }
  const cubeP = (xy, z, b, a, dirs) => ({ k: "cube", c: [xy[0], xy[1], z + b / 2], s: b, a, col: CUBE_COL, dirs: dirs || [], serie: build.serie });
  /* longueur hors tout d'une branche de coin depuis le bord du nœud : 50 cm (catalogue F32/F33/F34) */
  const legOut = b => Math.max(0.5, b + 0.1);
  /* nœuds d'une ligne : directions raccordées, coin réel ou non, longueur de chaque branche depuis l'axe du nœud */
  function lineNodes(P, closed, b) {
    const n = P.length;
    return P.map((v, i) => {
      const nbs = [i > 0 ? P[i - 1] : closed ? P[n - 1] : null, i < n - 1 ? P[i + 1] : closed ? P[0] : null].filter(q => q && G.dist(q, v) >= b + 0.01);
      const ds = nbs.map(q => { const L = G.dist(q, v); return [(q[0] - v[0]) / L, (q[1] - v[1]) / L]; });
      const co = ds.length >= 2 ? corner0(ds.map(d => [d[0], d[1], 0])) : { code: "E" };
      const real = ds.length >= 2 && co.code !== "J";
      const legs = ds.map(d => !real ? 0 : ds.some(e => d[0] * e[0] + d[1] * e[1] < -0.99) ? legOut(b) / 2 : legOut(b) - b / 2);
      return { v, ds, real, legs, legTo: q => { if (!real) return 0; const L = G.dist(q, v) || 1, u = [(q[0] - v[0]) / L, (q[1] - v[1]) / L]; const k = ds.findIndex(d => d[0] * u[0] + d[1] * u[1] > 0.999); return k < 0 ? 0 : legs[k]; } };
    });
  }
  /* recale les sommets d'une ligne : chaque segment = branches de coin + éléments du catalogue (longueur réalisable la plus proche) */
  function fitLine(P, closed, props) {
    const pr = props || {}, b = widthOf(pr), av = avail(pr);
    if (P.length < 2) return P;
    const nodes = lineNodes(P, !!closed, b), out = [P[0].slice()];
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], c = P[i], L = G.dist(a, c);
      if (L < 1e-6) { out.push(out[i - 1].slice()); continue; }
      const ea = nodes[i - 1].legTo(c), eb = nodes[i].legTo(a), mid = Math.max(Math.min(...av), achievable(Math.max(0, L - ea - eb), av)), L2 = ea + mid + eb;
      out.push([out[i - 1][0] + ((c[0] - a[0]) / L) * L2, out[i - 1][1] + ((c[1] - a[1]) / L) * L2]);
    }
    return out;
  }
  const baseP = (xy, z, s, a) => ({ k: "base", c: [xy[0], xy[1], z], s, a, col: BASE_COL });

  /* segments 3D d'une pièce : c = membrures / cadres, d = diagonales */
  function lines(p) {
    const c = [], d = [];
    if (p.k === "piece" || p.k === "leg") {
      const at = (i, s) => { const [a, n] = p.off[i]; return [0, 1, 2].map(k => p.o[k] + p.u[k] * s + p.v[k] * a + p.n[k] * n); };
      p.off.forEach((_, i) => c.push([at(i, 0), at(i, p.len)]));
      const m = p.off.length;
      if (m > 2) for (let i = 0; i < m; i++) { c.push([at(i, 0), at((i + 1) % m, 0)]); c.push([at(i, p.len), at((i + 1) % m, p.len)]); }
      else { c.push([at(0, 0), at(1, 0)]); c.push([at(0, p.len), at(1, p.len)]); }
      const np = Math.max(1, Math.round(p.len / Math.max(0.2, p.b))), st = p.len / np;
      FACES[p.sec].forEach(([i, j]) => { for (let k = 0; k < np; k++) d.push(k % 2 ? [at(j, k * st), at(i, (k + 1) * st)] : [at(i, k * st), at(j, (k + 1) * st)]); });
    } else {
      const h = p.s / 2, ca = Math.cos(p.a || 0), sa = Math.sin(p.a || 0);
      const P = (x, y, z) => [p.c[0] + ca * x - sa * y, p.c[1] + sa * x + ca * y, p.c[2] + z];
      const sq = z => [P(-h, -h, z), P(h, -h, z), P(h, h, z), P(-h, h, z)];
      if (p.k === "cube" && p.poly) { // cœur d'un coin à onglets (épouse l'angle des branches)
        const m = p.poly.length, lo = p.poly.map(q => [q[0], q[1], p.c[2] - h]), hi = p.poly.map(q => [q[0], q[1], p.c[2] + h]);
        for (let i = 0; i < m; i++) { c.push([lo[i], lo[(i + 1) % m]]); c.push([hi[i], hi[(i + 1) % m]]); c.push([lo[i], hi[i]]); }
      } else if (p.k === "cube") {
        const lo = sq(-h), hi = sq(h);
        for (let i = 0; i < 4; i++) { c.push([lo[i], lo[(i + 1) % 4]]); c.push([hi[i], hi[(i + 1) % 4]]); c.push([lo[i], hi[i]]); }
      } else { const q = sq(0); for (let i = 0; i < 4; i++) c.push([q[i], q[(i + 1) % 4]]); }
    }
    return { c, d };
  }

  /* repère de l'élément : local (dessin dans le groupe translate/rotate) ou monde */
  function frameOf(it, local) {
    if (it.pts || local) return { p: (x, y) => [x, y], r: (x, y) => [x, y], a: 0 };
    const a = ((it.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return { p: (x, y) => [it.x + c * x - s * y, it.y + s * x + c * y], r: (x, y) => [c * x - s * y, s * x + c * y], a };
  }
  function tower(F, cx, cy, z0, H, cube, plate, sec, b, av, out, extra) {
    if (plate) out.push(baseP(F.p(cx, cy), z0, plate, F.a));
    let z = z0 + (plate ? 0.012 : 0);
    const dec = decompose(H, av); // H = hauteur du fût (éléments verticaux)
    dec.list.forEach(len => { out.push(piece(F.p(cx, cy), z, F.r(1, 0), len, sec, b, true)); z += len; });
    if (cube) out.push(cubeP(F.p(cx, cy), z, b, F.a, (dec.list.length ? [[0, 0, -1]] : []).concat((extra || []).map(([x, y]) => { const r = F.r(x, y); return [r[0], r[1], 0]; }))));
    return { top: z, dec };
  }
  function beam(F, x0, y0, dx, dy, z, dec, sec, b, out) {
    let s = 0;
    dec.list.forEach(len => { out.push(piece(F.p(x0 + dx * s, y0 + dy * s), z, F.r(dx, dy), len, sec, b, false)); s += len; });
  }

  /* ---------- décomposition d'un élément du plan en pièces ---------- */
  function build(it, local) {
    const d = C.by[it.type] || {}, p = it.props || {}, sec = secOf(p), b = widthOf(p), z0 = +p.z || 0, av = avail(p);
    build.serie = serieOf(p);
    const F = frameOf(it, local), out = [], info = { short: 0, sec, b, serie: build.serie };
    const plate = PLATES[p.embase] != null ? PLATES[p.embase] : 0.6;
    switch (d.truss) {
      case "piece": {
        const L = nearestLen(lenOf(p.longueur) || 2, SERIES[build.serie].lens), vert = p.pose === "Verticale";
        out.push(vert ? piece(F.p(0, 0), z0, F.r(1, 0), L, sec, b, true) : piece(F.p(-L / 2, 0), z0, F.r(1, 0), L, sec, b, false));
        info.top = z0 + (vert ? L : b); break;
      }
      case "cube": out.push(cubeP(F.p(0, 0), z0, b, F.a)); info.top = z0 + b; break;
      case "tower": {
        const t = tower(F, 0, 0, z0, +p.hauteur || 0, !!p.cube, plate, sec, b, av, out);
        info.H = t.top + (p.cube ? b : 0) - z0; info.top = z0 + info.H; info.vert = t.dec.list; info.short = t.dec.short; break;
      }
      case "goal": {
        const H = +p.hauteur || 4, bd = decompose(Math.max(0, +p.portee || 8), av), S = bd.sum + b;
        let zt = 0;
        [-1, 1].forEach(sx => { zt = tower(F, (sx * S) / 2, 0, z0, H, true, plate, sec, b, av, out, [[-sx, 0]]).top; });
        beam(F, -S / 2 + b / 2, 0, 1, 0, zt, bd, sec, b, out);
        Object.assign(info, { S: bd.sum, H: zt + b - z0, clear: zt - z0, top: zt + b, beamList: bd.list, short: bd.short }); break;
      }
      case "grid": {
        const H = +p.hauteur || 5, bx = decompose(Math.max(0, +p.portee || 10), av), by = decompose(Math.max(0, +p.profondeur || 8), av);
        const X = bx.sum + b, Y = by.sum + b;
        let zt = 0;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { zt = tower(F, (sx * X) / 2, (sy * Y) / 2, z0, H, true, plate, sec, b, av, out, [[-sx, 0], [0, -sy]]).top; });
        [-1, 1].forEach(sy => beam(F, -X / 2 + b / 2, (sy * Y) / 2, 1, 0, zt, bx, sec, b, out));
        [-1, 1].forEach(sx => beam(F, (sx * X) / 2, -Y / 2 + b / 2, 0, 1, zt, by, sec, b, out));
        Object.assign(info, { X: bx.sum, Y: by.sum, H: zt + b - z0, clear: zt - z0, top: zt + b, short: bx.short + by.short }); break;
      }
      case "line": {
        /* Coins Global Truss = pièces à BRANCHES (50 cm hors tout par direction, ~25 cm de part et d'autre
           quand deux branches sont opposées, ex. T35 / C41) : cube du nœud + branches ; les éléments droits partent
           du bout des branches. Extrémités et jonctions droites : pas de pièce (nœud virtuel), les éléments s'aboutent. */
        const P = it.pts || [], segs = G.segs(P, it.closed), gaps = [];
        const nodes = lineNodes(P, it.closed, b);
        nodes.forEach(N => {
          const v = N.v, a = N.ds.length ? Math.atan2(N.ds[0][1], N.ds[0][0]) : 0;
          out.push(Object.assign(cubeP(v, z0, b, a, N.ds.map(d => [d[0], d[1], 0])), N.real ? { poly: cornerPoly(v, N.ds, N.ds.map(() => b / 2), b / 2), legs: N.legs, ds: N.ds } : { virt: true }));
          if (N.real) N.ds.forEach((d, k) => { const lp = piece([v[0] + d[0] * b / 2, v[1] + d[1] * b / 2], z0, d, Math.max(0.01, N.legs[k] - b / 2), sec, b, false); out.push(Object.assign(lp, { k: "leg", col: CUBE_COL, ref: "" })); });
        });
        segs.forEach(([a, c], i) => {
          const L = G.dist(a, c); if (L < b + 0.01) return;
          const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L;
          const ea = nodes[i].legTo(c), eb = nodes[(i + 1) % P.length].legTo(a), dec = decompose(L - ea - eb, av);
          let s = ea;
          dec.list.forEach(len => { out.push(piece([a[0] + ux * s, a[1] + uy * s], z0, [ux, uy], len, sec, b, false)); s += len; });
          if (dec.short > 0.004) { gaps.push([[a[0] + ux * s, a[1] + uy * s], [c[0] - ux * eb, c[1] - uy * eb], dec.short]); info.short += dec.short; }
        });
        info.gaps = gaps; info.top = z0 + b; break;
      }
    }
    info.short = +info.short.toFixed(3);
    build.serie = null;
    return { parts: out, info };
  }
  /* ---------- coins : type de pièce selon les directions raccordées ----------
     angles 2 directions disponibles au catalogue (coins 2 voies) ; au-delà de 2 directions, uniquement à 90° (boîte / cube universel) */
  const ANG2 = [45, 60, 90, 120, 135, 180];
  const angDeg = (u, v) => (Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * 180) / Math.PI;
  const uniq = dirs => dirs.reduce((a, d) => (a.some(e => angDeg(e, d) < 5) ? a : a.concat([d])), []);
  /* références officielles Global Truss des jonctions (série F34 : F34C21… ; F44P : F44C21P…) */
  const OFF2 = { 45: "C19", 60: "C20", 90: "C21", 120: "C22", 135: "C23" };
  const cornerRef = (serie, off) => serie && off ? serie.replace(/P$/, "") + off + (/P$/.test(serie) ? "P" : "") : "";
  const OFF_LABEL = { C19: "coin 2 dir. 45°", C20: "coin 2 dir. 60°", C21: "coin 2 dir. 90°", C22: "coin 2 dir. 120°", C23: "coin 2 dir. 135°", C30: "coin 3 dir. 90°", T35: "T 3 dir.", T40: "T 4 dir.", C41: "croix 4 dir.", C55: "croix 5 dir.", MultiBox: "boîte 6 dir." };
  function corner(dirsIn) {
    const r = corner0(dirsIn);
    if (r.ok && r.n >= 2 && r.code !== "J") {
      const opp = r.opp || 0;
      r.off = r.n === 2 ? OFF2[r.ang] : r.n === 3 ? (opp ? "T35" : "C30") : r.n === 4 ? (opp >= 2 ? "C41" : "T40") : r.n === 5 ? "C55" : "MultiBox";
      if (r.off) { const t = OFF_LABEL[r.off]; r.label = t[0].toUpperCase() + t.slice(1) + (r.n === 2 && /vertical/.test(r.label) ? " (vertical)" : "") + ` — ${r.off}`; }
    }
    return r;
  }
  function corner0(dirsIn) {
    const dirs = uniq(dirsIn), n = dirs.length, vert = dirs.filter(d => Math.abs(d[2]) > 0.9).length, hor = dirs.filter(d => Math.abs(d[2]) <= 0.9);
    const angs = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) angs.push(angDeg(dirs[i], dirs[j]));
    const near = (a, list) => list.some(x => Math.abs(a - x) <= 2);
    if (n <= 1) return { n, label: n ? "Cube d'extrémité" : "Cube seul", ok: true, code: n ? "E" : "B" };
    if (n === 2) {
      const a = Math.round(angs[0]);
      if (a >= 178) return { n, label: "Cube de jonction (droit)", ok: true, code: "J", ang: 180 };
      const k = ANG2.find(x => Math.abs(a - x) <= 2);
      return { n, label: k ? `Coin 2 directions ${k}°${vert ? " (vertical)" : ""}` : `Coin 2 directions ${a}° (hors catalogue)`, ok: !!k, code: k ? "C2-" + k : "X", ang: k || a };
    }
    const ortho = angs.every(a => near(a, [90, 180]));
    if (!ortho) return { n, label: `Jonction ${n} directions, angle hors catalogue (${angs.map(a => Math.round(a) + "°").filter(a => a !== "90°" && a !== "180°").join(", ")})`, ok: false, code: "X" };
    const flat = !vert, opp = angs.filter(a => a > 178).length;
    let label;
    if (n === 3) label = flat ? "T 3 directions" : opp ? "T 3 directions (3D)" : "Coin 3 directions (3D)";
    else if (n === 4) label = flat ? "Croix 4 directions" : opp >= 2 ? "Croix 4 directions (3D)" : "Coin 4 directions (3D)";
    else label = `Jonction ${n} directions (3D)`;
    return { n, label, ok: true, code: "C" + n + (flat ? "" : "D") + "-" + opp, opp };
  }
  /* fusion des cubes de plusieurs éléments au même endroit (ligne qui arrive sur une tour, lignes qui se croisent) */
  function joints(items) {
    const J = [];
    items.filter(isTruss).forEach(it => build(it, false).parts.filter(p => p.k === "cube").forEach(c => {
      const j = J.find(o => o.serie === c.serie && Math.abs(o.s - c.s) < 0.01 && Math.hypot(o.c[0] - c.c[0], o.c[1] - c.c[1], o.c[2] - c.c[2]) < c.s * 0.6);
      if (j) { j.dirs = j.dirs.concat(c.dirs); j.ids.push(it.id); j.virt = j.virt && !!c.virt; }
      else J.push({ c: c.c, s: c.s, serie: c.serie, dirs: c.dirs.slice(), ids: [it.id], virt: !!c.virt });
    }));
    J.forEach(j => Object.assign(j, corner(j.dirs)));
    // nœuds virtuels (bout de ligne, jonction droite) : aucune pièce, sauf s'ils forment un coin avec un autre élément
    return J.filter(j => !(j.virt && ["E", "B", "J"].includes(j.code)));
  }
  function nearestLen(L, list) { return list.reduce((a, l) => (Math.abs(l - L) < Math.abs(a - L) ? l : a), list[0]); }
  const isTruss = it => !!(it && C.by[it.type] && C.by[it.type].truss);

  /* ---------- quantités ---------- */
  function quantities(it) {
    const { parts, info } = build(it, true);
    const q = { length: 0, weight: 0, cubes: 0, bases: 0, pieces: 0, bom: {}, short: info.short, info };
    parts.forEach(pt => {
      let key, kg, row;
      if (pt.k === "piece") { key = `P|${pt.sec}|${cm(pt.b)}|${cm(pt.len)}|${pt.serie || ""}`; kg = pt.len * kgm(pt.sec, pt.b, pt.serie); q.length += pt.len; q.pieces++; row = { k: "piece", sec: pt.sec, b: pt.b, len: pt.len, col: pt.col, serie: pt.serie, ref: pt.ref }; }
      else if (pt.k === "leg" || pt.virt) return; // branches : comprises dans la pièce de coin ; nœud virtuel : rien
      else if (pt.k === "cube") {
        const co = corner(pt.dirs || []);
        key = `C|${cm(pt.s)}|${info.serie}|${co.label}`; kg = cubeKg(pt.s); q.cubes++; if (!co.ok) q.badCorners = (q.badCorners || 0) + 1;
        row = { k: "cube", b: pt.s, col: co.ok ? CUBE_COL : "#f97316", serie: info.serie, ref: cornerRef(info.serie, co.off) || `${info.serie} ${co.label}`, label: co.label, ok: co.ok };
      }
      else { key = `B|${cm(pt.s)}`; kg = plateKg(pt.s); q.bases++; row = { k: "base", s: pt.s, col: BASE_COL }; }
      q.weight += kg;
      const r = q.bom[key] || (q.bom[key] = Object.assign(row, { n: 0, kg: 0 }));
      r.n++; r.kg += kg;
    });
    q.length = +q.length.toFixed(3); q.weight = +q.weight.toFixed(1);
    return q;
  }
  /* références officielles des coins à écrire sur le plan (vue de dessus) : jonctions fusionnées entre tous les éléments,
     regroupées quand elles se superposent en plan (cubes empilés d'une tour…) */
  function jointLabels(items) {
    const L = [];
    joints(items).forEach(j => {
      const ref = j.ok ? cornerRef(j.serie, j.off) : "⚠ hors catalogue";
      if (!ref) return;
      const o = L.find(l => Math.hypot(l.x - j.c[0], l.y - j.c[1]) < Math.max(0.15, j.s * 0.6));
      if (o) { o.refs[ref] = (o.refs[ref] || 0) + 1; o.ok = o.ok && j.ok; } else L.push({ x: j.c[0], y: j.c[1], s: j.s, refs: { [ref]: 1 }, ok: j.ok });
    });
    return L.map(l => Object.assign(l, { txt: Object.entries(l.refs).map(([r, n]) => (n > 1 ? n + "× " : "") + r).join(" + ") }));
  }
  function jointSvg(items, minFs) {
    return jointLabels(items).map(l => { const fs = Math.max(0.35, l.s * 1.2, minFs || 0); return `<text class="lbl coinref" x="${n3(l.x + l.s * 0.7 + fs * 0.15)}" y="${n3(l.y - l.s * 0.7 - fs * 0.15)}" font-size="${n3(fs)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${l.ok ? "#0f172a" : "#ea580c"}" stroke="#fff" stroke-width="${n3(fs * 0.2)}" paint-order="stroke" pointer-events="none">${esc(l.txt)}</text>`; }).join("");
  }
  /* nomenclature cumulée de plusieurs éléments, triée : pièces (section, largeur, longueur décroissante), cubes, embases */
  function bom(items) {
    const rows = {}; let weight = 0, length = 0, towers = 0;
    items.filter(isTruss).forEach(it => {
      const q = quantities(it); weight += q.weight; length += q.length;
      const t = C.by[it.type].truss; towers += t === "tower" ? 1 : t === "goal" ? 2 : t === "grid" ? 4 : 0;
      // les coins sont recomptés plus bas, fusionnés entre éléments
      Object.entries(q.bom).forEach(([k, r]) => { if (r.k === "cube") { weight -= r.kg; return; } const o = rows[k] || (rows[k] = Object.assign({}, r, { n: 0, kg: 0 })); o.n += r.n; o.kg += r.kg; });
    });
    const J = joints(items);
    J.forEach(j => {
      const k = `C|${cm(j.s)}|${j.serie}|${j.label}`, kg = cubeKg(j.s);
      const o = rows[k] || (rows[k] = { k: "cube", b: j.s, col: j.ok ? CUBE_COL : "#f97316", serie: j.serie, ref: cornerRef(j.serie, j.off) || `${j.serie} ${j.label}`, label: j.label, ok: j.ok, n: 0, kg: 0 });
      o.n++; o.kg += kg; weight += kg;
    });
    const ord = { piece: 0, cube: 1, base: 2 };
    const list = Object.values(rows).sort((a, b) => ord[a.k] - ord[b.k] || String(a.serie || "").localeCompare(String(b.serie || "")) || SECS.indexOf(a.sec) - SECS.indexOf(b.sec) || (a.b || a.s) - (b.b || b.s) || (b.len || 0) - (a.len || 0));
    return { rows: list, weight: +weight.toFixed(1), length: +length.toFixed(2), towers, joints: J, bad: J.filter(j => !j.ok) };
  }

  const cornerText = q => Object.values(q.bom).filter(r => r.k === "cube").map(r => `${r.n}× ${r.label}`).join(", ");
  function summary(it) {
    const d = C.by[it.type], p = it.props || {}, q = quantities(it), i = q.info, s = `${i.serie} ${i.sec.toLowerCase()} ${wLabel(i.b)}`;
    const warn = (q.short > 0.004 ? ` — ⚠ manque ${G.fmt(q.short)} m (longueurs dispo)` : "") + (q.badCorners ? ` — ⚠ ${q.badCorners} coin(s) hors catalogue` : "");
    const pl = list => list.map(l => G.fmt(l)).join("+");
    switch (d.truss) {
      case "piece": return `${refOf(i.serie, nearestLen(lenOf(p.longueur) || 2, SERIES[i.serie].lens))} · ${s} · ${lLabel(nearestLen(lenOf(p.longueur) || 2, SERIES[i.serie].lens))} ${p.pose === "Verticale" ? "vertical" : "horizontal"} · bas à ${G.fmt(+p.z || 0)} m · ≈ ${G.fmt(q.weight, 1)} kg`;
      case "cube": return `Cube ${wLabel(i.b)} · bas à ${G.fmt(+p.z || 0)} m`;
      case "tower": return `${s} · fût ${pl(i.vert)} m${p.cube ? " + cube" : ""} · H hors tout ${G.fmt(i.H)} m · ≈ ${Math.round(q.weight)} kg${warn}`;
      case "goal": return `${s} · poutre ${G.fmt(i.S)} m (${pl(i.beamList)}) · sous poutre ${G.fmt(i.clear)} m · H ${G.fmt(i.H)} m · ≈ ${Math.round(q.weight)} kg${warn}`;
      case "grid": return `${s} · poutres ${G.fmt(i.X)} × ${G.fmt(i.Y)} m · sous poutre ${G.fmt(i.clear)} m · H ${G.fmt(i.H)} m · ${q.pieces} éléments · ≈ ${Math.round(q.weight)} kg${warn}`;
      case "line": return `${s} · ${G.fmt(q.length, 2)} m de truss + ${q.cubes} coin(s) (${cornerText(q)}) · à ${G.fmt(+p.z || 0)} m · ≈ ${Math.round(q.weight)} kg${warn}`;
    }
    return s;
  }

  /* ---------- dessin (projection 2D quelconque) ---------- */
  function hull(P) {
    const pts = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (pts.length < 3) return pts;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  /* parts -> SVG ; proj(p3) -> [x, y] ; depth(part) : ordre de dessin (croissant) ; o.sw = épaisseur des membrures */
  function svg(parts, proj, depth, o) {
    o = o || {};
    const sw = o.sw || 0.04, fo = o.fill != null ? o.fill : 0.4;
    return parts.map(pt => [depth(pt), pt]).sort((a, b) => a[0] - b[0]).map(([, pt]) => {
      const L = lines(pt), pp = [];
      const dd = segs => segs.map(([a, b]) => { const A = proj(a), B = proj(b); pp.push(A, B); return `M${n3(A[0])} ${n3(A[1])}L${n3(B[0])} ${n3(B[1])}`; }).join("");
      const cs = dd(L.c), ds = dd(L.d), hl = hull(pp);
      const col = o.mono || pt.col;
      let s = "";
      if (hl.length > 2) s += `<path d="M${hl.map(p => n3(p[0]) + " " + n3(p[1])).join("L")}Z" fill="${pt.k === "base" ? "none" : col}" fill-opacity="${pt.k === "cube" ? 0.85 : fo}" ${pt.k === "base" ? `stroke="${col}" stroke-width="${n3(sw)}" stroke-dasharray="${n3(sw * 3)} ${n3(sw * 2)}"` : ""}/>`;
      if (pt.k !== "base") s += `<path d="${cs}" fill="none" stroke="${pt.k === "cube" ? "#000" : col}" stroke-width="${n3(sw)}" stroke-linecap="round"/>`;
      if (ds) s += `<path d="${ds}" fill="none" stroke="${col}" stroke-width="${n3(sw * 0.55)}"/>`;
      return s;
    }).join("");
  }
  const topProj = p => [p[0], p[1]];
  const topDepth = pt => (pt.k === "piece" || pt.k === "leg" ? pt.o[2] + (pt.vert ? pt.len : 0) : pt.c[2] + (pt.k === "cube" ? pt.s / 2 : 0));
  const txt = (x, y, t, fs, col, anchor) => `<text class="lbl" x="${n3(x)}" y="${n3(y)}" text-anchor="${anchor || "middle"}" font-size="${n3(fs)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${col}" stroke="#fff" stroke-width="${n3(fs * 0.2)}" paint-order="stroke">${esc(t)}</text>`;

  /* objet (repère local) */
  function shape(it, d) {
    let item = it, k = 1;
    if (!it.id) { // icône de bibliothèque : dessin réel mis à l'échelle de la vignette
      item = Object.assign({}, it, { x: 0, y: 0, rot: 0 });
      const sz = footprint(item); k = Math.min(it.w / Math.max(sz.w, 0.05), it.h / Math.max(sz.h, 0.05)) * 0.95;
    }
    const { parts, info } = build(item, true), p = it.props || {};
    let s = svg(parts, topProj, topDepth, { sw: it.id ? 0.04 : 0.04 / Math.max(k, 0.01) });
    if (it.id && FP.view && FP.view.opts.labels !== false) {
      const fs = Math.max(0.22, Math.min(0.5, (it.w || 1) * 0.12));
      const lab = d.truss === "tower" ? `↑${G.fmt(info.H)} m` : d.truss === "goal" ? `${G.fmt(info.S)} m · sous poutre ${G.fmt(info.clear)}` : d.truss === "grid" ? `${G.fmt(info.X)}×${G.fmt(info.Y)} · H ${G.fmt(info.H)}` : d.truss === "piece" ? `${G.fmt(lenOf(p.longueur))} m${+p.z ? " @" + G.fmt(+p.z) : ""}` : +p.z ? "@" + G.fmt(+p.z) : "";
      if (lab) s += txt(0, -(it.h || 0.3) / 2 - fs * 0.35, lab, fs, "#0f172a");
      if (info.short > 0.004) s += txt(0, (it.h || 0.3) / 2 + fs * 1.1, `⚠ −${G.fmt(info.short)} m`, fs, "#dc2626");
    }
    return k !== 1 ? `<g transform="scale(${n3(k)})">${s}</g>` : s;
  }
  /* tracé (repère monde) */
  function pathDraw(it) {
    const { parts: all, info } = build(it, false), p = it.props || {}, parts = all.filter(pt => !pt.virt);
    let s = svg(parts, topProj, topDepth, {});
    // contour d'ensemble de chaque coin (cœur + branches) : une seule pièce
    parts.filter(pt => pt.k === "cube" && pt.poly && pt.legs).forEach(pt => { const P = cornerPoly([pt.c[0], pt.c[1]], pt.ds, pt.legs, pt.s / 2); s += `<path d="M${P.map(q => n3(q[0]) + " " + n3(q[1])).join("L")}Z" fill="none" stroke="#000" stroke-width="0.06" stroke-linejoin="miter"/>`; });
    parts.filter(pt => pt.k === "cube" && !corner(pt.dirs).ok).forEach(pt => { s += `<circle cx="${n3(pt.c[0])}" cy="${n3(pt.c[1])}" r="${n3(pt.s * 1.4)}" fill="none" stroke="#f97316" stroke-width="0.1" stroke-dasharray="0.12 0.08"/>`; });
    (info.gaps || []).forEach(([a, b]) => { s += `<path d="M${n3(a[0])} ${n3(a[1])}L${n3(b[0])} ${n3(b[1])}" stroke="#dc2626" stroke-width="0.12" stroke-dasharray="0.1 0.08"/>`; });
    let best = null, bl = -1;
    G.segs(it.pts, it.closed).forEach(([a, b]) => { const l = G.dist(a, b); if (l > bl) { bl = l; best = [a, b]; } });
    if (best && bl > 1 && it.id) {
      const [a, b] = best; let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; if (ang > 90 || ang < -90) ang += 180;
      const q = quantities(it), fs = Math.max(0.3, Math.min(0.7, bl * 0.05));
      s += `<g transform="translate(${n3((a[0] + b[0]) / 2)},${n3((a[1] + b[1]) / 2)}) rotate(${n3(ang)})">${txt(0, -info.b / 2 - fs * 0.5, `${p.nom ? p.nom + " — " : ""}${info.sec} ${wLabel(info.b)} · ${G.fmt(q.length, 1)} m · @${G.fmt(+p.z || 0)} m${info.short > 0.004 ? " · ⚠ −" + G.fmt(info.short) + " m" : ""}`, fs, it.color)}</g>`;
    }
    return s;
  }
  /* emprise vue de dessus (centrée sur l'origine de l'objet) */
  function footprint(it) {
    const { parts } = build(Object.assign({}, it, { x: 0, y: 0, rot: 0 }), true);
    let mx = 0, my = 0;
    parts.forEach(pt => lines(pt).c.forEach(sg => sg.forEach(q => { mx = Math.max(mx, Math.abs(q[0])); my = Math.max(my, Math.abs(q[1])); })));
    return { w: Math.max(0.05, 2 * mx + TUBE), h: Math.max(0.05, 2 * my + TUBE) };
  }
  /* ramène les réglages sur ce que le catalogue permet : longueur d'élément existante, hauteurs / poutres réalisables */
  function normalize(it) {
    const d = C.by[it.type], p = it.props; if (!d || !p) return;
    const k = serieOf(p), av = avail(p);
    p.serie = SER_LABEL(k);
    if (d.truss === "piece") p.longueur = lLabel(nearestLen(lenOf(p.longueur) || 2, SERIES[k].lens)).replace(",", ".");
    if (d.truss === "tower" || d.truss === "goal" || d.truss === "grid") p.hauteur = achievable(+p.hauteur || 4, av);
    if (d.truss === "goal" || d.truss === "grid") p.portee = achievable(+p.portee || 8, av);
    if (d.truss === "grid") p.profondeur = achievable(+p.profondeur || 8, av);
  }
  function autoSize(it) { normalize(it); const f = footprint(it); it.w = +f.w.toFixed(3); it.h = +f.h.toFixed(3); }
  function fitToSize(it, w, h) {
    const d = C.by[it.type], p = it.props, b = widthOf(p), pl = PLATES[p.embase] != null ? PLATES[p.embase] : 0.6, ext = Math.max(pl, b);
    if (d.truss === "piece" && p.pose !== "Verticale") p.longueur = lLabel(nearestLen(w, SERIES[serieOf(p)].lens)).replace(",", ".");
    if (d.truss === "goal") p.portee = Math.max(0.5, Math.round((w - ext - b) * 2) / 2);
    if (d.truss === "grid") { p.portee = Math.max(0.5, Math.round((w - ext - b) * 2) / 2); p.profondeur = Math.max(0.5, Math.round((h - ext - b) * 2) / 2); }
    autoSize(it);
  }

  /* toutes les pièces en coordonnées monde (vue 3D, export) */
  function worldParts(it) { return build(it, false).parts.filter(p => !p.virt).map(p => Object.assign(p, { id: it.id })); }
  /* hauteur du dessus d'un élément (accroches verticales en vue de face / de côté) */
  const topOf = it => build(it, true).info.top || 0;

  /* ---------- catalogue ---------- */
  const nom = { key: "nom", label: "Nom", type: "text" };
  const SER = { key: "serie", label: "Série (catalogue Global Truss)", type: "select", options: SER_OPTS };
  const Z = { key: "z", label: "Bas du truss à (m du sol)", type: "number", step: 0.05 };
  const EMB = { key: "embase", label: "Embase", type: "select", options: Object.keys(PLATES) };
  const cat = "Truss & levage", base = { cat, layer: "truss", auto: "truss", shape: "truss" };
  const defs = [
    Object.assign({ type: "truss", name: "Truss — élément droit", w: 2, h: 0.29, color: "#3b82f6", ref: "TR", truss: "piece",
      props: [nom, SER, { key: "longueur", label: "Longueur (catalogue)", type: "select", options: p => SERIES[serieOf(p)].lens.map(l => lLabel(l).replace(",", ".")) }, { key: "pose", label: "Pose", type: "select", options: ["Horizontale", "Verticale"] }, Z],
      defaults: { nom: "", serie: SER_LABEL("F34"), longueur: "2 m", pose: "Horizontale", z: 0 } }, base),
    Object.assign({ type: "trussCube", name: "Truss — cube / angle", w: 0.29, h: 0.29, color: CUBE_COL, ref: "CB", truss: "cube",
      props: [nom, SER, Z], defaults: { nom: "", serie: SER_LABEL("F34"), z: 0 } }, base),
    Object.assign({ type: "trussTower", name: "Tour / pied de truss", w: 0.6, h: 0.6, color: "#0f766e", ref: "TW", truss: "tower",
      props: [nom, SER, { key: "hauteur", label: "Hauteur du fût (m, hors cube)", type: "number", step: 0.25 }, EMB, { key: "cube", label: "Cube en tête", type: "checkbox" }, Z],
      defaults: { nom: "", serie: SER_LABEL("F34"), hauteur: 4, embase: "Plaque de pied 60 cm", cube: true, longueurs: DEF_LENS, z: 0 } }, base),
    Object.assign({ type: "trussGoal", name: "Portique truss (goal-post)", w: 8.6, h: 0.6, color: "#0f766e", ref: "PT", truss: "goal",
      props: [nom, SER, { key: "portee", label: "Longueur de poutre (m)", type: "number", step: 0.5 }, { key: "hauteur", label: "Hauteur des pieds (m, sous cube)", type: "number", step: 0.25 }, EMB, Z],
      defaults: { nom: "", serie: SER_LABEL("F34"), portee: 8, hauteur: 4, embase: "Plaque de pied 60 cm", longueurs: DEF_LENS, z: 0 } }, base),
    Object.assign({ type: "trussGrid", name: "Grill truss sur 4 tours", w: 10.6, h: 8.6, color: "#0f766e", ref: "GR", truss: "grid",
      props: [nom, SER, { key: "portee", label: "Poutres X (m)", type: "number", step: 0.5 }, { key: "profondeur", label: "Poutres Y (m)", type: "number", step: 0.5 }, { key: "hauteur", label: "Hauteur des pieds (m, sous cube)", type: "number", step: 0.25 }, EMB, Z],
      defaults: { nom: "", serie: SER_LABEL("F34"), portee: 10, profondeur: 8, hauteur: 5, embase: "Plaque de pied 60 cm", longueurs: DEF_LENS, z: 0 } }, base),
    { type: "trussLine", name: "Truss — ligne (tracé auto)", cat, layer: "truss", w: 1, h: 1, color: "#0f766e", ref: "TL", path: true, kind: "truss", truss: "line", minPts: 2,
      props: [nom, SER, Z], defaults: { nom: "", serie: SER_LABEL("F34"), z: 4, longueurs: DEF_LENS } },
  ];
  defs.forEach(d => { C.list.push(d); C.by[d.type] = d; });
  const si = C.LAYERS.findIndex(l => l.id === "structures");
  if (!C.LAYERS.some(l => l.id === "truss")) C.LAYERS.splice(si + 1, 0, { id: "truss", name: "Truss & levage", color: "#0f766e" });
  C.SHAPES.truss = shape;
  C.PATHS.truss = pathDraw;

  const oAuto = C.autoSize, oFit = C.fitToSize, oQ = C.quantities, oSum = C.summary;
  C.autoSize = function (it) { return isTruss(it) && !it.pts ? autoSize(it) : isTruss(it) ? undefined : oAuto.call(this, it); };
  C.fitToSize = function (it, w, h) { return isTruss(it) && !it.pts ? fitToSize(it, w, h) : oFit.call(this, it, w, h); };
  C.quantities = function (it) { return isTruss(it) ? quantities(it) : oQ.call(this, it); };
  C.summary = function (it) { return isTruss(it) ? summary(it) : oSum.call(this, it); };

  /* accroche du tracé : longueur de segment = cube + somme d'éléments (pas = plus petit élément dispo) */
  function snapSeg(type, last, p, props, prev) {
    const d = C.by[type], pr = Object.assign({}, d.defaults, props || {});
    if (G.dist(last, p) < 1e-6) return p;
    // le sommet précédent devient un coin (branches) si le tracé tourne ; le nouveau point est une extrémité
    const pts = (prev ? [prev] : []).concat([last, p]);
    // longueur du dernier segment recalé, reportée depuis le sommet tel qu'il est (direction conservée)
    const f = fitLine(pts, false, pr), a = f[f.length - 2], c = f[f.length - 1];
    return [last[0] + c[0] - a[0], last[1] + c[1] - a[1]];
  }

  FP.truss = { corner, cornerRef, OFF_LABEL, joints, jointLabels, jointSvg, ANG2, SECS, SERIES, SER_LABEL, serieOf, refOf, avail, achievable, defLens, STD, COLORS, CUBE_COL, BASE_COL, OTHER_COL, decompose, build, lines, worldParts, quantities, bom, summary, svg, hull, isTruss, colorOf, widthOf, topOf, snapSeg, fitLine, lineNodes, legOut, cornerPoly, footprint, kgm, cubeKg, plateKg, wLabel };
  if (typeof module !== "undefined") module.exports = FP.truss;
})(typeof window !== "undefined" ? window : globalThis);
