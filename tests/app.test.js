/* FabPlan — test d'intégration : bootte toute l'app avec un mini-DOM simulé
   et exerce VRAIMENT les fonctions : placement bibliothèque, sélection, déplacement,
   rotation, redimensionnement, rectangle de sélection, zoom molette, zoom à l'échelle,
   démos, exports, clavier. node tests/app.test.js */
"use strict";
const assert = require("node:assert");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");

/* ---------- mini-DOM ---------- */
class El {
  constructor(tag) {
    this.tagName = (tag || "div").toUpperCase();
    this.children = []; this.attributes = {}; this.style = {}; this.dataset = {};
    this.listeners = {}; this._html = ""; this.textContent = ""; this.value = "";
    this.checked = false; this.files = []; this.selectedOptions = [];
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  set innerHTML(v) { this._html = String(v); } get innerHTML() { return this._html; }
  set className(v) { this._cn = v; } get className() { return this._cn || ""; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener() {}
  querySelector() { return new El("g"); }
  querySelectorAll() { return []; }
  closest() { return null; }
  matches() { return false; }
  setAttribute(k, v) { this.attributes[k] = v; }
  getAttribute(k) { return this.attributes[k]; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; }
  click() {} focus() {} blur() {}
  setPointerCapture() {} releasePointerCapture() {}
  getContext() { return { fillRect() {}, drawImage() {}, fillStyle: "", canvas: null }; }
  toDataURL() { return "data:image/png;base64,AAAA"; }
}
const elements = {};
global.window = global;
global.document = {
  getElementById(id) { return elements[id] || (elements[id] = new El("div")); },
  createElement(tag) { return new El(tag); },
  querySelectorAll() { return []; },
  querySelector() { return new El("div"); },
  addEventListener() {},
  body: new El("body"), head: new El("head"),
  activeElement: null,
};
global.requestAnimationFrame = f => { f(); return 1; };
global.addEventListener = () => {};
global.Image = class { set src(v) { this._src = v; if (this.onload) setTimeout(() => this.onload(), 0); } get src() { return this._src; } };
global.confirm = () => true; global.alert = () => {}; global.prompt = () => "100";
if (!URL.createObjectURL) { URL.createObjectURL = () => "blob:test"; URL.revokeObjectURL = () => {}; }

["library", "store", "labels", "render", "interact", "panel", "export", "fond", "import", "view3d", "demo", "main"]
  .forEach(f => require(path.join(ROOT, "js", f + ".js")));
const FP = global.FABPLAN;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name + "\n    " + (e && e.stack || e)); process.exitCode = 1; }
}
const ev = (x, y, extra) => Object.assign({ pointerId: 1, clientX: x, clientY: y, button: 0, shiftKey: false, altKey: false, ctrlKey: false, preventDefault() {}, target: { closest: () => null, matches: () => false } }, extra);
const targetObj = id => ({ closest: s => s === ".obj" ? { dataset: { id } } : null, matches: () => false });
const targetHandle = (id, handle, corner) => ({ closest: s => s === "[data-handle]" ? { dataset: { id, handle, corner } } : null, matches: () => false });

console.log("FabPlan — tests d'intégration (DOM simulé)");

test("boot complet de l'app sans erreur", () => {
  FP.main.init();
  assert.strictEqual(elements["st-count"].textContent, "0 objet");
});

test("placement depuis la bibliothèque au centre de la vue", () => {
  const st = FP.store;
  st.newDoc();
  const before = st.items.length;
  FP.interact.onLibDown(ev(50, 50), { dataset: { type: "stage" } });
  assert.strictEqual(st.items.length, before + 1, "objet non ajouté");
  const it = st.items[st.items.length - 1];
  assert.ok(isFinite(it.x) && isFinite(it.y), "position NaN !");
  // centre de la vue 1200x800 à l'échelle par défaut -> coordonnées monde finies
  assert.ok(Math.abs(it.x) < 1000 && Math.abs(it.y) < 1000, "hors écran: " + it.x + "," + it.y);
  assert.deepStrictEqual([...st.selected], [it.id], "objet placé non sélectionné");
});

