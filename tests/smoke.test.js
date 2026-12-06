/* FabPlan — tests automatiques (node tests/smoke.test.js, zéro dépendance).
   Couvre : intégrité de la bibliothèque, refs auto, étiquetage normé,
   sérialisation, undo/redo, exports, et cohérence statique de la page index.html. */
"use strict";
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
global.window = global;

require(path.join(ROOT, "js/library.js"));
require(path.join(ROOT, "js/store.js"));
require(path.join(ROOT, "js/labels.js"));
const FP = global.FABPLAN;
FP.render = { layerVisible: () => true };
require(path.join(ROOT, "js/export.js"));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name + "\n    " + e.message); process.exitCode = 1; }
}

console.log("FabPlan — smoke tests");

test("la bibliothèque contient au moins 30 blocs valides", () => {
  assert.ok(FABPLAN_LIB.length >= 30, "moins de 30 blocs");
  const types = new Set();
  FABPLAN_LIB.forEach(d => {
    assert.ok(d.type && d.name && d.cat && d.layer, "définition incomplète: " + d.type);
    assert.ok(!types.has(d.type), "type doublon: " + d.type);
    types.add(d.type);
    assert.ok(FABPLAN_LIB_BY_TYPE[d.type] === d, "index by type cassé: " + d.type);
    assert.ok(typeof d.draw === "function" && typeof d.pic === "string", "draw/pic manquant: " + d.type);
    if (!d.noRef) assert.ok(d.refPrefix, "refPrefix manquant: " + d.type);
  });
});

test("chaque bloc se dessine en SVG valide (échelle mètre)", () => {
  FABPLAN_LIB.filter(d => d.type !== "tiles").forEach(d => {
    const out = d.draw(d.w, d.h, { color: d.color, props: d.defaults });
    assert.ok(typeof out === "string" && out.includes("<"), "draw vide: " + d.type);
  });
});

test("les calques couvrent toutes les couches des blocs", () => {
  const layerIds = new Set(FABPLAN_LAYERS.map(l => l.id));
  FABPLAN_LIB.forEach(d => assert.ok(layerIds.has(d.layer), "calque inconnu: " + d.layer + " pour " + d.type));
});

test("références automatiques incrémentales par préfixe", () => {
  const st = FP.store;
  st.newDoc();
  const a = st.addItem(FABPLAN_LIB_BY_TYPE["stage"], 0, 0);
  const b = st.addItem(FABPLAN_LIB_BY_TYPE["stage"], 5, 5);
  const e = st.addItem(FABPLAN_LIB_BY_TYPE["elec63"], 9, 9);
  assert.strictEqual(a.ref, "SC-01");
  assert.strictEqual(b.ref, "SC-02");
  assert.strictEqual(e.ref, "ELEC-01");
});

test("étiquetage normé : mentions réglementaires présentes", () => {
  const st = FP.store;
  st.newDoc();
  const elec = st.addItem(FABPLAN_LIB_BY_TYPE["elec125"], 0, 0);
  const ext = st.addItem(FABPLAN_LIB_BY_TYPE["extincteur"], 1, 1);
  const iss = st.addItem(FABPLAN_LIB_BY_TYPE["issue"], 2, 2);
  const pra = st.addItem(FABPLAN_LIB_BY_TYPE["rassemblement"], 3, 3);
  const lElec = FP.labelFor(elec).lines.join(" ");
  assert.ok(lElec.includes("NFC 15-100"), "NFC 15-100 absent");
  assert.ok(lElec.includes("Diff. 30 mA"), "différentiel absent");
  const lExt = FP.labelFor(ext).lines.join(" ");
  assert.ok(lExt.includes("NF EN 3"), "NF EN 3 absent");
  const lIss = FP.labelFor(iss).lines.join(" ");
  assert.ok(lIss.includes("BAES"), "BAES absent");
  assert.strictEqual(FP.labelFor(pra).color, "#2563eb", "PRA pas bleu");
  assert.strictEqual(FP.labelFor(ext).color, "#dc2626", "extincteur pas rouge");
});

