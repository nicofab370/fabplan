/* FabPlan — tests unitaires (Node, sans navigateur) : géométrie, quantitatifs, contrôle sécurité. */
"use strict";
const assert = require("node:assert");
const path = require("node:path");
["geom", "catalog", "truss", "cables", "fill", "store", "rules", "evac", "report", "vector", "proj", "dxf", "dwg", "arrange"].forEach(f => require(path.join(__dirname, "..", "js", f + ".js")));
const FP = globalThis.FP;
FP.view = { opts: {} };
const { G, catalog: C, store: S, report: R } = FP;

let passed = 0, failed = 0;
const pending = [];
const test = (name, fn) => { try { fn(); passed++; console.log("  ✓ " + name); } catch (e) { failed++; console.log("  ✗ " + name + "\n    " + e.message); } };
console.log("FabPlan — tests unitaires");

test("catalogue : types uniques, dessin SVG sans erreur pour chaque élément", () => {
  const seen = new Set();
  C.list.forEach(d => {
    assert.ok(!seen.has(d.type), "doublon " + d.type); seen.add(d.type);
    assert.ok(d.name && d.cat && d.layer && d.color, "incomplet " + d.type);
    assert.ok(C.LAYERS.some(l => l.id === d.layer), "calque inconnu " + d.type);
    const it = d.path ? { id: "t", type: d.type, pts: [[0, 0], [10, 0], [10, 8]], closed: !!d.closed, color: d.color, props: Object.assign({}, d.defaults) }
      : { id: "t", type: d.type, x: 0, y: 0, rot: 30, w: d.w, h: d.h, color: d.color, props: Object.assign({}, d.defaults) };
    if (d.kind === "dim") it.pts = it.pts.slice(0, 2);
    const svg = C.draw(it);
    assert.ok(svg.length > 20 && !/NaN|undefined/.test(svg), "dessin invalide " + d.type + " : " + svg.slice(0, 120));
    assert.ok(C.icon(d).startsWith("<svg"), "icône " + d.type);
  });
  assert.ok(C.list.length >= 60, "seulement " + C.list.length + " éléments");
});

test("géométrie : aire, longueur, enveloppe convexe, distances", () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.strictEqual(G.area(sq), 100);
  assert.strictEqual(G.length(sq, true), 40);
  assert.deepStrictEqual(G.centroid(sq), [5, 5]);
  assert.strictEqual(G.hull(sq.concat([[5, 5], [2, 3]])).length, 4);
  const a = { x: 0, y: 0, w: 2, h: 2, rot: 0 }, b = { x: 10, y: 0, w: 2, h: 2, rot: 0 };
  assert.strictEqual(G.shapeDist(G.outline(a), G.outline(b)), 8);
  assert.strictEqual(G.shapeDist(G.outline(a), G.outline({ x: 1, y: 1, w: 2, h: 2, rot: 45 })), 0);
  const r = G.outline({ x: 0, y: 0, w: 4, h: 2, rot: 90 });
  assert.ok(Math.abs(G.bbox(r.pts).x1 - 1) < 1e-9 && Math.abs(G.bbox(r.pts).y1 - 2) < 1e-9, "rotation");
});

test("Heras : panneaux de 3,5 m entiers, plots = panneaux + 1, colliers", () => {
  const it = { type: "heras", pts: [[0, 0], [35, 0], [35, 21]], closed: false, props: {} };
  const q = C.quantities(it);
  assert.strictEqual(q.units, 16); assert.strictEqual(q.feet, 17); assert.strictEqual(q.clamps, 15);
  assert.strictEqual(q.overlaps.length, 0);
  it.closed = true; it.pts.push([0, 21]);
  const q2 = C.quantities(it);
  assert.strictEqual(q2.feet, q2.units, "fermé : autant de plots que de panneaux");
});

test("longueur d'élément FIXE : le module saisi est ignoré pour Heras / Nadar / crash", () => {
  assert.strictEqual(C.quantities({ type: "heras", pts: [[0, 0], [35, 0]], props: { module: 2 } }).units, 10);
  assert.strictEqual(C.quantities({ type: "nadar", pts: [[0, 0], [25, 0]], props: { module: 2 } }).units, 10);
  assert.strictEqual(C.quantities({ type: "crash", pts: [[0, 0], [12, 0]], props: { module: 2 } }).units, 12);
});

test("longueur non multiple : élément en chevauchement (jamais raccourci) + plot en plus", () => {
  const q = C.quantities({ type: "heras", pts: [[0, 0], [20, 0]], props: {} });
  assert.strictEqual(q.units, 6); // 5 × 3,5 = 17,5 + 1 panneau qui chevauche de 1 m
  assert.strictEqual(q.overlaps.length, 1);
  assert.ok(Math.abs(q.overlaps[0].m - 1) < 1e-9);
  assert.strictEqual(q.feet, 8);
});

test("fitPanels : recale chaque segment en éléments entiers, direction conservée", () => {
  const pts = C.fitPanels([[0, 0], [20, 0], [20, 9]], 3.5);
  assert.deepStrictEqual(pts.map(p => p.map(v => Math.round(v * 1000) / 1000)), [[0, 0], [21, 0], [21, 10.5]]);
  assert.strictEqual(C.quantities({ type: "heras", pts, props: {} }).overlaps.length, 0);
});

test("zone public : effectif = surface × densité, ou effectif imposé", () => {
  const z = { type: "zonePublic", pts: [[0, 0], [20, 0], [20, 10], [0, 10]], closed: true, props: { densite: 3, effectif: 0 } };
  assert.strictEqual(C.quantities(z).capacity, 600);
  z.props.effectif = 450;
  assert.strictEqual(C.quantities(z).capacity, 450);
});

test("contrôle sécurité : sorties insuffisantes puis conformes (règle belge par défaut)", () => {
  S.reset();
  S.addPath("zonePublic", [[0, 0], [50, 0], [50, 40], [0, 40]], true, { densite: 1, effectif: 0 }); // 2000 pers. -> 20 m, 2 + 3 = 5 sorties
  S.add("issue", 0, 20, { rot: 90, props: { largeur: 4, baes: true, gardee: true } });
  let c = R.checks().find(x => /sorties/.test(x.title));
  assert.strictEqual(c.lvl, "err");
  S.add("issue", 50, 20, { rot: 90, props: { largeur: 4, baes: true, gardee: true } });
  S.add("issue", 25, 40, { props: { largeur: 4, baes: true, gardee: true } });
  c = R.checks().find(x => /sorties/.test(x.title));
  assert.strictEqual(c.lvl, "err", "3 sorties ne suffisent pas pour 2000 pers. en Belgique");
  S.add("issue", 10, 40, { props: { largeur: 4, baes: true, gardee: true } });
  S.add("issue", 40, 40, { props: { largeur: 4, baes: true, gardee: true } });
  c = R.checks().find(x => /sorties/.test(x.title));
  assert.strictEqual(c.lvl, "ok", c.title + " " + c.detail);
  // France : 2000 pers. -> 20 UP et 2 + 3 = 5 sorties : conforme aussi
  S.doc.rules = { country: "FR", outdoor: true };
  assert.strictEqual(R.checks().find(x => /sorties/.test(x.title)).lvl, "ok");
});

