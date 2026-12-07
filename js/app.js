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
      $("scale-select").addEventListener("change", e => { const n = +e.target.value; if (n) V.setRatio(n); e.target.blur(); });
      $("file-open").addEventListener("change", e => { const f = e.target.files[0]; if (f) this.openFile(f); e.target.value = ""; });
      $("file-bg").addEventListener("change", e => { const f = e.target.files[0]; if (f) FP.bg.importFile(f); e.target.value = ""; });
      window.addEventListener("afterprint", () => {});
      if (!S.restoreAutosave()) S.commit();
      requestAnimationFrame(() => { V.fit(); if (!S.doc.items.length && !S.doc.backgrounds.length) FP.ui.msg("Bienvenue ! Commencez par « 🗺 Fond de plan » ou cliquez « Exemple »."); });
    },

    cmd(c) {
      const t = FP.tools;
      switch (c) {
        case "new": if (confirm("Nouveau plan ? Le plan actuel sera effacé (pensez à l'enregistrer).")) { S.reset(); V.fit(); } break;
        case "open": $("file-open").click(); break;
        case "save": this.save(); break;
        case "demo": if (!S.doc.items.length || confirm("Remplacer le plan actuel par l'exemple ?")) FP.demo(); break;
        case "bg": FP.bg.openDialog(); break;
        case "undo": S.undo(); break;
        case "redo": S.redo(); break;
        case "zoomin": V.zoomAt(V.size().w / 2, V.size().h / 2, 1.3); break;
        case "zoomout": V.zoomAt(V.size().w / 2, V.size().h / 2, 1 / 1.3); break;
        case "fit": V.fit(); break;
        case "report": FP.report.open(); break;
        case "png": FP.report.png(); break;
        case "print": FP.report.printDialog(); break;
      }
      if (t.tool === "draw" && c !== "zoomin" && c !== "zoomout" && c !== "fit") t.setTool("select");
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
