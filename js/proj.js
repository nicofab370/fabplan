/* FabPlan — systèmes de coordonnées des plans DAO (DXF) : conversion vers lat/lon WGS84.
   Lambert belge 72 et 2008, Lambert 93 (France), UTM 31 / 32 Nord. Précision visée < 1 m. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const D = Math.PI / 180;
  const ELL = { intl: { a: 6378388, f: 1 / 297 }, grs80: { a: 6378137, f: 1 / 298.257222101 }, wgs84: { a: 6378137, f: 1 / 298.257223563 } };
  const e2 = el => el.f * (2 - el.f);

  /* Lambert conique conforme à 2 parallèles (Snyder), inverse : E,N -> lat,lon (sur l'ellipsoïde du système) */
  function lccInv(p, E, N) {
    const el = ELL[p.ell], a = el.a, e = Math.sqrt(e2(el));
    const m = f => Math.cos(f) / Math.sqrt(1 - e * e * Math.sin(f) ** 2);
    const t = f => Math.tan(Math.PI / 4 - f / 2) / Math.pow((1 - e * Math.sin(f)) / (1 + e * Math.sin(f)), e / 2);
    const f1 = p.lat1 * D, f2 = p.lat2 * D, f0 = p.lat0 * D;
    const n = (Math.log(m(f1)) - Math.log(m(f2))) / (Math.log(t(f1)) - Math.log(t(f2)));
    const F = m(f1) / (n * Math.pow(t(f1), n)), r0 = Math.abs(f0 - Math.PI / 2) < 1e-12 ? 0 : a * F * Math.pow(t(f0), n);
    const x = E - p.x0, y = r0 - (N - p.y0), s = Math.sign(n);
    const r = s * Math.hypot(x, y), th = Math.atan2(s * x, s * y);
    const tt = Math.pow(r / (a * F), 1 / n);
    let f = Math.PI / 2 - 2 * Math.atan(tt);
    for (let i = 0; i < 15; i++) f = Math.PI / 2 - 2 * Math.atan(tt * Math.pow((1 - e * Math.sin(f)) / (1 + e * Math.sin(f)), e / 2));
    return [f / D, th / n / D + p.lon0];
  }
  /* Mercator transverse (UTM), inverse */
  function tmInv(p, E, N) {
    const el = ELL[p.ell], a = el.a, es = e2(el), k0 = p.k0, x = E - p.x0, y = N - p.y0;
    const ep2 = es / (1 - es), M = y / k0;
    const mu = M / (a * (1 - es / 4 - 3 * es * es / 64 - 5 * es ** 3 / 256));
    const e1 = (1 - Math.sqrt(1 - es)) / (1 + Math.sqrt(1 - es));
    const f1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const C1 = ep2 * Math.cos(f1) ** 2, T1 = Math.tan(f1) ** 2, N1 = a / Math.sqrt(1 - es * Math.sin(f1) ** 2);
    const R1 = a * (1 - es) / Math.pow(1 - es * Math.sin(f1) ** 2, 1.5), Dd = x / (N1 * k0);
    const lat = f1 - (N1 * Math.tan(f1) / R1) * (Dd * Dd / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Dd ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Dd ** 6 / 720);
    const lon = (Dd - (1 + 2 * T1 + C1) * Dd ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Dd ** 5 / 120) / Math.cos(f1);
    return [lat / D, p.lon0 + lon / D];
  }
  /* changement de datum (Helmert 7 paramètres, convention « position vector ») */
  function helmert(lat, lon, from, to, h) {
    const toXYZ = (la, lo, el) => { const es = e2(el), N = el.a / Math.sqrt(1 - es * Math.sin(la * D) ** 2); return [N * Math.cos(la * D) * Math.cos(lo * D), N * Math.cos(la * D) * Math.sin(lo * D), N * (1 - es) * Math.sin(la * D)]; };
    const [X, Y, Z] = toXYZ(lat, lon, ELL[from]);
    const [tx, ty, tz, rxs, rys, rzs, ppm] = h, rx = rxs / 3600 * D, ry = rys / 3600 * D, rz = rzs / 3600 * D, s = 1 + ppm * 1e-6;
    const X2 = tx + s * (X - rz * Y + ry * Z), Y2 = ty + s * (rz * X + Y - rx * Z), Z2 = tz + s * (-ry * X + rx * Y + Z);
    const el = ELL[to], es = e2(el), p = Math.hypot(X2, Y2);
    let la = Math.atan2(Z2, p * (1 - es));
    for (let i = 0; i < 10; i++) { const N = el.a / Math.sqrt(1 - es * Math.sin(la) ** 2); la = Math.atan2(Z2 + es * N * Math.sin(la), p); }
    return [la / D, Math.atan2(Y2, X2) / D];
  }

  const CRS = {
    BL72: { name: "🇧🇪 Lambert belge 72 (EPSG:31370) — GRB, PICC, UrbIS, géomètres", inv: (E, N) => { const p = lccInv({ ell: "intl", lat1: 51.16666723333333, lat2: 49.8333339, lat0: 90, lon0: 4.367486666666666, x0: 150000.013, y0: 5400088.438 }, E, N); return helmert(p[0], p[1], "intl", "wgs84", [-106.8686, 52.2978, -103.7239, 0.3366, -0.457, 1.8422, -1.2747]); },
      test: (x, y) => x > 10000 && x < 310000 && y > 10000 && y < 260000 },
    BL08: { name: "🇧🇪 Lambert belge 2008 (EPSG:3812)", inv: (E, N) => lccInv({ ell: "grs80", lat1: 49.83333333333334, lat2: 51.16666666666666, lat0: 50.797815, lon0: 4.359215833333333, x0: 649328, y0: 665262 }, E, N),
      test: (x, y) => x > 490000 && x < 810000 && y > 500000 && y < 760000 },
    L93: { name: "🇫🇷 Lambert 93 (EPSG:2154)", inv: (E, N) => lccInv({ ell: "grs80", lat1: 49, lat2: 44, lat0: 46.5, lon0: 3, x0: 700000, y0: 6600000 }, E, N),
      test: (x, y) => x > 50000 && x < 1300000 && y > 6000000 && y < 7200000 },
    UTM31: { name: "UTM 31 Nord (WGS84) — Belgique ouest, France, Pays-Bas, Espagne est", inv: (E, N) => tmInv({ ell: "wgs84", k0: 0.9996, lon0: 3, x0: 500000, y0: 0 }, E, N),
      test: (x, y) => x > 160000 && x < 840000 && y > 4000000 && y < 6700000 },
    UTM32: { name: "UTM 32 Nord (WGS84) — Allemagne, Suisse, Luxembourg", inv: (E, N) => tmInv({ ell: "wgs84", k0: 0.9996, lon0: 9, x0: 500000, y0: 0 }, E, N),
      test: () => false },
  };
  /* devine le système d'après l'emprise (en mètres) ; null = plan local (non géoréférencé) */
  function detect(b) {
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    for (const k of ["BL08", "L93", "UTM31", "BL72"]) if (CRS[k].test(cx, cy)) return k;
    return null;
  }
  FP.proj = { CRS, detect, lccInv, tmInv, helmert };
  if (typeof module !== "undefined") module.exports = FP.proj;
})(typeof window !== "undefined" ? window : globalThis);