test("règles par pays : capacité maximale selon les sorties", () => {
  const cap = (c, ws, extra) => FP.rules.exitCapacity(ws, FP.rules.opts({ rules: Object.assign({ country: c, outdoor: true }, extra || {}) }));
  // Belgique : 1 cm / pers., 2 sorties -> 499 max, 3 -> 999
  assert.strictEqual(cap("BE", [3, 3]).cap, 499);
  assert.strictEqual(cap("BE", [3, 3, 3]).cap, 900);
  assert.strictEqual(cap("BE", [0.7, 3]).counted, 1, "sortie < 0,80 m non comptée");
  // France : UP 0,90 / 1,40 / n × 0,60 ; 100 pers. par UP
  assert.strictEqual(FP.rules.EXIT_RULES.FR.up(0.9), 1);
  assert.strictEqual(FP.rules.EXIT_RULES.FR.up(1.4), 2);
  assert.strictEqual(FP.rules.EXIT_RULES.FR.up(1.8), 3);
  assert.strictEqual(cap("FR", [1.4, 1.4]).cap, 400);
  assert.strictEqual(cap("FR", [3, 3, 3]).cap, 1000, "3 sorties -> 1000 max");
  // Allemagne : 0,60 m -> 300 pers. en plein air, 100 en salle ; min 2 sorties
  assert.strictEqual(cap("DE", [2.4, 2.4]).cap, 2400);
  assert.strictEqual(cap("DE", [2.4, 2.4], { outdoor: false }).cap, 800);
  assert.strictEqual(cap("DE", [2.4]).cap, 0);
  // Royaume-Uni : 82 p/m/min × 8 min, plus grande sortie bloquée
  assert.strictEqual(cap("UK", [5, 3, 2]).cap, Math.floor(5 * 82 * 8));
  // Espagne plein air : P/600, plus grande sortie inutilisable
  assert.strictEqual(cap("ES", [4, 4]).cap, 2400);
  // Italie plein air : 250 pers. / module de 0,60 m
  assert.strictEqual(cap("IT", [1.2, 1.2]).cap, 1000);
  // nombre de sorties requis
  assert.strictEqual(FP.rules.required(2000, FP.rules.opts({ rules: { country: "BE" } })).exits, 5);
  assert.strictEqual(FP.rules.required(2000, FP.rules.opts({ rules: { country: "FR" } })).exits, 5);
});

test("sanitaires : besoins selon l'effectif et équipements comptés", () => {
  const n = FP.rules.sanitaryNeeds(2000, FP.rules.opts({}));
  assert.deepStrictEqual([n.wcF, n.wcM, n.urinal, n.taps], [10, 2, 7, 4]);
  S.reset();
  S.add("blocsan", 0, 0); S.add("wc", 10, 0, { props: { cabines: 3, pmr: 1 } }); S.add("eau", 20, 0); S.add("urinoir", 30, 0);
  const h = R.sanitary();
  assert.deepStrictEqual([h.wc, h.pmr, h.urinal, h.taps, h.handwash], [7, 1, 7, 4, 2]);
});

test("contrôle sécurité : extincteur à moins de 15 m des risques", () => {
  S.reset();
  S.add("elec63", 0, 0);
  assert.ok(R.checks().some(x => x.lvl === "err" && /extincteur/.test(x.title)));
  S.add("extincteur", 10, 0);
  assert.ok(R.checks().some(x => x.lvl === "ok" && /Extincteurs/.test(x.title)));
});

test("historique : annuler / rétablir", () => {
  S.reset();
  S.add("bar", 0, 0); S.add("bar", 10, 0);
  S.undo(); assert.strictEqual(S.doc.items.length, 1);
  S.redo(); assert.strictEqual(S.doc.items.length, 2);
});

test("sérialisation aller-retour", () => {
  const json = S.serialize();
  S.reset(); S.load(json);
  assert.strictEqual(S.doc.items.length, 2);
  assert.ok(S.doc.items[0].ref.startsWith("BAR-"));
});

