/* FabPlan — Interactions : outils (sélection/main/mesure/texte), drag & drop depuis la
   bibliothèque, déplacement avec aimantation, rotation, redimensionnement, zoom, clavier. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const store = () => FP.store;

  FP.interact = {
    tool: "select",
    drag: null,       // {mode, ...}
    measurePts: [],
    panning: null,

    init() {
      const svg = document.getElementById("canvas");
      svg.addEventListener("pointerdown", e => this.onDown(e));
      svg.addEventListener("pointermove", e => this.onMove(e));
      svg.addEventListener("pointerup", e => this.onUp(e));
      svg.addEventListener("pointerleave", e => this.onMoveEnd(e));
      svg.addEventListener("wheel", e => this.onWheel(e), { passive: false });
      svg.addEventListener("contextmenu", e => e.preventDefault());
      window.addEventListener("keydown", e => this.onKey(e));

      document.querySelectorAll(".lib-item").forEach(el => {
        el.addEventListener("pointerdown", e => this.onLibDown(e, el));
      });
      document.addEventListener("dragover", e => e.preventDefault());
    },

    setTool(t) {
      this.tool = t;
      document.querySelectorAll("#toolbar .tool").forEach(b => b.classList.toggle("active", b.id === "tool-" + t));
      document.getElementById("canvas").className = t === "hand" ? "tool-hand" : "";
      if (t !== "measure") { this.measurePts = []; FP.render.drawMeasure(null, null); document.getElementById("measure-hud").classList.add("hidden"); }
    },

    svgPos(e) {
      const r = document.getElementById("canvas").getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    },

    snap(v) {
      const st = store();
      if (!st.settings.snap) return v;
      const s = st.settings.snapStep || 0.5;
      return Math.round(v / s) * s;
    },

    onLibDown(e, el) {
      e.preventDefault();
      const type = el.dataset.type;
      const def = FABPLAN_LIB_BY_TYPE[type];
      // placement au centre de la vue (toujours visible à l'écran)
      const vp = FP.render.viewport();
      const [cx, cy] = FP.render.screenToWorld(vp.w / 2, vp.h / 2);
      const it = store().addItem(def, this.snap(cx), this.snap(cy));
      // démarre aussitôt un drag de placement (offset calculé au 1er mouvement)
      this.drag = { mode: "move", ids: [it.id], moved: false, off: [{ id: it.id }] };
      store().select([it.id]);
    },

    /* coordonnées d'un clic en pixels de l'image (objet image/vector) */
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
      const dm = parseFloat(window.prompt("Distance RÉELLE entre les 2 points (en mètres) :", "100"));
      if (!(dm > 0)) return;
      const mpp = dm / dpx;
      it.props.mpp = mpp;
      it.w = (it.pxW || it.w) * mpp;
      it.h = (it.pxH || it.h) * mpp;
      store().pushHistory();
      store().emit("items");
      FP.main.msg(`Échelle réglée : 1 px = ${mpp.toFixed(3)} m → fond de ${it.w.toFixed(1)} × ${it.h.toFixed(1)} m`);
    },

    onDown(e) {
      const svg = document.getElementById("canvas");
      svg.setPointerCapture(e.pointerId);
      const [sx, sy] = this.svgPos(e);
      const [wx, wy] = FP.render.screenToWorld(sx, sy);
      const st = store();

      if (this.tool === "scale") {
        const target = [...st.selected].map(id => st.items.find(i => i.id === id)).find(i => i && (i.type === "image" || i.type === "vector"))
          || st.items.find(i => (i.type === "image" || i.type === "vector"));
        if (!target) { FP.main.msg("Sélectionnez d'abord un fond de carte (image ou vecteur)"); return; }
        const px = this.imgPx(target, wx, wy);
        this.scalePts = this.scalePts || [];
        this.scalePts.push({ px, w: [wx, wy] });
        FP.render.drawMeasure(this.scalePts[0] && this.scalePts.length > 1 ? this.scalePts[0].w : null, this.scalePts.length > 1 ? this.scalePts[1].w : [wx, wy]);
        if (this.scalePts.length === 2) {
          this.applyScale(target, this.scalePts[0].px, this.scalePts[1].px);
          this.scalePts = [];
          FP.render.drawMeasure(null, null);
        } else {
          FP.main.msg("1er point posé — cliquez le 2ᵉ point du fond");
        }
        return;
      }

      const handle = e.target.closest("[data-handle]");
      if (handle && this.tool === "select") {
        const id = handle.dataset.id;
        if (handle.dataset.handle === "rotate") {
          const it = st.items.find(i => i.id === id);
          this.drag = { mode: "rotate", id, cx: it.x, cy: it.y };
        } else {
          this.drag = { mode: "resize", id, corner: +handle.dataset.corner, orig: st.items.find(i => i.id === id) && { ...st.items.find(i => i.id === id) } };
        }
        return;
      }

      if (this.tool === "hand" || e.button === 1 || e.button === 2) {
        this.panning = { sx, sy, vx: st.view.x, vy: st.view.y };
        svg.classList.add("panning");
        return;
      }

      if (this.tool === "measure") {
        this.measurePts.push([wx, wy]);
        if (this.measurePts.length === 2) {
          FP.render.drawMeasure(this.measurePts[0], this.measurePts[1]);
          this.measurePts = [];
        } else {
          FP.render.drawMeasure(this.measurePts[0], this.measurePts[0]);
        }
        return;
      }

      if (this.tool === "text") {
        const def = FABPLAN_LIB_BY_TYPE["texte"];
        store().addItem(def, this.snap(wx), this.snap(wy));
        this.setTool("select");
        return;
      }

      // outil sélection
      const objG = e.target.closest(".obj");
      if (objG) {
        const id = objG.dataset.id;
        let ids = [...st.selected];
        if (e.shiftKey) {
          ids = ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id];
          st.select(ids);
          return;
        }
        if (!st.selected.has(id)) st.select([id]);
        ids = [...st.selected];
        this.drag = { mode: "move", ids, dx: 0, dy: 0, moved: false, off: ids.map(i => {
          const it = st.items.find(x => x.id === i);
          return { id: i, ox: it.x - wx, oy: it.y - wy };
        }) };
      } else {
        if (!e.shiftKey) st.select([]);
        this.drag = { mode: "marquee", sx, sy, ex: sx, ey: sy };
      }
    },

    onMove(e) {
      const [sx, sy] = this.svgPos(e);
      const [wx, wy] = FP.render.screenToWorld(sx, sy);
      document.getElementById("st-coords").textContent = `x: ${wx.toFixed(2)} m · y: ${wy.toFixed(2)} m`;

      if (this.panning) {
        const st = store();
        st.view.x = this.panning.vx + (sx - this.panning.sx);
        st.view.y = this.panning.vy + (sy - this.panning.sy);
        FP.render.render();
        return;
      }

      if (this.tool === "measure") {
        const hud = document.getElementById("measure-hud");
        if (this.measurePts.length === 1) {
          const d = Math.hypot(wx - this.measurePts[0][0], wy - this.measurePts[0][1]);
          hud.classList.remove("hidden");
          hud.style.left = sx + 14 + "px"; hud.style.top = sy + 10 + "px";
          hud.textContent = d.toFixed(2) + " m — cliquez le 2ᵉ point";
        }
        return;
      }

      if (!this.drag) return;
      const st = store();

      if (this.drag.mode === "marquee") {
        this.drag.ex = sx; this.drag.ey = sy;
        this.drawMarquee();
        return;
      }

      if (this.drag.mode === "move") {
        this.drag.moved = true;
        this.drag.ids.forEach(o => {
          const it = st.items.find(x => x.id === o.id);
          if (!it) return;
          if (o.ox === undefined) { o.ox = it.x - wx; o.oy = it.y - wy; }
          const nx = e.altKey ? wx + o.ox : this.snap(wx + o.ox);
          const ny = e.altKey ? wy + o.oy : this.snap(wy + o.oy);
          it.x = nx; it.y = ny;
        });
        st.emit("items", { soft: true });
        FP.render.render();
        return;
      }

      if (this.drag.mode === "rotate") {
        const it = st.items.find(x => x.id === this.drag.id);
        if (it) {
          let ang = Math.atan2(wy - it.y, wx - it.x) * 180 / Math.PI + 90;
          if (e.shiftKey) ang = Math.round(ang / 15) * 15;
          it.rot = ((ang % 360) + 360) % 360;
          st.emit("items", { soft: true });
          FP.render.render();
        }
        return;
      }

      if (this.drag.mode === "resize") {
        const it = st.items.find(x => x.id === this.drag.id);
        const orig = this.drag.orig;
        if (!it || !orig) return;
        const def = FABPLAN_LIB_BY_TYPE[it.type];
        // point souris dans le repère de l'objet
        const a = (-it.rot * Math.PI) / 180;
        const lx = (wx - it.x) * Math.cos(a) - (wy - it.y) * Math.sin(a);
        const ly = (wx - it.x) * Math.sin(a) + (wy - it.y) * Math.cos(a);
        const c = this.drag.corner; // 0:NO 1:NE 2:SE 3:SO
        let nw = orig.w, nh = orig.h;
        if (def.linear) {
          nw = Math.max(0.5, Math.abs(lx) * 2);
        } else {
          if (c === 1 || c === 2) nw = Math.max(0.3, lx * 2 * (c === 2 ? 1 : 1));
          if (c === 0 || c === 3) nw = Math.max(0.3, -lx * 2);
          if (c === 0 || c === 1) nh = Math.max(0.3, -ly * 2);
          if (c === 2 || c === 3) nh = Math.max(0.3, ly * 2);
        }
        if (e.shiftKey) { nw = Math.round(nw); nh = Math.round(nh); }
        it.w = this.snap(nw) || nw; it.h = def.linear ? orig.h : (this.snap(nh) || nh);
        st.emit("items", { soft: true });
        FP.render.render();
      }
    },

    onMoveEnd() {
      document.getElementById("measure-hud").classList.add("hidden");
    },

    drawMarquee() {
      const d = this.drag;
      const x = Math.min(d.sx, d.ex), y = Math.min(d.sy, d.ey);
      const w = Math.abs(d.ex - d.sx), h = Math.abs(d.ey - d.sy);
      const ov = document.getElementById("g-overlay");
      ov.innerHTML = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(79,156,249,.1)" stroke="#4f9cf9" stroke-dasharray="4 3"/>` + ov.innerHTML;
    },

    onUp(e) {
      const st = store();
      if (this.panning) {
        this.panning = null;
        document.getElementById("canvas").classList.remove("panning");
        return;
      }
      if (this.drag) {
        if (this.drag.mode === "move" && this.drag.moved) st.pushHistory();
        if (this.drag.mode === "resize") st.pushHistory();
        if (this.drag.mode === "rotate") st.pushHistory();
        if (this.drag.mode === "marquee") {
          const [x0, y0] = FP.render.screenToWorld(Math.min(this.drag.sx, this.drag.ex), Math.min(this.drag.sy, this.drag.ey));
          const [x1, y1] = FP.render.screenToWorld(Math.max(this.drag.sx, this.drag.ex), Math.max(this.drag.sy, this.drag.ey));
          const ids = st.items.filter(it => it.x >= x0 - it.w / 2 && it.x <= x1 + it.w / 2 && it.y >= y0 - it.h / 2 && it.y <= y1 + it.h / 2).map(i => i.id);
          st.select(e.shiftKey ? [...new Set([...st.selected, ...ids])] : ids);
        }
        this.drag = null;
        FP.render.render();
      }
    },

    onWheel(e) {
      e.preventDefault();
      const st = store();
      const [sx, sy] = this.svgPos(e);
      const [wx, wy] = FP.render.screenToWorld(sx, sy);
      const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      st.view.scale = Math.min(200, Math.max(0.5, st.view.scale * f));
      st.view.x = sx - wx * st.view.scale;
      st.view.y = sy - wy * st.view.scale;
      FP.render.render();
    },

    onKey(e) {
      if (e.target.matches("input, textarea, select")) return;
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
