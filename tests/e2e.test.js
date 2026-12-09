/* FabPlan — tests de bout en bout dans un vrai Chromium (Playwright).
   node tests/e2e.test.js   (nécessite le paquet "playwright" et un Chromium installé)
   Variable SHOTS=dossier pour enregistrer des captures. */
"use strict";
const path = require("node:path");
const assert = require("node:assert");
const { chromium } = require("playwright");

const URL = "file://" + path.join(__dirname, "..", "index.html");
const SHOTS = process.env.SHOTS;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/net::|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on("dialog", d => d.accept(d.type() === "prompt" ? "50" : undefined));
  let passed = 0, failed = 0;
  const test = async (name, fn) => {
    try { await fn(); passed++; console.log("  ✓ " + name); }
    catch (e) { failed++; console.log("  ✗ " + name + "\n    " + (e && e.message)); }
  };
  const closeModal = () => page.evaluate(() => FP.ui.closeModal());
  const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png") }); };
  const ev = fn => page.evaluate(fn);
  const svgBox = async () => page.locator("#svg").boundingBox();
  const toScreen = async (x, y) => { const b = await svgBox(); const [sx, sy] = await page.evaluate(([x, y]) => FP.view.toScreen(x, y), [x, y]); return [b.x + sx, b.y + sy]; };

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);

  console.log("FabPlan — tests navigateur");
  // les menus démarrent repliés : pour les tests, toutes les catégories (bibliothèque, onglet Objets) sont ouvertes
  const openAll = () => page.evaluate(() => { FP.ui.openCats = new Proxy({}, { get: () => true }); FP.ui.openObj = new Proxy({}, { get: () => true }); FP.ui.renderLibrary(); });

  await test("démarrage sans erreur, bibliothèque remplie", async () => {
    const n = await page.locator(".lib-item").count();
    assert.ok(n > 50, "bibliothèque : " + n);
    assert.deepStrictEqual(errors, []);
    // tous les menus repliés au démarrage
    assert.strictEqual(await page.locator(".lib-cat:not(.closed)").count(), 0, "catégories repliées au démarrage");
    await page.click(".lib-head >> nth=0");
    assert.strictEqual(await page.locator(".lib-cat:not(.closed)").count(), 1, "un clic ouvre la catégorie");
    // pour la suite des tests : on ouvre toutes les catégories
    await openAll();
  });

  // vue déterministe : 10 px/m, origine au coin haut-gauche + 100 px
  const resetView = () => ev(() => { FP.view.s = 10; FP.view.x = 100; FP.view.y = 100; FP.view.draw(); });

  await test("glisser-déposer d'une scène depuis la bibliothèque (HTML5)", async () => {
    await resetView();
    const [tx, ty] = await toScreen(30, 20);
    const b = await svgBox();
    await page.dragAndDrop('.lib-item[data-type="stage"]', "#svg", { targetPosition: { x: tx - b.x, y: ty - b.y } });
    const it = await ev(() => FP.store.doc.items[0]);
    assert.strictEqual(it.type, "stage");
    assert.ok(Math.abs(it.x - 30) < 0.6 && Math.abs(it.y - 20) < 0.6, `position ${it.x},${it.y}`);
  });

  await test("clic sur un élément de la bibliothèque = placé au centre", async () => {
    await page.click('.lib-item[data-type="extincteur"]');
    const n = await ev(() => FP.store.doc.items.length);
    assert.strictEqual(n, 2);
  });

  await test("sélection + déplacement à la souris (aimantation 0,5 m)", async () => {
    const [sx, sy] = await toScreen(30, 20);
    await page.mouse.move(sx, sy); await page.mouse.down();
    await page.mouse.move(sx + 50, sy + 33, { steps: 5 }); await page.mouse.up();
    const it = await ev(() => FP.store.doc.items[0]);
    assert.ok(Math.abs(it.x - 35) < 0.01 && Math.abs(it.y - 23.5) < 0.01, `→ ${it.x},${it.y}`);
    assert.deepStrictEqual(await ev(() => FP.store.sel.length), 1);
  });

  await test("redimensionnement par poignée de coin (coin opposé fixe)", async () => {
    const it0 = await ev(() => FP.store.doc.items[0]);
    // coin bas-droit = index 2
    const [cx, cy] = await toScreen(it0.x + it0.w / 2, it0.y + it0.h / 2);
    await page.mouse.move(cx, cy); await page.mouse.down();
    await page.mouse.move(cx + 40, cy + 20, { steps: 4 }); await page.mouse.up();
    const it = await ev(() => FP.store.doc.items[0]);
    assert.ok(Math.abs(it.w - (it0.w + 4)) < 0.11 && Math.abs(it.h - (it0.h + 2)) < 0.11, `w=${it.w} h=${it.h}`);
    assert.ok(Math.abs((it.x - it.w / 2) - (it0.x - it0.w / 2)) < 0.11, "coin opposé déplacé");
  });

  await test("rotation via la poignée (Maj = 15°)", async () => {
    const it = await ev(() => FP.store.doc.items[0]);
    await page.waitForTimeout(100);
    const h = page.locator('.hdl[data-h="rotate"]');
    await h.waitFor();
    const bb = await h.boundingBox();
    const [cx, cy] = await toScreen(it.x, it.y);
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    await page.keyboard.down("Shift");
    await page.mouse.move(cx + 200, cy + 5, { steps: 5 }); await page.mouse.up();
    await page.keyboard.up("Shift");
    const r = await ev(() => FP.store.doc.items[0].rot);
    assert.strictEqual(r, 90);
  });

  await test("tracé Heras auto : clics + double-clic, panneaux et plots comptés", async () => {
    await page.click('.lib-item[data-type="heras"]');
    for (const [x, y] of [[0, 40], [35, 40], [35, 60]]) { const [sx, sy] = await toScreen(x, y); await page.mouse.click(sx, sy); }
    const [sx, sy] = await toScreen(35, 60);
    await page.mouse.dblclick(sx, sy);
    const it = await ev(() => FP.store.doc.items.find(i => i.type === "heras"));
    assert.ok(it, "pas de tracé");
    assert.strictEqual(it.pts.length, 3);
    const q = await ev(() => FP.catalog.quantities(FP.store.doc.items.find(i => i.type === "heras")));
    assert.strictEqual(q.units, 10 + 6); // 35 m = 10 panneaux ; clic à 20 m -> recalé à 21 m = 6 panneaux entiers
    assert.strictEqual(q.feet, 17);
    assert.deepStrictEqual(it.pts[2], [35, 61], "dernier point recalé sur un panneau entier");
    assert.strictEqual(q.overlaps.length, 0);
    assert.strictEqual(await ev(() => FP.tools.tool), "select");
  });

  await test("Heras : Alt = longueur libre -> chevauchement manuel ; bouton « ajuster en éléments entiers »", async () => {
    const keep = await ev(() => ({ x: FP.view.x, y: FP.view.y, s: FP.view.s }));
    await ev(() => FP.view.fit({ x0: -10, y0: 70, x1: 40, y1: 90 }));
    await page.click('.lib-item[data-type="heras"]');
    let [sx, sy] = await toScreen(0, 80); await page.mouse.click(sx, sy);
    await page.keyboard.down("Alt");
    [sx, sy] = await toScreen(20, 80); await page.mouse.click(sx, sy);
    await page.keyboard.up("Alt");
    await page.keyboard.press("Enter");
    const it = await ev(() => FP.store.selected()[0]);
    assert.strictEqual(it.type, "heras");
    assert.ok(Math.abs(it.pts[1][0] - 20) < 0.3, "longueur libre " + it.pts[1][0]);
    assert.strictEqual(it.props.chevauchement, true, "chevauchement marqué comme manuel");
    let q = await ev(() => FP.catalog.quantities(FP.store.selected()[0]));
    assert.strictEqual(q.units, 6); assert.strictEqual(q.overlaps.length, 1);
    assert.ok(await page.locator('#tab-props [data-act="fitpanels"]').count(), "bouton ajuster");
    await page.click('#tab-props [data-act="fitpanels"]');
    q = await ev(() => FP.catalog.quantities(FP.store.selected()[0]));
    assert.strictEqual(q.overlaps.length, 0);
    assert.ok(Math.abs(q.length - 21) < 0.01, "21 m = 6 panneaux " + q.length);
    await ev(() => FP.store.remove([FP.store.selected()[0].id]));
    // tracé fermé quelconque : le bouton règle aussi le segment de fermeture, sans créer d'autre chevauchement
    await ev(() => { const h = FP.store.addPath("heras", [[0, 100], [13, 101], [15, 109], [2, 108.5], [-1, 104]]); h.closed = true; FP.store.commit(); FP.store.select([h.id]); });
    await page.click('#tab-props [data-act="fitpanels"]');
    assert.strictEqual((await ev(() => FP.catalog.quantities(FP.store.selected()[0]))).overlaps.length, 0, "fermé : plus de chevauchement");
    assert.ok(/sans chevauchement/.test(await page.textContent("body")));
    await ev(() => FP.store.remove([FP.store.selected()[0].id]));
    await page.evaluate(k => { Object.assign(FP.view, k); FP.view.draw(); }, keep);
  });

  await test("zone public fermée en cliquant le 1er point : surface + effectif", async () => {
    await page.click('.lib-item[data-type="zonePublic"]');
    for (const [x, y] of [[45, 0], [75, 0], [75, 30], [45, 30], [45, 0]]) { const [sx, sy] = await toScreen(x, y); await page.mouse.click(sx, sy); }
    const z = await ev(() => FP.store.doc.items.find(i => i.type === "zonePublic"));
    assert.ok(z && z.closed && z.pts.length === 4, "zone mal fermée");
    const q = await ev(() => FP.catalog.quantities(FP.store.doc.items.find(i => i.type === "zonePublic")));
    assert.ok(q.area > 850 && q.area <= 900.01, "surface " + q.area); // accroche possible aux objets voisins
    assert.strictEqual(q.capacity, Math.floor(q.area * 2));
  });

  await test("édition d'un sommet de tracé à la souris", async () => {
    const z = await ev(() => FP.store.doc.items.find(i => i.type === "zonePublic"));
    await ev(() => FP.store.select([FP.store.doc.items.find(i => i.type === "zonePublic").id]));
    await ev(() => FP.view.draw());
    const [sx, sy] = await toScreen(z.pts[1][0], z.pts[1][1]);
    await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx - 100, sy, { steps: 4 }); await page.mouse.up();
    const p = await ev(() => FP.store.doc.items.find(i => i.type === "zonePublic").pts[1]);
    assert.ok(Math.abs(p[0] - 65) < 0.01, "sommet : " + p);
  });

  await test("cotation persistante qui s'accroche au coin d'un objet", async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("m");
    const corner = await ev(() => FP.G.outline(FP.store.doc.items[0]).pts[0]);
    const [ax, ay] = await toScreen(corner[0] + 0.3, corner[1] + 0.2); // à 3 px du coin
    await page.mouse.click(ax, ay);
    const [bx, by] = await toScreen(corner[0] + 20, corner[1]);
    await page.mouse.click(bx, by);
    const d = await ev(() => FP.store.doc.items.find(i => i.type === "dim"));
    assert.ok(d, "pas de cote");
    assert.ok(Math.abs(d.pts[0][0] - corner[0]) < 1e-6 && Math.abs(d.pts[0][1] - corner[1]) < 1e-6, "pas accrochée au coin");
    await page.keyboard.press("Escape");
  });

  await test("barrièrage automatique autour de la scène + crash barrière en front de scène", async () => {
    await ev(() => { const s = FP.store.doc.items.find(i => i.type === "stage"); FP.store.select([s.id]); FP.ui.tab("props"); });
    await page.click('[data-act="front"]');
    const c = await ev(() => FP.store.doc.items.find(i => i.type === "crash"));
    assert.ok(c && c.pts.length === 4, "crash absent");
    await ev(() => { const s = FP.store.doc.items.find(i => i.type === "stage"); FP.store.select([s.id]); });
    await page.selectOption("#sur-type", "nadar");
    await page.click('[data-act="surround"]');
    const n = await ev(() => FP.store.doc.items.find(i => i.type === "nadar"));
    assert.ok(n && n.closed && n.pts.length >= 4, "barrièrage auto absent");
  });

  await test("carte indicative : activation, texte, déplacement", async () => {
    await ev(() => { const s = FP.store.doc.items.find(i => i.type === "stage"); FP.store.select([s.id]); FP.ui.tab("props"); });
    await page.check('[data-card="on"]');
    await page.fill('[data-card="text"]', "Régisseur : 0470 00 00 00\nOuverture 18h");
    await page.locator('[data-card="text"]').blur();
    await ev(() => FP.view.draw());
    const card = page.locator("#g-cards .card").first();
    assert.ok(await card.count(), "carte non dessinée");
    const it0 = await ev(() => FP.store.doc.items.find(i => i.type === "stage").card);
    await page.waitForTimeout(100); // laisse passer le rendu différé (rAF) qui recrée les cartes
    const bb = await page.evaluate(() => { const r = document.querySelector("#g-cards .card rect").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    await page.mouse.move(bb.x + bb.width / 2, bb.y + 5); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 + 60, bb.y + 45, { steps: 4 }); await page.mouse.up();
    const it1 = await ev(() => FP.store.doc.items.find(i => i.type === "stage").card);
    assert.ok(Math.abs(it1.dx - it0.dx - 6) < 0.01 && Math.abs(it1.dy - it0.dy - 4) < 0.01, `carte ${it0.dx},${it0.dy} → ${it1.dx},${it1.dy}`);
  });

  await test("distance bord à bord entre 2 objets sélectionnés", async () => {
    await ev(() => { FP.store.doc.items = FP.store.doc.items.filter(i => i.type !== "nadar"); });
    await ev(() => { FP.store.add("tent3x3", 0, 0); FP.store.add("tent3x3", 10, 0); const t = FP.store.doc.items.filter(i => i.type === "tent3x3"); FP.store.select(t.map(i => i.id)); FP.ui.tab("props"); });
    const txt = await page.locator(".distbox").innerText();
    assert.ok(/bord à bord\s*7 m/.test(txt) && /centre à centre\s*10 m/.test(txt), txt);
  });

  await test("annuler / rétablir", async () => {
    const n = await ev(() => FP.store.doc.items.length);
    await page.keyboard.press("Control+z");
    assert.strictEqual(await ev(() => FP.store.doc.items.length), n - 1);
    await page.keyboard.press("Control+y");
    assert.strictEqual(await ev(() => FP.store.doc.items.length), n);
  });

  await test("exemple : rapport, contrôle sécurité, implantation CSV", async () => {
    await closeModal();
    await page.click('[data-cmd="demo"]');
    await page.waitForTimeout(200);
    await shot("demo");
    await page.click('[data-cmd="report"]');
    await page.waitForSelector(".chk-row");
    await shot("report");
    const res = await ev(() => FP.report.checks());
    assert.ok(res.length > 3, "pas de contrôles");
    const errs = res.filter(r => r.lvl === "err").map(r => r.title);
    assert.deepStrictEqual(errs, [], "l'exemple devrait être conforme : " + errs.join(" | "));
    const csv = await ev(() => FP.report.csv());
    assert.ok(csv.split("\n").length > 50 && csv.includes("SC-01"), "CSV implantation");
    await page.click("[data-close]");
  });

  await test("capacité max. selon les sorties par pays (onglet Projet) + sanitaires", async () => {
    await page.click('[data-tab="doc"]');
    await page.waitForSelector('[data-r="country"]');
    const capBE = await ev(() => FP.report.totals().exitCap);
    assert.strictEqual(capBE, 1900, "Belgique : 19 m de sorties -> 1900 pers.");
    await page.selectOption('[data-r="country"]', "DE");
    assert.strictEqual(await ev(() => FP.store.doc.rules.country), "DE");
    const capDE = await ev(() => FP.report.totals().exitCap);
    assert.ok(capDE > 0 && capDE !== capBE, "règle allemande appliquée " + capDE);
    await page.selectOption('[data-r="outdoor"]', "0");
    assert.ok(await ev(() => FP.report.totals().exitCap) < capDE, "en salle, capacité plus faible");
    // sanitaires : retirer les WC fait apparaître l'avertissement
    await ev(() => { FP.store.doc.items = FP.store.doc.items.filter(i => i.type !== "wc"); FP.store.commit(); });
    assert.ok(await ev(() => FP.report.checks().some(c => c.lvl === "warn" && /Sanitaires/.test(c.title))));
    await ev(() => FP.app.cmd("demo"));
    assert.strictEqual(await ev(() => FP.rules.opts(FP.store.doc).country), "BE", "nouveau plan : règle belge par défaut");
    await page.click('[data-tab="props"]');
  });

  await test("le contrôle détecte une sortie bloquée et une voie pompiers obstruée", async () => {
    const r = await ev(() => {
      const S = FP.store;
      const ex = S.doc.items.find(i => i.type === "issue");
      // barrière posée EN TRAVERS de la sortie (une barrière dans son axe serait une ouverture)
      const r = ((ex.rot || 0) + 90) * Math.PI / 180;
      S.addPath("heras", [[ex.x - 5 * Math.cos(r), ex.y - 5 * Math.sin(r)], [ex.x + 5 * Math.cos(r), ex.y + 5 * Math.sin(r)]]);
      const vp = S.doc.items.find(i => i.type === "voiePompiers");
      S.add("container", vp.pts[0][0], vp.pts[0][1] - 20);
      return FP.report.checks().filter(c => c.lvl === "err").map(c => c.title).join(" | ");
    });
    await closeModal();
    await page.click('[data-cmd="demo"]');
    assert.ok(/bloquée/.test(r) && /obstruée/.test(r), r);
  });

  await test("feuille PDF : échelle normalisée, cartouche, légende", async () => {
    await closeModal();
    await page.click('[data-cmd="print"]');
    await page.selectOption("#pr-fmt", "A3");
    await page.click("#pr-go");
    await page.waitForSelector(".sheet-page > svg", { timeout: 15000 });
    const txt = await page.locator(".sheet-page > svg").innerHTML();
    assert.ok(/ÉCHELLE 1:(200|250|500)/.test(txt), "échelle absente");
    assert.ok(txt.includes("LÉGENDE") && txt.includes("VISA SERVICE PRÉVENTION"), "cartouche incomplet");
    await shot("sheet");
    await page.click("#sh-close");
    await page.waitForTimeout(100);
  });

  await test("export PNG", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-cmd="png"]')]);
    assert.ok(/\.png$/.test(dl.suggestedFilename()));
  });

  await test("enregistrer puis rouvrir le projet", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-cmd="save"]')]);
    const p = await dl.path();
    const n = await ev(() => FP.store.doc.items.length);
    await ev(() => FP.store.reset());
    await page.setInputFiles("#file-open", p);
    await page.waitForTimeout(300);
    assert.strictEqual(await ev(() => FP.store.doc.items.length), n);
  });

  await test("sauvegarde automatique restaurée au rechargement", async () => {
    const n = await ev(() => FP.store.doc.items.length);
    await page.reload();
    await page.waitForTimeout(300);
    assert.strictEqual(await ev(() => FP.store.doc.items.length), n);
    await openAll();
  });

  await test("import d'une image de fond + calibrage 2 points", async () => {
    const os = require("node:os");
    const f = path.join(os.tmpdir(), "fond-test.png");
    await page.screenshot({ path: f, clip: { x: 0, y: 0, width: 400, height: 200 } });
    await ev(() => FP.store.reset());
    await page.setInputFiles("#file-bg", f);
    await page.waitForFunction(() => FP.store.doc.backgrounds.length === 1);
    await page.waitForTimeout(200);
    const bg = await ev(() => FP.store.doc.backgrounds[0]);
    assert.strictEqual(Math.round(bg.w), 100);
    // le dialogue « calibrer maintenant » a été accepté : 2 clics à 50 m l'un de l'autre, distance réelle 50 -> inchangé ; on teste 25 m
    await ev(() => { FP.tools.startCalib(FP.store.doc.backgrounds[0].id); FP.view.s = 5; FP.view.x = 400; FP.view.y = 300; FP.view.draw(); });
    page.removeAllListeners("dialog");
    page.on("dialog", d => d.accept("25"));
    const [ax, ay] = await toScreen(bg.x - 25, bg.y); const [bx, by] = await toScreen(bg.x + 25, bg.y);
    await page.mouse.click(ax, ay); await page.mouse.click(bx, by);
    const bg2 = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(Math.abs(bg2.w - 50) < 0.01, "largeur après calibrage " + bg2.w);
  });

  await test("fond importé : déplacer, redimensionner (coin), tourner à la souris + barre", async () => {
    await ev(() => { FP.tools.setTool("select"); const b = FP.store.doc.backgrounds[0]; Object.assign(b, { x: 0, y: 0, w: 40, h: 20, rot: 0 }); FP.view.s = 8; FP.view.x = 600; FP.view.y = 400; FP.tools.startBgEdit(b.id); });
    assert.ok(await page.isVisible("#bgbar"), "barre d'édition visible");
    // déplacer : glisser l'intérieur de 10 m vers la droite
    let [sx, sy] = await toScreen(5, 5);
    await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + 40, sy, { steps: 4 }); await page.mouse.move(sx + 80, sy, { steps: 4 }); await page.mouse.up();
    let b = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(Math.abs(b.x - 10) < 0.01 && Math.abs(b.y) < 0.01, "déplacé " + b.x + "," + b.y);
    // redimensionner : coin bas-droit (30,10) tiré à (70,30) -> ×2 autour du coin haut-gauche (-10,-10)
    [sx, sy] = await toScreen(30, 10); const [tx, ty] = await toScreen(70, 30);
    await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(tx, ty, { steps: 6 }); await page.mouse.up();
    b = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(Math.abs(b.w - 80) < 0.2 && Math.abs(b.h - 40) < 0.1, "taille " + b.w + "×" + b.h);
    assert.ok(Math.abs(b.x - 30) < 0.2 && Math.abs(b.y - 10) < 0.2, "coin opposé fixe " + b.x + "," + b.y);
    // tourner : poignée ronde au-dessus du bord haut, Maj = pas de 15°
    await page.waitForTimeout(100);
    const hp = await page.evaluate(() => { const r = document.querySelector('#g-ui [data-h="bgrot"]').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    const [cx, cy] = await toScreen(b.x, b.y);
    await page.mouse.move(hp.x + hp.width / 2, hp.y + hp.height / 2); await page.mouse.down();
    await page.keyboard.down("Shift");
    await page.mouse.move(cx + 300, cy - 300, { steps: 6 }); await page.mouse.up();
    await page.keyboard.up("Shift");
    b = await ev(() => FP.store.doc.backgrounds[0]);
    assert.strictEqual(Math.round(b.rot), 45);
    // valeurs exactes dans la barre
    await page.fill('#bgbar [data-a="w"]', "120");
    b = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(Math.abs(b.w - 120) < 0.01 && Math.abs(b.h - 60) < 0.01, "barre largeur " + b.w);
    await page.click('#bgbar [data-a="done"]');
    assert.ok(!(await page.isVisible("#bgbar")));
    await ev(() => FP.store.undo());
    b = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(Math.abs(b.w - 80) < 0.2, "annuler la saisie " + b.w);
  });

  await test("plan intérieur : une porte posée près d'un mur s'aligne dessus et s'ouvre vers l'intérieur", async () => {
    const r = await ev(() => {
      const S = FP.store; S.reset();
      S.add("mur", 0, 0, { pts: [[0, 0], [20, 0], [20, 10], [0, 10]], closed: true });
      const p = S.add("porte", 7, 0.4); FP.tools.wallSnap(p);
      return { x: p.x, y: p.y, rot: p.rot };
    });
    assert.ok(Math.abs(r.y) < 0.01 && Math.abs(r.x - 7) < 0.01, "sur le mur " + JSON.stringify(r));
    // le +y local de la porte pointe vers l'intérieur (y > 0)
    assert.ok(Math.abs(Math.cos(r.rot * Math.PI / 180) - 1) < 1e-6 || Math.abs(r.rot) < 1e-6, "rotation " + r.rot);
  });

  await test("chaises : modifier le nombre de places dans les propriétés recalcule le bloc", async () => {
    await ev(() => { const S = FP.store; S.reset(); S.add("chairBlock", 10, 10, { props: { places: 10, rangs: 3, alleeC: 0 } }); FP.ui.tab("props"); });
    const w0 = await ev(() => FP.store.doc.items[0].w);
    await page.fill('#tab-props [data-p="places"]', "20"); await page.press('#tab-props [data-p="places"]', "Enter");
    await page.waitForTimeout(100);
    const it = await ev(() => FP.store.doc.items[0]);
    assert.strictEqual(+it.props.places, 20);
    assert.ok(it.w > w0 * 1.8, "largeur " + w0 + " -> " + it.w);
    assert.ok(await ev(() => document.querySelectorAll("#g-items .it").length) === 1);
  });

  await test("onglet Objets : recherche, sélection, masquer, grouper", async () => {
    await ev(() => { const S = FP.store; S.reset(); S.add("bar", 0, 0); S.add("bar", 6, 0); S.add("wc", 20, 0); FP.ui.tab("objects"); });
    assert.strictEqual(await page.locator("#tab-objects .obj").count(), 3);
    await page.fill("#obj-q", "wc");
    assert.strictEqual(await page.locator("#tab-objects .obj").count(), 1);
    await page.fill("#obj-q", "");
    await page.locator("#tab-objects .obj").first().click();
    assert.strictEqual(await ev(() => FP.store.sel.length), 1);
    await page.locator('#tab-objects .obj [data-oa="hide"]').first().click();
    assert.strictEqual(await ev(() => FP.store.doc.items.filter(i => i.hidden).length), 1);
    await ev(() => { FP.store.doc.items.forEach(i => { i.hidden = false; }); FP.store.select(FP.store.doc.items.filter(i => i.type === "bar").map(i => i.id)); });
    await page.locator("#svg").focus(); await page.keyboard.press("Control+g");
    await ev(() => FP.ui.tab("objects"));
    assert.strictEqual(await page.locator("#tab-objects .objgrp").count(), 1);
  });

  await test("Mes éléments : créer un objet personnalisé et le poser", async () => {
    await ev(() => FP.store.reset());
    await page.click("#my-new");
    await page.fill("#my-name", "Food-truck test"); await page.fill("#my-w", "6"); await page.fill("#my-h", "2.5");
    await page.click("#my-save"); await closeModal();
    const item = page.locator('.lib-item[title^="Food-truck test"]');
    assert.strictEqual(await item.count(), 1);
    await item.click();
    const it = await ev(() => FP.store.doc.items.find(i => /^my_/.test(i.type)));
    assert.ok(it && it.w === 6 && it.h === 2.5, JSON.stringify(it));
    assert.strictEqual(await ev(() => FP.store.doc.customDefs.length), 1);
    assert.strictEqual(await ev(() => JSON.parse(localStorage.getItem("fabplan.mylib")).length), 1);
  });

  await test("lien de partage : lecture seule, rien n'est modifiable, « modifier une copie »", async () => {
    await ev(() => { FP.store.reset(); FP.store.add("bar", 3, 3); FP.store.add("wc", 9, 3); });
    const r = await ev(() => FP.app.shareLink());
    assert.ok(/#v=[\w-]+$/.test(r.url));
    const p2 = await browser.newPage({ viewport: { width: 1300, height: 800 } });
    const err2 = []; p2.on("pageerror", e => err2.push(e.message));
    p2.on("dialog", d => d.accept());
    await p2.goto(r.url); await p2.waitForTimeout(400);
    assert.strictEqual(await p2.evaluate(() => FP.store.doc.items.length), 2);
    assert.ok(await p2.evaluate(() => FP.store.readonly && document.body.classList.contains("ro")));
    assert.ok(!(await p2.isVisible("#left")));
    await p2.evaluate(() => FP.store.select([FP.store.doc.items[0].id]));
    await p2.locator("#svg").focus(); await p2.keyboard.press("Delete");
    assert.strictEqual(await p2.evaluate(() => FP.store.doc.items.length), 2, "suppression bloquée");
    assert.strictEqual(await p2.evaluate(() => localStorage.getItem("fabplan.autosave") === null || !JSON.parse(localStorage.getItem("fabplan.autosave")).items.some(i => i.type === "wc" && i.x === 9)), true, "le plan local n'est pas écrasé");
    await p2.click("#ro-copy"); await p2.waitForTimeout(100);
    assert.ok(await p2.evaluate(() => !FP.store.readonly && !location.hash));
    assert.deepStrictEqual(err2, []);
    await p2.close();
  });

  await test("tactile : pincer à deux doigts zoome", async () => {
    const s0 = await ev(() => FP.view.s);
    await ev(() => {
      const svg = document.getElementById("svg"), r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const P = (type, id, x) => svg.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: cy, bubbles: true, isPrimary: id === 1, button: 0 }));
      P("pointerdown", 1, cx - 50); P("pointerdown", 2, cx + 50);
      P("pointermove", 1, cx - 100); P("pointermove", 2, cx + 100);
      P("pointerup", 1, cx - 100); P("pointerup", 2, cx + 100);
    });
    const s1 = await ev(() => FP.view.s);
    assert.ok(s1 / s0 > 1.8 && s1 / s0 < 2.2, "zoom ×" + (s1 / s0));
  });

  await test("orienter la carte : rotation de tous les fonds, objets qui suivent, GPS inchangé, alignement sur 2 points", async () => {
    await ev(() => {
      const S = FP.store; S.reset();
      S.doc.geo = { lat: 50.85, lon: 4.35 };
      S.doc.backgrounds = [{ id: "t1", kind: "tiles", provider: "osm", opacity: 0.8, ox: 0, oy: 0, name: "osm" }, { id: "s1", kind: "svg", markup: '<path d="M0 0H10"/>', geom: [{ pts: [[20, 0], [40, 0]], closed: false }], opacity: 1, ox: 0, oy: 0 }];
      S.add("bar", 30, 10); S.commit(); FP.view.fit({ x0: -50, y0: -50, x1: 50, y1: 50 });
    });
    const ll0 = await ev(() => { const it = FP.store.doc.items[0]; return FP.bg.toLatLon(it.x, it.y); });
    await page.click('[data-cmd="maprot"]');
    assert.ok(await page.isVisible("#rotbar"));
    await page.fill("#rot-val", "30"); await page.press("#rot-val", "Enter"); await page.press("#rot-val", "Tab");
    await page.waitForTimeout(150);
    const st = await ev(() => ({ r: FP.store.doc.mapRot, north: FP.store.doc.north, it: FP.store.doc.items[0], tr: document.querySelector("#g-bg image") && document.querySelector("#g-bg image").getAttribute("transform") }));
    assert.strictEqual(st.r, 30); assert.strictEqual(st.north, 30);
    assert.ok(/rotate\(30\)/.test(st.tr || ""), "tuiles tournées " + st.tr);
    assert.strictEqual(Math.round(st.it.rot), 30);
    const ll1 = await ev(() => { const it = FP.store.doc.items[0]; return FP.bg.toLatLon(it.x, it.y); });
    assert.ok(Math.abs(ll0[0] - ll1[0]) < 1e-9 && Math.abs(ll0[1] - ll1[1]) < 1e-9, "l'objet reste au même endroit sur le terrain");
    // l'accroche suit le tracé OSM figé tourné
    const sp = await ev(() => FP.tools.snapPoint(FP.bg.rot([40, 0.3], 30)).p);
    const want = await ev(() => FP.bg.rot([40, 0], 30));
    assert.ok(Math.abs(sp[0] - want[0]) < 1e-6 && Math.abs(sp[1] - want[1]) < 1e-6, "accroche " + sp);
    // aligner : un trait à 30° du plan devient horizontal
    await page.click("#rot-align");
    await ev(() => FP.view.opts.snap = false);
    const a = await toScreen(0, 0), b = await ev(() => FP.bg.rot([20, 0], 30)), bs = await toScreen(b[0], b[1]);
    await page.mouse.click(a[0], a[1]); await page.mouse.click(bs[0], bs[1]);
    await ev(() => FP.view.opts.snap = true);
    assert.ok(Math.abs(await ev(() => FP.store.doc.mapRot)) < 0.5, "après alignement " + await ev(() => FP.store.doc.mapRot));
    await ev(() => FP.store.undo());
    assert.strictEqual(await ev(() => FP.store.doc.mapRot), 30, "annuler");
    await page.click("#rot-done");
    assert.ok(!(await page.isVisible("#rotbar")));
  });

  await test("fonds de carte : surcouche, clés API gardées dans le navigateur (jamais dans le projet ni le lien)", async () => {
    const r = await ev(async () => {
      const S = FP.store, B = FP.bg; S.reset(); localStorage.removeItem("fabplan.keys");
      B.addMap("esri", 50.85, 4.35);
      const on = B.toggleOverlay("ovroads");
      const order = S.doc.backgrounds.map(b => b.provider);
      const need = B.needsKey("mbsat");
      const before = B.tiles(S.doc.backgrounds[0], { x0: -50, y0: -50, x1: 50, y1: 50 }, 2).length;
      B.setKey("mapbox", "pk.TESTKEY");
      S.doc.backgrounds[0] = Object.assign({}, S.doc.backgrounds[0], { provider: "mbsat" });
      const t = B.tiles(S.doc.backgrounds[0], { x0: -50, y0: -50, x1: 50, y1: 50 }, 2);
      const link = await FP.app.shareLink();
      return { on, order, need, before, url: t[0] && t[0].url, inDoc: S.serialize().includes("TESTKEY"), inLink: (await FP.app.unpackDoc(link.url.split("#v=")[1])).toString().includes("TESTKEY") || JSON.stringify(await FP.app.unpackDoc(link.url.split("#v=")[1])).includes("TESTKEY"), off: B.toggleOverlay("ovroads"), n: S.doc.backgrounds.length };
    });
    assert.ok(r.on && r.order[0] === "esri" && r.order[1] === "ovroads", JSON.stringify(r.order));
    assert.strictEqual(r.need, "mapbox");
    assert.ok(r.before > 0);
    assert.ok(/api\.mapbox\.com.*access_token=pk\.TESTKEY/.test(r.url), r.url);
    assert.ok(!r.inDoc && !r.inLink, "la clé ne doit pas sortir du navigateur");
    assert.ok(r.off === false && r.n === 1);
    await ev(() => localStorage.removeItem("fabplan.keys"));
    // la boîte de dialogue liste les groupes de pays, les surcouches et les clés
    await ev(() => FP.bg.openDialog());
    assert.ok(await page.locator('#bg-prov optgroup[label="🇨🇭 Suisse"]').count() === 1);
    assert.ok(await page.locator("[data-ov]").count() >= 4);
    assert.ok(await page.locator('[data-key="google"]').count() === 1);
    await page.selectOption("#bg-prov", "gsat");
    assert.ok(await page.evaluate(() => document.activeElement && document.activeElement.dataset.key === "google"), "clé demandée");
    await closeModal();
  });

  await test("plan DAO (DXF Lambert 72) : posé exactement sur la carte, calques au choix, accroche aux traits", async () => {
    await ev(() => { const S = FP.store; S.reset(); S.doc.geo = { lat: 50.8460, lon: 4.3510 }; S.commit(); });
    await page.setInputFiles("#file-bg", path.join(__dirname, "fixtures", "leve_lambert72.dxf"));
    await page.waitForSelector("#dx-go");
    assert.strictEqual(await page.inputValue("#dx-crs"), "BL72", "Lambert 72 détecté");
    assert.strictEqual(await page.inputValue("#dx-unit"), "6");
    await page.uncheck('[data-dl="COTATIONS"]');
    await page.click("#dx-go");
    const r = await ev(() => {
      const bg = FP.store.doc.backgrounds[0], corner = FP.bg.toPlan(50.84687988578498, 4.352925880341336);
      FP.view.opts.snap = true;
      const sp = FP.tools.snapPoint([corner[0] + 0.2, corner[1] - 0.15]).p;
      return { kind: bg.kind, crs: bg.cad.crs, corner, sp, svg: atob(bg.src.split(",")[1]) };
    });
    assert.strictEqual(r.kind, "image"); assert.strictEqual(r.crs, "BL72");
    assert.ok(Math.hypot(r.sp[0] - r.corner[0], r.sp[1] - r.corner[1]) < 0.05, "coin du bâtiment à " + Math.hypot(r.sp[0] - r.corner[0], r.sp[1] - r.corner[1]) + " m");
    assert.ok(r.svg.includes("GRAND-PLACE") && !/stroke="#0891b2"/.test(r.svg));
    // la carte tourne : le plan DAO suit et reste juste
    const r2 = await ev(() => { FP.bg.rotateMap(25, true); const c = FP.bg.toPlan(50.84687988578498, 4.352925880341336); return { c, sp: FP.tools.snapPoint([c[0] + 0.1, c[1] + 0.1]).p }; });
    assert.ok(Math.hypot(r2.sp[0] - r2.c[0], r2.sp[1] - r2.c[1]) < 0.05, "après rotation de la carte");
  });

  await test("plan DAO local en mm : à l'échelle, posé au centre et ajustable ; DWG = aide à la conversion", async () => {
    await ev(() => FP.store.reset());
    await page.setInputFiles("#file-bg", path.join(__dirname, "fixtures", "plan_salle_mm.dxf"));
    await page.waitForSelector("#dx-go");
    assert.strictEqual(await page.inputValue("#dx-crs"), "");
    assert.strictEqual(await page.inputValue("#dx-unit"), "4");
    await page.click("#dx-go");
    const bg = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(Math.abs(bg.w - 40) < 1e-6 && Math.abs(bg.h - 25) < 1e-6, "taille " + bg.w + " × " + bg.h);
    assert.ok(await page.isVisible("#bgbar"), "barre d'ajustement ouverte");
    await page.keyboard.press("Escape");
    // DWG : lecteur indisponible (hors ligne) → aide à la conversion avec la raison
    await ev(() => { FP.dwg.load = async () => { throw new Error("lecteur DWG indisponible (hors ligne)"); }; });
    await page.setInputFiles("#file-bg", { name: "plan.dwg", mimeType: "application/octet-stream", buffer: Buffer.from("AC1032\0\0\0\0") });
    await page.waitForSelector("#modal-body h2");
    assert.ok(/DWG/.test(await page.textContent("#modal-body h2")));
    assert.ok(/Lecture directe impossible : lecteur DWG indisponible/.test(await page.textContent("#modal-body")));
    await closeModal();
  });

  await test("DWG lu directement (module LibreDWG simulé) : fond de plan, ou modèle Capture → ★ Mes éléments", async () => {
    const dxf = require("node:fs").readFileSync(path.join(__dirname, "fixtures", "plan_salle_mm.dxf"), "latin1");
    await page.evaluate(txt => {
      const files = {};
      const m = { FS: { writeFile: (f, d) => { files[f] = d; }, readFile: f => files[f], unlink: f => { delete files[f]; }, analyzePath: f => ({ exists: f in files }) },
        dwg_write_dxf: (i, o) => { files[o] = Uint8Array.from(txt, c => c.charCodeAt(0)); return 0; } };
      FP.dwg.load = async () => m;
    }, dxf);
    await ev(() => FP.store.reset());
    await page.setInputFiles("#file-bg", { name: "salle.dwg", mimeType: "application/octet-stream", buffer: Buffer.from("AC1027\0\0\0\0") });
    await page.waitForSelector("#dx-go");
    assert.strictEqual(await page.inputValue("#dx-unit"), "4", "unités du DWG");
    await page.click("#dx-go");
    const bg = await ev(() => FP.store.doc.backgrounds[0]);
    assert.ok(bg && Math.abs(bg.w - 40) < 1e-6, "fond de plan DWG " + (bg && bg.w));
    await page.keyboard.press("Escape");
    // modèle (ex. export Capture) → élément réutilisable, posé sur le plan
    await page.setInputFiles("#file-bg", { name: "Scene Capture.dwg", mimeType: "application/octet-stream", buffer: Buffer.from("AC1032\0\0\0\0") });
    await page.waitForSelector("#dx-as");
    await page.selectOption("#dx-as", "lib");
    await page.click("#dx-go");
    const it = await ev(() => { const i = FP.store.doc.items[FP.store.doc.items.length - 1]; return i && { type: i.type, w: i.w, h: i.h, name: FP.catalog.get(i.type).name }; });
    assert.ok(it && /^my_/.test(it.type) && it.name === "Scene Capture" && Math.abs(it.w - 40) < 1e-6 && Math.abs(it.h - 25) < 1e-6, JSON.stringify(it));
    assert.ok(await page.locator(`.lib-item[data-type="${it.type}"]`).count() === 1, "dans ★ Mes éléments");
    assert.ok(await ev(() => JSON.parse(localStorage.getItem("fabplan.mylib")).some(o => o.name === "Scene Capture")), "gardé dans la bibliothèque du navigateur");
    await shot("dwg_element");
    await ev(() => { localStorage.setItem("fabplan.mylib", JSON.stringify(JSON.parse(localStorage.getItem("fabplan.mylib")).filter(o => o.name !== "Scene Capture"))); });
  });

  await test("truss : tracé d'une ligne accrochée (éléments entiers, extrémités libres sans cube), vue 3D, déplacement en hauteur en vue de face", async () => {
    await closeModal();
    await ev(() => { FP.view.fit({ x0: 90, y0: -10, x1: 130, y1: 20 }); FP.tools.setTool("select"); FP.view.opts.snap = false; });
    await page.click('.lib-item[data-type="trussLine"]');
    for (const [x, y] of [[100, 0], [109.1, 0]]) { const [sx, sy] = await toScreen(x, y); await page.mouse.click(sx, sy); }
    { const [sx, sy] = await toScreen(109.1, 0); await page.mouse.dblclick(sx, sy); }
    const l = await ev(() => FP.store.doc.items.filter(i => i.type === "trussLine").pop());
    assert.ok(l && Math.abs(l.pts[1][0] - 109) < 0.02, "recalé sur 9 m d'éléments : " + JSON.stringify(l && l.pts));
    const q = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)), l.id);
    assert.strictEqual(q.short, 0); assert.strictEqual(q.cubes, 0); assert.strictEqual(q.length, 9);
    // une tour posée depuis la bibliothèque
    await ev(() => { const t = FP.store.add("trussTower", 120, 5); t.props.hauteur = 3; FP.catalog.autoSize(t); FP.store.commit(); });
    await page.click('[data-cmd="v3d"]');
    assert.ok(await page.isVisible("#v3d canvas"));
    for (const m of ["iso", "top", "side", "face"]) { await page.click(`#v3d [data-m="${m}"]`); assert.ok(await page.locator(`#v3d [data-m="${m}"].on`).count()); }
    await page.evaluate(id => { FP.store.select([id]); FP.view3d.fit(); FP.view3d.draw(); }, l.id);
    assert.ok(/Bas du truss/.test(await page.textContent("#v3d .v3-sel")));
    const z0 = await page.evaluate(id => +FP.store.item(id).props.z, l.id);
    const hit = await page.evaluate(id => { const h = FP.view3d.hits.filter(x => x[2] === id).sort((a, b) => Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) - Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]))[0]; return [(h[0][0] + h[1][0]) / 2, (h[0][1] + h[1][1]) / 2]; }, l.id);
    const cb = await page.locator("#v3d canvas").boundingBox(), zoom = await ev(() => FP.view3d.zoom);
    await page.mouse.move(cb.x + hit[0], cb.y + hit[1]); await page.mouse.down();
    await page.mouse.move(cb.x + hit[0], cb.y + hit[1] - zoom * 1.5, { steps: 6 }); await page.mouse.up();
    const it = await page.evaluate(id => FP.store.item(id), l.id);
    assert.ok(Math.abs(+it.props.z - (z0 + 1.5)) < 0.06, "z " + z0 + " -> " + it.props.z);
    assert.ok(Math.abs(it.pts[0][0] - 100) < 1e-6, "pas de déplacement horizontal");
    await shot("truss_face");
    await page.keyboard.press("PageDown");
    assert.ok(Math.abs(await page.evaluate(id => +FP.store.item(id).props.z, l.id) - (+it.props.z - 0.25)) < 1e-6, "PgDn = −25 cm");
    await page.keyboard.press("Escape");
    assert.ok(!(await page.isVisible("#v3d")));
  });

  await test("export structure : vues colorées par longueur, nomenclature, CSV", async () => {
    await page.click('[data-cmd="structure"]');
    await page.waitForSelector("#modal-body .st-sheet");
    assert.strictEqual(await page.locator("#modal-body .st-views svg").count(), 4);
    const html = await page.innerHTML("#modal-body .st-views");
    assert.ok(html.includes("#eab308") && html.includes("#22c55e"), "couleurs 4 m et 3 m (ligne 4+4+1 → 1 m rouge aussi)");
    assert.ok(html.includes("#ef4444"));
    assert.ok(/Nomenclature/.test(await page.textContent("#modal-body")));
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#st-csv")]);
    const csv = require("node:fs").readFileSync(await dl.path(), "utf8");
    assert.ok(/Élément droit";"Carré";"29";"4"/.test(csv) && /Cube/.test(csv) && /Embase/.test(csv), csv.slice(0, 300));
    assert.ok(/"F34400";"F34";"Élément droit"/.test(csv), "référence Global Truss dans le CSV");
    assert.ok(/"F34 Cube d'extrémité";"F34";"Cube d'extrémité"/.test(csv), "coins nommés selon les directions");
    await shot("structure");
    await closeModal();
  });

  await test("sortie de secours glissée sur une Heras : accrochée, calée sur un panneau, ouverture dans la clôture", async () => {
    await closeModal();
    const hid = await ev(() => { FP.tools.setTool("select"); const h = FP.store.addPath("heras", [[400, 0], [435, 0]]); FP.view.fit({ x0: 395, y0: -10, x1: 440, y1: 10 }); FP.store.select([]); return h.id; });
    const [tx, ty] = await toScreen(416.3, 0.4);
    const b = await svgBox();
    await page.dragAndDrop('.lib-item[data-type="issue"]', "#svg", { targetPosition: { x: tx - b.x, y: ty - b.y } });
    const e = await ev(() => FP.store.doc.items.filter(i => i.type === "issue").pop());
    assert.ok(Math.abs(e.y) < 1e-6 && Math.abs(e.x - 415.75) < 1e-6, "calée au centre du 5e panneau : " + e.x + "," + e.y);
    const q = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)), hid);
    assert.strictEqual(q.units, 9); assert.strictEqual(q.removed, 1); assert.strictEqual(q.feet, 11);
    assert.ok(/ouverture dans/.test(await page.textContent("#tab-props")));
    await shot("sortie_heras");
  });

  await test("évacuation : dancefloor au centre d'une zone public, passages affichés en vert", async () => {
    await closeModal();
    const id = await ev(() => { const S = FP.store; const z = S.addPath("zonePublic", [[300, 0], [340, 0], [340, 30], [300, 30]]); z.props.nom = "PLAINE";
      const d = S.addPath("zonePublic", [[312, 8], [328, 8], [328, 22], [312, 22]]); d.props.nom = "DANCEFLOOR"; d.props.densite = 3;
      S.select([d.id]); FP.view.fit({ x0: 295, y0: -5, x1: 345, y1: 35 }); return d.id; });
    const txt = await page.textContent("#tab-props");
    assert.ok(/4 passage\(s\) libre\(s\), 60 m vers « PLAINE »/.test(txt), txt.slice(0, 400));
    assert.ok(await page.locator('#g-ui path[stroke="#16a34a"]').count() === 4, "passages en vert");
    const c = await page.evaluate(id => FP.report.checks().find(k => k.ids[0] === id), id);
    assert.ok(/via « PLAINE »/.test(c.detail), c.title + " " + c.detail);
    await shot("evac");
  });

  await test("passages de câble : tracé au clic comme une barrière, croisement détecté, pose auto", async () => {
    await closeModal();
    await ev(() => { FP.tools.setTool("select"); FP.view.fit({ x0: 195, y0: -15, x1: 245, y1: 15 }); });
    // tracé à la main : clic, clic à 4,1 m -> recalé sur 5 modules de 0,9 m (4,5 m)
    await page.click('.lib-item[data-type="pcLourd"]');
    for (const [x, y] of [[200, 10], [204.1, 10]]) { const [sx, sy] = await toScreen(x, y); await page.mouse.click(sx, sy); }
    { const [sx, sy] = await toScreen(204.1, 10); await page.mouse.dblclick(sx, sy); }
    const t = await ev(() => FP.store.doc.items.filter(i => i.type === "pcLourd").pop());
    assert.ok(t && Math.abs(t.pts[1][0] - 204.5) < 0.02, JSON.stringify(t && t.pts));
    assert.strictEqual(await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).units, t.id), 5);
    // pose auto sur un croisement câble × circulation véhicules
    const cid = await ev(() => { const S = FP.store; S.addPath("routeVehicules", [[200, 0], [240, 0]]); const c = S.addPath("cable", [[220, -8], [221, 8]]); S.select([c.id]); return c.id; });
    await page.waitForSelector('#tab-props [data-act="ramps"]');
    await page.click('#tab-props [data-act="ramps"]');
    const r = await ev(() => FP.store.doc.items.filter(i => i.type === "pcLourd").pop());
    assert.ok(r && r.id !== t.id && r.pts.length === 2, JSON.stringify(r));
    const mid = [(r.pts[0][0] + r.pts[1][0]) / 2, (r.pts[0][1] + r.pts[1][1]) / 2];
    assert.ok(Math.abs(mid[0] - 220.5) < 0.01 && Math.abs(mid[1]) < 0.01, JSON.stringify(mid));
    await page.evaluate(id => FP.store.select([id]), cid);
    assert.ok(/tous protégés/.test(await page.textContent("#tab-props")));
    await shot("passe_cable");
  });

  await test("chaises dans un polygone : tracé au clic, remplissage, rotation (boutons + R), optimisation", async () => {
    await closeModal();
    await ev(() => { FP.tools.setTool("select"); FP.store.select([]); FP.view.opts.snap = false; FP.view.fit({ x0: 495, y0: -5, x1: 530, y1: 20 }); });
    await page.click('.lib-item[data-type="chairFill"]');
    for (const [x, y] of [[500, 0], [525, 0], [525, 15], [510, 15], [500, 8], [500, 0]]) { const [sx, sy] = await toScreen(x, y); await page.mouse.click(sx, sy); }
    await ev(() => { FP.view.opts.snap = true; });
    const it = await ev(() => FP.store.doc.items.filter(i => i.type === "chairFill").pop());
    assert.ok(it && it.closed && it.pts.length === 5, "polygone mal fermé");
    await ev(() => { const i = FP.store.doc.items.filter(i => i.type === "chairFill").pop(); FP.tools.setTool("select"); FP.store.select([i.id]); });
    const n0 = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).seats, it.id);
    assert.ok(n0 > 400, "places " + n0);
    assert.ok(/Remplissage/.test(await page.textContent("#tab-props")));
    await page.click('[data-act="fillrot"][data-d="15"]');
    assert.strictEqual(await page.evaluate(id => FP.store.item(id).props.angle, it.id), 15);
    await page.keyboard.press("r");
    assert.strictEqual(await page.evaluate(id => FP.store.item(id).props.angle, it.id), 30);
    const n30 = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).seats, it.id);
    await page.click('[data-act="fillopt"]');
    const nOpt = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).seats, it.id);
    assert.ok(nOpt >= n30 && nOpt >= n0, `optimisé ${nOpt} (0° : ${n0}, 30° : ${n30})`);
    await page.click('[data-act="fillflip"]');
    assert.strictEqual(await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).seats, it.id), nOpt, "retourner ne change pas le nombre");
    await shot("remplissage_polygone");
  });

  await test("allée tracée à la souris dans une zone de chaises : places retirées", async () => {
    await closeModal();
    const id = await ev(() => { FP.tools.setTool("select"); const z = FP.store.addPath("chairFill", [[560, 0], [580, 0], [580, 10], [560, 10]]); FP.store.select([z.id]); FP.view.fit({ x0: 555, y0: -5, x1: 585, y1: 15 }); return z.id; });
    assert.strictEqual(await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).seats, id), 380);
    await page.click('[data-act="fillaisle"]');
    await ev(() => { FP.view.opts.snap = false; });
    const [ax, ay] = await toScreen(570, -2), [bx, by] = await toScreen(570, 12);
    await page.mouse.click(ax, ay); await page.mouse.dblclick(bx, by);
    await ev(() => { FP.view.opts.snap = true; FP.tools.setTool("select"); });
    const al = await ev(() => FP.store.doc.items.filter(i => i.type === "alleeSieges").pop());
    assert.ok(al && al.pts.length === 2, "allée non tracée");
    assert.strictEqual(await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).seats, id), 340);
    await page.evaluate(id => FP.store.select([id]), id);
    assert.ok(/AS-01/.test(await page.textContent("#tab-props")), "allée listée");
    await shot("allee_chaises");
  });

  await test("zone de tables : changer le type de table et le contenu depuis les propriétés", async () => {
    await closeModal();
    const id = await ev(() => { FP.tools.setTool("select"); const z = FP.store.addPath("tableFill", [[600, 0], [625, 0], [625, 15], [600, 15]]); FP.store.select([z.id]); FP.view.fit({ x0: 595, y0: -5, x1: 630, y1: 20 }); return z.id; });
    const sel = '#tab-props select[data-p="table"]';
    await page.selectOption(sel, "Rectangle 1,8 × 0,75 (6 pl.)");
    let q = await page.evaluate(id => [FP.store.item(id).props.places, FP.catalog.quantities(FP.store.item(id))], id);
    assert.strictEqual(q[0], 6); assert.strictEqual(q[1].seats, q[1].tables * 6);
    assert.strictEqual(await page.locator('#tab-props [data-p="tableL"]').count(), 0, "champs sur mesure cachés");
    await page.selectOption(sel, "Sur mesure");
    assert.strictEqual(await page.locator('#tab-props [data-p="tableL"]').count(), 1, "champs sur mesure affichés");
    await page.fill('#tab-props [data-p="tableL"]', "2.4"); await page.press('#tab-props [data-p="tableL"]', "Enter");
    q = await page.evaluate(id => FP.store.item(id).props, id);
    assert.strictEqual(q.tableL, 2.4); assert.strictEqual(q.places, 8);
    await shot("tables_type");
    await page.selectOption('#tab-props [data-act-sel="fillcontent"]', "chairFill");
    assert.strictEqual(await page.evaluate(id => FP.store.item(id).type, id), "chairFill");
    assert.ok(/places en \d+ rang/.test(await page.textContent("#tab-props")));
  });

  await test("sets brasserie (table + 2 bancs) dans une zone, posés bout à bout", async () => {
    await closeModal();
    await ev(() => { FP.tools.setTool("select"); FP.store.select([]); FP.view.fit({ x0: 645, y0: -3, x1: 672, y1: 16 }); });
    await page.click('.lib-item[data-type="brasserieFill"]');
    await ev(() => { FP.view.opts.snap = false; });
    for (const [x, y] of [[650, 0], [668, 0], [668, 12], [650, 12], [650, 0]]) { const [sx, sy] = await toScreen(x, y); await page.mouse.click(sx, sy); }
    await ev(() => { FP.view.opts.snap = true; FP.tools.setTool("select"); });
    const it = await ev(() => FP.store.doc.items.filter(i => i.type === "brasserieFill").pop());
    assert.ok(it && it.closed, "zone non fermée");
    await page.evaluate(id => FP.store.select([id]), it.id);
    const q = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)), it.id);
    assert.ok(q.tables >= 10 && q.benches === 2 * q.tables && q.seats === 8 * q.tables, JSON.stringify(q));
    assert.ok(/sets brasserie/.test(await page.textContent("#tab-props")));
    await shot("brasserie");
  });

  await test("truss : série du catalogue Global Truss, longueurs cochées, éléments hors catalogue refusés", async () => {
    await closeModal();
    const id = await ev(() => { FP.tools.setTool("select"); const t = FP.store.add("trussTower", 700, 0); FP.catalog.autoSize(t); FP.store.select([t.id]); FP.view.fit({ x0: 695, y0: -5, x1: 705, y1: 5 }); return t.id; });
    await page.selectOption('#tab-props select[data-p="serie"]', { label: "F44P — carré 40 cm" });
    assert.strictEqual(await page.locator("#tab-props [data-lens]").count(), 7, "longueurs F44P");
    assert.ok(/Éléments F44P utilisés/.test(await page.textContent("#tab-props")));
    for (const l of ["0.5", "1", "1.5"]) await page.uncheck(`#tab-props [data-lens="${l}"]`);
    await page.fill('#tab-props [data-p="hauteur"]', "3.3"); await page.press('#tab-props [data-p="hauteur"]', "Enter");
    const it = await page.evaluate(id => FP.store.item(id), id);
    assert.strictEqual(it.props.hauteur, 3, "3,3 m → 3 m : 3,5 m impossible sans 0,5 / 1 / 1,5 m");
    const q = await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)), id);
    assert.ok(Object.values(q.bom).filter(r => r.k === "piece").every(r => /^F44\d{3}P$/.test(r.ref)), JSON.stringify(q.bom));
    // élément droit : la liste ne propose que les longueurs de la série
    await ev(() => { const e = FP.store.add("truss", 700, 3); FP.catalog.autoSize(e); FP.store.select([e.id]); });
    await page.selectOption('#tab-props select[data-p="serie"]', { label: "F33 — triangle 29 cm" });
    const opts = await page.$$eval('#tab-props select[data-p="longueur"] option', o => o.map(x => x.textContent));
    assert.deepStrictEqual(opts, ["0.22 m", "0.25 m", "0.5 m", "0.75 m", "1 m", "1.5 m", "2 m", "2.5 m", "3 m", "3.5 m", "4 m"]);
    await shot("truss_catalogue");
  });

  await test("alignements 0/90/180/270° prioritaires (tracé, sommet, rotation), Alt = libre", async () => {
    await closeModal();
    const r = await ev(() => {
      const T = FP.tools; FP.view.opts.snap = true; FP.store.select([]);
      FP.view.fit({ x0: 795, y0: -10, x1: 830, y1: 15 });
      T.setTool("draw", "zonePublic"); T.pts = [[800.3, 0.2]];
      const h = T.nextPoint([812.37, 0.9]);        // ≈ 3° : horizontale
      const v = T.nextPoint([800.9, 9.6]);         // ≈ 86° : verticale
      const free = T.nextPoint([812.37, 0.9], { altKey: true });
      const diag = T.nextPoint([810, 7]);          // 35° : pas d'alignement
      FP.view.opts.snap = false; const off = T.nextPoint([800.9, 9.6]); FP.view.opts.snap = true; // sans aimantation aussi
      T.cancelDraw(); T.setTool("select");
      // sommet entre deux voisins : X de l'un, Y de l'autre (angle droit)
      const z = FP.store.addPath("zonePublic", [[800, 0], [820, 0], [820, 10]]);
      const rot = [T.snapRot(93.5), T.snapRot(176), T.snapRot(272), T.snapRot(41), T.snapRot(41, true), T.snapRot(-3)];
      return { h, v, free, diag, off, o: T.ortho([z.pts[0], z.pts[2]], [819.6, 0.4], [819.6, 0.4]), rot };
    });
    assert.strictEqual(r.h.how, "ortho"); assert.ok(Math.abs(r.h.p[1] - 0.2) < 1e-9, "Y aligné " + r.h.p);
    assert.strictEqual(r.v.how, "ortho"); assert.ok(Math.abs(r.v.p[0] - 800.3) < 1e-9, "X aligné " + r.v.p);
    assert.notStrictEqual(r.free.how, "ortho"); assert.notStrictEqual(r.diag.how, "ortho");
    assert.deepStrictEqual(r.o.p, [820, 0]);
    assert.strictEqual(r.off.how, "ortho", "angle droit prioritaire même avec Aimanter décoché"); assert.ok(Math.abs(r.off.p[0] - 800.3) < 1e-9);
    assert.deepStrictEqual(r.rot, [90, 180, 270, 41, 45, 0]);
    // rotation à la souris : la poignée se cale sur 90° sans Maj
    const id = await ev(() => { const s = FP.store.add("container", 840, 0); FP.store.select([s.id]); FP.view.fit({ x0: 830, y0: -10, x1: 850, y1: 10 }); return s.id; });
    const h = page.locator('.hdl[data-h="rotate"]'); const b = await h.boundingBox();
    const c = await page.evaluate(id => { const it = FP.store.item(id), r = FP.view.svg.getBoundingClientRect(), p = FP.view.toScreen(it.x, it.y); return [p[0] + r.left, p[1] + r.top]; }, id);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(c[0] + 100, c[1] + 6, { steps: 5 }); await page.mouse.up();
    assert.strictEqual(await page.evaluate(id => FP.store.item(id).rot, id), 90);
  });

  await test("sélection multiple : aligner, répartir (espaces / entraxes), sur une largeur, espacement fixe", async () => {
    await closeModal();
    const ids = await ev(() => { FP.tools.setTool("select"); const S = FP.store; const a = [S.add("container", 900, 0, { w: 2, h: 2 }), S.add("container", 905, 3, { w: 4, h: 2 }), S.add("container", 920, -2, { w: 2, h: 2 })]; S.select(a.map(i => i.id)); FP.view.fit({ x0: 895, y0: -10, x1: 930, y1: 10 }); return a.map(i => i.id); });
    const bb = () => page.evaluate(ids => ids.map(id => { const b = FP.G.itemBBox(FP.store.item(id)); return [b.x0, b.y0, b.x1, b.y1].map(v => Math.round(v * 100) / 100); }), ids);
    await page.click('#tab-props [data-arr="cy"]');
    assert.ok(new Set((await bb()).map(b => b[1] + b[3])).size === 1, "même Y");
    await page.click('#tab-props [data-arr="dx-gaps"]');
    let b = await bb();
    assert.strictEqual(Math.round((b[1][0] - b[0][2]) * 100), Math.round((b[2][0] - b[1][2]) * 100), "espaces égaux " + JSON.stringify(b));
    await page.fill("#tab-props [data-arr-w]", "14"); await page.click('#tab-props [data-arr="wx"]');
    b = await bb(); assert.deepStrictEqual([b[0][0], b[2][2]], [899, 913]);
    await page.fill("#tab-props [data-arr-g]", "1"); await page.click('#tab-props [data-arr="gx"]');
    b = await bb(); assert.deepStrictEqual([b[1][0] - b[0][2], b[2][0] - b[1][2]], [1, 1]);
    await page.fill("#tab-props [data-arr-w]", "3"); await page.click('#tab-props [data-arr="wx"]');
    assert.ok(/ne tiennent pas/.test(await page.textContent("body")), "message largeur trop petite");
    await page.click('#tab-props [data-arr="left"]');
    assert.strictEqual(new Set((await bb()).map(b => b[0])).size, 1, "bords gauches");
    await page.keyboard.press("Control+z");
    assert.notStrictEqual(new Set((await bb()).map(b => b[0])).size, 1, "annulable");
    await shot("aligner_repartir");
  });

  await test("caler un fond sur un autre : 3 points sur l'un puis les 3 mêmes sur l'autre (rotation, échelle, déplacement)", async () => {
    await closeModal();
    const id = await ev(() => {
      const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
      const bg = { id: FP.store.uid(), kind: "image", name: "Plan test", src: png, x: 1500, y: 0, w: 20, h: 10, rot: 0, opacity: 0.9, pxW: 1, pxH: 1 };
      FP.store.doc.backgrounds.push(bg); FP.store.commit(); FP.view.fit({ x0: 1480, y0: -20, x1: 1530, y1: 25 }); FP.view.opts.snap = false; return bg.id;
    });
    // transformation attendue : rotation 10°, échelle 1,5, déplacement (+4, +3) autour du centre du fond
    const T = p => { const a = Math.PI / 18, x = (p[0] - 1500) * 1.5, y = p[1] * 1.5; return [1504 + x * Math.cos(a) - y * Math.sin(a), 3 + x * Math.sin(a) + y * Math.cos(a)]; };
    const src = [[1492, -4], [1508, -4], [1506, 4]], dst = src.map(T);
    await page.evaluate(id => FP.tools.startFit3(id), id);
    assert.ok(/Étape 1\/2/.test(await page.textContent("#hint")));
    for (const p of src) { const [x, y] = await toScreen(...p); await page.mouse.click(x, y); }
    assert.ok(/Étape 2\/2/.test(await page.textContent("#hint")));
    assert.ok(await page.evaluate(id => FP.bg.get(id).opacity <= 0.35, id), "fond à caler estompé à l'étape 2");
    for (const p of dst) { const [x, y] = await toScreen(...p); await page.mouse.click(x, y); }
    const bg = await page.evaluate(id => FP.bg.get(id), id);
    const tol = 0.15;
    assert.ok(Math.abs(bg.rot - 10) < 0.5 && Math.abs(bg.w - 30) < tol * 2 && Math.abs(bg.x - 1504) < tol && Math.abs(bg.y - 3) < tol, JSON.stringify({ x: bg.x, y: bg.y, w: bg.w, rot: bg.rot }));
    assert.strictEqual(bg.opacity, 0.9, "opacité rendue");
    assert.ok(/Fond calé sur 3 points/.test(await page.textContent("body")));
    await page.keyboard.press("Control+z");
    assert.strictEqual(await page.evaluate(id => FP.bg.get(id).w, id), 20, "annulable");
    await ev(() => { FP.store.doc.backgrounds = FP.store.doc.backgrounds.filter(b => b.name !== "Plan test"); FP.store.commit(); });
  });

  await test("truss : ligne d'avant les coins à branches → bouton « Recaler », plus de manque", async () => {
    await closeModal();
    const id = await ev(() => { FP.tools.setTool("select"); const S = FP.store; const l = S.addPath("trussLine", [[1700, 0], [1709.29, 0], [1709.29, 4.29]]); S.commit(); S.select([l.id]); FP.ui.tab("props"); return l.id; });
    assert.ok(await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).short > 0, id), "ancien tracé : manque");
    await page.click('#tab-props [data-act="fittruss"]');
    assert.strictEqual(await page.evaluate(id => FP.catalog.quantities(FP.store.item(id)).short, id), 0);
    assert.ok(/Ligne recalée/.test(await page.textContent("body")));
    assert.strictEqual(await page.locator('#tab-props [data-act="fittruss"]').count(), 0);
  });

  await test("polygone : supprimer un point (clic droit, Alt+clic, Suppr), minimum 3 points", async () => {
    await closeModal();
    const id = await ev(() => { FP.tools.setTool("select"); const S = FP.store; const z = S.addPath("zonePublic", [[1200, 0], [1210, 0], [1212, 5], [1210, 10], [1200, 10]]); S.commit(); S.select([z.id]); FP.view.fit({ x0: 1195, y0: -5, x1: 1220, y1: 15 }); return z.id; });
    const n = () => page.evaluate(id => FP.store.item(id).pts.length, id);
    let [x, y] = await toScreen(1212, 5); await page.mouse.click(x, y, { button: "right" });
    assert.strictEqual(await n(), 4, "clic droit");
    [x, y] = await toScreen(1210, 10); await page.keyboard.down("Alt"); await page.mouse.click(x, y); await page.keyboard.up("Alt");
    assert.strictEqual(await n(), 3, "Alt+clic");
    [x, y] = await toScreen(1210, 0); await page.mouse.click(x, y); await page.keyboard.press("Delete");
    assert.strictEqual(await n(), 3, "minimum 3 points, l'élément reste");
    assert.ok(/au moins 3 points/.test(await page.textContent("body")));
    await page.keyboard.press("Control+z");
    assert.strictEqual(await n(), 4, "annulable");
    [x, y] = await toScreen(1200, 10); await page.mouse.click(x, y); await page.keyboard.press("Delete");
    assert.strictEqual(await n(), 3, "Suppr sur le point sélectionné");
    assert.ok(await page.evaluate(id => !!FP.store.item(id), id), "l'élément n'est pas supprimé");
  });

  await test("truss tracé à la souris : coins toujours dans le catalogue (90° calé, 75° → 60°/90°), aucun coin hors catalogue", async () => {
    await closeModal();
    await ev(() => { FP.store.select([]); FP.view.opts.snap = true; FP.view.fit({ x0: 1000, y0: -5, x1: 1040, y1: 30 }); FP.tools.setTool("draw", "trussLine"); });
    const sc = (x, y) => page.evaluate(([x, y]) => { const r = FP.view.svg.getBoundingClientRect(), s = FP.view.toScreen(x, y); return [s[0] + r.left, s[1] + r.top]; }, [x, y]);
    for (const [x, y] of [[1005, 0], [1015, 0.4], [1015.5, 10.2], [1022, 12]]) { const [a, b] = await sc(x, y); await page.mouse.click(a, b); }
    const [a, b] = await sc(1030, 20); await page.mouse.move(a, b, { steps: 3 });
    assert.ok(/(coin \d+°|droit) ✔/.test(await page.textContent(".hudtxt")), await page.textContent(".hudtxt"));
    await page.keyboard.press("Enter");
    const r = await ev(() => { const it = FP.store.doc.items.filter(i => i.type === "trussLine").pop(); const b = FP.truss.bom([it]); return { pts: it.pts, labels: b.joints.map(j => j.label), bad: b.bad.length }; });
    assert.strictEqual(r.bad, 0, JSON.stringify(r));
    assert.ok(r.labels.every(l => !/hors catalogue/.test(l)), JSON.stringify(r.labels));
    assert.strictEqual(r.labels[0], "Coin 2 dir. 90° — C21", JSON.stringify(r.labels));
    assert.ok(Math.abs(r.pts[1][1] - r.pts[0][1]) < 1e-9 && Math.abs(r.pts[2][0] - r.pts[1][0]) < 1e-9, "segments droits " + JSON.stringify(r.pts));
    await shot("truss_coins");
  });

  await test("repérage « en face » : rectangle fermé facilement (même X / même Y que les points posés ou les objets voisins)", async () => {
    await closeModal();
    const r = await ev(() => {
      const T = FP.tools, V = FP.view; V.opts.snap = true; FP.store.select([]);
      V.fit({ x0: 1095, y0: -5, x1: 1125, y1: 15 }); const e = 5 / V.s; // 5 px à l'écran
      T.setTool("draw", "zonePublic"); T.pts = [[1100, 0], [1110, 0], [1110, 6]];
      const close = T.nextPoint([1100 + e, 6 + e]);              // 4e coin du rectangle
      T.pts = [[1100, 0], [1110, 0]];
      const diag = T.nextPoint([1100 + e, 7.3]);                 // oblique mais en face du 1er point → X = 1100
      const free = T.nextPoint([1100 + e, 7.3], { altKey: true });
      // en face d'un objet voisin
      const c = FP.store.add("container", 1118, 10, { w: 2, h: 2 }); T.pts = [[1100, 0]];
      const obj = T.nextPoint([1105.3, 9 + e]);
      T.cancelDraw(); FP.store.remove([c.id]); T.setTool("select");
      return { close, diag, free, obj };
    });
    assert.deepStrictEqual(r.close.p, [1100, 6], JSON.stringify(r.close));
    assert.strictEqual(r.diag.p[0], 1100); assert.ok(r.diag.guides.length);
    assert.ok(!r.free.guides, "Alt = pas de repérage");
    assert.strictEqual(r.obj.p[1], 9, "aligné sur le bord haut du container " + JSON.stringify(r.obj));
  });

  await test("sortie de secours dans une clôture : flèche à travers l'ouverture, vers l'extérieur de la zone public ; inverser le sens", async () => {
    await closeModal();
    const r = await ev(() => {
      const S = FP.store; FP.tools.setTool("select"); S.select([]);
      const z = S.addPath("zonePublic", [[1200, 0], [1230, 0], [1230, 20], [1200, 20]]);
      const h = S.addPath("heras", [[1200, -2], [1200, 25]]);              // clôture verticale à gauche de la zone
      FP.view.fit({ x0: 1190, y0: -5, x1: 1215, y1: 25 });
      const e = S.add("issue", 1200.3, 10); FP.tools.wallSnap(e); S.commit(); S.select([e.id]);
      // direction de la flèche (−y local) en coordonnées plan
      const a = (e.rot * Math.PI) / 180, dir = [Math.sin(a), -Math.cos(a)];
      return { id: e.id, rot: e.rot, dir };
    });
    assert.ok(r.dir[0] < -0.99, "flèche vers l'ouest (hors de la zone) " + JSON.stringify(r));
    await page.click('#tab-props [data-act="flipopen"]');
    // seule la flèche s'inverse : rotation (et texte) inchangés
    const st = await page.evaluate(id => { const it = FP.store.item(id); return { rot: it.rot, inv: it.props.inverse, svg: FP.catalog.draw(it) }; }, r.id);
    assert.strictEqual(st.rot, r.rot); assert.strictEqual(st.inv, true); assert.ok(/<path transform="scale\(1,-1\)"/.test(st.svg));
    // entrée tournée de 180° : la flèche suit, le texte reste à l'endroit
    const en = await ev(() => { const e = FP.store.add("entree", 1260, 0, { rot: 180 }); const svg = FP.catalog.draw(e); e.props.inverse = true; const svg2 = FP.catalog.draw(e); FP.store.remove([e.id]); return { svg, svg2 }; });
    assert.ok(/<text transform="rotate\(180\)"/.test(en.svg), "texte redressé");
    assert.ok(!/scale\(1,-1\)/.test(en.svg) && /scale\(1,-1\)/.test(en.svg2), "flèche inversée seule");
    await shot("sortie_fleche");
  });

  await test("épaisseur des traits : curseur, suivant le zoom, raccourcis [ ], exports inchangés", async () => {
    await closeModal();
    const sw = () => page.evaluate(id => { const el = document.querySelector(`#items g[data-id="${id}"] line, g.it[data-id="${id}"] line`); return el ? +el.getAttribute("stroke-width") : null; }, hid);
    const hid = await ev(() => { FP.tools.setTool("select"); FP.store.select([]); const h = FP.store.addPath("heras", [[1300, 0], [1310.5, 0]]); FP.view.fit({ x0: 1295, y0: -10, x1: 1315, y1: 10 }); return h.id; });
    await ev(() => FP.view.draw());
    const base = await sw();
    // zoom très proche : le trait s'affine (suivant le zoom)
    await ev(() => { FP.view.fit({ x0: 1303, y0: -0.5, x1: 1304, y1: 0.5 }); FP.view.draw(); });
    const zoomed = await sw();
    assert.ok(zoomed < base * 0.5, `affiné au zoom ${base} → ${zoomed}`);
    await page.uncheck("#opt-strokezoom"); await ev(() => FP.view.draw());
    const real = 0.16; assert.ok(base < real, "déjà affiné à ce zoom");
    assert.strictEqual(await sw(), real, "sans suivi du zoom : épaisseur d'origine");
    await page.fill("#opt-stroke", "0.5"); await page.dispatchEvent("#opt-stroke", "input"); await ev(() => FP.view.draw());
    assert.ok(Math.abs(await sw() - real / 2) < 1e-6, "curseur 50 %");
    assert.strictEqual(await page.textContent("#opt-stroke-v"), "50 %");
    await ev(() => document.activeElement.blur()); await page.keyboard.press("]"); await ev(() => FP.view.draw());
    assert.ok(Math.abs(await sw() - real * 0.6) < 1e-6, "touche ] = +10 %");
    // les exports gardent l'épaisseur réelle
    assert.ok((await ev(() => FP.view.itemsMarkup(false))).includes(`stroke-width="${real}"`));
    // chemins / allées / murs : largeur physique fixe, jamais réduite par le réglage des traits
    const real2 = await ev(() => { const S = FP.store; const al = S.addPath("allee", [[1300, 2], [1310, 2]]), m = S.addPath("mur", [[1300, 4], [1310, 4]]); FP.view.draw();
      const w = id => [...document.querySelectorAll(`g[data-id="${id}"] [data-realw]`)].map(e => +e.getAttribute("stroke-width"));
      const r = [w(al.id), w(m.id), +al.props.largeur, +m.props.epaisseur]; S.remove([al.id, m.id]); return r; });
    assert.deepStrictEqual([real2[0], real2[1]], [[real2[2]], [real2[3]]], "largeur réelle conservée " + JSON.stringify(real2));
    await page.fill("#opt-stroke", "1"); await page.dispatchEvent("#opt-stroke", "input"); await page.check("#opt-strokezoom");
  });

  await test("texte d'un élément déplacé à la souris (objet et zone), remis en place", async () => {
    await closeModal();
    const id = await ev(() => { FP.tools.setTool("select"); const b = FP.store.add("bar", 1400, 0, { rot: 90 }); b.props.nom = "BAR TEST"; FP.store.commit(); FP.store.select([b.id]); FP.view.fit({ x0: 1390, y0: -10, x1: 1410, y1: 10 }); FP.view.draw(); return b.id; });
    const box = await page.evaluate(id => { const t = [...document.querySelectorAll(`.it[data-id="${id}"] text`)].find(x => /BAR TEST/.test(x.textContent)); const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
    await page.mouse.move(box[0], box[1]); await page.mouse.down(); await page.mouse.move(box[0] + 60, box[1] + 40, { steps: 5 }); await page.mouse.up();
    const it = await page.evaluate(id => FP.store.item(id), id);
    assert.ok(it.lbl && it.lbl.dx > 0 && it.lbl.dy > 0, JSON.stringify(it.lbl));
    assert.strictEqual(it.x, 1400, "l'objet n'a pas bougé"); assert.strictEqual(it.y, 0);
    assert.ok(/<text transform="translate\(/.test(await page.evaluate(id => FP.catalog.draw(FP.store.item(id)), id)));
    await page.click('#tab-props [data-act="lblreset"]');
    assert.ok(!(await page.evaluate(id => FP.store.item(id).lbl, id)));
    // zone : le nom suit le décalage
    const z = await ev(() => { const z = FP.store.addPath("zonePublic", [[1420, 0], [1440, 0], [1440, 10], [1420, 10]]); const a = FP.catalog.draw(z); z.lbl = { dx: 3, dy: -2 }; const b = FP.catalog.draw(z); return [a, b]; });
    const xs = z.map(s => +/<text class="lbl" x="([0-9.]+)"/.exec(s)[1]);
    assert.ok(Math.abs(xs[1] - xs[0] - 3) < 1e-6, JSON.stringify(xs));
  });

  await test("ouvertures Heras : passage libre au sol entre les plots, largeur requise garantie, alerte si trop étroit", async () => {
    await closeModal();
    const r = await ev(() => {
      const S = FP.store, C = FP.catalog; FP.tools.setTool("select"); S.select([]);
      const h = S.addPath("heras", [[1500, 0], [1535, 0]]); FP.view.fit({ x0: 1495, y0: -8, x1: 1540, y1: 8 });
      const e = S.add("issue", 1510, 0.2); e.props.largeur = 3.5; FP.tools.wallSnap(e); S.commit();
      const q = C.quantities(h), svg = C.draw(h);
      // sortie forcée sur un seul panneau → trop étroit
      const e2 = S.add("issue", 1526.25, 0, { rot: 0 }); e2.props.largeur = 3.5; S.commit();
      const q2 = C.quantities(h), chk = FP.report.checks().filter(c => /ouverture trop étroite/.test(c.title));
      return { q: q.gaps, removed: q.removed, svg: /m libres/.test(svg), q2: q2.gaps, chk: chk.length };
    });
    assert.strictEqual(r.removed, 2, "3,5 m libres demandés → 2 panneaux retirés (plots dans le passage)");
    assert.ok(r.q[0].ok && Math.abs(r.q[0].free - (7 - 0.23)) < 1e-6, JSON.stringify(r.q));
    assert.ok(r.svg, "largeur libre affichée sur le plan");
    assert.ok(r.q2.some(g => !g.ok && Math.abs(g.free - 3.27) < 1e-6), JSON.stringify(r.q2));
    assert.strictEqual(r.chk, 1, "alerte au rapport");
    await shot("heras_ouverture");
  });

  await test("références des coins de truss affichées sur le plan (grill, ligne), lisibles et dans l'export", async () => {
    await closeModal();
    const r = await ev(() => { const S = FP.store; FP.tools.setTool("select"); S.select([]);
      const g = S.add("trussGrid", 1606, 5); FP.catalog.autoSize(g); S.addPath("trussLine", [[1616, 0], [1624.29, 0], [1624.29, 6.29]]); S.commit();
      FP.view.fit({ x0: 1598, y0: -3, x1: 1627, y1: 12 }); FP.view.draw();
      return { txt: [...document.querySelectorAll("#g-items text.coinref")].map(t => t.textContent), exp: (FP.view.itemsMarkup(false).match(/coinref/g) || []).length }; });
    assert.ok(r.txt.filter(t => t === "F34C30").length >= 4 && r.txt.includes("F34C21"), JSON.stringify(r.txt));
    assert.ok(r.exp >= 5, "dans l'export");
    const h = await page.evaluate(() => document.querySelector("#g-items text.coinref").getBoundingClientRect().height);
    assert.ok(h >= 9, "lisible à l'écran : " + h + " px");
  });

  await test("aucune erreur JavaScript pendant toute la session", async () => {
    assert.deepStrictEqual(errors, []);
  });

  await browser.close();
  console.log(`\n${passed} OK, ${failed} échec(s)`);
  process.exitCode = failed ? 1 : 0;
})();
