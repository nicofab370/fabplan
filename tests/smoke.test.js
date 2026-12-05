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
  FABPLAN_LIB.forEach(d => {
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
  ["js/library.js", "js/store.js", "js/labels.js", "js/render.js", "js/interact.js", "js/panel.js", "js/export.js", "js/demo.js", "js/main.js"]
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

console.log(`\n${passed} tests OK${process.exitCode ? " (avec erreurs)" : ""}`);