test("sélection + déplacement à la souris (avec aimantation, sans NaN)", () => {
  const st = FP.store;
  const it = st.items[st.items.length - 1];
  const x0 = it.x, y0 = it.y;
  FP.interact.onDown(ev(600, 400, { target: targetObj(it.id) }));
  assert.ok(FP.interact.drag && FP.interact.drag.kind === "move", "drag move non démarré");
  FP.interact.onMove(ev(660, 440));
  FP.interact.onUp(ev(660, 440));
  assert.ok(isFinite(it.x) && isFinite(it.y), "NaN après déplacement !");
  assert.ok(it.x !== x0 || it.y !== y0, "l'objet n'a pas bougé");
  assert.strictEqual(FP.interact.drag, null, "drag non relâché");
});

test("déplacement au clavier (flèches) puis undo", () => {
  const st = FP.store;
  st.newDoc();
  const it = st.addItem(FABPLAN_LIB_BY_TYPE["heras"], 20, 20);
  st.select([it.id]);
  const x0 = it.x;
  FP.interact.onKey({ key: "ArrowRight", target: { matches: () => false }, preventDefault() {} });
  assert.ok(it.x > x0, "flèche droite n'a pas déplacé");
  st.undo();
  const after = st.items.find(i => i.type === "heras");
  assert.strictEqual(after.x, x0, "undo n'a pas restauré la position");
});

test("rotation via la poignée (Maj = pas de 15°)", () => {
  const st = FP.store;
  const it = st.items[st.items.length - 1];
  FP.interact.onDown(ev(600, 380, { target: targetHandle(it.id, "rotate") }));
  FP.interact.onMove(ev(640, 400, { shiftKey: true }));
  FP.interact.onUp(ev(640, 400));
  assert.ok(isFinite(it.rot) && it.rot >= 0 && it.rot < 360, "rotation invalide: " + it.rot);
});

test("redimensionnement via poignée de coin", () => {
  const st = FP.store;
  const it = st.items[st.items.length - 1];
  const w0 = it.w;
  FP.interact.onDown(ev(600, 400, { target: targetHandle(it.id, "resize", 2) }));
  FP.interact.onMove(ev(700, 460));
  FP.interact.onUp(ev(700, 460));
  assert.ok(it.w !== w0 && it.w > 0.2, "largeur non modifiée: " + it.w);
  assert.ok(isFinite(it.w) && isFinite(it.h));
});

test("rectangle de sélection (marquee)", () => {
  const st = FP.store;
  st.newDoc();
  st.view = { x: 0, y: 0, scale: 6 }; // vue déterministe : écran (600,400) = monde (100, 66.7)
  st.addItem(FABPLAN_LIB_BY_TYPE["heras"], 105, 70);
  st.addItem(FABPLAN_LIB_BY_TYPE["nadar"], 110, 75);
  st.addItem(FABPLAN_LIB_BY_TYPE["crash"], 500, 500);
  st.select([]);
  FP.interact.onDown(ev(600, 400, { target: { closest: () => null, matches: () => false } }));
  FP.interact.onMove(ev(700, 500));
  FP.interact.onUp(ev(700, 500));
  assert.strictEqual(st.selected.size, 2, "marquee devrait sélectionner 2 objets, a: " + [...st.selected]);
});

test("zoom molette autour du curseur + zoom à l'échelle exacte 1:100", () => {
  const st = FP.store;
  const s0 = st.view.scale;
  FP.interact.onWheel(ev(600, 400, { deltaY: -100, preventDefault() {} }));
  assert.ok(st.view.scale > s0, "zoom molette KO");
  elements["zoom-scale"].value = "1:100";
  elements["zoom-scale"].onchange({ target: { value: "1:100" } });
  assert.ok(Math.abs(st.view.scale - 37.795) < 0.01, "échelle 1:100 -> 37.795 px/m, eu: " + st.view.scale);
  assert.ok(elements["zoom-level"].textContent.startsWith("1:"), "affichage échelle: " + elements["zoom-level"].textContent);
});

