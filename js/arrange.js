/* FabPlan — aligner et répartir les éléments sélectionnés.
   Les objets d'un même groupe (entièrement sélectionné) bougent ensemble comme un seul bloc.
   Les éléments verrouillés ne bougent pas : ils servent de référence. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G;

  /* blocs = objets isolés ou groupes complets ; boîte englobante de chaque bloc */
  function units(items) {
    const S = FP.store, by = new Map(), out = [];
    items.forEach(it => {
      const k = it.group && items.filter(i => i.group === it.group).length > 1 ? "g:" + it.group : "i:" + it.id;
      if (!by.has(k)) { by.set(k, []); out.push(by.get(k)); }
      by.get(k).push(it);
    });
    return out.map(its => {
      const b = G.bbox([].concat(...its.map(i => G.outline(i).pts)));
      return { its, b, locked: its.some(i => S && S.locked && S.locked(i)) };
    });
  }
  const AX = { x: ["x0", "x1"], y: ["y0", "y1"] };
  const move = (u, dx, dy) => { if (u.locked || (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9)) return 0; u.its.forEach(i => FP.store.translate(i, dx, dy)); return 1; };
  const box = us => ({ x0: Math.min(...us.map(u => u.b.x0)), y0: Math.min(...us.map(u => u.b.y0)), x1: Math.max(...us.map(u => u.b.x1)), y1: Math.max(...us.map(u => u.b.y1)) });

  const A = (FP.arrange = {
    units,
    /* how : left | cx | right | top | cy | bottom ; ref : "sel" (boîte de la sélection) ou "first" (1er élément sélectionné) ;
       s'il y a des éléments verrouillés, ils font référence */
    align(items, how, ref) {
      const us = units(items);
      if (us.length < 2) return 0;
      const fixed = us.filter(u => u.locked);
      const R = fixed.length ? box(fixed) : ref === "first" ? us[0].b : box(us);
      const ax = ["left", "cx", "right"].includes(how) ? "x" : "y", [k0, k1] = AX[ax];
      const target = { left: R.x0, right: R.x1, top: R.y0, bottom: R.y1, cx: (R.x0 + R.x1) / 2, cy: (R.y0 + R.y1) / 2 }[how];
      let n = 0;
      us.forEach(u => {
        const cur = how === "left" || how === "top" ? u.b[k0] : how === "right" || how === "bottom" ? u.b[k1] : (u.b[k0] + u.b[k1]) / 2;
        const d = target - cur;
        n += move(u, ax === "x" ? d : 0, ax === "y" ? d : 0);
      });
      return n;
    },
    /* répartition entre le premier et le dernier (dans l'ordre de position) :
       mode "gaps" = espaces égaux entre les éléments, "centers" = entraxes égaux */
    distribute(items, ax, mode) {
      const us = units(items), [k0, k1] = AX[ax];
      if (us.length < 3) return 0;
      us.sort((a, b) => a.b[k0] + a.b[k1] - b.b[k0] - b.b[k1]);
      const first = us[0], last = us[us.length - 1];
      let n = 0;
      if (mode === "centers") {
        const c0 = (first.b[k0] + first.b[k1]) / 2, c1 = (last.b[k0] + last.b[k1]) / 2, st = (c1 - c0) / (us.length - 1);
        us.forEach((u, i) => { const d = c0 + i * st - (u.b[k0] + u.b[k1]) / 2; n += move(u, ax === "x" ? d : 0, ax === "y" ? d : 0); });
      } else {
        const sizes = us.reduce((s, u) => s + u.b[k1] - u.b[k0], 0);
        const gap = (last.b[k1] - first.b[k0] - sizes) / (us.length - 1);
        n += A.chain(us, ax, first.b[k0], gap);
      }
      return n;
    },
    /* place les blocs bout à bout à partir de start avec un espace gap (ordre de position) */
    chain(us, ax, start, gap) {
      const [k0, k1] = AX[ax];
      let pos = start, n = 0;
      us.forEach(u => { const d = pos - u.b[k0]; n += move(u, ax === "x" ? d : 0, ax === "y" ? d : 0); pos += u.b[k1] - u.b[k0] + gap; });
      return n;
    },
    /* répartir sur une largeur donnée (m), à partir du bord gauche / haut de la sélection.
       Renvoie null si les éléments ne tiennent pas dans la largeur. */
    spread(items, ax, width) {
      const us = units(items), [k0, k1] = AX[ax];
      if (us.length < 2 || !(width > 0)) return 0;
      us.sort((a, b) => a.b[k0] + a.b[k1] - b.b[k0] - b.b[k1]);
      const sizes = us.reduce((s, u) => s + u.b[k1] - u.b[k0], 0);
      if (sizes > width + 1e-6) return null;
      return A.chain(us, ax, Math.min(...us.map(u => u.b[k0])), (width - sizes) / (us.length - 1));
    },
    /* espacement fixe (m) entre les éléments, à partir du premier */
    space(items, ax, gap) {
      const us = units(items), [k0, k1] = AX[ax];
      if (us.length < 2 || !(gap >= 0)) return 0;
      us.sort((a, b) => a.b[k0] + a.b[k1] - b.b[k0] - b.b[k1]);
      return A.chain(us, ax, us[0].b[k0], gap);
    },
    /* mesures utiles pour le panneau : largeur occupée, somme des tailles, espace moyen */
    stats(items, ax) {
      const us = units(items), [k0, k1] = AX[ax], B = box(us);
      const sizes = us.reduce((s, u) => s + u.b[k1] - u.b[k0], 0), ext = B[k1] - B[k0];
      return { n: us.length, extent: ext, sizes, gap: us.length > 1 ? (ext - sizes) / (us.length - 1) : 0 };
    },
  });
  if (typeof module !== "undefined") module.exports = A;
})(typeof window !== "undefined" ? window : globalThis);
