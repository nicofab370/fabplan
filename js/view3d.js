/* FabPlan — Vue 3D isométrique façon SketchUp (masses extrudées) par-dessus le plan 2D
   façon Vectorworks. Projection iso maison (pas de dépendance), fond projeté au sol,
   peinture par profondeur (painter's algorithm). Le déplacement reste possible (projection
   inverse sur le plan du sol). */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const CA = Math.cos(Math.PI / 6), SA = 0.5;

  // hauteur 3D par défaut par type (m) ; certains lisent leurs propriétés
  const H3D = {
    tente3: 3, tente5: 3.5, chapiteau: 6, bar: 3, foodtruck: 2.5, loge: 3, foh: 2.5,
    elec16: 0.8, elec32: 1.1, elec63: 1.2, elec125: 1.4, elec250: 1.6, elec400: 1.8, tableau: 1.2,
    cee16: 0.8, cee32: 0.9, cee63: 1, groupe: 1.5, transfo: 2,
    heras: 1.1, nadar: 1.2, crash: 1, cloture: 2, portail: 2.5,
    poste: 3, sanitaire: 3, extincteur: 1.4, dae: 1.2,
    tableR: 0.8, tableRect: 0.8, projecteur: 1.8, point: 0.3,
    cable: 0.05, issue: 0.15, rassemblement: 0.15, entree: 0.15, parking: 0.15, nord: 0.15, texte: 0.15,
  };
  function h3d(it) {
    if (it.type === "mat") return +it.props.hauteur || 6;
    if (it.type === "stage") return (+it.props.hauteur || 1.2) + 0.5;
    if (it.type === "cloture") return +it.props.hauteur || 2;
    if (H3D[it.type] != null) return H3D[it.type];
    return 0.5;
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
    const b = Math.min(255, Math.round((n & 255) * f));
    return `rgb(${r},${g},${b})`;
  }
  function rotPt(x, y, it) {
    const a = (it.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [it.x + (x - it.x) * c - (y - it.y) * s, it.y + (x - it.x) * s + (y - it.y) * c];
  }

  FP.view3d = {
    active: false,
    toggle() {
      this.active = !this.active;
      const b = document.getElementById("btn-3d");
      if (b) b.classList.toggle("active", this.active);
      FP.render.render();
    },
    /* monde (m, z=0..h) -> écran px */
    w2s(wx, wy, wz, v) {
      return [(wx - wy) * CA * v.scale + v.x, (wx + wy) * SA * v.scale - (wz || 0) * v.scale + v.y];
    },
    /* écran -> monde au sol (z=0), inverse de w2s */
    s2w(sx, sy, v) {
      const X = (sx - v.x) / v.scale, Y = (sy - v.y) / v.scale;
      return [(X / CA + Y / SA) / 2, (Y / SA - X / CA) / 2];
    },
    /* matrice plan->écran pour projeter les fonds (grille, tuiles, vecteur) à plat */
    matrix(v) {
      return `matrix(${CA * v.scale},${SA * v.scale},${-CA * v.scale},${SA * v.scale},${v.x},${v.y})`;
    },

    bounds(items) {
      if (!items.length) return { x0: -20, y0: -20, x1: 120, y1: 80 };
      const x0 = Math.min(...items.map(i => i.x - i.w / 2)) - 8;
      const y0 = Math.min(...items.map(i => i.y - i.h / 2)) - 8;
      const x1 = Math.max(...items.map(i => i.x + i.w / 2)) + 8;
      const y1 = Math.max(...items.map(i => i.y + i.h / 2)) + 8;
      return { x0, y0, x1, y1 };
    },

    /* scène 3D complète (coordonnées écran) */
    scene() {
      const st = FP.store, v = st.view;
      const items = st.items.filter(i => FP.render.layerVisible(i.layer));
      let out = "";
      // sol
      const b = this.bounds(items);
      const g = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(c => this.w2s(c[0], c[1], 0, v).map(n => n.toFixed(1)).join(",")).join(" ");
      out += `<polygon points="${g}" fill="#eef0f3" stroke="#c9ced6" stroke-width="1"/>`;
      // fonds vectoriel / image projetés à plat
      items.filter(i => i.type === "vector" || i.type === "image").forEach(it => {
        const def = FABPLAN_LIB_BY_TYPE[it.type];
        out += `<g transform="${this.matrix(v)} translate(${it.x},${it.y}) rotate(${it.rot})" opacity="0.9">${def.draw(it.w, it.h, it)}</g>`;
      });
      // volumes, du fond vers l'avant
      const boxes = items.filter(i => !["vector", "image", "tiles"].includes(i.type))
        .map(it => ({ it, h: h3d(it) }))
        .sort((a, b2) => (a.it.x + a.it.y) - (b2.it.x + b2.it.y));
      boxes.forEach(bx => { out += this.box(bx.it, bx.h); });
      return out;
    },

    box(it, h) {
      const v = FP.store.view, c = it.color;
      const cs = [[it.x - it.w / 2, it.y - it.h / 2], [it.x + it.w / 2, it.y - it.h / 2], [it.x + it.w / 2, it.y + it.h / 2], [it.x - it.w / 2, it.y + it.h / 2]].map(p => rotPt(p[0], p[1], it));
      const top = cs.map(p => this.w2s(p[0], p[1], h, v));
      const bot = cs.map(p => this.w2s(p[0], p[1], 0, v));
      const poly = pts => pts.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ");
      let out = "";
      // 4 faces latérales puis le dessus
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const f = i % 2 ? 0.62 : 0.8;
        out += `<polygon points="${poly([bot[i], bot[j], top[j], top[i]])}" fill="${shade(c, f)}" stroke="${shade(c, 0.45)}" stroke-width="0.6"/>`;
      }
      out += `<polygon points="${poly(top)}" fill="${shade(c, 1.22)}" stroke="${shade(c, 0.5)}" stroke-width="0.8"/>`;
      if (it.ref) {
        const [tx, ty] = this.w2s(it.x, it.y, h, v);
        out += `<text x="${tx.toFixed(1)}" y="${(ty - 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#1f2937" font-family="Arial" style="paint-order:stroke" stroke="#fff" stroke-width="3">${window.FABPLAN_ESC(it.ref)}</text>`;
      }
      return out;
    },
  };
})();