test("outils mesure / texte / échelle ne plantent pas", () => {
  FP.interact.setTool("measure");
  FP.interact.onDown(ev(600, 400));
  FP.interact.onDown(ev(660, 440));
  FP.interact.setTool("text");
  const n0 = FP.store.items.length;
  FP.interact.onDown(ev(600, 400));
  assert.strictEqual(FP.store.items.length, n0 + 1, "outil texte n'ajoute rien");
  FP.interact.setTool("select");
});

test("démo festival + démo LLN se chargent", () => {
  FP.demo();
  assert.ok(FP.store.items.length > 20, "démo trop petite");
  FP.demoLLN();
  assert.ok(FP.store.items.some(i => i.type === "tiles"), "démo LLN sans fond tuilé");
  assert.ok(FP.store.items.some(i => i.type === "texte" && i.props.texte.includes("GRAND'PLACE")), "repère Grand'Place manquant");
});

test("exports : SVG, feuille PDF (cartouche), JSON", () => {
  const svg = FP.export.svgString(true, true);
  assert.ok(svg.includes("<svg") && svg.includes("</svg>"));
  const sheet = FP.export.sheetSvg({ scale: 200, format: "A0L", event: "Test", title: "Plan", author: "BT", visa: "", cartouche: true, north: true });
  assert.ok(sheet.includes("VISA SDIS") && sheet.includes("1:200"));
  const json = JSON.parse(FP.store.serialize());
  assert.ok(json.items.length > 0 && json.app === "fabplan");
});

test("vue 3D (SketchUp) : projection aller-retour, volumes extrudés, refs, déplacement au sol", () => {
  FP.demo();
  const st = FP.store;
  const v = st.view;
  const [sx, sy] = FP.view3d.w2s(50, 30, 0, v);
  const [wx, wy] = FP.view3d.s2w(sx, sy, v);
  assert.ok(Math.abs(wx - 50) < 1e-6 && Math.abs(wy - 30) < 1e-6, "roundtrip projection 3D");
  FP.view3d.active = true;
  FP.render.render();
  const scene = FP.view3d.scene();
  assert.ok(scene.includes("<polygon"), "volumes dessinés");
  assert.ok(/SC-\d+|ELEC-\d+|HER-\d+/.test(scene), "refs visibles en 3D");
  // déplacement dans la vue 3D : clic exactement sur la position écran du volume, puis drag
  const it = st.items.find(i => i.type === "stage");
  const [px, py] = FP.view3d.w2s(it.x, it.y, 0, st.view);
  const x0 = it.x, y0 = it.y;
  FP.interact.onDown(ev(px, py, { target: { closest: () => null, matches: () => false } }));
  assert.deepStrictEqual([...st.selected], [it.id], "picking 3D n'a pas sélectionné la scène");
  FP.interact.onMove(ev(px + 40, py + 20));
  FP.interact.onUp(ev(px + 40, py + 20));
  assert.ok(isFinite(it.x) && isFinite(it.y) && (it.x !== x0 || it.y !== y0), "déplacement 3D KO");
  FP.view3d.active = false;
  FP.render.render();
});

test("suppression clavier + dupliquer + historique", () => {
  const st = FP.store;
  st.newDoc();
  const a = st.addItem(FABPLAN_LIB_BY_TYPE["extincteur"], 0, 0);
  st.select([a.id]);
  st.duplicate([a.id]);
  assert.strictEqual(st.items.length, 2);
  FP.interact.onKey({ key: "Delete", target: { matches: () => false }, preventDefault() {} });
  assert.strictEqual(st.items.length, 1, "suppression KO");
  st.undo();
  assert.strictEqual(st.items.length, 2, "undo KO");
});

console.log(`\n${passed} tests d'intégration OK${process.exitCode ? " (avec erreurs)" : ""}`);
