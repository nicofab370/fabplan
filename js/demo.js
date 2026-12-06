/* FabPlan — Plan de démonstration : un site festival complet. */
"use strict";
(function () {
  const FP = (window.FABPLAN = window.FABPLAN || {});

  FP.demo = function () {
    const st = FP.store;
    st.newDoc();
    st.meta = { name: "Festival Démo — Plan de site", event: "Festival Démo 2025", author: "Bureau technique", created: Date.now() };
    const add = (type, x, y, rot, patch, props) => {
      const def = FABPLAN_LIB_BY_TYPE[type];
      const it = st.addItem(def, x, y);
      it.rot = rot || 0;
      if (patch) Object.assign(it, patch);
      if (props) Object.assign(it.props, props);
      st.selected.clear();
      return it;
    };
    // scène + régie + backstage
    add("stage", 50, 12, 0, null, { nom: "Grande scène" });
    add("loge", 38, 12, 0);
    add("loge", 62, 12, 0);
    add("foh", 50, 34, 0, null, { nom: "Régie FOH" });
    add("crash", 50, 22, 0, { w: 16 });
    // élec
    add("elec125", 68, 8, 0, null, { zone: "Scène + backstage" });
    add("elec63", 30, 40, 0, null, { zone: "Restauration" });
    add("elec32", 70, 40, 0, null, { zone: "Éclairage" });
    add("groupe", 74, 14, 0);
    add("cable", 59, 10, 0, { w: 14, rot: 0 });
    // barrières file d'attente
    for (let i = 0; i < 6; i++) add("heras", 30 + i * 2, 30, 0, { w: 2 });
    for (let i = 0; i < 4; i++) add("nadar", 42 + i * 2.5, 26, 0);
    // structures
    add("chapiteau", 20, 45, 0, null, { nom: "Chapiteau scène 2" });
    add("tente5", 78, 45, 0, { nom: "Chill out" });
    add("tente3", 84, 45, 0, { nom: "Merch" });
    // restauration
    add("bar", 36, 46, 0, { nom: "Bar central" });
    add("bar", 60, 46, 0, { nom: "Bar scène 2" });
    add("foodtruck", 46, 52, 0);
    add("foodtruck", 54, 52, 0);
    // mobilier
    for (let i = 0; i < 3; i++) add("tableR", 44 + i * 3, 44, 0);
    add("tableRect", 66, 52, 0);
    // éclairage
    for (const [x, y] of [[15, 20], [35, 55], [65, 55], [85, 20], [50, 55]]) add("mat", x, y, 0, null, { zone: "Allées" });
    add("projecteur", 46, 16, 45);
    add("projecteur", 54, 16, -45);
    // secours
    add("poste", 12, 12, 0);
    add("extincteur", 44, 20, 0);
    add("extincteur", 56, 20, 0);
    add("extincteur", 36, 44, 0);
    add("issue", 50, 18, 0, { w: 3 });
    add("issue", 12, 17, 90, { w: 3 });
    add("rassemblement", 90, 12, 0, { capacite: 800 });
    add("dae", 20, 8, 0);
    add("sanitaire", 12, 30, 0);
    add("sanitaire", 88, 40, 0);
    // accès
    add("entree", 50, 58, 0, { nom: "Entrée principale" });
    add("entree", 10, 50, 90, { nom: "Entrée secondaire" });
    add("portail", 90, 25, 90, { usage: "Véhicules secours" });
    add("parking", 15, 58, 0, { places: 400 });
    add("cloture", 50, 4, 0, { w: 90 });
    add("nord", 92, 6, 0);
    st.pushHistory();
    st.emit("items"); st.emit("layers"); st.emit("selection");
    FP.render.fit();
    FP.main.msg("Plan de démonstration chargé");
  };

  /* Plan type "Service Incendie" de la Grand'Place de Louvain-la-Neuve :
     fond de plan OSM multi-résolution centré sur la Grand'Place + repères
     (rues/escaliers), tentes, points élec, secours — prêt à imprimer en PDF
     avec cartouche SDIS, légende, échelle graphique et date. */
  FP.demoLLN = function () {
    const st = FP.store;
    st.newDoc();
    st.meta = { name: "Grand'Place — Louvain-la-Neuve (plan type Service Incendie)", event: "Événement Grand'Place LLN", author: "Bureau technique", created: Date.now() };
    const LAT = 50.6687, LON = 4.6117; // Grand'Place, Louvain-la-Neuve
    const fond = st.addItem(FABPLAN_LIB_BY_TYPE["tiles"], 0, 0);
    fond.props.srcId = "osm"; fond.props.lat = LAT; fond.props.lon = LON;
    fond.props.zoom = 18; fond.props.opacity = 0.85;
    fond.props.attribution = "© OpenStreetMap contributors";
    st.selected.clear();
    const add = (type, dx, dy, rot, patch, props) => {
      const def = FABPLAN_LIB_BY_TYPE[type];
      const it = st.addItem(def, dx, dy);
      it.rot = rot || 0;
      if (patch) Object.assign(it, patch);
      if (props) Object.assign(it.props, props);
      st.selected.clear();
      return it;
    };
    // repères façon plan SDIS (rues / escaliers en étiquettes texte)
    add("texte", 0, -40, 0, null, { texte: "GRAND'PLACE", taille: 3.2 });
    add("texte", -32, -22, 0, null, { texte: "Rue Charlemagne", taille: 1.4 });
    add("texte", 30, -16, 0, null, { texte: "Escalier Grand'Place", taille: 1.4 });
    add("texte", -26, 20, 0, null, { texte: "Escalier Musée", taille: 1.4 });
    add("texte", 28, 22, 0, null, { texte: "Escalier AGORA", taille: 1.4 });
    // tentes / chapiteau (cercles verts du plan SDIS)
    add("tente5", -8, 0, 0, { color: "#22c55e" }, { nom: "Tente animation" });
    add("tente3", 7, -7, 0, { color: "#22c55e" }, { nom: "Tente info" });
    add("chapiteau", 12, 9, 0, { color: "#16a34a" }, { nom: "Chapiteau principal" });
    // points électriques (points rouges)
    add("elec63", -15, -9, 0, null, { zone: "Tentes / chapiteau" });
    add("elec32", 17, 3, 0, null, { zone: "Scène / son" });
    // secours & sécurité
    add("poste", -22, 13, 0);
    add("extincteur", -6, 7, 0, null, { localisation: "Près chapiteau" });
    add("extincteur", 13, -3, 0, null, { localisation: "Près scène" });
    add("issue", 0, -28, 0, { w: 3 });
    add("rassemblement", -36, 28, 0, { capacite: 1000 });
    add("dae", -18, -14, 0);
    add("nord", 36, -32, 0);
    st.pushHistory();
    st.emit("items"); st.emit("layers"); st.emit("selection");
    FP.render.fit();
    FP.main.msg("Plan type Grand'Place LLN chargé — fond OSM multi-résolution centré sur la Grand'Place ; PDF/Impression pour le cartouche SDIS + légende + échelle");
  };
})();
