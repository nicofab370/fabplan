/* FabPlan — Amorçage et barre d'outils. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});

  FP.main = {
    msg(t) {
      const el = document.getElementById("st-msg");
      el.textContent = t;
      clearTimeout(this._t);
      this._t = setTimeout(() => { el.textContent = ""; }, 4000);
    },

    init() {
      FP.render.init();
      FP.interact.init();
      FP.panel.init();
      FP.fond.init();
      FP.import.init();

      const st = FP.store;
      const $ = id => document.getElementById(id);

      $("btn-new").onclick = () => { if (confirm("Nouveau plan ? Le plan courant sera effacé.")) { st.newDoc(); FP.render.fit(); } };
      $("btn-open").onclick = () => $("file-input").click();
      $("file-input").addEventListener("change", e => { if (e.target.files[0]) FP.export.openJson(e.target.files[0]); e.target.value = ""; });
      $("btn-save").onclick = () => FP.export.saveJson();
      $("btn-demo").onclick = () => FP.demo();
      $("btn-demo-lln").onclick = () => FP.demoLLN();
      $("btn-undo").onclick = () => st.undo();
      $("btn-redo").onclick = () => st.redo();
      $("btn-duplicate").onclick = () => st.duplicate([...st.selected]);
      $("btn-delete").onclick = () => st.removeItems([...st.selected]);

      $("tool-select").onclick = () => FP.interact.setTool("select");
      $("tool-hand").onclick = () => FP.interact.setTool("hand");
      $("tool-measure").onclick = () => FP.interact.setTool("measure");
      $("tool-text").onclick = () => FP.interact.setTool("text");
      $("tool-scale").onclick = () => FP.interact.setTool("scale");

      const zoom = f => { const v = st.view; const r = $("canvas").getBoundingClientRect(); const cx = r.width / 2, cy = r.height / 2; const [wx, wy] = FP.render.screenToWorld(cx, cy); v.scale = Math.min(400, Math.max(0.5, v.scale * f)); v.x = cx - wx * v.scale; v.y = cy - wy * v.scale; FP.render.render(); };
      $("btn-zoom-in").onclick = () => zoom(1.25);
      $("btn-zoom-out").onclick = () => zoom(1 / 1.25);
      $("btn-zoom-fit").onclick = () => FP.render.fit();
      $("btn-3d").onclick = () => FP.view3d.toggle();
      // zoom à une échelle exacte (1:N à 96 dpi -> pxParM = 3779.5/N), centré sur la vue
      $("zoom-scale").onchange = e => {
        const N = parseInt((e.target.value || "").replace("1:", ""), 10);
        if (!N) return;
        const v = st.view;
        const r = $("canvas").getBoundingClientRect();
        const cx = r.width / 2, cy = r.height / 2;
        const [wx, wy] = FP.render.screenToWorld(cx, cy);
        v.scale = 3779.5 / N;
        v.x = cx - wx * v.scale; v.y = cy - wy * v.scale;
        FP.render.render();
        FP.main.msg("Échelle réglée à 1:" + N + " (1 m = " + v.scale.toFixed(1) + " px à l'écran)");
      };

      $("chk-grid").onchange = e => { st.settings.grid = e.target.checked; st.emit("settings"); };
      $("chk-snap").onchange = e => { st.settings.snap = e.target.checked; st.emit("settings"); };
      $("chk-labels").onchange = e => { st.settings.labels = e.target.checked; st.emit("settings"); };
      $("labels-size").onchange = e => { st.settings.labelScale = parseFloat(e.target.value); st.emit("settings"); };

      $("btn-export-svg").onclick = () => FP.export.exportSvg();
      $("btn-export-png").onclick = () => FP.export.exportPng();
      $("btn-print").onclick = () => $("print-modal").classList.remove("hidden");
      $("btn-print-close").onclick = () => $("print-modal").classList.add("hidden");
      $("btn-print-go").onclick = () => { $("print-modal").classList.add("hidden"); FP.export.print(); };

      st.on("history", () => {
        $("btn-undo").disabled = !st.history.length;
        $("btn-redo").disabled = !st.future.length;
      });

      // premier rendu
      st.pushHistory();
      FP.render.fit();
      FP.interact.setTool("select");
    },
  };

  window.addEventListener("DOMContentLoaded", () => FP.main.init());
})();
