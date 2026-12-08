/* FabPlan — document, sélection, historique, sauvegarde auto. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const C = () => FP.catalog;

  const blankDoc = () => ({
    app: "fabplan", version: 2,
    meta: { event: "", title: "Plan d'implantation", author: "", client: "", date: new Date().toISOString().slice(0, 10), indice: "A", notes: "" },
    symbolScale: 2,         // agrandissement visuel des symboles sécurité (lisibilité)
    mapRot: 0,              // rotation de la carte (degrés, sens horaire) autour du point (0,0)
    north: 0,               // angle du nord (degrés, sens horaire, 0 = haut du plan)
    geo: null,              // { lat, lon } : coordonnées du point (0,0) du plan
    customDefs: [],         // éléments personnalisés (« Mes éléments ») utilisés dans ce plan
    backgrounds: [],        // fonds : { id, kind: 'tiles'|'image', ... }
    items: [],
    layers: {},             // id -> { hidden, locked }
    counters: {},
  });

  const S = (FP.store = {
    doc: blankDoc(),
    sel: [],
    undoStack: [], redoStack: [],
    subs: [],
    on(fn) { this.subs.push(fn); },
    emit(what) { this.subs.forEach(f => f(what || "all")); },

    uid() { return Math.random().toString(36).slice(2, 10); },
    item(id) { return this.doc.items.find(i => i.id === id); },
    selected() { return this.sel.map(id => this.item(id)).filter(Boolean); },

    nextRef(prefix) {
      if (!prefix) return "";
      const n = (this.doc.counters[prefix] || 0) + 1;
      this.doc.counters[prefix] = n;
      return prefix + "-" + String(n).padStart(2, "0");
    },

    /* ---------- historique ---------- */
    snapshot() { return JSON.stringify({ symbolScale: this.doc.symbolScale, cardSize: this.doc.cardSize, items: this.doc.items, backgrounds: this.doc.backgrounds, counters: this.doc.counters, meta: this.doc.meta, north: this.doc.north, mapRot: this.doc.mapRot || 0, geo: this.doc.geo, layers: this.doc.layers }); },
    commit() {
      const s = this.snapshot();
      if (this.undoStack[this.undoStack.length - 1] === s) return;
      this.undoStack.push(s);
      if (this.undoStack.length > 150) this.undoStack.shift();
      this.redoStack = [];
      this.autosave();
      this.emit("doc");
    },
    restore(s) {
      Object.assign(this.doc, JSON.parse(s));
      this.sel = this.sel.filter(id => this.item(id));
      this.autosave();
      this.emit("doc");
    },
    undo() {
      if (this.undoStack.length < 2) return;
      this.redoStack.push(this.undoStack.pop());
      this.restore(this.undoStack[this.undoStack.length - 1]);
    },
    redo() {
      if (!this.redoStack.length) return;
      const s = this.redoStack.pop();
      this.undoStack.push(s);
      this.restore(s);
    },

    /* ---------- objets ---------- */
    add(type, x, y, extra) {
      const d = C().get(type);
      if (!d) return null;
      const props = Object.assign(JSON.parse(JSON.stringify(d.defaults || {})), (extra && extra.props) || {});
      const it = Object.assign({
        id: this.uid(), type, x, y, rot: 0, w: d.w, h: d.h, color: d.color, layer: d.layer,
        ref: d.noRef ? "" : this.nextRef(d.ref),
      }, extra || {}, { props });
      if (d.auto) { if (extra && (extra.w || extra.h) && !(extra.props)) C().fitToSize(it, it.w, it.h); else C().autoSize(it); }
      if (d.custom && !this.doc.customDefs.some(c => c.type === type)) this.doc.customDefs.push(JSON.parse(JSON.stringify(d.src)));
      if (d.path) { it.closed = !!(d.closed || (extra && extra.closed)); delete it.x; delete it.y; delete it.w; delete it.h; delete it.rot; }
      this.doc.items.push(it);
      this.sel = [it.id];
      this.commit();
      return it;
    },
    addPath(type, pts, closed, props) {
      const d = C().get(type);
      if (!d || pts.length < (d.minPts || 2)) return null;
      return this.add(type, 0, 0, { pts: pts.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]), closed: !!(d.closed || closed), props: Object.assign(JSON.parse(JSON.stringify(d.defaults || {})), props || {}) });
    },
    remove(ids) {
      const set = new Set(ids);
      this.doc.items = this.doc.items.filter(i => !set.has(i.id));
      this.sel = this.sel.filter(id => !set.has(id));
      this.commit();
    },
    duplicate(ids) {
      const remap = {};
      const copies = ids.map(id => this.item(id)).filter(Boolean).map(it => {
        const c = JSON.parse(JSON.stringify(it));
        c.id = this.uid();
        if (c.group) { // la copie d'un groupe devient un nouveau groupe
          if (!remap[c.group]) { remap[c.group] = "g" + this.uid(); this.doc.groups = this.doc.groups || {}; this.doc.groups[remap[c.group]] = ((this.doc.groups || {})[c.group] || "Groupe") + " (copie)"; }
          c.group = remap[c.group];
        }
        const d = C().get(it.type);
        c.ref = d && !d.noRef ? this.nextRef(d.ref) : "";
        if (c.pts) c.pts = c.pts.map(p => [p[0] + 2, p[1] + 2]); else { c.x += 2; c.y += 2; }
        return c;
      });
      this.doc.items.push(...copies);
      this.sel = copies.map(c => c.id);
      this.commit();
    },
    translate(it, dx, dy) {
      if (it.pts) it.pts = it.pts.map(p => [p[0] + dx, p[1] + dy]);
      else { it.x += dx; it.y += dy; }
    },
    toFront(ids, front) {
      const set = new Set(ids);
      const a = this.doc.items.filter(i => set.has(i.id)), b = this.doc.items.filter(i => !set.has(i.id));
      this.doc.items = front ? b.concat(a) : a.concat(b);
      this.commit();
    },

    layerState(id) { return this.doc.layers[id] || (this.doc.layers[id] = { hidden: false, locked: false }); },
    visible(it) { return !this.layerState(it.layer).hidden && !it.hidden; },
    /* groupes : des objets liés qui se sélectionnent et se déplacent ensemble */
    groupMembers(id) { const it = this.item(id); return it && it.group ? this.doc.items.filter(i => i.group === it.group).map(i => i.id) : [id]; },
    group(ids, name) {
      if (ids.length < 2) return null;
      const g = "g" + this.uid();
      this.doc.groups = this.doc.groups || {};
      this.doc.groups[g] = name || "Groupe " + (Object.keys(this.doc.groups).length + 1);
      ids.forEach(id => { const it = this.item(id); if (it) it.group = g; });
      this.commit(); return g;
    },
    ungroup(ids) {
      const gs = new Set(ids.map(id => (this.item(id) || {}).group).filter(Boolean));
      this.doc.items.forEach(i => { if (gs.has(i.group)) delete i.group; });
      gs.forEach(g => { if (this.doc.groups) delete this.doc.groups[g]; });
      this.commit();
    },
    locked(it) { return this.readonly || !!this.layerState(it.layer).locked || !!it.locked; },
    select(ids) { this.sel = ids.filter(id => this.item(id)); this.emit("sel"); },

    /* ---------- persistance ---------- */
    serialize() { return JSON.stringify(this.doc, null, 1); },
    load(json) {
      const d = typeof json === "string" ? JSON.parse(json) : json;
      if (!d || !Array.isArray(d.items)) throw new Error("Fichier FabPlan invalide");
      (d.customDefs || []).forEach(cd => C().register(cd));
      this.doc = Object.assign(blankDoc(), d);
      this.normalize();
      this.sel = []; this.undoStack = []; this.redoStack = [];
      this.commit();
    },
    /* compatibilité des anciens projets (ex. ancien bloc de chaises défini par sa taille) */
    normalize() {
      this.doc.items.forEach(it => {
        const d = C().get(it.type);
        if (d && d.auto === "seats" && !(it.props && it.props.places)) { it.props = Object.assign({ siegeL: (+(it.props || {}).pasL || 0.5) - 0.05, esp: 0.05, alleeC: 0 }, it.props || {}); C().fitToSize(it, it.w, it.h); }
      });
    },
    reset() { this.doc = blankDoc(); this.sel = []; this.undoStack = []; this.redoStack = []; this.commit(); },
    autosave() {
      if (this.readonly) return; // plan partagé en lecture seule : ne pas écraser le plan local
      try { root.localStorage && root.localStorage.setItem("fabplan.autosave", this.snapshotFull()); } catch (e) { /* stockage indisponible ou plein */ }
    },
    snapshotFull() { return JSON.stringify(this.doc); },
    restoreAutosave() {
      try {
        const s = root.localStorage && root.localStorage.getItem("fabplan.autosave");
        if (s) { this.load(s); return true; }
      } catch (e) { /* ignore */ }
      return false;
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