test("décodeur de tuiles vectorielles (MVT) : couche, propriétés, géométrie polygonale", () => {
  // mini-encodeur protobuf pour fabriquer une tuile de test
  const vint = n => { const o = []; while (n > 127) { o.push((n & 127) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
  const key = (f, t) => vint(f * 8 + t);
  const ld = (f, bytes) => [...key(f, 2), ...vint(bytes.length), ...bytes];
  const str = s => [...Buffer.from(s, "utf8")];
  const zz = n => (n << 1) ^ (n >> 31);
  // carré 0,0 -> 100,0 -> 100,100 -> 0,100 : MoveTo(1) LineTo(3) ClosePath
  const geom = [...vint((1 << 3) | 1), ...vint(zz(0)), ...vint(zz(0)), ...vint((3 << 3) | 2), ...vint(zz(100)), ...vint(zz(0)), ...vint(zz(0)), ...vint(zz(100)), ...vint(zz(-100)), ...vint(zz(0)), ...vint((1 << 3) | 7)];
  const feature = [...ld(2, [0, 0]), ...key(3, 0), 3, ...ld(4, geom)];
  const value = ld(1, str("yes"));
  const layer = [...ld(1, str("building")), ...ld(2, feature), ...ld(3, str("building")), ...ld(4, value), ...key(5, 0), ...vint(4096), ...key(15, 0), 2];
  const tile = new Uint8Array(ld(3, layer));
  const L = FP.vector.decodeTile(tile);
  assert.ok(L.building, "couche building");
  assert.strictEqual(L.building.extent, 4096);
  const f = L.building.features[0];
  assert.strictEqual(f.type, 3);
  assert.strictEqual(f.props.building, "yes");
  assert.deepStrictEqual(f.geom[0].map(p => p.slice()), [[0, 0], [100, 0], [100, 100], [0, 100]]);
  assert.strictEqual(f.geom[0].closed, true);
});

test("chaises : places × rangs, allée centrale, allées tous les N sièges, allées transversales", () => {
  const L = C.seatLayout({ props: { places: 20, rangs: 10, siegeL: 0.45, esp: 0.05, alleeC: 1.2, alleeN: 0, alleeX: 5, alleeXW: 1.5 } });
  assert.strictEqual(L.count, 200);
  assert.deepStrictEqual(L.segs, [10, 10]);
  assert.ok(Math.abs(L.W - (20 * 0.45 + 18 * 0.05 + 1.2)) < 1e-9, "largeur " + L.W);
  assert.ok(Math.abs(L.H - (9 * 0.9 + 1.5 + 0.45)) < 1e-9, "profondeur " + L.H);
  const N = C.seatLayout({ props: { places: 24, rangs: 1, alleeC: 0, alleeN: 8, alleeW: 1 } });
  assert.deepStrictEqual(N.segs, [8, 8, 8]);
});

test("chaises : redimensionner recalcule places et rangs ; quantitatif = nombre de sièges", () => {
  S.reset();
  const it = S.add("chairBlock", 0, 0, { props: { places: 10, rangs: 4, alleeC: 0 } });
  assert.strictEqual(C.quantities(it).seats || C.seatLayout(it).count, 40);
  C.fitToSize(it, it.w * 2, it.h);
  assert.ok(it.props.places >= 19 && it.props.places <= 21, "places " + it.props.places);
  assert.strictEqual(it.props.rangs, 4);
});

test("tables : grille et nombre de couverts", () => {
  const L = C.tableLayout({ props: { table: "Ronde Ø1,8 (10 pl.)", colonnes: 3, rangees: 2, espace: 1.5 } });
  assert.ok(L.W > 3 * 1.8 && L.H > 2 * 1.8);
});

test("« Mes éléments » : définition personnalisée enregistrée dans le plan et rechargée", () => {
  S.reset();
  const d = C.register({ type: "my_test", name: "Food-truck", w: 6, h: 2.4, color: "#ff0000", layer: "inconnu" });
  assert.strictEqual(d.layer, "structures");
  assert.ok(C.draw(S.add("my_test", 5, 5)).includes("<rect"));
  assert.strictEqual(S.doc.customDefs.length, 1);
  const json = S.serialize();
  C.unregister("my_test"); assert.ok(!C.get("my_test"));
  S.load(json);
  assert.strictEqual(C.get("my_test").name, "Food-truck");
  assert.strictEqual(C.register({ type: "bar", name: "x" }), null, "un type du catalogue ne peut pas être remplacé");
});

test("groupes : grouper, sélection du groupe, dissocier, lecture seule", () => {
  S.reset();
  const a = S.add("bar", 0, 0), b = S.add("bar", 5, 0), c = S.add("bar", 10, 0);
  S.group([a.id, b.id], "Bars");
  assert.deepStrictEqual(S.groupMembers(a.id).sort(), [a.id, b.id].sort());
  assert.deepStrictEqual(S.groupMembers(c.id), [c.id]);
  S.ungroup([a.id]);
  assert.deepStrictEqual(S.groupMembers(b.id), [b.id]);
  S.readonly = true; assert.ok(S.locked(c)); S.readonly = false; assert.ok(!S.locked(c));
});

{
  // module LibreDWG simulé : système de fichiers en mémoire + dwg_write_dxf
  const fs = require("node:fs");
  const dxfTxt = fs.readFileSync(path.join(__dirname, "fixtures", "plan_salle_mm.dxf"));
  const fake = code => { const files = {}; return { FS: { writeFile: (f, d) => { files[f] = d; }, readFile: f => files[f], unlink: f => { delete files[f]; }, analyzePath: f => ({ exists: f in files }) },
    dwg_write_dxf: (i, o) => { assert.ok(files[i] && files[i][0] === 0x41, "DWG écrit dans le FS"); if (code < 128) files[o] = new Uint8Array(dxfTxt); return code; }, files }; };
  const dwgBuf = new TextEncoder().encode("AC1032....").buffer;
  const run = async () => {
    try { FP.dxf.decode(dwgBuf); assert.fail("DWG non détecté"); } catch (e) { assert.ok(e.dwg); }
    assert.strictEqual(FP.dwg.version(dwgBuf), "2018");
    let m = fake(4); FP.dwg.load = async () => m; // avertissement (objets inconnus) : conversion quand même
    const txt = await FP.dwg.toDxf(dwgBuf);
    const { count } = FP.dxf.flatten(FP.dxf.parse(txt)); assert.strictEqual(count.MOBILIER, 102);
    assert.deepStrictEqual(Object.keys(m.files), [], "fichiers temporaires effacés");
    m = fake(128); FP.dwg.load = async () => m;
    await assert.rejects(FP.dwg.toDxf(dwgBuf), /n'a pas pu être lu \(version 2018, code 128\)/);
    assert.ok(/cdn\.jsdelivr\.net\/npm\/@mlightcad\/libredwg-web@\d+\.\d+\.\d+\/wasm\//.test(FP.dwg.BASE), "version figée");
  };
  pending.push(run().then(() => { passed++; console.log("  ✓ DWG : conversion en DXF (module simulé), avertissements acceptés, erreur bloquante signalée"); }, e => { failed++; console.log("  ✗ DWG\n    " + e.message); }));
}

test("DXF : blocs, splines, ellipses, textes, unités mm, objets égarés ignorés", () => {
  const fs = require("node:fs");
  const dxf = FP.dxf.parse(FP.dxf.decode(fs.readFileSync(path.join(__dirname, "fixtures", "plan_salle_mm.dxf")).buffer));
  assert.strictEqual(dxf.header.$INSUNITS[70], "4");
  const { prims, count } = FP.dxf.flatten(dxf);
  assert.strictEqual(count.MOBILIER, 51 * 2, "51 chaises (bloc = carré + cercle)");
  const big = prims.filter(p => p.layer === "MOBILIER" && p.pts.length === 5).map(p => Math.hypot(p.pts[1][0] - p.pts[0][0], p.pts[1][1] - p.pts[0][1]));
  assert.ok(big.some(l => Math.abs(l - 900) < 1e-6), "bloc à l'échelle 2");
  assert.ok(prims.some(p => p.kind === "text" && p.text === "SALLE DES FÊTES"));
  const ext = FP.dxf.extents(prims);
  assert.ok(ext.outliers && ext.box.x1 < 200000, "le trait égaré à 1e9 est ignoré");
  const layers = { MURS: true, MOBILIER: true, HACHURES: true };
  const r = FP.dxf.toSvg(prims, { k: 0.001, center: [(ext.box.x0 + ext.box.x1) / 2, (ext.box.y0 + ext.box.y1) / 2], layers, mono: true, box: ext.box });
  assert.ok(r.svg.startsWith("<svg") && r.svg.includes("SALLE DES F"));
  assert.ok(Math.abs(r.W - 40) < 1e-6 && Math.abs(r.H - 25) < 1e-6, "emprise " + r.W + " × " + r.H + " m");
  assert.ok(r.geom.length > 50);
});

test("projections : Lambert 72 -> WGS84 (comparé à PROJ)", () => {
  const [la, lo] = FP.proj.CRS.BL72.inv(148855.42, 170699.68);
  assert.ok(Math.abs(la - 50.84670003980049) < 1e-7 && Math.abs(lo - 4.352499958196163) < 1e-7, la + "," + lo);
  assert.strictEqual(FP.proj.detect({ x0: 148000, x1: 149000, y0: 170000, y1: 171000 }), "BL72");
  assert.strictEqual(FP.proj.detect({ x0: 652000, x1: 653000, y0: 6862000, y1: 6863000 }), "L93");
  assert.strictEqual(FP.proj.detect({ x0: 0, x1: 40, y0: 0, y1: 25 }), null);
});

test("truss : décomposition en longueurs dispo, tours, portiques, grill, lignes, code couleur", () => {
  const T = FP.truss;
  assert.deepStrictEqual(T.decompose(9.5).list, [4, 4, 1.5]);
  assert.deepStrictEqual(T.decompose(6, [4, 3]).list, [3, 3], "moins de pièces possible, pas glouton");
  const d = T.decompose(6.2, [4, 2]); assert.strictEqual(d.sum, 6); assert.strictEqual(d.short, 0.2);
  assert.strictEqual(T.colorOf(2), "#3b82f6"); assert.strictEqual(T.colorOf(4), "#eab308"); assert.strictEqual(T.colorOf(1.7), T.OTHER_COL);
  S.reset && S.reset();
  const tw = S.add("trussTower", 0, 0); Object.assign(tw.props, { hauteur: 5.5, serie: "F44P" }); C.autoSize(tw);
  let q = C.quantities(tw);
  assert.strictEqual(q.pieces, 2); assert.strictEqual(q.cubes, 1); assert.strictEqual(q.bases, 1); assert.strictEqual(q.length, 5.5);
  assert.ok(Math.abs(q.info.H - (5.5 + 0.4 + 0.012)) < 1e-9, "hauteur hors tout " + q.info.H);
  assert.ok(Math.abs(q.weight - (5.5 * 6.2 + T.cubeKg(0.4) + 23)) < 0.2, "poids " + q.weight);
  const g = S.add("trussGoal", 0, 0); Object.assign(g.props, { portee: 10, hauteur: 4 }); C.autoSize(g);
  q = C.quantities(g);
  assert.strictEqual(q.pieces, 2 + 3, "2 tours de 4 m + poutre 4+4+2"); assert.strictEqual(q.cubes, 2); assert.strictEqual(q.short, 0);
  assert.ok(Math.abs(g.w - (10 + 0.29 + 0.6 + 0.048)) < 0.01, "emprise " + g.w);
  C.fitToSize(g, 12.9, 0.6); assert.strictEqual(g.props.portee, 12, "redimensionner = longueur de poutre");
  const gr = S.add("trussGrid", 0, 0); q = C.quantities(gr);
  assert.strictEqual(q.cubes, 4); assert.strictEqual(q.bases, 4); assert.strictEqual(q.length, 4 * 5 + 2 * 10 + 2 * 8);
  // ligne : coin à branches (50 cm hors tout → 0,355 m depuis l'axe du nœud en F34), pas de cube aux extrémités
  const l = S.addPath("trussLine", [[0, 0], [8.29, 0], [8.29, 5]]);
  q = C.quantities(l);
  assert.strictEqual(q.cubes, 1, "1 seul coin (F34C21), rien aux bouts"); assert.ok(q.short > 0.1, "longueurs non recalées → manque " + q.short);
  const svg0 = C.draw(l); assert.ok(svg0.includes("#dc2626"), "manque en rouge");
  const fit = T.fitLine(l.pts, false, l.props);
  assert.deepStrictEqual(fit.map(p => p.map(v => Math.round(v * 1000) / 1000)), [[0, 0], [8.355, 0], [8.355, 4.855]], "8 m d'éléments + branche 0,355 ; 4,5 m + branche");
  l.pts = fit; assert.strictEqual(C.quantities(l).short, 0);
  const p = T.snapSeg("trussLine", [0, 0], [7.1, 0]); assert.ok(Math.abs(p[0] - 7) < 1e-9, "accroche (bout libre : éléments seuls) " + p[0]);
  const p2 = T.snapSeg("trussLine", [8.355, 0], [8.355, 4.7], null, [0, 0]); assert.ok(Math.abs(p2[1] - 4.855) < 1e-9, "après un coin : branche + éléments " + p2[1]);
  const svg = C.draw(l); assert.ok(svg.includes("#eab308") && !/NaN/.test(svg));
  // éléments verticaux / sections
  const e = S.add("truss", 0, 0); Object.assign(e.props, { pose: "Verticale", serie: "F32", longueur: "2.5 m", z: 1 }); C.autoSize(e);
  assert.ok(e.w > 0.28 && e.h < 0.1, "échelle verticale vue de dessus " + e.w + "×" + e.h);
  assert.strictEqual(T.topOf(e), 3.5);
  // nomenclature cumulée, triée par section / largeur / longueur
  const B = T.bom(S.doc.items); assert.ok(B.rows[0].k === "piece" && B.rows[B.rows.length - 1].k === "base");
  assert.strictEqual(B.rows.filter(r => r.k === "piece").reduce((a, r) => a + r.n * r.len, 0).toFixed(2), B.length.toFixed(2));
  // le rapport quantitatif compte le truss
  const rr = R.quantities().find(r => r.type === "trussGoal"); assert.ok(/kg/.test(R.qtyText(rr)));
});

test("truss : uniquement les éléments du catalogue Global Truss (séries, longueurs, références)", () => {
  const T = FP.truss;
  S.reset();
  // élément droit : longueur hors catalogue ramenée à la plus proche de la série ; référence Global Truss
  const e = S.add("truss", 0, 0); Object.assign(e.props, { serie: "F34", longueur: "1.8 m" }); C.autoSize(e);
  assert.strictEqual(e.props.longueur, "2 m"); assert.ok(/^F34200 /.test(C.summary(e)), C.summary(e));
  e.props.serie = "F44P"; e.props.longueur = "0.29 m"; C.autoSize(e); assert.strictEqual(e.props.longueur, "0.5 m", "pas de 0,29 en F44P");
  assert.strictEqual(T.refOf("F44P", 2), "F44200P"); assert.strictEqual(T.refOf("F33", 0.22), "F33022");
  // la liste des longueurs proposées dépend de la série
  const opt = C.by.truss.props.find(p => p.key === "longueur").options;
  assert.ok(opt({ serie: "F34" }).includes("0.29 m") && !opt({ serie: "F44P" }).includes("0.29 m"));
  // longueurs saisies hors catalogue ignorées ; toutes les pièces sont au catalogue
  const g = S.add("trussGoal", 0, 0); Object.assign(g.props, { serie: "F34", longueurs: "4 3.7 1.2 0.5", portee: 9.3, hauteur: 3.3 }); C.autoSize(g);
  assert.deepStrictEqual(T.avail(g.props), [4, 0.5]);
  assert.strictEqual(g.props.portee, 9.5, "poutre réalisable la plus proche"); assert.strictEqual(g.props.hauteur, 3.5);
  const q = C.quantities(g); assert.strictEqual(q.short, 0);
  Object.values(q.bom).filter(r => r.k === "piece").forEach(r => { assert.ok(T.SERIES.F34.lens.includes(r.len), "hors catalogue " + r.len); assert.ok(/^F34\d{3}$/.test(r.ref), r.ref); });
  // anciens projets : section + largeur libres → série la plus proche
  assert.strictEqual(T.serieOf({ section: "Triangle", largeur: "40 cm" }), "F33");
  assert.strictEqual(T.serieOf({ section: "Carré", largeur: "40 cm" }), "F44P");
  assert.strictEqual(T.serieOf({ section: "Échelle", largeur: "22 cm" }), "F32");
  // ligne tracée : accroche au pas de la série, pièces du catalogue
  const l = S.addPath("trussLine", [[0, 0], [10, 0]]); l.props.serie = "F33 — triangle 29 cm";
  const ql = C.quantities(l); assert.strictEqual(ql.short, 0); assert.ok(Object.values(ql.bom).filter(r => r.k === "piece").every(r => T.SERIES.F33.lens.includes(r.len)));
  // nomenclature : référence + série
  const B = T.bom(S.doc.items); assert.ok(B.rows.some(r => r.ref === "F34400") && B.rows.some(r => r.k === "cube" && r.serie === "F34"));
});

test("truss : coins selon les directions raccordées (angles, T, croix, 3D), fusion entre éléments", () => {
  const T = FP.truss;
  S.reset();
  const lab = list => list.map(r => r.n + "× " + r.label).sort();
  const cubes = it => Object.values(C.quantities(it).bom).filter(r => r.k === "cube");
  // L à 90° : 2 extrémités + 1 coin 90°
  const L = S.addPath("trussLine", [[0, 0], [6.29, 0], [6.29, 4.29]]);
  assert.deepStrictEqual(lab(cubes(L)), ["1× Coin 2 dir. 90° — C21"], "les bouts de ligne n'ont pas de cube");
  // le coin est dessiné avec ses branches (pas un simple cube)
  assert.strictEqual(T.build(L, false).parts.filter(p => p.k === "leg").length, 2);
  // cadre fermé : 4 coins 90°
  const Q = S.addPath("trussLine", [[20, 0], [26.29, 0], [26.29, 4.29], [20, 4.29]]); Q.closed = true;
  assert.deepStrictEqual(lab(cubes(Q)), ["4× Coin 2 dir. 90° — C21"]);
  // références officielles Global Truss selon la série
  assert.ok(cubes(Q).every(r => r.ref === "F34C21"), JSON.stringify(cubes(Q).map(r => r.ref)));
  assert.strictEqual((T.jointSvg([Q]).match(/class="lbl coinref"[^>]*>F34C21</g) || []).length, 4, "réf. du coin écrite sur le plan");
  // tour + grill : coins aussi pour les éléments posés (pas seulement les lignes)
  const gq = S.add("trussGrid", 100, 100); C.autoSize(gq);
  const gl = T.jointLabels([gq]);
  assert.ok(gl.length >= 4 && gl.every(l => /F34/.test(l.txt)), JSON.stringify(gl.map(l => l.txt)));
  assert.strictEqual(T.cornerRef("F44P", "C21"), "F44C21P"); assert.strictEqual(T.cornerRef("F33", "T35"), "F33T35");
  assert.strictEqual(T.corner([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]]).off, "T40");
  assert.strictEqual(T.corner([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]]).off, "C55");
  assert.strictEqual(T.corner([[1, 0, 0], [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4), 0]]).off, "C19");
  assert.strictEqual(T.corner([[1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0]]).off, "C22");
  // angles du catalogue (135°, 60°) et hors catalogue (100°)
  assert.strictEqual(T.corner([[-1, 0, 0], [Math.cos(Math.PI / 4), Math.sin(Math.PI / 4), 0]]).label, "Coin 2 dir. 135° — C23");
  assert.strictEqual(T.corner([[1, 0, 0], [0.5, Math.sqrt(3) / 2, 0]]).label, "Coin 2 dir. 60° — C20");
  const bad = T.corner([[1, 0, 0], [Math.cos(1.745), Math.sin(1.745), 0]]); assert.ok(!bad.ok && /100° \(hors catalogue\)/.test(bad.label), bad.label);
  assert.ok(!T.corner([[1, 0, 0], [-1, 0, 0], [0.5, 0.866, 0]]).ok, "T à 60° : hors catalogue");
  assert.strictEqual(T.corner([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]).label, "Croix 4 dir. — C41");
  assert.strictEqual(T.corner([[1, 0, 0], [0, 1, 0], [0, 0, -1]]).label, "Coin 3 dir. 90° — C30");
  assert.strictEqual(T.corner([[1, 0, 0], [-1, 0, 0]]).label, "Cube de jonction (droit)");
  const Lb = S.addPath("trussLine", [[40, 0], [46.29, 0], [46.29 + 4 * Math.cos(1.745), 4 * Math.sin(1.745)]]);
  assert.ok(C.quantities(Lb).badCorners === 1 && /hors catalogue/.test(C.summary(Lb)));
  assert.ok(C.draw(Lb).includes("#f97316"), "coin hors catalogue en orange");
  assert.ok(R.checks().some(c => /Truss : 1 coin\(s\) hors catalogue/.test(c.title) && c.ids.includes(Lb.id)));
  S.remove([Lb.id]);
  // tours, portique, grill : coins 3D
  const g = S.add("trussGoal", 100, 0); C.autoSize(g);
  assert.deepStrictEqual(lab(cubes(g)), ["2× Coin 2 dir. 90° (vertical) — C21"]);
  const gr = S.add("trussGrid", 200, 0); C.autoSize(gr);
  assert.deepStrictEqual(lab(cubes(gr)), ["4× Coin 3 dir. 90° — C30"]);
  // T : une ligne qui part du milieu d'une autre (sommet commun) → un seul T, pas deux cubes
  S.reset();
  const A = S.addPath("trussLine", [[0, 0], [5.29, 0], [10.58, 0]]), B = S.addPath("trussLine", [[5.29, 0], [5.29, 6.29]]);
  A.props.z = B.props.z = 4;
  let Bm = T.bom(S.doc.items), cs = Bm.rows.filter(r => r.k === "cube");
  assert.deepStrictEqual(lab(cs), ["1× T 3 dir. — T35"]);
  // ligne posée sur le cube d'une tour (même hauteur) : coin vertical, compté une fois
  const t = S.add("trussTower", 30, 0); Object.assign(t.props, { hauteur: 4 }); C.autoSize(t);
  const top = C.quantities(t).info.top - 0.29; // dessous du cube
  const Ln = S.addPath("trussLine", [[30, 0], [36.29, 0]]); Ln.props.z = top;
  Bm = T.bom(S.doc.items); cs = Bm.rows.filter(r => r.k === "cube");
  assert.ok(cs.some(r => r.label === "Coin 2 dir. 90° (vertical) — C21" && r.n === 1), JSON.stringify(lab(cs)));
  assert.strictEqual(cs.reduce((a, r) => a + r.n, 0), 1 + 1, "T35 + coin tour/ligne (bouts libres : rien)");
});

test("évacuation : zone intérieure (dancefloor) par les passages libres de la zone qui l'entoure", () => {
  S.reset();
  const big = S.addPath("zonePublic", [[0, 0], [60, 0], [60, 40], [0, 40]]); Object.assign(big.props, { nom: "PUBLIC", densite: 1 });
  const df = S.addPath("zonePublic", [[20, 10], [40, 10], [40, 30], [20, 30]]); Object.assign(df.props, { nom: "DANCEFLOOR", densite: 3 });
  for (const [x, y] of [[0, 8], [0, 20], [0, 32], [60, 10], [60, 30]]) { const e = S.add("issue", x, y); e.props.largeur = 8; e.rot = 90; }
  const find = t => R.checks().find(c => c.title.startsWith(t));
  // ouvert sur 4 côtés : évacué par la zone autour, sans double comptage de la surface
  let ev = FP.evac.analyse(), o = ev.info(df.id), p = ev.info(big.id);
  assert.strictEqual(o.via, big); assert.strictEqual(o.passages.length, 4); assert.ok(Math.abs(o.passW - 80) < 0.5, "80 m de bord libre " + o.passW);
  assert.strictEqual(p.own, 2000, "(2400 − 400 m²) × 1"); assert.strictEqual(p.load, 3200, "2000 + 1200 du dancefloor");
  assert.strictEqual(R.totals().capacity, 3200);
  assert.strictEqual(find("DANCEFLOOR").lvl, "ok");
  assert.strictEqual(find("PUBLIC").lvl, "err", "5 sorties : 2999 pers. max (nombre) < 3200");
  // fermé par des Heras : plus de passage
  const h = S.addPath("heras", [[20, 10], [40, 10], [40, 30], [20, 30], [20, 10]]);
  assert.strictEqual(find("DANCEFLOOR").lvl, "err"); assert.ok(/aucune sortie ni passage/.test(find("DANCEFLOOR").title));
  assert.strictEqual(FP.evac.analyse().info(big.id).load, 2000, "le dancefloor n'est plus compté dans la charge de la zone autour");
  // une ouverture de 4 m dans les Heras : passage étroit -> capacité insuffisante pour 1200 pers.
  h.pts = [[20, 12], [20, 10], [40, 10], [40, 30], [20, 30], [20, 16]];
  o = FP.evac.analyse().info(df.id);
  assert.strictEqual(o.passages.length, 1); assert.ok(o.passW > 3.3 && o.passW <= 4, "passage " + o.passW);
  assert.strictEqual(find("DANCEFLOOR").lvl, "err");
  // une sortie directe suffisante : pas d'évacuation par la zone autour
  S.remove([h.id]); df.props.densite = 0.2; df.props.effectif = 0;
  assert.strictEqual(FP.evac.analyse().info(df.id).via, big, "80 pers. sans sortie propre -> via la zone autour");
});

test("sorties dans les Heras : ouverture (panneaux retirés, plots / colliers recomptés), pas « bloquée »", () => {
  S.reset();
  const h = S.addPath("heras", [[0, 0], [35, 0], [35, 21], [0, 21]], true);
  let q = C.quantities(h); assert.strictEqual(q.units, 32); assert.strictEqual(q.feet, 32); assert.strictEqual(q.clamps, 32);
  // sortie de 2 m centrée sur le 5e panneau du 1er côté -> 1 panneau retiré
  const e = S.add("issue", 15.75, 0); e.props.largeur = 2;
  q = C.quantities(h);
  assert.strictEqual(q.units, 31); assert.strictEqual(q.removed, 1); assert.strictEqual(q.openings.length, 1);
  assert.strictEqual(q.feet, 32, "anneau coupé en 1 portion : 31 panneaux + 1 pied"); assert.strictEqual(q.clamps, 30);
  assert.ok(/1 ouverture/.test(C.summary(h)));
  // entrée public de 6 m (2 panneaux) sur un autre côté
  const en = S.add("entree", 35, 10.5, { rot: 90 }); en.props.largeur = 6;
  q = C.quantities(h); assert.strictEqual(q.removed, 3); assert.strictEqual(q.openings.length, 2);
  const svg = C.draw(h); assert.ok(svg.includes("#16a34a") && !/NaN/.test(svg));
  assert.ok(!R.checks().some(c => /bloquée/.test(c.title)), "une sortie posée dans la clôture n'est pas bloquée");
  assert.strictEqual(C.openingsOf(h).length, 2);
  // sortie posée de travers sur la clôture : pas une ouverture -> « bloquée »
  const x = S.add("issue", 0, 10.5, { rot: 0 }); x.props.largeur = 2;
  assert.strictEqual(C.openingsOf(h).length, 2);
  assert.ok(R.checks().some(c => c.lvl === "err" && /bloquée/.test(c.title)));
});

test("sorties éloignées : sorties sur la clôture à quelques mètres de la zone public, chemin libre", () => {
  S.reset();
  S.addPath("heras", [[0, 0], [35, 0], [35, 21], [0, 21]], true);
  const z = S.addPath("zonePublic", [[8, 8], [27, 8], [27, 14], [8, 14]]); z.props.densite = 2;
  for (const [x, y, r] of [[15.75, 0, 0], [35, 10.5, 90]]) { const e = S.add("issue", x, y, { rot: r }); e.props.largeur = 2; }
  let o = FP.evac.analyse().info(z.id);
  assert.strictEqual(o.direct.length, 2); assert.deepStrictEqual(o.far.map(f => Math.round(f.d)), [8, 8]);
  let c = R.checks().find(k => k.ids[0] === z.id);
  assert.strictEqual(c.lvl, "ok"); assert.ok(/2 sortie\(s\) éloignée\(s\)/.test(c.detail), c.detail);
  // une barrière intérieure entre la zone et la clôture coupe le chemin
  const inner = S.addPath("heras", [[5, 5], [30, 5], [30, 17], [5, 17]], true);
  assert.strictEqual(FP.evac.analyse().info(z.id).direct.length, 0);
  assert.ok(/aucune sortie ni passage/.test(R.checks().find(k => k.ids[0] === z.id).title));
  // ... sauf si cette barrière a elle-même une ouverture face à la sortie ? le chemin à vol d'oiseau la traverse : non compté
  S.remove([inner.id]);
  // deux zones : la sortie va à la plus proche seulement (pas comptée deux fois)
  const z2 = S.addPath("zonePublic", [[8, 16], [27, 16], [27, 18], [8, 18]]); z2.props.densite = 1;
  o = FP.evac.analyse();
  assert.strictEqual(o.info(z.id).direct.length + o.info(z2.id).direct.length, 2);
});

test("chaises / tables dans un polygone : remplissage maximal, rotation, optimisation", () => {
  S.reset();
  const z = S.addPath("chairFill", [[0, 0], [20, 0], [20, 10], [0, 10]]);
  assert.ok(z.closed);
  let q = C.quantities(z);
  // 19 m utiles (marge 0,5) → 38 sièges de 0,45 + 0,05 ; 9 m utiles → 10 rangs au pas de 0,9
  assert.strictEqual(q.rows, 10); assert.strictEqual(q.seats, 380);
  // toutes les places sont dans le polygone, à la marge près
  FP.fill.places(z).forEach(p => assert.ok(p.x >= 0.5 + 0.225 - 1e-6 && p.x <= 19.5 - 0.225 + 1e-6 && p.y > 0.5 && p.y < 9.5, p.x + "," + p.y));
  // rotation : moins de places à 30°, l'optimisation revient à 0°
  z.props.angle = 30; const q30 = C.quantities(z).seats; assert.ok(q30 < 380 && q30 > 250, "30° : " + q30);
  const best = FP.fill.optimise(z); assert.strictEqual(best.count, 380); assert.ok(best.ang % 90 === 0);
  FP.fill.places(z).forEach(p => assert.strictEqual(p.rot, 30));
  // polygone en L : chaque rang remplit les deux branches ; triangle rempli aussi
  const L = S.addPath("chairFill", [[0, 20], [20, 20], [20, 24], [6, 24], [6, 34], [0, 34]]);
  const qL = C.quantities(L); assert.ok(qL.seats > 0 && qL.rows === Math.floor((13 - 0.45) / 0.9) + 1, JSON.stringify(qL));
  const tri = S.addPath("chairFill", [[40, 0], [60, 0], [50, 15]]); assert.ok(C.quantities(tri).seats > 100);
  FP.fill.places(tri).forEach(p => assert.ok(G.inside([p.x, p.y], tri.pts)));
  // allée tous les 10 sièges : moins de places
  z.props.angle = 0; z.props.alleeN = 10; assert.ok(C.quantities(z).seats < 380);
  // tables rondes dans une zone en L : 4 + 2 tables
  const t = S.addPath("tableFill", [[0, 40], [20, 40], [20, 44], [6, 44], [6, 54], [0, 54]]);
  q = C.quantities(t); assert.strictEqual(q.tables, 6); assert.strictEqual(q.seats, 60);
  assert.ok(/6 tables · 60 places/.test(C.summary(t)));
  assert.ok(C.draw(t).includes("<circle") && C.draw(z).includes("rotate("));
  // rapport : quantités et total des places
  assert.ok(/chaises/.test(R.qtyText(R.quantities().find(r => r.type === "chairFill"))));
  // sauvegarde : le cache du remplissage n'est pas enregistré
  assert.ok(!/_fill/.test(JSON.stringify(S.doc)));
});

test("allées tracées dans les chaises / tables : les places dessous sont retirées", () => {
  S.reset();
  const z = S.addPath("chairFill", [[0, 0], [20, 0], [20, 10], [0, 10]]);
  assert.strictEqual(C.quantities(z).seats, 380);
  const al = S.addPath("alleeSieges", [[10, -2], [10, 12]]);
  assert.strictEqual(al.props.largeur, 1.2);
  // 2 × 8,9 m libres par rang → 2 × 17 sièges × 10 rangs
  assert.strictEqual(C.quantities(z).seats, 340);
  FP.fill.places(z).forEach(p => assert.ok(Math.abs(p.x - 10) >= 0.6 + 0.225 - 1e-6, "siège dans l'allée : " + p.x));
  assert.deepStrictEqual(FP.fill.layout(z).aisles, [al.id]);
  // allée transversale (une allée normale marche aussi) : un ou deux rangs en moins
  const tr = S.addPath("allee", [[-2, 5], [22, 5]]); tr.props.largeur = 1.5;
  const q = C.quantities(z); assert.ok(q.rows === 8 || q.rows === 9, "rangs " + q.rows);
  FP.fill.places(z).forEach(p => assert.ok(Math.abs(p.y - 5) >= 0.75 + 0.225 - 1e-6, "siège dans l'allée transversale : " + p.y));
  // en biais, avec une orientation des rangs quelconque : aucun siège sur l'allée
  S.remove([tr.id]); al.pts = [[2, -1], [18, 11]]; z.props.angle = 20;
  const pl = FP.fill.places(z);
  assert.ok(pl.length > 250);
  pl.forEach(p => { const d = G.distSeg ? G.distSeg([p.x, p.y], al.pts[0], al.pts[1]) : G.dist([p.x, p.y], G.projSeg([p.x, p.y], al.pts[0], al.pts[1])); assert.ok(d >= 0.6 - 1e-6, "siège sur l'allée en biais " + d); });
  // déplacer l'allée hors de la zone : toutes les places reviennent ; tables aussi
  al.pts = [[40, 0], [40, 10]]; z.props.angle = 0; assert.strictEqual(C.quantities(z).seats, 380);
  const t = S.addPath("tableFill", [[0, 40], [30, 40], [30, 44], [0, 44]]); const n = C.quantities(t).tables;
  S.addPath("alleeSieges", [[15, 38], [15, 46]]); assert.ok(C.quantities(t).tables < n);
  assert.ok(!/_fill|_cor/.test(JSON.stringify(S.doc)));
});

test("type de tables dans les zones : changement de modèle, sur mesure, chaises ↔ tables", () => {
  S.reset();
  const z = S.addPath("tableFill", [[0, 0], [30, 0], [30, 20], [0, 20]]);
  C.autoSize(z);
  const q0 = C.quantities(z); assert.strictEqual(q0.seats, q0.tables * 10);
  // nouveau modèle : les places par table suivent le modèle, et plus de petites tables tiennent
  z.props.table = "Rectangle 1,2 × 0,8 (4 pl.)"; C.autoSize(z);
  assert.strictEqual(z.props.places, 4);
  const q1 = C.quantities(z); assert.ok(q1.tables > q0.tables, q1.tables + " > " + q0.tables); assert.strictEqual(q1.seats, q1.tables * 4);
  // places modifiées à la main : gardées tant que le modèle ne change pas
  z.props.places = 3; C.autoSize(z); assert.strictEqual(C.quantities(z).seats, q1.tables * 3);
  // sur mesure : rectangle 3 × 1 → 10 places ; rond Ø2 → 12 places
  Object.assign(z.props, { table: "Sur mesure", tableForme: "Rectangle", tableL: 3, tableP: 1 }); C.autoSize(z);
  assert.strictEqual(z.props.places, 10); assert.strictEqual(FP.fill.layout(z).s.tw, 3);
  z.props.tableForme = "Ronde"; z.props.tableL = 2; C.autoSize(z);
  assert.strictEqual(z.props.places, 12); assert.ok(C.draw(z).includes("<circle"));
  // mange-debout : pas de chaises, places debout
  z.props.table = "Mange-debout Ø0,6 (2 pl.)"; C.autoSize(z);
  const qm = C.quantities(z); assert.strictEqual(qm.seats, 0); assert.strictEqual(qm.standing, qm.tables * 2);
  // table pliante : chaises d'un seul côté
  assert.ok(C.seatsAround(C.TABLES["Table pliante 1,8 × 0,45 (3 pl., un côté)"], 1.8, 0.45, 3).every(([, y]) => y > 0));
  // tables en grille : même liste et même comportement
  const g = S.add("tableGrid", 100, 0); g.props.table = "Carrée 0,8 × 0,8 (4 pl.)"; C.autoSize(g);
  assert.strictEqual(g.props.places, 4); assert.strictEqual(C.quantities(g).seats, g.props.colonnes * g.props.rangees * 4);
  // chaises ↔ tables : le tracé, le nom et l'orientation sont gardés
  z.props.nom = "SALLE"; z.props.angle = 30; const pts = JSON.stringify(z.pts);
  FP.fill.setContent(z, "chairFill");
  assert.strictEqual(z.type, "chairFill"); assert.strictEqual(z.props.nom, "SALLE"); assert.strictEqual(z.props.angle, 30); assert.strictEqual(JSON.stringify(z.pts), pts);
  assert.ok(C.quantities(z).seats > 500 && C.quantities(z).tables == null);
  FP.fill.setContent(z, "tableFill"); assert.strictEqual(z.props.places, 10);
});

test("tables et bancs de brasserie : sets dans une zone, en grille et seuls", () => {
  S.reset();
  const z = S.addPath("brasserieFill", [[0, 0], [30, 0], [30, 20], [0, 20]]);
  let q = C.quantities(z);
  // rangée : 29 m utiles → 11 sets de 2,2 m espacés de 0,3 ; rangées de 1,3 m (table + bancs) + 1,2 m de passage → 8 rangées
  assert.strictEqual(q.tables, 11 * 8, JSON.stringify(q)); assert.strictEqual(q.benches, 2 * q.tables); assert.strictEqual(q.seats, 8 * q.tables);
  assert.ok(/sets brasserie \(88 tables \+ 176 bancs\)/.test(C.summary(z)), C.summary(z));
  const svg = C.draw(z); assert.ok((svg.match(/<rect/g) || []).length >= 3 * 88, "table + 2 bancs dessinés");
  // set large 0,7 m : 10 places, rangées plus larges
  z.props.table = "Set brasserie 2,2 × 0,7 large (10 pl.)"; C.autoSize(z);
  assert.strictEqual(z.props.places, 10); assert.ok(C.quantities(z).tables < 88);
  // passer à des tables rondes : chaises autour, plus de bancs, même espace partout
  z.props.table = "Ronde Ø1,8 (10 pl.)"; C.autoSize(z); q = C.quantities(z);
  assert.ok(!q.benches); assert.strictEqual(z.props.espaceL, z.props.espace);
  // tables en grille : sets brasserie bout à bout
  const g = S.add("tableGrid", 100, 0); Object.assign(g.props, { table: "Set brasserie 2,2 × 0,5 (8 pl.)", colonnes: 3, rangees: 2 }); C.autoSize(g);
  assert.strictEqual(g.props.espaceL, 0.3); assert.ok(Math.abs(g.w - (3 * 2.2 + 2 * 0.3)) < 1e-6, "largeur " + g.w); assert.ok(Math.abs(g.h - (2 * 1.3 + 1.2)) < 1e-6, "profondeur " + g.h);
  assert.strictEqual(C.quantities(g).benches, 12);
  // set seul + rapport
  const b = S.add("brasserie", 200, 0); assert.strictEqual(b.h, 1.3); assert.deepStrictEqual(C.quantities(b), { seats: 8, tables: 1, benches: 2 });
  assert.ok(C.draw(b).split("<rect").length - 1 === 3);
  assert.ok(/1 tables brasserie \+ 2 bancs · 8 places/.test(R.qtyText(R.quantities().find(r => r.type === "brasserie"))));
  assert.ok(/6 tables brasserie \+ 12 bancs/.test(R.qtyText(R.quantities().find(r => r.type === "tableGrid"))));
});

test("évacuation : zones voisines (bar collé à la zone public qui a les sorties)", () => {
  S.reset();
  const a = S.addPath("zonePublic", [[0, 0], [30, 0], [30, 20], [0, 20]]); Object.assign(a.props, { nom: "PLAINE", densite: 1 });
  const b = S.addPath("zonePublic", [[30, 5], [40, 5], [40, 15], [30, 15]]); Object.assign(b.props, { nom: "BAR", densite: 2 });
  for (const y of [5, 15]) { const e = S.add("issue", 0, y); e.props.largeur = 3; e.rot = 90; }
  const ev = FP.evac.analyse(), o = ev.info(b.id);
  assert.strictEqual(o.via, a); assert.ok(Math.abs(o.passW - 10) < 0.6, "côté commun 10 m : " + o.passW);
  assert.strictEqual(ev.info(a.id).load, 600 + 200);
});

test("passages de câble : tracé comme une barrière (modules entiers, embouts), croisements, pose auto, contrôle", () => {
  S.reset();
  // tracé : 5 m de « lourd » (module 0,9 m) -> 6 modules, le dernier chevauche ; 2 embouts
  const t = S.addPath("pcLourd", [[0, 50], [5, 50]]);
  let q = C.quantities(t);
  assert.strictEqual(q.units, 6); assert.strictEqual(q.ends, 2); assert.strictEqual(q.overlaps.length, 1);
  assert.ok(Math.abs(q.weight - (6 * 22 + 2 * 6)) < 1e-6, "poids " + q.weight);
  assert.ok(/6 module\(s\) de 0,9 m \+ 2 embouts/.test(C.summary(t)), C.summary(t));
  const svg = C.draw(t); assert.ok(svg.includes("#facc15") && !/NaN|undefined/.test(svg));
  assert.ok(C.fitPanels(t.pts, C.get("pcLourd").module)[1][0] - 5.4 < 1e-9, "ajuster en éléments entiers");
  // angle : 2 segments -> modules par segment, embouts seulement aux 2 bouts
  const t2 = S.addPath("pcPieton", [[0, 60], [3, 60], [3, 62]]);
  q = C.quantities(t2); assert.strictEqual(q.units, 5); assert.strictEqual(q.ends, 0, "le piéton n'a pas d'embouts");
  S.remove([t.id, t2.id]);
  // un passe-câble n'est pas une barrière bloquante (barrièrage auto, sorties, évacuation)
  assert.ok(!FP.ui || true);
  S.addPath("voiePompiers", [[0, 0], [40, 0]]); S.addPath("allee", [[20, -20], [20, 20]]);
  S.addPath("cable", [[5, -10], [5, 10], [30, 10], [30, -10]]);
  const aerien = S.addPath("cable", [[10, -10], [10, 10]]); aerien.props.pose = "Aérien (≥ 4,5 m)";
  let xs = FP.cables.crossings();
  assert.strictEqual(xs.length, 3, "le câble aérien ne compte pas");
  assert.deepStrictEqual(xs.map(x => x.veh), [true, false, true]);
  let ck = R.checks().filter(c => /sans passe-câble/.test(c.title));
  assert.strictEqual(ck.filter(c => c.lvl === "err").length, 2); assert.strictEqual(ck.filter(c => c.lvl === "warn").length, 1);
  const made = FP.cables.placeMissing();
  assert.strictEqual(made.length, 3);
  assert.deepStrictEqual(made.map(m => m.type), ["pcLourd", "pcPieton", "pcLourd"]);
  assert.ok(made.every(m => m.pts.length === 2 && Math.abs(m.pts[0][0] - m.pts[1][0]) < 1e-6 || Math.abs(m.pts[0][1] - m.pts[1][1]) < 1e-6), "dans l'axe du câble");
  xs = FP.cables.crossings();
  assert.ok(xs.every(x => x.ramp && x.span >= x.len), xs.map(x => x.span + "/" + x.len).join(" "));
  ck = R.checks();
  assert.ok(ck.some(c => c.lvl === "ok" && /Passages de câble : 3/.test(c.title)));
  assert.ok(!ck.some(c => /obstruée|bloquée/.test(c.title)), "un passe-câble n'obstrue pas la voie pompiers");
  // dessiné à la main : piéton sur la voie pompiers = erreur ; trop court = avertissement
  S.remove([made[0].id]);
  const hand = S.addPath("pcPieton", [[5, -2], [5, 2]]);
  assert.ok(R.checks().some(c => c.lvl === "err" && /modèle piéton/.test(c.title)));
  S.remove([hand.id]); S.addPath("pcLourd", [[5, -0.9], [5, 0.9]]);
  assert.ok(R.checks().some(c => c.lvl === "warn" && /trop court/.test(c.title)));
  assert.ok(/modules de 0,9 m/.test(R.qtyText(R.quantities().find(q => q.type === "pcLourd"))));
  // ancien objet isolé (plans existants) toujours reconnu
  const old = S.add("passeCable", 30, 0, { rot: 90 }); assert.strictEqual(old.w, 6 * 0.9 + 2 * 0.25);
  assert.ok(FP.cables.covers(old, FP.cables.crossings().find(x => Math.abs(x.p[0] - 30) < 1e-6)));
});

test("aligner / répartir : bords, centres, espaces égaux, entraxes, largeur imposée, espacement fixe, groupes, verrous", () => {
  const A = FP.arrange, bb = it => G.itemBBox(it), r = v => Math.round(v * 1000) / 1000;
  S.reset();
  const mk = (x, y, w) => S.add("container", x, y, { w, h: 2, rot: 0 });
  let its = [mk(0, 0, 2), mk(7, 3, 4), mk(20, -1, 2)];
  A.align(its, "top");
  assert.deepStrictEqual(its.map(i => r(bb(i).y0)), [-2, -2, -2]);
  A.align(its, "right");
  assert.deepStrictEqual(its.map(i => r(bb(i).x1)), [21, 21, 21]);
  // répartir : espaces égaux entre le 1er et le dernier
  its = [mk(0, 10, 2), mk(3, 10, 4), mk(20, 10, 2)];
  A.distribute(its, "x", "gaps");
  const b = its.map(bb);
  assert.strictEqual(r(b[1].x0 - b[0].x1), r(b[2].x0 - b[1].x1));
  assert.deepStrictEqual([r(b[0].x0), r(b[2].x1)], [-1, 21], "extrémités inchangées");
  A.distribute(its, "x", "centers");
  assert.deepStrictEqual(its.map(i => r(i.x)), [0, 10, 20]);
  // sur une largeur : 3 × 2 m sur 12 m → espaces de 3 m
  its = [mk(0, 20, 2), mk(2.5, 20, 2), mk(5, 20, 2)];
  A.spread(its, "x", 12);
  assert.deepStrictEqual(its.map(i => r(bb(i).x0)), [-1, 4, 9]);
  assert.strictEqual(A.spread(its, "x", 5), null, "ne tient pas");
  A.space(its, "x", 0.5);
  assert.deepStrictEqual(its.map(i => r(bb(i).x0)), [-1, 1.5, 4]);
  assert.strictEqual(r(A.stats(its, "x").gap), 0.5);
  // vertical
  A.spread(its, "y", 10); A.align(its, "cx");
  assert.deepStrictEqual(its.map(i => r(bb(i).y0)), [19, 23, 27]);
  assert.ok(its.every(i => r(i.x) === r(its[0].x)));
  // un groupe entier bouge d'un bloc ; un élément verrouillé sert de référence
  const g1 = mk(0, 40, 2), g2 = mk(3, 41, 2), solo = mk(10, 45, 2), lock = mk(30, 50, 2);
  S.group([g1.id, g2.id]); lock.locked = true;
  A.align([g1, g2, solo, lock], "bottom");
  assert.strictEqual(r(lock.y), 50, "verrouillé immobile");
  assert.strictEqual(r(g2.y - g1.y), 1, "groupe rigide");
  assert.strictEqual(r(bb(g2).y1), 51); assert.strictEqual(r(bb(solo).y1), 51);
  // tracés : translatés en bloc
  const p = S.addPath("zonePublic", [[0, 60], [4, 60], [4, 64], [0, 64]]);
  A.align([p, mk(10, 70, 2)], "top");
  assert.deepStrictEqual(p.pts[0], [0, 60]);
});

test("Heras : plots détaillés (1 par jonction, fusion aux angles), type de plot, étais, lest", () => {
  S.reset();
  const h = S.addPath("heras", [[0, 0], [10.5, 0], [10.5, 7]]);
  let q = C.quantities(h);
  assert.strictEqual(q.units, 5); assert.strictEqual(q.feet, 6); assert.strictEqual(q.clamps, 4); assert.strictEqual(q.stays, 0);
  assert.strictEqual(q.feetKg, 6 * 33);
  const svg = C.PATHS.barrier(h, C.get("heras"));
  assert.strictEqual((svg.match(/class="plot"/g) || []).length, 6, "un plot par jonction, angle fusionné");
  assert.strictEqual((svg.match(/class="collier"/g) || []).length, 4);
  h.props.plot = Object.keys(C.HERAS_PLOTS)[1]; h.props.etais = "1 tous les 2 panneaux";
  q = C.quantities(h);
  assert.strictEqual(q.stays, 2); assert.strictEqual(q.feetKg, (6 + 2) * 25); assert.strictEqual(q.plot, "caoutchouc");
  assert.strictEqual((C.PATHS.barrier(h, C.get("heras")).match(/class="etai"/g) || []).length, 2);
  assert.ok(/2 étais/.test(R.qtyText(R.quantities([h])[0])), R.qtyText(R.quantities([h])[0]));
});

test("ajuster en éléments entiers : tracé fermé sans chevauchement restant, sommet déplacé entre 2 voisins", () => {
  S.reset();
  const ok = it => C.quantities(it).overlaps.length === 0;
  for (const p of [[[0, 0], [10.2, 0], [10.2, 7.1], [0, 7.1]], [[0, 0], [13, 1], [15, 9], [2, 8.5], [-1, 4]], [[0, 0], [20, 0], [10, 15]]]) {
    const h = S.addPath("heras", p); h.closed = true;
    assert.ok(!ok(h), "chevauche au départ");
    h.pts = C.fitClosed(h.pts, 3.5);
    assert.ok(ok(h), "plus aucun chevauchement : " + JSON.stringify(h.pts));
  }
  // rectangle : angles droits gardés
  const r = S.addPath("heras", [[0, 0], [10.2, 0], [10.2, 7.1], [0, 7.1]]); r.closed = true; r.pts = C.fitClosed(r.pts, 3.5);
  assert.deepStrictEqual(r.pts.map(p => p.map(v => Math.round(v * 1000) / 1000 + 0)), [[0, 0], [10.5, 0], [10.5, 7], [0, 7]]);
  // sommet déplacé : les 2 segments restent entiers
  const v = C.fitVertex([0, 0], [14, 0], [6.6, 4.1], 3.5);
  [G.dist([0, 0], v), G.dist(v, [14, 0])].forEach(L => assert.ok(Math.abs(L / 3.5 - Math.round(L / 3.5)) < 1e-9, "segment " + L));
});

test("coins truss à onglets : contour d'un C21 = L de 50 × 50 cm, C23 sans débord, découpage tolérant au mm", () => {
  const T = FP.truss, h = 0.145;
  const L = T.cornerPoly([0, 0], [[1, 0], [0, 1]], [0.355, 0.355], h);
  assert.ok(Math.abs(Math.abs(G.area(L)) - (0.29 * 0.5 * 2 - 0.29 * 0.29)) < 1e-9, "aire " + G.area(L));
  const bb = G.bbox(L); assert.deepStrictEqual([bb.x0, bb.y0, bb.x1, bb.y1].map(v => Math.round(v * 1000) / 1000 + 0), [-0.145, -0.145, 0.355, 0.355]);
  // 135° : le cœur reste dans la largeur des branches (pas de carré qui dépasse)
  const s = Math.SQRT1_2, core = T.cornerPoly([0, 0], [[-1, 0], [s, s]], [h, h], h);
  core.forEach(p => assert.ok(G.dist(p, [0, 0]) < h * 2.2 + 1e-9, "point du cœur " + p));
  // le cœur est porté par la pièce « cube » de la ligne
  const it = S.addPath("trussLine", T.fitLine([[0, 0], [5, 0], [8, 3]], false, C.get("trussLine").defaults));
  const cube = T.build(it).parts.find(p => p.k === "cube" && !p.virt);
  assert.ok(cube && cube.poly && cube.poly.length >= 5, "cœur à onglets");
  assert.deepStrictEqual(T.decompose(2.4996, [4, 3, 2.5, 2, 1.5, 1, 0.5]).list, [2.5]);
  assert.strictEqual(C.quantities(it).short, 0);
});

Promise.all(pending).then(() => {
  console.log(`\n${passed} OK, ${failed} échec(s)`);
  process.exitCode = failed ? 1 : 0;
});
