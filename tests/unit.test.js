/* FabPlan — tests unitaires (Node, sans navigateur) : géométrie, quantitatifs, contrôle sécurité. */
"use strict";
const assert = require("node:assert");
const path = require("node:path");
["geom", "catalog", "store", "report"].forEach(f => require(path.join(__dirname, "..", "js", f + ".js")));
const FP = globalThis.FP;
FP.view = { opts: {} };
const { G, catalog: C, store: S, report: R } = FP;

let passed = 0, failed = 0;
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

test("Heras : 3,5 m par panneau, plots = panneaux + 1, colliers", () => {
  const it = { type: "heras", pts: [[0, 0], [35, 0], [35, 20]], closed: false, props: { module: 3.5 } };
  const q = C.quantities(it);
  assert.strictEqual(q.units, 16); assert.strictEqual(q.feet, 17); assert.strictEqual(q.clamps, 15);
  it.closed = true; it.pts.push([0, 20]);
  const q2 = C.quantities(it);
  assert.strictEqual(q2.feet, q2.units, "fermé : autant de plots que de panneaux");
});

test("Nadar / crash : module modifiable", () => {
  assert.strictEqual(C.quantities({ type: "nadar", pts: [[0, 0], [25, 0]], props: { module: 2.5 } }).units, 10);
  assert.strictEqual(C.quantities({ type: "crash", pts: [[0, 0], [12.4, 0]], props: { module: 1 } }).units, 13);
});

test("zone public : effectif = surface × densité, ou effectif imposé", () => {
  const z = { type: "zonePublic", pts: [[0, 0], [20, 0], [20, 10], [0, 10]], closed: true, props: { densite: 3, effectif: 0 } };
  assert.strictEqual(C.quantities(z).capacity, 600);
  z.props.effectif = 450;
  assert.strictEqual(C.quantities(z).capacity, 450);
});

test("contrôle sécurité : sorties insuffisantes puis conformes", () => {
  S.reset();
  S.addPath("zonePublic", [[0, 0], [50, 0], [50, 40], [0, 40]], true, { densite: 1, effectif: 0 }); // 2000 pers -> 20 UP = 12 m, 3 sorties
  S.add("issue", 0, 20, { rot: 90, props: { largeur: 4, baes: true, gardee: true } });
  let c = R.checks().find(x => /sorties/.test(x.title));
  assert.strictEqual(c.lvl, "err");
  S.add("issue", 50, 20, { rot: 90, props: { largeur: 4, baes: true, gardee: true } });
  S.add("issue", 25, 40, { props: { largeur: 4, baes: true, gardee: true } });
  c = R.checks().find(x => /sorties/.test(x.title));
  assert.strictEqual(c.lvl, "ok", c.title + " " + c.detail);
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

console.log(`\n${passed} OK, ${failed} échec(s)`);
process.exitCode = failed ? 1 : 0;
