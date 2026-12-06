/* FabPlan — Interactions souris/clavier, réécrites proprement :
   - placement depuis la bibliothèque (au centre de la vue, immédiatement déplaçable)
   - sélection (clic, Maj, rectangle), déplacement avec aimantation, rotation, redimensionnement
   - panoramique, zoom molette, zoom à l'échelle exacte, outils mesure/échelle/texte
   Toute la logique passe par un unique objet `drag` posé au pointerdown et consommé au pointerup. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const store = () => FP.store;
  const SCALE_MAX = 400, SCALE_MIN = 0.5; // px/m

  FP.interact = {
    tool: "select",
    drag: null,
    scalePts: null,
    measurePts: [],

    init() {
      const svg = document.getElementById("canvas");
      this.svg = svg;
      svg.addEventListener("pointerdown", e => this.onDown(e));
      svg.addEventListener("pointermove", e => this.onMove(e));
      svg.addEventListener("pointerup", e => this.onUp(e));
      svg.addEventListener("pointercancel", e => this.onUp(e));
      svg.addEventListener("wheel", e => this.onWheel(e), { passive: false });
      svg.addEventListener("contextmenu", e => e.preventDefault());
      window.addEventListener("keydown", e => this.onKey(e));
    },

    setTool(t) {
      this.tool = t;
      document.querySelectorAll("#toolbar .tool").forEach(b => b.classList.toggle("active", b.id === "tool-" + t));
      const c = document.getElementById("canvas");
      c.className = t === "hand" ? "tool-hand" : "";
      if (t !== "measure") { this.measurePts = []; FP.render.drawMeasure(null, null); const h = document.getElementById("measure-hud"); if (h) h.classList.add("hidden"); }
    },

    svgPos(e) {
      const r = this.svg.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    },
    /* monde au clic : vue 2D normale, ou plan du sol en vue 3D */
    clickWorld(sx, sy) {
      const st = store();
      if (FP.view3d && FP.view3d.active) return FP.view3d.s2w(sx, sy, st.view);
      return FP.render.screenToWorld(sx, sy);
    },
    snap(v) {
      const st = store();
      if (!st.settings.snap) return v;
      const s = st.settings.snapStep || 0.5;
      return Math.round(v / s) * s;
    },

    /* ---------- placement depuis la bibliothèque ---------- */
    onLibDown(e, el) {
      e.preventDefault();
      const def = FABPLAN_LIB_BY_TYPE[el.dataset.type];
      if (!def) return;
      const vp = FP.render.viewport();
      const [cx, cy] = FP.render.screenToWorld(vp.w / 2, vp.h / 2);
      const it = store().addItem(def, this.snap(cx), this.snap(cy));
      store().select([it.id]);
      // l'objet est immédiatement saisi : on démarre un drag de déplacement
      this.drag = { kind: "move", ids: [it.id], grab: null, moved: false };
    },

    /* ---------- pointer ---------- */
    onDown(e) {
      this.svg.setPointerCapture && this.svg.setPointerCapture(e.pointerId);
      const [sx, sy] = this.svgPos(e);
      const [wx, wy] = this.clickWorld(sx, sy);
      const st = store();

      // panoramique : outil main, clic milieu/droit
      if (this.tool === "hand" || e.button === 1 || e.button === 2) {
        this.drag = { kind: "pan", sx, sy, ox: st.view.x, oy: st.view.y };
        this.svg.classList.add("panning");
        return;
      }
      if (this.tool === "measure") {
        this.measurePts.push([wx, wy]);
        if (this.measurePts.length === 2) {
          FP.render.drawMeasure(this.measurePts[0], this.measurePts[1]);
          this.measurePts = [];
        } else {
          FP.render.drawMeasure(this.measurePts[0], null);
        }
        return;
      }
      if (this.tool === "text") {
        store().addItem(FABPLAN_LIB_BY_TYPE["texte"], this.snap(wx), this.snap(wy));
        this.setTool("select");
        return;
      }
      if (this.tool === "scale") {
        const target = [...st.selected].map(id => st.items.find(i => i.id === id)).find(i => i && (i.type === "image" || i.type === "vector"))
          || st.items.find(i => i.type === "image" || i.type === "vector");
        if (!target) { FP.main.msg("Sélectionnez d'abord un fond (image ou vecteur)"); return; }
        const px = this.imgPx(target, wx, wy);
        this.scalePts = this.scalePts || [];
        this.scalePts.push({ px, w: [wx, wy] });
        FP.render.drawMeasure(this.scalePts.length > 1 ? this.scalePts[0].w : null, [wx, wy]);
        if (this.scalePts.length === 2) {
          this.applyScale(target, this.scalePts[0].px, this.scalePts[1].px);
          this.scalePts = null;
          FP.render.drawMeasure(null, null);
        } else {
          FP.main.msg("1er point posé — cliquez le 2ᵉ point");
        }
        return;
      }

      // outil sélection
      const in3D = FP.view3d && FP.view3d.active;
      const handle = !in3D && e.target.closest ? e.target.closest("[data-handle]") : null;
      if (handle) {
        const id = handle.dataset.id;
        const it = st.items.find(i => i.id === id);
        if (!it) return;
        if (handle.dataset.handle === "rotate") {
          this.drag = { kind: "rotate", id, cx: it.x, cy: it.y, moved: false };
        } else {
          this.drag = { kind: "resize", id, corner: +handle.dataset.corner, orig: { w: it.w, h: it.h, rot: it.rot }, moved: false };
        }
        return;
      }
      let objG = e.target.closest ? e.target.closest(".obj") : null;
      if (!objG && in3D) {
        // picking au sol : objet dont la boîte contient le point projeté
        const cand = st.items.filter(i => i.type !== "tiles" && FP.render.layerVisible(i.layer))
          .filter(i => Math.abs(wx - i.x) <= i.w / 2 + 0.5 && Math.abs(wy - i.y) <= i.h / 2 + 0.5);
        if (cand.length) objG = { dataset: { id: cand.sort((a, b) => (b.w * b.h) - (a.w * a.h))[0].id } };
      }
      if (objG) {
        const id = objG.dataset.id;
        if (e.shiftKey) {
          const ids = [...st.selected];
          st.select(ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]);
          return;
        }
        if (!st.selected.has(id)) st.select([id]);
        // décalage de saisie calculé AU pointerdown (sinon l'objet ne bouge jamais)
        const ids = [...st.selected];
        this.drag = { kind: "move", ids, grab: ids.map(i => { const it = st.items.find(x => x.id === i); return { id: i, ox: it ? it.x - wx : 0, oy: it ? it.y - wy : 0 }; }), moved: false };
      } else {
        if (!e.shiftKey) st.select([]);
        this.drag = { kind: "marquee", sx, sy, ex: sx, ey: sy };
      }
    },

    onMove(e) {
      const [sx, sy] = this.svgPos(e);
      const [wx, wy] = this.clickWorld(sx, sy);
      const stEl = document.getElementById("st-coords");
      if (stEl) stEl.textContent = `x: ${wx.toFixed(2)} m · y: ${wy.toFixed(2)} m`;

      if (this.tool === "measure") {
        const hud = document.getElementById("measure-hud");
        if (hud && this.measurePts.length === 1) {
          hud.classList.remove("hidden");
          hud.style.left = sx + 14 + "px"; hud.style.top = sy + 10 + "px";
          hud.textContent = Math.hypot(wx - this.measurePts[0][0], wy - this.measurePts[0][1]).toFixed(2) + " m — cliquez le 2ᵉ point";
        }
        return;
      }
      if (!this.drag) return;
      const st = store();
      const d = this.drag;

      if (d.kind === "pan") {
        st.view.x = d.ox + (sx - d.sx);
        st.view.y = d.oy + (sy - d.sy);
        FP.render.render();
        return;
      }
      if (d.kind === "marquee") {
        d.ex = sx; d.ey = sy;
        this.drawMarquee();
        return;
      }
      if (d.kind === "move") {
        if (!d.grab) d.grab = d.ids.map(id => { const it = st.items.find(x => x.id === id); return { id, ox: it ? it.x - wx : 0, oy: it ? it.y - wy : 0 }; });
        d.moved = true;
        d.ids.forEach(id => {
          const it = st.items.find(x => x.id === id);
          const g = d.grab.find(g => g.id === id);
          if (!it || !g) return;
          it.x = e.altKey ? wx + g.ox : this.snap(wx + g.ox);
          it.y = e.altKey ? wy + g.oy : this.snap(wy + g.oy);
          if (!isFinite(it.x) || !isFinite(it.y)) { it.x = g.ox + wx; it.y = g.oy + wy; } // sécurité anti-NaN
        });
        st.emit("items", { soft: true });
        FP.render.render();
        return;
      }
      if (d.kind === "rotate") {
        const it = st.items.find(x => x.id === d.id);
        if (!it) return;
        let ang = Math.atan2(wy - d.cy, wx - d.cx) * 180 / Math.PI + 90;
        if (e.shiftKey) ang = Math.round(ang / 15) * 15;
        it.rot = ((ang % 360) + 360) % 360;
        d.moved = true;
        st.emit("items", { soft: true });
        FP.render.render();
        return;
      }
      if (d.kind === "resize") {
        const it = st.items.find(x => x.id === d.id);
        if (!it) return;
        const def = FABPLAN_LIB_BY_TYPE[it.type];
        const a = (-it.rot * Math.PI) / 180;
        const lx = (wx - it.x) * Math.cos(a) - (wy - it.y) * Math.sin(a);
        const ly = (wx - it.x) * Math.sin(a) + (wy - it.y) * Math.cos(a);
        const c = d.corner;
        let nw, nh;
        if (def.linear) {
          nw = Math.max(0.5, Math.abs(lx) * 2);
          nh = d.orig.h;
        } else {
          nw = Math.max(0.3, (c === 1 || c === 2 ? lx : -lx) * 2);
          nh = Math.max(0.3, (c === 0 || c === 1 ? -ly : ly) * 2);
        }
        if (e.shiftKey) { nw = Math.round(nw); nh = Math.round(nh); }
        it.w = this.snap(nw) || nw;
        it.h = this.snap(nh) || nh;
        d.moved = true;
        st.emit("items", { soft: true });
        FP.render.render();
      }
    },

    onUp(e) {
      const st = store();
      const d = this.drag;
      this.svg.classList.remove("panning");
      if (!d) return;
      if (d.kind === "move" || d.kind === "rotate" || d.kind === "resize") {
        if (d.moved) st.pushHistory();
      } else if (d.kind === "marquee") {
        const [x0, y0] = this.clickWorld(Math.min(d.sx, d.ex), Math.min(d.sy, d.ey));
        const [x1, y1] = this.clickWorld(Math.max(d.sx, d.ex), Math.max(d.sy, d.ey));
        const ids = st.items.filter(it => it.x >= x0 - it.w / 2 && it.x <= x1 + it.w / 2 && it.y >= y0 - it.h / 2 && it.y <= y1 + it.h / 2).map(i => i.id);
        st.select(e && e.shiftKey ? [...new Set([...st.selected, ...ids])] : ids);
      }
      this.drag = null;
      FP.render.render();
    },

    drawMarquee() {
      const d = this.drag;
      const x = Math.min(d.sx, d.ex), y = Math.min(d.sy, d.ey);
      const w = Math.abs(d.ex - d.sx), h = Math.abs(d.ey - d.sy);
      const ov = document.getElementById("g-overlay");
      if (ov) ov.innerHTML = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(79,156,249,.1)" stroke="#4f9cf9" stroke-dasharray="4 3"/>` + ov.innerHTML;
    },

    onWheel(e) {
      e.preventDefault();
      const st = store();
      const [sx, sy] = this.svgPos(e);
      const [wx, wy] = FP.render.screenToWorld(sx, sy);
      const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      st.view.scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, st.view.scale * f));
      st.view.x = sx - wx * st.view.scale;
      st.view.y = sy - wy * st.view.scale;
      FP.render.render();
    },

    /* coordonnées d'un clic en pixels d'un fond image/vecteur */
    imgPx(it, wx, wy) {
      const a = (-it.rot * Math.PI) / 180;
      const dx = wx - it.x, dy = wy - it.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      return [(lx + it.w / 2) / it.w * (it.pxW || it.w), (ly + it.h / 2) / it.h * (it.pxH || it.h)];
    },

    applyScale(it, p1, p2) {
      const dpx = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      if (dpx < 2) { FP.main.msg("Points trop proches"); return; }
      const dm = parseFloat(window.prompt("Distance RÉELLE entre les 2 points (mètres) :", "100"));
      if (!(dm > 0)) return;
      const mpp = dm / dpx;
      it.props.mpp = mpp;
      it.w = (it.pxW || it.w) * mpp;
      it.h = (it.pxH || it.h) * mpp;
      store().pushHistory();
      store().emit("items");
      FP.main.msg(`Échelle : 1 px = ${mpp.toFixed(3)} m → fond de ${it.w.toFixed(1)} × ${it.h.toFixed(1)} m`);
    },

    onKey(e) {
      if (e.target && e.target.matches && e.target.matches("input, textarea, select")) return;
      const st = store();
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); st.undo(); }
      else if ((e.ctrlKey || e.metaKey) && (k === "y" || (e.shiftKey && k === "z"))) { e.preventDefault(); st.redo(); }
      else if ((e.ctrlKey || e.metaKey) && k === "d") { e.preventDefault(); st.duplicate([...st.selected]); }
      else if ((e.ctrlKey || e.metaKey) && k === "s") { e.preventDefault(); FP.export.saveJson(); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); st.removeItems([...st.selected]); }
      else if (k === "v") this.setTool("select");
      else if (k === "m") this.setTool("measure");
      else if (k === "t") this.setTool("text");
      else if (k === "g") this.setTool("scale");
      else if (k === "escape") { st.select([]); this.setTool("select"); }
      else if (k.startsWith("arrow")) {
        const sel = [...st.selected];
        if (!sel.length) return;
        e.preventDefault();
        const d = e.shiftKey ? 0.1 : (st.settings.snapStep || 0.5);
        const dx = k === "arrowleft" ? -d : k === "arrowright" ? d : 0;
        const dy = k === "arrowup" ? -d : k === "arrowdown" ? d : 0;
        sel.forEach(id => { const it = st.items.find(i => i.id === id); if (it) { it.x += dx; it.y += dy; } });
        st.emit("items", { soft: true });
        FP.render.render();
        st.pushHistory();
      }
    },
  };
})();
