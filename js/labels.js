/* FabPlan — Étiquetage normalisé des objets (référencement + mentions réglementaires).
   Codes couleur usuels des plans de sécurité ERP :
   - électricité : jaune/noir (NFC 15-100)
   - extincteur / secours incendie : rouge (NF EN 3)
   - issue de secours : vert (balisage évacuation / BAES)
   - point de rassemblement : bleu
   - scène / structures : couleur du calque */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});
  const esc = window.FABPLAN_ESC;

  const CAT_STYLE = {
    fond:         { color: "#52525b", title: "FOND DE CARTE" },
    scenes:       { color: "#7c3aed", title: "SCÈNE" },
    electricite:  { color: "#eab308", title: "POINT ÉLECTRIQUE" },
    barrieres:    { color: "#ea580c", title: "BARRIÈRE" },
    structures:   { color: "#0284c7", title: "STRUCTURE" },
    restauration: { color: "#e11d48", title: "RESTAURATION" },
    mobilier:     { color: "#6b7280", title: "MOBILIER" },
    eclairage:    { color: "#c026d3", title: "ÉCLAIRAGE" },
    secours:      { color: "#16a34a", title: "SECOURS" },
    acces:        { color: "#2563eb", title: "ACCÈS" },
    annotations:  { color: "#374151", title: "NOTE" },
  };

  function styleFor(it) {
    if (it.type === "extincteur" || it.type === "poste" || it.type === "dae") return { color: "#dc2626", title: it.type === "poste" ? "POSTE DE SECOURS" : it.type === "dae" ? "DAE" : "EXTINCTEUR" };
    if (it.type === "issue") return { color: "#16a34a", title: "ISSUE DE SECOURS" };
    if (it.type === "rassemblement") return { color: "#2563eb", title: "POINT DE RASSEMBLEMENT" };
    const layer = FABPLAN_LAYERS.find(l => l.id === it.layer);
    return CAT_STYLE[layer ? layer.id : "annotations"] || CAT_STYLE.annotations;
  }

  /* Construit le contenu structuré de l'étiquette selon le type (normes). */
  FP.labelFor = function (it) {
    const st = styleFor(it);
    const p = it.props || {};
    const lines = [];
    const head = (it.ref ? it.ref + " — " : "") + st.title;
    switch (it.type) {
      case "stage":
        lines.push(`${it.w} × ${it.h} m`);
        if (p.hauteur) lines.push(`H podium : ${p.hauteur} m`);
        if (p.charge) lines.push(`Charge : ${p.charge} kg/m²`);
        if (p.issues) lines.push(`Issues : ${p.issues}`);
        if (p.nom) lines.push(p.nom);
        break;
      case "foh":
        lines.push(`${it.w} × ${it.h} m`);
        if (p.distance) lines.push(`Dist. scène : ${p.distance} m`);
        if (p.barriere) lines.push("Protégée (barrière)");
        break;
      case "elec32": case "elec63": case "elec125":
        lines.push(`${p.tension || "400"} V — ${p.intensite || "?"} A`);
        if (p.puissance) lines.push(`${p.puissance} kVA`);
        lines.push(p.diff ? "Diff. 30 mA ✓" : "Diff. 30 mA ✗");
        if (p.section) lines.push(`Câble ${p.section} mm²`);
        if (p.nfc) lines.push("NFC 15-100 ✓");
        if (p.zone) lines.push(`Zone : ${p.zone}`);
        break;
      case "groupe":
        lines.push(`${p.puissance || "?"} kVA — ${p.carburant || ""}`);
        if (p.autonomie) lines.push(`Autonomie ${p.autonomie} h`);
        if (p.bac) lines.push("Bac de rétention ✓");
        if (p.zone) lines.push(`Zone : ${p.zone}`);
        break;
      case "cable":
        lines.push(`${p.section || "?"} mm² — ${p.intensite || "?"} A`);
        lines.push(`Pose : ${p.pose || "—"}`);
        lines.push(`${p.origine || "?"} → ${p.destination || "?"}`);
        break;
      case "heras": case "nadar": case "crash":
        lines.push(`${it.w} m — ${p.type || p.fonction || ""}`);
        if (p.fonction) lines.push(p.fonction);
        break;
      case "cloture":
        lines.push(`${it.w} m — h ${p.hauteur || 2} m`);
        lines.push(p.type || "");
        break;
      case "portail":
        lines.push(`${p.largeur || it.w} m libres — ${p.usage || ""}`);
        if (p.surveillance) lines.push("Surveillé ✓");
        break;
      case "tente3": case "tente5": case "chapiteau":
        lines.push(`${it.w} × ${it.h} m`);
        if (p.effectif) lines.push(`Effectif max : ${p.effectif}`);
        if (p.issues) lines.push(`Issues : ${p.issues} × ${p.largeurIssue || 1.4} m`);
        if (p.ancrage) lines.push("Lestage conforme ✓");
        if (p.erp) lines.push("ERP 5ᵉ catégorie");
        break;
      case "bar": case "foodtruck":
        if (p.nom) lines.push(p.nom);
        if (p.servants) lines.push(`${p.servants} servants`);
        if (p.gaz) lines.push("Gaz conforme");
        break;
      case "mat":
        lines.push(`H ${p.hauteur || "?"} m — ${p.puissance || "?"} W`);
        lines.push(p.type || "");
        if (p.zone) lines.push(p.zone);
        break;
      case "projecteur":
        lines.push(`${p.puissance || "?"} W — ${p.type || ""}`);
        if (p.circuit) lines.push(`Sur ${p.circuit}`);
        break;
      case "extincteur":
        lines.push(p.typeExt || "");
        lines.push(p.norme ? "NF EN 3 ✓" : "NF EN 3 ✗");
        if (p.controle) lines.push(`Contrôle : ${p.controle}`);
        if (p.localisation) lines.push(p.localisation);
        break;
      case "issue":
        lines.push(`Issue n°${p.numero || "?"} — ${p.largeur || it.w} m`);
        if (p.baes) lines.push("BAES ✓");
        if (p.eclairage) lines.push("Éclairage sécu ✓");
        if (p.sens) lines.push(`→ ${p.sens}`);
        break;
      case "rassemblement":
        lines.push(`Capacité : ${p.capacite || "?"} pers.`);
        if (p.balisage) lines.push("Balisage ✓");
        break;
      case "poste":
        lines.push(`${p.effectif || "?"} secouristes`);
        if (p.ambulance) lines.push("Poste ambulance ✓");
        if (p.acces) lines.push("Accès véhicules ✓");
        break;
      case "sanitaire":
        lines.push(`${p.nb || "?"} cabines` + (p.pmr ? " + PMR" : ""));
        break;
      case "dae":
        if (p.localisation) lines.push(p.localisation);
        if (p.signalisation) lines.push("Signalétique ✓");
        break;
      case "entree":
        if (p.nom) lines.push(p.nom);
        lines.push(`${p.controles || "?"} postes` + (p.pmr ? " — PMR ✓" : ""));
        break;
      case "parking":
        lines.push(`${p.places || "?"} places` + (p.pmr ? ` (${p.pmr} PMR)` : ""));
        break;
      case "texte":
        return { head: "NOTE", color: st.color, lines: [p.texte || ""] };
      default:
        if (p.nom) lines.push(p.nom);
        lines.push(`${it.w} × ${it.h} m`);
    }
    return { head, color: st.color, lines };
  };

  /* SVG de l'étiquette (unités = mètres, posée à côté de l'objet). */
  FP.labelSvg = function (it, opts) {
    opts = opts || {};
    const L = FP.labelFor(it);
    const fs = opts.fs || 0.85;          // taille de police en mètres
    const pad = fs * 0.55;
    const wText = Math.max(...[L.head, ...L.lines].map(t => t.length)) * fs * 0.62 + pad * 2;
    const hh = (1 + L.lines.length) * fs * 1.35 + pad * 2;
    let rows = "";
    rows += `<rect x="0" y="0" width="${wText}" height="${hh}" rx="${fs*0.25}" fill="#ffffff" stroke="${L.color}" stroke-width="${fs*0.09}"/>`;
    rows += `<rect x="0" y="0" width="${wText}" height="${fs*1.5 + pad*1.1}" rx="${fs*0.25}" fill="${L.color}"/>`;
    rows += `<rect x="0" y="${fs*1.5 + pad*0.2}" width="${wText}" height="${pad*0.9}" fill="${L.color}"/>`;
    rows += `<text x="${pad}" y="${fs*1.28 + pad*0.55}" font-size="${fs*1.05}" font-weight="700" fill="#fff" font-family="Arial">${esc(L.head)}</text>`;
    L.lines.forEach((ln, i) => {
      rows += `<text x="${pad}" y="${pad*1.8 + fs*1.5 + i * fs * 1.35}" font-size="${fs*0.92}" fill="#111" font-family="Arial">${esc(ln)}</text>`;
    });
    return { svg: rows, w: wText, h: hh };
  };
})();