test("l'étiquette SVG se génère pour tout type référencé", () => {
  const st = FP.store;
  st.newDoc();
  FABPLAN_LIB.filter(d => !d.noRef).forEach(d => {
    const it = st.addItem(d, 0, 0);
    const L = FP.labelSvg(it);
    assert.ok(L.svg.includes("<rect") && L.w > 0 && L.h > 0, "étiquette invalide: " + d.type);
  });
});

test("sérialisation / rechargement du projet (JSON)", () => {
  const st = FP.store;
  st.newDoc();
  st.addItem(FABPLAN_LIB_BY_TYPE["heras"], 1, 2);
  st.addItem(FABPLAN_LIB_BY_TYPE["nadar"], 3, 4);
  const json = st.serialize();
  const before = st.items.length;
  st.load(json);
  assert.strictEqual(st.items.length, before, "perte d'objets au reload");
  assert.ok(st.counters.HER >= 1, "compteurs perdus");
});

test("undo / redo", () => {
  const st = FP.store;
  st.newDoc();
  st.addItem(FABPLAN_LIB_BY_TYPE["crash"], 0, 0);
  const n = st.items.length;
  st.undo();
  assert.strictEqual(st.items.length, 0, "undo n'a pas tout retiré");
  st.redo();
  assert.strictEqual(st.items.length, n, "redo n'a pas restauré");
});

test("duplication génère une nouvelle référence", () => {
  const st = FP.store;
  st.newDoc();
  const a = st.addItem(FABPLAN_LIB_BY_TYPE["elec32"], 0, 0);
  st.select([a.id]);
  st.duplicate([a.id]);
  const b = st.items.find(i => i.id !== a.id);
  assert.ok(b && b.ref !== a.ref, "ref dupliquée");
});

test("export SVG du plan", () => {
  const st = FP.store;
  st.newDoc();
  st.addItem(FABPLAN_LIB_BY_TYPE["stage"], 50, 12);
  const svg = FP.export.svgString(true, true);
  assert.ok(svg.startsWith("<?xml") && svg.includes("<svg") && svg.includes("</svg>"));
  assert.ok(svg.includes("SCÈNE"), "symbole scène absent du SVG");
});

test("feuille d'impression : cartouche, légende, échelle, flèche nord", () => {
  const st = FP.store;
  st.newDoc();
  st.addItem(FABPLAN_LIB_BY_TYPE["stage"], 50, 12);
  st.addItem(FABPLAN_LIB_BY_TYPE["extincteur"], 44, 20);
  st.addItem(FABPLAN_LIB_BY_TYPE["nord"], 92, 6);
  const sheet = FP.export.sheetSvg({ scale: 200, format: "A0L", event: "Fest", title: "Plan de masse", author: "BT", visa: "", cartouche: true, north: true });
  ["LÉGENDE", "VISA SDIS", "1:200", "20 m", "ÉVÉNEMENT", "INDICE A"].forEach(m =>
    assert.ok(sheet.includes(m), "élément de cartouche absent: " + m));
});

test("cohérence statique : index.html référence des fichiers existants", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const srcs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]).filter(u => !u.startsWith("http"));
  srcs.forEach(s => assert.ok(fs.existsSync(path.join(ROOT, s)), "asset introuvable: " + s));
  FABPLAN_LIB; // chargé
  ["js/library.js", "js/store.js", "js/labels.js", "js/render.js", "js/interact.js", "js/panel.js", "js/export.js", "js/fond.js", "js/import.js", "js/view3d.js", "js/demo.js", "js/main.js"]
    .forEach(s => assert.ok(html.includes(s), "script non chargé dans index.html: " + s));
});

