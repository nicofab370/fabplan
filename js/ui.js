/* FabPlan — interface : bibliothèque, propriétés, calques, projet, fenêtres. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc, C = () => FP.catalog;
  const $ = id => document.getElementById(id);

  const U = (FP.ui = {
    init() {
      this.myLib().forEach(o => C().register(o));
      this.renderLibrary();
      $("lib-search").addEventListener("input", () => this.renderLibrary($("lib-search").value));
      document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => this.tab(b.dataset.tab));
      document.querySelector("#modal [data-close]").onclick = () => this.closeModal();
      $("modal").addEventListener("pointerdown", e => { if (e.target.id === "modal") this.closeModal(); });
      S.on(what => { if (what !== "soft") { this.refresh(); if (C().list.length !== this._libN) this.renderLibrary($("lib-search").value); } });
      this.refresh();
    },

    /* ---------- messages / fenêtres ---------- */
    msg(t) { const el = $("st-msg"); el.textContent = t; clearTimeout(this._mt); this._mt = setTimeout(() => { el.textContent = ""; }, 6000); },
    modal(html, cls) { $("modal-body").innerHTML = html; $("modal").className = cls || ""; },
    closeModal() { $("modal").className = "hidden"; $("modal-body").innerHTML = ""; },
    tab(k) {
      document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === k));
      ["props", "objects", "layers", "doc"].forEach(t => $("tab-" + t).classList.toggle("hidden", t !== k));
      this.refresh();
    },
    focusProp(key) { this.tab("props"); setTimeout(() => { const el = document.querySelector(`#tab-props [data-p="${key}"]`); if (el) { el.focus(); el.select && el.select(); } }, 30); },

    /* ---------- bibliothèque ---------- */
    renderLibrary(filter) {
      const f = (filter || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      const cats = {};
      C().list.filter(d => !d.hidden).filter(d => !f || (d.name + " " + d.cat).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(f))
        .forEach(d => (cats[d.cat] = cats[d.cat] || []).push(d));
      // démarrage : toutes les catégories repliées (une recherche les ouvre toutes)
      this.openCats = this.openCats || {};
      $("library").innerHTML = Object.entries(cats).map(([cat, ds]) => `
        <div class="lib-cat ${!this.openCats[cat] && !f ? "closed" : ""}"><div class="lib-head" data-cat="${esc(cat)}">${esc(cat)} <span>${ds.length}</span></div>
        <div class="lib-items">${ds.map(d => `<div class="lib-item${d.path ? " path" : ""}" draggable="${!d.path}" data-type="${d.type}" title="${esc(d.name)}${d.path ? " — cliquez puis dessinez le tracé sur le plan" : ` — ${G.fmt(d.w)} × ${G.fmt(d.h)} m — glissez sur le plan ou cliquez`}">${C().icon(d)}<span>${esc(d.name)}</span></div>`).join("")}</div></div>`).join("") || '<p class="muted">Aucun élément.</p>';
      $("library").querySelectorAll(".lib-head").forEach(h => h.onclick = () => { this.openCats[h.dataset.cat] = !this.openCats[h.dataset.cat]; h.parentNode.classList.toggle("closed", !this.openCats[h.dataset.cat]); });
      $("library").insertAdjacentHTML("beforeend", '<button id="my-new" style="width:100%;margin:8px 0">＋ Créer mon élément (taille, couleur, image)</button>');
      $("my-new").onclick = () => this.myDialog();
      this._libN = C().list.length;
      $("library").querySelectorAll(".lib-item").forEach(n => {
        n.addEventListener("dragstart", e => { e.dataTransfer.setData("text/fabplan-type", n.dataset.type); e.dataTransfer.effectAllowed = "copy"; });
        n.addEventListener("click", () => FP.tools.placeAt(n.dataset.type));
      });
    },

    /* ---------- « Mes éléments » : bibliothèque personnelle (navigateur) + copie dans le plan ---------- */
    myLib() { try { return JSON.parse(localStorage.getItem("fabplan.mylib") || "[]"); } catch (e) { return []; } },
    saveMyLib(l) { try { localStorage.setItem("fabplan.mylib", JSON.stringify(l)); } catch (e) { this.msg("Bibliothèque trop volumineuse pour le navigateur (image trop lourde ?)"); } },
    myDialog(type) {
      const lib = this.myLib(), cur = (type && (lib.find(o => o.type === type) || (C().get(type) || {}).src)) || { name: "", short: "", w: 2, h: 1, color: "#0ea5e9", layer: "structures", forme: "Rectangle", img: "" };
      let img = cur.img || "";
      const layers = C().LAYERS.map(l => `<option value="${l.id}" ${l.id === cur.layer ? "selected" : ""}>${esc(l.name)}</option>`).join("");
      const list = lib.map(o => `<div class="layer"><span>${C().icon(C().get(o.type) || C().register(o), 28)}</span><span style="flex:1">${esc(o.name)} <span class="muted">${G.fmt(o.w)} × ${G.fmt(o.h)} m</span></span><button data-my-edit="${o.type}">Modifier</button><button data-my-del="${o.type}" class="danger">✕</button></div>`).join("") || '<p class="muted">Aucun élément personnel pour l\'instant.</p>';
      this.modal(`<h2>★ Mes éléments</h2>
        <p class="muted">Créez vos propres objets (mobilier, matériel loué, véhicule, structure…) avec leur taille réelle. Ils sont gardés dans ce navigateur et copiés dans chaque plan qui les utilise.</p>
        <div class="form">
          <label>Nom</label><input id="my-name" value="${esc(cur.name)}" placeholder="ex. Mange-debout, Food-truck">
          <label>Texte court</label><input id="my-short" value="${esc(cur.short)}" placeholder="affiché sur le plan (facultatif)">
          <label>Largeur (m)</label><input id="my-w" type="number" step="0.05" min="0.05" value="${cur.w}">
          <label>Profondeur (m)</label><input id="my-h" type="number" step="0.05" min="0.05" value="${cur.h}">
          <label>Forme</label><select id="my-forme"><option ${cur.forme !== "Ellipse" ? "selected" : ""}>Rectangle</option><option ${cur.forme === "Ellipse" ? "selected" : ""}>Ellipse</option></select>
          <label>Couleur</label><input id="my-color" type="color" value="${cur.color}">
          <label>Calque</label><select id="my-layer">${layers}</select>
          <label>Image (vue de dessus)</label><span><input id="my-img" type="file" accept="image/*"> <span id="my-imgok" class="muted">${img ? "image chargée ✓ <button id=\"my-noimg\">retirer</button>" : "facultatif (PNG, JPG, SVG)"}</span></span>
        </div>
        <div class="row" style="margin-top:12px"><button id="my-save" class="primary">${type ? "Enregistrer les modifications" : "Ajouter à la bibliothèque"}</button></div>
        <h3>Ma bibliothèque</h3>${list}
        <div class="row" style="margin-top:8px"><button id="my-export">Exporter (.json)</button><button id="my-import">Importer…</button><input id="my-file" type="file" accept=".json,application/json" hidden></div>`);
      const noimg = () => { const b = $("my-noimg"); if (b) b.onclick = () => { img = ""; $("my-imgok").textContent = "image retirée"; }; };
      noimg();
      $("my-img").onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const fr = new FileReader();
        fr.onload = () => {
          const im = new Image();
          im.onload = () => { // réduite à 320 px pour garder le plan léger
            const k = Math.min(1, 320 / Math.max(im.width, im.height)), cv = document.createElement("canvas");
            cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k));
            cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
            img = cv.toDataURL("image/png");
            $("my-imgok").innerHTML = 'image chargée ✓ <button id="my-noimg">retirer</button>'; noimg();
          };
          im.src = fr.result;
        };
        fr.readAsDataURL(f);
      };
      $("my-save").onclick = () => {
        const name = $("my-name").value.trim();
        if (!name) { $("my-name").focus(); return; }
        const o = { type: type || "my_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, short: $("my-short").value.trim(), w: +$("my-w").value || 1, h: +$("my-h").value || 1, forme: $("my-forme").value, color: $("my-color").value, layer: $("my-layer").value, img };
        const l = this.myLib().filter(x => x.type !== o.type); l.push(o); this.saveMyLib(l);
        const d = C().register(o);
        const i = S.doc.customDefs.findIndex(c => c.type === o.type); if (i >= 0) S.doc.customDefs[i] = d.src;
        S.doc.items.filter(it => it.type === o.type).forEach(it => { it.w = d.w; it.h = d.h; it.color = d.color; });
        S.commit();
        this.renderLibrary($("lib-search").value);
        this.msg(`« ${name} » ${type ? "modifié" : "ajouté dans ★ Mes éléments"}`);
        this.myDialog();
      };
      document.querySelectorAll("[data-my-edit]").forEach(b => b.onclick = () => this.myDialog(b.dataset.myEdit));
      document.querySelectorAll("[data-my-del]").forEach(b => b.onclick = () => {
        const t = b.dataset.myDel;
        if (!confirm("Retirer cet élément de votre bibliothèque ? (les plans qui l'utilisent le gardent)")) return;
        this.saveMyLib(this.myLib().filter(x => x.type !== t));
        if (!S.doc.items.some(it => it.type === t)) { C().unregister(t); S.doc.customDefs = S.doc.customDefs.filter(c => c.type !== t); }
        this.renderLibrary($("lib-search").value); this.myDialog();
      });
      $("my-export").onclick = () => FP.app.download("mes-elements.fabplan-lib.json", JSON.stringify(this.myLib(), null, 1), "application/json");
      $("my-import").onclick = () => $("my-file").click();
      $("my-file").onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        f.text().then(t => {
          try {
            const arr = JSON.parse(t); if (!Array.isArray(arr)) throw new Error("format");
            const l = this.myLib(); arr.forEach(o => { const d = C().register(o); if (d) { const i = l.findIndex(x => x.type === d.type); if (i >= 0) l[i] = d.src; else l.push(d.src); } });
            this.saveMyLib(l); this.renderLibrary(); this.myDialog(); this.msg(arr.length + " élément(s) importé(s)");
          } catch (err) { alert("Fichier de bibliothèque invalide"); }
        });
      };
    },

    /* ---------- panneaux de droite ---------- */
    refresh() {
      if (!$("tab-props").classList.contains("hidden")) this.renderProps();
      if (!$("tab-layers").classList.contains("hidden")) this.renderLayers();
      if (!$("tab-objects").classList.contains("hidden")) this.renderObjects();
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
    input(p, val, props) {
      const v = val == null ? "" : val;
      if (typeof p.options === "function") p = Object.assign({}, p, { options: p.options(props || {}) });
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
          h += this.field("Matériel", `<b>${q.units} ${d.unit} de ${G.fmt(q.module)} m</b>${q.feet ? ` + ${q.feet} plots${q.plot ? " " + q.plot : ""}` : ""}${q.clamps ? ` + ${q.clamps} colliers` : ""}${q.stays ? ` + ${q.stays} étais (+ ${q.stays} plots)` : ""}${q.feetKg ? `<br><span class="muted">Lest au sol : ≈ ${G.fmt(q.feetKg, 0)} kg de plots</span>` : ""}`);
          if (q.gaps && q.gaps.length) h += this.field("Ouvertures", q.gaps.map(g => `<span class="${g.ok ? "" : "warn"}">${g.ok ? "✔" : "⚠"} <b>${G.fmt(g.free)} m libres</b>${g.req ? ` / ${G.fmt(g.req)} m requis` : ""} (${g.es.map(e => esc(e.ref || C().get(e.type).name)).join(", ")})</span>`).join("<br>") + `<br><span class="muted">passage au sol entre les ${d.style === "heras" ? "plots" : "pieds"}</span>`);
          h += this.field("Éléments", d.fixed ? `<span class="muted">longueur fixe ${G.fmt(q.module)} m — jamais redimensionnés. Tracé en éléments entiers ; <b>Alt</b> en dessinant / en déplaçant un sommet = longueur libre (chevauchement manuel).</span>` : `<span class="muted">longueur réglable ci-dessous</span>`);
          if (q.overlaps.length) h += `<label></label><div class="${it.props.chevauchement ? "muted" : "warnbox"}">${it.props.chevauchement ? "Chevauchements (manuels)" : "⚠ Chevauchement non autorisé"} : ${q.overlaps.map(o => `segment ${o.seg + 1} → ${G.fmt(o.m)} m`).join(", ")}<br><button data-act="fitpanels">↔ Ajuster en éléments entiers</button></div>`;
        }
        if ((d.kind === "cable" || d.kind === "band") && FP.cables) {
          const xs = FP.cables.crossings().filter(x => x.cable === it || x.band === it), miss = xs.filter(x => !x.ramp).length;
          if (xs.length) h += this.field("Passe-câbles", `${xs.length} croisement(s) câble × circulation${miss ? ` — <b class="warn">${miss} sans passe-câble</b><br><button data-act="ramps">🟨 Poser les passe-câbles manquants</button>` : " — tous protégés ✔"}`);
        }
        if (q.area != null) h += this.field("Surface", `<b>${G.fmt(q.area, 1)} m²</b>`);
        if (d.kind === "zone") {
          const ev = FP.evac && FP.evac.PUBLIC.includes(it.type) ? FP.evac.analyse().info(it.id) : null;
          h += this.field("Effectif", `<b>${ev ? ev.own : q.capacity} pers.</b>${ev && ev.children.length && !(+it.props.effectif > 0) ? ` <span class="muted">(hors ${ev.children.map(c => esc(c.props.nom || c.ref)).join(", ")})</span>` : ""}`);
          if (ev) {
            const nm = z => esc(z.props.nom || z.ref);
            h += this.field("Évacuation", `${ev.direct.length} sortie(s)${ev.far.length ? ` dont ${ev.far.length} éloignée(s) <span class="muted">(${ev.far.map(f => esc(f.e.ref || "") + " " + G.fmt(f.d, 0) + " m").join(", ")}, en pointillé vert)</span>` : ""}` +
              (ev.via ? `<br>+ <b>${ev.passages.length} passage(s) libre(s), ${G.fmt(ev.passW, 1)} m</b> vers « ${nm(ev.via)} » <span class="muted">(en vert sur le plan)</span>` : ev.openW ? `<br><span class="muted">${G.fmt(ev.openW, 1)} m de bord libre vers d'autres zones (non nécessaires)</span>` : "") +
              (ev.in.length ? `<br>Reçoit : ${ev.in.map(c => `${nm(c)} (${ev && FP.evac.analyse().info(c.id).load} pers.)`).join(", ")} → charge <b>${ev.load} pers.</b>` : "") +
              `<br>Capacité ${ev.via ? "sorties + passages" : "sorties"} : <b class="${ev.ec.cap < ev.load ? "warn" : ""}">${ev.ec.cap === Infinity ? "—" : ev.ec.cap} pers.</b>`);
          }
        }
      }
      if (d.kind === "fill") {
        const L = FP.fill.layout(it);
        h += this.field("Contenu", `<select data-act-sel="fillcontent">${C().list.filter(x => x.kind === "fill").map(x => `<option value="${x.type}" ${x.type === it.type ? "selected" : ""}>${x.type === "brasserieFill" ? "Sets brasserie (table + 2 bancs)" : x.fill === "tables" ? "Tables (+ chaises autour)" : "Chaises en rangs"}</option>`).join("")}</select>`);
        h += this.field("Remplissage", `<b>${L.s.tables ? `${L.count} ${L.s.t.bench ? `sets brasserie (${2 * L.count} bancs)` : "tables"} · ${L.seats} places` : `${L.count} places`}</b> en ${L.rows.length} rang(s)`);
        h += this.field("Tourner les rangs", `<span style="display:flex;flex-wrap:wrap;gap:4px"><button data-act="fillrot" data-d="-15">⟲ 15°</button><button data-act="fillrot" data-d="-1">⟲ 1°</button><button data-act="fillrot" data-d="1">⟳ 1°</button><button data-act="fillrot" data-d="15">⟳ 15°</button></span>`);
        h += this.field("", `<span style="display:flex;flex-wrap:wrap;gap:4px"><button data-act="fillside" title="Rangs parallèles au plus long côté">∥ Plus long côté</button><button data-act="fillflip" title="Retourner : les chaises regardent de l'autre côté">⇅ Retourner</button></span>`);
        h += this.field("Allées", `${L.aisles.length ? L.aisles.map(id => { const b = S.item(id); return `<b>${esc(b.ref || b.props.nom || "allée")}</b> (${G.fmt(+b.props.largeur || 0, 1)} m)`; }).join(", ") + "<br>" : `<span class="muted">aucune — tracez-les sur le plan : les places dessous sont retirées</span><br>`}<button data-act="fillaisle">✏ Tracer une allée</button>`);
        h += this.field("", `<button data-act="fillopt" title="Essaie toutes les orientations et garde celle qui donne le plus de places">🎯 Optimiser (max. places)</button>`);
      }
      if (C().OPEN_TYPES.includes(it.type)) {
        const fences = S.doc.items.filter(b => (C().get(b.type) || {}).kind === "barrier" && !C().get(b.type).ramp && C().openingsOf(b).some(o => o.e === it));
        h += this.field("Sens", `<button data-act="flipopen" title="Retourner la flèche (le texte reste lisible)">⇅ Inverser le sens</button> <span class="muted">${it.type === "entree" ? "flèche vers l'intérieur" : it.type === "acces_secours" ? "" : "flèche vers l'extérieur"}</span>`);
        const gapTxt = b => { const g = (C().quantities(b).gaps || []).find(x => x.es.includes(it)); return g ? ` — <b class="${g.ok ? "" : "warn"}">${G.fmt(g.free)} m libres${g.ok ? "" : " ⚠ trop étroit"}</b>` : ""; };
        h += this.field("Clôture", fences.length ? fences.map(b => `ouverture dans <b>${esc(b.ref || C().get(b.type).name)}</b>${gapTxt(b)}`).join(", ") + ` <span class="muted">(éléments retirés automatiquement)</span>` : `<span class="muted">posez-la sur une ligne de Heras / Nadar : elle s'y accroche et ouvre la clôture</span>`);
      }
      if (it.type === "issue" || it.type === "sortie") { const o = FP.rules.opts(S.doc), w = +(it.props.largeur) || Math.max(it.w, it.h); h += this.field("Capacité", `<b>${esc(FP.rules.exitText(w, o))}</b> <span class="muted">(${esc(o.country)})</span>`); }
      h += this.field("Texte", it.lbl ? `<button data-act="lblreset">↺ Remettre le texte à sa place</button>` : `<span class="muted">objet sélectionné : glissez son texte pour le déplacer</span>`);
      h += this.field("Calque", `<select data-f="layer">${C().LAYERS.map(l => `<option value="${l.id}" ${l.id === it.layer ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select>`);
      h += this.field("Couleur", `<input type="color" data-f="color" value="${it.color}">`);
      d.props.filter(p => !p.when || p.when(it.props)).forEach(p => { h += this.field(p.label, this.input(p, it.props[p.key], it.props)); });
      if (FP.truss && FP.truss.isTruss(it) && !["piece", "cube"].includes(d.truss)) {
        const T = FP.truss, k = T.serieOf(it.props), used = T.avail(it.props);
        const cs = Object.values(C().quantities(it).bom || {}).filter(r => r.k === "cube");
        if (cs.length) h += this.field("Coins / jonctions", cs.map(r => `<span class="${r.ok ? "" : "warn"}">${r.n} × <b>${esc(r.ref)}</b> <span class="muted">${esc(r.label)}</span></span>`).join("<br>") + `<br><span class="muted">automatiques là où le tracé tourne ou se raccorde · total dans 🏗 Structure</span>`);
        const sh = d.truss === "line" ? C().quantities(it).short : 0;
        if (sh > 0.004) h += `<label></label><div class="warnbox">⚠ Manque ${G.fmt(sh)} m : le tracé ne tombe pas sur coins + éléments entiers (ex. ligne tracée avant les coins à branches).<br><button data-act="fittruss">↔ Recaler en coins + éléments entiers</button></div>`;
        h += this.field(`Éléments ${k} utilisés`, `<span style="display:flex;flex-wrap:wrap;gap:2px 10px">${T.SERIES[k].lens.map(l => `<label class="chk" title="${T.refOf(k, l)}"><input type="checkbox" data-lens="${l}" ${used.includes(l) ? "checked" : ""}> <i class="sw" style="display:inline-block;width:9px;height:9px;background:${T.colorOf(l)}"></i> ${G.fmt(l)} m</label>`).join("")}</span><span class="muted">seules les longueurs du catalogue Global Truss ${k} sont utilisées</span>`);
      }
      h += this.field("Verrouillé", `<input type="checkbox" data-f="locked" ${it.locked ? "checked" : ""}>`);
      h += `</div>`;
      // carte indicative
      const c = it.card || {};
      h += `<div class="sect"><label class="chk big"><input type="checkbox" data-card="on" ${c.on ? "checked" : ""}> 🗂 Carte indicative sur le plan</label>
        ${c.on ? `<div class="form">${this.field("Titre", `<input data-card="title" value="${esc(c.title)}">`)}${this.field("Texte", `<textarea data-card="text" rows="4" placeholder="Une info par ligne : responsable, horaires, n° de tel, consignes…">${esc(c.text)}</textarea>`)}${this.field("Couleur", `<input type="color" data-card="color" value="${c.color || "#0f172a"}">`)}${this.field("Taille texte (m)", `<input type="number" step="0.1" data-card="size" value="${c.size || ""}" placeholder="auto">`)}
          <label></label><div><button data-act="cardfill">Remplir avec les infos de l'élément</button></div></div><p class="muted">Glissez la carte sur le plan pour la placer.</p>` : ""}</div>`;
      // notes, fournisseur, contact (repris dans la liste d'implantation CSV)
      const nt = it.note || {};
      h += `<details class="sect" ${nt.texte || nt.fournisseur || nt.contact ? "open" : ""}><summary><b>📝 Notes, fournisseur, contact</b></summary><div class="form">
        ${this.field("Fournisseur", `<input data-note="fournisseur" value="${esc(nt.fournisseur || "")}" placeholder="Société, n° de devis…">`)}
        ${this.field("Contact", `<input data-note="contact" value="${esc(nt.contact || "")}" placeholder="Nom, téléphone">`)}
        ${this.field("Statut", `<select data-note="statut">${["", "À commander", "Commandé", "Livré", "Installé", "Contrôlé"].map(o => `<option ${o === (nt.statut || "") ? "selected" : ""}>${o}</option>`).join("")}</select>`)}
        ${this.field("Notes", `<textarea data-note="texte" rows="3" placeholder="Consignes, commentaires d'équipe…">${esc(nt.texte || "")}</textarea>`)}
      </div></details>`;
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
      const opts = C().list.filter(d => d.kind === "barrier" && !d.ramp).map(d => `<option value="${d.type}">${esc(d.name)}</option>`).join("");
      return `<div class="row"><button data-act="surround">🔁 Barrièrage automatique autour</button><select id="sur-type">${opts}</select> marge <input type="number" id="sur-m" value="2" step="0.5" style="width:52px"> m</div>`;
    },

    bindProps(box, it) {
      box.querySelectorAll("[data-f]").forEach(el => el.addEventListener("change", () => {
        const f = el.dataset.f;
        let v = el.type === "checkbox" ? el.checked : el.type === "number" ? parseFloat(el.value) : el.value;
        if (el.type === "number" && !isFinite(v)) return;
        if ((f === "w" || f === "h") && v <= 0) return;
        it[f] = v;
        if ((f === "w" || f === "h") && C().get(it.type).auto) C().fitToSize(it, it.w, it.h);
        S.commit();
      }));
      box.querySelectorAll("[data-p]").forEach(el => el.addEventListener("change", () => {
        const v = el.type === "checkbox" ? el.checked : el.type === "number" ? parseFloat(el.value) : el.value;
        it.props[el.dataset.p] = el.type === "number" && !isFinite(v) ? 0 : v;
        C().autoSize(it); // gradins / tables : l'emprise suit les réglages
        S.commit();
      }));
      box.querySelectorAll("[data-lens]").forEach(el => el.addEventListener("change", () => {
        const on = [...box.querySelectorAll("[data-lens]")].filter(x => x.checked).map(x => +x.dataset.lens);
        if (!on.length) { el.checked = true; this.msg("Gardez au moins une longueur"); return; }
        it.props.longueurs = on.sort((a, b) => b - a).join(" ");
        C().autoSize(it); S.commit();
      }));
      box.querySelectorAll("[data-card]").forEach(el => el.addEventListener(el.type === "checkbox" ? "change" : "input", () => {
        const c = FP.cards.ensure(it);
        const k = el.dataset.card;
        c[k] = el.type === "checkbox" ? el.checked : k === "size" ? parseFloat(el.value) || 0 : el.value;
        if (el.type === "checkbox") S.commit(); else FP.view.render();
      }));
      box.querySelectorAll("textarea[data-card], input[data-card]").forEach(el => el.addEventListener("change", () => S.commit()));
      box.querySelectorAll("[data-note]").forEach(el => el.addEventListener("change", () => {
        it.note = Object.assign({}, it.note, { [el.dataset.note]: el.value });
        if (!Object.values(it.note).some(Boolean)) delete it.note;
        S.commit();
      }));
      const act = (k, fn) => { const b = box.querySelector(`[data-act="${k}"]`); if (b) b.onclick = fn; };
      act("rot90", () => { it.rot = ((it.rot || 0) + 90) % 360; S.commit(); });
      act("lblreset", () => { delete it.lbl; S.commit(); });
      act("flipopen", () => { it.props.inverse = !it.props.inverse; S.commit(); }); // flèche seule : le texte ne bouge pas
      act("dup", () => S.duplicate([it.id]));
      act("del", () => S.remove([it.id]));
      act("front2", () => S.toFront([it.id], true));
      act("back", () => S.toFront([it.id], false));
      act("front", () => this.stageFront(it, parseFloat($("fosse").value) || 1.5));
      act("fittruss", () => {
        const dd = C().get(it.type);
        it.pts = FP.truss.fitLine(it.pts, !!it.closed, Object.assign({}, dd.defaults, it.props)).map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]);
        const r = C().quantities(it).short;
        this.msg(r > 0.004 ? `Recalé ; reste ${G.fmt(r)} m de manque` : "Ligne recalée : coins + éléments entiers, sans manque");
        S.commit();
      });
      act("fitpanels", () => {
        const mod = C().modOf(it);
        const pts = it.closed ? C().fitClosed(it.pts, mod) : C().fitPanels(it.pts, mod);
        it.pts = pts.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]);
        const q = C().quantities(it);
        this.msg(q.overlaps.length ? `Ajusté ; reste ${q.overlaps.length} chevauchement(s) : déplacez un sommet` : "Tracé ajusté en éléments entiers, sans chevauchement");
        S.commit();
      });
      act("surround", () => this.surround([it.id]));
      const setAng = a => { it.props.angle = +((((a % 360) + 360) % 360).toFixed(2)); S.commit(); };
      box.querySelectorAll('[data-act="fillrot"]').forEach(b => { b.onclick = () => setAng((+it.props.angle || 0) + +b.dataset.d); });
      act("fillaisle", () => { FP.tools.placeAt("alleeSieges"); this.msg("Cliquez les points de l'allée sur les chaises, double-clic pour finir (largeur réglable ensuite)"); });
      const fc = box.querySelector('[data-act-sel="fillcontent"]'); if (fc) fc.onchange = () => { FP.fill.setContent(it, fc.value); S.commit(); };
      act("fillside", () => setAng(FP.fill.longestSide(it)));
      act("fillflip", () => setAng((+it.props.angle || 0) + 180));
      act("fillopt", () => { const before = FP.fill.layout(it).count, b = FP.fill.optimise(it); setAng(b.ang + ((((+it.props.angle || 0) % 360) + 360) % 360 >= 180 ? 180 : 0)); this.msg(`Orientation ${G.fmt(b.ang, 0)}° : ${b.count} ${b.s.tables ? "tables" : "places"} (avant : ${before})`); });
      act("ramps", () => { const m = FP.cables.placeMissing(x => x.cable === it || x.band === it); this.msg(`${m.length} passe-câble(s) posé(s) aux croisements`); });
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
      h += this.arrangeHtml(its);
      h += `<div class="sect actions">${this.surroundHtml()}
        <div class="row"><button data-act="group">🔗 Grouper (Ctrl+G)</button>${its.some(i => i.group) ? '<button data-act="ungroup">Dissocier</button>' : ""}</div>
        <div class="row"><button data-act="dup">⧉ Dupliquer</button><button data-act="del" class="danger">🗑 Supprimer</button></div></div>`;
      box.innerHTML = h;
      const act = (k, fn) => { const b = box.querySelector(`[data-act="${k}"]`); if (b) b.onclick = fn; };
      act("surround", () => this.surround(its.map(i => i.id)));
      act("group", () => { const name = prompt("Nom du groupe ?", "Groupe"); if (name !== null) S.group(its.map(i => i.id), name || undefined); });
      act("ungroup", () => S.ungroup(its.map(i => i.id)));
      act("dup", () => S.duplicate(its.map(i => i.id)));
      act("del", () => S.remove(its.map(i => i.id)));
      act("dimcc", () => { S.addPath("dim", [G.center(its[0]), G.center(its[1])]); });
      this.bindArrange(box, its);
    },

    /* ---------- aligner / répartir (sélection multiple) ---------- */
    arrangeHtml(its) {
      const A = FP.arrange, sx = A.stats(its, "x"), sy = A.stats(its, "y"), n = sx.n, r = v => G.round(Math.max(0, v), 2);
      const b = (k, t, title, dis) => `<button data-arr="${k}" title="${title}"${dis ? " disabled" : ""}>${t}</button>`;
      const lk = its.some(i => S.locked(i));
      return `<div class="sect arrange"><b>Aligner</b>${n < 2 ? ` <span class="muted">(1 seul bloc : groupe entier sélectionné)</span>` : ""}
        <div class="row">${b("left", "⇤ Gauches", "Aligner les bords gauches")}${b("cx", "⇹ Centres", "Centrer horizontalement (même X)")}${b("right", "⇥ Droites", "Aligner les bords droits")}</div>
        <div class="row">${b("top", "⤒ Hauts", "Aligner les bords hauts")}${b("cy", "⇳ Milieux", "Centrer verticalement (même Y)")}${b("bottom", "⤓ Bas", "Aligner les bords bas")}</div>
        <div class="row"><label class="muted">Référence</label><select data-arr-ref>${lk ? `<option value="lock">éléments verrouillés 🔒</option>` : `<option value="sel">toute la sélection</option><option value="first">1er élément sélectionné</option>`}</select></div>
        <b>Répartir</b> <span class="muted">(entre le 1er et le dernier)</span>
        <div class="row">${b("dx-gaps", "↔ Espaces égaux", "Espaces égaux entre les éléments, horizontalement", n < 3)}${b("dx-centers", "↔ Entraxes égaux", "Distances centre à centre égales, horizontalement", n < 3)}</div>
        <div class="row">${b("dy-gaps", "↕ Espaces égaux", "Espaces égaux entre les éléments, verticalement", n < 3)}${b("dy-centers", "↕ Entraxes égaux", "Distances centre à centre égales, verticalement", n < 3)}</div>
        <b>Sur une largeur</b> <span class="muted">(depuis le bord gauche / haut)</span>
        <div class="row"><input type="number" step="0.1" min="0" data-arr-w value="${r(sx.extent)}" style="width:80px"> m ${b("wx", "↔ Répartir", "Répartir horizontalement sur cette largeur")}${b("wy", "↕ Répartir", "Répartir verticalement sur cette hauteur")}</div>
        <b>Espacement fixe</b> <span class="muted">(entre chaque élément)</span>
        <div class="row"><input type="number" step="0.1" min="0" data-arr-g value="${r(sx.gap)}" style="width:80px"> m ${b("gx", "↔ Espacer", "Espacement horizontal fixe")}${b("gy", "↕ Espacer", "Espacement vertical fixe")}</div>
        <div class="muted small">Occupé : ${G.fmt(sx.extent)} × ${G.fmt(sy.extent)} m · espace moyen ↔ ${G.fmt(sx.gap)} m, ↕ ${G.fmt(sy.gap)} m</div></div>`;
    },
    bindArrange(box, its) {
      const A = FP.arrange;
      const num = sel => parseFloat(String(box.querySelector(sel).value).replace(",", "."));
      const done = (n, txt) => { if (n === null) { this.msg("⚠ Les éléments ne tiennent pas dans cette largeur"); return; } if (n) { S.commit(); this.msg(txt); } };
      box.querySelectorAll("[data-arr]").forEach(bt => {
        bt.onclick = () => {
          const k = bt.dataset.arr, ref = (box.querySelector("[data-arr-ref]") || {}).value;
          if (["left", "cx", "right", "top", "cy", "bottom"].includes(k)) done(A.align(its, k, ref), "Éléments alignés");
          else if (k[0] === "d") { const [ax, mode] = [k[1], k.slice(3)]; done(A.distribute(its, ax, mode), "Éléments répartis"); }
          else if (k[0] === "w") done(A.spread(its, k[1], num("[data-arr-w]")), "Répartis sur " + G.fmt(num("[data-arr-w]")) + " m");
          else if (k[0] === "g") done(A.space(its, k[1], num("[data-arr-g]")), "Espacement " + G.fmt(num("[data-arr-g]")) + " m");
        };
      });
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

    /* ---------- liste des objets (par catégorie et groupe) ---------- */
    renderObjects() {
      const box = $("tab-objects"), q = this.objFilter || "";
      const norm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const its = S.doc.items.filter(it => it.type !== "dim").filter(it => { const d = C().get(it.type) || {}; return !q || norm([it.ref, d.name, it.props && it.props.nom, (it.note || {}).fournisseur, d.cat].join(" ")).includes(norm(q)); });
      const groups = S.doc.groups || {}, sel = new Set(S.sel);
      const row = it => { const d = C().get(it.type) || {}; return `<div class="obj ${sel.has(it.id) ? "on" : ""}" data-o="${it.id}"><span class="sw" style="background:${it.color}"></span><span class="nm"><b>${esc(it.ref || "")}</b> ${esc((it.props && it.props.nom) || d.name)}<i>${esc(C().summary(it))}</i></span><button data-oa="hide" title="Afficher / masquer">${it.hidden ? "🙈" : "👁"}</button><button data-oa="lock" title="Verrouiller">${it.locked ? "🔒" : "🔓"}</button></div>`; };
      let h = `<input id="obj-q" type="search" placeholder="Rechercher (réf., nom, fournisseur…)" value="${esc(q)}" style="width:100%;margin-bottom:8px">`;
      const inGroup = {};
      its.forEach(it => { if (it.group && groups[it.group]) (inGroup[it.group] = inGroup[it.group] || []).push(it); });
      Object.entries(inGroup).forEach(([g, list]) => { h += `<details open class="objgrp"><summary>🔗 <input data-gname="${g}" value="${esc(groups[g])}" title="Nom du groupe"> <i>${list.length}</i> <button data-gsel="${g}">Sélectionner</button></summary>${list.map(row).join("")}</details>`; });
      const cats = {};
      its.filter(it => !(it.group && groups[it.group])).forEach(it => { const c = (C().get(it.type) || {}).cat || "Autres"; (cats[c] = cats[c] || []).push(it); });
      Object.entries(cats).sort().forEach(([c, list]) => { h += `<details data-ocat="${esc(c)}" ${q || (this.openObj || {})[c] ? "open" : ""}><summary><b>${esc(c)}</b> <i>${list.length}</i></summary>${list.map(row).join("")}</details>`; });
      if (!its.length) h += '<p class="muted">Aucun objet.</p>';
      h += `<p class="muted">Clic = sélectionner et centrer · Maj+clic = ajouter à la sélection · <b>Ctrl+G</b> = grouper la sélection, <b>Ctrl+Maj+G</b> = dissocier.</p>`;
      box.innerHTML = h;
      this.openObj = this.openObj || {};
      box.querySelectorAll("details[data-ocat]").forEach(dt => dt.addEventListener("toggle", () => { if (!this.objFilter) this.openObj[dt.dataset.ocat] = dt.open; }));
      const inp = $("obj-q");
      inp.oninput = () => { this.objFilter = inp.value; const pos = inp.selectionStart; this.renderObjects(); const n = $("obj-q"); n.focus(); n.setSelectionRange(pos, pos); };
      box.querySelectorAll("[data-o]").forEach(r => r.onclick = e => {
        const it = S.item(r.dataset.o); if (!it) return;
        const a = e.target.dataset && e.target.dataset.oa;
        if (a === "hide") { it.hidden = !it.hidden; if (it.hidden) S.sel = S.sel.filter(x => x !== it.id); S.commit(); return; }
        if (a === "lock") { it.locked = !it.locked; S.commit(); return; }
        S.select(e.shiftKey ? [...new Set(S.sel.concat(it.id))] : [it.id]);
        const b = G.itemBBox(it), v = FP.view, c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], sz = v.size();
        v.x = sz.w / 2 - c[0] * v.s; v.y = sz.h / 2 - c[1] * v.s; v.render();
      });
      box.querySelectorAll("[data-gsel]").forEach(b => b.onclick = e => { e.preventDefault(); S.select(S.doc.items.filter(i => i.group === b.dataset.gsel).map(i => i.id)); });
      box.querySelectorAll("[data-gname]").forEach(i => { i.onclick = e => e.preventDefault(); i.onkeydown = e => e.stopPropagation(); i.onchange = () => { S.doc.groups[i.dataset.gname] = i.value; S.commit(); }; });
    },

    /* ---------- calques ---------- */
    renderLayers() {
      const box = $("tab-layers");
      box.innerHTML = `<p class="muted">Masquer / verrouiller une famille d'éléments (verrouillé = non déplaçable).</p>` + C().LAYERS.slice().reverse().map(l => {
        const st = S.layerState(l.id), n = S.doc.items.filter(i => i.layer === l.id).length;
        return `<div class="layer"><span class="sw" style="background:${l.color}"></span><span class="nm">${esc(l.name)} <i>${n}</i></span>
          <button data-l="${l.id}" data-a="hidden" title="Afficher / masquer">${st.hidden ? "🙈" : "👁"}</button><button data-l="${l.id}" data-a="locked" title="Verrouiller">${st.locked ? "🔒" : "🔓"}</button></div>`;
      }).join("") + `<h4>Fonds</h4>` + (S.doc.backgrounds.map(b => `<div class="layer"><span class="nm">${{ tiles: "🗺", vector: "⬡", svg: "🏢" }[b.kind] || "🖼"} ${esc(b.name || "")}</span><button data-b="${b.id}" data-a="edit" title="Ajuster : déplacer${b.kind === "image" ? ", redimensionner, tourner" : ""}">✥</button><button data-b="${b.id}" data-a="fit3" title="Caler sur un autre fond : 3 points sur celui-ci, puis les 3 mêmes sur l'autre">🎯</button><button data-b="${b.id}" data-a="hidden" title="Afficher / masquer">${b.hidden ? "🙈" : "👁"}</button></div>`).join("") || '<p class="muted">Aucun</p>') + `<button data-cmd="bg">Gérer les fonds…</button>`;
      box.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { const st = S.layerState(b.dataset.l); st[b.dataset.a] = !st[b.dataset.a]; if (st.hidden || st.locked) S.sel = S.sel.filter(id => { const it = S.item(id); return it && !S.layerState(it.layer).hidden; }); S.commit(); });
      box.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { const bg = FP.bg.get(b.dataset.b); if (!bg) return; if (b.dataset.a === "edit") FP.tools.startBgEdit(bg.id); else if (b.dataset.a === "fit3") FP.tools.startFit3(bg.id); else { bg.hidden = !bg.hidden; S.commit(); } });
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
