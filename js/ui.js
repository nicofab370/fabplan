/* FabPlan — interface : bibliothèque, propriétés, calques, projet, fenêtres. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc, C = () => FP.catalog;
  const $ = id => document.getElementById(id);

  const U = (FP.ui = {
    init() {
      this.renderLibrary();
      $("lib-search").addEventListener("input", () => this.renderLibrary($("lib-search").value));
      document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => this.tab(b.dataset.tab));
      document.querySelector("#modal [data-close]").onclick = () => this.closeModal();
      $("modal").addEventListener("pointerdown", e => { if (e.target.id === "modal") this.closeModal(); });
      S.on(what => { if (what !== "soft") this.refresh(); });
      this.refresh();
    },

    /* ---------- messages / fenêtres ---------- */
    msg(t) { const el = $("st-msg"); el.textContent = t; clearTimeout(this._mt); this._mt = setTimeout(() => { el.textContent = ""; }, 6000); },
    modal(html, cls) { $("modal-body").innerHTML = html; $("modal").className = cls || ""; },
    closeModal() { $("modal").className = "hidden"; $("modal-body").innerHTML = ""; },
    tab(k) {
      document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === k));
      ["props", "layers", "doc"].forEach(t => $("tab-" + t).classList.toggle("hidden", t !== k));
      this.refresh();
    },
    focusProp(key) { this.tab("props"); setTimeout(() => { const el = document.querySelector(`#tab-props [data-p="${key}"]`); if (el) { el.focus(); el.select && el.select(); } }, 30); },

    /* ---------- bibliothèque ---------- */
    renderLibrary(filter) {
      const f = (filter || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      const cats = {};
      C().list.filter(d => !d.hidden).filter(d => !f || (d.name + " " + d.cat).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(f))
        .forEach(d => (cats[d.cat] = cats[d.cat] || []).push(d));
      this.closedCats = this.closedCats || {};
      $("library").innerHTML = Object.entries(cats).map(([cat, ds]) => `
        <div class="lib-cat ${this.closedCats[cat] && !f ? "closed" : ""}"><div class="lib-head" data-cat="${esc(cat)}">${esc(cat)} <span>${ds.length}</span></div>
        <div class="lib-items">${ds.map(d => `<div class="lib-item${d.path ? " path" : ""}" draggable="${!d.path}" data-type="${d.type}" title="${esc(d.name)}${d.path ? " — cliquez puis dessinez le tracé sur le plan" : ` — ${G.fmt(d.w)} × ${G.fmt(d.h)} m — glissez sur le plan ou cliquez`}">${C().icon(d)}<span>${esc(d.name)}</span></div>`).join("")}</div></div>`).join("") || '<p class="muted">Aucun élément.</p>';
      $("library").querySelectorAll(".lib-head").forEach(h => h.onclick = () => { this.closedCats[h.dataset.cat] = !this.closedCats[h.dataset.cat]; h.parentNode.classList.toggle("closed"); });
      $("library").querySelectorAll(".lib-item").forEach(n => {
        n.addEventListener("dragstart", e => { e.dataTransfer.setData("text/fabplan-type", n.dataset.type); e.dataTransfer.effectAllowed = "copy"; });
        n.addEventListener("click", () => FP.tools.placeAt(n.dataset.type));
      });
    },

    /* ---------- panneaux de droite ---------- */
    refresh() {
      if (!$("tab-props").classList.contains("hidden")) this.renderProps();
      if (!$("tab-layers").classList.contains("hidden")) this.renderLayers();
      if (!$("tab-doc").classList.contains("hidden")) this.renderDoc();
      $("opt-snap").checked = FP.view.opts.snap;
    },
    refreshSoft() {
      // pendant un glisser : met à jour les champs sans reconstruire le panneau
      const its = S.selected();
      if (its.length !== 1) return;
      const it = its[0];
      const box = $("tab-props");
      ["x", "y", "w", "h", "rot"].forEach(k => { const el = box.querySelector(`[data-f="${k}"]`); if (el && it[k] != null && document.activeElement !== el) el.value = G.round(it[k], 2); });
      const sm = box.querySelector(".summary"); if (sm) sm.textContent = C().summary(it);
    },

    field(label, html, full) { return `<label>${label}</label><div${full ? ' class="full"' : ""}>${html}</div>`; },
    input(p, val) {
      const v = val == null ? "" : val;
      if (p.type === "checkbox") return `<input type="checkbox" data-p="${p.key}" ${v ? "checked" : ""}>`;
      if (p.type === "select") return `<select data-p="${p.key}">${p.options.map(o => `<option ${String(o) === String(v) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      if (p.type === "textarea") return `<textarea data-p="${p.key}" rows="3">${esc(v)}</textarea>`;
      return `<input type="${p.type === "number" ? "number" : "text"}" ${p.step ? `step="${p.step}"` : 'step="any"'} data-p="${p.key}" value="${esc(v)}">`;
    },

    renderProps() {
      const box = $("tab-props");
      const its = S.selected();
      if (!its.length) {
        box.innerHTML = `<div class="empty">
          <p><b>Rien de sélectionné.</b></p>
          <ol class="steps">
            <li><b>🗺 Fond de plan</b> : cherchez l'adresse (carte / ortho à l'échelle) ou importez le PDF du lieu.</li>
            <li><b>Glissez</b> les éléments de la bibliothèque sur le plan (ou cliquez-les).</li>
            <li><b>Tracés auto</b> : cliquez « Heras », « Nadar », « Crash »… puis les points sur le plan : les panneaux et plots sont comptés automatiquement.</li>
            <li><b>Zones</b> : tracez la zone public → effectif calculé et sorties vérifiées.</li>
            <li><b>📏 Mesurer</b> : les cotes s'accrochent aux objets et restent sur le plan.</li>
            <li><b>📋 Rapport</b> : contrôle sécurité, quantitatif, liste d'implantation (X/Y + GPS).</li>
          </ol>
          <p class="muted">Raccourcis : V sélection · H main · M mesurer · T texte · R rotation 90° · F tout voir · Ctrl+D dupliquer · Alt+glisser = copier · flèches = déplacer (Maj = 1 m) · molette = zoom · Espace+glisser = déplacer la vue.</p></div>`;
        return;
      }
      if (its.length > 1) { this.renderMulti(box, its); return; }
      const it = its[0], d = C().get(it.type);
      const locked = S.locked(it);
      let h = `<div class="ph">${C().icon(d, 40)}<div><b>${esc(d.name)}</b><div class="summary">${esc(C().summary(it))}</div></div></div><div class="form">`;
      if (!d.noRef) h += this.field("Référence", `<input data-f="ref" value="${esc(it.ref)}">`);
      if (!it.pts) {
        h += this.field("Position X / Y (m)", `<span class="pair"><input type="number" step="0.1" data-f="x" value="${G.round(it.x, 2)}"><input type="number" step="0.1" data-f="y" value="${G.round(it.y, 2)}"></span>`);
        h += this.field("Largeur × prof. (m)", `<span class="pair"><input type="number" step="0.1" min="0.05" data-f="w" value="${G.round(it.w, 3)}"><input type="number" step="0.1" min="0.05" data-f="h" value="${G.round(it.h, 3)}"></span>`);
        h += this.field("Rotation (°)", `<span class="pair"><input type="number" step="1" data-f="rot" value="${G.round(it.rot || 0, 1)}"><button data-act="rot90" title="Tourner de 90° (R)">⟳ 90°</button></span>`);
      } else {
        const q = C().quantities(it);
        h += this.field("Sommets", `${it.pts.length} — <span class="muted">glissez les carrés sur le plan · ronds = ajouter un point</span>`);
        if (d.kind === "barrier" || d.kind === "band") h += this.field("Tracé fermé", `<input type="checkbox" data-f="closed" ${it.closed ? "checked" : ""}>`);
        h += this.field("Longueur", `<b>${G.fmt(q.length)} m</b>`);
        if (d.kind === "barrier") {
          h += this.field("Matériel", `<b>${q.units} ${d.unit} de ${G.fmt(q.module)} m</b>${q.feet ? ` + ${q.feet} plots` : ""}${q.clamps ? ` + ${q.clamps} colliers` : ""}`);
          h += this.field("Éléments", d.fixed ? `<span class="muted">longueur fixe ${G.fmt(q.module)} m — jamais redimensionnés. Tracé en éléments entiers ; <b>Alt</b> en dessinant / en déplaçant un sommet = longueur libre (chevauchement manuel).</span>` : `<span class="muted">longueur réglable ci-dessous</span>`);
          if (q.overlaps.length) h += `<label></label><div class="${it.props.chevauchement ? "muted" : "warnbox"}">${it.props.chevauchement ? "Chevauchements (manuels)" : "⚠ Chevauchement non autorisé"} : ${q.overlaps.map(o => `segment ${o.seg + 1} → ${G.fmt(o.m)} m`).join(", ")}<br><button data-act="fitpanels">↔ Ajuster en éléments entiers</button></div>`;
        }
        if (q.area != null) h += this.field("Surface", `<b>${G.fmt(q.area, 1)} m²</b>`);
        if (d.kind === "zone") h += this.field("Effectif", `<b>${q.capacity} pers.</b>`);
      }
      if (it.type === "issue" || it.type === "sortie") { const o = FP.rules.opts(S.doc), w = +(it.props.largeur) || Math.max(it.w, it.h); h += this.field("Capacité", `<b>${esc(FP.rules.exitText(w, o))}</b> <span class="muted">(${esc(o.country)})</span>`); }
      h += this.field("Calque", `<select data-f="layer">${C().LAYERS.map(l => `<option value="${l.id}" ${l.id === it.layer ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select>`);
      h += this.field("Couleur", `<input type="color" data-f="color" value="${it.color}">`);
      d.props.forEach(p => { h += this.field(p.label, this.input(p, it.props[p.key])); });
      h += this.field("Verrouillé", `<input type="checkbox" data-f="locked" ${it.locked ? "checked" : ""}>`);
      h += `</div>`;
      // carte indicative
      const c = it.card || {};
      h += `<div class="sect"><label class="chk big"><input type="checkbox" data-card="on" ${c.on ? "checked" : ""}> 🗂 Carte indicative sur le plan</label>
        ${c.on ? `<div class="form">${this.field("Titre", `<input data-card="title" value="${esc(c.title)}">`)}${this.field("Texte", `<textarea data-card="text" rows="4" placeholder="Une info par ligne : responsable, horaires, n° de tel, consignes…">${esc(c.text)}</textarea>`)}${this.field("Couleur", `<input type="color" data-card="color" value="${c.color || "#0f172a"}">`)}${this.field("Taille texte (m)", `<input type="number" step="0.1" data-card="size" value="${c.size || ""}" placeholder="auto">`)}
          <label></label><div><button data-act="cardfill">Remplir avec les infos de l'élément</button></div></div><p class="muted">Glissez la carte sur le plan pour la placer.</p>` : ""}</div>`;
      // actions
      h += `<div class="sect actions">`;
      if (it.type === "stage") h += `<div class="row"><button data-act="front">🚧 Crash barrière en front de scène</button> fosse <input type="number" id="fosse" value="1.5" step="0.1" style="width:56px"> m</div>`;
      h += this.surroundHtml();
      h += `<div class="row"><button data-act="dup">⧉ Dupliquer</button><button data-act="front2">⬆ Devant</button><button data-act="back">⬇ Derrière</button><button data-act="del" class="danger">🗑 Supprimer</button></div></div>`;
      if (locked) h = `<p class="warnbox">🔒 Élément verrouillé (ou calque verrouillé) : il ne peut pas être déplacé.</p>` + h;
      box.innerHTML = h;
      this.bindProps(box, it);
    },

    surroundHtml() {
      const opts = C().list.filter(d => d.kind === "barrier").map(d => `<option value="${d.type}">${esc(d.name)}</option>`).join("");
      return `<div class="row"><button data-act="surround">🔁 Barrièrage automatique autour</button><select id="sur-type">${opts}</select> marge <input type="number" id="sur-m" value="2" step="0.5" style="width:52px"> m</div>`;
    },

    bindProps(box, it) {
      box.querySelectorAll("[data-f]").forEach(el => el.addEventListener("change", () => {
        const f = el.dataset.f;
        let v = el.type === "checkbox" ? el.checked : el.type === "number" ? parseFloat(el.value) : el.value;
        if (el.type === "number" && !isFinite(v)) return;
        if ((f === "w" || f === "h") && v <= 0) return;
        it[f] = v;
        S.commit();
      }));
      box.querySelectorAll("[data-p]").forEach(el => el.addEventListener("change", () => {
        const v = el.type === "checkbox" ? el.checked : el.type === "number" ? parseFloat(el.value) : el.value;
        it.props[el.dataset.p] = el.type === "number" && !isFinite(v) ? 0 : v;
        S.commit();
      }));
      box.querySelectorAll("[data-card]").forEach(el => el.addEventListener(el.type === "checkbox" ? "change" : "input", () => {
        const c = FP.cards.ensure(it);
        const k = el.dataset.card;
        c[k] = el.type === "checkbox" ? el.checked : k === "size" ? parseFloat(el.value) || 0 : el.value;
        if (el.type === "checkbox") S.commit(); else FP.view.render();
      }));
      box.querySelectorAll("textarea[data-card], input[data-card]").forEach(el => el.addEventListener("change", () => S.commit()));
      const act = (k, fn) => { const b = box.querySelector(`[data-act="${k}"]`); if (b) b.onclick = fn; };
      act("rot90", () => { it.rot = ((it.rot || 0) + 90) % 360; S.commit(); });
      act("dup", () => S.duplicate([it.id]));
      act("del", () => S.remove([it.id]));
      act("front2", () => S.toFront([it.id], true));
      act("back", () => S.toFront([it.id], false));
      act("front", () => this.stageFront(it, parseFloat($("fosse").value) || 1.5));
      act("fitpanels", () => {
        const mod = C().modOf(it);
        const pts = C().fitPanels(it.pts, mod);
        it.pts = pts.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]);
        const q = C().quantities(it);
        this.msg(q.overlaps.length ? "Ajusté ; reste un chevauchement sur le segment de fermeture (déplacez un sommet)" : "Tracé ajusté en éléments entiers");
        S.commit();
      });
      act("surround", () => this.surround([it.id]));
      act("cardfill", () => {
        const c = FP.cards.ensure(it), d = C().get(it.type);
        c.title = (it.ref ? it.ref + " — " : "") + (it.props.nom || d.name);
        c.text = [C().summary(it)].concat(d.props.filter(p => p.key !== "nom" && it.props[p.key] !== "" && it.props[p.key] != null).map(p => `${p.label} : ${it.props[p.key] === true ? "oui" : it.props[p.key] === false ? "non" : it.props[p.key]}`)).join("\n");
        S.commit();
      });
    },

    renderMulti(box, its) {
      let h = `<p><b>${its.length} éléments sélectionnés</b></p>`;
      if (its.length === 2) {
        const r = G.shapeDist(G.outline(its[0]), G.outline(its[1]));
        const cc = G.dist(G.center(its[0]), G.center(its[1]));
        h += `<div class="distbox"><div>Distance bord à bord <b>${G.fmt(r)} m</b></div><div>Distance centre à centre <b>${G.fmt(cc)} m</b></div><button data-act="dimcc">📏 Coter centre-centre</button></div>`;
      }
      const q = FP.report.quantities(its);
      h += `<table class="tbl small">${q.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(FP.report.qtyText(r))}</td></tr>`).join("")}</table>`;
      h += `<div class="sect actions">${this.surroundHtml()}
        <div class="row"><button data-act="align-x">Aligner ↕ (même X)</button><button data-act="align-y">Aligner ↔ (même Y)</button></div>
        <div class="row"><button data-act="dup">⧉ Dupliquer</button><button data-act="del" class="danger">🗑 Supprimer</button></div></div>`;
      box.innerHTML = h;
      const act = (k, fn) => { const b = box.querySelector(`[data-act="${k}"]`); if (b) b.onclick = fn; };
      act("surround", () => this.surround(its.map(i => i.id)));
      act("dup", () => S.duplicate(its.map(i => i.id)));
      act("del", () => S.remove(its.map(i => i.id)));
      act("dimcc", () => { S.addPath("dim", [G.center(its[0]), G.center(its[1])]); });
      const align = k => { const pts = its.filter(i => !i.pts); if (!pts.length) return; const v = pts[0][k]; pts.forEach(i => { i[k] = v; }); S.commit(); };
      act("align-x", () => align("x"));
      act("align-y", () => align("y"));
    },

    /* ---------- automatismes ---------- */
    surround(ids) {
      const type = $("sur-type").value, m = parseFloat($("sur-m").value) || 0;
      const its = ids.map(id => S.item(id)).filter(Boolean);
      if (!its.length) return;
      const d = C().get(type), mod = d.module;
      // rectangle orienté comme le 1er objet, marge incluse, côtés arrondis AU-DESSUS en éléments entiers
      const rot = its[0].pts ? 0 : its[0].rot || 0, c0 = G.center(its[0]);
      const loc = [];
      its.forEach(it => G.outline(it).pts.forEach(p => loc.push(G.rotate(p, c0, -rot))));
      const bb = G.bbox(loc);
      const W = Math.max(1, Math.ceil((bb.x1 - bb.x0 + 2 * m) / mod - 0.005)) * mod, H = Math.max(1, Math.ceil((bb.y1 - bb.y0 + 2 * m) / mod - 0.005)) * mod;
      const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => G.rotate([cx + (sx * W) / 2, cy + (sy * H) / 2], c0, rot));
      const it = S.addPath(type, pts, true, { fonction: "Barrièrage autour de " + ids.map(id => (S.item(id) || {}).ref).filter(Boolean).join(", ") });
      this.msg(`${d.name} : ${C().summary(it)} (laissez les ouvertures en supprimant un sommet ou en scindant)`);
    },
    stageFront(s, fosse) {
      // crash barrières de 1 m : front = nombre entier de modules, retours latéraux = fosse arrondie au module
      const mod = C().get("crash").module, F = Math.ceil((s.w + 1) / mod - 0.005) * mod, D = Math.max(1, Math.ceil(fosse / mod - 0.005)) * mod;
      const loc = [[-F / 2, s.h / 2], [-F / 2, s.h / 2 + D], [F / 2, s.h / 2 + D], [F / 2, s.h / 2]];
      const pts = loc.map(([x, y]) => G.rotate([s.x + x, s.y + y], [s.x, s.y], s.rot || 0));
      const it = S.addPath("crash", pts, false, { fonction: `Front de scène ${s.ref} (fosse ${G.fmt(D)} m)` });
      this.msg(`Crash barrière : ${C().summary(it)}`);
    },

    /* ---------- calques ---------- */
    renderLayers() {
      const box = $("tab-layers");
      box.innerHTML = `<p class="muted">Masquer / verrouiller une famille d'éléments (verrouillé = non déplaçable).</p>` + C().LAYERS.slice().reverse().map(l => {
        const st = S.layerState(l.id), n = S.doc.items.filter(i => i.layer === l.id).length;
        return `<div class="layer"><span class="sw" style="background:${l.color}"></span><span class="nm">${esc(l.name)} <i>${n}</i></span>
          <button data-l="${l.id}" data-a="hidden" title="Afficher / masquer">${st.hidden ? "🙈" : "👁"}</button><button data-l="${l.id}" data-a="locked" title="Verrouiller">${st.locked ? "🔒" : "🔓"}</button></div>`;
      }).join("") + `<h4>Fonds</h4>` + (S.doc.backgrounds.map(b => `<div class="layer"><span class="nm">${{ tiles: "🗺", vector: "⬡", svg: "🏢" }[b.kind] || "🖼"} ${esc(b.name || "")}</span><button data-b="${b.id}" data-a="edit" title="Ajuster : déplacer${b.kind === "image" ? ", redimensionner, tourner" : ""}">✥</button><button data-b="${b.id}" data-a="hidden" title="Afficher / masquer">${b.hidden ? "🙈" : "👁"}</button></div>`).join("") || '<p class="muted">Aucun</p>') + `<button data-cmd="bg">Gérer les fonds…</button>`;
      box.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { const st = S.layerState(b.dataset.l); st[b.dataset.a] = !st[b.dataset.a]; if (st.hidden || st.locked) S.sel = S.sel.filter(id => { const it = S.item(id); return it && !S.layerState(it.layer).hidden; }); S.commit(); });
      box.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { const bg = FP.bg.get(b.dataset.b); if (!bg) return; if (b.dataset.a === "edit") FP.tools.startBgEdit(bg.id); else { bg.hidden = !bg.hidden; S.commit(); } });
      box.querySelectorAll("[data-cmd]").forEach(b => b.onclick = () => FP.app.cmd(b.dataset.cmd));
    },

    /* ---------- projet ---------- */
    renderDoc() {
      const box = $("tab-doc"), m = S.doc.meta, g = S.doc.geo;
      box.innerHTML = `<div class="form">
        ${this.field("Événement", `<input data-m="event" value="${esc(m.event)}">`)}
        ${this.field("Titre du plan", `<input data-m="title" value="${esc(m.title)}">`)}
        ${this.field("Client / organisateur", `<input data-m="client" value="${esc(m.client)}">`)}
        ${this.field("Dessiné par", `<input data-m="author" value="${esc(m.author)}">`)}
        ${this.field("Date", `<input type="date" data-m="date" value="${esc(m.date)}">`)}
        ${this.field("Indice", `<input data-m="indice" value="${esc(m.indice)}">`)}
        ${this.field("Remarques", `<textarea data-m="notes" rows="3">${esc(m.notes)}</textarea>`)}
        ${this.field("Nord (° horaire)", `<input type="number" step="1" id="doc-north" value="${S.doc.north || 0}">`)}
        ${this.field("Symboles sécurité", `<select id="doc-sym">${[1, 1.5, 2, 3, 4].map(k => `<option value="${k}" ${+(S.doc.symbolScale || 1) === k ? "selected" : ""}>${k === 1 ? "taille réelle" : "× " + String(k).replace(".", ",")}</option>`).join("")}</select>`)}
        ${this.field("Taille des cartes (m)", `<input type="number" step="0.1" id="doc-card" value="${S.doc.cardSize || 0.8}">`)}
        ${this.field("Géoréférence", g ? `${g.lat.toFixed(6)}, ${g.lon.toFixed(6)} <span class="muted">(point 0,0)</span>` : '<span class="muted">aucune — ajoutez une carte en ligne</span>')}
      </div>${this.rulesHtml()}<p class="muted">Le projet est sauvegardé automatiquement dans ce navigateur. Utilisez « Enregistrer » pour obtenir un fichier à partager.</p>`;
      box.querySelectorAll("[data-m]").forEach(el => el.addEventListener("change", () => { S.doc.meta[el.dataset.m] = el.value; S.commit(); }));
      $("doc-north").onchange = e => { S.doc.north = parseFloat(e.target.value) || 0; S.commit(); };
      $("doc-sym").onchange = e => { S.doc.symbolScale = parseFloat(e.target.value) || 1; S.commit(); };
      $("doc-card").onchange = e => { S.doc.cardSize = parseFloat(e.target.value) || 0.8; S.commit(); };
      // réglementation : pays, salle / plein air, paramètres
      box.querySelectorAll("[data-r]").forEach(el => el.addEventListener("change", () => {
        const o = FP.rules.opts(S.doc), path = el.dataset.r.split(".");
        const v = el.type === "checkbox" ? el.checked : el.type === "number" ? parseFloat(el.value) : el.value;
        if (el.type === "number" && !isFinite(v)) return;
        if (path.length === 2) o[path[0]][path[1]] = v; else o[path[0]] = path[0] === "outdoor" ? v === "1" : v;
        S.doc.rules = o; S.commit();
      }));
    },

    rulesHtml() {
      const o = FP.rules.opts(S.doc), r = FP.rules.rule(o), t = FP.report.totals(), sa = FP.report.sanitary(), need = FP.rules.sanitaryNeeds(t.capacity, o), sr = o.sanitary;
      const n = (k, v, step) => `<input type="number" step="${step || 1}" data-r="${k}" value="${v}" style="width:80px">`;
      return `<div class="sect"><h4 style="margin:0 0 6px">🚒 Réglementation évacuation</h4><div class="form">
        ${this.field("Pays / règle", `<select data-r="country">${Object.entries(FP.rules.EXIT_RULES).map(([k, x]) => `<option value="${k}" ${k === o.country ? "selected" : ""}>${x.flag} ${esc(x.name)}</option>`).join("")}</select>`)}
        ${this.field("Configuration", `<select data-r="outdoor"><option value="1" ${o.outdoor ? "selected" : ""}>Plein air</option><option value="0" ${o.outdoor ? "" : "selected"}>Salle / chapiteau fermé</option></select>`)}
        ${o.country === "UK" ? this.field("Temps d'évacuation (min)", n("evacMin", o.evacMin, 0.5) + ' <span class="muted">2,5 (risque élevé) → 8 (faible)</span>') : ""}
        ${o.country === "CUSTOM" ? this.field("Pers. par mètre", n("custom.perM", o.custom.perM)) + this.field("Largeur min. comptée (m)", n("custom.minW", o.custom.minW, 0.05)) + this.field("Max. avec 1 seule sortie", n("custom.single", o.custom.single)) + this.field("Plus grande sortie bloquée", `<input type="checkbox" data-r="custom.discount" ${o.custom.discount ? "checked" : ""}>`) : ""}
      </div>
      <p class="muted">${esc(r.short)}.</p>
      <div class="distbox"><div>Capacité max. permise par les sorties du plan : <b>${t.exitCap === Infinity ? "—" : t.exitCap + " pers."}</b></div><div>Effectif des zones public : <b>${t.capacity} pers.</b> ${t.capacity > t.exitCap ? '<span style="color:var(--danger)">⚠ dépasse la capacité des sorties</span>' : ""}</div></div>
      <h4 style="margin:10px 0 6px">🚻 Sanitaires & eau (repères)</h4><div class="form">
        ${this.field("Part de femmes (%)", n("sanitary.women", sr.women))}
        ${this.field("1 WC femmes pour", n("sanitary.wcF", sr.wcF) + " pers.")}
        ${this.field("1 WC hommes pour", n("sanitary.wcM", sr.wcM) + " pers.")}
        ${this.field("1 urinoir pour", n("sanitary.urinal", sr.urinal) + " hommes")}
        ${this.field("1 WC PMR pour", n("sanitary.pmrPer", sr.pmrPer) + " WC")}
        ${this.field("1 robinet d'eau pour", n("sanitary.taps", sr.taps) + " pers.")}
        ${this.field("1 lave-mains pour", n("sanitary.handwash", sr.handwash) + " WC")}
      </div>
      <table class="tbl small"><tr><th></th><th>Sur le plan</th><th>Requis (${t.capacity} pers.)</th></tr>
        ${[["WC", sa.wc, need.wc], ["dont PMR", sa.pmr, need.pmr], ["Places d'urinoir", sa.urinal, need.urinal], ["Robinets eau potable", sa.taps, need.taps], ["Lave-mains", sa.handwash, need.handwash]].map(([a, h, q]) => `<tr><td>${a}</td><td>${h < q ? `<b style="color:var(--danger)">${h}</b>` : h}</td><td>${q}</td></tr>`).join("")}</table>
      <p class="muted">Repères indicatifs (Purple Guide, événement > 6 h). Augmentez pour : alcool, chaleur, longue durée, camping. Le service prévention / l'autorité locale restent seuls juges.</p></div>`;
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
