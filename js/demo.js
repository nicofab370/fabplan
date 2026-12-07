/* FabPlan — plan d'exemple : petit festival urbain (sans fond, fonctionne hors-ligne). */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});

  FP.demo = function () {
    const S = FP.store;
    S.reset();
    Object.assign(S.doc.meta, { event: "Festival d'exemple", title: "Plan d'implantation général", client: "Organisateur", author: "Bureau technique", notes: "Plan d'exemple FabPlan — à adapter au site réel." });
    const items = [];
    const add = (type, x, y, o) => {
      const d = FP.catalog.get(type);
      const it = { id: S.uid(), type, x, y, rot: 0, w: d.w, h: d.h, color: d.color, layer: d.layer, ref: d.noRef ? "" : S.nextRef(d.ref), props: JSON.parse(JSON.stringify(d.defaults)) };
      if (o) { Object.assign(it.props, o.props || {}); delete o.props; Object.assign(it, o); }
      if (d.auto) FP.catalog.autoSize(it);
      items.push(it); return it;
    };
    const path = (type, pts, closed, props) => {
      const d = FP.catalog.get(type);
      const it = { id: S.uid(), type, pts, closed: !!(closed || d.closed), color: d.color, layer: d.layer, ref: d.noRef ? "" : S.nextRef(d.ref), props: Object.assign(JSON.parse(JSON.stringify(d.defaults)), props || {}) };
      items.push(it); return it;
    };

    // zones
    path("perimetre", [[-4, -4], [87, -4], [87, 66], [-4, 66]]);
    path("zonePublic", [[-3, 23], [86, 23], [86, 65], [-3, 65]], true, { nom: "ZONE PUBLIC", densite: 2, effectif: 1800 });
    path("zoneBack", [[20, 0], [62, 0], [62, 12], [20, 12]], true, { nom: "BACKSTAGE" });
    path("zoneTech", [[66, 2], [82, 2], [82, 14], [66, 14]], true, { nom: "TECHNIQUE / STOCK" });
    // scène
    const sc = add("stage", 41, 16, { w: 14, h: 8, props: { nom: "SCÈNE 14×8" } });
    add("wing", 32, 16, { w: 4, h: 8 }); add("wing", 50, 16, { w: 4, h: 8 });
    add("screen", 26, 18, { rot: 90, w: 4 }); add("screen", 56, 18, { rot: 90, w: 4 });
    add("foh", 41, 44, { props: { distance: 24 } });
    // crash barrière front de scène
    path("crash", [[33.5, 20], [33.5, 23], [48.5, 23], [48.5, 20]], false, { fonction: "Front de scène (fosse 3 m)" });
    // bars et restauration
    const b1 = add("bar", 10, 30, { rot: 90, props: { nom: "BAR 1" } });
    add("bar", 72, 30, { rot: 90, props: { nom: "BAR 2" } });
    add("foodtruck", 16, 57, { props: { nom: "FOODTRUCK 1" } });
    add("foodtruck", 26, 57, { props: { nom: "FOODTRUCK 2" } });
    add("tent5x5", 60, 55, { props: { nom: "MERCH" } });
    add("tent3x3", 70, 55, { props: { nom: "INFO" } });
    add("chairBlock", 41, 53.5, { props: { places: 22, rangs: 5, alleeC: 1.2, numeros: true } });
    // backstage
    add("tent6x6", 26, 6, { props: { nom: "LOGES" } });
    add("container", 54, 5, { props: { nom: "PRODUCTION" } });
    // électricité
    const ge = add("groupe", 74, 6, { props: { kva: 200 } });
    add("elec125", 62, 18);
    add("elec63", 12, 43); add("elec32", 70, 43);
    path("cable", [[72, 6], [66, 6], [64, 10], [62, 18]], false, { section: 35, intensite: 125 });
    path("cable", [[62, 18], [62, 24], [44, 24], [44, 44]], false, { section: 6, intensite: 32 });
    add("mat", 4, 30); add("mat", 78, 30); add("mat", 41, 62);
    // barrièrage de site avec ouvertures (entrée sud, sorties est/ouest) — Heras 3,5 m : longueurs en panneaux entiers
    path("heras", [[31, 66], [-4, 66], [-4, 41.5]], false, { fonction: "Clôture de site" });
    path("heras", [[-4, 34.5], [-4, -4], [87, -4], [87, 34.5]], false, { fonction: "Clôture de site" });
    path("heras", [[87, 41.5], [87, 66], [52, 66]], false, { fonction: "Clôture de site" });
    path("nadar", [[34, 66], [34, 73.5]], false, { fonction: "Couloirs d'entrée" });
    path("nadar", [[48, 66], [48, 73.5]], false, { fonction: "Couloirs d'entrée" });
    add("entree", 41, 68.5, { w: 18, h: 3, props: { nom: "ENTRÉE PUBLIC", couloirs: 3, largeur: 18 } });
    // sorties de secours
    add("issue", -4, 38, { rot: 90, w: 5, h: 1.2, props: { largeur: 5 } });
    add("issue", 87, 38, { rot: 270, w: 5, h: 1.2, props: { largeur: 5 } });
    add("issue", 41, 66, { rot: 180, w: 4, h: 1.2, props: { largeur: 4 } });
    add("issue", 32.5, 66, { rot: 180, w: 2.5, h: 1.2, props: { largeur: 2.5 } });
    add("issue", 50, 66, { rot: 180, w: 2.5, h: 1.2, props: { largeur: 2.5 } });
    add("baes", -3, 34.3); add("baes", 86, 34.3); add("baes", 38.5, 65);
    // secours
    add("secours", 6, 4, { props: { nom: "POSTE DE SECOURS" } });
    add("dae", 10, 2);
    add("rassemblement", 96, 37);
    add("securite", 45, 62);
    add("extincteur", 13, 25); add("extincteur", 69, 25); add("extincteur", 48, 9.5);
    add("extincteur", 72, 10); add("extincteur", 21, 54); add("extincteur", 41, 40);
    add("extincteur", 14, 46.5); add("extincteur", 68, 46.5); add("extincteur", 60, 21);
    // sanitaires et eau (1800 pers. : 11 WC dont 1 PMR, 6 places d'urinoir, 4 robinets, 3 lave-mains)
    add("blocsan", 80, 50, { rot: 90, props: { nom: "BLOC SANITAIRE", cabines: 4, pmr: 0, urinoirs: 0, lavabos: 2, douches: 0 } });
    [74.5, 75.8, 77.1, 78.4, 79.7, 81].forEach(x => add("wc", x, 61));
    add("wcpmr", 83.3, 60.5);
    add("urinoir", 75, 46.5, { props: { places: 6, type: "Urinoir 6 places" } });
    add("eau", 76, 52, { props: { robinets: 4 } });
    add("lavemains", 76, 57);
    add("poubelle", 30, 40); add("poubelle", 52, 40); add("poubelle", 20, 60); add("poubelle", 62, 60);
    add("conteneur", 60, 7, { props: { nom: "DÉCHETS", volume: 1.1 } });
    // voie pompiers (extérieure, longe la clôture est)
    path("voiePompiers", [[92, 72], [92, -10], [60, -10]], false);
    path("allee", [[41, 26], [41, 40]], false, { nom: "Allée centrale", largeur: 3 });
    add("acces_secours", 86, 20, { rot: 90, w: 4, h: 2 });
    path("evac", [[60, 37], [84, 37]], false);
    // implantation
    add("refpoint", -4, -4, { props: { description: "Angle nord-ouest de la place (borne)" } });
    path("dim", [[34.5, 12], [47.5, 12]], false);
    path("dim", [[41, 20], [41, 40]], false, { texte: "scène → FOH" });
    // cartes indicatives
    sc.card = { on: true, title: "SCÈNE — " + sc.ref, text: "Plateau 14 × 8 m, H 1,20 m\nCharge 500 kg/m²\nResp. : régisseur général", color: "#7c3aed", dx: 2, dy: -24 };
    ge.card = { on: true, title: "GROUPE 200 kVA", text: "Bac de rétention + extincteur CO₂\nZone barriérée, accès technique", color: "#b45309", dx: 4, dy: 22 };
    b1.card = { on: true, title: "BAR 1", text: "2 × 32A · frigo · point d'eau", color: "#db2777", dx: 0, dy: -12 };

    S.doc.items = items;
    S.sel = [];
    S.commit();
    FP.view.fit();
  };
})(typeof window !== "undefined" ? window : globalThis);