test("cohérence statique : chaque getElementById a un id dans index.html ou créé dynamiquement", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  // id créés dynamiquement dans le JS (groupes SVG du moteur de rendu, balises injectées)
  fs.readdirSync(path.join(ROOT, "js")).forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, "js", f), "utf8");
    [...src.matchAll(/id\s*=\s*"([^"]+)"/g)].forEach(m => ids.add(m[1]));
  });
  ["main.js", "render.js", "interact.js", "panel.js", "export.js"].forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, "js", f), "utf8");
    [...src.matchAll(/getElementById\(["'`]([^"'`]+)["'`]\)/g)].forEach(m => {
      assert.ok(ids.has(m[1]), `${f}: id "${m[1]}" absent de index.html`);
    });
  });
});

test("calque fond de carte présent en première position", () => {
  assert.strictEqual(FABPLAN_LAYERS[0].id, "fond");
  const img = FABPLAN_LIB_BY_TYPE["image"];
  assert.ok(img && img.hidden && img.layer === "fond", "bloc image fond mal configuré");
});

test("gamme électricité élargie (coffrets, bornes CEE, armoires 250/400A, transfo)", () => {
  ["elec16", "elec250", "elec400", "tableau", "cee16", "cee32", "cee63", "transfo"].forEach(t => {
    const d = FABPLAN_LIB_BY_TYPE[t];
    assert.ok(d, "type manquant: " + t);
    assert.strictEqual(d.layer, "electricite");
    assert.ok(d.draw(d.w, d.h, { color: d.color, props: d.defaults }).includes("<"), "draw KO: " + t);
  });
  const cee = FABPLAN_LIB_BY_TYPE["cee63"];
  assert.strictEqual(cee.defaults.intensite, 63);
  assert.ok(cee.refPrefix === "PRC");
});

test("bloc image : placeholder sans source, <image> avec source", () => {
  const d = FABPLAN_LIB_BY_TYPE["image"];
  const sansSrc = d.draw(100, 60, { color: "#d4d4d8", props: { src: "", opacity: 0.6, attribution: "" } });
  assert.ok(sansSrc.includes("<rect"), "placeholder attendu sans src");
  const avecSrc = d.draw(100, 60, { color: "#d4d4d8", props: { src: "data:image/png;base64,xxx", opacity: 0.5, attribution: "© OpenStreetMap contributors" } });
  assert.ok(avecSrc.includes("<image") && avecSrc.includes("OpenStreetMap"), "image/attribution attendues");
});

test("géométrie tuiles OSM : m/px cohérent", () => {
  // zoom 17, Paris (~48.85°N) => ~0.786 m/px ; zoom 19 => ~0.196 m/px
  const mpp = (lat, z) => (156543.03392804097 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, z);
  assert.ok(Math.abs(mpp(48.85, 17) - 0.786) < 0.005, "mpp z17 Paris: " + mpp(48.85, 17));
  assert.ok(Math.abs(mpp(48.85, 19) - 0.196) < 0.005, "mpp z19 Paris: " + mpp(48.85, 19));
  assert.ok(Math.abs(mpp(0, 0) - 156543.03) < 0.01, "mpp équateur z0");
});

test("sources de fond belges présentes et URLs correctes", () => {
  require(path.join(ROOT, "js/fond.js"));
  const fond = FP.fond;
  ["be-ngi", "be-vl-ortho", "be-vl-grb", "be-wa-ortho", "osm", "ign"].forEach(s =>
    assert.ok(fond.sources[s], "source manquante: " + s));
  const uVl = fond.tileUrl("be-vl-ortho", 17, 17000, 11000);
  assert.ok(uVl.includes("geo.api.vlaanderen.be") && uVl.includes("LAYER=omwrgbmrvl") && uVl.includes("GoogleMapsVL"), uVl);
  const uGrb = fond.tileUrl("be-vl-grb", 17, 17000, 11000);
  assert.ok(uGrb.includes("LAYER=grb_bsk") && uGrb.includes("GRB/wmts"), uGrb);
  const uNgi = fond.tileUrl("be-ngi", 17, 17000, 11000);
  assert.ok(uNgi.includes("ngi.be") && uNgi.includes("3857"), uNgi);
  const uWa = fond.tileUrl("be-wa-ortho", 17, 17000, 11000);
  assert.ok(uWa.includes("geoservices.wallonie.be") && uWa.includes("WMSServer") && uWa.includes("SRS=EPSG:3857") && uWa.includes("BBOX=") && uWa.includes("REQUEST=GetMap"), uWa);
  const uOsm = fond.tileUrl("osm", 17, 17000, 11000);
  assert.strictEqual(uOsm, "https://tile.openstreetmap.org/17/17000/11000.png");
});

test("tuile de Bruxelles (50.85°N, 4.35°E) cohérente en z17", () => {
  const [fx, fy] = FP.fond.lonLatToTile(4.35, 50.85, 17);
  const n = Math.pow(2, 17);
  assert.ok(fx > 0 && fx < n && fy > 0 && fy < n, "tuile hors limites");
  assert.ok(Math.abs(FP.fond.mppAt(50.85, 17) - 0.754) < 0.005, "mpp z17 Bruxelles: " + FP.fond.mppAt(50.85, 17));
});

test("registre élargi : >=12 bases de cartes, URLs valides, ordre z/y/x ESRI, repli auto", () => {
  const ids = Object.keys(FP.fond.sources);
  assert.ok(ids.length >= 12, "seulement " + ids.length + " sources");
  ids.forEach(id => {
    const s = FP.fond.sources[id];
    assert.ok(s.name && s.attr, "métadonnées manquantes: " + id);
    if (s.template || s.kind === "overpass") return; // pas de tuiles
    const u = FP.fond.tileUrl(id, 17, 17000, 11000);
    assert.ok(u.startsWith("https://") && u.length > 25, id + ": " + u);
  });
  // ESRI : pattern tile/{z}/{y}/{x} (y avant x)
  assert.ok(/tile\/17\/11000\/17000$/.test(FP.fond.tileUrl("esri-sat", 17, 17000, 11000)), FP.fond.tileUrl("esri-sat", 17, 17000, 11000));
  assert.ok(/\/17\/17000\/11000/.test(FP.fond.tileUrl("osm", 17, 17000, 11000)), "OSM z/x/y");
  const fo = FP.fond.fallbackOrder("osm");
  const tuilables = ids.filter(id => !FP.fond.sources[id].template && FP.fond.sources[id].kind !== "overpass").length;
  assert.ok(!fo.includes("osm") && !fo.includes("custom") && !fo.includes("osm-vector") && fo.length === tuilables - 1, "repli auto");
  assert.strictEqual(typeof FP.fond.checkAll, "function");
  assert.strictEqual(typeof FP.fond.probeSource, "function");
});

test("import DXF : entités reconnues, échelle d'unités, bbox en mètres", () => {
  require(path.join(ROOT, "js/import.js"));
  const dxf = [
    "0", "SECTION", "2", "ENTITIES",
    "0", "LINE", "10", "0", "20", "0", "11", "100", "21", "50",
    "0", "CIRCLE", "10", "50", "20", "25", "40", "10",
    "0", "LWPOLYLINE", "90", "3", "70", "1", "10", "0", "20", "0", "10", "10", "20", "0", "10", "10", "20", "10",
    "0", "TEXT", "10", "5", "20", "5", "40", "2", "1", "BORNE A",
    "0", "ENDSEC", "0", "EOF",
  ].join("\n");
  const p = FP.import.parseDxf(dxf, 1);
  assert.ok(p.svg.includes("<line") && p.svg.includes("<circle") && p.svg.includes("<path") && p.svg.includes("BORNE A"), "entités manquantes");
  assert.ok(p.bw > 99 && p.bh > 49, "bbox: " + p.bw + "x" + p.bh);
  const pcm = FP.import.parseDxf(dxf, 0.01); // dessin en cm -> 100 cm = 1 m
  assert.ok(Math.abs(pcm.bw - (p.bw * 0.01)) < 1e-6, "facteur cm KO");
});

test("import KML / GeoJSON : projection lon/lat -> mètres locale", () => {
  const kml = `<kml><Document><name>Site</name><Placemark><LineString><coordinates>4.35,50.85,0 4.36,50.85,0</coordinates></LineString></Placemark></Document></kml>`;
  const k = FP.import.parseKml(kml);
  assert.ok(k.svg.includes("<path"), "path KML");
  assert.ok(Math.abs(k.bw - 0.01 * 111320 * Math.cos(50.85 * Math.PI / 180)) < 1, "bw KML ~783 m: " + k.bw);
  assert.strictEqual(k.attr, "Site");
  const gj = { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [4.35, 50.85] } }, { type: "Feature", geometry: { type: "LineString", coordinates: [[4.35, 50.85], [4.351, 50.851]] } }] };
  const g = FP.import.parseGeoJson(gj);
  assert.ok(g.svg.includes("<circle") && g.svg.includes("<path"));
});

test("import CSV de points levés (lat;lon et x;y)", () => {
  const csvGeo = "nom;lat;lon;alt\nBorne A;50.8500;4.3500;120\nBorne B;50.8510;4.3510;121\n";
  const r1 = FP.import.parseCsv(csvGeo);
  assert.strictEqual(r1.points.length, 2);
  assert.ok(r1.geo && Math.abs(r1.points[1].x - r1.points[0].x) > 50, "écart ~78 m attendu en x");
  assert.strictEqual(r1.points[0].name, "Borne A");
  assert.strictEqual(r1.points[0].alt, 120);
  const csvXY = "x,y,nom\n10,20,P1\n30,40,P2\n";
  const r2 = FP.import.parseCsv(csvXY);
  assert.ok(!r2.geo && r2.points[1].x === 30 && r2.points[1].y === 40);
});

test("bloc tiles (fond multi-résolution live) + tileUrlFor avec template perso", () => {
  const t = FABPLAN_LIB_BY_TYPE["tiles"];
  assert.ok(t && t.hidden && t.layer === "fond" && t.draw() === "", "bloc tiles mal configuré");
  assert.strictEqual(FP.fond.tileUrlFor({ props: { srcId: "custom", template: "https://x/{z}/{x}/{y}.png" } }, 17, 1, 2), "https://x/17/1/2.png");
  assert.strictEqual(FP.fond.tileUrlFor({ props: { srcId: "osm" } }, 17, 1, 2), "https://tile.openstreetmap.org/17/1/2.png");
  assert.ok(FP.fond.sources["osm"].zmax === 19 && FP.fond.sources["opentopomap"].zmax === 17, "zmax conservateurs par source");
  Object.values(FP.fond.sources).forEach(s => { if (s.url) assert.ok(s.zmax <= 22, "zmax trop haut: " + s.name); });
});

test("DXF avancé : BLOCKS + INSERT (échelle), 3DFACE, MTEXT nettoyé", () => {
  const dxf = [
    "0","SECTION","2","BLOCKS",
    "0","BLOCK","2","Borne","0","LINE","10","0","20","0","11","2","21","0","0","ENDBLK","0","ENDSEC",
    "0","SECTION","2","ENTITIES",
    "0","INSERT","2","Borne","10","100","20","50","41","2","42","2","50","0",
    "0","3DFACE","10","0","20","0","11","10","21","0","12","10","22","10","13","0","23","10",
    "0","MTEXT","10","5","20","5","40","2","1","{\\fArial;Plan\\Psite}",
    "0","ENDSEC","0","EOF",
  ].join("\n");
  const p = FP.import.parseDxf(dxf, 1);
  const line = p.svg.match(/<line[^>]*>/);
  assert.ok(line && line[0].includes('x2="104"'), "INSERT échelle x2 depuis x=100: " + (line && line[0]));
  assert.ok(p.svg.includes("Plan site"), "MTEXT nettoyé: " + p.svg.match(/<text[^>]*>[^<]*/));
  assert.ok(p.svg.includes(" Z"), "3DFACE fermé");
});

test("exemple Grand'Place LLN disponible + coordonnées valides", () => {
  require(path.join(ROOT, "js/demo.js"));
  assert.strictEqual(typeof FP.demoLLN, "function");
  // Grand'Place LLN (~50.6687, 4.6117) : tuile z18 valide, mpp ~0.189 m/px
  const [fx, fy] = FP.fond.lonLatToTile(4.6117, 50.6687, 18);
  const n = Math.pow(2, 18);
  assert.ok(fx > 0 && fx < n && fy > 0 && fy < n);
  assert.ok(Math.abs(FP.fond.mppAt(50.6687, 18) - 0.378) < 0.003, "mpp z18 LLN: " + FP.fond.mppAt(50.6687, 18));
});

test("OSM vectoriel (Overpass) : conversion JSON -> SVG vectoriel (bâtiments fermés, routes)", () => {
  const data = { elements: [
    { type: "node", id: 1, lat: 50.6687, lon: 4.6117 }, { type: "node", id: 2, lat: 50.6688, lon: 4.6117 },
    { type: "node", id: 3, lat: 50.6688, lon: 4.6118 }, { type: "node", id: 4, lat: 50.6687, lon: 4.6118 },
    { type: "node", id: 5, lat: 50.6689, lon: 4.6119 }, { type: "node", id: 6, lat: 50.6689, lon: 4.6120 },
    { type: "way", id: 10, nodes: [1, 2, 3, 4, 1], tags: { building: "yes" } },
    { type: "way", id: 11, nodes: [1, 5, 6], tags: { highway: "footway" } },
  ] };
  const p = FP.fond.osmToSvg(data, 50.6687, 4.6117);
  assert.ok(p.svg.includes('fill="#d7dade"'), "bâtiment rempli gris");
  assert.ok(p.svg.includes(" Z"), "bâtiment fermé");
  assert.ok(p.svg.includes('stroke="#ffffff"'), "route blanche");
  assert.ok(p.bw > 5 && p.bh > 5, "bbox ~ " + p.bw + "x" + p.bh + " m");
  assert.strictEqual(p.count, 2);
  // source enregistrée, exclue des sondes tuiles et du repli tuilé
  assert.ok(FP.fond.sources["osm-vector"].kind === "overpass");
  assert.ok(!FP.fond.fallbackOrder("osm").includes("osm-vector"));
});

test("étiquettes : taille réglable (fs) et échelle", () => {
  const st = FP.store;
  st.newDoc();
  const it = st.addItem(FABPLAN_LIB_BY_TYPE["elec63"], 0, 0);
  const small = FP.labelSvg(it, { fs: 0.5 });
  const big = FP.labelSvg(it, { fs: 1.4 });
  assert.ok(big.h > small.h * 2 && big.w > small.w * 2, "l'étiquette doit suivre l'échelle fs");
  assert.strictEqual(st.settings.labelScale, 1, "taille par défaut M");
});

test("blocs vector et point levé présents", () => {
  const v = FABPLAN_LIB_BY_TYPE["vector"], pt = FABPLAN_LIB_BY_TYPE["point"];
  assert.ok(v && v.hidden && v.layer === "fond");
  assert.ok(pt && pt.refPrefix === "PT" && pt.layer === "annotations");
  const out = v.draw(100, 50, { props: { svg: '<line x1="0" y1="0" x2="10" y2="10"/>', bw: 10, bh: 5, attribution: "test.dxf" } });
  assert.ok(out.includes("scale(") && out.includes("test.dxf"));
});

console.log(`\n${passed} tests OK${process.exitCode ? " (avec erreurs)" : ""}`);
