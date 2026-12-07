/* FabPlan — géométrie (mètres, y vers le bas). Utilisable dans le navigateur et sous Node. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});

  const G = {
    rad: d => (d * Math.PI) / 180,
    dist: (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]),
    round: (n, k = 2) => Math.round(n * 10 ** k) / 10 ** k,
    fmt: (n, k = 2) => String(G.round(n, k)).replace(".", ","),

    rotate(p, c, deg) {
      const a = G.rad(deg), cs = Math.cos(a), sn = Math.sin(a);
      const dx = p[0] - c[0], dy = p[1] - c[1];
      return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs];
    },
    /* monde -> repère local d'un objet (non tourné, centré) */
    toLocal(p, it) {
      const a = G.rad(-it.rot || 0), cs = Math.cos(a), sn = Math.sin(a);
      const dx = p[0] - it.x, dy = p[1] - it.y;
      return [dx * cs - dy * sn, dx * sn + dy * cs];
    },
    segs(pts, closed) {
      const s = [];
      for (let i = 0; i < pts.length - 1; i++) s.push([pts[i], pts[i + 1]]);
      if (closed && pts.length > 2) s.push([pts[pts.length - 1], pts[0]]);
      return s;
    },
    length(pts, closed) { return G.segs(pts, closed).reduce((a, [p, q]) => a + G.dist(p, q), 0); },
    area(pts) {
      let a = 0;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
      return Math.abs(a) / 2;
    },
    centroid(pts) {
      if (!pts.length) return [0, 0];
      if (pts.length > 2) {
        let a = 0, cx = 0, cy = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i], q = pts[(i + 1) % pts.length], f = p[0] * q[1] - q[0] * p[1];
          a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f;
        }
        if (Math.abs(a) > 1e-9) return [cx / (3 * a), cy / (3 * a)];
      }
      return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    },
    bbox(pts) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    },
    hull(points) {
      const P = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      if (P.length < 3) return P;
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up = [];
      for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of P.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      up.pop(); lo.pop();
      return lo.concat(up);
    },
    inside(pt, poly) {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    },
    projSeg(p, a, b) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      return [a[0] + t * dx, a[1] + t * dy];
    },
    ptSeg(p, a, b) { return G.dist(p, G.projSeg(p, a, b)); },
    segInter(a, b, c, d) {
      const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
      return o1 * o2 < 0 && o3 * o4 < 0;
    },
    /* distance min entre deux contours (0 si chevauchement) */
    shapeDist(A, B) {
      if (A.closed && A.pts.length > 2 && B.pts.some(p => G.inside(p, A.pts))) return 0;
      if (B.closed && B.pts.length > 2 && A.pts.some(p => G.inside(p, B.pts))) return 0;
      const sa = G.segs(A.pts, A.closed), sb = G.segs(B.pts, B.closed);
      let m = Infinity;
      if (!sa.length || !sb.length) {
        A.pts.forEach(p => B.pts.forEach(q => { m = Math.min(m, G.dist(p, q)); }));
        sa.forEach(([a, b]) => B.pts.forEach(q => { m = Math.min(m, G.ptSeg(q, a, b)); }));
        sb.forEach(([a, b]) => A.pts.forEach(q => { m = Math.min(m, G.ptSeg(q, a, b)); }));
        return m;
      }
      for (const [a, b] of sa) for (const [c, d] of sb) {
        if (G.segInter(a, b, c, d)) return 0;
        m = Math.min(m, G.ptSeg(a, c, d), G.ptSeg(b, c, d), G.ptSeg(c, a, b), G.ptSeg(d, a, b));
      }
      return m;
    },
    /* distance d'un point à un contour */
    ptShape(p, S) {
      if (S.closed && S.pts.length > 2 && G.inside(p, S.pts)) return 0;
      const s = G.segs(S.pts, S.closed);
      if (!s.length) return S.pts.length ? G.dist(p, S.pts[0]) : Infinity;
      return Math.min(...s.map(([a, b]) => G.ptSeg(p, a, b)));
    },
  };

  /* contour monde d'un objet */
  G.outline = function (it) {
    if (it.pts) return { pts: it.pts, closed: !!it.closed };
    const c = [it.x, it.y];
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => G.rotate([it.x + (sx * it.w) / 2, it.y + (sy * it.h) / 2], c, it.rot || 0));
    return { pts, closed: true };
  };
  /* contour affiché (symboles agrandis) — pour la sélection et le clic */
  G.visOutline = function (it) {
    const k = it.pts || !FP.catalog ? 1 : FP.catalog.visK(it);
    return k === 1 ? G.outline(it) : G.outline(Object.assign({}, it, { w: it.w * k, h: it.h * k }));
  };
  G.itemBBox = it => G.bbox(G.outline(it).pts);
  G.center = it => (it.pts ? G.centroid(it.pts) : [it.x, it.y]);

  FP.G = G;
  if (typeof module !== "undefined") module.exports = FP;
})(typeof window !== "undefined" ? window : globalThis);
