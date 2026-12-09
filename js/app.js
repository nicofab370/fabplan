/* FabPlan — démarrage et commandes de la barre d'outils. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const S = FP.store, V = FP.view;
  const $ = id => document.getElementById(id);

  FP.app = {
    init() {
      V.init();
      FP.tools.init();
      FP.ui.init();
      document.querySelectorAll("[data-cmd]").forEach(b => b.addEventListener("click", () => this.cmd(b.dataset.cmd)));
      document.querySelectorAll("[data-tool]").forEach(b => b.addEventListener("click", () => {
        const t = b.dataset.tool;
        if (t === "measure") FP.tools.setTool("draw", "dim"); else FP.tools.setTool(t);
      }));
      const opt = (id, k) => $(id).addEventListener("change", e => { V.opts[k] = e.target.checked; V.render(); });
      opt("opt-snap", "snap"); opt("opt-grid", "grid"); opt("opt-labels", "labels"); opt("opt-cards", "cards");
      // épaisseur des traits (mémorisée dans ce navigateur)
      const saveStroke = () => { try { localStorage.setItem("fabplan-stroke", JSON.stringify({ k: V.opts.stroke, z: V.opts.strokeZoom })); } catch (e) { /* stockage indisponible */ } };
      try { const st = JSON.parse(localStorage.getItem("fabplan-stroke") || "null"); if (st) { V.opts.stroke = +st.k || 1; V.opts.strokeZoom = st.z !== false; } } catch (e) { /* rien */ }
      const showStroke = () => { $("opt-stroke").value = V.opts.stroke; $("opt-stroke-v").textContent = Math.round(V.opts.stroke * 100) + " %"; $("opt-strokezoom").checked = V.opts.strokeZoom; };
      showStroke();
      $("opt-stroke").addEventListener("input", e => { V.opts.stroke = +e.target.value; showStroke(); V.render(); saveStroke(); });
      $("opt-strokezoom").addEventListener("change", e => { V.opts.strokeZoom = e.target.checked; V.render(); saveStroke(); });
      $("scale-select").addEventListener("change", e => { const n = +e.target.value; if (n) V.setRatio(n); e.target.blur(); });
      $("file-open").addEventListener("change", e => { const f = e.target.files[0]; if (f) this.openFile(f); e.target.value = ""; });
      $("file-bg").addEventListener("change", e => { const f = e.target.files[0]; if (f) FP.bg.importFile(f); e.target.value = ""; });
      window.addEventListener("afterprint", () => {});
      if (/^#v=/.test(location.hash)) this.openShared(location.hash.slice(3));
      else if (!S.restoreAutosave()) S.commit();
      if (FP.cloud) FP.cloud.init();
      requestAnimationFrame(() => { V.fit(); if (!S.doc.items.length && !S.doc.backgrounds.length) FP.ui.msg("Bienvenue ! Commencez par « 🗺 Fond de plan » ou cliquez « Exemple »."); });
    },

    cmd(c) {
      const t = FP.tools;
      switch (c) {
        case "new": if (confirm("Nouveau plan ? Le plan actuel sera effacé (pensez à l'enregistrer).")) { S.reset(); V.fit(); } break;
        case "open": $("file-open").click(); break;
        case "save": this.save(); break;
        case "cloud": FP.cloud.open(); return;
        case "demo": if (!S.doc.items.length || confirm("Remplacer le plan actuel par l'exemple ?")) FP.demo(); break;
        case "bg": FP.bg.openDialog(); break;
        case "maprot": FP.tools.rotBar(!FP.tools.rotOpen); return;
        case "undo": S.undo(); break;
        case "redo": S.redo(); break;
        case "zoomin": V.zoomAt(V.size().w / 2, V.size().h / 2, 1.3); break;
        case "zoomout": V.zoomAt(V.size().w / 2, V.size().h / 2, 1 / 1.3); break;
        case "fit": V.fit(); break;
        case "report": FP.report.open(); break;
        case "v3d": FP.view3d.toggle(); return;
        case "structure": FP.structure.open(); return;
        case "share": this.shareDialog(); break;
        case "png": FP.report.png(); break;
        case "print": FP.report.printDialog(); break;
      }
      if (t.tool === "draw" && c !== "zoomin" && c !== "zoomout" && c !== "fit") t.setTool("select");
    },

    /* ---------- lien de partage en lecture seule : le plan entier compressé dans l'adresse (#v=…) ---------- */
    async packDoc(doc) {
      const bytes = new TextEncoder().encode(JSON.stringify(doc));
      const buf = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
      let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    async unpackDoc(s) {
      const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
      const buf = Uint8Array.from(bin, c => c.charCodeAt(0));
      return JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
    },
    async shareLink() {
      const doc = JSON.parse(JSON.stringify(S.doc)), dropped = [];
      // les fonds importés (images, PDF, OSM figé) sont trop lourds pour une adresse ; les cartes en ligne restent
      doc.backgrounds = doc.backgrounds.filter(b => { const keep = b.kind === "tiles" || b.kind === "vector"; if (!keep) dropped.push(b.name || b.kind); return keep; });
      let code = await this.packDoc(doc);
      if (code.length > 1500000) { (doc.customDefs || []).forEach(c => { c.img = ""; }); dropped.push("images de « Mes éléments »"); code = await this.packDoc(doc); }
      return { url: location.href.split("#")[0] + "#v=" + code, dropped, size: code.length };
    },
    async shareDialog() {
      if (typeof CompressionStream === "undefined") { alert("Ce navigateur ne permet pas de créer un lien (CompressionStream indisponible)."); return; }
      const r = await this.shareLink();
      FP.ui.modal(`<h2>🔗 Partager le plan</h2>
        <p>Toute personne qui ouvre ce lien voit le plan <b>en lecture seule</b> (navigation, zoom, liste des objets, rapport, impression) sans toucher à votre version. Le plan est contenu dans le lien lui-même : rien n'est envoyé sur un serveur.</p>
        <textarea id="share-url" readonly rows="4" style="width:100%;font-size:11px">${FP.esc(r.url)}</textarea>
        <div class="row" style="margin-top:8px"><button id="share-copy" class="primary">Copier le lien</button><a href="${FP.esc(r.url)}" target="_blank" rel="noopener"><button>Ouvrir l'aperçu</button></a><span class="muted">${Math.round(r.size / 1024)} Ko</span></div>
        ${r.dropped.length ? `<p class="muted">Non inclus (trop lourd pour un lien) : ${FP.esc(r.dropped.join(", "))}. Pour les transmettre, envoyez le fichier projet (Enregistrer) ou un PDF.</p>` : ""}
        ${r.size > 60000 ? '<p class="muted">⚠ Lien long : certaines messageries le coupent. Préférez l\'envoi du PDF ou du fichier projet si besoin.</p>' : ""}`);
      document.getElementById("share-copy").onclick = () => { const t = document.getElementById("share-url"); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(r.url) : Promise.reject()).catch(() => document.execCommand("copy")).finally(() => FP.ui.msg("Lien copié")); };
    },
    async openShared(code) {
      try {
        const doc = await this.unpackDoc(code);
        S.readonly = true;
        S.load(doc);
        this.setReadonly(true);
        requestAnimationFrame(() => V.fit());
      } catch (e) {
        alert("Lien de partage illisible ou incomplet : " + e.message);
        history.replaceState(null, "", location.pathname + location.search);
        if (!S.restoreAutosave()) S.commit();
      }
    },
    setReadonly(on) {
      S.readonly = on;
      document.body.classList.toggle("ro", on);
      const bar = $("robar");
      bar.classList.toggle("hidden", !on);
      if (on) {
        FP.tools.setTool("select");
        bar.innerHTML = `👁 Plan partagé — <b>lecture seule</b><button id="ro-copy">✎ Modifier une copie</button>`;
        $("ro-copy").onclick = () => {
          if (!confirm("Faire de ce plan votre plan de travail ? Il remplacera le plan enregistré automatiquement dans ce navigateur.")) return;
          history.replaceState(null, "", location.pathname + location.search);
          this.setReadonly(false); S.autosave(); FP.ui.refresh(); V.render();
          FP.ui.msg("Copie modifiable — pensez à « Enregistrer » le fichier projet.");
        };
      }
      FP.ui.refresh(); V.render();
    },

    save() {
      const name = (S.doc.meta.event || "plan").replace(/[^\w-]+/g, "_") + ".fabplan.json";
      this.download(name, S.serialize(), "application/json");
      FP.ui.msg("Projet enregistré : " + name);
    },
    openFile(f) {
      const fr = new FileReader();
      fr.onload = () => { try { S.load(fr.result); FP.bg.urls = {}; V.fit(); FP.ui.msg("Projet ouvert : " + f.name); } catch (e) { alert("Impossible d'ouvrir ce fichier : " + e.message); } };
      fr.readAsText(f);
    },
    download(name, data, type) {
      const blob = data instanceof Blob ? data : new Blob([data], { type });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
  };

  window.addEventListener("DOMContentLoaded", () => FP.app.init());
})(window);
