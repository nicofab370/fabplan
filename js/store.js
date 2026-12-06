/* FabPlan — État du document, historique (undo/redo), compteurs de refs, persistance. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});

  FP.store = {
    items: [],            // objets du plan
    layers: FABPLAN_LAYERS.map(l => ({ ...l, visible: true })),
    counters: {},         // refPrefix -> dernier numéro
    selected: new Set(),  // ids sélectionnés
    view: { x: 0, y: 0, scale: 6 },  // origine (m) + px/m
    settings: { grid: true, snap: true, labels: true, labelScale: 1, snapStep: 0.5, minor: 1, major: 10 },
    meta: { name: "Plan sans titre", event: "", author: "", created: Date.now() },
    listeners: {},
    history: [],
    future: [],

    on(evt, fn) { (this.listeners[evt] = this.listeners[evt] || []).push(fn); },
    emit(evt, data) { (this.listeners[evt] || []).forEach(fn => fn(data)); },

    uid() {
      return "o" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },

    nextRef(prefix) {
      if (!prefix) return "";
      const n = (this.counters[prefix] || 0) + 1;
      this.counters[prefix] = n;
      return prefix + "-" + String(n).padStart(2, "0");
    },

    addItem(def, x, y) {
      const it = {
        id: this.uid(),
        type: def.type,
        x, y,
        rot: 0,
        w: def.w, h: def.h,
        color: def.color,
        layer: def.layer,
        ref: def.noRef ? "" : this.nextRef(def.refPrefix),
        props: JSON.parse(JSON.stringify(def.defaults || {})),
      };
      this.items.push(it);
      this.pushHistory();
      this.emit("items");
      this.select([it.id]);
      return it;
    },

    removeItems(ids) {
      const set = new Set(ids);
      this.items = this.items.filter(i => !set.has(i.id));
      ids.forEach(id => this.selected.delete(id));
      this.pushHistory();
      this.emit("items");
    },

    duplicate(ids) {
      const copies = [];
      this.items.forEach(it => {
        if (ids.includes(it.id)) {
          const def = FABPLAN_LIB_BY_TYPE[it.type];
          const c = JSON.parse(JSON.stringify(it));
          c.id = this.uid();
          c.x += 2; c.y += 2;
          c.ref = def.noRef ? "" : this.nextRef(def.refPrefix);
          this.items.push(c);
          copies.push(c.id);
        }
      });
      this.pushHistory();
      this.emit("items");
      this.select(copies);
    },

    updateItem(id, patch) {
      const it = this.items.find(i => i.id === id);
      if (!it) return;
      Object.assign(it, patch);
      this.emit("items", { soft: true });
    },

    setProp(id, key, value) {
      const it = this.items.find(i => i.id === id);
      if (!it) return;
      it.props[key] = value;
      this.emit("items", { soft: true });
    },

    select(ids) {
      this.selected = new Set(ids);
      this.emit("selection");
    },

    toggleLayer(id) {
      const l = this.layers.find(l => l.id === id);
      if (l) { l.visible = !l.visible; this.emit("layers"); this.emit("items"); }
    },

    pushHistory() {
      this.history.push(JSON.stringify({ items: this.items, counters: this.counters, meta: this.meta }));
      if (this.history.length > 100) this.history.shift();
      this.future = [];
      this.emit("history");
    },

    undo() {
      if (!this.history.length) return;
      this.future.push(this.history.pop());
      const s = JSON.parse(this.history[this.history.length - 1] || JSON.stringify({ items: [], counters: {}, meta: this.meta }));
      if (this.history.length) {
        this.items = s.items; this.counters = s.counters; this.meta = s.meta;
      }
      this.selected.clear();
      this.emit("items"); this.emit("selection"); this.emit("history");
    },

    redo() {
      if (!this.future.length) return;
      this.history.push(this.future.pop());
      const s = JSON.parse(this.history[this.history.length - 1]);
      this.items = s.items; this.counters = s.counters; this.meta = s.meta;
      this.selected.clear();
      this.emit("items"); this.emit("selection"); this.emit("history");
    },

    serialize() {
      return JSON.stringify({
        app: "fabplan", version: 1,
        meta: this.meta, counters: this.counters,
        layers: this.layers, settings: this.settings,
        items: this.items,
      }, null, 2);
    },

    load(json) {
      const d = typeof json === "string" ? JSON.parse(json) : json;
      this.items = d.items || [];
      this.counters = d.counters || {};
      this.meta = d.meta || this.meta;
      if (d.settings) this.settings = Object.assign(this.settings, d.settings);
      if (d.layers) this.layers = d.layers;
      this.history = []; this.future = [];
      this.selected.clear();
      this.pushHistory();
      this.emit("items"); this.emit("selection"); this.emit("layers"); this.emit("settings");
    },

    newDoc() {
      this.items = []; this.counters = {}; this.selected.clear();
      this.meta = { name: "Plan sans titre", event: "", author: "", created: Date.now() };
      this.pushHistory();
      this.emit("items"); this.emit("selection");
    },
  };
})();
