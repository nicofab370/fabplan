/* FabPlan — outils et interactions (souris, clavier, glisser-déposer). */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, V = FP.view;
  const $ = id => document.getElementById(id);
  const esc = FP.esc;
  const SNAP_PX = 10;
  const ORTHO_DEG = 8;  // tolérance des alignements prioritaires 0/90/180/270°
  const ROT_DEG = 5;    // tolérance d'accroche de la rotation sur 0/90/180/270°

  const T = (FP.tools = {
    tool: "select",
    drawType: null,     // type de tracé en cours
    pts: [],            // sommets du tracé en cours
    drag: null,
    space: false,
    clipboard: null,
    mouse: [0, 0],

    init() {
      const svg = V.svg;
      svg.addEventListener("pointerdown", e => this.down(e));
      svg.addEventListener("pointermove", e => this.move(e));
      svg.addEventListener("pointerup", e => this.up(e));
      svg.addEventListener("pointercancel", e => this.up(e));
      svg.addEventListener("dblclick", e => { if (this.tool === "draw") { e.preventDefault(); this.finish(); } else this.dbl(e); });
      svg.addEventListener("wheel", e => { e.preventDefault(); const [sx, sy] = this.pos(e); V.zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))); }, { passive: false });
      svg.addEventListener("contextmenu", e => { e.preventDefault(); if (this.tool === "draw") this.finish(); });
      window.addEventListener("keydown", e => this.key(e));
      S.on(w => { if (this.rotOpen && w !== "soft" && !(document.activeElement && /^rot-/.test(document.activeElement.id))) this.rotBar(true); });
      window.addEventListener("keyup", e => { if (e.code === "Space") { this.space = false; svg.classList.remove("grab"); } });
      // glisser-déposer depuis la bibliothèque ou des fichiers
      const stage = $("stage");
      stage.addEventListener("dragover", e => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
      stage.addEventListener("drop", e => this.drop(e));
    },

    capture(e) { try { V.svg.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ } },
    pos(e) { const r = V.svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; },
    gridSnap(p) { const k = 0.5; return [Math.round(p[0] / k) * k, Math.round(p[1] / k) * k]; },

    /* accroche aux points remarquables (sommets, coins, milieux, centres), sinon grille */
    snapPoint(w, exclude, noGrid) {
      if (!V.opts.snap) return { p: w, how: null };
      let best = null, bd = SNAP_PX / V.s;
      S.doc.items.forEach(it => {
        if (!S.visible(it) || (exclude && exclude.includes(it.id))) return;
        const o = G.outline(it);
        const cand = o.pts.slice();
        if (!it.pts) { cand.push([it.x, it.y]); G.segs(o.pts, true).forEach(([a, b]) => cand.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])); }
        cand.forEach(c => { const d = G.dist(c, w); if (d < bd) { bd = d; best = c; } });
      });
      if (best) return { p: best.slice(), how: "obj" };
      // coins des bâtiments / clôtures d'un import OSM figé
      const geoms = S.doc.backgrounds.filter(b => b.geom && !b.hidden && !b.nosnap);
      geoms.forEach(b => b.geom.forEach(g => g.pts.forEach(c => { const q = FP.bg.snapPt(b, c), d = G.dist(q, w); if (d < bd) { bd = d; best = q; } })));
      if (best) return { p: best, how: "obj" };
      // accroche sur les bords des objets
      let edge = null; bd = (SNAP_PX * 0.7) / V.s;
      S.doc.items.forEach(it => {
        if (!S.visible(it) || (exclude && exclude.includes(it.id))) return;
        const o = G.outline(it);
        G.segs(o.pts, o.closed).forEach(([a, b]) => { const q = G.projSeg(w, a, b), d = G.dist(q, w); if (d < bd) { bd = d; edge = q; } });
      });
      geoms.forEach(b => b.geom.forEach(g => G.segs(g.pts, g.closed).forEach(([a, c]) => { const q = G.projSeg(w, FP.bg.snapPt(b, a), FP.bg.snapPt(b, c)), d = G.dist(q, w); if (d < bd) { bd = d; edge = q; } })));
      if (edge) return { p: edge, how: "edge" };
      return { p: noGrid ? w : this.gridSnap(w), how: "grid" };
    },

    setTool(t, drawType) {
      if (this.tool === "draw" && this.pts.length) this.cancelDraw();
      this.tool = t;
      this.drawType = drawType || null;
      this.pts = [];
      this.calib = null;
      if (t !== "fit3" && this.fit) { this.fit3Dim(false); this.fit = null; }
      document.querySelectorAll("[data-tool]").forEach(b => b.classList.toggle("on", b.dataset.tool === t || (t === "draw" && drawType === "dim" && b.dataset.tool === "measure")));
      V.svg.classList.toggle("crosshair", t !== "select" && t !== "pan" && t !== "bgmove");
      document.querySelectorAll(".lib-item").forEach(n => n.classList.toggle("on", t === "free" && n.dataset.type === drawType));
      V.svg.classList.toggle("grab", t === "pan" || t === "bgmove");
      V.overlay = "";
      if (t !== "bgmove") this.bgBar(null);
      this.hint();
      V.render();
      document.querySelectorAll(".lib-item").forEach(n => n.classList.toggle("on", t === "draw" && n.dataset.type === drawType));
    },
    hint(txt) {
      const h = $("hint");
      let m = txt;
      if (!m) {
        if (this.tool === "draw") {
          const d = FP.catalog.get(this.drawType);
          m = d.kind === "dim" ? "📏 Cliquez 2 points (accroche aux coins/bords des objets) — la cote reste sur le plan. Échap pour quitter."
            : `✏️ ${d.name} : cliquez les points du tracé · double-clic / Entrée / clic droit = terminer · clic sur le 1er point = fermer · 0/90/180/270° prioritaires (Alt = libre) · Maj = angles 15° · Retour arrière = annuler le dernier point · Échap = annuler`;
        } else if (this.tool === "text") m = "T Cliquez sur le plan pour poser un texte.";
        else if (this.tool === "calib") m = "📐 Calibrage du fond : cliquez 2 points dont vous connaissez la distance réelle.";
        else if (this.tool === "align") m = "🧭 Cliquez 2 points le long d'une rue, d'une façade ou d'une clôture : la carte tourne pour que ce trait suive la grille. Échap = annuler.";
        else if (this.tool === "fit3" && this.fit) m = this.fit3Hint();
        else if (this.tool === "pan") m = "✋ Glissez pour déplacer la vue.";
      }
      h.textContent = m || "";
      h.classList.toggle("hidden", !m);
    },

    /* ---------- souris ---------- */
    /* deux doigts : zoom (pincer) + déplacement de la vue ; annule le geste en cours du 1er doigt */
    touch(e, phase) {
      if (e.pointerType !== "touch") return false;
      const T = (this.touches = this.touches || new Map());
      if (phase === "down") T.set(e.pointerId, this.pos(e));
      else if (phase === "move" && T.has(e.pointerId)) T.set(e.pointerId, this.pos(e));
      else if (phase === "up") T.delete(e.pointerId);
      const pts = [...T.values()];
      const geo = () => ({ d: Math.max(1, G.dist(pts[0], pts[1])), m: [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] });
      if (phase === "down" && pts.length === 2) {
        if (this.drag && this.drag.kind === "move") { this.drag.orig.forEach(o => { const it = S.item(o.id); if (it) Object.assign(it, o); }); V.render(); } // déplacement du 1er doigt annulé
        if (this.tool === "draw" && this.pts.length) this.pts.pop(); // le 1er doigt a posé un point par erreur
        this.drag = { kind: "pinch", ...geo() };
        this.capture(e);
        return true;
      }
      if (this.drag && this.drag.kind === "pinch") {
        if (phase === "move" && pts.length === 2) {
          const g = geo(), p = this.drag;
          V.x += g.m[0] - p.m[0]; V.y += g.m[1] - p.m[1];
          V.zoomAt(g.m[0], g.m[1], g.d / p.d);
          this.drag = { kind: "pinch", ...g };
        }
        if (phase === "up" && pts.length < 2) this.drag = null;
        return true;
      }
      return false;
    },
    down(e) {
      V.svg.focus({ preventScroll: true });
      if (this.touch(e, "down")) return;
      const [sx, sy] = this.pos(e);
      const w = V.toWorld(sx, sy);
      // clic droit ou Alt+clic sur un sommet d'un polygone / tracé sélectionné : suppression du point
      const vh = e.target && e.target.closest && e.target.closest('.hdl[data-h="vertex"]');
      if (vh && (e.button === 2 || (e.button === 0 && e.altKey)) && S.sel.length === 1 && this.tool === "select") { e.preventDefault(); this.removeVertex(S.selected()[0], +vh.dataset.i); return; }
      if (e.button === 0) this.hotV = null;
      if (e.button === 1 || this.space || this.tool === "pan" || (e.button === 2 && this.tool === "select")) {
        this.drag = { kind: "pan", sx, sy, x: V.x, y: V.y };
        this.capture(e);
        return;
      }
      if (e.button !== 0) return;
      if (this.tool === "draw") { this.addPoint(w, e); return; }
      if (this.tool === "free") { this.capture(e); this.drag = { kind: "free", pts: [w] }; return; }
      if (this.tool === "text") { S.add("text", ...this.gridSnap(w)); this.setTool("select"); FP.ui.focusProp("texte"); return; }
      if (this.tool === "calib") { this.calibClick(this.snapPoint(w, null, true).p); return; }
      if (this.tool === "align") { this.alignClick(this.snapPoint(w, null, true).p); return; }
      if (this.tool === "fit3") { this.fit3Click(this.snapPoint(w, null, true).p); return; }
      if (this.tool === "bgmove") {
        const bg = FP.bg.get(this.bgId);
        if (!bg) return;
        this.capture(e);
        const h = e.target.closest && e.target.closest(".hdl");
        if (h && h.dataset.h === "bgscale" && bg.kind === "image") {
          const cs = this.bgCorners(bg), i = +h.dataset.i;
          this.drag = { kind: "bgscale", bg, anchor: cs[(i + 2) % 4], corner: cs[i], o: { x: bg.x, y: bg.y, w: bg.w, h: bg.h } };
        } else if (h && h.dataset.h === "bgrot" && bg.kind === "image") {
          this.drag = { kind: "bgrot", bg, a0: Math.atan2(w[1] - bg.y, w[0] - bg.x), r0: bg.rot || 0 };
        } else this.drag = { kind: "bgmove", bg, start: w, x: bg.kind === "image" ? bg.x : bg.ox || 0, y: bg.kind === "image" ? bg.y : bg.oy || 0, moved: true };
        return;
      }

      this.capture(e);
      const t = e.target;
      const hdl = t.closest && t.closest(".hdl");
      const sel = S.selected();
      if (hdl && sel.length === 1) {
        const it = sel[0];
        this.drag = { kind: hdl.dataset.h, i: +hdl.dataset.i, id: it.id, orig: JSON.parse(JSON.stringify(it)) };
        if (hdl.dataset.h === "vertex") { this.hotV = { id: it.id, i: +hdl.dataset.i }; FP.ui.msg("Point sélectionné : Suppr pour le supprimer (ou clic droit / Alt+clic sur un point)"); }
        if (hdl.dataset.h === "mid") { it.pts.splice(this.drag.i + 1, 0, w); this.drag.kind = "vertex"; this.drag.i += 1; }
        return;
      }
      const card = t.closest && t.closest(".card");
      if (card) {
        const it = S.item(card.dataset.card);
        if (it) { S.select([it.id]); this.drag = { kind: "card", id: it.id, start: w, dx: it.card.dx, dy: it.card.dy }; }
        return;
      }
      // texte d'un élément déjà sélectionné : on le déplace (décalage mémorisé dans it.lbl)
      if (sel.length === 1 && !S.locked(sel[0]) && !e.shiftKey && document.elementsFromPoint) {
        const it = sel[0], txt = document.elementsFromPoint(e.clientX, e.clientY).find(el => el.tagName === "text" && el.closest(`.it[data-id="${it.id}"]`));
        if (txt) { this.capture(e); this.drag = { kind: "label", id: it.id, start: w, dx: (it.lbl && it.lbl.dx) || 0, dy: (it.lbl && it.lbl.dy) || 0 }; return; }
      }
      const g = t.closest && t.closest(".it");
      if (g) {
        const id = g.dataset.id;
        if (e.shiftKey || e.ctrlKey || e.metaKey) { S.select(S.sel.includes(id) ? S.sel.filter(x => x !== id) : S.sel.concat(id)); return; }
        if (!S.sel.includes(id)) S.select(S.groupMembers(id)); // un clic sur un objet groupé sélectionne tout le groupe
        const items = S.selected().filter(it => !S.locked(it));
        if (!items.length) return;
        if (e.altKey) { S.duplicate(items.map(i => i.id)); }
        this.drag = { kind: "move", start: w, orig: S.selected().map(it => JSON.parse(JSON.stringify(it))), moved: false };
        return;
      }
      if (!e.shiftKey) S.select([]);
      this.drag = { kind: "marquee", sx, sy, ex: sx, ey: sy, add: e.shiftKey };
    },

    move(e) {
      if (this.touch(e, "move")) return;
      const [sx, sy] = this.pos(e);
      const w = V.toWorld(sx, sy);
      this.mouse = w;
      $("st-pos").textContent = `x ${G.fmt(w[0])} m · y ${G.fmt(w[1])} m`;
      if (this.tool === "draw" || this.tool === "calib" || this.tool === "align") { this.preview(w, e); if (!this.drag) return; }
      if (this.tool === "fit3") { this.fit3Preview(w); if (!this.drag) return; }
      const d = this.drag;
      if (!d) return;
      if (d.kind === "pan") { V.x = d.x + sx - d.sx; V.y = d.y + sy - d.sy; V.render(); return; }
      if (d.kind === "free") {
        if (G.dist(d.pts[d.pts.length - 1], w) * V.s > 3) d.pts.push(w);
        const sp = d.pts.map(p => V.toScreen(p[0], p[1]));
        V.overlay = `<path d="${sp.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("")}" fill="none" stroke="#7c3aed" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
        V.render(); return;
      }
      if (d.kind === "marquee") {
        d.ex = sx; d.ey = sy;
        V.overlay = `<rect x="${Math.min(d.sx, d.ex)}" y="${Math.min(d.sy, d.ey)}" width="${Math.abs(d.ex - d.sx)}" height="${Math.abs(d.ey - d.sy)}" fill="rgba(14,165,233,.08)" stroke="#0ea5e9" stroke-dasharray="4 3"/>`;
        V.render(); return;
      }
      const it = d.id && S.item(d.id);
      if (d.kind === "move") {
        let dx = w[0] - d.start[0], dy = w[1] - d.start[1];
        if (Math.hypot(dx, dy) * V.s < 2 && !d.moved) return;
        d.moved = true;
        // le point de référence du 1er objet s'accroche (objets voisins, puis grille)
        const o0 = d.orig[0];
        const ref = o0.pts ? o0.pts[0] : [o0.x, o0.y];
        if (!e.altKey && V.opts.snap) {
          const sn = this.snapPoint([ref[0] + dx, ref[1] + dy], d.orig.map(o => o.id));
          dx = sn.p[0] - ref[0]; dy = sn.p[1] - ref[1];
        }
        d.orig.forEach(o => {
          const cur = S.item(o.id);
          if (!cur) return;
          if (o.pts) cur.pts = o.pts.map(p => [p[0] + dx, p[1] + dy]); else { cur.x = o.x + dx; cur.y = o.y + dy; }
        });
        if (d.orig.length === 1 && !e.altKey) this.wallSnap(S.item(d.orig[0].id));
        V.render(); FP.ui.refreshSoft(); return;
      }
      if (d.kind === "bgmove") {
        const nx = d.x + w[0] - d.start[0], ny = d.y + w[1] - d.start[1];
        if (d.bg.kind === "image") { d.bg.x = nx; d.bg.y = ny; } else { d.bg.ox = nx; d.bg.oy = ny; }
        V.render(); this.bgBar(d.bg, true); return;
      }
      if (d.kind === "bgscale") {
        // projection sur la diagonale : homothétie centrée sur le coin opposé, proportions conservées
        const A = d.anchor, C = d.corner, vx = C[0] - A[0], vy = C[1] - A[1], L2 = vx * vx + vy * vy || 1;
        const f = Math.max(0.01, ((w[0] - A[0]) * vx + (w[1] - A[1]) * vy) / L2);
        Object.assign(d.bg, { w: d.o.w * f, h: d.o.h * f, x: A[0] + (d.o.x - A[0]) * f, y: A[1] + (d.o.y - A[1]) * f });
        d.moved = true; V.render(); this.bgBar(d.bg, true); return;
      }
      if (d.kind === "bgrot") {
        let a = d.r0 + ((Math.atan2(w[1] - d.bg.y, w[0] - d.bg.x) - d.a0) * 180) / Math.PI;
        a = e.altKey ? Math.round(a * 10) / 10 : e.shiftKey ? Math.round(a / 15) * 15 : (Math.abs(a - Math.round(a / 90) * 90) <= ROT_DEG ? Math.round(a / 90) * 90 : Math.round(a * 10) / 10);
        d.bg.rot = ((a % 360) + 540) % 360 - 180;
        d.moved = true; V.render(); this.bgBar(d.bg, true); return;
      }
      if (!it) return;
      if (d.kind === "vertex") {
        let p = this.snapPoint(w, [it.id]).p;
        if (e.shiftKey && it.pts.length > 1) { const prev = it.pts[d.i - 1] || it.pts[d.i + 1]; p = this.constrain(prev, p); }
        else if (it.pts.length > 1 && !e.altKey) {
          const n = it.pts.length, prev = d.i > 0 ? it.pts[d.i - 1] : it.closed ? it.pts[n - 1] : null, next = d.i < n - 1 ? it.pts[d.i + 1] : it.closed ? it.pts[0] : null;
          const o = this.ortho([prev, next], p, w); if (o) p = o.p;
          const tr = this.track(o || { p, how: null }, w, it.pts.filter((q, j) => j !== d.i && q !== prev && q !== next), [it.id]); if (tr) p = tr.p;
          // truss : le coin au sommet précédent (ou suivant pour le 1er point) reste un coin du catalogue
          if (FP.truss && FP.truss.isTruss(it) && n >= 3) {
            const [a2, b2] = d.i >= 2 ? [it.pts[d.i - 2], it.pts[d.i - 1]] : d.i === 0 ? [it.pts[2], it.pts[1]] : [null, null];
            if (a2) { const t = this.trussTurn(a2, b2, p); if (!t.ok) p = t.p; }
          }
        }
        const bd = FP.catalog.get(it.type);
        if (bd && bd.kind === "barrier" && it.pts.length > 1) {
          const n = it.pts.length, prev = d.i > 0 ? it.pts[d.i - 1] : it.closed ? it.pts[n - 1] : null, next = d.i < n - 1 ? it.pts[d.i + 1] : it.closed ? it.pts[0] : null;
          // 2 voisins : les deux segments restent en éléments entiers ; 1 voisin : celui-là
          if (!e.altKey) p = prev && next ? FP.catalog.fitVertex(prev, next, p, FP.catalog.modOf(it)) : FP.catalog.fitPanels([prev || next, p], FP.catalog.modOf(it))[1];
          else if (!it.props.chevauchement) { it.props.chevauchement = true; FP.ui.msg("Chevauchement manuel activé pour ce tracé"); }
        }
        it.pts[d.i] = p;
        d.moved = true; V.render(); FP.ui.refreshSoft(); return;
      }
      if (d.kind === "corner") {
        const o = d.orig;
        const opp = G.outline(o).pts[(d.i + 2) % 4];
        let p = (V.opts.snap && !e.altKey && !(o.rot % 90)) ? this.snapPoint(w, [o.id]).p : w;
        const pl = G.toLocal(p, o), fl = G.toLocal(opp, o);
        let nw = Math.max(0.1, Math.abs(pl[0] - fl[0])), nh = Math.max(0.1, Math.abs(pl[1] - fl[1]));
        if (e.shiftKey) { const k = Math.max(nw / o.w, nh / o.h); nw = o.w * k; nh = o.h * k; }
        const sx2 = pl[0] >= fl[0] ? 1 : -1, sy2 = pl[1] >= fl[1] ? 1 : -1;
        const cl = [fl[0] + (sx2 * nw) / 2, fl[1] + (sy2 * nh) / 2];
        const cw = G.rotate([o.x + cl[0], o.y + cl[1]], [o.x, o.y], o.rot || 0);
        Object.assign(it, { w: +nw.toFixed(3), h: +nh.toFixed(3), x: cw[0], y: cw[1] });
        if (FP.catalog.get(it.type).auto) {
          // gradin / tables : on ajoute ou retire des sièges, rangs, tables — jamais de siège déformé
          FP.catalog.fitToSize(it, nw, nh);
          const cl2 = [fl[0] + (sx2 * it.w) / 2, fl[1] + (sy2 * it.h) / 2], c2 = G.rotate([o.x + cl2[0], o.y + cl2[1]], [o.x, o.y], o.rot || 0);
          it.x = c2[0]; it.y = c2[1];
        }
        d.moved = true; V.render(); FP.ui.refreshSoft(); return;
      }
      if (d.kind === "rotate") {
        let a = (Math.atan2(w[1] - it.y, w[0] - it.x) * 180) / Math.PI + 90;
        a = e.altKey ? Math.round(a * 2) / 2 : this.snapRot(a, e.shiftKey);
        it.rot = ((a % 360) + 360) % 360;
        d.moved = true; V.render(); FP.ui.refreshSoft(); return;
      }
      if (d.kind === "label") {
        it.lbl = { dx: +(d.dx + w[0] - d.start[0]).toFixed(2), dy: +(d.dy + w[1] - d.start[1]).toFixed(2) };
        d.moved = true; V.render(); return;
      }
      if (d.kind === "card") {
        it.card.dx = d.dx + w[0] - d.start[0]; it.card.dy = d.dy + w[1] - d.start[1];
        d.moved = true; V.render();
      }
    },

    up(e) {
      if (this.touch(e, "up")) return;
      const d = this.drag;
      this.drag = null;
      if (!d) return;
      if (d.kind === "marquee") {
        V.overlay = "";
        const a = V.toWorld(Math.min(d.sx, d.ex), Math.min(d.sy, d.ey)), b = V.toWorld(Math.max(d.sx, d.ex), Math.max(d.sy, d.ey));
        if (Math.abs(d.ex - d.sx) > 3 || Math.abs(d.ey - d.sy) > 3) {
          // fenêtre : objets entièrement inclus ; de droite à gauche : objets touchés (comme en CAO)
          const crossing = d.ex < d.sx;
          const ids = S.doc.items.filter(it => S.visible(it) && !S.locked(it)).filter(it => {
            const bb = G.itemBBox(it);
            return crossing ? !(bb.x1 < a[0] || bb.x0 > b[0] || bb.y1 < a[1] || bb.y0 > b[1]) : bb.x0 >= a[0] && bb.x1 <= b[0] && bb.y0 >= a[1] && bb.y1 <= b[1];
          }).map(i => i.id);
          S.select(d.add ? [...new Set(S.sel.concat(ids))] : ids);
        }
        V.render(); return;
      }
      if (d.kind === "pan") return;
      if (d.kind === "free") {
        V.overlay = "";
        const pts = G.simplify ? G.simplify(d.pts, 1.5 / V.s) : d.pts;
        if (pts.length >= 2) { const it = S.addPath(this.drawType, pts, false); S.select([it.id]); }
        V.render(); return;
      }
      if (d.moved || d.kind === "vertex") S.commit();
    },

    dbl(e) {
      if (S.readonly) return;
      // double-clic sur un objet : ouvre l'onglet propriétés et la carte
      const g = e.target.closest && e.target.closest(".it");
      if (g) { FP.ui.tab("props"); return; }
      if (this.tool !== "select") return;
      const w = V.toWorld(...this.pos(e));
      const bg = S.doc.backgrounds.slice().reverse().find(b => b.kind === "image" && !b.hidden && G.inside(this.bgLocal(b, w), [[-b.w / 2, -b.h / 2], [b.w / 2, -b.h / 2], [b.w / 2, b.h / 2], [-b.w / 2, b.h / 2]]));
      if (bg) this.startBgEdit(bg.id);
    },

    /* alignements prioritaires 0°/90°/180°/270° : si la direction (curseur brut) depuis un point de référence
       est à moins de ORTHO_DEG d'un axe, le point s'aligne sur cet axe — même s'il était accroché à un objet ou à la grille
       (on garde alors l'autre coordonnée de l'accroche). Avec 2 références (sommet entre 2 voisins) : X de l'un, Y de l'autre. */
    ortho(refs, p, raw) {
      const tol = Math.tan((ORTHO_DEG * Math.PI) / 180), q = p.slice();
      let lx = false, ly = false;
      refs.forEach(a => {
        if (!a) return;
        const dx = raw[0] - a[0], dy = raw[1] - a[1];
        if (Math.hypot(dx, dy) * V.s < 8) return;
        if (!ly && Math.abs(dy) <= Math.abs(dx) * tol) { q[1] = a[1]; ly = true; }
        else if (!lx && Math.abs(dx) <= Math.abs(dy) * tol) { q[0] = a[0]; lx = true; }
      });
      return lx || ly ? { p: q, how: "ortho", lx, ly } : null;
    },
    /* repérage « en face » : le point s'aligne (même X ou même Y) sur un sommet déjà posé du tracé ou sur un coin
       d'un objet voisin, à SNAP_PX près à l'écran → carrés et rectangles faciles. own = points du tracé (prioritaires). */
    track(sn, raw, own, exclude) {
      const tol = SNAP_PX / V.s, q = sn.p.slice(), guides = [];
      let lx = !!sn.lx, ly = !!sn.ly;
      const objs = [];
      if (V.opts.snap) S.doc.items.forEach(it => {
        if (!S.visible(it) || (exclude && exclude.includes(it.id))) return;
        const o = G.outline(it); (it.pts ? o.pts : o.pts.concat([[it.x, it.y]])).forEach(c => objs.push(c));
      });
      const gr = this.gridSnap(raw);
      const pick = (k, list, lim) => { let best = null, bd = lim == null ? tol : Math.min(tol, lim); list.forEach(c => { const d = Math.abs(c[k] - raw[k]); if (d < bd - 1e-9) { bd = d; best = c; } }); return best; };
      [[0, "lx"], [1, "ly"]].forEach(([k, f]) => {
        if (f === "lx" ? lx : ly) return;
        // objets voisins : seulement s'ils sont plus près que la ligne de grille (un clic sur la grille reste sur la grille)
        const c = pick(k, own) || pick(k, objs, V.opts.snap ? Math.abs(gr[k] - raw[k]) : null);
        if (!c) return;
        q[k] = c[k]; guides.push([c, null, k]);
        if (f === "lx") lx = true; else ly = true;
      });
      if (!guides.length) return null;
      guides.forEach(g => { g[1] = q; });
      return { p: q, how: sn.how === "ortho" || sn.how === "obj" ? sn.how : "track", lx, ly, guides };
    },
    /* rotation : 0/90/180/270° prioritaires (à ±ROT_DEG), Maj = pas de 15° */
    snapRot(a, shift) {
      if (shift) return Math.round(a / 15) * 15;
      const k = Math.round(a / 90) * 90;
      return Math.abs(a - k) <= ROT_DEG ? k + 0 : Math.round(a * 2) / 2;
    },

    /* supprime le sommet i d'un polygone ou d'un tracé (au moins 3 points si fermé, 2 sinon) */
    removeVertex(it, i) {
      if (!it || !it.pts || !(i >= 0 && i < it.pts.length)) return false;
      if (S.locked && S.locked(it)) { FP.ui.msg("Élément verrouillé"); return false; }
      const d = FP.catalog.get(it.type), min = Math.max(it.closed ? 3 : 2, (d && d.minPts) || 2);
      if (it.pts.length <= min) { FP.ui.msg(`Impossible : il faut au moins ${min} points`); return false; }
      it.pts.splice(i, 1);
      if (d && d.kind === "truss" && FP.truss.fitLine) it.pts = FP.truss.fitLine(it.pts, !!it.closed, Object.assign({}, d.defaults, it.props));
      this.hotV = null;
      S.commit();
      FP.ui.msg(`Point supprimé (${it.pts.length} restants)`);
      return true;
    },

    /* truss : déviation entre le segment a→b et b→p ramenée à un coin du catalogue (angle intérieur ∈ FP.truss.ANG2) */
    trussTurn(a, b, p) {
      const L = G.dist(b, p), a0 = Math.atan2(b[1] - a[1], b[0] - a[0]), a1 = Math.atan2(p[1] - b[1], p[0] - b[0]);
      let dev = ((((a1 - a0) * 180) / Math.PI + 540) % 360) - 180;
      const allowed = [].concat(...FP.truss.ANG2.map(x => [180 - x, x - 180]));
      const k = allowed.reduce((m, x) => (Math.abs(x - dev) < Math.abs(m - dev) ? x : m), allowed[0]);
      const ok = Math.abs(k - dev) < 0.5, r = a0 + (k * Math.PI) / 180;
      return { p: ok ? p : [b[0] + L * Math.cos(r), b[1] + L * Math.sin(r)], ok, dev: k };
    },

    /* ---------- tracés ---------- */
    constrain(a, p) {
      const L = G.dist(a, p);
      const ang = Math.round(Math.atan2(p[1] - a[1], p[0] - a[0]) / (Math.PI / 12)) * (Math.PI / 12);
      return [a[0] + L * Math.cos(ang), a[1] + L * Math.sin(ang)];
    },
    nextPoint(w, e) {
      let sn = this.snapPoint(w);
      let p = sn.p;
      if (e && e.shiftKey && this.pts.length) { p = this.constrain(this.pts[this.pts.length - 1], w); sn = { p, how: "angle" }; }
      else if (this.pts.length && !(e && e.altKey)) {
        sn = this.ortho([this.pts[this.pts.length - 1]], sn.p, w) || sn;
        // repérage sur les points en face (sauf si le curseur est déjà sur un sommet d'objet)
        if (sn.how !== "obj") sn = this.track(sn, w, this.pts.slice(0, -1).reverse()) || sn;
      }
      // barrières : longueurs en éléments ENTIERS (Heras 3,5 m…) ; Alt = longueur libre -> chevauchement manuel
      const d = this.tool === "draw" && FP.catalog.get(this.drawType);
      if (d && d.kind === "barrier" && this.pts.length && !(e && e.altKey)) {
        const last = this.pts[this.pts.length - 1];
        // moins d'un demi-élément : pas de nouveau point (évite un panneau parasite au double-clic)
        sn = G.dist(last, sn.p) < d.module / 2 ? { p: last.slice(), how: "panel" } : { p: FP.catalog.fitPanels([last, sn.p], d.module)[1], how: sn.how === "angle" || sn.how === "ortho" ? sn.how : "panel" };
      }
      // truss : segment = cube + éléments entiers (Alt = longueur libre)
      if (d && d.kind === "truss" && this.pts.length && !(e && e.altKey)) {
        const last = this.pts[this.pts.length - 1];
        // coins : le changement de direction se cale sur un angle de coin du catalogue (45/60/90/120/135/180°) ;
        // l'alignement 0/90/180/270° est gardé s'il donne lui aussi un coin du catalogue
        if (this.pts.length >= 2) {
          const prev = this.pts[this.pts.length - 2], t = this.trussTurn(prev, last, sn.p);
          if (!(sn.how === "ortho" && t.ok)) sn = { p: this.trussTurn(prev, last, w).p, how: "corner" };
        }
        sn = G.dist(last, sn.p) < 0.3 ? { p: last.slice(), how: "panel" } : { p: FP.truss.snapSeg(this.drawType, last, sn.p, null, this.pts[this.pts.length - 2]), how: ["angle", "ortho", "corner"].includes(sn.how) ? sn.how : "panel" };
      }
      return sn;
    },
    addPoint(w, e) {
      const d = FP.catalog.get(this.drawType);
      const sn = this.nextPoint(w, e);
      if (d.kind === "barrier" && e && e.altKey && this.pts.length) this.freeLen = true;
      // fermeture en cliquant sur le premier point
      if (this.pts.length >= 3 && G.dist(this.pts[0], w) * V.s < 12 && d.kind !== "dim" && d.kind !== "cable") { this.finish(true); return; }
      const last = this.pts[this.pts.length - 1];
      if (last && G.dist(last, sn.p) < 1e-6) return;
      this.pts.push(sn.p);
      if (d.kind === "truss") { if (e && e.altKey) this.freeLen = true; else if (!this.freeLen) this.pts = FP.truss.fitLine(this.pts, false, d.defaults); } // le sommet précédent devient un coin à branches
      if (d.maxPts && this.pts.length >= d.maxPts) this.finish();
      else this.preview(w, e);
    },
    finish(close) {
      const d = FP.catalog.get(this.drawType);
      if (!d) return;
      let pts = this.pts.slice();
      this.pts = [];
      V.overlay = "";
      const free = this.freeLen; this.freeLen = false;
      if (d.kind === "truss" && !free && pts.length >= 2) pts = FP.truss.fitLine(pts, !!close, d.defaults);
      if (pts.length >= (d.minPts || 2)) {
        const it = S.addPath(this.drawType, pts, close, d.kind === "barrier" && free ? { chevauchement: true } : undefined);
        FP.ui.msg(`${d.name} : ${FP.catalog.summary(it)}`);
        if (d.kind !== "dim") { this.setTool("select"); S.select([it.id]); return; }
      }
      V.render();
    },
    cancelDraw() { this.pts = []; V.overlay = ""; V.render(); },
    preview(w, e) {
      const cal = this.tool === "calib" || this.tool === "align";
      const d = cal ? { kind: "dim", name: "Calibrage", color: this.tool === "align" ? "#0ea5e9" : undefined } : FP.catalog.get(this.drawType);
      const pts = cal ? (this.calib || []) : this.pts;
      const sn = cal ? this.snapPoint(w, null, true) : this.nextPoint(w, e);
      const all = pts.concat([sn.p]);
      const sp = all.map(p => V.toScreen(p[0], p[1]));
      let o = "";
      if (sp.length > 1) {
        o += `<path d="${sp.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join("")}" fill="none" stroke="${d.color || "#f59e0b"}" stroke-width="2.5" stroke-dasharray="7 4"/>`;
        const a = all[all.length - 2], b = all[all.length - 1];
        const L = G.dist(a, b), tot = G.length(all, false);
        let info = `${G.fmt(L)} m`;
        if (d.kind === "barrier") {
          const mod = d.module;
          const q = FP.catalog.quantities({ type: d.type, pts: all, closed: false, props: { module: mod } });
          info += ` = ${Math.max(1, Math.ceil(L / mod - 0.005))} × ${G.fmt(mod)} m · total ${q.units} ${d.unit}` + (q.overlaps.length ? " · ⚠ chevauchement" : "") + (e && e.altKey ? "" : " · Alt = libre");
        } else if (d.kind === "truss") {
          const q = FP.catalog.quantities({ type: d.type, pts: all, closed: false, props: Object.assign({}, d.defaults) });
          if (all.length >= 3) { const t = this.trussTurn(all[all.length - 3], a, b), ia = Math.round(180 - Math.abs(t.dev)); info += t.ok ? (ia < 180 ? ` · coin ${ia}° ✔` : " · droit ✔") : " · ⚠ coin hors catalogue"; }
          info += ` · ${q.pieces} éléments + ${q.cubes} cubes` + (q.short > 0.004 ? ` · ⚠ manque ${G.fmt(q.short)} m` : "") + (e && e.altKey ? "" : " · Alt = libre");
        } else if (all.length > 2) info += ` · total ${G.fmt(tot, 1)} m`;
        if ((d.kind === "zone" || d.kind === "fill") && all.length > 2) info += ` · ${G.fmt(G.area(all), 0)} m²`;
        const ang = ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 360) % 360;
        info += ` · ${G.fmt(ang, 1)}°`;
        const m = sp[sp.length - 1];
        o += `<g transform="translate(${m[0] + 14},${m[1] + 18})"><rect x="-4" y="-13" width="${info.length * 6.6 + 8}" height="18" rx="4" fill="#0f172a" opacity=".9"/><text x="0" y="0" class="hudtxt">${FP.esc(info)}</text></g>`;
      }
      sp.slice(0, -1).forEach((p, i) => { o += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === 0 && pts.length >= 3 ? 7 : 4}" fill="#fff" stroke="${d.color || "#f59e0b"}" stroke-width="2"/>`; });
      const last = sp[sp.length - 1];
      if (sn.how === "obj" || sn.how === "edge") o += `<rect x="${last[0] - 6}" y="${last[1] - 6}" width="12" height="12" fill="none" stroke="#16a34a" stroke-width="2" transform="rotate(${sn.how === "edge" ? 45 : 0} ${last[0]} ${last[1]})"/>`;
      else o += `<circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${d.color || "#f59e0b"}"/>`;
      // guides de repérage (pointillés bleus jusqu'au point en face)
      (sn.guides || []).forEach(([c]) => { const g = V.toScreen(c[0], c[1]); o += `<line x1="${g[0]}" y1="${g[1]}" x2="${last[0]}" y2="${last[1]}" stroke="#0ea5e9" stroke-width="1" stroke-dasharray="3 3"/><circle cx="${g[0]}" cy="${g[1]}" r="3" fill="none" stroke="#0ea5e9"/>`; });
      // repère d'alignement orthogonal (ligne pointillée violette jusqu'au point précédent)
      if (sn.how === "ortho" && sp.length > 1) { const pv = sp[sp.length - 2]; o += `<line x1="${pv[0]}" y1="${pv[1]}" x2="${last[0]}" y2="${last[1]}" stroke="#7c3aed" stroke-width="1" stroke-dasharray="2 3"/><text x="${last[0] + 8}" y="${last[1] - 8}" fill="#7c3aed" font-size="12" font-weight="700">${sn.lx ? "⟂" : "∥"}</text>`; }
      V.overlay = o;
      V.render();
    },

    /* ---------- ajustement du fond importé : déplacer / redimensionner / tourner ---------- */
    bgCorners(bg) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => G.rotate([bg.x + (a * bg.w) / 2, bg.y + (b * bg.h) / 2], [bg.x, bg.y], bg.rot || 0)); },
    bgLocal(bg, w) { const p = G.rotate(w, [bg.x, bg.y], -(bg.rot || 0)); return [p[0] - bg.x, p[1] - bg.y]; },
    startBgEdit(id) {
      const bg = FP.bg.get(id); if (!bg) return;
      S.select([]);
      this.setTool("bgmove"); this.bgId = id;
      this.bgBar(bg);
      this.hint(bg.kind === "image" ? "✥ Glissez le fond pour le déplacer · coins = redimensionner · rond = tourner (Maj = 15°) · Entrée / Échap = terminer" : "✥ Glissez pour déplacer le fond · Entrée / Échap = terminer");
    },
    /* barre flottante d'édition du fond (valeurs numériques exactes) */
    bgBar(bg, soft) {
      const el = $("bgbar"); if (!el) return;
      if (!bg) { el.classList.add("hidden"); el.innerHTML = ""; return; }
      const img = bg.kind === "image";
      if (soft && el.dataset.id === bg.id) {
        const set = (a, v) => { const n = el.querySelector(`[data-a="${a}"]`); if (n && document.activeElement !== n) n.value = v; };
        set("w", G.round(bg.w, 2)); set("h", G.round(bg.h, 2)); set("rot", G.round(bg.rot || 0, 1));
        return;
      }
      el.dataset.id = bg.id;
      el.innerHTML = `<b>${esc(bg.name || "Fond")}</b>
        ${img ? `<label>L <input type="number" step="0.1" data-a="w" value="${G.round(bg.w, 2)}"> m</label>
        <label>H <input type="number" step="0.1" data-a="h" value="${G.round(bg.h, 2)}"> m</label>
        <label>↻ <input type="number" step="0.5" data-a="rot" value="${G.round(bg.rot || 0, 1)}">°</label>
        <button data-a="rl" title="-90°">⟲</button><button data-a="rr" title="+90°">⟳</button>
        <button data-a="calib" title="Cliquer 2 points de distance connue">📐 Calibrer</button>` : ""}
        <button data-a="fit3" title="Cliquer 3 points sur ce fond, puis les 3 mêmes points sur l'autre fond">🎯 Caler sur 3 points</button>
        <label>Opacité <input type="range" min="0.1" max="1" step="0.05" data-a="opacity" value="${bg.opacity}"></label>
        <button data-a="done" class="primary">✓ Terminer</button>`;
      el.classList.remove("hidden");
      el.querySelectorAll("[data-a]").forEach(n => {
        const a = n.dataset.a;
        if (n.tagName === "BUTTON") n.onclick = () => {
          if (a === "done") { this.setTool("select"); return; }
          if (a === "calib") { this.bgBar(null); this.startCalib(bg.id); return; }
          if (a === "fit3") { this.bgBar(null); this.startFit3(bg.id); return; }
          bg.rot = (((bg.rot || 0) + (a === "rr" ? 90 : -90) + 540) % 360) - 180; S.commit(); this.bgBar(bg, true);
        };
        else {
          n.oninput = () => {
            const v = parseFloat(String(n.value).replace(",", "."));
            if (a === "opacity") bg.opacity = v;
            else if (!(v > 0) && a !== "rot") return;
            else if (a === "w") { const f = v / bg.w; bg.w = v; bg.h *= f; }
            else if (a === "h") { const f = v / bg.h; bg.h = v; bg.w *= f; }
            else if (a === "rot") bg.rot = v || 0;
            V.render(); this.bgBar(bg, true);
          };
          n.onchange = () => S.commit();
          n.onkeydown = ev => ev.stopPropagation();
        }
      });
    },

    /* ---------- calibrage du fond ---------- */
    /* ---------- orientation de la carte ---------- */
    startAlign() { this.setTool("align"); this.calib = []; this.hint(); },
    alignClick(p) {
      this.calib.push(p);
      if (this.calib.length < 2) { this.preview(p); return; }
      const [a, b] = this.calib;
      this.setTool("select");
      if (G.dist(a, b) < 1e-6) return;
      const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      const delta = Math.round(ang / 90) * 90 - ang; // vers l'horizontale ou la verticale la plus proche
      FP.bg.rotateMap(delta, this.rotItems());
      FP.ui.msg(`Carte tournée de ${G.fmt(delta, 1)}° — le trait suit maintenant la grille.`);
      this.rotBar(true);
    },
    rotItems() { const c = $("rot-items"); return c ? c.checked : this.rotWithItems !== false; },
    rotBar(open) {
      const el = $("rotbar"); if (!el) return;
      this.rotOpen = !!open;
      el.classList.toggle("hidden", !open);
      document.querySelectorAll('[data-cmd="maprot"]').forEach(b => b.classList.toggle("on", !!open));
      if (!open) { el.innerHTML = ""; return; }
      const r = FP.bg.mapRot(), hasGeo = S.doc.backgrounds.length > 0, n = S.doc.items.length;
      el.innerHTML = `<b>🧭 Orientation de la carte</b>
        <button data-r="-15" title="-15°">⟲ 15°</button><button data-r="-1">-1°</button><button data-r="-0.1">-0,1°</button>
        <input type="range" min="-180" max="180" step="0.5" id="rot-range" value="${r}">
        <input type="number" step="0.1" id="rot-val" value="${G.round(r, 2)}">°
        <button data-r="0.1">+0,1°</button><button data-r="1">+1°</button><button data-r="15" title="+15°">15° ⟳</button>
        <button id="rot-align" class="accent" title="Cliquez 2 points le long d'une rue ou d'une façade">📐 Aligner sur 2 points</button>
        <button id="rot-north" title="Remettre le nord en haut">N ↑</button>
        <label class="chk" title="Les objets déjà posés tournent avec la carte et restent à leur place sur le terrain"><input type="checkbox" id="rot-items" ${this.rotWithItems === false ? "" : "checked"}> objets avec (${n})</label>
        <button id="rot-done" class="primary">✓</button>
        ${hasGeo ? "" : '<span class="muted">Aucun fond : placez d\'abord une carte (🗺 Fond de plan).</span>'}`;
      const apply = target => { const d = target - FP.bg.mapRot(); if (Math.abs(d) > 1e-9) FP.bg.rotateMap(d, this.rotItems()); this.rotBar(true); };
      el.querySelectorAll("[data-r]").forEach(b => b.onclick = () => apply(FP.bg.mapRot() + +b.dataset.r));
      const rng = $("rot-range"), val = $("rot-val");
      // glisser le curseur : aperçu fluide puis un seul pas d'annulation
      rng.oninput = () => { const d = +rng.value - FP.bg.mapRot(); FP.bg.rotateMap(d, this.rotItems(), true); val.value = G.round(FP.bg.mapRot(), 2); };
      rng.onchange = () => S.commit();
      val.onchange = () => apply(parseFloat(String(val.value).replace(",", ".")) || 0);
      val.onkeydown = e => e.stopPropagation();
      $("rot-items").onchange = e => { this.rotWithItems = e.target.checked; };
      $("rot-align").onclick = () => this.startAlign();
      $("rot-north").onclick = () => apply(0);
      $("rot-done").onclick = () => this.rotBar(false);
    },
    /* ---------- caler un fond sur un autre : 3 points sur le fond à déplacer, puis les 3 mêmes points sur l'autre ---------- */
    startFit3(bgId) {
      const bg = FP.bg.get(bgId); if (!bg) return;
      if (bg.hidden) { bg.hidden = false; }
      S.select([]);
      this.setTool("fit3");
      this.fit = { id: bgId, src: [], dst: [], op: bg.opacity };
      this.hint(); this.fit3Preview(this.mouse);
    },
    fit3Hint() {
      const f = this.fit, bg = FP.bg.get(f.id), nm = (bg && bg.name) || "ce fond";
      return f.src.length < 3
        ? `🎯 Étape 1/2 — cliquez le point ${f.src.length + 1}/3 sur « ${nm} » (le fond à caler). Prenez 3 repères bien écartés (angles de bâtiment, carrefours…). Retour arrière = annuler un point · Échap = quitter.`
        : `🎯 Étape 2/2 — cliquez le MÊME point ${f.dst.length + 1}/3 sur l'autre fond (repère n° ${f.dst.length + 1}, dans le même ordre). Retour arrière = annuler un point · Échap = quitter.`;
    },
    /* à l'étape 2, le fond à caler devient transparent pour bien voir l'autre */
    fit3Dim(on) {
      const f = this.fit, bg = f && FP.bg.get(f.id); if (!bg) return;
      bg.opacity = on ? Math.min(f.op, 0.35) : f.op;
      V.render();
    },
    fit3Undo() {
      const f = this.fit; if (!f) return;
      if (f.dst.length) f.dst.pop(); else f.src.pop();
      if (f.src.length < 3) this.fit3Dim(false);
      this.hint(); this.fit3Preview(this.mouse);
    },
    fit3Click(p) {
      const f = this.fit; if (!f) return;
      if (f.src.length < 3) { f.src.push(p); if (f.src.length === 3) this.fit3Dim(true); }
      else f.dst.push(p);
      if (f.dst.length < 3) { this.hint(); this.fit3Preview(p); return; }
      const src = f.src, dst = f.dst, id = f.id;
      this.fit3Dim(false); this.fit = null;
      this.setTool("select");
      const r = FP.bg.fit3(id, src, dst);
      if (!r) return;
      const err = r.res < 0.005 ? "" : ` · écart max ${G.fmt(r.res, 2)} m sur les repères`;
      FP.ui.msg(r.img
        ? `Fond calé sur 3 points : rotation ${G.fmt(r.deg, 2)}°, échelle × ${G.fmt(r.s, 4)}${err}`
        : `Carte déplacée sur 3 points (une carte géoréférencée n'est ni tournée ni mise à l'échelle)${err}`);
    },
    fit3Preview(w) {
      const f = this.fit; if (!f) return;
      const mk = (p, i, col) => { const q = V.toScreen(p[0], p[1]); return `<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="#fff" stroke="${col}" stroke-width="2.5"/><text x="${q[0]}" y="${q[1] + 4}" text-anchor="middle" font-size="11" font-weight="700" font-family="Arial" fill="${col}">${i + 1}</text>`; };
      let o = "";
      f.dst.forEach((p, i) => { const a = V.toScreen(f.src[i][0], f.src[i][1]), b = V.toScreen(p[0], p[1]); o += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#16a34a" stroke-width="1.5" stroke-dasharray="5 4"/>`; });
      f.src.forEach((p, i) => { o += mk(p, i, "#f97316"); });
      f.dst.forEach((p, i) => { o += mk(p, i, "#16a34a"); });
      if (w) {
        const q = V.toScreen(w[0], w[1]), two = f.src.length >= 3, col = two ? "#16a34a" : "#f97316";
        if (two && f.src[f.dst.length]) { const a = V.toScreen(f.src[f.dst.length][0], f.src[f.dst.length][1]); o += `<line x1="${a[0]}" y1="${a[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col}" stroke-width="1.5" stroke-dasharray="5 4"/>`; }
        o += `<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 2"/><text x="${q[0] + 12}" y="${q[1] - 10}" font-size="11" font-weight="700" font-family="Arial" fill="${col}">${(two ? f.dst.length : f.src.length) + 1}</text>`;
      }
      V.overlay = o; V.render();
    },
    startCalib(bgId) { this.setTool("calib"); this.calibBg = bgId; this.calib = []; this.hint(); },
    calibClick(p) {
      this.calib.push(p);
      if (this.calib.length < 2) { this.preview(p); return; }
      const [a, b] = this.calib;
      const cur = G.dist(a, b);
      const real = parseFloat(String(prompt(`Distance mesurée sur le fond : ${G.fmt(cur)} m.\nDistance RÉELLE entre ces 2 points (m) ?`, G.fmt(cur).replace(",", "."))).replace(",", "."));
      this.setTool("select");
      if (real > 0 && cur > 0) FP.bg.rescale(this.calibBg, real / cur, a);
    },

    /* ---------- placement ---------- */
    placeAt(type, w) {
      const d = FP.catalog.get(type);
      if (!d) return;
      if (d.freehand) { this.setTool("free", type); this.hint("✎ Dessinez en maintenant le bouton de la souris (ou le doigt). Échap pour quitter."); return; }
      if (d.path) { this.setTool("draw", type); if (w) this.addPoint(w); return; }
      const p = w ? this.snapPoint(w).p : this.gridSnap(V.toWorld(V.size().w / 2, V.size().h / 2));
      const it = S.add(type, p[0], p[1]);
      if (this.wallSnap(it)) S.commit();
      FP.ui.tab("props");
    },
    /* portes, fenêtres, sorties : se logent dans le mur le plus proche (position, angle, épaisseur) */
    wallSnap(it) {
      const d = it && FP.catalog.get(it.type);
      const opening = FP.catalog.OPEN_TYPES.includes(it.type);
      if (!d || !(d.wallSnap || opening) || it.pts) return false;
      let best = null, bd = Math.max(0.8, 14 / V.s);
      S.doc.items.forEach(w => {
        const wd = FP.catalog.get(w.type) || {};
        // murs ; et pour les sorties / entrées : barrières (Heras, Nadar…) -> ouverture dans la clôture
        const fence = opening && wd.kind === "barrier" && !wd.ramp;
        if ((w.type !== "mur" && !fence) || !S.visible(w)) return;
        G.segs(w.pts, w.closed).forEach(([a, b]) => {
          const q = G.projSeg([it.x, it.y], a, b), dd = G.dist(q, [it.x, it.y]);
          if (dd < bd) { bd = dd; best = { q, a, b, fence, w, style: wd.style, closed: fence && w.closed && w.pts.length > 2, cen: fence && w.closed ? G.centroid(w.pts) : null, mod: fence ? FP.catalog.modOf(w) : 0, ep: +w.props.epaisseur || 0.2, c: !fence && w.closed && w.pts.length > 2 ? G.centroid(w.pts) : null }; }
        });
      });
      if (!best) return false;
      let ang = (Math.atan2(best.b[1] - best.a[1], best.b[0] - best.a[0]) * 180) / Math.PI;
      // garde le sens d'ouverture choisi : angle ou angle + 180 le plus proche de la rotation actuelle
      const diff = a => Math.abs((((a - (it.rot || 0)) % 360) + 540) % 360 - 180);
      if (best.c) {
        // mur fermé (bâtiment) : le +y local de l'ouverture pointe vers l'intérieur de la pièce
        const r = (ang * Math.PI) / 180, iy = [-Math.sin(r), Math.cos(r)];
        if ((best.c[0] - best.q[0]) * iy[0] + (best.c[1] - best.q[1]) * iy[1] < 0) ang += 180;
      } else {
        // clôture : +y local de l'ouverture vers l'intérieur (clôture fermée) ou vers la zone public qu'elle dessert ;
        // la flèche des sorties pointe donc vers l'extérieur. Sinon : on garde le sens choisi.
        const r = (ang * Math.PI) / 180, iy = [-Math.sin(r), Math.cos(r)];
        let side = 0;
        if (best.fence && best.closed) side = (best.cen[0] - best.q[0]) * iy[0] + (best.cen[1] - best.q[1]) * iy[1];
        else if (best.fence && FP.evac) {
          const zs = S.doc.items.filter(z => FP.evac.PUBLIC.includes(z.type) && z.pts && S.visible(z));
          const inZ = k => zs.some(z => G.inside([best.q[0] + iy[0] * k, best.q[1] + iy[1] * k], z.pts));
          side = (inZ(1) ? 1 : 0) - (inZ(-1) ? 1 : 0);
        }
        if (side < 0 || (!side && diff(ang + 180) < diff(ang))) ang += 180;
      }
      if (best.fence && best.mod > 0) {
        // calage sur les panneaux : ouverture centrée sur un panneau (ou un joint) -> le moins d'éléments retirés
        const L = G.dist(best.a, best.b), t = G.dist(best.a, best.q), m = best.mod, wd = +(it.props && it.props.largeur) || it.w;
        // la largeur demandée doit rester libre AU SOL, entre les plots (Heras : demi-plot de chaque côté)
        const foot = best.style === "heras" ? FP.catalog.plotOf(best.w).W : 0;
        const k = Math.max(1, Math.ceil((wd + foot) / m - 0.005)), off = k % 2 ? m / 2 : 0;
        const t2 = Math.max(0, Math.min(L, Math.round((t - off) / m) * m + off));
        best.q = [best.a[0] + ((best.b[0] - best.a[0]) * t2) / L, best.a[1] + ((best.b[1] - best.a[1]) * t2) / L];
      }
      it.x = best.q[0]; it.y = best.q[1]; it.rot = ((Math.round(ang * 10) / 10) % 360 + 360) % 360;
      if (d.wallSnap && !best.fence) it.h = best.ep;
      return true;
    },
    drop(e) {
      e.preventDefault();
      const [sx, sy] = this.pos(e);
      const w = V.toWorld(sx, sy);
      const type = e.dataTransfer.getData("text/fabplan-type");
      if (type) { this.placeAt(type, w); return; }
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      if (/\.json$/i.test(f.name)) FP.app.openFile(f);
      else FP.bg.importFile(f, w);
    },

    /* ---------- clavier ---------- */
    key(e) {
      const tag = (e.target && e.target.tagName) || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      const k = e.key, mod = e.ctrlKey || e.metaKey;
      if (S.readonly && (mod || /^(Delete|Backspace|Arrow\w+|r|R|t|T|m|M)$/.test(k))) { if (mod && /^[sp]$/i.test(k)) e.preventDefault(); return; }
      if (e.code === "Space" && !this.space) { this.space = true; V.svg.classList.add("grab"); e.preventDefault(); return; }
      if (mod && k.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? S.redo() : S.undo(); return; }
      if (mod && k.toLowerCase() === "y") { e.preventDefault(); S.redo(); return; }
      if (mod && k.toLowerCase() === "s") { e.preventDefault(); FP.app.save(); return; }
      if (mod && k.toLowerCase() === "d") { e.preventDefault(); S.duplicate(S.sel); return; }
      if (mod && k.toLowerCase() === "g") { e.preventDefault(); if (e.shiftKey) { S.ungroup(S.sel); FP.ui.msg("Groupe dissocié"); } else if (S.sel.length > 1) { S.group(S.sel); FP.ui.msg("Groupe créé (" + S.sel.length + " objets)"); } return; }
      if (mod && k.toLowerCase() === "a") { e.preventDefault(); S.select(S.doc.items.filter(i => S.visible(i) && !S.locked(i)).map(i => i.id)); return; }
      if (mod && k.toLowerCase() === "c") { this.clipboard = JSON.stringify(S.selected()); FP.ui.msg(S.sel.length + " copié(s)"); return; }
      if (mod && k.toLowerCase() === "v" && this.clipboard) {
        const its = JSON.parse(this.clipboard);
        const ref = its[0] ? G.center(its[0]) : [0, 0];
        const dx = this.mouse[0] - ref[0], dy = this.mouse[1] - ref[1];
        its.forEach(it => { it.id = S.uid(); const d = FP.catalog.get(it.type); it.ref = d && !d.noRef ? S.nextRef(d.ref) : ""; S.translate(it, dx, dy); });
        S.doc.items.push(...its); S.sel = its.map(i => i.id); S.commit(); return;
      }
      if ((this.tool === "bgmove" || this.tool === "free") && (k === "Enter" || k === "Escape")) { this.setTool("select"); return; }
      if (this.tool === "align" && k === "Escape") { this.setTool("select"); return; }
      if (this.tool === "fit3") {
        if (k === "Escape") { this.setTool("select"); return; }
        if (k === "Backspace") { e.preventDefault(); this.fit3Undo(); return; }
      }
      if (this.tool === "draw" || this.tool === "calib") {
        if (k === "Enter") { this.finish(); return; }
        if (k === "Escape") { this.setTool("select"); return; }
        if (k === "Backspace") { e.preventDefault(); this.pts.pop(); this.preview(this.mouse); return; }
      }
      if ((k === "Delete" || k === "Backspace") && this.hotV && S.sel.length === 1 && S.sel[0] === this.hotV.id) { e.preventDefault(); this.removeVertex(S.item(this.hotV.id), this.hotV.i); return; }
      if (k === "Delete" || k === "Backspace") { if (S.sel.length) { e.preventDefault(); S.remove(S.sel); } return; }
      if (k === "Escape") { S.select([]); this.setTool("select"); return; }
      if (k.startsWith("Arrow") && S.sel.length) {
        e.preventDefault();
        const st = e.shiftKey ? 1 : 0.1;
        const dx = k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, dy = k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0;
        S.selected().filter(i => !S.locked(i)).forEach(it => S.translate(it, dx, dy));
        S.commit(); return;
      }
      if (mod) return;
      const lk = k.toLowerCase();
      if (lk === "v") this.setTool("select");
      else if (lk === "h") this.setTool("pan");
      else if (lk === "m") this.setTool("draw", "dim");
      else if (lk === "t") this.setTool("text");
      else if (lk === "f") V.fit();
      else if ((k === "[" || k === "]") && !mod) { const el = document.getElementById("opt-stroke"); if (el) { el.value = Math.max(0.2, Math.min(1.5, +el.value + (k === "]" ? 0.1 : -0.1))); el.dispatchEvent(new Event("input")); FP.ui.msg("Traits " + Math.round(el.value * 100) + " %"); } }
      else if (lk === "r" && S.sel.length) { S.selected().filter(i => !i.pts && !S.locked(i)).forEach(it => { it.rot = ((it.rot || 0) + (e.shiftKey ? -90 : 90) + 360) % 360; }); S.selected().filter(i => FP.fill && FP.fill.isFill(i) && !S.locked(i)).forEach(it => { it.props.angle = ((+it.props.angle || 0) + (e.shiftKey ? -15 : 15) + 360) % 360; }); S.commit(); }
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
