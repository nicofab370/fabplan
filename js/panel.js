/* FabPlan — Panneaux latéraux : bibliothèque par catégorie, calques, propriétés + étiquette. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const store = () => FP.store;
  const esc = window.FABPLAN_ESC;

  FP.panel = {
    init() {
      this.renderLibrary();
      this.renderLayers();
      store().on("layers", () => this.renderLayers());
      store().on("selection", () => this.renderProps());
      store().on("items", d => { if (!d || !d.soft) this.renderProps(); else this.renderPropsSoft(); });
    },

    renderLibrary() {
      const cats = {};
      FABPLAN_LIB.filter(d => !d.hidden).forEach(d => { (cats[d.cat] = cats[d.cat] || []).push(d); });
      const el = document.getElementById("library");
      el.innerHTML = Object.entries(cats).map(([cat, items]) => `
        <div class="lib-cat">
          <div class="lib-cat-name">▾ ${esc(cat)}</div>
          <div class="lib-items">
            ${items.map(d => `<div class="lib-item" data-type="${d.type}" title="${esc(d.name)} — glisser sur le plan">${d.pic}<span>${esc(d.name)}</span></div>`).join("")}
          </div>
        </div>`).join("");
      el.querySelectorAll(".lib-item").forEach(n => {
        n.addEventListener("pointerdown", e => FP.interact.onLibDown(e, n));
      });
    },

    renderLayers() {
      const el = document.getElementById("layers");
      el.innerHTML = store().layers.map(l => `
        <div class="layer-row ${l.visible ? "" : "hidden-layer"}">
          <input type="checkbox" ${l.visible ? "checked" : ""} data-layer="${l.id}" title="Afficher/masquer">
          <span class="dot" style="background:${l.color}"></span>
          <span class="name">${esc(l.name)}</span>
        </div>`).join("");
      el.querySelectorAll("input").forEach(i => i.addEventListener("change", () => store().toggleLayer(i.dataset.layer)));
    },

    renderProps() {
      const st = store();
      const box = document.getElementById("properties");
      const prev = document.getElementById("label-preview");
      const sel = [...st.selected];
      if (sel.length === 0) {
        box.innerHTML = '<p class="hint">Sélectionnez un objet sur le plan…</p>';
        prev.innerHTML = '<p class="hint">Aucun objet sélectionné.</p>';
        return;
      }
      if (sel.length > 1) {
        box.innerHTML = `<p class="hint">${sel.length} objets sélectionnés.</p>
          <div class="btn-row">
            <button data-act="dup">⧉ Dupliquer</button>
            <button data-act="del" class="danger">🗑 Supprimer</button>
          </div>`;
        box.querySelector('[data-act="dup"]').onclick = () => st.duplicate(sel);
        box.querySelector('[data-act="del"]').onclick = () => st.removeItems(sel);
        prev.innerHTML = '<p class="hint">—</p>';
        return;
      }
      const it = st.items.find(i => i.id === sel[0]);
      if (!it) { box.innerHTML = ""; return; }
      const def = FABPLAN_LIB_BY_TYPE[it.type];
      const p = it.props;
      const rows = [
        ["Type", `<b>${esc(def.name)}</b>`],
        ["Réf.", `<input type="text" data-f="ref" value="${esc(it.ref)}">`],
        ["X (m)", `<input type="number" step="0.1" data-f="x" value="${it.x}">`],
        ["Y (m)", `<input type="number" step="0.1" data-f="y" value="${it.y}">`],
        ["Rotation (°)", `<input type="number" step="1" data-f="rot" value="${Math.round(it.rot)}">`],
        ["Largeur (m)", `<input type="number" step="0.1" data-f="w" value="${it.w}">`],
        ["Profondeur (m)", `<input type="number" step="0.1" data-f="h" value="${it.h}">`],
        ["Calque", `<select data-f="layer">${store().layers.map(l => `<option value="${l.id}" ${l.id === it.layer ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select>`],
        ["Couleur", `<input type="color" data-f="color" value="${it.color}" style="width:100%;height:26px;padding:0;border:1px solid var(--border);background:none">`],
      ];
      def.props.forEach(pr => {
        const val = p[pr.key] !== undefined ? p[pr.key] : "";
        let input;
        if (pr.type === "checkbox") input = `<input type="checkbox" data-p="${pr.key}" ${val ? "checked" : ""}>`;
        else if (pr.type === "select") input = `<select data-p="${pr.key}">${pr.options.map(o => `<option ${String(o) === String(val) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
        else input = `<input type="${pr.type}" ${pr.step ? `step="${pr.step}"` : ""} data-p="${pr.key}" value="${esc(val)}">`;
        rows.push([pr.label, input]);
      });
      box.innerHTML = `
        <div class="prop-grid">${rows.map(([l, inp]) => `<label>${l}</label><div>${inp}</div>`).join("")}</div>
        <div class="btn-row">
          <button data-act="dup">⧉ Dupliquer</button>
          <button data-act="del" class="danger">🗑 Supprimer</button>
        </div>`;
      box.querySelectorAll("[data-f]").forEach(inp => {
        inp.addEventListener("change", () => {
          const f = inp.dataset.f;
          const v = inp.type === "number" ? parseFloat(inp.value) : inp.value;
          store().updateItem(it.id, { [f]: v });
          store().pushHistory();
        });
      });
      box.querySelectorAll("[data-p]").forEach(inp => {
        inp.addEventListener("change", () => {
          const val = inp.type === "checkbox" ? inp.checked : (inp.tagName === "SELECT" ? inp.value : (inp.type === "number" ? parseFloat(inp.value) : inp.value));
          store().setProp(it.id, inp.dataset.p, val);
          // image de fond : m/pixel -> dimensions réelles en mètres
          if (it.type === "image" && inp.dataset.p === "mpp" && it.pxW) {
            it.w = it.pxW * val; it.h = (it.pxH || it.pxW) * val;
            store().emit("items");
          }
          store().pushHistory();
        });
      });
      box.querySelector('[data-act="dup"]').onclick = () => st.duplicate([it.id]);
      box.querySelector('[data-act="del"]').onclick = () => st.removeItems([it.id]);

      // aperçu étiquette normée
      const L = FP.labelFor(it);
      const fs = 14;
      const wpx = Math.max(...[L.head, ...L.lines].map(t => t.length)) * fs * 0.62 + 24;
      const hpx = (1 + L.lines.length) * fs * 1.35 + 24;
      let rowsSvg = `<rect width="${wpx}" height="${hpx}" rx="6" fill="#fff" stroke="${L.color}" stroke-width="2"/>
        <path d="M0 6 a6 6 0 0 1 6-6 h${wpx - 12} a6 6 0 0 1 6 6 v${fs * 1.5 + 4} h-${wpx} Z" fill="${L.color}"/>
        <text x="12" y="${fs * 1.28 + 8}" font-size="${fs}" font-weight="700" fill="#fff" font-family="Arial">${esc(L.head)}</text>`;
      L.lines.forEach((ln, i) => {
        rowsSvg += `<text x="12" y="${fs * 1.8 + fs * 1.5 + i * fs * 1.35}" font-size="${fs * 0.92}" fill="#111" font-family="Arial">${esc(ln)}</text>`;
      });
      prev.innerHTML = `<svg viewBox="0 0 ${wpx} ${hpx}" xmlns="http://www.w3.org/2000/svg">${rowsSvg}</svg>`;
    },

    /* Mise à jour douce pendant le drag (champs numériques seulement). */
    renderPropsSoft() {
      const st = store();
      const sel = [...st.selected];
      if (sel.length !== 1) return;
      const it = st.items.find(i => i.id === sel[0]);
      if (!it) return;
      const box = document.getElementById("properties");
      const x = box.querySelector('[data-f="x"]'), y = box.querySelector('[data-f="y"]');
      if (x && document.activeElement !== x) x.value = it.x.toFixed(1);
      if (y && document.activeElement !== y) y.value = it.y.toFixed(1);
    },
  };
})();
